import type {
  AutoFitMode,
  LyricsDisplayMode,
  MotionBackdropPreset,
  MotionDirection,
  MotionEngineConfig,
  MotionLyricLayout,
  MotionPalette,
  MotionQuality,
  ProgressiveLineStyle,
  TextAnimationEasing,
  TextEffectStyle,
  TextEntranceAnimation,
  TextExitAnimation,
  TypographyConfig,
  TypographyStyleId,
  WorshipTheme,
} from '@/src/types';
import { DEFAULT_TYPOGRAPHY } from '@/src/utils/dynamicLyrics';
import {
  MOTION_BACKDROP_PRESETS,
  MOTION_LYRIC_LAYOUT_OPTIONS,
  TEXT_ANIMATION_OPTIONS,
  TEXT_EFFECT_OPTIONS,
  WORSHIP_FONT_OPTIONS,
} from '@/src/utils/worshipThemes';

export interface WorshipThemeExportPack {
  format: 'gendev_worship_theme_pack';
  version: 1;
  exportedAt: string;
  themes: WorshipTheme[];
}

const VALID_DISPLAY_MODES = new Set<LyricsDisplayMode>([
  'single_line',
  'double_line',
  'paragraph',
  'progressive',
  'two_words_progressive',
]);
const VALID_MOTION_PRESETS = new Set<MotionBackdropPreset>([
  'none',
  ...MOTION_BACKDROP_PRESETS.map((p) => p.id),
]);
const VALID_TEXT_EFFECTS = new Set<TextEffectStyle>(TEXT_EFFECT_OPTIONS.map((o) => o.id));
const VALID_ANIMATIONS = new Set<TextEntranceAnimation>(TEXT_ANIMATION_OPTIONS.map((o) => o.id));
const VALID_EXIT_ANIMATIONS = new Set<TextExitAnimation>([
  'none',
  'fade_out',
  'fade_down',
  'slide_left',
  'slide_right',
  'blur_out',
  'scale_out',
]);
const VALID_EASINGS = new Set<TextAnimationEasing>([
  'ease_out',
  'ease_in_out',
  'spring',
  'cinematic',
  'linear',
]);
const VALID_AUTO_FIT_MODES = new Set<AutoFitMode>([
  'manual',
  'fit_width',
  'fit_height',
  'fit_screen',
  'fit_stanza',
  'fixed',
]);
const VALID_PROGRESSIVE_STYLES = new Set<ProgressiveLineStyle>([
  'top_to_bottom',
  'bottom_to_top',
  'fade',
  'mask',
  'slide',
  'highlight',
]);
const VALID_TYPOGRAPHY_STYLES = new Set<TypographyStyleId>([
  'editorial_bold',
  'cinematic',
  'swiss_modern',
  'elegant_worship',
  'kinetic',
  'minimal_clean',
  'progressive_lyrics',
  'luxury_serif',
  'modern_geometric',
  'oversized',
]);
const VALID_MOTION_STYLES = new Set<MotionLyricLayout>(MOTION_LYRIC_LAYOUT_OPTIONS.map((o) => o.id));
const VALID_FONTS = new Set<string>(WORSHIP_FONT_OPTIONS);
const VALID_DIRECTIONS = new Set<MotionDirection>(['normal', 'reverse', 'up', 'down', 'left', 'right']);
const VALID_QUALITIES = new Set<MotionQuality>(['high', 'medium', 'low']);

function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.trim())) {
    return raw.trim();
  }
  return fallback;
}

function sanitizeMotionPalette(raw: unknown): MotionPalette | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.base === 'string' &&
    typeof obj.glow1 === 'string' &&
    typeof obj.glow2 === 'string' &&
    typeof obj.ray === 'string' &&
    typeof obj.accent === 'string'
  ) {
    return {
      base: obj.base.slice(0, 320),
      glow1: obj.glow1.slice(0, 320),
      glow2: obj.glow2.slice(0, 320),
      ray: obj.ray.slice(0, 320),
      accent: obj.accent.slice(0, 320),
    };
  }
  return undefined;
}

function sanitizeMotionConfig(raw: unknown): Partial<MotionEngineConfig> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const cfg: Partial<MotionEngineConfig> = {};
  const clamp = (val: unknown, min: number, max: number): number | undefined => {
    const n = Number(val);
    if (!Number.isFinite(n)) return undefined;
    return Math.min(max, Math.max(min, n));
  };
  const speed = clamp(obj.speed, 0.1, 3.0);
  if (speed !== undefined) cfg.speed = speed;
  const intensity = clamp(obj.intensity, 0.1, 2.0);
  if (intensity !== undefined) cfg.intensity = intensity;
  const brightness = clamp(obj.brightness, 0.25, 1.8);
  if (brightness !== undefined) cfg.brightness = brightness;
  const opacity = clamp(obj.opacity, 0.1, 1.0);
  if (opacity !== undefined) cfg.opacity = opacity;
  const particleDensity = clamp(obj.particleDensity, 0, 1.5);
  if (particleDensity !== undefined) cfg.particleDensity = particleDensity;
  const lighting = clamp(obj.lighting, 0.1, 2.0);
  if (lighting !== undefined) cfg.lighting = lighting;

  const pCol = obj.primaryColor ?? obj.colorPrimary;
  if (typeof pCol === 'string' && /^#[0-9a-fA-F]{6}$/.test(pCol.trim())) {
    cfg.primaryColor = pCol.trim();
  }
  const sCol = obj.secondaryColor ?? obj.colorSecondary;
  if (typeof sCol === 'string' && /^#[0-9a-fA-F]{6}$/.test(sCol.trim())) {
    cfg.secondaryColor = sCol.trim();
  }
  const aCol = obj.accentColor ?? obj.colorAccent;
  if (typeof aCol === 'string' && /^#[0-9a-fA-F]{6}$/.test(aCol.trim())) {
    cfg.accentColor = aCol.trim();
  }
  if (VALID_DIRECTIONS.has(obj.direction as MotionDirection)) {
    cfg.direction = obj.direction as MotionDirection;
  }
  if (VALID_QUALITIES.has(obj.quality as MotionQuality)) {
    cfg.quality = obj.quality as MotionQuality;
  }
  if (obj.baseMediaType === 'none' || obj.baseMediaType === 'image' || obj.baseMediaType === 'video') {
    cfg.baseMediaType = obj.baseMediaType;
  }
  if (typeof obj.baseMediaUrl === 'string' && obj.baseMediaUrl.trim()) {
    const cleanUrl = obj.baseMediaUrl.trim();
    if (!/^(javascript|vbscript):/i.test(cleanUrl)) {
      cfg.baseMediaUrl = cleanUrl.slice(0, 4096);
    }
  }
  if (
    obj.imageMotionStyle === 'ken_burns' ||
    obj.imageMotionStyle === 'zoom_in' ||
    obj.imageMotionStyle === 'zoom_out' ||
    obj.imageMotionStyle === 'pan_drift' ||
    obj.imageMotionStyle === 'float_parallax' ||
    obj.imageMotionStyle === 'breathe'
  ) {
    cfg.imageMotionStyle = obj.imageMotionStyle;
  }
  const overlayOp = clamp(obj.canvasOverlayOpacity, 0, 1.0);
  if (overlayOp !== undefined) {
    cfg.canvasOverlayOpacity = overlayOp;
  }
  return Object.keys(cfg).length > 0 ? cfg : undefined;
}

function sanitizeTypographyForImport(raw: unknown): TypographyConfig {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const maxFontSize = Math.min(300, Math.max(24, Math.round(Number(src.maxFontSize) || 84)));
  const minFontSize = Math.min(maxFontSize, Math.max(24, Math.round(Number(src.minFontSize) || 44)));
  const manualFontSize =
    src.manualFontSize === null
      ? null
      : Math.min(300, Math.max(24, Math.round(Number(src.manualFontSize) || maxFontSize)));
  const fontFamily =
    typeof src.fontFamily === 'string' && VALID_FONTS.has(src.fontFamily.trim())
      ? src.fontFamily.trim()
      : DEFAULT_TYPOGRAPHY.fontFamily;
  const displayMode = VALID_DISPLAY_MODES.has(src.displayMode as LyricsDisplayMode)
    ? (src.displayMode as LyricsDisplayMode)
    : 'double_line';
  const textEffect = VALID_TEXT_EFFECTS.has(src.textEffect as TextEffectStyle)
    ? (src.textEffect as TextEffectStyle)
    : 'none';
  const textAnimation = VALID_ANIMATIONS.has(src.textAnimation as TextEntranceAnimation)
    ? (src.textAnimation as TextEntranceAnimation)
    : 'motion_lyric';
  const textExitAnimation = VALID_EXIT_ANIMATIONS.has(src.textExitAnimation as TextExitAnimation)
    ? (src.textExitAnimation as TextExitAnimation)
    : 'fade_out';
  const textAnimationEasing: TextAnimationEasing = VALID_EASINGS.has(src.textAnimationEasing as TextAnimationEasing)
    ? (src.textAnimationEasing as TextAnimationEasing)
    : 'ease_out';
  const motionLyricStyle = VALID_MOTION_STYLES.has(src.motionLyricStyle as MotionLyricLayout)
    ? (src.motionLyricStyle as MotionLyricLayout)
    : 'standard';
  const typographyStyleId = VALID_TYPOGRAPHY_STYLES.has(src.typographyStyleId as TypographyStyleId)
    ? (src.typographyStyleId as TypographyStyleId)
    : undefined;
  const progressiveStyle = VALID_PROGRESSIVE_STYLES.has(src.progressiveStyle as ProgressiveLineStyle)
    ? (src.progressiveStyle as ProgressiveLineStyle)
    : 'top_to_bottom';
  const textScalingMode =
    src.textScalingMode === 'consistent' ||
    src.textScalingMode === 'fill' ||
    src.textScalingMode === 'shrink' ||
    src.textScalingMode === 'fixed'
      ? src.textScalingMode
      : Boolean(src.autoFitFullScreen)
      ? 'fill'
      : 'consistent';
  const autoFitMode = VALID_AUTO_FIT_MODES.has(src.autoFitMode as AutoFitMode)
    ? (src.autoFitMode as AutoFitMode)
    : textScalingMode === 'fill'
    ? 'fit_screen'
    : textScalingMode === 'fixed' && src.lockFontSize
    ? 'fixed'
    : textScalingMode === 'fixed'
    ? 'manual'
    : 'fit_stanza';

  const overlayOpacityRaw = Number(src.backgroundOverlayOpacity);
  const textBgOpacityRaw = Number(src.textBackgroundOpacity);
  const textOpacityRaw = Number(src.textOpacity);
  const glowIntensityRaw = Number(src.textGlowIntensity);
  const speedRaw = Number(src.textAnimationSpeedMs);
  const delayRaw = Number(src.textAnimationDelayMs);
  const staggerRaw = Number(src.textAnimationStaggerMs);
  const distRaw = Number(src.textAnimationDistancePx);
  const blurRaw = Number(src.textAnimationBlurPx);
  const scaleRaw = Number(src.textAnimationScale);
  const animIntensityRaw = Number(src.textAnimationIntensity);
  const letterRaw = Number(src.letterSpacingEm);
  const lineHeightRaw = Number(src.lineHeight);
  const lineSpacingRaw = Number(src.lineSpacingPx);
  const maxWidthRaw = Number(src.maxWidthPct);
  const maxLinesRaw = Number(src.maxLines);
  const offsetXRaw = Number(src.offsetX);
  const offsetYRaw = Number(src.offsetY);
  const uppercaseLyrics = src.uppercaseLyrics === undefined ? true : Boolean(src.uppercaseLyrics);
  const textTransform =
    src.textTransform === 'none' ||
    src.textTransform === 'uppercase' ||
    src.textTransform === 'lowercase' ||
    src.textTransform === 'capitalize'
      ? src.textTransform
      : uppercaseLyrics
      ? 'uppercase'
      : 'none';

  return {
    ...DEFAULT_TYPOGRAPHY,
    fontFamily,
    fontWeight: [400, 500, 600, 700, 800, 900].includes(Number(src.fontWeight)) ? Number(src.fontWeight) : 700,
    maxFontSize,
    minFontSize,
    manualFontSize,
    lockFontSize: src.lockFontSize === undefined ? true : Boolean(src.lockFontSize),
    autoFitFullScreen: Boolean(src.autoFitFullScreen) || autoFitMode === 'fit_screen',
    textScalingMode,
    autoFitMode,
    autoFitScope:
      src.autoFitScope === 'song' || src.autoFitScope === 'slide' || src.autoFitScope === 'stanza'
        ? src.autoFitScope
        : 'stanza',
    lineHeight: Number.isFinite(lineHeightRaw) ? Math.min(1.85, Math.max(0.88, lineHeightRaw)) : 1.15,
    lineSpacingPx: Number.isFinite(lineSpacingRaw) ? Math.min(80, Math.max(-12, Math.round(lineSpacingRaw))) : 0,
    maxWidthPct: Number.isFinite(maxWidthRaw) ? Math.min(100, Math.max(50, Math.round(maxWidthRaw))) : 92,
    maxLines: Number.isFinite(maxLinesRaw) ? Math.min(8, Math.max(1, Math.round(maxLinesRaw))) : 4,
    textColor: sanitizeHexColor(src.textColor, '#FFFFFF'),
    accentColor: sanitizeHexColor(src.accentColor, '#FDE68A'),
    outlineColor: sanitizeHexColor(src.outlineColor, '#000000'),
    textAlign: src.textAlign === 'left' || src.textAlign === 'right' ? src.textAlign : 'center',
    verticalAlign: src.verticalAlign === 'top' || src.verticalAlign === 'bottom' ? src.verticalAlign : 'middle',
    textShadow: src.textShadow === undefined ? true : Boolean(src.textShadow),
    textOutline: Boolean(src.textOutline),
    textGlow: Boolean(src.textGlow),
    textGlowColor: sanitizeHexColor(src.textGlowColor, '#A78BFA'),
    textGlowIntensity: Number.isFinite(glowIntensityRaw) ? Math.min(1, Math.max(0.05, glowIntensityRaw)) : 0.4,
    textOpacity: Number.isFinite(textOpacityRaw) ? Math.min(1, Math.max(0.1, textOpacityRaw)) : 1,
    textTransform,
    textBackgroundOpacity: Number.isFinite(textBgOpacityRaw) ? Math.min(0.9, Math.max(0, textBgOpacityRaw)) : 0,
    backgroundOverlayOpacity: Number.isFinite(overlayOpacityRaw) ? Math.min(0.85, Math.max(0, overlayOpacityRaw)) : 0.25,
    safeAreaPaddingPct: Math.min(24, Math.max(1, Number(src.safeAreaPaddingPct) || 6)),
    displayMode,
    progressiveStyle,
    typographyStyleId,
    longTextPolicy:
      src.longTextPolicy === 'auto_split' || src.longTextPolicy === 'wrap_two_lines'
        ? src.longTextPolicy
        : 'shrink_then_split',
    uppercaseLyrics,
    transition:
      src.transition === 'none' || src.transition === 'slide' || src.transition === 'zoom'
        ? src.transition
        : 'fade',
    transitionDurationMs: Math.min(1200, Math.max(120, Number(src.transitionDurationMs) || 320)),
    textAnimation,
    textExitAnimation,
    textAnimationSpeedMs: Number.isFinite(speedRaw) ? Math.min(1800, Math.max(180, Math.round(speedRaw))) : 520,
    textAnimationDelayMs: Number.isFinite(delayRaw) ? Math.min(1200, Math.max(0, Math.round(delayRaw))) : 0,
    textAnimationEasing,
    textAnimationStaggerMs: Number.isFinite(staggerRaw) ? Math.min(220, Math.max(12, Math.round(staggerRaw))) : 55,
    textAnimationDistancePx: Number.isFinite(distRaw) ? Math.min(140, Math.max(8, Math.round(distRaw))) : 36,
    textAnimationBlurPx: Number.isFinite(blurRaw) ? Math.min(24, Math.max(0, Math.round(blurRaw))) : 8,
    textAnimationScale: Number.isFinite(scaleRaw) ? Math.min(1.35, Math.max(0.5, scaleRaw)) : 0.92,
    textAnimationIntensity: Number.isFinite(animIntensityRaw) ? Math.min(2, Math.max(0.25, animIntensityRaw)) : 1,
    motionLyricStyle,
    textEffect,
    letterSpacingEm: Number.isFinite(letterRaw) ? Math.min(0.28, Math.max(-0.06, letterRaw)) : 0.02,
    offsetX: Number.isFinite(offsetXRaw) ? Math.min(30, Math.max(-30, Math.round(offsetXRaw))) : 0,
    offsetY: Number.isFinite(offsetYRaw) ? Math.min(30, Math.max(-30, Math.round(offsetYRaw))) : 0,
    performanceMode:
      src.performanceMode === 'high' || src.performanceMode === 'low' ? src.performanceMode : 'auto',
  };
}

function sanitizeThemeForExport(theme: WorshipTheme): WorshipTheme {
  const safeBgUrl =
    theme.backgroundUrl && !theme.backgroundUrl.startsWith('blob:') ? theme.backgroundUrl : undefined;
  return {
    id: theme.id,
    name: theme.name,
    description: theme.description || '',
    backgroundType: theme.backgroundType,
    motionPreset: theme.motionPreset,
    motionConfig: theme.motionConfig,
    customMotionPalette: theme.customMotionPalette,
    backgroundUrl: safeBgUrl,
    backgroundColor: theme.backgroundColor,
    typography: theme.typography,
    createdByEmail: theme.createdByEmail,
    createdAt: theme.createdAt || new Date().toISOString(),
    updatedAt: theme.updatedAt || new Date().toISOString(),
  };
}

export function exportThemeToJson(theme: WorshipTheme): string {
  const payload: WorshipThemeExportPack = {
    format: 'gendev_worship_theme_pack',
    version: 1,
    exportedAt: new Date().toISOString(),
    themes: [sanitizeThemeForExport(theme)],
  };
  return JSON.stringify(payload, null, 2);
}

export function exportThemesPackToJson(themes: WorshipTheme[]): string {
  const payload: WorshipThemeExportPack = {
    format: 'gendev_worship_theme_pack',
    version: 1,
    exportedAt: new Date().toISOString(),
    themes: themes.map(sanitizeThemeForExport),
  };
  return JSON.stringify(payload, null, 2);
}

export function downloadThemeJsonFile(filenameBase: string, jsonContent: string): void {
  const slug =
    filenameBase
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'worship-theme';
  const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseImportedThemesJson(rawJson: string): WorshipTheme[] {
  const parsed = JSON.parse(rawJson) as unknown;
  let candidates: unknown[] = [];

  if (Array.isArray(parsed)) {
    candidates = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.themes)) {
      candidates = obj.themes;
    } else if (obj.typography || obj.name) {
      candidates = [obj];
    }
  }

  if (candidates.length === 0) {
    throw new Error('File JSON tidak berisi data tema Motion Lyric yang valid.');
  }

  const now = new Date().toISOString();
  const imported: WorshipTheme[] = [];

  for (let i = 0; i < candidates.length; i++) {
    const item = candidates[i];
    if (!item || typeof item !== 'object') continue;
    const raw = item as Record<string, unknown>;

    const rawBgType =
      raw.backgroundType === 'image' || raw.backgroundType === 'video' || raw.backgroundType === 'color'
        ? raw.backgroundType
        : 'motion';

    const rawUrl = typeof raw.backgroundUrl === 'string' ? raw.backgroundUrl.trim() : '';
    const isPortableUrl =
      rawUrl.startsWith('/') ||
      rawUrl.startsWith('http://') ||
      rawUrl.startsWith('https://') ||
      rawUrl.startsWith('data:image/');

    const backgroundType: WorshipTheme['backgroundType'] =
      (rawBgType === 'image' || rawBgType === 'video') && !isPortableUrl ? 'motion' : rawBgType;

    const customMotionPalette = sanitizeMotionPalette(raw.customMotionPalette);
    const motionConfig = sanitizeMotionConfig(raw.motionConfig);
    const motionPreset: MotionBackdropPreset =
      backgroundType === 'motion'
        ? VALID_MOTION_PRESETS.has(raw.motionPreset as MotionBackdropPreset) && raw.motionPreset !== 'none'
          ? (raw.motionPreset as MotionBackdropPreset)
          : 'prism_immersive'
        : 'none';

    imported.push({
      id: `theme-import-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 80) : `Tema Impor ${i + 1}`,
      description:
        typeof raw.description === 'string' && raw.description.trim()
          ? raw.description.trim().slice(0, 180)
          : 'Tema & Motion Lyric hasil impor',
      isBuiltIn: false,
      backgroundType,
      motionPreset: backgroundType === 'motion' ? motionPreset : undefined,
      motionConfig: backgroundType === 'motion' ? motionConfig : undefined,
      customMotionPalette: backgroundType === 'motion' ? customMotionPalette : undefined,
      backgroundUrl: backgroundType === 'image' || backgroundType === 'video' ? rawUrl : undefined,
      backgroundColor: sanitizeHexColor(raw.backgroundColor, '#090D1F'),
      typography: sanitizeTypographyForImport(raw.typography),
      createdByEmail: typeof raw.createdByEmail === 'string' ? raw.createdByEmail.slice(0, 140) : undefined,
      createdAt: now,
      updatedAt: now,
    });
  }

  if (imported.length === 0) {
    throw new Error('Tidak ada tema valid yang dapat diimpor dari file JSON tersebut.');
  }

  return imported;
}
