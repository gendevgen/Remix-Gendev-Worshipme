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
  textScalingMode: 'consistent',
  lineHeight: 1.15,
  lineSpacingPx: 0,
  maxLines: 4,
  maxWidthPct: 92,
  autoFitScope: 'stanza',
  textColor: '#FFFFFF',
  textAlign: 'center',
  verticalAlign: 'middle',
  textShadow: true,
  textOutline: true,
  outlineColor: '#000000',
  textGlow: false,
  textGlowColor: '#A78BFA',
  textGlowIntensity: 0,
  textOpacity: 1,
  textTransform: 'uppercase',
  textBackgroundOpacity: 0,
  backgroundOverlayOpacity: 0.35,
  safeAreaPaddingPct: 6,
  displayMode: 'single_line',
  progressiveStyle: 'top_to_bottom',
  longTextPolicy: 'shrink_then_split',
  uppercaseLyrics: true,
  textEffect: 'none',
  transition: 'fade',
  transitionDurationMs: 240,
  textExitAnimation: 'fade_out',
  textAnimationDelayMs: 0,
  textAnimationEasing: 'ease_out',
  textAnimationStaggerMs: 55,
  textAnimationDistancePx: 36,
  textAnimationBlurPx: 8,
  textAnimationScale: 0.92,
  textAnimationIntensity: 1,
  offsetX: 0,
  offsetY: 0,
  performanceMode: 'auto',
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
 * zero Chorus/Bait/Verse/Reff/Bridge markers, zero chords).
 * Set options.deduplicate = false to preserve repeated lyrics/stanzas.
 */
export function formatLyricsPerLineClean(
  rawLyrics: string,
  options?: { deduplicate?: boolean }
): {
  cleanedLyrics: string;
  lines: string[];
  removedDuplicates: number;
} {
  const shouldDedup = options?.deduplicate ?? true;
  const dedup = shouldDedup ? deduplicateSongLyrics(rawLyrics) : null;
  const source = dedup ? dedup.cleanedLyrics || rawLyrics : rawLyrics;
  const rawLines = source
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
    removedDuplicates: dedup ? dedup.removedSections + dedup.removedLines : 0,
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

/**
 * Single centralized font-stack resolver shared by Canvas text measurement
 * and DOM rendering across Preview, Theme Designer, and Live Output.
 */
export function resolveFontStack(fontFamily?: string): string {
  const f = (fontFamily || 'Plus Jakarta Sans').trim();
  const low = f.toLowerCase();
  if (/fraunces|lora|bitter|cormorant|playfair|merriweather|cinzel|georgia/.test(low)) {
    return `"${f}", "Georgia", "Palatino Linotype", "Book Antiqua", serif`;
  }
  if (/big shoulders|anton|bebas|archivo black|oswald|barlow/.test(low)) {
    return `"${f}", "Impact", "Arial Narrow", "Arial Black", sans-serif`;
  }
  if (/jetbrains|mono|code|consolas/.test(low)) {
    return `"${f}", "Cascadia Code", "Consolas", "Courier New", monospace`;
  }
  if (/righteous|syne|bricolage|space grotesk|permanent marker/.test(low)) {
    return `"${f}", "Trebuchet MS", "Segoe UI", sans-serif`;
  }
  if (/dancing script/.test(low)) {
    return `"${f}", "Brush Script MT", "Georgia", cursive`;
  }
  return `"${f}", "Plus Jakarta Sans", "Inter", system-ui, -apple-system, "Segoe UI", sans-serif`;
}

export interface DesignResolution {
  width: number;
  height: number;
  aspectRatio: number;
}

/**
 * Resolves a Live Output resolution string (e.g. "1920x1080", "1280x720", "1024x768", "4:3")
 * into a single canonical coordinate system shared identically by Preview and Live Output.
 * Normalized to 1080px reference height so typography px values stay consistent across 16:9 HD/FHD
 * while genuinely adapting horizontal width for 4:3 / 16:10 projectors.
 */
export function resolveDesignResolution(resolution?: string | null): DesignResolution {
  const raw = (resolution || '1920x1080').trim().toLowerCase();
  if (raw === '4:3' || raw === '1024x768' || raw === '1440x1080' || raw === '800x600') {
    return { width: 1440, height: 1080, aspectRatio: 4 / 3 };
  }
  if (raw === '16:9' || raw === '1920x1080' || raw === '1600x900' || raw === '1280x720' || raw === '3840x2160') {
    return { width: 1920, height: 1080, aspectRatio: 16 / 9 };
  }
  if (raw === '1366x768') {
    const aspect = 1366 / 768;
    return { width: Math.round(1080 * aspect), height: 1080, aspectRatio: aspect };
  }
  const match = raw.match(/(\d{3,4})\s*[x×]\s*(\d{3,4})/);
  if (match) {
    const w = Math.max(640, Number(match[1]));
    const h = Math.max(480, Number(match[2]));
    const aspect = w / h;
    // Normalize height to 1080 so base font sizes stay consistent across 1280x720, 1600x900 & 1920x1080
    const normalizedWidth = Math.round(1080 * aspect);
    return {
      width: Math.max(1200, Math.min(2560, normalizedWidth)),
      height: 1080,
      aspectRatio: aspect,
    };
  }
  return { width: 1920, height: 1080, aspectRatio: 16 / 9 };
}

export function applyTextTransform(raw: string, typography: Pick<TypographyConfig, 'textTransform' | 'uppercaseLyrics'>): string {
  const mode = typography.textTransform;
  if (mode === 'uppercase') return raw.toUpperCase();
  if (mode === 'lowercase') return raw.toLowerCase();
  if (mode === 'capitalize') {
    return raw.replace(/\b([a-zA-ZÀ-ÿ])/g, (m) => m.toUpperCase());
  }
  if (mode === 'none') return raw;
  return typography.uppercaseLyrics ? raw.toUpperCase() : raw;
}

let measureCanvas: HTMLCanvasElement | null = null;
let measureCtx: CanvasRenderingContext2D | null = null;
let fontsEpoch = 0;
let fontsHooked = false;
const loadedFontKeys = new Set<string>();
const pendingFontLoads = new Map<string, Promise<boolean>>();
const fontMetricsListeners = new Set<() => void>();
const layoutCache = new Map<string, DynamicLayoutResult>();
const MAX_LAYOUT_CACHE = 400;

function bumpFontsEpoch(): void {
  fontsEpoch += 1;
  layoutCache.clear();
  fontMetricsListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore subscriber error
    }
  });
}

export function subscribeFontMetricsChange(listener: () => void): () => void {
  fontMetricsListeners.add(listener);
  return () => {
    fontMetricsListeners.delete(listener);
  };
}

/**
 * Verifies & preloads the requested font face via the FontFaceSet API before measurement,
 * preventing fallback-font width miscalculations and post-load layout shifts.
 */
export function ensureFontLoaded(
  fontFamily?: string,
  fontWeight = 700,
  targetDoc?: Document | null
): Promise<boolean> {
  const family = (fontFamily || 'Plus Jakarta Sans').trim();
  const doc = targetDoc ?? (typeof document !== 'undefined' ? document : null);
  if (!doc || !('fonts' in doc) || !doc.fonts) {
    return Promise.resolve(true);
  }
  const normalizedWeight = Math.min(900, Math.max(400, Math.round(fontWeight / 100) * 100));
  const isMainDoc = typeof document !== 'undefined' && doc === document;
  const key = `${isMainDoc ? 'main' : 'ext'}|${family.toLowerCase()}|${normalizedWeight}`;
  if (loadedFontKeys.has(key)) {
    return Promise.resolve(true);
  }
  const spec = `${normalizedWeight} 64px "${family}"`;
  try {
    if (doc.fonts.check(spec)) {
      loadedFontKeys.add(key);
      return Promise.resolve(true);
    }
  } catch {
    // ignore invalid font syntax
  }

  const existing = pendingFontLoads.get(key);
  if (existing) return existing;

  const loadPromise = Promise.race<boolean>([
    doc.fonts
      .load(spec, 'BESAR KASIH SETIA TUHAN 0123456789')
      .then((faces) => {
        loadedFontKeys.add(key);
        if (faces && faces.length > 0) {
          bumpFontsEpoch();
        }
        return true;
      })
      .catch(() => false),
    new Promise<boolean>((resolve) => {
      setTimeout(() => resolve(false), 1800);
    }),
  ]).finally(() => {
    pendingFontLoads.delete(key);
  });

  pendingFontLoads.set(key, loadPromise);
  return loadPromise;
}

function getFontsEpoch(): number {
  if (!fontsHooked && typeof document !== 'undefined' && 'fonts' in document) {
    fontsHooked = true;
    void document.fonts.ready.then(() => {
      bumpFontsEpoch();
    });
  }
  return fontsEpoch;
}

function getFallbackFontWidthFactor(fontFamily: string, isMostlyUpper: boolean): number {
  const low = (fontFamily || '').toLowerCase();
  // Narrow / condensed display fonts
  if (/bebas|big shoulders|barlow condensed|oswald|anton/.test(low)) {
    return isMostlyUpper ? 0.44 : 0.4;
  }
  // Wide geometric / display fonts
  if (/syne|archivo black|permanent marker|righteous|montserrat/.test(low)) {
    return isMostlyUpper ? 0.68 : 0.6;
  }
  // Serif editorial fonts
  if (/cinzel|playfair|fraunces|merriweather|lora|cormorant|bitter|georgia/.test(low)) {
    return isMostlyUpper ? 0.64 : 0.54;
  }
  // Monospace
  if (/jetbrains|mono|code/.test(low)) {
    return 0.62;
  }
  // Clean modern sans-serif (Plus Jakarta Sans, Poppins, Inter, Manrope, DM Sans)
  return isMostlyUpper ? 0.62 : 0.55;
}

function measureTextMetricsPx(
  text: string,
  fontSize: number,
  fontFamily: string,
  fontWeight: number
): { width: number; metricHeightRatio: number } {
  if (typeof document !== 'undefined') {
    if (!measureCtx) {
      if (!measureCanvas) {
        measureCanvas = document.createElement('canvas');
      }
      measureCtx = measureCanvas.getContext('2d');
    }
    if (measureCtx) {
      const stack = resolveFontStack(fontFamily);
      measureCtx.font = `${fontWeight} ${fontSize}px ${stack}`;
      const metrics = measureCtx.measureText(text);
      const ascent = metrics.fontBoundingBoxAscent ?? metrics.actualBoundingBoxAscent ?? 0;
      const descent = metrics.fontBoundingBoxDescent ?? metrics.actualBoundingBoxDescent ?? 0;
      const measuredBoxHeight = ascent + descent;
      const metricHeightRatio =
        measuredBoxHeight > 0 && fontSize > 0
          ? Math.max(1.0, Math.min(1.45, measuredBoxHeight / fontSize))
          : 1.08;
      return { width: metrics.width, metricHeightRatio };
    }
  }
  // Deterministic font-aware fallback for Node/test environments
  const isMostlyUpper = text === text.toUpperCase() && text !== text.toLowerCase();
  const factor = getFallbackFontWidthFactor(fontFamily, isMostlyUpper);
  return {
    width: text.length * fontSize * factor,
    metricHeightRatio: 1.08,
  };
}

function measureLineWidthPx(text: string, fontSize: number, fontFamily: string, fontWeight: number): number {
  return measureTextMetricsPx(text, fontSize, fontFamily, fontWeight).width;
}

export interface DynamicLayoutResult {
  fontSize: number;
  lines: string[];
  overflowsMinFont: boolean;
  suggestSplit: boolean;
}

export interface TwoLineGroupLayoutResult {
  fontSize: number;
  line1Lines: string[];
  line2Lines: string[];
  lineHeightMultiplier: number;
  line1SlotHeightPx: number;
  line2SlotHeightPx: number;
  overflowsMinFont: boolean;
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
  alertVisible?: boolean;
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
  const scalingMode: 'consistent' | 'fill' | 'shrink' | 'fixed' =
    typography.textScalingMode === 'consistent' ||
    typography.textScalingMode === 'fill' ||
    typography.textScalingMode === 'shrink' ||
    typography.textScalingMode === 'fixed'
      ? typography.textScalingMode
      : typography.autoFitFullScreen
      ? 'fill'
      : 'consistent';
  const effectiveAutoFitMode =
    typography.autoFitMode ||
    (scalingMode === 'fill' || typography.autoFitFullScreen
      ? 'fit_screen'
      : scalingMode === 'fixed'
      ? 'manual'
      : 'fit_stanza');
  const strictLock = typography.autoFitMode === 'fixed';
  const lineHeightMult =
    typeof typography.lineHeight === 'number' && Number.isFinite(typography.lineHeight)
      ? Math.min(1.85, Math.max(0.88, typography.lineHeight))
      : 1.15;
  const extraLineSpacingPx =
    typeof typography.lineSpacingPx === 'number' && Number.isFinite(typography.lineSpacingPx)
      ? Math.min(80, Math.max(-12, Math.round(typography.lineSpacingPx)))
      : 0;
  const maxWidthPct =
    typeof typography.maxWidthPct === 'number' && Number.isFinite(typography.maxWidthPct)
      ? Math.min(100, Math.max(50, typography.maxWidthPct))
      : 100;
  const transformKey = typography.textTransform || (typography.uppercaseLyrics ? 'uppercase' : 'none');

  const alertVisible = Boolean(options?.alertVisible);
  const cacheKey = `${epoch}|${viewportWidth}x${viewportHeight}|${typography.fontFamily}|${typography.fontWeight}|${typography.maxFontSize}|${typography.minFontSize}|${typography.manualFontSize ?? ''}|${Boolean(typography.lockFontSize)}|${strictLock}|${effectiveAutoFitMode}|${Boolean(typography.autoFitFullScreen)}|${scalingMode}|${lineHeightMult}|${extraLineSpacingPx}|${maxWidthPct}|${typography.safeAreaPaddingPct}|${typography.displayMode}|${typography.longTextPolicy}|${transformKey}|${textEffect}|${motionStyle}|${typography.letterSpacingEm ?? 0}|${hasProgPreview}|${uniformCapPx}|${alertVisible}|${rawText}`;
  const cached = layoutCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const safePadPct = Math.min(24, Math.max(1, Number(typography.safeAreaPaddingPct ?? 4)));
  const safeBottomPct = alertVisible ? Math.max(safePadPct, 15) : safePadPct;
  const safeFactorW = Math.max(0.5, 1 - (safePadPct * 2) / 100);
  const safeFactorH = Math.max(0.45, 1 - (safePadPct + safeBottomPct) / 100);
  const maxWidth = viewportWidth * safeFactorW * (maxWidthPct / 100);
  const maxHeight = viewportHeight * safeFactorH;

  const normalizedText = applyTextTransform(rawText, typography);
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

  const isFramedBoxEffect =
    textEffect === 'square_frame' ||
    textEffect === 'glass_pill' ||
    textEffect === 'architectural_block' ||
    textEffect === 'editorial_badge' ||
    textEffect === 'kinetic_corner_brackets';

  const hPadReserve = isFramedBoxEffect
    ? 112
    : textEffect === 'accent_left_bar'
    ? 86
    : textEffect === 'strip_bars'
    ? 88
    : typography.textBackgroundOpacity > 0
    ? 72
    : 0;

  const vPadReserve =
    textEffect === 'editorial_badge'
      ? 136
      : textEffect === 'square_frame' ||
        textEffect === 'glass_pill' ||
        textEffect === 'architectural_block' ||
        textEffect === 'kinetic_corner_brackets'
      ? 78
      : textEffect === 'double_rule' || textEffect === 'cathedral_crest_divider'
      ? 96
      : textEffect === 'cinematic_tracking' ||
        textEffect === 'lower_band_rule' ||
        textEffect === 'brush_swoosh_underline'
      ? 68
      : textEffect === 'accent_left_bar'
      ? 42
      : typography.textBackgroundOpacity > 0 && textEffect !== 'strip_bars'
      ? 48
      : 0;

  const stripWidthFactor = textEffect === 'strip_bars' ? 0.88 : 1;
  // Use 98% of the user's safe area box inside exact frame/padding reserves
  const safeWidthLimit = Math.max(220, maxWidth * 0.98 * stripWidthFactor - hPadReserve);
  const progHeightFactor = hasProgPreview ? 0.68 : 1;
  const safeHeightLimit = Math.max(150, (maxHeight * 0.97 - vPadReserve) * progHeightFactor);

  const effectiveLetterSpacing =
    textEffect === 'cinematic_tracking'
      ? Math.max(typography.letterSpacingEm || 0.14, 0.12)
      : typography.letterSpacingEm || 0;

  const resolveKineticRoleScale = (idx: number, total: number): number => {
    const useKineticRoles =
      motionStyle !== 'standard' &&
      motionStyle !== 'cinematic_glow' &&
      typography.displayMode !== 'progressive' &&
      typography.displayMode !== 'two_words_progressive' &&
      total >= 2;

    if (useKineticRoles) {
      let role: 'lead' | 'hero' | 'tail' | 'normal' = 'normal';
      if (motionStyle === 'poster_hero_stack') {
        const heroIdx = total === 2 ? 1 : Math.floor(total / 2);
        role = idx === heroIdx ? 'hero' : idx < heroIdx ? 'lead' : 'tail';
      } else if (motionStyle === 'magazine_spread') {
        role = idx === 0 ? 'lead' : 'hero';
      } else if (motionStyle === 'concert_billboard') {
        role = idx === 0 ? 'hero' : 'tail';
      } else if (motionStyle === 'kinetic_hero' || motionStyle === 'spotlight_emphasis') {
        role = idx === total - 1 ? 'hero' : 'lead';
      } else if (motionStyle === 'editorial_stack' || motionStyle === 'split_cadence') {
        role = idx % 2 === 1 ? 'hero' : 'lead';
      } else if (motionStyle === 'stanza_contrast' || motionStyle === 'asymmetric_poster') {
        role = idx === 0 ? 'hero' : 'tail';
      } else if (motionStyle === 'monolith_column') {
        role = idx === 0 ? 'hero' : idx === total - 1 ? 'tail' : 'normal';
      }

      if (role !== 'normal') {
        if (motionStyle === 'poster_hero_stack') return role === 'hero' ? 1.28 : role === 'lead' ? 0.88 : 0.92;
        if (motionStyle === 'magazine_spread') return role === 'hero' ? 1.26 : 0.56;
        if (motionStyle === 'concert_billboard') return role === 'hero' ? 1.3 : 0.84;
        if (motionStyle === 'asymmetric_poster') return role === 'hero' ? 1.24 : role === 'lead' ? 0.58 : 0.72;
        if (motionStyle === 'split_cadence') return role === 'hero' ? 1.22 : 0.64;
        if (motionStyle === 'monolith_column') return role === 'hero' ? 1.18 : role === 'lead' ? 0.92 : 0.76;
        return role === 'hero' ? 1.22 : role === 'lead' ? 0.68 : 0.66;
      }
    }

    if (textEffect === 'brush_swoosh_underline' && total >= 2) {
      return idx === 0 ? 1.14 : 0.68;
    }
    if (textEffect === 'editorial_serif' || textEffect === 'serif_sans_contrast') {
      if (idx === total - 1 || total === 1) return total >= 2 ? 1.26 : 1.06;
      return 0.68;
    }
    if (textEffect === 'mixed_serif_italic' && total >= 2 && idx === total - 1) {
      return 1.06;
    }
    return 1;
  };

  const maxCandidateHeroScale = Math.max(
    1,
    resolveKineticRoleScale(0, 2),
    resolveKineticRoleScale(1, 2),
    resolveKineticRoleScale(0, 1)
  );

  const measureEffectiveWidth = (ln: string, size: number, lineScale = 1): number => {
    const measuredSize = size * lineScale;
    const base = measureLineWidthPx(ln, measuredSize, typography.fontFamily, typography.fontWeight);
    const tracking = Math.max(0, ln.length - 1) * measuredSize * effectiveLetterSpacing;
    // Account slightly for italic/skew overhangs when brush_swoosh_underline or italic effects are enabled
    const overhang = textEffect === 'brush_swoosh_underline' ? measuredSize * 0.14 : 0;
    return Math.max(0, base + tracking + overhang);
  };

  const fitsWidth = (lines: string[], size: number): boolean => {
    for (let idx = 0; idx < lines.length; idx++) {
      const ln = lines[idx];
      const lineScale = resolveKineticRoleScale(idx, lines.length);
      if (measureEffectiveWidth(ln, size, lineScale) > safeWidthLimit) {
        return false;
      }
    }
    return true;
  };

  const fitsHeight = (lines: string[], size: number): boolean => {
    const lineGapPx = (textEffect === 'strip_bars' ? 20 : 8) + Math.max(0, extraLineSpacingPx);
    const sampleMetrics = measureTextMetricsPx(
      lines[0] || 'Ag',
      size,
      typography.fontFamily,
      typography.fontWeight
    );
    const effectiveHeightMult = Math.max(lineHeightMult, sampleMetrics.metricHeightRatio * 0.98);
    let totalHeight = 0;
    for (let idx = 0; idx < lines.length; idx++) {
      const lineScale = resolveKineticRoleScale(idx, lines.length);
      const lineFontPx = size * lineScale;
      const singleLineH = lineFontPx * effectiveHeightMult;
      const lineW = measureEffectiveWidth(lines[idx], size, lineScale);
      const wrappedRows = lineW > safeWidthLimit ? Math.max(1, Math.ceil(lineW / safeWidthLimit)) : 1;
      const extraStripPad = textEffect === 'strip_bars' ? 20 : 0;
      totalHeight += wrappedRows * singleLineH + extraStripPad + (idx > 0 ? lineGapPx : 0);
    }
    return totalHeight <= safeHeightLimit;
  };

  const fits = (lines: string[], size: number): boolean => {
    if (!fitsHeight(lines, size)) return false;
    return fitsWidth(lines, size);
  };

  const wrapInputLinesToWidth = (lines: string[], targetPx: number): string[] => {
    const result: string[] = [];
    for (let idx = 0; idx < lines.length; idx++) {
      const ln = lines[idx];
      const lineScale = Math.max(resolveKineticRoleScale(idx, lines.length), lines.length === 1 ? maxCandidateHeroScale : 1);
      if (measureEffectiveWidth(ln, targetPx, resolveKineticRoleScale(idx, lines.length)) <= safeWidthLimit) {
        result.push(ln);
        continue;
      }
      const words = ln.split(/\s+/).filter(Boolean);
      if (words.length <= 1) {
        result.push(ln);
        continue;
      }
      // Prioritize balanced 2-line wrapping before shrinking font size
      const twoBalanced = splitBalancedTwoLines(ln);
      if (twoBalanced.every((part) => measureEffectiveWidth(part, targetPx, lineScale) <= safeWidthLimit)) {
        result.push(...twoBalanced);
        continue;
      }
      // Greedy pixel-accurate word wrapping without ever splitting mid-word
      const wrappedChunks: string[] = [];
      let current = '';
      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (measureEffectiveWidth(candidate, targetPx, lineScale) <= safeWidthLimit) {
          current = candidate;
        } else if (current) {
          wrappedChunks.push(current);
          current = word;
        } else {
          wrappedChunks.push(word);
          current = '';
        }
      }
      if (current) wrappedChunks.push(current);
      result.push(...wrappedChunks);
    }
    return result;
  };

  const rawTarget = Math.min(
    300,
    Math.max(
      24,
      Math.round(
        typography.manualFontSize && typography.manualFontSize > 0
          ? typography.manualFontSize
          : typography.maxFontSize || 84
      )
    )
  );

  // STRICT LOCK / FIXED FONT SIZE MODE: NEVER silently shrink font size across slides/lines!
  if (effectiveAutoFitMode === 'fixed' || strictLock) {
    const wrappedLocked = wrapInputLinesToWidth(inputLines, rawTarget);
    const doesFit = fits(wrappedLocked, rawTarget);
    return storeLayoutCache(cacheKey, {
      fontSize: rawTarget,
      lines: wrappedLocked,
      overflowsMinFont: !doesFit,
      suggestSplit: !doesFit,
    });
  }

  // AUTO FIT WIDTH: fill horizontal safe width (never clipping height)
  if (effectiveAutoFitMode === 'fit_width') {
    const userMax = Math.min(300, Math.max(48, Number(typography.maxFontSize) || 260));
    const ceiling = uniformCapPx > 0 ? Math.min(userMax, uniformCapPx) : Math.min(300, Math.max(userMax, 240));
    const floorMin = Math.max(24, Math.min(typography.minFontSize || 40, ceiling));
    let low = floorMin;
    let high = ceiling;
    let bestSize = -1;
    let bestLines = inputLines;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      // Keep original lines un-split when fitting width if they fit, otherwise wrap cleanly
      const candidate = fitsWidth(inputLines, mid) ? inputLines : wrapInputLinesToWidth(inputLines, mid);
      if (fits(candidate, mid)) {
        bestSize = mid;
        bestLines = candidate;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    const finalSz = bestSize !== -1 ? bestSize : floorMin;
    const finalLn = bestSize !== -1 ? bestLines : wrapInputLinesToWidth(inputLines, floorMin);
    return storeLayoutCache(cacheKey, {
      fontSize: finalSz,
      lines: finalLn,
      overflowsMinFont: !fits(finalLn, finalSz),
      suggestSplit: false,
    });
  }

  // AUTO FIT HEIGHT: maximize vertical fill while keeping lines inside safe width
  if (effectiveAutoFitMode === 'fit_height') {
    const userMax = Math.min(300, Math.max(48, Number(typography.maxFontSize) || 260));
    const ceiling = uniformCapPx > 0 ? Math.min(userMax, uniformCapPx) : Math.min(300, Math.max(userMax, 260));
    const floorMin = Math.max(24, Math.min(typography.minFontSize || 40, ceiling));
    let low = floorMin;
    let high = ceiling;
    let bestSize = -1;
    let bestLines = inputLines;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const wrapped = wrapInputLinesToWidth(inputLines, mid);
      if (fitsHeight(wrapped, mid) && fitsWidth(wrapped, mid)) {
        bestSize = mid;
        bestLines = wrapped;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    const finalSz = bestSize !== -1 ? bestSize : floorMin;
    const finalLn = bestSize !== -1 ? bestLines : wrapInputLinesToWidth(inputLines, floorMin);
    return storeLayoutCache(cacheKey, {
      fontSize: finalSz,
      lines: finalLn,
      overflowsMinFont: !fits(finalLn, finalSz),
      suggestSplit: false,
    });
  }

  // MODE B: SMART ADAPTIVE / AUTO FIT SCREEN ("fill" / Penuh Layar — short lyrics large, long lyrics wrapped before gentle shrink)
  if (effectiveAutoFitMode === 'fit_screen' || scalingMode === 'fill' || typography.autoFitFullScreen) {
    const userMax = Math.min(300, Math.max(48, Number(typography.maxFontSize) || 260));
    const maxCap = Math.min(300, Math.max(userMax, 260));
    const ceiling = uniformCapPx > 0 ? Math.min(maxCap, uniformCapPx) : maxCap;
    const floorMin = Math.max(24, Math.min(typography.minFontSize || 44, ceiling));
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

  // MODE C: MANUAL SIZE ("manual" / un-locked "fixed" — exact user px with screen-boundary overflow guard)
  if (effectiveAutoFitMode === 'manual' || scalingMode === 'fixed') {
    const wrappedAtExact = wrapInputLinesToWidth(inputLines, rawTarget);
    if (fits(wrappedAtExact, rawTarget)) {
      return storeLayoutCache(cacheKey, {
        fontSize: rawTarget,
        lines: wrappedAtExact,
        overflowsMinFont: false,
        suggestSplit: false,
      });
    }
    // Screen-overflow protection when lockFontSize is OFF: prevent text from clipping off the Live Output frame
    const hardFloor = Math.max(24, Math.min(typography.minFontSize || 24, rawTarget));
    let low = hardFloor;
    let high = rawTarget - 1;
    let safeBest = -1;
    let safeLines = wrappedAtExact;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const candidateLines = wrapInputLinesToWidth(inputLines, mid);
      if (fits(candidateLines, mid)) {
        safeBest = mid;
        safeLines = candidateLines;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    const guardedSize = safeBest !== -1 ? safeBest : hardFloor;
    const guardedLines = safeBest !== -1 ? safeLines : wrapInputLinesToWidth(inputLines, hardFloor);
    return storeLayoutCache(cacheKey, {
      fontSize: guardedSize,
      lines: guardedLines,
      overflowsMinFont: !fits(guardedLines, guardedSize),
      suggestSplit: false,
    });
  }

  // MODE A: CONSISTENT SIZE ("consistent" & legacy "shrink") — stable base size, balanced wrap first, gentle shrink only if overflow
  const lockedTargetSize =
    uniformCapPx > 0 ? Math.min(rawTarget, uniformCapPx) : rawTarget;

  const wrappedAtTarget = wrapInputLinesToWidth(inputLines, lockedTargetSize);
  if (fits(wrappedAtTarget, lockedTargetSize)) {
    return storeLayoutCache(cacheKey, {
      fontSize: lockedTargetSize,
      lines: wrappedAtTarget,
      overflowsMinFont: false,
      suggestSplit: false,
    });
  }

  const hardFloor = Math.max(24, Math.min(typography.minFontSize || 40, lockedTargetSize));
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

/**
 * Consistent Two-Line Lyrics Group Calculator (Section 4):
 * Treats Line 1 and Line 2 as ONE typography group so BOTH lines always share
 * the EXACT same font size (determined by the line needing the most space),
 * and reserves stable slot heights so Line 1 NEVER resizes or jumps when Line 2 appears.
 */
export function computeTwoLineGroupLayout(
  line1Raw: string,
  line2Raw: string,
  typography: TypographyConfig,
  viewportWidth = 1920,
  viewportHeight = 1080,
  uniformCapPx?: number,
  alertVisible = false
): TwoLineGroupLayoutResult {
  const lineHeightMult =
    typeof typography.lineHeight === 'number' && Number.isFinite(typography.lineHeight)
      ? Math.min(1.85, Math.max(0.88, typography.lineHeight))
      : 1.15;

  const clean1 = (line1Raw || '').trim();
  const clean2 = (line2Raw || '').trim();
  const combined = clean2 ? `${clean1}\n${clean2}` : clean1;

  // Compute combined group fit so both lines fit comfortably inside the Live Output frame at ONE shared size
  const combinedLayout = computeDynamicLayout(combined, typography, viewportWidth, viewportHeight, {
    uniformCapPx,
    alertVisible,
  });
  let sharedSize = combinedLayout.fontSize;

  const safePadPct = Math.min(24, Math.max(1, Number(typography.safeAreaPaddingPct ?? 4)));
  const safeBottomPct = alertVisible ? Math.max(safePadPct, 15) : safePadPct;
  const safeFactorH = Math.max(0.45, 1 - (safePadPct + safeBottomPct) / 100);
  const effect = typography.textEffect || 'none';
  const extraFrameV =
    effect === 'editorial_badge'
      ? 136
      : effect === 'square_frame' || effect === 'glass_pill' || effect === 'architectural_block' || effect === 'kinetic_corner_brackets'
      ? 78
      : effect === 'double_rule' || effect === 'cathedral_crest_divider'
      ? 96
      : typography.textBackgroundOpacity > 0
      ? 48
      : 0;
  const availGroupH = Math.max(160, viewportHeight * safeFactorH * 0.97 - extraFrameV);

  const measureGroupAt = (candidatePx: number) => {
    const lockedTyp: TypographyConfig = {
      ...typography,
      textScalingMode: 'fixed',
      autoFitFullScreen: false,
      manualFontSize: candidatePx,
      maxFontSize: candidatePx,
      lockFontSize: true,
    };
    const l1Layout = clean1
      ? computeDynamicLayout(clean1, lockedTyp, viewportWidth, viewportHeight, { alertVisible })
      : { fontSize: candidatePx, lines: [], overflowsMinFont: false, suggestSplit: false };
    const l2Layout = clean2
      ? computeDynamicLayout(clean2, lockedTyp, viewportWidth, viewportHeight, { alertVisible })
      : { fontSize: candidatePx, lines: [], overflowsMinFont: false, suggestSplit: false };
    const singleRowPx = Math.round(candidatePx * lineHeightMult);
    const slot1H = Math.max(1, l1Layout.lines.length) * singleRowPx;
    const slot2H = Math.max(1, l2Layout.lines.length || 1) * singleRowPx;
    const slotGap = Math.max(16, candidatePx * 0.24) + Math.max(0, typography.lineSpacingPx || 0);
    return {
      l1Layout,
      l2Layout,
      slot1H,
      slot2H,
      totalH: slot1H + slotGap + slot2H,
      overflows: l1Layout.overflowsMinFont || l2Layout.overflowsMinFont || slot1H + slotGap + slot2H > availGroupH,
    };
  };

  // Ensure line1Slot + slotGap + line2Slot never overflows vertically when font is large
  const floorPx = Math.max(24, Math.min(typography.minFontSize ?? 36, sharedSize));
  let measured = measureGroupAt(sharedSize);
  if (measured.overflows && typography.autoFitMode !== 'fixed') {
    let low = floorPx;
    let high = sharedSize - 1;
    let best = floorPx;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const probe = measureGroupAt(mid);
      if (!probe.overflows) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    sharedSize = best;
    measured = measureGroupAt(sharedSize);
  }

  return {
    fontSize: sharedSize,
    line1Lines: measured.l1Layout.lines,
    line2Lines: measured.l2Layout.lines,
    lineHeightMultiplier: lineHeightMult,
    line1SlotHeightPx: measured.slot1H,
    line2SlotHeightPx: measured.slot2H,
    overflowsMinFont: combinedLayout.overflowsMinFont || measured.overflows,
  };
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
 * Computes slide-aware layout using the centralized Smart Typography Engine.
 * - In 'consistent' mode: harmonizes font size across peer slides (defaulting to song-wide stability)
 *   so switching slides NEVER causes random font-size jumps.
 * - In 'fixed' (Manual) mode: honors exact manual size with per-slide overflow protection.
 * - In 'fill' (Smart Adaptive) mode: allows short slides to fill the screen up to maxFontSize while
 *   respecting explicit 'stanza' or 'song' scope when requested.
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
  const autoFit = typography.autoFitMode;
  if (
    autoFit === 'fixed' ||
    autoFit === 'manual' ||
    typography.textScalingMode === 'fixed'
  ) {
    return computeDynamicLayout(activeSlideText, typography, viewportWidth, viewportHeight, options);
  }

  const isConsistentMode = typography.textScalingMode === 'consistent' || autoFit === 'fit_stanza';
  const scope: 'stanza' | 'song' | 'slide' =
    typography.autoFitScope === 'song' || typography.autoFitScope === 'stanza'
      ? typography.autoFitScope
      : typography.autoFitScope === 'slide'
      ? 'slide'
      : autoFit === 'fit_stanza'
      ? 'stanza'
      : isConsistentMode
      ? 'song'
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
  maxCapOverride?: number,
  alertVisible = false
): DynamicLayoutResult {
  const padPct = Math.max(2, Math.min(14, bibleTyp.safeAreaPaddingPct ?? 5));
  const safeBottomPct = alertVisible ? Math.max(padPct, 15) : padPct;
  const safeFactorW = Math.max(0.5, 1 - (padPct * 2) / 100);
  const safeFactorH = Math.max(0.45, 1 - (padPct + safeBottomPct) / 100);
  const bgHPad = (bibleTyp.textBackgroundOpacity ?? 0) > 0 ? 96 : 0;
  const bgVPad = (bibleTyp.textBackgroundOpacity ?? 0) > 0 ? 68 : 0;
  const refFont = bibleTyp.referenceFontSize ?? 46;
  const refReserve = hasReference ? Math.round(refFont * 1.45 + 42) : 0;

  const safeWidthLimit = Math.max(360, viewportWidth * safeFactorW - bgHPad);
  const safeHeightLimit = Math.max(180, viewportHeight * safeFactorH - bgVPad - refReserve);
  const lineHFactor = Math.max(1.08, Math.min(1.85, bibleTyp.lineHeight || 1.3));
  const family = bibleTyp.fontFamily || 'Plus Jakarta Sans';
  const weight = bibleTyp.fontWeight || 700;

  const normalized = bibleTyp.uppercase ? rawText.toUpperCase() : rawText;

  const fits = (lines: string[], size: number): boolean => {
    let totalLinesCount = 0;
    for (const ln of lines) {
      const w = measureLineWidthPx(ln, size, family, weight);
      if (w > safeWidthLimit) {
        return false;
      }
      totalLinesCount += 1;
    }
    return totalLinesCount * size * lineHFactor <= safeHeightLimit;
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
  viewportHeight = 1080,
  alertVisible = false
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
        viewportHeight,
        undefined,
        alertVisible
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
        minPassageFont,
        alertVisible
      );
    }
  }

  return computeSingleBibleVerseFit(
    activeSlide.text || '',
    Boolean(activeSlide.reference),
    bibleTyp,
    viewportWidth,
    viewportHeight,
    undefined,
    alertVisible
  );
}
