import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Activity,
  AlertTriangle,
  Lock,
  LogOut,
  Megaphone,
  MessageSquare,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type {
  Conversation,
  FriendRequest,
  SystemAnnouncement,
} from '../../src/types/study';
import {
  lockAdminDesktop,
  verifyAdminUnlockStatus,
} from './adminApi';
import { AdminTitleBar } from './components/AdminTitleBar';
import { BroadcastsView } from './components/BroadcastsView';
import { ChatInboxesView } from './components/ChatInboxesView';
import { OverviewActivityView } from './components/OverviewActivityView';
import { PasswordGate } from './components/PasswordGate';
import { ScholarsDirectoryView } from './components/ScholarsDirectoryView';
import {
  ADMIN_EMAIL,
  adminAuth,
  ensureAdminDirectConversation,
  isVerifiedAdminUser,
  signOutAdminFirebase,
  subscribeAllConversations,
  subscribeAllUsers,
  subscribeAnnouncementsAdmin,
  subscribeRecentFriendRequestsAdmin,
  testFirestoreConnection,
  type AdminUserRecord,
} from './firebaseAdminClient';

type AdminTab = 'overview' | 'scholars' | 'inboxes' | 'broadcasts';

function readInitialTheme(): 'light' | 'dark' {
  try {
    const saved = window.localStorage.getItem('epique_admin_theme');
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore storage errors
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(readInitialTheme);
  const [checkingUnlock, setCheckingUnlock] = useState(true);
  const [desktopUnlocked, setDesktopUnlocked] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [announcements, setAnnouncements] = useState<SystemAnnouncement[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [connectionOk, setConnectionOk] = useState<boolean>(true);

  const [selectedUser, setSelectedUser] = useState<AdminUserRecord | null>(null);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem('epique_admin_theme', theme);
    } catch {
      // ignore
    }
    window.EpiqueAdminDesktop?.setSystemTheme?.(theme);
  }, [theme]);

  useEffect(() => {
    let active = true;
    verifyAdminUnlockStatus()
      .then((res) => {
        if (!active) return;
        setDesktopUnlocked(res.unlocked);
      })
      .finally(() => {
        if (active) setCheckingUnlock(false);
      });

    const unsubAuth = onAuthStateChanged(adminAuth, (user) => {
      if (!active) return;
      setFirebaseUser(user);
      setAuthReady(true);
    });

    return () => {
      active = false;
      unsubAuth();
    };
  }, []);

  const firebaseVerified = isVerifiedAdminUser(firebaseUser);
  const fullyAuthenticated = desktopUnlocked && firebaseVerified;

  useEffect(() => {
    if (!fullyAuthenticated) {
      setUsers([]);
      setConversations([]);
      setFriendRequests([]);
      setAnnouncements([]);
      setLoadingData(false);
      return;
    }

    let active = true;
    setLoadingData(true);
    setSyncError(null);

    testFirestoreConnection().then((ok) => {
      if (active) setConnectionOk(ok);
    });

    const onSubError = (err: Error) => {
      if (!active) return;
      setSyncError(err.message);
      setLoadingData(false);
    };

    const unsubUsers = subscribeAllUsers((items) => {
      if (!active) return;
      setUsers(items);
      setLoadingData(false);
    }, onSubError);

    const unsubConvs = subscribeAllConversations((items) => {
      if (!active) return;
      setConversations(items);
    }, onSubError);

    const unsubRequests = subscribeRecentFriendRequestsAdmin((items) => {
      if (!active) return;
      setFriendRequests(items);
    }, onSubError);

    const unsubAnnouncements = subscribeAnnouncementsAdmin((items) => {
      if (!active) return;
      setAnnouncements(items);
    }, onSubError);

    return () => {
      active = false;
      unsubUsers();
      unsubConvs();
      unsubRequests();
      unsubAnnouncements();
    };
  }, [fullyAuthenticated]);

  const handleLockConsole = async () => {
    await lockAdminDesktop();
    setDesktopUnlocked(false);
    setSelectedUser(null);
    setActiveConvId(null);
  };

  const handleSignOutFirebase = async () => {
    await signOutAdminFirebase();
    setSelectedUser(null);
    setActiveConvId(null);
  };

  const handleMessageScholarInbox = async (user: AdminUserRecord) => {
    setSyncError(null);
    try {
      const convId = await ensureAdminDirectConversation(user);
      setActiveConvId(convId);
      setActiveTab('inboxes');
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Unable to open direct chat inbox.',
      );
    }
  };

  const handleInspectScholar = (user: AdminUserRecord) => {
    setSelectedUser(user);
    setActiveTab('scholars');
  };

  const handleOpenConversation = (convId: string) => {
    setActiveConvId(convId);
    setActiveTab('inboxes');
  };

  const onlineCount = users.filter((u) => u.isOnlineNow).length;

  const navItems: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'overview', label: 'Activity Overview', icon: Activity },
    { id: 'scholars', label: 'Scholars & Progress', icon: Users, badge: users.length },
    { id: 'inboxes', label: 'Chat Inboxes & Monitor', icon: MessageSquare, badge: conversations.length },
    { id: 'broadcasts', label: 'Broadcasts & Dispatch', icon: Megaphone, badge: announcements.length },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] dark:bg-[#0B0D11] text-slate-900 dark:text-slate-100">
      <AdminTitleBar
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      />

      {checkingUnlock || !authReady ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Initializing secure admin session...
          </div>
        </div>
      ) : !fullyAuthenticated ? (
        <PasswordGate
          desktopUnlocked={desktopUnlocked}
          firebaseVerified={firebaseVerified}
          currentEmail={firebaseUser?.email}
          onDesktopUnlocked={() => setDesktopUnlocked(true)}
          onFirebaseVerified={() => {
            setFirebaseUser(adminAuth.currentUser);
          }}
        />
      ) : (
        <div className="flex-1 flex min-h-0">
          {/* Fixed Left Sidebar */}
          <aside className="w-60 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101319] flex flex-col justify-between p-3">
            <div className="space-y-4">
              <div className="px-2.5 pt-1">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Console Unlocked</span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-code-mono truncate mt-0.5">
                  {onlineCount} online · {users.length} scholars
                </div>
              </div>

              <nav className="space-y-1" aria-label="Admin sections">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`nav-${item.id}`}
                      onClick={() => setActiveTab(item.id)}
                      className={`w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center justify-between gap-2 cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5 truncate">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.badge === 'number' && (
                        <span
                          className={`text-[10px] font-code-mono px-1.5 py-0.5 rounded ${
                            active
                              ? 'bg-white/20 text-white dark:bg-slate-900/15 dark:text-slate-950'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="px-2">
                <div className="text-[11px] font-semibold text-slate-900 dark:text-white truncate">
                  Epique Admin
                </div>
                <div className="text-[10px] font-code-mono text-slate-500 dark:text-slate-400 truncate">
                  {firebaseUser?.email || ADMIN_EMAIL}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="lock-console-btn"
                  onClick={handleLockConsole}
                  className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Lock className="w-3 h-3" />
                  <span>Lock</span>
                </button>
                <button
                  type="button"
                  data-testid="signout-firebase-btn"
                  onClick={handleSignOutFirebase}
                  className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          </aside>

          {/* Main Workspace */}
          <main className="flex-1 min-w-0 overflow-y-auto p-6 space-y-5">
            {(!connectionOk || syncError) && (
              <div
                role="alert"
                className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2.5"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {syncError || 'Firestore connection is offline. Live updates may be delayed.'}
                </span>
              </div>
            )}

            {activeTab === 'overview' && (
              <OverviewActivityView
                users={users}
                conversations={conversations}
                friendRequests={friendRequests}
                loading={loadingData}
                onInspectScholar={handleInspectScholar}
                onMessageScholarInbox={handleMessageScholarInbox}
                onOpenConversation={handleOpenConversation}
              />
            )}

            {activeTab === 'scholars' && (
              <ScholarsDirectoryView
                users={users}
                selectedUser={selectedUser}
                onSelectUser={setSelectedUser}
                onMessageChatInbox={handleMessageScholarInbox}
              />
            )}

            {activeTab === 'inboxes' && (
              <ChatInboxesView
                users={users}
                conversations={conversations}
                activeConvId={activeConvId}
                onSelectConvId={setActiveConvId}
              />
            )}

            {activeTab === 'broadcasts' && (
              <BroadcastsView users={users} announcements={announcements} />
            )}
          </main>
        </div>
      )}
    </div>
  );
}
