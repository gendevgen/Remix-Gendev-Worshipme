import type {
  AppSettings,
  BibleTypographyConfig,
  LiveState,
  PlaylistItem,
  PreviewState,
  TypographyConfig,
} from '@/src/types';
import { generateSlidesFromLyrics } from '@/src/utils/dynamicLyrics';
import { isIndependentScheduleType } from '@/src/utils/scheduleSlides';

function clampSafeFontSize(value: unknown, fallback = 84): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.min(300, Math.max(24, Math.round(num)));
}

function normalizeTypographyForSafePush(typ: TypographyConfig): TypographyConfig {
  const clampedMax = clampSafeFontSize(typ.maxFontSize, 84);
  const clampedMin = Math.min(clampedMax, clampSafeFontSize(typ.minFontSize, 40));
  const clampedManual =
    typ.manualFontSize !== undefined && typ.manualFontSize !== null && typ.manualFontSize > 0
      ? clampSafeFontSize(typ.manualFontSize, clampedMax)
      : null;
  const lineHeight =
    typeof typ.lineHeight === 'number' && Number.isFinite(typ.lineHeight)
      ? Math.min(1.85, Math.max(0.88, Number(typ.lineHeight.toFixed(2))))
      : typ.lineHeight;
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

  if (mode === 'fill') {
    return {
      ...typ,
      textScalingMode: 'fill',
      autoFitFullScreen: true,
      autoFitScope:
        typ.autoFitScope === 'song' || typ.autoFitScope === 'stanza' ? typ.autoFitScope : 'slide',
      maxFontSize: clampedMax,
      minFontSize: clampedMin,
      manualFontSize: null,
      lockFontSize: false,
      lineHeight,
      maxWidthPct,
    };
  }

  return {
    ...typ,
    textScalingMode: mode,
    autoFitFullScreen: false,
    autoFitScope:
      typ.autoFitScope === 'song' || typ.autoFitScope === 'stanza'
        ? typ.autoFitScope
        : mode === 'consistent'
        ? 'song'
        : 'slide',
    maxFontSize: clampedMax,
    minFontSize: clampedMin,
    manualFontSize: clampedManual ?? clampedMax,
    lockFontSize: mode === 'fixed' || mode === 'consistent' || Boolean(typ.lockFontSize ?? true),
    lineHeight,
    maxWidthPct,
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

/**
 * Returns true if Mode Aman Ibadah should automatically activate on the very first
 * Go Live action of a session (while still allowing manual toggle off afterwards).
 */
export function shouldAutoEnableSafeLiveOnFirstGoLive(
  hasAlreadyAutoTriggered: boolean,
  currentSafeLiveMode: boolean
): boolean {
  return !hasAlreadyAutoTriggered && !currentSafeLiveMode;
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

const SLIDE_STEP_ONLY_KEYS = new Set(['slideIndex', 'progressiveStep', 'isBlackScreen', 'isClearScreen', 'isLogoScreen']);

function isLightSlideStepPatch(patch: Partial<LiveState>): boolean {
  const keys = Object.keys(patch);
  return keys.length > 0 && keys.every((k) => SLIDE_STEP_ONLY_KEYS.has(k));
}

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
      if (prev[key] !== patch[key] && !safeStableEqual(prev[key], patch[key])) {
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
  // Lightweight snapshot for rapid slideIndex arrow steps: clones typography (cheap) while keeping slides ref intact
  const snapshot = isLightSlideStepPatch(patch)
    ? {
        ...prev,
        typography: { ...prev.typography },
        bibleTypography: prev.bibleTypography ? { ...prev.bibleTypography } : undefined,
      }
    : cloneLiveStateSnapshot(prev);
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
  const currentLiveItem = liveState.item;
  const previewItem = previewState.item;
  const isSameItem = Boolean(currentLiveItem && previewItem && previewItem.id === currentLiveItem.id);
  const liveIsSchedule = Boolean(currentLiveItem && isIndependentScheduleType(currentLiveItem.type));
  const previewIsSchedule = Boolean(previewItem && isIndependentScheduleType(previewItem.type));

  const baseTypographyForLive: TypographyConfig = liveIsSchedule
    ? isSameItem
      ? previewState.typography
      : liveState.typography
    : previewIsSchedule && !isSameItem
    ? settings.typography
    : {
        ...settings.typography,
        ...previewState.typography,
      };

  const nextTypography: TypographyConfig = normalizeTypographyForSafePush(baseTypographyForLive);

  const nextBibleTypography: BibleTypographyConfig | undefined = settings.bibleTypography
    ? { ...settings.bibleTypography }
    : undefined;

  if (!currentLiveItem) {
    return {
      typography: nextTypography,
      ...(nextBibleTypography ? { bibleTypography: nextBibleTypography } : {}),
    };
  }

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
      (shouldCopyBackdrop && previewItem?.customTypography) || currentLiveItem.customTypography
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
