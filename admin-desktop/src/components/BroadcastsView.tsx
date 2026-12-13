import React, { useState } from 'react';
import { Megaphone, Send, Trash2 } from 'lucide-react';
import type { SystemAnnouncement } from '../../../src/types/study';
import {
  deleteSystemAnnouncementAdmin,
  publishSystemAnnouncementAdmin,
  sendUserInboxDispatch,
  type AdminUserRecord,
} from '../firebaseAdminClient';

interface BroadcastsViewProps {
  users: AdminUserRecord[];
  announcements: SystemAnnouncement[];
}

export const BroadcastsView: React.FC<BroadcastsViewProps> = ({ users, announcements }) => {
  const [targetUid, setTargetUid] = useState<string>('ALL_ANNOUNCEMENT');
  const [annType, setAnnType] = useState<SystemAnnouncement['type']>('announcement');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [badge, setBadge] = useState('Epique Update');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      if (targetUid === 'ALL_ANNOUNCEMENT') {
        await publishSystemAnnouncementAdmin({
          type: annType,
          title: title.trim(),
          summary: summary.trim() || title.trim(),
          bodyMarkdown: body.trim(),
          badge: badge.trim() || undefined,
        });
        setFeedback({ ok: true, msg: 'Published global announcement to all scholars.' });
      } else {
        await sendUserInboxDispatch(targetUid, {
          title: title.trim(),
          body: body.trim(),
          type: 'admin_broadcast',
        });
        const recipient = users.find((u) => u.uid === targetUid);
        setFeedback({
          ok: true,
          msg: `Delivered personal dispatch to ${recipient?.displayName || 'scholar'}.`,
        });
      }
      setTitle('');
      setSummary('');
      setBody('');
    } catch (err) {
      setFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : 'Failed to send broadcast.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-6 bg-white dark:bg-[#13161D] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex items-center gap-2.5 mb-4">
          <Megaphone className="w-4 h-4 text-slate-700 dark:text-slate-300" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Compose Broadcast or Personal Dispatch
          </h2>
        </div>

        {feedback && (
          <div
            className={`mb-4 rounded-lg px-3 py-2 text-xs border ${
              feedback.ok
                ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                : 'border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
            }`}
          >
            {feedback.msg}
          </div>
        )}

        <form onSubmit={handlePublish} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Recipient Scope
            </label>
            <select
              value={targetUid}
              onChange={(e) => setTargetUid(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] text-slate-900 dark:text-white"
            >
              <option value="ALL_ANNOUNCEMENT">All Scholars (Global Announcement)</option>
              {users.map((u) => (
                <option key={u.uid} value={u.uid}>
                  Personal Dispatch &rarr; {u.displayName} ({u.accountId || u.uid.slice(0, 8)})
                </option>
              ))}
            </select>
          </div>

          {targetUid === 'ALL_ANNOUNCEMENT' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Category
                </label>
                <select
                  value={annType}
                  onChange={(e) => setAnnType(e.target.value as SystemAnnouncement['type'])}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] text-slate-900 dark:text-white"
                >
                  <option value="announcement">Announcement</option>
                  <option value="report">Report</option>
                  <option value="digest">Weekly Digest</option>
                  <option value="challenge">Challenge</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Label
                </label>
                <input
                  type="text"
                  value={badge}
                  onChange={(e) => setBadge(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] text-slate-900 dark:text-white"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Headline..."
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] text-slate-900 dark:text-white"
            />
          </div>

          {targetUid === 'ALL_ANNOUNCEMENT' && (
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Summary
              </label>
              <input
                type="text"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Short one-line preview..."
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] text-slate-900 dark:text-white"
              />
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Message Body
            </label>
            <textarea
              required
              rows={5}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write message content (Markdown supported for global announcements)..."
              className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] text-slate-900 dark:text-white resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !title.trim() || !body.trim()}
            className="w-full h-10 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-950 font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-45 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submitting ? 'Publishing...' : 'Send Broadcast'}</span>
          </button>
        </form>
      </div>

      {/* Published Announcements List */}
      <div className="lg:col-span-6 bg-white dark:bg-[#13161D] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Published Global Announcements ({announcements.length})
          </h2>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-[520px] overflow-y-auto">
          {announcements.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No announcements published yet.
            </div>
          ) : (
            announcements.map((ann) => (
              <div key={ann.id} className="p-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[11px] text-slate-500">
                    <span className="capitalize font-medium text-slate-700 dark:text-slate-300">
                      {ann.type}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-code-mono">
                      {new Date(ann.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white mt-0.5">
                    {ann.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">
                    {ann.summary || ann.bodyMarkdown}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => deleteSystemAnnouncementAdmin(ann.id)}
                  title="Delete announcement"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
