import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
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
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type {
  Course,
  HighlightNote,
  LeaderboardEntry,
  StudyMessage,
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

export async function signInWithGoogle(): Promise<User> {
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
      throw new Error('Add this domain in Firebase Console -> Authentication -> Settings -> Authorized domains.');
    }
    throw err;
  }
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

const sanitizeId = (val: string) => val.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);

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

export async function upsertUserProfileInFirestore(profile: UserProfile): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || uid !== profile.uid) return;
  const path = `users/${uid}`;
  return withDocLock(path, async () => {
    try {
      const ref = doc(db, 'users', uid);
      const snap = await getDoc(ref);
      const safeName = (profile.displayName?.trim() || 'Scholar').slice(0, 80);
      const safeAvatar = (profile.avatarUrl || '').slice(0, 500);
      const safeTheme = profile.themePreference === 'dark' ? 'dark' : 'light';
      if (!snap.exists()) {
        await setDoc(ref, {
          uid,
          displayName: safeName,
          avatarUrl: safeAvatar,
          themePreference: safeTheme,
          xp: Math.max(0, Math.round(profile.xp || 0)),
          streakDays: Math.max(0, Math.round(profile.streakDays || 0)),
          studyMinutes: Math.max(0, Math.round(profile.studyMinutes || 0)),
          masteryAvg: Math.max(0, Math.min(100, Math.round(profile.masteryAvg || 0))),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          displayName: safeName,
          avatarUrl: safeAvatar,
          themePreference: safeTheme,
          xp: Math.max(0, Math.round(profile.xp || 0)),
          streakDays: Math.max(0, Math.round(profile.streakDays || 0)),
          studyMinutes: Math.max(0, Math.round(profile.studyMinutes || 0)),
          masteryAvg: Math.max(0, Math.min(100, Math.round(profile.masteryAvg || 0))),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  });
}

export async function updateUserProfileFields(
  uid: string,
  fields: Partial<Pick<UserProfile, 'displayName' | 'themePreference' | 'xp' | 'streakDays' | 'studyMinutes' | 'masteryAvg'>>,
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const path = `users/${uid}`;
  return withDocLock(path, async () => {
    try {
      const ref = doc(db, 'users', uid);
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      const sanitizedFields: Record<string, unknown> = {};
      if (typeof fields.displayName === 'string' && fields.displayName.trim()) {
        sanitizedFields.displayName = fields.displayName.trim().slice(0, 80);
      }
      if (fields.themePreference === 'light' || fields.themePreference === 'dark') {
        sanitizedFields.themePreference = fields.themePreference;
      }
      if (typeof fields.xp === 'number') sanitizedFields.xp = Math.max(0, Math.round(fields.xp));
      if (typeof fields.streakDays === 'number') sanitizedFields.streakDays = Math.max(0, Math.round(fields.streakDays));
      if (typeof fields.studyMinutes === 'number') sanitizedFields.studyMinutes = Math.max(0, Math.round(fields.studyMinutes));
      if (typeof fields.masteryAvg === 'number') sanitizedFields.masteryAvg = Math.max(0, Math.min(100, Math.round(fields.masteryAvg)));
      await updateDoc(ref, {
        ...sanitizedFields,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  });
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
      const safeMastery = Math.max(0, Math.min(100, Math.round(course.mastery || 0)));
      const safeMsgCount = Math.max(0, Math.min(50000, Math.round(course.messageCount || 0)));

      if (!snap.exists()) {
        await setDoc(courseRef, {
          id: cid,
          ownerId: uid,
          title: safeTitle,
          subject: safeSubject,
          summary: safeSummary,
          coverImage: safeCover,
          mastery: safeMastery,
          messageCount: safeMsgCount,
          offlineCached: Boolean(course.offlineCached),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(courseRef, {
          title: safeTitle,
          subject: safeSubject,
          summary: safeSummary,
          coverImage: safeCover,
          mastery: safeMastery,
          messageCount: safeMsgCount,
          offlineCached: Boolean(course.offlineCached),
          updatedAt: serverTimestamp(),
        });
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
      await updateDoc(courseRef, {
        ...(fields.title && fields.title.trim() ? { title: fields.title.trim().slice(0, 140) } : {}),
        ...(fields.subject && fields.subject.trim() ? { subject: fields.subject.trim().slice(0, 60) } : {}),
        ...(typeof fields.coverImage === 'string' ? { coverImage: fields.coverImage.slice(0, 500) } : {}),
        ...(typeof fields.summary === 'string' ? { summary: fields.summary.slice(0, 400) } : {}),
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
      await deleteDoc(doc(db, 'users', uid, 'courses', cid));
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
        payload.diagram = {
          title: (message.diagram.title?.trim() || 'Diagram').slice(0, 140),
          subject: (message.diagram.subject?.trim() || 'General').slice(0, 60),
          ...(message.diagram.caption ? { caption: message.diagram.caption.slice(0, 300) } : {}),
          steps: message.diagram.steps.slice(0, 60),
        };
      }
      if (message.predictiveTip) {
        payload.predictiveTip = message.predictiveTip.slice(0, 500);
      }
      if (message.referenceImages && message.referenceImages.length > 0) {
        payload.referenceImages = message.referenceImages.slice(0, 4);
      }
      await setDoc(doc(db, 'users', uid, 'courses', cid, 'messages', mid), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  });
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

export async function deleteHighlightInFirestore(highlightId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const hid = sanitizeId(highlightId);
  const path = `users/${uid}/highlights/${hid}`;
  return withDocLock(path, async () => {
    try {
      await deleteDoc(doc(db, 'users', uid, 'highlights', hid));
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
          masteryAvg: Math.max(0, Math.min(100, Math.round(entry.masteryAvg || 0))),
          coursesCompleted: Math.max(0, Math.round(entry.coursesCompleted || 0)),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(leadRef, {
          displayName: safeDisplayName,
          topSubject: safeTopSubject,
          xp: Math.max(0, Math.round(entry.xp || 0)),
          streakDays: Math.max(0, Math.round(entry.streakDays || 0)),
          masteryAvg: Math.max(0, Math.min(100, Math.round(entry.masteryAvg || 0))),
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
          mastery: Number(data.mastery ?? 0),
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
          masteryAvg: Number(data.masteryAvg ?? 0),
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
