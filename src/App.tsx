import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  Home,
  LogIn,
  Moon,
  Settings,
  Sparkles,
  Sun,
  Trophy,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  createDirectConversation,
  createHighlightInFirestore,
  createMessageInFirestore,
  deleteCourseInFirestore,
  deleteHighlightInFirestore,
  fetchCourseMessagesFromFirestore,
  fetchUserHighlightsFromFirestore,
  respondToFriendRequest,
  signInWithEmailPassword,
  signInWithGoogle,
  signOutFirebase,
  signUpWithEmailPassword,
  subscribeIncomingFriendRequests,
  subscribeLeaderboard,
  subscribeOutgoingFriendRequests,
  subscribeUserCourses,
  subscribeUserFriends,
  syncLeaderboardInFirestore,
  testFirestoreConnection,
  updateCourseMetadataInFirestore,
  updateUserPresence,
  updateUserProfileFields,
  upsertCourseInFirestore,
  upsertUserProfileInFirestore,
} from './firebase';
import {
  SEED_COURSES,
  SEED_HIGHLIGHTS,
  SEED_LEADERBOARD,
  SEED_MESSAGES,
} from './data/seedCourses';
import { getSubjectArtwork } from './data/subjectArtwork';
import type {
  AppSettings,
  ChatAttachment,
  Course,
  FriendEntry,
  FriendRequest,
  HighlightColor,
  HighlightNote,
  KeywordDefinition,
  LeaderboardEntry,
  NavSection,
  ReferenceImage,
  ScholarDirectoryEntry,
  SharedStudyResource,
  StudyMessage,
  StudyWidget,
  SyllabusBoard,
  TextbookSubtopic,
  UserProfile,
} from './types/study';
import {
  computeUpdatedStreak,
  computeXpGain,
  getEffectiveStreakDays,
  mergeDailyXpHistory,
  mergeWeeklyStudyDays,
} from './utils/analytics';
import { isImageAvatar } from './utils/avatar';
import { normalizeDiagramSpec } from './utils/diagramEngine';
import { prefetchAllCoverAssets } from './utils/offlineAssets';
import { buildOfflineTutorFallback } from './utils/offlineTutorFallback';
import {
  clearOfflineCache,
  DEFAULT_SETTINGS,
  deleteCourseOffline,
  deleteHighlightOffline,
  getAllCoursesOffline,
  getAllHighlightsOffline,
  getMessagesForCourseOffline,
  getMetaOffline,
  getWhiteboardSnapshotOffline,
  loadLocalProfileSnapshot,
  saveCourseOffline,
  saveCoursesOffline,
  saveHighlightOffline,
  saveLocalProfileSnapshot,
  saveMessageOffline,
  saveMetaOffline,
  saveWhiteboardSnapshotOffline,
} from './utils/offlineDb';
import { apiUrl, isNativeStandaloneApp } from './utils/api';
import { nativeTutorRequest } from './utils/mobileServices';
import { AnalyticsProfileView } from './components/AnalyticsProfileView';
import { AuthModal, type EmailSignupDetails } from './components/AuthModal';
import { BetaAccessGate } from './components/BetaAccessGate';
import { BrandLogo } from './components/BrandLogo';
import { CommunityView } from './components/CommunityView';
import { DesktopTitleBar } from './components/DesktopTitleBar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeView } from './components/HomeView';
import { LeaderboardView } from './components/LeaderboardView';
import { OfflineIndicator } from './components/PWAInstallButton';
import { ProfileEditModal } from './components/ProfileEditModal';
import { ScholarProfileModal } from './components/ScholarProfileModal';
import { SettingsModal } from './components/SettingsModal';
import { ShareResourceModal } from './components/ShareResourceModal';
import { TutorStudioView } from './components/TutorStudioView';

export class TutorBusyError extends Error {
  temporaryBusy = true;
  retryAfterMs: number;
  constructor(message: string, retryAfterMs = 6000) {
    super(message);
    this.name = 'TutorBusyError';
    this.retryAfterMs = retryAfterMs;
  }
}

const NEW_SESSION_ID = '__new_session__';
const SWIPE_ORDER: NavSection[] = ['home', 'studio', 'community', 'ranks', 'profile'];
const GUEST_TRIAL_MS = 5 * 60 * 1000;
const LS_BETA_TOKEN = 'epique_beta_token';
const LS_BETA_CODE_HASH = 'epique_beta_code_hash';
const LS_BETA_TRIAL_AT = 'epique_beta_trial_started_at';

function readStorageSafe(key: string): string {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) || '' : '';
  } catch {
    return '';
  }
}

function writeStorageSafe(key: string, val: string) {
  try {
    if (typeof localStorage !== 'undefined') {
      if (val) localStorage.setItem(key, val);
      else localStorage.removeItem(key);
    }
  } catch {
    // ignore storage quota errors
  }
}

function formatCompactCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function createDefaultGuestProfile(): UserProfile {
  const now = Date.now();
  return {
    uid: 'guest_scholar',
    displayName: 'Guest Scholar',
    themePreference: 'light',
    xp: 0,
    streakDays: 0,
    studyMinutes: 0,
    isGuest: true,
    createdAt: now,
    updatedAt: now,
  };
}

function deriveFallbackTitle(subject: string, prompt: string): string {
  const cleaned = prompt
    .replace(/^\[[^\]]+\]\s*/, '')
    .replace(/\s+/g, ' ')
    .replace(/[?.!]+$/, '')
    .trim();
  if (!cleaned) return `${subject} Studio Session`;
  if (cleaned.length <= 42) return cleaned;
  return `${cleaned.slice(0, 39).trim()}...`;
}

async function parseJsonSafe<T>(resp: Response): Promise<T> {
  const text = await resp.text();
  const trimmed = text.trimStart();
  if (!trimmed || trimmed.startsWith('<')) {
    throw new Error(
      resp.status >= 500
        ? 'The AI service timed out or is temporarily busy. Please tap Retry.'
        : 'Unexpected response from server. Please tap Retry.',
    );
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error('Could not read the AI tutor response. Please tap Retry.');
  }
}

export default function App() {
  const [section, setSection] = useState<NavSection>('home');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [profile, setProfile] = useState<UserProfile>(() => {
    const saved = loadLocalProfileSnapshot();
    if (!saved) return createDefaultGuestProfile();
    return {
      ...saved,
      streakDays: getEffectiveStreakDays(saved.streakDays, saved.lastStreakDate),
    };
  });
  const [courses, setCourses] = useState<Course[]>(SEED_COURSES);
  const [activeCourseId, setActiveCourseId] = useState<string>(NEW_SESSION_ID);
  const [draftSubject, setDraftSubject] = useState<string>('Mathematics');
  const [messagesByCourse, setMessagesByCourse] = useState<Record<string, StudyMessage[]>>(
    SEED_MESSAGES,
  );
  const [highlights, setHighlights] = useState<HighlightNote[]>(SEED_HIGHLIGHTS);
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>(SEED_LEADERBOARD);
  const [hasRemoteLeaderboard, setHasRemoteLeaderboard] = useState(false);
  const [whiteboardSnapshots, setWhiteboardSnapshots] = useState<Record<string, string | null>>({});
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [heroSending, setHeroSending] = useState(false);
  const [heroError, setHeroError] = useState<string | null>(null);
  const [reminderBanner, setReminderBanner] = useState<string | null>(null);
  const [betaToken, setBetaToken] = useState<string>(() => readStorageSafe(LS_BETA_TOKEN));
  const [betaCodeHash, setBetaCodeHash] = useState<string>(() => readStorageSafe(LS_BETA_CODE_HASH));
  const [trialStartedAt, setTrialStartedAt] = useState<number>(() => {
    const raw = Number(readStorageSafe(LS_BETA_TRIAL_AT));
    return Number.isFinite(raw) && raw > 0 ? raw : 0;
  });
  const [serverTrialExpired, setServerTrialExpired] = useState(false);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [shareModalResource, setShareModalResource] = useState<SharedStudyResource | null>(null);
  const [profileEditOpen, setProfileEditOpen] = useState(false);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'signin' | 'signup'>('signin');
  const [authModalSubtitle, setAuthModalSubtitle] = useState<string | undefined>(undefined);
  const [incomingFriendRequests, setIncomingFriendRequests] = useState<FriendRequest[]>([]);
  const [outgoingFriendRequests, setOutgoingFriendRequests] = useState<FriendRequest[]>([]);
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [selectedScholar, setSelectedScholar] = useState<ScholarDirectoryEntry | null>(null);
  const [communityTargetConvId, setCommunityTargetConvId] = useState<string | null>(null);

  const touchStartRef = useRef<{ x: number; y: number; insideBoard: boolean } | null>(null);
  const solvedWidgetIdsRef = useRef<Set<string>>(new Set());
  const profileRef = useRef<UserProfile>(profile);
  const coursesRef = useRef<Course[]>(courses);
  const settingsRef = useRef<AppSettings>(settings);
  const betaTokenRef = useRef<string>(betaToken);
  const betaCodeHashRef = useRef<string>(betaCodeHash);
  const pendingSignupProfileRef = useRef<{
    displayName: string;
    gradeLevel: string;
    targetExam: SyllabusBoard;
    betaToken?: string;
    betaCodeHash?: string;
  } | null>(null);

  useEffect(() => {
    betaTokenRef.current = betaToken;
  }, [betaToken]);

  useEffect(() => {
    betaCodeHashRef.current = betaCodeHash;
  }, [betaCodeHash]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    coursesRef.current = courses;
  }, [courses]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    const isDark = settings.theme === 'dark';
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#0B0B0D' : '#F4F4F6');
    }
    if (typeof window !== 'undefined' && window.EpiqueAndroid?.setSystemTheme) {
      try {
        window.EpiqueAndroid.setSystemTheme(isDark);
      } catch {
        // ignore
      }
    }
    if (typeof window !== 'undefined' && window.EpiqueDesktop?.setSystemTheme) {
      try {
        window.EpiqueDesktop.setSystemTheme(isDark);
      } catch {
        // ignore
      }
    }
  }, [settings.theme]);

  // Keep locked chat viewports exact on Android WebView / mobile browsers when keyboard opens/closes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncViewportHeight = () => {
      const h = window.visualViewport?.height || window.innerHeight;
      if (h > 0) {
        document.documentElement.style.setProperty('--app-vh', `${Math.round(h)}px`);
      }
    };
    syncViewportHeight();
    window.addEventListener('resize', syncViewportHeight, { passive: true });
    window.visualViewport?.addEventListener('resize', syncViewportHeight);
    window.visualViewport?.addEventListener('scroll', syncViewportHeight);
    return () => {
      window.removeEventListener('resize', syncViewportHeight);
      window.visualViewport?.removeEventListener('resize', syncViewportHeight);
      window.visualViewport?.removeEventListener('scroll', syncViewportHeight);
    };
  }, []);

  // Android Native Hardware Back Button Handler
  useEffect(() => {
    window.__epiqueHandleAndroidBack = () => {
      if (selectedScholar) {
        setSelectedScholar(null);
        return true;
      }
      if (authModalOpen) {
        setAuthModalOpen(false);
        return true;
      }
      if (settingsOpen) {
        setSettingsOpen(false);
        return true;
      }
      if (profileEditOpen) {
        setProfileEditOpen(false);
        return true;
      }
      if (shareModalResource) {
        setShareModalResource(null);
        return true;
      }
      if (typeof window.__epiqueCloseActiveOverlay === 'function' && window.__epiqueCloseActiveOverlay()) {
        return true;
      }
      if (mobileChatOpen) {
        setMobileChatOpen(false);
        return true;
      }
      if (section !== 'home') {
        setSection('home');
        return true;
      }
      return false;
    };
    return () => {
      window.__epiqueHandleAndroidBack = null;
    };
  }, [selectedScholar, authModalOpen, settingsOpen, profileEditOpen, shareModalResource, mobileChatOpen, section]);

  // Hydrate offline IndexedDB & settings silently on startup
  useEffect(() => {
    let mounted = true;
    async function hydrate() {
      const savedSettings = await getMetaOffline<Partial<AppSettings>>('settings');
      if (mounted && savedSettings) {
        const resolvedBoardRatio =
          typeof savedSettings.boardUsageRatio === 'number'
            ? savedSettings.boardUsageRatio
            : savedSettings.autoDrawDiagrams === false
              ? 0
              : 35;
        setSettings({
          ...DEFAULT_SETTINGS,
          ...savedSettings,
          boardUsageRatio: resolvedBoardRatio,
        });
      }

      const seedVersion = await getMetaOffline<string>('seed_version');
      const cachedCourses = await getAllCoursesOffline();
      if (mounted && cachedCourses.length > 0 && seedVersion === 'v6_code_runner') {
        setCourses(cachedCourses.sort((a, b) => b.updatedAt - a.updatedAt));
      } else {
        await saveCoursesOffline(SEED_COURSES);
        for (const list of Object.values(SEED_MESSAGES)) {
          for (const m of list) {
            await saveMessageOffline(m);
          }
        }
        await saveMetaOffline('seed_version', 'v6_code_runner');
        if (mounted) {
          setCourses(SEED_COURSES);
        }
      }

      const cachedHighlights = await getAllHighlightsOffline();
      if (mounted && cachedHighlights.length > 0) {
        setHighlights(cachedHighlights);
      } else {
        for (const hl of SEED_HIGHLIGHTS) {
          await saveHighlightOffline(hl);
        }
      }
    }
    hydrate();
    testFirestoreConnection();
    prefetchAllCoverAssets(SEED_COURSES.map((c) => c.coverImage)).catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  // Online presence heartbeats for Community scholars
  useEffect(() => {
    if (profile.isGuest || !profile.uid) return;
    updateUserPresence(profile.uid, profile.accountId, true).catch(() => {});

    const handleVisibility = () => {
      updateUserPresence(profile.uid, profile.accountId, document.visibilityState === 'visible').catch(() => {});
    };
    const handleUnload = () => {
      updateUserPresence(profile.uid, profile.accountId, false).catch(() => {});
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handleUnload);
    window.addEventListener('beforeunload', handleUnload);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handleUnload);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, [profile.isGuest, profile.uid, profile.accountId]);

  // Reconcile stored Beta token against server on mount (preserves offline usability)
  useEffect(() => {
    if (!betaToken || isNativeStandaloneApp()) return;
    if (betaToken.startsWith('native_beta:')) {
      // Offline / standalone APK token - keep valid
      return;
    }
    fetch(apiUrl('/api/beta/status'), {
      headers: {
        'x-beta-token': betaToken,
        ...(!profile.isGuest ? { 'x-user-uid': profile.uid } : {}),
      },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            unlocked?: boolean;
            trialStartedAt?: number | null;
            trialExpired?: boolean;
          } | null,
        ) => {
          if (!data) return;
          if (!data.unlocked && profile.isGuest && !data.trialExpired) {
            setBetaToken('');
            setBetaCodeHash('');
            setTrialStartedAt(0);
            writeStorageSafe(LS_BETA_TOKEN, '');
            writeStorageSafe(LS_BETA_CODE_HASH, '');
            writeStorageSafe(LS_BETA_TRIAL_AT, '');
            return;
          }
          if (typeof data.trialStartedAt === 'number' && data.trialStartedAt > 0) {
            setTrialStartedAt(data.trialStartedAt);
            writeStorageSafe(LS_BETA_TRIAL_AT, String(data.trialStartedAt));
          }
          if (data.trialExpired) {
            setServerTrialExpired(true);
          }
        },
      )
      .catch(() => {});
  }, [betaToken, profile.isGuest, profile.uid]);

  // Live 5-minute Guest Beta trial countdown tick
  useEffect(() => {
    if (!profile.isGuest || !betaToken || !trialStartedAt) return;
    setNowTick(Date.now());
    const id = window.setInterval(() => {
      setNowTick(Date.now());
    }, 5000);
    return () => window.clearInterval(id);
  }, [profile.isGuest, betaToken, trialStartedAt]);



  const handleCommunityAiQuery = useCallback(
    async (
      prompt: string,
      context?: { subject?: string; syllabus?: SyllabusBoard },
    ): Promise<{ text: string }> => {
      if (isNativeStandaloneApp()) {
        const nativePayload = await nativeTutorRequest({
          prompt,
          subject: context?.subject || 'General',
          syllabus: context?.syllabus || settingsRef.current.syllabus,
          gradeLevel: profileRef.current.gradeLevel,
          toneRatio: settingsRef.current.toneRatio ?? 35,
          autoDrawDiagrams: false,
          boardUsageRatio: 0,
        });
        return {
          text:
            (typeof nativePayload.replyMarkdown === 'string' && nativePayload.replyMarkdown) ||
            'Study guidance processed.',
        };
      }

      const resp = await fetch(apiUrl('/api/ai/tutor'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(betaTokenRef.current ? { 'x-beta-token': betaTokenRef.current } : {}),
          ...(!profileRef.current.isGuest ? { 'x-user-uid': profileRef.current.uid } : {}),
        },
        body: JSON.stringify({
          prompt,
          subject: context?.subject || 'General',
          syllabus: context?.syllabus || settingsRef.current.syllabus,
          gradeLevel: profileRef.current.gradeLevel,
          toneRatio: settingsRef.current.toneRatio ?? 35,
          aiReliabilityMode: settingsRef.current.aiReliabilityMode || 'adaptive',
          autoDrawDiagrams: false,
          boardUsageRatio: 0,
        }),
      });
      const data = await parseJsonSafe<{
        replyMarkdown?: string;
        text?: string;
        error?: string;
      }>(resp);
      if (!resp.ok) {
        throw new Error(data.error || 'Epique AI Tutor is temporarily unavailable.');
      }
      return { text: data.replyMarkdown || data.text || 'Study guidance processed.' };
    },
    [],
  );

  useEffect(() => {
    let active = true;
    async function loadCourseData() {
      const msgs = await getMessagesForCourseOffline(activeCourseId);
      if (active && msgs.length > 0) {
        setMessagesByCourse((prev) => ({ ...prev, [activeCourseId]: msgs }));
      } else if (
        active &&
        !profileRef.current.isGuest &&
        activeCourseId !== NEW_SESSION_ID &&
        !activeCourseId.startsWith('seed_')
      ) {
        try {
          const remoteMsgs = await fetchCourseMessagesFromFirestore(
            profileRef.current.uid,
            activeCourseId,
          );
          if (active && remoteMsgs.length > 0) {
            setMessagesByCourse((prev) => ({ ...prev, [activeCourseId]: remoteMsgs }));
            for (const m of remoteMsgs) {
              saveMessageOffline(m);
            }
          }
        } catch {
          // Offline or unavailable
        }
      }
      const boardPng = await getWhiteboardSnapshotOffline(activeCourseId);
      if (active && boardPng) {
        setWhiteboardSnapshots((prev) => ({ ...prev, [activeCourseId]: boardPng }));
      }
    }
    loadCourseData();
    return () => {
      active = false;
    };
  }, [activeCourseId]);

  // Firebase Auth & Profile Sync
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      setAuthReady(true);
      if (!fbUser) {
        return;
      }

      const currentProfile = profileRef.current;
      const currentSettings = settingsRef.current;
      const currentCourses = coursesRef.current;
      const pendingSignup = pendingSignupProfileRef.current;
      pendingSignupProfileRef.current = null;

      const isDifferentUser = currentProfile.uid !== fbUser.uid;
      const guestCarryover = currentProfile.isGuest || !isDifferentUser;

      const hasLocalActivation = Boolean(
        pendingSignup?.betaToken ||
          pendingSignup?.betaCodeHash ||
          betaTokenRef.current ||
          betaCodeHashRef.current,
      );
      const effectiveCurrentStreak = getEffectiveStreakDays(
        currentProfile.streakDays,
        currentProfile.lastStreakDate,
      );
      const customAvatar = isImageAvatar(currentProfile.avatarUrl)
        ? currentProfile.avatarUrl
        : undefined;
      const candidateProfile: UserProfile = {
        uid: fbUser.uid,
        email: fbUser.email || undefined,
        accountId: !isDifferentUser ? currentProfile.accountId : undefined,
        displayName:
          pendingSignup?.displayName?.trim() ||
          (!isDifferentUser && currentProfile.displayName?.trim()
            ? currentProfile.displayName
            : fbUser.displayName || fbUser.email?.split('@')[0] || 'Scholar'),
        avatarUrl: !isDifferentUser
          ? customAvatar || fbUser.photoURL || undefined
          : fbUser.photoURL || undefined,
        bio: guestCarryover ? currentProfile.bio : undefined,
        gradeLevel:
          pendingSignup?.gradeLevel?.trim() ||
          (guestCarryover ? currentProfile.gradeLevel : undefined),
        targetExam:
          pendingSignup?.targetExam ||
          (guestCarryover ? currentProfile.targetExam : undefined),
        interests: guestCarryover ? currentProfile.interests : undefined,
        themePreference: currentSettings.theme,
        xp: guestCarryover ? currentProfile.xp : 0,
        dailyXpHistory: guestCarryover ? currentProfile.dailyXpHistory : undefined,
        streakDays: guestCarryover ? effectiveCurrentStreak : 0,
        lastStreakDate: guestCarryover ? currentProfile.lastStreakDate : undefined,
        weeklyStudyDays: guestCarryover ? currentProfile.weeklyStudyDays : undefined,
        studyMinutes: guestCarryover ? currentProfile.studyMinutes : 0,
        betaUnlocked: Boolean(currentProfile.betaUnlocked || hasLocalActivation),
        betaCodeHash:
          pendingSignup?.betaCodeHash || betaCodeHashRef.current || currentProfile.betaCodeHash,
        isGuest: false,
        createdAt: currentProfile.createdAt || Date.now(),
        updatedAt: Date.now(),
      };

      try {
        const syncedProfile = await upsertUserProfileInFirestore(candidateProfile, {
          preserveHighestMetrics: !pendingSignup,
        });
        const effectiveSynced: UserProfile = {
          ...syncedProfile,
          streakDays: getEffectiveStreakDays(syncedProfile.streakDays, syncedProfile.lastStreakDate),
        };
        profileRef.current = effectiveSynced;
        setProfile(effectiveSynced);
        saveLocalProfileSnapshot(effectiveSynced);
        if (effectiveSynced.betaUnlocked) {
          setServerTrialExpired(false);
          if (effectiveSynced.betaCodeHash && !betaCodeHashRef.current) {
            setBetaCodeHash(effectiveSynced.betaCodeHash);
            writeStorageSafe(LS_BETA_CODE_HASH, effectiveSynced.betaCodeHash);
          }
        }

        const cloudHighlights = await fetchUserHighlightsFromFirestore(fbUser.uid).catch(
          () => [] as HighlightNote[],
        );
        if (cloudHighlights.length > 0) {
          setHighlights((prev) => {
            const byId = new Map<string, HighlightNote>();
            for (const h of cloudHighlights) {
              byId.set(h.id, h);
              saveHighlightOffline(h);
            }
            for (const h of prev) {
              if (!byId.has(h.id)) byId.set(h.id, h);
            }
            return Array.from(byId.values()).sort((a, b) => b.createdAt - a.createdAt);
          });
        }

        await syncLeaderboardInFirestore({
          uid: effectiveSynced.uid,
          displayName: effectiveSynced.displayName,
          topSubject: currentCourses[0]?.subject || 'Mathematics',
          xp: effectiveSynced.xp,
          streakDays: effectiveSynced.streakDays,
          coursesCompleted: currentCourses.filter((c) => c.messageCount >= 2).length,
          updatedAt: Date.now(),
        });
      } catch {
        profileRef.current = candidateProfile;
        setProfile(candidateProfile);
        saveLocalProfileSnapshot(candidateProfile);
      }
    });
    return unsubAuth;
  }, []);

  // Live friend requests & friends list subscriptions
  useEffect(() => {
    if (!authReady || profile.isGuest || !profile.uid) {
      setIncomingFriendRequests([]);
      setOutgoingFriendRequests([]);
      setFriends([]);
      return;
    }
    const unsubIn = subscribeIncomingFriendRequests(
      profile.uid,
      (reqs) => setIncomingFriendRequests(reqs),
      (err) => console.warn('Incoming friend requests warning:', err.message),
    );
    const unsubOut = subscribeOutgoingFriendRequests(
      profile.uid,
      (reqs) => setOutgoingFriendRequests(reqs),
      (err) => console.warn('Outgoing friend requests warning:', err.message),
    );
    const unsubFriends = subscribeUserFriends(
      profile.uid,
      (list) => setFriends(list),
      (err) => console.warn('Friends sync warning:', err.message),
    );
    return () => {
      unsubIn();
      unsubOut();
      unsubFriends();
    };
  }, [authReady, profile.isGuest, profile.uid]);

  // World Leaderboard live subscription for ALL users once Firebase is ready
  useEffect(() => {
    if (!authReady) return;
    const unsubLb = subscribeLeaderboard(
      (remoteEntries) => {
        if (remoteEntries.length > 0) {
          setHasRemoteLeaderboard(true);
          setLeaderboardEntries(remoteEntries);
        }
      },
      (err) => console.warn('Leaderboard sync warning:', err.message),
    );
    return () => unsubLb();
  }, [authReady]);

  // Authenticated user's cloud courses listener
  useEffect(() => {
    if (!authReady || profile.isGuest) return;
    const unsubCourses = subscribeUserCourses(
      profile.uid,
      (remoteCourses) => {
        if (remoteCourses.length > 0) {
          const prev = coursesRef.current;
          const byId = new Map(prev.map((c) => [c.id, c]));
          for (const rc of remoteCourses) {
            const existing = byId.get(rc.id);
            byId.set(rc.id, {
              ...existing,
              ...rc,
              coverImage: rc.coverImage || existing?.coverImage || getSubjectArtwork(rc.subject),
            });
          }
          const merged = Array.from(byId.values()).sort((a, b) => b.updatedAt - a.updatedAt);
          coursesRef.current = merged;
          setCourses(merged);
          saveCoursesOffline(merged);
          prefetchAllCoverAssets(merged.map((c) => c.coverImage)).catch(() => {});
        }
      },
      (err) => console.warn('Course sync warning:', err.message),
    );
    return () => unsubCourses();
  }, [authReady, profile.isGuest, profile.uid]);

  const combinedLeaderboard = useMemo(() => {
    if (profile.isGuest && hasRemoteLeaderboard) {
      return leaderboardEntries;
    }
    const hasMe = leaderboardEntries.some((e) => e.uid === profile.uid);
    if (hasMe) return leaderboardEntries;
    const me: LeaderboardEntry = {
      uid: profile.uid,
      displayName: profile.displayName,
      topSubject: courses[0]?.subject || 'Mathematics',
      xp: profile.xp,
      streakDays: getEffectiveStreakDays(profile.streakDays, profile.lastStreakDate),
      coursesCompleted: courses.filter((c) => c.messageCount >= 2).length,
      updatedAt: Date.now(),
    };
    return [...leaderboardEntries, me];
  }, [leaderboardEntries, hasRemoteLeaderboard, profile, courses]);

  const draftCourse = useMemo<Course>(
    () => ({
      id: NEW_SESSION_ID,
      ownerId: profile.uid,
      title: 'New Study Session',
      subject: draftSubject,
      summary: `Fresh ${draftSubject} chat and live interactive whiteboard.`,
      coverImage: getSubjectArtwork(draftSubject),
      messageCount: 0,
      offlineCached: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }),
    [draftSubject, profile.uid],
  );

  const activeCourse = useMemo(
    () =>
      activeCourseId === NEW_SESSION_ID
        ? draftCourse
        : courses.find((c) => c.id === activeCourseId) ?? draftCourse,
    [activeCourseId, courses, draftCourse],
  );

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    setSettings(next);
    saveMetaOffline('settings', next);
    const currentProfile = profileRef.current;
    if (patch.theme && !currentProfile.isGuest) {
      updateUserProfileFields(currentProfile.uid, { themePreference: patch.theme }).catch(() => {});
    }
  }, []);

  const triggerStudyReminder = useCallback(async (isTest = false) => {
    const currentStreak = Math.max(
      1,
      getEffectiveStreakDays(profileRef.current.streakDays, profileRef.current.lastStreakDate),
    );
    const title = isTest ? 'Epique Study Studio · Reminder Preview' : 'Time for Your Daily Study Session';
    const body = isTest
      ? `Daily reminder works cleanly! Keep your ${currentStreak}-day study streak climbing.`
      : `Keep your ${currentStreak}-day streak alive with 15 focused minutes on Epique Study Studio.`;

    setReminderBanner(body);
    try {
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.ready.catch(() => null);
          if (reg && 'showNotification' in reg) {
            await reg.showNotification(title, { body, tag: 'epique-daily-reminder' });
            return;
          }
        }
        new Notification(title, { body });
      }
    } catch {
      // In-app reminder banner remains visible as clean fallback
    }
  }, []);

  useEffect(() => {
    const checkReminderSchedule = () => {
      const s = settingsRef.current;
      if (!s.dailyReminderEnabled) return;
      const now = new Date();
      const todayYmd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate(),
      ).padStart(2, '0')}`;
      if (s.lastReminderDate === todayYmd) return;
      const [targetH, targetM] = (s.dailyReminderTime || '18:00').split(':').map(Number);
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const targetMins = (Number.isFinite(targetH) ? targetH : 18) * 60 + (Number.isFinite(targetM) ? targetM : 0);
      if (nowMins >= targetMins) {
        handleUpdateSettings({ lastReminderDate: todayYmd });
        triggerStudyReminder(false);
      }
    };

    checkReminderSchedule();
    const timer = window.setInterval(checkReminderSchedule, 45000);
    return () => window.clearInterval(timer);
  }, [handleUpdateSettings, triggerStudyReminder]);

  const handleSelectCourse = useCallback((courseId: string) => {
    setHeroError(null);
    setActiveCourseId(courseId);
    setSection('studio');
  }, []);

  const handleOpenFreshStudio = useCallback(() => {
    setHeroError(null);
    setActiveCourseId(NEW_SESSION_ID);
    setSection('studio');
  }, []);

  const createCourseRecord = useCallback(
    (title: string, subject: string): Course => {
      const id = `course_${Date.now()}`;
      const now = Date.now();
      const currentProfile = profileRef.current;
      const newCourse: Course = {
        id,
        ownerId: currentProfile.uid,
        title: title.slice(0, 140),
        subject,
        syllabus: settings.syllabus,
        summary: `Interactive ${settings.syllabus} ${subject} workspace with live diagrams and quizzes.`,
        coverImage: getSubjectArtwork(subject),
        messageCount: 0,
        offlineCached: true,
        customOrder: 0,
        createdAt: now,
        updatedAt: now,
      };
      const nextCourses = [newCourse, ...coursesRef.current];
      coursesRef.current = nextCourses;
      setCourses(nextCourses);
      setMessagesByCourse((prev) => ({ ...prev, [id]: [] }));
      setActiveCourseId(id);
      setSection('studio');

      saveCourseOffline(newCourse);
      if (!currentProfile.isGuest) {
        upsertCourseInFirestore(newCourse).catch(() => {});
      }
      return newCourse;
    },
    [settings.syllabus],
  );

  const handleCreateCourse = useCallback(
    (title: string, subject: string): string => {
      setHeroError(null);
      const created = createCourseRecord(title, subject);
      return created.id;
    },
    [createCourseRecord],
  );

  const handleRenameCourse = useCallback((courseId: string, title: string, subject: string) => {
    const nextCover = getSubjectArtwork(subject);
    let updatedTarget: Course | null = null;
    const nextCourses = coursesRef.current.map((c) => {
      if (c.id !== courseId) return c;
      updatedTarget = {
        ...c,
        title,
        subject,
        coverImage: nextCover,
        updatedAt: Date.now(),
      };
      return updatedTarget;
    });
    coursesRef.current = nextCourses;
    setCourses(nextCourses);
    if (updatedTarget) {
      saveCourseOffline(updatedTarget);
    }
    if (!profileRef.current.isGuest) {
      updateCourseMetadataInFirestore(courseId, {
        title,
        subject,
        coverImage: nextCover,
      }).catch(() => {});
    }
  }, []);

  const handleDeleteCourse = useCallback(
    (courseId: string) => {
      const nextCourses = coursesRef.current.filter((c) => c.id !== courseId);
      coursesRef.current = nextCourses;
      setCourses(nextCourses);
      setMessagesByCourse((prev) => {
        const copy = { ...prev };
        delete copy[courseId];
        return copy;
      });
      if (activeCourseId === courseId) {
        setActiveCourseId(NEW_SESSION_ID);
      }
      deleteCourseOffline(courseId);
      if (!profileRef.current.isGuest) {
        deleteCourseInFirestore(courseId).catch(() => {});
      }
    },
    [activeCourseId],
  );

  const handleReorderCourse = useCallback(
    (courseId: string, direction: 'up' | 'down') => {
      const prev = coursesRef.current;
      const ordered = [...prev].sort((a, b) => {
        const oa = a.customOrder ?? prev.indexOf(a);
        const ob = b.customOrder ?? prev.indexOf(b);
        return oa - ob;
      });
      const idx = ordered.findIndex((c) => c.id === courseId);
      if (idx === -1) return;
      const swapIdx =
        direction === 'up' ? Math.max(0, idx - 1) : Math.min(ordered.length - 1, idx + 1);
      if (swapIdx === idx) return;
      const [moved] = ordered.splice(idx, 1);
      ordered.splice(swapIdx, 0, moved);
      const updated = ordered.map((c, i) => ({ ...c, customOrder: i }));
      coursesRef.current = updated;
      setCourses(updated);
      saveCoursesOffline(updated);
      handleUpdateSettings({ courseSortBy: 'custom' });
    },
    [handleUpdateSettings],
  );

  const recordStudyActivity = useCallback(
    (xpDelta: number, minutesDelta: number, subjectName?: string) => {
      const prev = profileRef.current;
      const safeXpDelta = Math.max(0, Math.round(xpDelta));
      const streakUpdate = computeUpdatedStreak(prev.streakDays, prev.lastStreakDate);
      const updatedWeek = mergeWeeklyStudyDays(prev.weeklyStudyDays);
      const updatedDailyXp = mergeDailyXpHistory(prev.dailyXpHistory, safeXpDelta);
      const next: UserProfile = {
        ...prev,
        xp: prev.xp + safeXpDelta,
        dailyXpHistory: updatedDailyXp,
        streakDays: streakUpdate.streakDays,
        lastStreakDate: streakUpdate.lastStreakDate,
        weeklyStudyDays: updatedWeek,
        studyMinutes: prev.studyMinutes + Math.max(0, Math.round(minutesDelta)),
        updatedAt: Date.now(),
      };
      profileRef.current = next;
      setProfile(next);
      saveLocalProfileSnapshot(next);

      if (!next.isGuest) {
        updateUserProfileFields(next.uid, {
          xp: next.xp,
          dailyXpHistory: next.dailyXpHistory,
          streakDays: next.streakDays,
          lastStreakDate: next.lastStreakDate,
          weeklyStudyDays: next.weeklyStudyDays,
          studyMinutes: next.studyMinutes,
        }).catch(() => {});
        syncLeaderboardInFirestore({
          uid: next.uid,
          displayName: next.displayName,
          topSubject: subjectName || activeCourse.subject,
          xp: next.xp,
          streakDays: next.streakDays,
          coursesCompleted: coursesRef.current.filter((c) => c.messageCount >= 2).length,
          updatedAt: Date.now(),
        }).catch(() => {});
      }
      return next;
    },
    [activeCourse.subject],
  );

  const handleLogStudyMinutes = useCallback(
    (minutes: number) => {
      const xpBonus = Math.max(5, Math.round(minutes * 3));
      recordStudyActivity(xpBonus, minutes, activeCourse.subject);
    },
    [activeCourse.subject, recordStudyActivity],
  );

  const sendMessageToCourse = useCallback(
    async (
      courseInput: Course,
      prompt: string,
      whiteboardImageBase64?: string,
      options?: { isRetry?: boolean; attachments?: ChatAttachment[] },
    ) => {
      setHeroError(null);
      const isBrandNewSession = courseInput.id === NEW_SESSION_ID || !courseInput.topicCode;
      const course =
        courseInput.id === NEW_SESSION_ID
          ? createCourseRecord(deriveFallbackTitle(courseInput.subject, prompt), courseInput.subject)
          : courseInput;

      const existingMsgs = messagesByCourse[course.id] ?? [];
      const shouldAppendUserMsg =
        !options?.isRetry || existingMsgs[existingMsgs.length - 1]?.role !== 'user';

      const attList = options?.attachments ?? [];
      if (shouldAppendUserMsg) {
        const userMsg: StudyMessage = {
          id: `msg_${Date.now()}_u`,
          ownerId: profile.uid,
          courseId: course.id,
          role: 'user',
          content: prompt,
          hasDiagram: false,
          attachments: attList.map(({ id, name, mimeType, size, previewUrl }) => ({
            id,
            name,
            mimeType,
            size,
            previewUrl,
          })),
          createdAt: Date.now(),
        };

        setMessagesByCourse((prev) => ({
          ...prev,
          [course.id]: [...(prev[course.id] ?? []), userMsg],
        }));
        saveMessageOffline(userMsg);
        if (!profile.isGuest) {
          if (courseInput.id !== NEW_SESSION_ID) {
            upsertCourseInFirestore(course).catch(() => {});
          }
          createMessageInFirestore(userMsg).catch(() => {});
        }
      }

      const historyMsgs = shouldAppendUserMsg ? existingMsgs : existingMsgs.slice(0, -1);

      const tutorInput = {
        prompt,
        courseTitle: course.title,
        subject: course.subject,
        syllabus: course.syllabus || settings.syllabus,
        gradeLevel: profileRef.current.gradeLevel,
        history: historyMsgs.slice(-4).map((m) => ({
          role: m.role,
          content: m.content.slice(0, 450),
        })),
        whiteboardImageBase64,
        attachments: attList.map(({ name, mimeType, dataBase64, textExcerpt }) => ({
          name,
          mimeType,
          dataBase64,
          textExcerpt,
        })),
        autoDrawDiagrams: settings.autoDrawDiagrams,
        boardUsageRatio: settings.boardUsageRatio ?? (settings.autoDrawDiagrams === false ? 0 : 35),
        aiReliabilityMode: settings.aiReliabilityMode || 'adaptive',
        toneRatio: settings.toneRatio ?? 35,
      };

      type TutorApiPayload = {
        error?: string;
        code?: 'BETA_REQUIRED' | 'GUEST_TRIAL_EXPIRED' | 'RATE_LIMITED';
        temporaryBusy?: boolean;
        retryAfterMs?: number;
        sessionTitle?: string;
        detectedSubject?: string;
        replyMarkdown?: string;
        shouldDrawDiagram?: boolean;
        diagram?: unknown;
        referenceImages?: ReferenceImage[];
        predictiveTip?: string;
        keywords?: KeywordDefinition[];
        widgets?: StudyWidget[];
      };

      let payload: TutorApiPayload;
      if (isNativeStandaloneApp()) {
        payload = (await nativeTutorRequest(tutorInput)) as TutorApiPayload;
      } else {
        const resp = await fetch(apiUrl('/api/ai/tutor'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(betaTokenRef.current ? { 'x-beta-token': betaTokenRef.current } : {}),
            ...(!profile.isGuest ? { 'x-user-uid': profile.uid } : {}),
          },
          body: JSON.stringify(tutorInput),
        });
        payload = await parseJsonSafe<TutorApiPayload>(resp);
        if (!resp.ok) {
          if (payload.code === 'BETA_REQUIRED') {
            setBetaToken('');
            writeStorageSafe(LS_BETA_TOKEN, '');
          } else if (payload.code === 'GUEST_TRIAL_EXPIRED') {
            setServerTrialExpired(true);
          }
          const msg = payload.error || 'Unable to generate AI tutor response.';
          if (resp.status === 503 || resp.status === 429 || payload.temporaryBusy) {
            throw new TutorBusyError(msg, payload.retryAfterMs ?? 6000);
          }
          throw new Error(msg);
        }
      }

      const normalizedDiagram =
        payload.shouldDrawDiagram && payload.diagram
          ? normalizeDiagramSpec(payload.diagram) ?? undefined
          : undefined;

      const aiMsg: StudyMessage = {
        id: `msg_${Date.now()}_a`,
        ownerId: profile.uid,
        courseId: course.id,
        role: 'assistant',
        content: payload.replyMarkdown || 'Let us explore this step by step.',
        hasDiagram: Boolean(normalizedDiagram),
        diagram: normalizedDiagram,
        referenceImages: Array.isArray(payload.referenceImages)
          ? payload.referenceImages
          : undefined,
        keywords: Array.isArray(payload.keywords) ? payload.keywords : undefined,
        widgets: Array.isArray(payload.widgets) ? payload.widgets : undefined,
        predictiveTip: payload.predictiveTip,
        createdAt: Date.now(),
        animateReveal: true,
      };

      setMessagesByCourse((prev) => ({
        ...prev,
        [course.id]: [...(prev[course.id] ?? []), aiMsg],
      }));
      saveMessageOffline(aiMsg);

      // AI-driven naming & matching self-hosted subject cover for user chats
      const resolvedAiSubject =
        isBrandNewSession && payload.detectedSubject ? payload.detectedSubject : course.subject;
      const resolvedAiTitle =
        isBrandNewSession && payload.sessionTitle && existingMsgs.length <= 2
          ? payload.sessionTitle
          : course.title;
      const resolvedArtwork = getSubjectArtwork(resolvedAiSubject);

      const xpGain = computeXpGain(prompt.length, Boolean(normalizedDiagram));
      const updatedCourse: Course = {
        ...course,
        title: resolvedAiTitle,
        subject: resolvedAiSubject,
        coverImage: resolvedArtwork,
        messageCount: course.messageCount + 2,
        offlineCached: true,
        updatedAt: Date.now(),
      };
      const liveCourses = coursesRef.current;
      const mergedCourses = [
        updatedCourse,
        ...liveCourses.filter((c) => c.id !== course.id),
      ].sort((a, b) => b.updatedAt - a.updatedAt);

      coursesRef.current = mergedCourses;
      setCourses(mergedCourses);
      saveCourseOffline(updatedCourse);

      const nextProfile = recordStudyActivity(xpGain, 5, updatedCourse.subject);

      if (!nextProfile.isGuest) {
        upsertCourseInFirestore(updatedCourse).catch(() => {});
        createMessageInFirestore(aiMsg).catch(() => {});
      }
    },
    [
      createCourseRecord,
      messagesByCourse,
      profile.isGuest,
      profile.uid,
      recordStudyActivity,
      settings.aiReliabilityMode,
      settings.autoDrawDiagrams,
      settings.boardUsageRatio,
      settings.syllabus,
      settings.toneRatio,
    ],
  );

  const handleLoadSubtopicLesson = useCallback(
    (subtopic: TextbookSubtopic) => {
      if (!activeCourse || activeCourse.id === NEW_SESSION_ID) return;
      const msgId = `msg_sub_${subtopic.id}`;
      const existing = messagesByCourse[activeCourse.id] ?? [];
      if (existing.some((m) => m.id === msgId)) return;

      const subMsg: StudyMessage = {
        id: msgId,
        ownerId: profile.uid,
        courseId: activeCourse.id,
        role: 'assistant',
        content: subtopic.content,
        hasDiagram: Boolean(subtopic.diagram),
        diagram: subtopic.diagram,
        keywords: subtopic.keywords,
        widgets: subtopic.widgets,
        createdAt: Date.now(),
        animateReveal: false,
      };

      setMessagesByCourse((prev) => ({
        ...prev,
        [activeCourse.id]: [...(prev[activeCourse.id] ?? []), subMsg],
      }));
      saveMessageOffline(subMsg);
    },
    [activeCourse, messagesByCourse, profile.uid],
  );

  const handleWidgetSolved = useCallback(
    (widgetId: string) => {
      if (solvedWidgetIdsRef.current.has(widgetId)) return;
      solvedWidgetIdsRef.current.add(widgetId);
      const targetCourse = activeCourse;
      if (!targetCourse || targetCourse.id === NEW_SESSION_ID) return;

      const updatedCourse: Course = {
        ...targetCourse,
        updatedAt: Date.now(),
      };
      const mergedCourses = [
        updatedCourse,
        ...coursesRef.current.filter((c) => c.id !== targetCourse.id),
      ].sort((a, b) => b.updatedAt - a.updatedAt);

      coursesRef.current = mergedCourses;
      setCourses(mergedCourses);
      saveCourseOffline(updatedCourse);

      const next = recordStudyActivity(15, 2, updatedCourse.subject);
      if (!next.isGuest && !updatedCourse.id.startsWith('seed_')) {
        upsertCourseInFirestore(updatedCourse).catch(() => {});
      }
    },
    [activeCourse, recordStudyActivity],
  );

  const handleStartNewSession = useCallback(
    async (subject: string, prompt: string) => {
      const title = deriveFallbackTitle(subject, prompt);
      const newCourse = createCourseRecord(title, subject);
      setHeroSending(true);
      setHeroError(null);
      try {
        await sendMessageToCourse(newCourse, prompt);
      } catch (err) {
        setHeroError(err instanceof Error ? err.message : 'Unable to reach AI teacher.');
      } finally {
        setHeroSending(false);
      }
    },
    [createCourseRecord, sendMessageToCourse],
  );

  const handleLoadOfflineFallback = useCallback(
    (prompt: string) => {
      const target = activeCourse.id === NEW_SESSION_ID ? createCourseRecord(deriveFallbackTitle(activeCourse.subject, prompt), activeCourse.subject) : activeCourse;
      const fallback = buildOfflineTutorFallback(prompt, target.subject, courses);
      const aiMsg: StudyMessage = {
        id: `msg_${Date.now()}_offline`,
        ownerId: profile.uid,
        courseId: target.id,
        role: 'assistant',
        content: fallback.replyMarkdown,
        hasDiagram: Boolean(fallback.diagram),
        diagram: fallback.diagram,
        keywords: fallback.keywords.length > 0 ? fallback.keywords : undefined,
        widgets: fallback.widgets.length > 0 ? fallback.widgets : undefined,
        createdAt: Date.now(),
        animateReveal: true,
      };
      setHeroError(null);
      setMessagesByCourse((prev) => ({
        ...prev,
        [target.id]: [...(prev[target.id] ?? []), aiMsg],
      }));
      saveMessageOffline(aiMsg);
      recordStudyActivity(10, 3, target.subject);
    },
    [activeCourse, courses, createCourseRecord, profile.uid, recordStudyActivity],
  );

  const handleAddHighlight = useCallback(
    (excerpt: string, color: HighlightColor) => {
      if (!activeCourse) return;
      const targetCourse =
        activeCourse.id === NEW_SESSION_ID ? courses[0] ?? activeCourse : activeCourse;
      const safeCourseId =
        targetCourse.id === NEW_SESSION_ID ? 'general_study' : targetCourse.id;
      const note: HighlightNote = {
        id: `hl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ownerId: profile.uid,
        courseId: safeCourseId,
        courseTitle: targetCourse.title,
        excerpt: excerpt.slice(0, 2000),
        color,
        createdAt: Date.now(),
      };
      setHighlights((prev) => [note, ...prev]);
      saveHighlightOffline(note);
      if (!profile.isGuest && safeCourseId !== 'general_study') {
        createHighlightInFirestore(note).catch(() => {});
      }
    },
    [activeCourse, courses, profile.isGuest, profile.uid],
  );

  const handleDeleteHighlight = useCallback(
    (id: string) => {
      setHighlights((prev) => prev.filter((h) => h.id !== id));
      deleteHighlightOffline(id);
      if (!profile.isGuest) {
        deleteHighlightInFirestore(id).catch(() => {});
      }
    },
    [profile.isGuest],
  );

  const handleSignInGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      setAuthError(msg);
      throw err instanceof Error ? err : new Error(msg);
    }
  };

  const handleOpenAuth = useCallback((tab: 'signin' | 'signup' = 'signin', subtitle?: string) => {
    setAuthError(null);
    setAuthModalTab(tab);
    setAuthModalSubtitle(subtitle);
    setAuthModalOpen(true);
  }, []);

  const handleEmailSignIn = async (email: string, password: string) => {
    setAuthError(null);
    try {
      await signInWithEmailPassword(email, password);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Email Sign-In failed.';
      setAuthError(msg);
      throw err instanceof Error ? err : new Error(msg);
    }
  };

  const handleSignOut = async () => {
    await signOutFirebase();
    const guest = createDefaultGuestProfile();
    profileRef.current = guest;
    setProfile(guest);
    setIncomingFriendRequests([]);
    setOutgoingFriendRequests([]);
    setFriends([]);
    saveLocalProfileSnapshot(guest);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const insideBoard = Boolean(target?.closest('[data-testid="whiteboard-canvas"]'));
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY, insideBoard };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || start.insideBoard || section === 'studio' || (section === 'community' && mobileChatOpen)) return;

    const touch = e.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 72 || Math.abs(dx) < Math.abs(dy) * 1.4) return;

    const idx = SWIPE_ORDER.indexOf(section);
    if (dx < 0 && idx < SWIPE_ORDER.length - 1) {
      setSection(SWIPE_ORDER[idx + 1]);
    } else if (dx > 0 && idx > 0) {
      setSection(SWIPE_ORDER[idx - 1]);
    }
  };

  const handleSectionSelect = useCallback(
    (next: NavSection) => {
      if (next === 'studio') {
        handleOpenFreshStudio();
      } else {
        setSection(next);
      }
    },
    [handleOpenFreshStudio],
  );

  const isBetaActivated = Boolean(betaToken || (!profile.isGuest && profile.betaUnlocked));
  const trialRemainingMs =
    profile.isGuest && betaToken && trialStartedAt > 0
      ? Math.max(0, GUEST_TRIAL_MS - Math.max(0, nowTick - trialStartedAt))
      : GUEST_TRIAL_MS;
  const isGuestTrialExpired =
    profile.isGuest && Boolean(betaToken) && (serverTrialExpired || (trialStartedAt > 0 && trialRemainingMs <= 0));
  const gateMode: 'code_required' | 'trial_expired' | null =
    authReady && !isBetaActivated
      ? 'code_required'
      : isGuestTrialExpired
        ? 'trial_expired'
        : null;

  const handleRedeemSuccess = useCallback(
    ({
      betaToken: newToken,
      trialStartedAt: startedAt,
      codeHash,
    }: {
      betaToken: string;
      trialStartedAt: number;
      codeHash: string;
    }) => {
      betaTokenRef.current = newToken;
      betaCodeHashRef.current = codeHash;
      setBetaToken(newToken);
      setBetaCodeHash(codeHash);
      setTrialStartedAt(startedAt);
      setServerTrialExpired(false);
      setNowTick(Date.now());
      writeStorageSafe(LS_BETA_TOKEN, newToken);
      writeStorageSafe(LS_BETA_CODE_HASH, codeHash);
      writeStorageSafe(LS_BETA_TRIAL_AT, String(startedAt));

      const cur = profileRef.current;
      if (!cur.isGuest) {
        const next: UserProfile = {
          ...cur,
          betaUnlocked: true,
          betaCodeHash: codeHash,
        };
        profileRef.current = next;
        setProfile(next);
        saveLocalProfileSnapshot(next);
        updateUserProfileFields(cur.uid, {
          betaUnlocked: true,
          betaCodeHash: codeHash,
        }).catch(() => {});
      }
    },
    [],
  );

  const handleEmailSignUp = useCallback(
    async (details: EmailSignupDetails) => {
      setAuthError(null);
      pendingSignupProfileRef.current = {
        displayName: details.displayName,
        gradeLevel: details.gradeLevel,
        targetExam: details.targetExam,
        betaToken: details.betaActivation?.betaToken,
        betaCodeHash: details.betaActivation?.codeHash,
      };
      if (details.betaActivation) {
        handleRedeemSuccess(details.betaActivation);
      }
      try {
        await signUpWithEmailPassword(details.email, details.password, details.displayName);
      } catch (err) {
        pendingSignupProfileRef.current = null;
        const msg = err instanceof Error ? err.message : 'Account creation failed.';
        setAuthError(msg);
        throw err instanceof Error ? err : new Error(msg);
      }
    },
    [handleRedeemSuccess],
  );

  const handleRespondFriendRequest = useCallback(
    async (req: FriendRequest, accept: boolean) => {
      await respondToFriendRequest(req, accept, profileRef.current);
    },
    [],
  );

  const pendingRequestsCount = incomingFriendRequests.length;
  const hideMobileDock = section === 'studio' || (section === 'community' && mobileChatOpen);

  return (
    <ErrorBoundary>
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={`${
          section === 'studio' || section === 'community'
            ? 'h-[100dvh] [height:var(--app-vh,100dvh)] overflow-hidden'
            : 'min-h-screen'
        } flex flex-col bg-[#F4F4F6] dark:bg-[#0B0B0D] text-neutral-950 dark:text-neutral-50 transition-colors`}
      >
        <DesktopTitleBar theme={settings.theme} />
        {/* Minimalist Top Bar with Custom Book BrandLogo & Tablet-Safe Compactness */}
        {section !== 'studio' && (
          <header
            className={
              section === 'community' && mobileChatOpen
                ? 'hidden md:block sticky top-0 z-30 relative shrink-0'
                : 'sticky top-0 z-30 relative shrink-0'
            }
          >
            <div className="h-[52px] md:h-[60px] bg-[#F4F4F6]/[0.98] dark:bg-[#0B0B0D]/[0.98] md:bg-[#F4F4F6]/90 md:dark:bg-[#0B0B0D]/90 md:backdrop-blur-xl">
              <div className="max-w-7xl mx-auto h-full px-2.5 sm:px-4 lg:px-6 flex items-center justify-between gap-1.5 sm:gap-2 lg:gap-4">
                <button
                  type="button"
                  onClick={() => handleSectionSelect('home')}
                  className="inline-flex items-center gap-1.5 lg:gap-2.5 text-sm lg:text-lg font-bold tracking-tight text-neutral-950 dark:text-white whitespace-nowrap shrink-0"
                >
                  <BrandLogo className="w-7 h-7 lg:w-8 lg:h-8 shrink-0" />
                  <span className="md:hidden">Epique Studio</span>
                  <span className="hidden md:inline lg:hidden">Epique</span>
                  <span className="hidden lg:inline">Epique Study Studio</span>
                </button>

                {/* Tablet / Desktop Segmented Capsule Nav */}
                <nav
                  aria-label="Primary navigation"
                  className="hidden md:flex items-center gap-0.5 lg:gap-1 rounded-full bg-white dark:bg-[#16161A] p-0.5 lg:p-1 text-[11px] lg:text-xs font-semibold shadow-[0_2px_12px_rgba(0,0,0,0.04)] min-w-0 overflow-x-auto no-scrollbar"
                >
                  {(
                    [
                      { id: 'home', label: 'Courses', tabletLabel: 'Courses' },
                      { id: 'studio', label: 'Study Studio', tabletLabel: 'Studio' },
                      { id: 'community', label: 'Community', tabletLabel: 'Circles' },
                      { id: 'ranks', label: 'Leaderboard', tabletLabel: 'Ranks' },
                      { id: 'profile', label: 'Profile', tabletLabel: 'Profile' },
                    ] as const
                  ).map((item) => {
                    const active = section === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSectionSelect(item.id)}
                        className={`relative px-2.5 lg:px-4 py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'text-white dark:text-[#0B0B0D]'
                            : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="desktop-nav-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                            className="absolute inset-0 rounded-full bg-[#141416] dark:bg-white shadow-xs"
                          />
                        )}
                        <span className="relative z-10 inline-flex items-center gap-1.5">
                          <span className="lg:hidden">{item.tabletLabel}</span>
                          <span className="hidden lg:inline">{item.label}</span>
                          {item.id === 'profile' && pendingRequestsCount > 0 && (
                            <span
                              className="min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold font-digits inline-flex items-center justify-center leading-none"
                              aria-label={`${pendingRequestsCount} pending friend requests`}
                            >
                              {pendingRequestsCount > 9 ? '9+' : pendingRequestsCount}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </nav>

                {/* Compact Actions: Platform-Aware Sign-In, Theme Toggle, Settings */}
                <div className="flex items-center gap-1 lg:gap-2 shrink-0">
                  {profile.isGuest && (
                    <button
                      type="button"
                      onClick={() => handleOpenAuth('signin')}
                      aria-label="Sign in or create account"
                      className="inline-flex items-center gap-1 lg:gap-1.5 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-2.5 lg:px-3 py-1.5 text-[11px] lg:text-xs font-semibold shadow-xs hover:opacity-90 transition-opacity whitespace-nowrap"
                    >
                      <LogIn className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {betaToken && trialStartedAt > 0
                          ? `Sign in · ${formatCompactCountdown(trialRemainingMs)}`
                          : 'Sign in'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateSettings({
                        theme: settings.theme === 'dark' ? 'light' : 'dark',
                      })
                    }
                    aria-label="Toggle light or dark theme"
                    className="w-8 h-8 lg:w-9 lg:h-9 rounded-full bg-white dark:bg-[#16161A] text-neutral-700 dark:text-neutral-200 inline-flex items-center justify-center shadow-[0_2px_10px_rgba(0,0,0,0.04)] hover:opacity-85 transition-opacity shrink-0"
                  >
                    {settings.theme === 'dark' ? (
                      <Sun className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
                    ) : (
                      <Moon className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    aria-label="Open Studio Settings"
                    className="inline-flex items-center justify-center gap-1.5 lg:gap-2 rounded-full bg-white dark:bg-[#16161A] w-8 h-8 lg:w-auto lg:pl-1.5 lg:pr-3 lg:py-1.5 text-xs font-semibold text-neutral-900 dark:text-neutral-100 shadow-[0_2px_10px_rgba(0,0,0,0.04)] hover:opacity-85 transition-opacity whitespace-nowrap shrink-0"
                  >
                    <span className="w-6 h-6 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] inline-flex items-center justify-center overflow-hidden">
                      {isImageAvatar(profile.avatarUrl) ? (
                        <img
                          src={profile.avatarUrl}
                          alt={profile.displayName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <UserIcon className="w-3.5 h-3.5" />
                      )}
                    </span>
                    <Settings className="hidden lg:inline w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-full inset-x-0 h-4 bg-gradient-to-b from-[#F4F4F6]/90 via-[#F4F4F6]/45 to-transparent dark:from-[#0B0B0D]/90 dark:via-[#0B0B0D]/45 dark:to-transparent"
            />
          </header>
        )}

        {reminderBanner && (
          <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-2">
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-900 dark:text-emerald-100 flex items-center justify-between gap-2 shadow-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Bell className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-300" />
                <span className="truncate font-medium">{reminderBanner}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {section !== 'studio' && (
                  <button
                    type="button"
                    onClick={() => {
                      setReminderBanner(null);
                      handleOpenFreshStudio();
                    }}
                    className="rounded-full bg-emerald-700 dark:bg-emerald-400 text-white dark:text-neutral-950 px-3 py-1 text-[11px] font-semibold"
                  >
                    Open Studio
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setReminderBanner(null)}
                  aria-label="Dismiss reminder"
                  className="w-6 h-6 rounded-full hover:bg-emerald-200/50 dark:hover:bg-emerald-800/40 inline-flex items-center justify-center"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {authError && section !== 'profile' && (
          <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 mb-2">
            <div className="rounded-2xl bg-red-50 dark:bg-red-950/40 px-4 py-2 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
              <span>{authError}</span>
              <button
                type="button"
                onClick={() => setAuthError(null)}
                className="font-semibold underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Main Content Viewport */}
        <main
          className={
            section === 'studio'
              ? 'flex-1 min-h-0 flex flex-col w-full p-0 overflow-hidden'
              : section === 'community'
                ? 'flex-1 min-h-0 w-full max-w-7xl mx-auto px-2 sm:px-5 lg:px-6 pt-1 pb-2 md:pb-4 overflow-hidden flex flex-col'
                : 'flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-1 md:pt-3'
          }
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={section}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className={
                section === 'studio' || section === 'community'
                  ? 'flex-1 min-h-0 h-full flex flex-col'
                  : undefined
              }
            >
              {section === 'home' && (
                <HomeView
                  courses={courses}
                  syllabus={settings.syllabus}
                  sortBy={settings.courseSortBy}
                  onChangeSortBy={(courseSortBy) => handleUpdateSettings({ courseSortBy })}
                  onChangeSyllabus={(syllabus) => handleUpdateSettings({ syllabus })}
                  onSelectCourse={handleSelectCourse}
                  onCreateCourse={handleCreateCourse}
                  onStartNewSession={handleStartNewSession}
                  onRenameCourse={handleRenameCourse}
                  onDeleteCourse={handleDeleteCourse}
                  onReorderCourse={handleReorderCourse}
                  userName={profile.displayName}
                />
              )}

              {section === 'studio' && (
                <TutorStudioView
                  course={activeCourse}
                  isFreshDraft={activeCourse.id === NEW_SESSION_ID}
                  savedCourses={courses}
                  messages={messagesByCourse[activeCourse.id] ?? []}
                  courseHighlights={highlights.filter(
                    (h) => h.courseId === activeCourse.id || h.courseId === 'general_study',
                  )}
                  settings={settings}
                  onChangeDraftSubject={setDraftSubject}
                  onStartFreshChat={handleOpenFreshStudio}
                  onSelectSavedCourse={handleSelectCourse}
                  onLoadSubtopicLesson={handleLoadSubtopicLesson}
                  onWidgetSolved={handleWidgetSolved}
                  onRenameCourse={handleRenameCourse}
                  onDeleteCourse={handleDeleteCourse}
                  onLogStudyMinutes={handleLogStudyMinutes}
                  onSendMessage={(prompt, img, opts) =>
                    sendMessageToCourse(activeCourse, prompt, img, opts)
                  }
                  onUseOfflineFallback={handleLoadOfflineFallback}
                  onHighlight={handleAddHighlight}
                  onDeleteHighlight={handleDeleteHighlight}
                  onUpdateSettings={handleUpdateSettings}
                  onBackHome={() => handleSectionSelect('home')}
                  whiteboardSnapshot={whiteboardSnapshots[activeCourse.id] ?? null}
                  onSaveWhiteboardSnapshot={(cid, dataUrl) => {
                    setWhiteboardSnapshots((prev) => ({ ...prev, [cid]: dataUrl }));
                    saveWhiteboardSnapshotOffline(cid, dataUrl);
                  }}
                  externalSending={heroSending}
                  externalError={heroError}
                />
              )}

              {section === 'community' && (
                <CommunityView
                  currentUser={profile}
                  courses={courses}
                  activeCourseId={activeCourse.id}
                  onOpenCourse={handleSelectCourse}
                  onAskAi={handleCommunityAiQuery}
                  onOpenShareModal={(res) => setShareModalResource(res)}
                  onOpenProfileEdit={() => setProfileEditOpen(true)}
                  onSignInGoogle={() => handleOpenAuth('signin')}
                  onSelectScholar={(scholar) => setSelectedScholar(scholar)}
                  externalConvId={communityTargetConvId}
                  onMobileChatFocusChange={setMobileChatOpen}
                />
              )}

              {section === 'ranks' && (
                <LeaderboardView
                  entries={combinedLeaderboard}
                  currentUid={profile.uid}
                  isGuest={profile.isGuest}
                  onOpenAuth={() => handleOpenAuth('signin')}
                  onSelectScholar={(scholar) => setSelectedScholar(scholar)}
                  hasRemoteEntries={hasRemoteLeaderboard}
                />
              )}

              {section === 'profile' && (
                <AnalyticsProfileView
                  profile={profile}
                  courses={courses}
                  highlights={highlights}
                  friends={friends}
                  incomingRequests={incomingFriendRequests}
                  onRespondRequest={handleRespondFriendRequest}
                  onSelectScholar={(scholar) => setSelectedScholar(scholar)}
                  onOpenAuth={() => handleOpenAuth('signin')}
                  onSignOut={handleSignOut}
                  onDeleteHighlight={handleDeleteHighlight}
                  onCacheAllOffline={async () => {
                    const updated = courses.map((c) => ({ ...c, offlineCached: true }));
                    setCourses(updated);
                    await saveCoursesOffline(updated);
                    await prefetchAllCoverAssets(updated.map((c) => c.coverImage));
                  }}
                  onClearOffline={async () => {
                    await clearOfflineCache();
                    const resetProfile = createDefaultGuestProfile();
                    setProfile(resetProfile);
                    saveLocalProfileSnapshot(resetProfile);
                    setCourses(SEED_COURSES);
                    setMessagesByCourse(SEED_MESSAGES);
                    setHighlights(SEED_HIGHLIGHTS);
                  }}
                  authError={authError}
                  onOpenProfileEdit={() => setProfileEditOpen(true)}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Minimalist Compact Desktop Footer */}
        {section !== 'studio' && section !== 'community' && (
          <footer className="hidden md:block bg-gradient-to-b from-transparent via-[#F4F4F6]/80 to-[#F4F4F6] dark:via-[#0B0B0D]/80 dark:to-[#0B0B0D] pt-6">
            <div className="max-w-7xl mx-auto px-6 py-5 flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
              <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                Epique Study Studio · Epique Technologies
              </span>
              <div className="flex items-center gap-5">
                <button
                  type="button"
                  onClick={() => handleSectionSelect('home')}
                  className="hover:text-neutral-950 dark:hover:text-white transition-colors"
                >
                  Courses
                </button>
                <button
                  type="button"
                  onClick={() => handleSectionSelect('studio')}
                  className="hover:text-neutral-950 dark:hover:text-white transition-colors"
                >
                  Studio
                </button>
                <button
                  type="button"
                  onClick={() => handleSectionSelect('profile')}
                  className="hover:text-neutral-950 dark:hover:text-white transition-colors"
                >
                  Profile
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="hover:text-neutral-950 dark:hover:text-white transition-colors"
                >
                  Settings
                </button>
              </div>
            </div>
          </footer>
        )}

        {/* Bottom Vertical Foggy Outro Veil & Floating Mobile Pill Tab Bar */}
        {!hideMobileDock && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none md:hidden fixed bottom-0 inset-x-0 z-20 h-20 bg-gradient-to-t from-[#F4F4F6] via-[#F4F4F6]/85 to-transparent dark:from-[#0B0B0D] dark:via-[#0B0B0D]/85 dark:to-transparent"
            />
            <nav
              aria-label="Mobile section navigation"
              className="md:hidden fixed bottom-3.5 left-5 right-5 mx-auto z-30 w-auto max-w-[350px] h-[46px] p-1 rounded-full bg-white/[0.97] dark:bg-[#18181D]/[0.97] shadow-[0_10px_30px_rgba(0,0,0,0.13)]"
            >
              <div className="flex items-center justify-between h-full gap-1">
                {(
                  [
                    { id: 'home', label: 'Home', icon: Home },
                    { id: 'studio', label: 'Studio', icon: Sparkles },
                    { id: 'community', label: 'Circles', icon: Users },
                    { id: 'ranks', label: 'Ranks', icon: Trophy },
                    { id: 'profile', label: 'Profile', icon: UserIcon },
                  ] as const
                ).map(({ id, label, icon: Icon }) => {
                  const active = section === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleSectionSelect(id)}
                      aria-label={label}
                      className={`relative h-full rounded-full flex items-center justify-center transition-colors ${
                        active
                          ? 'flex-none px-3 gap-1 text-white dark:text-[#0B0B0D]'
                          : 'flex-1 text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="mobile-dock-active"
                          transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                          className="absolute inset-0 rounded-full bg-[#141416] dark:bg-white shadow-xs"
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center justify-center">
                        <Icon className="w-[15px] h-[15px] shrink-0" />
                        {id === 'profile' && pendingRequestsCount > 0 && (
                          <span
                            className="absolute -top-1.5 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full bg-rose-500 text-white text-[8px] font-bold font-digits inline-flex items-center justify-center leading-none"
                            aria-label={`${pendingRequestsCount} pending friend requests`}
                          >
                            {pendingRequestsCount > 9 ? '9+' : pendingRequestsCount}
                          </span>
                        )}
                      </span>
                      {active && (
                        <span className="relative z-10 text-[10px] font-semibold leading-none tracking-tight whitespace-nowrap">
                          {label}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </nav>
          </>
        )}

        <SettingsModal
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onSendTestReminder={() => triggerStudyReminder(true)}
          isGuest={profile.isGuest}
          betaUnlocked={isBetaActivated}
          guestTrialRemainingMs={profile.isGuest && betaToken && trialStartedAt > 0 ? trialRemainingMs : null}
        />



        <ShareResourceModal
          currentUser={profile}
          resource={shareModalResource}
          isOpen={Boolean(shareModalResource)}
          onClose={() => setShareModalResource(null)}
        />

        <ProfileEditModal
          currentUser={profile}
          isOpen={profileEditOpen}
          onClose={() => setProfileEditOpen(false)}
          onProfileUpdated={(updated) => {
            setProfile((prev) => {
              const next = { ...prev, ...updated };
              saveLocalProfileSnapshot(next);
              return next;
            });
          }}
        />

        <AuthModal
          isOpen={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          betaUnlocked={isBetaActivated}
          onSignInGoogle={handleSignInGoogle}
          onEmailSignIn={handleEmailSignIn}
          onEmailSignUp={handleEmailSignUp}
          initialTab={authModalTab}
          subtitle={authModalSubtitle}
        />

        <ScholarProfileModal
          scholar={selectedScholar}
          isOpen={Boolean(selectedScholar)}
          onClose={() => setSelectedScholar(null)}
          currentUser={profile}
          friends={friends}
          incomingRequests={incomingFriendRequests}
          outgoingRequests={outgoingFriendRequests}
          onRespondRequest={handleRespondFriendRequest}
          onOpenAuth={() => handleOpenAuth('signin')}
          onStartChat={async (scholar) => {
            try {
              const cid = await createDirectConversation(profileRef.current, {
                uid: scholar.uid,
                accountId: scholar.accountId,
                displayName: scholar.displayName,
                avatarUrl: scholar.avatarUrl,
              });
              setCommunityTargetConvId(cid);
              setSection('community');
            } catch {
              // ignore chat initiation error
            }
          }}
        />

        {gateMode && (
          <BetaAccessGate
            mode={gateMode}
            trialRemainingMs={trialRemainingMs}
            isGuest={profile.isGuest}
            authError={
              authError ||
              (!profile.isGuest && !isBetaActivated
                ? 'Signed in cleanly. Now enter a one-time Beta Access Code to activate Epique Study Studio.'
                : null)
            }
            onRedeemSuccess={handleRedeemSuccess}
            onSignInGoogle={handleSignInGoogle}
            onEmailSignIn={handleEmailSignIn}
            onEmailSignUp={handleEmailSignUp}
          />
        )}

        <OfflineIndicator />
      </div>
    </ErrorBoundary>
  );
}
