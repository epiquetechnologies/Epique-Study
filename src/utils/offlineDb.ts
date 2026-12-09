import type {
  AppSettings,
  Course,
  HighlightNote,
  StudyMessage,
  UserProfile,
} from '../types/study';

const DB_NAME = 'SocratiaOfflineDB';
const DB_VERSION = 1;

const STORES = {
  COURSES: 'courses',
  MESSAGES: 'messages',
  HIGHLIGHTS: 'highlights',
  WHITEBOARDS: 'whiteboards',
  META: 'meta',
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
    tx.objectStore(STORES.MESSAGES).put({ ...message, animateReveal: false });
  } catch {
    // ignore
  }
}

export async function getMessagesForCourseOffline(courseId: string): Promise<StudyMessage[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORES.MESSAGES, 'readonly');
      const idx = tx.objectStore(STORES.MESSAGES).index('courseId');
      const req = idx.getAll(courseId);
      req.onsuccess = () => {
        const list = ((req.result as StudyMessage[]) || []).sort(
          (a, b) => a.createdAt - b.createdAt,
        );
        resolve(list);
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function saveHighlightOffline(highlight: HighlightNote): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORES.HIGHLIGHTS, 'readwrite');
    tx.objectStore(STORES.HIGHLIGHTS).put(highlight);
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
      req.onsuccess = () =>
        resolve(
          ((req.result as HighlightNote[]) || []).sort((a, b) => b.createdAt - a.createdAt),
        );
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
    tx.objectStore(STORES.WHITEBOARDS).put({ courseId, dataUrl, updatedAt: Date.now() });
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

export async function clearOfflineCache(): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(
      [STORES.COURSES, STORES.MESSAGES, STORES.HIGHLIGHTS, STORES.WHITEBOARDS],
      'readwrite',
    );
    tx.objectStore(STORES.COURSES).clear();
    tx.objectStore(STORES.MESSAGES).clear();
    tx.objectStore(STORES.HIGHLIGHTS).clear();
    tx.objectStore(STORES.WHITEBOARDS).clear();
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
