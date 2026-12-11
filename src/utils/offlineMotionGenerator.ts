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

export type OfflineMotionArchitecture =
  | 'all'
  | 'swiss_architectural'
  | 'editorial_serif'
  | 'kinetic_stage'
  | 'topographic_calm'
  | 'broadcast_clean';

export type OfflineColorMood =
  | 'auto'
  | 'gelap_elegan'
  | 'hangat_khidmat'
  | 'alam_teduh'
  | 'cerah_energi'
  | 'monokrom_tajam';

export interface OfflineGeneratorOptions {
  architecture?: OfflineMotionArchitecture;
  mood?: OfflineColorMood;
  displayMode?: LyricsDisplayMode;
  textAlign?: 'left' | 'center' | 'right';
  songContext?: string;
  seed?: number;
  count?: number;
}

export const GLOW_EFFECT_BLOCKLIST = new Set<TextEffectStyle>([
  'gold_leaf_glow',
  'neon_blue_outline',
  'split_highlight',
  'gradient_aurora',
]);

export const GLOW_ANIMATION_BLOCKLIST = new Set<TextEntranceAnimation>([
  'glow_expand',
  'blur_reveal',
]);

export const GLOW_LAYOUT_BLOCKLIST = new Set<MotionLyricLayout>([
  'cinematic_glow',
]);

interface MoodPaletteSpec {
  id: Exclude<OfflineColorMood, 'auto'>;
  label: string;
  presets: MotionBackdropPreset[];
  backgroundColor: string;
  textColor: string;
  accentColor: string;
  outlineColor: string;
  customPalettes: MotionPalette[];
}

const MOOD_PALETTES: MoodPaletteSpec[] = [
  {
    id: 'gelap_elegan',
    label: 'Teal Arsitektural',
    presets: ['swiss_grid_slate', 'indigo_kinetic_bars', 'cobalt_blueprint'],
    backgroundColor: '#0B1D26',
    textColor: '#F8FAFC',
    accentColor: '#2DD4BF',
    outlineColor: '#020617',
    customPalettes: [
      {
        base: 'linear-gradient(140deg, #09202B 0%, #134E4A 52%, #06141C 100%)',
        glow1: 'linear-gradient(125deg, rgba(45, 212, 191, 0.24) 0%, transparent 48%)',
        glow2: 'linear-gradient(315deg, rgba(14, 165, 233, 0.18) 0%, transparent 44%)',
        ray: 'repeating-linear-gradient(90deg, rgba(255,255,255,0.06) 0 1px, transparent 1px 140px)',
        accent: 'linear-gradient(115deg, transparent 42%, rgba(45, 212, 191, 0.16) 50%, transparent 58%)',
      },
      {
        base: 'linear-gradient(160deg, #1E1B4B 0%, #312E81 54%, #110F33 100%)',
        glow1: 'linear-gradient(135deg, rgba(129, 140, 248, 0.26) 0%, transparent 50%)',
        glow2: 'linear-gradient(290deg, rgba(99, 102, 241, 0.22) 0%, transparent 48%)',
        ray: 'repeating-linear-gradient(120deg, rgba(199, 210, 254, 0.08) 0 2px, transparent 2px 120px)',
        accent: 'linear-gradient(108deg, transparent 40%, rgba(199, 210, 254, 0.14) 50%, transparent 60%)',
      },
    ],
  },
  {
    id: 'hangat_khidmat',
    label: 'Hangat Terakota',
    presets: ['terracotta_strata', 'burgundy_ribbon', 'ochre_horizon'],
    backgroundColor: '#4A1D12',
    textColor: '#FFF7ED',
    accentColor: '#FBBF24',
    outlineColor: '#1C0F08',
    customPalettes: [
      {
        base: 'linear-gradient(155deg, #4A1D12 0%, #7C2D12 52%, #290E08 100%)',
        glow1: 'linear-gradient(128deg, rgba(251, 146, 60, 0.28) 0%, transparent 50%)',
        glow2: 'linear-gradient(310deg, rgba(245, 158, 11, 0.22) 0%, transparent 46%)',
        ray: 'repeating-linear-gradient(180deg, rgba(253, 186, 116, 0.09) 0 2px, transparent 2px 96px)',
        accent: 'linear-gradient(120deg, transparent 40%, rgba(255, 237, 213, 0.14) 50%, transparent 60%)',
      },
      {
        base: 'linear-gradient(155deg, #4C0519 0%, #881337 55%, #270410 100%)',
        glow1: 'linear-gradient(135deg, rgba(251, 113, 133, 0.24) 0%, transparent 50%)',
        glow2: 'linear-gradient(315deg, rgba(244, 63, 94, 0.2) 0%, transparent 45%)',
        ray: 'repeating-linear-gradient(135deg, rgba(254, 205, 211, 0.08) 0 1px, transparent 1px 110px)',
        accent: 'linear-gradient(112deg, transparent 42%, rgba(255, 228, 230, 0.14) 50%, transparent 58%)',
      },
    ],
  },
  {
    id: 'alam_teduh',
    label: 'Pinus Zamrud',
    presets: ['forest_contour', 'swiss_grid_slate', 'ochre_horizon'],
    backgroundColor: '#072E23',
    textColor: '#ECFDF5',
    accentColor: '#34D399',
    outlineColor: '#03120D',
    customPalettes: [
      {
        base: 'linear-gradient(165deg, #072E23 0%, #0F4F3C 54%, #041A14 100%)',
        glow1: 'linear-gradient(140deg, rgba(52, 211, 153, 0.24) 0%, transparent 48%)',
        glow2: 'linear-gradient(320deg, rgba(16, 185, 129, 0.2) 0%, transparent 44%)',
        ray: 'repeating-linear-gradient(15deg, rgba(167, 243, 208, 0.09) 0 1px, transparent 1px 128px)',
        accent: 'linear-gradient(115deg, transparent 40%, rgba(209, 250, 229, 0.14) 50%, transparent 60%)',
      },
    ],
  },
  {
    id: 'cerah_energi',
    label: 'Kobalt & Gading Matte',
    presets: ['cobalt_blueprint', 'indigo_kinetic_bars', 'terracotta_strata'],
    backgroundColor: '#0E2F6B',
    textColor: '#FFFFFF',
    accentColor: '#7DD3FC',
    outlineColor: '#040B18',
    customPalettes: [
      {
        base: 'linear-gradient(145deg, #0E2F6B 0%, #1D4ED8 54%, #07193D 100%)',
        glow1: 'linear-gradient(120deg, rgba(96, 165, 250, 0.28) 0%, transparent 50%)',
        glow2: 'linear-gradient(300deg, rgba(56, 189, 248, 0.22) 0%, transparent 45%)',
        ray: 'repeating-linear-gradient(90deg, rgba(219, 234, 254, 0.09) 0 1px, transparent 1px 110px)',
        accent: 'linear-gradient(110deg, transparent 40%, rgba(219, 234, 254, 0.16) 50%, transparent 60%)',
      },
      {
        base: 'linear-gradient(160deg, #EDE7DC 0%, #E4DCCB 58%, #D9CFBC 100%)',
        glow1: 'linear-gradient(135deg, rgba(180, 83, 9, 0.12) 0%, transparent 45%)',
        glow2: 'linear-gradient(315deg, rgba(15, 118, 110, 0.1) 0%, transparent 45%)',
        ray: 'repeating-linear-gradient(90deg, rgba(24, 24, 27, 0.05) 0 1px, transparent 1px 160px)',
        accent: 'linear-gradient(115deg, transparent 44%, rgba(255, 255, 255, 0.35) 50%, transparent 56%)',
      },
    ],
  },
  {
    id: 'monokrom_tajam',
    label: 'Monokrom Grafit',
    presets: ['monolith_charcoal', 'swiss_grid_slate', 'burgundy_ribbon'],
    backgroundColor: '#18181B',
    textColor: '#FFFFFF',
    accentColor: '#FDE047',
    outlineColor: '#000000',
    customPalettes: [
      {
        base: 'linear-gradient(155deg, #18181B 0%, #27272A 55%, #09090B 100%)',
        glow1: 'linear-gradient(135deg, rgba(255, 255, 255, 0.11) 0%, transparent 45%)',
        glow2: 'linear-gradient(315deg, rgba(250, 204, 21, 0.12) 0%, transparent 42%)',
        ray: 'repeating-linear-gradient(135deg, rgba(255, 255, 255, 0.065) 0 1px, transparent 1px 136px)',
        accent: 'linear-gradient(118deg, transparent 42%, rgba(255, 255, 255, 0.12) 50%, transparent 58%)',
      },
    ],
  },
];

interface ArchitectureRecipe {
  id: Exclude<OfflineMotionArchitecture, 'all'>;
  titlePrefix: string;
  desc: string;
  fonts: string[];
  fontWeight: number;
  animations: TextEntranceAnimation[];
  effects: TextEffectStyle[];
  layouts: MotionLyricLayout[];
  defaultAlign: 'left' | 'center' | 'right';
  uppercase: boolean;
  maxFontSize: number;
  letterSpacingEm: number;
  speedMs: number;
}

const ARCHITECTURE_RECIPES: ArchitectureRecipe[] = [
  {
    id: 'swiss_architectural',
    titlePrefix: 'Swiss Grid',
    desc: 'Tipografi presisi grid arsitektural rata tepi dengan kontras tajam tanpa pendaran glow',
    fonts: ['Bricolage Grotesque', 'Space Grotesk', 'Manrope'],
    fontWeight: 800,
    animations: ['clip_reveal_up', 'scale_anchor_left', 'broadcast_push'],
    effects: ['architectural_block', 'accent_left_bar', 'duotone_clean'],
    layouts: ['asymmetric_poster', 'standard'],
    defaultAlign: 'left',
    uppercase: true,
    maxFontSize: 84,
    letterSpacingEm: 0.01,
    speedMs: 580,
  },
  {
    id: 'editorial_serif',
    titlePrefix: 'Liturgi Editorial',
    desc: 'Paduan serif sastra modern berwibawa untuk penyembahan mendalam yang nyaman di mata',
    fonts: ['Fraunces', 'Lora', 'Cormorant Garamond', 'Bitter'],
    fontWeight: 700,
    animations: ['swing_door', 'drift_settle_down', 'drop_curtain'],
    effects: ['serif_sans_contrast', 'editorial_badge', 'editorial_serif'],
    layouts: ['split_cadence', 'spotlight_emphasis'],
    defaultAlign: 'center',
    uppercase: false,
    maxFontSize: 82,
    letterSpacingEm: 0.01,
    speedMs: 620,
  },
  {
    id: 'kinetic_stage',
    titlePrefix: 'Kinetik Panggung',
    desc: 'Irama tipografi dinamis bertempo tinggi untuk pujian bersukacita dengan tepi huruf bersih',
    fonts: ['Big Shoulders Display', 'Archivo Black', 'Righteous', 'Syne'],
    fontWeight: 800,
    animations: ['skew_snap_in', 'squeeze_lock', 'staircase_cascade'],
    effects: ['outline_crisp_ink', 'duotone_clean', 'lower_band_rule'],
    layouts: ['monolith_column', 'kinetic_hero'],
    defaultAlign: 'center',
    uppercase: true,
    maxFontSize: 92,
    letterSpacingEm: 0.03,
    speedMs: 560,
  },
  {
    id: 'topographic_calm',
    titlePrefix: 'Kontur Teduh',
    desc: 'Komposisi kontur tenang & ruang napas lega agar jemaat fokus pada makna lirik',
    fonts: ['Lexend', 'DM Sans', 'Outfit', 'Plus Jakarta Sans'],
    fontWeight: 700,
    animations: ['clip_center_open', 'diagonal_glide', 'accordion_unfold'],
    effects: ['lower_band_rule', 'double_rule', 'none'],
    layouts: ['stanza_contrast', 'editorial_stack'],
    defaultAlign: 'center',
    uppercase: true,
    maxFontSize: 82,
    letterSpacingEm: 0.02,
    speedMs: 600,
  },
  {
    id: 'broadcast_clean',
    titlePrefix: 'Siaran Presisi',
    desc: 'Tampilan bersih bergaya broadcast studio modern dengan keterbacaan instan di layar proyektor & live stream',
    fonts: ['JetBrains Mono', 'Manrope', 'Sora', 'Poppins'],
    fontWeight: 700,
    animations: ['flip_horizon', 'typewriter_wipe', 'slide_stagger'],
    effects: ['editorial_badge', 'square_frame', 'strip_bars'],
    layouts: ['standard', 'editorial_stack', 'split_cadence', 'stanza_contrast'],
    defaultAlign: 'center',
    uppercase: true,
    maxFontSize: 80,
    letterSpacingEm: 0.02,
    speedMs: 580,
  },
];

function hashSeed(input: string, baseSeed: number): number {
  let h = (baseSeed ^ 0x811c9dc5) >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

function inferMoodFromSongContext(songContext: string): Exclude<OfflineColorMood, 'auto'> {
  const s = songContext.toLowerCase();
  if (/sukacita|sorak|menari|raja|kuasa|menang|api|bangkit/.test(s)) return 'cerah_energi';
  if (/kasih|doa|khidmat|teduh|damai|hadirat|bapa|tenang|sembah/.test(s)) return 'alam_teduh';
  if (/salib|darah|korban|rindu|anugerah|perjamuan/.test(s)) return 'hangat_khidmat';
  if (/kudus|mulia|besar|pencipta|terang/.test(s)) return 'gelap_elegan';
  return 'gelap_elegan';
}

export function generateOfflineMotionThemes(options: OfflineGeneratorOptions = {}): WorshipTheme[] {
  const count = Math.max(1, Math.min(8, options.count ?? 4));
  const seedBase = Number.isFinite(options.seed) ? Math.abs(Math.floor(options.seed!)) : Date.now();
  const contextText = (options.songContext || '').trim();
  const contextHash = hashSeed(contextText || 'gendev-offline-motion', seedBase);

  const requestedArch = options.architecture && options.architecture !== 'all' ? options.architecture : null;
  const requestedMood: Exclude<OfflineColorMood, 'auto'> | null =
    options.mood && options.mood !== 'auto'
      ? options.mood
      : contextText
      ? inferMoodFromSongContext(contextText)
      : null;

  const archPool = requestedArch
    ? [ARCHITECTURE_RECIPES.find((a) => a.id === requestedArch)!]
    : [...ARCHITECTURE_RECIPES];

  const rotatedArchs = archPool.map((_, i) => archPool[(i + (contextHash % archPool.length)) % archPool.length]);

  const usedFonts = new Set<string>();
  const usedPresets = new Set<MotionBackdropPreset>();
  const usedAnimations = new Set<TextEntranceAnimation>();
  const usedEffects = new Set<TextEffectStyle>();
  const usedLayouts = new Set<MotionLyricLayout>();

  const ALL_GLOW_FREE_LAYOUTS: MotionLyricLayout[] = [
    'asymmetric_poster',
    'split_cadence',
    'monolith_column',
    'stanza_contrast',
    'editorial_stack',
    'spotlight_emphasis',
    'kinetic_hero',
    'standard',
  ];

  const pickDistinct = <T extends string>(
    pool: T[],
    used: Set<T>,
    offset: number,
    fallbackPool?: T[]
  ): T => {
    const startIdx = (contextHash + offset) % pool.length;
    for (let i = 0; i < pool.length; i++) {
      const candidate = pool[(startIdx + i) % pool.length];
      if (!used.has(candidate)) {
        used.add(candidate);
        return candidate;
      }
    }
    if (fallbackPool && fallbackPool.length > 0) {
      const fbStart = (contextHash + offset) % fallbackPool.length;
      for (let i = 0; i < fallbackPool.length; i++) {
        const candidate = fallbackPool[(fbStart + i) % fallbackPool.length];
        if (!used.has(candidate)) {
          used.add(candidate);
          return candidate;
        }
      }
    }
    return pool[startIdx];
  };

  const results: WorshipTheme[] = [];
  const nowIso = new Date().toISOString();

  for (let i = 0; i < count; i++) {
    const arch = requestedArch ? rotatedArchs[0] : rotatedArchs[i % rotatedArchs.length];
    const moodSpec = requestedMood
      ? MOOD_PALETTES.find((m) => m.id === requestedMood) || MOOD_PALETTES[0]
      : MOOD_PALETTES[(contextHash + i) % MOOD_PALETTES.length];

    const fontFamily = pickDistinct(arch.fonts, usedFonts, i * 3 + 1);
    const motionPreset = pickDistinct(moodSpec.presets, usedPresets, i * 5 + 2);
    const textAnimation = pickDistinct(arch.animations, usedAnimations, i * 7 + 3);
    const textEffect = pickDistinct(arch.effects, usedEffects, i * 11 + 5);
    const motionLyricStyle = pickDistinct(
      arch.layouts,
      usedLayouts,
      i * 13 + 7,
      ALL_GLOW_FREE_LAYOUTS
    );

    // Include light ivory matte or crisp strata palette when mood is auto or cerah_energi so batches look vividly distinct
    const useLightIvory =
      !requestedArch && moodSpec.id === 'cerah_energi' && moodSpec.customPalettes.length > 1 && i === count - 1;
    const useCustomStrataPalette = useLightIvory || (!requestedArch && i === count - 2 && moodSpec.customPalettes.length > 0);
    const customPalette = useLightIvory
      ? moodSpec.customPalettes[1]
      : useCustomStrataPalette
      ? moodSpec.customPalettes[(contextHash + i) % moodSpec.customPalettes.length]
      : undefined;

    const effectiveBgColor = useLightIvory ? '#EDE7DC' : moodSpec.backgroundColor;
    const effectiveTextColor = useLightIvory ? '#18181B' : moodSpec.textColor;
    const effectiveAccentColor = useLightIvory ? '#B45309' : moodSpec.accentColor;
    const effectiveOutlineColor = useLightIvory ? '#FAF7F2' : moodSpec.outlineColor;

    const resolvedAlign = options.textAlign || arch.defaultAlign;
    const resolvedDisplayMode: LyricsDisplayMode =
      options.displayMode || (i === 2 ? 'single_line' : 'double_line');

    const typography: TypographyConfig = {
      ...DEFAULT_TYPOGRAPHY,
      fontFamily,
      fontWeight: arch.fontWeight,
      maxFontSize: fontFamily === 'Big Shoulders Display' ? 96 : arch.maxFontSize,
      minFontSize: 46,
      manualFontSize: fontFamily === 'Big Shoulders Display' ? 96 : arch.maxFontSize,
      lockFontSize: true,
      autoFitFullScreen: false,
      textColor: effectiveTextColor,
      accentColor: effectiveAccentColor,
      outlineColor: effectiveOutlineColor,
      textAlign: resolvedAlign,
      verticalAlign: 'middle',
      textShadow: false,
      textOutline: textEffect === 'outline_crisp_ink',
      textBackgroundOpacity: 0,
      backgroundOverlayOpacity: useLightIvory ? 0 : 0.06,
      safeAreaPaddingPct: resolvedAlign === 'left' ? 8 : 7,
      displayMode: resolvedDisplayMode,
      longTextPolicy: 'shrink_then_split',
      uppercaseLyrics: arch.uppercase,
      transition: resolvedAlign === 'left' ? 'slide' : 'fade',
      transitionDurationMs: arch.speedMs,
      textAnimation,
      textAnimationSpeedMs: arch.speedMs,
      motionLyricStyle,
      textEffect,
      letterSpacingEm: arch.letterSpacingEm,
    };

    const topicTag = contextText
      ? ` · ${contextText.slice(0, 22).trim()}`
      : '';

    results.push({
      id: `theme-offline-${seedBase}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${arch.titlePrefix} — ${fontFamily}${topicTag}`,
      description: `${arch.desc} · Palet ${useLightIvory ? 'Gading Editorial Matte' : moodSpec.label} tanpa efek glow.`,
      isBuiltIn: false,
      backgroundType: 'motion',
      motionPreset,
      customMotionPalette: customPalette,
      backgroundColor: effectiveBgColor,
      typography,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  return results;
}
