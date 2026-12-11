export interface DisplayMonitorInfo {
  id: string;
  name: string;
  width: number;
  height: number;
  left?: number;
  top?: number;
  isPrimary: boolean;
}

export interface CustomOutputRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface BrowserScreenLike {
  availLeft: number;
  availTop: number;
  availWidth: number;
  availHeight: number;
  left: number;
  top: number;
  width: number;
  height: number;
  isPrimary: boolean;
  isInternal?: boolean;
  label?: string;
}

export type AppViewMode = 'operator' | 'projector' | 'stage' | 'remote';

interface TauriInternalsLike {
  invoke?: (cmd: string, args?: unknown) => Promise<unknown>;
  metadata?: {
    currentWindow?: {
      label?: string;
    };
  };
}

let cachedBrowserScreens: BrowserScreenLike[] = [];

function getTauriInternals(): TauriInternalsLike | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { __TAURI_INTERNALS__?: TauriInternalsLike }).__TAURI_INTERNALS__;
}

export function isTauriDesktop(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/**
 * Resolves the active window view mode reliably across BOTH Web browsers (`/?view=projector`)
 * and Tauri v2 desktop windows (`window.__WORSHIPME_VIEW__` injected via initialization_script
 * or Tauri's native window label).
 */
export function getCurrentViewMode(): AppViewMode {
  if (typeof window === 'undefined') return 'operator';

  const params = new URLSearchParams(window.location.search);
  const queryView = params.get('view');
  if (queryView === 'projector' || queryView === 'stage' || queryView === 'remote') {
    return queryView;
  }

  const injectedView = (window as unknown as { __WORSHIPME_VIEW__?: string }).__WORSHIPME_VIEW__;
  if (injectedView === 'projector' || injectedView === 'stage' || injectedView === 'remote') {
    return injectedView;
  }

  const tauriLabel = getTauriInternals()?.metadata?.currentWindow?.label;
  if (tauriLabel === 'projector' || tauriLabel === 'stage') {
    return tauriLabel;
  }

  return 'operator';
}

export function getCachedBrowserScreens(): BrowserScreenLike[] {
  return cachedBrowserScreens;
}

export interface DisplayEnvironmentInfo {
  isExtended: boolean;
  hasWindowManagementApi: boolean;
  permissionState: 'granted' | 'prompt' | 'denied' | 'unsupported';
  detectedMonitorCount: number;
}

function sortBrowserScreens(screens: BrowserScreenLike[]): BrowserScreenLike[] {
  return [...screens].sort((a, b) => {
    if (Boolean(a.isPrimary) !== Boolean(b.isPrimary)) {
      return a.isPrimary ? -1 : 1;
    }
    const ax = a.left ?? a.availLeft ?? 0;
    const bx = b.left ?? b.availLeft ?? 0;
    if (ax !== bx) return ax - bx;
    return (a.top ?? a.availTop ?? 0) - (b.top ?? b.availTop ?? 0);
  });
}

/**
 * Queries Chrome/Edge Window Management API (`getScreenDetails()`) when supported.
 * Never throws in unsupported browsers or restricted iframes.
 */
export async function requestBrowserScreenDetails(
  targetWindow?: Window,
  promptUser = false
): Promise<BrowserScreenLike[]> {
  const win = (targetWindow ?? (typeof window !== 'undefined' ? window : undefined)) as
    | (Window & {
        getScreenDetails?: () => Promise<{ screens?: BrowserScreenLike[] }>;
      })
    | undefined;
  if (!win || typeof win.getScreenDetails !== 'function') {
    return cachedBrowserScreens;
  }

  try {
    if (!promptUser && typeof navigator !== 'undefined' && navigator.permissions?.query) {
      const status = await navigator.permissions
        .query({ name: 'window-management' as PermissionName })
        .catch(() => null);
      if (status && status.state !== 'granted') {
        return cachedBrowserScreens;
      }
    }
    const details = await win.getScreenDetails();
    if (Array.isArray(details?.screens) && details.screens.length > 0) {
      cachedBrowserScreens = sortBrowserScreens(details.screens);
      return cachedBrowserScreens;
    }
  } catch {
    // Gracefully fallback when permission denied or blocked inside embedded preview iframe
  }
  return cachedBrowserScreens;
}

export async function getDisplayEnvironmentInfo(): Promise<DisplayEnvironmentInfo> {
  if (isTauriDesktop()) {
    try {
      const monitors = await getTauriInternals()?.invoke?.('list_monitors');
      const count = Array.isArray(monitors) ? monitors.length : 1;
      return {
        isExtended: count > 1,
        hasWindowManagementApi: true,
        permissionState: 'granted',
        detectedMonitorCount: count,
      };
    } catch {
      return {
        isExtended: false,
        hasWindowManagementApi: true,
        permissionState: 'granted',
        detectedMonitorCount: 1,
      };
    }
  }

  const scr = typeof window !== 'undefined' ? (window.screen as Screen & { isExtended?: boolean }) : undefined;
  const hasApi = typeof window !== 'undefined' && typeof (window as Window & { getScreenDetails?: unknown }).getScreenDetails === 'function';
  let permissionState: DisplayEnvironmentInfo['permissionState'] = hasApi ? 'prompt' : 'unsupported';

  if (hasApi && typeof navigator !== 'undefined' && navigator.permissions?.query) {
    const status = await navigator.permissions
      .query({ name: 'window-management' as PermissionName })
      .catch(() => null);
    if (status && (status.state === 'granted' || status.state === 'prompt' || status.state === 'denied')) {
      permissionState = status.state;
    }
  }

  if (permissionState === 'granted' && cachedBrowserScreens.length === 0) {
    await requestBrowserScreenDetails(window, false);
  }

  const screenCount = cachedBrowserScreens.length > 0 ? cachedBrowserScreens.length : scr?.isExtended ? 2 : 1;
  return {
    isExtended: Boolean(scr?.isExtended) || cachedBrowserScreens.length > 1,
    hasWindowManagementApi: hasApi,
    permissionState,
    detectedMonitorCount: screenCount,
  };
}

export async function getAvailableMonitors(promptBrowserPermission = false): Promise<DisplayMonitorInfo[]> {
  if (isTauriDesktop()) {
    try {
      const monitors = await getTauriInternals()?.invoke?.('list_monitors');
      if (Array.isArray(monitors) && monitors.length > 0) {
        return monitors as DisplayMonitorInfo[];
      }
    } catch {
      // Fallback to browser monitor metadata
    }
  }

  const browserScreens = await requestBrowserScreenDetails(
    typeof window !== 'undefined' ? window : undefined,
    promptBrowserPermission
  );
  if (browserScreens.length > 0) {
    return browserScreens.map((s, idx) => {
      const labelText = s.label?.trim() || `Display ${idx + 1}`;
      return {
        id: s.isPrimary ? 'display-1' : `display-${idx + 1}`,
        name: s.isPrimary
          ? `Monitor 1 (Primary) — ${labelText}`
          : `Monitor ${idx + 1} (Secondary / HDMI) — ${labelText}`,
        width: s.width || s.availWidth || 1920,
        height: s.height || s.availHeight || 1080,
        left: s.left ?? s.availLeft ?? 0,
        top: s.top ?? s.availTop ?? 0,
        isPrimary: Boolean(s.isPrimary),
      };
    });
  }

  const scr = typeof window !== 'undefined' ? window.screen : undefined;
  const primaryW = scr?.width || 1920;
  const primaryH = scr?.height || 1080;
  const primaryLeft = (scr as (Screen & { availLeft?: number }) | undefined)?.availLeft ?? 0;
  const primaryTop = (scr as (Screen & { availTop?: number }) | undefined)?.availTop ?? 0;
  const extended = Boolean(scr && (scr as Screen & { isExtended?: boolean }).isExtended);

  return [
    {
      id: 'display-1',
      name: 'Monitor 1 (Primary) — Operator',
      width: primaryW,
      height: primaryH,
      left: primaryLeft,
      top: primaryTop,
      isPrimary: true,
    },
    {
      id: 'display-2',
      name: extended
        ? 'Monitor 2 (Secondary) — Proyektor HDMI (PC Extend Aktif)'
        : 'Monitor 2 (Secondary) — Proyektor HDMI / Layar Eksternal',
      width: 1920,
      height: 1080,
      left: primaryLeft + primaryW,
      top: primaryTop,
      isPrimary: false,
    },
    {
      id: 'display-3',
      name: 'Monitor 3 — Stage Display (Worship Leader)',
      width: 1280,
      height: 720,
      left: primaryLeft + primaryW,
      top: primaryTop,
      isPrimary: false,
    },
  ];
}

export async function openTauriOutputWindow(
  kind: 'projector' | 'stage',
  monitorId: string,
  fullscreen?: boolean,
  customRect?: CustomOutputRect | null
): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  try {
    await getTauriInternals()?.invoke?.('open_output_window', {
      kind,
      monitorId,
      fullscreen: typeof fullscreen === 'boolean' ? fullscreen : null,
      customLeft: customRect ? Math.round(customRect.left) : null,
      customTop: customRect ? Math.round(customRect.top) : null,
      customWidth: customRect ? Math.max(320, Math.round(customRect.width)) : null,
      customHeight: customRect ? Math.max(240, Math.round(customRect.height)) : null,
    });
    return true;
  } catch {
    return false;
  }
}

export async function closeTauriOutputWindow(kind: 'projector' | 'stage'): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  try {
    await getTauriInternals()?.invoke?.('close_output_window', { kind });
    return true;
  } catch {
    return false;
  }
}

export async function setTauriOutputFullscreen(kind: 'projector' | 'stage', fullscreen: boolean): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  try {
    const res = await getTauriInternals()?.invoke?.('set_output_fullscreen', { kind, fullscreen });
    return Boolean(res);
  } catch {
    return false;
  }
}

export async function isTauriOutputFullscreen(kind: 'projector' | 'stage'): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  try {
    const res = await getTauriInternals()?.invoke?.('is_output_fullscreen', { kind });
    return Boolean(res);
  } catch {
    return false;
  }
}

export async function isTauriOutputWindowOpen(kind: 'projector' | 'stage'): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  try {
    const res = await getTauriInternals()?.invoke?.('is_output_window_open', { kind });
    return Boolean(res);
  } catch {
    return false;
  }
}

let liveSyncInFlight = false;
let pendingLivePayload: unknown | null = null;

export async function syncTauriLiveState(payload: unknown): Promise<void> {
  if (!isTauriDesktop()) return;
  if (liveSyncInFlight) {
    pendingLivePayload = payload;
    return;
  }
  liveSyncInFlight = true;
  try {
    await getTauriInternals()?.invoke?.('sync_live_state', { payload });
  } catch {
    // Ignore transient sync error if output window is closed
  } finally {
    liveSyncInFlight = false;
    if (pendingLivePayload !== null) {
      const nextPayload = pendingLivePayload;
      pendingLivePayload = null;
      void syncTauriLiveState(nextPayload);
    }
  }
}

let stageSyncInFlight = false;
let pendingStagePayload: unknown | null = null;

export async function syncTauriStageState(payload: unknown): Promise<void> {
  if (!isTauriDesktop()) return;
  if (stageSyncInFlight) {
    pendingStagePayload = payload;
    return;
  }
  stageSyncInFlight = true;
  try {
    await getTauriInternals()?.invoke?.('sync_stage_state', { payload });
  } catch {
    // Ignore transient sync error if stage window is closed
  } finally {
    stageSyncInFlight = false;
    if (pendingStagePayload !== null) {
      const nextPayload = pendingStagePayload;
      pendingStagePayload = null;
      void syncTauriStageState(nextPayload);
    }
  }
}

/**
 * Fetches text/JSON/HTML from an internet URL across both Tauri Desktop (.exe)
 * and Web Browser environments, bypassing WebView2 CORS restrictions via the
 * native Rust `http_get_text` command when running as a desktop .exe.
 */
export async function fetchInternetText(url: string, timeoutMs = 8000): Promise<string | null> {
  if (isTauriDesktop()) {
    try {
      const res = await getTauriInternals()?.invoke?.('http_get_text', { url });
      if (typeof res === 'string' && res.trim().length > 0) {
        return res;
      }
    } catch {
      // Fall through to standard fetch / CORS proxy if native curl invocation fails
    }
  }

  try {
    const resp = await fetch(url, {
      headers: { Accept: 'application/json, text/plain, text/html, */*' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (resp.ok) {
      const txt = await resp.text();
      if (txt && txt.trim().length > 0) return txt;
    }
  } catch {
    // Try CORS-safe public relay as fallback
  }

  const corsProxies = [
    `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
    `https://corsproxy.io/?${encodeURIComponent(url)}`,
  ];

  for (const proxyUrl of corsProxies) {
    try {
      const resp = await fetch(proxyUrl, {
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (resp.ok) {
        const txt = await resp.text();
        if (txt && txt.trim().length > 0) return txt;
      }
    } catch {
      // Try next proxy
    }
  }

  return null;
}

export interface TauriPersonalGeminiStatus {
  configured: boolean;
  source: string | null;
  keyFilePath: string;
  rootDir: string;
}

export interface TauriPersonalGeminiChatResult {
  ok: boolean;
  text: string;
  model: string;
  source: string;
  error: string | null;
}

/**
 * Posts JSON to an HTTPS/HTTP endpoint. In Tauri Desktop (.exe), automatically
 * falls back to native Rust `http_post_json` when WebView2 CORS blocks direct fetch.
 */
export async function httpPostJsonDesktop(
  url: string,
  bodyObj: unknown,
  headers?: Record<string, string>,
  timeoutMs = 15000
): Promise<string | null> {
  const bodyJson = JSON.stringify(bodyObj);

  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(headers || {}),
      },
      body: bodyJson,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (resp.ok) {
      const txt = await resp.text();
      if (txt && txt.trim().length > 0) return txt;
    }
  } catch {
    // Fall through to native Rust HTTPS POST in Tauri Desktop
  }

  if (isTauriDesktop()) {
    try {
      const res = await getTauriInternals()?.invoke?.('http_post_json', {
        url,
        bodyJson,
        headersJson: headers ? JSON.stringify(headers) : null,
      });
      if (typeof res === 'string' && res.trim().length > 0) {
        return res;
      }
    } catch {
      // Ignore native POST failure
    }
  }

  return null;
}

export async function getTauriPersonalGeminiStatus(): Promise<TauriPersonalGeminiStatus | null> {
  if (!isTauriDesktop()) return null;
  try {
    const res = await getTauriInternals()?.invoke?.('get_personal_gemini_status');
    return (res as TauriPersonalGeminiStatus) ?? null;
  } catch {
    return null;
  }
}

export async function callTauriPersonalGeminiChat(
  model: string,
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>,
  systemInstruction?: string
): Promise<TauriPersonalGeminiChatResult | null> {
  if (!isTauriDesktop()) return null;
  try {
    const res = await getTauriInternals()?.invoke?.('call_personal_gemini_chat', {
      model,
      contentsJson: JSON.stringify(contents),
      systemInstruction: systemInstruction?.trim() || null,
    });
    return (res as TauriPersonalGeminiChatResult) ?? null;
  } catch {
    return null;
  }
}

export interface StoragePathsInfo {
  rootDir: string;
  mediaLibraryLocation: string;
  importFolder: string;
  cacheLocation: string;
  aiOutputLocation: string;
  backupLocation: string;
  isWindowsPublicDocs: boolean;
}

export interface StorageFolderStat {
  key: 'mediaLibraryLocation' | 'importFolder' | 'aiOutputLocation' | 'backupLocation' | 'cacheLocation';
  label: string;
  path: string;
  exists: boolean;
  fileCount: number;
  totalBytes: number;
}

export interface StorageMediaScanEntry {
  path: string;
  fileName: string;
  mediaType: 'image' | 'video' | 'audio';
  mimeType: string;
  fileSize: number;
  modifiedMs: number;
}

export interface StorageFileReadResult {
  dataBase64: string;
  mimeType: string;
  fileName: string;
  fileSize: number;
}

export async function getTauriDefaultStoragePaths(): Promise<StoragePathsInfo | null> {
  if (!isTauriDesktop()) return null;
  try {
    const res = await getTauriInternals()?.invoke?.('get_default_storage_paths');
    return (res as StoragePathsInfo) ?? null;
  } catch {
    return null;
  }
}

export async function ensureTauriStorageDirs(paths: StoragePathsInfo): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  try {
    const res = await getTauriInternals()?.invoke?.('ensure_storage_dirs', { paths });
    return Boolean(res);
  } catch {
    return false;
  }
}

export async function inspectTauriStorageDirs(paths: StoragePathsInfo): Promise<StorageFolderStat[] | null> {
  if (!isTauriDesktop()) return null;
  try {
    const res = await getTauriInternals()?.invoke?.('inspect_storage_dirs', { paths });
    return Array.isArray(res) ? (res as StorageFolderStat[]) : null;
  } catch {
    return null;
  }
}

export async function pickTauriStorageFolder(
  initialPath?: string,
  title?: string
): Promise<string | null> {
  if (!isTauriDesktop()) return null;
  try {
    const res = await getTauriInternals()?.invoke?.('pick_storage_folder', {
      initialPath: initialPath ?? null,
      title: title ?? null,
    });
    return typeof res === 'string' && res.trim().length > 0 ? res : null;
  } catch {
    return null;
  }
}

export async function openTauriStorageFolder(folderPath: string): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  try {
    const res = await getTauriInternals()?.invoke?.('open_storage_folder', { folderPath });
    return Boolean(res);
  } catch {
    return false;
  }
}

export async function saveFileToTauriStorage(
  folderPath: string,
  fileName: string,
  base64Data: string
): Promise<string | null> {
  if (!isTauriDesktop()) return null;
  try {
    const res = await getTauriInternals()?.invoke?.('save_file_to_storage', {
      folderPath,
      fileName,
      base64Data,
    });
    return typeof res === 'string' ? res : null;
  } catch {
    return null;
  }
}

export async function scanTauriStorageMediaFiles(
  folderPath: string
): Promise<StorageMediaScanEntry[]> {
  if (!isTauriDesktop()) return [];
  try {
    const res = await getTauriInternals()?.invoke?.('scan_storage_media_files', { folderPath });
    return Array.isArray(res) ? (res as StorageMediaScanEntry[]) : [];
  } catch {
    return [];
  }
}

export async function readTauriStorageFileBase64(
  filePath: string
): Promise<StorageFileReadResult | null> {
  if (!isTauriDesktop()) return null;
  try {
    const res = await getTauriInternals()?.invoke?.('read_storage_file_base64', { filePath });
    return (res as StorageFileReadResult) ?? null;
  } catch {
    return null;
  }
}

export async function clearTauriStorageCache(
  cacheDir: string
): Promise<{ deletedFiles: number; freedBytes: number } | null> {
  if (!isTauriDesktop()) return null;
  try {
    const res = await getTauriInternals()?.invoke?.('clear_storage_cache', { cacheDir });
    return (res as { deletedFiles: number; freedBytes: number }) ?? null;
  } catch {
    return null;
  }
}

let playlistSyncInFlight = false;
let pendingPlaylistPayload: unknown | null = null;

export async function syncTauriPlaylistState(payload: unknown): Promise<void> {
  if (!isTauriDesktop()) return;
  if (playlistSyncInFlight) {
    pendingPlaylistPayload = payload;
    return;
  }
  playlistSyncInFlight = true;
  try {
    await getTauriInternals()?.invoke?.('sync_playlist_state', { payload });
  } catch {
    // Ignore transient sync error
  } finally {
    playlistSyncInFlight = false;
    if (pendingPlaylistPayload !== null) {
      const nextPayload = pendingPlaylistPayload;
      pendingPlaylistPayload = null;
      void syncTauriPlaylistState(nextPayload);
    }
  }
}

export interface LanStageServerInfo {
  port: number;
  lanIps: string[];
  enabled: boolean;
  localUrl: string;
  lanUrl: string;
}

export async function getTauriLanStageServerInfo(): Promise<LanStageServerInfo | null> {
  if (!isTauriDesktop()) return null;
  try {
    const res = await getTauriInternals()?.invoke?.('get_lan_stage_server_info');
    return (res as LanStageServerInfo) ?? null;
  } catch {
    return null;
  }
}

export async function openExternalBrowserUrl(url: string): Promise<boolean> {
  if (!url) return false;
  if (isTauriDesktop()) {
    try {
      const res = await getTauriInternals()?.invoke?.('open_external_url', { url });
      return Boolean(res);
    } catch {
      return false;
    }
  }
  const win = window.open(url, '_blank', 'noopener,noreferrer');
  return Boolean(win);
}

export async function openStageInExternalBrowser(
  preferredUrl?: string
): Promise<{ ok: boolean; url: string; message: string }> {
  if (isTauriDesktop()) {
    const info = await getTauriLanStageServerInfo();
    const targetUrl = preferredUrl || info?.localUrl || 'http://127.0.0.1:3000/?view=stage';
    const opened = await openExternalBrowserUrl(targetUrl);
    if (opened) {
      return {
        ok: true,
        url: targetUrl,
        message: `Stage Display dibuka di browser PC (${targetUrl}).`,
      };
    }
    return {
      ok: false,
      url: targetUrl,
      message: `Gagal membuka browser PC otomatis. Buka manual di browser: ${targetUrl}`,
    };
  }

  const targetUrl = preferredUrl || `${window.location.origin}/?view=stage`;
  const win = window.open(targetUrl, '_blank', 'noopener,noreferrer');
  if (!win) {
    return {
      ok: false,
      url: targetUrl,
      message: 'Browser memblokir pop-up Stage Display. Izinkan pop-up pada browser Anda.',
    };
  }
  return {
    ok: true,
    url: targetUrl,
    message: 'Stage Display dibuka di tab browser baru.',
  };
}

export interface DesktopGoogleSession {
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string | null;
  idToken?: string | null;
  accessToken?: string | null;
}

export async function startTauriGoogleBrowserLogin(
  firebaseConfigJson: string
): Promise<DesktopGoogleSession> {
  if (!isTauriDesktop()) {
    throw new Error('Mode desktop Tauri tidak aktif.');
  }
  const invoke = getTauriInternals()?.invoke;
  if (!invoke) {
    throw new Error('Bridge Tauri tidak tersedia.');
  }
  const res = await invoke('start_google_browser_login', { firebaseConfigJson });
  return res as DesktopGoogleSession;
}

export async function cancelTauriGoogleBrowserLogin(): Promise<void> {
  if (!isTauriDesktop()) return;
  try {
    await getTauriInternals()?.invoke?.('cancel_google_browser_login');
  } catch {
    // Ignore cancellation cleanup errors
  }
}

export async function getTauriSavedGoogleSession(): Promise<DesktopGoogleSession | null> {
  if (!isTauriDesktop()) return null;
  try {
    const res = await getTauriInternals()?.invoke?.('get_saved_google_session');
    return (res as DesktopGoogleSession | null) ?? null;
  } catch {
    return null;
  }
}

export async function clearTauriSavedGoogleSession(): Promise<void> {
  if (!isTauriDesktop()) return;
  try {
    await getTauriInternals()?.invoke?.('clear_saved_google_session');
  } catch {
    // Ignore keyring cleanup errors
  }
}



