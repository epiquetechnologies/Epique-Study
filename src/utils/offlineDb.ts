import type {
  AppSettings,
  Conversation,
  ConversationMessage,
  Course,
  FriendEntry,
  HighlightNote,
  StudyMessage,
  UserInboxNotification,
  UserProfile,
} from '../types/study';

const DB_NAME = 'SocratiaOfflineDB';
const DB_VERSION = 3;

const STORES = {
  COURSES: 'courses',
  MESSAGES: 'messages',
  HIGHLIGHTS: 'highlights',
  WHITEBOARDS: 'whiteboards',
  META: 'meta',
  CONVERSATIONS: 'conversations',
  CONVERSATION_MESSAGES: 'conversation_messages',
  FRIENDS: 'friends',
  INBOX: 'inbox',
  ASSETS: 'assets',
} as const;

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.COURSES)) {
        db.createObjectStore(STORES.COURSES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.MESSAGES)) {
        const msgStore = db.createObjectStore(STORES.MESSAGES, { keyPath: 'id' });
        msgStore.createIndex('courseId', 'courseId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.HIGHLIGHTS)) {
        db.createObjectStore(STORES.HIGHLIGHTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.WHITEBOARDS)) {
        db.createObjectStore(STORES.WHITEBOARDS, { keyPath: 'courseId' });
      }
      if (!db.objectStoreNames.contains(STORES.META)) {
        db.createObjectStore(STORES.META, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORES.CONVERSATIONS)) {
        db.createObjectStore(STORES.CONVERSATIONS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.CONVERSATION_MESSAGES)) {
        const cMsgStore = db.createObjectStore(STORES.CONVERSATION_MESSAGES, { keyPath: 'id' });
        cMsgStore.createIndex('conversationId', 'conversationId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.FRIENDS)) {
        db.createObjectStore(STORES.FRIENDS, { keyPath: 'friendUid' });
      }
      if (!db.objectStoreNames.contains(STORES.INBOX)) {
        db.createObjectStore(STORES.INBOX, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.ASSETS)) {
        db.createObjectStore(STORES.ASSETS, { keyPath: 'url' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCourseOffline(course: Course): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORES.COURSES, 'readwrite');
    tx.objectStore(STORES.COURSES).put(course);
  } catch {
    // Graceful fallback in restricted storage contexts
  }
}

export async function saveCoursesOffline(courses: Course[]): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORES.COURSES, 'readwrite');
    const store = tx.objectStore(STORES.COURSES);
    for (const c of courses) {
      store.put(c);
    }
  } catch {
    // ignore
  }
}

export async function deleteCourseOffline(courseId: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    const msgs = await getMessagesForCourseOffline(courseId);
    const tx = db.transaction(
      [STORES.COURSES, STORES.MESSAGES, STORES.WHITEBOARDS],
      'readwrite',
    );
    tx.objectStore(STORES.COURSES).delete(courseId);
    tx.objectStore(STORES.WHITEBOARDS).delete(courseId);
    const msgStore = tx.objectStore(STORES.MESSAGES);
    for (const m of msgs) {
      msgStore.delete(m.id);
    }
  } catch {
    // ignore
  }
}

export async function getAllCoursesOffline(): Promise<Course[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORES.COURSES, 'readonly');
      const req = tx.objectStore(STORES.COURSES).getAll();
      req.onsuccess = () => resolve((req.result as Course[]) || []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function saveMessageOffline(message: StudyMessage): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORES.MESSAGES, 'readwrite');
    tx.objectStore(STORES.MESSAGES).put(message);
  } catch {
    // ignore
  }
}

export async function getMessagesForCourseOffline(courseId: string): Promise<StudyMessage[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORES.MESSAGES, 'readonly');
      const index = tx.objectStore(STORES.MESSAGES).index('courseId');
      const req = index.getAll(courseId);
      req.onsuccess = () => {
        const msgs = (req.result as StudyMessage[]) || [];
        resolve(msgs.sort((a, b) => a.createdAt - b.createdAt));
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function saveHighlightOffline(note: HighlightNote): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORES.HIGHLIGHTS, 'readwrite');
    tx.objectStore(STORES.HIGHLIGHTS).put(note);
  } catch {
    // ignore
  }
}

export async function deleteHighlightOffline(id: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORES.HIGHLIGHTS, 'readwrite');
    tx.objectStore(STORES.HIGHLIGHTS).delete(id);
  } catch {
    // ignore
  }
}

export async function getAllHighlightsOffline(): Promise<HighlightNote[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORES.HIGHLIGHTS, 'readonly');
      const req = tx.objectStore(STORES.HIGHLIGHTS).getAll();
      req.onsuccess = () => resolve((req.result as HighlightNote[]) || []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function saveWhiteboardSnapshotOffline(
  courseId: string,
  dataUrl: string,
): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORES.WHITEBOARDS, 'readwrite');
    tx.objectStore(STORES.WHITEBOARDS).put({ courseId, dataUrl, savedAt: Date.now() });
  } catch {
    // ignore
  }
}

export async function getWhiteboardSnapshotOffline(courseId: string): Promise<string | null> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORES.WHITEBOARDS, 'readonly');
      const req = tx.objectStore(STORES.WHITEBOARDS).get(courseId);
      req.onsuccess = () => resolve((req.result as { dataUrl?: string } | undefined)?.dataUrl ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

// --- Community Conversations & Messages Offline Caching (Persistent on Device) ---
export async function saveConversationOffline(conversation: Conversation): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORES.CONVERSATIONS, 'readwrite');
    tx.objectStore(STORES.CONVERSATIONS).put(conversation);
  } catch {
    // ignore
  }
}

export async function saveConversationsOffline(conversations: Conversation[]): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORES.CONVERSATIONS, 'readwrite');
    const store = tx.objectStore(STORES.CONVERSATIONS);
    for (const c of conversations) {
      store.put(c);
    }
  } catch {
    // ignore
  }
}

export async function getAllConversationsOffline(): Promise<Conversation[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORES.CONVERSATIONS, 'readonly');
      const req = tx.objectStore(STORES.CONVERSATIONS).getAll();
      req.onsuccess = () => {
        const all = (req.result as Conversation[]) || [];
        const clean: Conversation[] = [];
        for (const c of all) {
          if ((c.name || '').trim().toLowerCase().includes('pure sciences community')) {
            deleteConversationOffline(c.id).catch(() => {});
            continue;
          }
          clean.push(c);
        }
        resolve(clean);
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function deleteConversationOffline(conversationId: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    const msgs = await getConversationMessagesOffline(conversationId);
    const tx = db.transaction([STORES.CONVERSATIONS, STORES.CONVERSATION_MESSAGES], 'readwrite');
    tx.objectStore(STORES.CONVERSATIONS).delete(conversationId);
    const msgStore = tx.objectStore(STORES.CONVERSATION_MESSAGES);
    for (const m of msgs) {
      msgStore.delete(m.id);
    }
  } catch {
    // ignore
  }
}

export async function saveConversationMessageOffline(msg: ConversationMessage): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORES.CONVERSATION_MESSAGES, 'readwrite');
    tx.objectStore(STORES.CONVERSATION_MESSAGES).put(msg);
  } catch {
    // ignore
  }
}

export async function getConversationMessagesOffline(conversationId: string): Promise<ConversationMessage[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORES.CONVERSATION_MESSAGES, 'readonly');
      const index = tx.objectStore(STORES.CONVERSATION_MESSAGES).index('conversationId');
      const req = index.getAll(conversationId);
      req.onsuccess = () => {
        const msgs = (req.result as ConversationMessage[]) || [];
        resolve(msgs.sort((a, b) => a.createdAt - b.createdAt));
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function saveFriendsOffline(friends: FriendEntry[]): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORES.FRIENDS, 'readwrite');
    const store = tx.objectStore(STORES.FRIENDS);
    for (const f of friends) {
      store.put(f);
    }
  } catch {
    // ignore
  }
}

export async function getFriendsOffline(): Promise<FriendEntry[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORES.FRIENDS, 'readonly');
      const req = tx.objectStore(STORES.FRIENDS).getAll();
      req.onsuccess = () => resolve((req.result as FriendEntry[]) || []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function saveInboxNotificationOffline(notif: UserInboxNotification): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORES.INBOX, 'readwrite');
    tx.objectStore(STORES.INBOX).put(notif);
  } catch {
    // ignore
  }
}

export async function getInboxNotificationsOffline(): Promise<UserInboxNotification[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORES.INBOX, 'readonly');
      const req = tx.objectStore(STORES.INBOX).getAll();
      req.onsuccess = () => resolve((req.result as UserInboxNotification[]) || []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function saveMetaOffline<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORES.META, 'readwrite');
    tx.objectStore(STORES.META).put({ key, value });
  } catch {
    // ignore
  }
}

export async function getMetaOffline<T>(key: string): Promise<T | null> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORES.META, 'readonly');
      const req = tx.objectStore(STORES.META).get(key);
      req.onsuccess = () => resolve((req.result as { value?: T } | undefined)?.value ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveAssetBlobOffline(url: string, blob: Blob): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORES.ASSETS, 'readwrite');
    tx.objectStore(STORES.ASSETS).put({
      url,
      blob,
      mimeType: blob.type || 'image/jpeg',
      savedAt: Date.now(),
    });
  } catch {
    // ignore
  }
}

export async function getAssetBlobOffline(url: string): Promise<Blob | null> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORES.ASSETS, 'readonly');
      const req = tx.objectStore(STORES.ASSETS).get(url);
      req.onsuccess = () => {
        const result = req.result as { blob?: Blob } | undefined;
        resolve(result?.blob instanceof Blob ? result.blob : null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function clearOfflineCache(): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(
      [
        STORES.COURSES,
        STORES.MESSAGES,
        STORES.HIGHLIGHTS,
        STORES.WHITEBOARDS,
        STORES.CONVERSATIONS,
        STORES.CONVERSATION_MESSAGES,
        STORES.FRIENDS,
        STORES.INBOX,
      ],
      'readwrite',
    );
    tx.objectStore(STORES.COURSES).clear();
    tx.objectStore(STORES.MESSAGES).clear();
    tx.objectStore(STORES.HIGHLIGHTS).clear();
    tx.objectStore(STORES.WHITEBOARDS).clear();
    tx.objectStore(STORES.CONVERSATIONS).clear();
    tx.objectStore(STORES.CONVERSATION_MESSAGES).clear();
    tx.objectStore(STORES.FRIENDS).clear();
    tx.objectStore(STORES.INBOX).clear();
  } catch {
    // ignore
  }
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  syllabus: 'ZIMSEC',
  editorialSerif: false,
  autoSpeak: false,
  autoDrawDiagrams: true,
  boardUsageRatio: 35,
  autoCacheOffline: true,
  voiceRate: 1.0,
  ttsProvider: 'gemini',
  ttsVoice: 'Kore',
  courseSortBy: 'syllabus',
  aiReliabilityMode: 'adaptive',
  toneRatio: 35,
  dailyReminderEnabled: false,
  dailyReminderTime: '18:00',
  lastReminderDate: '',
};

export function saveLocalProfileSnapshot(profile: UserProfile): void {
  try {
    localStorage.setItem('epique_study_profile', JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export function loadLocalProfileSnapshot(): UserProfile | null {
  try {
    const raw = localStorage.getItem('epique_study_profile');
    return raw ? (JSON.parse(raw) as UserProfile) : null;
  } catch {
    return null;
  }
}
