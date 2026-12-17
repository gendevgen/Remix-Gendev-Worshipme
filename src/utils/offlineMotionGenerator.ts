import type {
  LyricsDisplayMode,
  MotionBackdropPreset,
  MotionLyricLayout,
  MotionPalette,
  TextEffectStyle,
  TextEntranceAnimation,
  WorshipTheme,
} from '@/src/types';
import { DEFAULT_TYPOGRAPHY } from '@/src/utils/dynamicLyrics';

export type OfflineArchitectureId =
  | 'cathedral_modern'
  | 'concert_kinetic_echo'
  | 'editorial_daylight_minimal'
  | 'swiss_architectural'
  | 'editorial_liturgical'
  | 'concert_monolith'
  | 'broadcast_blueprint'
  | 'celestial_script'
  | 'blockbuster_poster'
  | 'brush_swoosh';

export type OfflineMoodId =
  | 'auto'
  | 'khidmat_doa'
  | 'pujian_agung'
  | 'refleksi_teduh'
  | 'cerah_energi'
  | 'perayaan_youth';

export interface OfflineMotionGenerateOptions {
  architecture?: OfflineArchitectureId | 'all' | (string & {});
  mood?: OfflineMoodId | (string & {});
  displayMode?: LyricsDisplayMode;
  textAlign?: 'left' | 'center' | 'right';
  songContext?: string;
  seed?: number;
  count?: number;
}

export interface OfflineArchitectureSpec {
  id: OfflineArchitectureId;
  label: string;
  tagline: string;
  fonts: string[];
  animations: TextEntranceAnimation[];
  effects: TextEffectStyle[];
  layouts: MotionLyricLayout[];
  alignments: Array<'left' | 'center'>;
  uppercase: boolean;
  defaultWeight: number;
  preferredPresets?: MotionBackdropPreset[];
  preserveScenicBackdrop?: boolean;
}

export interface OfflineMoodPaletteSpec {
  id: Exclude<OfflineMoodId, 'auto'>;
  label: string;
  presets: MotionBackdropPreset[];
  backgroundColor: string;
  textColor: string;
  accentColors: string[];
  outlineColor: string;
  customStrataPalettes: MotionPalette[];
}

export const OFFLINE_ARCHITECTURES: OfflineArchitectureSpec[] = [
  {
    id: 'cathedral_modern',
    label: 'Katedral Neo-Gotik',
    tagline: 'Arsitektur katedral emas, kaca patri & ornamen kristal liturgi modern',
    fonts: ['Cinzel', 'Cormorant Garamond', 'Playfair Display', 'Fraunces'],
    animations: ['drift_settle_down', 'accordion_unfold', 'clip_center_open', 'swing_door'],
    effects: ['cathedral_crest_divider', 'double_rule', 'serif_sans_contrast', 'editorial_badge'],
    layouts: ['editorial_stack', 'split_cadence', 'standard', 'spotlight_emphasis'],
    alignments: ['center', 'center'],
    uppercase: false,
    defaultWeight: 700,
    preferredPresets: ['cathedral_arch_gold', 'stained_glass_prism', 'olive_parchment_cross', 'aurora_jade_silk'],
    preserveScenicBackdrop: true,
  },
  {
    id: 'concert_kinetic_echo',
    label: 'Gema Konser LED',
    tagline: 'Tipografi raksasa panggung LED dengan efek gema bayangan & pita sorot tajam',
    fonts: ['Space Grotesk', 'Syne', 'Big Shoulders Display', 'Archivo Black'],
    animations: ['squeeze_lock', 'skew_snap_in', 'broadcast_push', 'flip_horizon'],
    effects: ['stacked_echo_ghost', 'editorial_highlight_tape', 'blockbuster_clean_stack', 'outline_crisp_ink'],
    layouts: ['concert_billboard', 'poster_hero_stack', 'monolith_column', 'kinetic_hero'],
    alignments: ['center', 'center'],
    uppercase: true,
    defaultWeight: 900,
    preferredPresets: ['kinetic_vinyl_noir', 'cyber_grid_cobalt', 'solar_eclipse_obsidian', 'indigo_kinetic_bars'],
    preserveScenicBackdrop: true,
  },
  {
    id: 'editorial_daylight_minimal',
    label: 'Minimalis Studio',
    tagline: 'Gaya majalah Bauhaus terang, Skandinavia & bingkai sudut bidikan HD',
    fonts: ['Bricolage Grotesque', 'Plus Jakarta Sans', 'Sora', 'Manrope'],
    animations: ['clip_reveal_up', 'scale_anchor_left', 'broadcast_push', 'staircase_cascade'],
    effects: ['editorial_highlight_tape', 'kinetic_corner_brackets', 'lower_band_rule', 'architectural_block'],
    layouts: ['magazine_spread', 'asymmetric_poster', 'standard', 'split_cadence'],
    alignments: ['left', 'center'],
    uppercase: true,
    defaultWeight: 800,
    preferredPresets: ['bauhaus_warm_sand', 'nordic_frost_minimal', 'topo_relief_sage', 'coral_horizon_bloom'],
    preserveScenicBackdrop: true,
  },
  {
    id: 'celestial_script',
    label: 'Skrip Awan Surgawi',
    tagline: 'Tulisan tangan putih tajam di atas awan emas khidmat (gaya Tuhan Allah Hadir)',
    fonts: ['Dancing Script', 'Playfair Display', 'Cormorant Garamond', 'Lora'],
    animations: ['drift_settle_down', 'clip_center_open', 'swing_door', 'accordion_unfold'],
    effects: ['script_celestial_ink', 'serif_sans_contrast', 'editorial_serif', 'lower_band_rule'],
    layouts: ['standard', 'split_cadence', 'editorial_stack', 'spotlight_emphasis'],
    alignments: ['center', 'center'],
    uppercase: false,
    defaultWeight: 700,
    preferredPresets: ['heavenly_gold_clouds', 'ochre_horizon', 'terracotta_strata', 'burgundy_ribbon'],
    preserveScenicBackdrop: true,
  },
  {
    id: 'blockbuster_poster',
    label: 'Poster Hadirat Awan',
    tagline: 'Huruf kapital tebal bertumpuk putih murni di atas awan langit biru-emas dramatis',
    fonts: ['Montserrat', 'Outfit', 'Plus Jakarta Sans', 'Archivo Black'],
    animations: ['clip_reveal_up', 'squeeze_lock', 'flip_horizon', 'broadcast_push'],
    effects: ['blockbuster_clean_stack', 'duotone_clean', 'lower_band_rule', 'outline_crisp_ink'],
    layouts: ['poster_hero_stack', 'monolith_column', 'asymmetric_poster', 'kinetic_hero'],
    alignments: ['center', 'center'],
    uppercase: true,
    defaultWeight: 900,
    preferredPresets: ['celestial_amber_clouds', 'cobalt_blueprint', 'swiss_grid_slate', 'indigo_kinetic_bars'],
    preserveScenicBackdrop: true,
  },
  {
    id: 'brush_swoosh',
    label: 'Kuas Senja Swoosh',
    tagline: 'Tipografi kuas miring ekspresif putih dengan garis lengkung swoosh di langit senja',
    fonts: ['Permanent Marker', 'Righteous', 'Syne', 'Bricolage Grotesque'],
    animations: ['skew_snap_in', 'diagonal_glide', 'staircase_cascade', 'scale_anchor_left'],
    effects: ['brush_swoosh_underline', 'duotone_clean', 'outline_crisp_ink', 'lower_band_rule'],
    layouts: ['standard', 'asymmetric_poster', 'stanza_contrast', 'kinetic_hero'],
    alignments: ['center', 'center'],
    uppercase: true,
    defaultWeight: 700,
    preferredPresets: ['twilight_magenta_sky', 'burgundy_ribbon', 'indigo_kinetic_bars', 'cobalt_blueprint'],
    preserveScenicBackdrop: true,
  },
  {
    id: 'swiss_architectural',
    label: 'Arsitektur Swiss',
    tagline: 'Grid presisi, rata kiri/tengah, garis tegas, tanpa glow',
    fonts: ['Bricolage Grotesque', 'Space Grotesk', 'Plus Jakarta Sans', 'Sora'],
    animations: ['clip_reveal_up', 'scale_anchor_left', 'broadcast_push', 'diagonal_glide'],
    effects: ['architectural_block', 'lower_band_rule', 'editorial_badge', 'duotone_clean'],
    layouts: ['asymmetric_poster', 'split_cadence', 'standard', 'editorial_stack'],
    alignments: ['left', 'center'],
    uppercase: true,
    defaultWeight: 800,
  },
  {
    id: 'editorial_liturgical',
    label: 'Editorial Liturgi',
    tagline: 'Serif modern & ritme stanza lembut berkelas tanpa silau',
    fonts: ['Fraunces', 'Lora', 'Bitter', 'Cormorant Garamond'],
    animations: ['drift_settle_down', 'swing_door', 'accordion_unfold', 'clip_center_open'],
    effects: ['serif_sans_contrast', 'editorial_badge', 'double_rule', 'lower_band_rule'],
    layouts: ['split_cadence', 'editorial_stack', 'spotlight_emphasis', 'standard'],
    alignments: ['center', 'left'],
    uppercase: false,
    defaultWeight: 700,
  },
  {
    id: 'concert_monolith',
    label: 'Monolit Konser',
    tagline: 'Huruf tinggi solid, blok kontras tajam & tempo kinetik',
    fonts: ['Big Shoulders Display', 'Archivo Black', 'Righteous', 'Barlow Condensed'],
    animations: ['squeeze_lock', 'skew_snap_in', 'flip_horizon', 'staircase_cascade'],
    effects: ['outline_crisp_ink', 'duotone_clean', 'lower_band_rule', 'blockbuster_clean_stack'],
    layouts: ['monolith_column', 'stanza_contrast', 'poster_hero_stack', 'kinetic_hero'],
    alignments: ['center', 'center'],
    uppercase: true,
    defaultWeight: 800,
  },
  {
    id: 'broadcast_blueprint',
    label: 'Cetak Biru Pujian',
    tagline: 'Gaya siaran modern, terbaca dari jarak 30 meter, bebas pendaran',
    fonts: ['Manrope', 'Lexend', 'Sora', 'DM Sans'],
    animations: ['clip_center_open', 'diagonal_glide', 'staircase_cascade', 'broadcast_push'],
    effects: ['duotone_clean', 'lower_band_rule', 'architectural_block', 'editorial_badge'],
    layouts: ['standard', 'asymmetric_poster', 'split_cadence', 'stanza_contrast'],
    alignments: ['center', 'left'],
    uppercase: true,
    defaultWeight: 700,
  },
];

export const OFFLINE_MOODS: OfflineMoodPaletteSpec[] = [
  {
    id: 'khidmat_doa',
    label: 'Khidmat & Doa',
    presets: ['cathedral_arch_gold', 'desert_dunes_copper', 'olive_parchment_cross', 'heavenly_gold_clouds', 'burgundy_ribbon'],
    backgroundColor: '#2B130B',
    textColor: '#FFF7ED',
    accentColors: ['#FBBF24', '#FDBA74', '#FDA4AF', '#FDE68A'],
    outlineColor: '#140804',
    customStrataPalettes: [
      {
        base: 'linear-gradient(155deg, #2B130B 0%, #5A2213 55%, #1A0A06 100%)',
        glow1: 'linear-gradient(125deg, rgba(251, 191, 36, 0.2) 0%, transparent 46%)',
        glow2: 'linear-gradient(310deg, rgba(180, 83, 9, 0.24) 0%, transparent 44%)',
        ray: 'repeating-linear-gradient(168deg, rgba(254, 215, 170, 0.08) 0 1px, transparent 1px 96px)',
        accent: 'linear-gradient(115deg, transparent 42%, rgba(254, 243, 199, 0.13) 50%, transparent 58%)',
      },
      {
        base: 'linear-gradient(152deg, #3D0819 0%, #70102D 54%, #1E040C 100%)',
        glow1: 'linear-gradient(132deg, rgba(253, 164, 175, 0.22) 0%, transparent 46%)',
        glow2: 'linear-gradient(315deg, rgba(190, 18, 60, 0.22) 0%, transparent 44%)',
        ray: 'repeating-linear-gradient(135deg, rgba(255, 228, 230, 0.075) 0 2px, transparent 2px 110px)',
        accent: 'linear-gradient(118deg, transparent 42%, rgba(255, 241, 242, 0.12) 50%, transparent 58%)',
      },
    ],
  },
  {
    id: 'pujian_agung',
    label: 'Pujian Agung',
    presets: ['solar_eclipse_obsidian', 'stained_glass_prism', 'celestial_amber_clouds', 'cobalt_blueprint', 'indigo_kinetic_bars'],
    backgroundColor: '#0E244F',
    textColor: '#F8FAFC',
    accentColors: ['#7DD3FC', '#38BDF8', '#A5B4FC', '#FDBA74'],
    outlineColor: '#050E24',
    customStrataPalettes: [
      {
        base: 'linear-gradient(148deg, #0E244F 0%, #1E40AF 54%, #07122B 100%)',
        glow1: 'linear-gradient(126deg, rgba(125, 211, 252, 0.24) 0%, transparent 46%)',
        glow2: 'linear-gradient(310deg, rgba(59, 130, 246, 0.22) 0%, transparent 44%)',
        ray: 'repeating-linear-gradient(90deg, rgba(219, 234, 254, 0.08) 0 1px, transparent 1px 124px)',
        accent: 'linear-gradient(114deg, transparent 42%, rgba(224, 242, 254, 0.14) 50%, transparent 58%)',
      },
      {
        base: 'linear-gradient(154deg, #0A2530 0%, #155E75 54%, #06161E 100%)',
        glow1: 'linear-gradient(130deg, rgba(45, 212, 191, 0.22) 0%, transparent 46%)',
        glow2: 'linear-gradient(312deg, rgba(14, 116, 144, 0.24) 0%, transparent 44%)',
        ray: 'repeating-linear-gradient(0deg, rgba(204, 251, 241, 0.075) 0 1px, transparent 1px 108px)',
        accent: 'linear-gradient(112deg, transparent 42%, rgba(153, 246, 228, 0.14) 50%, transparent 58%)',
      },
    ],
  },
  {
    id: 'refleksi_teduh',
    label: 'Refleksi Teduh',
    presets: ['aurora_jade_silk', 'topo_relief_sage', 'forest_contour', 'swiss_grid_slate', 'olive_parchment_cross'],
    backgroundColor: '#07271E',
    textColor: '#ECFDF5',
    accentColors: ['#34D399', '#5EEAD4', '#A7F3D0', '#FDE68A'],
    outlineColor: '#031510',
    customStrataPalettes: [
      {
        base: 'linear-gradient(156deg, #07271E 0%, #115E49 54%, #031712 100%)',
        glow1: 'linear-gradient(135deg, rgba(52, 211, 153, 0.24) 0%, transparent 46%)',
        glow2: 'linear-gradient(318deg, rgba(16, 185, 129, 0.2) 0%, transparent 44%)',
        ray: 'repeating-linear-gradient(28deg, rgba(209, 250, 229, 0.075) 0 1px, transparent 1px 116px)',
        accent: 'linear-gradient(116deg, transparent 42%, rgba(167, 243, 208, 0.14) 50%, transparent 58%)',
      },
    ],
  },
  {
    id: 'cerah_energi',
    label: 'Cerah & Sukacita',
    presets: ['coral_horizon_bloom', 'bauhaus_warm_sand', 'nordic_frost_minimal', 'ochre_horizon', 'twilight_magenta_sky'],
    backgroundColor: '#361C06',
    textColor: '#FEFCE8',
    accentColors: ['#FDE047', '#FDBA74', '#F9A8D4', '#FEF08A'],
    outlineColor: '#1E0F03',
    customStrataPalettes: [
      {
        base: 'linear-gradient(164deg, #361C06 0%, #854D0E 54%, #1E0F03 100%)',
        glow1: 'linear-gradient(142deg, rgba(250, 204, 21, 0.24) 0%, transparent 46%)',
        glow2: 'linear-gradient(322deg, rgba(217, 119, 6, 0.22) 0%, transparent 44%)',
        ray: 'repeating-linear-gradient(180deg, rgba(254, 240, 138, 0.08) 0 1px, transparent 1px 92px)',
        accent: 'linear-gradient(114deg, transparent 42%, rgba(254, 249, 195, 0.14) 50%, transparent 58%)',
      },
      {
        // High-contrast Editorial Ivory Light Backdrop (dark ink text, zero dark scrim!)
        base: 'linear-gradient(155deg, #F3EEE4 0%, #E7DFCE 56%, #DDD2BD 100%)',
        glow1: 'linear-gradient(130deg, rgba(180, 83, 9, 0.12) 0%, transparent 44%)',
        glow2: 'linear-gradient(315deg, rgba(15, 118, 110, 0.12) 0%, transparent 44%)',
        ray: 'repeating-linear-gradient(90deg, rgba(24, 24, 27, 0.05) 0 1px, transparent 1px 128px)',
        accent: 'linear-gradient(115deg, transparent 42%, rgba(255, 255, 255, 0.26) 50%, transparent 58%)',
      },
    ],
  },
  {
    id: 'perayaan_youth',
    label: 'Perayaan & Youth',
    presets: ['cyber_grid_cobalt', 'kinetic_vinyl_noir', 'twilight_magenta_sky', 'monolith_charcoal', 'indigo_kinetic_bars'],
    backgroundColor: '#18181B',
    textColor: '#FFFFFF',
    accentColors: ['#F472B6', '#FDE047', '#38BDF8', '#A5B4FC'],
    outlineColor: '#000000',
    customStrataPalettes: [
      {
        base: 'linear-gradient(152deg, #18181B 0%, #27272A 54%, #09090B 100%)',
        glow1: 'linear-gradient(128deg, rgba(250, 204, 21, 0.15) 0%, transparent 44%)',
        glow2: 'linear-gradient(312deg, rgba(56, 189, 248, 0.16) 0%, transparent 44%)',
        ray: 'repeating-linear-gradient(135deg, rgba(255, 255, 255, 0.07) 0 1px, transparent 1px 136px)',
        accent: 'linear-gradient(112deg, transparent 42%, rgba(255, 255, 255, 0.12) 50%, transparent 58%)',
      },
    ],
  },
];

// Explicit blocklist of legacy glow/blur styles never emitted by the modern offline generator
export const GLOW_EFFECT_BLOCKLIST = new Set<TextEffectStyle>([
  'neon_blue_outline',
  'gold_leaf_glow',
  'split_highlight',
  'glass_pill',
]);

export const GLOW_ANIMATION_BLOCKLIST = new Set<TextEntranceAnimation>([
  'glow_expand',
  'blur_reveal',
]);

export const GLOW_LAYOUT_BLOCKLIST = new Set<MotionLyricLayout>(['cinematic_glow']);

// Global fallback pools (all non-glow, crisp, verified) in case count > 4 is ever requested
const SAFE_GLOBAL_FONTS = [
  'Montserrat',
  'Dancing Script',
  'Permanent Marker',
  'Bricolage Grotesque',
  'Fraunces',
  'Big Shoulders Display',
  'Manrope',
  'Archivo Black',
  'Lora',
  'Righteous',
  'Lexend',
  'Space Grotesk',
  'Outfit',
  'Syne',
];

const SAFE_GLOBAL_ANIMATIONS: TextEntranceAnimation[] = [
  'clip_reveal_up',
  'drift_settle_down',
  'skew_snap_in',
  'clip_center_open',
  'squeeze_lock',
  'broadcast_push',
  'swing_door',
  'staircase_cascade',
  'flip_horizon',
  'diagonal_glide',
  'scale_anchor_left',
  'accordion_unfold',
];

const SAFE_GLOBAL_EFFECTS: TextEffectStyle[] = [
  'editorial_highlight_tape',
  'kinetic_corner_brackets',
  'stacked_echo_ghost',
  'cathedral_crest_divider',
  'blockbuster_clean_stack',
  'script_celestial_ink',
  'brush_swoosh_underline',
  'architectural_block',
  'serif_sans_contrast',
  'duotone_clean',
  'lower_band_rule',
  'outline_crisp_ink',
  'editorial_badge',
  'double_rule',
];

const SAFE_GLOBAL_LAYOUTS: MotionLyricLayout[] = [
  'magazine_spread',
  'concert_billboard',
  'poster_hero_stack',
  'standard',
  'asymmetric_poster',
  'split_cadence',
  'monolith_column',
  'editorial_stack',
  'stanza_contrast',
  'kinetic_hero',
  'spotlight_emphasis',
];

function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function detectMoodFromContext(text?: string): Exclude<OfflineMoodId, 'auto'> | null {
  if (!text || !text.trim()) return null;
  const low = text.toLowerCase();
  if (/sorak|sukacita|bersorak|menari|bangkit|api|youth|semangat|hadirnya|senja|magenta|ceria/.test(low)) {
    return 'perayaan_youth';
  }
  if (/hadirat|raja|agung|mahakuasa|mulia|kemuliaan|takhta|hosana|haleluya|kuasa|awan|langit/.test(low)) {
    return 'pujian_agung';
  }
  if (/damai|teduh|tenang|sungai|kasih|air|pelindung|perlindungan|hening|sejuk/.test(low)) {
    return 'refleksi_teduh';
  }
  if (/doa|sujud|salib|sembah|khidmat|kudus|tuhan allah hadir|syukur|korban|anugerah/.test(low)) {
    return 'khidmat_doa';
  }
  if (/fajar|pagi|terang|harapan|cahaya|matahari|baru|cerah/.test(low)) {
    return 'cerah_energi';
  }
  return null;
}

function pickDistinct<T>(
  pool: readonly T[],
  fallbackPool: readonly T[],
  used: Set<T>,
  seedNum: number,
  offset: number
): T {
  const safePool = pool.length > 0 ? pool : fallbackPool;
  const startIdx = Math.abs(seedNum + offset) % safePool.length;
  for (let step = 0; step < safePool.length; step++) {
    const candidate = safePool[(startIdx + step) % safePool.length];
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
  }
  // Never repeat if fallbackPool still has unused safe items!
  const fbStart = Math.abs(seedNum + offset) % fallbackPool.length;
  for (let step = 0; step < fallbackPool.length; step++) {
    const candidate = fallbackPool[(fbStart + step) % fallbackPool.length];
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
  }
  const chosen = safePool[startIdx];
  used.add(chosen);
  return chosen;
}

function getCalibratedFontSize(font: string): { max: number; min: number } {
  if (font === 'Big Shoulders Display' || font === 'Barlow Condensed') {
    return { max: 94, min: 50 };
  }
  if (font === 'Dancing Script') {
    return { max: 92, min: 50 };
  }
  if (font === 'Montserrat' || font === 'Archivo Black') {
    return { max: 88, min: 48 };
  }
  if (font === 'Permanent Marker' || font === 'Righteous') {
    return { max: 84, min: 46 };
  }
  return { max: 84, min: 46 };
}

const STYLE_TITLE_PREFIXES: Record<OfflineArchitectureId, string[]> = {
  cathedral_modern: ['Katedral Emas', 'Kaca Patri', 'Liturgi Kristal', 'Sutra Zamrud'],
  concert_kinetic_echo: ['Gema Konser', 'Vinyl Noir', 'Revival Kobalt', 'Gerhana Obsidian'],
  editorial_daylight_minimal: ['Bauhaus Modern', 'Studio Embun', 'Topografi Sage', 'Tajuk Majalah'],
  celestial_script: ['Skrip Awan', 'Liturgi Surgawi', 'Kaligrafi Hadirat', 'Pujian Khidmat'],
  blockbuster_poster: ['Poster Hadirat', 'Awan Kemuliaan', 'Layar Megah', 'Gema Langit'],
  brush_swoosh: ['Kuas Senja', 'Sapuan Pujian', 'Swoosh Magenta', 'Ekspresi Sorak'],
  swiss_architectural: ['Arsitektur Swiss', 'Grid Presisi', 'Struktur Panggung', 'Geometri Jernih'],
  editorial_liturgical: ['Editorial Liturgi', 'Stanza Khidmat', 'Klasik Modern', 'Liturgi Teduh'],
  concert_monolith: ['Monolit Konser', 'Pilar Kinetik', 'Panggung Tegas', 'Kontras Solid'],
  broadcast_blueprint: ['Cetak Biru', 'Siaran Jernih', 'Studio Pujian', 'Minimalis HD'],
};

const LIGHT_SAFE_EFFECTS: TextEffectStyle[] = [
  'editorial_highlight_tape',
  'kinetic_corner_brackets',
  'lower_band_rule',
  'duotone_clean',
  'double_rule',
  'editorial_badge',
  'serif_sans_contrast',
  'architectural_block',
];

/**
 * Generates diverse, modern, non-glow Motion Lyric themes 100% locally & deterministically.
 * Guarantees zero duplicate fonts, animations, effects, layouts, or unreadable dark-on-dark combos.
 */
export function generateOfflineMotionThemes(
  options: OfflineMotionGenerateOptions = {}
): WorshipTheme[] {
  const count = Math.min(6, Math.max(1, options.count ?? 4));
  const seedBase = Number.isFinite(options.seed) ? Math.floor(options.seed as number) : Date.now();
  const contextHash = hashSeed(
    `${options.songContext || ''}|${options.architecture || 'all'}|${options.mood || 'auto'}|${seedBase}`
  );

  const archAliasMap: Record<string, OfflineArchitectureId> = {
    editorial_serif: 'editorial_liturgical',
    swiss: 'swiss_architectural',
    monolith: 'concert_monolith',
    blueprint: 'broadcast_blueprint',
  };
  const resolvedArchId =
    options.architecture && options.architecture !== 'all'
      ? archAliasMap[options.architecture] || options.architecture
      : 'all';

  const requestedArch =
    resolvedArchId !== 'all'
      ? OFFLINE_ARCHITECTURES.find((a) => a.id === resolvedArchId) || null
      : null;

  const moodAliasMap: Record<string, Exclude<OfflineMoodId, 'auto'>> = {
    hangat_khidmat: 'khidmat_doa',
    agung: 'pujian_agung',
    teduh: 'refleksi_teduh',
    cerah: 'cerah_energi',
    youth: 'perayaan_youth',
  };
  const resolvedMoodId =
    options.mood && options.mood !== 'auto'
      ? moodAliasMap[options.mood] || options.mood
      : 'auto';

  const detectedMood =
    resolvedMoodId !== 'auto'
      ? resolvedMoodId
      : detectMoodFromContext(options.songContext);

  const requestedMood = detectedMood
    ? OFFLINE_MOODS.find((m) => m.id === detectedMood) || null
    : null;

  // When 'all' is selected, rotate cleanly across all 7 architectures (including the 3 new signature styles!)
  const archPool: OfflineArchitectureSpec[] = requestedArch
    ? [requestedArch]
    : Array.from({ length: count }, (_, idx) => {
        const rotated = (Math.abs(contextHash) + idx * 2) % OFFLINE_ARCHITECTURES.length;
        return OFFLINE_ARCHITECTURES[rotated];
      });

  // Deduplicate archPool when architecture === 'all' so 4 cards showcase 4 genuinely different architectures
  const finalArchPool: OfflineArchitectureSpec[] = requestedArch
    ? Array.from({ length: count }, () => requestedArch)
    : (() => {
        const picked: OfflineArchitectureSpec[] = [];
        const seen = new Set<OfflineArchitectureId>();
        const start = Math.abs(contextHash) % OFFLINE_ARCHITECTURES.length;
        for (let step = 0; step < OFFLINE_ARCHITECTURES.length && picked.length < count; step++) {
          const item = OFFLINE_ARCHITECTURES[(start + step) % OFFLINE_ARCHITECTURES.length];
          if (!seen.has(item.id)) {
            seen.add(item.id);
            picked.push(item);
          }
        }
        return picked.length > 0 ? picked : archPool;
      })();

  const usedFonts = new Set<string>();
  const usedAnimations = new Set<TextEntranceAnimation>();
  const usedEffects = new Set<TextEffectStyle>();
  const usedLayouts = new Set<MotionLyricLayout>();
  const usedPresets = new Set<MotionBackdropPreset>();

  const now = new Date().toISOString();
  const displayModeCycle: LyricsDisplayMode[] = ['double_line', 'double_line', 'single_line', 'double_line'];
  const results: WorshipTheme[] = [];

  for (let i = 0; i < count; i++) {
    const arch = finalArchPool[i % finalArchPool.length];
    const moodSpec =
      requestedMood ||
      OFFLINE_MOODS[(Math.abs(contextHash) + i) % OFFLINE_MOODS.length];

    const font = pickDistinct(arch.fonts, SAFE_GLOBAL_FONTS, usedFonts, contextHash, i * 11 + 3);
    const animation = pickDistinct(
      arch.animations,
      SAFE_GLOBAL_ANIMATIONS,
      usedAnimations,
      contextHash,
      i * 17 + 7
    );

    const isScenicArch = Boolean(arch.preserveScenicBackdrop);
    const useLightIvory =
      !requestedArch &&
      !isScenicArch &&
      moodSpec.id === 'cerah_energi' &&
      i === count - 1 &&
      moodSpec.customStrataPalettes.length > 1;

    const effectSource = useLightIvory ? LIGHT_SAFE_EFFECTS : arch.effects;
    const effect = pickDistinct(
      effectSource,
      useLightIvory ? LIGHT_SAFE_EFFECTS : SAFE_GLOBAL_EFFECTS,
      usedEffects,
      contextHash,
      i * 23 + 13
    );

    const layout = pickDistinct(
      arch.layouts,
      SAFE_GLOBAL_LAYOUTS,
      usedLayouts,
      contextHash,
      i * 29 + 19
    );

    const presetPool =
      isScenicArch && arch.preferredPresets && arch.preferredPresets.length > 0
        ? arch.preferredPresets
        : moodSpec.presets;

    const motionPreset = pickDistinct<MotionBackdropPreset>(
      presetPool,
      [
        'cathedral_arch_gold',
        'topo_relief_sage',
        'bauhaus_warm_sand',
        'kinetic_vinyl_noir',
        'aurora_jade_silk',
        'stained_glass_prism',
        'desert_dunes_copper',
        'nordic_frost_minimal',
        'cyber_grid_cobalt',
        'olive_parchment_cross',
        'solar_eclipse_obsidian',
        'coral_horizon_bloom',
        'heavenly_gold_clouds',
        'celestial_amber_clouds',
        'twilight_magenta_sky',
        'swiss_grid_slate',
        'terracotta_strata',
        'forest_contour',
        'cobalt_blueprint',
        'monolith_charcoal',
        'burgundy_ribbon',
        'ochre_horizon',
        'indigo_kinetic_bars',
      ],
      usedPresets,
      contextHash,
      i * 31 + 5
    );

    const isLightBackdrop =
      useLightIvory ||
      motionPreset === 'bauhaus_warm_sand' ||
      motionPreset === 'nordic_frost_minimal';

    const isScenicPreset =
      motionPreset === 'heavenly_gold_clouds' ||
      motionPreset === 'celestial_amber_clouds' ||
      motionPreset === 'twilight_magenta_sky' ||
      motionPreset === 'cathedral_arch_gold' ||
      motionPreset === 'topo_relief_sage' ||
      motionPreset === 'bauhaus_warm_sand' ||
      motionPreset === 'kinetic_vinyl_noir' ||
      motionPreset === 'aurora_jade_silk' ||
      motionPreset === 'stained_glass_prism' ||
      motionPreset === 'desert_dunes_copper' ||
      motionPreset === 'nordic_frost_minimal' ||
      motionPreset === 'cyber_grid_cobalt' ||
      motionPreset === 'olive_parchment_cross' ||
      motionPreset === 'solar_eclipse_obsidian' ||
      motionPreset === 'coral_horizon_bloom';

    const align = options.textAlign || arch.alignments[(Math.abs(contextHash) + i) % arch.alignments.length];
    const accentColor =
      motionPreset === 'nordic_frost_minimal'
        ? '#2563EB'
        : motionPreset === 'bauhaus_warm_sand' || useLightIvory
        ? '#C2410C'
        : moodSpec.accentColors[(Math.abs(contextHash) + i) % moodSpec.accentColors.length];
    const textColor =
      motionPreset === 'nordic_frost_minimal'
        ? '#0F172A'
        : isLightBackdrop
        ? '#18181B'
        : isScenicArch
        ? '#FFFFFF'
        : moodSpec.textColor;
    const outlineColor = isLightBackdrop
      ? '#FFFFFF'
      : motionPreset === 'heavenly_gold_clouds'
      ? '#140E06'
      : motionPreset === 'celestial_amber_clouds'
      ? '#0B1626'
      : motionPreset === 'twilight_magenta_sky'
      ? '#2E0A38'
      : moodSpec.outlineColor;

    // Never override scenic procedural SVG presets with a flat customMotionPalette!
    const useCustomStrataPalette =
      !isScenicPreset &&
      !isScenicArch &&
      (useLightIvory || ((Math.abs(contextHash) + i) % 3 === 1 && moodSpec.customStrataPalettes.length > 0));

    const customMotionPalette =
      !isScenicPreset && useLightIvory
        ? moodSpec.customStrataPalettes[1]
        : useCustomStrataPalette
        ? moodSpec.customStrataPalettes[(Math.abs(contextHash) + i) % moodSpec.customStrataPalettes.length]
        : undefined;

    const backgroundColor =
      motionPreset === 'nordic_frost_minimal'
        ? '#F8FAFC'
        : motionPreset === 'bauhaus_warm_sand'
        ? '#F5EFE6'
        : useLightIvory
        ? '#EDE7DC'
        : motionPreset === 'heavenly_gold_clouds'
        ? '#231A0C'
        : motionPreset === 'celestial_amber_clouds'
        ? '#0E1F36'
        : motionPreset === 'twilight_magenta_sky'
        ? '#4A1058'
        : motionPreset === 'cathedral_arch_gold'
        ? '#0D0D1C'
        : motionPreset === 'topo_relief_sage'
        ? '#13211B'
        : motionPreset === 'kinetic_vinyl_noir'
        ? '#09090B'
        : motionPreset === 'aurora_jade_silk'
        ? '#041D24'
        : motionPreset === 'stained_glass_prism'
        ? '#101736'
        : motionPreset === 'desert_dunes_copper'
        ? '#2A120C'
        : motionPreset === 'cyber_grid_cobalt'
        ? '#06112E'
        : motionPreset === 'olive_parchment_cross'
        ? '#1B2217'
        : motionPreset === 'solar_eclipse_obsidian'
        ? '#050507'
        : motionPreset === 'coral_horizon_bloom'
        ? '#501535'
        : moodSpec.backgroundColor;

    const prefixes = STYLE_TITLE_PREFIXES[arch.id];
    const titlePrefix = prefixes[(Math.abs(contextHash) + i) % prefixes.length];
    const themeName = `${titlePrefix} — ${font}`;
    const displayMode = options.displayMode || displayModeCycle[i % displayModeCycle.length];
    const sized = getCalibratedFontSize(font);
    const animSpeed = 540 + ((Math.abs(contextHash) + i * 40) % 140);
    const shouldUppercase =
      effect === 'script_celestial_ink' || font === 'Dancing Script'
        ? false
        : effect === 'blockbuster_clean_stack' || effect === 'brush_swoosh_underline'
        ? true
        : arch.uppercase;

    const needsCrispOutline = effect === 'outline_crisp_ink' || effect === 'script_celestial_ink';

    results.push({
      id: `theme-offline-${seedBase}-${i}-${Math.abs(contextHash + i * 97).toString(36).slice(0, 5)}`,
      name: themeName,
      description: `${arch.label} (${moodSpec.label}) • ${font} • ${animation.replace(/_/g, ' ')} • Kontras tajam tanpa glow.`,
      isBuiltIn: false,
      backgroundType: 'motion',
      motionPreset,
      customMotionPalette,
      backgroundColor,
      typography: {
        ...DEFAULT_TYPOGRAPHY,
        fontFamily: font,
        fontWeight: arch.defaultWeight,
        maxFontSize: sized.max,
        minFontSize: sized.min,
        manualFontSize: sized.max,
        lockFontSize: true,
        autoFitFullScreen: false,
        textColor,
        accentColor,
        outlineColor,
        textAlign: align,
        verticalAlign: 'middle',
        textShadow: false,
        textOutline: needsCrispOutline,
        textGlow: false,
        textGlowIntensity: 0,
        textBackgroundOpacity: 0,
        backgroundOverlayOpacity: isLightBackdrop ? 0 : isScenicPreset ? 0.1 : 0.06,
        safeAreaPaddingPct: align === 'left' ? 8 : 7,
        displayMode,
        longTextPolicy: 'shrink_then_split',
        uppercaseLyrics: shouldUppercase,
        transition: animation.includes('clip') || animation.includes('broadcast') ? 'slide' : 'fade',
        transitionDurationMs: animSpeed,
        textAnimation: animation,
        textAnimationSpeedMs: animSpeed,
        motionLyricStyle: layout,
        textEffect: effect,
        letterSpacingEm:
          font === 'Big Shoulders Display'
            ? 0.04
            : effect === 'brush_swoosh_underline'
            ? 0.03
            : shouldUppercase
            ? 0.015
            : 0.01,
      },
      createdAt: now,
      updatedAt: now,
    });
  }

  return results;
}
