export type AppPage =
  | 'easyworship'
  | 'dashboard'
  | 'presentation'
  | 'lyrics'
  | 'bible'
  | 'ai-studio'
  | 'media-library'
  | 'worship-planner'
  | 'media-player'
  | 'stage-display'
  | 'remote-controller'
  | 'settings'
  | 'help';

export type LyricsDisplayMode =
  | 'single_line'
  | 'double_line'
  | 'paragraph'
  | 'progressive'
  | 'two_words_progressive';

export type LongTextPolicy =
  | 'shrink_then_split'
  | 'auto_split'
  | 'wrap_two_lines';

export type SlideTransition = 'none' | 'fade' | 'slide' | 'zoom';

export type TextEntranceAnimation =
  | 'none'
  | 'fade'
  | 'fade_up'
  | 'fade_down'
  | 'slide_left'
  | 'slide_right'
  | 'mask_reveal'
  | 'clip_reveal'
  | 'char_stagger'
  | 'word_stagger'
  | 'blur_reveal'
  | 'scale_reveal'
  | 'depth_reveal'
  | 'motion_lyric'
  | 'split_converge'
  | 'highlight_sweep'
  | 'smooth_wipe'
  | 'cinematic_reveal'
  | 'zoom_punch'
  | 'slide_stagger'
  | 'glow_expand'
  | 'typewriter_wipe'
  | 'rise_rotate'
  | 'letter_expand'
  | 'elastic_pop'
  | 'drop_curtain'
  | 'clip_reveal_up'
  | 'clip_center_open'
  | 'skew_snap_in'
  | 'staircase_cascade'
  | 'flip_horizon'
  | 'swing_door'
  | 'squeeze_lock'
  | 'drift_settle_down'
  | 'diagonal_glide'
  | 'scale_anchor_left'
  | 'broadcast_push'
  | 'accordion_unfold';

export type TextExitAnimation =
  | 'none'
  | 'fade_out'
  | 'fade_down'
  | 'slide_left'
  | 'slide_right'
  | 'blur_out'
  | 'scale_out';

export type TextAnimationEasing = 'ease_out' | 'ease_in_out' | 'spring' | 'cinematic' | 'linear';

export type MotionEnginePresetId =
  | 'prism_immersive'
  | 'fluid_dimension'
  | 'kinetic_editorial'
  | 'monolith_architecture'
  | 'heavenly_atmosphere'
  | 'aurora_flow'
  | 'abstract_luxury'
  | 'image_motion';

export type MotionDirection = 'normal' | 'reverse' | 'up' | 'down' | 'left' | 'right';
export type MotionQuality = 'high' | 'medium' | 'low';
export type ImageMotionStyle =
  | 'ken_burns'
  | 'zoom_in'
  | 'zoom_out'
  | 'pan_drift'
  | 'float_parallax'
  | 'breathe';

export interface MotionEngineConfig {
  speed: number; // 0.1 - 3.0
  intensity: number; // 0.1 - 2.0
  brightness: number; // 0.3 - 1.8
  opacity: number; // 0.1 - 1.0
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  direction: MotionDirection;
  particleDensity: number; // 0 - 2.0
  lighting: number; // 0.2 - 2.0
  quality: MotionQuality;
  gradientAngle?: number;
  baseMediaType?: 'none' | 'image' | 'video';
  baseMediaUrl?: string;
  imageMotionStyle?: ImageMotionStyle;
  canvasOverlayOpacity?: number; // 0.0 - 1.0 (blends procedural canvas over local image/video)
}

export type TypographyStyleId =
  | 'editorial_bold'
  | 'cinematic'
  | 'swiss_modern'
  | 'elegant_worship'
  | 'kinetic'
  | 'minimal_clean'
  | 'progressive_lyrics'
  | 'luxury_serif'
  | 'modern_geometric'
  | 'oversized';

export type AutoFitMode =
  | 'manual'
  | 'fit_width'
  | 'fit_height'
  | 'fit_screen'
  | 'fit_stanza'
  | 'fixed';

export type ProgressiveLineStyle =
  | 'top_to_bottom'
  | 'bottom_to_top'
  | 'fade'
  | 'mask'
  | 'slide'
  | 'highlight';

export interface MotionPalette {
  base: string;
  glow1: string;
  glow2: string;
  ray: string;
  accent: string;
}

export type MotionBackdropPreset =
  | 'none'
  | MotionEnginePresetId
  | 'fire_rays'
  | 'golden_glory'
  | 'ocean_beams'
  | 'royal_aurora'
  | 'crimson_dawn'
  | 'emerald_mist'
  | 'paint_crimson'
  | 'neon_midnight'
  | 'bokeh_violet'
  | 'bokeh_teal'
  | 'bokeh_amber'
  | 'ruby_shards'
  | 'midnight_gold_dust'
  | 'celestial_cyan'
  | 'velvet_wine'
  | 'arctic_silver'
  | 'amber_sunset'
  | 'obsidian_prism'
  | 'swiss_grid_slate'
  | 'terracotta_strata'
  | 'forest_contour'
  | 'cobalt_blueprint'
  | 'monolith_charcoal'
  | 'burgundy_ribbon'
  | 'ochre_horizon'
  | 'indigo_kinetic_bars'
  | 'heavenly_gold_clouds'
  | 'celestial_amber_clouds'
  | 'twilight_magenta_sky'
  | 'cathedral_arch_gold'
  | 'topo_relief_sage'
  | 'bauhaus_warm_sand'
  | 'kinetic_vinyl_noir'
  | 'aurora_jade_silk'
  | 'stained_glass_prism'
  | 'desert_dunes_copper'
  | 'nordic_frost_minimal'
  | 'cyber_grid_cobalt'
  | 'olive_parchment_cross'
  | 'solar_eclipse_obsidian'
  | 'coral_horizon_bloom';

export type MotionLyricLayout =
  | 'standard'
  | 'kinetic_hero'
  | 'editorial_stack'
  | 'cinematic_glow'
  | 'spotlight_emphasis'
  | 'stanza_contrast'
  | 'asymmetric_poster'
  | 'split_cadence'
  | 'monolith_column'
  | 'poster_hero_stack'
  | 'magazine_spread'
  | 'concert_billboard';

export type TextEffectStyle =
  | 'none'
  | 'brush_dual'
  | 'neon_blue_outline'
  | 'double_rule'
  | 'square_frame'
  | 'mixed_serif_italic'
  | 'strip_bars'
  | 'editorial_serif'
  | 'gold_leaf_glow'
  | 'glass_pill'
  | 'accent_left_bar'
  | 'outline_echo'
  | 'split_highlight'
  | 'cinematic_tracking'
  | 'gradient_aurora'
  | 'editorial_badge'
  | 'architectural_block'
  | 'duotone_clean'
  | 'lower_band_rule'
  | 'serif_sans_contrast'
  | 'outline_crisp_ink'
  | 'script_celestial_ink'
  | 'blockbuster_clean_stack'
  | 'brush_swoosh_underline'
  | 'editorial_highlight_tape'
  | 'kinetic_corner_brackets'
  | 'stacked_echo_ghost'
  | 'cathedral_crest_divider'
  | 'royal_gold_silver';

export interface TypographyConfig {
  fontFamily: string;
  fontWeight: number;
  maxFontSize: number;
  minFontSize: number;
  manualFontSize?: number | null;
  lockFontSize?: boolean;
  autoFitFullScreen?: boolean;
  /** Smart Typography Engine mode:
   * - consistent: stable uniform font size across slides (with balanced wrapping first)
   * - fill: Smart Adaptive (short lyrics large, long lyrics wrapped then gently scaled within min/max)
   * - fixed: Manual Size (exact user px with screen-boundary overflow protection)
   * - shrink: legacy alias preserved for backward compatibility with older themes
   */
  textScalingMode?: 'consistent' | 'fill' | 'shrink' | 'fixed';
  /** Custom line-height multiplier (e.g. 0.9 to 1.8) */
  lineHeight?: number;
  /** Maximum horizontal text container width as percentage of Live Output safe width (50-100) */
  maxWidthPct?: number;
  autoFitScope?: 'stanza' | 'song' | 'slide';
  /** Custom font size override (1920x1080 design px) for Schedule Title & Subtitle */
  titleFontSize?: number | null;
  subtitleFontSize?: number | null;
  titleColor?: string;
  subtitleColor?: string;
  titleUppercase?: boolean;
  showTitleDivider?: boolean;
  textColor: string;
  accentColor?: string;
  textAlign: 'left' | 'center' | 'right';
  verticalAlign: 'top' | 'middle' | 'bottom';
  textShadow: boolean;
  textOutline: boolean;
  outlineColor: string;
  textBackgroundOpacity: number;
  backgroundOverlayOpacity: number;
  safeAreaPaddingPct: number;
  displayMode: LyricsDisplayMode;
  longTextPolicy: LongTextPolicy;
  uppercaseLyrics?: boolean;
  transition: SlideTransition;
  transitionDurationMs: number;
  textAnimation?: TextEntranceAnimation;
  textExitAnimation?: TextExitAnimation;
  textAnimationSpeedMs?: number;
  textAnimationDelayMs?: number;
  textAnimationEasing?: TextAnimationEasing;
  textAnimationStaggerMs?: number;
  textAnimationDistancePx?: number;
  textAnimationBlurPx?: number;
  textAnimationScale?: number;
  textAnimationIntensity?: number;
  motionLyricStyle?: MotionLyricLayout;
  textEffect?: TextEffectStyle;
  letterSpacingEm?: number;
  typographyStyleId?: TypographyStyleId;
  autoFitMode?: AutoFitMode;
  progressiveStyle?: ProgressiveLineStyle;
  textGlow?: boolean;
  textGlowColor?: string;
  textGlowIntensity?: number;
  textOpacity?: number;
  textTransform?: 'none' | 'uppercase' | 'lowercase' | 'capitalize';
  lineSpacingPx?: number;
  maxLines?: number;
  offsetX?: number; // -20 to 20 (%)
  offsetY?: number; // -20 to 20 (%)
  performanceMode?: 'auto' | 'high' | 'low';
  designResolutionOverride?: string;
}

export interface BibleTypographyConfig {
  fontFamily: string;
  fontWeight: number;
  fontSize: number; // Base target size in virtual 1920x1080 px (scales or locks cleanly)
  minFontSize: number;
  referenceFontSize?: number;
  sizingMode?: 'autofit' | 'uniform' | 'manual';
  autoFitFullScreen?: boolean;
  lockFontSize?: boolean;
  manualFontSize?: number | null;
  textColor: string;
  referenceColor: string;
  referencePosition: 'top' | 'bottom';
  textAlign: 'left' | 'center' | 'right';
  verticalAlign: 'top' | 'middle' | 'bottom';
  lineHeight: number;
  textShadow: boolean;
  textOutline: boolean;
  outlineColor: string;
  textBackgroundOpacity: number;
  backgroundOverlayOpacity: number;
  safeAreaPaddingPct: number;
  uppercase: boolean;
  textAnimation: TextEntranceAnimation;
  backgroundUrl?: string;
  backgroundType?: 'image' | 'video' | 'color' | 'motion';
  motionPreset?: MotionBackdropPreset;
  backgroundColor?: string;
  themeId?: string;
}

export interface BibleThemePreset {
  id: string;
  name: string;
  description: string;
  previewGradient: string;
  isBuiltIn?: boolean;
  config: BibleTypographyConfig;
}

export interface LogoScreenConfig {
  title: string;
  subtitle: string;
  logoImageUrl: string;
  showLogoImage: boolean;
  showLogoText: boolean;
  backgroundUrl?: string;
  backgroundColor?: string;
  textColor?: string;
  logoSizePx?: number;
}

export interface WorshipTheme {
  id: string;
  name: string;
  description: string;
  isBuiltIn?: boolean;
  backgroundType: 'motion' | 'image' | 'video' | 'color';
  motionPreset?: MotionBackdropPreset;
  motionConfig?: Partial<MotionEngineConfig>;
  customMotionPalette?: MotionPalette;
  backgroundUrl?: string;
  backgroundColor?: string;
  typography: TypographyConfig;
  createdByEmail?: string;
  createdAt?: string;
  updatedAt: string;
}

export interface SlideContent {
  id: string;
  label: string; // e.g., "Bait 1", "Chorus", "Yohanes 3:16", "Pengumuman"
  stanzaKey?: string; // Stable stanza/bait identifier across all display modes (e.g., "Bait 1", "Chorus")
  sectionType?: 'verse' | 'chorus' | 'bridge' | 'pre-chorus' | 'outro' | 'scripture' | 'announcement' | 'sermon' | 'countdown' | 'prayer' | 'roster';
  slideTitle?: string;
  slideSubtitle?: string;
  text: string;
  lines: string[];
  nextLinePreview?: string;
  progressiveIndex?: number;
  backgroundUrl?: string;
  backgroundType?: 'image' | 'video' | 'color' | 'motion';
  motionPreset?: MotionBackdropPreset;
  motionConfig?: Partial<MotionEngineConfig>;
  customMotionPalette?: MotionPalette;
  backgroundColor?: string;
  operatorNotes?: string;
  reference?: string;
  bibleVersion?: string;
  isVisualSlide?: boolean;
  imageFit?: 'cover' | 'contain';
}

export interface PlaylistItem {
  id: string;
  type: 'song' | 'bible' | 'media' | 'announcement' | 'sermon' | 'countdown' | 'prayer' | 'roster';
  sourceId?: string;
  title: string;
  subtitle?: string;
  rawLyrics?: string;
  slides: SlideContent[];
  backgroundUrl?: string;
  backgroundType?: 'image' | 'video' | 'color' | 'motion';
  motionPreset?: MotionBackdropPreset;
  motionConfig?: Partial<MotionEngineConfig>;
  customMotionPalette?: MotionPalette;
  backgroundColor?: string;
  themeId?: string;
  playlistThemeOverride?: boolean;
  customTypography?: Partial<TypographyConfig>;
  operatorNotes?: string;
  cues?: SongCueMarkers | null;
  companionSongId?: string | null;
  companionSongTitle?: string;
  companionRawLyrics?: string;
  companionSlides?: SlideContent[];
  companionThemeId?: string;
  mediaLoop?: boolean;
  mediaVolume?: number;
  mediaRate?: number;
  mediaFit?: 'contain' | 'cover';
}

export interface SongCueMarkers {
  startText?: string;
  reffText?: string;
  endingText?: string;
  startSlideHint?: number;
  reffSlideHint?: number;
  endingSlideHint?: number;
  totalSlidesHint?: number;
  aiReason?: string;
  updatedAt?: string;
}

export interface EditorState {
  songId: string | null;
  title: string;
  artist: string;
  author: string;
  category: string;
  language: string;
  rawLyrics: string;
  slides: SlideContent[];
  selectedSlideIndex: number;
  typography: TypographyConfig;
  backgroundUrl: string;
  backgroundType: 'image' | 'video' | 'color';
  operatorNotes: string;
  isDirty: boolean;
  lastSavedAt: string | null;
}

export interface PreviewState {
  item: PlaylistItem | null;
  slideIndex: number;
  progressiveStep: number;
  typography: TypographyConfig;
}

export interface LiveState {
  item: PlaylistItem | null;
  slideIndex: number;
  progressiveStep: number;
  typography: TypographyConfig;
  bibleTypography?: BibleTypographyConfig;
  isBlackScreen: boolean;
  isClearScreen: boolean;
  isLogoScreen?: boolean;
  isLiveLocked: boolean;
  isEmergencyScreen: boolean;
  emergencyMessage: string;
  alertMessage?: string;
  alertVisible?: boolean;
  activeMediaUrl: string | null;
  activeMediaType: 'video' | 'audio' | 'image' | 'youtube' | null;
  activeMediaTitle?: string | null;
  youtubeVideoId?: string | null;
  activeMediaSeekSec?: number | null;
  activeMediaSeekNonce?: number;
  activeMediaRate?: number;
  activeMediaLoop?: boolean;
  mediaIsPlaying: boolean;
  mediaVolume: number;
  updatedAt: string;
}

export interface StageState {
  countdownSeconds: number;
  countdownRunning: boolean;
  countdownLabel: string;
  serviceTimerSeconds: number;
  serviceTimerRunning: boolean;
  stageMessage: string;
  showClock: boolean;
  showNextSlide: boolean;
  showNotes: boolean;
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  author: string;
  year: number | null;
  language: string;
  category: string;
  theme: string;
  notes: string;
  rawLyrics: string;
  slides: SlideContent[];
  cues?: SongCueMarkers | null;
  createdAt: string;
  updatedAt: string;
}

export interface BibleVersion {
  id: string;
  code: string;
  name: string;
  language: string;
  copyright: string;
  sourceInfo: string;
  isDefault: boolean;
  verseCount: number;
  createdAt: string;
}

export interface BibleVerse {
  id: number;
  versionId: string;
  versionCode?: string;
  testament: 'OT' | 'NT';
  bookNumber: number;
  bookName: string;
  chapter: number;
  verse: number;
  text: string;
}

export interface BibleBookmark {
  id: string;
  versionId: string;
  bookName: string;
  chapter: number;
  verse: number;
  highlightColor: string;
  note: string;
  text?: string;
  createdAt: string;
}

export interface BibleHistoryItem {
  id: string;
  versionId: string;
  bookName: string;
  chapter: number;
  verse: number;
  queryText?: string;
  historyType?: 'search' | 'reference' | 'read';
  resultCount?: number;
  viewedAt: string;
}

export type BibleImportFormat = 'usfm' | 'osis' | 'zefania' | 'json' | 'csv' | 'txt';

export interface BibleImportValidationReport {
  detectedFormat: BibleImportFormat;
  totalBooks: number;
  totalChapters: number;
  totalVerses: number;
  duplicateCount: number;
  missingSequenceWarnings: string[];
  malformedLines: string[];
  sampleVerses: Array<{
    testament: 'OT' | 'NT';
    bookNumber: number;
    bookName: string;
    chapter: number;
    verse: number;
    text: string;
  }>;
}

export interface VoiceModelInfo {
  id: string;
  name: string;
  engine: 'whisper.cpp' | 'vosk' | 'browser-offline';
  language: string;
  sizeMb: number;
  status: 'not_installed' | 'downloading' | 'installed';
  description: string;
  localPath: string;
  installedAt: string | null;
}

export interface VoiceSearchResult {
  transcript: string;
  intent: 'reference' | 'thematic' | 'keyword';
  parsedReference?: {
    bookName: string;
    chapter: number;
    chapterEnd?: number;
    verse?: number;
    verseEnd?: number;
    label?: string;
  };
  verses: BibleVerse[];
  engineUsed: string;
  offline: boolean;
}

export type MediaCategory =
  | 'Images'
  | 'Videos'
  | 'Audio'
  | 'Worship Backgrounds'
  | 'Announcements'
  | 'Presentations'
  | 'Imported Media'
  | 'Generated AI Media';

export const MEDIA_CATEGORIES: MediaCategory[] = [
  'Images',
  'Videos',
  'Audio',
  'Worship Backgrounds',
  'Announcements',
  'Presentations',
  'Imported Media',
  'Generated AI Media',
];

export interface MediaItem {
  id: string;
  title: string;
  category: MediaCategory;
  mediaType: 'image' | 'video' | 'audio';
  filePath: string;
  url: string;
  mimeType: string;
  fileSize: number;
  durationSec: number;
  thumbnailUrl: string;
  isFavorite: boolean;
  folder: string;
  metadata: Record<string, string | number>;
  createdAt: string;
}

export interface YouTubeVideoItem {
  videoId: string;
  title: string;
  channel: string;
  durationText: string;
  thumbnailUrl: string;
  url: string;
}

export type ServiceItemType =
  | 'countdown'
  | 'opening'
  | 'roster'
  | 'praise'
  | 'worship'
  | 'prayer'
  | 'bible'
  | 'sermon'
  | 'offering'
  | 'announcement'
  | 'media'
  | 'closing';

export interface ServiceOrderItem {
  id: string;
  orderType: ServiceItemType;
  title: string;
  durationMin: number;
  songId?: string;
  bibleRef?: string;
  mediaId?: string;
  contentText?: string;
  notes?: string;
  backgroundUrl?: string;
  playlistItem?: PlaylistItem;
}

export interface WorshipService {
  id: string;
  title: string;
  serviceDate: string;
  theme: string;
  isTemplate: boolean;
  notes: string;
  items: ServiceOrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface AIProviderConfig {
  id: string;
  name: string;
  providerType: 'gemini';
  endpoint: string;
  model: string;
  parameters: Record<string, string | number | boolean>;
  isDefault: boolean;
  requiresInternet: boolean;
  createdAt: string;
}

export interface GeminiModelInfo {
  id: string;
  name: string;
  displayName: string;
  description: string;
  supportedActions: string[];
  inputTokenLimit: number | null;
  outputTokenLimit: number | null;
  supportsGenerateContent: boolean;
  isFreeTier?: boolean;
}

export interface PersonalGeminiStatusInfo {
  configured: boolean;
  source?: string | null;
  keyFilePath?: string;
  rootDir?: string;
}

export interface GeminiModelsResponse {
  configured: boolean;
  freeOnly?: boolean;
  source?: 'live' | 'catalog';
  activeModel: string;
  total: number;
  models: GeminiModelInfo[];
  message?: string;
  personalGemini?: PersonalGeminiStatusInfo;
}

export interface GeminiConnectionTestResponse {
  ok: boolean;
  configured: boolean;
  activeModel: string;
  latencyMs: number;
  replyPreview?: string;
  message: string;
  personalGemini?: PersonalGeminiStatusInfo;
}

export type AiChatMode = 'auto' | 'lyrics' | 'bible' | 'sermon' | 'announcement' | 'backdrop' | 'theme' | 'general';

export interface AiThemeFromImagePayload {
  imageBase64: string;
  mimeType?: string;
  prompt?: string;
  mood?: 'auto' | 'praise_energetic' | 'worship_calm' | 'minimalist_modern' | 'classic_serif';
  backdropMode?: 'motion_ai' | 'svg_ai' | 'reference_image';
  userEmail?: string;
  userName?: string;
}

export interface AiThemeFromImageResponse {
  theme: WorshipTheme;
  designNote: string;
  extractedPalette: string[];
  suggestedSampleText: string;
  activeModel: string;
  accountEmail: string;
}

export type {
  LyricsSourceId,
  LyricsSourceCandidate,
  LyricsSourceStatus,
} from '@/src/utils/onlineLyricsParsers';

export interface AiChatResponse {
  reply: string;
  intent: Exclude<AiChatMode, 'auto'>;
  offlineFallback: boolean;
  activeModel: string;
  accountEmail?: string;
  latencyMs?: number;
  songResult?: {
    title: string;
    artist: string;
    category: string;
    theme: string;
    rawLyrics: string;
    removedDuplicates: number;
    sources: Array<{ title: string; url: string }>;
    existingSongId?: string | null;
  };
  songCandidates?: import('@/src/utils/onlineLyricsParsers').LyricsSourceCandidate[];
  sourceStatuses?: import('@/src/utils/onlineLyricsParsers').LyricsSourceStatus[];
  bibleResult?: {
    referenceLabel: string;
    pastoralSummary: string;
    verses: BibleVerse[];
  };
  sermonResult?: {
    title: string;
    summary: string;
    slides: SlideContent[];
  };
  announcementResult?: {
    title: string;
    slides: SlideContent[];
    shortAlert: string;
  };
  backdropResult?: {
    id: string;
    url: string;
    title: string;
    designNote: string;
    palette: string[];
  };
  themeResult?: WorshipTheme;
}

export interface RemoteDevice {
  id: string;
  deviceName: string;
  lastSeen: string;
  isAuthorized: boolean;
  createdAt: string;
}

export interface AppSettings {
  general: {
    churchName: string;
    autoSaveEnabled?: boolean;
    autoSaveIntervalSec: number;
    crashRecoveryEnabled: boolean;
    installationProfile: 'minimal' | 'standard' | 'full';
    lowSpecMode: boolean;
  };
  logo?: LogoScreenConfig;
  appearance: {
    theme: 'dark' | 'light';
    accentColor: 'violet' | 'blue' | 'cyan';
    language: 'id' | 'en';
    compactSidebar: boolean;
  };
  display: {
    projectorMonitorId: string;
    stageMonitorId: string;
    projectorResolution: '1920x1080' | '1600x900' | '1366x768' | '1280x720' | '3840x2160' | '1440x1080';
    fullscreenOnLaunch: boolean;
    outputPosition?: {
      useCustomPosition: boolean;
      left: number;
      top: number;
      width: number;
      height: number;
    };
  };
  typography: TypographyConfig;
  bibleTypography?: BibleTypographyConfig;
  customBibleThemes?: BibleThemePreset[];
  defaultThemeId?: string;
  customThemes?: WorshipTheme[];
  songThemeMap?: Record<string, string>;
  bible: {
    defaultVersionId: string;
    showVerseNumbers: boolean;
    showVersionOnProjector: boolean;
    versesPerSlide: number;
  };
  voice: {
    activeModelId: string;
    microphoneDeviceId: string;
    speechLanguage: 'id-ID' | 'en-US';
    autoLoadModelOnStartup: boolean;
    offlineOnlyMode: boolean;
  };
  media: {
    fadeDurationSec: number;
    autoFadeNearEndSec: number;
    hardwareAcceleration: boolean;
    thumbnailCaching: boolean;
  };
  storage: {
    mediaLibraryLocation: string;
    importFolder: string;
    cacheLocation: string;
    aiOutputLocation: string;
    backupLocation: string;
  };
  network: {
    remoteServerEnabled: boolean;
    remotePort: number;
    bindLocalOnly: boolean;
    requirePairingCode: boolean;
  };
  shortcuts: {
    nextSlide: string;
    prevSlide: string;
    takeLive: string;
    blackScreen: string;
    clearScreen: string;
    toggleLock: string;
  };
  updates: {
    channel: 'stable' | 'beta';
    autoCheckUpdates: boolean;
    currentVersion: string;
  };
}
