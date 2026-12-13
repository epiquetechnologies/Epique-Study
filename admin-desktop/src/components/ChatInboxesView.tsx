import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  MessageSquarePlus,
  Search,
  Send,
  Shield,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { Conversation, ConversationMessage } from '../../../src/types/study';
import {
  adminAuth,
  ensureAdminDirectConversation,
  moderateConversationMessageAdmin,
  sendAdminChatMessage,
  sendUserInboxDispatch,
  subscribeConversationMessagesAdmin,
  type AdminUserRecord,
} from '../firebaseAdminClient';

interface ChatInboxesViewProps {
  users: AdminUserRecord[];
  conversations: Conversation[];
  activeConvId: string | null;
  onSelectConvId: (id: string | null) => void;
}

export const ChatInboxesView: React.FC<ChatInboxesViewProps> = ({
  users,
  conversations,
  activeConvId,
  onSelectConvId,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | 'direct' | 'group' | 'admin'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [msgError, setMsgError] = useState<string | null>(null);

  const [draftText, setDraftText] = useState('');
  const [sending, setSending] = useState(false);
  const [mirrorDispatch, setMirrorDispatch] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [showNewDmModal, setShowNewDmModal] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [startingDmUid, setStartingDmUid] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const adminUid = adminAuth.currentUser?.uid || '';

  const userByUid = useMemo(() => {
    const map = new Map<string, AdminUserRecord>();
    for (const u of users) map.set(u.uid, u);
    return map;
  }, [users]);

  const describeConversation = (conv: Conversation) => {
    if (conv.type === 'group') {
      return {
        title: conv.name || 'Study Circle',
        subtitle: `${conv.memberUids.length} members · ${conv.subject || 'Group'}`,
      };
    }
    const memberNames = conv.memberUids
      .filter((uid) => uid !== adminUid)
      .map(
        (uid) =>
          conv.memberDetails?.[uid]?.displayName ||
          userByUid.get(uid)?.displayName ||
          uid.slice(0, 8),
      );
    const title =
      memberNames.length > 0
        ? conv.memberUids.includes(adminUid)
          ? `Admin <-> ${memberNames.join(', ')}`
          : memberNames.join(' <-> ')
        : conv.name || 'Direct Inbox';
    return {
      title,
      subtitle: conv.memberUids.includes(adminUid) ? 'Admin Direct Channel' : 'Scholar Direct Chat',
    };
  };

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conversations
      .filter((c) => {
        if (filterMode === 'direct') return c.type === 'direct';
        if (filterMode === 'group') return c.type === 'group';
        if (filterMode === 'admin') return c.memberUids.includes(adminUid);
        return true;
      })
      .filter((c) => {
        if (!q) return true;
        const meta = describeConversation(c);
        return (
          meta.title.toLowerCase().includes(q) ||
          (c.lastMessage?.content || '').toLowerCase().includes(q) ||
          c.memberUids.some((u) => u.toLowerCase().includes(q))
        );
      });
  }, [conversations, filterMode, searchQuery, adminUid, userByUid]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || null,
    [conversations, activeConvId],
  );

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    setLoadingMsgs(true);
    setMsgError(null);
    const unsub = subscribeConversationMessagesAdmin(
      activeConvId,
      (items) => {
        setMessages(items);
        setLoadingMsgs(false);
      },
      (err) => {
        setMsgError(err.message);
        setLoadingMsgs(false);
      },
    );
    return unsub;
  }, [activeConvId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeConvId]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || !draftText.trim()) return;
    setSending(true);
    setStatusNotice(null);
    setMsgError(null);
    const content = draftText.trim();
    try {
      await sendAdminChatMessage(activeConversation.id, content, {
        role: 'system',
        senderName: 'Epique Admin',
      });

      if (mirrorDispatch && activeConversation.type === 'direct') {
        const recipients = activeConversation.memberUids.filter((u) => u !== adminUid);
        const targets = recipients.length > 0 ? recipients : [adminUid];
        await Promise.all(
          targets.map((uid) =>
            sendUserInboxDispatch(uid, {
              title: 'New Message from Epique Admin',
              body: content.slice(0, 1800),
              type: 'admin_broadcast',
            }).catch(() => {}),
          ),
        );
      }

      setDraftText('');
      setStatusNotice('Sent to chat inbox.');
      setTimeout(() => setStatusNotice(null), 2500);
    } catch (err) {
      setMsgError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleModerate = async (messageId: string) => {
    if (!activeConversation) return;
    try {
      await moderateConversationMessageAdmin(activeConversation.id, messageId);
    } catch (err) {
      setMsgError(err instanceof Error ? err.message : 'Failed to remove message.');
    }
  };

  const handleStartDirectInbox = async (user: AdminUserRecord) => {
    setStartingDmUid(user.uid);
    try {
      const convId = await ensureAdminDirectConversation(user);
      setShowNewDmModal(false);
      setPickerSearch('');
      onSelectConvId(convId);
    } catch (err) {
      setMsgError(err instanceof Error ? err.message : 'Could not open direct chat.');
    } finally {
      setStartingDmUid(null);
    }
  };

  const pickerUsers = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return users
      .filter(
        (u) =>
          !q ||
          u.displayName.toLowerCase().includes(q) ||
          (u.accountId || '').toLowerCase().includes(q) ||
          u.uid.toLowerCase().includes(q),
      )
      .slice(0, 40);
  }, [users, pickerSearch]);

  const activeMeta = activeConversation ? describeConversation(activeConversation) : null;

  return (
    <div className="bg-white dark:bg-[#13161D] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 h-[calc(100vh-146px)] min-h-[560px]">
      {/* Left Conversation List */}
      <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col min-h-0">
        <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              Chat Threads ({filteredConversations.length})
            </span>
            <button
              type="button"
              data-testid="new-direct-inbox-btn"
              onClick={() => setShowNewDmModal(true)}
              className="h-8 px-2.5 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 whitespace-nowrap cursor-pointer"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>Message User</span>
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats or participants..."
              className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B0D11] text-[11px]">
            {(['all', 'direct', 'group', 'admin'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterMode(tab)}
                className={`flex-1 py-1 rounded-md font-medium whitespace-nowrap cursor-pointer ${
                  filterMode === tab
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tab === 'all'
                  ? 'All'
                  : tab === 'direct'
                    ? 'Direct'
                    : tab === 'group'
                      ? 'Groups'
                      : 'Admin DMs'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
          {filteredConversations.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No conversations found. Click "Message User" to open a user's chat inbox.
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const meta = describeConversation(conv);
              const selected = conv.id === activeConvId;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => onSelectConvId(conv.id)}
                  className={`w-full px-3.5 py-3 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'bg-slate-100 dark:bg-slate-800/70'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {meta.title}
                    </span>
                    <span className="text-[10px] font-code-mono text-slate-400 shrink-0">
                      {new Date(conv.updatedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {conv.lastMessage?.content
                      ? `${conv.lastMessage.senderName || 'Scholar'}: ${conv.lastMessage.content}`
                      : meta.subtitle}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Active Message Monitor & Composer */}
      <div className="lg:col-span-8 flex flex-col min-h-0">
        {!activeConversation || !activeMeta ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <Users className="w-8 h-8 text-slate-300 dark:text-slate-700 mb-3" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Select a Conversation or Message a User
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1 mb-4">
              Monitor any direct chat or study group in real time, moderate messages, or send a
              direct message straight into a scholar&apos;s chat inbox.
            </p>
            <button
              type="button"
              onClick={() => setShowNewDmModal(true)}
              className="h-9 px-4 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-xs font-semibold inline-flex items-center gap-2 hover:opacity-90 cursor-pointer"
            >
              <MessageSquarePlus className="w-4 h-4" />
              <span>Message Any User&apos;s Chat Inbox</span>
            </button>
          </div>
        ) : (
          <>
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {activeMeta.title}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {activeMeta.subtitle} · ID: <span className="font-code-mono">{activeConversation.id}</span>
                </p>
              </div>
              <span className="text-[11px] font-code-mono text-slate-500 dark:text-slate-400 shrink-0">
                {messages.length} msgs
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50 dark:bg-[#0B0D11]/50">
              {msgError && (
                <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-2.5 text-xs text-red-700 dark:text-red-300">
                  {msgError}
                </div>
              )}

              {loadingMsgs && messages.length === 0 ? (
                <div className="text-xs text-slate-500 text-center py-8">Loading thread...</div>
              ) : messages.length === 0 ? (
                <div className="text-xs text-slate-500 text-center py-8">
                  No messages yet. Send the first message below.
                </div>
              ) : (
                messages.map((m) => {
                  const isAdminMsg = m.senderUid === adminUid || m.role === 'system';
                  return (
                    <div
                      key={m.id}
                      className={`group flex flex-col ${isAdminMsg ? 'items-end' : 'items-start'}`}
                    >
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {m.senderName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-code-mono">
                          {new Date(m.createdAt).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {!m.deletedForAll && (
                          <button
                            type="button"
                            onClick={() => handleModerate(m.id)}
                            title="Remove message for everyone"
                            className="opacity-0 group-hover:opacity-100 text-red-600 dark:text-red-400 hover:underline inline-flex items-center gap-0.5 ml-1 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>

                      <div
                        className={`max-w-[78%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed border ${
                          m.deletedForAll
                            ? 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400 italic'
                            : isAdminMsg
                              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 border-transparent'
                              : 'bg-white dark:bg-[#13161D] text-slate-900 dark:text-slate-100 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">{m.content}</p>

                        {m.poll && (
                          <div className="mt-2 pt-2 border-t border-slate-200/30 space-y-1">
                            <div className="font-semibold">Poll: {m.poll.question}</div>
                            {m.poll.options.map((opt) => (
                              <div
                                key={opt.id}
                                className="flex items-center justify-between gap-4 text-[11px] opacity-85"
                              >
                                <span>{opt.text}</span>
                                <span className="font-code-mono">{opt.voterUids.length} votes</span>
                              </div>
                            ))}
                          </div>
                        )}

                        {m.attachments && m.attachments.length > 0 && (
                          <div className="mt-2 pt-2 border-t border-slate-200/30 space-y-1">
                            {m.attachments.map((att) => (
                              <div
                                key={att.id}
                                className="flex items-center justify-between gap-3 text-[11px]"
                              >
                                <span className="truncate">{att.name}</span>
                                {att.dataBase64 && (
                                  <a
                                    href={att.dataBase64}
                                    download={att.name}
                                    className="inline-flex items-center gap-1 underline shrink-0"
                                  >
                                    <Download className="w-3 h-3" />
                                    <span>Save</span>
                                  </a>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={endRef} />
            </div>

            {/* Composer */}
            <form
              onSubmit={handleSend}
              className="p-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2 bg-white dark:bg-[#13161D]"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" />
                  <span>Sending as Epique Admin</span>
                </span>
                <div className="flex items-center gap-3">
                  {activeConversation.type === 'direct' && (
                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={mirrorDispatch}
                        onChange={(e) => setMirrorDispatch(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>Also send Dispatch Inbox alert</span>
                    </label>
                  )}
                  {statusNotice && (
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                      {statusNotice}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-end gap-2">
                <textarea
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend(e);
                    }
                  }}
                  rows={2}
                  placeholder="Write a message to this chat inbox (Enter to send, Shift+Enter for new line)..."
                  className="flex-1 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-900 dark:focus:ring-white resize-none"
                />
                <button
                  type="submit"
                  disabled={sending || !draftText.trim()}
                  className="h-10 px-4 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-45 shrink-0 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sending ? 'Sending...' : 'Send'}</span>
                </button>
              </div>
            </form>
          </>
        )}
      </div>

      {/* Scholar Picker Modal */}
      {showNewDmModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#13161D] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Message User&apos;s Chat Inbox
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Select any scholar to open or start a direct chat inbox thread
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewDmModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-slate-200 dark:border-slate-800">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Search scholar name or ID..."
                  autoFocus
                  className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white focus:outline-none"
                />
              </div>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
              {pickerUsers.map((u) => (
                <button
                  key={u.uid}
                  type="button"
                  disabled={startingDmUid === u.uid}
                  onClick={() => handleStartDirectInbox(u)}
                  className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 disabled:opacity-50 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {u.displayName}
                    </div>
                    <div className="text-[11px] text-slate-500 font-code-mono truncate">
                      {u.accountId || u.uid.slice(0, 12)} · {u.gradeLevel || 'Scholar'}
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-slate-900 dark:text-white shrink-0">
                    {startingDmUid === u.uid ? 'Opening...' : 'Open Inbox'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
