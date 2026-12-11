import type { Song, SongCueMarkers } from '@/src/types';
import { deduplicateSongLyrics } from '@/src/utils/dynamicLyrics';
import { stripChordsFromLyrics } from '@/src/utils/onlineLyricsParsers';
import { extractManualCuesFromRawLyrics, mergeSongCuesOnSave } from '@/src/utils/lyricsTools';

export interface WorshipSongExportPack {
  format: 'gendev_worship_song_pack';
  version: 1;
  exportedAt: string;
  count: number;
  songs: Array<{
    id?: string;
    title: string;
    artist: string;
    author: string;
    year: number | null;
    language: string;
    category: string;
    theme: string;
    notes: string;
    rawLyrics: string;
    cues?: SongCueMarkers | null;
  }>;
}

export interface ParsedImportedSongInput {
  title: string;
  artist: string;
  author: string;
  year: number | null;
  language: string;
  category: string;
  theme: string;
  notes: string;
  rawLyrics: string;
  cues?: SongCueMarkers | null;
}

function serializeSongForExport(song: Song) {
  return {
    id: song.id,
    title: song.title,
    artist: song.artist || '',
    author: song.author || '',
    year: song.year ?? null,
    language: song.language || 'Indonesia',
    category: song.category || 'Pujian & Penyembahan',
    theme: song.theme || '',
    notes: song.notes || '',
    rawLyrics: song.rawLyrics,
    cues: song.cues ?? null,
  };
}

export function exportSingleSongToJson(song: Song): string {
  const pack: WorshipSongExportPack = {
    format: 'gendev_worship_song_pack',
    version: 1,
    exportedAt: new Date().toISOString(),
    count: 1,
    songs: [serializeSongForExport(song)],
  };
  return JSON.stringify(pack, null, 2);
}

export function exportSongsPackToJson(songs: Song[]): string {
  const pack: WorshipSongExportPack = {
    format: 'gendev_worship_song_pack',
    version: 1,
    exportedAt: new Date().toISOString(),
    count: songs.length,
    songs: songs.map(serializeSongForExport),
  };
  return JSON.stringify(pack, null, 2);
}

export function exportSingleSongToTxt(song: Song): string {
  const headerLines = [`=== ${song.title} ===`];
  if (song.artist) headerLines.push(`Artist: ${song.artist}`);
  if (song.category) headerLines.push(`Category: ${song.category}`);
  if (song.theme) headerLines.push(`Theme: ${song.theme}`);
  return `${headerLines.join('\n')}\n\n${song.rawLyrics.trim()}\n`;
}

export function exportSongsPackToTxt(songs: Song[]): string {
  return songs.map((song) => exportSingleSongToTxt(song)).join('\n');
}

export function sanitizeSongFilename(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return cleaned || 'lagu-worshipme';
}

export function downloadSongExportFile(
  filenameBase: string,
  content: string,
  extension: 'json' | 'txt' = 'json'
): void {
  const slug = sanitizeSongFilename(filenameBase);
  const mime = extension === 'json' ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8';
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${slug}.${extension}`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function cleanImportedLyricsText(rawInput: string): {
  cleanedLyrics: string;
  extractedCues: SongCueMarkers | null;
} {
  const extracted = extractManualCuesFromRawLyrics(rawInput);
  const noChords = stripChordsFromLyrics(rawInput, { deduplicate: true });
  const dedup = deduplicateSongLyrics(noChords || rawInput);
  const cleanedLyrics = (dedup.cleanedLyrics || noChords || rawInput).trim();
  const hasCues = Boolean(extracted.startText || extracted.reffText || extracted.endingText);
  return {
    cleanedLyrics,
    extractedCues: hasCues ? mergeSongCuesOnSave(rawInput, [], extracted) : null,
  };
}

function normalizeImportedSongCandidate(
  item: Record<string, unknown>,
  fallbackTitle: string
): ParsedImportedSongInput | null {
  const rawLyricsSrc = String(item.rawLyrics ?? item.raw_lyrics ?? item.lyrics ?? '').trim();
  if (!rawLyricsSrc) return null;

  const title = String(item.title || fallbackTitle || '').trim();
  if (!title) return null;

  const { cleanedLyrics, extractedCues } = cleanImportedLyricsText(rawLyricsSrc);
  if (!cleanedLyrics) return null;

  const incomingCues =
    item.cues && typeof item.cues === 'object' ? (item.cues as SongCueMarkers) : extractedCues;

  return {
    title,
    artist: String(item.artist || 'Impor Lagu').trim(),
    author: String(item.author || '').trim(),
    year: typeof item.year === 'number' && Number.isFinite(item.year) ? item.year : null,
    language: String(item.language || 'Indonesia').trim() || 'Indonesia',
    category: String(item.category || 'Pujian & Penyembahan').trim() || 'Pujian & Penyembahan',
    theme: String(item.theme || '').trim(),
    notes: String(item.notes || '').trim(),
    rawLyrics: cleanedLyrics,
    cues: incomingCues ?? null,
  };
}

function parseTextSongBlock(blockText: string, fallbackTitle: string): ParsedImportedSongInput | null {
  const lines = blockText.replace(/\r\n/g, '\n').split('\n');
  let title = fallbackTitle;
  let artist = 'Impor TXT';
  let category = 'Pujian & Penyembahan';
  let theme = '';
  const bodyLines: string[] = [];
  let inHeader = true;

  for (const line of lines) {
    const trimmed = line.trim();
    if (inHeader && !trimmed) {
      if (bodyLines.length === 0) continue;
    }
    if (inHeader) {
      const titleHdr = trimmed.match(/^(?:===\s*(.+?)\s*===|#\s+(.+)|Title\s*:\s*(.+)|Judul\s*:\s*(.+))$/i);
      if (titleHdr) {
        title = (titleHdr[1] || titleHdr[2] || titleHdr[3] || titleHdr[4] || fallbackTitle).trim();
        continue;
      }
      const artistHdr = trimmed.match(/^(?:Artist|Penyanyi)\s*:\s*(.+)$/i);
      if (artistHdr) {
        artist = artistHdr[1].trim() || artist;
        continue;
      }
      const catHdr = trimmed.match(/^(?:Category|Kategori)\s*:\s*(.+)$/i);
      if (catHdr) {
        category = catHdr[1].trim() || category;
        continue;
      }
      const themeHdr = trimmed.match(/^(?:Theme|Tema)\s*:\s*(.+)$/i);
      if (themeHdr) {
        theme = themeHdr[1].trim();
        continue;
      }
      inHeader = false;
    }
    bodyLines.push(line);
  }

  const rawBody = bodyLines.join('\n').trim();
  if (!rawBody) return null;
  const { cleanedLyrics, extractedCues } = cleanImportedLyricsText(rawBody);
  if (!cleanedLyrics) return null;

  return {
    title: title || 'Lagu Impor',
    artist,
    author: '',
    year: null,
    language: 'Indonesia',
    category,
    theme,
    notes: '',
    rawLyrics: cleanedLyrics,
    cues: extractedCues,
  };
}

export function parseImportedSongsFromFile(
  filename: string,
  rawText: string
): ParsedImportedSongInput[] {
  const text = String(rawText || '').trim();
  if (!text) return [];

  const baseTitle = filename.replace(/\.(json|txt|usr|cho)$/i, '').trim() || 'Lagu Impor';
  const looksJson = /\.json$/i.test(filename) || text.startsWith('{') || text.startsWith('[');

  if (looksJson) {
    try {
      const parsed = JSON.parse(text) as unknown;
      const items: unknown[] = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { songs?: unknown[] }).songs)
        ? (parsed as { songs: unknown[] }).songs
        : parsed && typeof parsed === 'object'
        ? [parsed]
        : [];

      const out: ParsedImportedSongInput[] = [];
      for (let i = 0; i < items.length; i++) {
        const entry = items[i];
        if (!entry || typeof entry !== 'object') continue;
        const normalized = normalizeImportedSongCandidate(
          entry as Record<string, unknown>,
          items.length === 1 ? baseTitle : `${baseTitle} ${i + 1}`
        );
        if (normalized) out.push(normalized);
      }
      if (out.length > 0) return out;
    } catch {
      // Fall through to plain-text parsing if invalid JSON
    }
  }

  // Multi-song text bundle separated by `=== Title ===` lines
  const normalizedLines = text.replace(/\r\n/g, '\n');
  const multiHeaderMatches = normalizedLines.match(/^===\s*.+?\s*===$/gm);
  if (multiHeaderMatches && multiHeaderMatches.length >= 2) {
    const blocks = normalizedLines.split(/(?=^===\s*.+?\s*===$)/m).filter((b) => b.trim().length > 0);
    const out: ParsedImportedSongInput[] = [];
    for (let i = 0; i < blocks.length; i++) {
      const parsedBlock = parseTextSongBlock(blocks[i], `${baseTitle} ${i + 1}`);
      if (parsedBlock) out.push(parsedBlock);
    }
    if (out.length > 0) return out;
  }

  const single = parseTextSongBlock(normalizedLines, baseTitle);
  return single ? [single] : [];
}
