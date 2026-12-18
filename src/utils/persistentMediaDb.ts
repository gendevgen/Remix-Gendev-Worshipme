import { useEffect, useState } from 'react';

const DB_NAME = 'gendev_worshipme_media_blobs_v1';
const DB_VERSION = 1;
const STORE_NAME = 'blobs';

export const IDB_MEDIA_PREFIX = 'idb://';

interface StoredBlobRecord {
  id: string;
  blob: Blob;
  mimeType: string;
  name: string;
  size: number;
  createdAt: string;
}

const resolvedObjectUrlCache = new Map<string, string>();
const inflightResolves = new Map<string, Promise<string | null>>();

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open media IndexedDB'));
  });
}

export function isPersistentMediaRef(url?: string | null): url is string {
  return typeof url === 'string' && url.startsWith(IDB_MEDIA_PREFIX);
}

export function extractPersistentMediaId(url: string): string {
  return url.slice(IDB_MEDIA_PREFIX.length);
}

export function makePersistentMediaRef(id: string): string {
  return `${IDB_MEDIA_PREFIX}${id}`;
}

export function base64ToBlob(base64OrDataUrl: string, fallbackMime = 'application/octet-stream'): Blob {
  let mime = fallbackMime;
  let b64 = base64OrDataUrl;
  const match = base64OrDataUrl.match(/^data:([^;]+);base64,(.*)$/s);
  if (match) {
    mime = match[1] || fallbackMime;
    b64 = match[2] || '';
  }
  const binary = atob(b64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export function cachePersistentMediaObjectUrl(refOrId: string, objectUrl: string): void {
  const ref = isPersistentMediaRef(refOrId) ? refOrId : makePersistentMediaRef(refOrId);
  if (objectUrl) {
    resolvedObjectUrlCache.set(ref, objectUrl);
  }
}

export async function savePersistentMediaBlob(
  id: string,
  blob: Blob,
  name = 'media',
  mimeType?: string
): Promise<{ ref: string; objectUrl: string; size: number; persisted: boolean }> {
  const resolvedMime = mimeType || blob.type || 'application/octet-stream';
  const ref = makePersistentMediaRef(id);
  const existingCached = resolvedObjectUrlCache.get(ref);
  const objectUrl = existingCached || URL.createObjectURL(blob);
  resolvedObjectUrlCache.set(ref, objectUrl);

  let persisted = false;
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record: StoredBlobRecord = {
        id,
        blob,
        mimeType: resolvedMime,
        name,
        size: blob.size,
        createdAt: new Date().toISOString(),
      };
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed saving media blob'));
    });
    persisted = true;
  } catch {
    // Still return cached objectUrl for current session even if storage fails
  }

  return { ref, objectUrl, size: blob.size, persisted };
}

export async function savePersistentMediaFromFile(
  file: File,
  customId?: string
): Promise<{ id: string; ref: string; objectUrl: string; size: number; persisted: boolean }> {
  const id = customId || `pm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const res = await savePersistentMediaBlob(id, file, file.name, file.type);
  return { id, ...res };
}

export async function getPersistentMediaBlob(refOrId: string): Promise<Blob | null> {
  const id = isPersistentMediaRef(refOrId) ? extractPersistentMediaId(refOrId) : refOrId;
  try {
    const db = await openMediaDb();
    return await new Promise<Blob | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => {
        const rec = req.result as StoredBlobRecord | undefined;
        resolve(rec?.blob ?? null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function hasPersistentMediaBlob(refOrId: string): Promise<boolean> {
  const blob = await getPersistentMediaBlob(refOrId);
  return Boolean(blob);
}

/**
 * Fast check used on startup so multi-hundred-MB folder videos already persisted in IndexedDB
 * are NOT re-written to disk on every app launch.
 */
export async function hasPersistentMediaBlobWithSize(
  refOrId: string,
  expectedSize?: number
): Promise<boolean> {
  const id = isPersistentMediaRef(refOrId) ? extractPersistentMediaId(refOrId) : refOrId;
  try {
    const db = await openMediaDb();
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => {
        const rec = req.result as StoredBlobRecord | undefined;
        if (!rec || !rec.blob) {
          resolve(false);
          return;
        }
        if (typeof expectedSize === 'number' && expectedSize > 0) {
          resolve(rec.size === expectedSize || rec.blob.size === expectedSize);
          return;
        }
        resolve(true);
      };
      req.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export async function resolvePersistentMediaUrl(url?: string | null): Promise<string | null> {
  if (!url) return null;
  if (!isPersistentMediaRef(url)) return url;
  const cached = resolvedObjectUrlCache.get(url);
  if (cached) return cached;

  const existing = inflightResolves.get(url);
  if (existing) return existing;

  const promise = (async () => {
    const blob = await getPersistentMediaBlob(url);
    if (!blob) return null;
    const objUrl = URL.createObjectURL(blob);
    resolvedObjectUrlCache.set(url, objUrl);
    return objUrl;
  })();

  inflightResolves.set(url, promise);
  try {
    return await promise;
  } finally {
    inflightResolves.delete(url);
  }
}

export async function resolvePersistentMediaDataUrl(url?: string | null): Promise<string | null> {
  if (!url) return null;
  if (!isPersistentMediaRef(url)) return url;
  const blob = await getPersistentMediaBlob(url);
  if (!blob) return null;
  return await new Promise<string | null>((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

export interface PersistentMediaRecordExport {
  id: string;
  ref: string;
  blob: Blob;
  mimeType: string;
  name: string;
  size: number;
  createdAt: string;
}

function isBlobLike(value: unknown): value is Blob {
  if (!value || typeof value !== 'object') return false;
  if (typeof Blob !== 'undefined' && value instanceof Blob) return true;
  const candidate = value as { size?: unknown; slice?: unknown; arrayBuffer?: unknown };
  return typeof candidate.size === 'number' && typeof candidate.slice === 'function';
}

export async function listAllPersistentMediaRecords(): Promise<PersistentMediaRecordExport[]> {
  try {
    const db = await openMediaDb();
    return await new Promise<PersistentMediaRecordExport[]>((resolve) => {
      const results: PersistentMediaRecordExport[] = [];
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve(results);
      };
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) {
            done();
            return;
          }
          const r = cursor.value as StoredBlobRecord | undefined;
          if (r && typeof r.id === 'string' && isBlobLike(r.blob)) {
            results.push({
              id: r.id,
              ref: makePersistentMediaRef(r.id),
              blob: r.blob,
              mimeType: r.mimeType || r.blob.type || 'application/octet-stream',
              name: r.name || r.id,
              size: Number(r.size || r.blob.size) || 0,
              createdAt: r.createdAt || new Date().toISOString(),
            });
          }
          cursor.continue();
        };
        req.onerror = () => done();
        tx.onerror = () => done();
      } catch {
        done();
      }
    });
  } catch {
    return [];
  }
}

export async function clearAllPersistentMediaBlobs(): Promise<void> {
  for (const [, objUrl] of resolvedObjectUrlCache.entries()) {
    try {
      URL.revokeObjectURL(objUrl);
    } catch {
      // Ignore revoke errors
    }
  }
  resolvedObjectUrlCache.clear();
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore clear errors
  }
}

export async function deletePersistentMediaBlob(refOrId: string): Promise<void> {
  const id = isPersistentMediaRef(refOrId) ? extractPersistentMediaId(refOrId) : refOrId;
  const ref = makePersistentMediaRef(id);
  const cached = resolvedObjectUrlCache.get(ref);
  if (cached) {
    try {
      URL.revokeObjectURL(cached);
    } catch {
      // Ignore revoke error
    }
    resolvedObjectUrlCache.delete(ref);
  }
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore deletion error
  }
}

export function getCachedResolvedMediaUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  if (!isPersistentMediaRef(url)) return url;
  return resolvedObjectUrlCache.get(url);
}

/**
 * React hook that resolves an `idb://...` persistent media URL into a playable/displayable ObjectURL.
 * Regular URLs (http, /, data:, blob:) pass through synchronously with zero delay.
 */
export function useResolvedMediaUrl(url?: string | null): string | undefined {
  const [resolved, setResolved] = useState<string | undefined>(() => getCachedResolvedMediaUrl(url));

  useEffect(() => {
    if (!url) {
      setResolved(undefined);
      return;
    }
    if (!isPersistentMediaRef(url)) {
      setResolved(url);
      return;
    }
    const cached = resolvedObjectUrlCache.get(url);
    if (cached) {
      setResolved(cached);
      return;
    }
    let active = true;
    void resolvePersistentMediaUrl(url).then((next) => {
      if (active) setResolved(next ?? undefined);
    });
    return () => {
      active = false;
    };
  }, [url]);

  return resolved;
}
