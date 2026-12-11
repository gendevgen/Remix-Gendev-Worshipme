import type { BibleImportFormat, BibleImportValidationReport } from '@/src/types';

export interface BibleBookMeta {
  number: number;
  nameId: string;
  nameEn: string;
  testament: 'OT' | 'NT';
  chapters: number;
  aliases: string[];
}

export const BIBLE_BOOKS: BibleBookMeta[] = [
  { number: 1, nameId: 'Kejadian', nameEn: 'Genesis', testament: 'OT', chapters: 50, aliases: ['kej', 'kj', 'gen', 'kejadian', 'genesis'] },
  { number: 2, nameId: 'Keluaran', nameEn: 'Exodus', testament: 'OT', chapters: 40, aliases: ['kel', 'kl', 'exo', 'ex', 'keluaran', 'exodus'] },
  { number: 3, nameId: 'Imamat', nameEn: 'Leviticus', testament: 'OT', chapters: 27, aliases: ['ima', 'im', 'lev', 'imamat', 'leviticus'] },
  { number: 4, nameId: 'Bilangan', nameEn: 'Numbers', testament: 'OT', chapters: 36, aliases: ['bil', 'bl', 'num', 'bilangan', 'numbers'] },
  { number: 5, nameId: 'Ulangan', nameEn: 'Deuteronomy', testament: 'OT', chapters: 34, aliases: ['ula', 'ul', 'deu', 'dt', 'ulangan', 'deuteronomy'] },
  { number: 6, nameId: 'Yosua', nameEn: 'Joshua', testament: 'OT', chapters: 24, aliases: ['yos', 'ys', 'jos', 'yosua', 'joshua'] },
  { number: 7, nameId: 'Hakim-hakim', nameEn: 'Judges', testament: 'OT', chapters: 21, aliases: ['hak', 'hkm', 'jdg', 'hakim', 'hakim-hakim', 'judges'] },
  { number: 8, nameId: 'Rut', nameEn: 'Ruth', testament: 'OT', chapters: 4, aliases: ['rut', 'ruth'] },
  { number: 9, nameId: '1 Samuel', nameEn: '1 Samuel', testament: 'OT', chapters: 31, aliases: ['1sam', '1 sam', '1sm', '1 sm', '1 samuel', 'satu samuel'] },
  { number: 10, nameId: '2 Samuel', nameEn: '2 Samuel', testament: 'OT', chapters: 24, aliases: ['2sam', '2 sam', '2sm', '2 sm', '2 samuel', 'dua samuel'] },
  { number: 11, nameId: '1 Raja-raja', nameEn: '1 Kings', testament: 'OT', chapters: 22, aliases: ['1raj', '1 raj', '1rj', '1 rj', '1 raja', '1 raja-raja', '1 kings', '1ki', 'satu raja'] },
  { number: 12, nameId: '2 Raja-raja', nameEn: '2 Kings', testament: 'OT', chapters: 25, aliases: ['2raj', '2 raj', '2rj', '2 rj', '2 raja', '2 raja-raja', '2 kings', '2ki', 'dua raja'] },
  { number: 13, nameId: '1 Tawarikh', nameEn: '1 Chronicles', testament: 'OT', chapters: 29, aliases: ['1taw', '1 taw', '1tw', '1 tw', '1 tawarikh', '1 chr', '1 chronicles', 'satu tawarikh'] },
  { number: 14, nameId: '2 Tawarikh', nameEn: '2 Chronicles', testament: 'OT', chapters: 36, aliases: ['2taw', '2 taw', '2tw', '2 tw', '2 tawarikh', '2 chr', '2 chronicles', 'dua tawarikh'] },
  { number: 15, nameId: 'Ezra', nameEn: 'Ezra', testament: 'OT', chapters: 10, aliases: ['ezr', 'ezra'] },
  { number: 16, nameId: 'Nehemia', nameEn: 'Nehemiah', testament: 'OT', chapters: 13, aliases: ['neh', 'nehemia', 'nehemiah'] },
  { number: 17, nameId: 'Ester', nameEn: 'Esther', testament: 'OT', chapters: 10, aliases: ['est', 'ester', 'esther'] },
  { number: 18, nameId: 'Ayub', nameEn: 'Job', testament: 'OT', chapters: 42, aliases: ['ayb', 'ayu', 'job', 'ayub'] },
  { number: 19, nameId: 'Mazmur', nameEn: 'Psalms', testament: 'OT', chapters: 150, aliases: ['mzm', 'maz', 'mazm', 'mz', 'psa', 'ps', 'mazmur', 'psalm', 'psalms'] },
  { number: 20, nameId: 'Amsal', nameEn: 'Proverbs', testament: 'OT', chapters: 31, aliases: ['ams', 'am', 'pro', 'prov', 'amsal', 'proverbs'] },
  { number: 21, nameId: 'Pengkhotbah', nameEn: 'Ecclesiastes', testament: 'OT', chapters: 12, aliases: ['pkh', 'peng', 'pengk', 'pk', 'ecc', 'eccl', 'pengkhotbah', 'ecclesiastes'] },
  { number: 22, nameId: 'Kidung Agung', nameEn: 'Song of Solomon', testament: 'OT', chapters: 8, aliases: ['kid', 'kdg', 'kidung', 'kidung agung', 'song of solomon', 'sos'] },
  { number: 23, nameId: 'Yesaya', nameEn: 'Isaiah', testament: 'OT', chapters: 66, aliases: ['yes', 'yesa', 'isa', 'yesaya', 'isaiah'] },
  { number: 24, nameId: 'Yeremia', nameEn: 'Jeremiah', testament: 'OT', chapters: 52, aliases: ['yer', 'yere', 'jer', 'yeremia', 'jeremiah'] },
  { number: 25, nameId: 'Ratapan', nameEn: 'Lamentations', testament: 'OT', chapters: 5, aliases: ['rat', 'lam', 'ratapan', 'lamentations'] },
  { number: 26, nameId: 'Yehezkiel', nameEn: 'Ezekiel', testament: 'OT', chapters: 48, aliases: ['yeh', 'yhz', 'eze', 'ezk', 'yehezkiel', 'ezekiel'] },
  { number: 27, nameId: 'Daniel', nameEn: 'Daniel', testament: 'OT', chapters: 12, aliases: ['dan', 'dn', 'daniel'] },
  { number: 28, nameId: 'Hosea', nameEn: 'Hosea', testament: 'OT', chapters: 14, aliases: ['hos', 'hosea'] },
  { number: 29, nameId: 'Yoel', nameEn: 'Joel', testament: 'OT', chapters: 3, aliases: ['yoe', 'yl', 'joel', 'yoel'] },
  { number: 30, nameId: 'Amos', nameEn: 'Amos', testament: 'OT', chapters: 9, aliases: ['amo', 'amos'] },
  { number: 31, nameId: 'Obaja', nameEn: 'Obadiah', testament: 'OT', chapters: 1, aliases: ['oba', 'obaja', 'obadiah'] },
  { number: 32, nameId: 'Yunus', nameEn: 'Jonah', testament: 'OT', chapters: 4, aliases: ['yun', 'jon', 'yunus', 'jonah'] },
  { number: 33, nameId: 'Mikha', nameEn: 'Micah', testament: 'OT', chapters: 7, aliases: ['mik', 'mic', 'mikha', 'micah'] },
  { number: 34, nameId: 'Nahum', nameEn: 'Nahum', testament: 'OT', chapters: 3, aliases: ['nah', 'nahum'] },
  { number: 35, nameId: 'Habakuk', nameEn: 'Habakkuk', testament: 'OT', chapters: 3, aliases: ['hab', 'habakuk', 'habakkuk'] },
  { number: 36, nameId: 'Zefanya', nameEn: 'Zephaniah', testament: 'OT', chapters: 3, aliases: ['zef', 'zep', 'zefanya', 'zephaniah'] },
  { number: 37, nameId: 'Hagai', nameEn: 'Haggai', testament: 'OT', chapters: 2, aliases: ['hag', 'hagai', 'haggai'] },
  { number: 38, nameId: 'Zakharia', nameEn: 'Zechariah', testament: 'OT', chapters: 14, aliases: ['zak', 'zac', 'zec', 'zakharia', 'zechariah'] },
  { number: 39, nameId: 'Maleakhi', nameEn: 'Malachi', testament: 'OT', chapters: 4, aliases: ['mal', 'maleakhi', 'malachi'] },
  { number: 40, nameId: 'Matius', nameEn: 'Matthew', testament: 'NT', chapters: 28, aliases: ['mat', 'mt', 'matt', 'matius', 'matthew'] },
  { number: 41, nameId: 'Markus', nameEn: 'Mark', testament: 'NT', chapters: 16, aliases: ['mrk', 'mar', 'mk', 'markus', 'mark'] },
  { number: 42, nameId: 'Lukas', nameEn: 'Luke', testament: 'NT', chapters: 24, aliases: ['luk', 'lk', 'lukas', 'luke'] },
  { number: 43, nameId: 'Yohanes', nameEn: 'John', testament: 'NT', chapters: 21, aliases: ['yoh', 'yh', 'yo', 'joh', 'jn', 'yohanes', 'john'] },
  { number: 44, nameId: 'Kisah Para Rasul', nameEn: 'Acts', testament: 'NT', chapters: 28, aliases: ['kis', 'kpr', 'kisah', 'act', 'kisah para rasul', 'kisah rasul', 'acts'] },
  { number: 45, nameId: 'Roma', nameEn: 'Romans', testament: 'NT', chapters: 16, aliases: ['rom', 'rm', 'roma', 'romans'] },
  { number: 46, nameId: '1 Korintus', nameEn: '1 Corinthians', testament: 'NT', chapters: 16, aliases: ['1kor', '1 kor', '1cor', '1 cor', '1 korintus', '1 corinthians', 'satu korintus'] },
  { number: 47, nameId: '2 Korintus', nameEn: '2 Corinthians', testament: 'NT', chapters: 13, aliases: ['2kor', '2 kor', '2cor', '2 cor', '2 korintus', '2 corinthians', 'dua korintus'] },
  { number: 48, nameId: 'Galatia', nameEn: 'Galatians', testament: 'NT', chapters: 6, aliases: ['gal', 'gl', 'galatia', 'galatians'] },
  { number: 49, nameId: 'Efesus', nameEn: 'Ephesians', testament: 'NT', chapters: 6, aliases: ['efe', 'ef', 'eph', 'efesus', 'ephesians'] },
  { number: 50, nameId: 'Filipi', nameEn: 'Philippians', testament: 'NT', chapters: 4, aliases: ['flp', 'fil', 'fl', 'php', 'phil', 'filipi', 'philippians'] },
  { number: 51, nameId: 'Kolose', nameEn: 'Colossians', testament: 'NT', chapters: 4, aliases: ['kol', 'col', 'kolose', 'colossians'] },
  { number: 52, nameId: '1 Tesalonika', nameEn: '1 Thessalonians', testament: 'NT', chapters: 5, aliases: ['1tes', '1 tes', '1th', '1 th', '1 tesalonika', '1 thessalonians', 'satu tesalonika'] },
  { number: 53, nameId: '2 Tesalonika', nameEn: '2 Thessalonians', testament: 'NT', chapters: 3, aliases: ['2tes', '2 tes', '2th', '2 th', '2 tesalonika', '2 thessalonians', 'dua tesalonika'] },
  { number: 54, nameId: '1 Timotius', nameEn: '1 Timothy', testament: 'NT', chapters: 6, aliases: ['1tim', '1 tim', '1tm', '1 tm', '1 timotius', '1 timothy', 'satu timotius'] },
  { number: 55, nameId: '2 Timotius', nameEn: '2 Timothy', testament: 'NT', chapters: 4, aliases: ['2tim', '2 tim', '2tm', '2 tm', '2 timotius', '2 timothy', 'dua timotius'] },
  { number: 56, nameId: 'Titus', nameEn: 'Titus', testament: 'NT', chapters: 3, aliases: ['tit', 'titus'] },
  { number: 57, nameId: 'Filemon', nameEn: 'Philemon', testament: 'NT', chapters: 1, aliases: ['flm', 'filem', 'phm', 'filemon', 'philemon'] },
  { number: 58, nameId: 'Ibrani', nameEn: 'Hebrews', testament: 'NT', chapters: 13, aliases: ['ibr', 'ib', 'heb', 'ibrani', 'hebrews'] },
  { number: 59, nameId: 'Yakobus', nameEn: 'James', testament: 'NT', chapters: 5, aliases: ['yak', 'yk', 'jas', 'jam', 'yakobus', 'james'] },
  { number: 60, nameId: '1 Petrus', nameEn: '1 Peter', testament: 'NT', chapters: 5, aliases: ['1pet', '1 pet', '1ptr', '1 ptr', '1pt', '1 pt', '1 petrus', '1 peter', 'satu petrus'] },
  { number: 61, nameId: '2 Petrus', nameEn: '2 Peter', testament: 'NT', chapters: 3, aliases: ['2pet', '2 pet', '2ptr', '2 ptr', '2pt', '2 pt', '2 petrus', '2 peter', 'dua petrus'] },
  { number: 62, nameId: '1 Yohanes', nameEn: '1 John', testament: 'NT', chapters: 5, aliases: ['1yoh', '1 yoh', '1yh', '1 yh', '1jn', '1 jn', '1 yohanes', '1 john', 'satu yohanes'] },
  { number: 63, nameId: '2 Yohanes', nameEn: '2 John', testament: 'NT', chapters: 1, aliases: ['2yoh', '2 yoh', '2yh', '2 yh', '2jn', '2 jn', '2 yohanes', '2 john', 'dua yohanes'] },
  { number: 64, nameId: '3 Yohanes', nameEn: '3 John', testament: 'NT', chapters: 1, aliases: ['3yoh', '3 yoh', '3yh', '3 yh', '3jn', '3 jn', '3 yohanes', '3 john', 'tiga yohanes'] },
  { number: 65, nameId: 'Yudas', nameEn: 'Jude', testament: 'NT', chapters: 1, aliases: ['yud', 'jud', 'yudas', 'jude'] },
  { number: 66, nameId: 'Wahyu', nameEn: 'Revelation', testament: 'NT', chapters: 22, aliases: ['wah', 'why', 'wh', 'rev', 'wahyu', 'revelation'] },
];

export function findBibleBook(input: string): BibleBookMeta | undefined {
  const norm = input.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!norm) return undefined;
  const exact = BIBLE_BOOKS.find(
    (b) =>
      b.nameId.toLowerCase() === norm ||
      b.nameEn.toLowerCase() === norm ||
      b.aliases.includes(norm)
  );
  if (exact) return exact;
  // Fast shorthand prefix match (e.g. "mazm", "yoha", "fili", "1 korin")
  if (norm.length >= 3) {
    const compact = norm.replace(/^([1-3])\s+/, '$1 ');
    const spaced = norm.replace(/^([1-3])([a-z])/, '$1 $2');
    return BIBLE_BOOKS.find(
      (b) =>
        b.nameId.toLowerCase().startsWith(compact) ||
        b.nameId.toLowerCase().startsWith(spaced) ||
        b.nameEn.toLowerCase().startsWith(compact) ||
        b.nameEn.toLowerCase().startsWith(spaced)
    );
  }
  return undefined;
}

const INDONESIAN_NUMBERS: Record<string, number> = {
  nol: 0, satu: 1, se: 1, dua: 2, tiga: 3, empat: 4, lima: 5,
  enam: 6, tujuh: 7, delapan: 8, sembilan: 9, sepuluh: 10,
  sebelas: 11, 'dua belas': 12, 'tiga belas': 13, 'empat belas': 14,
  'lima belas': 15, 'enam belas': 16, 'tujuh belas': 17, 'delapan belas': 18,
  'sembilan belas': 19, 'dua puluh': 20, 'tiga puluh': 30, 'empat puluh': 40,
  'lima puluh': 50, 'enam puluh': 60, 'tujuh puluh': 70, 'delapan puluh': 80,
  'sembilan puluh': 90, seratus: 100,
};

/**
 * Converts spoken Indonesian number phrases like "dua puluh tiga" or "enam belas" into integers.
 */
export function replaceIndonesianSpokenNumbers(input: string): string {
  let text = input.toLowerCase();
  // Handle compound hundreds + tens + units: "seratus dua puluh tiga"
  text = text.replace(
    /\b(seratus|dua ratus)?\s*(dua puluh|tiga puluh|empat puluh|lima puluh|enam puluh|tujuh puluh|delapan puluh|sembilan puluh)?\s*(sebelas|dua belas|tiga belas|empat belas|lima belas|enam belas|tujuh belas|delapan belas|sembilan belas|sepuluh|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan)?\b/g,
    (match, hundred, ten, unit) => {
      if (!hundred && !ten && !unit) return match;
      let total = 0;
      if (hundred === 'seratus') total += 100;
      else if (hundred === 'dua ratus') total += 200;
      if (ten && INDONESIAN_NUMBERS[ten]) total += INDONESIAN_NUMBERS[ten];
      if (unit && INDONESIAN_NUMBERS[unit]) total += INDONESIAN_NUMBERS[unit];
      return total > 0 ? ` ${total} ` : match;
    }
  );
  return text.replace(/\s+/g, ' ').trim();
}

export interface ParsedVoiceQuery {
  intent: 'reference' | 'thematic' | 'keyword';
  bookName?: string;
  chapter?: number;
  chapterEnd?: number;
  verse?: number;
  verseEnd?: number;
  searchQuery: string;
}

export function formatParsedBibleRef(parsed: {
  bookName?: string;
  chapter?: number;
  chapterEnd?: number;
  verse?: number;
  verseEnd?: number;
}): string {
  if (!parsed.bookName || !parsed.chapter) return '';
  if (parsed.chapterEnd && parsed.chapterEnd > parsed.chapter) {
    if (parsed.verse && parsed.verseEnd) {
      return `${parsed.bookName} ${parsed.chapter}:${parsed.verse}–${parsed.chapterEnd}:${parsed.verseEnd}`;
    }
    return `${parsed.bookName} Pasal ${parsed.chapter}–${parsed.chapterEnd}`;
  }
  if (parsed.verse && parsed.verseEnd && parsed.verseEnd > parsed.verse) {
    return `${parsed.bookName} ${parsed.chapter}:${parsed.verse}-${parsed.verseEnd}`;
  }
  if (parsed.verse) {
    return `${parsed.bookName} ${parsed.chapter}:${parsed.verse}`;
  }
  return `${parsed.bookName} Pasal ${parsed.chapter}`;
}

/**
 * Formats parsed Bible reference into clear full Indonesian form, e.g.:
 * "maz 1 1-10" -> "Mazmur Pasal 1 Ayat 1-10"
 * "yoh 3 16" -> "Yohanes Pasal 3 Ayat 16"
 * "yoh 1-10" -> "Yohanes Pasal 1-10"
 */
export function formatIndonesianBibleRefVerbose(parsed: {
  bookName?: string;
  chapter?: number;
  chapterEnd?: number;
  verse?: number;
  verseEnd?: number;
}): string {
  if (!parsed.bookName || !parsed.chapter) return '';
  if (parsed.chapterEnd && parsed.chapterEnd > parsed.chapter) {
    if (parsed.verse && parsed.verseEnd) {
      return `${parsed.bookName} Pasal ${parsed.chapter} Ayat ${parsed.verse} – Pasal ${parsed.chapterEnd} Ayat ${parsed.verseEnd}`;
    }
    return `${parsed.bookName} Pasal ${parsed.chapter}-${parsed.chapterEnd}`;
  }
  if (parsed.verse && parsed.verseEnd && parsed.verseEnd > parsed.verse) {
    return `${parsed.bookName} Pasal ${parsed.chapter} Ayat ${parsed.verse}-${parsed.verseEnd}`;
  }
  if (parsed.verse) {
    return `${parsed.bookName} Pasal ${parsed.chapter} Ayat ${parsed.verse}`;
  }
  return `${parsed.bookName} Pasal ${parsed.chapter}`;
}

function matchStructuredNumbersAfterBook(
  rest: string,
  book: BibleBookMeta,
  cleaned: string
): ParsedVoiceQuery | null {
  const clampChapter = (ch: number) => Math.min(book.chapters, Math.max(1, ch));
  const trimmedRest = rest.trim();

  // Pattern A: Cross-chapter verse range: "1:1-2:5" or "pasal 1:1-pasal 2:5"
  const mCross = trimmedRest.match(/^(?:pasal\s+)?(\d+):(\d+)-(?:pasal\s+)?(\d+):(\d+)(?:\s|$)/i);
  if (mCross) {
    const chStart = clampChapter(Number(mCross[1]));
    const chEnd = clampChapter(Number(mCross[3]));
    return {
      intent: 'reference',
      bookName: book.nameId,
      chapter: Math.min(chStart, chEnd),
      chapterEnd: Math.max(chStart, chEnd),
      verse: Number(mCross[2]),
      verseEnd: Number(mCross[4]),
      searchQuery: cleaned,
    };
  }

  // Pattern B: Explicit chapter + verse or verse range using ":" (or spoken "ayat"):
  // e.g. "3:16", "pasal 1:1-10", "23:1-6"
  const mVerse = trimmedRest.match(/^(?:pasal\s+)?(\d+):(\d+)(?:-(\d+))?(?:\s|$)/i);
  if (mVerse) {
    const ch = clampChapter(Number(mVerse[1]));
    const vStart = Number(mVerse[2]);
    const vEnd = mVerse[3] ? Number(mVerse[3]) : undefined;
    return {
      intent: 'reference',
      bookName: book.nameId,
      chapter: ch,
      verse: vEnd !== undefined ? Math.min(vStart, vEnd) : vStart,
      verseEnd: vEnd !== undefined ? Math.max(vStart, vEnd) : undefined,
      searchQuery: cleaned,
    };
  }

  // Pattern C: Chapter range (NO colon/ayat):
  // e.g. "pasal 1-10", "pasal 1-pasal 10", "1-10"
  const mChapRange = trimmedRest.match(/^(?:pasal\s+)?(\d+)-(?:pasal\s+)?(\d+)(?:\s|$)/i);
  if (mChapRange) {
    const ch1 = clampChapter(Number(mChapRange[1]));
    const ch2 = clampChapter(Number(mChapRange[2]));
    const startCh = Math.min(ch1, ch2);
    const endCh = Math.max(ch1, ch2);
    return {
      intent: 'reference',
      bookName: book.nameId,
      chapter: startCh,
      chapterEnd: endCh > startCh ? endCh : undefined,
      searchQuery: cleaned,
    };
  }

  // Pattern D: Space-separated chapter + verse + optional verseEnd:
  // e.g. "1 1-10" (Mazmur Pasal 1 Ayat 1-10), "3 16", "23 1-6"
  const mSpaceVerse = trimmedRest.match(/^(?:pasal\s+)?(\d+)\s+(\d+)(?:-(\d+))?(?:\s|$)/i);
  if (mSpaceVerse) {
    const ch = clampChapter(Number(mSpaceVerse[1]));
    const vStart = Number(mSpaceVerse[2]);
    const vEnd = mSpaceVerse[3] ? Number(mSpaceVerse[3]) : undefined;
    return {
      intent: 'reference',
      bookName: book.nameId,
      chapter: ch,
      verse: vEnd !== undefined ? Math.min(vStart, vEnd) : vStart,
      verseEnd: vEnd !== undefined ? Math.max(vStart, vEnd) : undefined,
      searchQuery: cleaned,
    };
  }

  // Pattern E: Whole single chapter:
  // e.g. "pasal 3", "23", "1"
  const mChap = trimmedRest.match(/^(?:pasal\s+)?(\d+)(?:\s|$)/i);
  if (mChap) {
    const ch = clampChapter(Number(mChap[1]));
    return {
      intent: 'reference',
      bookName: book.nameId,
      chapter: ch,
      searchQuery: cleaned,
    };
  }

  return null;
}

/**
 * Parses Indonesian voice/text/shorthand/AI Bible commands such as:
 * - "maz 1 1-10" -> Mazmur Pasal 1 Ayat 1-10
 * - "yoh 3 16" / "fil 4 13" / "1 kor 13 4-8" / "mazm 23 1-6"
 * - "Yohanes pasal 1-10" / "Yohanes pasal satu sampai sepuluh" / "Yohanes 1-10"
 * - "Tampilkan Yohanes pasal 1-10" / "Buka kitab Yohanes 1 sampai 10"
 * - "Yohanes tiga ayat enam belas" / "Yohanes 3:16"
 * - "Yohanes 1:1 - 2:5" / "Yohanes pasal 1 ayat 1 sampai pasal 2 ayat 5"
 * - "Mazmur pasal dua puluh tiga"
 * - "Cari ayat tentang kasih"
 */
export function parseIndonesianBibleVoiceQuery(transcript: string): ParsedVoiceQuery {
  const cleaned = transcript.trim();
  const lower = cleaned.toLowerCase();

  // Check thematic prefix first (e.g. "cari ayat tentang kasih")
  const thematicMatch = lower.match(/(?:cari\s+|carikan\s+|tampilkan\s+)?(?:ayat\s+)?(?:tentang|mengenai|soal)\s+(.+)/i);
  if (thematicMatch) {
    const topic = thematicMatch[1].replace(/[.?!"']/g, '').trim();
    return {
      intent: 'thematic',
      searchQuery: topic,
    };
  }

  // Normalize spoken Indonesian numbers, unicode dashes, range connectors, and pasal/ayat markers
  const normalized = replaceIndonesianSpokenNumbers(lower)
    .replace(/[–—]/g, '-')
    .replace(/\b(?:sampai\s+dengan|sampai|hingga|s\/d|s\.d\.|sd)\b/g, '-')
    .replace(/\b(?:pasal|psl\.?|ps\.?|bab|chapter)\b/g, ' pasal ')
    .replace(/\b(?:ayat|ay\.?|verse)\b/g, ':')
    .replace(/(\d)\s+ke\s+(\d)/g, '$1-$2')
    .replace(/\s*:\s*/g, ':')
    .replace(/\s*-\s*/g, '-')
    .replace(/[.,!?()[\]"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // 1. Exact alias matching (sorted by alias length DESC so "1 yohanes" always beats "yohanes")
  const aliasEntries: Array<{ alias: string; book: BibleBookMeta }> = [];
  for (const book of BIBLE_BOOKS) {
    const uniqueAliases = new Set([book.nameId.toLowerCase(), book.nameEn.toLowerCase(), ...book.aliases.map((a) => a.toLowerCase())]);
    for (const alias of uniqueAliases) {
      aliasEntries.push({ alias, book });
    }
  }
  aliasEntries.sort((a, b) => b.alias.length - a.alias.length);

  for (const { alias, book } of aliasEntries) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?:^|\\s)${escaped}\\s+(.+)$`, 'i');
    const match = normalized.match(regex);
    if (match) {
      const parsedNumbers = matchStructuredNumbersAfterBook(match[1], book, cleaned);
      if (parsedNumbers) return parsedNumbers;
    }
  }

  // 2. Fast shorthand prefix fallback: e.g. "mazm 1 1-10", "yoha 3 16", "1 korin 13 4-8", "buka mazmu 23 1-6"
  const strippedLead = normalized.replace(
    /^(?:tolong|silakan|coba)?\s*(?:cari|carikan|tampilkan|tayangkan|buka|bacakan|baca)\s+(?:kitab\s+|ayat\s+|alkitab\s+)?/i,
    ''
  );
  const prefixMatch = strippedLead.match(/^((?:[1-3]\s*)?[a-z][a-z-]{2,})\s+(.+)$/i);
  if (prefixMatch) {
    const bookToken = prefixMatch[1].trim();
    const rest = prefixMatch[2].trim();
    const book = findBibleBook(bookToken);
    if (book) {
      const parsedNumbers = matchStructuredNumbersAfterBook(rest, book, cleaned);
      if (parsedNumbers) return parsedNumbers;
    }
  }

  // 3. Fallback keyword search
  const stripped = lower
    .replace(/^(?:tolong|silakan|coba)?\s*(?:cari|carikan|tampilkan|tayangkan|buka|bacakan|baca)\s+(?:ayat\s+|alkitab\s+)?/i, '')
    .trim();
  return {
    intent: 'keyword',
    searchQuery: stripped || cleaned,
  };
}

export interface ParsedBibleVerse {
  testament: 'OT' | 'NT';
  bookNumber: number;
  bookName: string;
  chapter: number;
  verse: number;
  text: string;
}

export function detectBibleFormat(filename: string, content: string): BibleImportFormat {
  const lowerName = filename.toLowerCase();
  const head = content.slice(0, 1500).trim();
  if (lowerName.endsWith('.usfm') || lowerName.endsWith('.sfm') || /\\id\s+/m.test(head)) return 'usfm';
  if (head.includes('<osis') || head.includes('<osisText')) return 'osis';
  if (head.includes('<XMLBIBLE') || head.includes('<BIBLEBOOK')) return 'zefania';
  if (lowerName.endsWith('.json') || head.startsWith('{') || head.startsWith('[')) return 'json';
  if (lowerName.endsWith('.csv') || /^[^,\n]+,\s*\d+,\s*\d+,/m.test(head)) return 'csv';
  return 'txt';
}

const USFM_BOOK_MAP: Record<string, number> = {
  GEN: 1, EXO: 2, LEV: 3, NUM: 4, DEU: 5, JOS: 6, JDG: 7, RUT: 8, '1SA': 9, '2SA': 10,
  '1KI': 11, '2KI': 12, '1CH': 13, '2CH': 14, EZR: 15, NEH: 16, EST: 17, JOB: 18, PSA: 19, PRO: 20,
  ECC: 21, SNG: 22, ISA: 23, JER: 24, LAM: 25, EZK: 26, DAN: 27, HOS: 28, JOL: 29, AMO: 30,
  OBA: 31, JON: 32, MIC: 33, NAM: 34, HAB: 35, ZEP: 36, HAG: 37, ZEC: 38, MAL: 39,
  MAT: 40, MRK: 41, LUK: 42, JHN: 43, ACT: 44, ROM: 45, '1CO': 46, '2CO': 47, GAL: 48, EPH: 49,
  PHP: 50, COL: 51, '1TH': 52, '2TH': 53, '1TI': 54, '2TI': 55, TIT: 56, PHM: 57, HEB: 58, JAS: 59,
  '1PE': 60, '2PE': 61, '1JN': 62, '2JN': 63, '3JN': 64, JUD: 65, REV: 66,
};

export function parseAndValidateBibleImport(
  filename: string,
  content: string
): { report: BibleImportValidationReport; verses: ParsedBibleVerse[] } {
  const format = detectBibleFormat(filename, content);
  const verses: ParsedBibleVerse[] = [];
  const malformedLines: string[] = [];

  if (format === 'usfm') {
    let currentBook = BIBLE_BOOKS[0];
    let currentChapter = 1;
    const lines = content.replace(/\r\n/g, '\n').split('\n');
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      const idMatch = line.match(/^\\id\s+([A-Z0-9]{3})/i);
      if (idMatch) {
        const num = USFM_BOOK_MAP[idMatch[1].toUpperCase()];
        if (num) currentBook = BIBLE_BOOKS[num - 1];
        continue;
      }
      const cMatch = line.match(/^\\c\s+(\d+)/);
      if (cMatch) {
        currentChapter = Number(cMatch[1]);
        continue;
      }
      const vMatch = line.match(/^\\v\s+(\d+)\s+(.+)$/);
      if (vMatch) {
        const cleanText = vMatch[2].replace(/\\[a-z]+\*?/gi, '').trim();
        verses.push({
          testament: currentBook.testament,
          bookNumber: currentBook.number,
          bookName: currentBook.nameId,
          chapter: currentChapter,
          verse: Number(vMatch[1]),
          text: cleanText,
        });
      }
    }
  } else if (format === 'zefania') {
    const bookRegex = /<BIBLEBOOK[^>]*bnumber="(\d+)"[^>]*?(?:bname="([^"]*)")?[^>]*>([\s\S]*?)<\/BIBLEBOOK>/gi;
    let bMatch: RegExpExecArray | null;
    while ((bMatch = bookRegex.exec(content)) !== null) {
      const bNum = Number(bMatch[1]);
      const meta = BIBLE_BOOKS[bNum - 1] ?? findBibleBook(bMatch[2] || '') ?? BIBLE_BOOKS[0];
      const bBody = bMatch[3];
      const chapRegex = /<CHAPTER[^>]*cnumber="(\d+)"[^>]*>([\s\S]*?)<\/CHAPTER>/gi;
      let cMatch: RegExpExecArray | null;
      while ((cMatch = chapRegex.exec(bBody)) !== null) {
        const chap = Number(cMatch[1]);
        const vRegex = /<VERS[^>]*vnumber="(\d+)"[^>]*>([\s\S]*?)<\/VERS>/gi;
        let vMatch: RegExpExecArray | null;
        while ((vMatch = vRegex.exec(cMatch[2])) !== null) {
          const text = vMatch[2].replace(/<[^>]+>/g, '').trim();
          verses.push({
            testament: meta.testament,
            bookNumber: meta.number,
            bookName: bMatch[2]?.trim() || meta.nameId,
            chapter: chap,
            verse: Number(vMatch[1]),
            text,
          });
        }
      }
    }
  } else if (format === 'osis') {
    const verseRegex = /<verse[^>]*osisID="([^."]+)\.(\d+)\.(\d+)"[^>]*>([\s\S]*?)<\/verse>/gi;
    let m: RegExpExecArray | null;
    while ((m = verseRegex.exec(content)) !== null) {
      const meta = findBibleBook(m[1]) ?? BIBLE_BOOKS[0];
      verses.push({
        testament: meta.testament,
        bookNumber: meta.number,
        bookName: meta.nameId,
        chapter: Number(m[2]),
        verse: Number(m[3]),
        text: m[4].replace(/<[^>]+>/g, '').trim(),
      });
    }
  } else if (format === 'json') {
    try {
      const parsed = JSON.parse(content);
      const rows = Array.isArray(parsed) ? parsed : Array.isArray(parsed.verses) ? parsed.verses : [];
      for (const row of rows) {
        const meta =
          findBibleBook(String(row.book || row.bookName || '')) ??
          BIBLE_BOOKS[(Number(row.bookNumber) || 1) - 1] ??
          BIBLE_BOOKS[0];
        if (row.chapter && row.verse && row.text) {
          verses.push({
            testament: meta.testament,
            bookNumber: meta.number,
            bookName: String(row.bookName || row.book || meta.nameId),
            chapter: Number(row.chapter),
            verse: Number(row.verse),
            text: String(row.text).trim(),
          });
        } else {
          malformedLines.push(JSON.stringify(row).slice(0, 80));
        }
      }
    } catch {
      malformedLines.push('Format JSON tidak valid');
    }
  } else if (format === 'csv') {
    const lines = content.replace(/\r\n/g, '\n').split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line || (i === 0 && /book|kitab/i.test(line))) continue;
      const m = line.match(/^"?([^",]+)"?,\s*(\d+),\s*(\d+),\s*"?(.*?)"?$/);
      if (m) {
        const meta = findBibleBook(m[1]);
        verses.push({
          testament: meta?.testament ?? 'NT',
          bookNumber: meta?.number ?? 1,
          bookName: meta?.nameId ?? m[1].trim(),
          chapter: Number(m[2]),
          verse: Number(m[3]),
          text: m[4].replace(/""/g, '"').trim(),
        });
      } else {
        malformedLines.push(`Baris ${i + 1}: ${line.slice(0, 60)}`);
      }
    }
  } else {
    // Structured TXT: e.g. "Yohanes 3:16 | Karena begitu besar..." or "Yohanes 3:16 Karena begitu besar..."
    const lines = content.replace(/\r\n/g, '\n').split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line || line.startsWith('#')) continue;
      const m = line.match(/^([1-3]?\s*[A-Za-zÀ-ÿ-]+)\s+(\d+):(\d+)\s*(?:\||\t|-|:)?\s*(.+)$/);
      if (m) {
        const meta = findBibleBook(m[1]);
        verses.push({
          testament: meta?.testament ?? 'NT',
          bookNumber: meta?.number ?? 1,
          bookName: meta?.nameId ?? m[1].trim(),
          chapter: Number(m[2]),
          verse: Number(m[3]),
          text: m[4].trim(),
        });
      } else {
        malformedLines.push(`Baris ${i + 1}: ${line.slice(0, 60)}`);
      }
    }
  }

  // Duplicate detection & missing sequence validation
  const seen = new Set<string>();
  const deduped: ParsedBibleVerse[] = [];
  let duplicateCount = 0;
  const chapterVerses = new Map<string, number[]>();

  for (const v of verses) {
    const key = `${v.bookNumber}:${v.chapter}:${v.verse}`;
    if (seen.has(key)) {
      duplicateCount += 1;
      continue;
    }
    seen.add(key);
    deduped.push(v);

    const chapKey = `${v.bookName} ${v.chapter}`;
    const arr = chapterVerses.get(chapKey) ?? [];
    arr.push(v.verse);
    chapterVerses.set(chapKey, arr);
  }

  const missingSequenceWarnings: string[] = [];
  for (const [chapKey, nums] of chapterVerses.entries()) {
    const sorted = [...nums].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i] - sorted[i - 1] > 1) {
        missingSequenceWarnings.push(`${chapKey}: lompat dari ayat ${sorted[i - 1]} ke ${sorted[i]}`);
        if (missingSequenceWarnings.length >= 12) break;
      }
    }
    if (missingSequenceWarnings.length >= 12) break;
  }

  const uniqueBooks = new Set(deduped.map((v) => v.bookName));
  const uniqueChapters = new Set(deduped.map((v) => `${v.bookName}:${v.chapter}`));

  return {
    report: {
      detectedFormat: format,
      totalBooks: uniqueBooks.size,
      totalChapters: uniqueChapters.size,
      totalVerses: deduped.length,
      duplicateCount,
      missingSequenceWarnings,
      malformedLines: malformedLines.slice(0, 12),
      sampleVerses: deduped.slice(0, 6),
    },
    verses: deduped,
  };
}
