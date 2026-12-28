import type { CollageDocument } from '../core/types';

const DB_NAME = 'sheetfit-draft-db';
const DB_VERSION = 1;
const STORE_DOC = 'document';
const STORE_BLOBS = 'blobs';
const DOC_KEY = 'current';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_DOC)) {
        db.createObjectStore(STORE_DOC);
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export interface SavedDraft {
  doc: CollageDocument;
  blobs: Map<string, Blob>;
}

export async function saveDraft(doc: CollageDocument, blobs: Map<string, Blob>): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await openDb();

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_DOC, STORE_BLOBS], 'readwrite');
    const docStore = tx.objectStore(STORE_DOC);
    const blobStore = tx.objectStore(STORE_BLOBS);

    docStore.put(doc, DOC_KEY);

    // Keep only blobs belonging to photos currently in the document
    const activeIds = new Set(doc.photos.map((p) => p.id));
    const keysReq = blobStore.getAllKeys();
    keysReq.onsuccess = () => {
      for (const key of keysReq.result) {
        if (typeof key === 'string' && !activeIds.has(key)) {
          blobStore.delete(key);
        }
      }
      for (const [id, blob] of blobs.entries()) {
        if (activeIds.has(id)) {
          blobStore.put(blob, id);
        }
      }
    };

    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function loadDraft(): Promise<SavedDraft | null> {
  if (typeof indexedDB === 'undefined') return null;
  const db = await openDb();

  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_DOC, STORE_BLOBS], 'readonly');
    const docStore = tx.objectStore(STORE_DOC);
    const blobStore = tx.objectStore(STORE_BLOBS);

    const docReq = docStore.get(DOC_KEY);
    const keysReq = blobStore.getAllKeys();
    const valsReq = blobStore.getAll();

    tx.oncomplete = () => {
      db.close();
      const doc = docReq.result as CollageDocument | undefined;
      if (!doc || !Array.isArray(doc.photos)) {
        resolve(null);
        return;
      }
      const blobs = new Map<string, Blob>();
      const keys = keysReq.result as string[];
      const vals = valsReq.result as Blob[];
      for (let i = 0; i < keys.length; i++) {
        if (typeof keys[i] === 'string' && vals[i] instanceof Blob) {
          blobs.set(keys[i], vals[i]);
        }
      }
      resolve({ doc, blobs });
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function clearDraft(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_DOC, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_DOC).clear();
    tx.objectStore(STORE_BLOBS).clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}
