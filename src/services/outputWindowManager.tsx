import React, { useEffect, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { AppSettings, BibleTypographyConfig, LiveState, LogoScreenConfig, StageState, WorshipTheme, PlaylistItem } from '@/src/types';
import { DEFAULT_TYPOGRAPHY } from '@/src/utils/dynamicLyrics';
import { getThemeById, mergeWithBuiltInThemes } from '@/src/utils/worshipThemes';
import { ProjectorOutputContent } from '@/src/pages/ProjectorOutputView';
import { StageDisplayContent } from '@/src/pages/StageDisplayView';
import {
  closeTauriOutputWindow,
  getAvailableMonitors,
  getCachedBrowserScreens,
  getDisplayEnvironmentInfo,
  isTauriDesktop,
  isTauriOutputWindowOpen,
  openStageInExternalBrowser,
  openTauriOutputWindow,
  requestBrowserScreenDetails,
  syncTauriLiveState,
  syncTauriPlaylistState,
  syncTauriStageState,
  type BrowserScreenLike,
  type CustomOutputRect,
} from '@/src/services/platform';

export type OutputWindowKind = 'projector' | 'stage';

export interface OpenOutputWindowOptions {
  monitorId?: string;
  fullscreen?: boolean;
  outputPosition?: AppSettings['display']['outputPosition'];
}

export interface OutputWindowStatusSnapshot {
  projectorOpen: boolean;
  stageOpen: boolean;
}

interface SnapshotState {
  liveState: LiveState;
  stageState: StageState;
  playlist?: PlaylistItem[];
  churchName: string;
  logoConfig?: LogoScreenConfig;
  bibleTypography?: BibleTypographyConfig;
  fallbackTheme?: WorshipTheme;
  projectorMonitorId: string;
  stageMonitorId: string;
  projectorResolution: string;
}

const DEFAULT_LIVE: LiveState = {
  item: null,
  slideIndex: 0,
  progressiveStep: 0,
  typography: { ...DEFAULT_TYPOGRAPHY },
  isBlackScreen: false,
  isClearScreen: false,
  isLogoScreen: false,
  isLiveLocked: false,
  isEmergencyScreen: false,
  emergencyMessage: '',
  alertMessage: '',
  alertVisible: false,
  activeMediaUrl: null,
  activeMediaType: null,
  mediaIsPlaying: false,
  mediaVolume: 1,
  updatedAt: '',
};

const DEFAULT_STAGE: StageState = {
  countdownSeconds: 300,
  countdownRunning: false,
  countdownLabel: 'Ibadah Segera Dimulai',
  serviceTimerSeconds: 0,
  serviceTimerRunning: false,
  stageMessage: '',
  showClock: true,
  showNextSlide: true,
  showNotes: true,
};

let latestSnapshot: SnapshotState = {
  liveState: DEFAULT_LIVE,
  stageState: DEFAULT_STAGE,
  churchName: 'Gereja Kristen Modern',
  projectorMonitorId: 'display-2',
  stageMonitorId: 'display-3',
  projectorResolution: '1920x1080',
};

const stateSubscribers = new Set<(snap: SnapshotState) => void>();
const statusSubscribers = new Set<(status: OutputWindowStatusSnapshot) => void>();

const activePopups: Record<OutputWindowKind, Window | null> = {
  projector: null,
  stage: null,
};

const activeRoots: Record<OutputWindowKind, Root | null> = {
  projector: null,
  stage: null,
};

const virtualOutputActive: Record<OutputWindowKind, boolean> = {
  projector: false,
  stage: false,
};

let popupMonitorTimer: number | null = null;

function isPopupHealthy(win: Window | null): win is Window {
  if (!win) return false;
  try {
    if (win.closed) return false;
    const rootEl = win.document?.getElementById('output-root');
    return Boolean(rootEl && rootEl.hasChildNodes());
  } catch {
    return false;
  }
}

function startPopupCloseMonitor() {
  if (typeof window === 'undefined' || popupMonitorTimer !== null) return;
  popupMonitorTimer = window.setInterval(() => {
    let anyOpen = false;
    (['projector', 'stage'] as const).forEach((kind) => {
      const win = activePopups[kind];
      if (win) {
        let closed = false;
        try {
          closed = win.closed;
        } catch {
          closed = true;
        }
        if (closed) {
          cleanupPopupKind(kind);
        } else {
          anyOpen = true;
        }
      }
    });
    if (!anyOpen && popupMonitorTimer !== null) {
      window.clearInterval(popupMonitorTimer);
      popupMonitorTimer = null;
    }
  }, 1200);
}

// Authenticated image URL -> data URL cache so about:blank popups never lose artwork under iframe cookies
const assetDataUrlCache = new Map<string, string>();
const pendingAssetFetches = new Set<string>();

function isCacheableImageUrl(url?: string | null): url is string {
  if (!url || typeof url !== 'string') return false;
  if (url.startsWith('data:') || url.startsWith('blob:')) return false;
  if (/\.(mp4|webm|mov|mp3|wav|ogg)(\?|$)/i.test(url)) return false;
  return url.startsWith('/');
}

function prefetchBackgroundDataUrl(url?: string | null) {
  if (typeof window === 'undefined' || !isCacheableImageUrl(url)) return;
  if (assetDataUrlCache.has(url) || pendingAssetFetches.has(url)) return;
  pendingAssetFetches.add(url);

  void fetch(url, { credentials: 'include' })
    .then(async (res) => {
      if (!res.ok) return;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.startsWith('image/')) return;
      const blob = await res.blob();
      const dataUrl = await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
      if (dataUrl) {
        assetDataUrlCache.set(url, dataUrl);
        emitStateSnapshot();
      }
    })
    .catch(() => {})
    .finally(() => {
      pendingAssetFetches.delete(url);
    });
}

function resolveCachedUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  return assetDataUrlCache.get(url) ?? url;
}

function applyResolvedAssets(live: LiveState): LiveState {
  if (!live.item && !live.activeMediaUrl) return live;
  const resolvedItemBg = resolveCachedUrl(live.item?.backgroundUrl);
  const resolvedMediaUrl =
    live.activeMediaType === 'image' ? resolveCachedUrl(live.activeMediaUrl) ?? live.activeMediaUrl : live.activeMediaUrl;

  const resolvedSlides = live.item?.slides?.map((sl) =>
    sl.backgroundUrl ? { ...sl, backgroundUrl: resolveCachedUrl(sl.backgroundUrl) } : sl
  );

  return {
    ...live,
    activeMediaUrl: resolvedMediaUrl,
    item: live.item
      ? {
          ...live.item,
          backgroundUrl: resolvedItemBg,
          slides: resolvedSlides ?? live.item.slides,
        }
      : null,
  };
}

function emitStateSnapshot() {
  const hasPopupOpen = Boolean(
    (activePopups.projector && !activePopups.projector.closed) ||
      (activePopups.stage && !activePopups.stage.closed)
  );
  if (hasPopupOpen) {
    prefetchBackgroundDataUrl(latestSnapshot.liveState.item?.backgroundUrl);
    if (latestSnapshot.liveState.activeMediaType === 'image') {
      prefetchBackgroundDataUrl(latestSnapshot.liveState.activeMediaUrl);
    }
    const activeSlide =
      latestSnapshot.liveState.item?.slides?.[latestSnapshot.liveState.slideIndex];
    prefetchBackgroundDataUrl(activeSlide?.backgroundUrl);
  }
  const hydrated: SnapshotState = {
    ...latestSnapshot,
    liveState: hasPopupOpen ? applyResolvedAssets(latestSnapshot.liveState) : latestSnapshot.liveState,
  };
  for (const cb of stateSubscribers) {
    cb(hydrated);
  }
}

export function getOutputWindowStatusSnapshot(): OutputWindowStatusSnapshot {
  return {
    projectorOpen:
      virtualOutputActive.projector ||
      Boolean(activePopups.projector && !activePopups.projector.closed),
    stageOpen:
      virtualOutputActive.stage ||
      Boolean(activePopups.stage && !activePopups.stage.closed),
  };
}

function emitStatusSnapshot() {
  const snap = getOutputWindowStatusSnapshot();
  for (const cb of statusSubscribers) {
    cb(snap);
  }
}

export function subscribeOutputWindowStatus(
  cb: (status: OutputWindowStatusSnapshot) => void
): () => void {
  statusSubscribers.add(cb);
  cb(getOutputWindowStatusSnapshot());
  return () => {
    statusSubscribers.delete(cb);
  };
}

let cachedCustomThemesRef: AppSettings['customThemes'] | undefined = undefined;
let cachedMergedThemes: WorshipTheme[] | null = null;
let cachedDefaultThemeId: string | undefined = undefined;
let cachedResolvedDefaultTheme: WorshipTheme | undefined = undefined;

export function syncPopupOutputState(
  liveState: LiveState,
  stageState: StageState,
  settings: AppSettings,
  playlist?: PlaylistItem[]
): void {
  if (!cachedMergedThemes || cachedCustomThemesRef !== settings.customThemes) {
    cachedCustomThemesRef = settings.customThemes;
    cachedMergedThemes = mergeWithBuiltInThemes(settings.customThemes);
    cachedDefaultThemeId = undefined;
  }
  if (!cachedResolvedDefaultTheme || cachedDefaultThemeId !== settings.defaultThemeId) {
    cachedDefaultThemeId = settings.defaultThemeId;
    cachedResolvedDefaultTheme =
      getThemeById(cachedMergedThemes, settings.defaultThemeId) || cachedMergedThemes[0];
  }
  latestSnapshot = {
    liveState,
    stageState,
    playlist,
    churchName: settings.logo?.title || settings.general.churchName || 'Gereja Kristen Modern',
    logoConfig: settings.logo,
    bibleTypography: liveState.bibleTypography ?? settings.bibleTypography,
    fallbackTheme: cachedResolvedDefaultTheme,
    projectorMonitorId: settings.display.projectorMonitorId || 'display-2',
    stageMonitorId: settings.display.stageMonitorId || 'display-3',
    projectorResolution: settings.display.projectorResolution || '1920x1080',
  };
  if (stateSubscribers.size > 0) {
    emitStateSnapshot();
  }
}

function PopupOutputHost({
  kind,
  onClosePopup,
}: {
  kind: OutputWindowKind;
  onClosePopup: () => void;
}) {
  const [snap, setSnap] = useState<SnapshotState>(() => ({
    ...latestSnapshot,
    liveState: applyResolvedAssets(latestSnapshot.liveState),
  }));

  useEffect(() => {
    const handler = (next: SnapshotState) => setSnap(next);
    stateSubscribers.add(handler);
    prefetchBackgroundDataUrl(latestSnapshot.liveState.item?.backgroundUrl);
    return () => {
      stateSubscribers.delete(handler);
    };
  }, []);

  if (kind === 'stage') {
    return (
      <StageDisplayContent
        liveState={snap.liveState}
        stageState={snap.stageState}
        playlist={snap.playlist}
        standalone
        onClosePopup={onClosePopup}
      />
    );
  }

  return (
    <ProjectorOutputContent
      liveState={snap.liveState}
      churchName={snap.churchName}
      logoConfig={snap.logoConfig}
      bibleTypography={snap.bibleTypography}
      fallbackTheme={snap.fallbackTheme}
      targetMonitorId={snap.projectorMonitorId}
      designResolution={snap.projectorResolution}
      onClosePopup={onClosePopup}
    />
  );
}

function cloneDocumentStylesIntoPopup(targetDoc: Document) {
  const head = targetDoc.head;
  if (!head) return;

  try {
    targetDoc.documentElement.className = document.documentElement.className || 'dark';
  } catch {
    // Ignore documentElement class sync failure
  }

  // Base URL so relative icons/media resolve against the opener origin
  const baseEl = targetDoc.createElement('base');
  baseEl.href = `${window.location.origin}/`;
  head.appendChild(baseEl);

  // Clone all <link rel="stylesheet"> and <style> elements
  const styleNodes = document.head.querySelectorAll('link[rel="stylesheet"], style');
  styleNodes.forEach((node) => {
    if (node.tagName === 'LINK') {
      const link = targetDoc.createElement('link');
      link.rel = 'stylesheet';
      link.href = (node as HTMLLinkElement).href;
      head.appendChild(link);
    } else if (node.tagName === 'STYLE') {
      const style = targetDoc.createElement('style');
      style.textContent = node.textContent || '';
      head.appendChild(style);
    }
  });

  // Also serialize accessible CSSStyleSheet rules inline so Tailwind styles are 100% present offline/cross-context
  const inlineCssChunks: string[] = [];
  for (let i = 0; i < document.styleSheets.length; i += 1) {
    const sheet = document.styleSheets[i];
    try {
      const rules = sheet.cssRules;
      if (!rules) continue;
      for (let j = 0; j < rules.length; j += 1) {
        inlineCssChunks.push(rules[j].cssText);
      }
    } catch {
      // Cross-origin sheets (Google Fonts) already cloned via <link rel="stylesheet">
    }
  }
  if (inlineCssChunks.length > 0) {
    const inlineFallback = targetDoc.createElement('style');
    inlineFallback.setAttribute('data-cloned-sheets', 'true');
    inlineFallback.textContent = inlineCssChunks.join('\n');
    head.appendChild(inlineFallback);
  }
}

function resolveTargetBounds(
  monitorId: string,
  outputPosition?: AppSettings['display']['outputPosition'],
  screensOverride?: BrowserScreenLike[]
): { rect: CustomOutputRect; matchedScreen?: BrowserScreenLike; isExtendedWindow: boolean } {
  const scr = window.screen as Screen & { availLeft?: number; availTop?: number; isExtended?: boolean };
  const primaryLeft = scr.availLeft ?? 0;
  const primaryTop = scr.availTop ?? 0;
  const primaryW = scr.width || 1920;
  const primaryH = scr.height || 1080;

  if (monitorId === 'custom' || outputPosition?.useCustomPosition) {
    return {
      rect: {
        left: Number.isFinite(outputPosition?.left) ? Number(outputPosition!.left) : primaryLeft + primaryW,
        top: Number.isFinite(outputPosition?.top) ? Number(outputPosition!.top) : primaryTop,
        width: Math.max(320, Number(outputPosition?.width) || 1920),
        height: Math.max(240, Number(outputPosition?.height) || 1080),
      },
      isExtendedWindow: Boolean(scr.isExtended),
    };
  }

  const screens = screensOverride && screensOverride.length > 0 ? screensOverride : getCachedBrowserScreens();
  if (screens.length > 0) {
    let picked: BrowserScreenLike | undefined;
    if (monitorId === 'display-1') {
      picked = screens.find((s) => s.isPrimary) ?? screens[0];
    } else {
      const parsedIdx = monitorId.startsWith('display-')
        ? Math.max(1, Number(monitorId.slice('display-'.length)) - 1)
        : 1;
      const byIdx = screens[parsedIdx];
      // CRITICAL: Never fall back to Primary Monitor 1 when targeting HDMI Monitor 2/3!
      picked = (byIdx && !byIdx.isPrimary ? byIdx : undefined) ?? screens.find((s) => !s.isPrimary);
    }
    if (picked) {
      return {
        rect: {
          left: picked.availLeft ?? picked.left ?? 0,
          top: picked.availTop ?? picked.top ?? 0,
          width: picked.availWidth || picked.width || 1920,
          height: picked.availHeight || picked.height || 1080,
        },
        matchedScreen: picked,
        isExtendedWindow: screens.length > 1 || Boolean(scr.isExtended),
      };
    }
  }

  if (monitorId === 'display-1') {
    return {
      rect: {
        left: primaryLeft,
        top: primaryTop,
        width: primaryW,
        height: primaryH,
      },
      isExtendedWindow: Boolean(scr.isExtended),
    };
  }

  // Secondary HDMI monitor: if PC Extend is active, place at Monitor 2 right offset;
  // otherwise open as a movable 1280x720 window so it never hijacks Primary Monitor 1 fullscreen.
  const extended = Boolean(scr.isExtended);
  if (extended) {
    return {
      rect: {
        left: Number.isFinite(outputPosition?.left) ? Number(outputPosition!.left) : primaryLeft + primaryW,
        top: Number.isFinite(outputPosition?.top) ? Number(outputPosition!.top) : primaryTop,
        width: Math.max(640, Number(outputPosition?.width) || primaryW),
        height: Math.max(480, Number(outputPosition?.height) || primaryH),
      },
      isExtendedWindow: true,
    };
  }

  return {
    rect: {
      left: primaryLeft + 60,
      top: primaryTop + 48,
      width: Math.min(1280, Math.max(760, Math.round(primaryW * 0.72))),
      height: Math.min(720, Math.max(460, Math.round(primaryH * 0.72))),
    },
    isExtendedWindow: false,
  };
}

function shouldAutoFullscreen(
  fullscreenRequested: boolean,
  monitorId: string,
  matchedScreen?: BrowserScreenLike
): boolean {
  if (!fullscreenRequested || !matchedScreen) return false;
  if (monitorId === 'display-1') return true;
  return !matchedScreen.isPrimary;
}

function cleanupPopupKind(kind: OutputWindowKind) {
  virtualOutputActive[kind] = false;
  const root = activeRoots[kind];
  if (root) {
    try {
      root.unmount();
    } catch {
      // Ignore unmount race
    }
    activeRoots[kind] = null;
  }
  const win = activePopups[kind];
  activePopups[kind] = null;
  if (win && !win.closed) {
    try {
      win.close();
    } catch {
      // Ignore close errors
    }
  }
  emitStatusSnapshot();
}

let openerUnloadBound = false;
function bindOpenerUnloadCleanup() {
  if (openerUnloadBound || typeof window === 'undefined') return;
  openerUnloadBound = true;
  window.addEventListener('beforeunload', () => {
    cleanupPopupKind('projector');
    cleanupPopupKind('stage');
  });
}

export async function isOutputWindowOpen(kind: OutputWindowKind): Promise<boolean> {
  if (isTauriDesktop()) {
    const nativeOpen = await isTauriOutputWindowOpen(kind);
    return virtualOutputActive[kind] || nativeOpen;
  }
  return virtualOutputActive[kind] || Boolean(activePopups[kind] && !activePopups[kind]!.closed);
}

export async function closeOutputWindow(kind: OutputWindowKind): Promise<void> {
  virtualOutputActive[kind] = false;
  if (isTauriDesktop()) {
    await closeTauriOutputWindow(kind);
    emitStatusSnapshot();
    return;
  }
  cleanupPopupKind(kind);
}

export async function openOutputWindow(
  kind: OutputWindowKind,
  options: OpenOutputWindowOptions = {}
): Promise<{ ok: boolean; isOpen: boolean; blocked?: boolean; message: string }> {
  const defaultMonitorId =
    kind === 'stage'
      ? latestSnapshot.stageMonitorId || 'display-3'
      : latestSnapshot.projectorMonitorId || 'display-2';
  const monitorId = options.monitorId || defaultMonitorId;
  const fullscreen = options.fullscreen ?? true;
  const outputPosition = options.outputPosition;

  if (isTauriDesktop()) {
    virtualOutputActive[kind] = true;
    void syncTauriLiveState(latestSnapshot.liveState);
    if (kind === 'stage') {
      void syncTauriStageState(latestSnapshot.stageState);
      void syncTauriPlaylistState(latestSnapshot.playlist ?? []);

      const monitors = await getAvailableMonitors(false).catch(() => []);
      const hasDedicatedStageMonitor =
        monitorId === 'custom' ||
        Boolean(outputPosition?.useCustomPosition) ||
        monitors.length >= 3 ||
        (monitors.length === 2 && latestSnapshot.projectorMonitorId !== monitorId);

      if (!hasDedicatedStageMonitor) {
        const browserRes = await openStageInExternalBrowser();
        emitStatusSnapshot();
        return {
          ok: browserRes.ok,
          isOpen: browserRes.ok,
          message: browserRes.message,
        };
      }
    }

    const customRect: CustomOutputRect | null =
      monitorId === 'custom' || outputPosition?.useCustomPosition
        ? {
            left: outputPosition?.left ?? 1920,
            top: outputPosition?.top ?? 0,
            width: outputPosition?.width ?? 1920,
            height: outputPosition?.height ?? 1080,
          }
        : null;
    const ok = await openTauriOutputWindow(kind, monitorId, fullscreen, customRect);
    if (ok) {
      [250, 750, 1600, 2800].forEach((delayMs) => {
        window.setTimeout(() => {
          void syncTauriLiveState(latestSnapshot.liveState);
          if (kind === 'stage') {
            void syncTauriStageState(latestSnapshot.stageState);
            void syncTauriPlaylistState(latestSnapshot.playlist ?? []);
          }
        }, delayMs);
      });
    }
    emitStatusSnapshot();
    return {
      ok: true,
      isOpen: true,
      message:
        kind === 'projector'
          ? 'Live Output (Proyektor): ON — langsung tayang ke proyektor HDMI.'
          : 'Stage Display: ON.',
    };
  }

  bindOpenerUnloadCleanup();

  const initialBounds = resolveTargetBounds(monitorId, outputPosition);
  const hasDedicatedSecondaryScreen = Boolean(
    initialBounds.matchedScreen && !initialBounds.matchedScreen.isPrimary
  );

  if (kind === 'stage') {
    const stageTab = window.open('/?view=stage', '_blank');
    if (!stageTab) {
      virtualOutputActive.stage = false;
      emitStatusSnapshot();
      return {
        ok: false,
        isOpen: false,
        blocked: true,
        message: 'Browser memblokir pop-up Stage Display. Izinkan pop-up pada browser Anda.',
      };
    }
    virtualOutputActive.stage = true;
    activePopups.stage = stageTab;
    startPopupCloseMonitor();
    emitStatusSnapshot();
    return {
      ok: true,
      isOpen: true,
      message: 'Stage Display dibuka di tab baru.',
    };
  }

  // Never open a new browser tab or floating window over the laptop screen when no dedicated secondary
  // screen is granted; toggle the live output state directly in-place.
  if (!hasDedicatedSecondaryScreen) {
    virtualOutputActive[kind] = true;
    emitStatusSnapshot();
    emitStateSnapshot();
    return {
      ok: true,
      isOpen: true,
      message:
        kind === 'projector'
          ? 'Live Output (Proyektor): ON — aktif langsung tanpa membuka tab atau aplikasi baru.'
          : 'Stage Display: ON.',
    };
  }

  const existing = activePopups[kind];

  if (isPopupHealthy(existing)) {
    try {
      existing.moveTo(initialBounds.rect.left, initialBounds.rect.top);
      existing.resizeTo(initialBounds.rect.width, initialBounds.rect.height);
    } catch {
      // Ignore if browser clamps cross-screen move
    }
    if (shouldAutoFullscreen(fullscreen, monitorId, initialBounds.matchedScreen)) {
      const rootEl = existing.document.getElementById('output-root')?.firstElementChild as
        | (HTMLElement & { requestFullscreen?: (opts?: unknown) => Promise<void> })
        | null;
      if (rootEl && !existing.document.fullscreenElement) {
        await rootEl
          .requestFullscreen?.({ screen: initialBounds.matchedScreen })
          .catch(() => {});
      }
    }
    emitStatusSnapshot();
    return {
      ok: true,
      isOpen: true,
      message:
        kind === 'projector'
          ? 'Live Output (Proyektor): ON — tayang langsung di monitor HDMI.'
          : 'Stage Display: ON.',
    };
  }

  if (existing) {
    cleanupPopupKind(kind);
  }

  // CRITICAL: Open `about:blank` synchronously on user click!
  // Never navigate to `/?view=projector` in browser so AI Studio auth-bridge redirect NEVER triggers.
  const features = [
    'popup=yes',
    `left=${Math.round(initialBounds.rect.left)}`,
    `top=${Math.round(initialBounds.rect.top)}`,
    `width=${Math.max(640, Math.round(initialBounds.rect.width))}`,
    `height=${Math.max(480, Math.round(initialBounds.rect.height))}`,
    'menubar=no',
    'toolbar=no',
    'location=no',
    'status=no',
    'resizable=yes',
    'scrollbars=no',
  ].join(',');

  const popup = window.open('', `gendev_worshipme_${kind}`, features);
  if (!popup) {
    virtualOutputActive[kind] = false;
    emitStatusSnapshot();
    return {
      ok: false,
      isOpen: false,
      blocked: true,
      message:
        'Browser memblokir jendela Live Output. Izinkan pop-up di bilah alamat browser lalu klik Live lagi.',
    };
  }

  virtualOutputActive[kind] = true;
  activePopups[kind] = popup;

  const title = 'GENDEV WORSHIPME — Live Output (Proyektor)';

  try {
    const pDoc = popup.document;
    pDoc.documentElement.lang = 'id';
    pDoc.documentElement.className = document.documentElement.className || 'dark';
    pDoc.title = title;

    if (pDoc.head) {
      pDoc.head.innerHTML = '';
      const metaCharset = pDoc.createElement('meta');
      metaCharset.setAttribute('charset', 'utf-8');
      pDoc.head.appendChild(metaCharset);

      const metaReferrer = pDoc.createElement('meta');
      metaReferrer.name = 'referrer';
      metaReferrer.content = 'strict-origin-when-cross-origin';
      pDoc.head.appendChild(metaReferrer);
    }

    if (pDoc.body) {
      pDoc.body.innerHTML = '';
      pDoc.body.style.margin = '0';
      pDoc.body.style.padding = '0';
      pDoc.body.style.backgroundColor = '#000000';
      pDoc.body.style.overflow = 'hidden';
    }

    cloneDocumentStylesIntoPopup(pDoc);

    const mountNode = pDoc.createElement('div');
    mountNode.id = 'output-root';
    pDoc.body.appendChild(mountNode);

    const root = createRoot(mountNode);
    activeRoots[kind] = root;
    root.render(
      <PopupOutputHost kind={kind} onClosePopup={() => cleanupPopupKind(kind)} />
    );
  } catch {
    cleanupPopupKind(kind);
    return {
      ok: false,
      isOpen: false,
      message: 'Gagal membuka jendela Live Output. Coba tutup pop-up lama lalu buka ulang.',
    };
  }

  const handlePopupClosed = () => {
    virtualOutputActive[kind] = false;
    activeRoots[kind] = null;
    activePopups[kind] = null;
    emitStatusSnapshot();
  };
  popup.addEventListener('beforeunload', handlePopupClosed);
  popup.addEventListener('pagehide', handlePopupClosed);
  popup.addEventListener('unload', handlePopupClosed);
  startPopupCloseMonitor();

  emitStatusSnapshot();
  emitStateSnapshot();

  // Trigger Monitor 2 fullscreen synchronously while user activation is still live if matchedScreen is cached.
  if (shouldAutoFullscreen(fullscreen, monitorId, initialBounds.matchedScreen)) {
    const syncTargetEl = (popup.document.getElementById('output-root')?.firstElementChild ||
      popup.document.documentElement) as HTMLElement & {
      requestFullscreen?: (opts?: unknown) => Promise<void>;
    };
    if (syncTargetEl?.requestFullscreen && !popup.document.fullscreenElement) {
      void syncTargetEl
        .requestFullscreen({ screen: initialBounds.matchedScreen })
        .catch(() => {});
    }
  }

  // Attempt multi-screen Window Management placement onto external HDMI monitor
  // without ever hijacking Primary Monitor 1 into accidental fullscreen.
  const envPromise = getDisplayEnvironmentInfo().catch(() => null);
  const isTopLevelBrowser = typeof window !== 'undefined' && window.self === window.top;
  void (async () => {
    let screens = await requestBrowserScreenDetails(popup, false);
    if (screens.length === 0) {
      screens = await requestBrowserScreenDetails(window, isTopLevelBrowser);
    }
    const target = resolveTargetBounds(monitorId, outputPosition, screens);
    try {
      popup.moveTo(target.rect.left, target.rect.top);
      popup.resizeTo(target.rect.width, target.rect.height);
    } catch {
      // Ignore if browser restricts cross-screen moveTo
    }

    if (shouldAutoFullscreen(fullscreen, monitorId, target.matchedScreen)) {
      const targetEl = (popup.document.getElementById('output-root')?.firstElementChild ||
        popup.document.documentElement) as HTMLElement & {
        requestFullscreen?: (opts?: unknown) => Promise<void>;
      };
      if (targetEl?.requestFullscreen && !popup.document.fullscreenElement) {
        await targetEl
          .requestFullscreen({ screen: target.matchedScreen })
          .catch(() => {});
      }
    }
  })();

  const env = await envPromise;
  const hasConfirmedSecondary = Boolean(
    initialBounds.matchedScreen && !initialBounds.matchedScreen.isPrimary
  );

  let message = 'Live Output (Proyektor) dibuka di monitor HDMI.';

  if (kind === 'projector') {
    if (hasConfirmedSecondary) {
      message = 'Live Output (Proyektor) dikirim langsung ke Monitor 2 (HDMI).';
    } else if (env && !env.isExtended) {
      message =
        'Live Output dibuka. Hanya 1 layar terdeteksi — aktifkan PC mode Extend (Win + P → Extend) agar proyektor HDMI menjadi layar terpisah.';
    } else if (env?.permissionState !== 'granted') {
      message =
        'Live Output dibuka. Klik "Deteksi & Izinkan HDMI" untuk izin multi-monitor otomatis, atau geser jendela ke layar HDMI lalu tekan F11.';
    } else {
      message =
        'Live Output dibuka. Geser jendela ke layar HDMI lalu klik Layar Penuh HDMI (F11).';
    }
  }

  return {
    ok: true,
    isOpen: true,
    message,
  };
}

export async function toggleOutputWindow(
  kind: OutputWindowKind,
  options: OpenOutputWindowOptions = {}
): Promise<{ ok: boolean; isOpen: boolean; blocked?: boolean; message: string }> {
  const open = await isOutputWindowOpen(kind);
  if (open) {
    await closeOutputWindow(kind);
    return {
      ok: true,
      isOpen: false,
      message:
        kind === 'projector'
          ? 'Live Output (Proyektor) dimatikan.'
          : 'Stage Display ditutup.',
    };
  }
  return openOutputWindow(kind, options);
}
