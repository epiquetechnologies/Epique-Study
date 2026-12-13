import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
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
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  Conversation,
  ConversationMemberInfo,
  ConversationMessage,
  Course,
  FriendRequest,
  StudyMessage,
  SystemAnnouncement,
  UserInboxNotification,
  UserProfile,
} from '../../src/types/study';

export const ADMIN_EMAIL = 'epiquetechnologies@gmail.com';

const app = initializeApp(firebaseConfig, 'epique-admin-console');
export const adminDb = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const adminAuth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
  login_hint: ADMIN_EMAIL,
});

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
      userId: adminAuth.currentUser?.uid,
      email: adminAuth.currentUser?.email,
      emailVerified: adminAuth.currentUser?.emailVerified,
      isAnonymous: adminAuth.currentUser?.isAnonymous,
      tenantId: adminAuth.currentUser?.tenantId,
      providerInfo:
        adminAuth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Admin Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(adminDb, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore unreachable — check Firebase configuration.');
    }
    return false;
  }
}

export function isVerifiedAdminUser(user: User | null): boolean {
  if (!user) return false;
  return (
    (user.email || '').toLowerCase() === ADMIN_EMAIL && Boolean(user.emailVerified)
  );
}

export async function signInAdminWithGoogle(): Promise<User> {
  const result = await signInWithPopup(adminAuth, googleProvider);
  if (!isVerifiedAdminUser(result.user)) {
    await signOut(adminAuth).catch(() => {});
    throw new Error(
      `Signed in as ${result.user.email || 'unknown'}. Only verified ${ADMIN_EMAIL} is permitted.`,
    );
  }
  return result.user;
}

export async function signInAdminWithEmail(email: string, password: string): Promise<User> {
  const cleanEmail = email.trim().toLowerCase();
  if (cleanEmail !== ADMIN_EMAIL) {
    throw new Error(`Admin access is restricted to ${ADMIN_EMAIL}.`);
  }
  const result = await signInWithEmailAndPassword(adminAuth, cleanEmail, password);
  if (!isVerifiedAdminUser(result.user)) {
    await signOut(adminAuth).catch(() => {});
    throw new Error(
      'This account email is not verified. Sign in with Google to verify ownership.',
    );
  }
  return result.user;
}

export async function signOutAdminFirebase(): Promise<void> {
  await signOut(adminAuth);
}

function sanitizeId(val: string): string {
  const clean = val.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return clean || `doc_${Date.now()}`;
}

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

function toMillis(val: unknown, fallback = Date.now()): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return fallback;
}

export interface AdminUserRecord extends UserProfile {
  lastSeenMs: number;
  isOnlineNow: boolean;
}

function parseUserDoc(id: string, data: Record<string, unknown>): AdminUserRecord {
  const updatedAt = toMillis(data.updatedAt, Date.now());
  const lastSeenMs = toMillis(data.lastSeen, updatedAt);
  const createdAt = toMillis(data.createdAt, updatedAt);
  // Treat user as online if isOnline is true AND heartbeat within last 15 minutes
  const isOnlineNow = Boolean(data.isOnline) && Date.now() - lastSeenMs < 15 * 60 * 1000;
  return {
    uid: String(data.uid ?? id),
    accountId: typeof data.accountId === 'string' ? data.accountId : undefined,
    displayName: String(data.displayName ?? 'Scholar'),
    avatarUrl: typeof data.avatarUrl === 'string' && data.avatarUrl ? data.avatarUrl : undefined,
    bio: typeof data.bio === 'string' ? data.bio : undefined,
    gradeLevel: typeof data.gradeLevel === 'string' ? data.gradeLevel : undefined,
    targetExam: data.targetExam as UserProfile['targetExam'],
    interests: Array.isArray(data.interests) ? data.interests.map(String) : undefined,
    role: data.role === 'admin' ? 'admin' : 'scholar',
    friendCount: Number(data.friendCount ?? 0),
    themePreference: data.themePreference === 'dark' ? 'dark' : 'light',
    xp: Number(data.xp ?? 0),
    dailyXpHistory:
      data.dailyXpHistory && typeof data.dailyXpHistory === 'object'
        ? (data.dailyXpHistory as Record<string, number>)
        : undefined,
    streakDays: Number(data.streakDays ?? 0),
    lastStreakDate: typeof data.lastStreakDate === 'string' ? data.lastStreakDate : undefined,
    weeklyStudyDays: Array.isArray(data.weeklyStudyDays)
      ? data.weeklyStudyDays.map(String)
      : undefined,
    studyMinutes: Number(data.studyMinutes ?? 0),
    masteryAvg: typeof data.masteryAvg === 'number' ? data.masteryAvg : undefined,
    betaUnlocked: typeof data.betaUnlocked === 'boolean' ? data.betaUnlocked : undefined,
    isOnline: isOnlineNow,
    isOnlineNow,
    lastSeen: lastSeenMs,
    lastSeenMs,
    isGuest: false,
    createdAt,
    updatedAt,
  };
}

export function subscribeAllUsers(
  onData: (users: AdminUserRecord[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = 'users';
  const q = query(collection(adminDb, 'users'), orderBy('updatedAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) =>
        parseUserDoc(d.id, d.data() as Record<string, unknown>),
      );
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

function parseConversationDoc(
  id: string,
  data: Record<string, unknown>,
): Conversation {
  const createdAt = toMillis(data.createdAt);
  const updatedAt = toMillis(data.updatedAt);
  const lm = data.lastMessage as Record<string, unknown> | undefined;
  return {
    id: String(data.id ?? id),
    type: data.type === 'group' ? 'group' : 'direct',
    name: data.name ? String(data.name) : undefined,
    topic: data.topic ? String(data.topic) : undefined,
    subject: data.subject ? String(data.subject) : undefined,
    syllabus: data.syllabus as Conversation['syllabus'],
    avatarUrl: data.avatarUrl ? String(data.avatarUrl) : undefined,
    isPublic: Boolean(data.isPublic),
    createdBy: String(data.createdBy ?? ''),
    adminUids: Array.isArray(data.adminUids) ? data.adminUids.map(String) : [],
    memberUids: Array.isArray(data.memberUids) ? data.memberUids.map(String) : [],
    memberDetails:
      data.memberDetails && typeof data.memberDetails === 'object'
        ? (data.memberDetails as Record<string, ConversationMemberInfo>)
        : undefined,
    lastMessage:
      lm && typeof lm === 'object'
        ? {
            content: String(lm.content ?? ''),
            senderUid: lm.senderUid ? String(lm.senderUid) : undefined,
            senderName: String(lm.senderName ?? 'Scholar'),
            role: lm.role as 'user' | 'assistant' | 'system' | undefined,
            createdAt: toMillis(lm.createdAt, updatedAt),
          }
        : undefined,
    createdAt,
    updatedAt,
  };
}

export function subscribeAllConversations(
  onData: (conversations: Conversation[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = 'conversations';
  const q = query(collection(adminDb, 'conversations'), orderBy('updatedAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) =>
        parseConversationDoc(d.id, d.data() as Record<string, unknown>),
      );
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

export function subscribeConversationMessagesAdmin(
  conversationId: string,
  onData: (messages: ConversationMessage[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const cid = sanitizeId(conversationId);
  const path = `conversations/${cid}/messages`;
  const q = query(
    collection(adminDb, 'conversations', cid, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(100),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: ConversationMessage[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id ?? d.id),
            conversationId: String(data.conversationId ?? cid),
            senderUid: String(data.senderUid ?? ''),
            senderName: String(data.senderName ?? 'Scholar'),
            senderAvatarUrl: data.senderAvatarUrl ? String(data.senderAvatarUrl) : undefined,
            role: (data.role as 'user' | 'assistant' | 'system') || 'user',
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
                ? (data.poll as ConversationMessage['poll'])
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
            expiresAt: data.expiresAt ? toMillis(data.expiresAt) : undefined,
            createdAt: toMillis(data.createdAt),
          };
        })
        .reverse();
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

export function subscribeRecentFriendRequestsAdmin(
  onData: (requests: FriendRequest[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = 'friend_requests';
  const q = query(
    collection(adminDb, 'friend_requests'),
    orderBy('updatedAt', 'desc'),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: FriendRequest[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          senderUid: String(data.senderUid ?? ''),
          senderAccountId: String(data.senderAccountId ?? ''),
          senderName: String(data.senderName ?? 'Scholar'),
          senderAvatarUrl: data.senderAvatarUrl ? String(data.senderAvatarUrl) : undefined,
          receiverUid: String(data.receiverUid ?? ''),
          receiverAccountId: String(data.receiverAccountId ?? ''),
          status: (data.status as FriendRequest['status']) || 'pending',
          createdAt: toMillis(data.createdAt),
          updatedAt: toMillis(data.updatedAt),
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

export function subscribeAnnouncementsAdmin(
  onData: (announcements: SystemAnnouncement[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = 'announcements';
  const q = query(
    collection(adminDb, 'announcements'),
    orderBy('createdAt', 'desc'),
    limit(30),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: SystemAnnouncement[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          type: (data.type as SystemAnnouncement['type']) || 'announcement',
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
          createdAt: toMillis(data.createdAt),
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

export async function fetchScholarCoursesAdmin(uid: string): Promise<Course[]> {
  const safeUid = sanitizeId(uid);
  const path = `users/${safeUid}/courses`;
  try {
    const q = query(
      collection(adminDb, 'users', safeUid, 'courses'),
      where('ownerId', '==', safeUid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId ?? safeUid),
          title: String(data.title ?? 'Study Session'),
          subject: String(data.subject ?? 'General'),
          summary: String(data.summary ?? ''),
          coverImage: String(data.coverImage ?? ''),
          mastery: typeof data.mastery === 'number' ? data.mastery : undefined,
          messageCount: Number(data.messageCount ?? 0),
          offlineCached: Boolean(data.offlineCached),
          createdAt: toMillis(data.createdAt),
          updatedAt: toMillis(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCourseMessagesAdmin(
  uid: string,
  courseId: string,
): Promise<StudyMessage[]> {
  const safeUid = sanitizeId(uid);
  const safeCid = sanitizeId(courseId);
  const path = `users/${safeUid}/courses/${safeCid}/messages`;
  try {
    const q = query(
      collection(adminDb, 'users', safeUid, 'courses', safeCid, 'messages'),
      where('ownerId', '==', safeUid),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId ?? safeUid),
          courseId: String(data.courseId ?? safeCid),
          role: data.role === 'user' ? ('user' as const) : ('assistant' as const),
          content: String(data.content ?? ''),
          hasDiagram: Boolean(data.hasDiagram && data.diagram),
          createdAt: toMillis(data.createdAt),
        };
      })
      .sort((a, b) => a.createdAt - b.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchScholarInboxAdmin(uid: string): Promise<UserInboxNotification[]> {
  const safeUid = sanitizeId(uid);
  const path = `users/${safeUid}/inbox`;
  try {
    const q = query(collection(adminDb, 'users', safeUid, 'inbox'), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId ?? safeUid),
          type: (data.type as UserInboxNotification['type']) || 'admin_broadcast',
          title: String(data.title ?? 'Dispatch'),
          body: String(data.body ?? ''),
          read: Boolean(data.read),
          metrics:
            data.metrics && typeof data.metrics === 'object'
              ? (data.metrics as UserInboxNotification['metrics'])
              : undefined,
          createdAt: toMillis(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function ensureAdminDirectConversation(
  targetUser: Pick<AdminUserRecord, 'uid' | 'accountId' | 'displayName' | 'avatarUrl'>,
): Promise<string> {
  const adminUid = adminAuth.currentUser?.uid;
  if (!adminUid || !isVerifiedAdminUser(adminAuth.currentUser)) {
    throw new Error('Verified admin session required.');
  }
  const targetUid = sanitizeId(targetUser.uid);
  const uids = adminUid === targetUid ? [adminUid] : [adminUid, targetUid].sort();
  const conversationId =
    adminUid === targetUid
      ? sanitizeId(`admin_self_${adminUid.slice(0, 14)}`)
      : sanitizeId(`dm_${uids[0].slice(0, 10)}_${uids[1].slice(0, 10)}`);

  const path = `conversations/${conversationId}`;
  try {
    const ref = doc(adminDb, 'conversations', conversationId);
    const snap = await getDoc(ref);

    const adminInfo: ConversationMemberInfo = {
      uid: adminUid,
      accountId: 'EPIQUE-ADMIN',
      displayName: 'Epique Admin',
      role: 'owner',
      isOnline: true,
    };

    const targetInfo: ConversationMemberInfo = {
      uid: targetUid,
      accountId: targetUser.accountId,
      displayName: (targetUser.displayName?.trim() || 'Scholar').slice(0, 80),
      avatarUrl: targetUser.avatarUrl,
      role: 'member',
    };

    const memberDetails: Record<string, ConversationMemberInfo> =
      adminUid === targetUid
        ? { [adminUid]: stripUndefinedDeep(adminInfo) }
        : {
            [adminUid]: stripUndefinedDeep(adminInfo),
            [targetUid]: stripUndefinedDeep(targetInfo),
          };

    if (!snap.exists()) {
      await setDoc(ref, {
        id: conversationId,
        type: 'direct',
        name: 'Epique Admin Support',
        createdBy: adminUid,
        memberUids: uids,
        memberDetails: stripUndefinedDeep(memberDetails),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        memberDetails: stripUndefinedDeep(memberDetails),
        updatedAt: serverTimestamp(),
      });
    }
    return conversationId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function sendAdminChatMessage(
  conversationId: string,
  content: string,
  options?: { role?: 'user' | 'system'; senderName?: string },
): Promise<string> {
  const adminUid = adminAuth.currentUser?.uid;
  if (!adminUid || !isVerifiedAdminUser(adminAuth.currentUser)) {
    throw new Error('Verified admin session required.');
  }
  const cleanText = content.trim();
  if (!cleanText) throw new Error('Message content cannot be empty.');

  const cid = sanitizeId(conversationId);
  const mid = sanitizeId(`msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const path = `conversations/${cid}/messages/${mid}`;

  const senderName = (options?.senderName?.trim() || 'Epique Admin').slice(0, 80);
  const role = options?.role || 'system';
  const sevenDaysFromNow = new Date(Date.now() + 7 * 24 * 3600 * 1000);

  try {
    await setDoc(doc(adminDb, 'conversations', cid, 'messages', mid), {
      id: mid,
      conversationId: cid,
      senderUid: adminUid,
      senderName,
      role,
      content: cleanText.slice(0, 12000),
      expiresAt: Timestamp.fromDate(sevenDaysFromNow),
      createdAt: serverTimestamp(),
    });

    await updateDoc(doc(adminDb, 'conversations', cid), {
      lastMessage: {
        content: cleanText.slice(0, 120),
        senderUid: adminUid,
        senderName,
        role,
        createdAt: Date.now(),
      },
      updatedAt: serverTimestamp(),
    });

    return mid;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function moderateConversationMessageAdmin(
  conversationId: string,
  messageId: string,
): Promise<void> {
  if (!isVerifiedAdminUser(adminAuth.currentUser)) {
    throw new Error('Verified admin session required.');
  }
  const cid = sanitizeId(conversationId);
  const mid = sanitizeId(messageId);
  const path = `conversations/${cid}/messages/${mid}`;
  try {
    await updateDoc(doc(adminDb, 'conversations', cid, 'messages', mid), {
      content: 'This message was removed by Epique Admin',
      deletedForAll: true,
      attachments: [],
      sharedResource: deleteField(),
      poll: deleteField(),
      editedAt: Date.now(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function sendUserInboxDispatch(
  targetUid: string,
  payload: {
    title: string;
    body: string;
    type?: UserInboxNotification['type'];
  },
): Promise<string> {
  if (!isVerifiedAdminUser(adminAuth.currentUser)) {
    throw new Error('Verified admin session required.');
  }
  const uid = sanitizeId(targetUid);
  const nid = sanitizeId(`notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const path = `users/${uid}/inbox/${nid}`;
  try {
    await setDoc(doc(adminDb, 'users', uid, 'inbox', nid), {
      id: nid,
      ownerId: uid,
      type: payload.type || 'admin_broadcast',
      title: (payload.title.trim() || 'Epique Technologies').slice(0, 140),
      body: (payload.body.trim() || 'Message from Epique Admin').slice(0, 2000),
      read: false,
      createdAt: serverTimestamp(),
    });
    return nid;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function publishSystemAnnouncementAdmin(payload: {
  type: SystemAnnouncement['type'];
  title: string;
  summary: string;
  bodyMarkdown: string;
  badge?: string;
}): Promise<string> {
  if (!isVerifiedAdminUser(adminAuth.currentUser)) {
    throw new Error('Verified admin session required.');
  }
  const aid = sanitizeId(`ann_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const path = `announcements/${aid}`;
  try {
    const docPayload: Record<string, unknown> = {
      id: aid,
      type: payload.type,
      title: (payload.title.trim() || 'Announcement').slice(0, 140),
      summary: (payload.summary.trim() || payload.title.trim()).slice(0, 400),
      bodyMarkdown: (payload.bodyMarkdown.trim() || '').slice(0, 12000),
      authorName: 'Epique Technologies (Admin)',
      createdAt: serverTimestamp(),
    };
    if (payload.badge && payload.badge.trim()) {
      docPayload.badge = payload.badge.trim().slice(0, 40);
    }
    await setDoc(doc(adminDb, 'announcements', aid), docPayload);
    return aid;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSystemAnnouncementAdmin(announcementId: string): Promise<void> {
  if (!isVerifiedAdminUser(adminAuth.currentUser)) {
    throw new Error('Verified admin session required.');
  }
  const aid = sanitizeId(announcementId);
  const path = `announcements/${aid}`;
  try {
    await deleteDoc(doc(adminDb, 'announcements', aid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
