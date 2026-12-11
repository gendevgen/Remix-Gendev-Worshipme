import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { BIBLE_BOOKS, findBibleBook, type BibleBookMeta } from '../src/utils/bibleEngine.js';

interface EmbeddedTbDataset {
  version: string;
  totalVerses: number;
  books: string[][][];
}

let cachedTbDataset: EmbeddedTbDataset | null | undefined;

function getEmbeddedTbDataset(): EmbeddedTbDataset | null {
  if (cachedTbDataset !== undefined) return cachedTbDataset;
  try {
    const candidates = [
      path.resolve(process.cwd(), 'public/data/alkitab-tb-full.json'),
      path.resolve(process.cwd(), 'dist/data/alkitab-tb-full.json'),
    ];
    for (const filePath of candidates) {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed) && parsed.length >= 66) {
          let totalVerses = 0;
          for (const book of parsed) {
            if (!Array.isArray(book)) continue;
            for (const ch of book) {
              if (Array.isArray(ch)) totalVerses += ch.length;
            }
          }
          cachedTbDataset = {
            version: 'TB',
            totalVerses,
            books: parsed as string[][][],
          };
          return cachedTbDataset;
        }
        if (
          parsed &&
          typeof parsed === 'object' &&
          Array.isArray((parsed as EmbeddedTbDataset).books) &&
          (parsed as EmbeddedTbDataset).books.length >= 66
        ) {
          cachedTbDataset = parsed as EmbeddedTbDataset;
          return cachedTbDataset;
        }
      }
    }
  } catch {
    // Fallback to online if file cannot be read
  }
  cachedTbDataset = null;
  return null;
}

export function getEmbeddedTbBooks(): string[][][] | null {
  return getEmbeddedTbDataset()?.books ?? null;
}

export function getEmbeddedTbChapterVerses(bookNumber: number, chapter: number): AlkitabApiVerse[] {
  const ds = getEmbeddedTbDataset();
  if (!ds) return [];
  const bookChapters = ds.books[bookNumber - 1];
  if (!Array.isArray(bookChapters)) return [];
  const chapterVerses = bookChapters[chapter - 1];
  if (!Array.isArray(chapterVerses)) return [];
  const out: AlkitabApiVerse[] = [];
  for (let i = 0; i < chapterVerses.length; i++) {
    const text = String(chapterVerses[i] || '').trim();
    if (text) {
      out.push({ verse: i + 1, text });
    }
  }
  return out;
}

export function searchEmbeddedTbByKeywords(query: string, limit = 50): ResolvedBibleVerseRow[] {
  const ds = getEmbeddedTbDataset();
  if (!ds) return [];
  const cleaned = query
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];
  const tokens = cleaned
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !['sebagai', 'yang', 'dalam', 'tentang', 'pada', 'ayat', 'alkitab'].includes(w));
  const searchTokens = tokens.length > 0 ? tokens : cleaned.split(/\s+/).filter(Boolean);
  if (searchTokens.length === 0) return [];

  const matches: Array<{ row: ResolvedBibleVerseRow; score: number }> = [];
  let syntheticId = 100000;

  for (let bIdx = 0; bIdx < ds.books.length; bIdx++) {
    const bookMeta = BIBLE_BOOKS[bIdx];
    if (!bookMeta) continue;
    const chapters = ds.books[bIdx];
    if (!Array.isArray(chapters)) continue;

    for (let cIdx = 0; cIdx < chapters.length; cIdx++) {
      const verses = chapters[cIdx];
      if (!Array.isArray(verses)) continue;
      for (let vIdx = 0; vIdx < verses.length; vIdx++) {
        const text = String(verses[vIdx] || '').trim();
        if (!text) continue;
        const lower = `${bookMeta.nameId} ${text}`.toLowerCase();
        let matchedCount = 0;
        for (const tok of searchTokens) {
          if (lower.includes(tok)) matchedCount += 1;
        }
        if (matchedCount === 0) continue;
        let score = matchedCount * 2;
        if (matchedCount === searchTokens.length) score += 10;
        if (cleaned.length >= 3 && lower.includes(cleaned)) score += 15;
        matches.push({
          score,
          row: {
            id: syntheticId++,
            version_id: 'tb-id',
            version_code: 'TB',
            testament: bookMeta.testament,
            book_number: bookMeta.number,
            book_name: bookMeta.nameId,
            chapter: cIdx + 1,
            verse: vIdx + 1,
            text,
          },
        });
      }
    }
  }

  matches.sort((a, b) => b.score - a.score);
  return matches.slice(0, limit).map((m) => m.row);
}

/**
 * Official 3-letter book slugs used by alkitab.mobi (sonnylazuardi/alkitab-api engine)
 * Indexed by canonical 1..66 Protestant Bible book number.
 */
export const ALKITAB_MOBI_BOOK_SLUGS: Record<number, string> = {
  1: 'Kej',
  2: 'Kel',
  3: 'Ima',
  4: 'Bil',
  5: 'Ula',
  6: 'Yos',
  7: 'Hak',
  8: 'Rut',
  9: '1Sa',
  10: '2Sa',
  11: '1Ra',
  12: '2Ra',
  13: '1Ta',
  14: '2Ta',
  15: 'Ezr',
  16: 'Neh',
  17: 'Est',
  18: 'Ayb',
  19: 'Mzm',
  20: 'Ams',
  21: 'Pkh',
  22: 'Kid',
  23: 'Yes',
  24: 'Yer',
  25: 'Rat',
  26: 'Yeh',
  27: 'Dan',
  28: 'Hos',
  29: 'Yoe',
  30: 'Amo',
  31: 'Oba',
  32: 'Yun',
  33: 'Mik',
  34: 'Nah',
  35: 'Hab',
  36: 'Zef',
  37: 'Hag',
  38: 'Zak',
  39: 'Mal',
  40: 'Mat',
  41: 'Mrk',
  42: 'Luk',
  43: 'Yoh',
  44: 'Kis',
  45: 'Rom',
  46: '1Ko',
  47: '2Ko',
  48: 'Gal',
  49: 'Efe',
  50: 'Flp',
  51: 'Kol',
  52: '1Te',
  53: '2Te',
  54: '1Ti',
  55: '2Ti',
  56: 'Tit',
  57: 'Flm',
  58: 'Ibr',
  59: 'Yak',
  60: '1Pt',
  61: '2Pt',
  62: '1Yo',
  63: '2Yo',
  64: '3Yo',
  65: 'Yud',
  66: 'Why',
};

/**
 * Explicit allowlist mapping local SQLite versionId / code -> alkitab.mobi version slug
 * (prevents arbitrary path injection / SSRF).
 */
const ALLOWED_VERSION_MAP: Record<string, string> = {
  'tb-id': 'tb',
  tb: 'tb',
  'bis-id': 'bis',
  bis: 'bis',
  'tl-id': 'tl',
  tl: 'tl',
  'tsi-id': 'tsi',
  tsi: 'tsi',
  'vmd-id': 'vmd',
  vmd: 'vmd',
  'fayh-id': 'fayh',
  fayh: 'fayh',
  'kjv-en': 'av',
  kjv: 'av',
  av: 'av',
  'niv-en': 'niv',
  niv: 'niv',
  'esv-en': 'esv',
  esv: 'esv',
  'nkjv-en': 'nkjv',
  nkjv: 'nkjv',
  'net-en': 'net',
  net: 'net',
};

export function resolveAlkitabVersionSlug(versionIdOrCode: string): string | null {
  const key = versionIdOrCode.trim().toLowerCase();
  return ALLOWED_VERSION_MAP[key] ?? null;
}

export interface AlkitabApiVerse {
  verse: number;
  text: string;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

/**
 * Parses HTML from http://alkitab.mobi/{version}/{book}/{chapter}/
 * using the exact DOM pattern pioneered by sonnylazuardi/alkitab-api:
 * - <p> containing <span class="reftext"><a ...>N</a></span>
 * - verse body inside <span ... data-begin="...">...</span> or remaining text in <p>
 * - ignores paragraph titles (.paragraphtitle), hidden/loading/error paragraphs.
 */
export function parseAlkitabMobiChapterHtml(html: string): AlkitabApiVerse[] {
  const versesMap = new Map<number, string>();
  const pRegex = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
  let match: RegExpExecArray | null;

  while ((match = pRegex.exec(html)) !== null) {
    const attrs = match[1] || '';
    const inner = match[2] || '';

    if (
      /hidden\s*=\s*["']?hidden/i.test(attrs) ||
      /class\s*=\s*["'][^"']*(loading|error)/i.test(attrs) ||
      /class\s*=\s*["']paragraphtitle["']/i.test(inner)
    ) {
      continue;
    }

    const refMatch = inner.match(/<span[^>]*class=["']reftext["'][^>]*>([\s\S]*?)<\/span>/i);
    if (!refMatch) continue;

    const verseNumMatch = refMatch[1].replace(/<[^>]+>/g, '').match(/\d+/);
    if (!verseNumMatch) continue;
    const verseNum = Number(verseNumMatch[0]);
    if (!Number.isInteger(verseNum) || verseNum <= 0) continue;

    // Prefer [data-begin] span text (standard in TB / BIS), else strip .reftext and all HTML tags (e.g. KJV/av)
    let rawText = '';
    const dataBeginMatch = inner.match(/<span[^>]*\bdata-begin=["'][^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
    if (dataBeginMatch) {
      rawText = dataBeginMatch[1];
    } else {
      rawText = inner.replace(/<span[^>]*class=["']reftext["'][^>]*>[\s\S]*?<\/span>/i, '');
    }

    const cleanText = decodeHtmlEntities(rawText.replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim();

    if (cleanText && !versesMap.has(verseNum)) {
      versesMap.set(verseNum, cleanText);
    }
  }

  return Array.from(versesMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([verse, text]) => ({ verse, text }));
}

const inFlightChapterSync = new Map<string, Promise<boolean>>();

/**
 * Fetches a chapter from embedded 31,102-verse TB dataset (100% offline, 0ms latency)
 * or directly from alkitab.mobi (sonnylazuardi/alkitab-api source).
 */
export async function fetchChapterFromAlkitabApi(
  versionSlug: string,
  bookMeta: BibleBookMeta,
  chapter: number
): Promise<AlkitabApiVerse[]> {
  const safeVersion = resolveAlkitabVersionSlug(versionSlug);
  const bookSlug = ALKITAB_MOBI_BOOK_SLUGS[bookMeta.number];
  if (!safeVersion || !bookSlug || !Number.isInteger(chapter) || chapter < 1 || chapter > bookMeta.chapters) {
    return [];
  }

  // 1. Instant offline embedded dataset for Terjemahan Baru (TB)
  if (safeVersion === 'tb') {
    const embedded = getEmbeddedTbChapterVerses(bookMeta.number, chapter);
    if (embedded.length > 0) {
      return embedded;
    }
  }

  // 2. Online fallback using sonnylazuardi/alkitab-api URL pattern (HTTP first for speed, HTTPS fallback)
  const urls = [
    `http://alkitab.mobi/${safeVersion}/${bookSlug}/${chapter}/`,
    `https://alkitab.mobi/${safeVersion}/${bookSlug}/${chapter}/`,
  ];

  for (const url of urls) {
    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'GENDEV-WORSHIPME/1.0 (+https://github.com/sonnylazuardi/alkitab-api)',
          Accept: 'text/html,application/xhtml+xml',
        },
        signal: AbortSignal.timeout(4000),
      });
      if (response.ok) {
        const html = await response.text();
        const parsed = parseAlkitabMobiChapterHtml(html);
        if (parsed.length > 0) return parsed;
      }
    } catch {
      // Try next URL
    }
  }

  return [];
}

/**
 * Ensures a chapter for the given versionId/bookName/chapter is cached locally in SQLite.
 * If already synced in `bible_synced_chapters`, returns immediately with zero network latency.
 * If offline or fetch fails, gracefully returns false so existing local SQLite rows are still served.
 */
export async function ensureChapterCachedFromAlkitabApi(
  db: DatabaseSync,
  versionId: string,
  bookName: string,
  chapter: number
): Promise<boolean> {
  const versionSlug = resolveAlkitabVersionSlug(versionId);
  const meta = findBibleBook(bookName);
  if (!versionSlug || !meta || !Number.isInteger(chapter) || chapter < 1 || chapter > meta.chapters) {
    return false;
  }

  // Verify version exists in SQLite before inserting foreign-key rows
  const verRow = db.prepare('SELECT id FROM bible_versions WHERE id = ?').get(versionId);
  if (!verRow) return false;

  const alreadySynced = db
    .prepare(
      'SELECT 1 FROM bible_synced_chapters WHERE version_id = ? AND book_number = ? AND chapter = ?'
    )
    .get(versionId, meta.number, chapter);
  if (alreadySynced) return true;

  const dedupeKey = `${versionId}:${meta.number}:${chapter}`;
  const existingPromise = inFlightChapterSync.get(dedupeKey);
  if (existingPromise) return existingPromise;

  const work = (async () => {
    try {
      const fetched = await fetchChapterFromAlkitabApi(versionSlug, meta, chapter);
      if (fetched.length === 0) return false;

      const now = new Date().toISOString();
      db.exec('BEGIN');
      try {
        // Replace any partial starter verses for this exact chapter with the complete chapter from Alkitab API
        db.prepare(
          'DELETE FROM bible_verses WHERE version_id = ? AND book_number = ? AND chapter = ?'
        ).run(versionId, meta.number, chapter);

        const insertStmt = db.prepare(
          `INSERT INTO bible_verses (version_id, testament, book_number, book_name, chapter, verse, text)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        );
        for (const v of fetched) {
          insertStmt.run(versionId, meta.testament, meta.number, meta.nameId, chapter, v.verse, v.text);
        }

        db.prepare(
          `INSERT OR REPLACE INTO bible_synced_chapters (version_id, book_number, chapter, source, synced_at)
           VALUES (?, ?, ?, ?, ?)`
        ).run(versionId, meta.number, chapter, 'sonnylazuardi/alkitab-api', now);

        db.exec('COMMIT');
        return true;
      } catch {
        db.exec('ROLLBACK');
        return false;
      }
    } catch {
      return false;
    } finally {
      inFlightChapterSync.delete(dedupeKey);
    }
  })();

  inFlightChapterSync.set(dedupeKey, work);
  return work;
}

/**
 * Downloads and caches a chapter range (e.g. Yohanes Pasal 1-10) in parallel batches
 * so multi-chapter searches hydrate cleanly into SQLite without hammering alkitab.mobi.
 */
export async function ensureChaptersCachedFromAlkitabApi(
  db: DatabaseSync,
  versionId: string,
  bookName: string,
  chapterStart: number,
  chapterEnd: number
): Promise<number> {
  const meta = findBibleBook(bookName);
  if (!meta) return 0;

  const start = Math.max(1, Math.min(meta.chapters, Math.min(chapterStart, chapterEnd)));
  // Cap single on-demand hydration to 25 chapters (enough for Yohanes 1-21 or Yohanes 1-10)
  const end = Math.min(meta.chapters, Math.max(chapterStart, chapterEnd), start + 24);

  let syncedCount = 0;
  const batchSize = 5;
  for (let ch = start; ch <= end; ch += batchSize) {
    const batch: number[] = [];
    for (let k = ch; k < ch + batchSize && k <= end; k++) {
      batch.push(k);
    }
    const results = await Promise.all(
      batch.map((chapterNum) => ensureChapterCachedFromAlkitabApi(db, versionId, meta.nameId, chapterNum))
    );
    syncedCount += results.filter(Boolean).length;
  }
  return syncedCount;
}

export interface ResolvedBibleVerseRow {
  id: number;
  version_id: string;
  version_code: string;
  testament: string;
  book_number: number;
  book_name: string;
  chapter: number;
  verse: number;
  text: string;
}

/**
 * Unified resolver for ANY structured Bible reference (single verse, verse range,
 * single chapter, chapter range like "Yohanes pasal 1-10", or cross-chapter range like "Yohanes 1:1-2:5").
 * Used consistently by manual search, voice search, AI Alkitab, and AI Cepat.
 */
export async function resolveBibleReferenceFromDbOrApi(
  db: DatabaseSync,
  parsedRef: {
    bookName?: string;
    chapter?: number;
    chapterEnd?: number;
    verse?: number;
    verseEnd?: number;
  },
  versionId = 'tb-id'
): Promise<{ rows: ResolvedBibleVerseRow[]; chaptersHydrated: number }> {
  if (!parsedRef.bookName || !parsedRef.chapter) {
    return { rows: [], chaptersHydrated: 0 };
  }

  const meta = findBibleBook(parsedRef.bookName);
  const bookName = meta?.nameId ?? parsedRef.bookName;
  const chStart = Math.max(1, meta ? Math.min(meta.chapters, parsedRef.chapter) : parsedRef.chapter);
  const chEnd = parsedRef.chapterEnd
    ? Math.max(chStart, meta ? Math.min(meta.chapters, parsedRef.chapterEnd) : parsedRef.chapterEnd)
    : chStart;
  const vStart = parsedRef.verse;
  const vEnd = parsedRef.verseEnd;
  const safeVersion = versionId || '';
  const hydrationVersion = versionId || 'tb-id';

  const queryLocal = (): ResolvedBibleVerseRow[] => {
    // 1. Cross-chapter verse range (e.g. Yohanes 1:1 - 2:5)
    if (chEnd > chStart && vStart && vEnd) {
      return db
        .prepare(
          `SELECT bv.*, ver.code as version_code FROM bible_verses bv
           JOIN bible_versions ver ON bv.version_id = ver.id
           WHERE (? = '' OR bv.version_id = ?)
             AND bv.book_name = ?
             AND (
               (bv.chapter = ? AND bv.verse >= ?)
               OR (bv.chapter > ? AND bv.chapter < ?)
               OR (bv.chapter = ? AND bv.verse <= ?)
             )
           ORDER BY bv.chapter ASC, bv.verse ASC`
        )
        .all(safeVersion, safeVersion, bookName, chStart, vStart, chStart, chEnd, chEnd, vEnd) as unknown as ResolvedBibleVerseRow[];
    }

    // 2. Chapter range (e.g. Yohanes pasal 1-10)
    if (chEnd > chStart) {
      return db
        .prepare(
          `SELECT bv.*, ver.code as version_code FROM bible_verses bv
           JOIN bible_versions ver ON bv.version_id = ver.id
           WHERE (? = '' OR bv.version_id = ?)
             AND bv.book_name = ?
             AND bv.chapter BETWEEN ? AND ?
           ORDER BY bv.chapter ASC, bv.verse ASC`
        )
        .all(safeVersion, safeVersion, bookName, chStart, chEnd) as unknown as ResolvedBibleVerseRow[];
    }

    // 3. Same-chapter verse range (e.g. Yohanes 1:1-10, Mazmur 23:1-6)
    if (vStart && vEnd && vEnd >= vStart) {
      return db
        .prepare(
          `SELECT bv.*, ver.code as version_code FROM bible_verses bv
           JOIN bible_versions ver ON bv.version_id = ver.id
           WHERE (? = '' OR bv.version_id = ?)
             AND bv.book_name = ?
             AND bv.chapter = ?
             AND bv.verse BETWEEN ? AND ?
           ORDER BY bv.chapter ASC, bv.verse ASC`
        )
        .all(safeVersion, safeVersion, bookName, chStart, vStart, vEnd) as unknown as ResolvedBibleVerseRow[];
    }

    // 4. Single verse (e.g. Yohanes 3:16)
    if (vStart) {
      return db
        .prepare(
          `SELECT bv.*, ver.code as version_code FROM bible_verses bv
           JOIN bible_versions ver ON bv.version_id = ver.id
           WHERE (? = '' OR bv.version_id = ?)
             AND bv.book_name = ?
             AND bv.chapter = ?
             AND bv.verse = ?
           ORDER BY bv.chapter ASC, bv.verse ASC`
        )
        .all(safeVersion, safeVersion, bookName, chStart, vStart) as unknown as ResolvedBibleVerseRow[];
    }

    // 5. Whole single chapter (e.g. Yohanes pasal 3)
    return db
      .prepare(
        `SELECT bv.*, ver.code as version_code FROM bible_verses bv
         JOIN bible_versions ver ON bv.version_id = ver.id
         WHERE (? = '' OR bv.version_id = ?)
           AND bv.book_name = ?
           AND bv.chapter = ?
         ORDER BY bv.chapter ASC, bv.verse ASC`
      )
      .all(safeVersion, safeVersion, bookName, chStart) as unknown as ResolvedBibleVerseRow[];
  };

  // Fast path: for single verse or narrow verse range in 1 chapter already present locally, skip network
  const isSingleChapterVerseQuery = chEnd === chStart && Boolean(vStart);
  let rows = isSingleChapterVerseQuery ? queryLocal() : [];
  const expectedCount =
    isSingleChapterVerseQuery && vStart && vEnd && vEnd >= vStart ? vEnd - vStart + 1 : 1;

  let chaptersHydrated = 0;
  if (!isSingleChapterVerseQuery || rows.length < expectedCount) {
    chaptersHydrated = await ensureChaptersCachedFromAlkitabApi(db, hydrationVersion, bookName, chStart, chEnd);
    rows = queryLocal();
  }

  return { rows, chaptersHydrated };
}

/**
 * Downloads and caches all chapters of a single Bible book into SQLite in small polite batches
 * so churches can prepare an entire book offline before Sunday service.
 */
export async function syncEntireBookFromAlkitabApi(
  db: DatabaseSync,
  versionId: string,
  bookName: string
): Promise<{ bookName: string; chaptersTotal: number; chaptersSynced: number }> {
  const meta = findBibleBook(bookName);
  if (!meta) {
    return { bookName, chaptersTotal: 0, chaptersSynced: 0 };
  }

  let chaptersSynced = 0;
  const batchSize = 4;
  for (let ch = 1; ch <= meta.chapters; ch += batchSize) {
    const batch: number[] = [];
    for (let k = ch; k < ch + batchSize && k <= meta.chapters; k++) {
      batch.push(k);
    }
    const results = await Promise.all(
      batch.map((chapterNum) => ensureChapterCachedFromAlkitabApi(db, versionId, meta.nameId, chapterNum))
    );
    chaptersSynced += results.filter(Boolean).length;
  }

  return {
    bookName: meta.nameId,
    chaptersTotal: meta.chapters,
    chaptersSynced,
  };
}
