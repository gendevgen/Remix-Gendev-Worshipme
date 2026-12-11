import type { MediaItem } from '@/src/types';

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

export function getFileExtension(filename: string): string {
  const base = filename.split('/').pop() || filename;
  const dot = base.lastIndexOf('.');
  if (dot <= 0) return '';
  return base.slice(dot + 1).toLowerCase();
}

export function detectMediaKind(filename: string, mimeType = ''): 'video' | 'audio' | null {
  const mime = mimeType.toLowerCase();
  const ext = getFileExtension(filename);
  if (mime.startsWith('video/') || VIDEO_EXTS.has(ext)) return 'video';
  if (mime.startsWith('audio/') || AUDIO_EXTS.has(ext)) return 'audio';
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
  const baseName = rootName || root.name || 'Folder Video';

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
    folderName: handle.name || 'Folder Video',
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

export function registerLocalMediaFile(blobUrl: string, file: File): void {
  LOCAL_FILE_REGISTRY.set(blobUrl, file);
}

export function getRegisteredLocalMediaFile(blobUrl: string): File | undefined {
  return LOCAL_FILE_REGISTRY.get(blobUrl);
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
 * Requests a local File/Blob from the Operator window (via window.opener or BroadcastChannel)
 * and creates a fresh same-window ObjectURL for reliable `<video>`/`<audio>` playback.
 */
export function requestLocalMediaBlobUrl(originalUrl: string): Promise<string | null> {
  if (!originalUrl || typeof window === 'undefined') return Promise.resolve(null);
  const existing = RESOLVED_REMOTE_BLOB_URLS.get(originalUrl);
  if (existing) return Promise.resolve(existing);

  const ownFile = LOCAL_FILE_REGISTRY.get(originalUrl);
  if (ownFile) {
    const fresh = URL.createObjectURL(ownFile);
    RESOLVED_REMOTE_BLOB_URLS.set(originalUrl, fresh);
    return Promise.resolve(fresh);
  }

  return new Promise((resolve) => {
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
  const ext = getFileExtension(file.name).toUpperCase() || (mediaType === 'audio' ? 'AUDIO' : 'VIDEO');
  const blobUrl = URL.createObjectURL(file);
  registerLocalMediaFile(blobUrl, file);
  const cleanTitle = file.name.replace(/\.[^.]+$/, '') || file.name;

  return {
    id: `folder-${folderId}-${file.name}-${file.size}-${file.lastModified}`,
    title: cleanTitle,
    category: mediaType === 'audio' ? 'Audio' : 'Videos',
    mediaType,
    filePath: `${subfolder}/${file.name}`,
    url: blobUrl,
    mimeType: file.type || (mediaType === 'audio' ? 'audio/mpeg' : 'video/mp4'),
    fileSize: file.size,
    durationSec: 0,
    thumbnailUrl: '',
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
 * Probes duration (and extracts a 16:9 thumbnail frame for video) safely without blocking UI.
 */
export function probeLocalMediaMetadata(
  url: string,
  mediaType: 'video' | 'audio'
): Promise<{ durationSec: number; thumbnailUrl: string }> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined' || !url) {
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
      audio.src = url;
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

    video.src = url;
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
