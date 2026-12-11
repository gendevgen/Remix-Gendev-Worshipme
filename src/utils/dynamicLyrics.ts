import type {
  BibleTypographyConfig,
  LongTextPolicy,
  LyricsDisplayMode,
  SlideContent,
  TypographyConfig,
} from '@/src/types';

export const DEFAULT_TYPOGRAPHY: TypographyConfig = {
  fontFamily: 'Plus Jakarta Sans',
  fontWeight: 800,
  maxFontSize: 104,
  minFontSize: 44,
  manualFontSize: null,
  lockFontSize: false,
  autoFitFullScreen: false,
  autoFitScope: 'stanza',
  textColor: '#FFFFFF',
  textAlign: 'center',
  verticalAlign: 'middle',
  textShadow: true,
  textOutline: true,
  outlineColor: '#000000',
  textBackgroundOpacity: 0,
  backgroundOverlayOpacity: 0.35,
  safeAreaPaddingPct: 6,
  displayMode: 'single_line',
  longTextPolicy: 'shrink_then_split',
  uppercaseLyrics: true,
  textEffect: 'none',
  transition: 'fade',
  transitionDurationMs: 240,
};

function detectSectionType(label: string): SlideContent['sectionType'] {
  const lower = label.toLowerCase();
  if (lower.includes('chorus') || lower.includes('reff')) return 'chorus';
  if (lower.includes('pre-chorus') || lower.includes('pre chorus')) return 'pre-chorus';
  if (lower.includes('bridge')) return 'bridge';
  if (lower.includes('outro') || lower.includes('ending')) return 'outro';
  return 'verse';
}

/**
 * Splits a long single line cleanly at word boundaries without ever breaking words.
 */
export function splitLineAtWordBoundary(line: string, maxChars: number): string[] {
  const trimmed = line.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxChars) return [trimmed];

  const words = trimmed.split(/\s+/);
  const chunks: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      chunks.push(current);
      current = word;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function isGuitarChordLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  // Matches lines consisting solely of guitar chords like "C  G/B  Am7  Fmaj7  Dm7  G"
  const tokens = trimmed.split(/\s+/);
  if (tokens.length === 0) return false;
  const chordToken = /^[A-G](#|b)?(m|maj|min|dim|aug|sus|add)?\d*(\/[A-G](#|b)?)?$/i;
  return tokens.every((tok) => chordToken.test(tok.replace(/[()|[\]-]/g, '')) && tok.replace(/[()|[\]-]/g, '').length > 0);
}

function normalizeForDedup(text: string): string {
  return text
    .toLowerCase()
    .replace(/\b\d+\s*x\b|\(\s*\d+\s*x\s*\)|x\s*\d+\b/gi, '')
    .replace(/[^a-z0-9\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Deduplicates song lyrics so repeated sections (e.g. repeated Chorus/Reff/Bait/Bridge),
 * chord-only lines, and consecutive identical lines never repeat in projection slides.
 */
export function deduplicateSongLyrics(rawLyrics: string): {
  cleanedLyrics: string;
  removedSections: number;
  removedLines: number;
} {
  const lines = rawLyrics.replace(/\r\n/g, '\n').split('\n');
  const sections: Array<{ label: string; lines: string[] }> = [];

  let currentLabel = 'Bait 1';
  let currentLines: string[] = [];
  let verseCounter = 1;
  let removedLines = 0;

  const pushCurrent = () => {
    const dedupedLines: string[] = [];
    let prevNorm = '';
    for (const raw of currentLines) {
      const cleanedLine = stripLyricStructuralMarkers(
        raw
          .replace(/\[[A-G](#|b)?(m|maj|min|dim|aug|sus|add)?\d*(\/[A-G](#|b)?)?\]/gi, '')
          .replace(/\(\s*\d+\s*x\s*\)|\(\s*x\s*\d+\s*\)/gi, '')
          .replace(/\s+/g, ' ')
          .trim()
      );
      if (!cleanedLine || isGuitarChordLine(cleanedLine)) {
        removedLines += 1;
        continue;
      }
      if (/^(?:intro|musik|interlude|solo|outro\s*musik|ulangi\s+reff|kembali\s+ke\s+reff|back\s+to\s+chorus)\s*:?$/i.test(cleanedLine)) {
        removedLines += 1;
        continue;
      }
      const norm = normalizeForDedup(cleanedLine);
      if (!norm) continue;
      if (norm === prevNorm) {
        removedLines += 1;
        continue;
      }
      dedupedLines.push(cleanedLine);
      prevNorm = norm;
    }
    if (dedupedLines.length > 0) {
      sections.push({ label: currentLabel, lines: dedupedLines });
    }
    currentLines = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const cueCls = classifyCueMarkerLine(line);
    if (cueCls.isHeaderOnly && cueCls.role) {
      pushCurrent();
      currentLabel =
        cueCls.role === 'start' ? 'Awal' : cueCls.role === 'reff' ? 'Reff' : 'Ending';
      continue;
    }
    const headerMatch =
      line.match(/^\[([^\]]+)\]$/) ||
      line.match(/^(Bait\s*\d*|Verse\s*\d*|Chorus\s*\d*|Reff\s*\d*|Refrain\s*\d*|Korus\s*\d*|Bridge\s*\d*|Pre-Chorus\s*\d*|Outro|Ending|Awal|Penutup)\s*:?$/i);
    if (headerMatch) {
      pushCurrent();
      currentLabel = headerMatch[1].trim();
      continue;
    }
    if (line === '') {
      if (currentLines.length > 0) {
        pushCurrent();
        verseCounter += 1;
        currentLabel = `Bait ${verseCounter}`;
      }
      continue;
    }
    if (cueCls.role && !cueCls.isHeaderOnly && cueCls.strippedText) {
      pushCurrent();
      currentLabel =
        cueCls.role === 'start' ? 'Awal' : cueCls.role === 'reff' ? 'Reff' : 'Ending';
      currentLines.push(cueCls.strippedText);
      continue;
    }
    currentLines.push(line);
  }
  pushCurrent();

  const seenBodies = new Set<string>();
  const uniqueSections: Array<{ label: string; lines: string[] }> = [];
  let removedSections = 0;

  for (const sec of sections) {
    const bodyKey = normalizeForDedup(sec.lines.join(' '));
    if (!bodyKey) continue;
    const isExplicitEnding = /^(?:e|ending|outro|penutup|coda)$/i.test(sec.label.trim());
    if (seenBodies.has(bodyKey) && !isExplicitEnding) {
      removedSections += 1;
      continue;
    }
    seenBodies.add(bodyKey);
    uniqueSections.push(sec);
  }

  const cleanedLyrics = uniqueSections.map((s) => s.lines.join('\n')).join('\n\n');
  return { cleanedLyrics, removedSections, removedLines };
}

export type ManualCueRole = 'start' | 'reff' | 'ending';

const START_HEADER_RE =
  /^(?:\[(?:awal(?:\s+lagu)?|a(?:\s*[-:–—]\s*(?:awal|mulai))?)\]|\((?:awal(?:\s+lagu)?|a(?:\s*[-:–—]\s*(?:awal|mulai))?)\)|(?:a\s+(?:sebagai\s+)?(?:awal|mulai)|a\s*[-:–—]\s*(?:awal|mulai)|a|awal(?:\s+lagu)?)\s*[:\-–—.]*)$/i;

const REFF_HEADER_RE =
  /^(?:\[(?:reff?(?:\s*\d*)?|chorus(?:\s*\d*)?|refrain(?:\s*\d*)?|korus(?:\s*\d*)?|r(?:\s*[-:–—]\s*(?:reff|chorus))?)\]|\((?:reff?(?:\s*\d*)?|chorus(?:\s*\d*)?|refrain(?:\s*\d*)?|korus(?:\s*\d*)?|r(?:\s*[-:–—]\s*(?:reff|chorus))?)\)|(?:r\s+(?:sebagai\s+)?(?:reff|chorus)|r\s*[-:–—]\s*(?:reff|chorus)|r|reff?(?:\s*\d*)?|chorus(?:\s*\d*)?|refrain(?:\s*\d*)?|korus(?:\s*\d*)?)\s*[:\-–—.]*)$/i;

const ENDING_HEADER_RE =
  /^(?:\[(?:ending(?:\s+lagu|\s*\d*)?|outro(?:\s*\d*)?|penutup(?:\s*\d*)?|akhir(?:\s*\d*)?|coda(?:\s*\d*)?|tag(?:\s*\d*)?|e(?:\s*[-:–—]\s*(?:ending|outro|penutup))?)\]|\((?:ending(?:\s+lagu|\s*\d*)?|outro(?:\s*\d*)?|penutup(?:\s*\d*)?|akhir(?:\s*\d*)?|coda(?:\s*\d*)?|tag(?:\s*\d*)?|e(?:\s*[-:–—]\s*(?:ending|outro|penutup))?)\)|(?:e\s+(?:sebagai\s+)?(?:ending|outro|penutup)|e\s*[-:–—]\s*(?:ending|outro|penutup)|e|ending(?:\s+lagu|\s*\d*)?|outro(?:\s*\d*)?|penutup(?:\s*\d*)?|coda(?:\s*\d*)?)\s*[:\-–—.]*)$/i;

const INLINE_START_PREFIX_RE =
  /^(?:\[(?:awal(?:\s+lagu)?|a(?:\s*[-:–—]\s*(?:awal|mulai))?)\]\s*[:\-–—]*|\((?:awal(?:\s+lagu)?|a(?:\s*[-:–—]\s*(?:awal|mulai))?)\)\s*[:\-–—]*|(?:a\s+(?:sebagai\s+)?(?:awal|mulai)|a\s*[-:–—]\s*(?:awal|mulai)|a|awal(?:\s+lagu)?)\s*[:\-–—]+)\s*(.+)$/i;

const INLINE_REFF_PREFIX_RE =
  /^(?:\[(?:reff?(?:\s*\d*)?|chorus(?:\s*\d*)?|refrain(?:\s*\d*)?|korus(?:\s*\d*)?|r(?:\s*[-:–—]\s*(?:reff|chorus))?)\]\s*[:\-–—]*|\((?:reff?(?:\s*\d*)?|chorus(?:\s*\d*)?|refrain(?:\s*\d*)?|korus(?:\s*\d*)?|r(?:\s*[-:–—]\s*(?:reff|chorus))?)\)\s*[:\-–—]*|(?:r\s+(?:sebagai\s+)?(?:reff|chorus)|r\s*[-:–—]\s*(?:reff|chorus)|r|reff?(?:\s*\d*)?|chorus(?:\s*\d*)?|refrain(?:\s*\d*)?|korus(?:\s*\d*)?)\s*[:\-–—]+)\s*(.+)$/i;

const INLINE_ENDING_PREFIX_RE =
  /^(?:\[(?:ending(?:\s+lagu|\s*\d*)?|outro(?:\s*\d*)?|penutup(?:\s*\d*)?|coda(?:\s*\d*)?|e(?:\s*[-:–—]\s*(?:ending|outro|penutup))?)\]\s*[:\-–—]*|\((?:ending(?:\s+lagu|\s*\d*)?|outro(?:\s*\d*)?|penutup(?:\s*\d*)?|coda(?:\s*\d*)?|e(?:\s*[-:–—]\s*(?:ending|outro|penutup))?)\)\s*[:\-–—]*|(?:e\s+(?:sebagai\s+)?(?:ending|outro|penutup)|e\s*[-:–—]\s*(?:ending|outro|penutup)|e|ending(?:\s+lagu|\s*\d*)?|outro(?:\s*\d*)?|penutup(?:\s*\d*)?|coda(?:\s*\d*)?)\s*[:\-–—]+)\s*(.+)$/i;

/**
 * Classifies manual A/R/E or Awal/Reff/Ending structural cue lines without false-positives
 * on real worship lyric lines (e.g. "A mighty fortress", "Aku mengasihi", "Raja segala raja").
 */
export function classifyCueMarkerLine(rawLine: string): {
  role: ManualCueRole | null;
  isHeaderOnly: boolean;
  strippedText: string;
} {
  const trimmed = rawLine.trim();
  if (!trimmed) return { role: null, isHeaderOnly: false, strippedText: '' };

  if (START_HEADER_RE.test(trimmed)) {
    return { role: 'start', isHeaderOnly: true, strippedText: '' };
  }
  if (REFF_HEADER_RE.test(trimmed)) {
    return { role: 'reff', isHeaderOnly: true, strippedText: '' };
  }
  if (ENDING_HEADER_RE.test(trimmed)) {
    return { role: 'ending', isHeaderOnly: true, strippedText: '' };
  }

  const inlineStart = trimmed.match(INLINE_START_PREFIX_RE);
  if (inlineStart) {
    return { role: 'start', isHeaderOnly: false, strippedText: inlineStart[1].trim() };
  }
  const inlineReff = trimmed.match(INLINE_REFF_PREFIX_RE);
  if (inlineReff) {
    return { role: 'reff', isHeaderOnly: false, strippedText: inlineReff[1].trim() };
  }
  const inlineEnding = trimmed.match(INLINE_ENDING_PREFIX_RE);
  if (inlineEnding) {
    return { role: 'ending', isHeaderOnly: false, strippedText: inlineEnding[1].trim() };
  }

  return { role: null, isHeaderOnly: false, strippedText: trimmed };
}

const STANDALONE_SECTION_MARKER_RE =
  /^(?:\[[^\]]+\]|\((?:bait|verse|chorus|reff|refrain|bridge|pre[\s-]*chorus|intro|outro|ending|awal|penutup|coda|tag|interlude|instrumental|musik|music|solo|vamp)[^)]*\)|(?:bait|verse|chorus|reff|refrain|bridge|pre[\s-]*chorus|intro|outro|ending|awal|penutup|coda|tag|interlude|instrumental)\s*\d*\s*[:\-–—.]*)$/i;

const INLINE_SECTION_PREFIX_RE =
  /^(?:(?:\[(?:bait|verse|chorus|reff|refrain|bridge|pre[\s-]*chorus|intro|outro|ending|awal|penutup|coda|tag)[^\]]*\]|\((?:bait|verse|chorus|reff|refrain|bridge|pre[\s-]*chorus|intro|outro|ending|awal|penutup|coda|tag)[^)]*\)|(?:bait|verse|chorus|reff|refrain|bridge|pre[\s-]*chorus|intro|outro|ending|awal|penutup|coda|tag)\s*\d*)\s*[:\-–—]+\s*)+/i;

/**
 * Removes Chorus/Bait/Verse/Reff/Bridge and A/R/E structural cues from lyric lines so
 * ONLY clean singable worship lyrics ever appear on Preview or Projector screens.
 */
export function stripLyricStructuralMarkers(rawLine: string): string {
  const trimmed = rawLine.trim();
  if (!trimmed) return '';
  const cueCls = classifyCueMarkerLine(trimmed);
  if (cueCls.isHeaderOnly) return '';
  const candidate = cueCls.strippedText || trimmed;
  if (STANDALONE_SECTION_MARKER_RE.test(candidate)) return '';
  return candidate.replace(INLINE_SECTION_PREFIX_RE, '').trim();
}

/**
 * Formats song lyrics strictly one lyric line per row (no paragraph blocks,
 * zero Chorus/Bait/Verse/Reff/Bridge markers, zero chords, zero repeated sections).
 */
export function formatLyricsPerLineClean(rawLyrics: string): {
  cleanedLyrics: string;
  lines: string[];
  removedDuplicates: number;
} {
  const dedup = deduplicateSongLyrics(rawLyrics);
  const rawLines = (dedup.cleanedLyrics || rawLyrics)
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((ln) => stripLyricStructuralMarkers(ln))
    .filter(Boolean);

  const perLine: string[] = [];
  for (const ln of rawLines) {
    if (ln.length > 68) {
      perLine.push(...splitLineAtWordBoundary(ln, 58));
    } else {
      perLine.push(ln);
    }
  }

  return {
    cleanedLyrics: perLine.join('\n'),
    lines: perLine,
    removedDuplicates: dedup.removedSections + dedup.removedLines,
  };
}

/**
 * Splits a lyric line into crisp 2-word chunks for ultra-large far-back church legibility.
 */
export function splitLineIntoTwoWordChunks(line: string): string[] {
  const words = line.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  if (words.length <= 2) return [words.join(' ')];

  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += 2) {
    chunks.push(words.slice(i, i + 2).join(' '));
  }
  return chunks;
}

/**
 * Auto Slide Generator: parses raw lyrics with [Bait 1], [Chorus], [Bridge], etc.
 * and creates slides optimized for Single Line, Double Line, Paragraph, or Progressive mode.
 */
export function generateSlidesFromLyrics(
  rawLyrics: string,
  mode: LyricsDisplayMode = 'single_line',
  longTextPolicy: LongTextPolicy = 'shrink_then_split',
  backgroundUrl?: string,
  backgroundType: 'image' | 'video' | 'color' = 'image'
): SlideContent[] {
  const lines = rawLyrics.replace(/\r\n/g, '\n').split('\n');
  const sections: Array<{ label: string; type: SlideContent['sectionType']; lines: string[] }> = [];

  let currentLabel = 'Bait 1';
  let currentLines: string[] = [];
  let verseCounter = 1;

  const pushCurrent = () => {
    const cleaned = currentLines.map((l) => l.trim()).filter(Boolean);
    if (cleaned.length > 0) {
      sections.push({
        label: currentLabel,
        type: detectSectionType(currentLabel),
        lines: cleaned,
      });
    }
    currentLines = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const cueCls = classifyCueMarkerLine(line);
    if (cueCls.isHeaderOnly && cueCls.role) {
      pushCurrent();
      currentLabel =
        cueCls.role === 'start' ? 'Awal' : cueCls.role === 'reff' ? 'Reff' : 'Ending';
      continue;
    }
    const headerMatch =
      line.match(/^\[([^\]]+)\]$/) ||
      line.match(/^\((Bait\s*\d*|Verse\s*\d*|Chorus\s*\d*|Reff\s*\d*|Refrain\s*\d*|Bridge\s*\d*|Pre[\s-]*Chorus\s*\d*|Intro|Outro|Ending|Awal|Penutup|Coda|Tag|Interlude|Instrumental)\)$/i) ||
      line.match(/^(Bait\s*\d*|Verse\s*\d*|Chorus\s*\d*|Reff\s*\d*|Refrain\s*\d*|Bridge\s*\d*|Pre[\s-]*Chorus\s*\d*|Intro|Outro|Ending|Awal|Penutup|Coda|Tag|Interlude|Instrumental)\s*[:\-–—.]*$/i);
    if (headerMatch) {
      pushCurrent();
      currentLabel = headerMatch[1].trim();
      continue;
    }
    if (line === '') {
      if (currentLines.length > 0) {
        pushCurrent();
        verseCounter += 1;
        currentLabel = `Bait ${verseCounter}`;
      }
      continue;
    }
    if (cueCls.role && !cueCls.isHeaderOnly) {
      pushCurrent();
      currentLabel =
        cueCls.role === 'start' ? 'Awal' : cueCls.role === 'reff' ? 'Reff' : 'Ending';
      const cleanedInline = stripLyricStructuralMarkers(cueCls.strippedText);
      if (cleanedInline) {
        currentLines.push(cleanedInline);
      }
      continue;
    }
    const cleanedLine = stripLyricStructuralMarkers(line);
    if (cleanedLine) {
      currentLines.push(cleanedLine);
    }
  }
  pushCurrent();

  if (sections.length === 0) return [];

  const slides: SlideContent[] = [];
  const maxSafeChars = longTextPolicy === 'auto_split' ? 42 : 68;

  if (mode === 'two_words_progressive') {
    // 2 Kata per Baris + 2 Baris Kebawah + Progresif Lirik:
    // Splits lyrics into ultra-clear 2-word lines, groups 2 lines vertically per slide,
    // and attaches the upcoming 2-word continuation lines as progressive preview below.
    const twoWordBlocks: Array<{
      label: string;
      type: SlideContent['sectionType'];
      activeLines: string[];
      idxInSec: number;
      totalInSec: number;
    }> = [];

    for (const sec of sections) {
      const twoWordLines: string[] = [];
      for (const ln of sec.lines) {
        twoWordLines.push(...splitLineIntoTwoWordChunks(ln));
      }
      const secPairs: string[][] = [];
      for (let i = 0; i < twoWordLines.length; i += 2) {
        secPairs.push(twoWordLines.slice(i, i + 2));
      }
      secPairs.forEach((pair, idxInSec) => {
        twoWordBlocks.push({
          label: sec.label,
          type: sec.type,
          activeLines: pair,
          idxInSec,
          totalInSec: secPairs.length,
        });
      });
    }

    twoWordBlocks.forEach((entry, i) => {
      const nextBlock = twoWordBlocks[i + 1];
      const nextPreview = nextBlock ? nextBlock.activeLines.join('\n') : undefined;
      slides.push({
        id: `slide-${i + 1}`,
        label: `Slide ${i + 1}`,
        stanzaKey: entry.label,
        sectionType: entry.type,
        text: entry.activeLines.join('\n'),
        lines: entry.activeLines,
        nextLinePreview: nextPreview,
        progressiveIndex: entry.idxInSec,
        backgroundUrl,
        backgroundType,
      });
    });

    return slides;
  }

  if (mode === 'progressive') {
    // Single-Container Progressive Lyrics Display (Dual-Line Preview):
    // Every slide displays the active line in crisp focus + previews the upcoming next line directly underneath.
    const flatLines: Array<{ label: string; type: SlideContent['sectionType']; line: string; idxInSec: number; totalInSec: number }> = [];
    for (const sec of sections) {
      const expanded: string[] = [];
      for (const ln of sec.lines) {
        const parts =
          longTextPolicy === 'auto_split' || (longTextPolicy === 'shrink_then_split' && ln.length > 68)
            ? splitLineAtWordBoundary(ln, maxSafeChars)
            : [ln];
        expanded.push(...parts);
      }
      expanded.forEach((piece, idxInSec) => {
        flatLines.push({
          label: sec.label,
          type: sec.type,
          line: piece,
          idxInSec,
          totalInSec: expanded.length,
        });
      });
    }

    flatLines.forEach((entry, i) => {
      const nextLine = flatLines[i + 1]?.line || '';
      slides.push({
        id: `slide-${i + 1}`,
        label: `${entry.label} (${entry.idxInSec + 1}/${entry.totalInSec})`,
        stanzaKey: entry.label,
        sectionType: entry.type,
        text: entry.line,
        lines: nextLine ? [entry.line, nextLine] : [entry.line],
        nextLinePreview: nextLine || undefined,
        progressiveIndex: entry.idxInSec,
        backgroundUrl,
        backgroundType,
      });
    });

    return slides;
  }

  for (const sec of sections) {
    if (mode === 'single_line') {
      sec.lines.forEach((ln) => {
        const splitLines =
          longTextPolicy === 'auto_split' || (longTextPolicy === 'shrink_then_split' && ln.length > 68)
            ? splitLineAtWordBoundary(ln, maxSafeChars)
            : [ln];
        splitLines.forEach((piece, idx) => {
          slides.push({
            id: `slide-${slides.length + 1}`,
            label: splitLines.length > 1 ? `${sec.label} (${idx + 1}/${splitLines.length})` : sec.label,
            stanzaKey: sec.label,
            sectionType: sec.type,
            text: piece,
            lines: [piece],
            backgroundUrl,
            backgroundType,
          });
        });
      });
    } else if (mode === 'double_line') {
      for (let i = 0; i < sec.lines.length; i += 2) {
        const pair = sec.lines.slice(i, i + 2);
        slides.push({
          id: `slide-${slides.length + 1}`,
          label: sec.label,
          stanzaKey: sec.label,
          sectionType: sec.type,
          text: pair.join('\n'),
          lines: pair,
          backgroundUrl,
          backgroundType,
        });
      }
    } else {
      // Paragraph mode: up to 4 lines per slide
      for (let i = 0; i < sec.lines.length; i += 4) {
        const block = sec.lines.slice(i, i + 4);
        slides.push({
          id: `slide-${slides.length + 1}`,
          label: sec.label,
          stanzaKey: sec.label,
          sectionType: sec.type,
          text: block.join('\n'),
          lines: block,
          backgroundUrl,
          backgroundType,
        });
      }
    }
  }

  return slides;
}

let measureCanvas: HTMLCanvasElement | null = null;
let measureCtx: CanvasRenderingContext2D | null = null;
let fontsEpoch = 0;
let fontsHooked = false;
const layoutCache = new Map<string, DynamicLayoutResult>();
const MAX_LAYOUT_CACHE = 320;

function getFontsEpoch(): number {
  if (!fontsHooked && typeof document !== 'undefined' && 'fonts' in document) {
    fontsHooked = true;
    void document.fonts.ready.then(() => {
      fontsEpoch += 1;
      layoutCache.clear();
    });
  }
  return fontsEpoch;
}

function measureLineWidthPx(text: string, fontSize: number, fontFamily: string, fontWeight: number): number {
  if (typeof document !== 'undefined') {
    if (!measureCtx) {
      if (!measureCanvas) {
        measureCanvas = document.createElement('canvas');
      }
      measureCtx = measureCanvas.getContext('2d');
    }
    if (measureCtx) {
      measureCtx.font = `${fontWeight} ${fontSize}px "${fontFamily}", "Plus Jakarta Sans", sans-serif`;
      return measureCtx.measureText(text).width;
    }
  }
  // Deterministic conservative fallback for Node/test environments
  const isMostlyUpper = text === text.toUpperCase() && text !== text.toLowerCase();
  return text.length * fontSize * (isMostlyUpper ? 0.62 : 0.55);
}

export interface DynamicLayoutResult {
  fontSize: number;
  lines: string[];
  overflowsMinFont: boolean;
  suggestSplit: boolean;
}

function splitBalancedTwoLines(line: string): string[] {
  const words = line.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 2) return [line.trim()];
  let bestIdx = 1;
  let bestDiff = Infinity;
  let running = 0;
  const totalLen = words.join(' ').length;
  for (let i = 0; i < words.length - 1; i++) {
    running += (i === 0 ? 0 : 1) + words[i].length;
    const rest = totalLen - running - 1;
    const diff = Math.abs(running - rest);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i + 1;
    }
  }
  return [words.slice(0, bestIdx).join(' '), words.slice(bestIdx).join(' ')];
}

function storeLayoutCache(key: string, value: DynamicLayoutResult): DynamicLayoutResult {
  if (layoutCache.size >= MAX_LAYOUT_CACHE) {
    const oldestKey = layoutCache.keys().next().value;
    if (oldestKey !== undefined) {
      layoutCache.delete(oldestKey);
    }
  }
  layoutCache.set(key, value);
  return value;
}

export interface DynamicLayoutOptions {
  hasProgressivePreview?: boolean;
  uniformCapPx?: number;
}

/**
 * Computes optimal font size so lyrics are as large and readable as possible
 * inside the safe area without breaking words or overflowing the viewport.
 */
export function computeDynamicLayout(
  rawText: string,
  typography: TypographyConfig,
  viewportWidth = 1920,
  viewportHeight = 1080,
  options?: DynamicLayoutOptions
): DynamicLayoutResult {
  const epoch = getFontsEpoch();
  const textEffect = typography.textEffect || 'none';
  const motionStyle = typography.motionLyricStyle || 'standard';
  const hasProgPreview = Boolean(options?.hasProgressivePreview);
  const uniformCapPx = options?.uniformCapPx && options.uniformCapPx > 0 ? Math.round(options.uniformCapPx) : 0;
  const cacheKey = `${epoch}|${viewportWidth}x${viewportHeight}|${typography.fontFamily}|${typography.fontWeight}|${typography.maxFontSize}|${typography.minFontSize}|${typography.manualFontSize ?? ''}|${Boolean(typography.lockFontSize)}|${Boolean(typography.autoFitFullScreen)}|${typography.safeAreaPaddingPct}|${typography.displayMode}|${typography.longTextPolicy}|${Boolean(typography.uppercaseLyrics)}|${textEffect}|${motionStyle}|${typography.letterSpacingEm ?? 0}|${hasProgPreview}|${uniformCapPx}|${rawText}`;
  const cached = layoutCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const safeFactor = Math.max(0.45, 1 - (typography.safeAreaPaddingPct * 2) / 100);
  const maxWidth = viewportWidth * safeFactor;
  const maxHeight = viewportHeight * safeFactor;

  const normalizedText = typography.uppercaseLyrics ? rawText.toUpperCase() : rawText;
  const inputLines = normalizedText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (inputLines.length === 0) {
    return {
      fontSize: typography.maxFontSize,
      lines: [''],
      overflowsMinFont: false,
      suggestSplit: false,
    };
  }

  const hPadReserve =
    textEffect === 'square_frame' || textEffect === 'glass_pill' || textEffect === 'architectural_block'
      ? 104
      : textEffect === 'accent_left_bar' || textEffect === 'editorial_badge'
      ? 88
      : typography.textBackgroundOpacity > 0 && textEffect !== 'strip_bars'
      ? 68
      : 0;
  const vPadReserve =
    textEffect === 'square_frame' || textEffect === 'glass_pill' || textEffect === 'architectural_block'
      ? 72
      : textEffect === 'double_rule' || textEffect === 'cinematic_tracking' || textEffect === 'editorial_badge'
      ? 76
      : textEffect === 'accent_left_bar' || textEffect === 'lower_band_rule'
      ? 42
      : 0;

  const stripWidthFactor = textEffect === 'strip_bars' ? 0.84 : 1;
  const safeWidthLimit = Math.max(240, maxWidth * 0.94 * stripWidthFactor - hPadReserve);
  const progHeightFactor = hasProgPreview ? 0.66 : 1;
  const safeHeightLimit = Math.max(160, (maxHeight * 0.94 - vPadReserve) * progHeightFactor);

  const effectiveLetterSpacing =
    textEffect === 'cinematic_tracking'
      ? Math.max(typography.letterSpacingEm || 0.14, 0.12)
      : typography.letterSpacingEm || 0;

  const hasHeroScale =
    textEffect === 'editorial_serif' ||
    textEffect === 'serif_sans_contrast' ||
    (motionStyle !== 'standard' &&
      motionStyle !== 'cinematic_glow' &&
      typography.displayMode !== 'progressive' &&
      typography.displayMode !== 'two_words_progressive');
  const heroScale =
    textEffect === 'editorial_serif' || textEffect === 'serif_sans_contrast'
      ? 1.22
      : hasHeroScale
      ? 1.2
      : textEffect === 'mixed_serif_italic'
      ? 1.06
      : 1;

  const measureEffectiveWidth = (ln: string, size: number, applyHeroScale = true): number => {
    const measuredSize = applyHeroScale ? size * heroScale : size;
    const base = measureLineWidthPx(ln, measuredSize, typography.fontFamily, typography.fontWeight);
    const tracking = Math.max(0, ln.length - 1) * measuredSize * Math.max(0, effectiveLetterSpacing);
    return base + tracking;
  };

  const fits = (lines: string[], size: number): boolean => {
    const lineGapPx = textEffect === 'strip_bars' ? 28 : 8;
    const lineHeight = size * (hasHeroScale ? 1.24 : 1.26) + lineGapPx;
    if (lines.length * lineHeight > safeHeightLimit) return false;
    for (let idx = 0; idx < lines.length; idx++) {
      const ln = lines[idx];
      const applyHero =
        heroScale > 1 &&
        (lines.length === 1 || idx === lines.length - 1 || motionStyle !== 'standard');
      if (measureEffectiveWidth(ln, size, applyHero) > safeWidthLimit) {
        return false;
      }
    }
    return true;
  };

  const wrapInputLinesToWidth = (lines: string[], targetPx: number): string[] => {
    const result: string[] = [];
    for (let idx = 0; idx < lines.length; idx++) {
      const ln = lines[idx];
      const applyHero = heroScale > 1;
      if (measureEffectiveWidth(ln, targetPx, applyHero) <= safeWidthLimit) {
        result.push(ln);
        continue;
      }
      const words = ln.split(/\s+/).filter(Boolean);
      if (words.length <= 1) {
        result.push(ln);
        continue;
      }
      const twoBalanced = splitBalancedTwoLines(ln);
      if (twoBalanced.every((part) => measureEffectiveWidth(part, targetPx, applyHero) <= safeWidthLimit)) {
        result.push(...twoBalanced);
        continue;
      }
      const approxCharW = Math.max(0.54, 0.58 + Math.max(0, effectiveLetterSpacing)) * (targetPx * heroScale);
      let estChars = Math.max(8, Math.floor(safeWidthLimit / approxCharW));
      let chunks = splitLineAtWordBoundary(ln, estChars);
      while (
        estChars > 6 &&
        chunks.some((part) => measureEffectiveWidth(part, targetPx, applyHero) > safeWidthLimit)
      ) {
        estChars -= 2;
        chunks = splitLineAtWordBoundary(ln, estChars);
      }
      result.push(...chunks);
    }
    return result;
  };

  if (typography.autoFitFullScreen) {
    const ceiling = uniformCapPx > 0 ? Math.min(200, uniformCapPx) : 200;
    const floorMin = Math.max(24, Math.min(typography.minFontSize, ceiling));
    let low = floorMin;
    let high = ceiling;
    let bestSize = -1;
    let bestLines = inputLines;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const wrapped = wrapInputLinesToWidth(inputLines, mid);
      if (fits(wrapped, mid)) {
        bestSize = mid;
        bestLines = wrapped;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    if (bestSize !== -1) {
      return storeLayoutCache(cacheKey, {
        fontSize: bestSize,
        lines: bestLines,
        overflowsMinFont: false,
        suggestSplit: false,
      });
    }

    const fallbackWrapped = wrapInputLinesToWidth(inputLines, floorMin);
    return storeLayoutCache(cacheKey, {
      fontSize: floorMin,
      lines: fallbackWrapped,
      overflowsMinFont: !fits(fallbackWrapped, floorMin),
      suggestSplit: false,
    });
  }

  const isLockedSize = Boolean(
    typography.lockFontSize || (typography.manualFontSize && typography.manualFontSize > 0)
  );
  const rawLockedTarget =
    typography.manualFontSize && typography.manualFontSize > 0
      ? typography.manualFontSize
      : typography.maxFontSize;
  const lockedTargetSize =
    uniformCapPx > 0 ? Math.min(rawLockedTarget, uniformCapPx) : rawLockedTarget;

  if (isLockedSize && lockedTargetSize > 0) {
    const wrappedAtTarget = wrapInputLinesToWidth(inputLines, lockedTargetSize);
    if (fits(wrappedAtTarget, lockedTargetSize)) {
      return storeLayoutCache(cacheKey, {
        fontSize: lockedTargetSize,
        lines: wrappedAtTarget,
        overflowsMinFont: false,
        suggestSplit: false,
      });
    }

    // Re-wrap at each candidate font size instead of locking narrow multi-line wrapping from a huge size!
    const hardFloor = Math.max(24, Math.min(typography.minFontSize, lockedTargetSize));
    let low = hardFloor;
    let high = lockedTargetSize;
    let bestSize = -1;
    let bestLines = wrappedAtTarget;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const candidateLines = wrapInputLinesToWidth(inputLines, mid);
      if (fits(candidateLines, mid)) {
        bestSize = mid;
        bestLines = candidateLines;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    const resolvedSize = bestSize !== -1 ? bestSize : hardFloor;
    const resolvedLines = bestSize !== -1 ? bestLines : wrapInputLinesToWidth(inputLines, hardFloor);
    return storeLayoutCache(cacheKey, {
      fontSize: resolvedSize,
      lines: resolvedLines,
      overflowsMinFont: !fits(resolvedLines, resolvedSize),
      suggestSplit: false,
    });
  }

  const effectiveMaxFont =
    uniformCapPx > 0 ? Math.min(typography.maxFontSize, uniformCapPx) : typography.maxFontSize;

  const findMaxFittingSize = (lines: string[]): number => {
    let low = Math.min(typography.minFontSize, effectiveMaxFont);
    let high = effectiveMaxFont;
    let best = -1;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      if (fits(lines, mid)) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    return best;
  };

  // EasyWorship-style single_line & scripture projection:
  // Long verses (>72 chars) wrap into balanced 36-42 char lines so they render at large 68-86px HDMI fonts.
  // Medium sentences split cleanly into 2 balanced lines whenever 2 lines allow a larger font.
  if (inputLines.length === 1 && inputLines[0].length > 72) {
    const multiWrapped = splitLineAtWordBoundary(inputLines[0], 40);
    const multiSize = findMaxFittingSize(multiWrapped);
    if (multiSize !== -1) {
      return storeLayoutCache(cacheKey, {
        fontSize: multiSize,
        lines: multiWrapped,
        overflowsMinFont: false,
        suggestSplit: false,
      });
    }
  }

  if (
    (typography.displayMode === 'single_line' || typography.displayMode === 'progressive') &&
    inputLines.length === 1
  ) {
    const single = inputLines[0];
    const singleSize = findMaxFittingSize([single]);
    const wordsCount = single.split(/\s+/).filter(Boolean).length;
    if (wordsCount >= 3 && (singleSize === -1 || singleSize < effectiveMaxFont * 0.92)) {
      const balanced = splitBalancedTwoLines(single);
      const balancedSize = findMaxFittingSize(balanced);
      if (balancedSize > Math.max(singleSize, 0) + 6) {
        return storeLayoutCache(cacheKey, {
          fontSize: balancedSize,
          lines: balanced,
          overflowsMinFont: false,
          suggestSplit: false,
        });
      }
    }
  }

  const bestSize = findMaxFittingSize(inputLines);
  if (bestSize !== -1) {
    return storeLayoutCache(cacheKey, {
      fontSize: bestSize,
      lines: inputLines,
      overflowsMinFont: false,
      suggestSplit: false,
    });
  }

  // Text doesn't fit on one line at minFontSize
  if (typography.displayMode === 'single_line' && typography.longTextPolicy === 'wrap_two_lines') {
    const wrapped = inputLines.flatMap((ln) => splitBalancedTwoLines(ln));
    const wrappedSize = findMaxFittingSize(wrapped);
    if (wrappedSize !== -1) {
      return storeLayoutCache(cacheKey, {
        fontSize: wrappedSize,
        lines: wrapped,
        overflowsMinFont: false,
        suggestSplit: false,
      });
    }
  }

  // Fallback: wrap cleanly at word boundaries and suggest splitting to next slide
  const safeWrapped = inputLines.flatMap((ln) => splitLineAtWordBoundary(ln, 34));
  const fallbackSize = Math.max(typography.minFontSize, findMaxFittingSize(safeWrapped));
  return storeLayoutCache(cacheKey, {
    fontSize: fallbackSize === -1 ? typography.minFontSize : fallbackSize,
    lines: safeWrapped,
    overflowsMinFont: true,
    suggestSplit: true,
  });
}

function resolveSlideStanzaKey(slide: SlideContent | null | undefined): string {
  if (!slide) return '';
  if (slide.stanzaKey?.trim()) return slide.stanzaKey.trim();
  const label = (slide.label || '').trim();
  if (!label) return '';
  // Strip progressive numbering suffixes like "Bait 1 (1/4)" -> "Bait 1"
  const stripped = label.replace(/\s*\(\d+\s*\/\s*\d+\)\s*$/, '').trim();
  // Generic labels like "Slide 1", "Slide 2" should group together across the song
  if (/^slide\s+\d+$/i.test(stripped)) return '__generic_slides__';
  return stripped;
}

/**
 * Computes layout for the active slide while enforcing uniform font size across peer slides
 * (per bait/stanza or across the entire song) so font size never jumps unexpectedly when changing slides.
 */
export function computeSlideAwareLayout(
  activeSlideText: string,
  activeSlide: SlideContent | null | undefined,
  peerSlides: SlideContent[] | null | undefined,
  getPeerDisplayText: (slide: SlideContent) => string,
  typography: TypographyConfig,
  viewportWidth = 1920,
  viewportHeight = 1080,
  options?: DynamicLayoutOptions
): DynamicLayoutResult {
  const isLocked = Boolean(
    typography.lockFontSize || (typography.manualFontSize && typography.manualFontSize > 0)
  );
  const scope: 'stanza' | 'song' | 'slide' = typography.autoFitFullScreen
    ? typography.autoFitScope || 'stanza'
    : isLocked
    ? typography.autoFitScope === 'stanza'
      ? 'stanza'
      : 'song'
    : 'slide';

  if (scope === 'slide' || !peerSlides || peerSlides.length <= 1) {
    return computeDynamicLayout(activeSlideText, typography, viewportWidth, viewportHeight, options);
  }

  let groupSlides: SlideContent[] = peerSlides;
  if (scope === 'stanza' && activeSlide) {
    const targetKey = resolveSlideStanzaKey(activeSlide);
    if (targetKey) {
      const matching = peerSlides.filter((sl) => resolveSlideStanzaKey(sl) === targetKey);
      if (matching.length > 0) {
        groupSlides = matching;
      }
    }
  }

  let minGroupSize = Infinity;
  for (const peer of groupSlides) {
    const peerText = getPeerDisplayText(peer);
    if (!peerText.trim()) continue;
    const peerHasPreview = Boolean(
      options?.hasProgressivePreview &&
        (peer.nextLinePreview || peerSlides.indexOf(peer) < peerSlides.length - 1)
    );
    const peerLayout = computeDynamicLayout(peerText, typography, viewportWidth, viewportHeight, {
      hasProgressivePreview: peerHasPreview,
    });
    if (peerLayout.fontSize < minGroupSize) {
      minGroupSize = peerLayout.fontSize;
    }
  }

  if (!Number.isFinite(minGroupSize) || minGroupSize <= 0) {
    return computeDynamicLayout(activeSlideText, typography, viewportWidth, viewportHeight, options);
  }

  return computeDynamicLayout(activeSlideText, typography, viewportWidth, viewportHeight, {
    ...options,
    uniformCapPx: minGroupSize,
  });
}

function wrapBibleTextToPixelWidth(
  rawText: string,
  fontSize: number,
  fontFamily: string,
  fontWeight: number,
  safeWidthLimit: number
): string[] {
  const paragraphs = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((p) => p.trim())
    .filter(Boolean);
  if (paragraphs.length === 0) return [''];

  const wrapped: string[] = [];
  for (const para of paragraphs) {
    if (measureLineWidthPx(para, fontSize, fontFamily, fontWeight) <= safeWidthLimit) {
      wrapped.push(para);
      continue;
    }
    const words = para.split(/\s+/).filter(Boolean);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (measureLineWidthPx(candidate, fontSize, fontFamily, fontWeight) <= safeWidthLimit) {
        current = candidate;
      } else {
        if (current) {
          wrapped.push(current);
          current = word;
        } else {
          // Single ultra-long token fallback
          wrapped.push(word);
          current = '';
        }
      }
    }
    if (current) wrapped.push(current);
  }
  return wrapped.length > 0 ? wrapped : [''];
}

function computeSingleBibleVerseFit(
  rawText: string,
  hasReference: boolean,
  bibleTyp: BibleTypographyConfig,
  viewportWidth: number,
  viewportHeight: number,
  maxCapOverride?: number
): DynamicLayoutResult {
  const padPct = Math.max(2, Math.min(14, bibleTyp.safeAreaPaddingPct ?? 5));
  const safeFactor = Math.max(0.5, 1 - (padPct * 2) / 100);
  const bgHPad = (bibleTyp.textBackgroundOpacity ?? 0) > 0 ? 88 : 0;
  const bgVPad = (bibleTyp.textBackgroundOpacity ?? 0) > 0 ? 60 : 0;
  const refFont = bibleTyp.referenceFontSize ?? 46;
  const refReserve = hasReference ? Math.round(refFont * 1.45 + 36) : 0;

  const safeWidthLimit = Math.max(420, viewportWidth * safeFactor - bgHPad);
  const safeHeightLimit = Math.max(220, viewportHeight * safeFactor - bgVPad - refReserve);
  const lineHFactor = Math.max(1.08, Math.min(1.85, bibleTyp.lineHeight || 1.3));
  const family = bibleTyp.fontFamily || 'Plus Jakarta Sans';
  const weight = bibleTyp.fontWeight || 700;

  const normalized = bibleTyp.uppercase ? rawText.toUpperCase() : rawText;

  const fits = (lines: string[], size: number): boolean => {
    const totalH = lines.length * size * lineHFactor;
    if (totalH > safeHeightLimit) return false;
    for (const ln of lines) {
      if (measureLineWidthPx(ln, size, family, weight) > safeWidthLimit) {
        return false;
      }
    }
    return true;
  };

  const isAutofit =
    bibleTyp.sizingMode === 'autofit' || Boolean(bibleTyp.autoFitFullScreen);
  const desiredBase =
    bibleTyp.manualFontSize && bibleTyp.manualFontSize > 0
      ? bibleTyp.manualFontSize
      : bibleTyp.fontSize || 96;

  let ceiling = isAutofit
    ? Math.min(200, Math.max(176, desiredBase))
    : Math.min(200, Math.max(36, desiredBase));
  if (maxCapOverride && maxCapOverride > 0) {
    ceiling = Math.min(ceiling, Math.round(maxCapOverride));
  }

  const floorMin = Math.max(24, Math.min(bibleTyp.minFontSize ?? 44, ceiling));

  const atCeiling = wrapBibleTextToPixelWidth(normalized, ceiling, family, weight, safeWidthLimit);
  if (fits(atCeiling, ceiling)) {
    return {
      fontSize: ceiling,
      lines: atCeiling,
      overflowsMinFont: false,
      suggestSplit: false,
    };
  }

  let low = floorMin;
  let high = ceiling - 1;
  let bestSize = -1;
  let bestLines = atCeiling;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const wrapped = wrapBibleTextToPixelWidth(normalized, mid, family, weight, safeWidthLimit);
    if (fits(wrapped, mid)) {
      bestSize = mid;
      bestLines = wrapped;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  if (bestSize !== -1) {
    return {
      fontSize: bestSize,
      lines: bestLines,
      overflowsMinFont: false,
      suggestSplit: false,
    };
  }

  const fallbackLines = wrapBibleTextToPixelWidth(normalized, floorMin, family, weight, safeWidthLimit);
  return {
    fontSize: floorMin,
    lines: fallbackLines,
    overflowsMinFont: !fits(fallbackLines, floorMin),
    suggestSplit: false,
  };
}

/**
 * Full-width, fullscreen-capable, and passage-consistent Bible verse layout calculator.
 * Uses true pixel width measurement across the 1920x1080 safe frame instead of narrow
 * 40-char wrapping, and unifies font size across peer verses when lockFontSize is enabled.
 */
export function computeBibleSlideLayout(
  activeSlide: SlideContent | null | undefined,
  peerSlides: SlideContent[] | null | undefined,
  bibleTyp: BibleTypographyConfig,
  viewportWidth = 1920,
  viewportHeight = 1080
): DynamicLayoutResult {
  if (!activeSlide) {
    return {
      fontSize: bibleTyp.fontSize || 96,
      lines: [''],
      overflowsMinFont: false,
      suggestSplit: false,
    };
  }

  const lockUniform =
    bibleTyp.lockFontSize !== undefined
      ? Boolean(bibleTyp.lockFontSize)
      : bibleTyp.sizingMode === 'uniform';

  const scripturePeers = (peerSlides || []).filter(
    (s) => s && (s.sectionType === 'scripture' || Boolean(s.reference)) && Boolean(s.text?.trim())
  );

  if (lockUniform && scripturePeers.length > 1) {
    let minPassageFont = Infinity;
    for (const peer of scripturePeers) {
      const peerFit = computeSingleBibleVerseFit(
        peer.text || '',
        Boolean(peer.reference),
        bibleTyp,
        viewportWidth,
        viewportHeight
      );
      if (peerFit.fontSize < minPassageFont) {
        minPassageFont = peerFit.fontSize;
      }
    }
    if (Number.isFinite(minPassageFont) && minPassageFont > 0) {
      return computeSingleBibleVerseFit(
        activeSlide.text || '',
        Boolean(activeSlide.reference),
        bibleTyp,
        viewportWidth,
        viewportHeight,
        minPassageFont
      );
    }
  }

  return computeSingleBibleVerseFit(
    activeSlide.text || '',
    Boolean(activeSlide.reference),
    bibleTyp,
    viewportWidth,
    viewportHeight
  );
}
