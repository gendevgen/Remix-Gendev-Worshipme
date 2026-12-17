import type { TypographyConfig, TypographyStyleId } from '@/src/types';

export interface TypographyStylePreset {
  id: TypographyStyleId;
  name: string;
  desc: string;
  sampleText: string;
  patch: Partial<TypographyConfig>;
}

/**
 * Independent Typography Style Library (10 curated styles).
 * Applying a Typography Style updates ONLY typography properties —
 * it NEVER modifies the Motion Background or Image/Video backdrop.
 */
export const TYPOGRAPHY_STYLE_LIBRARY: TypographyStylePreset[] = [
  {
    id: 'editorial_bold',
    name: 'Editorial Bold',
    desc: 'Huruf tebal tegas bergaya majalah modern, super kontras di proyektor',
    sampleText: 'YESUS RAJA',
    patch: {
      typographyStyleId: 'editorial_bold',
      fontFamily: 'Montserrat',
      fontWeight: 900,
      maxFontSize: 108,
      manualFontSize: 108,
      lineHeight: 1.08,
      letterSpacingEm: -0.01,
      textColor: '#FFFFFF',
      accentColor: '#FDE68A',
      textAlign: 'center',
      verticalAlign: 'middle',
      textShadow: true,
      textOutline: false,
      textGlow: false,
      textTransform: 'uppercase',
      uppercaseLyrics: true,
      textEffect: 'none',
      motionLyricStyle: 'standard',
    },
  },
  {
    id: 'cinematic',
    name: 'Cinematic Typography',
    desc: 'Spasi lebar elegan bernuansa film epik & penyembahan agung',
    sampleText: 'KUDUSLAH TUHAN',
    patch: {
      typographyStyleId: 'cinematic',
      fontFamily: 'Cinzel',
      fontWeight: 700,
      maxFontSize: 88,
      manualFontSize: 88,
      lineHeight: 1.24,
      letterSpacingEm: 0.14,
      textColor: '#FFFBEB',
      accentColor: '#F59E0B',
      textAlign: 'center',
      verticalAlign: 'middle',
      textShadow: true,
      textOutline: false,
      textGlow: false,
      textGlowColor: '#FDE68A',
      textGlowIntensity: 0,
      textTransform: 'uppercase',
      uppercaseLyrics: true,
      textEffect: 'cinematic_tracking',
      motionLyricStyle: 'standard',
    },
  },
  {
    id: 'swiss_modern',
    name: 'Swiss Modern',
    desc: 'Tata letak geometris rata kiri yang bersih, rapi & profesional',
    sampleText: 'Kasih Setia-Mu',
    patch: {
      typographyStyleId: 'swiss_modern',
      fontFamily: 'Plus Jakarta Sans',
      fontWeight: 800,
      maxFontSize: 96,
      manualFontSize: 96,
      lineHeight: 1.12,
      letterSpacingEm: -0.015,
      textColor: '#FFFFFF',
      accentColor: '#38BDF8',
      textAlign: 'left',
      verticalAlign: 'middle',
      textShadow: true,
      textOutline: false,
      textGlow: false,
      textTransform: 'none',
      uppercaseLyrics: false,
      textEffect: 'accent_left_bar',
      motionLyricStyle: 'standard',
    },
  },
  {
    id: 'elegant_worship',
    name: 'Elegant Worship',
    desc: 'Serif anggun lembut berbayangan tegas yang teduh untuk suasana doa & penyembahan',
    sampleText: 'Di Hadirat-Mu',
    patch: {
      typographyStyleId: 'elegant_worship',
      fontFamily: 'Playfair Display',
      fontWeight: 600,
      maxFontSize: 96,
      manualFontSize: 96,
      lineHeight: 1.22,
      letterSpacingEm: 0.02,
      textColor: '#FFFFFF',
      accentColor: '#FDE68A',
      textAlign: 'center',
      verticalAlign: 'middle',
      textShadow: true,
      textOutline: false,
      textGlow: false,
      textGlowColor: '#FEF3C7',
      textGlowIntensity: 0,
      textTransform: 'none',
      uppercaseLyrics: false,
      textEffect: 'none',
      motionLyricStyle: 'standard',
    },
  },
  {
    id: 'kinetic',
    name: 'Kinetic Typography',
    desc: 'Tipografi panggung dinamis dengan aksen kontras untuk pujian berenergi',
    sampleText: 'BERSORAKLAH',
    patch: {
      typographyStyleId: 'kinetic',
      fontFamily: 'Syne',
      fontWeight: 800,
      maxFontSize: 104,
      manualFontSize: 104,
      lineHeight: 1.06,
      letterSpacingEm: 0.01,
      textColor: '#FFFFFF',
      accentColor: '#C084FC',
      textAlign: 'center',
      verticalAlign: 'middle',
      textShadow: true,
      textOutline: false,
      textGlow: false,
      textTransform: 'uppercase',
      uppercaseLyrics: true,
      textEffect: 'split_highlight',
      motionLyricStyle: 'kinetic_hero',
    },
  },
  {
    id: 'minimal_clean',
    name: 'Minimal Clean',
    desc: 'Bersih tanpa dekorasi berlebih, fokus 100% pada keterbacaan jemaat',
    sampleText: 'Tuhan Gembalaku',
    patch: {
      typographyStyleId: 'minimal_clean',
      fontFamily: 'Manrope',
      fontWeight: 700,
      maxFontSize: 92,
      manualFontSize: 92,
      lineHeight: 1.2,
      letterSpacingEm: 0.0,
      textColor: '#F8FAFC',
      accentColor: '#A78BFA',
      textAlign: 'center',
      verticalAlign: 'middle',
      textShadow: true,
      textOutline: false,
      textGlow: false,
      textTransform: 'none',
      uppercaseLyrics: false,
      textEffect: 'none',
      motionLyricStyle: 'standard',
    },
  },
  {
    id: 'progressive_lyrics',
    name: 'Progressive Lyrics',
    desc: 'Dioptimalkan untuk lirik 2 baris progresif dengan posisi jangkar stabil',
    sampleText: 'Ku tahu Tuhan',
    patch: {
      typographyStyleId: 'progressive_lyrics',
      fontFamily: 'Poppins',
      fontWeight: 700,
      maxFontSize: 94,
      manualFontSize: 94,
      lineHeight: 1.18,
      letterSpacingEm: 0.01,
      textColor: '#FFFFFF',
      accentColor: '#C4B5FD',
      textAlign: 'center',
      verticalAlign: 'middle',
      displayMode: 'progressive',
      progressiveStyle: 'top_to_bottom',
      textShadow: true,
      textOutline: false,
      textGlow: false,
      textTransform: 'none',
      uppercaseLyrics: false,
      textEffect: 'none',
      motionLyricStyle: 'standard',
    },
  },
  {
    id: 'luxury_serif',
    name: 'Luxury Serif',
    desc: 'Nuansa serif editorial mewah dengan aksen emas champagne hangat',
    sampleText: 'Mulia Nama-Mu',
    patch: {
      typographyStyleId: 'luxury_serif',
      fontFamily: 'Fraunces',
      fontWeight: 700,
      maxFontSize: 98,
      manualFontSize: 98,
      lineHeight: 1.16,
      letterSpacingEm: 0.015,
      textColor: '#FFFDF7',
      accentColor: '#E5C07B',
      textAlign: 'center',
      verticalAlign: 'middle',
      textShadow: true,
      textOutline: false,
      textGlow: false,
      textGlowColor: '#F3D28C',
      textGlowIntensity: 0,
      textTransform: 'none',
      uppercaseLyrics: false,
      textEffect: 'none',
      motionLyricStyle: 'standard',
    },
  },
  {
    id: 'modern_geometric',
    name: 'Modern Geometric',
    desc: 'Huruf geometris modern yang seimbang & jernih di berbagai ukuran layar',
    sampleText: 'ALLAH YANG HIDUP',
    patch: {
      typographyStyleId: 'modern_geometric',
      fontFamily: 'Poppins',
      fontWeight: 800,
      maxFontSize: 98,
      manualFontSize: 98,
      lineHeight: 1.14,
      letterSpacingEm: 0.02,
      textColor: '#FFFFFF',
      accentColor: '#67E8F9',
      textAlign: 'center',
      verticalAlign: 'middle',
      textShadow: true,
      textOutline: false,
      textGlow: false,
      textTransform: 'uppercase',
      uppercaseLyrics: true,
      textEffect: 'none',
      motionLyricStyle: 'standard',
    },
  },
  {
    id: 'oversized',
    name: 'Oversized Typography',
    desc: 'Teks super besar memenuhi proyektor LED gedung ibadah skala besar',
    sampleText: 'HALELUYA',
    patch: {
      typographyStyleId: 'oversized',
      fontFamily: 'Big Shoulders Display',
      fontWeight: 900,
      maxFontSize: 156,
      manualFontSize: 156,
      lineHeight: 0.98,
      letterSpacingEm: 0.03,
      textColor: '#FFFFFF',
      accentColor: '#FDE047',
      textAlign: 'center',
      verticalAlign: 'middle',
      textShadow: true,
      textOutline: true,
      outlineColor: '#000000',
      textGlow: false,
      textTransform: 'uppercase',
      uppercaseLyrics: true,
      textEffect: 'blockbuster_clean_stack',
      motionLyricStyle: 'standard',
    },
  },
];

export const TEXT_ANIMATION_2_OPTIONS: Array<{
  id: NonNullable<TypographyConfig['textAnimation']>;
  label: string;
  category: string;
  desc: string;
}> = [
  { id: 'fade', label: 'Fade In', category: 'Halus', desc: 'Masuk pudar halus tanpa pergeseran posisi' },
  { id: 'fade_up', label: 'Fade Up', category: 'Halus', desc: 'Naik lembut dengan transparansi halus' },
  { id: 'fade_down', label: 'Fade Down', category: 'Halus', desc: 'Turun tenang dari atas menuju posisi utama' },
  { id: 'slide_left', label: 'Slide Left', category: 'Slide', desc: 'Meluncur halus dari kanan ke kiri' },
  { id: 'slide_right', label: 'Slide Right', category: 'Slide', desc: 'Meluncur halus dari kiri ke kanan' },
  { id: 'mask_reveal', label: 'Mask Reveal', category: 'Reveal', desc: 'Tersingkap tajam dari balik garis masking' },
  { id: 'clip_reveal', label: 'Clip Reveal', category: 'Reveal', desc: 'Terbuka bersih dari tengah ke seluruh baris' },
  { id: 'char_stagger', label: 'Character Stagger', category: 'Stagger', desc: 'Setiap huruf muncul berurutan secara ritmis' },
  { id: 'word_stagger', label: 'Word Stagger', category: 'Stagger', desc: 'Setiap kata muncul berurutan mengikuti tempo' },
  { id: 'blur_reveal', label: 'Blur to Focus', category: 'Sinematik', desc: 'Dari kabur menjadi tajam penuh fokus' },
  { id: 'scale_reveal', label: 'Scale Reveal', category: 'Sinematik', desc: 'Mengembang ringan ke ukuran akhir yang stabil' },
  { id: 'depth_reveal', label: 'Depth Reveal', category: 'Sinematik', desc: 'Efek kedalaman 3D halus lalu terkunci presisi' },
  { id: 'motion_lyric', label: 'Kinetic Motion', category: 'Kinetik', desc: 'Gerak modern lirik panggung berenergi seimbang' },
  { id: 'split_converge', label: 'Split Text', category: 'Kinetik', desc: 'Bagian kiri dan kanan bertemu rapi di tengah' },
  { id: 'highlight_sweep', label: 'Highlight Sweep', category: 'Editorial', desc: 'Sapuan cahaya menyorot lirik saat muncul' },
  { id: 'smooth_wipe', label: 'Smooth Wipe', category: 'Editorial', desc: 'Sapuan mulus dari kiri ke kanan seperti siaran TV' },
  { id: 'cinematic_reveal', label: 'Cinematic Reveal', category: 'Sinematik', desc: 'Spasi dan fokus terbuka agung untuk penyembahan' },
  { id: 'none', label: 'Tanpa Animasi', category: 'Instan', desc: 'Tampil instan tanpa efek gerak' },
];

export const TEXT_EXIT_ANIMATION_OPTIONS: Array<{
  id: NonNullable<TypographyConfig['textExitAnimation']>;
  label: string;
}> = [
  { id: 'none', label: 'Tanpa Animasi Keluar' },
  { id: 'fade_out', label: 'Fade Out' },
  { id: 'fade_down', label: 'Fade Down' },
  { id: 'slide_left', label: 'Slide Left' },
  { id: 'slide_right', label: 'Slide Right' },
  { id: 'blur_out', label: 'Blur Out' },
  { id: 'scale_out', label: 'Scale Out' },
];

export const PROGRESSIVE_STYLE_OPTIONS: Array<{
  id: NonNullable<TypographyConfig['progressiveStyle']>;
  label: string;
  desc: string;
}> = [
  { id: 'top_to_bottom', label: 'Top to Bottom', desc: 'Baris 1 di atas stabil, Baris 2 muncul di bawah' },
  { id: 'bottom_to_top', label: 'Bottom to Top', desc: 'Baris 1 di bawah stabil, Baris 2 muncul di atas' },
  { id: 'fade', label: 'Progressive Fade', desc: 'Baris 2 muncul perlahan dengan efek pudar' },
  { id: 'mask', label: 'Progressive Mask', desc: 'Baris 2 tersingkap bersih dari garis mask' },
  { id: 'slide', label: 'Progressive Slide', desc: 'Baris 2 meluncur lembut ke posisinya' },
  { id: 'highlight', label: 'Progressive Highlight', desc: 'Baris aktif disorot terang, baris kedua tampil halus' },
];

export const AUTO_FIT_MODE_OPTIONS: Array<{
  id: NonNullable<TypographyConfig['autoFitMode']>;
  label: string;
  desc: string;
}> = [
  { id: 'fixed', label: 'Fixed Font Size', desc: 'Ukuran font terkunci 100% — tidak pernah mengecil otomatis' },
  { id: 'manual', label: 'Manual', desc: 'Mengikuti ukuran manual + wrapping rapi tanpa potong kata' },
  { id: 'fit_width', label: 'Auto Fit Width', desc: 'Menyesuaikan lebar teks terhadap area aman layar' },
  { id: 'fit_height', label: 'Auto Fit Height', desc: 'Menyesuaikan tinggi blok lirik terhadap tinggi layar' },
  { id: 'fit_screen', label: 'Auto Fit Screen', desc: 'Otomatis memaksimalkan ukuran memenuhi layar proyektor' },
  { id: 'fit_stanza', label: 'Auto Fit Per Stanza', desc: 'Menyeragamkan ukuran font di seluruh slide satu bait/lagu' },
];

export function resolveEasingCss(easing?: TypographyConfig['textAnimationEasing']): string {
  switch (easing) {
    case 'ease_in_out':
      return 'cubic-bezier(0.42, 0, 0.58, 1)';
    case 'spring':
      return 'cubic-bezier(0.34, 1.32, 0.64, 1)';
    case 'cinematic':
      return 'cubic-bezier(0.16, 1, 0.3, 1)';
    case 'linear':
      return 'linear';
    default:
      return 'cubic-bezier(0.22, 1, 0.36, 1)';
  }
}
