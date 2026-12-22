import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppPage,
  AppSettings,
  BibleThemePreset,
  BibleTypographyConfig,
  EditorState,
  LiveState,
  LogoScreenConfig,
  PlaylistItem,
  PreviewState,
  Song,
  StageState,
  TypographyConfig,
  WorshipTheme,
  YouTubeVideoItem,
} from '@/src/types';
import { DEFAULT_TYPOGRAPHY, generateSlidesFromLyrics } from '@/src/utils/dynamicLyrics';
import {
  buildBibleThemePreviewGradient,
  DEFAULT_BIBLE_TYPOGRAPHY,
  DEFAULT_LOGO_CONFIG,
  getBibleThemeById,
  getThemeById,
  mergeWithBuiltInBibleThemes,
  mergeWithBuiltInThemes,
} from '@/src/utils/worshipThemes';
import {
  getDefaultBackgroundForScheduleKind,
  isIndependentScheduleType,
  loadDefaultScheduleTypography,
} from '@/src/utils/scheduleSlides';
import { extractYouTubeVideoId } from '@/src/utils/youtube';
import {
  buildMediaSyncKey,
  getPreviewMediaSnapshot,
  postMediaSyncMessage,
} from '@/src/utils/mediaSyncChannel';
import { api } from '@/src/services/api';
import {
  getCurrentViewMode,
  isTauriDesktop,
  requestBrowserScreenDetails,
  syncTauriLiveState,
  syncTauriPlaylistState,
  syncTauriStageState,
} from '@/src/services/platform';
import { syncPopupOutputState } from '@/src/services/outputWindowManager';
import {
  buildPushPreviewStylePatch,
  getOverrideSecondsRemaining,
  isSafeLiveGuardActive,
  LIVE_UNDO_MAX_HISTORY,
  loadPersistedSafeLiveMode,
  persistSafeLiveMode,
  pushLiveUndoSnapshot,
  SAFE_LIVE_DEFAULT_OVERRIDE_SEC,
  shouldAutoEnableSafeLiveOnFirstGoLive,
} from '@/src/utils/safeLiveGuard';
import {
  checkHandlePermission,
  createMediaEntryFromFile,
  deletePersistedFolderEntryBlob,
  deleteStoredFolderHandle,
  groupFileListByFolder,
  loadPersistedFolderCatalog,
  loadStoredFolderHandles,
  persistLocalFolderEntriesToIdb,
  pickMediaFolderNative,
  probeLocalMediaMetadata,
  relinkPlaylistMediaItems,
  savePersistedFolderCatalog,
  saveStoredFolderHandle,
  scanDirectoryHandleFiles,
  startLocalMediaBlobResponder,
  type FolderMediaSource,
  type LocalFolderMediaEntry,
} from '@/src/utils/localFolderMedia';

const SAVED_TYPOGRAPHY_KEY = 'gendev_saved_typography_v1';
const SAVED_FULL_SETTINGS_KEY = 'gendev_full_settings_v2';

export function clampFontSizePx(value: unknown, fallback = 84): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.min(300, Math.max(24, Math.round(num)));
}

export function normalizeStableTypography(typ: TypographyConfig): TypographyConfig {
  const clampedMax = clampFontSizePx(typ.maxFontSize, 84);
  const clampedMin = Math.min(
    clampedMax,
    Math.max(24, Math.round(typeof typ.minFontSize === 'number' && Number.isFinite(typ.minFontSize) ? typ.minFontSize : 36))
  );
  const clampedManual =
    typ.manualFontSize !== undefined && typ.manualFontSize !== null && typ.manualFontSize > 0
      ? clampFontSizePx(typ.manualFontSize, clampedMax)
      : null;
  const lineHeight =
    typeof typ.lineHeight === 'number' && Number.isFinite(typ.lineHeight)
      ? Math.min(1.85, Math.max(0.88, Number(typ.lineHeight.toFixed(2))))
      : typ.lineHeight;
  const safeAreaPaddingPct =
    typeof typ.safeAreaPaddingPct === 'number' && Number.isFinite(typ.safeAreaPaddingPct)
      ? Math.min(24, Math.max(1, Math.round(typ.safeAreaPaddingPct)))
      : 4;
  const maxWidthPct =
    typeof typ.maxWidthPct === 'number' && Number.isFinite(typ.maxWidthPct)
      ? Math.min(100, Math.max(50, Math.round(typ.maxWidthPct)))
      : typ.maxWidthPct;

  const mode: 'consistent' | 'fill' | 'shrink' | 'fixed' =
    typ.textScalingMode === 'consistent' ||
    typ.textScalingMode === 'fill' ||
    typ.textScalingMode === 'shrink' ||
    typ.textScalingMode === 'fixed'
      ? typ.textScalingMode
      : typ.autoFitFullScreen
      ? 'fill'
      : 'consistent';

  const autoFitMode =
    typ.autoFitMode ||
    (mode === 'fill'
      ? 'fit_screen'
      : mode === 'fixed' && typ.lockFontSize
      ? 'fixed'
      : mode === 'fixed'
      ? 'manual'
      : 'fit_stanza');

  if (mode === 'fill' || autoFitMode === 'fit_screen') {
    return {
      ...typ,
      textScalingMode: 'fill',
      autoFitMode: typ.autoFitMode || 'fit_screen',
      autoFitFullScreen: true,
      autoFitScope:
        typ.autoFitScope === 'song' || typ.autoFitScope === 'stanza' ? typ.autoFitScope : 'slide',
      minFontSize: clampedMin,
      maxFontSize: clampedMax,
      manualFontSize: null,
      lockFontSize: false,
      lineHeight,
      safeAreaPaddingPct,
      ...(maxWidthPct !== undefined ? { maxWidthPct } : {}),
    };
  }

  const defaultScope =
    mode === 'consistent'
      ? typ.autoFitScope === 'slide' || typ.autoFitScope === 'stanza'
        ? typ.autoFitScope
        : 'song'
      : typ.autoFitScope === 'song' || typ.autoFitScope === 'stanza'
      ? typ.autoFitScope
      : 'slide';

  return {
    ...typ,
    textScalingMode: mode,
    autoFitMode,
    autoFitFullScreen: false,
    autoFitScope: defaultScope,
    minFontSize: clampedMin,
    maxFontSize: clampedMax,
    manualFontSize: clampedManual ?? clampedMax,
    lockFontSize: autoFitMode === 'fixed' ? true : Boolean(typ.lockFontSize),
    lineHeight,
    safeAreaPaddingPct,
    ...(maxWidthPct !== undefined ? { maxWidthPct } : {}),
  };
}

export function loadPersistedTypography(): TypographyConfig {
  try {
    if (typeof window !== 'undefined') {
      const fullRaw = window.localStorage.getItem(SAVED_FULL_SETTINGS_KEY);
      if (fullRaw) {
        const parsed = JSON.parse(fullRaw) as Partial<AppSettings>;
        if (parsed?.typography) {
          return normalizeStableTypography({ ...DEFAULT_TYPOGRAPHY, ...parsed.typography });
        }
      }
      const raw = window.localStorage.getItem(SAVED_TYPOGRAPHY_KEY);
      if (raw) {
        return normalizeStableTypography({
          ...DEFAULT_TYPOGRAPHY,
          ...(JSON.parse(raw) as Partial<TypographyConfig>),
        });
      }
      const rawSettings = window.localStorage.getItem('gendev_settings_sync');
      if (rawSettings) {
        const parsed = JSON.parse(rawSettings) as { typography?: Partial<TypographyConfig> };
        if (parsed?.typography) {
          return normalizeStableTypography({ ...DEFAULT_TYPOGRAPHY, ...parsed.typography });
        }
      }
    }
  } catch {
    // Ignore malformed localStorage
  }
  return { ...DEFAULT_TYPOGRAPHY, maxFontSize: 84, manualFontSize: 84, lockFontSize: true };
}

export function persistTypographyLocally(typ: TypographyConfig): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(SAVED_TYPOGRAPHY_KEY, JSON.stringify(typ));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function deepMergeSettings(base: AppSettings, patch?: Partial<AppSettings> | null): AppSettings {
  if (!patch || typeof patch !== 'object') return base;
  return {
    general: { ...base.general, ...(patch.general || {}) },
    appearance: { ...base.appearance, ...(patch.appearance || {}) },
    display: {
      ...base.display,
      ...(patch.display || {}),
      outputPosition: {
        ...(base.display.outputPosition || {
          useCustomPosition: false,
          left: 1920,
          top: 0,
          width: 1920,
          height: 1080,
        }),
        ...(patch.display?.outputPosition || {}),
      },
    },
    typography: normalizeStableTypography({ ...base.typography, ...(patch.typography || {}) }),
    bibleTypography: {
      ...DEFAULT_BIBLE_TYPOGRAPHY,
      ...(base.bibleTypography || {}),
      ...(patch.bibleTypography || {}),
    },
    logo: {
      ...DEFAULT_LOGO_CONFIG,
      ...(base.logo || {}),
      ...(patch.logo || {}),
    },
    defaultThemeId: patch.defaultThemeId ?? base.defaultThemeId ?? 'theme-motion-fire-rays',
    customThemes: Array.isArray(patch.customThemes) ? patch.customThemes : base.customThemes || [],
    customBibleThemes: Array.isArray(patch.customBibleThemes)
      ? patch.customBibleThemes
      : base.customBibleThemes || [],
    songThemeMap:
      patch.songThemeMap && typeof patch.songThemeMap === 'object'
        ? { ...(base.songThemeMap || {}), ...patch.songThemeMap }
        : base.songThemeMap || {},
    bible: { ...base.bible, ...(patch.bible || {}) },
    voice: { ...base.voice, ...(patch.voice || {}) },
    media: { ...base.media, ...(patch.media || {}) },
    storage: { ...base.storage, ...(patch.storage || {}) },
    network: { ...base.network, ...(patch.network || {}) },
    shortcuts: { ...base.shortcuts, ...(patch.shortcuts || {}) },
    updates: { ...base.updates, ...(patch.updates || {}) },
  };
}

let lastPersistedSettingsRef: AppSettings | null = null;

function persistFullSettingsLocally(next: AppSettings): void {
  if (next === lastPersistedSettingsRef) return;
  try {
    if (typeof window !== 'undefined') {
      const serialized = JSON.stringify(next);
      window.localStorage.setItem(SAVED_FULL_SETTINGS_KEY, serialized);
      window.localStorage.setItem('gendev_settings_sync', serialized);
      window.localStorage.setItem(SAVED_TYPOGRAPHY_KEY, JSON.stringify(next.typography));
      lastPersistedSettingsRef = next;
    }
  } catch {
    // Ignore storage quota errors
  }
}

const INITIAL_TYPOGRAPHY = loadPersistedTypography();

const DEFAULT_SETTINGS_CLIENT: AppSettings = {
  general: {
    churchName: 'Gereja Kristen Modern',
    autoSaveEnabled: true,
    autoSaveIntervalSec: 15,
    crashRecoveryEnabled: true,
    installationProfile: 'standard',
    lowSpecMode: false,
  },
  appearance: {
    theme: 'dark',
    accentColor: 'violet',
    language: 'id',
    compactSidebar: false,
  },
  display: {
    projectorMonitorId: 'display-2',
    stageMonitorId: 'display-3',
    projectorResolution: '1920x1080',
    fullscreenOnLaunch: true,
    outputPosition: {
      useCustomPosition: false,
      left: 1920,
      top: 0,
      width: 1920,
      height: 1080,
    },
  },
  typography: INITIAL_TYPOGRAPHY,
  bibleTypography: { ...DEFAULT_BIBLE_TYPOGRAPHY },
  logo: { ...DEFAULT_LOGO_CONFIG },
  defaultThemeId: 'theme-motion-fire-rays',
  customThemes: [],
  customBibleThemes: [],
  songThemeMap: {},
  bible: {
    defaultVersionId: 'tb-id',
    showVerseNumbers: true,
    showVersionOnProjector: true,
    versesPerSlide: 1,
  },
  voice: {
    activeModelId: 'vosk-model-small-id',
    microphoneDeviceId: 'default',
    speechLanguage: 'id-ID',
    autoLoadModelOnStartup: false,
    offlineOnlyMode: true,
  },
  media: {
    fadeDurationSec: 3,
    autoFadeNearEndSec: 4,
    hardwareAcceleration: true,
    thumbnailCaching: true,
  },
  storage: {
    mediaLibraryLocation: 'data/media',
    importFolder: 'data/imports',
    cacheLocation: 'data/cache',
    aiOutputLocation: 'data/ai-outputs',
    backupLocation: 'data/backups',
  },
  network: {
    remoteServerEnabled: true,
    remotePort: 3000,
    bindLocalOnly: true,
    requirePairingCode: true,
  },
  shortcuts: {
    nextSlide: 'ArrowRight',
    prevSlide: 'ArrowLeft',
    takeLive: 'Enter',
    blackScreen: 'b',
    clearScreen: 'c',
    toggleLock: 'l',
  },
  updates: {
    channel: 'stable',
    autoCheckUpdates: false,
    currentVersion: '1.0.0',
  },
};

function loadInitialSettingsClient(): AppSettings {
  try {
    if (typeof window !== 'undefined') {
      const raw =
        window.localStorage.getItem(SAVED_FULL_SETTINGS_KEY) ||
        window.localStorage.getItem('gendev_settings_sync');
      if (raw) {
        return deepMergeSettings(DEFAULT_SETTINGS_CLIENT, JSON.parse(raw) as Partial<AppSettings>);
      }
    }
  } catch {
    // Ignore malformed localStorage
  }
  return DEFAULT_SETTINGS_CLIENT;
}

const INITIAL_SETTINGS_CLIENT = loadInitialSettingsClient();
const INITIAL_THEMES_CLIENT = mergeWithBuiltInThemes(INITIAL_SETTINGS_CLIENT.customThemes);
const INITIAL_DEFAULT_THEME =
  getThemeById(INITIAL_THEMES_CLIENT, INITIAL_SETTINGS_CLIENT.defaultThemeId) || INITIAL_THEMES_CLIENT[0];

const INITIAL_EDITOR: EditorState = {
  songId: null,
  title: 'Lagu Baru Ibadah',
  artist: 'Tim Pujian Jemaat',
  author: '',
  category: 'Pujian & Penyembahan',
  language: 'Indonesia',
  rawLyrics: `Bagaikan bahtera berlayar di samudra luas\nNamun tangan-Mu selalu menopang langkahku\nKasih setia-Mu takkan pernah beranjak\nPengharapanku hanya di dalam-Mu Yesus`,
  slides: generateSlidesFromLyrics(
    `Bagaikan bahtera berlayar di samudra luas\nNamun tangan-Mu selalu menopang langkahku\nKasih setia-Mu takkan pernah beranjak\nPengharapanku hanya di dalam-Mu Yesus`,
    INITIAL_SETTINGS_CLIENT.typography.displayMode,
    INITIAL_SETTINGS_CLIENT.typography.longTextPolicy,
    INITIAL_DEFAULT_THEME?.backgroundType === 'image' || INITIAL_DEFAULT_THEME?.backgroundType === 'video'
      ? INITIAL_DEFAULT_THEME.backgroundUrl
      : undefined,
    INITIAL_DEFAULT_THEME?.backgroundType === 'video'
      ? 'video'
      : INITIAL_DEFAULT_THEME?.backgroundType === 'color'
      ? 'color'
      : 'image'
  ),
  selectedSlideIndex: 0,
  typography: { ...INITIAL_SETTINGS_CLIENT.typography },
  backgroundUrl:
    INITIAL_DEFAULT_THEME?.backgroundUrl || '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
  backgroundType:
    INITIAL_DEFAULT_THEME?.backgroundType === 'video'
      ? 'video'
      : INITIAL_DEFAULT_THEME?.backgroundType === 'color'
      ? 'color'
      : 'image',
  operatorNotes: 'Fokus ke lirik Single Line besar agar terbaca dari balkon belakang.',
  isDirty: false,
  lastSavedAt: null,
};

interface ApplyThemeItemOptions {
  inheritGlobalTypography?: boolean;
  overrideDisplayMode?: TypographyConfig['displayMode'];
  overrideLongTextPolicy?: TypographyConfig['longTextPolicy'];
}

interface WorshipContextValue {
  activePage: AppPage;
  setActivePage: (page: AppPage) => void;
  editorState: EditorState;
  setEditorState: React.Dispatch<React.SetStateAction<EditorState>>;
  loadSongIntoEditor: (song: Song) => void;
  previewState: PreviewState;
  setPreviewState: React.Dispatch<React.SetStateAction<PreviewState>>;
  sendEditorToPreview: () => void;
  sendPlaylistItemToPreview: (item: PlaylistItem, slideIndex?: number) => void;
  nextPreviewSlide: () => void;
  prevPreviewSlide: () => void;
  focusedDeck: 'preview' | 'live';
  setFocusedDeck: React.Dispatch<React.SetStateAction<'preview' | 'live'>>;
  liveState: LiveState;
  takePreviewToLive: () => Promise<void>;
  sendItemDirectlyToLive: (item: PlaylistItem, slideIndex?: number) => Promise<void>;
  nextScheduleItemToLive: () => Promise<void>;
  prevScheduleItemToLive: () => Promise<void>;
  updateLive: (
    patch: Partial<LiveState>,
    options?: { skipHistory?: boolean; isSlideStep?: boolean }
  ) => Promise<void>;
  nextLiveSlide: () => Promise<void>;
  prevLiveSlide: () => Promise<void>;
  safeLiveMode: boolean;
  safeLiveGuardActive: boolean;
  safeLiveOverrideSecondsLeft: number;
  hasPendingSafeLiveChanges: boolean;
  pendingSafeLiveSummary: string | null;
  canUndoLive: boolean;
  liveUndoCount: number;
  setSafeLiveMode: (enabled: boolean) => void;
  activateSafeLiveOverride: (durationSec?: number) => void;
  cancelSafeLiveOverride: () => void;
  markSafeLivePendingChange: (summary: string) => void;
  pushPreviewStyleToLive: () => Promise<void>;
  undoLive: () => Promise<void>;
  stageState: StageState;
  updateStage: (patch: Partial<StageState>) => Promise<void>;
  playlist: PlaylistItem[];
  setPlaylistAndSync: (items: PlaylistItem[]) => Promise<void>;
  addToPlaylist: (item: PlaylistItem) => Promise<void>;
  settings: AppSettings;
  updateSettings: (next: AppSettings, options?: { silent?: boolean }) => Promise<void>;
  updateGlobalTypography: (
    patch: Partial<TypographyConfig>,
    options?: { syncLive?: boolean; syncDefaultTheme?: boolean }
  ) => Promise<void>;
  hasTemporaryTypographyOverride: boolean;
  updateTemporaryTypography: (
    patch: Partial<TypographyConfig>,
    options?: { syncLive?: boolean }
  ) => void;
  resetTemporaryTypography: (options?: { syncLive?: boolean }) => void;
  clearTemporaryTypographyFlag: () => void;
  themes: WorshipTheme[];
  defaultTheme: WorshipTheme;
  resolveThemeForSong: (songId?: string) => WorshipTheme;
  saveTheme: (theme: WorshipTheme, setAsDefaultAll?: boolean) => Promise<void>;
  saveImportedThemes: (importedThemes: WorshipTheme[]) => Promise<void>;
  deleteTheme: (themeId: string) => Promise<void>;
  resetBuiltInTheme: (themeId: string) => Promise<void>;
  applyThemeToAllSongs: (themeId: string) => Promise<void>;
  applyThemeToSong: (songId: string, themeId: string | null) => Promise<void>;
  applyThemeToPlaylistItems: (itemIds: string[], themeId: string) => Promise<void>;
  resetPlaylistItemThemeToDefault: (itemId: string) => Promise<void>;
  resetPlaylistItemsThemeToDefault: (itemIds: string[]) => Promise<void>;
  applyThemeToPlaylistItem: (
    it: PlaylistItem,
    theme: WorshipTheme,
    options?: ApplyThemeItemOptions
  ) => PlaylistItem;
  buildSongPlaylistItem: (song: Song, options?: { idPrefix?: string }) => PlaylistItem;
  updateLogoConfig: (patch: Partial<LogoScreenConfig>) => Promise<void>;
  updateBibleTypography: (patch: Partial<BibleTypographyConfig>) => Promise<void>;
  bibleThemes: BibleThemePreset[];
  saveBibleTheme: (theme: BibleThemePreset, applyNow?: boolean) => Promise<void>;
  deleteBibleTheme: (themeId: string) => Promise<void>;
  resetBuiltInBibleTheme: (themeId: string) => Promise<void>;
  requestedSettingsSection: string | null;
  openSettingsSection: (section: string) => void;
  clearRequestedSettingsSection: () => void;
  autoSaveEnabled: boolean;
  setAutoSaveEnabled: (enabled: boolean) => Promise<void>;
  saveAllState: (silent?: boolean) => Promise<void>;
  refreshAllState: () => Promise<void>;
  lastSavedAt: string | null;
  refreshNonce: number;
  wsConnected: boolean;
  toastMessage: string | null;
  notify: (msg: string) => void;
  fadeOutLiveAudio: (durationSec?: number) => void;
  fadeInLiveAudio: (durationSec?: number, targetVol?: number) => void;
  folderSources: FolderMediaSource[];
  folderMediaEntries: LocalFolderMediaEntry[];
  selectMediaFolder: () => Promise<'ok' | 'unsupported' | 'cancelled' | 'error'>;
  importFolderFileList: (files: FileList | File[]) => Promise<LocalFolderMediaEntry[]>;
  grantFolderPermission: (folderId: string) => Promise<void>;
  refreshFolderSources: () => Promise<void>;
  removeFolderSource: (folderId: string) => Promise<void>;
  removeFolderMediaEntry: (entryId: string) => Promise<void>;
  youtubeQueue: YouTubeVideoItem[];
  addToYouTubeQueue: (video: YouTubeVideoItem) => void;
  removeFromYouTubeQueue: (videoId: string) => void;
}

const WorshipContext = createContext<WorshipContextValue | null>(null);

// Isolated lightweight toast store so notify() never re-renders the whole application tree
let currentToastMsg: string | null = null;
let currentToastTimer: number | null = null;
const toastListeners = new Set<() => void>();

function emitToastMessage(msg: string | null) {
  currentToastMsg = msg;
  toastListeners.forEach((fn) => fn());
  if (typeof window !== 'undefined') {
    if (currentToastTimer) {
      window.clearTimeout(currentToastTimer);
      currentToastTimer = null;
    }
    if (msg) {
      currentToastTimer = window.setTimeout(() => {
        currentToastMsg = null;
        currentToastTimer = null;
        toastListeners.forEach((fn) => fn());
      }, 3600);
    }
  }
}

function subscribeToastStore(listener: () => void): () => void {
  toastListeners.add(listener);
  return () => {
    toastListeners.delete(listener);
  };
}

function getToastSnapshot(): string | null {
  return currentToastMsg;
}

export function useToastMessage(): string | null {
  return React.useSyncExternalStore(subscribeToastStore, getToastSnapshot, getToastSnapshot);
}

export function WorshipProvider({ children }: { children: React.ReactNode }) {
  const [activePage, setActivePage] = useState<AppPage>('easyworship');
  const [requestedSettingsSection, setRequestedSettingsSection] = useState<string | null>(null);
  const [focusedDeck, setFocusedDeck] = useState<'preview' | 'live'>('preview');
  const [editorState, setEditorState] = useState<EditorState>(INITIAL_EDITOR);
  const [previewState, setPreviewState] = useState<PreviewState>({
    item: {
      id: 'preview-init',
      type: 'song',
      title: INITIAL_EDITOR.title,
      subtitle: INITIAL_EDITOR.artist,
      rawLyrics: INITIAL_EDITOR.rawLyrics,
      slides: INITIAL_EDITOR.slides,
      themeId: INITIAL_DEFAULT_THEME?.id,
      backgroundType: INITIAL_DEFAULT_THEME?.backgroundType || INITIAL_EDITOR.backgroundType,
      backgroundUrl:
        INITIAL_DEFAULT_THEME?.backgroundType === 'image' || INITIAL_DEFAULT_THEME?.backgroundType === 'video'
          ? INITIAL_DEFAULT_THEME.backgroundUrl
          : undefined,
      motionPreset:
        INITIAL_DEFAULT_THEME?.backgroundType === 'motion'
          ? INITIAL_DEFAULT_THEME.motionPreset || 'fire_rays'
          : undefined,
      backgroundColor:
        INITIAL_DEFAULT_THEME?.backgroundType === 'color'
          ? INITIAL_DEFAULT_THEME.backgroundColor || '#090D1F'
          : undefined,
      operatorNotes: INITIAL_EDITOR.operatorNotes,
    },
    slideIndex: 0,
    progressiveStep: 0,
    typography: { ...INITIAL_TYPOGRAPHY },
  });
  const previewStateRef = useRef<PreviewState>(previewState);
  previewStateRef.current = previewState;
  const [hasTemporaryTypographyOverride, setHasTemporaryTypographyOverride] = useState(false);
  const hasTemporaryTypographyOverrideRef = useRef(false);
  hasTemporaryTypographyOverrideRef.current = hasTemporaryTypographyOverride;

  const [liveState, setLiveState] = useState<LiveState>({
    item: null,
    slideIndex: 0,
    progressiveStep: 0,
    typography: { ...INITIAL_TYPOGRAPHY },
    isBlackScreen: false,
    isClearScreen: false,
    isLogoScreen: false,
    isLiveLocked: false,
    isEmergencyScreen: false,
    emergencyMessage: 'Selamat Datang — Ibadah Segera Dimulai',
    alertMessage: '',
    alertVisible: false,
    activeMediaUrl: null,
    activeMediaType: null,
    activeMediaTitle: null,
    youtubeVideoId: null,
    activeMediaSeekSec: null,
    activeMediaSeekNonce: 0,
    activeMediaRate: 1,
    activeMediaLoop: false,
    mediaIsPlaying: false,
    mediaVolume: 1,
    updatedAt: new Date().toISOString(),
  });

  const [stageState, setStageState] = useState<StageState>({
    countdownSeconds: 300,
    countdownRunning: false,
    countdownLabel: 'Ibadah Segera Dimulai',
    serviceTimerSeconds: 0,
    serviceTimerRunning: false,
    stageMessage: '',
    showClock: true,
    showNextSlide: true,
    showNotes: true,
  });

  const [playlist, setPlaylist] = useState<PlaylistItem[]>([]);
  const playlistRef = useRef<PlaylistItem[]>(playlist);
  playlistRef.current = playlist;
  const liveRequestSeqRef = useRef(0);
  const [settings, setSettings] = useState<AppSettings>(INITIAL_SETTINGS_CLIENT);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState<number>(0);
  const [wsConnected, setWsConnected] = useState(false);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const folderHandlesRef = useRef<Map<string, unknown>>(new Map());
  const initialFolderCatalogRef = useRef<ReturnType<typeof loadPersistedFolderCatalog> | null>(null);
  if (initialFolderCatalogRef.current === null) {
    initialFolderCatalogRef.current = loadPersistedFolderCatalog();
  }
  const [folderSources, setFolderSources] = useState<FolderMediaSource[]>(
    () => initialFolderCatalogRef.current?.sources ?? []
  );
  const [folderMediaEntries, setFolderMediaEntries] = useState<LocalFolderMediaEntry[]>(
    () => (initialFolderCatalogRef.current?.entries as LocalFolderMediaEntry[]) ?? []
  );
  const [youtubeQueue, setYoutubeQueue] = useState<YouTubeVideoItem[]>(() => {
    try {
      const raw = window.localStorage.getItem('gendev_youtube_karaoke_queue_v1');
      return raw ? (JSON.parse(raw) as YouTubeVideoItem[]) : [];
    } catch {
      return [];
    }
  });

  const [safeLiveMode, setSafeLiveModeState] = useState<boolean>(() => loadPersistedSafeLiveMode());
  const safeLiveModeRef = useRef<boolean>(safeLiveMode);
  safeLiveModeRef.current = safeLiveMode;
  const hasAutoEnabledSafeLiveRef = useRef<boolean>(false);
  const [safeLiveOverrideUntil, setSafeLiveOverrideUntil] = useState<number | null>(null);
  const [safeLiveOverrideSecondsLeft, setSafeLiveOverrideSecondsLeft] = useState<number>(0);
  const [hasPendingSafeLiveChanges, setHasPendingSafeLiveChanges] = useState<boolean>(false);
  const [pendingSafeLiveSummary, setPendingSafeLiveSummary] = useState<string | null>(null);
  const [liveUndoStack, setLiveUndoStack] = useState<LiveState[]>([]);
  const liveUndoStackRef = useRef<LiveState[]>([]);
  const lastSafeNoticeAtRef = useRef<number>(0);

  const safeLiveGuardActive = isSafeLiveGuardActive(safeLiveMode, safeLiveOverrideUntil);
  const safeLiveGuardActiveRef = useRef<boolean>(safeLiveGuardActive);
  safeLiveGuardActiveRef.current = safeLiveGuardActive;

  const notify = useCallback((msg: string) => {
    emitToastMessage(msg);
  }, []);

  const notifySafeLiveHeld = useCallback(
    (msg: string) => {
      const now = Date.now();
      if (now - lastSafeNoticeAtRef.current < 3200) return;
      lastSafeNoticeAtRef.current = now;
      notify(msg);
    },
    [notify]
  );

  const markSafeLivePendingChange = useCallback((summary: string) => {
    setHasPendingSafeLiveChanges(true);
    setPendingSafeLiveSummary(summary);
  }, []);

  useEffect(() => {
    if (safeLiveOverrideUntil === null) {
      setSafeLiveOverrideSecondsLeft(0);
      return;
    }
    const tick = () => {
      const rem = getOverrideSecondsRemaining(safeLiveOverrideUntil);
      setSafeLiveOverrideSecondsLeft(rem);
      if (rem <= 0) {
        setSafeLiveOverrideUntil(null);
        safeLiveGuardActiveRef.current = safeLiveMode;
        if (safeLiveMode) {
          notify('Waktu Edit Darurat habis — Mode Aman Ibadah kembali aktif otomatis.');
        }
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [notify, safeLiveMode, safeLiveOverrideUntil]);

  const hydrateEntryMetadataAsync = useCallback((entries: LocalFolderMediaEntry[]) => {
    const queue = entries.slice(0, 80);
    if (queue.length === 0) return;
    void (async () => {
      const batch = new Map<string, { durationSec: number; thumbnailUrl?: string }>();
      const flushBatch = () => {
        if (batch.size === 0) return;
        const snapshot = new Map(batch);
        batch.clear();
        setFolderMediaEntries((prev) =>
          prev.map((p) => {
            const meta = snapshot.get(p.id);
            return meta
              ? {
                  ...p,
                  durationSec: meta.durationSec || p.durationSec,
                  thumbnailUrl: meta.thumbnailUrl || p.thumbnailUrl,
                }
              : p;
          })
        );
      };

      for (let i = 0; i < queue.length; i++) {
        const item = queue[i];
        if (item.mediaType === 'image') continue;
        const meta = await probeLocalMediaMetadata(
          item.url,
          item.mediaType === 'audio' ? 'audio' : 'video'
        );
        if (meta.durationSec > 0 || meta.thumbnailUrl) {
          batch.set(item.id, meta);
          if (batch.size >= 10) {
            flushBatch();
          }
        }
      }
      flushBatch();
    })();
  }, []);

  // Persist folder sources & media catalog continuously so media NEVER disappears on app restart
  useEffect(() => {
    const viewMode = getCurrentViewMode();
    if (viewMode === 'projector' || viewMode === 'stage' || viewMode === 'remote') return;
    savePersistedFolderCatalog(folderSources, folderMediaEntries);
  }, [folderMediaEntries, folderSources]);

  // Restore saved folder handles from IndexedDB & start cross-window local video Blob relay
  useEffect(() => {
    const viewMode = getCurrentViewMode();
    if (viewMode === 'projector' || viewMode === 'stage' || viewMode === 'remote') return;
    let active = true;
    const stopBlobResponder = startLocalMediaBlobResponder();
    void (async () => {
      const persisted = loadPersistedFolderCatalog();
      const persistedEntriesByFolder = new Map<string, LocalFolderMediaEntry[]>();
      for (const entry of persisted.entries as LocalFolderMediaEntry[]) {
        const key = entry.folderId || entry.folderLabel;
        const list = persistedEntriesByFolder.get(key) ?? [];
        list.push(entry);
        persistedEntriesByFolder.set(key, list);
      }

      const records = await loadStoredFolderHandles();
      if (!active || records.length === 0) return;
      const mergedSources = new Map<string, FolderMediaSource>();
      for (const src of persisted.sources) {
        mergedSources.set(src.id, src);
      }
      const freshlyScannedEntries: LocalFolderMediaEntry[] = [];
      const scannedFolderIds = new Set<string>();

      for (const rec of records) {
        folderHandlesRef.current.set(rec.id, rec.handle);
        const perm = await checkHandlePermission(rec.handle, false);
        if (perm === 'granted') {
          try {
            const scanned = await scanDirectoryHandleFiles(rec.handle, rec.name);
            const entries = scanned.map((s) =>
              createMediaEntryFromFile(s.file, rec.id, rec.name, s.subfolder)
            );
            scannedFolderIds.add(rec.id);
            freshlyScannedEntries.push(...entries);
            void persistLocalFolderEntriesToIdb(entries);
            mergedSources.set(rec.id, {
              id: rec.id,
              name: rec.name,
              count: entries.length,
              addedAt: rec.addedAt,
              permissionState: 'granted',
            });
          } catch {
            const existingCount = persistedEntriesByFolder.get(rec.id)?.length ?? 0;
            mergedSources.set(rec.id, {
              id: rec.id,
              name: rec.name,
              count: existingCount,
              addedAt: rec.addedAt,
              permissionState: existingCount > 0 ? 'granted' : 'prompt',
            });
          }
        } else {
          const existingCount = persistedEntriesByFolder.get(rec.id)?.length ?? 0;
          mergedSources.set(rec.id, {
            id: rec.id,
            name: rec.name,
            count: existingCount,
            addedAt: rec.addedAt,
            permissionState: existingCount > 0 ? 'granted' : 'prompt',
          });
        }
      }

      if (!active) return;
      const nextSources = Array.from(mergedSources.values());
      if (nextSources.length > 0) setFolderSources(nextSources);
      if (freshlyScannedEntries.length > 0) {
        setFolderMediaEntries((prev) => {
          const preserved = prev.filter((e) => !scannedFolderIds.has(e.folderId));
          const byId = new Map<string, LocalFolderMediaEntry>();
          for (const e of preserved) byId.set(e.id, e);
          for (const e of freshlyScannedEntries) {
            const prior = byId.get(e.id);
            byId.set(e.id, {
              ...e,
              durationSec: e.durationSec || prior?.durationSec || 0,
              thumbnailUrl: e.thumbnailUrl || prior?.thumbnailUrl || '',
            });
          }
          return Array.from(byId.values());
        });
        hydrateEntryMetadataAsync(freshlyScannedEntries);
      }
    })();
    return () => {
      active = false;
      stopBlobResponder();
    };
  }, [hydrateEntryMetadataAsync]);

  useEffect(() => {
    try {
      window.localStorage.setItem('gendev_youtube_karaoke_queue_v1', JSON.stringify(youtubeQueue));
    } catch {
      // Ignore quota errors
    }
  }, [youtubeQueue]);

  // Keep zero-redirect browser HDMI popups & embedded Tauri HTTP Stage server synced independently
  useEffect(() => {
    syncPopupOutputState(liveState, stageState, settings, playlist);
  }, [liveState, stageState, settings, playlist]);

  useEffect(() => {
    if (isTauriDesktop() && getCurrentViewMode() === 'operator') {
      void syncTauriLiveState(liveState);
    }
  }, [liveState]);

  useEffect(() => {
    if (isTauriDesktop() && getCurrentViewMode() === 'operator') {
      void syncTauriStageState(stageState);
    }
  }, [stageState]);

  useEffect(() => {
    if (isTauriDesktop() && getCurrentViewMode() === 'operator') {
      void syncTauriPlaylistState(playlist);
    }
  }, [playlist]);

  // Tick stage countdown & service timer in Tauri desktop mode (where Node realtime hub is not running)
  useEffect(() => {
    if (!isTauriDesktop() || getCurrentViewMode() !== 'operator') return;
    if (!stageState.countdownRunning && !stageState.serviceTimerRunning) return;
    const timer = window.setInterval(() => {
      setStageState((prev) => {
        let changed = false;
        const next = { ...prev };
        if (prev.countdownRunning && prev.countdownSeconds > 0) {
          next.countdownSeconds = prev.countdownSeconds - 1;
          if (next.countdownSeconds === 0) next.countdownRunning = false;
          changed = true;
        }
        if (prev.serviceTimerRunning) {
          next.serviceTimerSeconds = prev.serviceTimerSeconds + 1;
          changed = true;
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [stageState.countdownRunning, stageState.serviceTimerRunning]);

  // Apply theme & low-spec mode classes to document root
  useEffect(() => {
    const html = document.documentElement;
    if (settings.appearance.theme === 'dark') {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
  }, [settings.appearance.theme]);

  useEffect(() => {
    document.documentElement.classList.toggle('gw-low-spec', Boolean(settings.general?.lowSpecMode));
  }, [settings.general?.lowSpecMode]);

  // Initial fetch + WebSocket + BroadcastChannel synchronization
  useEffect(() => {
    if (getCurrentViewMode() === 'operator') {
      void requestBrowserScreenDetails(window, false);
    }
    const hasLocalTypography =
      typeof window !== 'undefined' && Boolean(window.localStorage.getItem(SAVED_TYPOGRAPHY_KEY));

    const hydrateItemWithThemeIfUnbound = (
      it: PlaylistItem,
      targetSettings: AppSettings,
      themesList: WorshipTheme[]
    ): PlaylistItem => {
      if (it.type !== 'song') return it;
      const mappedId = it.sourceId ? targetSettings.songThemeMap?.[it.sourceId] : undefined;
      const effectiveTheme = getThemeById(themesList, mappedId || targetSettings.defaultThemeId) || themesList[0];
      const activeTyp = targetSettings.typography;
      const isSeededUnthemed = !it.themeId;

      if (isSeededUnthemed && effectiveTheme) {
        const bgType = effectiveTheme.backgroundType;
        const bgUrl = bgType === 'image' || bgType === 'video' ? effectiveTheme.backgroundUrl : undefined;
        const motion = bgType === 'motion' ? effectiveTheme.motionPreset || 'fire_rays' : undefined;
        const motionConfig = bgType === 'motion' ? effectiveTheme.motionConfig : undefined;
        const customPalette = bgType === 'motion' ? effectiveTheme.customMotionPalette : undefined;
        const bgColor = bgType === 'color' ? effectiveTheme.backgroundColor || '#090D1F' : undefined;
        const slides = it.rawLyrics?.trim()
          ? generateSlidesFromLyrics(it.rawLyrics, activeTyp.displayMode, activeTyp.longTextPolicy).map((sl) => ({
              ...sl,
              backgroundType: bgType,
              backgroundUrl: bgUrl,
              motionPreset: motion,
              motionConfig,
              customMotionPalette: customPalette,
              backgroundColor: bgColor,
            }))
          : it.slides;
        return {
          ...it,
          themeId: effectiveTheme.id,
          backgroundType: bgType,
          backgroundUrl: bgUrl,
          motionPreset: motion,
          motionConfig,
          customMotionPalette: customPalette,
          backgroundColor: bgColor,
          customTypography: mappedId ? effectiveTheme.typography : undefined,
          slides,
        };
      }

      if (!it.rawLyrics?.trim()) return it;
      const songTyp = it.customTypography ? { ...activeTyp, ...it.customTypography } : activeTyp;
      return {
        ...it,
        slides: generateSlidesFromLyrics(it.rawLyrics, songTyp.displayMode, songTyp.longTextPolicy).map((sl) => ({
          ...sl,
          backgroundType: it.backgroundType,
          backgroundUrl: it.backgroundUrl,
          motionPreset: it.motionPreset,
          motionConfig: it.motionConfig,
          customMotionPalette: it.customMotionPalette,
          backgroundColor: it.backgroundColor,
        })),
      };
    };

    api.getPresentationState().then((data) => {
      const initSettings = loadInitialSettingsClient();
      const initThemes = mergeWithBuiltInThemes(initSettings.customThemes);
      const activeTyp = loadPersistedTypography();
      if (data && data.liveState && typeof data.liveState === 'object') {
        const hydratedLiveItem = data.liveState.item
          ? hydrateItemWithThemeIfUnbound(data.liveState.item, initSettings, initThemes)
          : null;
        setLiveState((prev) => ({
          ...prev,
          ...data.liveState,
          item: hydratedLiveItem,
          typography: hydratedLiveItem?.customTypography
            ? normalizeStableTypography({ ...activeTyp, ...hydratedLiveItem.customTypography })
            : hasLocalTypography
            ? activeTyp
            : normalizeStableTypography({ ...DEFAULT_TYPOGRAPHY, ...(data.liveState.typography || {}) }),
        }));
      }
      if (data && data.stageState && typeof data.stageState === 'object') {
        setStageState((prev) => ({ ...prev, ...data.stageState }));
      }
      if (data && Array.isArray(data.playlist)) {
        const reflowedPlaylist = data.playlist.map((it) =>
          hydrateItemWithThemeIfUnbound(it, initSettings, initThemes)
        );
        setPlaylist(reflowedPlaylist);
        if (reflowedPlaylist.length > 0) {
          const firstItem = reflowedPlaylist[0];
          setPreviewState((prev) => ({
            ...prev,
            item: firstItem,
            slideIndex: 0,
            typography: firstItem.customTypography
              ? normalizeStableTypography({ ...activeTyp, ...firstItem.customTypography })
              : activeTyp,
          }));
        }
      }
    }).catch(() => {});

    api.getSettings().then((s) => {
      if (s && typeof s === 'object' && s.appearance && s.general) {
        const hasFullLocal =
          typeof window !== 'undefined' && Boolean(window.localStorage.getItem(SAVED_FULL_SETTINGS_KEY));
        const localSaved = loadInitialSettingsClient();
        // If local full settings already exist, preserve user's local persisted themes/logo/bibleTypography/typography while filling missing keys from backend
        const mergedSettings: AppSettings = hasFullLocal
          ? deepMergeSettings(deepMergeSettings(DEFAULT_SETTINGS_CLIENT, s), localSaved)
          : deepMergeSettings(DEFAULT_SETTINGS_CLIENT, s);

        if (hasLocalTypography && !hasFullLocal) {
          mergedSettings.typography = loadPersistedTypography();
        }
        if (isTauriDesktop()) {
          void api
            .getStorageStatus()
            .then((st) => {
              if (!st?.defaults) return;
              const isLegacyRelative =
                !mergedSettings.storage.mediaLibraryLocation ||
                mergedSettings.storage.mediaLibraryLocation === 'data/media' ||
                mergedSettings.storage.mediaLibraryLocation === './data/media';
              if (isLegacyRelative) {
                const upgraded: AppSettings = {
                  ...mergedSettings,
                  storage: {
                    ...mergedSettings.storage,
                    mediaLibraryLocation: st.defaults.mediaLibraryLocation,
                    importFolder: st.defaults.importFolder,
                    cacheLocation: st.defaults.cacheLocation,
                    aiOutputLocation: st.defaults.aiOutputLocation,
                    backupLocation: st.defaults.backupLocation,
                  },
                };
                persistFullSettingsLocally(upgraded);
                setSettings(upgraded);
                void api.saveSettings(upgraded).catch(() => {});
              }
            })
            .catch(() => {});
        }
        persistFullSettingsLocally(mergedSettings);
        setSettings(mergedSettings);
        const resolvedThemes = mergeWithBuiltInThemes(mergedSettings.customThemes);
        setPlaylist((prevPl) =>
          prevPl.map((it) => hydrateItemWithThemeIfUnbound(it, mergedSettings, resolvedThemes))
        );
        setPreviewState((prev) => {
          const nextItem = prev.item
            ? hydrateItemWithThemeIfUnbound(prev.item, mergedSettings, resolvedThemes)
            : null;
          return {
            ...prev,
            typography: nextItem?.customTypography
              ? normalizeStableTypography({ ...mergedSettings.typography, ...nextItem.customTypography })
              : mergedSettings.typography,
            item: nextItem,
          };
        });
        setLiveState((prev) => {
          const nextItem = prev.item
            ? hydrateItemWithThemeIfUnbound(prev.item, mergedSettings, resolvedThemes)
            : null;
          return {
            ...prev,
            item: nextItem,
            typography: nextItem?.customTypography
              ? normalizeStableTypography({ ...mergedSettings.typography, ...nextItem.customTypography })
              : mergedSettings.typography,
          };
        });
      }
    }).catch(() => {});

    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel('gendev_worshipme_sync');
      channelRef.current = bc;
      bc.onmessage = (ev) => {
        if (ev.data?.type === 'live:update' && ev.data.payload) setLiveState(ev.data.payload);
        if (ev.data?.type === 'stage:update' && ev.data.payload) setStageState(ev.data.payload);
        if (ev.data?.type === 'playlist:update' && Array.isArray(ev.data.payload)) setPlaylist(ev.data.payload);
        if (ev.data?.type === 'settings:update' && ev.data.payload) setSettings(ev.data.payload);
      };
    }

    const onStorageSync = (ev: StorageEvent) => {
      if (ev.key === 'gendev_live_sync' && ev.newValue) {
        try {
          setLiveState(JSON.parse(ev.newValue));
        } catch {
          // Ignore malformed storage sync
        }
      } else if (ev.key === 'gendev_stage_sync' && ev.newValue) {
        try {
          setStageState(JSON.parse(ev.newValue));
        } catch {
          // Ignore malformed storage sync
        }
      } else if (ev.key === 'gendev_settings_sync' && ev.newValue) {
        try {
          setSettings(JSON.parse(ev.newValue));
        } catch {
          // Ignore malformed storage sync
        }
      }
    };
    window.addEventListener('storage', onStorageSync);

    const onTauriLiveSync = (ev: Event) => {
      const detail = (ev as CustomEvent<LiveState>).detail;
      if (detail && typeof detail === 'object') {
        setLiveState((prev) => ({ ...prev, ...detail }));
      }
    };
    const onTauriStageSync = (ev: Event) => {
      const detail = (ev as CustomEvent<StageState>).detail;
      if (detail && typeof detail === 'object') {
        setStageState((prev) => ({ ...prev, ...detail }));
      }
    };
    window.addEventListener('worshipme:live-sync', onTauriLiveSync);
    window.addEventListener('worshipme:stage-sync', onTauriStageSync);

    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let fallbackPollTimer: number | null = null;
    let stopped = false;

    const currentView = getCurrentViewMode();
    const isStandaloneDisplay = currentView === 'projector' || currentView === 'stage';
    const isTauriStandaloneOrigin =
      window.location.protocol === 'tauri:' ||
      window.location.protocol === 'file:' ||
      window.location.hostname === 'tauri.localhost' ||
      window.location.hostname.endsWith('.tauri.localhost');

    const connectWs = () => {
      if (stopped || isTauriStandaloneOrigin) return;
      try {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        ws = new WebSocket(`${proto}//${window.location.host}/ws`);
        ws.onopen = () => setWsConnected(true);
        ws.onclose = () => {
          setWsConnected(false);
          if (!stopped) {
            reconnectTimer = window.setTimeout(connectWs, 2500);
          }
        };
        ws.onmessage = (msg) => {
          try {
            const data = JSON.parse(msg.data);
            if (data.event === 'state:init' && data.payload) {
              if (data.payload.liveState) {
                setLiveState((prev) => {
                  const incoming = data.payload.liveState as LiveState;
                  const merged: LiveState = {
                    ...incoming,
                    bibleTypography:
                      incoming.bibleTypography ??
                      (safeLiveGuardActiveRef.current ? prev.bibleTypography : undefined) ??
                      prev.bibleTypography,
                  };
                  liveStateRef.current = merged;
                  return merged;
                });
              }
              if (data.payload.stageState) setStageState(data.payload.stageState);
              if (Array.isArray(data.payload.playlist)) {
                playlistRef.current = data.payload.playlist;
                setPlaylist(data.payload.playlist);
              }
            } else if (data.event === 'live:update' && data.payload) {
              setLiveState((prev) => {
                const incoming = data.payload as LiveState;
                const merged: LiveState = {
                  ...incoming,
                  bibleTypography:
                    incoming.bibleTypography ??
                    (safeLiveGuardActiveRef.current ? prev.bibleTypography : undefined) ??
                    prev.bibleTypography,
                };
                liveStateRef.current = merged;
                return merged;
              });
            } else if (data.event === 'stage:update' && data.payload) {
              setStageState(data.payload);
            } else if (data.event === 'playlist:update' && Array.isArray(data.payload)) {
              playlistRef.current = data.payload;
              setPlaylist(data.payload);
            }
          } catch {
            // Ignore malformed WS packet
          }
        };
      } catch {
        setWsConnected(false);
      }
    };
    connectWs();

    if (isStandaloneDisplay) {
      const pollIntervalMs = isTauriStandaloneOrigin ? 500 : 1200;
      let lastLiveStamp = '';
      let lastStageJson = '';
      let pollInFlight = false;
      fallbackPollTimer = window.setInterval(() => {
        if (pollInFlight) return;
        if (!ws || ws.readyState !== WebSocket.OPEN) {
          pollInFlight = true;
          api
            .getPresentationState()
            .then((data) => {
              if (data?.liveState) {
                const nextStamp = `${data.liveState.updatedAt || ''}|${data.liveState.slideIndex}|${data.liveState.mediaVolume}`;
                if (nextStamp !== lastLiveStamp) {
                  lastLiveStamp = nextStamp;
                  setLiveState((prev) => ({ ...prev, ...data.liveState }));
                }
              }
              if (data?.stageState) {
                const nextStage = JSON.stringify(data.stageState);
                if (nextStage !== lastStageJson) {
                  lastStageJson = nextStage;
                  setStageState((prev) => ({ ...prev, ...data.stageState }));
                }
              }
            })
            .catch(() => {})
            .finally(() => {
              pollInFlight = false;
            });
        }
      }, pollIntervalMs);
    }

    return () => {
      stopped = true;
      window.removeEventListener('storage', onStorageSync);
      window.removeEventListener('worshipme:live-sync', onTauriLiveSync);
      window.removeEventListener('worshipme:stage-sync', onTauriStageSync);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (fallbackPollTimer) window.clearInterval(fallbackPollTimer);
      ws?.close();
      channelRef.current?.close();
    };
  }, []);

  // IMPORTANT RULE: Editor changes NEVER automatically alter Live Display!
  // They only update previewState when synced or previewed.
  const sendEditorToPreview = useCallback(() => {
    setPreviewState({
      item: {
        id: editorState.songId ? `ed-${editorState.songId}` : `ed-draft`,
        type: 'song',
        sourceId: editorState.songId ?? undefined,
        title: editorState.title,
        subtitle: editorState.artist,
        rawLyrics: editorState.rawLyrics,
        slides: editorState.slides,
        backgroundUrl: editorState.backgroundUrl,
        backgroundType: editorState.backgroundType,
        operatorNotes: editorState.operatorNotes,
      },
      slideIndex: Math.min(editorState.selectedSlideIndex, Math.max(0, editorState.slides.length - 1)),
      progressiveStep: 0,
      typography: { ...editorState.typography },
    });
  }, [editorState]);

  const loadSongIntoEditor = useCallback(
    (song: Song) => {
      const mergedThemes = mergeWithBuiltInThemes(settings.customThemes);
      const mappedId = settings.songThemeMap?.[song.id];
      const assignedTheme = getThemeById(mergedThemes, mappedId || settings.defaultThemeId) || mergedThemes[0];
      const activeTyp = mappedId
        ? normalizeStableTypography({ ...settings.typography, ...assignedTheme.typography })
        : normalizeStableTypography(settings.typography);
      const bgType: EditorState['backgroundType'] =
        assignedTheme?.backgroundType === 'video'
          ? 'video'
          : assignedTheme?.backgroundType === 'color'
          ? 'color'
          : 'image';
      const bgUrl =
        assignedTheme?.backgroundUrl || editorState.backgroundUrl || '/src/assets/images/bg_worship_light_rays_1795844114752.jpg';
      const slides = song.rawLyrics?.trim()
        ? generateSlidesFromLyrics(
            song.rawLyrics,
            activeTyp.displayMode,
            activeTyp.longTextPolicy,
            assignedTheme?.backgroundType === 'image' || assignedTheme?.backgroundType === 'video' ? bgUrl : undefined,
            bgType
          )
        : song.slides || [];
      setEditorState((prev) => ({
        ...prev,
        songId: song.id,
        title: song.title,
        artist: song.artist,
        author: song.author,
        category: song.category,
        language: song.language,
        rawLyrics: song.rawLyrics,
        slides,
        selectedSlideIndex: 0,
        typography: activeTyp,
        backgroundUrl: bgUrl,
        backgroundType: bgType,
        operatorNotes: song.notes,
        isDirty: false,
        lastSavedAt: song.updatedAt,
      }));
    },
    [editorState.backgroundUrl, settings.customThemes, settings.defaultThemeId, settings.songThemeMap, settings.typography]
  );

  const lastKnownPlaylistIndexRef = useRef<number>(-1);

  const findPlaylistIndexForItem = useCallback(
    (
      list: PlaylistItem[],
      candidate: PlaylistItem | null | undefined,
      activeMediaUrl?: string | null,
      youtubeVideoId?: string | null
    ): number => {
      if (list.length === 0) return -1;
      if (candidate?.id) {
        const byId = list.findIndex((p) => p.id === candidate.id);
        if (byId >= 0) return byId;
      }
      const candidateUrl = (candidate?.backgroundUrl || candidate?.slides?.[0]?.backgroundUrl || activeMediaUrl || '').trim();
      const candidateYtId =
        youtubeVideoId ||
        (candidateUrl ? extractYouTubeVideoId(candidateUrl) : null) ||
        (candidate?.sourceId ? extractYouTubeVideoId(candidate.sourceId) : null);

      if (candidateYtId) {
        const byYt = list.findIndex((p) => {
          const pUrl = p.backgroundUrl || p.slides?.[0]?.backgroundUrl || p.sourceId || '';
          return extractYouTubeVideoId(pUrl) === candidateYtId;
        });
        if (byYt >= 0) return byYt;
      }
      if (candidateUrl) {
        const byUrl = list.findIndex(
          (p) =>
            p.backgroundUrl === candidateUrl ||
            p.slides?.[0]?.backgroundUrl === candidateUrl ||
            p.sourceId === candidateUrl
        );
        if (byUrl >= 0) return byUrl;
      }
      if (candidate?.sourceId) {
        const bySource = list.findIndex((p) => p.sourceId && p.sourceId === candidate.sourceId);
        if (bySource >= 0) return bySource;
      }
      return -1;
    },
    []
  );

  const sendPlaylistItemToPreview = useCallback(
    (item: PlaylistItem, slideIndex = 0) => {
      if (previewStateRef.current.item?.id !== item.id && hasTemporaryTypographyOverrideRef.current) {
        hasTemporaryTypographyOverrideRef.current = false;
        setHasTemporaryTypographyOverride(false);
      }
      const matchedIdx = findPlaylistIndexForItem(playlistRef.current, item);
      if (matchedIdx >= 0) {
        lastKnownPlaylistIndexRef.current = matchedIdx;
      }
      const effectiveTyp: TypographyConfig = isIndependentScheduleType(item.type)
        ? normalizeStableTypography({
            ...loadDefaultScheduleTypography(),
            ...(item.customTypography || {}),
          })
        : item.customTypography
        ? normalizeStableTypography({ ...settings.typography, ...item.customTypography })
        : normalizeStableTypography({ ...settings.typography });
      const maxSlideIdx = Math.max(0, (item.slides?.length ?? 1) - 1);
      const clampedSlideIndex = Math.min(maxSlideIdx, Math.max(0, Math.floor(Number(slideIndex) || 0)));
      setPreviewState((prev) => ({
        ...prev,
        item,
        slideIndex: clampedSlideIndex,
        progressiveStep: 0,
        typography: effectiveTyp,
      }));
      setFocusedDeck('preview');
    },
    [findPlaylistIndexForItem, settings.typography]
  );

  const nextPreviewSlide = useCallback(() => {
    setPreviewState((prev) => {
      const len = prev.item?.slides?.length ?? 0;
      if (len === 0) return prev;
      return { ...prev, slideIndex: Math.min(len - 1, prev.slideIndex + 1) };
    });
  }, []);

  const prevPreviewSlide = useCallback(() => {
    setPreviewState((prev) => {
      if (!prev.item) return prev;
      return { ...prev, slideIndex: Math.max(0, prev.slideIndex - 1) };
    });
  }, []);

  const liveSyncStorageTimerRef = useRef<number | null>(null);
  const slideStepPersistTimerRef = useRef<number | null>(null);
  const pendingSlideStepPatchRef = useRef<Partial<LiveState> | null>(null);
  const liveStateRef = useRef(liveState);
  liveStateRef.current = liveState;

  const scheduleLiveStorageSync = useCallback((snapshot: LiveState) => {
    if (typeof window === 'undefined') return;
    if (liveSyncStorageTimerRef.current) {
      window.clearTimeout(liveSyncStorageTimerRef.current);
    }
    liveSyncStorageTimerRef.current = window.setTimeout(() => {
      liveSyncStorageTimerRef.current = null;
      try {
        localStorage.setItem('gendev_live_sync', JSON.stringify(snapshot));
      } catch {
        // Ignore storage quota errors
      }
    }, 250);
  }, []);

  const postSettingsToDisplays = useCallback((payload: AppSettings) => {
    if (safeLiveGuardActiveRef.current) return;
    channelRef.current?.postMessage({ type: 'settings:update', payload });
  }, []);

  const updateLive = useCallback(
    async (
      patch: Partial<LiveState>,
      options?: { skipHistory?: boolean; isSlideStep?: boolean }
    ) => {
      const prevSnapshot = liveStateRef.current;
      const isUnlockOnly =
        prevSnapshot.isLiveLocked &&
        patch.isLiveLocked === false &&
        Object.keys(patch).length === 1;

      if (prevSnapshot.isLiveLocked && !isUnlockOnly) {
        notify('Live Output sedang terkunci (Locked). Buka kunci dengan tombol Locked atau tekan L.');
        return;
      }

      if (!options?.skipHistory) {
        const nextHistory = pushLiveUndoSnapshot(
          liveUndoStackRef.current,
          prevSnapshot,
          patch,
          LIVE_UNDO_MAX_HISTORY
        );
        if (nextHistory !== liveUndoStackRef.current) {
          liveUndoStackRef.current = nextHistory;
          setLiveUndoStack(nextHistory);
        }
      }

      const reqSeq = ++liveRequestSeqRef.current;

      const optimistic: LiveState = {
        ...prevSnapshot,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      liveStateRef.current = optimistic;
      setLiveState(optimistic);
      channelRef.current?.postMessage({ type: 'live:update', payload: optimistic });
      void syncTauriLiveState(optimistic);

      // Fast path for rapid arrow lyric navigation: persist in background with debounce
      // and avoid redundant second setLiveState/postMessage that causes stutter.
      if (options?.isSlideStep) {
        pendingSlideStepPatchRef.current = {
          ...(pendingSlideStepPatchRef.current || {}),
          ...patch,
        };
        if (typeof window !== 'undefined') {
          if (slideStepPersistTimerRef.current !== null) {
            window.clearTimeout(slideStepPersistTimerRef.current);
          }
          slideStepPersistTimerRef.current = window.setTimeout(() => {
            slideStepPersistTimerRef.current = null;
            const queued = pendingSlideStepPatchRef.current;
            pendingSlideStepPatchRef.current = null;
            if (!queued) return;
            void api
              .updateLiveState(queued)
              .then((updated) => {
                scheduleLiveStorageSync(updated);
              })
              .catch(() => {});
          }, 120);
        }
        return;
      }

      try {
        // Flush any pending slide step so server order stays exact
        if (slideStepPersistTimerRef.current !== null && typeof window !== 'undefined') {
          window.clearTimeout(slideStepPersistTimerRef.current);
          slideStepPersistTimerRef.current = null;
          pendingSlideStepPatchRef.current = null;
        }
        const updated = await api.updateLiveState(patch);
        // Ignore stale out-of-order HTTP responses when a newer Live transition has already fired
        if (reqSeq !== liveRequestSeqRef.current) return;
        const mergedUpdated: LiveState = {
          ...updated,
          bibleTypography:
            'bibleTypography' in patch
              ? patch.bibleTypography
              : updated.bibleTypography ?? prevSnapshot.bibleTypography,
        };
        liveStateRef.current = mergedUpdated;
        setLiveState(mergedUpdated);
        channelRef.current?.postMessage({ type: 'live:update', payload: mergedUpdated });
        void syncTauriLiveState(mergedUpdated);
        scheduleLiveStorageSync(mergedUpdated);
      } catch (err) {
        if (reqSeq === liveRequestSeqRef.current) {
          liveStateRef.current = prevSnapshot;
          setLiveState(prevSnapshot);
        }
        notify(err instanceof Error ? err.message : 'Gagal memperbarui Live Display');
      }
    },
    [notify, scheduleLiveStorageSync]
  );

  const autoEnableSafeLiveOnFirstBroadcast = useCallback((): boolean => {
    if (!shouldAutoEnableSafeLiveOnFirstGoLive(hasAutoEnabledSafeLiveRef.current, safeLiveModeRef.current)) {
      hasAutoEnabledSafeLiveRef.current = true;
      return false;
    }
    hasAutoEnabledSafeLiveRef.current = true;
    persistSafeLiveMode(true);
    safeLiveModeRef.current = true;
    setSafeLiveModeState(true);
    setSafeLiveOverrideUntil(null);
    setSafeLiveOverrideSecondsLeft(0);
    safeLiveGuardActiveRef.current = true;
    if (pendingTypoPersistRef.current.livePatch) {
      delete pendingTypoPersistRef.current.livePatch;
    }
    // Freeze Bible typography immediately on auto-enable too
    const frozenBible = settingsRef.current.bibleTypography
      ? { ...settingsRef.current.bibleTypography }
      : { ...DEFAULT_BIBLE_TYPOGRAPHY };
    const frozenLive: LiveState = {
      ...liveStateRef.current,
      bibleTypography: frozenBible,
    };
    liveStateRef.current = frozenLive;
    setLiveState(frozenLive);
    channelRef.current?.postMessage({ type: 'live:update', payload: frozenLive });
    void syncTauriLiveState(frozenLive);
    return true;
  }, []);

  const setSafeLiveMode = useCallback(
    (enabled: boolean) => {
      // Any explicit user toggle (ON or OFF) marks auto-trigger handled so manual OFF stays OFF
      hasAutoEnabledSafeLiveRef.current = true;
      persistSafeLiveMode(enabled);
      safeLiveModeRef.current = enabled;
      setSafeLiveModeState(enabled);
      setSafeLiveOverrideUntil(null);
      setSafeLiveOverrideSecondsLeft(0);
      safeLiveGuardActiveRef.current = enabled;

      if (enabled) {
        // Clear any queued debounced typography live sync so nothing leaks to Live
        if (pendingTypoPersistRef.current.livePatch) {
          delete pendingTypoPersistRef.current.livePatch;
        }
        // Snapshot current Bible typography onto liveState so Bible styling is frozen on Live projector
        const frozenBible = settingsRef.current.bibleTypography
          ? { ...settingsRef.current.bibleTypography }
          : { ...DEFAULT_BIBLE_TYPOGRAPHY };
        const frozenLive: LiveState = {
          ...liveStateRef.current,
          bibleTypography: frozenBible,
        };
        liveStateRef.current = frozenLive;
        setLiveState(frozenLive);
        channelRef.current?.postMessage({ type: 'live:update', payload: frozenLive });
        void syncTauriLiveState(frozenLive);
        notify(
          'Mode Aman Ibadah AKTIF — Pengaturan, font & tema hanya mengubah Preview. Navigasi slide Live tetap normal.'
        );
      } else {
        setHasPendingSafeLiveChanges(false);
        setPendingSafeLiveSummary(null);
        // Re-sync latest settings to Projector displays once Mode Aman is turned OFF
        channelRef.current?.postMessage({ type: 'settings:update', payload: settingsRef.current });
        notify('Mode Aman Ibadah dimatikan — Perubahan gaya & pengaturan kembali sinkron normal.');
      }
    },
    [notify]
  );

  const activateSafeLiveOverride = useCallback(
    (durationSec = SAFE_LIVE_DEFAULT_OVERRIDE_SEC) => {
      const safeDur = Math.max(10, Math.min(300, Math.round(durationSec)));
      const until = Date.now() + safeDur * 1000;
      setSafeLiveOverrideUntil(until);
      setSafeLiveOverrideSecondsLeft(safeDur);
      safeLiveGuardActiveRef.current = false;
      notify(
        `Edit Darurat Live dibuka selama ${safeDur} detik. Mode Aman Ibadah akan terkunci otomatis setelah waktu habis.`
      );
    },
    [notify]
  );

  const cancelSafeLiveOverride = useCallback(() => {
    setSafeLiveOverrideUntil(null);
    setSafeLiveOverrideSecondsLeft(0);
    safeLiveGuardActiveRef.current = safeLiveMode;
    if (safeLiveMode) {
      const frozenBible = settingsRef.current.bibleTypography
        ? { ...settingsRef.current.bibleTypography }
        : { ...DEFAULT_BIBLE_TYPOGRAPHY };
      const frozenLive: LiveState = {
        ...liveStateRef.current,
        bibleTypography: frozenBible,
      };
      liveStateRef.current = frozenLive;
      setLiveState(frozenLive);
      channelRef.current?.postMessage({ type: 'live:update', payload: frozenLive });
      void syncTauriLiveState(frozenLive);
      notify('Mode Aman Ibadah dikunci kembali.');
    }
  }, [notify, safeLiveMode]);

  const pushPreviewStyleToLive = useCallback(async () => {
    if (liveStateRef.current.isLiveLocked) {
      notify('Live Output sedang terkunci (Locked). Buka kunci dengan tombol Locked atau tekan L.');
      return;
    }
    const patch = buildPushPreviewStylePatch(
      previewState,
      liveStateRef.current,
      settingsRef.current
    );
    await updateLive(patch);
    // Explicitly push latest settings to Projector displays when operator clicks "Kirim Gaya ke Live"
    channelRef.current?.postMessage({ type: 'settings:update', payload: settingsRef.current });
    setHasPendingSafeLiveChanges(false);
    setPendingSafeLiveSummary(null);
    notify('Gaya & tampilan Preview berhasil dikirim ke Live Proyektor.');
  }, [notify, previewState, updateLive]);

  const undoLive = useCallback(async () => {
    if (liveStateRef.current.isLiveLocked) {
      notify('Live Output sedang terkunci (Locked). Buka kunci (L) untuk menjalankan Undo Live.');
      return;
    }
    const stack = liveUndoStackRef.current;
    if (stack.length === 0) {
      notify('Belum ada riwayat Live sebelumnya untuk di-Undo.');
      return;
    }
    const previous = stack[stack.length - 1];
    const remaining = stack.slice(0, -1);
    liveUndoStackRef.current = remaining;
    setLiveUndoStack(remaining);
    await updateLive(
      {
        item: previous.item,
        slideIndex: previous.slideIndex,
        progressiveStep: previous.progressiveStep,
        typography: previous.typography,
        bibleTypography: previous.bibleTypography,
        isBlackScreen: previous.isBlackScreen,
        isClearScreen: previous.isClearScreen,
        isLogoScreen: previous.isLogoScreen,
        isEmergencyScreen: previous.isEmergencyScreen,
        emergencyMessage: previous.emergencyMessage,
        alertMessage: previous.alertMessage,
        alertVisible: previous.alertVisible,
        activeMediaUrl: previous.activeMediaUrl,
        activeMediaType: previous.activeMediaType,
        activeMediaTitle: previous.activeMediaTitle,
        youtubeVideoId: previous.youtubeVideoId,
        mediaIsPlaying: previous.mediaIsPlaying,
      },
      { skipHistory: true }
    );
    notify('Undo Live berhasil — Layar Proyektor kembali ke tampilan sebelumnya.');
  }, [notify, updateLive]);

  const isPlayableMediaItem = (item: PlaylistItem | null | undefined): boolean => {
    if (!item || item.type !== 'media') return false;
    const candidateUrl = item.backgroundUrl || item.slides?.[0]?.backgroundUrl || '';
    if (extractYouTubeVideoId(candidateUrl || item.sourceId || '')) return true;
    const isAudioTrack =
      item.operatorNotes === 'audio' ||
      /\.(mp3|wav|flac|aac|m4a|ogg|opus|wma)$/i.test(candidateUrl);
    return Boolean(
      candidateUrl &&
        (item.backgroundType === 'video' ||
          item.slides?.[0]?.backgroundType === 'video' ||
          isAudioTrack)
    );
  };

  const buildMediaLivePatch = (
    item: PlaylistItem,
    opts?: { syncFromPreviewSnapshot?: boolean; manualReadyOnly?: boolean }
  ): Partial<LiveState> => {
    if (item.type === 'media') {
      const candidateUrl = item.backgroundUrl || item.slides?.[0]?.backgroundUrl || '';
      const ytId = extractYouTubeVideoId(candidateUrl || item.sourceId || '');
      if (ytId) {
        const snap = opts?.syncFromPreviewSnapshot
          ? getPreviewMediaSnapshot(buildMediaSyncKey('youtube', ytId))
          : null;
        const shouldPlayNow = opts?.manualReadyOnly ? false : Boolean(snap?.isPlaying);
        const resumeSec =
          !opts?.manualReadyOnly && snap && snap.currentTime > 0.2
            ? Number(snap.currentTime.toFixed(2))
            : 0;
        return {
          activeMediaUrl: candidateUrl || `https://www.youtube.com/watch?v=${ytId}`,
          activeMediaType: 'youtube',
          activeMediaTitle: item.title,
          youtubeVideoId: ytId,
          activeMediaSeekSec: resumeSec,
          activeMediaSeekNonce: Date.now(),
          activeMediaRate: snap?.playbackRate ?? item.mediaRate ?? 1,
          activeMediaLoop: snap?.loop ?? item.mediaLoop ?? false,
          mediaIsPlaying: shouldPlayNow,
          mediaVolume:
            snap && snap.volume > 0.05
              ? snap.volume
              : typeof item.mediaVolume === 'number'
              ? item.mediaVolume
              : 0.9,
          isBlackScreen: !shouldPlayNow,
          isClearScreen: shouldPlayNow,
          isLogoScreen: false,
          isEmergencyScreen: false,
        };
      }
      if (candidateUrl) {
        const isAudioTrack =
          item.operatorNotes === 'audio' ||
          /\.(mp3|wav|flac|aac|m4a|ogg|opus|wma)$/i.test(candidateUrl);
        if (item.backgroundType === 'video' || item.slides?.[0]?.backgroundType === 'video' || isAudioTrack) {
          const mediaKind: 'audio' | 'video' = isAudioTrack ? 'audio' : 'video';
          const snap = opts?.syncFromPreviewSnapshot
            ? getPreviewMediaSnapshot(buildMediaSyncKey(mediaKind, candidateUrl))
            : null;
          const shouldPlayNow = opts?.manualReadyOnly ? false : Boolean(snap?.isPlaying);
          const resumeSec =
            !opts?.manualReadyOnly && snap && snap.currentTime > 0.2
              ? Number(snap.currentTime.toFixed(2))
              : 0;
          return {
            activeMediaUrl: candidateUrl,
            activeMediaType: mediaKind,
            activeMediaTitle: item.title,
            youtubeVideoId: null,
            activeMediaSeekSec: resumeSec,
            activeMediaSeekNonce: Date.now(),
            activeMediaRate: snap?.playbackRate ?? item.mediaRate ?? 1,
            activeMediaLoop: snap?.loop ?? item.mediaLoop ?? false,
            mediaIsPlaying: shouldPlayNow,
            mediaVolume:
              snap && snap.volume > 0.05
                ? snap.volume
                : typeof item.mediaVolume === 'number'
                ? item.mediaVolume
                : 0.9,
            isBlackScreen: !shouldPlayNow,
            isClearScreen: shouldPlayNow && !isAudioTrack,
            isLogoScreen: false,
            isEmergencyScreen: false,
          };
        }
      }
    }
    if (liveStateRef.current.activeMediaType) {
      postMediaSyncMessage({ type: 'stop' });
    }
    return {
      activeMediaUrl: null,
      activeMediaType: null,
      activeMediaTitle: null,
      youtubeVideoId: null,
      activeMediaSeekSec: 0,
      activeMediaSeekNonce: Date.now(),
      mediaIsPlaying: false,
      isBlackScreen: false,
      isClearScreen: false,
      isLogoScreen: false,
      isEmergencyScreen: false,
    };
  };

  const takePreviewToLive = useCallback(async () => {
    if (liveStateRef.current.isLiveLocked) {
      notify('Live Output sedang terkunci (Locked). Buka kunci dengan tombol Locked atau tekan L.');
      return;
    }
    if (!previewState.item) {
      notify('Pilih slide atau item di Preview terlebih dahulu.');
      return;
    }
    const matchedIdx = findPlaylistIndexForItem(playlistRef.current, previewState.item);
    if (matchedIdx >= 0) {
      lastKnownPlaylistIndexRef.current = matchedIdx;
    }
    const isScheduleItem = isIndependentScheduleType(previewState.item.type);
    const effectiveTyp: TypographyConfig = normalizeStableTypography(
      isScheduleItem
        ? {
            ...loadDefaultScheduleTypography(),
            ...(previewState.item.customTypography || {}),
            ...previewState.typography,
          }
        : previewState.item.customTypography
        ? {
            ...settings.typography,
            ...previewState.item.customTypography,
            ...previewState.typography,
          }
        : {
            ...settings.typography,
            ...previewState.typography,
          }
    );
    const syncedItem: PlaylistItem = isScheduleItem
      ? {
          ...previewState.item,
          themeId: undefined,
          customTypography: effectiveTyp,
        }
      : previewState.item.customTypography
      ? {
          ...previewState.item,
          customTypography: effectiveTyp,
        }
      : {
          ...previewState.item,
          customTypography: undefined,
        };
    const maxPreviewIdx = Math.max(0, (syncedItem.slides?.length ?? 1) - 1);
    const clampedPreviewSlideIndex = Math.min(
      maxPreviewIdx,
      Math.max(0, Math.floor(Number(previewState.slideIndex) || 0))
    );
    const mediaPatch = buildMediaLivePatch(previewState.item, { syncFromPreviewSnapshot: true });
    await updateLive({
      item: syncedItem,
      slideIndex: clampedPreviewSlideIndex,
      progressiveStep: previewState.progressiveStep,
      typography: effectiveTyp,
      bibleTypography: settingsRef.current.bibleTypography
        ? { ...settingsRef.current.bibleTypography }
        : undefined,
      ...mediaPatch,
    });
    const autoSafeEnabled = autoEnableSafeLiveOnFirstBroadcast();
    setHasPendingSafeLiveChanges(false);
    setPendingSafeLiveSummary(null);
    setFocusedDeck('preview');
    notify(
      autoSafeEnabled
        ? `Ditayangkan ke Live: ${previewState.item.title} · Mode Aman Ibadah otomatis aktif (bisa dimatikan manual kapan saja).`
        : `Ditayangkan ke Live: ${previewState.item.title}`
    );
  }, [autoEnableSafeLiveOnFirstBroadcast, findPlaylistIndexForItem, notify, previewState, settings.typography, updateLive]);

  const sendItemDirectlyToLive = useCallback(
    async (item: PlaylistItem, slideIndex = 0) => {
      if (liveStateRef.current.isLiveLocked) {
        notify('Live Output sedang terkunci (Locked). Buka kunci dengan tombol Locked atau tekan L.');
        return;
      }
      const matchedIdx = findPlaylistIndexForItem(playlistRef.current, item);
      if (matchedIdx >= 0) {
        lastKnownPlaylistIndexRef.current = matchedIdx;
      }
      const keepTemporaryTyp =
        hasTemporaryTypographyOverrideRef.current &&
        Boolean(previewStateRef.current.item && previewStateRef.current.item.id === item.id);
      if (!keepTemporaryTyp && hasTemporaryTypographyOverrideRef.current) {
        hasTemporaryTypographyOverrideRef.current = false;
        setHasTemporaryTypographyOverride(false);
      }
      const effectiveTyp: TypographyConfig = keepTemporaryTyp
        ? normalizeStableTypography({ ...previewStateRef.current.typography })
        : isIndependentScheduleType(item.type)
        ? normalizeStableTypography({
            ...loadDefaultScheduleTypography(),
            ...(item.customTypography || {}),
          })
        : item.customTypography
        ? normalizeStableTypography({ ...settings.typography, ...item.customTypography })
        : normalizeStableTypography({ ...settings.typography });
      const maxSlideIdx = Math.max(0, (item.slides?.length ?? 1) - 1);
      const clampedSlideIndex = Math.min(maxSlideIdx, Math.max(0, Math.floor(Number(slideIndex) || 0)));
      setPreviewState((prev) => ({
        ...prev,
        item,
        slideIndex: clampedSlideIndex,
        progressiveStep: 0,
        typography: effectiveTyp,
      }));
      await updateLive({
        item,
        slideIndex: clampedSlideIndex,
        progressiveStep: 0,
        typography: effectiveTyp,
        bibleTypography: settingsRef.current.bibleTypography
          ? { ...settingsRef.current.bibleTypography }
          : undefined,
        ...buildMediaLivePatch(item),
      });
      const autoSafeEnabled = autoEnableSafeLiveOnFirstBroadcast();
      setFocusedDeck('preview');
      notify(
        autoSafeEnabled
          ? `Live: ${item.title} · Mode Aman Ibadah otomatis aktif (bisa dimatikan manual kapan saja).`
          : `Live: ${item.title}`
      );
    },
    [autoEnableSafeLiveOnFirstBroadcast, findPlaylistIndexForItem, notify, settings.typography, updateLive]
  );

  const resolveCurrentScheduleIndex = useCallback((): number => {
    const list = playlistRef.current;
    if (list.length === 0) return -1;
    const fromPreview = findPlaylistIndexForItem(
      list,
      previewStateRef.current.item,
      liveStateRef.current.activeMediaUrl,
      liveStateRef.current.youtubeVideoId
    );
    if (fromPreview >= 0) return fromPreview;
    const fromLive = findPlaylistIndexForItem(
      list,
      liveStateRef.current.item,
      liveStateRef.current.activeMediaUrl,
      liveStateRef.current.youtubeVideoId
    );
    if (fromLive >= 0) return fromLive;
    if (lastKnownPlaylistIndexRef.current >= 0 && lastKnownPlaylistIndexRef.current < list.length) {
      return lastKnownPlaylistIndexRef.current;
    }
    return -1;
  }, [findPlaylistIndexForItem]);

  const nextScheduleItemToLive = useCallback(async () => {
    if (liveStateRef.current.isLiveLocked) {
      notify('Live Output sedang terkunci (Locked). Buka kunci dengan tombol Locked atau tekan L.');
      return;
    }
    const list = playlistRef.current;
    if (list.length === 0) {
      notify('Schedule kosong.');
      return;
    }
    const currentIdx = resolveCurrentScheduleIndex();
    const nextIdx = currentIdx >= 0 ? Math.min(list.length - 1, currentIdx + 1) : 0;
    const targetItem = list[nextIdx];
    if (!targetItem) return;
    lastKnownPlaylistIndexRef.current = nextIdx;
    if (isPlayableMediaItem(targetItem)) {
      const effectiveTyp = normalizeStableTypography({ ...settings.typography });
      setPreviewState((prev) => ({
        ...prev,
        item: targetItem,
        slideIndex: 0,
        progressiveStep: 0,
        typography: effectiveTyp,
      }));
      await updateLive({
        item: targetItem,
        slideIndex: 0,
        progressiveStep: 0,
        typography: effectiveTyp,
        ...buildMediaLivePatch(targetItem, { manualReadyOnly: true }),
      });
      setFocusedDeck('preview');
      notify(`Media siap diputar: ${targetItem.title} — Layar Live Black Screen sampai Anda menekan Play.`);
      return;
    }
    await sendItemDirectlyToLive(targetItem, 0);
  }, [notify, resolveCurrentScheduleIndex, sendItemDirectlyToLive, settings.typography, updateLive]);

  const prevScheduleItemToLive = useCallback(async () => {
    if (liveStateRef.current.isLiveLocked) {
      notify('Live Output sedang terkunci (Locked). Buka kunci dengan tombol Locked atau tekan L.');
      return;
    }
    const list = playlistRef.current;
    if (list.length === 0) {
      notify('Schedule kosong.');
      return;
    }
    const currentIdx = resolveCurrentScheduleIndex();
    const prevIdx = currentIdx >= 0 ? Math.max(0, currentIdx - 1) : 0;
    const targetItem = list[prevIdx];
    if (!targetItem) return;
    lastKnownPlaylistIndexRef.current = prevIdx;
    if (isPlayableMediaItem(targetItem)) {
      const effectiveTyp = normalizeStableTypography({ ...settings.typography });
      setPreviewState((prev) => ({
        ...prev,
        item: targetItem,
        slideIndex: 0,
        progressiveStep: 0,
        typography: effectiveTyp,
      }));
      await updateLive({
        item: targetItem,
        slideIndex: 0,
        progressiveStep: 0,
        typography: effectiveTyp,
        ...buildMediaLivePatch(targetItem, { manualReadyOnly: true }),
      });
      setFocusedDeck('preview');
      notify(`Media siap diputar: ${targetItem.title} — Layar Live Black Screen sampai Anda menekan Play.`);
      return;
    }
    await sendItemDirectlyToLive(targetItem, 0);
  }, [notify, resolveCurrentScheduleIndex, sendItemDirectlyToLive, settings.typography, updateLive]);

  const nextLiveSlide = useCallback(async () => {
    const curLive = liveStateRef.current;
    if (curLive.isLiveLocked) {
      notify('Live Output sedang terkunci (Locked). Buka kunci dengan tombol Locked atau tekan L.');
      return;
    }
    const slides = curLive.item?.slides ?? [];
    if (slides.length === 0) return;
    const nextIdx = Math.min(slides.length - 1, curLive.slideIndex + 1);
    if (nextIdx === curLive.slideIndex && !curLive.isBlackScreen && !curLive.isClearScreen && !curLive.isLogoScreen) {
      return;
    }
    if (previewStateRef.current.item?.id === curLive.item?.id) {
      setPreviewState((prev) => (prev.slideIndex === nextIdx ? prev : { ...prev, slideIndex: nextIdx }));
    }
    await updateLive(
      {
        slideIndex: nextIdx,
        isBlackScreen: false,
        isClearScreen: false,
        isLogoScreen: false,
      },
      { isSlideStep: true }
    );
  }, [notify, updateLive]);

  const prevLiveSlide = useCallback(async () => {
    const curLive = liveStateRef.current;
    if (curLive.isLiveLocked) {
      notify('Live Output sedang terkunci (Locked). Buka kunci dengan tombol Locked atau tekan L.');
      return;
    }
    if (!curLive.item) return;
    const prevIdx = Math.max(0, curLive.slideIndex - 1);
    if (prevIdx === curLive.slideIndex && !curLive.isBlackScreen && !curLive.isClearScreen && !curLive.isLogoScreen) {
      return;
    }
    if (previewStateRef.current.item?.id === curLive.item?.id) {
      setPreviewState((prev) => (prev.slideIndex === prevIdx ? prev : { ...prev, slideIndex: prevIdx }));
    }
    await updateLive(
      {
        slideIndex: prevIdx,
        isBlackScreen: false,
        isClearScreen: false,
        isLogoScreen: false,
      },
      { isSlideStep: true }
    );
  }, [notify, updateLive]);

  const updateStage = useCallback(async (patch: Partial<StageState>) => {
    const updated = await api.updateStageState(patch);
    setStageState(updated);
    channelRef.current?.postMessage({ type: 'stage:update', payload: updated });
    void syncTauriStageState(updated);
  }, []);

  const setPlaylistAndSync = useCallback(async (items: PlaylistItem[]) => {
    playlistRef.current = items;
    setPlaylist(items);
    await api.updatePlaylist(items);
    channelRef.current?.postMessage({ type: 'playlist:update', payload: items });
  }, []);

  const addToPlaylist = useCallback(
    async (item: PlaylistItem) => {
      const next = [...playlistRef.current, item];
      await setPlaylistAndSync(next);
      notify(`Ditambahkan ke Schedule: ${item.title}`);
    },
    [notify, setPlaylistAndSync]
  );

  const updateSettings = useCallback(
    async (next: AppSettings, options?: { silent?: boolean }) => {
      if (hasTemporaryTypographyOverrideRef.current) {
        hasTemporaryTypographyOverrideRef.current = false;
        setHasTemporaryTypographyOverride(false);
      }
      const normalized = deepMergeSettings(DEFAULT_SETTINGS_CLIENT, next);
      setSettings(normalized);
      persistFullSettingsLocally(normalized);
      setLastSavedAt(new Date().toISOString());
      await api.saveSettings(normalized);
      postSettingsToDisplays(normalized);

      const nextTyp = normalized.typography;
      const reflowSongItem = (it: PlaylistItem): PlaylistItem => {
        if (it.type !== 'song' || !it.rawLyrics?.trim()) return it;
        const songTyp = it.customTypography
          ? normalizeStableTypography({ ...nextTyp, ...it.customTypography })
          : nextTyp;
        const reflowed = generateSlidesFromLyrics(
          it.rawLyrics,
          songTyp.displayMode,
          songTyp.longTextPolicy
        ).map((sl) => ({
          ...sl,
          backgroundType: it.backgroundType,
          backgroundUrl: it.backgroundUrl,
          motionPreset: it.motionPreset,
          backgroundColor: it.backgroundColor,
        }));
        return {
          ...it,
          customTypography: it.customTypography ? songTyp : undefined,
          slides: reflowed,
        };
      };

      setPreviewState((prev) => {
        if (prev.item && isIndependentScheduleType(prev.item.type)) {
          return prev;
        }
        return {
          ...prev,
          typography: prev.item?.customTypography
            ? normalizeStableTypography({ ...nextTyp, ...prev.item.customTypography })
            : nextTyp,
          item: prev.item ? reflowSongItem(prev.item) : null,
        };
      });

      if (playlist.length > 0) {
        const nextPlaylist = playlist.map(reflowSongItem);
        await setPlaylistAndSync(nextPlaylist);
      }

      if (!liveStateRef.current.isLiveLocked) {
        if (safeLiveGuardActiveRef.current) {
          markSafeLivePendingChange('Pengaturan & Gaya Teks');
        } else {
          const liveItem = liveStateRef.current.item;
          const liveIsSchedule = Boolean(liveItem && isIndependentScheduleType(liveItem.type));
          await updateLive({
            typography: liveIsSchedule
              ? liveStateRef.current.typography
              : liveItem?.customTypography
              ? normalizeStableTypography({ ...nextTyp, ...liveItem.customTypography })
              : nextTyp,
            bibleTypography: normalized.bibleTypography
              ? { ...normalized.bibleTypography }
              : undefined,
            item: liveItem ? reflowSongItem(liveItem) : liveItem,
          });
        }
      }

      if (!options?.silent) {
        notify(
          safeLiveGuardActiveRef.current
            ? 'Pengaturan tersimpan (Mode Aman Ibadah: Live Proyektor tetap aman tak berubah).'
            : 'Semua pengaturan tersimpan permanen.'
        );
      }
    },
    [markSafeLivePendingChange, notify, playlist, setPlaylistAndSync, updateLive]
  );

  // Themes & Logo & Bible Typography management
  const themes = useMemo(
    () => mergeWithBuiltInThemes(settings.customThemes),
    [settings.customThemes]
  );

  const bibleThemes = useMemo(
    () => mergeWithBuiltInBibleThemes(settings.customBibleThemes),
    [settings.customBibleThemes]
  );

  const defaultTheme = useMemo(
    () => getThemeById(themes, settings.defaultThemeId) || themes[0],
    [settings.defaultThemeId, themes]
  );

  const resolveThemeForSong = useCallback(
    (songId?: string): WorshipTheme => {
      const mappedId = songId ? settings.songThemeMap?.[songId] : undefined;
      return getThemeById(themes, mappedId || settings.defaultThemeId) || themes[0];
    },
    [settings.defaultThemeId, settings.songThemeMap, themes]
  );

  const applyThemeToPlaylistItem = useCallback(
    (
      it: PlaylistItem,
      theme: WorshipTheme,
      options?: ApplyThemeItemOptions
    ): PlaylistItem => {
      const nextBgType = theme.backgroundType;
      const nextBgUrl =
        theme.backgroundType === 'image' || theme.backgroundType === 'video'
          ? theme.backgroundUrl
          : undefined;
      const nextMotion =
        theme.backgroundType === 'motion' ? theme.motionPreset || 'fire_rays' : undefined;
      const nextMotionConfig =
        theme.backgroundType === 'motion' ? theme.motionConfig : undefined;
      const nextCustomPalette =
        theme.backgroundType === 'motion' ? theme.customMotionPalette : undefined;
      const nextBgColor =
        theme.backgroundType === 'color' ? theme.backgroundColor || '#090D1F' : undefined;

      const baseTypSource = isIndependentScheduleType(it.type)
        ? loadDefaultScheduleTypography()
        : settingsRef.current.typography;
      const baseGlobalTyp = normalizeStableTypography(baseTypSource);
      const themeScalingMode =
        theme.typography.textScalingMode ??
        (theme.typography.autoFitFullScreen ? 'fill' : 'consistent');
      const chosenTyp = options?.inheritGlobalTypography
        ? baseGlobalTyp
        : normalizeStableTypography({
            ...baseGlobalTyp,
            ...theme.typography,
            ...(isIndependentScheduleType(it.type)
              ? {
                  titleColor: it.customTypography?.titleColor || theme.typography.textColor || baseGlobalTyp.titleColor,
                  subtitleColor: it.customTypography?.subtitleColor || baseGlobalTyp.subtitleColor,
                  titleUppercase: it.customTypography?.titleUppercase ?? baseGlobalTyp.titleUppercase,
                  showTitleDivider: it.customTypography?.showTitleDivider ?? baseGlobalTyp.showTitleDivider,
                }
              : {}),
            textScalingMode: themeScalingMode,
            autoFitFullScreen: themeScalingMode === 'fill',
            textGlow: false,
            textGlowIntensity: 0,
          });

      const finalTyp = normalizeStableTypography({
        ...chosenTyp,
        ...(options?.overrideDisplayMode ? { displayMode: options.overrideDisplayMode } : {}),
        ...(options?.overrideLongTextPolicy
          ? { longTextPolicy: options.overrideLongTextPolicy }
          : {}),
      });

      // Media items must retain their actual video/image/audio source URL rather than replacing it with theme backdrop
      if (it.type === 'media') {
        return {
          ...it,
          themeId: theme.id,
          companionThemeId: it.companionSongId ? theme.id : it.companionThemeId,
          customTypography: options?.inheritGlobalTypography ? undefined : finalTyp,
        };
      }

      const sourceLyrics =
        it.type === 'song'
          ? it.rawLyrics?.trim() || it.slides.map((s) => s.text).join('\n\n')
          : '';
      const baseSlides =
        it.type === 'song' && sourceLyrics
          ? generateSlidesFromLyrics(
              sourceLyrics,
              finalTyp.displayMode,
              finalTyp.longTextPolicy
            )
          : it.slides || [];

      return {
        ...it,
        rawLyrics: it.type === 'song' ? sourceLyrics || it.rawLyrics : it.rawLyrics,
        themeId: theme.id,
        backgroundType: nextBgType,
        backgroundUrl: nextBgUrl,
        motionPreset: nextMotion,
        motionConfig: nextMotionConfig,
        customMotionPalette: nextCustomPalette,
        backgroundColor: nextBgColor,
        customTypography: options?.inheritGlobalTypography ? undefined : finalTyp,
        slides: baseSlides.map((sl) =>
          sl.isVisualSlide
            ? { ...sl }
            : {
                ...sl,
                backgroundType: nextBgType,
                backgroundUrl: nextBgUrl,
                motionPreset: nextMotion,
                motionConfig: nextMotionConfig,
                customMotionPalette: nextCustomPalette,
                backgroundColor: nextBgColor,
              }
        ),
      };
    },
    []
  );

  const buildSongPlaylistItem = useCallback(
    (song: Song, options?: { idPrefix?: string }): PlaylistItem => {
      const currentSettings = settingsRef.current;
      const mergedThemes = mergeWithBuiltInThemes(currentSettings.customThemes);
      const mappedThemeId = currentSettings.songThemeMap?.[song.id];
      const assignedTheme =
        getThemeById(mergedThemes, mappedThemeId || currentSettings.defaultThemeId) ||
        mergedThemes[0];

      const effectiveTyp = mappedThemeId
        ? normalizeStableTypography({
            ...currentSettings.typography,
            ...assignedTheme.typography,
            autoFitFullScreen: Boolean(assignedTheme.typography.autoFitFullScreen),
          })
        : normalizeStableTypography(currentSettings.typography);

      const bgType = assignedTheme?.backgroundType || 'motion';
      const bgUrl =
        bgType === 'image' || bgType === 'video' ? assignedTheme?.backgroundUrl : undefined;
      const motion = bgType === 'motion' ? assignedTheme?.motionPreset || 'fire_rays' : undefined;
      const motionConfig = bgType === 'motion' ? assignedTheme?.motionConfig : undefined;
      const customPalette = bgType === 'motion' ? assignedTheme?.customMotionPalette : undefined;
      const bgColor = bgType === 'color' ? assignedTheme?.backgroundColor || '#090D1F' : undefined;

      const baseSlides = song.rawLyrics?.trim()
        ? generateSlidesFromLyrics(
            song.rawLyrics,
            effectiveTyp.displayMode,
            effectiveTyp.longTextPolicy
          )
        : song.slides || [];

      const idPrefix = options?.idPrefix ?? 'song-';
      return {
        id: `${idPrefix}${song.id}`,
        type: 'song',
        sourceId: song.id,
        title: song.title,
        subtitle: song.artist,
        rawLyrics: song.rawLyrics,
        themeId: assignedTheme?.id,
        backgroundType: bgType,
        backgroundUrl: bgUrl,
        motionPreset: motion,
        motionConfig,
        customMotionPalette: customPalette,
        backgroundColor: bgColor,
        customTypography: mappedThemeId ? effectiveTyp : undefined,
        operatorNotes: song.notes,
        cues: song.cues ?? null,
        slides: baseSlides.map((sl) => ({
          ...sl,
          backgroundType: bgType,
          backgroundUrl: bgUrl,
          motionPreset: motion,
          motionConfig,
          customMotionPalette: customPalette,
          backgroundColor: bgColor,
        })),
      };
    },
    []
  );

  const typoPersistTimerRef = useRef<number | null>(null);
  const pendingTypoPersistRef = useRef<{
    settings?: AppSettings;
    playlist?: PlaylistItem[];
    livePatch?: Partial<LiveState>;
  }>({});

  const tempLivePersistTimerRef = useRef<number | null>(null);
  const pendingTempLivePatchRef = useRef<Partial<LiveState> | null>(null);

  useEffect(() => {
    return () => {
      if (typoPersistTimerRef.current !== null) {
        window.clearTimeout(typoPersistTimerRef.current);
      }
      if (tempLivePersistTimerRef.current !== null) {
        window.clearTimeout(tempLivePersistTimerRef.current);
      }
    };
  }, []);

  const clearTemporaryTypographyFlag = useCallback(() => {
    hasTemporaryTypographyOverrideRef.current = false;
    setHasTemporaryTypographyOverride(false);
  }, []);

  const updateTemporaryTypography = useCallback(
    (
      patch: Partial<TypographyConfig>,
      options?: { syncLive?: boolean }
    ) => {
      const shouldReflow = 'displayMode' in patch || 'longTextPolicy' in patch;
      const reflowTemporarySongItem = (
        it: PlaylistItem,
        nextTyp: TypographyConfig
      ): PlaylistItem => {
        if (!shouldReflow || it.type !== 'song' || !it.rawLyrics?.trim()) return it;
        const reflowed = generateSlidesFromLyrics(
          it.rawLyrics,
          nextTyp.displayMode,
          nextTyp.longTextPolicy
        ).map((sl) => ({
          ...sl,
          backgroundType: it.backgroundType,
          backgroundUrl: it.backgroundUrl,
          motionPreset: it.motionPreset,
          motionConfig: it.motionConfig,
          customMotionPalette: it.customMotionPalette,
          backgroundColor: it.backgroundColor,
        }));
        return {
          ...it,
          slides: reflowed,
        };
      };

      hasTemporaryTypographyOverrideRef.current = true;
      setHasTemporaryTypographyOverride(true);

      const prevPreview = previewStateRef.current;
      const nextPreviewTyp = normalizeStableTypography({
        ...prevPreview.typography,
        ...patch,
      });
      const nextPreviewItem = prevPreview.item
        ? reflowTemporarySongItem(prevPreview.item, nextPreviewTyp)
        : null;
      const nextPreviewState: PreviewState = {
        ...prevPreview,
        typography: nextPreviewTyp,
        item: nextPreviewItem,
        slideIndex: nextPreviewItem
          ? Math.min(prevPreview.slideIndex, Math.max(0, nextPreviewItem.slides.length - 1))
          : prevPreview.slideIndex,
      };
      previewStateRef.current = nextPreviewState;
      setPreviewState(nextPreviewState);

      if (options?.syncLive !== false && !liveStateRef.current.isLiveLocked) {
        if (safeLiveGuardActiveRef.current) {
          markSafeLivePendingChange('Gaya Teks Sementara');
          notifySafeLiveHeld(
            'Mode Aman Ibadah: Gaya teks sementara hanya tampil di Preview. Klik "Kirim Gaya ke Live" jika siap.'
          );
        } else {
          const prevLiveSnapshot = liveStateRef.current;
          const nextLiveTyp = normalizeStableTypography({
            ...prevLiveSnapshot.typography,
            ...patch,
          });
          const nextLiveItem = prevLiveSnapshot.item
            ? reflowTemporarySongItem(prevLiveSnapshot.item, nextLiveTyp)
            : null;
          const livePatch: Partial<LiveState> = {
            typography: nextLiveTyp,
            item: nextLiveItem,
            slideIndex: nextLiveItem
              ? Math.min(
                  prevLiveSnapshot.slideIndex,
                  Math.max(0, nextLiveItem.slides.length - 1)
                )
              : prevLiveSnapshot.slideIndex,
          };
          const nextHistory = pushLiveUndoSnapshot(
            liveUndoStackRef.current,
            prevLiveSnapshot,
            livePatch,
            LIVE_UNDO_MAX_HISTORY
          );
          if (nextHistory !== liveUndoStackRef.current) {
            liveUndoStackRef.current = nextHistory;
            setLiveUndoStack(nextHistory);
          }
          const optimisticLive: LiveState = {
            ...prevLiveSnapshot,
            ...livePatch,
            updatedAt: new Date().toISOString(),
          };
          liveStateRef.current = optimisticLive;
          setLiveState(optimisticLive);
          channelRef.current?.postMessage({ type: 'live:update', payload: optimisticLive });
          void syncTauriLiveState(optimisticLive);
          pendingTempLivePatchRef.current = livePatch;

          if (typeof window !== 'undefined') {
            if (tempLivePersistTimerRef.current !== null) {
              window.clearTimeout(tempLivePersistTimerRef.current);
            }
            tempLivePersistTimerRef.current = window.setTimeout(() => {
              tempLivePersistTimerRef.current = null;
              const pendingPatch = pendingTempLivePatchRef.current;
              pendingTempLivePatchRef.current = null;
              if (
                pendingPatch &&
                !liveStateRef.current.isLiveLocked &&
                !safeLiveGuardActiveRef.current
              ) {
                void api
                  .updateLiveState(pendingPatch)
                  .then((updated) => {
                    scheduleLiveStorageSync(updated);
                  })
                  .catch(() => {});
              }
            }, 140);
          }
        }
      }
    },
    [markSafeLivePendingChange, notifySafeLiveHeld, scheduleLiveStorageSync]
  );

  const resetTemporaryTypography = useCallback(
    (options?: { syncLive?: boolean }) => {
      const baseGlobalTyp = normalizeStableTypography(settingsRef.current.typography);
      const restoreItemAndTyp = (
        it: PlaylistItem | null,
        currentTyp: TypographyConfig
      ): { item: PlaylistItem | null; typography: TypographyConfig } => {
        const restoredTyp = isIndependentScheduleType(it?.type)
          ? normalizeStableTypography({
              ...loadDefaultScheduleTypography(),
              ...(it?.customTypography || {}),
            })
          : it?.customTypography
          ? normalizeStableTypography({ ...baseGlobalTyp, ...it.customTypography })
          : baseGlobalTyp;
        if (
          !it ||
          it.type !== 'song' ||
          !it.rawLyrics?.trim() ||
          (currentTyp.displayMode === restoredTyp.displayMode &&
            currentTyp.longTextPolicy === restoredTyp.longTextPolicy)
        ) {
          return { item: it, typography: restoredTyp };
        }
        const reflowed = generateSlidesFromLyrics(
          it.rawLyrics,
          restoredTyp.displayMode,
          restoredTyp.longTextPolicy
        ).map((sl) => ({
          ...sl,
          backgroundType: it.backgroundType,
          backgroundUrl: it.backgroundUrl,
          motionPreset: it.motionPreset,
          motionConfig: it.motionConfig,
          customMotionPalette: it.customMotionPalette,
          backgroundColor: it.backgroundColor,
        }));
        return {
          item: { ...it, slides: reflowed },
          typography: restoredTyp,
        };
      };

      hasTemporaryTypographyOverrideRef.current = false;
      setHasTemporaryTypographyOverride(false);

      const prevPreview = previewStateRef.current;
      const restoredPreview = restoreItemAndTyp(prevPreview.item, prevPreview.typography);
      const nextPreview: PreviewState = {
        ...prevPreview,
        item: restoredPreview.item,
        typography: restoredPreview.typography,
        slideIndex: restoredPreview.item
          ? Math.min(prevPreview.slideIndex, Math.max(0, restoredPreview.item.slides.length - 1))
          : prevPreview.slideIndex,
      };
      previewStateRef.current = nextPreview;
      setPreviewState(nextPreview);

      if (
        options?.syncLive !== false &&
        !liveStateRef.current.isLiveLocked &&
        !safeLiveGuardActiveRef.current
      ) {
        const prevLive = liveStateRef.current;
        const restoredLive = restoreItemAndTyp(prevLive.item, prevLive.typography);
        void updateLive({
          item: restoredLive.item,
          typography: restoredLive.typography,
          slideIndex: restoredLive.item
            ? Math.min(prevLive.slideIndex, Math.max(0, restoredLive.item.slides.length - 1))
            : prevLive.slideIndex,
        });
      }
      notify('Gaya teks sementara dikembalikan ke pengaturan default tema.');
    },
    [notify, updateLive]
  );

  const updateGlobalTypography = useCallback(
    async (
      patch: Partial<TypographyConfig>,
      options?: { syncLive?: boolean; syncDefaultTheme?: boolean }
    ) => {
      if (hasTemporaryTypographyOverrideRef.current) {
        hasTemporaryTypographyOverrideRef.current = false;
        setHasTemporaryTypographyOverride(false);
      }
      const currentSettings = settingsRef.current;
      const nextTyp = normalizeStableTypography({
        ...currentSettings.typography,
        ...patch,
      });

      const nextSettings: AppSettings = {
        ...currentSettings,
        typography: nextTyp,
      };
      settingsRef.current = nextSettings;
      setSettings(nextSettings);
      setLastSavedAt(new Date().toISOString());
      postSettingsToDisplays(nextSettings);
      pendingTypoPersistRef.current.settings = nextSettings;

      const reflowWithPatch = (it: PlaylistItem, applyPatchIfCustom: boolean): PlaylistItem => {
        if (it.type !== 'song' || !it.rawLyrics?.trim()) return it;
        const itemTyp = it.customTypography
          ? normalizeStableTypography(
              applyPatchIfCustom
                ? { ...nextTyp, ...it.customTypography, ...patch }
                : { ...nextTyp, ...it.customTypography }
            )
          : nextTyp;
        const reflowed = generateSlidesFromLyrics(
          it.rawLyrics,
          itemTyp.displayMode,
          itemTyp.longTextPolicy
        ).map((sl) => ({
          ...sl,
          backgroundType: it.backgroundType,
          backgroundUrl: it.backgroundUrl,
          motionPreset: it.motionPreset,
          customMotionPalette: it.customMotionPalette,
          backgroundColor: it.backgroundColor,
        }));
        return {
          ...it,
          customTypography: it.customTypography ? itemTyp : undefined,
          slides: reflowed,
        };
      };

      const activePreviewId = previewState.item?.id;
      const previewIsSchedule = Boolean(
        previewState.item && isIndependentScheduleType(previewState.item.type)
      );
      const nextPreviewItem = previewState.item
        ? reflowWithPatch(previewState.item, !previewIsSchedule)
        : null;
      const nextPreviewTyp: TypographyConfig = previewIsSchedule
        ? previewState.typography
        : nextPreviewItem?.customTypography
        ? normalizeStableTypography({ ...nextTyp, ...nextPreviewItem.customTypography })
        : nextTyp;

      setPreviewState((prev) => {
        if (prev.item && isIndependentScheduleType(prev.item.type)) {
          return prev;
        }
        const updatedItem = prev.item ? reflowWithPatch(prev.item, true) : null;
        return {
          ...prev,
          typography: updatedItem?.customTypography
            ? normalizeStableTypography({ ...nextTyp, ...updatedItem.customTypography })
            : nextTyp,
          item: updatedItem,
          slideIndex: updatedItem
            ? Math.min(prev.slideIndex, Math.max(0, updatedItem.slides.length - 1))
            : prev.slideIndex,
        };
      });

      setEditorState((prev) => {
        const nextEdTyp = normalizeStableTypography({ ...prev.typography, ...patch });
        const nextSlides = prev.rawLyrics?.trim()
          ? generateSlidesFromLyrics(
              prev.rawLyrics,
              nextEdTyp.displayMode,
              nextEdTyp.longTextPolicy,
              prev.backgroundType === 'image' || prev.backgroundType === 'video'
                ? prev.backgroundUrl
                : undefined,
              prev.backgroundType
            )
          : prev.slides;
        return {
          ...prev,
          typography: nextEdTyp,
          slides: nextSlides,
          selectedSlideIndex: Math.min(
            prev.selectedSlideIndex,
            Math.max(0, nextSlides.length - 1)
          ),
        };
      });

      if (playlist.length > 0) {
        const nextPlaylist = playlist.map((it) => {
          const isMatchedPreview = activePreviewId && it.id === activePreviewId;
          return reflowWithPatch(it, Boolean(isMatchedPreview));
        });
        setPlaylist(nextPlaylist);
        channelRef.current?.postMessage({ type: 'playlist:update', payload: nextPlaylist });
        pendingTypoPersistRef.current.playlist = nextPlaylist;
      }

      if (options?.syncLive !== false && !liveStateRef.current.isLiveLocked) {
        if (safeLiveGuardActiveRef.current) {
          markSafeLivePendingChange('Gaya Teks & Font');
          notifySafeLiveHeld(
            'Mode Aman Ibadah: Perubahan gaya teks hanya tampil di Preview. Klik "Kirim Gaya ke Live" jika siap.'
          );
        } else {
          const prevLiveSnapshot = liveStateRef.current;
          const currentLiveItem = prevLiveSnapshot.item;
          const liveIsSchedule = Boolean(
            currentLiveItem && isIndependentScheduleType(currentLiveItem.type)
          );
          const nextLiveItem = currentLiveItem
            ? reflowWithPatch(
                currentLiveItem,
                !liveIsSchedule &&
                  (Boolean(activePreviewId && currentLiveItem.id === activePreviewId) ||
                    !currentLiveItem.customTypography)
              )
            : null;
          const nextLiveTyp: TypographyConfig = liveIsSchedule
            ? prevLiveSnapshot.typography
            : nextLiveItem?.customTypography
            ? normalizeStableTypography({ ...nextTyp, ...nextLiveItem.customTypography })
            : currentLiveItem?.id === activePreviewId && !previewIsSchedule
            ? nextPreviewTyp
            : nextTyp;
          const livePatch: Partial<LiveState> = {
            typography: nextLiveTyp,
            item: nextLiveItem,
            slideIndex: nextLiveItem
              ? Math.min(
                  prevLiveSnapshot.slideIndex,
                  Math.max(0, nextLiveItem.slides.length - 1)
                )
              : prevLiveSnapshot.slideIndex,
          };
          const nextHistory = pushLiveUndoSnapshot(
            liveUndoStackRef.current,
            prevLiveSnapshot,
            livePatch,
            LIVE_UNDO_MAX_HISTORY
          );
          if (nextHistory !== liveUndoStackRef.current) {
            liveUndoStackRef.current = nextHistory;
            setLiveUndoStack(nextHistory);
          }
          const optimisticLive: LiveState = {
            ...prevLiveSnapshot,
            ...livePatch,
            updatedAt: new Date().toISOString(),
          };
          liveStateRef.current = optimisticLive;
          setLiveState(optimisticLive);
          channelRef.current?.postMessage({ type: 'live:update', payload: optimisticLive });
          void syncTauriLiveState(optimisticLive);
          pendingTypoPersistRef.current.livePatch = livePatch;
        }
      }

      if (typeof window !== 'undefined') {
        if (typoPersistTimerRef.current !== null) {
          window.clearTimeout(typoPersistTimerRef.current);
        }
        typoPersistTimerRef.current = window.setTimeout(() => {
          typoPersistTimerRef.current = null;
          const pending = pendingTypoPersistRef.current;
          pendingTypoPersistRef.current = {};
          if (pending.settings) {
            persistFullSettingsLocally(pending.settings);
            void api.saveSettings(pending.settings).catch(() => {});
          }
          if (pending.playlist) {
            void api.updatePlaylist(pending.playlist).catch(() => {});
          }
          if (
            pending.livePatch &&
            !liveStateRef.current.isLiveLocked &&
            !safeLiveGuardActiveRef.current
          ) {
            void api
              .updateLiveState(pending.livePatch)
              .then((updated) => {
                scheduleLiveStorageSync(updated);
              })
              .catch(() => {});
          }
        }, 180);
      }
    },
    [markSafeLivePendingChange, notifySafeLiveHeld, playlist, previewState.item, scheduleLiveStorageSync]
  );

  const deleteTheme = useCallback(
    async (themeId: string) => {
      const nextCustom = (settings.customThemes || []).filter((t) => t.id !== themeId);
      const nextMap: Record<string, string> = {};
      for (const [songId, tId] of Object.entries(settings.songThemeMap || {})) {
        if (tId !== themeId) nextMap[songId] = tId;
      }
      const nextDefault =
        settings.defaultThemeId === themeId ? 'theme-motion-fire-rays' : settings.defaultThemeId;
      await updateSettings(
        {
          ...settings,
          customThemes: nextCustom,
          songThemeMap: nextMap,
          defaultThemeId: nextDefault,
        },
        { silent: true }
      );
      notify('Tema kustom dihapus.');
    },
    [notify, settings, updateSettings]
  );

  const resetBuiltInTheme = useCallback(
    async (themeId: string) => {
      const nextCustom = (settings.customThemes || []).filter((t) => t.id !== themeId);
      const nextThemes = mergeWithBuiltInThemes(nextCustom);
      const originalBuiltIn = getThemeById(nextThemes, themeId);
      if (!originalBuiltIn) return;
      const isDefault = settings.defaultThemeId === themeId;
      const nextTyp = isDefault
        ? normalizeStableTypography({ ...settings.typography, ...originalBuiltIn.typography })
        : settings.typography;
      await updateSettings(
        {
          ...settings,
          customThemes: nextCustom,
          typography: nextTyp,
        },
        { silent: true }
      );
      if (isDefault) {
        await updateGlobalTypography(nextTyp, { syncLive: true });
      }
      notify(`Tema "${originalBuiltIn.name}" dikembalikan ke setelan bawaan.`);
    },
    [notify, settings, updateGlobalTypography, updateSettings]
  );

  const saveTheme = useCallback(
    async (theme: WorshipTheme, setAsDefaultAll = false) => {
      if (hasTemporaryTypographyOverrideRef.current) {
        hasTemporaryTypographyOverrideRef.current = false;
        setHasTemporaryTypographyOverride(false);
      }
      const now = new Date().toISOString();
      const updatedTheme: WorshipTheme = {
        ...theme,
        createdAt: theme.createdAt || now,
        typography: normalizeStableTypography(theme.typography),
        updatedAt: now,
      };
      const existingCustom = settings.customThemes || [];
      const existsIdx = existingCustom.findIndex((t) => t.id === updatedTheme.id);
      const nextCustom =
        existsIdx >= 0
          ? existingCustom.map((t) => (t.id === updatedTheme.id ? updatedTheme : t))
          : [updatedTheme, ...existingCustom];
      const shouldBeDefault = setAsDefaultAll || settings.defaultThemeId === updatedTheme.id;
      const themeScalingMode =
        updatedTheme.typography.textScalingMode ??
        (updatedTheme.typography.autoFitFullScreen ? 'fill' : 'consistent');
      const nextTyp: TypographyConfig = shouldBeDefault
        ? normalizeStableTypography({
            ...settings.typography,
            ...updatedTheme.typography,
            textScalingMode: themeScalingMode,
            autoFitFullScreen: themeScalingMode === 'fill',
          })
        : settings.typography;
      const nextSettings: AppSettings = {
        ...settings,
        customThemes: nextCustom,
        defaultThemeId: setAsDefaultAll ? updatedTheme.id : settings.defaultThemeId,
        typography: nextTyp,
        songThemeMap: setAsDefaultAll ? {} : settings.songThemeMap,
      };
      settingsRef.current = nextSettings;
      setSettings(nextSettings);
      persistFullSettingsLocally(nextSettings);
      setLastSavedAt(now);
      await api.saveSettings(nextSettings);
      postSettingsToDisplays(nextSettings);

      const songOverrides = nextSettings.songThemeMap || {};
      const shouldRefreshItem = (it: PlaylistItem | null | undefined) => {
        if (!it || it.type !== 'song') return false;
        if (setAsDefaultAll) return true;
        const explicitId = it.sourceId ? songOverrides[it.sourceId] : undefined;
        if (explicitId === updatedTheme.id || it.themeId === updatedTheme.id) return true;
        return shouldBeDefault && !explicitId;
      };

      const isBoundToGlobal = (it: PlaylistItem) => {
        if (setAsDefaultAll) return true;
        const explicitId = it.sourceId ? songOverrides[it.sourceId] : undefined;
        return shouldBeDefault && !explicitId;
      };

      setPreviewState((prev) => {
        if (!shouldRefreshItem(prev.item)) {
          return shouldBeDefault && !prev.item ? { ...prev, typography: nextTyp } : prev;
        }
        const updatedItem = applyThemeToPlaylistItem(prev.item!, updatedTheme, {
          inheritGlobalTypography: isBoundToGlobal(prev.item!),
        });
        return {
          ...prev,
          item: updatedItem,
          slideIndex: Math.min(prev.slideIndex, Math.max(0, updatedItem.slides.length - 1)),
          typography: isBoundToGlobal(prev.item!) ? nextTyp : updatedTheme.typography,
        };
      });

      if (playlist.some((it) => shouldRefreshItem(it))) {
        const nextPl = playlist.map((it) =>
          shouldRefreshItem(it)
            ? applyThemeToPlaylistItem(it, updatedTheme, {
                inheritGlobalTypography: isBoundToGlobal(it),
              })
            : it
        );
        await setPlaylistAndSync(nextPl);
      }

      if (!liveStateRef.current.isLiveLocked) {
        if (safeLiveGuardActiveRef.current) {
          markSafeLivePendingChange(`Tema "${updatedTheme.name}"`);
        } else if (shouldRefreshItem(liveStateRef.current.item)) {
          const currentLive = liveStateRef.current.item!;
          const updatedLive = applyThemeToPlaylistItem(currentLive, updatedTheme, {
            inheritGlobalTypography: isBoundToGlobal(currentLive),
          });
          await updateLive({
            item: updatedLive,
            slideIndex: Math.min(
              liveStateRef.current.slideIndex,
              Math.max(0, updatedLive.slides.length - 1)
            ),
            typography: isBoundToGlobal(currentLive) ? nextTyp : updatedTheme.typography,
          });
        } else if (shouldBeDefault && !liveStateRef.current.item) {
          await updateLive({ typography: nextTyp });
        }
      }

      notify(
        safeLiveGuardActiveRef.current
          ? `Tema "${updatedTheme.name}" tersimpan di Preview (Mode Aman Ibadah menahan perubahan ke Live).`
          : setAsDefaultAll
          ? `Tema "${updatedTheme.name}" tersimpan & diterapkan sebagai Default Semua Lagu.`
          : `Tema "${updatedTheme.name}" tersimpan.`
      );
    },
    [
      applyThemeToPlaylistItem,
      markSafeLivePendingChange,
      notify,
      playlist,
      setPlaylistAndSync,
      settings,
      updateLive,
    ]
  );

  const saveImportedThemes = useCallback(
    async (importedThemes: WorshipTheme[]) => {
      if (importedThemes.length === 0) return;
      const now = new Date().toISOString();
      const normalized = importedThemes.map((t) => ({
        ...t,
        isBuiltIn: false,
        typography: normalizeStableTypography(t.typography),
        updatedAt: now,
      }));
      const currentCustom = settingsRef.current.customThemes || [];
      const incomingIds = new Set(normalized.map((t) => t.id));
      const nextCustom = [...normalized, ...currentCustom.filter((t) => !incomingIds.has(t.id))];
      const nextSettings: AppSettings = {
        ...settingsRef.current,
        customThemes: nextCustom,
      };
      settingsRef.current = nextSettings;
      setSettings(nextSettings);
      persistFullSettingsLocally(nextSettings);
      setLastSavedAt(now);
      await api.saveSettings(nextSettings);
      postSettingsToDisplays(nextSettings);
      notify(
        normalized.length === 1
          ? `Tema "${normalized[0].name}" berhasil diimpor & disimpan.`
          : `${normalized.length} tema & gaya Motion Lyric berhasil diimpor.`
      );
    },
    [notify]
  );

  const applyThemeToAllSongs = useCallback(
    async (themeId: string) => {
      if (hasTemporaryTypographyOverrideRef.current) {
        hasTemporaryTypographyOverrideRef.current = false;
        setHasTemporaryTypographyOverride(false);
      }
      const theme = getThemeById(themes, themeId) || themes[0];
      const themeScalingMode =
        theme.typography.textScalingMode ??
        (theme.typography.autoFitFullScreen ? 'fill' : 'consistent');
      const nextTyp: TypographyConfig = normalizeStableTypography({
        ...settings.typography,
        ...theme.typography,
        textScalingMode: themeScalingMode,
        autoFitFullScreen: themeScalingMode === 'fill',
      });
      const nextSettings: AppSettings = {
        ...settings,
        defaultThemeId: theme.id,
        typography: nextTyp,
        songThemeMap: {},
      };
      settingsRef.current = nextSettings;
      setSettings(nextSettings);
      persistFullSettingsLocally(nextSettings);
      setLastSavedAt(new Date().toISOString());
      await api.saveSettings(nextSettings);
      postSettingsToDisplays(nextSettings);

      const applyDefault = (it: PlaylistItem) =>
        applyThemeToPlaylistItem(it, theme, { inheritGlobalTypography: true });

      setPreviewState((prev) => {
        if (!prev.item) {
          return { ...prev, typography: nextTyp };
        }
        if (prev.item.type !== 'song') {
          return prev;
        }
        // Keep Playlist-only custom themed items intact when changing the global Default Theme
        if (prev.item.playlistThemeOverride) {
          return prev;
        }
        const updated = applyDefault(prev.item);
        return {
          ...prev,
          item: updated,
          slideIndex: Math.min(prev.slideIndex, Math.max(0, updated.slides.length - 1)),
          typography: nextTyp,
        };
      });

      setEditorState((prev) => {
        const bgType: EditorState['backgroundType'] =
          theme.backgroundType === 'video'
            ? 'video'
            : theme.backgroundType === 'color'
            ? 'color'
            : 'image';
        const bgUrl =
          theme.backgroundType === 'image' || theme.backgroundType === 'video'
            ? theme.backgroundUrl || prev.backgroundUrl
            : prev.backgroundUrl;
        const slides = prev.rawLyrics?.trim()
          ? generateSlidesFromLyrics(
              prev.rawLyrics,
              nextTyp.displayMode,
              nextTyp.longTextPolicy,
              theme.backgroundType === 'image' || theme.backgroundType === 'video'
                ? theme.backgroundUrl
                : undefined,
              bgType
            ).map((sl) => ({
              ...sl,
              backgroundType: theme.backgroundType,
              backgroundUrl:
                theme.backgroundType === 'image' || theme.backgroundType === 'video'
                  ? theme.backgroundUrl
                  : undefined,
              motionPreset:
                theme.backgroundType === 'motion' ? theme.motionPreset || 'fire_rays' : undefined,
              motionConfig:
                theme.backgroundType === 'motion' ? theme.motionConfig : undefined,
              customMotionPalette:
                theme.backgroundType === 'motion' ? theme.customMotionPalette : undefined,
              backgroundColor:
                theme.backgroundType === 'color' ? theme.backgroundColor || '#090D1F' : undefined,
            }))
          : prev.slides;
        return {
          ...prev,
          typography: nextTyp,
          backgroundType: bgType,
          backgroundUrl: bgUrl,
          slides,
          selectedSlideIndex: Math.min(prev.selectedSlideIndex, Math.max(0, slides.length - 1)),
        };
      });

      if (playlist.length > 0) {
        const nextPl = playlist.map((it) =>
          it.type === 'song' && !it.playlistThemeOverride ? applyDefault(it) : it
        );
        await setPlaylistAndSync(nextPl);
      }

      if (!liveStateRef.current.isLiveLocked) {
        if (safeLiveGuardActiveRef.current) {
          markSafeLivePendingChange(`Tema Default "${theme.name}"`);
        } else if (
          liveStateRef.current.item?.type === 'song' &&
          !liveStateRef.current.item.playlistThemeOverride
        ) {
          const updatedLive = applyDefault(liveStateRef.current.item);
          await updateLive({
            item: updatedLive,
            slideIndex: Math.min(
              liveStateRef.current.slideIndex,
              Math.max(0, updatedLive.slides.length - 1)
            ),
            typography: nextTyp,
          });
        } else if (!liveStateRef.current.item) {
          await updateLive({ typography: nextTyp });
        }
      }

      const preservedCount = playlist.filter((it) => it.playlistThemeOverride).length;
      notify(
        safeLiveGuardActiveRef.current
          ? `Tema "${theme.name}" diterapkan ke Preview & Jadwal (Mode Aman Ibadah: Live tidak terganggu).`
          : preservedCount > 0
          ? `Tema "${theme.name}" jadi Default Semua Lagu (${preservedCount} tema khusus Playlist tetap dipertahankan).`
          : `Tema "${theme.name}" diterapkan sebagai Default Semua Lagu.`
      );
    },
    [
      applyThemeToPlaylistItem,
      markSafeLivePendingChange,
      notify,
      playlist,
      setPlaylistAndSync,
      settings,
      themes,
      updateLive,
    ]
  );

  const applyThemeToSong = useCallback(
    async (songId: string, themeId: string | null) => {
      const nextMap = { ...(settings.songThemeMap || {}) };
      if (themeId) {
        nextMap[songId] = themeId;
      } else {
        delete nextMap[songId];
      }
      const nextSettings: AppSettings = {
        ...settings,
        songThemeMap: nextMap,
      };
      await updateSettings(nextSettings, { silent: true });

      const nextThemes = mergeWithBuiltInThemes(nextSettings.customThemes);
      const resolvedTheme =
        getThemeById(nextThemes, themeId || nextSettings.defaultThemeId) || nextThemes[0];
      const inheritGlobal = !themeId;
      const effectiveTyp = inheritGlobal
        ? normalizeStableTypography(nextSettings.typography)
        : normalizeStableTypography({ ...nextSettings.typography, ...resolvedTheme.typography });

      const matchesSong = (it: PlaylistItem | null | undefined) =>
        Boolean(it && (it.sourceId === songId || it.id === songId || it.id === `song-${songId}`));

      setPreviewState((prev) => {
        if (matchesSong(prev.item)) {
          return {
            ...prev,
            item: applyThemeToPlaylistItem(prev.item!, resolvedTheme, {
              inheritGlobalTypography: inheritGlobal,
            }),
            typography: effectiveTyp,
          };
        }
        return prev;
      });

      if (playlist.some((it) => matchesSong(it))) {
        const nextPl = playlist.map((it) =>
          matchesSong(it)
            ? applyThemeToPlaylistItem(it, resolvedTheme, {
                inheritGlobalTypography: inheritGlobal,
              })
            : it
        );
        await setPlaylistAndSync(nextPl);
      }

      if (!liveStateRef.current.isLiveLocked && matchesSong(liveStateRef.current.item)) {
        if (safeLiveGuardActiveRef.current) {
          markSafeLivePendingChange(`Tema Lagu "${resolvedTheme.name}"`);
        } else {
          await updateLive({
            item: applyThemeToPlaylistItem(liveStateRef.current.item!, resolvedTheme, {
              inheritGlobalTypography: inheritGlobal,
            }),
            typography: effectiveTyp,
          });
        }
      }

      notify(
        safeLiveGuardActiveRef.current
          ? `Tema "${resolvedTheme.name}" diterapkan di Preview saja (Mode Aman Ibadah aktif).`
          : themeId
          ? `Tema "${resolvedTheme.name}" diterapkan khusus untuk lagu terpilih.`
          : 'Lagu dikembalikan ke Tema Default.'
      );
    },
    [
      applyThemeToPlaylistItem,
      markSafeLivePendingChange,
      notify,
      playlist,
      setPlaylistAndSync,
      settings,
      updateLive,
      updateSettings,
    ]
  );

  // Apply a theme strictly to specific Playlist item(s) ONLY — never modifies global defaultThemeId or songThemeMap!
  const applyThemeToPlaylistItems = useCallback(
    async (itemIds: string[], themeId: string) => {
      const idSet = new Set(itemIds.filter(Boolean));
      if (idSet.size === 0) return;
      const targetTheme = getThemeById(themes, themeId);
      if (!targetTheme) return;

      const effectiveTyp = normalizeStableTypography({
        ...settingsRef.current.typography,
        ...targetTheme.typography,
      });

      let appliedCount = 0;
      let singleTitle = '';
      const updatedMap = new Map<string, PlaylistItem>();
      const nextPl = playlist.map((it) => {
        if (!idSet.has(it.id)) return it;
        appliedCount += 1;
        singleTitle = it.title;
        const styled: PlaylistItem = {
          ...applyThemeToPlaylistItem(it, targetTheme, { inheritGlobalTypography: false }),
          playlistThemeOverride: true,
        };
        updatedMap.set(it.id, styled);
        return styled;
      });

      if (appliedCount === 0) return;
      await setPlaylistAndSync(nextPl);

      // Keep Preview synced immediately if one of the updated items is currently in Preview
      setPreviewState((prev) => {
        if (!prev.item || !updatedMap.has(prev.item.id)) return prev;
        const updated = updatedMap.get(prev.item.id)!;
        const resolvedTyp = updated.customTypography
          ? normalizeStableTypography({ ...prev.typography, ...updated.customTypography })
          : isIndependentScheduleType(updated.type)
          ? prev.typography
          : effectiveTyp;
        return {
          ...prev,
          item: updated,
          slideIndex: Math.min(prev.slideIndex, Math.max(0, updated.slides.length - 1)),
          typography: resolvedTyp,
        };
      });

      // Keep Live synced if the updated item is currently Live (unless Live Lock or Safe Live Guard is active)
      const currentLiveItem = liveStateRef.current.item;
      if (!liveStateRef.current.isLiveLocked && currentLiveItem && updatedMap.has(currentLiveItem.id)) {
        if (safeLiveGuardActiveRef.current) {
          markSafeLivePendingChange(`Tema Khusus Playlist "${targetTheme.name}"`);
        } else {
          const updatedLive = updatedMap.get(currentLiveItem.id)!;
          const resolvedLiveTyp = updatedLive.customTypography
            ? normalizeStableTypography({
                ...liveStateRef.current.typography,
                ...updatedLive.customTypography,
              })
            : isIndependentScheduleType(updatedLive.type)
            ? liveStateRef.current.typography
            : effectiveTyp;
          await updateLive({
            item: updatedLive,
            slideIndex: Math.min(
              liveStateRef.current.slideIndex,
              Math.max(0, updatedLive.slides.length - 1)
            ),
            typography: resolvedLiveTyp,
          });
        }
      }

      notify(
        appliedCount === 1
          ? `Tema "${targetTheme.name}" diterapkan khusus untuk "${singleTitle}" di Playlist (Tema Default tetap aman).`
          : `Tema "${targetTheme.name}" diterapkan khusus ke ${appliedCount} item Playlist (Tema Default tetap aman).`
      );
    },
    [
      applyThemeToPlaylistItem,
      markSafeLivePendingChange,
      notify,
      playlist,
      setPlaylistAndSync,
      themes,
      updateLive,
    ]
  );

  // Reset specific Playlist item(s)' custom themes back to their category default without cross-contaminating Song defaults
  const resetPlaylistItemsThemeToDefault = useCallback(
    async (itemIds: string[]) => {
      const idSet = new Set(itemIds.filter(Boolean));
      if (idSet.size === 0) return;
      const currentSettings = settingsRef.current;
      const defaultT = getThemeById(themes, currentSettings.defaultThemeId) || themes[0];
      const defaultTyp = normalizeStableTypography(currentSettings.typography);

      let resetCount = 0;
      let singleTitle = '';
      const restoredMap = new Map<string, PlaylistItem>();
      const nextPl = playlist.map((it) => {
        if (!idSet.has(it.id)) return it;
        resetCount += 1;
        singleTitle = it.title;
        if (isIndependentScheduleType(it.type)) {
          const schedTyp = normalizeStableTypography(loadDefaultScheduleTypography());
          const defaultSchedBg = getDefaultBackgroundForScheduleKind(it.type);
          const restoredSched: PlaylistItem = {
            ...it,
            themeId: undefined,
            playlistThemeOverride: false,
            backgroundType: 'image',
            backgroundUrl: defaultSchedBg,
            motionPreset: undefined,
            motionConfig: undefined,
            customMotionPalette: undefined,
            backgroundColor: undefined,
            customTypography: schedTyp,
            slides: (it.slides || []).map((sl) => ({
              ...sl,
              backgroundType: 'image',
              backgroundUrl: defaultSchedBg,
              motionPreset: undefined,
              motionConfig: undefined,
              customMotionPalette: undefined,
              backgroundColor: undefined,
            })),
          };
          restoredMap.set(it.id, restoredSched);
          return restoredSched;
        }
        if (it.type === 'media') {
          const restoredMedia: PlaylistItem = {
            ...it,
            themeId: undefined,
            playlistThemeOverride: false,
            customTypography: undefined,
            companionThemeId: undefined,
          };
          restoredMap.set(it.id, restoredMedia);
          return restoredMedia;
        }
        const restored: PlaylistItem = {
          ...applyThemeToPlaylistItem(it, defaultT, { inheritGlobalTypography: true }),
          playlistThemeOverride: false,
        };
        restoredMap.set(it.id, restored);
        return restored;
      });
      if (resetCount === 0) return;
      await setPlaylistAndSync(nextPl);

      setPreviewState((prev) => {
        if (!prev.item || !restoredMap.has(prev.item.id)) return prev;
        const restored = restoredMap.get(prev.item.id)!;
        const nextTyp = restored.customTypography
          ? normalizeStableTypography({ ...defaultTyp, ...restored.customTypography })
          : defaultTyp;
        return {
          ...prev,
          item: restored,
          slideIndex: Math.min(prev.slideIndex, Math.max(0, restored.slides.length - 1)),
          typography: nextTyp,
        };
      });

      const currentLive = liveStateRef.current.item;
      if (!liveStateRef.current.isLiveLocked && currentLive && restoredMap.has(currentLive.id)) {
        const restored = restoredMap.get(currentLive.id)!;
        const nextLiveTyp = restored.customTypography
          ? normalizeStableTypography({ ...defaultTyp, ...restored.customTypography })
          : defaultTyp;
        if (safeLiveGuardActiveRef.current) {
          markSafeLivePendingChange(`Reset Tema Default "${restored.title}"`);
        } else {
          await updateLive({
            item: restored,
            slideIndex: Math.min(
              liveStateRef.current.slideIndex,
              Math.max(0, restored.slides.length - 1)
            ),
            typography: nextLiveTyp,
          });
        }
      }

      notify(
        resetCount === 1
          ? `"${singleTitle}" dikembalikan ke pengaturan default kategorinya.`
          : `${resetCount} item Playlist dikembalikan ke pengaturan default kategorinya.`
      );
    },
    [
      applyThemeToPlaylistItem,
      markSafeLivePendingChange,
      notify,
      playlist,
      setPlaylistAndSync,
      themes,
      updateLive,
    ]
  );

  // Reset a single Playlist item's custom theme back to the global Default Theme
  const resetPlaylistItemThemeToDefault = useCallback(
    async (itemId: string) => {
      await resetPlaylistItemsThemeToDefault([itemId]);
    },
    [resetPlaylistItemsThemeToDefault]
  );

  const updateLogoConfig = useCallback(
    async (patch: Partial<LogoScreenConfig>) => {
      const nextLogo: LogoScreenConfig = {
        ...DEFAULT_LOGO_CONFIG,
        ...(settings.logo || {}),
        ...patch,
      };
      const nextSettings: AppSettings = {
        ...settings,
        general: {
          ...settings.general,
          churchName: nextLogo.title || settings.general.churchName,
        },
        logo: nextLogo,
      };
      await updateSettings(nextSettings, { silent: true });
      notify('Tampilan Layar Logo (G) diperbarui & tersimpan.');
    },
    [notify, settings, updateSettings]
  );

  const updateBibleTypography = useCallback(
    async (patch: Partial<BibleTypographyConfig>) => {
      const nextBibleTyp: BibleTypographyConfig = {
        ...DEFAULT_BIBLE_TYPOGRAPHY,
        ...(settings.bibleTypography || {}),
        ...patch,
      };
      const nextSettings: AppSettings = {
        ...settings,
        bibleTypography: nextBibleTyp,
      };
      await updateSettings(nextSettings, { silent: true });
      if (safeLiveGuardActiveRef.current) {
        markSafeLivePendingChange('Gaya Teks Alkitab');
        notifySafeLiveHeld(
          'Mode Aman Ibadah: Gaya Alkitab hanya berubah di Preview. Klik "Kirim Gaya ke Live" jika siap.'
        );
      }
    },
    [markSafeLivePendingChange, notifySafeLiveHeld, settings, updateSettings]
  );

  const saveBibleTheme = useCallback(
    async (theme: BibleThemePreset, applyNow = true) => {
      const normalizedConfig: BibleTypographyConfig = {
        ...DEFAULT_BIBLE_TYPOGRAPHY,
        ...theme.config,
        themeId: theme.id,
      };
      const preparedTheme: BibleThemePreset = {
        ...theme,
        previewGradient: theme.previewGradient || buildBibleThemePreviewGradient(normalizedConfig),
        config: normalizedConfig,
      };
      const existingCustom = settings.customBibleThemes || [];
      const existsIdx = existingCustom.findIndex((t) => t.id === preparedTheme.id);
      const nextCustom =
        existsIdx >= 0
          ? existingCustom.map((t) => (t.id === preparedTheme.id ? preparedTheme : t))
          : [preparedTheme, ...existingCustom];
      const shouldApply =
        applyNow || settings.bibleTypography?.themeId === preparedTheme.id;
      await updateSettings(
        {
          ...settings,
          customBibleThemes: nextCustom,
          bibleTypography: shouldApply ? normalizedConfig : settings.bibleTypography,
        },
        { silent: true }
      );
      notify(`Tema Alkitab "${preparedTheme.name}" tersimpan.`);
    },
    [notify, settings, updateSettings]
  );

  const deleteBibleTheme = useCallback(
    async (themeId: string) => {
      const nextCustom = (settings.customBibleThemes || []).filter((t) => t.id !== themeId);
      const mergedNext = mergeWithBuiltInBibleThemes(nextCustom);
      const activeDeleted = settings.bibleTypography?.themeId === themeId;
      const fallbackConfig = activeDeleted
        ? { ...(mergedNext[0]?.config || DEFAULT_BIBLE_TYPOGRAPHY) }
        : settings.bibleTypography;
      await updateSettings(
        {
          ...settings,
          customBibleThemes: nextCustom,
          bibleTypography: fallbackConfig,
        },
        { silent: true }
      );
      notify('Tema Alkitab kustom dihapus.');
    },
    [notify, settings, updateSettings]
  );

  const resetBuiltInBibleTheme = useCallback(
    async (themeId: string) => {
      const nextCustom = (settings.customBibleThemes || []).filter((t) => t.id !== themeId);
      const nextMerged = mergeWithBuiltInBibleThemes(nextCustom);
      const original = getBibleThemeById(nextMerged, themeId);
      if (!original) return;
      const isCurrent = settings.bibleTypography?.themeId === themeId;
      await updateSettings(
        {
          ...settings,
          customBibleThemes: nextCustom,
          bibleTypography: isCurrent ? { ...original.config } : settings.bibleTypography,
        },
        { silent: true }
      );
      notify(`Tema Alkitab "${original.name}" dikembalikan ke setelan bawaan.`);
    },
    [notify, settings, updateSettings]
  );

  const openSettingsSection = useCallback((section: string) => {
    setRequestedSettingsSection(section);
    setActivePage('settings');
  }, []);

  const clearRequestedSettingsSection = useCallback(() => {
    setRequestedSettingsSection(null);
  }, []);

  const autoSaveEnabled = settings.general.autoSaveEnabled !== false;

  const setAutoSaveEnabled = useCallback(
    async (enabled: boolean) => {
      const nextSettings: AppSettings = {
        ...settings,
        general: {
          ...settings.general,
          autoSaveEnabled: enabled,
        },
      };
      await updateSettings(nextSettings, { silent: true });
      notify(enabled ? 'Auto Save diaktifkan.' : 'Auto Save dimatikan (gunakan tombol Simpan).');
    },
    [notify, settings, updateSettings]
  );

  const saveAllState = useCallback(
    async (silent = false) => {
      persistFullSettingsLocally(settings);
      await api.saveSettings(settings);
      await api.updatePlaylist(playlist);
      channelRef.current?.postMessage({ type: 'settings:update', payload: settings });
      setLastSavedAt(new Date().toISOString());
      if (!silent) {
        notify('Semua pengaturan, tema, jadwal, dan gaya teks berhasil disimpan.');
      }
    },
    [notify, playlist, settings]
  );

  const refreshAllState = useCallback(async () => {
    try {
      const [pres, remoteSettings] = await Promise.all([
        api.getPresentationState().catch(() => null),
        api.getSettings().catch(() => null),
      ]);
      if (remoteSettings && remoteSettings.general) {
        const localSaved = loadInitialSettingsClient();
        const merged = deepMergeSettings(deepMergeSettings(DEFAULT_SETTINGS_CLIENT, remoteSettings), localSaved);
        persistFullSettingsLocally(merged);
        setSettings(merged);
        channelRef.current?.postMessage({ type: 'settings:update', payload: merged });
      }
      if (pres?.liveState && typeof pres.liveState === 'object') {
        setLiveState((prev) => ({ ...prev, ...pres.liveState }));
        liveStateRef.current = { ...liveStateRef.current, ...pres.liveState };
        channelRef.current?.postMessage({ type: 'live:update', payload: pres.liveState });
      }
      if (pres?.stageState && typeof pres.stageState === 'object') {
        setStageState((prev) => ({ ...prev, ...pres.stageState }));
        channelRef.current?.postMessage({ type: 'stage:update', payload: pres.stageState });
      }
      if (pres?.playlist && Array.isArray(pres.playlist)) {
        playlistRef.current = pres.playlist;
        setPlaylist(pres.playlist);
        channelRef.current?.postMessage({ type: 'playlist:update', payload: pres.playlist });
      }
      setRefreshNonce((n) => n + 1);
      notify('Data lagu, media, tema, dan pengaturan disegarkan.');
    } catch {
      setRefreshNonce((n) => n + 1);
      notify('Tampilan disegarkan.');
    }
  }, [notify]);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const lastAutoSavedSettingsRef = useRef<AppSettings>(settings);

  // Ensure Bible typography on Live projector is frozen even when Mode Aman Ibadah is restored on reload
  useEffect(() => {
    if (!safeLiveGuardActive) return;
    if (liveStateRef.current.bibleTypography) return;
    const frozenBible = settingsRef.current.bibleTypography
      ? { ...settingsRef.current.bibleTypography }
      : { ...DEFAULT_BIBLE_TYPOGRAPHY };
    const frozenLive: LiveState = {
      ...liveStateRef.current,
      bibleTypography: frozenBible,
    };
    liveStateRef.current = frozenLive;
    setLiveState(frozenLive);
  }, [safeLiveGuardActive]);

  // Background Auto-Save heartbeat when Auto Save is enabled (does not re-render tree when idle)
  useEffect(() => {
    if (!autoSaveEnabled) return;
    if (getCurrentViewMode() !== 'operator') return;
    const intervalMs = Math.max(15000, (settings.general.autoSaveIntervalSec || 20) * 1000);
    const timer = window.setInterval(() => {
      const latest = settingsRef.current;
      if (latest === lastAutoSavedSettingsRef.current) return;
      lastAutoSavedSettingsRef.current = latest;
      persistFullSettingsLocally(latest);
      void api.saveSettings(latest).catch(() => {});
      setLastSavedAt(new Date().toISOString());
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [autoSaveEnabled, settings.general.autoSaveIntervalSec]);

  const audioFadeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (audioFadeTimerRef.current !== null) {
        window.clearInterval(audioFadeTimerRef.current);
        audioFadeTimerRef.current = null;
      }
    };
  }, []);

  const fadeOutLiveAudio = useCallback(
    (durationSec = settings.media.fadeDurationSec || 3) => {
      if (liveStateRef.current.isLiveLocked) {
        notify('Live Output sedang terkunci (Locked). Buka kunci dengan tombol Locked atau tekan L.');
        return;
      }
      if (audioFadeTimerRef.current !== null) {
        window.clearInterval(audioFadeTimerRef.current);
        audioFadeTimerRef.current = null;
      }
      const startVol = liveStateRef.current.mediaVolume ?? 1;
      if (startVol <= 0.01) {
        void updateLive({ mediaVolume: 0 });
        return;
      }
      const steps = 12;
      const intervalMs = Math.max(80, Math.round((durationSec * 1000) / steps));
      let currentStep = 0;
      notify(`Fade Out Audio proyektor (${durationSec} detik)...`);
      audioFadeTimerRef.current = window.setInterval(() => {
        if (liveStateRef.current.isLiveLocked) {
          if (audioFadeTimerRef.current !== null) {
            window.clearInterval(audioFadeTimerRef.current);
            audioFadeTimerRef.current = null;
          }
          return;
        }
        currentStep += 1;
        const ratio = 1 - currentStep / steps;
        const nextVol = Math.max(0, Number((startVol * ratio * ratio).toFixed(2)));
        void updateLive({ mediaVolume: nextVol });
        if (currentStep >= steps && audioFadeTimerRef.current !== null) {
          window.clearInterval(audioFadeTimerRef.current);
          audioFadeTimerRef.current = null;
        }
      }, intervalMs);
    },
    [notify, settings.media.fadeDurationSec, updateLive]
  );

  const fadeInLiveAudio = useCallback(
    (durationSec = 3, targetVol = 1) => {
      if (liveStateRef.current.isLiveLocked) {
        notify('Live Output sedang terkunci (Locked). Buka kunci dengan tombol Locked atau tekan L.');
        return;
      }
      if (audioFadeTimerRef.current !== null) {
        window.clearInterval(audioFadeTimerRef.current);
        audioFadeTimerRef.current = null;
      }
      const startVol = Math.min(liveStateRef.current.mediaVolume ?? 0, 0.08);
      const steps = 12;
      const intervalMs = Math.max(80, Math.round((durationSec * 1000) / steps));
      let currentStep = 0;
      void updateLive({ mediaIsPlaying: true, mediaVolume: startVol });
      notify(`Fade In Audio proyektor (${durationSec} detik)...`);
      audioFadeTimerRef.current = window.setInterval(() => {
        if (liveStateRef.current.isLiveLocked) {
          if (audioFadeTimerRef.current !== null) {
            window.clearInterval(audioFadeTimerRef.current);
            audioFadeTimerRef.current = null;
          }
          return;
        }
        currentStep += 1;
        const ratio = currentStep / steps;
        const nextVol = Math.min(targetVol, Number((startVol + (targetVol - startVol) * ratio).toFixed(2)));
        void updateLive({ mediaVolume: nextVol });
        if (currentStep >= steps && audioFadeTimerRef.current !== null) {
          window.clearInterval(audioFadeTimerRef.current);
          audioFadeTimerRef.current = null;
        }
      }, intervalMs);
    },
    [notify, updateLive]
  );

  const relinkDeadBlobMediaInActivePlaylist = useCallback(
    (availableEntries: LocalFolderMediaEntry[]) => {
      if (availableEntries.length === 0) return;
      setPlaylist((prev) => {
        const { items, relinkedCount } = relinkPlaylistMediaItems(prev, availableEntries);
        if (relinkedCount > 0) {
          void api.updatePlaylist(items).catch(() => {});
          return items;
        }
        return prev;
      });
      setPreviewState((prev) => {
        if (!prev.item) return prev;
        const { items, relinkedCount } = relinkPlaylistMediaItems([prev.item], availableEntries);
        if (relinkedCount > 0 && items[0]) {
          return { ...prev, item: items[0] };
        }
        return prev;
      });
    },
    []
  );

  // Auto-relink any legacy dead `blob:` items in active playlist once persisted folder media is available
  useEffect(() => {
    if (folderMediaEntries.length > 0 && playlist.some((it) => (it.backgroundUrl || '').startsWith('blob:'))) {
      relinkDeadBlobMediaInActivePlaylist(folderMediaEntries);
    }
  }, [folderMediaEntries, playlist, relinkDeadBlobMediaInActivePlaylist]);

  const selectMediaFolder = useCallback(async (): Promise<'ok' | 'unsupported' | 'cancelled' | 'error'> => {
    try {
      const picked = await pickMediaFolderNative();
      if (!picked) return 'unsupported';
      const existingSource = folderSources.find((f) => f.name === picked.folderName);
      const folderId =
        existingSource?.id ||
        `fld-${picked.folderName.toLowerCase().replace(/[^a-z0-9]/g, '')}-${Date.now().toString(36)}`;
      const entries = picked.files.map((s) =>
        createMediaEntryFromFile(s.file, folderId, picked.folderName, s.subfolder)
      );
      folderHandlesRef.current.set(folderId, picked.handle);
      const addedAt = new Date().toISOString();
      await saveStoredFolderHandle({
        id: folderId,
        name: picked.folderName,
        handle: picked.handle,
        addedAt,
      });

      setFolderSources((prev) => [
        ...prev.filter((f) => f.name !== picked.folderName),
        {
          id: folderId,
          name: picked.folderName,
          count: entries.length,
          addedAt,
          permissionState: 'granted',
        },
      ]);
      setFolderMediaEntries((prev) => [
        ...prev.filter((e) => e.folderLabel !== picked.folderName && e.folderId !== folderId),
        ...entries,
      ]);
      hydrateEntryMetadataAsync(entries);
      relinkDeadBlobMediaInActivePlaylist(entries);
      notify(`Menyimpan permanen ${entries.length} media dari folder "${picked.folderName}"...`);

      // Persist all picked files sequentially to IndexedDB so they survive app close & reopen
      void persistLocalFolderEntriesToIdb(entries).then(({ savedCount }) => {
        if (savedCount > 0) {
          notify(`Folder "${picked.folderName}" tersimpan permanen (${savedCount} file siap dipakai kapan saja).`);
        }
      });
      return 'ok';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      return 'error';
    }
  }, [folderSources, hydrateEntryMetadataAsync, notify, relinkDeadBlobMediaInActivePlaylist]);

  const importFolderFileList = useCallback(
    async (files: FileList | File[]): Promise<LocalFolderMediaEntry[]> => {
      const groups = groupFileListByFolder(files);
      if (groups.length === 0) {
        notify('Tidak ada file video/audio/gambar yang kompatibel di folder/pilihan tersebut.');
        return [];
      }
      const allNewEntries: LocalFolderMediaEntry[] = [];
      const newSources: FolderMediaSource[] = [];
      for (const grp of groups) {
        const existingSource = folderSources.find((f) => f.name === grp.folderName);
        const folderId =
          existingSource?.id ||
          `fld-${grp.folderName.toLowerCase().replace(/[^a-z0-9]/g, '')}-${Date.now().toString(36)}`;
        const entries = grp.files.map((s) =>
          createMediaEntryFromFile(s.file, folderId, grp.folderName, s.subfolder)
        );
        allNewEntries.push(...entries);
        newSources.push({
          id: folderId,
          name: grp.folderName,
          count: entries.length,
          addedAt: new Date().toISOString(),
          permissionState: 'granted',
        });
      }
      setFolderSources((prev) => {
        const names = new Set(newSources.map((s) => s.name));
        return [...prev.filter((p) => !names.has(p.name)), ...newSources];
      });
      setFolderMediaEntries((prev) => {
        const byId = new Map<string, LocalFolderMediaEntry>();
        for (const item of prev) byId.set(item.id, item);
        for (const item of allNewEntries) byId.set(item.id, item);
        return Array.from(byId.values());
      });
      hydrateEntryMetadataAsync(allNewEntries);
      relinkDeadBlobMediaInActivePlaylist(allNewEntries);
      await persistLocalFolderEntriesToIdb(allNewEntries);
      notify(`Berhasil menyimpan permanen ${allNewEntries.length} file media lokal.`);
      return allNewEntries;
    },
    [folderSources, hydrateEntryMetadataAsync, notify, relinkDeadBlobMediaInActivePlaylist]
  );

  const grantFolderPermission = useCallback(
    async (folderId: string) => {
      const handle = folderHandlesRef.current.get(folderId);
      const src = folderSources.find((f) => f.id === folderId);
      if (!handle || !src) return;
      const perm = await checkHandlePermission(handle, true);
      if (perm !== 'granted') {
        notify(`Izin akses folder "${src.name}" ditolak oleh browser.`);
        return;
      }
      const scanned = await scanDirectoryHandleFiles(handle, src.name);
      const entries = scanned.map((s) => createMediaEntryFromFile(s.file, folderId, src.name, s.subfolder));
      setFolderSources((prev) =>
        prev.map((f) => (f.id === folderId ? { ...f, permissionState: 'granted', count: entries.length } : f))
      );
      setFolderMediaEntries((prev) => [...prev.filter((e) => e.folderId !== folderId), ...entries]);
      hydrateEntryMetadataAsync(entries);
      relinkDeadBlobMediaInActivePlaylist(entries);
      void persistLocalFolderEntriesToIdb(entries);
      notify(`Folder "${src.name}" dipulihkan & disimpan permanen (${entries.length} media).`);
    },
    [folderSources, hydrateEntryMetadataAsync, notify, relinkDeadBlobMediaInActivePlaylist]
  );

  const refreshFolderSources = useCallback(async () => {
    let refreshedCount = 0;
    for (const src of folderSources) {
      const handle = folderHandlesRef.current.get(src.id);
      if (!handle) continue;
      const perm = await checkHandlePermission(handle, false);
      if (perm !== 'granted') continue;
      const scanned = await scanDirectoryHandleFiles(handle, src.name);
      const entries = scanned.map((s) => createMediaEntryFromFile(s.file, src.id, src.name, s.subfolder));
      refreshedCount += entries.length;
      setFolderSources((prev) => prev.map((f) => (f.id === src.id ? { ...f, count: entries.length } : f)));
      setFolderMediaEntries((prev) => [...prev.filter((e) => e.folderId !== src.id), ...entries]);
      hydrateEntryMetadataAsync(entries);
      void persistLocalFolderEntriesToIdb(entries);
    }
    notify(
      refreshedCount > 0
        ? `Folder disegarkan (${refreshedCount} file media aktif).`
        : 'Daftar media disegarkan.'
    );
  }, [folderSources, hydrateEntryMetadataAsync, notify]);

  const removeFolderSource = useCallback(
    async (folderId: string) => {
      folderHandlesRef.current.delete(folderId);
      await deleteStoredFolderHandle(folderId);
      const toDelete = folderMediaEntries.filter((e) => e.folderId === folderId);
      for (const item of toDelete) {
        await deletePersistedFolderEntryBlob(item);
      }
      setFolderSources((prev) => prev.filter((f) => f.id !== folderId));
      setFolderMediaEntries((prev) => prev.filter((e) => e.folderId !== folderId));
      notify('Folder dihapus dari daftar media lokal.');
    },
    [folderMediaEntries, notify]
  );

  const removeFolderMediaEntry = useCallback(
    async (entryId: string) => {
      const target = folderMediaEntries.find((e) => e.id === entryId);
      if (!target) return;
      await deletePersistedFolderEntryBlob(target);
      const nextEntries = folderMediaEntries.filter((e) => e.id !== entryId);
      setFolderMediaEntries(nextEntries);
      setFolderSources((prev) =>
        prev
          .map((src) =>
            src.id === target.folderId
              ? { ...src, count: nextEntries.filter((e) => e.folderId === src.id).length }
              : src
          )
          .filter((src) => src.count > 0 || folderHandlesRef.current.has(src.id))
      );
      notify(`Media "${target.title}" dihapus dari penyimpanan lokal.`);
    },
    [folderMediaEntries, notify]
  );

  const addToYouTubeQueue = useCallback(
    (video: YouTubeVideoItem) => {
      setYoutubeQueue((prev) => {
        if (prev.some((v) => v.videoId === video.videoId)) return prev;
        return [video, ...prev];
      });
      notify(`Ditambahkan ke antrean YouTube Karaoke: ${video.title}`);
    },
    [notify]
  );

  const removeFromYouTubeQueue = useCallback((videoId: string) => {
    setYoutubeQueue((prev) => prev.filter((v) => v.videoId !== videoId));
  }, []);

  // Global Keyboard Shortcuts when operator is not typing inside an input/textarea or modal
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (getCurrentViewMode() !== 'operator') {
        return;
      }
      if (activePage === 'media-player') {
        return;
      }
      if (document.querySelector('[role="dialog"], [data-modal-open="true"]')) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const isDeckSlideBtn = Boolean(target?.closest?.('[data-deck-slide]'));
      const isInteractiveTarget =
        target &&
        !isDeckSlideBtn &&
        (target.tagName === 'BUTTON' || target.tagName === 'A' || target.getAttribute('role') === 'button');
      const key = e.key;

      const isLocked = liveStateRef.current.isLiveLocked;
      const warnLocked = () =>
        notify('Live Output sedang terkunci (Locked). Tekan tombol Locked atau huruf L untuk membuka.');

      if (key === 'F5' || (key === 'Enter' && !isInteractiveTarget)) {
        e.preventDefault();
        if (isLocked) {
          warnLocked();
        } else {
          void takePreviewToLive();
        }
      } else if (key === settings.shortcuts.nextSlide || key === 'ArrowRight' || key === 'ArrowDown') {
        e.preventDefault();
        if (!isLocked && previewState.item && liveState.item && previewState.item.id === liveState.item.id) {
          void nextLiveSlide();
        } else {
          nextPreviewSlide();
        }
      } else if (key === settings.shortcuts.prevSlide || key === 'ArrowLeft' || key === 'ArrowUp') {
        e.preventDefault();
        if (!isLocked && previewState.item && liveState.item && previewState.item.id === liveState.item.id) {
          void prevLiveSlide();
        } else {
          prevPreviewSlide();
        }
      } else if (key === ' ' && !isInteractiveTarget) {
        e.preventDefault();
        if (!isLocked && previewState.item && liveState.item && previewState.item.id === liveState.item.id) {
          void nextLiveSlide();
        } else if (!isLocked && liveState.item?.slides?.length) {
          void nextLiveSlide();
        } else {
          nextPreviewSlide();
        }
      } else if (key === 'PageDown') {
        e.preventDefault();
        if (isLocked) {
          warnLocked();
        } else {
          void nextScheduleItemToLive();
        }
      } else if (key === 'PageUp') {
        e.preventDefault();
        if (isLocked) {
          warnLocked();
        } else {
          void prevScheduleItemToLive();
        }
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const lower = key.toLowerCase();
        if (lower === settings.shortcuts.toggleLock.toLowerCase()) {
          e.preventDefault();
          void updateLive({ isLiveLocked: !liveState.isLiveLocked });
        } else if (lower === settings.shortcuts.blackScreen.toLowerCase()) {
          e.preventDefault();
          if (isLocked) warnLocked();
          else void updateLive({ isBlackScreen: !liveState.isBlackScreen });
        } else if (lower === settings.shortcuts.clearScreen.toLowerCase()) {
          e.preventDefault();
          if (isLocked) warnLocked();
          else void updateLive({ isClearScreen: !liveState.isClearScreen });
        } else if (lower === 'g') {
          e.preventDefault();
          if (isLocked) warnLocked();
          else void updateLive({ isLogoScreen: !liveState.isLogoScreen, isBlackScreen: false });
        } else if (lower === 'e') {
          e.preventDefault();
          if (isLocked) warnLocked();
          else void updateLive({ isEmergencyScreen: !liveState.isEmergencyScreen });
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [
    activePage,
    liveState.isBlackScreen,
    liveState.isClearScreen,
    liveState.isEmergencyScreen,
    liveState.isLiveLocked,
    liveState.isLogoScreen,
    liveState.item,
    nextLiveSlide,
    nextPreviewSlide,
    nextScheduleItemToLive,
    prevLiveSlide,
    prevPreviewSlide,
    prevScheduleItemToLive,
    previewState.item,
    settings.shortcuts,
    takePreviewToLive,
    updateLive,
  ]);

  const contextValue = useMemo<WorshipContextValue>(
    () => ({
      activePage,
      setActivePage,
      editorState,
      setEditorState,
      loadSongIntoEditor,
      previewState,
      setPreviewState,
      sendEditorToPreview,
      sendPlaylistItemToPreview,
      nextPreviewSlide,
      prevPreviewSlide,
      focusedDeck,
      setFocusedDeck,
      liveState,
      takePreviewToLive,
      sendItemDirectlyToLive,
      nextScheduleItemToLive,
      prevScheduleItemToLive,
      updateLive,
      nextLiveSlide,
      prevLiveSlide,
      safeLiveMode,
      safeLiveGuardActive,
      safeLiveOverrideSecondsLeft,
      hasPendingSafeLiveChanges,
      pendingSafeLiveSummary,
      canUndoLive: liveUndoStack.length > 0,
      liveUndoCount: liveUndoStack.length,
      setSafeLiveMode,
      activateSafeLiveOverride,
      cancelSafeLiveOverride,
      markSafeLivePendingChange,
      pushPreviewStyleToLive,
      undoLive,
      stageState,
      updateStage,
      playlist,
      setPlaylistAndSync,
      addToPlaylist,
      settings,
      updateSettings,
      updateGlobalTypography,
      hasTemporaryTypographyOverride,
      updateTemporaryTypography,
      resetTemporaryTypography,
      clearTemporaryTypographyFlag,
      themes,
      defaultTheme,
      resolveThemeForSong,
      saveTheme,
      saveImportedThemes,
      deleteTheme,
      resetBuiltInTheme,
      applyThemeToAllSongs,
      applyThemeToSong,
      applyThemeToPlaylistItems,
      resetPlaylistItemThemeToDefault,
      resetPlaylistItemsThemeToDefault,
      applyThemeToPlaylistItem,
      buildSongPlaylistItem,
      updateLogoConfig,
      updateBibleTypography,
      bibleThemes,
      saveBibleTheme,
      deleteBibleTheme,
      resetBuiltInBibleTheme,
      requestedSettingsSection,
      openSettingsSection,
      clearRequestedSettingsSection,
      autoSaveEnabled,
      setAutoSaveEnabled,
      saveAllState,
      refreshAllState,
      lastSavedAt,
      refreshNonce,
      wsConnected,
      toastMessage: null,
      notify,
      fadeOutLiveAudio,
      fadeInLiveAudio,
      folderSources,
      folderMediaEntries,
      selectMediaFolder,
      importFolderFileList,
      grantFolderPermission,
      refreshFolderSources,
      removeFolderSource,
      removeFolderMediaEntry,
      youtubeQueue,
      addToYouTubeQueue,
      removeFromYouTubeQueue,
    }),
    [
      activePage,
      editorState,
      loadSongIntoEditor,
      previewState,
      sendEditorToPreview,
      sendPlaylistItemToPreview,
      nextPreviewSlide,
      prevPreviewSlide,
      focusedDeck,
      liveState,
      takePreviewToLive,
      sendItemDirectlyToLive,
      nextScheduleItemToLive,
      prevScheduleItemToLive,
      updateLive,
      nextLiveSlide,
      prevLiveSlide,
      safeLiveMode,
      safeLiveGuardActive,
      safeLiveOverrideSecondsLeft,
      hasPendingSafeLiveChanges,
      pendingSafeLiveSummary,
      liveUndoStack.length,
      setSafeLiveMode,
      activateSafeLiveOverride,
      cancelSafeLiveOverride,
      markSafeLivePendingChange,
      pushPreviewStyleToLive,
      undoLive,
      stageState,
      updateStage,
      playlist,
      setPlaylistAndSync,
      addToPlaylist,
      settings,
      updateSettings,
      updateGlobalTypography,
      hasTemporaryTypographyOverride,
      updateTemporaryTypography,
      resetTemporaryTypography,
      clearTemporaryTypographyFlag,
      themes,
      defaultTheme,
      resolveThemeForSong,
      saveTheme,
      saveImportedThemes,
      deleteTheme,
      resetBuiltInTheme,
      applyThemeToAllSongs,
      applyThemeToSong,
      applyThemeToPlaylistItems,
      resetPlaylistItemThemeToDefault,
      resetPlaylistItemsThemeToDefault,
      applyThemeToPlaylistItem,
      buildSongPlaylistItem,
      updateLogoConfig,
      updateBibleTypography,
      bibleThemes,
      saveBibleTheme,
      deleteBibleTheme,
      resetBuiltInBibleTheme,
      requestedSettingsSection,
      openSettingsSection,
      clearRequestedSettingsSection,
      autoSaveEnabled,
      setAutoSaveEnabled,
      saveAllState,
      refreshAllState,
      lastSavedAt,
      refreshNonce,
      wsConnected,
      notify,
      fadeOutLiveAudio,
      fadeInLiveAudio,
      folderSources,
      folderMediaEntries,
      selectMediaFolder,
      importFolderFileList,
      grantFolderPermission,
      refreshFolderSources,
      removeFolderSource,
      removeFolderMediaEntry,
      youtubeQueue,
      addToYouTubeQueue,
      removeFromYouTubeQueue,
    ]
  );

  return (
    <WorshipContext.Provider value={contextValue}>
      {children}
    </WorshipContext.Provider>
  );
}

export function useWorshipStore() {
  const ctx = useContext(WorshipContext);
  if (!ctx) throw new Error('useWorshipStore must be used inside WorshipProvider');
  return ctx;
}
