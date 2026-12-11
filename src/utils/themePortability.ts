import type {
  LyricsDisplayMode,
  MotionBackdropPreset,
  MotionLyricLayout,
  MotionPalette,
  TextEffectStyle,
  TextEntranceAnimation,
  TypographyConfig,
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
const VALID_MOTION_STYLES = new Set<MotionLyricLayout>(MOTION_LYRIC_LAYOUT_OPTIONS.map((o) => o.id));
const VALID_FONTS = new Set<string>(WORSHIP_FONT_OPTIONS);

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

function sanitizeTypographyForImport(raw: unknown): TypographyConfig {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const maxFontSize = Math.min(200, Math.max(36, Math.round(Number(src.maxFontSize) || 84)));
  const minFontSize = Math.min(maxFontSize, Math.max(28, Math.round(Number(src.minFontSize) || 46)));
  const manualFontSize =
    src.manualFontSize === null
      ? null
      : Math.min(200, Math.max(36, Math.round(Number(src.manualFontSize) || maxFontSize)));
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
  const motionLyricStyle = VALID_MOTION_STYLES.has(src.motionLyricStyle as MotionLyricLayout)
    ? (src.motionLyricStyle as MotionLyricLayout)
    : 'standard';

  const overlayOpacityRaw = Number(src.backgroundOverlayOpacity);
  const textBgOpacityRaw = Number(src.textBackgroundOpacity);
  const speedRaw = Number(src.textAnimationSpeedMs);
  const letterRaw = Number(src.letterSpacingEm);

  return {
    ...DEFAULT_TYPOGRAPHY,
    fontFamily,
    fontWeight: [500, 600, 700, 800, 900].includes(Number(src.fontWeight)) ? Number(src.fontWeight) : 700,
    maxFontSize,
    minFontSize,
    manualFontSize,
    lockFontSize: src.lockFontSize === undefined ? true : Boolean(src.lockFontSize),
    autoFitFullScreen: Boolean(src.autoFitFullScreen),
    autoFitScope:
      src.autoFitScope === 'song' || src.autoFitScope === 'slide' || src.autoFitScope === 'stanza'
        ? src.autoFitScope
        : 'stanza',
    textColor: sanitizeHexColor(src.textColor, '#FFFFFF'),
    accentColor: sanitizeHexColor(src.accentColor, '#FDE68A'),
    outlineColor: sanitizeHexColor(src.outlineColor, '#000000'),
    textAlign: src.textAlign === 'left' || src.textAlign === 'right' ? src.textAlign : 'center',
    verticalAlign: src.verticalAlign === 'top' || src.verticalAlign === 'bottom' ? src.verticalAlign : 'middle',
    textShadow: src.textShadow === undefined ? true : Boolean(src.textShadow),
    textOutline: Boolean(src.textOutline),
    textBackgroundOpacity: Number.isFinite(textBgOpacityRaw) ? Math.min(0.9, Math.max(0, textBgOpacityRaw)) : 0,
    backgroundOverlayOpacity: Number.isFinite(overlayOpacityRaw) ? Math.min(0.85, Math.max(0, overlayOpacityRaw)) : 0.25,
    safeAreaPaddingPct: Math.min(18, Math.max(4, Number(src.safeAreaPaddingPct) || 6)),
    displayMode,
    longTextPolicy:
      src.longTextPolicy === 'auto_split' || src.longTextPolicy === 'wrap_two_lines'
        ? src.longTextPolicy
        : 'shrink_then_split',
    uppercaseLyrics: src.uppercaseLyrics === undefined ? true : Boolean(src.uppercaseLyrics),
    transition:
      src.transition === 'none' || src.transition === 'slide' || src.transition === 'zoom'
        ? src.transition
        : 'fade',
    transitionDurationMs: Math.min(1200, Math.max(120, Number(src.transitionDurationMs) || 320)),
    textAnimation,
    textAnimationSpeedMs: Number.isFinite(speedRaw) ? Math.min(1200, Math.max(200, Math.round(speedRaw))) : 500,
    motionLyricStyle,
    textEffect,
    letterSpacingEm: Number.isFinite(letterRaw) ? Math.min(0.25, Math.max(-0.04, letterRaw)) : 0.02,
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
    const motionPreset: MotionBackdropPreset =
      backgroundType === 'motion'
        ? VALID_MOTION_PRESETS.has(raw.motionPreset as MotionBackdropPreset) && raw.motionPreset !== 'none'
          ? (raw.motionPreset as MotionBackdropPreset)
          : 'royal_aurora'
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
