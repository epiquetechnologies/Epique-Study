import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  MessageSquare,
  Search,
  Send,
  UserCheck,
  Users,
} from 'lucide-react';
import type { Conversation, FriendRequest } from '../../../src/types/study';
import type { AdminUserRecord } from '../firebaseAdminClient';

interface OverviewActivityViewProps {
  users: AdminUserRecord[];
  conversations: Conversation[];
  friendRequests: FriendRequest[];
  loading: boolean;
  onInspectScholar: (user: AdminUserRecord) => void;
  onMessageScholarInbox: (user: AdminUserRecord) => void;
  onOpenConversation: (convId: string) => void;
}

interface ActivityEvent {
  id: string;
  kind: 'user' | 'chat' | 'friend';
  timestamp: number;
  actor: string;
  summary: string;
  detail: string;
  user?: AdminUserRecord;
  conversationId?: string;
}

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function getTodayDateKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const OverviewActivityView: React.FC<OverviewActivityViewProps> = ({
  users,
  conversations,
  friendRequests,
  loading,
  onInspectScholar,
  onMessageScholarInbox,
  onOpenConversation,
}) => {
  const [activityFilter, setActivityFilter] = useState<'all' | 'user' | 'chat' | 'friend'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const todayKey = useMemo(() => getTodayDateKey(), []);

  const stats = useMemo(() => {
    const onlineCount = users.filter((u) => u.isOnlineNow).length;
    const totalXpToday = users.reduce(
      (sum, u) => sum + (u.dailyXpHistory?.[todayKey] || 0),
      0,
    );
    const totalMinutes = users.reduce((sum, u) => sum + (u.studyMinutes || 0), 0);
    return {
      totalUsers: users.length,
      onlineCount,
      totalChats: conversations.length,
      totalMinutes,
      totalXpToday,
    };
  }, [users, conversations, todayKey]);

  const timelineEvents = useMemo<ActivityEvent[]>(() => {
    const events: ActivityEvent[] = [];

    for (const u of users) {
      const todayXp = u.dailyXpHistory?.[todayKey] || 0;
      events.push({
        id: `usr_${u.uid}`,
        kind: 'user',
        timestamp: u.lastSeenMs || u.updatedAt,
        actor: u.displayName,
        summary: u.isOnlineNow ? 'Active online in studio' : 'Last studio activity',
        detail: `${u.gradeLevel || 'General'} · ${u.xp.toLocaleString()} XP total${todayXp > 0 ? ` · +${todayXp} XP today` : ''}`,
        user: u,
      });
    }

    for (const c of conversations) {
      if (!c.lastMessage) continue;
      events.push({
        id: `conv_${c.id}`,
        kind: 'chat',
        timestamp: c.lastMessage.createdAt || c.updatedAt,
        actor: c.lastMessage.senderName || 'Scholar',
        summary: c.type === 'group' ? `Posted in ${c.name || 'Study Group'}` : 'Sent direct chat message',
        detail: c.lastMessage.content,
        conversationId: c.id,
      });
    }

    for (const fr of friendRequests) {
      events.push({
        id: `fr_${fr.id}`,
        kind: 'friend',
        timestamp: fr.updatedAt || fr.createdAt,
        actor: fr.senderName,
        summary:
          fr.status === 'accepted'
            ? 'Accepted scholar connection'
            : fr.status === 'declined'
              ? 'Declined scholar connection'
              : 'Sent friend request',
        detail: `${fr.senderAccountId} -> ${fr.receiverAccountId} · ${fr.status}`,
      });
    }

    return events.sort((a, b) => b.timestamp - a.timestamp);
  }, [users, conversations, friendRequests, todayKey]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return timelineEvents
      .filter((ev) => activityFilter === 'all' || ev.kind === activityFilter)
      .filter(
        (ev) =>
          !q ||
          ev.actor.toLowerCase().includes(q) ||
          ev.summary.toLowerCase().includes(q) ||
          ev.detail.toLowerCase().includes(q),
      )
      .slice(0, 60);
  }, [timelineEvents, activityFilter, searchQuery]);

  const onlineScholars = useMemo(
    () => users.filter((u) => u.isOnlineNow).slice(0, 8),
    [users],
  );

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#13161D] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Registered Scholars</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold font-digits text-slate-900 dark:text-white mt-2">
            {loading ? '—' : stats.totalUsers.toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            <span className="font-semibold text-emerald-600 dark:text-emerald-400 font-code-mono">
              {stats.onlineCount}
            </span>{' '}
            online right now
          </div>
        </div>

        <div className="bg-white dark:bg-[#13161D] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Monitored Chat Inboxes</span>
            <MessageSquare className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold font-digits text-slate-900 dark:text-white mt-2">
            {loading ? '—' : stats.totalChats.toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Direct chats &amp; study groups
          </div>
        </div>

        <div className="bg-white dark:bg-[#13161D] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>XP Earned Today</span>
            <Activity className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold font-digits text-slate-900 dark:text-white mt-2">
            {loading ? '—' : stats.totalXpToday.toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-code-mono">
            {todayKey}
          </div>
        </div>

        <div className="bg-white dark:bg-[#13161D] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Cumulative Study Time</span>
            <BookOpen className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold font-digits text-slate-900 dark:text-white mt-2">
            {loading ? '—' : `${Math.round(stats.totalMinutes / 60).toLocaleString()}h`}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-code-mono">
            {stats.totalMinutes.toLocaleString()} total mins
          </div>
        </div>
      </div>

      {/* Main Split: Activity Stream + Online Now Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-white dark:bg-[#13161D] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Live Platform Activity Feed
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real-time user sessions, chat messages, and scholar requests
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter activity..."
                  className="h-8 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-900 dark:focus:ring-white"
                />
              </div>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B0D11]">
                {(['all', 'user', 'chat', 'friend'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActivityFilter(tab)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                      activityFilter === tab
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab === 'all'
                      ? 'All'
                      : tab === 'user'
                        ? 'Scholars'
                        : tab === 'chat'
                          ? 'Chats'
                          : 'Requests'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-[540px] overflow-y-auto">
            {loading && filteredEvents.length === 0 ? (
              <div className="p-6 space-y-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800/50 animate-pulse" />
                ))}
              </div>
            ) : filteredEvents.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
                No matching platform activities recorded yet.
              </div>
            ) : (
              filteredEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white truncate">
                        {ev.actor}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="text-slate-600 dark:text-slate-300 truncate">
                        {ev.summary}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="font-code-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                        {formatRelativeTime(ev.timestamp)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {ev.detail}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {ev.user && (
                      <>
                        <button
                          type="button"
                          onClick={() => onInspectScholar(ev.user!)}
                          className="h-7 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                        >
                          Inspect
                        </button>
                        <button
                          type="button"
                          onClick={() => onMessageScholarInbox(ev.user!)}
                          className="h-7 px-2.5 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-xs font-medium inline-flex items-center gap-1 hover:opacity-90 whitespace-nowrap cursor-pointer"
                        >
                          <Send className="w-3 h-3" />
                          <span>Message</span>
                        </button>
                      </>
                    )}
                    {ev.conversationId && (
                      <button
                        type="button"
                        onClick={() => onOpenConversation(ev.conversationId!)}
                        className="h-7 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <span>Open Chat</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Active Right Now Panel */}
        <div className="bg-white dark:bg-[#13161D] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Active Scholars
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Users active in the last 15 minutes
              </p>
            </div>
            <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/70 flex-1 overflow-y-auto">
            {onlineScholars.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No scholars active in the last 15 minutes.
              </div>
            ) : (
              onlineScholars.map((u) => (
                <div
                  key={u.uid}
                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/30"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {u.displayName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      <span>{u.accountId || u.uid.slice(0, 8)}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{u.gradeLevel || u.targetExam || 'Scholar'}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onInspectScholar(u)}
                      className="h-7 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Activity
                    </button>
                    <button
                      type="button"
                      onClick={() => onMessageScholarInbox(u)}
                      title="Message user's chat inbox"
                      className="h-7 w-7 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-950 inline-flex items-center justify-center hover:opacity-90 cursor-pointer"
                    >
                      <Send className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
