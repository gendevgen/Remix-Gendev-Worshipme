import type {
  AppSettings,
  BibleTypographyConfig,
  LiveState,
  PlaylistItem,
  PreviewState,
  TypographyConfig,
} from '@/src/types';
import { generateSlidesFromLyrics } from '@/src/utils/dynamicLyrics';

function clampSafeFontSize(value: unknown, fallback = 84): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.min(200, Math.max(36, Math.round(num)));
}

function normalizeTypographyForSafePush(typ: TypographyConfig): TypographyConfig {
  const clampedMax = clampSafeFontSize(typ.maxFontSize, 84);
  const clampedManual =
    typ.manualFontSize !== undefined && typ.manualFontSize !== null && typ.manualFontSize > 0
      ? clampSafeFontSize(typ.manualFontSize, clampedMax)
      : null;

  if (typ.autoFitFullScreen) {
    return {
      ...typ,
      autoFitFullScreen: true,
      autoFitScope:
        typ.autoFitScope === 'song' || typ.autoFitScope === 'slide' ? typ.autoFitScope : 'stanza',
      maxFontSize: clampedMax,
      manualFontSize: null,
      lockFontSize: false,
    };
  }

  if (typ.lockFontSize === undefined) {
    return {
      ...typ,
      autoFitFullScreen: false,
      maxFontSize: clampedMax,
      manualFontSize: clampedManual ?? clampedMax,
      lockFontSize: true,
    };
  }

  return {
    ...typ,
    autoFitFullScreen: false,
    maxFontSize: clampedMax,
    manualFontSize: typ.lockFontSize ? clampedManual ?? clampedMax : clampedManual,
    lockFontSize: Boolean(typ.lockFontSize),
  };
}

export const SAFE_LIVE_STORAGE_KEY = 'gendev_safe_live_mode_v1';
export const SAFE_LIVE_DEFAULT_OVERRIDE_SEC = 60;
export const LIVE_UNDO_MAX_HISTORY = 10;

export function loadPersistedSafeLiveMode(): boolean {
  try {
    if (typeof window !== 'undefined') {
      return window.localStorage.getItem(SAFE_LIVE_STORAGE_KEY) === 'true';
    }
  } catch {
    // Ignore storage read errors
  }
  return false;
}

export function persistSafeLiveMode(enabled: boolean): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(SAFE_LIVE_STORAGE_KEY, enabled ? 'true' : 'false');
    }
  } catch {
    // Ignore storage write errors
  }
}

/**
 * Returns true when Mode Aman Ibadah is actively blocking accidental Live style/settings mutations.
 * Automatically returns false during a temporary Emergency Override window.
 */
export function isSafeLiveGuardActive(
  safeLiveMode: boolean,
  overrideUntilMs: number | null,
  nowMs: number = Date.now()
): boolean {
  if (!safeLiveMode) return false;
  if (overrideUntilMs !== null && overrideUntilMs > nowMs) return false;
  return true;
}

export function getOverrideSecondsRemaining(
  overrideUntilMs: number | null,
  nowMs: number = Date.now()
): number {
  if (overrideUntilMs === null || overrideUntilMs <= nowMs) return 0;
  return Math.max(0, Math.ceil((overrideUntilMs - nowMs) / 1000));
}

const MEANINGFUL_LIVE_KEYS: Array<keyof LiveState> = [
  'item',
  'slideIndex',
  'progressiveStep',
  'typography',
  'bibleTypography',
  'isBlackScreen',
  'isClearScreen',
  'isLogoScreen',
  'isEmergencyScreen',
  'emergencyMessage',
  'alertVisible',
  'alertMessage',
  'activeMediaUrl',
  'activeMediaType',
  'youtubeVideoId',
];

function safeStableEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    return false;
  }
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

export function isMeaningfulLiveChange(
  prev: LiveState,
  patch: Partial<LiveState>
): boolean {
  for (const key of MEANINGFUL_LIVE_KEYS) {
    if (key in patch) {
      if (!safeStableEqual(prev[key], patch[key])) {
        return true;
      }
    }
  }
  return false;
}

export function cloneLiveStateSnapshot(state: LiveState): LiveState {
  const clonedItem: PlaylistItem | null = state.item
    ? {
        ...state.item,
        customMotionPalette: state.item.customMotionPalette
          ? { ...state.item.customMotionPalette }
          : undefined,
        customTypography: state.item.customTypography
          ? { ...state.item.customTypography }
          : undefined,
        cues: state.item.cues ? { ...state.item.cues } : state.item.cues,
        slides: Array.isArray(state.item.slides)
          ? state.item.slides.map((sl) => ({
              ...sl,
              lines: Array.isArray(sl.lines) ? [...sl.lines] : [],
              customMotionPalette: sl.customMotionPalette
                ? { ...sl.customMotionPalette }
                : undefined,
            }))
          : [],
      }
    : null;

  const clonedBibleTyp: BibleTypographyConfig | undefined = state.bibleTypography
    ? { ...state.bibleTypography }
    : undefined;

  return {
    ...state,
    item: clonedItem,
    typography: { ...state.typography },
    bibleTypography: clonedBibleTyp,
  };
}

export function pushLiveUndoSnapshot(
  stack: LiveState[],
  prev: LiveState,
  patch: Partial<LiveState>,
  maxHistory: number = LIVE_UNDO_MAX_HISTORY
): LiveState[] {
  if (!isMeaningfulLiveChange(prev, patch)) {
    return stack;
  }
  const snapshot = cloneLiveStateSnapshot(prev);
  const next = [...stack, snapshot];
  if (next.length > maxHistory) {
    return next.slice(next.length - maxHistory);
  }
  return next;
}

/**
 * Builds a LiveState patch that pushes Preview's polished typography, theme/backdrop,
 * and current Bible typography onto the ongoing Live output WITHOUT switching Live
 * to a different song or disrupting the congregation's current slide position.
 */
export function buildPushPreviewStylePatch(
  previewState: PreviewState,
  liveState: LiveState,
  settings: AppSettings
): Partial<LiveState> {
  const nextTypography: TypographyConfig = normalizeTypographyForSafePush({
    ...settings.typography,
    ...previewState.typography,
  });

  const nextBibleTypography: BibleTypographyConfig | undefined = settings.bibleTypography
    ? { ...settings.bibleTypography }
    : undefined;

  const currentLiveItem = liveState.item;
  if (!currentLiveItem) {
    return {
      typography: nextTypography,
      ...(nextBibleTypography ? { bibleTypography: nextBibleTypography } : {}),
    };
  }

  const previewItem = previewState.item;
  const isSameItem = Boolean(previewItem && previewItem.id === currentLiveItem.id);

  // Pull theme/backdrop styling from Preview if available and compatible with current Live item
  const shouldCopyBackdrop = Boolean(
    previewItem &&
      (isSameItem || (currentLiveItem.type === 'song' && previewItem.type === 'song'))
  );

  const mergedBgType = shouldCopyBackdrop
    ? previewItem?.backgroundType
    : currentLiveItem.backgroundType;
  const mergedBgUrl = shouldCopyBackdrop
    ? previewItem?.backgroundUrl
    : currentLiveItem.backgroundUrl;
  const mergedMotionPreset = shouldCopyBackdrop
    ? previewItem?.motionPreset
    : currentLiveItem.motionPreset;
  const mergedCustomPalette = shouldCopyBackdrop
    ? previewItem?.customMotionPalette
      ? { ...previewItem.customMotionPalette }
      : undefined
    : currentLiveItem.customMotionPalette;
  const mergedBgColor = shouldCopyBackdrop
    ? previewItem?.backgroundColor
    : currentLiveItem.backgroundColor;
  const mergedThemeId = shouldCopyBackdrop ? previewItem?.themeId : currentLiveItem.themeId;

  let nextSlides = currentLiveItem.slides;

  if (currentLiveItem.type === 'song') {
    const rawLyricsSource = isSameItem && previewItem?.rawLyrics?.trim()
      ? previewItem.rawLyrics
      : currentLiveItem.rawLyrics;

    if (rawLyricsSource && rawLyricsSource.trim()) {
      const reflowed = generateSlidesFromLyrics(
        rawLyricsSource,
        nextTypography.displayMode,
        nextTypography.longTextPolicy
      );
      nextSlides = reflowed.map((sl) => ({
        ...sl,
        backgroundType: mergedBgType,
        backgroundUrl: mergedBgType === 'image' || mergedBgType === 'video' ? mergedBgUrl : undefined,
        motionPreset: mergedBgType === 'motion' ? mergedMotionPreset : undefined,
        customMotionPalette: mergedBgType === 'motion' ? mergedCustomPalette : undefined,
        backgroundColor: mergedBgType === 'color' ? mergedBgColor : undefined,
      }));
    } else if (shouldCopyBackdrop) {
      nextSlides = currentLiveItem.slides.map((sl) => ({
        ...sl,
        backgroundType: mergedBgType,
        backgroundUrl: mergedBgType === 'image' || mergedBgType === 'video' ? mergedBgUrl : undefined,
        motionPreset: mergedBgType === 'motion' ? mergedMotionPreset : undefined,
        customMotionPalette: mergedBgType === 'motion' ? mergedCustomPalette : undefined,
        backgroundColor: mergedBgType === 'color' ? mergedBgColor : undefined,
      }));
    }
  } else if (isSameItem && previewItem) {
    nextSlides = previewItem.slides.map((sl) => ({
      ...sl,
      lines: [...sl.lines],
    }));
  }

  const nextLiveItem: PlaylistItem = {
    ...currentLiveItem,
    themeId: mergedThemeId,
    backgroundType: mergedBgType,
    backgroundUrl: mergedBgType === 'image' || mergedBgType === 'video' ? mergedBgUrl : undefined,
    motionPreset: mergedBgType === 'motion' ? mergedMotionPreset : undefined,
    customMotionPalette: mergedBgType === 'motion' ? mergedCustomPalette : undefined,
    backgroundColor: mergedBgType === 'color' ? mergedBgColor : undefined,
    customTypography:
      previewItem?.customTypography || currentLiveItem.customTypography
        ? { ...nextTypography }
        : undefined,
    rawLyrics:
      isSameItem && previewItem?.rawLyrics ? previewItem.rawLyrics : currentLiveItem.rawLyrics,
    slides: nextSlides,
  };

  const clampedSlideIndex = Math.min(
    liveState.slideIndex,
    Math.max(0, nextLiveItem.slides.length - 1)
  );

  return {
    item: nextLiveItem,
    slideIndex: clampedSlideIndex,
    typography: nextTypography,
    ...(nextBibleTypography ? { bibleTypography: nextBibleTypography } : {}),
  };
}
