import type { SlideContent, SongCueMarkers } from '@/src/types';
import {
  classifyCueMarkerLine,
  deduplicateSongLyrics,
  splitLineAtWordBoundary,
  stripLyricStructuralMarkers,
  type ManualCueRole,
} from './dynamicLyrics';

export interface EnterPerBarisOptions {
  maxCharsPerLine?: number;
  stripLabels?: boolean;
  stripChords?: boolean;
  preserveStanzaBreaks?: boolean;
  capitalizeLines?: boolean;
}

export interface LyricsFormatStats {
  cleanedLyrics: string;
  lines: string[];
  lineCount: number;
  wordCount: number;
  removedDuplicates: number;
  splitCount: number;
}

const CHORD_INLINE_RE =
  /\[[A-G](#|b)?(m|maj|min|dim|aug|sus|add)?\d*(\/[A-G](#|b)?)?\]/gi;

const REPEAT_TAG_RE =
  /\(\s*\d+\s*x\s*\)|\(\s*x\s*\d+\s*\)|\b\d+\s*x\s*$/gi;

const CLAUSE_SPLIT_CONNECTOR_RE =
  /,\s+(?=(?:dan|sebab|karena|tetapi|namun|melainkan|serta|agar|supaya|hingga|sampai|lalu|kemudian|ketika|saat|bila|kalau|jika|walaupun|meski|and|for|because|but|so|yet|that|when|while|until|though)\b)/gi;

function isPureChordRow(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  const tokens = trimmed.split(/\s+/);
  const chordTok = /^[A-G](#|b)?(m|maj|min|dim|aug|sus|add)?\d*(\/[A-G](#|b)?)?$/i;
  return tokens.every((tok) => {
    const clean = tok.replace(/[()|[\]-]/g, '');
    return clean.length > 0 && chordTok.test(clean);
  });
}

function capitalizeSentenceStart(line: string): string {
  const trimmed = line.trim();
  if (!trimmed) return '';
  return trimmed.replace(/^([("'“‘]*)([a-z\u00C0-\u024F])/, (_, lead: string, ch: string) => {
    return `${lead}${ch.toUpperCase()}`;
  });
}

function splitDenseClauseToLines(line: string, maxChars: number): string[] {
  const normalized = line
    .replace(/\s*[|/•]+\s*/g, '\n')
    // Keep meaningful punctuation at end of phrase, insert newline after sentence breaks
    .replace(/([.!?;:]+)\s+(?=[A-Za-z0-9"'“‘(\u00C0-\u024F])/g, '$1\n')
    .replace(CLAUSE_SPLIT_CONNECTOR_RE, '\n');

  const preSplit = normalized
    .split('\n')
    .map((p) => p.replace(/^[,;\s]+/, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const finalLines: string[] = [];
  for (const part of preSplit) {
    if (part.length > maxChars) {
      // Try splitting on remaining commas first if it gives clean balanced halves
      const commaParts = part
        .split(/,\s+/)
        .map((c) => c.trim())
        .filter(Boolean);
      if (commaParts.length > 1 && commaParts.every((c) => c.length <= maxChars)) {
        finalLines.push(...commaParts);
        continue;
      }
      finalLines.push(...splitLineAtWordBoundary(part, maxChars));
    } else {
      finalLines.push(part);
    }
  }
  return finalLines;
}

/**
 * General-purpose "Enter Perbaris" formatter: converts dense paragraphs, pasted lyrics,
 * or run-on lines into crisp 1-phrase-per-line projection lines cleanly.
 */
export function formatLyricsEnterPerBaris(
  rawLyrics: string,
  options?: EnterPerBarisOptions
): LyricsFormatStats {
  const maxChars = Math.max(24, Math.min(96, options?.maxCharsPerLine ?? 48));
  const stripLabels = options?.stripLabels ?? true;
  const stripChords = options?.stripChords ?? true;
  const preserveStanzaBreaks = options?.preserveStanzaBreaks ?? true;
  const capitalizeLines = options?.capitalizeLines ?? true;

  const rawRows = rawLyrics.replace(/\r\n/g, '\n').split('\n');
  const blocks: string[][] = [];
  let currentBlock: string[] = [];
  let inputNonEmptyCount = 0;

  for (const row of rawRows) {
    let working = row.trim();
    if (!working) {
      if (preserveStanzaBreaks && currentBlock.length > 0) {
        blocks.push(currentBlock);
        currentBlock = [];
      }
      continue;
    }

    if (stripChords) {
      if (isPureChordRow(working)) continue;
      working = working.replace(CHORD_INLINE_RE, ' ');
    }

    working = working.replace(REPEAT_TAG_RE, '').replace(/\s+/g, ' ').trim();
    if (!working) continue;

    if (stripLabels) {
      working = stripLyricStructuralMarkers(working);
      if (!working) {
        // Treat structural headers as stanza boundaries when preserving stanza breaks
        if (preserveStanzaBreaks && currentBlock.length > 0) {
          blocks.push(currentBlock);
          currentBlock = [];
        }
        continue;
      }
    }

    inputNonEmptyCount += 1;
    const splitPieces = splitDenseClauseToLines(working, maxChars);
    for (const piece of splitPieces) {
      const formatted = capitalizeLines ? capitalizeSentenceStart(piece) : piece;
      if (formatted) currentBlock.push(formatted);
    }
  }

  if (currentBlock.length > 0) {
    blocks.push(currentBlock);
  }

  const flatLines = blocks.flat();
  const cleanedLyrics = preserveStanzaBreaks
    ? blocks.map((b) => b.join('\n')).join('\n\n')
    : flatLines.join('\n');
  const wordCount = flatLines.reduce(
    (acc, ln) => acc + ln.split(/\s+/).filter(Boolean).length,
    0
  );

  return {
    cleanedLyrics,
    lines: flatLines,
    lineCount: flatLines.length,
    wordCount,
    removedDuplicates: 0,
    splitCount: Math.max(0, flatLines.length - inputNonEmptyCount),
  };
}

/**
 * Unified general cleanup pipeline combining duplicate removal, chord/label stripping,
 * and optional Enter Perbaris line-breaking.
 */
export function runGeneralLyricsCleanup(
  rawLyrics: string,
  options?: EnterPerBarisOptions & {
    removeDuplicates?: boolean;
    applyEnterPerBaris?: boolean;
  }
): LyricsFormatStats {
  const removeDuplicates = options?.removeDuplicates ?? true;
  const applyEnterPerBaris = options?.applyEnterPerBaris ?? false;

  let working = rawLyrics;
  let removedDuplicates = 0;

  if (removeDuplicates) {
    const dedup = deduplicateSongLyrics(rawLyrics);
    if (dedup.cleanedLyrics) {
      working = dedup.cleanedLyrics;
    }
    removedDuplicates = dedup.removedSections + dedup.removedLines;
  }

  if (applyEnterPerBaris) {
    const splitRes = formatLyricsEnterPerBaris(working, options);
    return {
      ...splitRes,
      removedDuplicates,
    };
  }

  const lines = working
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((ln) => {
      let cleaned = ln.trim();
      if (!cleaned) return '';
      if (options?.stripChords !== false) {
        if (isPureChordRow(cleaned)) return '';
        cleaned = cleaned.replace(CHORD_INLINE_RE, ' ').replace(/\s+/g, ' ').trim();
      }
      if (options?.stripLabels !== false) {
        cleaned = stripLyricStructuralMarkers(cleaned);
      }
      if (options?.capitalizeLines) {
        cleaned = capitalizeSentenceStart(cleaned);
      }
      return cleaned;
    });

  const nonEmptyLines = lines.filter(Boolean);
  const normalizedJoined = lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const wordCount = nonEmptyLines.reduce(
    (acc, ln) => acc + ln.split(/\s+/).filter(Boolean).length,
    0
  );

  return {
    cleanedLyrics: normalizedJoined,
    lines: nonEmptyLines,
    lineCount: nonEmptyLines.length,
    wordCount,
    removedDuplicates,
    splitCount: 0,
  };
}

// ==================== SMART SONG CUE ANALYZER & RESOLVER (AWAL / REFF / ENDING) ====================

export function normalizeCueAnchor(text: string | undefined | null): string {
  return String(text || '')
    .toLowerCase()
    .replace(/\[[^\]]+\]/g, ' ')
    .replace(/[^a-z0-9\u00C0-\u024F\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const WORSHIP_CHORUS_KEYWORDS_RE =
  /\b(haleluya|hallelujah|hosana|hosanna|kudus|holy|agung|mulia|glory|worthy|ajaib|mighty|terpujilah|bersorak|kuasa|yesus|tuhan|lord|jesus|sebab\s+kau|s'bab\s+kau|kau\s+tuhan|kaulah|ku\s+bersyukur|ku\s+percaya|sungguh\s+besar|ku\s+agungkan|kusembah|kupu[j]i|because\s+he\s+lives|then\s+sings\s+my\s+soul|amazing\s+grace)\b/i;

const OUTRO_SECTION_HEADER_RE =
  /^(?:\[(?:outro|ending|coda|tag|penutup)[^\]]*\]|(?:outro|ending|coda|tag|penutup)\s*\d*\s*[:\-–—.]*)$/i;

const CHORUS_SECTION_HEADER_RE =
  /^(?:\[(?:chorus|reff|refrain|korus)[^\]]*\]|(?:chorus|reff|refrain|korus)\s*\d*\s*[:\-–—.]*)$/i;

const CUE_MARKER_LABELS: Record<ManualCueRole, string> = {
  start: '[Awal]',
  reff: '[Reff]',
  ending: '[Ending]',
};

/**
 * Inserts or replaces a manual cue marker ([Awal], [Reff], [Ending]) cleanly at the cursor
 * line (or smart stanza position when unfocused) so A/R/E never pollutes live projection.
 */
export function insertManualCueTagInLyrics(
  rawLyrics: string,
  role: ManualCueRole,
  selectionStart?: number | null,
  preferSectionFallback = false
): { nextLyrics: string; nextCursorPos: number; action: 'inserted' | 'replaced' | 'removed' } {
  const tag = CUE_MARKER_LABELS[role];
  const normalized = rawLyrics.replace(/\r\n/g, '\n');

  if (!normalized.trim()) {
    const nextLyrics = `${tag}\n`;
    return { nextLyrics, nextCursorPos: nextLyrics.length, action: 'inserted' };
  }

  let targetOffset =
    typeof selectionStart === 'number' && Number.isFinite(selectionStart)
      ? Math.max(0, Math.min(normalized.length, selectionStart))
      : 0;

  if (preferSectionFallback) {
    const lines = normalized.split('\n');
    if (role === 'start') {
      targetOffset = 0;
    } else if (role === 'reff') {
      // First line of 2nd stanza if present, otherwise midpoint non-empty line
      let blankLineIdx = -1;
      let seenText = false;
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].trim()) seenText = true;
        else if (seenText) {
          blankLineIdx = i;
          break;
        }
      }
      let targetLine =
        blankLineIdx !== -1 && blankLineIdx + 1 < lines.length
          ? blankLineIdx + 1
          : Math.min(lines.length - 1, Math.floor(lines.length / 2));
      while (targetLine < lines.length - 1 && !lines[targetLine].trim()) {
        targetLine += 1;
      }
      targetOffset = lines.slice(0, targetLine).join('\n').length + (targetLine > 0 ? 1 : 0);
    } else {
      // Last stanza start, or last non-empty line
      let lastBlankIdx = -1;
      for (let i = lines.length - 1; i >= 0; i--) {
        if (!lines[i].trim() && i < lines.length - 1 && lines.slice(i + 1).some((l) => l.trim())) {
          lastBlankIdx = i;
          break;
        }
      }
      let targetLine =
        lastBlankIdx !== -1
          ? lastBlankIdx + 1
          : Math.max(0, lines.length - 1);
      while (targetLine > 0 && !lines[targetLine].trim()) {
        targetLine -= 1;
      }
      targetOffset = lines.slice(0, targetLine).join('\n').length + (targetLine > 0 ? 1 : 0);
    }
  }

  const lineStart =
    targetOffset === 0 ? 0 : normalized.lastIndexOf('\n', targetOffset - 1) + 1;
  const lineEndRaw = normalized.indexOf('\n', targetOffset);
  const lineEnd = lineEndRaw === -1 ? normalized.length : lineEndRaw;
  const currentLine = normalized.slice(lineStart, lineEnd);

  const curCls = classifyCueMarkerLine(currentLine);
  if (curCls.isHeaderOnly && curCls.role) {
    if (curCls.role === role) {
      // Toggle off existing cue header line
      const after = normalized.slice(lineEnd).replace(/^\n/, '');
      const before = normalized.slice(0, lineStart);
      const joined = `${before}${after}`.replace(/\n{3,}/g, '\n\n');
      return { nextLyrics: joined, nextCursorPos: Math.min(lineStart, joined.length), action: 'removed' };
    }
    // Replace cue header with newly clicked role
    const nextLyrics = `${normalized.slice(0, lineStart)}${tag}${normalized.slice(lineEnd)}`;
    return { nextLyrics, nextCursorPos: lineStart + tag.length, action: 'replaced' };
  }

  // Check if line immediately above is already a cue header
  if (lineStart > 0) {
    const prevEnd = lineStart - 1;
    const prevStart = prevEnd === 0 ? 0 : normalized.lastIndexOf('\n', prevEnd - 1) + 1;
    const prevLine = normalized.slice(prevStart, prevEnd);
    const prevCls = classifyCueMarkerLine(prevLine);
    if (prevCls.isHeaderOnly && prevCls.role) {
      if (prevCls.role === role) {
        return { nextLyrics: normalized, nextCursorPos: lineStart, action: 'replaced' };
      }
      const nextLyrics = `${normalized.slice(0, prevStart)}${tag}${normalized.slice(prevEnd)}`;
      return { nextLyrics, nextCursorPos: lineStart + (tag.length - prevLine.length), action: 'replaced' };
    }
  }

  if (!currentLine.trim()) {
    const nextLyrics = `${normalized.slice(0, lineStart)}${tag}${normalized.slice(lineEnd)}`;
    return { nextLyrics, nextCursorPos: lineStart + tag.length, action: 'inserted' };
  }

  const hasPrecedingTextOnPrevLine =
    lineStart > 0 && normalized[lineStart - 1] === '\n' && (lineStart < 2 || normalized[lineStart - 2] !== '\n');
  const leadingBreak = role !== 'start' && hasPrecedingTextOnPrevLine ? '\n' : '';
  const insertion = `${leadingBreak}${tag}\n`;
  const nextLyrics = `${normalized.slice(0, lineStart)}${insertion}${normalized.slice(lineStart)}`;
  return {
    nextLyrics,
    nextCursorPos: lineStart + insertion.length,
    action: 'inserted',
  };
}

/**
 * Extracts explicit manual A/R/E or [Awal]/[Reff]/[Ending] cue markers directly
 * from editor raw lyrics BEFORE any cleanup strips the markers.
 */
export function extractManualCuesFromRawLyrics(
  rawLyrics: string,
  slides?: SlideContent[]
): SongCueMarkers {
  const safeSlides = Array.isArray(slides) ? slides : [];
  const rawLines = rawLyrics.replace(/\r\n/g, '\n').split('\n');

  let pendingRole: ManualCueRole | null = null;
  let startText: string | undefined;
  let reffText: string | undefined;
  let endingText: string | undefined;

  let startLineOrder = -1;
  let reffLineOrder = -1;
  let endingLineOrder = -1;
  let cleanLineCount = 0;

  const assignRole = (role: ManualCueRole, lyricLine: string, orderIdx: number) => {
    if (!lyricLine) return;
    if (role === 'start' && !startText) {
      startText = lyricLine;
      startLineOrder = orderIdx;
    } else if (role === 'reff' && !reffText) {
      reffText = lyricLine;
      reffLineOrder = orderIdx;
    } else if (role === 'ending') {
      endingText = lyricLine;
      endingLineOrder = orderIdx;
    }
  };

  for (const row of rawLines) {
    const trimmed = row.trim();
    if (!trimmed) continue;

    const cueCls = classifyCueMarkerLine(trimmed);
    if (cueCls.isHeaderOnly && cueCls.role) {
      pendingRole = cueCls.role;
      continue;
    }

    if (cueCls.role && !cueCls.isHeaderOnly) {
      const cleanInline = stripLyricStructuralMarkers(cueCls.strippedText);
      if (cleanInline) {
        assignRole(cueCls.role, cleanInline, cleanLineCount);
        cleanLineCount += 1;
        pendingRole = null;
      }
      continue;
    }

    const clean = stripLyricStructuralMarkers(trimmed);
    if (!clean) {
      // Other structural tag (e.g. [Bait 2], [Bridge]) clears pending manual role unless blank line
      if (/^\[[^\]]+\]$/.test(trimmed)) {
        pendingRole = null;
      }
      continue;
    }

    if (pendingRole) {
      assignRole(pendingRole, clean, cleanLineCount);
      pendingRole = null;
    }
    cleanLineCount += 1;
  }

  const out: SongCueMarkers = {};
  if (startText) out.startText = startText;
  if (reffText) out.reffText = reffText;
  if (endingText) out.endingText = endingText;

  if (safeSlides.length > 0 && cleanLineCount > 0) {
    const lastLineIdx = Math.max(1, cleanLineCount - 1);
    const lastSlideIdx = Math.max(0, safeSlides.length - 1);
    if (startText && startLineOrder >= 0) {
      const hint = Math.round((startLineOrder / lastLineIdx) * lastSlideIdx);
      out.startSlideHint = findBestSlideIndexForAnchor(safeSlides, startText, hint);
    }
    if (reffText && reffLineOrder >= 0) {
      const hint = Math.round((reffLineOrder / lastLineIdx) * lastSlideIdx);
      out.reffSlideHint = findBestSlideIndexForAnchor(safeSlides, reffText, hint);
    }
    if (endingText && endingLineOrder >= 0) {
      const hint = Math.round((endingLineOrder / lastLineIdx) * lastSlideIdx);
      out.endingSlideHint = findBestSlideIndexForAnchor(safeSlides, endingText, hint);
    }
    out.totalSlidesHint = safeSlides.length;
  }

  if (startText || reffText || endingText) {
    out.aiReason = 'Penanda manual A / R / E dari editor lagu';
  }
  return out;
}

/**
 * Merges manual A/R/E cues extracted from raw lyrics with any previously saved cue anchors
 * that still exist in the generated slides.
 */
export function mergeSongCuesOnSave(
  rawLyrics: string,
  slides: SlideContent[],
  existingCues?: SongCueMarkers | null
): SongCueMarkers | null {
  const fromRaw = extractManualCuesFromRawLyrics(rawLyrics, slides);

  const slideContainsAnchor = (anchor?: string): boolean => {
    if (!anchor || slides.length === 0) return false;
    const targetNorm = normalizeCueAnchor(anchor);
    if (!targetNorm) return false;
    return slides.some((sl) => {
      const cands = [...(Array.isArray(sl.lines) ? sl.lines : []), sl.text || ''];
      return cands.some((c) => tokenOverlapScore(targetNorm, normalizeCueAnchor(c)) >= 0.72);
    });
  };

  const merged: SongCueMarkers = {};

  if (fromRaw.startText) {
    merged.startText = fromRaw.startText;
    merged.startSlideHint = fromRaw.startSlideHint ?? 0;
  } else if (existingCues?.startText && slideContainsAnchor(existingCues.startText)) {
    merged.startText = existingCues.startText;
    merged.startSlideHint = findBestSlideIndexForAnchor(
      slides,
      existingCues.startText,
      scaleHintAcrossModes(existingCues.startSlideHint, existingCues.totalSlidesHint, slides.length, 0)
    );
  }

  if (fromRaw.reffText) {
    merged.reffText = fromRaw.reffText;
    merged.reffSlideHint = fromRaw.reffSlideHint ?? 0;
  } else if (existingCues?.reffText && slideContainsAnchor(existingCues.reffText)) {
    merged.reffText = existingCues.reffText;
    merged.reffSlideHint = findBestSlideIndexForAnchor(
      slides,
      existingCues.reffText,
      scaleHintAcrossModes(
        existingCues.reffSlideHint,
        existingCues.totalSlidesHint,
        slides.length,
        Math.floor(slides.length / 2)
      )
    );
  }

  if (fromRaw.endingText) {
    merged.endingText = fromRaw.endingText;
    merged.endingSlideHint = fromRaw.endingSlideHint ?? Math.max(0, slides.length - 1);
  } else if (existingCues?.endingText && slideContainsAnchor(existingCues.endingText)) {
    merged.endingText = existingCues.endingText;
    merged.endingSlideHint = findBestSlideIndexForAnchor(
      slides,
      existingCues.endingText,
      scaleHintAcrossModes(
        existingCues.endingSlideHint,
        existingCues.totalSlidesHint,
        slides.length,
        Math.max(0, slides.length - 1)
      )
    );
  }

  if (!merged.startText && !merged.reffText && !merged.endingText) {
    return null;
  }

  if (slides.length > 0) {
    merged.totalSlidesHint = slides.length;
  }
  merged.aiReason = fromRaw.aiReason || existingCues?.aiReason;
  return merged;
}

function scaleHintAcrossModes(
  hint: number | undefined,
  sourceTotal: number | undefined,
  targetTotal: number,
  fallback: number
): number {
  if (typeof hint !== 'number' || !Number.isFinite(hint) || targetTotal <= 1) {
    return fallback;
  }
  if (sourceTotal && sourceTotal > 1) {
    const ratio = Math.max(0, Math.min(1, hint / (sourceTotal - 1)));
    return Math.round(ratio * (targetTotal - 1));
  }
  return Math.max(0, Math.min(targetTotal - 1, Math.round(hint)));
}

/**
 * Intelligent multi-signal offline analyzer that identifies:
 * - Awal (song start)
 * - Reff (explicit Chorus/Reff marker, repeated stanza/phrase, or climax chorus hook)
 * - Ending (explicit Outro/Ending or closing phrase/last slide)
 */
export function analyzeSongCuesHeuristic(
  rawLyrics: string,
  slides?: SlideContent[]
): SongCueMarkers {
  const safeSlides = Array.isArray(slides) ? slides : [];
  const manualFromRaw = extractManualCuesFromRawLyrics(rawLyrics, safeSlides);
  const rawLines = rawLyrics.replace(/\r\n/g, '\n').split('\n');

  interface ParsedStanza {
    header: string;
    isChorusHeader: boolean;
    isOutroHeader: boolean;
    lines: string[];
  }

  const stanzas: ParsedStanza[] = [];
  let curHeader = '';
  let curLines: string[] = [];

  const flushStanza = () => {
    const clean = curLines
      .map((ln) => stripLyricStructuralMarkers(ln))
      .filter(Boolean);
    if (clean.length > 0) {
      stanzas.push({
        header: curHeader,
        isChorusHeader: CHORUS_SECTION_HEADER_RE.test(curHeader.trim()),
        isOutroHeader: OUTRO_SECTION_HEADER_RE.test(curHeader.trim()),
        lines: clean,
      });
    }
    curHeader = '';
    curLines = [];
  };

  for (const row of rawLines) {
    const trimmed = row.trim();
    if (!trimmed) {
      if (curLines.length > 0) flushStanza();
      continue;
    }
    if (
      /^\[[^\]]+\]$/.test(trimmed) ||
      /^(Bait\s*\d*|Verse\s*\d*|Chorus\s*\d*|Reff\s*\d*|Refrain\s*\d*|Korus\s*\d*|Bridge\s*\d*|Pre[\s-]*Chorus\s*\d*|Intro|Outro|Ending|Coda|Tag|Penutup)\s*[:\-–—.]*$/i.test(
        trimmed
      )
    ) {
      if (curLines.length > 0) flushStanza();
      curHeader = trimmed;
      continue;
    }
    curLines.push(trimmed);
  }
  if (curLines.length > 0) flushStanza();

  const allFlatLines = stanzas.flatMap((s) => s.lines);
  const fallbackFirst = safeSlides[0]?.lines?.[0] || safeSlides[0]?.text || allFlatLines[0] || '';
  const fallbackLastSlide = safeSlides.length > 0 ? safeSlides[safeSlides.length - 1] : undefined;
  const fallbackLast =
    fallbackLastSlide?.lines?.[0] ||
    fallbackLastSlide?.text ||
    allFlatLines[allFlatLines.length - 1] ||
    '';

  if (allFlatLines.length === 0 && safeSlides.length === 0) {
    return { startSlideHint: 0, reffSlideHint: 0, endingSlideHint: 0 };
  }

  // 1. AWAL
  const startText = manualFromRaw.startText || allFlatLines[0] || fallbackFirst;

  // 2. REFF
  let reffText = manualFromRaw.reffText || '';
  let reason = manualFromRaw.reffText
    ? 'Terdeteksi dari penanda manual [Reff / R]'
    : 'Deteksi otomatis struktur & pengulangan lirik';

  // Priority A: Explicit chorus/reff header in rawLyrics
  if (!reffText) {
    const taggedChorus = stanzas.find((st) => st.isChorusHeader && st.lines.length > 0);
    if (taggedChorus) {
      reffText = taggedChorus.lines[0];
      reason = 'Terdeteksi dari penanda [Reff / Chorus]';
    }
  }

  // Priority B: Explicit chorus sectionType in generated slides
  if (!reffText && safeSlides.length > 0) {
    const chorusSlide = safeSlides.find((sl) => sl.sectionType === 'chorus');
    if (chorusSlide) {
      reffText = chorusSlide.lines?.[0] || chorusSlide.text;
      reason = 'Terdeteksi dari tipe bagian Chorus';
    }
  }

  // Priority C: Multiple stanzas -> score stanzas by repetition, position & chorus hook energy
  if (!reffText && stanzas.length >= 2) {
    const bodyCounts = new Map<string, number>();
    for (const st of stanzas) {
      const key = normalizeCueAnchor(st.lines.join(' '));
      if (key) bodyCounts.set(key, (bodyCounts.get(key) ?? 0) + 1);
    }

    let bestScore = -1;
    let bestLine = '';

    stanzas.forEach((st, idx) => {
      if (st.isOutroHeader) return;
      const bodyKey = normalizeCueAnchor(st.lines.join(' '));
      const repeats = bodyCounts.get(bodyKey) ?? 1;
      let score = 0;
      if (repeats > 1) score += repeats * 40;
      if (idx === 1) score += 22;
      else if (idx > 0 && idx < stanzas.length - 1) score += 14;
      if (st.lines.length >= 2 && st.lines.length <= 6) score += 10;

      // Internal repeated line bonus inside chorus
      const innerFreq = new Map<string, number>();
      for (const ln of st.lines) {
        const k = normalizeCueAnchor(ln);
        if (k) innerFreq.set(k, (innerFreq.get(k) ?? 0) + 1);
      }
      if (Array.from(innerFreq.values()).some((c) => c > 1)) {
        score += 18;
      }

      if (WORSHIP_CHORUS_KEYWORDS_RE.test(st.lines.slice(0, 2).join(' '))) {
        score += 15;
      }

      if (score > bestScore) {
        bestScore = score;
        bestLine = st.lines[0];
      }
    });

    if (bestLine) {
      reffText = bestLine;
      reason = 'Terdeteksi dari pola bait Reff & frasa pujian utama';
    }
  }

  // Priority D: Flat lyrics (1 stanza / no blank lines / no tags) -> score line hooks in middle zone
  if (!reffText && allFlatLines.length >= 3) {
    const lineCounts = new Map<string, number>();
    for (const ln of allFlatLines) {
      const key = normalizeCueAnchor(ln);
      if (key) lineCounts.set(key, (lineCounts.get(key) ?? 0) + 1);
    }

    let bestLineIdx = Math.min(allFlatLines.length - 1, Math.floor(allFlatLines.length * 0.4));
    let bestLineScore = -1;

    allFlatLines.forEach((ln, idx) => {
      if (idx === 0 && allFlatLines.length >= 4) return; // avoid picking verse 1 line 1 unless tiny song
      let score = 0;
      const norm = normalizeCueAnchor(ln);
      const freq = lineCounts.get(norm) ?? 1;
      if (freq > 1) score += freq * 28;
      if (WORSHIP_CHORUS_KEYWORDS_RE.test(ln)) score += 20;
      // Sweet spot for Chorus entry is typically 30%–70% into deduplicated single-block lyrics
      const ratio = idx / Math.max(1, allFlatLines.length - 1);
      if (ratio >= 0.25 && ratio <= 0.72) score += 12;
      if (/^(?:sebab|s'bab|karena|haleluya|hosana|kudus|agung|yesus|kaulah|ku\s+bersyukur|aku\s+percaya|terpujilah)/i.test(ln.trim())) {
        score += 16;
      }
      if (score > bestLineScore) {
        bestLineScore = score;
        bestLineIdx = idx;
      }
    });

    reffText = allFlatLines[bestLineIdx] || allFlatLines[0];
    reason = 'Terdeteksi dari transisi frasa Reff pada lirik datar';
  }

  if (!reffText) {
    const fallbackIdx =
      safeSlides.length > 2 ? Math.floor(safeSlides.length / 2) : 0;
    reffText =
      safeSlides[fallbackIdx]?.lines?.[0] ||
      safeSlides[fallbackIdx]?.text ||
      startText;
  }

  // 3. ENDING
  let endingText = manualFromRaw.endingText || '';
  if (!endingText) {
    const taggedOutro = stanzas.find((st) => st.isOutroHeader && st.lines.length > 0);
    if (taggedOutro) {
      endingText = taggedOutro.lines[0];
    } else if (safeSlides.length > 0) {
      const outroSlide = safeSlides.find((sl) => sl.sectionType === 'outro');
      if (outroSlide) {
        endingText = outroSlide.lines?.[0] || outroSlide.text;
      } else if (stanzas.length >= 3 && stanzas[stanzas.length - 1].lines.length <= 2) {
        // Short closing tag stanza at the end
        endingText = stanzas[stanzas.length - 1].lines[0];
      } else {
        endingText = fallbackLast;
      }
    } else {
      endingText = allFlatLines[allFlatLines.length - 1] || startText;
    }
  }

  return {
    startText,
    reffText,
    endingText,
    startSlideHint: 0,
    reffSlideHint:
      safeSlides.length > 0
        ? findBestSlideIndexForAnchor(safeSlides, reffText, Math.floor(safeSlides.length / 2))
        : 0,
    endingSlideHint:
      safeSlides.length > 0
        ? findBestSlideIndexForAnchor(safeSlides, endingText, safeSlides.length - 1)
        : 0,
    aiReason: reason,
  };
}

function tokenOverlapScore(aNorm: string, bNorm: string): number {
  if (!aNorm || !bNorm) return 0;
  if (aNorm === bNorm) return 1;
  if (bNorm.includes(aNorm)) return 0.94;
  const aTokens = aNorm.split(' ').filter((t) => t.length >= 2);
  const bTokens = new Set(bNorm.split(' ').filter((t) => t.length >= 2));
  if (aTokens.length === 0 || bTokens.size === 0) return 0;
  let hits = 0;
  for (const tok of aTokens) {
    if (bTokens.has(tok)) hits += 1;
  }
  const coverage = hits / Math.max(aTokens.length, 1);
  // Small bonus when a multi-token slide prefix matches the start of the anchor phrase
  if (aNorm.startsWith(bNorm) && bTokens.size >= 2) {
    return Math.max(coverage, 0.85);
  }
  return coverage;
}

export function findBestSlideIndexForAnchor(
  slides: SlideContent[],
  anchorText?: string,
  hintIndex?: number
): number {
  if (slides.length === 0) return 0;
  const safeHint =
    typeof hintIndex === 'number' && Number.isFinite(hintIndex)
      ? Math.max(0, Math.min(slides.length - 1, Math.round(hintIndex)))
      : 0;

  const targetNorm = normalizeCueAnchor(anchorText);
  if (!targetNorm) return safeHint;

  let bestIdx = -1;
  let bestScore = 0;

  slides.forEach((sl, idx) => {
    const candidateTexts = [
      ...(Array.isArray(sl.lines) ? sl.lines : []),
      sl.text || '',
    ];
    let slideMax = 0;
    for (const cand of candidateTexts) {
      const candNorm = normalizeCueAnchor(cand);
      if (!candNorm) continue;
      const score = tokenOverlapScore(targetNorm, candNorm);
      if (score > slideMax) slideMax = score;
    }

    if (slideMax >= 0.58) {
      // Tie-break closer to hintIndex
      const distPenalty = Math.abs(idx - safeHint) * 0.001;
      const weighted = slideMax - distPenalty;
      if (weighted > bestScore) {
        bestScore = weighted;
        bestIdx = idx;
      }
    }
  });

  return bestIdx !== -1 ? bestIdx : safeHint;
}

export interface ResolvedSongCues {
  startIndex: number;
  reffIndex: number;
  endingIndex: number;
  startSource: 'custom' | 'auto';
  reffSource: 'custom' | 'auto';
  endingSource: 'custom' | 'auto';
  effectiveCues: SongCueMarkers;
}

/**
 * Resolves Awal / Reff / Ending indices reliably for any active slides[] array
 * (independent of Single Line, Double Line, Progressive, or 2-Word mode).
 */
export function resolveSongCueSlides(
  slides: SlideContent[],
  cues?: SongCueMarkers | null,
  rawLyrics?: string
): ResolvedSongCues {
  if (!slides || slides.length === 0) {
    return {
      startIndex: 0,
      reffIndex: 0,
      endingIndex: 0,
      startSource: 'auto',
      reffSource: 'auto',
      endingSource: 'auto',
      effectiveCues: { startSlideHint: 0, reffSlideHint: 0, endingSlideHint: 0 },
    };
  }

  const reconstructedRaw =
    rawLyrics && rawLyrics.trim()
      ? rawLyrics
      : slides.map((s) => s.text).join('\n');
  const heuristic = analyzeSongCuesHeuristic(reconstructedRaw, slides);

  const hasCustomStart = Boolean(cues?.startText?.trim());
  const hasCustomReff = Boolean(cues?.reffText?.trim());
  const hasCustomEnding = Boolean(cues?.endingText?.trim());

  const startHintScaled = scaleHintAcrossModes(
    cues?.startSlideHint,
    cues?.totalSlidesHint,
    slides.length,
    0
  );
  const startIndex = hasCustomStart
    ? findBestSlideIndexForAnchor(slides, cues?.startText, startHintScaled)
    : 0;

  const autoReffIdx = findBestSlideIndexForAnchor(
    slides,
    heuristic.reffText,
    heuristic.reffSlideHint ?? Math.floor(slides.length / 2)
  );
  const reffHintScaled = scaleHintAcrossModes(
    cues?.reffSlideHint,
    cues?.totalSlidesHint,
    slides.length,
    autoReffIdx
  );
  const reffIndex = hasCustomReff
    ? findBestSlideIndexForAnchor(slides, cues?.reffText, reffHintScaled)
    : autoReffIdx;

  const autoEndIdx =
    heuristic.endingText &&
    normalizeCueAnchor(heuristic.endingText) !== normalizeCueAnchor(slides[slides.length - 1]?.text)
      ? findBestSlideIndexForAnchor(slides, heuristic.endingText, slides.length - 1)
      : slides.length - 1;
  const endingHintScaled = scaleHintAcrossModes(
    cues?.endingSlideHint,
    cues?.totalSlidesHint,
    slides.length,
    slides.length - 1
  );
  const endingIndex = hasCustomEnding
    ? findBestSlideIndexForAnchor(slides, cues?.endingText, endingHintScaled)
    : autoEndIdx;

  return {
    startIndex: Math.max(0, Math.min(slides.length - 1, startIndex)),
    reffIndex: Math.max(0, Math.min(slides.length - 1, reffIndex)),
    endingIndex: Math.max(0, Math.min(slides.length - 1, endingIndex)),
    startSource: hasCustomStart ? 'custom' : 'auto',
    reffSource: hasCustomReff ? 'custom' : 'auto',
    endingSource: hasCustomEnding ? 'custom' : 'auto',
    effectiveCues: {
      startText: hasCustomStart ? cues?.startText : heuristic.startText,
      reffText: hasCustomReff ? cues?.reffText : heuristic.reffText,
      endingText: hasCustomEnding ? cues?.endingText : heuristic.endingText,
      startSlideHint: startIndex,
      reffSlideHint: reffIndex,
      endingSlideHint: endingIndex,
      aiReason: cues?.aiReason || heuristic.aiReason,
    },
  };
}
