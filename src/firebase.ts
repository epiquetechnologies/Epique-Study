import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';

declare global {
  interface Window {
    EpiqueAndroid?: {
      setSystemTheme?: (isDark: boolean) => void;
      signInWithGoogle?: (webClientId: string) => void;
      isNativeAndroid?: () => boolean;
      getNativeCapabilitiesJson?: () => string;
      callGemini?: (reqId: string, model: string, bodyJson: string) => void;
      fetchExternalJson?: (reqId: string, url: string) => void;
      speakNativeText?: (text: string, rate: number) => boolean;
      stopNativeSpeech?: () => void;
      saveBase64File?: (fileName: string, mimeType: string, base64OrDataUrl: string) => boolean;
      startNativeVoiceInput?: () => void;
    };
    EpiqueDesktop?: {
      isNativeDesktop?: () => boolean;
      getCapabilitiesJson?: () => string;
      setSystemTheme?: (isDark: boolean) => void;
      startDrag?: () => void;
      startResize?: (dir: string) => void;
      minimize?: () => void;
      toggleMaximize?: () => void;
      close?: () => void;
      isMaximized?: () => boolean;
    };
    __epiqueDesktopMaximized?: boolean;
    __epiqueNativeGoogleCallback?: ((idToken: string | null, error: string | null) => void) | null;
    __epiqueNativeVoiceCallback?: ((transcript: string | null, error: string | null) => void) | null;
    __epiqueHandleAndroidBack?: (() => boolean) | null;
    __epiqueCloseActiveOverlay?: (() => boolean) | null;
    __epiqueNativeResolve?: ((reqId: string, payload: string) => void) | null;
    __epiqueNativeReject?: ((reqId: string, errorMsg: string) => void) | null;
  }
}
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  deleteConversationOffline,
  saveConversationOffline,
  saveConversationsOffline,
  saveConversationMessageOffline,
  saveFriendsOffline,
  saveInboxNotificationOffline,
} from './utils/offlineDb';
import { isNativeAndroid } from './utils/api';
import firebaseConfig from '../firebase-applet-config.json';
import type {
  Conversation,
  ConversationMemberInfo,
  ConversationMessage,
  ConversationPoll,
  Course,
  FriendEntry,
  FriendRequest,
  HighlightColor,
  HighlightNote,
  KeywordDefinition,
  LeaderboardEntry,
  ScholarDirectoryEntry,
  StudyMessage,
  StudyWidget,
  SyllabusBoard,
  SystemAnnouncement,
  UserInboxNotification,
  UserProfile,
} from './types/study';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}

export function formatFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/weak-password') {
    return 'Password should be at least 6 characters long.';
  }
  if (
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    code === 'auth/invalid-credential'
  ) {
    return 'Incorrect email or password. Please check your details and try again.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a moment before trying again.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Email & Password sign-in must be enabled in Firebase Console -> Authentication -> Sign-in method.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while connecting to Firebase. Check your connection and try again.';
  }
  return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
}

export async function signUpWithEmailPassword(
  email: string,
  password: string,
  displayName: string,
): Promise<User> {
  const cleanEmail = email.trim();
  const cleanName = (displayName.trim() || cleanEmail.split('@')[0] || 'Scholar').slice(0, 80);
  try {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    if (cleanName && cred.user) {
      await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
    }
    return cred.user;
  } catch (err) {
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function signInWithEmailPassword(
  email: string,
  password: string,
): Promise<User> {
  const cleanEmail = email.trim();
  try {
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    return cred.user;
  } catch (err) {
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function signInWithGoogle(): Promise<User> {
  if (isNativeAndroid()) {
    throw new Error(
      'Google Sign-In is unavailable on Android builds. Please sign in with Email & Password.',
    );
  }

  const hasNativeBridge =
    typeof window !== 'undefined' &&
    Boolean(window.EpiqueAndroid) &&
    typeof window.EpiqueAndroid?.signInWithGoogle === 'function';
  if (hasNativeBridge) {
    const webClientId = firebaseConfig.oAuthClientId;
    return new Promise<User>((resolve, reject) => {
      let timeoutId: ReturnType<typeof setTimeout> | null = setTimeout(() => {
        if (window.__epiqueNativeGoogleCallback) {
          window.__epiqueNativeGoogleCallback = null;
          reject(new Error('Google sign-in timed out. Please try again.'));
        }
      }, 45000);

      window.__epiqueNativeGoogleCallback = async (idToken: string | null, errorMsg: string | null) => {
        if (timeoutId) {
          clearTimeout(timeoutId);
          timeoutId = null;
        }
        window.__epiqueNativeGoogleCallback = null;
        if (errorMsg || !idToken) {
          reject(new Error(errorMsg || 'Google sign-in was cancelled.'));
          return;
        }
        try {
          const credential = GoogleAuthProvider.credential(idToken);
          const credResult = await signInWithCredential(auth, credential);
          resolve(credResult.user);
        } catch (credErr) {
          reject(credErr instanceof Error ? credErr : new Error('Firebase sign-in failed.'));
        }
      };

      try {
        window.EpiqueAndroid!.signInWithGoogle!(webClientId);
      } catch (err) {
        if (timeoutId) clearTimeout(timeoutId);
        window.__epiqueNativeGoogleCallback = null;
        reject(err instanceof Error ? err : new Error('Native Google Sign-In could not be started.'));
      }
    });
  }

  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-blocked') {
      throw new Error('Popup was blocked by your browser. Please allow popups for this site and try again.');
    }
    if (code === 'auth/popup-closed-by-user') {
      throw new Error('Google sign-in popup was closed before finishing.');
    }
    if (code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'this domain';
      throw new Error(
        `Add "${host}" in Firebase Console (${firebaseConfig.projectId}) -> Authentication -> Settings -> Authorized domains.`,
      );
    }
    throw err;
  }
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

const sanitizeId = (val: string) => {
  const clean = val.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return clean || `doc_${Date.now()}`;
};

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((v) => v !== undefined)
      .map((v) => stripUndefinedDeep(v)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

// Per-document async mutex queue prevents concurrent getDoc -> setDoc races
// (e.g., createCourseRecord + sendMessageToCourse firing simultaneously).
const docLocks = new Map<string, Promise<void>>();

function withDocLock<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = docLocks.get(key) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(task);
  const cleanup = next.then(
    () => undefined,
    () => undefined,
  );
  docLocks.set(key, cleanup);
  cleanup.finally(() => {
    if (docLocks.get(key) === cleanup) {
      docLocks.delete(key);
    }
  });
  return next;
}

export function generateScholarAccountId(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  const positive = Math.abs(hash);
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let tag = '';
  let n = positive;
  for (let i = 0; i < 4; i++) {
    tag += chars[n % chars.length];
    n = Math.floor(n / chars.length) + (seed.charCodeAt(i % seed.length) || 7);
  }
  return `EPQ-${tag}`;
}

function sanitizeDailyXpHistoryMap(raw: unknown): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const entries = Object.entries(raw as Record<string, unknown>)
    .filter(([k, v]) => /^\d{4}-\d{2}-\d{2}$/.test(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-45);
  if (entries.length === 0) return undefined;
  const out: Record<string, number> = {};
  for (const [k, v] of entries) {
    out[k] = Math.round(v as number);
  }
  return out;
}

export async function fetchUserProfileFromFirestore(uid: string): Promise<UserProfile | null> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid || currentUid !== uid) return null;
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    const createdAt =
      typeof data.createdAt?.toMillis === 'function' ? data.createdAt.toMillis() : Date.now();
    const updatedAt =
      typeof data.updatedAt?.toMillis === 'function' ? data.updatedAt.toMillis() : Date.now();
    const isAdminUser =
      data.role === 'admin' || auth.currentUser?.email === 'epiquetechnologies@gmail.com';
    return {
      uid: String(data.uid ?? uid),
      accountId:
        typeof data.accountId === 'string' && data.accountId
          ? data.accountId
          : generateScholarAccountId(uid),
      displayName: String(data.displayName ?? 'Scholar'),
      avatarUrl: typeof data.avatarUrl === 'string' && data.avatarUrl ? data.avatarUrl : undefined,
      bio: typeof data.bio === 'string' ? data.bio : undefined,
      gradeLevel:
        typeof data.gradeLevel === 'string' && data.gradeLevel.trim()
          ? data.gradeLevel.trim()
          : undefined,
      targetExam: typeof data.targetExam === 'string' ? (data.targetExam as SyllabusBoard) : undefined,
      interests: Array.isArray(data.interests) ? data.interests.map(String) : undefined,
      role: isAdminUser ? 'admin' : 'scholar',
      friendCount: Number(data.friendCount ?? 0),
      themePreference: data.themePreference === 'dark' ? 'dark' : 'light',
      xp: Number(data.xp ?? 0),
      dailyXpHistory: sanitizeDailyXpHistoryMap(data.dailyXpHistory),
      streakDays: Number(data.streakDays ?? 0),
      lastStreakDate: typeof data.lastStreakDate === 'string' ? data.lastStreakDate : undefined,
      weeklyStudyDays: Array.isArray(data.weeklyStudyDays)
        ? data.weeklyStudyDays.map(String)
        : undefined,
      studyMinutes: Number(data.studyMinutes ?? 0),
      betaUnlocked: typeof data.betaUnlocked === 'boolean' ? data.betaUnlocked : undefined,
      betaCodeHash: typeof data.betaCodeHash === 'string' ? data.betaCodeHash : undefined,
      isGuest: false,
      createdAt,
      updatedAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function upsertUserProfileInFirestore(
  profile: UserProfile,
  options?: { preserveHighestMetrics?: boolean },
): Promise<UserProfile> {
  const uid = auth.currentUser?.uid;
  if (!uid || uid !== profile.uid) return profile;
  const path = `users/${uid}`;
  return withDocLock(path, async () => {
    try {
      const ref = doc(db, 'users', uid);
      const snap = await getDoc(ref);
      const safeName = (profile.displayName?.trim() || 'Scholar').slice(0, 80);
      const safeAvatar = (profile.avatarUrl || '').slice(0, 150000);
      const safeTheme = profile.themePreference === 'dark' ? 'dark' : 'light';
      const safeBio = (profile.bio || '').trim().slice(0, 300);
      const safeGradeLevel = (profile.gradeLevel || '').trim().slice(0, 60);
      const safeTargetExam = profile.targetExam || 'General';
      const safeInterests = Array.isArray(profile.interests)
        ? profile.interests.slice(0, 12).map((s) => String(s).slice(0, 40))
        : [];
      const safeLastStreakDate =
        typeof profile.lastStreakDate === 'string' ? profile.lastStreakDate.slice(0, 20) : '';
      const safeWeeklyStudyDays = Array.isArray(profile.weeklyStudyDays)
        ? profile.weeklyStudyDays.slice(-14).map((d) => String(d).slice(0, 20))
        : [];
      const safeDailyXpHistory = sanitizeDailyXpHistoryMap(profile.dailyXpHistory);
      const isAdminUser =
        profile.role === 'admin' || auth.currentUser?.email === 'epiquetechnologies@gmail.com';

      if (!snap.exists()) {
        const xp = Math.max(0, Math.round(profile.xp || 0));
        const streakDays = Math.max(0, Math.round(profile.streakDays || 0));
        const studyMinutes = Math.max(0, Math.round(profile.studyMinutes || 0));
        const accountId = (profile.accountId || generateScholarAccountId(uid)).toUpperCase();
        const createPayload: Record<string, unknown> = {
          uid,
          accountId,
          displayName: safeName,
          avatarUrl: safeAvatar,
          bio: safeBio || '',
          ...(safeGradeLevel ? { gradeLevel: safeGradeLevel } : {}),
          targetExam: safeTargetExam,
          interests: safeInterests,
          role: isAdminUser ? 'admin' : 'scholar',
          friendCount: 0,
          themePreference: safeTheme,
          xp,
          ...(safeDailyXpHistory ? { dailyXpHistory: safeDailyXpHistory } : {}),
          streakDays,
          ...(safeLastStreakDate ? { lastStreakDate: safeLastStreakDate } : {}),
          ...(safeWeeklyStudyDays.length > 0 ? { weeklyStudyDays: safeWeeklyStudyDays } : {}),
          studyMinutes,
          isOnline: true,
          lastSeen: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (typeof profile.betaUnlocked === 'boolean') {
          createPayload.betaUnlocked = profile.betaUnlocked;
        }
        if (typeof profile.betaCodeHash === 'string' && profile.betaCodeHash) {
          createPayload.betaCodeHash = profile.betaCodeHash.slice(0, 128);
        }
        await setDoc(ref, createPayload);

        // Populate public scholar directory record for discovery by Scholar ID / Name / Interests
        await setDoc(doc(db, 'account_directory', accountId), {
          accountId,
          uid,
          displayName: safeName,
          avatarUrl: safeAvatar,
          bio: safeBio || '',
          ...(safeGradeLevel ? { gradeLevel: safeGradeLevel } : {}),
          targetExam: safeTargetExam,
          interests: safeInterests,
          xp,
          streakDays,
          isOnline: true,
          lastSeen: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch(() => {});

        return {
          ...profile,
          uid,
          accountId,
          displayName: safeName,
          avatarUrl: safeAvatar || undefined,
          bio: safeBio || undefined,
          gradeLevel: safeGradeLevel || undefined,
          targetExam: safeTargetExam,
          interests: safeInterests,
          role: isAdminUser ? 'admin' : 'scholar',
          themePreference: safeTheme,
          xp,
          dailyXpHistory: safeDailyXpHistory,
          streakDays,
          lastStreakDate: safeLastStreakDate || undefined,
          weeklyStudyDays: safeWeeklyStudyDays,
          studyMinutes,
          isGuest: false,
        };
      }

      const ex = snap.data();
      const accountId = (
        (typeof ex.accountId === 'string' && ex.accountId) ||
        profile.accountId ||
        generateScholarAccountId(uid)
      ).toUpperCase();
      const useMax = Boolean(options?.preserveHighestMetrics);
      const xp = Math.max(
        0,
        Math.round(useMax ? Math.max(Number(ex.xp ?? 0), profile.xp || 0) : profile.xp || 0),
      );
      const exLastDate = typeof ex.lastStreakDate === 'string' ? ex.lastStreakDate.slice(0, 20) : '';
      let resolvedLastStreakDate = safeLastStreakDate || exLastDate;
      let streakDays = Math.max(0, Math.round(profile.streakDays || 0));
      if (useMax) {
        if (exLastDate && (!safeLastStreakDate || exLastDate > safeLastStreakDate)) {
          resolvedLastStreakDate = exLastDate;
          streakDays = Math.max(0, Math.round(Number(ex.streakDays ?? 0)));
        } else if (safeLastStreakDate && (!exLastDate || safeLastStreakDate > exLastDate)) {
          resolvedLastStreakDate = safeLastStreakDate;
          streakDays = Math.max(0, Math.round(profile.streakDays || 0));
        } else {
          streakDays = Math.max(
            0,
            Math.round(Math.max(Number(ex.streakDays ?? 0), profile.streakDays || 0)),
          );
        }
      }
      const exWeekly = Array.isArray(ex.weeklyStudyDays)
        ? ex.weeklyStudyDays.map(String).slice(0, 14)
        : [];
      const mergedWeeklyDays = Array.from(new Set([...exWeekly, ...safeWeeklyStudyDays]))
        .sort()
        .slice(-14);

      const exDailyXp = sanitizeDailyXpHistoryMap(ex.dailyXpHistory) || {};
      const mergedDailyXpRaw: Record<string, number> = { ...exDailyXp };
      if (safeDailyXpHistory) {
        for (const [dayKey, dayVal] of Object.entries(safeDailyXpHistory)) {
          mergedDailyXpRaw[dayKey] = useMax
            ? Math.max(mergedDailyXpRaw[dayKey] || 0, dayVal)
            : dayVal;
        }
      }
      const resolvedDailyXp = sanitizeDailyXpHistoryMap(mergedDailyXpRaw);

      const studyMinutes = Math.max(
        0,
        Math.round(
          useMax
            ? Math.max(Number(ex.studyMinutes ?? 0), profile.studyMinutes || 0)
            : profile.studyMinutes || 0,
        ),
      );
      const betaUnlocked = Boolean(ex.betaUnlocked || profile.betaUnlocked);
      const betaCodeHash =
        (typeof ex.betaCodeHash === 'string' && ex.betaCodeHash) ||
        (typeof profile.betaCodeHash === 'string' && profile.betaCodeHash) ||
        undefined;

      const resolvedName = useMax && typeof ex.displayName === 'string' && ex.displayName.trim()
        ? ex.displayName.trim().slice(0, 80)
        : safeName;
      const resolvedAvatar = useMax && typeof ex.avatarUrl === 'string' && ex.avatarUrl
        ? ex.avatarUrl.slice(0, 150000)
        : safeAvatar || (typeof ex.avatarUrl === 'string' ? ex.avatarUrl.slice(0, 150000) : '');
      const resolvedBio = safeBio || (typeof ex.bio === 'string' ? ex.bio.slice(0, 300) : '');
      const resolvedGradeLevel =
        safeGradeLevel || (typeof ex.gradeLevel === 'string' ? ex.gradeLevel.trim().slice(0, 60) : '');
      const resolvedInterests =
        safeInterests.length > 0
          ? safeInterests
          : Array.isArray(ex.interests)
            ? ex.interests.slice(0, 12).map((s: unknown) => String(s).slice(0, 40))
            : [];
      const resolvedTargetExam =
        (typeof ex.targetExam === 'string' && ex.targetExam) || safeTargetExam || 'General';

      const updatePayload: Record<string, unknown> = {
        accountId,
        displayName: resolvedName,
        avatarUrl: resolvedAvatar,
        bio: resolvedBio,
        ...(resolvedGradeLevel ? { gradeLevel: resolvedGradeLevel } : {}),
        targetExam: resolvedTargetExam,
        interests: resolvedInterests,
        role: isAdminUser ? 'admin' : 'scholar',
        themePreference: useMax
          ? ex.themePreference === 'dark' || safeTheme === 'dark'
            ? ex.themePreference === 'dark'
              ? 'dark'
              : safeTheme
            : 'light'
          : safeTheme,
        xp,
        ...(resolvedDailyXp ? { dailyXpHistory: resolvedDailyXp } : {}),
        streakDays,
        ...(resolvedLastStreakDate ? { lastStreakDate: resolvedLastStreakDate } : {}),
        ...(mergedWeeklyDays.length > 0 ? { weeklyStudyDays: mergedWeeklyDays } : {}),
        studyMinutes,
        isOnline: true,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (betaUnlocked) {
        updatePayload.betaUnlocked = true;
      }
      if (betaCodeHash) {
        updatePayload.betaCodeHash = betaCodeHash.slice(0, 128);
      }
      if (!ex.createdAt) {
        updatePayload.createdAt = serverTimestamp();
      }

      await updateDoc(ref, updatePayload);

      // Keep directory entry synchronized
      await setDoc(doc(db, 'account_directory', accountId), {
        accountId,
        uid,
        displayName: resolvedName,
        avatarUrl: resolvedAvatar,
        bio: resolvedBio,
        ...(resolvedGradeLevel ? { gradeLevel: resolvedGradeLevel } : {}),
        targetExam: resolvedTargetExam,
        interests: resolvedInterests,
        xp,
        streakDays,
        isOnline: true,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});

      return {
        ...profile,
        uid,
        accountId,
        displayName: resolvedName,
        avatarUrl: resolvedAvatar || undefined,
        bio: resolvedBio || undefined,
        gradeLevel: resolvedGradeLevel || undefined,
        targetExam: resolvedTargetExam as SyllabusBoard,
        interests: resolvedInterests,
        role: isAdminUser ? 'admin' : 'scholar',
        themePreference: updatePayload.themePreference as 'light' | 'dark',
        xp,
        dailyXpHistory: resolvedDailyXp,
        streakDays,
        lastStreakDate: resolvedLastStreakDate || undefined,
        weeklyStudyDays: mergedWeeklyDays,
        studyMinutes,
        betaUnlocked: betaUnlocked || undefined,
        betaCodeHash,
        isGuest: false,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  });
}

export async function updateUserProfileFields(
  uid: string,
  fields: Partial<
    Pick<
      UserProfile,
      | 'accountId'
      | 'displayName'
      | 'avatarUrl'
      | 'bio'
      | 'gradeLevel'
      | 'targetExam'
      | 'interests'
      | 'themePreference'
      | 'xp'
      | 'dailyXpHistory'
      | 'streakDays'
      | 'lastStreakDate'
      | 'weeklyStudyDays'
      | 'studyMinutes'
      | 'betaUnlocked'
      | 'betaCodeHash'
    >
  >,
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const path = `users/${uid}`;
  return withDocLock(path, async () => {
    try {
      const ref = doc(db, 'users', uid);
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      const ex = snap.data();
      const sanitizedFields: Record<string, unknown> = {};
      if (typeof fields.accountId === 'string' && fields.accountId.trim()) {
        sanitizedFields.accountId = fields.accountId.trim().toUpperCase().slice(0, 32);
      }
      if (typeof fields.displayName === 'string' && fields.displayName.trim()) {
        sanitizedFields.displayName = fields.displayName.trim().slice(0, 80);
      }
      if (typeof fields.avatarUrl === 'string') {
        sanitizedFields.avatarUrl = fields.avatarUrl.slice(0, 150000);
      }
      if (typeof fields.bio === 'string') {
        sanitizedFields.bio = fields.bio.trim().slice(0, 300);
      }
      if (typeof fields.gradeLevel === 'string') {
        sanitizedFields.gradeLevel = fields.gradeLevel.trim().slice(0, 60);
      }
      if (
        fields.targetExam &&
        ['ZIMSEC', 'Cambridge IGCSE', 'IB Diploma', 'General'].includes(fields.targetExam)
      ) {
        sanitizedFields.targetExam = fields.targetExam;
      }
      if (Array.isArray(fields.interests)) {
        sanitizedFields.interests = fields.interests.slice(0, 12).map((s) => String(s).slice(0, 40));
      }
      if (fields.themePreference === 'light' || fields.themePreference === 'dark') {
        sanitizedFields.themePreference = fields.themePreference;
      }
      if (typeof fields.xp === 'number') sanitizedFields.xp = Math.max(0, Math.round(fields.xp));
      if (fields.dailyXpHistory) {
        const cleanDaily = sanitizeDailyXpHistoryMap(fields.dailyXpHistory);
        if (cleanDaily) sanitizedFields.dailyXpHistory = cleanDaily;
      }
      if (typeof fields.streakDays === 'number') {
        sanitizedFields.streakDays = Math.max(0, Math.round(fields.streakDays));
      }
      if (typeof fields.lastStreakDate === 'string' && fields.lastStreakDate.trim()) {
        sanitizedFields.lastStreakDate = fields.lastStreakDate.trim().slice(0, 20);
      }
      if (Array.isArray(fields.weeklyStudyDays)) {
        sanitizedFields.weeklyStudyDays = fields.weeklyStudyDays
          .slice(-14)
          .map((d) => String(d).slice(0, 20));
      }
      if (typeof fields.studyMinutes === 'number') {
        sanitizedFields.studyMinutes = Math.max(0, Math.round(fields.studyMinutes));
      }
      if (typeof fields.betaUnlocked === 'boolean') {
        sanitizedFields.betaUnlocked = fields.betaUnlocked;
      }
      if (typeof fields.betaCodeHash === 'string' && fields.betaCodeHash) {
        sanitizedFields.betaCodeHash = fields.betaCodeHash.slice(0, 128);
      }
      if (!ex.createdAt) {
        sanitizedFields.createdAt = serverTimestamp();
      }
      await updateDoc(ref, {
        ...sanitizedFields,
        updatedAt: serverTimestamp(),
      });

      const effectiveAccountId =
        (sanitizedFields.accountId as string) ||
        (ex.accountId as string) ||
        generateScholarAccountId(uid);

      const nextGradeLevel =
        typeof sanitizedFields.gradeLevel === 'string'
          ? sanitizedFields.gradeLevel
          : typeof ex.gradeLevel === 'string'
            ? ex.gradeLevel
            : '';

      await setDoc(doc(db, 'account_directory', effectiveAccountId), {
        accountId: effectiveAccountId,
        uid,
        displayName: sanitizedFields.displayName ?? ex.displayName ?? 'Scholar',
        avatarUrl: sanitizedFields.avatarUrl ?? ex.avatarUrl ?? '',
        bio: sanitizedFields.bio ?? ex.bio ?? '',
        ...(nextGradeLevel ? { gradeLevel: nextGradeLevel } : {}),
        targetExam: sanitizedFields.targetExam ?? ex.targetExam ?? 'General',
        interests:
          sanitizedFields.interests ??
          (Array.isArray(ex.interests) ? ex.interests.slice(0, 12).map(String) : []),
        xp: sanitizedFields.xp ?? ex.xp ?? 0,
        streakDays: sanitizedFields.streakDays ?? ex.streakDays ?? 0,
        isOnline: true,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  });
}

export async function updateUserPresence(
  uid: string,
  accountId: string | undefined,
  isOnline: boolean,
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const effectiveAccountId = (accountId || generateScholarAccountId(uid)).toUpperCase();
  try {
    await updateDoc(doc(db, 'account_directory', effectiveAccountId), {
      isOnline,
      lastSeen: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  } catch {
    // non-fatal presence update
  }
}

export async function upsertCourseInFirestore(course: Course): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const cid = sanitizeId(course.id);
  const path = `users/${uid}/courses/${cid}`;
  return withDocLock(path, async () => {
    try {
      const courseRef = doc(db, 'users', uid, 'courses', cid);
      const snap = await getDoc(courseRef);
      const safeTitle = (course.title?.trim() || 'Study Session').slice(0, 140);
      const safeSubject = (course.subject?.trim() || 'General').slice(0, 60);
      const safeSummary = (course.summary || '').slice(0, 400);
      const safeCover = (course.coverImage || '').slice(0, 500);
      const safeMsgCount = Math.max(0, Math.min(50000, Math.round(course.messageCount || 0)));

      if (!snap.exists()) {
        await setDoc(courseRef, {
          id: cid,
          ownerId: uid,
          title: safeTitle,
          subject: safeSubject,
          summary: safeSummary,
          coverImage: safeCover,
          messageCount: safeMsgCount,
          offlineCached: Boolean(course.offlineCached),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const ex = snap.data();
        const updatePayload: Record<string, unknown> = {
          title: safeTitle,
          subject: safeSubject,
          summary: safeSummary,
          coverImage: safeCover,
          messageCount: safeMsgCount,
          offlineCached: Boolean(course.offlineCached),
          updatedAt: serverTimestamp(),
        };
        if (!ex.createdAt) {
          updatePayload.createdAt = serverTimestamp();
        }
        await updateDoc(courseRef, updatePayload);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  });
}

export async function updateCourseMetadataInFirestore(
  courseId: string,
  fields: Partial<Pick<Course, 'title' | 'subject' | 'coverImage' | 'summary'>>,
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const cid = sanitizeId(courseId);
  const path = `users/${uid}/courses/${cid}`;
  return withDocLock(path, async () => {
    try {
      const courseRef = doc(db, 'users', uid, 'courses', cid);
      const snap = await getDoc(courseRef);
      if (!snap.exists()) return;
      const ex = snap.data();
      await updateDoc(courseRef, {
        ...(fields.title && fields.title.trim() ? { title: fields.title.trim().slice(0, 140) } : {}),
        ...(fields.subject && fields.subject.trim()
          ? { subject: fields.subject.trim().slice(0, 60) }
          : {}),
        ...(typeof fields.coverImage === 'string'
          ? { coverImage: fields.coverImage.slice(0, 500) }
          : {}),
        ...(typeof fields.summary === 'string' ? { summary: fields.summary.slice(0, 400) } : {}),
        ...(!ex.createdAt ? { createdAt: serverTimestamp() } : {}),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  });
}

export async function deleteCourseInFirestore(courseId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const cid = sanitizeId(courseId);
  const path = `users/${uid}/courses/${cid}`;
  return withDocLock(path, async () => {
    try {
      const courseRef = doc(db, 'users', uid, 'courses', cid);
      const snap = await getDoc(courseRef);
      if (!snap.exists()) return;

      try {
        const msgsSnap = await getDocs(
          query(
            collection(db, 'users', uid, 'courses', cid, 'messages'),
            where('ownerId', '==', uid),
            limit(100),
          ),
        );
        if (!msgsSnap.empty) {
          await Promise.all(msgsSnap.docs.map((d) => deleteDoc(d.ref)));
        }
      } catch (cleanErr) {
        console.warn('Subcollection messages cleanup warning (non-fatal):', cleanErr);
      }
      await deleteDoc(courseRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  });
}

export async function createMessageInFirestore(message: StudyMessage): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const cid = sanitizeId(message.courseId);
  const mid = sanitizeId(message.id);
  const path = `users/${uid}/courses/${cid}/messages/${mid}`;
  return withDocLock(path, async () => {
    try {
      const payload: Record<string, unknown> = {
        id: mid,
        ownerId: uid,
        courseId: cid,
        role: message.role,
        content: (message.content?.trim() || '...').slice(0, 20000),
        hasDiagram: Boolean(message.hasDiagram && message.diagram),
        createdAt: serverTimestamp(),
      };
      if (message.diagram) {
        payload.diagram = stripUndefinedDeep({
          title: (message.diagram.title?.trim() || 'Diagram').slice(0, 140),
          subject: (message.diagram.subject?.trim() || 'General').slice(0, 60),
          ...(message.diagram.caption ? { caption: message.diagram.caption.slice(0, 300) } : {}),
          steps: message.diagram.steps.slice(0, 60),
        });
      }
      if (message.predictiveTip) {
        payload.predictiveTip = message.predictiveTip.slice(0, 500);
      }
      if (message.referenceImages && message.referenceImages.length > 0) {
        payload.referenceImages = stripUndefinedDeep(message.referenceImages.slice(0, 4));
      }
      if (message.keywords && message.keywords.length > 0) {
        payload.keywords = stripUndefinedDeep(message.keywords.slice(0, 10));
      }
      if (message.widgets && message.widgets.length > 0) {
        payload.widgets = stripUndefinedDeep(message.widgets.slice(0, 6));
      }
      await setDoc(doc(db, 'users', uid, 'courses', cid, 'messages', mid), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  });
}

export async function fetchCourseMessagesFromFirestore(
  uid: string,
  courseId: string,
): Promise<StudyMessage[]> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid || currentUid !== uid) return [];
  const cid = sanitizeId(courseId);
  const path = `users/${uid}/courses/${cid}/messages`;
  try {
    const q = query(
      collection(db, 'users', uid, 'courses', cid, 'messages'),
      where('ownerId', '==', uid),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const createdAt =
          typeof data.createdAt?.toMillis === 'function' ? data.createdAt.toMillis() : Date.now();
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId ?? uid),
          courseId: String(data.courseId ?? cid),
          role: data.role === 'user' ? ('user' as const) : ('assistant' as const),
          content: String(data.content ?? ''),
          hasDiagram: Boolean(data.hasDiagram && data.diagram),
          diagram: data.diagram as StudyMessage['diagram'],
          referenceImages: Array.isArray(data.referenceImages)
            ? (data.referenceImages as StudyMessage['referenceImages'])
            : undefined,
          keywords: Array.isArray(data.keywords)
            ? (data.keywords as KeywordDefinition[])
            : undefined,
          widgets: Array.isArray(data.widgets)
            ? (data.widgets as StudyWidget[])
            : undefined,
          predictiveTip:
            typeof data.predictiveTip === 'string' ? data.predictiveTip : undefined,
          createdAt,
          animateReveal: false,
        };
      })
      .sort((a, b) => a.createdAt - b.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createHighlightInFirestore(highlight: HighlightNote): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const hid = sanitizeId(highlight.id);
  const cid = sanitizeId(highlight.courseId);
  const path = `users/${uid}/highlights/${hid}`;
  return withDocLock(path, async () => {
    try {
      await setDoc(doc(db, 'users', uid, 'highlights', hid), {
        id: hid,
        ownerId: uid,
        courseId: cid,
        courseTitle: (highlight.courseTitle?.trim() || 'Study Session').slice(0, 140),
        excerpt: (highlight.excerpt?.trim() || 'Highlight').slice(0, 2000),
        color: highlight.color,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  });
}

export async function fetchUserHighlightsFromFirestore(uid: string): Promise<HighlightNote[]> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid || currentUid !== uid) return [];
  const path = `users/${uid}/highlights`;
  try {
    const q = query(
      collection(db, 'users', uid, 'highlights'),
      where('ownerId', '==', uid),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const createdAt =
          typeof data.createdAt?.toMillis === 'function' ? data.createdAt.toMillis() : Date.now();
        const color = (['amber', 'cobalt', 'emerald', 'ink'].includes(String(data.color))
          ? data.color
          : 'amber') as HighlightColor;
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId ?? uid),
          courseId: String(data.courseId ?? 'general_study'),
          courseTitle: String(data.courseTitle ?? 'Study Session'),
          excerpt: String(data.excerpt ?? ''),
          color,
          createdAt,
        };
      })
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteHighlightInFirestore(highlightId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const hid = sanitizeId(highlightId);
  const path = `users/${uid}/highlights/${hid}`;
  return withDocLock(path, async () => {
    try {
      const ref = doc(db, 'users', uid, 'highlights', hid);
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      await deleteDoc(ref);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  });
}

export async function syncLeaderboardInFirestore(entry: LeaderboardEntry): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || uid !== entry.uid) return;
  const path = `leaderboard/${uid}`;
  return withDocLock(path, async () => {
    try {
      const leadRef = doc(db, 'leaderboard', uid);
      const snap = await getDoc(leadRef);
      const safeDisplayName = (entry.displayName?.trim() || 'Scholar').slice(0, 80);
      const safeTopSubject = (entry.topSubject?.trim() || 'Mathematics').slice(0, 60);
      if (!snap.exists()) {
        await setDoc(leadRef, {
          uid,
          displayName: safeDisplayName,
          topSubject: safeTopSubject,
          xp: Math.max(0, Math.round(entry.xp || 0)),
          streakDays: Math.max(0, Math.round(entry.streakDays || 0)),
          coursesCompleted: Math.max(0, Math.round(entry.coursesCompleted || 0)),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(leadRef, {
          displayName: safeDisplayName,
          topSubject: safeTopSubject,
          xp: Math.max(0, Math.round(entry.xp || 0)),
          streakDays: Math.max(0, Math.round(entry.streakDays || 0)),
          coursesCompleted: Math.max(0, Math.round(entry.coursesCompleted || 0)),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  });
}

export function subscribeUserCourses(
  uid: string,
  onData: (courses: Course[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = `users/${uid}/courses`;
  const q = query(
    collection(db, 'users', uid, 'courses'),
    where('ownerId', '==', uid),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: Course[] = snap.docs.map((d) => {
        const data = d.data();
        const updatedAt =
          typeof data.updatedAt?.toMillis === 'function' ? data.updatedAt.toMillis() : Date.now();
        const createdAt =
          typeof data.createdAt?.toMillis === 'function' ? data.createdAt.toMillis() : Date.now();
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId ?? uid),
          title: String(data.title ?? 'Untitled Session'),
          subject: String(data.subject ?? 'General'),
          summary: String(data.summary ?? ''),
          coverImage: String(data.coverImage ?? ''),
          messageCount: Number(data.messageCount ?? 0),
          offlineCached: Boolean(data.offlineCached),
          createdAt,
          updatedAt,
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    },
  );
}

export function subscribeLeaderboard(
  onData: (entries: LeaderboardEntry[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = 'leaderboard';
  const q = query(
    collection(db, 'leaderboard'),
    where('xp', '>=', 0),
    orderBy('xp', 'desc'),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: LeaderboardEntry[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid ?? d.id),
          displayName: String(data.displayName ?? 'Scholar'),
          topSubject: String(data.topSubject ?? 'Mathematics'),
          xp: Number(data.xp ?? 0),
          streakDays: Number(data.streakDays ?? 0),
          coursesCompleted: Number(data.coursesCompleted ?? 0),
          updatedAt:
            typeof data.updatedAt?.toMillis === 'function' ? data.updatedAt.toMillis() : Date.now(),
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    },
  );
}

// ==========================================
// Community, Friends, and Directory Services
// ==========================================

function parseDirectoryEntry(data: Record<string, unknown>, fallbackId = ''): ScholarDirectoryEntry {
  const updatedAt =
    typeof (data.updatedAt as { toMillis?: () => number })?.toMillis === 'function'
      ? (data.updatedAt as { toMillis: () => number }).toMillis()
      : Date.now();
  const lastSeen =
    typeof (data.lastSeen as { toMillis?: () => number })?.toMillis === 'function'
      ? (data.lastSeen as { toMillis: () => number }).toMillis()
      : typeof data.lastSeen === 'number'
        ? data.lastSeen
        : updatedAt;
  return {
    accountId: String(data.accountId ?? fallbackId),
    uid: String(data.uid ?? ''),
    displayName: String(data.displayName ?? 'Scholar'),
    avatarUrl: data.avatarUrl ? String(data.avatarUrl) : undefined,
    bio: data.bio ? String(data.bio) : undefined,
    gradeLevel:
      typeof data.gradeLevel === 'string' && data.gradeLevel.trim()
        ? data.gradeLevel.trim()
        : undefined,
    targetExam: data.targetExam as SyllabusBoard | undefined,
    interests: Array.isArray(data.interests) ? data.interests.map(String) : undefined,
    xp: Number(data.xp ?? 0),
    streakDays: Number(data.streakDays ?? 0),
    isOnline: Boolean(data.isOnline),
    lastSeen,
    updatedAt,
  };
}

export async function searchScholarByAccountId(
  accountId: string,
): Promise<ScholarDirectoryEntry | null> {
  const cleanId = accountId.trim().toUpperCase().slice(0, 32);
  if (!cleanId) return null;
  const path = `account_directory/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'account_directory', cleanId));
    if (!snap.exists()) return null;
    return parseDirectoryEntry(snap.data() as Record<string, unknown>, cleanId);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function searchScholarByUid(uid: string): Promise<ScholarDirectoryEntry | null> {
  if (!uid) return null;
  const candidateId = generateScholarAccountId(uid);
  const direct = await searchScholarByAccountId(candidateId).catch(() => null);
  if (direct && direct.uid === uid) return direct;
  if (!auth.currentUser) return null;
  try {
    const q = query(collection(db, 'account_directory'), where('uid', '==', uid), where('xp', '>=', 0), limit(5));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return parseDirectoryEntry(snap.docs[0].data() as Record<string, unknown>, snap.docs[0].id);
  } catch {
    return null;
  }
}

export async function fetchRecentScholarsDirectory(
  myUid: string,
  maxResults = 24,
): Promise<ScholarDirectoryEntry[]> {
  if (!auth.currentUser) return [];
  try {
    const q = query(collection(db, 'account_directory'), where('xp', '>=', 0), limit(50));
    const snap = await getDocs(q);
    const list: ScholarDirectoryEntry[] = [];
    for (const d of snap.docs) {
      const entry = parseDirectoryEntry(d.data() as Record<string, unknown>, d.id);
      if (entry.uid && entry.uid !== myUid) {
        list.push(entry);
      }
    }
    return list
      .sort((a, b) => (b.isOnline ? 1 : 0) - (a.isOnline ? 1 : 0) || b.xp - a.xp)
      .slice(0, maxResults);
  } catch (err) {
    console.warn('fetchRecentScholarsDirectory error:', err);
    return [];
  }
}

export async function searchScholarsByName(
  nameQuery: string,
): Promise<ScholarDirectoryEntry[]> {
  const qStr = nameQuery.trim().toLowerCase();
  if (!qStr) return [];
  try {
    const q = query(collection(db, 'account_directory'), where('xp', '>=', 0), limit(50));
    const snap = await getDocs(q);
    const results: ScholarDirectoryEntry[] = [];
    for (const d of snap.docs) {
      const data = d.data();
      const name = String(data.displayName ?? '').toLowerCase();
      const accountId = String(data.accountId ?? '').toLowerCase();
      if (name.includes(qStr) || accountId.includes(qStr)) {
        results.push(parseDirectoryEntry(data as Record<string, unknown>, d.id));
      }
    }
    return results.slice(0, 20);
  } catch (err) {
    console.warn('searchScholarsByName error:', err);
    return [];
  }
}

export interface InterestMatchScholar {
  scholar: ScholarDirectoryEntry;
  sharedInterests: string[];
}

export async function findScholarsWithSimilarInterests(
  myInterests: string[],
  myUid: string,
): Promise<InterestMatchScholar[]> {
  if (!auth.currentUser || !Array.isArray(myInterests) || myInterests.length === 0) return [];
  const normalizedMap = new Map<string, string>();
  for (const item of myInterests) {
    const trimmed = item.trim();
    if (trimmed) normalizedMap.set(trimmed.toLowerCase(), trimmed);
  }
  if (normalizedMap.size === 0) return [];

  try {
    const q = query(collection(db, 'account_directory'), where('xp', '>=', 0), limit(50));
    const snap = await getDocs(q);
    const matches: InterestMatchScholar[] = [];
    for (const d of snap.docs) {
      const data = d.data();
      const uid = String(data.uid ?? '');
      if (!uid || uid === myUid) continue;
      const theirInterests = Array.isArray(data.interests) ? data.interests.map(String) : [];
      if (theirInterests.length === 0) continue;

      const shared: string[] = [];
      for (const item of theirInterests) {
        const canonical = normalizedMap.get(item.trim().toLowerCase());
        if (canonical && !shared.includes(canonical)) {
          shared.push(canonical);
        }
      }
      if (shared.length === 0) continue;

      matches.push({
        scholar: parseDirectoryEntry(data as Record<string, unknown>, d.id),
        sharedInterests: shared,
      });
    }

    return matches
      .sort((a, b) => b.sharedInterests.length - a.sharedInterests.length)
      .slice(0, 18);
  } catch (err) {
    console.warn('findScholarsWithSimilarInterests error:', err);
    return [];
  }
}

export function isRogueGroupName(name?: string | null): boolean {
  const normalized = (name || '').trim().toLowerCase();
  return normalized === 'pure sciences community' || normalized.includes('pure sciences community');
}

function parseConversationDoc(d: { id: string; data: () => Record<string, unknown> }): Conversation {
  const data = d.data();
  const createdAt =
    typeof (data.createdAt as { toMillis?: () => number })?.toMillis === 'function'
      ? (data.createdAt as { toMillis: () => number }).toMillis()
      : Date.now();
  const updatedAt =
    typeof (data.updatedAt as { toMillis?: () => number })?.toMillis === 'function'
      ? (data.updatedAt as { toMillis: () => number }).toMillis()
      : Date.now();
  const lm = data.lastMessage as Record<string, unknown> | undefined;
  return {
    id: String(data.id ?? d.id),
    type: data.type as 'direct' | 'group',
    name: data.name ? String(data.name) : undefined,
    topic: data.topic ? String(data.topic) : undefined,
    subject: data.subject ? String(data.subject) : undefined,
    syllabus: data.syllabus as SyllabusBoard | undefined,
    avatarUrl: data.avatarUrl ? String(data.avatarUrl) : undefined,
    isPublic: Boolean(data.isPublic),
    createdBy: String(data.createdBy ?? ''),
    adminUids: Array.isArray(data.adminUids)
      ? data.adminUids.map(String)
      : data.createdBy
        ? [String(data.createdBy)]
        : [],
    memberUids: Array.isArray(data.memberUids) ? data.memberUids.map(String) : [],
    memberDetails:
      data.memberDetails && typeof data.memberDetails === 'object'
        ? (data.memberDetails as Record<string, ConversationMemberInfo>)
        : undefined,
    lastMessage:
      lm && typeof lm === 'object'
        ? {
            content: String(lm.content ?? ''),
            senderUid: String(lm.senderUid ?? ''),
            senderName: String(lm.senderName ?? ''),
            role: lm.role as 'user' | 'assistant' | 'system' | undefined,
            createdAt: typeof lm.createdAt === 'number' ? lm.createdAt : Date.now(),
          }
        : undefined,
    createdAt,
    updatedAt,
  };
}

export async function fetchPublicStudyGroups(): Promise<Conversation[]> {
  if (!auth.currentUser) return [];
  try {
    const q = query(
      collection(db, 'conversations'),
      where('isPublic', '==', true),
      limit(30),
    );
    const snap = await getDocs(q);
    const all = snap.docs.map((d) => parseConversationDoc(d));
    const kept: Conversation[] = [];
    for (const conv of all) {
      if (isRogueGroupName(conv.name)) {
        deleteConversationOffline(conv.id).catch(() => {});
        const uid = auth.currentUser?.uid;
        if (uid && (conv.createdBy === uid || conv.adminUids?.includes(uid))) {
          deleteDoc(doc(db, 'conversations', conv.id)).catch(() => {});
        }
        continue;
      }
      kept.push(conv);
    }
    return kept.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (err) {
    console.warn('fetchPublicStudyGroups error:', err);
    return [];
  }
}

export async function sendFriendRequest(
  sender: UserProfile,
  targetAccountId: string,
): Promise<{ success: boolean; message: string }> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid || currentUid !== sender.uid) {
    throw new Error('You must be signed in to send friend requests.');
  }
  const cleanTarget = targetAccountId.trim().toUpperCase().slice(0, 32);
  if (!cleanTarget) throw new Error('Please enter a valid Scholar ID.');
  const senderAccId = sender.accountId || generateScholarAccountId(sender.uid);
  if (cleanTarget === senderAccId || cleanTarget === sender.accountId) {
    throw new Error('You cannot add your own Scholar ID.');
  }

  const targetScholar = await searchScholarByAccountId(cleanTarget);
  if (!targetScholar || !targetScholar.uid) {
    throw new Error(`Scholar with ID "${cleanTarget}" was not found.`);
  }

  const requestId = sanitizeId(`req_${sender.uid.slice(0, 10)}_${targetScholar.uid.slice(0, 10)}`);
  const path = `friend_requests/${requestId}`;

  return withDocLock(path, async () => {
    try {
      try {
        const existingReq = await getDoc(doc(db, 'friend_requests', requestId));
        if (existingReq.exists()) {
          const exData = existingReq.data();
          if (exData.status === 'pending') {
            return { success: true, message: 'Friend request is already pending!' };
          }
          if (exData.status === 'accepted') {
            return { success: true, message: 'You are already study partners with this scholar!' };
          }
        }
      } catch (probeErr) {
        console.debug('Probe existing friend request returned:', probeErr);
      }

      const senderAccountId = sender.accountId || generateScholarAccountId(sender.uid);
      const receiverAccountId = targetScholar.accountId || cleanTarget;

      await setDoc(doc(db, 'friend_requests', requestId), {
        id: requestId,
        senderUid: sender.uid,
        senderAccountId,
        senderName: (sender.displayName?.trim() || 'Scholar').slice(0, 80),
        senderAvatarUrl: (sender.avatarUrl || '').slice(0, 150000),
        receiverUid: targetScholar.uid,
        receiverAccountId,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return {
        success: true,
        message: `Friend request sent to ${targetScholar.displayName} (${receiverAccountId})!`,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  });
}

export function subscribeIncomingFriendRequests(
  uid: string,
  onData: (requests: FriendRequest[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = 'friend_requests';
  const q = query(
    collection(db, 'friend_requests'),
    where('receiverUid', '==', uid),
    where('status', '==', 'pending'),
    limit(25),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: FriendRequest[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          senderUid: String(data.senderUid ?? ''),
          senderAccountId: String(data.senderAccountId ?? ''),
          senderName: String(data.senderName ?? 'Scholar'),
          senderAvatarUrl: data.senderAvatarUrl ? String(data.senderAvatarUrl) : undefined,
          receiverUid: String(data.receiverUid ?? uid),
          receiverAccountId: String(data.receiverAccountId ?? ''),
          status: data.status as FriendRequest['status'],
          createdAt:
            typeof data.createdAt?.toMillis === 'function' ? data.createdAt.toMillis() : Date.now(),
          updatedAt:
            typeof data.updatedAt?.toMillis === 'function' ? data.updatedAt.toMillis() : Date.now(),
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    },
  );
}

export function subscribeOutgoingFriendRequests(
  uid: string,
  onData: (requests: FriendRequest[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = 'friend_requests';
  const q = query(
    collection(db, 'friend_requests'),
    where('senderUid', '==', uid),
    limit(25),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: FriendRequest[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          senderUid: String(data.senderUid ?? uid),
          senderAccountId: String(data.senderAccountId ?? ''),
          senderName: String(data.senderName ?? 'Scholar'),
          senderAvatarUrl: data.senderAvatarUrl ? String(data.senderAvatarUrl) : undefined,
          receiverUid: String(data.receiverUid ?? ''),
          receiverAccountId: String(data.receiverAccountId ?? ''),
          status: data.status as FriendRequest['status'],
          createdAt:
            typeof data.createdAt?.toMillis === 'function' ? data.createdAt.toMillis() : Date.now(),
          updatedAt:
            typeof data.updatedAt?.toMillis === 'function' ? data.updatedAt.toMillis() : Date.now(),
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    },
  );
}

export async function respondToFriendRequest(
  req: FriendRequest,
  accept: boolean,
  myProfile: UserProfile,
): Promise<void> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid || currentUid !== myProfile.uid || currentUid !== req.receiverUid) {
    throw new Error('Unauthorized friend request response.');
  }

  const path = `friend_requests/${req.id}`;
  return withDocLock(path, async () => {
    try {
      // 1. Update friend request status
      await updateDoc(doc(db, 'friend_requests', req.id), {
        status: accept ? 'accepted' : 'declined',
        updatedAt: serverTimestamp(),
      });

      // 2. If accepted, add friend to my personal roster
      if (accept) {
        const fid = sanitizeId(req.senderUid);
        const friendDocPath = `users/${myProfile.uid}/friends/${fid}`;
        try {
          const myFriendRef = doc(db, 'users', myProfile.uid, 'friends', fid);
          const friendSnap = await getDoc(myFriendRef);
          const friendAccountId = req.senderAccountId || generateScholarAccountId(req.senderUid);
          const friendName = (req.senderName || 'Scholar').trim().slice(0, 80) || 'Scholar';
          const friendAvatarUrl = (req.senderAvatarUrl || '').slice(0, 150000);

          if (!friendSnap.exists()) {
            await setDoc(myFriendRef, {
              id: fid,
              friendUid: fid,
              friendAccountId,
              friendName,
              friendAvatarUrl,
              friendXp: 0,
              friendStreak: 0,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            await updateDoc(myFriendRef, {
              friendName,
              friendAvatarUrl,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (subErr) {
          console.warn('Failed to save friend entry locally after accepting:', subErr);
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  });
}

export async function syncFriendEntry(myUid: string, friend: FriendEntry): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== myUid) return;
  const fid = sanitizeId(friend.friendUid);
  const path = `users/${myUid}/friends/${fid}`;
  return withDocLock(path, async () => {
    try {
      const ref = doc(db, 'users', myUid, 'friends', fid);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          id: fid,
          friendUid: fid,
          friendAccountId: friend.friendAccountId,
          friendName: (friend.friendName?.trim() || 'Scholar').slice(0, 80),
          friendAvatarUrl: (friend.friendAvatarUrl || '').slice(0, 150000),
          friendXp: Math.max(0, Math.round(friend.friendXp || 0)),
          friendStreak: Math.max(0, Math.round(friend.friendStreak || 0)),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          friendName: (friend.friendName?.trim() || 'Scholar').slice(0, 80),
          friendAvatarUrl: (friend.friendAvatarUrl || '').slice(0, 150000),
          friendXp: Math.max(0, Math.round(friend.friendXp || 0)),
          friendStreak: Math.max(0, Math.round(friend.friendStreak || 0)),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  });
}

export async function removeFriendFromFirestore(
  myUid: string,
  friendUid: string,
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== myUid) return;
  const fid = sanitizeId(friendUid);
  const path = `users/${myUid}/friends/${fid}`;
  return withDocLock(path, async () => {
    try {
      const ref = doc(db, 'users', myUid, 'friends', fid);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await deleteDoc(ref);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  });
}

export function subscribeUserFriends(
  uid: string,
  onData: (friends: FriendEntry[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = `users/${uid}/friends`;
  const q = query(collection(db, 'users', uid, 'friends'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const items: FriendEntry[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          friendUid: String(data.friendUid ?? d.id),
          friendAccountId: String(data.friendAccountId ?? ''),
          friendName: String(data.friendName ?? 'Scholar'),
          friendAvatarUrl: data.friendAvatarUrl ? String(data.friendAvatarUrl) : undefined,
          friendXp: Number(data.friendXp ?? 0),
          friendStreak: Number(data.friendStreak ?? 0),
          createdAt:
            typeof data.createdAt?.toMillis === 'function' ? data.createdAt.toMillis() : Date.now(),
          updatedAt:
            typeof data.updatedAt?.toMillis === 'function' ? data.updatedAt.toMillis() : Date.now(),
        };
      });
      // Save permanently to local IndexedDB
      saveFriendsOffline(items).catch(() => {});
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    },
  );
}

// ==========================================
// Conversations & Study Groups Services
// ==========================================

export async function createDirectConversation(
  myProfile: UserProfile,
  friend: { uid: string; accountId: string; displayName: string; avatarUrl?: string },
): Promise<string> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid || currentUid !== myProfile.uid) {
    throw new Error('Sign in required to start a chat.');
  }
  const friendUid = sanitizeId(friend.uid);
  if (currentUid === friendUid) {
    throw new Error('Cannot start a direct chat with yourself.');
  }

  const uids = [currentUid, friendUid].sort();
  const conversationId = sanitizeId(`dm_${uids[0].slice(0, 10)}_${uids[1].slice(0, 10)}`);
  const path = `conversations/${conversationId}`;

  return withDocLock(path, async () => {
    try {
      const ref = doc(db, 'conversations', conversationId);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        const myInfo: ConversationMemberInfo = {
          uid: currentUid,
          accountId: myProfile.accountId || generateScholarAccountId(currentUid),
          displayName: (myProfile.displayName?.trim() || 'Scholar').slice(0, 80),
          avatarUrl: myProfile.avatarUrl,
          role: 'owner',
        };
        const friendInfo: ConversationMemberInfo = {
          uid: friendUid,
          accountId: friend.accountId || generateScholarAccountId(friendUid),
          displayName: (friend.displayName?.trim() || 'Scholar').slice(0, 80),
          avatarUrl: friend.avatarUrl,
          role: 'member',
        };

        await setDoc(ref, {
          id: conversationId,
          type: 'direct',
          createdBy: currentUid,
          memberUids: uids,
          memberDetails: {
            [currentUid]: stripUndefinedDeep(myInfo),
            [friendUid]: stripUndefinedDeep(friendInfo),
          },
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return conversationId;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  });
}

export async function createStudyGroup(
  creator: UserProfile,
  data: {
    name: string;
    topic?: string;
    subject?: string;
    syllabus?: SyllabusBoard;
    avatarUrl?: string;
    isPublic?: boolean;
    memberUids: string[];
    memberDetails: Record<string, ConversationMemberInfo>;
  },
): Promise<string> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid || currentUid !== creator.uid) {
    throw new Error('Sign in with Google required to create a study group.');
  }

  const allUids = Array.from(new Set([currentUid, ...data.memberUids])).slice(0, 50);
  if (allUids.length < 1) {
    throw new Error('A study group must have at least 1 member.');
  }

  const conversationId = sanitizeId(
    `grp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  );
  const path = `conversations/${conversationId}`;

  return withDocLock(path, async () => {
    try {
      const creatorInfo: ConversationMemberInfo = {
        uid: currentUid,
        accountId: creator.accountId || generateScholarAccountId(currentUid),
        displayName: (creator.displayName?.trim() || 'Scholar').slice(0, 80),
        avatarUrl: creator.avatarUrl,
        role: 'owner',
        isOnline: true,
      };

      const finalDetails = {
        ...data.memberDetails,
        [currentUid]: creatorInfo,
      };

      const payload: Record<string, unknown> = {
        id: conversationId,
        type: 'group',
        name: (data.name?.trim() || 'Study Group').slice(0, 100),
        isPublic: Boolean(data.isPublic),
        createdBy: currentUid,
        adminUids: [currentUid],
        memberUids: allUids,
        memberDetails: stripUndefinedDeep(finalDetails),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (data.topic && data.topic.trim()) {
        payload.topic = data.topic.trim().slice(0, 160);
      }
      if (data.subject && data.subject.trim()) {
        payload.subject = data.subject.trim().slice(0, 60);
      }
      if (data.syllabus && ['ZIMSEC', 'Cambridge IGCSE', 'IB Diploma', 'General'].includes(data.syllabus)) {
        payload.syllabus = data.syllabus;
      }
      if (data.avatarUrl && data.avatarUrl.trim()) {
        payload.avatarUrl = data.avatarUrl.slice(0, 240000);
      }

      await setDoc(doc(db, 'conversations', conversationId), payload);

      saveConversationOffline({
        id: conversationId,
        type: 'group',
        name: payload.name as string,
        topic: payload.topic as string | undefined,
        subject: payload.subject as string | undefined,
        syllabus: payload.syllabus as SyllabusBoard | undefined,
        avatarUrl: payload.avatarUrl as string | undefined,
        isPublic: Boolean(data.isPublic),
        createdBy: currentUid,
        adminUids: [currentUid],
        memberUids: allUids,
        memberDetails: stripUndefinedDeep(finalDetails),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }).catch(() => {});

      return conversationId;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  });
}

export async function joinPublicStudyGroup(
  conversationId: string,
  user: UserProfile,
): Promise<Conversation> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid || currentUid !== user.uid) {
    throw new Error('Sign in with Google required to join a public study group.');
  }
  const cid = sanitizeId(conversationId);
  const path = `conversations/${cid}`;
  return withDocLock(path, async () => {
    try {
      const ref = doc(db, 'conversations', cid);
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Study group no longer exists.');
      const conv = parseConversationDoc(snap as { id: string; data: () => Record<string, unknown> });
      if (conv.memberUids.includes(currentUid)) {
        return conv;
      }
      const nextUids = Array.from(new Set([...conv.memberUids, currentUid])).slice(0, 50);
      const myInfo: ConversationMemberInfo = {
        uid: currentUid,
        accountId: user.accountId || generateScholarAccountId(currentUid),
        displayName: (user.displayName?.trim() || 'Scholar').slice(0, 80),
        avatarUrl: user.avatarUrl,
        role: 'member',
        isOnline: true,
      };
      const nextDetails = {
        ...(conv.memberDetails || {}),
        [currentUid]: stripUndefinedDeep(myInfo),
      };
      await updateDoc(ref, {
        memberUids: nextUids,
        memberDetails: stripUndefinedDeep(nextDetails),
        updatedAt: serverTimestamp(),
      });
      const updatedConv: Conversation = {
        ...conv,
        memberUids: nextUids,
        memberDetails: nextDetails,
        updatedAt: Date.now(),
      };
      saveConversationOffline(updatedConv).catch(() => {});
      return updatedConv;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  });
}

export async function updateStudyGroupDetails(
  conversationId: string,
  patch: {
    name?: string;
    topic?: string;
    subject?: string;
    syllabus?: SyllabusBoard;
    avatarUrl?: string;
    isPublic?: boolean;
  },
): Promise<void> {
  if (!auth.currentUser) throw new Error('Sign in required.');
  const cid = sanitizeId(conversationId);
  const path = `conversations/${cid}`;
  return withDocLock(path, async () => {
    try {
      const ref = doc(db, 'conversations', cid);
      const payload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (typeof patch.name === 'string' && patch.name.trim()) {
        payload.name = patch.name.trim().slice(0, 100);
      }
      if (typeof patch.topic === 'string') {
        payload.topic = patch.topic.trim().slice(0, 160);
      }
      if (typeof patch.subject === 'string' && patch.subject.trim()) {
        payload.subject = patch.subject.trim().slice(0, 60);
      }
      if (patch.syllabus && ['ZIMSEC', 'Cambridge IGCSE', 'IB Diploma', 'General'].includes(patch.syllabus)) {
        payload.syllabus = patch.syllabus;
      }
      if (typeof patch.avatarUrl === 'string') {
        payload.avatarUrl = patch.avatarUrl.slice(0, 240000);
      }
      if (typeof patch.isPublic === 'boolean') {
        payload.isPublic = patch.isPublic;
      }
      await updateDoc(ref, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  });
}

export async function setGroupMemberAdmin(
  conversationId: string,
  targetUid: string,
  makeAdmin: boolean,
): Promise<void> {
  if (!auth.currentUser) throw new Error('Sign in required.');
  const cid = sanitizeId(conversationId);
  const path = `conversations/${cid}`;
  return withDocLock(path, async () => {
    try {
      const ref = doc(db, 'conversations', cid);
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Group not found.');
      const conv = parseConversationDoc(snap as { id: string; data: () => Record<string, unknown> });
      if (targetUid === conv.createdBy && !makeAdmin) {
        throw new Error('The group creator must remain an owner/admin.');
      }
      const existingAdmins = new Set(conv.adminUids && conv.adminUids.length > 0 ? conv.adminUids : [conv.createdBy]);
      if (makeAdmin) {
        existingAdmins.add(targetUid);
      } else {
        existingAdmins.delete(targetUid);
      }
      existingAdmins.add(conv.createdBy);

      const nextDetails = { ...(conv.memberDetails || {}) };
      if (nextDetails[targetUid]) {
        nextDetails[targetUid] = {
          ...nextDetails[targetUid],
          role: targetUid === conv.createdBy ? 'owner' : makeAdmin ? 'admin' : 'member',
        };
      }
      await updateDoc(ref, {
        adminUids: Array.from(existingAdmins).slice(0, 50),
        memberDetails: stripUndefinedDeep(nextDetails),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  });
}

export async function addMembersToStudyGroup(
  conversationId: string,
  newMembers: ConversationMemberInfo[],
): Promise<void> {
  if (!auth.currentUser || newMembers.length === 0) return;
  const cid = sanitizeId(conversationId);
  const path = `conversations/${cid}`;
  return withDocLock(path, async () => {
    try {
      const ref = doc(db, 'conversations', cid);
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Group not found.');
      const conv = parseConversationDoc(snap as { id: string; data: () => Record<string, unknown> });
      const nextUids = Array.from(
        new Set([...conv.memberUids, ...newMembers.map((m) => m.uid)]),
      ).slice(0, 50);
      const nextDetails = { ...(conv.memberDetails || {}) };
      for (const m of newMembers) {
        if (!nextDetails[m.uid]) {
          nextDetails[m.uid] = stripUndefinedDeep({ ...m, role: m.role || 'member' });
        }
      }
      await updateDoc(ref, {
        memberUids: nextUids,
        memberDetails: stripUndefinedDeep(nextDetails),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  });
}

export async function removeOrLeaveStudyGroup(
  conversationId: string,
  targetUid: string,
): Promise<void> {
  if (!auth.currentUser) throw new Error('Sign in required.');
  const cid = sanitizeId(conversationId);
  const path = `conversations/${cid}`;
  return withDocLock(path, async () => {
    try {
      const ref = doc(db, 'conversations', cid);
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      const conv = parseConversationDoc(snap as { id: string; data: () => Record<string, unknown> });
      if (targetUid === conv.createdBy) {
        throw new Error('Group owner cannot leave without deleting the group.');
      }
      const nextUids = conv.memberUids.filter((u) => u !== targetUid);
      const nextAdmins = (conv.adminUids || [conv.createdBy]).filter((u) => u !== targetUid);
      const nextDetails = { ...(conv.memberDetails || {}) };
      delete nextDetails[targetUid];
      await updateDoc(ref, {
        memberUids: nextUids,
        adminUids: nextAdmins.length > 0 ? nextAdmins : [conv.createdBy],
        memberDetails: stripUndefinedDeep(nextDetails),
        updatedAt: serverTimestamp(),
      });
      if (targetUid === auth.currentUser?.uid) {
        deleteConversationOffline(cid).catch(() => {});
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  });
}

export async function deleteStudyGroup(conversationId: string): Promise<void> {
  if (!auth.currentUser) throw new Error('Sign in required.');
  const cid = sanitizeId(conversationId);
  const path = `conversations/${cid}`;
  return withDocLock(path, async () => {
    try {
      try {
        const msgsSnap = await getDocs(
          query(collection(db, 'conversations', cid, 'messages'), limit(100)),
        );
        if (!msgsSnap.empty) {
          await Promise.all(msgsSnap.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
        }
      } catch {
        // ignore partial message cleanup error
      }
      await deleteDoc(doc(db, 'conversations', cid));
      await deleteConversationOffline(cid);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  });
}

export function subscribeUserConversations(
  uid: string,
  onData: (conversations: Conversation[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = 'conversations';
  const q = query(
    collection(db, 'conversations'),
    where('memberUids', 'array-contains', uid),
    limit(30),
  );
  return onSnapshot(
    q,
    (snap) => {
      const parsed: Conversation[] = snap.docs.map((d) => parseConversationDoc(d));
      const items: Conversation[] = [];
      for (const conv of parsed) {
        if (isRogueGroupName(conv.name)) {
          deleteConversationOffline(conv.id).catch(() => {});
          if (conv.createdBy === uid || conv.adminUids?.includes(uid)) {
            deleteDoc(doc(db, 'conversations', conv.id)).catch(() => {});
          } else {
            removeOrLeaveStudyGroup(conv.id, uid).catch(() => {});
          }
          continue;
        }
        items.push(conv);
      }

      // Save permanently into device IndexedDB
      saveConversationsOffline(items).catch(() => {});
      onData(items.sort((a, b) => b.updatedAt - a.updatedAt));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    },
  );
}

export function subscribeConversationMessages(
  conversationId: string,
  onData: (messages: ConversationMessage[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const cid = sanitizeId(conversationId);
  const path = `conversations/${cid}/messages`;
  const q = query(
    collection(db, 'conversations', cid, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(100),
  );

  return onSnapshot(
    q,
    (snap) => {
      const items: ConversationMessage[] = snap.docs
        .map((d) => {
          const data = d.data();
          const createdAt =
            typeof data.createdAt?.toMillis === 'function' ? data.createdAt.toMillis() : Date.now();
          const expiresAt =
            typeof data.expiresAt?.toMillis === 'function' ? data.expiresAt.toMillis() : undefined;
          return {
            id: String(data.id ?? d.id),
            conversationId: String(data.conversationId ?? cid),
            senderUid: String(data.senderUid ?? ''),
            senderName: String(data.senderName ?? 'Scholar'),
            senderAvatarUrl: data.senderAvatarUrl ? String(data.senderAvatarUrl) : undefined,
            role: data.role as 'user' | 'assistant' | 'system',
            content: String(data.content ?? ''),
            isAiTagged: Boolean(data.isAiTagged),
            sharedResource:
              data.sharedResource && typeof data.sharedResource === 'object'
                ? (data.sharedResource as ConversationMessage['sharedResource'])
                : undefined,
            attachments: Array.isArray(data.attachments)
              ? (data.attachments as ConversationMessage['attachments'])
              : undefined,
            poll:
              data.poll && typeof data.poll === 'object'
                ? (data.poll as ConversationPoll)
                : undefined,
            replyTo:
              data.replyTo && typeof data.replyTo === 'object'
                ? (data.replyTo as ConversationMessage['replyTo'])
                : undefined,
            reactions:
              data.reactions && typeof data.reactions === 'object'
                ? (data.reactions as Record<string, string[]>)
                : undefined,
            starredBy: Array.isArray(data.starredBy) ? data.starredBy.map(String) : undefined,
            deletedFor: Array.isArray(data.deletedFor) ? data.deletedFor.map(String) : undefined,
            editedAt: typeof data.editedAt === 'number' ? data.editedAt : undefined,
            deletedForAll: Boolean(data.deletedForAll),
            expiresAt,
            createdAt,
          };
        })
        .reverse();

      for (const msg of items) {
        saveConversationMessageOffline(msg).catch(() => {});
      }
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    },
  );
}

export async function sendConversationMessage(
  conversationId: string,
  msg: Omit<ConversationMessage, 'id' | 'createdAt'>,
): Promise<string> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid) {
    throw new Error('Please sign in to send messages.');
  }
  const cid = sanitizeId(conversationId);
  const mid = sanitizeId(`msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const path = `conversations/${cid}/messages/${mid}`;

  const effectiveSenderUid =
    msg.role === 'assistant' ? 'epique_ai_tutor' : currentUid;

  if (msg.attachments && msg.attachments.length > 0) {
    const serializedLen = JSON.stringify(msg.attachments).length;
    if (serializedLen > 750000) {
      throw new Error('Combined attachments exceed 750 KB limit. Send fewer or smaller files.');
    }
  }

  return withDocLock(path, async () => {
    try {
      const sevenDaysFromNow = new Date(Date.now() + 7 * 24 * 3600 * 1000);
      const expiresTimestamp = Timestamp.fromDate(sevenDaysFromNow);

      const payload: Record<string, unknown> = {
        id: mid,
        conversationId: cid,
        senderUid: effectiveSenderUid,
        senderName: (msg.senderName?.trim() || 'Scholar').slice(0, 80),
        role: msg.role,
        content: (msg.content?.trim() || '...').slice(0, 12000),
        expiresAt: expiresTimestamp,
        createdAt: serverTimestamp(),
      };

      if (msg.senderAvatarUrl) {
        payload.senderAvatarUrl = msg.senderAvatarUrl.slice(0, 150000);
      }
      if (typeof msg.isAiTagged === 'boolean') {
        payload.isAiTagged = msg.isAiTagged;
      }
      if (msg.sharedResource) {
        payload.sharedResource = stripUndefinedDeep(msg.sharedResource);
      }
      if (msg.attachments && msg.attachments.length > 0) {
        payload.attachments = stripUndefinedDeep(msg.attachments.slice(0, 6));
      }
      if (msg.poll) {
        payload.poll = stripUndefinedDeep({
          id: String(msg.poll.id || `poll_${Date.now()}`).slice(0, 80),
          question: String(msg.poll.question || 'Poll').slice(0, 200),
          allowMultiple: Boolean(msg.poll.allowMultiple),
          createdBy: effectiveSenderUid,
          options: (msg.poll.options || []).slice(0, 6).map((opt, i) => ({
            id: String(opt.id || `opt_${i}`).slice(0, 40),
            text: String(opt.text || `Option ${i + 1}`).slice(0, 120),
            voterUids: Array.isArray(opt.voterUids) ? opt.voterUids.slice(0, 50) : [],
          })),
        });
      }
      if (msg.replyTo) {
        payload.replyTo = stripUndefinedDeep({
          id: String(msg.replyTo.id).slice(0, 128),
          senderName: String(msg.replyTo.senderName || 'Scholar').slice(0, 80),
          content: String(msg.replyTo.content || '').slice(0, 200),
        });
      }

      await setDoc(doc(db, 'conversations', cid, 'messages', mid), payload);

      const snippetText = msg.poll
        ? `Poll: ${msg.poll.question}`.slice(0, 120)
        : msg.content?.trim()
          ? msg.content.trim().slice(0, 120)
          : msg.attachments && msg.attachments.length > 0
            ? `Sent ${msg.attachments[0].name || 'an attachment'}`
            : 'Shared a study resource';

      await updateDoc(doc(db, 'conversations', cid), {
        lastMessage: {
          content: snippetText,
          senderUid: effectiveSenderUid,
          senderName: (msg.senderName?.trim() || 'Scholar').slice(0, 80),
          createdAt: Date.now(),
        },
        updatedAt: serverTimestamp(),
      }).catch(() => {});

      saveConversationMessageOffline({
        ...msg,
        senderUid: effectiveSenderUid,
        id: mid,
        conversationId: cid,
        createdAt: Date.now(),
        expiresAt: sevenDaysFromNow.getTime(),
      }).catch(() => {});

      return mid;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  });
}

export async function voteInConversationPoll(
  conversationId: string,
  messageId: string,
  optionId: string,
  uid: string,
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const cid = sanitizeId(conversationId);
  const mid = sanitizeId(messageId);
  const path = `conversations/${cid}/messages/${mid}`;
  return withDocLock(path, async () => {
    try {
      const ref = doc(db, 'conversations', cid, 'messages', mid);
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      const data = snap.data();
      const poll = data.poll as ConversationPoll | undefined;
      if (!poll || !Array.isArray(poll.options)) return;

      const allowMultiple = Boolean(poll.allowMultiple);
      const nextOptions = poll.options.map((opt) => {
        const voters = Array.isArray(opt.voterUids) ? opt.voterUids.map(String) : [];
        const hasVoted = voters.includes(uid);
        if (opt.id === optionId) {
          return {
            ...opt,
            voterUids: hasVoted
              ? voters.filter((v) => v !== uid)
              : [...voters, uid].slice(0, 50),
          };
        }
        return allowMultiple ? opt : { ...opt, voterUids: voters.filter((v) => v !== uid) };
      });

      await updateDoc(ref, {
        poll: {
          ...poll,
          options: nextOptions,
        },
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  });
}

export async function toggleMessageReaction(
  conversationId: string,
  messageId: string,
  emoji: string,
  uid: string,
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const cid = sanitizeId(conversationId);
  const mid = sanitizeId(messageId);
  const path = `conversations/${cid}/messages/${mid}`;
  return withDocLock(path, async () => {
    try {
      const ref = doc(db, 'conversations', cid, 'messages', mid);
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      const data = snap.data();
      const reactions: Record<string, string[]> =
        data.reactions && typeof data.reactions === 'object'
          ? { ...(data.reactions as Record<string, string[]>) }
          : {};
      const currentList = Array.isArray(reactions[emoji]) ? [...reactions[emoji]] : [];
      if (currentList.includes(uid)) {
        const filtered = currentList.filter((id) => id !== uid);
        if (filtered.length === 0) delete reactions[emoji];
        else reactions[emoji] = filtered;
      } else {
        reactions[emoji] = [...currentList, uid].slice(0, 50);
      }
      await updateDoc(ref, { reactions });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  });
}

export async function toggleStarMessage(
  conversationId: string,
  messageId: string,
  uid: string,
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const cid = sanitizeId(conversationId);
  const mid = sanitizeId(messageId);
  const path = `conversations/${cid}/messages/${mid}`;
  return withDocLock(path, async () => {
    try {
      const ref = doc(db, 'conversations', cid, 'messages', mid);
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      const data = snap.data();
      const currentList = Array.isArray(data.starredBy) ? data.starredBy.map(String) : [];
      const next = currentList.includes(uid)
        ? currentList.filter((id) => id !== uid)
        : [...currentList, uid].slice(0, 50);
      await updateDoc(ref, { starredBy: next });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  });
}

export async function editConversationMessage(
  conversationId: string,
  messageId: string,
  newContent: string,
): Promise<void> {
  if (!auth.currentUser || !newContent.trim()) return;
  const cid = sanitizeId(conversationId);
  const mid = sanitizeId(messageId);
  const path = `conversations/${cid}/messages/${mid}`;
  return withDocLock(path, async () => {
    try {
      await updateDoc(doc(db, 'conversations', cid, 'messages', mid), {
        content: newContent.trim().slice(0, 12000),
        editedAt: Date.now(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  });
}

export async function deleteConversationMessageForMe(
  conversationId: string,
  messageId: string,
  uid: string,
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const cid = sanitizeId(conversationId);
  const mid = sanitizeId(messageId);
  const path = `conversations/${cid}/messages/${mid}`;
  return withDocLock(path, async () => {
    try {
      const ref = doc(db, 'conversations', cid, 'messages', mid);
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      const data = snap.data();
      const currentList = Array.isArray(data.deletedFor) ? data.deletedFor.map(String) : [];
      if (!currentList.includes(uid)) {
        await updateDoc(ref, {
          deletedFor: [...currentList, uid].slice(0, 50),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  });
}

export async function deleteConversationMessageForAll(
  conversationId: string,
  messageId: string,
): Promise<void> {
  if (!auth.currentUser) return;
  const cid = sanitizeId(conversationId);
  const mid = sanitizeId(messageId);
  const path = `conversations/${cid}/messages/${mid}`;
  return withDocLock(path, async () => {
    try {
      await updateDoc(doc(db, 'conversations', cid, 'messages', mid), {
        content: 'This message was deleted',
        deletedForAll: true,
        attachments: [],
        sharedResource: deleteField(),
        poll: deleteField(),
        editedAt: Date.now(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  });
}

/**
 * Automatically prunes cloud messages older than 7 days from the backend Firestore collection.
 * The rule `allow delete: if existing().expiresAt <= request.time` allows conversation members to clean up.
 * All messages remain permanently preserved on each user's local device IndexedDB.
 */
export async function pruneExpiredConversationMessages(
  conversationId: string,
): Promise<number> {
  if (!auth.currentUser) return 0;
  const cid = sanitizeId(conversationId);
  const path = `conversations/${cid}/messages`;
  try {
    const q = query(
      collection(db, 'conversations', cid, 'messages'),
      where('expiresAt', '<=', Timestamp.now()),
      limit(25),
    );
    const snap = await getDocs(q);
    if (snap.empty) return 0;

    let pruned = 0;
    for (const d of snap.docs) {
      await deleteDoc(d.ref).catch(() => {});
      pruned++;
    }
    return pruned;
  } catch (err) {
    console.warn(`Ephemeral prune skipped for conversation ${cid}:`, err);
    return 0;
  }
}

// ==========================================
// Inbox, Duolingo Reports, and Admin Broadcast
// ==========================================

export function subscribeUserInbox(
  uid: string,
  onData: (notifications: UserInboxNotification[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = `users/${uid}/inbox`;
  const q = query(collection(db, 'users', uid, 'inbox'), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const items: UserInboxNotification[] = snap.docs.map((d) => {
        const data = d.data();
        const createdAt =
          typeof data.createdAt?.toMillis === 'function' ? data.createdAt.toMillis() : Date.now();
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId ?? uid),
          type: data.type as UserInboxNotification['type'],
          title: String(data.title ?? 'Notification'),
          body: String(data.body ?? ''),
          read: Boolean(data.read),
          metrics:
            data.metrics && typeof data.metrics === 'object'
              ? (data.metrics as UserInboxNotification['metrics'])
              : undefined,
          actionPayload:
            data.actionPayload && typeof data.actionPayload === 'object'
              ? (data.actionPayload as UserInboxNotification['actionPayload'])
              : undefined,
          createdAt,
        };
      });

      // Save to local IndexedDB
      for (const item of items) {
        saveInboxNotificationOffline(item).catch(() => {});
      }
      onData(items.sort((a, b) => b.createdAt - a.createdAt));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    },
  );
}

export async function markInboxNotificationRead(
  uid: string,
  notificationId: string,
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const nid = sanitizeId(notificationId);
  const path = `users/${uid}/inbox/${nid}`;
  return withDocLock(path, async () => {
    try {
      const ref = doc(db, 'users', uid, 'inbox', nid);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, { read: true });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  });
}

export async function createUserInboxNotification(
  uid: string,
  notif: Omit<UserInboxNotification, 'id' | 'createdAt'>,
): Promise<void> {
  const currentUid = auth.currentUser?.uid;
  const isAdmin = auth.currentUser?.email === 'epiquetechnologies@gmail.com';
  if (!currentUid || (currentUid !== uid && !isAdmin)) return;

  const nid = sanitizeId(`notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const path = `users/${uid}/inbox/${nid}`;
  return withDocLock(path, async () => {
    try {
      const payload: Record<string, unknown> = {
        id: nid,
        ownerId: uid,
        type: notif.type,
        title: (notif.title?.trim() || 'Notification').slice(0, 140),
        body: (notif.body?.trim() || '').slice(0, 2000),
        read: Boolean(notif.read),
        createdAt: serverTimestamp(),
      };
      if (notif.metrics) {
        payload.metrics = stripUndefinedDeep(notif.metrics);
      }
      if (notif.actionPayload) {
        payload.actionPayload = stripUndefinedDeep(notif.actionPayload);
      }
      await setDoc(doc(db, 'users', uid, 'inbox', nid), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  });
}

export function subscribeSystemAnnouncements(
  onData: (announcements: SystemAnnouncement[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = 'announcements';
  const q = query(
    collection(db, 'announcements'),
    orderBy('createdAt', 'desc'),
    limit(25),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: SystemAnnouncement[] = snap.docs.map((d) => {
        const data = d.data();
        const createdAt =
          typeof data.createdAt?.toMillis === 'function' ? data.createdAt.toMillis() : Date.now();
        return {
          id: String(data.id ?? d.id),
          type: data.type as SystemAnnouncement['type'],
          title: String(data.title ?? 'Announcement'),
          summary: String(data.summary ?? ''),
          bodyMarkdown: String(data.bodyMarkdown ?? ''),
          authorName: String(data.authorName ?? 'Epique Technologies'),
          badge: data.badge ? String(data.badge) : undefined,
          actionUrl: data.actionUrl ? String(data.actionUrl) : undefined,
          metrics:
            data.metrics && typeof data.metrics === 'object'
              ? (data.metrics as SystemAnnouncement['metrics'])
              : undefined,
          createdAt,
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    },
  );
}

export async function publishAdminAnnouncement(
  announcement: Omit<SystemAnnouncement, 'id' | 'createdAt'>,
): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.email !== 'epiquetechnologies@gmail.com') {
    throw new Error('Unauthorized: Only Epique Technologies admin can broadcast announcements.');
  }

  const aid = sanitizeId(`ann_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const path = `announcements/${aid}`;

  return withDocLock(path, async () => {
    try {
      const payload: Record<string, unknown> = {
        id: aid,
        type: announcement.type,
        title: (announcement.title?.trim() || 'Announcement').slice(0, 140),
        summary: (announcement.summary?.trim() || '').slice(0, 400),
        bodyMarkdown: (announcement.bodyMarkdown?.trim() || '').slice(0, 12000),
        authorName: (announcement.authorName?.trim() || 'Epique Technologies').slice(0, 80),
        createdAt: serverTimestamp(),
      };
      if (announcement.badge) payload.badge = announcement.badge.slice(0, 40);
      if (announcement.actionUrl) payload.actionUrl = announcement.actionUrl.slice(0, 500);
      if (announcement.metrics) payload.metrics = stripUndefinedDeep(announcement.metrics);

      await setDoc(doc(db, 'announcements', aid), payload);
      return aid;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  });
}

