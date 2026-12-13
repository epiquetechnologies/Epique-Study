import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronRight,
  Mail,
  MessageSquare,
  Search,
  Send,
  X,
} from 'lucide-react';
import type { Course, StudyMessage, UserInboxNotification } from '../../../src/types/study';
import {
  fetchCourseMessagesAdmin,
  fetchScholarCoursesAdmin,
  fetchScholarInboxAdmin,
  sendUserInboxDispatch,
  type AdminUserRecord,
} from '../firebaseAdminClient';

interface ScholarsDirectoryViewProps {
  users: AdminUserRecord[];
  selectedUser: AdminUserRecord | null;
  onSelectUser: (user: AdminUserRecord | null) => void;
  onMessageChatInbox: (user: AdminUserRecord) => void;
}

export const ScholarsDirectoryView: React.FC<ScholarsDirectoryViewProps> = ({
  users,
  selectedUser,
  onSelectUser,
  onMessageChatInbox,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'online'>('all');

  const [courses, setCourses] = useState<Course[]>([]);
  const [inboxItems, setInboxItems] = useState<UserInboxNotification[]>([]);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(null);
  const [courseMessages, setCourseMessages] = useState<StudyMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [dispatchTitle, setDispatchTitle] = useState('');
  const [dispatchBody, setDispatchBody] = useState('');
  const [sendingDispatch, setSendingDispatch] = useState(false);
  const [dispatchFeedback, setDispatchFeedback] = useState<string | null>(null);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users
      .filter((u) => (statusFilter === 'online' ? u.isOnlineNow : true))
      .filter(
        (u) =>
          !q ||
          u.displayName.toLowerCase().includes(q) ||
          (u.accountId || '').toLowerCase().includes(q) ||
          (u.gradeLevel || '').toLowerCase().includes(q) ||
          (u.targetExam || '').toLowerCase().includes(q) ||
          u.uid.toLowerCase().includes(q),
      );
  }, [users, statusFilter, searchQuery]);

  useEffect(() => {
    if (!selectedUser) {
      setCourses([]);
      setInboxItems([]);
      setExpandedCourseId(null);
      setCourseMessages([]);
      return;
    }

    let cancelled = false;
    setLoadingDetails(true);
    setDetailError(null);
    setExpandedCourseId(null);
    setCourseMessages([]);
    setDispatchFeedback(null);

    Promise.all([
      fetchScholarCoursesAdmin(selectedUser.uid),
      fetchScholarInboxAdmin(selectedUser.uid),
    ])
      .then(([loadedCourses, loadedInbox]) => {
        if (cancelled) return;
        setCourses(loadedCourses);
        setInboxItems(loadedInbox);
      })
      .catch((err) => {
        if (cancelled) return;
        setDetailError(
          err instanceof Error ? err.message : 'Unable to load scholar activity.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingDetails(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedUser?.uid]);

  const handleToggleCourse = async (courseId: string) => {
    if (!selectedUser) return;
    if (expandedCourseId === courseId) {
      setExpandedCourseId(null);
      setCourseMessages([]);
      return;
    }
    setExpandedCourseId(courseId);
    setLoadingMessages(true);
    try {
      const msgs = await fetchCourseMessagesAdmin(selectedUser.uid, courseId);
      setCourseMessages(msgs);
    } catch {
      setCourseMessages([]);
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleSendDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser || !dispatchBody.trim()) return;
    setSendingDispatch(true);
    setDispatchFeedback(null);
    try {
      await sendUserInboxDispatch(selectedUser.uid, {
        title: dispatchTitle.trim() || 'Message from Epique Technologies',
        body: dispatchBody.trim(),
        type: 'admin_broadcast',
      });
      setDispatchTitle('');
      setDispatchBody('');
      setDispatchFeedback('Dispatch notification delivered.');
      const updated = await fetchScholarInboxAdmin(selectedUser.uid);
      setInboxItems(updated);
    } catch (err) {
      setDispatchFeedback(
        err instanceof Error ? err.message : 'Failed to deliver dispatch notification.',
      );
    } finally {
      setSendingDispatch(false);
    }
  };

  const dailyXpEntries = useMemo(() => {
    if (!selectedUser?.dailyXpHistory) return [];
    return Object.entries(selectedUser.dailyXpHistory)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-7);
  }, [selectedUser]);

  const maxDailyXp = useMemo(
    () => Math.max(10, ...dailyXpEntries.map(([, v]) => v)),
    [dailyXpEntries],
  );

  return (
    <div className="flex gap-6 items-start h-full min-h-[600px]">
      {/* Table Column */}
      <div className="flex-1 min-w-0 bg-white dark:bg-[#13161D] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, Scholar ID, grade, or UID..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-900 dark:focus:ring-white"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B0D11]">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              All ({users.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('online')}
              className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                statusFilter === 'online'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Online ({users.filter((u) => u.isOnlineNow).length})
            </button>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[650px] overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 dark:bg-[#0F1218] border-b border-slate-200 dark:border-slate-800 sticky top-0 z-10">
              <tr className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-4">Scholar</th>
                <th className="py-2.5 px-3">Class / Syllabus</th>
                <th className="py-2.5 px-3 text-right">XP</th>
                <th className="py-2.5 px-3 text-right">Streak</th>
                <th className="py-2.5 px-3 text-right">Study</th>
                <th className="py-2.5 px-3">Presence</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    No scholars match your search.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isSelected = selectedUser?.uid === u.uid;
                  return (
                    <tr
                      key={u.uid}
                      onClick={() => onSelectUser(u)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-slate-100 dark:bg-slate-800/60'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/30'
                      }`}
                    >
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white truncate max-w-[180px]">
                          {u.displayName}
                        </div>
                        <div className="text-[11px] text-slate-500 font-code-mono truncate max-w-[180px]">
                          {u.accountId || u.uid.slice(0, 10)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        <span>{u.gradeLevel || 'Unset'}</span>
                        <span className="text-slate-400" aria-hidden="true"> / </span>
                        <span>{u.targetExam || 'General'}</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-code-mono text-slate-900 dark:text-white">
                        {u.xp.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 text-right font-code-mono text-slate-700 dark:text-slate-300">
                        {u.streakDays}d
                      </td>
                      <td className="py-2.5 px-3 text-right font-code-mono text-slate-700 dark:text-slate-300">
                        {u.studyMinutes}m
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`text-[11px] font-medium ${
                            u.isOnlineNow
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {u.isOnlineNow
                            ? 'Online'
                            : new Date(u.lastSeenMs).toLocaleDateString(undefined, {
                                month: 'short',
                                day: 'numeric',
                              })}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onMessageChatInbox(u);
                          }}
                          className="h-7 px-2.5 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-[11px] font-semibold inline-flex items-center gap-1 hover:opacity-90 cursor-pointer"
                        >
                          <MessageSquare className="w-3 h-3" />
                          <span>Chat Inbox</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Scholar Inspector Drawer */}
      {selectedUser && (
        <aside className="w-[400px] shrink-0 bg-white dark:bg-[#13161D] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col max-h-[710px]">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {selectedUser.displayName}
              </h3>
              <p className="text-[11px] font-code-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {selectedUser.accountId || 'No Scholar ID'} · {selectedUser.uid}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                {selectedUser.gradeLevel || 'No grade set'} · {selectedUser.targetExam || 'General'} ·{' '}
                {selectedUser.isOnlineNow ? 'Online' : 'Offline'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectUser(null)}
              aria-label="Close inspector"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 overflow-y-auto space-y-5 flex-1">
            {/* Primary Action */}
            <button
              type="button"
              onClick={() => onMessageChatInbox(selectedUser)}
              className="w-full h-9 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-xs font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Open Direct Chat Inbox with {selectedUser.displayName}</span>
            </button>

            {/* Daily XP Trend */}
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-white mb-2">
                Daily XP Earned (Last 7 Logged Days)
              </div>
              {dailyXpEntries.length === 0 ? (
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  No daily XP logs recorded yet.
                </div>
              ) : (
                <div className="grid grid-cols-7 gap-1.5 items-end h-20 pt-2 border-b border-slate-200 dark:border-slate-800 pb-1">
                  {dailyXpEntries.map(([day, val]) => (
                    <div key={day} className="flex flex-col items-center gap-1 h-full justify-end">
                      <div
                        title={`${day}: ${val} XP`}
                        style={{ height: `${Math.max(10, Math.round((val / maxDailyXp) * 100))}%` }}
                        className="w-full rounded-t bg-slate-800 dark:bg-slate-200"
                      />
                      <span className="text-[9px] font-code-mono text-slate-500">
                        {day.slice(5)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {detailError && (
              <div className="text-xs text-red-600 dark:text-red-400">{detailError}</div>
            )}

            {/* Study Sessions / Courses */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                  <span>Study Sessions ({courses.length})</span>
                </span>
              </div>

              {loadingDetails ? (
                <div className="h-16 rounded-lg bg-slate-100 dark:bg-slate-800/50 animate-pulse" />
              ) : courses.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No cloud-synced study sessions yet.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {courses.map((c) => {
                    const isOpen = expandedCourseId === c.id;
                    return (
                      <div
                        key={c.id}
                        className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleCourse(c.id)}
                          className="w-full px-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {c.title}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {c.subject} · {c.messageCount} msgs ·{' '}
                              {new Date(c.updatedAt).toLocaleDateString()}
                            </div>
                          </div>
                          <ChevronRight
                            className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                              isOpen ? 'rotate-90' : ''
                            }`}
                          />
                        </button>
                        {isOpen && (
                          <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D11] p-2.5 max-h-48 overflow-y-auto space-y-2">
                            {loadingMessages ? (
                              <div className="text-[11px] text-slate-500">Loading messages...</div>
                            ) : courseMessages.length === 0 ? (
                              <div className="text-[11px] text-slate-500">No messages recorded.</div>
                            ) : (
                              courseMessages.map((m) => (
                                <div key={m.id} className="text-[11px]">
                                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                                    {m.role === 'user' ? selectedUser.displayName : 'AI Tutor'}:
                                  </span>{' '}
                                  <span className="text-slate-600 dark:text-slate-400 break-words">
                                    {m.content.slice(0, 260)}
                                    {m.content.length > 260 ? '...' : ''}
                                  </span>
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Dispatch Inbox Composer & History */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-slate-400" />
                <span>Send Personal Dispatch Notice ({inboxItems.length} in history)</span>
              </div>

              <form onSubmit={handleSendDispatch} className="space-y-2">
                <input
                  type="text"
                  value={dispatchTitle}
                  onChange={(e) => setDispatchTitle(e.target.value)}
                  placeholder="Notice title (optional)"
                  className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white focus:outline-none"
                />
                <textarea
                  value={dispatchBody}
                  onChange={(e) => setDispatchBody(e.target.value)}
                  rows={2}
                  placeholder={`Deliver dispatch alert to ${selectedUser.displayName}...`}
                  className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white focus:outline-none resize-none"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">{dispatchFeedback || ''}</span>
                  <button
                    type="submit"
                    disabled={sendingDispatch || !dispatchBody.trim()}
                    className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer"
                  >
                    <Send className="w-3 h-3" />
                    <span>{sendingDispatch ? 'Sending...' : 'Send Notice'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
};
