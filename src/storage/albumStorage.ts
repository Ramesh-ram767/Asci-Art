import type { CoupleMemory } from '../types/ascii';

const DB_NAME = 'our_little_universe_ascii_editions';
const STORE_NAME = 'ascii_artworks';
const DB_VERSION = 1;
const LEGACY_SESSION_KEY = 'our_little_universe_session_v1';
const LEGACY_FALLBACK_KEY = 'our_little_universe_memories_v2';

function openAsciiDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('userId', 'userId', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open local artworks store'));
  });
}

export function revokeMemoryUrls(memories: CoupleMemory[]): void {
  for (const memory of memories) {
    if (memory.imageSrc && memory.imageSrc.startsWith('blob:')) {
      URL.revokeObjectURL(memory.imageSrc);
    }
    if (
      memory.previewSrc &&
      memory.previewSrc.startsWith('blob:') &&
      memory.previewSrc !== memory.imageSrc
    ) {
      URL.revokeObjectURL(memory.previewSrc);
    }
  }
}

export function clearLegacyLocalStorage(): void {
  try {
    localStorage.removeItem(LEGACY_SESSION_KEY);
    localStorage.removeItem(LEGACY_FALLBACK_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Loads optional saved ASCII artwork editions stored separately in browser IndexedDB
 * for the authenticated user (without touching or re-uploading original Supabase photos).
 */
export async function loadSavedAsciiEditions(
  userId: string
): Promise<CoupleMemory[]> {
  try {
    const db = await openAsciiDb();
    try {
      const items = await new Promise<CoupleMemory[]>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const index = store.index('userId');
        const req = index.getAll(userId);
        req.onsuccess = () => resolve((req.result as CoupleMemory[]) ?? []);
        req.onerror = () => reject(req.error);
      });

      return items
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((item) => {
          const url =
            item.originalBlob instanceof Blob
              ? URL.createObjectURL(item.originalBlob)
              : item.imageSrc;
          return {
            ...item,
            kind: 'ascii',
            imageSrc: url,
            previewSrc: url,
          };
        });
    } finally {
      db.close();
    }
  } catch {
    return [];
  }
}

export async function saveAsciiEdition(
  userId: string,
  edition: CoupleMemory
): Promise<CoupleMemory[]> {
  const db = await openAsciiDb();
  try {
    const record: CoupleMemory = {
      ...edition,
      kind: 'ascii',
      userId,
      imageSrc: edition.originalBlob ? '' : edition.imageSrc,
      previewSrc: undefined,
      previewBlob: undefined,
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save ASCII edition locally.'));
    });

    return loadSavedAsciiEditions(userId);
  } finally {
    db.close();
  }
}

export async function deleteAsciiEdition(
  userId: string,
  id: string
): Promise<CoupleMemory[]> {
  const db = await openAsciiDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to delete ASCII edition.'));
    });
    return loadSavedAsciiEditions(userId);
  } finally {
    db.close();
  }
}
