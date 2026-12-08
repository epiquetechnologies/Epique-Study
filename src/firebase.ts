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

export async function upsertUserProfileInFirestore(profile: UserProfile): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || uid !== profile.uid) return;
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    await setDoc(
      ref,
      {
        uid,
        displayName: (profile.displayName || 'Scholar').slice(0, 80),
        avatarUrl: (profile.avatarUrl || '').slice(0, 500),
        themePreference: profile.themePreference,
        xp: Math.max(0, Math.round(profile.xp)),
        streakDays: Math.max(0, Math.round(profile.streakDays)),
        studyMinutes: Math.max(0, Math.round(profile.studyMinutes)),
        masteryAvg: Math.max(0, Math.min(100, Math.round(profile.masteryAvg))),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfileFields(
  uid: string,
  fields: Partial<Pick<UserProfile, 'displayName' | 'themePreference' | 'xp' | 'streakDays' | 'studyMinutes' | 'masteryAvg'>>,
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upsertCourseInFirestore(course: Course): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const cid = sanitizeId(course.id);
  const path = `users/${uid}/courses/${cid}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'courses', cid),
      {
        id: cid,
        ownerId: uid,
        title: course.title.slice(0, 140),
        subject: course.subject.slice(0, 60),
        summary: course.summary.slice(0, 400),
        coverImage: course.coverImage.slice(0, 500),
        mastery: Math.max(0, Math.min(100, Math.round(course.mastery))),
        messageCount: Math.max(0, Math.round(course.messageCount)),
        offlineCached: Boolean(course.offlineCached),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateCourseMetadataInFirestore(
  courseId: string,
  fields: Partial<Pick<Course, 'title' | 'subject' | 'coverImage' | 'summary'>>,
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const cid = sanitizeId(courseId);
  const path = `users/${uid}/courses/${cid}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'courses', cid), {
      ...(fields.title ? { title: fields.title.slice(0, 140) } : {}),
      ...(fields.subject ? { subject: fields.subject.slice(0, 60) } : {}),
      ...(fields.coverImage ? { coverImage: fields.coverImage.slice(0, 500) } : {}),
      ...(fields.summary ? { summary: fields.summary.slice(0, 400) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCourseInFirestore(courseId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const cid = sanitizeId(courseId);
  const path = `users/${uid}/courses/${cid}`;
  try {
    const msgsSnap = await getDocs(
      query(collection(db, 'users', uid, 'courses', cid, 'messages'), where('ownerId', '==', uid), limit(100)),
    );
    await Promise.all(msgsSnap.docs.map((d) => deleteDoc(d.ref)));
    await deleteDoc(doc(db, 'users', uid, 'courses', cid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createMessageInFirestore(message: StudyMessage): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const cid = sanitizeId(message.courseId);
  const mid = sanitizeId(message.id);
  const path = `users/${uid}/courses/${cid}/messages/${mid}`;
  try {
    const payload: Record<string, unknown> = {
      id: mid,
      ownerId: uid,
      courseId: cid,
      role: message.role,
      content: message.content.slice(0, 20000),
      hasDiagram: Boolean(message.hasDiagram && message.diagram),
      createdAt: serverTimestamp(),
    };
    if (message.diagram) {
      payload.diagram = {
        title: message.diagram.title.slice(0, 140),
        subject: message.diagram.subject.slice(0, 60),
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
}

export async function createHighlightInFirestore(highlight: HighlightNote): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const hid = sanitizeId(highlight.id);
  const cid = sanitizeId(highlight.courseId);
  const path = `users/${uid}/highlights/${hid}`;
  try {
    await setDoc(doc(db, 'users', uid, 'highlights', hid), {
      id: hid,
      ownerId: uid,
      courseId: cid,
      courseTitle: highlight.courseTitle.slice(0, 140),
      excerpt: highlight.excerpt.slice(0, 2000),
      color: highlight.color,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteHighlightInFirestore(highlightId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const hid = sanitizeId(highlightId);
  const path = `users/${uid}/highlights/${hid}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'highlights', hid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncLeaderboardInFirestore(entry: LeaderboardEntry): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || uid !== entry.uid) return;
  const path = `leaderboard/${uid}`;
  try {
    await setDoc(
      doc(db, 'leaderboard', uid),
      {
        uid,
        displayName: (entry.displayName || 'Scholar').slice(0, 80),
        topSubject: (entry.topSubject || 'Mathematics').slice(0, 60),
        xp: Math.max(0, Math.round(entry.xp)),
        streakDays: Math.max(0, Math.round(entry.streakDays)),
        masteryAvg: Math.max(0, Math.min(100, Math.round(entry.masteryAvg))),
        coursesCompleted: Math.max(0, Math.round(entry.coursesCompleted)),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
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
