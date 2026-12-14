import type { MediaItem, PlaylistItem } from '@/src/types';
import {
  cachePersistentMediaObjectUrl,
  deletePersistentMediaBlob,
  getCachedResolvedMediaUrl,
  hasPersistentMediaBlobWithSize,
  isPersistentMediaRef,
  makePersistentMediaRef,
  resolvePersistentMediaUrl,
  savePersistentMediaBlob,
} from '@/src/utils/persistentMediaDb';

export interface FolderMediaSource {
  id: string;
  name: string;
  count: number;
  addedAt: string;
  permissionState: 'granted' | 'prompt';
}

export interface LocalFolderMediaEntry extends MediaItem {
  sourceKind: 'folder' | 'library';
  folderId: string;
  folderLabel: string;
  extensionLabel: string;
  file?: File;
}

const VIDEO_EXTS = new Set(['mp4', 'webm', 'mov', 'mkv', 'm4v', 'avi', 'ogv', 'mpeg', 'mpg']);
const AUDIO_EXTS = new Set(['mp3', 'wav', 'flac', 'aac', 'm4a', 'ogg', 'opus', 'wma']);
const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp']);

export function getFileExtension(filename: string): string {
  const base = filename.split('/').pop() || filename;
  const dot = base.lastIndexOf('.');
  if (dot <= 0) return '';
  return base.slice(dot + 1).toLowerCase();
}

export function detectMediaKind(filename: string, mimeType = ''): 'video' | 'audio' | 'image' | null {
  const mime = mimeType.toLowerCase();
  const ext = getFileExtension(filename);
  if (mime.startsWith('video/') || VIDEO_EXTS.has(ext)) return 'video';
  if (mime.startsWith('audio/') || AUDIO_EXTS.has(ext)) return 'audio';
  if (mime.startsWith('image/') || IMAGE_EXTS.has(ext)) return 'image';
  return null;
}

export function isDirectoryPickerSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function'
  );
}

interface DirectoryHandleLike {
  kind: 'directory' | 'file';
  name: string;
  values?: () => AsyncIterable<DirectoryHandleLike | FileHandleLike>;
  queryPermission?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
}

interface FileHandleLike {
  kind: 'file';
  name: string;
  getFile: () => Promise<File>;
}

const MAX_FOLDER_SCAN_FILES = 250;
const MAX_FOLDER_DEPTH = 3;

export async function scanDirectoryHandleFiles(
  dirHandle: unknown,
  rootName?: string
): Promise<Array<{ file: File; subfolder: string }>> {
  const collected: Array<{ file: File; subfolder: string }> = [];
  const root = dirHandle as DirectoryHandleLike;
  const baseName = rootName || root.name || 'Folder Media';

  async function walk(handle: DirectoryHandleLike, relPath: string, depth: number) {
    if (collected.length >= MAX_FOLDER_SCAN_FILES || depth > MAX_FOLDER_DEPTH || !handle.values) return;
    for await (const entry of handle.values()) {
      if (collected.length >= MAX_FOLDER_SCAN_FILES) break;
      if (entry.kind === 'file') {
        const fileHandle = entry as FileHandleLike;
        try {
          const file = await fileHandle.getFile();
          const kind = detectMediaKind(file.name, file.type);
          if (kind) {
            collected.push({ file, subfolder: relPath || baseName });
          }
        } catch {
          // Skip unreadable OS entries
        }
      } else if (entry.kind === 'directory' && depth < MAX_FOLDER_DEPTH) {
        await walk(entry as DirectoryHandleLike, relPath ? `${relPath}/${entry.name}` : entry.name, depth + 1);
      }
    }
  }

  await walk(root, baseName, 0);
  collected.sort((a, b) => a.file.name.localeCompare(b.file.name));
  return collected;
}

export async function pickMediaFolderNative(): Promise<{
  folderName: string;
  handle: unknown;
  files: Array<{ file: File; subfolder: string }>;
} | null> {
  if (!isDirectoryPickerSupported()) return null;
  const picker = (window as unknown as {
    showDirectoryPicker: (opts?: { mode?: 'read' }) => Promise<DirectoryHandleLike>;
  }).showDirectoryPicker;
  const handle = await picker({ mode: 'read' });
  const files = await scanDirectoryHandleFiles(handle, handle.name);
  return {
    folderName: handle.name || 'Folder Media',
    handle,
    files,
  };
}

export function groupFileListByFolder(fileList: FileList | File[]): Array<{
  folderName: string;
  files: Array<{ file: File; subfolder: string }>;
}> {
  const arr = Array.from(fileList);
  const groups = new Map<string, Array<{ file: File; subfolder: string }>>();

  for (const file of arr) {
    const kind = detectMediaKind(file.name, file.type);
    if (!kind) continue;
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || '';
    const segments = rel.split('/').filter(Boolean);
    const rootFolder = segments.length >= 2 ? segments[0] : 'File Pilihan Lokal';
    const subfolder = segments.length >= 2 ? segments.slice(0, -1).join('/') : rootFolder;
    const list = groups.get(rootFolder) ?? [];
    list.push({ file, subfolder });
    groups.set(rootFolder, list);
  }

  return Array.from(groups.entries()).map(([folderName, files]) => ({
    folderName,
    files: files.sort((a, b) => a.file.name.localeCompare(b.file.name)),
  }));
}

const LOCAL_FILE_REGISTRY = new Map<string, File>();
const RESOLVED_REMOTE_BLOB_URLS = new Map<string, string>();
const MEDIA_BLOB_CHANNEL = 'gendev_worshipme_media_blobs';

export function registerLocalMediaFile(urlKey: string, file: File): void {
  LOCAL_FILE_REGISTRY.set(urlKey, file);
}

export function getRegisteredLocalMediaFile(urlKey: string): File | undefined {
  return LOCAL_FILE_REGISTRY.get(urlKey);
}

/**
 * Deterministic ID so re-adding the same file from a folder reuses the exact same `idb://...` key
 * without duplicating gigabytes of video blobs in IndexedDB.
 */
export function buildPersistentFolderMediaId(folderLabel: string, file: File): string {
  const raw = `${folderLabel.trim().toLowerCase()}|${file.name.trim().toLowerCase()}|${file.size}|${file.lastModified}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const slug = file.name
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  return `folder-${slug || 'media'}-${(h1 >>> 0).toString(36)}${(h2 >>> 0).toString(36)}`;
}

/**
 * Starts the responder in the main Operator window so Projector/Stage windows
 * can request the underlying File/Blob if a cross-window `blob:` URL cannot be read directly.
 */
export function startLocalMediaBlobResponder(): () => void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return () => {};
  }
  const bc = new BroadcastChannel(MEDIA_BLOB_CHANNEL);
  bc.onmessage = (ev) => {
    const data = ev.data as { type?: string; url?: string } | null;
    if (data?.type === 'blob-request' && data.url) {
      const file = LOCAL_FILE_REGISTRY.get(data.url);
      if (file) {
        bc.postMessage({ type: 'blob-response', url: data.url, blob: file });
      }
    }
  };
  return () => bc.close();
}

/**
 * Requests a local File/Blob from the Operator window (via BroadcastChannel)
 * or from persistent IndexedDB (`idb://`) and creates a fresh same-window ObjectURL.
 */
export async function requestLocalMediaBlobUrl(originalUrl: string): Promise<string | null> {
  if (!originalUrl || typeof window === 'undefined') return null;

  if (isPersistentMediaRef(originalUrl)) {
    return await resolvePersistentMediaUrl(originalUrl);
  }

  const existing = RESOLVED_REMOTE_BLOB_URLS.get(originalUrl);
  if (existing) return existing;

  const ownFile = LOCAL_FILE_REGISTRY.get(originalUrl);
  if (ownFile) {
    const fresh = URL.createObjectURL(ownFile);
    RESOLVED_REMOTE_BLOB_URLS.set(originalUrl, fresh);
    return fresh;
  }

  return await new Promise((resolve) => {
    if (typeof BroadcastChannel === 'undefined') {
      resolve(null);
      return;
    }
    const bc = new BroadcastChannel(MEDIA_BLOB_CHANNEL);
    let settled = false;
    const finish = (val: string | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      bc.close();
      resolve(val);
    };
    const timer = window.setTimeout(() => finish(null), 1800);
    bc.onmessage = (ev) => {
      const data = ev.data as { type?: string; url?: string; blob?: Blob } | null;
      if (data?.type === 'blob-response' && data.url === originalUrl && data.blob instanceof Blob) {
        const localUrl = URL.createObjectURL(data.blob);
        RESOLVED_REMOTE_BLOB_URLS.set(originalUrl, localUrl);
        finish(localUrl);
      }
    };
    bc.postMessage({ type: 'blob-request', url: originalUrl });
  });
}

export function createMediaEntryFromFile(
  file: File,
  folderId: string,
  folderLabel: string,
  subfolder: string
): LocalFolderMediaEntry {
  const mediaType = detectMediaKind(file.name, file.type) || 'video';
  const ext =
    getFileExtension(file.name).toUpperCase() ||
    (mediaType === 'audio' ? 'AUDIO' : mediaType === 'image' ? 'IMG' : 'VIDEO');
  const stableId = buildPersistentFolderMediaId(folderLabel, file);
  const persistentRef = makePersistentMediaRef(stableId);
  const blobUrl = URL.createObjectURL(file);

  // Immediately cache the playable ObjectURL under the permanent `idb://...` ref for zero-latency playback
  cachePersistentMediaObjectUrl(persistentRef, blobUrl);
  registerLocalMediaFile(persistentRef, file);
  registerLocalMediaFile(blobUrl, file);

  const cleanTitle = file.name.replace(/\.[^.]+$/, '') || file.name;

  return {
    id: stableId,
    title: cleanTitle,
    category:
      mediaType === 'audio' ? 'Audio' : mediaType === 'image' ? 'Images' : 'Videos',
    mediaType,
    filePath: `${subfolder}/${file.name}`,
    url: persistentRef,
    mimeType:
      file.type ||
      (mediaType === 'audio'
        ? 'audio/mpeg'
        : mediaType === 'image'
        ? 'image/jpeg'
        : 'video/mp4'),
    fileSize: file.size,
    durationSec: 0,
    thumbnailUrl: mediaType === 'image' ? persistentRef : '',
    isFavorite: false,
    folder: subfolder,
    metadata: {},
    createdAt: new Date(file.lastModified || Date.now()).toISOString(),
    sourceKind: 'folder',
    folderId,
    folderLabel,
    extensionLabel: ext,
    file,
  };
}

/**
 * Streams each picked local folder File into IndexedDB sequentially (no base64, no RAM spike)
 * so every video/audio/photo survives app close & reopen permanently without OS permission prompts.
 */
export async function persistLocalFolderEntriesToIdb(
  entries: LocalFolderMediaEntry[]
): Promise<{ savedCount: number; failedCount: number }> {
  let savedCount = 0;
  let failedCount = 0;

  for (const entry of entries) {
    if (!entry.file) continue;
    // Skip re-writing huge video/audio files that are already persisted in IndexedDB with matching size
    const alreadySaved = await hasPersistentMediaBlobWithSize(entry.id, entry.file.size);
    if (alreadySaved) {
      savedCount += 1;
      continue;
    }
    const res = await savePersistentMediaBlob(entry.id, entry.file, entry.file.name, entry.mimeType);
    if (res.persisted) savedCount += 1;
    else failedCount += 1;
  }

  return { savedCount, failedCount };
}

// ==================== Persistent Folder Catalog (localStorage) ====================
const PERSISTED_FOLDER_CATALOG_KEY = 'gendev_persisted_folder_media_v1';

export interface PersistedFolderCatalog {
  sources: FolderMediaSource[];
  entries: Omit<LocalFolderMediaEntry, 'file'>[];
  updatedAt: string;
}

export function savePersistedFolderCatalog(
  sources: FolderMediaSource[],
  entries: LocalFolderMediaEntry[]
): void {
  if (typeof window === 'undefined') return;
  const serializableEntries: Omit<LocalFolderMediaEntry, 'file'>[] = entries.map((entry) => {
    const { file: _omitFile, ...rest } = entry;
    void _omitFile;
    return rest;
  });
  const payload: PersistedFolderCatalog = {
    sources,
    entries: serializableEntries,
    updatedAt: new Date().toISOString(),
  };

  try {
    window.localStorage.setItem(PERSISTED_FOLDER_CATALOG_KEY, JSON.stringify(payload));
  } catch {
    // Fallback without data-URL thumbnails if localStorage quota is tight
    try {
      const compactPayload: PersistedFolderCatalog = {
        ...payload,
        entries: serializableEntries.map((e) => ({
          ...e,
          thumbnailUrl: isPersistentMediaRef(e.thumbnailUrl) ? e.thumbnailUrl : '',
        })),
      };
      window.localStorage.setItem(PERSISTED_FOLDER_CATALOG_KEY, JSON.stringify(compactPayload));
    } catch {
      // Ignore unrecoverable storage quota errors
    }
  }
}

export function loadPersistedFolderCatalog(): PersistedFolderCatalog {
  if (typeof window === 'undefined') {
    return { sources: [], entries: [], updatedAt: '' };
  }
  try {
    const raw = window.localStorage.getItem(PERSISTED_FOLDER_CATALOG_KEY);
    if (!raw) return { sources: [], entries: [], updatedAt: '' };
    const parsed = JSON.parse(raw) as Partial<PersistedFolderCatalog>;
    return {
      sources: Array.isArray(parsed.sources) ? parsed.sources : [],
      entries: Array.isArray(parsed.entries)
        ? parsed.entries.filter((e) => e && typeof e.url === 'string' && e.url.length > 0)
        : [],
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    };
  } catch {
    return { sources: [], entries: [], updatedAt: '' };
  }
}

export async function deletePersistedFolderEntryBlob(entry: Pick<LocalFolderMediaEntry, 'id' | 'url'>): Promise<void> {
  if (isPersistentMediaRef(entry.url)) {
    await deletePersistentMediaBlob(entry.url);
  } else {
    await deletePersistentMediaBlob(entry.id);
  }
}

// ==================== Auto-Relink Dead `blob:` URLs in Saved Playlists ====================
function normalizeMediaLookupKey(value?: string | null): string {
  return (value || '')
    .trim()
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/\s+/g, ' ');
}

export function findMatchingPersistentMedia(
  candidate: { sourceId?: string; title?: string; url?: string },
  availableMedia: MediaItem[]
): MediaItem | null {
  if (!availableMedia || availableMedia.length === 0) return null;

  // 1. Exact ID match
  if (candidate.sourceId) {
    const byId = availableMedia.find(
      (m) => m.id === candidate.sourceId && m.url && !m.url.startsWith('blob:')
    );
    if (byId) return byId;
  }

  // 2. Normalized title / filename match
  const targetTitle = normalizeMediaLookupKey(candidate.title);
  if (targetTitle) {
    const byTitle = availableMedia.find((m) => {
      if (!m.url || m.url.startsWith('blob:')) return false;
      const mTitle = normalizeMediaLookupKey(m.title);
      const mFile = normalizeMediaLookupKey((m.filePath || '').split('/').pop());
      return mTitle === targetTitle || (mFile && mFile === targetTitle);
    });
    if (byTitle) return byTitle;
  }

  return null;
}

/**
 * Automatically heals any PlaylistItem whose media URL was previously saved as an ephemeral `blob:` URL
 * (from before permanent `idb://` storage) by matching against currently persisted media/folder entries.
 */
export function relinkPlaylistMediaItems(
  items: PlaylistItem[],
  availableMedia: MediaItem[]
): { items: PlaylistItem[]; relinkedCount: number } {
  if (!items.length || !availableMedia.length) {
    return { items, relinkedCount: 0 };
  }

  let relinkedCount = 0;
  const nextItems: PlaylistItem[] = items.map((item): PlaylistItem => {
    const rawBg = item.backgroundUrl || item.slides?.[0]?.backgroundUrl || '';
    const hasDeadBlob = rawBg.startsWith('blob:') || item.slides.some((s) => s.backgroundUrl?.startsWith('blob:'));
    if (!hasDeadBlob) return item;

    const matched = findMatchingPersistentMedia(
      { sourceId: item.sourceId, title: item.title, url: rawBg },
      availableMedia
    );
    if (!matched) return item;

    relinkedCount += 1;
    const isAudio = matched.mediaType === 'audio';
    const isVideo = matched.mediaType === 'video';
    const nextBgType: PlaylistItem['backgroundType'] = isAudio ? 'color' : isVideo ? 'video' : 'image';
    const nextSlideBgType: PlaylistItem['backgroundType'] = isVideo ? 'video' : 'image';
    return {
      ...item,
      sourceId: matched.id,
      backgroundUrl: matched.url,
      backgroundType: nextBgType,
      operatorNotes: item.operatorNotes || (isAudio ? 'audio' : isVideo ? 'video' : 'image'),
      slides: item.slides.map((sl) => ({
        ...sl,
        backgroundUrl: sl.backgroundUrl?.startsWith('blob:') || !isAudio ? matched.url : sl.backgroundUrl,
        backgroundType: isAudio ? sl.backgroundType : nextSlideBgType,
        isVisualSlide: !isAudio && !isVideo ? true : sl.isVisualSlide,
      })),
    };
  });

  return { items: nextItems, relinkedCount };
}

/**
 * Probes duration (and extracts a 16:9 thumbnail frame for video) safely without blocking UI.
 */
export async function probeLocalMediaMetadata(
  url: string,
  mediaType: 'video' | 'audio' | 'image'
): Promise<{ durationSec: number; thumbnailUrl: string }> {
  if (mediaType === 'image') {
    return { durationSec: 0, thumbnailUrl: url };
  }
  const playableUrl = isPersistentMediaRef(url)
    ? getCachedResolvedMediaUrl(url) || (await resolvePersistentMediaUrl(url)) || ''
    : url;

  return await new Promise((resolve) => {
    if (typeof document === 'undefined' || !playableUrl) {
      resolve({ durationSec: 0, thumbnailUrl: '' });
      return;
    }

    let settled = false;
    const finish = (durationSec: number, thumbnailUrl = '') => {
      if (settled) return;
      settled = true;
      resolve({
        durationSec: Number.isFinite(durationSec) && durationSec > 0 ? Math.round(durationSec) : 0,
        thumbnailUrl,
      });
    };

    const timer = window.setTimeout(() => finish(0, ''), 2600);

    if (mediaType === 'audio') {
      const audio = document.createElement('audio');
      audio.preload = 'metadata';
      audio.onloadedmetadata = () => {
        window.clearTimeout(timer);
        const dur = audio.duration || 0;
        audio.src = '';
        finish(dur, '');
      };
      audio.onerror = () => {
        window.clearTimeout(timer);
        finish(0, '');
      };
      audio.src = playableUrl;
      return;
    }

    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    let knownDuration = 0;
    video.onloadedmetadata = () => {
      knownDuration = video.duration || 0;
      const seekTarget = knownDuration > 1 ? Math.min(2, knownDuration * 0.18) : 0.05;
      try {
        video.currentTime = seekTarget;
      } catch {
        window.clearTimeout(timer);
        finish(knownDuration, '');
      }
    };

    video.onseeked = () => {
      window.clearTimeout(timer);
      let thumb = '';
      try {
        if (video.videoWidth > 0 && video.videoHeight > 0) {
          const canvas = document.createElement('canvas');
          canvas.width = 320;
          canvas.height = 180;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            thumb = canvas.toDataURL('image/jpeg', 0.72);
          }
        }
      } catch {
        thumb = '';
      }
      video.src = '';
      finish(knownDuration, thumb);
    };

    video.onerror = () => {
      window.clearTimeout(timer);
      finish(knownDuration, '');
    };

    video.src = playableUrl;
  });
}

// ==================== IndexedDB Folder Handle Persistence ====================
const IDB_NAME = 'gendev_worshipme_folders_db';
const IDB_STORE = 'directory_handles';

export interface StoredFolderRecord {
  id: string;
  name: string;
  handle: unknown;
  addedAt: string;
}

function openFolderDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    let settled = false;
    const finish = (db: IDBDatabase | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(db);
    };
    const timer = window.setTimeout(() => finish(null), 1500);
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => finish(req.result);
      req.onerror = () => finish(null);
      req.onblocked = () => finish(null);
    } catch {
      finish(null);
    }
  });
}

export async function saveStoredFolderHandle(record: StoredFolderRecord): Promise<void> {
  const db = await openFolderDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadStoredFolderHandles(): Promise<StoredFolderRecord[]> {
  const db = await openFolderDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as StoredFolderRecord[]) : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function deleteStoredFolderHandle(id: string): Promise<void> {
  const db = await openFolderDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function checkHandlePermission(
  handle: unknown,
  requestIfPrompt = false
): Promise<'granted' | 'denied' | 'prompt'> {
  const h = handle as DirectoryHandleLike | null;
  if (!h) return 'denied';
  try {
    if (typeof h.queryPermission === 'function') {
      const state = await h.queryPermission({ mode: 'read' });
      if (state === 'granted') return 'granted';
      if (requestIfPrompt && typeof h.requestPermission === 'function') {
        return await h.requestPermission({ mode: 'read' });
      }
      return state;
    }
    return 'granted';
  } catch {
    return 'denied';
  }
}
