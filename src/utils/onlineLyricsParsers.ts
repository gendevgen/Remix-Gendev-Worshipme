import { formatLyricsPerLineClean, stripLyricStructuralMarkers } from './dynamicLyrics';

export type LyricsSourceId =
  | 'depmus'
  | 'kidung'
  | 'lrclib'
  | 'google_ai'
  | 'alkitab_app'
  | 'unlimited_worship'
  | 'local';

export interface LyricsSourceCandidate {
  sourceId: LyricsSourceId;
  sourceName: string;
  sourceUrl: string;
  title: string;
  artist: string;
  category: string;
  theme: string;
  rawLyrics: string;
  removedDuplicates: number;
  score: number;
  isOffline: boolean;
  existingSongId?: string | null;
  sources: Array<{ title: string; url: string }>;
}

export interface LyricsSourceStatus {
  sourceId: LyricsSourceId;
  sourceName: string;
  sourceUrl: string;
  status: 'found' | 'not_found' | 'error' | 'skipped';
  count: number;
  note?: string;
}

export interface ParsedDepmusEntry {
  id: string;
  title: string;
  originalKey: string;
  category: string;
  theme: string;
  sourceUrl: string;
  rawLyrics: string;
}

export interface ParsedOnlineSongPage {
  title: string;
  artist: string;
  category: string;
  theme: string;
  sourceUrl: string;
  rawLyrics: string;
}

export function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  const named: Record<string, string> = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#39;': "'",
    '&#039;': "'",
    '&apos;': "'",
    '&nbsp;': ' ',
    '&ndash;': '-',
    '&mdash;': '—',
    '&lsquo;': '‘',
    '&rsquo;': '’',
    '&ldquo;': '“',
    '&rdquo;': '”',
    '&hellip;': '...',
  };
  return input
    .replace(/&(?:amp|lt|gt|quot|#0?39|apos|nbsp|ndash|mdash|lsquo|rsquo|ldquo|rdquo|hellip);/gi, (m) => {
      return named[m.toLowerCase()] ?? m;
    })
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code > 0 ? String.fromCharCode(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCharCode(code) : '';
    });
}

const SINGLE_CHORD_TOKEN_RE =
  /^[A-G](?:#|b)?(?:maj|min|m|dim|aug|sus|add|M|\+|o|°|\?dim)?\d*(?:(?:b|#|\+|-)?(?:5|6|7|9|11|13))?(?:\/[A-G]{1,2}(?:#|b)?)?$/;

const BASS_SLASH_ONLY_RE = /^\/[A-G](?:#|b)?$/;
const STRAY_CHORD_FRAGMENT_RE = /^#(?:m|dim|aug|7)?$/i;

const SECTION_ONLY_LINE_RE =
  /^[[(]?(?:intro|musik|music|interlude|solo|outro|ending|coda|tag|bridge|reff|refrain|chorus|korus|bait|verse|ayat|pre-?chorus|overtune|instrumen(?:tal)?|ending\s+musik|coda\s*:\s*intro)\s*(?:[-–#]?\s*\d+)?[\])]?\s*(?::\s*.*)?$/i;

const INLINE_SECTION_PREFIX_RE =
  /^(?:bait|verse|chorus|reff|refrain|korus|bridge|pre-?chorus|ayat)\s*(?:\d+)?\s*[:\-–]\s*/i;

const INLINE_BRACKET_CHORD_RE =
  /\[[A-G](?:#|b)?(?:maj|min|m|dim|aug|sus|add|M|\+|o|°)?\d*(?:\/[A-G](?:#|b)?)?\]/g;

function normalizeChordSpacingEdgeCases(line: string): string {
  // Handle spaced slash chords such as "D#/ A#" -> "D#/A#"
  return line.replace(/([A-G](?:#|b)?)\/\s+([A-G](?:#|b)?)/g, '$1/$2');
}

export function isChordOnlyLine(line: string): boolean {
  const trimmed = normalizeChordSpacingEdgeCases(line).trim();
  if (!trimmed) return false;

  // Handle "Intro: C G Am F" or "Musik: D G A"
  const afterIntro = trimmed.replace(
    /^(?:intro|musik|music|interlude|solo|outro|ending|coda|bridge|reff|chorus|verse|bait|pre-?chorus)\s*(?:\d+)?\s*:\s*/i,
    ''
  );
  const candidate = afterIntro.trim();
  if (!candidate) return true;

  const rawTokens = candidate
    .replace(/[|(),[\]—–.:;\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

  if (rawTokens.length === 0) return true;

  let chordCount = 0;
  for (let i = 0; i < rawTokens.length; i++) {
    const tok = rawTokens[i];
    if (
      SINGLE_CHORD_TOKEN_RE.test(tok) ||
      BASS_SLASH_ONLY_RE.test(tok) ||
      STRAY_CHORD_FRAGMENT_RE.test(tok)
    ) {
      chordCount += 1;
      continue;
    }
    // Single lowercase note like "Bm a" inside an existing chord line
    if (chordCount > 0 && /^[a-g]m?$/.test(tok)) {
      chordCount += 1;
      continue;
    }
    // Repeat count on a chord line such as "C G Am F 2x"
    if (chordCount > 0 && /^\d*x$/i.test(tok)) {
      continue;
    }
    return false;
  }

  if (rawTokens.length === 1) {
    const only = rawTokens[0];
    // Preserve genuine 1-letter words if lowercase unless clearly a modified chord or bare chord letter B-G / C#
    if (/^[a-g]$/.test(only)) return /^[b-g]$/.test(only) && /^\s+/.test(line);
    if (only === 'A' || only === 'I') {
      // Single uppercase "A" on its own line in worship lyric tables (e.g. key/chord row) is a chord A,
      // unless preceded/followed by English lowercase context; worship lyrics never have standalone "A" on a line.
      return only === 'A';
    }
    return true;
  }

  return chordCount >= 1;
}

/**
 * Strips all guitar/piano chords, inline `[C]` markers, repeat indicators `(2x)` / `|: :|`,
 * and structural labels (`Reff:`, `Chorus:`, `Verse 1:`, `Bait 1:`, `Bridge:`, `Intro:`)
 * so the resulting text contains pure lyrics ready for church projection.
 */
export function stripChordsFromLyrics(
  raw: string,
  options?: { deduplicate?: boolean; preserveStanzas?: boolean }
): string {
  const deduplicate = options?.deduplicate ?? false;
  const preserveStanzas = options?.preserveStanzas ?? true;
  const decoded = decodeHtmlEntities(raw || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  const outLines: string[] = [];
  for (const originalLine of decoded.split('\n')) {
    let line = originalLine.replace(/\u00A0/g, ' ').trim();
    if (!line) {
      if (preserveStanzas && outLines.length > 0 && outLines[outLines.length - 1] !== '') {
        outLines.push('');
      }
      continue;
    }

    // Remove bar repeat lines / repeat markers
    line = line
      .replace(/^\|:\s*/g, '')
      .replace(/\s*:\|$/g, '')
      .replace(/\|\s*(?:\d+\s*x\s*)?$/gi, '')
      .replace(INLINE_BRACKET_CHORD_RE, ' ')
      .replace(/\(\s*(?:x\s*\d+|\d+\s*x|ulangi\s+reff[^)]*|kembali\s+ke\s+reff[^)]*)\s*\)/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!line) continue;

    // Check pure chord row before stripping inline labels
    if (isChordOnlyLine(line)) continue;

    // Keep real Indonesian lyric phrases that happen to start with "Musik" or "Bait"
    const isRealLyricPhrase =
      /^(?:musik\s+dan\s+tarian|bait\s+pujian\s+dipulihkan|bait\s+suci|bait\s+allah)/i.test(line);

    if (!isRealLyricPhrase) {
      // Check standalone section header (e.g. "Reff:", "Verse 1:", "CODA: INTRO")
      if (SECTION_ONLY_LINE_RE.test(line)) {
        // Wait: "Reff : Tiada yang mustahil dan tiada yang sukar" has real lyric text after the colon!
        const colonIdx = line.indexOf(':');
        if (colonIdx !== -1) {
          const afterColon = line.slice(colonIdx + 1).trim();
          if (
            afterColon &&
            !/^(?:intro|musik|music|interlude|solo|outro|ending|coda)$/i.test(afterColon) &&
            !isChordOnlyLine(afterColon) &&
            afterColon.split(/\s+/).length >= 2
          ) {
            line = afterColon;
          } else {
            if (preserveStanzas && outLines.length > 0 && outLines[outLines.length - 1] !== '') {
              outLines.push('');
            }
            continue;
          }
        } else {
          if (preserveStanzas && outLines.length > 0 && outLines[outLines.length - 1] !== '') {
            outLines.push('');
          }
          continue;
        }
      }

      // Strip inline structural prefixes like "Bait 1: ..." or "Reff: ..."
      line = line.replace(INLINE_SECTION_PREFIX_RE, '').trim();
    }

    line = stripLyricStructuralMarkers(line)
      .replace(/\s*\b(?:ulangi\s+reff|back\s+to\s+chorus)\b\s*/gi, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!line || isChordOnlyLine(line)) continue;

    outLines.push(line);
  }

  while (outLines.length > 0 && outLines[outLines.length - 1] === '') {
    outLines.pop();
  }

  const joined = outLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!joined) return '';

  if (deduplicate) {
    const clean = formatLyricsPerLineClean(joined);
    return clean.cleanedLyrics || joined;
  }
  return joined;
}

function stripTagsToText(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|li|tr|h\d)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function slugifyId(text: string, idx: number): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug ? `depmus-${slug}` : `depmus-${idx + 1}`;
}

/**
 * Parses the full song catalog HTML from https://depmus.gbimenorah.org/index.php/lagu
 * into clean lyrics-only records (no chords).
 */
export function parseDepmusCatalogHtml(html: string): ParsedDepmusEntry[] {
  const tbody = html.match(/<tbody>([\s\S]*?)<\/tbody>/i)?.[1] ?? html;
  const rows = [...tbody.matchAll(/<tr[^>]*data-url=["']([^"']*)["'][^>]*>([\s\S]*?)<\/tr>/gi)];
  const results: ParsedDepmusEntry[] = [];
  const seenUrls = new Set<string>();

  for (let i = 0; i < rows.length; i++) {
    const sourceUrl = decodeHtmlEntities(rows[i][1] || '').trim();
    const rowHtml = rows[i][2] || '';
    const tds = [...rowHtml.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => m[1]);
    if (tds.length < 5) continue;

    const title = decodeHtmlEntities(tds[0].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    const originalKey = decodeHtmlEntities(tds[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    const category = decodeHtmlEntities(tds[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() || 'Pujian & Penyembahan';
    const theme = decodeHtmlEntities(tds[3].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() || 'Pujian & Penyembahan';

    const rawTdLyrics = decodeHtmlEntities(
      tds[4]
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '')
    );
    const cleanedLyrics = stripChordsFromLyrics(rawTdLyrics, { deduplicate: false });
    if (!title || !cleanedLyrics || cleanedLyrics.length < 10) continue;
    if (sourceUrl && seenUrls.has(sourceUrl)) continue;
    if (sourceUrl) seenUrls.add(sourceUrl);

    results.push({
      id: slugifyId(title, results.length),
      title,
      originalKey,
      category,
      theme,
      sourceUrl: sourceUrl || 'https://depmus.gbimenorah.org/index.php/lagu',
      rawLyrics: cleanedLyrics,
    });
  }

  return results;
}

/**
 * Parses WordPress REST API posts from https://www.kidung.com/wp-json/wp/v2/posts?search=...
 */
export function parseKidungWpJsonPosts(posts: unknown[]): ParsedOnlineSongPage[] {
  if (!Array.isArray(posts)) return [];
  const parsed: ParsedOnlineSongPage[] = [];

  for (const item of posts) {
    if (!item || typeof item !== 'object') continue;
    const post = item as {
      link?: string;
      title?: { rendered?: string };
      content?: { rendered?: string };
    };
    const rawTitle = decodeHtmlEntities((post.title?.rendered || '').replace(/<[^>]+>/g, ' ')).trim();
    const cleanTitleAndArtist = rawTitle
      .replace(/^Lirik\s*(?:&|dan)?\s*Chord\s*Lagu\s*/i, '')
      .replace(/^Lirik\s*Lagu\s*/i, '')
      .trim();

    let title = cleanTitleAndArtist || rawTitle;
    let artist = 'Kidung Rohani';
    const dashParts = cleanTitleAndArtist.split(/\s+[–—-]\s+/);
    if (dashParts.length >= 2) {
      title = dashParts[0].trim();
      artist = dashParts.slice(1).join(' - ').trim() || artist;
    }

    let contentHtml = String(post.content?.rendered || '');
    // Strip share blocks, iframes, download chord banners, and "Words & Music :" credit blocks
    contentHtml = contentHtml
      .replace(/<div[^>]*class=["'][^"']*sharedaddy[\s\S]*$/i, '')
      .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
      .replace(/<p>\s*<a[^>]*chord[^>]*>[\s\S]*?<\/p>/gi, '')
      .replace(/<p>\s*<em>\s*Words\s*(?:&amp;|&)\s*Music[\s\S]*?<\/p>/gi, '');

    const rawText = stripTagsToText(contentHtml);
    const cleaned = stripChordsFromLyrics(rawText, { deduplicate: false });
    if (!title || !cleaned || cleaned.length < 15) continue;

    parsed.push({
      title,
      artist,
      category: 'Pujian & Penyembahan',
      theme: 'Pujian & Penyembahan',
      sourceUrl: post.link || 'https://www.kidung.com/',
      rawLyrics: cleaned,
    });
  }

  return parsed;
}

/**
 * Fallback HTML parser for Kidung.com single post HTML.
 */
export function parseKidungSongHtml(html: string, sourceUrl: string): ParsedOnlineSongPage | null {
  const titleMatch = html.match(/<h1[^>]*class=["'][^"']*entry-title[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i);
  const contentMatch = html.match(/<div[^>]*class=["'][^"']*entry-content[^"']*["'][^>]*>([\s\S]*?)(?:<div[^>]*class=["'][^"']*sharedaddy|<\/article>)/i);
  if (!contentMatch) return null;

  const rawTitle = decodeHtmlEntities((titleMatch?.[1] || '').replace(/<[^>]+>/g, ' ')).trim();
  const cleanTitleAndArtist = rawTitle
    .replace(/^Lirik\s*(?:&|dan)?\s*Chord\s*Lagu\s*/i, '')
    .replace(/^Lirik\s*Lagu\s*/i, '')
    .trim();
  const dashParts = cleanTitleAndArtist.split(/\s+[–—-]\s+/);
  const title = dashParts[0]?.trim() || cleanTitleAndArtist || 'Lagu Rohani';
  const artist = dashParts.length >= 2 ? dashParts.slice(1).join(' - ').trim() : 'Kidung Rohani';

  const bodyHtml = contentMatch[1]
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<p>\s*<a[^>]*chord[^>]*>[\s\S]*?<\/p>/gi, '')
    .replace(/<p>\s*<em>\s*Words\s*(?:&amp;|&)\s*Music[\s\S]*?<\/p>/gi, '');

  const cleaned = stripChordsFromLyrics(stripTagsToText(bodyHtml), { deduplicate: false });
  if (!cleaned || cleaned.length < 15) return null;

  return {
    title,
    artist,
    category: 'Pujian & Penyembahan',
    theme: 'Pujian & Penyembahan',
    sourceUrl,
    rawLyrics: cleaned,
  };
}

export interface AlkitabAppSearchHit {
  url: string;
  title: string;
  snippet: string;
}

/**
 * Parses search results HTML from https://alkitab.app/songs/search?q=...
 */
export function parseAlkitabAppSearchHtml(html: string): AlkitabAppSearchHit[] {
  const hits: AlkitabAppSearchHit[] = [];
  const blocks = html.split(/<div[^>]*class=["']hasil-cari["'][^>]*>/i).slice(1);

  for (const block of blocks) {
    const linkMatch = block.match(/<div[^>]*class=["']judul-lagu-hasil["'][^>]*>\s*<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    if (!linkMatch) continue;
    const href = linkMatch[1].trim();
    const title = decodeHtmlEntities(linkMatch[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    const afterTitle = block.slice(block.indexOf('</div>') + 6);
    const endDiv = afterTitle.indexOf('</div>');
    const snippetHtml = endDiv >= 0 ? afterTitle.slice(0, endDiv) : afterTitle.slice(0, 300);
    const snippet = decodeHtmlEntities(snippetHtml.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

    if (!href || !title) continue;
    hits.push({
      url: href.startsWith('http') ? href : `https://alkitab.app${href.startsWith('/') ? '' : '/'}${href}`,
      title,
      snippet,
    });
  }

  return hits;
}

/**
 * Parses a song detail page from https://alkitab.app/<SONGBOOK>/<NUMBER>
 */
export function parseAlkitabAppSongHtml(html: string, sourceUrl: string): ParsedOnlineSongPage | null {
  const code = decodeHtmlEntities(
    (html.match(/<div[^>]*class=["']code-badge["'][^>]*>([\s\S]*?)<\/div>/i)?.[1] || '').replace(/<[^>]+>/g, ' ')
  ).trim();
  const titleRaw = decodeHtmlEntities(
    (html.match(/<div[^>]*class=["'][^"']*role-title[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1] || '').replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
  const bookFooter = decodeHtmlEntities(
    (html.match(/<div[^>]*class=["']footer-song["'][^>]*>([\s\S]*?)<\/div>/i)?.[1] || '').replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();

  const lirikIdx = html.indexOf('<div class="lirik">');
  const lirikAltIdx = lirikIdx >= 0 ? lirikIdx : html.indexOf("<div class='lirik'>");
  if (lirikAltIdx < 0) return null;

  const lirikSection = html.slice(lirikAltIdx, lirikAltIdx + 30000);
  const barisMatches = [...lirikSection.matchAll(/<div[^>]*class=["']baris["'][^>]*>([\s\S]*?)<\/div>/gi)];
  const rawLines = barisMatches
    .map((m) => decodeHtmlEntities(m[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  if (rawLines.length === 0) return null;
  const cleaned = stripChordsFromLyrics(rawLines.join('\n'), { deduplicate: false });
  if (!cleaned) return null;

  const fullTitle = code && titleRaw ? `${code} ${titleRaw}` : titleRaw || code || 'Kidung Alkitab.app';
  return {
    title: fullTitle,
    artist: bookFooter || 'Kidung Jemaat / Alkitab.app',
    category: 'Kidung Jemaat',
    theme: 'Pujian & Penyembahan',
    sourceUrl,
    rawLyrics: cleaned,
  };
}

export interface UnlimitedWorshipSearchHit {
  url: string;
  previewText: string;
}

/**
 * Parses search results HTML from https://unlimitedworship.org/search?type=1&key=...
 */
export function parseUnlimitedWorshipSearchHtml(html: string): UnlimitedWorshipSearchHit[] {
  const hits: UnlimitedWorshipSearchHit[] = [];
  const seen = new Set<string>();
  const linkRe =
    /<a[^>]*href=["'](https?:\/\/unlimitedworship\.org\/songs\/detail\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  for (const m of html.matchAll(linkRe)) {
    const url = m[1].trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const previewText = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    hits.push({ url, previewText });
  }
  return hits;
}

/**
 * Parses a song detail page from https://unlimitedworship.org/songs/detail/...
 * Prefers `data-index="1"` (clean Lyric tab without chords) and falls back cleanly.
 */
export function parseUnlimitedWorshipSongHtml(html: string, sourceUrl: string): ParsedOnlineSongPage | null {
  const titleMatch = html.match(/<div[^>]*class=["'][^"']*now-playing-title[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
  const artistMatch = html.match(/<div[^>]*class=["'][^"']*now-playing-artist[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
  const title = decodeHtmlEntities((titleMatch?.[1] || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  const artist =
    decodeHtmlEntities((artistMatch?.[1] || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() ||
    'Unlimited Worship';

  const lyricPreMatch = html.match(/<pre[^>]*class=["'][^"']*lyric-content[^"']*["'][^>]*data-index=["']1["'][^>]*>([\s\S]*?)<\/pre>/i);
  if (!lyricPreMatch) return null;

  let rawText = decodeHtmlEntities(
    lyricPreMatch[1]
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div)>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  ).trim();

  // Some UnlimitedWorship entries store lyrics in a single dense paragraph separated by commas/periods
  if (!rawText.includes('\n') && rawText.length > 60) {
    rawText = rawText
      .replace(/([.!?])\s*/g, '$1\n')
      .replace(/,\s*/g, '\n');
  }

  const cleaned = stripChordsFromLyrics(rawText, { deduplicate: false });
  if (!cleaned || cleaned.length < 15) return null;

  return {
    title: title || 'Lagu UnlimitedWorship',
    artist,
    category: 'Pujian & Penyembahan',
    theme: 'Pujian & Penyembahan',
    sourceUrl,
    rawLyrics: cleaned,
  };
}

export function normalizeQueryForLyricsSearch(raw: string): string {
  let q = raw.trim();
  for (let i = 0; i < 3; i++) {
    const next = q
      .replace(
        /^(?:tolong|coba|bisa|minta|mohon)?\s*(?:cari(?:kan|lah)?|tampilkan|tunjukan|tunjukkan|berikan|kasih|carilah|putarkan)?\s*(?:saya|aku|kami)?\s*(?:lirik\s+lagu|lirik|lyrics|lagu\s+rohani|lagu\s+pujian|lagu\s+penyembahan|lagu\s+kristen|lagu|nyanyian|kidung)\s*[:\-]?\s*/i,
        ''
      )
      .replace(/^["'“”]+|["'“”]+$/g, '')
      .trim();
    if (next === q) break;
    q = next;
  }
  return q
    .replace(/\bsrukan\b|\bsrukkan\b/gi, 'serukan')
    .replace(/\byessus\b/gi, 'yesus')
    .replace(/\btuhann\b/gi, 'tuhan')
    .replace(/\bhaleluyah\b/gi, 'haleluya')
    .replace(/\bslalu\b|\bs['’]lalu\b/gi, 'selalu')
    .replace(/\bsgala\b|\bs['’]gala\b/gi, 'segala')
    .replace(/\bsperti\b|\bs['’]perti\b/gi, 'seperti')
    .replace(/\bspanjang\b|\bsp['’]anjang\b/gi, 'sepanjang')
    .replace(/\bbertrimakasih\b|\bbertrima\s*kasih\b/gi, 'berterima kasih')
    .replace(/\bterimakasih\b/gi, 'terima kasih')
    .replace(/\bkuduss\b/gi, 'kudus')
    .replace(/\bsbab\b|\bs['’]bab\b/gi, 'sebab')
    .replace(/\s+/g, ' ')
    .trim();
}

export function scoreSongCandidate(
  query: string,
  candidate: { title: string; artist?: string; rawLyrics: string }
): number {
  const qNorm = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!qNorm) return 0;

  const titleNorm = (candidate.title || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const artistNorm = (candidate.artist || '').toLowerCase();
  const lyricsNorm = (candidate.rawLyrics || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const combined = `${titleNorm} ${artistNorm} ${lyricsNorm}`;

  let score = 0;
  if (titleNorm === qNorm) score += 160;
  else if (titleNorm.includes(qNorm)) score += 110;
  else if (lyricsNorm.includes(qNorm)) score += 85;

  const tokens = qNorm.split(' ').filter((t) => t.length >= 2);
  if (tokens.length > 0) {
    const titleHits = tokens.filter((t) => titleNorm.includes(t)).length;
    const allHits = tokens.filter((t) => combined.includes(t)).length;
    score += Math.round((titleHits / tokens.length) * 60);
    score += Math.round((allHits / tokens.length) * 40);
  }

  return score;
}
