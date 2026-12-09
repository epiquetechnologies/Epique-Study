import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  Home,
  LogIn,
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
  deleteCourseInFirestore,
  deleteHighlightInFirestore,
  signInWithGoogle,
  signOutFirebase,
  subscribeLeaderboard,
  subscribeUserCourses,
  syncLeaderboardInFirestore,
  testFirestoreConnection,
  updateCourseMetadataInFirestore,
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
  HighlightColor,
  HighlightNote,
  KeywordDefinition,
  LeaderboardEntry,
  NavSection,
  ReferenceImage,
  StudyMessage,
  StudyWidget,
  TextbookSubtopic,
  UserProfile,
} from './types/study';
import { computeXpGain } from './utils/analytics';
import { normalizeDiagramSpec } from './utils/diagramEngine';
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
import { AnalyticsProfileView } from './components/AnalyticsProfileView';
import { BrandLogo } from './components/BrandLogo';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeView } from './components/HomeView';
import { LeaderboardView } from './components/LeaderboardView';
import { OfflineIndicator } from './components/PWAInstallButton';
import { SettingsModal } from './components/SettingsModal';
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
  const [hasRemoteLeaderboard, setHasRemoteLeaderboard] = useState(false);
  const [whiteboardSnapshots, setWhiteboardSnapshots] = useState<Record<string, string | null>>({});
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [heroSending, setHeroSending] = useState(false);
  const [heroError, setHeroError] = useState<string | null>(null);

  const touchStartRef = useRef<{ x: number; y: number; insideBoard: boolean } | null>(null);
  const solvedWidgetIdsRef = useRef<Set<string>>(new Set());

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
      const savedSettings = await getMetaOffline<Partial<AppSettings>>('settings');
      if (mounted && savedSettings) {
        setSettings({ ...DEFAULT_SETTINGS, ...savedSettings });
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
    return () => {
      mounted = false;
    };
  }, []);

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

  // Firebase Auth & Profile Sync
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      setAuthReady(true);
      if (!fbUser) {
        return;
      }

      const nextProfile: UserProfile = {
        uid: fbUser.uid,
        displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Scholar',
        avatarUrl: fbUser.photoURL || undefined,
        themePreference: settings.theme,
        xp: profile.xp,
        streakDays: Math.max(1, profile.streakDays),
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
          topSubject: courses[0]?.subject || 'Mathematics',
          xp: nextProfile.xp,
          streakDays: nextProfile.streakDays,
          masteryAvg: nextProfile.masteryAvg,
          coursesCompleted: courses.filter((c) => c.messageCount >= 2).length,
          updatedAt: Date.now(),
        });
      } catch {
        // Handled cleanly
      }
    });
    return unsubAuth;
  }, []);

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
          setCourses((prev) => {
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
            saveCoursesOffline(merged);
            return merged;
          });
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
      streakDays: profile.streakDays,
      masteryAvg: profile.masteryAvg,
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
        syllabus: settings.syllabus,
        summary: `Interactive ${settings.syllabus} ${subject} workspace with live diagrams and quizzes.`,
        coverImage: getSubjectArtwork(subject),
        mastery: 0,
        messageCount: 0,
        offlineCached: true,
        customOrder: 0,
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
    [profile.isGuest, profile.uid, settings.syllabus],
  );

  const handleCreateCourse = useCallback(
    (title: string, subject: string): string => {
      setHeroError(null);
      const created = createCourseRecord(title, subject);
      return created.id;
    },
    [createCourseRecord],
  );

  const handleRenameCourse = useCallback(
    (courseId: string, title: string, subject: string) => {
      const nextCover = getSubjectArtwork(subject);
      setCourses((prev) =>
        prev.map((c) => {
          if (c.id !== courseId) return c;
          const updated: Course = {
            ...c,
            title,
            subject,
            coverImage: nextCover,
            updatedAt: Date.now(),
          };
          saveCourseOffline(updated);
          return updated;
        }),
      );
      if (!profile.isGuest) {
        updateCourseMetadataInFirestore(courseId, {
          title,
          subject,
          coverImage: nextCover,
        }).catch(() => {});
      }
    },
    [profile.isGuest],
  );

  const handleDeleteCourse = useCallback(
    (courseId: string) => {
      setCourses((prev) => prev.filter((c) => c.id !== courseId));
      setMessagesByCourse((prev) => {
        const copy = { ...prev };
        delete copy[courseId];
        return copy;
      });
      if (activeCourseId === courseId) {
        setActiveCourseId(NEW_SESSION_ID);
      }
      deleteCourseOffline(courseId);
      if (!profile.isGuest) {
        deleteCourseInFirestore(courseId).catch(() => {});
      }
    },
    [activeCourseId, profile.isGuest],
  );

  const handleReorderCourse = useCallback((courseId: string, direction: 'up' | 'down') => {
    setCourses((prev) => {
      const ordered = [...prev].sort((a, b) => {
        const oa = a.customOrder ?? prev.indexOf(a);
        const ob = b.customOrder ?? prev.indexOf(b);
        return oa - ob;
      });
      const idx = ordered.findIndex((c) => c.id === courseId);
      if (idx === -1) return prev;
      const swapIdx = direction === 'up' ? Math.max(0, idx - 1) : Math.min(ordered.length - 1, idx + 1);
      if (swapIdx === idx) return prev;
      const [moved] = ordered.splice(idx, 1);
      ordered.splice(swapIdx, 0, moved);
      const updated = ordered.map((c, i) => ({ ...c, customOrder: i }));
      saveCoursesOffline(updated);
      return updated;
    });
    handleUpdateSettings({ courseSortBy: 'custom' });
  }, [handleUpdateSettings]);

  const handleLogStudyMinutes = useCallback(
    (minutes: number) => {
      const xpBonus = Math.max(5, Math.round(minutes * 3));
      setProfile((prev) => {
        const next: UserProfile = {
          ...prev,
          xp: prev.xp + xpBonus,
          streakDays: Math.max(1, prev.streakDays),
          studyMinutes: prev.studyMinutes + minutes,
          updatedAt: Date.now(),
        };
        saveLocalProfileSnapshot(next);
        if (!next.isGuest) {
          updateUserProfileFields(next.uid, {
            xp: next.xp,
            streakDays: next.streakDays,
            studyMinutes: next.studyMinutes,
          }).catch(() => {});
          syncLeaderboardInFirestore({
            uid: next.uid,
            displayName: next.displayName,
            topSubject: activeCourse.subject,
            xp: next.xp,
            streakDays: next.streakDays,
            masteryAvg: next.masteryAvg,
            coursesCompleted: courses.filter((c) => c.messageCount >= 2).length,
            updatedAt: Date.now(),
          }).catch(() => {});
        }
        return next;
      });
    },
    [activeCourse.subject, courses],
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

      const requestBody = JSON.stringify({
        prompt,
        courseTitle: course.title,
        subject: course.subject,
        syllabus: course.syllabus || settings.syllabus,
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
        aiReliabilityMode: settings.aiReliabilityMode || 'adaptive',
        toneRatio: settings.toneRatio ?? 35,
      });

      type TutorApiPayload = {
        error?: string;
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

      const resp = await fetch('/api/ai/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: requestBody,
      });
      const payload = await parseJsonSafe<TutorApiPayload>(resp);
      if (!resp.ok) {
        const msg = payload.error || 'Unable to generate AI tutor response.';
        if (resp.status === 503 || resp.status === 429 || payload.temporaryBusy) {
          throw new TutorBusyError(msg, payload.retryAfterMs ?? 6000);
        }
        throw new Error(msg);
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
            coursesCompleted: mergedCourses.filter((c) => c.messageCount >= 2).length,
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
      settings.aiReliabilityMode,
      settings.autoDrawDiagrams,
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
        mastery: Math.min(100, targetCourse.mastery + 5),
        updatedAt: Date.now(),
      };
      const mergedCourses = [
        updatedCourse,
        ...courses.filter((c) => c.id !== targetCourse.id),
      ].sort((a, b) => b.updatedAt - a.updatedAt);

      setCourses(mergedCourses);
      saveCourseOffline(updatedCourse);

      setProfile((prev) => {
        const next: UserProfile = {
          ...prev,
          xp: prev.xp + 15,
          streakDays: Math.max(1, prev.streakDays),
          studyMinutes: prev.studyMinutes + 2,
          updatedAt: Date.now(),
        };
        saveLocalProfileSnapshot(next);
        if (!next.isGuest) {
          syncLeaderboardInFirestore({
            uid: next.uid,
            displayName: next.displayName,
            topSubject: updatedCourse.subject,
            xp: next.xp,
            streakDays: next.streakDays,
            masteryAvg: next.masteryAvg,
            coursesCompleted: mergedCourses.filter((c) => c.messageCount >= 2).length,
            updatedAt: Date.now(),
          }).catch(() => {});
        }
        return next;
      });
    },
    [activeCourse, courses],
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
    },
    [activeCourse, courses, createCourseRecord, profile.uid],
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
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    }
  };

  const handleSignOut = async () => {
    await signOutFirebase();
    const guest = createDefaultGuestProfile();
    setProfile(guest);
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
        {/* Minimalist Top Bar with Custom Book BrandLogo & Direct Google Sign-In */}
        {section !== 'studio' && (
          <header className="sticky top-0 z-30">
            <div className="h-[54px] md:h-16 bg-[#F4F4F6]/90 dark:bg-[#0B0B0D]/90 backdrop-blur-xl">
              <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => handleSectionSelect('home')}
                  className="inline-flex items-center gap-2.5 text-base sm:text-lg font-bold tracking-tight text-neutral-950 dark:text-white whitespace-nowrap shrink-0"
                >
                  <BrandLogo className="w-8 h-8" />
                  <span>Epique Study</span>
                </button>

                {/* Desktop Segmented Capsule Nav */}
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

                {/* Compact Actions: Google Sign-In, Theme Toggle, Settings */}
                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  {profile.isGuest && (
                    <button
                      type="button"
                      onClick={handleSignInGoogle}
                      aria-label="Sign in with Google"
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3 py-1.5 text-[11px] sm:text-xs font-semibold shadow-xs hover:opacity-90 transition-opacity whitespace-nowrap"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Sign in</span>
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
            <div
              aria-hidden="true"
              className="pointer-events-none h-5 bg-gradient-to-b from-[#F4F4F6]/90 via-[#F4F4F6]/45 to-transparent dark:from-[#0B0B0D]/90 dark:via-[#0B0B0D]/45 dark:to-transparent"
            />
          </header>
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
              className={section === 'studio' ? 'h-full' : undefined}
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

              {section === 'ranks' && (
                <LeaderboardView
                  entries={combinedLeaderboard}
                  currentUid={profile.uid}
                  isGuest={profile.isGuest}
                  onSignInGoogle={handleSignInGoogle}
                  hasRemoteEntries={hasRemoteLeaderboard}
                />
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

        {/* Minimalist Compact Desktop Footer */}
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

        {/* Bottom Vertical Foggy Outro Veil & Floating Mobile Pill Tab Bar */}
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
