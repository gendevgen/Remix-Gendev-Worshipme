import type { PlaylistItem, SlideContent, TypographyConfig } from '@/src/types';
import { DEFAULT_TYPOGRAPHY } from '@/src/utils/dynamicLyrics';

export type CustomScheduleKind = 'roster' | 'prayer' | 'announcement' | 'sermon' | 'countdown';

export const SCHEDULE_DEFAULT_TYPOGRAPHY_KEY = 'gendev_schedule_default_typography_v1';

export const DEFAULT_SCHEDULE_TYPOGRAPHY: TypographyConfig = {
  ...DEFAULT_TYPOGRAPHY,
  fontFamily: 'Plus Jakarta Sans',
  fontWeight: 700,
  maxFontSize: 84,
  minFontSize: 40,
  manualFontSize: 84,
  lockFontSize: true,
  autoFitFullScreen: false,
  textScalingMode: 'fixed',
  autoFitMode: 'fixed',
  autoFitScope: 'stanza',
  textColor: '#FFFFFF',
  titleColor: '#FEF08A',
  subtitleColor: '#F1F5F9',
  textEffect: 'none',
  textGlow: false,
  textGlowIntensity: 0,
  textShadow: true,
  textOutline: true,
  backgroundOverlayOpacity: 0.38,
};

export function isIndependentScheduleType(
  type?: PlaylistItem['type'] | null
): type is CustomScheduleKind {
  return (
    type === 'roster' ||
    type === 'prayer' ||
    type === 'announcement' ||
    type === 'sermon' ||
    type === 'countdown'
  );
}

export function loadDefaultScheduleTypography(): TypographyConfig {
  try {
    if (typeof window !== 'undefined') {
      const raw = window.localStorage.getItem(SCHEDULE_DEFAULT_TYPOGRAPHY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<TypographyConfig>;
        if (parsed && typeof parsed === 'object') {
          return {
            ...DEFAULT_SCHEDULE_TYPOGRAPHY,
            ...parsed,
            textGlow: false,
            textGlowIntensity: 0,
          };
        }
      }
    }
  } catch {
    // Ignore invalid stored schedule typography JSON
  }
  return { ...DEFAULT_SCHEDULE_TYPOGRAPHY };
}

export function saveDefaultScheduleTypography(patch: Partial<TypographyConfig>): TypographyConfig {
  const next: TypographyConfig = {
    ...DEFAULT_SCHEDULE_TYPOGRAPHY,
    ...patch,
    textGlow: false,
    textGlowIntensity: 0,
  };
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(SCHEDULE_DEFAULT_TYPOGRAPHY_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function resetDefaultScheduleTypography(): TypographyConfig {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(SCHEDULE_DEFAULT_TYPOGRAPHY_KEY);
    }
  } catch {
    // Ignore storage errors
  }
  return { ...DEFAULT_SCHEDULE_TYPOGRAPHY };
}

export interface RosterRow {
  role: string;
  person: string;
}

export interface ParsedRosterSlide {
  heading: string;
  rows: RosterRow[];
  extraLines: string[];
}

export const DEFAULT_ROSTER_TITLE = 'IBADAH RABU 02-12-2026';

export const DEFAULT_ROSTER_ROWS: RosterRow[] = [
  { role: 'PDT', person: 'D.SIMAMORA' },
  { role: 'WL', person: 'BUTAR-BUTAR' },
  { role: 'MUSIK', person: 'MARE-MARE' },
  { role: 'SINGER1', person: 'YOGI SILALAHI' },
  { role: 'SINGER2', person: 'BR.TAMPU' },
  { role: 'MULTIMEDIA', person: 'MORGAN MANALU' },
  { role: 'DOA PEMBUKA', person: 'TINDAON' },
  { role: "DOA SYAFA'AT", person: 'SILITONGA' },
];

export const DEFAULT_ROSTER_TEXT = formatRosterToText(DEFAULT_ROSTER_TITLE, DEFAULT_ROSTER_ROWS);

export const DEFAULT_PRAYER_TITLE = "DOA SYAFA'AT";
export const DEFAULT_PRAYER_TEXT = [
  "DOA SYAFA'AT",
  '1. Pertumbuhan Iman & Kesatuan Jemaat',
  '2. Jemaat yang Sakit & Membutuhkan Pemulihan',
  '3. Pekerjaan, Usaha & Pendidikan Anak-Anak Tuhan',
  '4. Bangsa, Negara & Pemerintah Indonesia',
].join('\n');

export const DEFAULT_ANNOUNCEMENT_TITLE = 'WARTA JEMAAT';
export const DEFAULT_ANNOUNCEMENT_TEXT = [
  'WARTA JEMAAT MINGGU INI',
  '• Ibadah Doa Rabu: Pukul 19.00 WIB di Ruang Utama',
  '• Ibadah Pemuda & Remaja: Sabtu Pukul 17.00 WIB',
  '• Ibadah Raya Minggu: Pukul 09.00 & 17.00 WIB',
].join('\n');

export function formatRosterToText(heading: string, rows: RosterRow[]): string {
  const cleanHeading = heading.trim();
  const formattedRows = rows
    .map((r) => ({ role: r.role.trim(), person: r.person.trim() }))
    .filter((r) => r.role || r.person)
    .map((r) => (r.role && r.person ? `${r.role}: ${r.person}` : r.role || r.person));

  return [cleanHeading, ...formattedRows].filter(Boolean).join('\n');
}

export function parseRosterContent(rawText: string, fallbackHeading = ''): ParsedRosterSlide {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  let heading = fallbackHeading.trim();
  const rows: RosterRow[] = [];
  const extraLines: string[] = [];

  lines.forEach((line, index) => {
    const colonIdx = line.indexOf(':');
    const hasKeyValue = colonIdx > 0 && colonIdx <= 34 && line.slice(colonIdx + 1).trim().length > 0;

    if (index === 0 && !hasKeyValue) {
      heading = line;
      return;
    }

    if (hasKeyValue) {
      rows.push({
        role: line.slice(0, colonIdx).trim(),
        person: line.slice(colonIdx + 1).trim(),
      });
    } else {
      extraLines.push(line);
    }
  });

  return { heading, rows, extraLines };
}

export function looksLikeRosterSlide(slide?: SlideContent | null): boolean {
  if (!slide) return false;
  if (slide.sectionType === 'roster') return true;
  const parsed = parseRosterContent(slide.text || '', slide.label || '');
  return parsed.rows.length >= 3;
}

export function isStructuredScheduleSlide(slide?: SlideContent | null): boolean {
  if (!slide) return false;
  if (looksLikeRosterSlide(slide)) return true;
  return (
    slide.sectionType === 'prayer' ||
    slide.sectionType === 'announcement' ||
    slide.sectionType === 'sermon' ||
    slide.sectionType === 'countdown'
  );
}

export function buildCustomScheduleSlides(
  kind: CustomScheduleKind,
  title: string,
  rawContent: string,
  idPrefix = `custom-${Date.now()}`,
  options?: { subtitle?: string }
): SlideContent[] {
  const cleaned = rawContent.replace(/\r\n/g, '\n').trim();
  const safeTitle = title.trim() || (kind === 'roster' ? DEFAULT_ROSTER_TITLE : 'Slide Ibadah');
  const safeSubtitle = options?.subtitle?.trim() || undefined;

  if (kind === 'roster') {
    // Allow optional `---` to split multiple roster slides (e.g. Ibadah Rabu + Ibadah Minggu)
    const blocks = cleaned
      ? cleaned
          .split(/\n\s*---+\s*\n/)
          .map((b) => b.trim())
          .filter(Boolean)
      : [safeTitle];

    return blocks.map((block, idx) => {
      const lines = block
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const parsed = parseRosterContent(block, safeTitle);
      return {
        id: `${idPrefix}-roster-${idx}`,
        label: parsed.heading || safeTitle,
        sectionType: 'roster',
        slideTitle: parsed.heading || safeTitle,
        slideSubtitle: safeSubtitle,
        text: block,
        lines,
      };
    });
  }

  // Hero Title + Subtitle-only slide when body is empty or just repeats the title
  if (!cleaned || cleaned.toLowerCase() === safeTitle.toLowerCase()) {
    return [
      {
        id: `${idPrefix}-${kind}-0`,
        label: safeTitle,
        sectionType: kind,
        slideTitle: safeTitle,
        slideSubtitle: safeSubtitle,
        text: safeSubtitle ? `${safeTitle}\n${safeSubtitle}` : safeTitle,
        lines: [],
      },
    ];
  }

  // For Prayer, Announcement, Sermon, Countdown: keep lines within the same paragraph together on 1 clean slide;
  // blank line separates slides.
  const blocks = cleaned
    .split(/\n\s*\n+/)
    .map((b) => b.trim())
    .filter(Boolean);

  const sectionLabelMap: Record<Exclude<CustomScheduleKind, 'roster'>, string> = {
    prayer: 'Doa',
    announcement: 'Pengumuman',
    sermon: 'Khotbah',
    countdown: 'Countdown',
  };

  return blocks.map((block, idx) => {
    const rawLines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    let slideTitle = safeTitle;
    let bodyLines = rawLines;

    if (rawLines.length > 0 && rawLines[0].toLowerCase() === safeTitle.toLowerCase()) {
      bodyLines = rawLines.slice(1);
    } else if (blocks.length > 1 && idx > 0 && rawLines.length >= 2 && rawLines[0].length <= 64) {
      slideTitle = rawLines[0];
      bodyLines = rawLines.slice(1);
    }

    return {
      id: `${idPrefix}-${kind}-${idx}`,
      label: blocks.length > 1 ? `${slideTitle} (${idx + 1}/${blocks.length})` : slideTitle || sectionLabelMap[kind],
      sectionType: kind,
      slideTitle,
      slideSubtitle: safeSubtitle,
      text: bodyLines.length > 0 ? `${slideTitle}\n${bodyLines.join('\n')}` : slideTitle,
      lines: bodyLines,
    };
  });
}

export function getDefaultBackgroundForScheduleKind(kind: CustomScheduleKind): string {
  switch (kind) {
    case 'roster':
      return '/src/assets/images/bg_worship_light_rays_1795844114752.jpg';
    case 'prayer':
      return '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg';
    case 'sermon':
      return '/src/assets/images/bg_worship_golden_sky_1795844115592.jpg';
    default:
      return '/src/assets/images/bg_worship_abstract_waves_1795844117461.jpg';
  }
}

export function getScheduleKindBadge(type: PlaylistItem['type']): string {
  switch (type) {
    case 'roster':
      return 'Jadwal Pelayanan';
    case 'prayer':
      return 'Doa-Doa';
    case 'song':
      return 'Lagu';
    case 'bible':
      return 'Alkitab';
    case 'sermon':
      return 'Khotbah';
    case 'countdown':
      return 'Countdown';
    case 'media':
      return 'Media';
    default:
      return 'Pengumuman';
  }
}
