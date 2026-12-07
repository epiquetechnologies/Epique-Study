import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  Home,
  Moon,
  Settings,
  Sparkles,
  Sun,
  Trophy,
  User as UserIcon,
} from 'lucide-react';
import {
  auth,
  createHighlightInFirestore,
  createMessageInFirestore,
  deleteHighlightInFirestore,
  signInWithGoogle,
  signOutFirebase,
  subscribeLeaderboard,
  subscribeUserCourses,
  syncLeaderboardInFirestore,
  testFirestoreConnection,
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
import type {
  AppSettings,
  Course,
  HighlightColor,
  HighlightNote,
  LeaderboardEntry,
  NavSection,
  StudyMessage,
  UserProfile,
} from './types/study';
import { computeXpGain } from './utils/analytics';
import { normalizeDiagramSpec } from './utils/diagramEngine';
import {
  clearOfflineCache,
  DEFAULT_SETTINGS,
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
import { AnalyticsProfileView } from './components/AnalyticsProfileView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeView } from './components/HomeView';
import { LeaderboardView } from './components/LeaderboardView';
import { OfflineIndicator } from './components/PWAInstallButton';
import { SettingsModal } from './components/SettingsModal';
import { TutorStudioView } from './components/TutorStudioView';

const SUBJECT_COVERS: Record<string, string> = {
  Mathematics: '/src/assets/images/course_calculus_waves_1796658632221.jpg',
  Physics: '/src/assets/images/course_physics_mechanics_1796658632072.jpg',
  Geography: '/src/assets/images/course_geography_earth_1796658631936.jpg',
  Calculus: '/src/assets/images/course_calculus_waves_1796658632221.jpg',
  Chemistry: '/src/assets/images/course_organic_chem_1796658632762.jpg',
  Biology: '/src/assets/images/course_organic_chem_1796658632762.jpg',
  Economics: '/src/assets/images/course_geography_earth_1796658631936.jpg',
  'Computer Science': '/src/assets/images/course_physics_mechanics_1796658632072.jpg',
};

const NEW_SESSION_ID = '__new_session__';
const SWIPE_ORDER: NavSection[] = ['home', 'studio', 'ranks', 'profile'];

function createDefaultGuestProfile(): UserProfile {
  const now = Date.now();
  return {
    uid: 'guest_scholar',
    displayName: 'Guest Scholar',
    themePreference: 'light',
    xp: 0,
    streakDays: 0,
    studyMinutes: 0,
    masteryAvg: 0,
    isGuest: true,
    createdAt: now,
    updatedAt: now,
  };
}

function deriveSessionTitle(subject: string, prompt: string): string {
  const cleaned = prompt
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
    return loadLocalProfileSnapshot() ?? createDefaultGuestProfile();
  });
  const [courses, setCourses] = useState<Course[]>(SEED_COURSES);
  const [activeCourseId, setActiveCourseId] = useState<string>(NEW_SESSION_ID);
  const [draftSubject, setDraftSubject] = useState<string>('Mathematics');
  const [messagesByCourse, setMessagesByCourse] = useState<Record<string, StudyMessage[]>>(
    SEED_MESSAGES,
  );
  const [highlights, setHighlights] = useState<HighlightNote[]>(SEED_HIGHLIGHTS);
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>(SEED_LEADERBOARD);
  const [whiteboardSnapshots, setWhiteboardSnapshots] = useState<Record<string, string | null>>({});
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [heroSending, setHeroSending] = useState(false);
  const [heroError, setHeroError] = useState<string | null>(null);

  const touchStartRef = useRef<{ x: number; y: number; insideBoard: boolean } | null>(null);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  // Hydrate offline IndexedDB & settings silently on startup
  useEffect(() => {
    let mounted = true;
    async function hydrate() {
      const savedSettings = await getMetaOffline<AppSettings>('settings');
      if (mounted && savedSettings) {
        setSettings(savedSettings);
      }

      const seedVersion = await getMetaOffline<string>('seed_version');
      const cachedCourses = await getAllCoursesOffline();
      if (mounted && cachedCourses.length > 0 && seedVersion === 'v3_epique_zero') {
        setCourses(cachedCourses.sort((a, b) => b.updatedAt - a.updatedAt));
      } else {
        await saveCoursesOffline(SEED_COURSES);
        for (const list of Object.values(SEED_MESSAGES)) {
          for (const m of list) {
            await saveMessageOffline(m);
          }
        }
        await saveMetaOffline('seed_version', 'v3_epique_zero');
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
    return () => {
      mounted = false;
    };
  }, []);

  // Load offline messages & whiteboard snapshot for active course
  useEffect(() => {
    let active = true;
    async function loadCourseData() {
      const msgs = await getMessagesForCourseOffline(activeCourseId);
      if (active && msgs.length > 0) {
        setMessagesByCourse((prev) => ({ ...prev, [activeCourseId]: msgs }));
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

  // Firebase Auth & Real-Time Firestore Listeners
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      setAuthReady(true);
      if (!fbUser) {
        return;
      }

      const nextProfile: UserProfile = {
        uid: fbUser.uid,
        displayName: fbUser.displayName || 'Scholar',
        avatarUrl: fbUser.photoURL || undefined,
        themePreference: settings.theme,
        xp: profile.xp,
        streakDays: profile.streakDays,
        studyMinutes: profile.studyMinutes,
        masteryAvg: profile.masteryAvg,
        isGuest: false,
        createdAt: profile.createdAt,
        updatedAt: Date.now(),
      };
      setProfile(nextProfile);
      saveLocalProfileSnapshot(nextProfile);

      try {
        await upsertUserProfileInFirestore(nextProfile);
        await syncLeaderboardInFirestore({
          uid: nextProfile.uid,
          displayName: nextProfile.displayName,
          topSubject: courses[0]?.subject || 'Physics',
          xp: nextProfile.xp,
          streakDays: nextProfile.streakDays,
          masteryAvg: nextProfile.masteryAvg,
          coursesCompleted: courses.filter((c) => c.mastery >= 80).length,
          updatedAt: Date.now(),
        });
      } catch {
        // Handled cleanly
      }
    });
    return unsubAuth;
  }, []);

  useEffect(() => {
    if (!authReady || profile.isGuest) return;
    const unsubCourses = subscribeUserCourses(
      profile.uid,
      (remoteCourses) => {
        if (remoteCourses.length > 0) {
          setCourses(remoteCourses.sort((a, b) => b.updatedAt - a.updatedAt));
          saveCoursesOffline(remoteCourses);
        }
      },
      (err) => console.warn('Course sync warning:', err.message),
    );
    const unsubLb = subscribeLeaderboard(
      (remoteEntries) => {
        if (remoteEntries.length > 0) {
          setLeaderboardEntries(remoteEntries);
        }
      },
      (err) => console.warn('Leaderboard sync warning:', err.message),
    );
    return () => {
      unsubCourses();
      unsubLb();
    };
  }, [authReady, profile.isGuest, profile.uid]);

  const combinedLeaderboard = useMemo(() => {
    const hasMe = leaderboardEntries.some((e) => e.uid === profile.uid);
    if (hasMe) return leaderboardEntries;
    const me: LeaderboardEntry = {
      uid: profile.uid,
      displayName: profile.displayName,
      topSubject: courses[0]?.subject || 'Mathematics',
      xp: profile.xp,
      streakDays: profile.streakDays,
      masteryAvg: profile.masteryAvg,
      coursesCompleted: courses.filter((c) => c.mastery >= 80).length,
      updatedAt: Date.now(),
    };
    return [...leaderboardEntries, me];
  }, [leaderboardEntries, profile, courses]);

  const draftCourse = useMemo<Course>(
    () => ({
      id: NEW_SESSION_ID,
      ownerId: profile.uid,
      title: 'New Study Session',
      subject: draftSubject,
      summary: `Fresh ${draftSubject} chat and live interactive whiteboard.`,
      coverImage: SUBJECT_COVERS[draftSubject] || SUBJECT_COVERS.Mathematics,
      mastery: 0,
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

  const handleUpdateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        saveMetaOffline('settings', next);
        if (patch.theme && !profile.isGuest) {
          updateUserProfileFields(profile.uid, { themePreference: patch.theme }).catch(() => {});
        }
        return next;
      });
    },
    [profile.isGuest, profile.uid],
  );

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
      const newCourse: Course = {
        id,
        ownerId: profile.uid,
        title: title.slice(0, 140),
        subject,
        summary: `Interactive ${subject} workspace with live diagrams and LaTeX proofs.`,
        coverImage: SUBJECT_COVERS[subject] || SUBJECT_COVERS.Physics,
        mastery: 0,
        messageCount: 0,
        offlineCached: true,
        createdAt: now,
        updatedAt: now,
      };
      setCourses((prev) => [newCourse, ...prev]);
      setMessagesByCourse((prev) => ({ ...prev, [id]: [] }));
      setActiveCourseId(id);
      setSection('studio');

      saveCourseOffline(newCourse);
      if (!profile.isGuest) {
        upsertCourseInFirestore(newCourse).catch(() => {});
      }
      return newCourse;
    },
    [profile.isGuest, profile.uid],
  );

  const handleCreateCourse = useCallback(
    (title: string, subject: string): string => {
      setHeroError(null);
      const created = createCourseRecord(title, subject);
      return created.id;
    },
    [createCourseRecord],
  );

  const sendMessageToCourse = useCallback(
    async (
      courseInput: Course,
      prompt: string,
      whiteboardImageBase64?: string,
      options?: { isRetry?: boolean },
    ) => {
      setHeroError(null);
      const course =
        courseInput.id === NEW_SESSION_ID
          ? createCourseRecord(deriveSessionTitle(courseInput.subject, prompt), courseInput.subject)
          : courseInput;

      const existingMsgs = messagesByCourse[course.id] ?? [];
      const shouldAppendUserMsg =
        !options?.isRetry || existingMsgs[existingMsgs.length - 1]?.role !== 'user';

      if (shouldAppendUserMsg) {
        const userMsg: StudyMessage = {
          id: `msg_${Date.now()}_u`,
          ownerId: profile.uid,
          courseId: course.id,
          role: 'user',
          content: prompt,
          hasDiagram: false,
          createdAt: Date.now(),
        };

        setMessagesByCourse((prev) => ({
          ...prev,
          [course.id]: [...(prev[course.id] ?? []), userMsg],
        }));
        saveMessageOffline(userMsg);
        if (!profile.isGuest) {
          upsertCourseInFirestore(course).catch(() => {});
          createMessageInFirestore(userMsg).catch(() => {});
        }
      }

      const historyMsgs = shouldAppendUserMsg ? existingMsgs : existingMsgs.slice(0, -1);

      const resp = await fetch('/api/ai/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          courseTitle: course.title,
          subject: course.subject,
          history: historyMsgs.slice(-6).map((m) => ({ role: m.role, content: m.content })),
          whiteboardImageBase64,
          autoDrawDiagrams: settings.autoDrawDiagrams,
        }),
      });

      const payload = await parseJsonSafe<{
        error?: string;
        replyMarkdown?: string;
        shouldDrawDiagram?: boolean;
        diagram?: unknown;
        predictiveTip?: string;
      }>(resp);

      if (!resp.ok) {
        throw new Error(payload.error || 'Unable to generate AI tutor response.');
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
        predictiveTip: payload.predictiveTip,
        createdAt: Date.now(),
        animateReveal: true,
      };

      setMessagesByCourse((prev) => ({
        ...prev,
        [course.id]: [...(prev[course.id] ?? []), aiMsg],
      }));
      saveMessageOffline(aiMsg);

      const xpGain = computeXpGain(prompt.length, Boolean(normalizedDiagram));
      const updatedCourse: Course = {
        ...course,
        mastery: Math.min(100, course.mastery + 5),
        messageCount: course.messageCount + 2,
        offlineCached: true,
        updatedAt: Date.now(),
      };
      const mergedCourses = [
        updatedCourse,
        ...courses.filter((c) => c.id !== course.id),
      ].sort((a, b) => b.updatedAt - a.updatedAt);

      setCourses(mergedCourses);
      saveCourseOffline(updatedCourse);

      setProfile((prev) => {
        const nextAvg = Math.round(
          mergedCourses.reduce((sum, c) => sum + c.mastery, 0) / Math.max(1, mergedCourses.length),
        );
        const next: UserProfile = {
          ...prev,
          xp: prev.xp + xpGain,
          streakDays: Math.max(1, prev.streakDays),
          studyMinutes: prev.studyMinutes + 5,
          masteryAvg: nextAvg,
          updatedAt: Date.now(),
        };
        saveLocalProfileSnapshot(next);
        if (!next.isGuest) {
          updateUserProfileFields(next.uid, {
            xp: next.xp,
            streakDays: next.streakDays,
            studyMinutes: next.studyMinutes,
            masteryAvg: next.masteryAvg,
          }).catch(() => {});
          syncLeaderboardInFirestore({
            uid: next.uid,
            displayName: next.displayName,
            topSubject: updatedCourse.subject,
            xp: next.xp,
            streakDays: next.streakDays,
            masteryAvg: next.masteryAvg,
            coursesCompleted: mergedCourses.filter((c) => c.mastery >= 80).length,
            updatedAt: Date.now(),
          }).catch(() => {});
        }
        return next;
      });

      if (!profile.isGuest) {
        upsertCourseInFirestore(updatedCourse).catch(() => {});
        createMessageInFirestore(aiMsg).catch(() => {});
      }
    },
    [
      courses,
      createCourseRecord,
      messagesByCourse,
      profile.isGuest,
      profile.uid,
      settings.autoDrawDiagrams,
    ],
  );

  // Start a brand new study session directly from the Hero
  const handleStartNewSession = useCallback(
    async (subject: string, prompt: string) => {
      const title = deriveSessionTitle(subject, prompt);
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

  const handleAddHighlight = useCallback(
    (excerpt: string, color: HighlightColor) => {
      if (!activeCourse) return;
      const note: HighlightNote = {
        id: `hl_${Date.now()}`,
        ownerId: profile.uid,
        courseId: activeCourse.id,
        courseTitle: activeCourse.title,
        excerpt: excerpt.slice(0, 2000),
        color,
        createdAt: Date.now(),
      };
      setHighlights((prev) => [note, ...prev]);
      saveHighlightOffline(note);
      if (!profile.isGuest) {
        createHighlightInFirestore(note).catch(() => {});
      }
    },
    [activeCourse, profile.isGuest, profile.uid],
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
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    }
  };

  const handleSignOut = async () => {
    await signOutFirebase();
    const guest = createDefaultGuestProfile();
    setProfile(guest);
    saveLocalProfileSnapshot(guest);
  };

  // Horizontal Swipe Gesture Navigation across main sections
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const insideBoard = Boolean(target?.closest('[data-testid="whiteboard-canvas"]'));
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY, insideBoard };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || start.insideBoard) return;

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

  return (
    <ErrorBoundary>
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="min-h-screen flex flex-col bg-[#F4F4F6] dark:bg-[#0B0B0D] text-neutral-950 dark:text-neutral-50 transition-colors"
      >
        {/* Borderless Translucent Top Bar with Vertical Foggy Outro (Hidden inside Chat Studio) */}
        {section !== 'studio' && (
          <header className="sticky top-0 z-30">
            <div className="h-[54px] md:h-16 bg-[#F4F4F6]/90 dark:bg-[#0B0B0D]/90 backdrop-blur-xl">
              <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
                {/* Brand Mark */}
                <button
                  type="button"
                  onClick={() => handleSectionSelect('home')}
                  className="inline-flex items-center gap-2.5 text-base sm:text-lg font-bold tracking-tight text-neutral-950 dark:text-white whitespace-nowrap shrink-0"
                >
                  <span className="w-8 h-8 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] inline-flex items-center justify-center text-xs font-bold">
                    E
                  </span>
                  <span>Epique Study</span>
                </button>

                {/* Desktop Borderless Segmented Capsule Nav */}
                <nav
                  aria-label="Primary navigation"
                  className="hidden md:flex items-center gap-1 rounded-full bg-white dark:bg-[#16161A] p-1 text-xs font-semibold shadow-[0_2px_12px_rgba(0,0,0,0.04)]"
                >
                  {(
                    [
                      { id: 'home', label: 'Courses' },
                      { id: 'studio', label: 'Study Studio' },
                      { id: 'ranks', label: 'Leaderboard' },
                      { id: 'profile', label: 'Profile' },
                    ] as const
                  ).map((item) => {
                    const active = section === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSectionSelect(item.id)}
                        className={`relative px-4 py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 ${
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
                        <span className="relative z-10">{item.label}</span>
                      </button>
                    );
                  })}
                </nav>

                {/* Compact Actions: Theme Toggle + Circular Avatar/Settings */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateSettings({
                        theme: settings.theme === 'dark' ? 'light' : 'dark',
                      })
                    }
                    aria-label="Toggle light or dark theme"
                    className="w-9 h-9 rounded-full bg-white dark:bg-[#16161A] text-neutral-700 dark:text-neutral-200 inline-flex items-center justify-center shadow-[0_2px_10px_rgba(0,0,0,0.04)] hover:opacity-85 transition-opacity"
                  >
                    {settings.theme === 'dark' ? (
                      <Sun className="w-4 h-4" />
                    ) : (
                      <Moon className="w-4 h-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    aria-label="Open Studio Settings"
                    className="inline-flex items-center gap-2 rounded-full bg-white dark:bg-[#16161A] pl-1.5 pr-3 py-1.5 text-xs font-semibold text-neutral-900 dark:text-neutral-100 shadow-[0_2px_10px_rgba(0,0,0,0.04)] hover:opacity-85 transition-opacity whitespace-nowrap shrink-0"
                  >
                    <span className="w-6 h-6 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] inline-flex items-center justify-center text-[11px] font-bold">
                      {profile.displayName.charAt(0).toUpperCase()}
                    </span>
                    <Settings className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
            {/* Vertical Foggy Outro Margin Below Top Header */}
            <div
              aria-hidden="true"
              className="pointer-events-none h-5 bg-gradient-to-b from-[#F4F4F6]/90 via-[#F4F4F6]/45 to-transparent dark:from-[#0B0B0D]/90 dark:via-[#0B0B0D]/45 dark:to-transparent"
            />
          </header>
        )}

        {/* Main Content Viewport */}
        <main
          className={
            section === 'studio'
              ? 'flex-1 w-full p-0 overflow-hidden'
              : 'flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-1 md:pt-3'
          }
        >
          <AnimatePresence initial={false} mode="wait">
            <motion.div
              key={section}
              initial={{ opacity: 0.94, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0.94, y: -4 }}
              transition={{ duration: 0.14, ease: 'easeOut' }}
            >
              {section === 'home' && (
                <HomeView
                  courses={courses}
                  onSelectCourse={handleSelectCourse}
                  onCreateCourse={handleCreateCourse}
                  onStartNewSession={handleStartNewSession}
                  userName={profile.displayName}
                />
              )}

              {section === 'studio' && (
                <TutorStudioView
                  course={activeCourse}
                  isFreshDraft={activeCourse.id === NEW_SESSION_ID}
                  savedCourses={courses}
                  messages={messagesByCourse[activeCourse.id] ?? []}
                  settings={settings}
                  onChangeDraftSubject={setDraftSubject}
                  onStartFreshChat={handleOpenFreshStudio}
                  onSelectSavedCourse={handleSelectCourse}
                  onSendMessage={(prompt, img, opts) =>
                    sendMessageToCourse(activeCourse, prompt, img, opts)
                  }
                  onHighlight={handleAddHighlight}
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

              {section === 'ranks' && (
                <LeaderboardView entries={combinedLeaderboard} currentUid={profile.uid} />
              )}

              {section === 'profile' && (
                <AnalyticsProfileView
                  profile={profile}
                  courses={courses}
                  highlights={highlights}
                  onSignInGoogle={handleSignInGoogle}
                  onSignOut={handleSignOut}
                  onDeleteHighlight={handleDeleteHighlight}
                  onSelectCourse={handleSelectCourse}
                  onCacheAllOffline={async () => {
                    const updated = courses.map((c) => ({ ...c, offlineCached: true }));
                    setCourses(updated);
                    await saveCoursesOffline(updated);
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
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Minimalist Compact Desktop Footer with Top Vertical Foggy Outro */}
        {section !== 'studio' && (
          <footer className="hidden md:block bg-gradient-to-b from-transparent via-[#F4F4F6]/80 to-[#F4F4F6] dark:via-[#0B0B0D]/80 dark:to-[#0B0B0D] pt-6">
            <div className="max-w-7xl mx-auto px-6 py-5 flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
              <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                Epique Study · Interactive AI Whiteboard & Study Studio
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

        {/* Bottom Vertical Foggy Outro Veil & Floating Mobile Pill Tab Bar (Hidden in Chat Studio) */}
        {section !== 'studio' && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none md:hidden fixed bottom-0 inset-x-0 z-20 h-20 bg-gradient-to-t from-[#F4F4F6] via-[#F4F4F6]/85 to-transparent dark:from-[#0B0B0D] dark:via-[#0B0B0D]/85 dark:to-transparent"
            />
            <nav
              aria-label="Mobile section navigation"
              className="md:hidden fixed bottom-3.5 left-7 right-7 mx-auto z-30 w-auto max-w-[300px] h-[46px] p-1 rounded-full bg-white/92 dark:bg-[#18181D]/92 shadow-[0_10px_30px_rgba(0,0,0,0.13)] backdrop-blur-xl"
            >
              <div className="flex items-center justify-between h-full gap-1">
                {(
                  [
                    { id: 'home', label: 'Home', icon: Home },
                    { id: 'studio', label: 'Studio', icon: Sparkles },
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
                          ? 'flex-none px-3.5 gap-1.5 text-white dark:text-[#0B0B0D]'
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
                      <Icon className="relative z-10 w-[16px] h-[16px] shrink-0" />
                      {active && (
                        <span className="relative z-10 text-[11px] font-semibold leading-none tracking-tight whitespace-nowrap">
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
        />

        <OfflineIndicator />
      </div>
    </ErrorBoundary>
  );
}
