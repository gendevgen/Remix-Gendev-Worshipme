import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { DatabaseSync } from 'node:sqlite';
import { DEPMUS_EMBEDDED_SONGS } from '../src/data/depmusSongs.js';
import { deduplicateSongLyrics, formatLyricsPerLineClean } from '../src/utils/dynamicLyrics.js';
import { formatLyricsEnterPerBaris } from '../src/utils/lyricsTools.js';
import {
  normalizeQueryForLyricsSearch,
  parseAlkitabAppSearchHtml,
  parseAlkitabAppSongHtml,
  parseKidungWpJsonPosts,
  parseUnlimitedWorshipSearchHtml,
  parseUnlimitedWorshipSongHtml,
  scoreSongCandidate,
  stripChordsFromLyrics,
  type LyricsSourceCandidate,
  type LyricsSourceId,
  type LyricsSourceStatus,
} from '../src/utils/onlineLyricsParsers.js';

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export interface MultiSourceLyricsSearchParams {
  db: DatabaseSync;
  query: string;
  artistHint?: string;
  ai: GoogleGenAI | null;
  activeModel: string;
  includeGoogleAi?: boolean;
}

export interface MultiSourceLyricsSearchResult {
  query: string;
  offlineFallback: boolean;
  title: string;
  artist: string;
  category: string;
  theme: string;
  rawLyrics: string;
  removedDuplicates: number;
  sources: Array<{ title: string; url: string }>;
  existingSongId: string | null;
  recommendedSourceId: LyricsSourceId;
  candidates: LyricsSourceCandidate[];
  sourceStatuses: LyricsSourceStatus[];
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Timeout after ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function buildLowThinkingConfig(modelId: string): { thinkingConfig?: { thinkingLevel: ThinkingLevel } } {
  if (/^gemini-(?:3|4)/i.test(modelId)) {
    return { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } };
  }
  return {};
}

function safeJsonParse<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    const cleaned = raw
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

function parseDelimitedLyricsOutput(text: string): {
  title?: string;
  artist?: string;
  category?: string;
  theme?: string;
  rawLyrics?: string;
} {
  const cleaned = text
    .trim()
    .replace(/^```(?:[a-z]+)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  if (cleaned.startsWith('{')) {
    const asJson = safeJsonParse<{
      title?: string;
      artist?: string;
      category?: string;
      theme?: string;
      rawLyrics?: string;
    }>(cleaned, {});
    if (asJson.rawLyrics && asJson.rawLyrics.trim().length > 15) {
      return asJson;
    }
  }

  const titleMatch = cleaned.match(/^TITLE\s*:\s*(.+)$/im);
  const artistMatch = cleaned.match(/^ARTIST\s*:\s*(.+)$/im);
  const categoryMatch = cleaned.match(/^CATEGORY\s*:\s*(.+)$/im);
  const themeMatch = cleaned.match(/^THEME\s*:\s*(.+)$/im);
  const lyricsMarker = cleaned.match(/^LYRICS\s*:\s*([\s\S]+)$/im);

  if (lyricsMarker && lyricsMarker[1].trim().length > 15) {
    return {
      title: titleMatch?.[1]?.trim(),
      artist: artistMatch?.[1]?.trim(),
      category: categoryMatch?.[1]?.trim(),
      theme: themeMatch?.[1]?.trim(),
      rawLyrics: lyricsMarker[1].trim(),
    };
  }

  return {};
}

function stripLrcTimestamps(synced: string): string {
  return synced
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/^\s*\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]\s*/g, '').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function findExistingSongId(db: DatabaseSync, title: string): string | null {
  if (!title.trim()) return null;
  try {
    const row = db
      .prepare('SELECT id FROM songs WHERE LOWER(TRIM(title)) = LOWER(TRIM(?)) ORDER BY updated_at DESC, rowid DESC LIMIT 1')
      .get(title) as { id?: string } | undefined;
    return row?.id || null;
  } catch {
    return null;
  }
}

function finalizeCleanCandidate(
  base: Omit<LyricsSourceCandidate, 'removedDuplicates' | 'rawLyrics' | 'existingSongId'> & {
    rawLyrics: string;
  },
  db: DatabaseSync
): LyricsSourceCandidate | null {
  const withoutChords = stripChordsFromLyrics(base.rawLyrics, { deduplicate: true });
  const dedup = deduplicateSongLyrics(withoutChords || base.rawLyrics);
  let working = dedup.cleanedLyrics || withoutChords || base.rawLyrics;
  const lineCount = working.split('\n').filter((l) => l.trim().length > 0).length;
  if (lineCount <= 2 && working.length > 90) {
    const enterClean = formatLyricsEnterPerBaris(working, {
      stripLabels: true,
      stripChords: true,
      preserveStanzaBreaks: true,
    });
    if (enterClean.cleanedLyrics) working = enterClean.cleanedLyrics;
  }
  const perLine = formatLyricsPerLineClean(working);
  const finalRaw = perLine.cleanedLyrics.trim();
  if (!finalRaw || finalRaw.length < 15) return null;

  return {
    ...base,
    rawLyrics: finalRaw,
    removedDuplicates: dedup.removedSections + dedup.removedLines + perLine.removedDuplicates,
    existingSongId: findExistingSongId(db, base.title),
  };
}

// ==================== SOURCE 1: DEPMUS GBI MENORAH (EMBEDDED OFFLINE, ALWAYS SEARCHABLE) ====================
function searchDepmusOfflineSource(
  query: string,
  artistHint: string,
  db: DatabaseSync
): { candidate: LyricsSourceCandidate | null; status: LyricsSourceStatus } {
  const sourceName = 'Depmus GBI Menorah (Offline)';
  const sourceUrl = 'https://depmus.gbimenorah.org/index.php/lagu';
  const qNorm = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const qTokens = qNorm.split(' ').filter((t) => t.length >= 2);

  let bestEntry: (typeof DEPMUS_EMBEDDED_SONGS)[number] | null = null;
  let bestScore = 0;

  for (const entry of DEPMUS_EMBEDDED_SONGS) {
    const score = scoreSongCandidate(`${query} ${artistHint}`.trim(), {
      title: entry.title,
      artist: 'Depmus GBI Menorah',
      rawLyrics: entry.rawLyrics,
    });
    const hay = `${entry.title} ${entry.theme} ${entry.rawLyrics}`
      .toLowerCase()
      .replace(/[^a-z0-9\s]/gi, ' ');
    const tokenHits = qTokens.filter((t) => hay.includes(t)).length;
    const tokenRatio = qTokens.length > 0 ? tokenHits / qTokens.length : 0;

    if ((score >= 60 || tokenRatio >= 0.7) && score > bestScore) {
      bestScore = score;
      bestEntry = entry;
    }
  }

  if (!bestEntry) {
    return {
      candidate: null,
      status: {
        sourceId: 'depmus',
        sourceName,
        sourceUrl,
        status: 'not_found',
        count: 0,
        note: `Dicari pada ${DEPMUS_EMBEDDED_SONGS.length} lagu offline Depmus`,
      },
    };
  }

  const candidate = finalizeCleanCandidate(
    {
      sourceId: 'depmus',
      sourceName,
      sourceUrl: bestEntry.sourceUrl || sourceUrl,
      title: bestEntry.title,
      artist: bestEntry.originalKey ? `Depmus GBI Menorah (Nada ${bestEntry.originalKey})` : 'Depmus GBI Menorah',
      category: bestEntry.category || 'Pujian & Penyembahan',
      theme: bestEntry.theme || 'Pujian & Penyembahan',
      rawLyrics: bestEntry.rawLyrics,
      score: bestScore + 15, // slight reliability bonus for verified clean embedded lyrics
      isOffline: true,
      sources: [{ title: sourceName, url: bestEntry.sourceUrl || sourceUrl }],
    },
    db
  );

  return {
    candidate,
    status: {
      sourceId: 'depmus',
      sourceName,
      sourceUrl: candidate?.sourceUrl || sourceUrl,
      status: candidate ? 'found' : 'not_found',
      count: candidate ? 1 : 0,
      note: candidate
        ? candidate.existingSongId
          ? 'Tersedia offline (sudah ada di koleksi lagu, tetap bisa dipilih)'
          : 'Tersedia offline tanpa chord'
        : undefined,
    },
  };
}

// ==================== SOURCE 2: KIDUNG.COM ====================
async function searchKidungSource(
  query: string,
  artistHint: string,
  db: DatabaseSync
): Promise<{ candidate: LyricsSourceCandidate | null; status: LyricsSourceStatus }> {
  const sourceName = 'Kidung.com';
  const sourceUrl = 'https://www.kidung.com/';
  const qTokens = query.split(/\s+/).filter((t) => t.length >= 2);
  const searchTerms = [
    artistHint ? `${query} ${artistHint}`.trim() : query,
    ...(qTokens.length > 3 ? [qTokens.slice(0, 3).join(' ')] : []),
  ];

  try {
    let allParsed: ReturnType<typeof parseKidungWpJsonPosts> = [];
    for (const term of searchTerms) {
      const apiUrl = `https://www.kidung.com/wp-json/wp/v2/posts?search=${encodeURIComponent(term)}&per_page=5`;
      const resp = await fetch(apiUrl, {
        headers: {
          'User-Agent': BROWSER_UA,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(6000),
      });
      if (!resp.ok) continue;
      const json = (await resp.json()) as unknown[];
      allParsed = parseKidungWpJsonPosts(json);
      if (allParsed.length > 0) break;
    }

    if (allParsed.length === 0) {
      return {
        candidate: null,
        status: { sourceId: 'kidung', sourceName, sourceUrl, status: 'not_found', count: 0 },
      };
    }

    const ranked = allParsed
      .map((item) => ({
        item,
        score: scoreSongCandidate(`${query} ${artistHint}`.trim(), item),
      }))
      .sort((a, b) => b.score - a.score);

    const best = ranked[0];
    if (!best || best.score < 30) {
      return {
        candidate: null,
        status: { sourceId: 'kidung', sourceName, sourceUrl, status: 'not_found', count: 0 },
      };
    }

    const candidate = finalizeCleanCandidate(
      {
        sourceId: 'kidung',
        sourceName,
        sourceUrl: best.item.sourceUrl,
        title: best.item.title,
        artist: best.item.artist,
        category: best.item.category,
        theme: best.item.theme,
        rawLyrics: best.item.rawLyrics,
        score: best.score,
        isOffline: false,
        sources: [{ title: `Kidung.com (${best.item.artist})`, url: best.item.sourceUrl }],
      },
      db
    );

    return {
      candidate,
      status: {
        sourceId: 'kidung',
        sourceName,
        sourceUrl: candidate?.sourceUrl || sourceUrl,
        status: candidate ? 'found' : 'not_found',
        count: candidate ? 1 : 0,
      },
    };
  } catch (err) {
    return {
      candidate: null,
      status: {
        sourceId: 'kidung',
        sourceName,
        sourceUrl,
        status: 'error',
        count: 0,
        note: err instanceof Error ? err.message : 'Gagal mengakses Kidung.com',
      },
    };
  }
}

// ==================== SOURCE 3: LRCLIB.NET ====================
async function searchLrclibSource(
  query: string,
  artistHint: string,
  db: DatabaseSync
): Promise<{ candidate: LyricsSourceCandidate | null; status: LyricsSourceStatus }> {
  const sourceName = 'LRCLIB';
  const sourceUrl = 'https://lrclib.net';
  const qTokens = query.split(/\s+/).filter((t) => t.length >= 2);
  const terms = [
    artistHint ? `${query} ${artistHint}`.trim() : query,
    ...(qTokens.length > 3 ? [qTokens.slice(0, 3).join(' ')] : []),
  ];

  try {
    for (const term of terms) {
      const url = `https://lrclib.net/api/search?q=${encodeURIComponent(term)}`;
      const resp = await fetch(url, {
        headers: {
          'User-Agent': 'GENDEV-WORSHIPME/1.0 (church presentation lyrics search)',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(5500),
      });
      if (!resp.ok) continue;

      const rows = (await resp.json()) as Array<{
        id?: number;
        trackName?: string;
        name?: string;
        artistName?: string;
        instrumental?: boolean;
        plainLyrics?: string | null;
        syncedLyrics?: string | null;
      }>;
      if (!Array.isArray(rows) || rows.length === 0) continue;

      const scored = rows
        .filter((r) => !r.instrumental && (Boolean(r.plainLyrics?.trim()) || Boolean(r.syncedLyrics?.trim())))
        .map((r) => {
          const title = String(r.trackName || r.name || '').trim();
          const artist = String(r.artistName || '').trim() || artistHint || 'Tim Pujian';
          const plain =
            String(r.plainLyrics || '').trim() || stripLrcTimestamps(String(r.syncedLyrics || ''));
          const score = scoreSongCandidate(`${query} ${artistHint}`.trim(), {
            title,
            artist,
            rawLyrics: plain,
          });
          return { title, artist, plain, score };
        })
        .filter((x) => x.plain.length > 20 && x.score >= 30)
        .sort((a, b) => b.score - a.score);

      const best = scored[0];
      if (!best) continue;

      const candidate = finalizeCleanCandidate(
        {
          sourceId: 'lrclib',
          sourceName,
          sourceUrl,
          title: best.title || query,
          artist: best.artist,
          category: 'Pujian & Penyembahan',
          theme: 'Pujian & Penyembahan',
          rawLyrics: best.plain,
          score: best.score,
          isOffline: false,
          sources: [{ title: `LRCLIB (${best.artist})`, url: sourceUrl }],
        },
        db
      );

      if (candidate) {
        return {
          candidate,
          status: {
            sourceId: 'lrclib',
            sourceName,
            sourceUrl,
            status: 'found',
            count: 1,
          },
        };
      }
    }

    return {
      candidate: null,
      status: { sourceId: 'lrclib', sourceName, sourceUrl, status: 'not_found', count: 0 },
    };
  } catch (err) {
    return {
      candidate: null,
      status: {
        sourceId: 'lrclib',
        sourceName,
        sourceUrl,
        status: 'error',
        count: 0,
        note: err instanceof Error ? err.message : 'Gagal mengakses LRCLIB',
      },
    };
  }
}

// ==================== SOURCE 4: ALKITAB.APP/SONGS ====================
async function searchAlkitabAppSource(
  query: string,
  artistHint: string,
  db: DatabaseSync
): Promise<{ candidate: LyricsSourceCandidate | null; status: LyricsSourceStatus }> {
  const sourceName = 'Alkitab.app Songs';
  const sourceUrl = 'https://alkitab.app/songs';

  try {
    const candidateHits: Array<{ url: string; title: string; snippet: string }> = [];

    // Direct hymnbook route shortcut e.g. "KJ 1", "KJ 1 Haleluya Pujilah", "NKB 128"
    const hymnMatch = query.match(/\b(KJ|PKJ|NKB|KC|GB|GBL|BN|BE|KPJ|KPKA|KPKL|KPPK|KPRI|KRI|KLIK|KK|NR|NP|JB|LS)\s*[-.#]?\s*(\d+)\b/i);
    if (hymnMatch) {
      const code = hymnMatch[1].toUpperCase();
      const num = hymnMatch[2];
      candidateHits.push({
        url: `https://alkitab.app/${code}/${num}`,
        title: `${code} ${num}`,
        snippet: '',
      });
    }

    const searchResp = await fetch(
      `https://alkitab.app/songs/search?q=${encodeURIComponent(query)}`,
      {
        headers: { 'User-Agent': BROWSER_UA },
        signal: AbortSignal.timeout(7500),
      }
    );
    if (searchResp.ok) {
      const searchHtml = await searchResp.text();
      const parsedHits = parseAlkitabAppSearchHtml(searchHtml);
      for (const h of parsedHits) {
        if (!candidateHits.some((x) => x.url === h.url)) {
          candidateHits.push(h);
        }
      }
    }

    if (candidateHits.length === 0) {
      return {
        candidate: null,
        status: { sourceId: 'alkitab_app', sourceName, sourceUrl, status: 'not_found', count: 0 },
      };
    }

    const topHit = candidateHits
      .map((h) => {
        const cleanHymnTitle = h.title.replace(/^[A-Z0-9]+\s+\d+\s+/, '').trim();
        let score = scoreSongCandidate(`${query} ${artistHint}`.trim(), {
          title: cleanHymnTitle || h.title,
          rawLyrics: h.snippet || h.title,
        });
        if (hymnMatch && h.url.endsWith(`/${hymnMatch[1].toUpperCase()}/${hymnMatch[2]}`)) {
          score += 200;
        }
        return { h, score };
      })
      .sort((a, b) => b.score - a.score)[0]?.h;

    if (!topHit) {
      return {
        candidate: null,
        status: { sourceId: 'alkitab_app', sourceName, sourceUrl, status: 'not_found', count: 0 },
      };
    }

    const detailResp = await fetch(topHit.url, {
      headers: { 'User-Agent': BROWSER_UA },
      signal: AbortSignal.timeout(7000),
    });
    if (!detailResp.ok) {
      return {
        candidate: null,
        status: { sourceId: 'alkitab_app', sourceName, sourceUrl, status: 'not_found', count: 0 },
      };
    }
    const detailHtml = await detailResp.text();
    const parsedSong = parseAlkitabAppSongHtml(detailHtml, topHit.url);
    if (!parsedSong) {
      return {
        candidate: null,
        status: { sourceId: 'alkitab_app', sourceName, sourceUrl, status: 'not_found', count: 0 },
      };
    }

    const score = scoreSongCandidate(`${query} ${artistHint}`.trim(), parsedSong);
    if (!hymnMatch && score < 30) {
      return {
        candidate: null,
        status: { sourceId: 'alkitab_app', sourceName, sourceUrl, status: 'not_found', count: 0 },
      };
    }

    const candidate = finalizeCleanCandidate(
      {
        sourceId: 'alkitab_app',
        sourceName,
        sourceUrl: parsedSong.sourceUrl,
        title: parsedSong.title,
        artist: parsedSong.artist,
        category: parsedSong.category,
        theme: parsedSong.theme,
        rawLyrics: parsedSong.rawLyrics,
        score: Math.max(score, hymnMatch ? 140 : score),
        isOffline: false,
        sources: [{ title: `Alkitab.app (${parsedSong.title})`, url: parsedSong.sourceUrl }],
      },
      db
    );

    return {
      candidate,
      status: {
        sourceId: 'alkitab_app',
        sourceName,
        sourceUrl: candidate?.sourceUrl || sourceUrl,
        status: candidate ? 'found' : 'not_found',
        count: candidate ? 1 : 0,
      },
    };
  } catch (err) {
    return {
      candidate: null,
      status: {
        sourceId: 'alkitab_app',
        sourceName,
        sourceUrl,
        status: 'error',
        count: 0,
        note: err instanceof Error ? err.message : 'Gagal mengakses Alkitab.app',
      },
    };
  }
}

// ==================== SOURCE 5: UNLIMITEDWORSHIP.ORG ====================
async function searchUnlimitedWorshipSource(
  query: string,
  artistHint: string,
  db: DatabaseSync
): Promise<{ candidate: LyricsSourceCandidate | null; status: LyricsSourceStatus }> {
  const sourceName = 'UnlimitedWorship';
  const sourceUrl = 'https://unlimitedworship.org/worship-resources';
  const strippedHymnTitle = query.replace(/^(?:KJ|PKJ|NKB|KC|GB|GBL|BN|BE|KPJ|KLIK)\s*\d+\s*[-.:]?\s*/i, '').trim();
  const qTokens = (strippedHymnTitle || query).split(/\s+/).filter((t) => t.length >= 2);
  const terms = Array.from(
    new Set([
      query,
      ...(strippedHymnTitle && strippedHymnTitle !== query ? [strippedHymnTitle] : []),
      ...(qTokens.length > 2 ? [qTokens.slice(0, 2).join(' ')] : []),
    ])
  );

  try {
    let hits: ReturnType<typeof parseUnlimitedWorshipSearchHtml> = [];
    for (const term of terms) {
      const searchUrl = `https://unlimitedworship.org/search?type=1&key=${encodeURIComponent(term)}`;
      const resp = await fetch(searchUrl, {
        headers: { 'User-Agent': BROWSER_UA },
        signal: AbortSignal.timeout(7500),
      });
      if (!resp.ok) continue;
      const html = await resp.text();
      hits = parseUnlimitedWorshipSearchHtml(html);
      if (hits.length > 0) break;
    }

    if (hits.length === 0) {
      return {
        candidate: null,
        status: { sourceId: 'unlimited_worship', sourceName, sourceUrl, status: 'not_found', count: 0 },
      };
    }

    const bestHit = hits
      .map((h) => {
        const slugTitle = h.url.split('/').pop()?.replace(/-/g, ' ') || '';
        return {
          h,
          score: scoreSongCandidate(`${query} ${artistHint}`.trim(), {
            title: slugTitle,
            rawLyrics: h.previewText,
          }),
        };
      })
      .sort((a, b) => b.score - a.score)[0];

    if (!bestHit || bestHit.score < 30) {
      return {
        candidate: null,
        status: { sourceId: 'unlimited_worship', sourceName, sourceUrl, status: 'not_found', count: 0 },
      };
    }

    const detailResp = await fetch(bestHit.h.url, {
      headers: { 'User-Agent': BROWSER_UA },
      signal: AbortSignal.timeout(7000),
    });
    if (!detailResp.ok) {
      return {
        candidate: null,
        status: { sourceId: 'unlimited_worship', sourceName, sourceUrl, status: 'not_found', count: 0 },
      };
    }

    const detailHtml = await detailResp.text();
    const parsedSong = parseUnlimitedWorshipSongHtml(detailHtml, bestHit.h.url);
    if (!parsedSong) {
      return {
        candidate: null,
        status: { sourceId: 'unlimited_worship', sourceName, sourceUrl, status: 'not_found', count: 0 },
      };
    }

    const score = scoreSongCandidate(`${query} ${artistHint}`.trim(), parsedSong);
    const candidate = finalizeCleanCandidate(
      {
        sourceId: 'unlimited_worship',
        sourceName,
        sourceUrl: parsedSong.sourceUrl,
        title: parsedSong.title,
        artist: parsedSong.artist,
        category: parsedSong.category,
        theme: parsedSong.theme,
        rawLyrics: parsedSong.rawLyrics,
        score,
        isOffline: false,
        sources: [{ title: `UnlimitedWorship (${parsedSong.title})`, url: parsedSong.sourceUrl }],
      },
      db
    );

    return {
      candidate,
      status: {
        sourceId: 'unlimited_worship',
        sourceName,
        sourceUrl: candidate?.sourceUrl || sourceUrl,
        status: candidate ? 'found' : 'not_found',
        count: candidate ? 1 : 0,
      },
    };
  } catch (err) {
    return {
      candidate: null,
      status: {
        sourceId: 'unlimited_worship',
        sourceName,
        sourceUrl,
        status: 'error',
        count: 0,
        note: err instanceof Error ? err.message : 'Gagal mengakses UnlimitedWorship',
      },
    };
  }
}

// ==================== SOURCE 6: GOOGLE STUDIO AI + GOOGLE SEARCH GROUNDING ====================
async function searchGoogleAiSource(
  query: string,
  artistHint: string,
  ai: GoogleGenAI | null,
  activeModel: string,
  db: DatabaseSync
): Promise<{ candidate: LyricsSourceCandidate | null; status: LyricsSourceStatus }> {
  const sourceName = `Google AI Search (${activeModel})`;
  const sourceUrl = 'https://www.google.com/search';
  if (!ai) {
    return {
      candidate: null,
      status: {
        sourceId: 'google_ai',
        sourceName: 'Google AI Search',
        sourceUrl,
        status: 'skipped',
        count: 0,
        note: 'GEMINI_API_KEY belum aktif',
      },
    };
  }

  const searchTarget = artistHint ? `${query} - ${artistHint}` : query;
  const sources: Array<{ title: string; url: string }> = [];
  let parsed: {
    title?: string;
    artist?: string;
    category?: string;
    theme?: string;
    rawLyrics?: string;
  } = {};

  try {
    const searchResp = await withTimeout(
      ai.models.generateContent({
        model: activeModel,
        contents: `Cari lirik lagu rohani / pujian penyembahan Kristen secara online untuk: "${searchTarget}".
Gunakan Google Search agar liriknya akurat sesuai lagu aslinya.

FORMAT OUTPUT WAJIB (tulis persis dengan header berikut, tanpa markdown code fence):
TITLE: <Judul Lagu Resmi>
ARTIST: <Nama Penyanyi / Tim Pujian / Kidung>
CATEGORY: Pujian & Penyembahan
THEME: <Tema singkat>
LYRICS:
<baris kalimat lirik 1>
<baris kalimat lirik 2>
<baris kalimat lirik 3>

ATURAN KETAT:
- Tuliskan HANYA lirik per BARIS kalimatnya (1 frasa/kalimat singkat per baris, bukan paragraf panjang).
- DILARANG menuliskan label apapun selain lirik seperti Chorus, Bait, Verse, Reff, Bridge, Intro, Outro!
- JANGAN ADA PENGULANGAN seksi! Bagian yang sama ditulis SATU KALI SAJA.
- Hapus chord gitar, tanda (2x), dan "Ulangi Reff".`,
        config: {
          ...buildLowThinkingConfig(activeModel),
          tools: [{ googleSearch: {} }],
        },
      }),
      9500
    );

    const groundingChunks =
      (
        searchResp.candidates?.[0]?.groundingMetadata as
          | { groundingChunks?: Array<{ web?: { title?: string; uri?: string } }> }
          | undefined
      )?.groundingChunks ?? [];
    for (const c of groundingChunks) {
      if (c.web?.uri && sources.length < 4) {
        sources.push({
          title: c.web.title || 'Google Search',
          url: c.web.uri,
        });
      }
    }
    parsed = parseDelimitedLyricsOutput(searchResp.text || '');
  } catch {
    // Fall back to structured non-grounding Gemini call below
  }

  if (!parsed.rawLyrics || parsed.rawLyrics.trim().length < 20) {
    try {
      const jsonResp = await withTimeout(
        ai.models.generateContent({
          model: activeModel,
          contents: `Tuliskan lirik lengkap lagu rohani / pujian Kristen "${searchTarget}" per BARIS kalimatnya untuk proyektor gereja EasyWorship.
ATURAN WAJIB:
- Tuliskan HANYA lirik murni satu frasa/kalimat per baris (jangan paragraf).
- DILARANG menuliskan kata/tag Chorus, Bait, Verse, Reff, Bridge, Pre-Chorus, Intro, atau Outro.
- JANGAN ADA PENGULANGAN seksi (tanpa "2x" atau "Ulangi Reff") dan hapus semua chord gitar.
- Jika lagu benar-benar tidak dikenal, kosongkan field "rawLyrics".`,
          config: {
            ...buildLowThinkingConfig(activeModel),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                artist: { type: Type.STRING },
                category: { type: Type.STRING },
                theme: { type: Type.STRING },
                rawLyrics: { type: Type.STRING },
              },
            },
          },
        }),
        7500
      );
      const fb = safeJsonParse<typeof parsed>(jsonResp.text, {});
      if (fb.rawLyrics && fb.rawLyrics.trim().length >= 20) {
        parsed = fb;
      }
    } catch {
      // Ignore AI timeout/error so other web/offline sources still succeed cleanly
    }
  }

  if (!parsed.rawLyrics || parsed.rawLyrics.trim().length < 15) {
    return {
      candidate: null,
      status: {
        sourceId: 'google_ai',
        sourceName,
        sourceUrl,
        status: 'not_found',
        count: 0,
      },
    };
  }

  const title = parsed.title?.trim() || query;
  const artist = parsed.artist?.trim() || artistHint || 'Tim Pujian';
  const primaryUrl = sources[0]?.url || sourceUrl;
  const score = scoreSongCandidate(`${query} ${artistHint}`.trim(), {
    title,
    artist,
    rawLyrics: parsed.rawLyrics,
  });

  const candidate = finalizeCleanCandidate(
    {
      sourceId: 'google_ai',
      sourceName,
      sourceUrl: primaryUrl,
      title,
      artist,
      category: parsed.category?.trim() || 'Pujian & Penyembahan',
      theme: parsed.theme?.trim() || 'Pujian & Penyembahan',
      rawLyrics: parsed.rawLyrics,
      score,
      isOffline: false,
      sources: sources.length > 0 ? sources : [{ title: sourceName, url: '' }],
    },
    db
  );

  return {
    candidate,
    status: {
      sourceId: 'google_ai',
      sourceName,
      sourceUrl: candidate?.sourceUrl || sourceUrl,
      status: candidate ? 'found' : 'not_found',
      count: candidate ? 1 : 0,
      note: sources.length > 0 ? `${sources.length} tautan Google Search` : undefined,
    },
  };
}

// ==================== OPTIONAL LOCAL USER LIBRARY FALLBACK ====================
function searchLocalLibraryFallback(
  query: string,
  db: DatabaseSync
): LyricsSourceCandidate | null {
  try {
    const qLower = query.toLowerCase();
    const row = db
      .prepare(
        `SELECT id, title, artist, category, theme, raw_lyrics
         FROM songs
         WHERE LOWER(title) LIKE ? OR LOWER(raw_lyrics) LIKE ?
         LIMIT 1`
      )
      .get(`%${qLower}%`, `%${qLower}%`) as
      | { id: string; title: string; artist: string; category: string; theme: string; raw_lyrics: string }
      | undefined;

    if (!row) return null;
    return finalizeCleanCandidate(
      {
        sourceId: 'local',
        sourceName: 'Database Lagu Lokal',
        sourceUrl: '',
        title: row.title,
        artist: row.artist || 'Tim Pujian',
        category: row.category || 'Pujian & Penyembahan',
        theme: row.theme || 'Pujian & Penyembahan',
        rawLyrics: row.raw_lyrics,
        score: scoreSongCandidate(query, {
          title: row.title,
          artist: row.artist,
          rawLyrics: row.raw_lyrics,
        }),
        isOffline: true,
        sources: [{ title: 'Database Lagu Lokal', url: '' }],
      },
      db
    );
  } catch {
    return null;
  }
}

export async function searchLyricsAcrossAllSources(
  params: MultiSourceLyricsSearchParams
): Promise<MultiSourceLyricsSearchResult | null> {
  const cleanedQuery = normalizeQueryForLyricsSearch(params.query) || params.query.trim();
  const artistHint = (params.artistHint || '').trim();
  if (!cleanedQuery) return null;

  const includeGoogleAi = params.includeGoogleAi ?? true;

  // Query all 6 requested sources concurrently so operators see every available result
  const depmusRes = searchDepmusOfflineSource(cleanedQuery, artistHint, params.db);
  const [kidungRes, lrclibRes, alkitabRes, uwRes, googleAiRes] = await Promise.all([
    searchKidungSource(cleanedQuery, artistHint, params.db),
    searchLrclibSource(cleanedQuery, artistHint, params.db),
    searchAlkitabAppSource(cleanedQuery, artistHint, params.db),
    searchUnlimitedWorshipSource(cleanedQuery, artistHint, params.db),
    includeGoogleAi
      ? searchGoogleAiSource(cleanedQuery, artistHint, params.ai, params.activeModel, params.db)
      : Promise.resolve({
          candidate: null,
          status: {
            sourceId: 'google_ai' as const,
            sourceName: 'Google AI Search',
            sourceUrl: 'https://www.google.com/search',
            status: 'skipped' as const,
            count: 0,
          },
        }),
  ]);

  const sourceStatuses: LyricsSourceStatus[] = [
    depmusRes.status,
    kidungRes.status,
    lrclibRes.status,
    googleAiRes.status,
    alkitabRes.status,
    uwRes.status,
  ];

  const rawCandidates = [
    depmusRes.candidate,
    kidungRes.candidate,
    lrclibRes.candidate,
    googleAiRes.candidate,
    alkitabRes.candidate,
    uwRes.candidate,
  ].filter((c): c is LyricsSourceCandidate => Boolean(c));

  if (rawCandidates.length === 0) {
    const localCandidate = searchLocalLibraryFallback(cleanedQuery, params.db);
    if (!localCandidate) return null;
    rawCandidates.push(localCandidate);
  }

  // Sort candidates by match relevance score descending
  const candidates = [...rawCandidates].sort((a, b) => b.score - a.score);
  const primary = candidates[0];

  return {
    query: cleanedQuery,
    offlineFallback: candidates.every((c) => c.isOffline),
    title: primary.title,
    artist: primary.artist,
    category: primary.category,
    theme: primary.theme,
    rawLyrics: primary.rawLyrics,
    removedDuplicates: primary.removedDuplicates,
    sources: primary.sources,
    existingSongId: primary.existingSongId ?? null,
    recommendedSourceId: primary.sourceId,
    candidates,
    sourceStatuses,
  };
}
