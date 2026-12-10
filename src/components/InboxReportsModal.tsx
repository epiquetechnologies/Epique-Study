import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Award,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flame,
  Inbox,
  Mail,
  Megaphone,
  Radio,
  Send,
  Sparkles,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import type {
  SystemAnnouncement,
  UserInboxNotification,
  UserProfile,
} from '../types/study';
import {
  markInboxNotificationRead,
  publishAdminAnnouncement,
  subscribeSystemAnnouncements,
  subscribeUserInbox,
} from '../firebase';
import { MarkdownMath } from './MarkdownMath';

interface InboxReportsModalProps {
  currentUser: UserProfile;
  isOpen: boolean;
  onClose: () => void;
  onOpenCourse?: (courseId: string) => void;
}

export const InboxReportsModal: React.FC<InboxReportsModalProps> = ({
  currentUser,
  isOpen,
  onClose,
  onOpenCourse,
}) => {
  const [activeTab, setActiveTab] = useState<'reports' | 'inbox' | 'admin'>('reports');
  const [notifications, setNotifications] = useState<UserInboxNotification[]>([]);
  const [announcements, setAnnouncements] = useState<SystemAnnouncement[]>([]);

  // Admin Broadcast form state
  const isAdmin =
    currentUser.role === 'admin' || currentUser.email === 'epiquetechnologies@gmail.com';
  const [adminTitle, setAdminTitle] = useState('');
  const [adminSummary, setAdminSummary] = useState('');
  const [adminBody, setAdminBody] = useState('');
  const [adminType, setAdminType] = useState<SystemAnnouncement['type']>('report');
  const [adminBadge, setAdminBadge] = useState('Weekly Digest');
  const [broadcasting, setBroadcasting] = useState(false);
  const [broadcastSuccess, setBroadcastSuccess] = useState<string | null>(null);
  const [broadcastError, setBroadcastError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    // Subscribe to user inbox notifications
    const unsubInbox = subscribeUserInbox(
      currentUser.uid,
      (items) => setNotifications(items),
      (err) => console.warn('User inbox subscription error:', err),
    );

    // Subscribe to system announcements
    const unsubAnnounce = subscribeSystemAnnouncements(
      (items) => setAnnouncements(items),
      (err) => console.warn('System announcements subscription error:', err),
    );

    return () => {
      unsubInbox();
      unsubAnnounce();
    };
  }, [isOpen, currentUser.uid]);

  const handleMarkAsRead = async (notifId: string) => {
    try {
      await markInboxNotificationRead(currentUser.uid, notifId);
      setNotifications((prev) =>
        prev.map((n) => (n.id === notifId ? { ...n, read: true } : n)),
      );
    } catch (err) {
      console.warn('Failed to mark notification read:', err);
    }
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminTitle.trim() || !adminBody.trim()) return;

    setBroadcasting(true);
    setBroadcastError(null);
    setBroadcastSuccess(null);

    try {
      await publishAdminAnnouncement({
        type: adminType,
        title: adminTitle.trim(),
        summary: adminSummary.trim() || adminTitle.trim(),
        bodyMarkdown: adminBody.trim(),
        authorName: 'Epique Technologies (Leon)',
        badge: adminBadge.trim() || undefined,
      });

      setBroadcastSuccess('Announcement broadcast successfully to all scholars!');
      setAdminTitle('');
      setAdminSummary('');
      setAdminBody('');
      setTimeout(() => setBroadcastSuccess(null), 4000);
    } catch (err) {
      setBroadcastError(
        err instanceof Error ? err.message : 'Broadcast failed. Check admin permissions.',
      );
    } finally {
      setBroadcasting(false);
    }
  };

  if (!isOpen) return null;

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="w-full max-w-2xl max-h-[85vh] bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-2xl flex flex-col overflow-hidden text-neutral-900 dark:text-neutral-100"
      >
        {/* Top Header */}
        <div className="p-4 sm:p-5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between bg-neutral-50/50 dark:bg-neutral-900/50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 flex items-center justify-center">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight">Epique Dispatch & Reports</h2>
              <p className="text-xs text-neutral-500">
                Duolingo-style weekly digests & company notifications
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab navigation */}
        <div className="px-5 pt-3 border-b border-neutral-200 dark:border-neutral-800 flex gap-2 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('reports')}
            className={`pb-2.5 border-b-2 flex items-center gap-1.5 transition-colors ${
              activeTab === 'reports'
                ? 'border-neutral-900 dark:border-white font-bold'
                : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            <Award className="w-4 h-4" />
            <span>Weekly Report Digest</span>
          </button>

          <button
            onClick={() => setActiveTab('inbox')}
            className={`pb-2.5 border-b-2 flex items-center gap-1.5 transition-colors ${
              activeTab === 'inbox'
                ? 'border-neutral-900 dark:border-white font-bold'
                : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            <Inbox className="w-4 h-4" />
            <span>Mail & Announcements</span>
            {unreadCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-neutral-900 text-white dark:bg-white dark:text-neutral-900">
                {unreadCount}
              </span>
            )}
          </button>

          {isAdmin && (
            <button
              onClick={() => setActiveTab('admin')}
              className={`pb-2.5 border-b-2 flex items-center gap-1.5 transition-colors ${
                activeTab === 'admin'
                  ? 'border-neutral-900 dark:border-white font-bold'
                  : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              <Radio className="w-4 h-4" />
              <span>Admin Broadcast Studio</span>
            </button>
          )}
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-5">
          {/* Tab 1: Duolingo-style Reports Digest */}
          {activeTab === 'reports' && (
            <div className="space-y-4">
              {/* Duolingo-style Weekly Performance Card */}
              <div className="p-5 rounded-3xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/60 shadow-xs">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider font-bold bg-neutral-900 text-white dark:bg-white dark:text-neutral-900">
                      Weekly Digest
                    </span>
                    <span className="text-xs text-neutral-500 font-mono">
                      Week of {new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-xs font-bold text-neutral-900 dark:text-white">
                    <Flame className="w-4 h-4 text-amber-500" />
                    <span>{currentUser.streakDays || 1} Day Streak</span>
                  </div>
                </div>

                <h3 className="text-lg font-bold tracking-tight mb-1">
                  Way to go, {currentUser.displayName || 'Scholar'}!
                </h3>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 mb-4">
                  You are making steady progress towards your{' '}
                  <span className="font-semibold text-neutral-900 dark:text-white">
                    {currentUser.targetExam || 'ZIMSEC'}
                  </span>{' '}
                  examinations. Keep this velocity!
                </p>

                {/* Performance Metrics Grid */}
                <div className="grid grid-cols-3 gap-2.5 mb-4 text-center">
                  <div className="p-3 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
                    <div className="text-[10px] uppercase font-mono tracking-wider text-neutral-500">
                      XP Velocity
                    </div>
                    <div className="text-base font-bold mt-0.5 font-mono">
                      +{Math.max(120, currentUser.xp)} XP
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
                    <div className="text-[10px] uppercase font-mono tracking-wider text-neutral-500">
                      Study Time
                    </div>
                    <div className="text-base font-bold mt-0.5 font-mono">
                      {Math.max(45, currentUser.studyMinutes || 60)}m
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
                    <div className="text-[10px] uppercase font-mono tracking-wider text-neutral-500">
                      Status
                    </div>
                    <div className="text-base font-bold mt-0.5 font-mono text-emerald-600 dark:text-emerald-400">
                      Mastery
                    </div>
                  </div>
                </div>

                {/* Recommended Revision Objectives */}
                <div className="p-3.5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
                  <div className="text-xs font-bold mb-2 flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span>Recommended Syllabus Focus This Week</span>
                  </div>
                  <div className="space-y-1.5 text-xs text-neutral-600 dark:text-neutral-300">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-neutral-900 dark:text-white shrink-0" />
                      <span>Review past examination questions in your top syllabus subjects.</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-neutral-900 dark:text-white shrink-0" />
                      <span>
                        Tag <code className="font-mono font-bold text-neutral-900 dark:text-white">@ai</code> in
                        your study group to test your peers on key definitions.
                      </span>
                    </div>
                  </div>
                </div>

                {/* Company Footer */}
                <div className="mt-4 pt-3 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-[11px] text-neutral-500">
                  <div>Epique Technologies • Senior Developer Leon</div>
                  <div className="font-mono">epiquetechnologies@gmail.com</div>
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: Mail & Announcements */}
          {activeTab === 'inbox' && (
            <div className="space-y-3">
              {announcements.length === 0 && notifications.length === 0 ? (
                <div className="p-12 text-center text-neutral-400">
                  <Mail className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p className="font-bold text-sm">Your inbox is clear</p>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    No new company broadcasts or learning alerts.
                  </p>
                </div>
              ) : (
                <>
                  {/* System Announcements */}
                  {announcements.map((ann) => (
                    <div
                      key={ann.id}
                      className="p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/50 shadow-xs"
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-neutral-900 text-white dark:bg-white dark:text-neutral-900">
                            {ann.badge || 'Announcement'}
                          </span>
                          <span className="text-[11px] text-neutral-500">
                            {ann.authorName}
                          </span>
                        </div>
                        <span className="text-[10px] text-neutral-400">
                          {new Date(ann.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <h4 className="font-bold text-sm mb-1">{ann.title}</h4>
                      <div className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed mb-2">
                        <MarkdownMath content={ann.bodyMarkdown} />
                      </div>
                      {ann.actionUrl && (
                        <a
                          href={ann.actionUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-900 dark:text-white underline"
                        >
                          <span>Open Resource</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  ))}

                  {/* Personal Notifications */}
                  {notifications.map((notif) => (
                    <div
                      key={notif.id}
                      className={`p-3.5 rounded-2xl border transition-colors flex items-start justify-between gap-3 ${
                        notif.read
                          ? 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 opacity-75'
                          : 'border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800/80'
                      }`}
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-bold text-xs">{notif.title}</span>
                          {!notif.read && (
                            <span className="w-2 h-2 rounded-full bg-neutral-900 dark:bg-white" />
                          )}
                        </div>
                        <p className="text-xs text-neutral-600 dark:text-neutral-300">
                          {notif.body}
                        </p>
                        <span className="text-[10px] text-neutral-400 mt-1 block">
                          {new Date(notif.createdAt).toLocaleDateString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>

                      {!notif.read && (
                        <button
                          onClick={() => handleMarkAsRead(notif.id)}
                          className="p-1 rounded-lg text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                          title="Mark as read"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </>
              )}
            </div>
          )}

          {/* Tab 3: Admin Broadcast Studio */}
          {activeTab === 'admin' && isAdmin && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/70">
                <div className="flex items-center gap-2 text-xs font-bold mb-1">
                  <Megaphone className="w-4 h-4" />
                  <span>Epique Technologies Broadcast Console</span>
                </div>
                <p className="text-xs text-neutral-500">
                  Broadcast weekly digests, challenge alerts, or syllabus updates directly to all
                  active scholars in their dispatch center.
                </p>
              </div>

              {broadcastSuccess && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-medium flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{broadcastSuccess}</span>
                </div>
              )}

              {broadcastError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-red-600 dark:text-red-300 text-xs font-medium">
                  {broadcastError}
                </div>
              )}

              <form onSubmit={handleBroadcast} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1">Type</label>
                    <select
                      value={adminType}
                      onChange={(e) =>
                        setAdminType(e.target.value as SystemAnnouncement['type'])
                      }
                      className="w-full px-3 py-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs"
                    >
                      <option value="report">Weekly Report Digest</option>
                      <option value="announcement">Company Announcement</option>
                      <option value="challenge">Scholar Challenge</option>
                      <option value="digest">Syllabus Review</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">Badge Tag</label>
                    <input
                      type="text"
                      placeholder="e.g. Weekly Report, Beta Note"
                      value={adminBadge}
                      onChange={(e) => setAdminBadge(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Broadcast Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Pure Mathematics Week 4 Examination Focus"
                    value={adminTitle}
                    onChange={(e) => setAdminTitle(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Short Summary</label>
                  <input
                    type="text"
                    placeholder="Brief 1-line teaser shown on previews"
                    value={adminSummary}
                    onChange={(e) => setAdminSummary(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    Body Markdown & LaTeX Math
                  </label>
                  <textarea
                    rows={5}
                    required
                    placeholder="Write detailed digest markdown, LaTeX math formulas e.g. $\int x^2 dx$, or study directions..."
                    value={adminBody}
                    onChange={(e) => setAdminBody(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs font-mono"
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={broadcasting || !adminTitle.trim() || !adminBody.trim()}
                    className="px-4 py-2 text-xs font-bold rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:opacity-90 disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{broadcasting ? 'Broadcasting...' : 'Broadcast to All Scholars'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};
