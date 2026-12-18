import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { PresentationHub } from './realtime.js';
import { resolveGeminiApiKey } from './aiRoutes.js';
import { DEFAULT_SETTINGS, hashToken } from './db.js';
import { generateSlidesFromLyrics } from '../src/utils/dynamicLyrics.js';
import {
  BIBLE_BOOKS,
  formatParsedBibleRef,
  parseAndValidateBibleImport,
  parseIndonesianBibleVoiceQuery,
} from '../src/utils/bibleEngine.js';
import {
  ensureChapterCachedFromAlkitabApi,
  resolveBibleReferenceFromDbOrApi,
  searchEmbeddedTbByKeywords,
  syncEntireBookFromAlkitabApi,
} from './alkitabApi.js';
import type { AppSettings, PlaylistItem, YouTubeVideoItem } from '../src/types/index.js';
import {
  buildYouTubeWatchUrl,
  extractYouTubeVideoId,
  getYouTubeThumbnailUrl,
  resolveYouTubeDirectStream,
} from '../src/utils/youtube.js';

const ALLOWED_MEDIA_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.bmp',
  '.mp4',
  '.webm',
  '.mov',
  '.mkv',
  '.mp3',
  '.wav',
  '.ogg',
  '.m4a',
  '.flac',
  '.aac',
]);

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getLocalLanIps(): string[] {
  const nets = os.networkInterfaces();
  const ips: string[] = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips.length > 0 ? ips : ['127.0.0.1'];
}

function safeResolveInDir(baseDir: string, unsafeFilename: string): string | null {
  const cleanName = path.basename(unsafeFilename).replace(/[^a-zA-Z0-9._-]/g, '_');
  if (!cleanName || cleanName === '.' || cleanName === '..') return null;
  const resolved = path.resolve(baseDir, cleanName);
  if (!resolved.startsWith(baseDir + path.sep)) return null;
  return resolved;
}

export function createApiRouter(db: DatabaseSync, hub: PresentationHub): express.Router {
  const router = express.Router();

  const mediaUploadDir = path.resolve(process.cwd(), 'public/uploads');
  const generatedMediaDir = path.resolve(process.cwd(), 'public/generated');
  const backupDir = path.resolve(process.cwd(), 'data/backups');
  fs.mkdirSync(mediaUploadDir, { recursive: true });
  fs.mkdirSync(generatedMediaDir, { recursive: true });
  fs.mkdirSync(backupDir, { recursive: true });

  router.get('/health', (_req, res) => {
    const songCount = (db.prepare('SELECT COUNT(*) as c FROM songs').get() as { c: number }).c;
    const verseCount = (db.prepare('SELECT COUNT(*) as c FROM bible_verses').get() as { c: number }).c;
    const mediaCount = (db.prepare('SELECT COUNT(*) as c FROM media_items').get() as { c: number }).c;
    const serviceCount = (db.prepare('SELECT COUNT(*) as c FROM worship_services').get() as { c: number }).c;
    res.json({
      status: 'ok',
      offlineReady: true,
      counts: { songCount, verseCount, mediaCount, serviceCount },
      geminiConfigured: Boolean(resolveGeminiApiKey()),
    });
  });

  // ==================== SONGS & SMART LYRICS SEARCH ====================
  router.get('/songs', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';

    let rows: Array<Record<string, unknown>> = [];
    if (q) {
      // Build safe FTS5 prefix query
      const tokens = q
        .replace(/[^\w\s-]/g, ' ')
        .split(/\s+/)
        .filter(Boolean)
        .map((t) => `"${t}"*`);

      if (tokens.length > 0) {
        try {
          rows = db
            .prepare(
              `SELECT s.* FROM songs s
               JOIN songs_fts f ON s.rowid = f.rowid
               WHERE songs_fts MATCH ?
               ORDER BY rank LIMIT 100`
            )
            .all(tokens.join(' AND ')) as Array<Record<string, unknown>>;
        } catch {
          rows = [];
        }
      }
      if (rows.length === 0) {
        const like = `%${q}%`;
        rows = db
          .prepare(
            `SELECT * FROM songs
             WHERE title LIKE ? OR artist LIKE ? OR theme LIKE ? OR raw_lyrics LIKE ?
             ORDER BY updated_at DESC LIMIT 100`
          )
          .all(like, like, like, like) as Array<Record<string, unknown>>;
      }
    } else if (category && category !== 'Semua') {
      rows = db
        .prepare('SELECT * FROM songs WHERE category = ? ORDER BY updated_at DESC')
        .all(category) as Array<Record<string, unknown>>;
    } else {
      rows = db.prepare('SELECT * FROM songs ORDER BY updated_at DESC').all() as Array<Record<string, unknown>>;
    }

    res.json(
      rows.map((r) => {
        let parsedCues = null;
        if (r.cues_json) {
          try {
            parsedCues = JSON.parse(String(r.cues_json));
          } catch {
            parsedCues = null;
          }
        }
        return {
          id: r.id,
          title: r.title,
          artist: r.artist,
          author: r.author,
          year: r.year,
          language: r.language,
          category: r.category,
          theme: r.theme,
          notes: r.notes,
          rawLyrics: r.raw_lyrics,
          slides: JSON.parse(String(r.slides_json || '[]')),
          cues: parsedCues,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        };
      })
    );
  });

  router.post('/songs', (req, res) => {
    const body = req.body ?? {};
    if (!body.title || !body.rawLyrics) {
      res.status(400).json({ error: 'Judul lagu dan lirik wajib diisi.' });
      return;
    }
    const id = body.id || `song-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const slides = Array.isArray(body.slides) && body.slides.length > 0
      ? body.slides
      : generateSlidesFromLyrics(String(body.rawLyrics), body.displayMode || 'single_line');
    const cuesJson = body.cues ? JSON.stringify(body.cues) : null;

    db.prepare(
      `INSERT INTO songs (id, title, artist, author, year, language, category, theme, notes, raw_lyrics, slides_json, cues_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      String(body.title),
      String(body.artist || ''),
      String(body.author || ''),
      body.year ? Number(body.year) : null,
      String(body.language || 'Indonesia'),
      String(body.category || 'Pujian & Penyembahan'),
      String(body.theme || ''),
      String(body.notes || ''),
      String(body.rawLyrics),
      JSON.stringify(slides),
      cuesJson,
      now,
      now
    );
    res.status(201).json({ id, createdAt: now, updatedAt: now, slides, cues: body.cues ?? null });
  });

  router.put('/songs/:id', (req, res) => {
    const { id } = req.params;
    const body = req.body ?? {};
    const existing = db.prepare('SELECT * FROM songs WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Lagu tidak ditemukan.' });
      return;
    }
    const now = new Date().toISOString();
    const rawLyrics = body.rawLyrics !== undefined ? String(body.rawLyrics) : String(existing.raw_lyrics || '');
    const slides = Array.isArray(body.slides) && body.slides.length > 0
      ? body.slides
      : body.rawLyrics !== undefined || body.displayMode !== undefined
      ? generateSlidesFromLyrics(rawLyrics, body.displayMode || 'single_line')
      : JSON.parse(String(existing.slides_json || '[]'));

    const cuesJson =
      body.cues === undefined
        ? (existing.cues_json !== undefined ? (existing.cues_json as string | null) : null)
        : body.cues === null
        ? null
        : JSON.stringify(body.cues);

    db.prepare(
      `UPDATE songs SET
        title = ?, artist = ?, author = ?, year = ?, language = ?,
        category = ?, theme = ?, notes = ?, raw_lyrics = ?, slides_json = ?, cues_json = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      body.title !== undefined ? String(body.title) : String(existing.title || ''),
      body.artist !== undefined ? String(body.artist) : String(existing.artist || ''),
      body.author !== undefined ? String(body.author) : String(existing.author || ''),
      body.year !== undefined ? (body.year ? Number(body.year) : null) : (existing.year != null ? Number(existing.year) : null),
      body.language !== undefined ? String(body.language) : String(existing.language || 'Indonesia'),
      body.category !== undefined ? String(body.category) : String(existing.category || 'Pujian & Penyembahan'),
      body.theme !== undefined ? String(body.theme) : String(existing.theme || ''),
      body.notes !== undefined ? String(body.notes) : String(existing.notes || ''),
      rawLyrics,
      JSON.stringify(slides),
      cuesJson,
      now,
      id
    );
    let parsedCues = null;
    if (cuesJson) {
      try {
        parsedCues = JSON.parse(cuesJson);
      } catch {
        parsedCues = null;
      }
    }
    res.json({ id, updatedAt: now, slides, cues: parsedCues });
  });

  router.delete('/songs/:id', (req, res) => {
    db.prepare('DELETE FROM songs WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  router.post('/songs/bulk-delete', (req, res) => {
    const rawIds = req.body?.ids;
    if (!Array.isArray(rawIds)) {
      res.status(400).json({ error: 'Daftar ID lagu tidak valid.' });
      return;
    }
    const ids = Array.from(
      new Set(rawIds.map((v) => String(v || '').trim()).filter(Boolean))
    );
    if (ids.length === 0) {
      res.json({ ok: true, deletedCount: 0 });
      return;
    }
    const stmt = db.prepare('DELETE FROM songs WHERE id = ?');
    let deletedCount = 0;
    db.exec('BEGIN');
    try {
      for (const id of ids) {
        const info = stmt.run(id);
        deletedCount += Number(info.changes || 0);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal menghapus lagu terpilih.' });
      return;
    }
    res.json({ ok: true, deletedCount });
  });

  router.post('/songs/import', (req, res) => {
    const rawSongs = Array.isArray(req.body?.songs) ? req.body.songs : [];
    const skipDuplicates = req.body?.skipDuplicates !== false;
    const displayMode = String(req.body?.displayMode || 'single_line');
    if (rawSongs.length === 0) {
      res.status(400).json({ error: 'Tidak ada lagu yang dapat diimpor.' });
      return;
    }

    const normalizeTitle = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, '');
    const existingRows = db.prepare('SELECT id, title FROM songs').all() as Array<{ id: string; title: string }>;
    const existingTitles = new Set(existingRows.map((r) => normalizeTitle(r.title)));
    const existingIds = new Set(existingRows.map((r) => r.id));

    const stmt = db.prepare(
      `INSERT INTO songs (id, title, artist, author, year, language, category, theme, notes, raw_lyrics, slides_json, cues_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const now = new Date().toISOString();
    let importedCount = 0;
    let skippedCount = 0;
    const importedIds: string[] = [];

    db.exec('BEGIN');
    try {
      for (const entry of rawSongs) {
        if (!entry || typeof entry !== 'object') {
          skippedCount += 1;
          continue;
        }
        const item = entry as Record<string, unknown>;
        const title = String(item.title || '').trim();
        const rawLyrics = String(item.rawLyrics || item.raw_lyrics || '').trim();
        if (!title || !rawLyrics) {
          skippedCount += 1;
          continue;
        }

        const titleKey = normalizeTitle(title);
        if (skipDuplicates && titleKey && existingTitles.has(titleKey)) {
          skippedCount += 1;
          continue;
        }

        let id = `song-${crypto.randomUUID().slice(0, 8)}`;
        while (existingIds.has(id)) {
          id = `song-${crypto.randomUUID().slice(0, 8)}`;
        }
        existingIds.add(id);
        if (titleKey) existingTitles.add(titleKey);

        const slides =
          Array.isArray(item.slides) && item.slides.length > 0
            ? item.slides
            : generateSlidesFromLyrics(rawLyrics, displayMode as 'single_line');
        const cuesJson = item.cues && typeof item.cues === 'object' ? JSON.stringify(item.cues) : null;

        stmt.run(
          id,
          title,
          String(item.artist || ''),
          String(item.author || ''),
          typeof item.year === 'number' && Number.isFinite(item.year) ? item.year : null,
          String(item.language || 'Indonesia'),
          String(item.category || 'Pujian & Penyembahan'),
          String(item.theme || ''),
          String(item.notes || ''),
          rawLyrics,
          JSON.stringify(slides),
          cuesJson,
          now,
          now
        );
        importedCount += 1;
        importedIds.push(id);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal mengimpor lagu.' });
      return;
    }

    res.status(201).json({ ok: true, importedCount, skippedCount, importedIds });
  });

  // ==================== BIBLE SYSTEM ====================
  router.get('/bible/versions', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT v.*, (SELECT COUNT(*) FROM bible_verses bv WHERE bv.version_id = v.id) as verse_count
         FROM bible_versions v ORDER BY v.is_default DESC, v.created_at ASC`
      )
      .all() as Array<Record<string, unknown>>;

    res.json(
      rows.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        language: r.language,
        copyright: r.copyright,
        sourceInfo: r.source_info,
        isDefault: Boolean(r.is_default),
        verseCount: Math.max(Number(r.verse_count || 0), r.id === 'tb-id' ? 31102 : 0),
        createdAt: r.created_at,
      }))
    );
  });

  router.post('/bible/versions/default', (req, res) => {
    const { versionId } = req.body ?? {};
    if (!versionId) {
      res.status(400).json({ error: 'versionId wajib diisi.' });
      return;
    }
    const targetId = String(versionId);
    const exists = db.prepare('SELECT id FROM bible_versions WHERE id = ?').get(targetId) as
      | { id: string }
      | undefined;
    if (!exists) {
      res.status(404).json({ error: 'Versi Alkitab tidak ditemukan.' });
      return;
    }
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE bible_versions SET is_default = 0').run();
      db.prepare('UPDATE bible_versions SET is_default = 1 WHERE id = ?').run(targetId);
      db.exec('COMMIT');
      res.json({ ok: true });
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal mengubah versi Alkitab default.' });
    }
  });

  router.delete('/bible/versions/:id', (req, res) => {
    const { id } = req.params;
    const version = db.prepare('SELECT is_default FROM bible_versions WHERE id = ?').get(id) as
      | { is_default: number }
      | undefined;
    if (!version) {
      res.status(404).json({ error: 'Versi Alkitab tidak ditemukan.' });
      return;
    }
    const total = (db.prepare('SELECT COUNT(*) as c FROM bible_versions').get() as { c: number }).c;
    if (total <= 1) {
      res.status(400).json({ error: 'Minimal satu versi Alkitab harus tetap tersedia.' });
      return;
    }
    db.prepare('DELETE FROM bible_versions WHERE id = ?').run(id);
    if (version.is_default) {
      db.prepare('UPDATE bible_versions SET is_default = 1 WHERE id = (SELECT id FROM bible_versions LIMIT 1)').run();
    }
    res.json({ ok: true });
  });

  router.get('/bible/verses', async (req, res) => {
    const versionId = String(req.query.versionId || 'tb-id');
    const bookName = req.query.bookName ? String(req.query.bookName) : '';
    const chapter = req.query.chapter ? Number(req.query.chapter) : null;

    if (bookName && chapter && Number.isInteger(chapter) && chapter > 0) {
      await ensureChapterCachedFromAlkitabApi(db, versionId, bookName, chapter);
    }

    let rows: Array<Record<string, unknown>> = [];
    if (bookName && chapter) {
      rows = db
        .prepare(
          `SELECT bv.*, ver.code as version_code FROM bible_verses bv
           JOIN bible_versions ver ON bv.version_id = ver.id
           WHERE bv.version_id = ? AND bv.book_name = ? AND bv.chapter = ?
           ORDER BY bv.verse ASC`
        )
        .all(versionId, bookName, chapter) as Array<Record<string, unknown>>;
    } else if (bookName) {
      rows = db
        .prepare(
          `SELECT bv.*, ver.code as version_code FROM bible_verses bv
           JOIN bible_versions ver ON bv.version_id = ver.id
           WHERE bv.version_id = ? AND bv.book_name = ?
           ORDER BY bv.chapter ASC, bv.verse ASC`
        )
        .all(versionId, bookName) as Array<Record<string, unknown>>;
    } else {
      rows = db
        .prepare(
          `SELECT bv.*, ver.code as version_code FROM bible_verses bv
           JOIN bible_versions ver ON bv.version_id = ver.id
           WHERE bv.version_id = ?
           ORDER BY bv.book_number ASC, bv.chapter ASC, bv.verse ASC LIMIT 200`
        )
        .all(versionId) as Array<Record<string, unknown>>;
    }

    res.json(
      rows.map((r) => ({
        id: r.id,
        versionId: r.version_id,
        versionCode: r.version_code,
        testament: r.testament,
        bookNumber: r.book_number,
        bookName: r.book_name,
        chapter: r.chapter,
        verse: r.verse,
        text: r.text,
      }))
    );
  });

  router.post('/bible/sync-book', async (req, res) => {
    const versionId = String(req.body?.versionId || 'tb-id');
    const bookName = String(req.body?.bookName || '').trim();
    if (!bookName) {
      res.status(400).json({ error: 'Nama kitab wajib diisi.' });
      return;
    }
    const result = await syncEntireBookFromAlkitabApi(db, versionId, bookName);
    if (result.chaptersTotal === 0) {
      res.status(400).json({ error: `Kitab "${bookName}" tidak dikenal.` });
      return;
    }
    res.json({
      ok: true,
      versionId,
      ...result,
      source: 'sonnylazuardi/alkitab-api (alkitab.mobi)',
    });
  });

  router.get('/bible/compare', async (req, res) => {
    const bookName = String(req.query.bookName || 'Yohanes');
    const chapter = Number(req.query.chapter || 3);
    const verse = Number(req.query.verse || 16);

    // Ensure TB, BIS, and KJV are hydrated for side-by-side comparison
    await Promise.all([
      ensureChapterCachedFromAlkitabApi(db, 'tb-id', bookName, chapter),
      ensureChapterCachedFromAlkitabApi(db, 'bis-id', bookName, chapter),
      ensureChapterCachedFromAlkitabApi(db, 'kjv-en', bookName, chapter),
    ]);

    const rows = db
      .prepare(
        `SELECT bv.*, ver.code as version_code, ver.name as version_name
         FROM bible_verses bv
         JOIN bible_versions ver ON bv.version_id = ver.id
         WHERE bv.book_name = ? AND bv.chapter = ? AND bv.verse = ?`
      )
      .all(bookName, chapter, verse) as Array<Record<string, unknown>>;

    res.json(
      rows.map((r) => ({
        id: r.id,
        versionId: r.version_id,
        versionCode: r.version_code,
        versionName: r.version_name,
        bookName: r.book_name,
        chapter: r.chapter,
        verse: r.verse,
        text: r.text,
      }))
    );
  });

  router.get('/bible/search', async (req, res) => {
    const q = String(req.query.q || '').trim();
    const versionId = req.query.versionId ? String(req.query.versionId) : '';
    if (!q) {
      res.json([]);
      return;
    }

    const parsed = parseIndonesianBibleVoiceQuery(q);
    let rows: Array<Record<string, unknown>> = [];

    if (parsed.intent === 'reference' && parsed.bookName && parsed.chapter) {
      const resolved = await resolveBibleReferenceFromDbOrApi(db, parsed, versionId);
      rows = resolved.rows as unknown as Array<Record<string, unknown>>;
    }

    if (rows.length === 0 && parsed.intent !== 'reference') {
      const tokens = parsed.searchQuery
        .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 2 && !['sebagai', 'yang', 'dalam', 'tentang', 'pada'].includes(w.toLowerCase()))
        .map((t) => `"${t}"*`);

      if (tokens.length > 0) {
        try {
          const prioritizeBibleRows = (input: Array<Record<string, unknown>>, qStr: string, maxRows = 50) => {
            const qLower = qStr.toLowerCase().trim();
            const devotionalBooks = new Set([19, 20, 23, 40, 43, 45, 50]);
            return input
              .map((row, idx) => {
                const txt = String(row.text || '').toLowerCase();
                let bonus = 0;
                if (qLower.length >= 3 && txt.includes(qLower)) bonus += 8;
                if (devotionalBooks.has(Number(row.book_number))) bonus += 6;
                if (Number(row.book_number) === 19 && Number(row.chapter) === 23) bonus += 4;
                return { row, score: bonus - idx * 0.08 };
              })
              .sort((a, b) => b.score - a.score)
              .slice(0, maxRows)
              .map((x) => x.row);
          };

          const ftsStmt = db.prepare(
            `SELECT bv.*, ver.code as version_code FROM bible_verses bv
             JOIN bible_verses_fts f ON bv.id = f.rowid
             JOIN bible_versions ver ON bv.version_id = ver.id
             WHERE bible_verses_fts MATCH ? ${versionId ? 'AND bv.version_id = ?' : ''}
             ORDER BY rank LIMIT 150`
          );
          if (tokens.length > 1) {
            rows = ftsStmt.all(
              ...(versionId ? [tokens.join(' AND '), versionId] : [tokens.join(' AND ')])
            ) as Array<Record<string, unknown>>;
          }
          if (rows.length < 15) {
            const orRows = ftsStmt.all(
              ...(versionId ? [tokens.join(' OR '), versionId] : [tokens.join(' OR ')])
            ) as Array<Record<string, unknown>>;
            const seen = new Set(rows.map((r) => `${r.version_id}:${r.book_name}:${r.chapter}:${r.verse}`));
            for (const orRow of orRows) {
              const key = `${orRow.version_id}:${orRow.book_name}:${orRow.chapter}:${orRow.verse}`;
              if (!seen.has(key)) {
                seen.add(key);
                rows.push(orRow);
              }
              if (rows.length >= 150) break;
            }
          }
          rows = prioritizeBibleRows(rows, parsed.searchQuery, 50);
        } catch {
          rows = [];
        }
      }
      if (rows.length === 0) {
        const like = `%${parsed.searchQuery}%`;
        rows = db
          .prepare(
            `SELECT bv.*, ver.code as version_code FROM bible_verses bv
             JOIN bible_versions ver ON bv.version_id = ver.id
             WHERE (bv.text LIKE ? OR bv.book_name LIKE ?) ${versionId ? 'AND bv.version_id = ?' : ''}
             LIMIT 50`
          )
          .all(...(versionId ? [like, like, versionId] : [like, like])) as Array<Record<string, unknown>>;
      }
      if (rows.length < 15 && (!versionId || versionId === 'tb-id')) {
        const embeddedMatches = searchEmbeddedTbByKeywords(parsed.searchQuery, 50);
        const seen = new Set(rows.map((r) => `${r.book_name}:${r.chapter}:${r.verse}`));
        for (const em of embeddedMatches) {
          const key = `${em.book_name}:${em.chapter}:${em.verse}`;
          if (!seen.has(key)) {
            seen.add(key);
            rows.push(em as unknown as Record<string, unknown>);
          }
          if (rows.length >= 50) break;
        }
      }
    }

    res.json(
      rows.map((r) => ({
        id: r.id,
        versionId: r.version_id,
        versionCode: r.version_code,
        testament: r.testament,
        bookNumber: r.book_number,
        bookName: r.book_name,
        chapter: r.chapter,
        verse: r.verse,
        text: r.text,
      }))
    );
  });

  // Bible Import Wizard — Step 1: Validate & Preview
  router.post('/bible/import/validate', (req, res) => {
    const { filename = 'bible.txt', content = '' } = req.body ?? {};
    if (!content || typeof content !== 'string') {
      res.status(400).json({ error: 'Konten file Alkitab kosong.' });
      return;
    }
    const { report } = parseAndValidateBibleImport(String(filename), content);
    res.json(report);
  });

  // Bible Import Wizard — Step 2: Commit non-destructively to SQLite
  router.post('/bible/import/commit', (req, res) => {
    const { filename = 'bible.txt', content = '', code, name, language, copyright, sourceInfo } = req.body ?? {};
    if (!content || !code || !name || !language) {
      res.status(400).json({ error: 'Kode, nama terjemahan, bahasa, dan konten file wajib diisi.' });
      return;
    }
    const { report, verses } = parseAndValidateBibleImport(String(filename), String(content));
    if (verses.length === 0) {
      res.status(400).json({ error: 'Tidak ada ayat valid yang dapat diimpor dari file ini.', report });
      return;
    }

    const versionId = `ver-${String(code).toLowerCase().replace(/[^a-z0-9]/g, '')}-${crypto.randomUUID().slice(0, 4)}`;
    const now = new Date().toISOString();

    db.exec('BEGIN');
    try {
      db.prepare(
        `INSERT INTO bible_versions (id, code, name, language, copyright, source_info, is_default, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
      ).run(
        versionId,
        String(code).toUpperCase().slice(0, 16),
        String(name),
        String(language),
        String(copyright || ''),
        String(sourceInfo || 'Manual User Import'),
        now
      );

      const insertStmt = db.prepare(
        `INSERT INTO bible_verses (version_id, testament, book_number, book_name, chapter, verse, text)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      for (const v of verses) {
        insertStmt.run(versionId, v.testament, v.bookNumber, v.bookName, v.chapter, v.verse, v.text);
      }
      db.exec('COMMIT');
      res.status(201).json({ versionId, importedVerses: verses.length, report });
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal menyimpan impor Alkitab.' });
    }
  });

  router.get('/bible/bookmarks', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT bm.*, bv.text FROM bible_bookmarks bm
         LEFT JOIN bible_verses bv ON bv.version_id = bm.version_id AND bv.book_name = bm.book_name AND bv.chapter = bm.chapter AND bv.verse = bm.verse
         ORDER BY bm.created_at DESC`
      )
      .all() as Array<Record<string, unknown>>;
    res.json(
      rows.map((r) => ({
        id: r.id,
        versionId: r.version_id,
        bookName: r.book_name,
        chapter: r.chapter,
        verse: r.verse,
        highlightColor: r.highlight_color,
        note: r.note,
        text: r.text || '',
        createdAt: r.created_at,
      }))
    );
  });

  router.post('/bible/bookmarks', (req, res) => {
    const { versionId = 'tb-id', bookName, chapter, verse, highlightColor = '#7c3aed', note = '' } = req.body ?? {};
    if (!bookName || !chapter || !verse) {
      res.status(400).json({ error: 'Kitab, pasal, dan ayat wajib diisi.' });
      return;
    }
    const id = `bm-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO bible_bookmarks (id, version_id, book_name, chapter, verse, highlight_color, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, String(versionId), String(bookName), Number(chapter), Number(verse), String(highlightColor), String(note), now);
    res.status(201).json({ id, createdAt: now });
  });

  router.delete('/bible/bookmarks/:id', (req, res) => {
    db.prepare('DELETE FROM bible_bookmarks WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  router.get('/bible/history', (_req, res) => {
    const rows = db.prepare('SELECT * FROM bible_history ORDER BY viewed_at DESC LIMIT 40').all() as Array<
      Record<string, unknown>
    >;
    res.json(
      rows.map((r) => ({
        id: r.id,
        versionId: r.version_id,
        bookName: r.book_name,
        chapter: r.chapter,
        verse: r.verse,
        viewedAt: r.viewed_at,
        queryText: typeof r.query_text === 'string' && r.query_text ? r.query_text : undefined,
        historyType:
          r.history_type === 'search' || r.history_type === 'reference' ? r.history_type : 'read',
        resultCount: typeof r.result_count === 'number' ? r.result_count : undefined,
      }))
    );
  });

  router.post('/bible/history', (req, res) => {
    const {
      versionId = 'tb-id',
      bookName,
      chapter,
      verse = 1,
      queryText,
      historyType = 'read',
      resultCount,
    } = req.body ?? {};
    const cleanQuery = typeof queryText === 'string' ? queryText.trim() : '';
    if ((!bookName || !chapter) && !cleanQuery) {
      res.status(400).json({ error: 'bookName dan chapter atau queryText wajib diisi.' });
      return;
    }
    const resolvedBook = String(bookName || 'Alkitab');
    const resolvedChapter = Number(chapter || 1);
    const resolvedVerse = Number(verse || 1);
    const resolvedType =
      historyType === 'search' || historyType === 'reference' ? historyType : 'read';
    const resolvedCount =
      typeof resultCount === 'number' && Number.isFinite(resultCount) ? Math.max(0, resultCount) : null;

    if (cleanQuery) {
      db.prepare(
        'DELETE FROM bible_history WHERE LOWER(COALESCE(query_text, \'\')) = LOWER(?) AND version_id = ?'
      ).run(cleanQuery, String(versionId));
    } else {
      db.prepare(
        "DELETE FROM bible_history WHERE book_name = ? AND chapter = ? AND verse = ? AND version_id = ? AND COALESCE(history_type, 'read') = 'read'"
      ).run(resolvedBook, resolvedChapter, resolvedVerse, String(versionId));
    }

    const id = `hist-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO bible_history (id, version_id, book_name, chapter, verse, viewed_at, query_text, history_type, result_count)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      String(versionId),
      resolvedBook,
      resolvedChapter,
      resolvedVerse,
      now,
      cleanQuery || null,
      resolvedType,
      resolvedCount
    );

    db.exec(`
      DELETE FROM bible_history
      WHERE id NOT IN (
        SELECT id FROM bible_history ORDER BY viewed_at DESC LIMIT 40
      );
    `);

    res.status(201).json({ id });
  });

  router.delete('/bible/history/:id', (req, res) => {
    db.prepare('DELETE FROM bible_history WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  router.delete('/bible/history', (_req, res) => {
    db.prepare('DELETE FROM bible_history').run();
    res.json({ ok: true });
  });

  router.get('/bible/books', (_req, res) => {
    res.json(BIBLE_BOOKS);
  });

  // ==================== OFFLINE VOICE SEARCH & MODEL MANAGEMENT ====================
  router.get('/voice/models', (_req, res) => {
    const rows = db.prepare('SELECT * FROM voice_models ORDER BY size_mb ASC').all() as Array<Record<string, unknown>>;
    res.json(
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        engine: r.engine,
        language: r.language,
        sizeMb: r.size_mb,
        status: r.status,
        description: r.description,
        localPath: r.local_path,
        installedAt: r.installed_at,
      }))
    );
  });

  router.post('/voice/models/:id/install', (req, res) => {
    const { id } = req.params;
    const model = db.prepare('SELECT * FROM voice_models WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!model) {
      res.status(404).json({ error: 'Model suara tidak ditemukan.' });
      return;
    }
    const localDir = process.env.VITEST
      ? path.join(os.tmpdir(), 'gendev-worshipme-test-models')
      : path.resolve(process.cwd(), 'data/models');
    fs.mkdirSync(localDir, { recursive: true });
    const manifestPath = safeResolveInDir(localDir, `${id}.manifest.json`);
    if (!manifestPath) {
      res.status(400).json({ error: 'ID model suara tidak valid.' });
      return;
    }
    const now = new Date().toISOString();
    fs.writeFileSync(
      manifestPath,
      JSON.stringify({ id, engine: model.engine, language: model.language, installedAt: now }, null, 2)
    );
    db.prepare('UPDATE voice_models SET status = ?, installed_at = ? WHERE id = ?').run('installed', now, id);
    res.json({ ok: true, status: 'installed', installedAt: now });
  });

  router.delete('/voice/models/:id', (req, res) => {
    const { id } = req.params;
    db.prepare('UPDATE voice_models SET status = ?, installed_at = NULL WHERE id = ?').run('not_installed', id);
    res.json({ ok: true, status: 'not_installed' });
  });

  router.post('/voice/search', async (req, res) => {
    const { transcript, versionId = 'tb-id', engineUsed = 'Offline Indonesian NLU + SQLite FTS5' } = req.body ?? {};
    if (!transcript || typeof transcript !== 'string') {
      res.status(400).json({ error: 'Teks ucapan (transcript) wajib diisi.' });
      return;
    }

    const parsed = parseIndonesianBibleVoiceQuery(transcript);
    let rows: Array<Record<string, unknown>> = [];

    if (parsed.intent === 'reference' && parsed.bookName && parsed.chapter) {
      const resolved = await resolveBibleReferenceFromDbOrApi(db, parsed, String(versionId));
      rows = resolved.rows as unknown as Array<Record<string, unknown>>;
    }

    if (rows.length === 0 && parsed.intent !== 'reference') {
      const stopWords = new Set(['tentang', 'mengenai', 'sebagai', 'untuk', 'yang', 'dalam', 'ayat', 'cari']);
      const tokens = parsed.searchQuery
        .toLowerCase()
        .replace(/[^\w\s-]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 2 && !stopWords.has(w))
        .map((t) => `"${t}"*`);

      if (tokens.length > 0) {
        try {
          const rawRows = db
            .prepare(
              `SELECT bv.*, ver.code as version_code FROM bible_verses bv
               JOIN bible_verses_fts f ON bv.id = f.rowid
               JOIN bible_versions ver ON bv.version_id = ver.id
               WHERE bible_verses_fts MATCH ? AND bv.version_id = ?
               ORDER BY rank LIMIT 150`
            )
            .all(tokens.join(' OR '), String(versionId)) as Array<Record<string, unknown>>;
          const devotionalBooks = new Set([19, 20, 23, 40, 43, 45, 50]);
          const qLower = parsed.searchQuery.toLowerCase().trim();
          rows = rawRows
            .map((row, idx) => {
              let bonus = 0;
              const txt = String(row.text || '').toLowerCase();
              if (qLower.length >= 3 && txt.includes(qLower)) bonus += 8;
              if (devotionalBooks.has(Number(row.book_number))) bonus += 6;
              if (Number(row.book_number) === 19 && Number(row.chapter) === 23) bonus += 4;
              return { row, score: bonus - idx * 0.08 };
            })
            .sort((a, b) => b.score - a.score)
            .slice(0, 30)
            .map((x) => x.row);
        } catch {
          rows = [];
        }
      }

      if (rows.length === 0) {
        const like = `%${parsed.searchQuery}%`;
        rows = db
          .prepare(
            `SELECT bv.*, ver.code as version_code FROM bible_verses bv
             JOIN bible_versions ver ON bv.version_id = ver.id
             WHERE bv.version_id = ? AND (bv.text LIKE ? OR bv.book_name LIKE ?)
             LIMIT 20`
          )
          .all(String(versionId), like, like) as Array<Record<string, unknown>>;
      }
    }

    res.json({
      transcript,
      intent: parsed.intent,
      parsedReference:
        parsed.bookName && parsed.chapter
          ? {
              bookName: parsed.bookName,
              chapter: parsed.chapter,
              chapterEnd: parsed.chapterEnd,
              verse: parsed.verse,
              verseEnd: parsed.verseEnd,
              label: formatParsedBibleRef(parsed),
            }
          : undefined,
      verses: rows.map((r) => ({
        id: r.id,
        versionId: r.version_id,
        versionCode: r.version_code,
        testament: r.testament,
        bookNumber: r.book_number,
        bookName: r.book_name,
        chapter: r.chapter,
        verse: r.verse,
        text: r.text,
      })),
      engineUsed,
      offline: true,
    });
  });

  // ==================== MEDIA LIBRARY ====================
  router.get('/media', (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const sort = req.query.sort === 'name' ? 'title ASC' : 'created_at DESC';

    const clauses: string[] = [];
    const params: Array<string> = [];
    if (category && category !== 'Semua') {
      clauses.push('category = ?');
      params.push(category);
    }
    if (q) {
      clauses.push('(title LIKE ? OR folder LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = db.prepare(`SELECT * FROM media_items ${where} ORDER BY ${sort}`).all(...params) as Array<
      Record<string, unknown>
    >;

    res.json(
      rows.map((r) => ({
        id: r.id,
        title: r.title,
        category: r.category,
        mediaType: r.media_type,
        filePath: r.file_path,
        url: r.url,
        mimeType: r.mime_type,
        fileSize: Number(r.file_size || 0),
        durationSec: Number(r.duration_sec || 0),
        thumbnailUrl: r.thumbnail_url,
        isFavorite: Boolean(r.is_favorite),
        folder: r.folder,
        metadata: JSON.parse(String(r.metadata_json || '{}')),
        createdAt: r.created_at,
      }))
    );
  });

  router.post('/media/upload', (req, res) => {
    const {
      filename,
      title,
      category = 'Imported Media',
      mediaType = 'image',
      mimeType = 'image/png',
      dataBase64,
      folder = 'Impor Lokal',
      durationSec = 0,
      existingUrl,
      fileSize = 0,
      thumbnailUrl = '',
    } = req.body ?? {};
    const hasPersistentRef = typeof existingUrl === 'string' && existingUrl.startsWith('idb://');
    if (!filename || (!dataBase64 && !hasPersistentRef)) {
      res.status(400).json({ error: 'File media dan dataBase64 wajib diisi.' });
      return;
    }

    const ext = path.extname(String(filename)).toLowerCase();
    if (!ext || !ALLOWED_MEDIA_EXTENSIONS.has(ext)) {
      res.status(400).json({
        error: 'Format file media tidak didukung. Gunakan JPG, PNG, WebP, GIF, BMP, MP4, WebM, MOV, MKV, MP3, WAV, OGG, M4A, FLAC, atau AAC.',
      });
      return;
    }

    const now = new Date().toISOString();

    if (hasPersistentRef) {
      const id = String(existingUrl).slice('idb://'.length) || `media-${crypto.randomUUID().slice(0, 8)}`;
      const url = String(existingUrl);
      const resolvedSize = Number(fileSize || 0);
      db.prepare(
        `INSERT OR REPLACE INTO media_items (id, title, category, media_type, file_path, url, mime_type, file_size, duration_sec, thumbnail_url, is_favorite, folder, metadata_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
      ).run(
        id,
        String(title || filename),
        String(category),
        String(mediaType),
        url,
        url,
        String(mimeType),
        resolvedSize,
        Number(durationSec || 0),
        String(thumbnailUrl || (mediaType === 'image' ? url : '')),
        String(folder),
        JSON.stringify({ importedFilename: filename, storage: 'indexeddb' }),
        now
      );
      res.status(201).json({ id, url, fileSize: resolvedSize, createdAt: now });
      return;
    }

    const safeTarget = safeResolveInDir(mediaUploadDir, `${Date.now()}_${String(filename)}`);
    if (!safeTarget) {
      res.status(400).json({ error: 'Nama file tidak valid.' });
      return;
    }

    const cleanB64 = String(dataBase64).replace(/^data:[^;]+;base64,/, '');
    const buf = Buffer.from(cleanB64, 'base64');
    fs.writeFileSync(safeTarget, buf);

    const savedFilename = path.basename(safeTarget);
    const url = `/uploads/${savedFilename}`;
    const id = `media-${crypto.randomUUID().slice(0, 8)}`;

    db.prepare(
      `INSERT INTO media_items (id, title, category, media_type, file_path, url, mime_type, file_size, duration_sec, thumbnail_url, is_favorite, folder, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
    ).run(
      id,
      String(title || filename),
      String(category),
      String(mediaType),
      safeTarget,
      url,
      String(mimeType),
      buf.length,
      Number(durationSec || 0),
      mediaType === 'image' ? url : '',
      String(folder),
      JSON.stringify({ importedFilename: filename }),
      now
    );

    res.status(201).json({ id, url, fileSize: buf.length, createdAt: now });
  });

  router.patch('/media/:id', (req, res) => {
    const { id } = req.params;
    const { title, isFavorite, folder, category } = req.body ?? {};
    const existing = db.prepare('SELECT * FROM media_items WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Media tidak ditemukan.' });
      return;
    }
    db.prepare(
      `UPDATE media_items SET title = ?, is_favorite = ?, folder = ?, category = ? WHERE id = ?`
    ).run(
      title !== undefined ? String(title) : String(existing.title),
      isFavorite !== undefined ? (isFavorite ? 1 : 0) : Number(existing.is_favorite),
      folder !== undefined ? String(folder) : String(existing.folder),
      category !== undefined ? String(category) : String(existing.category),
      id
    );
    res.json({ ok: true });
  });

  router.delete('/media/:id', (req, res) => {
    const { id } = req.params;
    const existing = db.prepare('SELECT file_path FROM media_items WHERE id = ?').get(id) as
      | { file_path: string }
      | undefined;
    if (existing?.file_path) {
      const resolvedFile = path.resolve(existing.file_path);
      const isManagedUpload = resolvedFile.startsWith(mediaUploadDir + path.sep);
      const isManagedGenerated = resolvedFile.startsWith(generatedMediaDir + path.sep);
      if ((isManagedUpload || isManagedGenerated) && fs.existsSync(resolvedFile)) {
        fs.unlinkSync(resolvedFile);
      }
    }
    db.prepare('DELETE FROM media_items WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  // ==================== YOUTUBE KARAOKE SEARCH & RESOLVE ====================
  router.get('/youtube/search', async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) {
      res.json({ items: [] });
      return;
    }

    const directId = extractYouTubeVideoId(q);
    if (directId) {
      const watchUrl = buildYouTubeWatchUrl(directId);
      let title = `YouTube Video (${directId})`;
      let channel = 'YouTube';
      let thumbnailUrl = getYouTubeThumbnailUrl(directId);
      try {
        const oe = await fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
          { signal: AbortSignal.timeout(5000) }
        );
        if (oe.ok) {
          const data = (await oe.json()) as { title?: string; author_name?: string; thumbnail_url?: string };
          if (data.title) title = data.title;
          if (data.author_name) channel = data.author_name;
          if (data.thumbnail_url) thumbnailUrl = data.thumbnail_url;
        }
      } catch {
        // Offline or oEmbed timeout — still allow direct videoId playback
      }
      const directItem: YouTubeVideoItem = {
        videoId: directId,
        title,
        channel,
        durationText: 'YouTube',
        thumbnailUrl,
        url: watchUrl,
      };
      res.json({ items: [directItem] });
      return;
    }

    try {
      const searchResp = await fetch(
        `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&hl=id&gl=ID`,
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
            'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
          },
          signal: AbortSignal.timeout(6500),
        }
      );
      if (!searchResp.ok) {
        res.json({ items: [], offlineOrBlocked: true });
        return;
      }
      const html = await searchResp.text();
      const match =
        html.match(/var\s+ytInitialData\s*=\s*(\{[\s\S]*?\});\s*<\/script>/) ||
        html.match(/window\["ytInitialData"\]\s*=\s*(\{[\s\S]*?\});/) ||
        html.match(/ytInitialData\s*=\s*(\{[\s\S]*?\});\s*(?:var|const|let|<\/script>)/);

      if (!match?.[1]) {
        res.json({ items: [], offlineOrBlocked: true });
        return;
      }

      const data = JSON.parse(match[1]) as unknown;
      const seen = new Set<string>();
      const items: YouTubeVideoItem[] = [];

      const collect = (node: unknown, depth = 0) => {
        if (!node || typeof node !== 'object' || items.length >= 16 || depth > 24) return;
        if (Array.isArray(node)) {
          for (const child of node) {
            if (items.length >= 16) break;
            collect(child, depth + 1);
          }
          return;
        }
        const rec = node as Record<string, unknown>;
        const vr = rec.videoRenderer as Record<string, unknown> | undefined;
        if (vr && typeof vr.videoId === 'string' && !seen.has(vr.videoId)) {
          seen.add(vr.videoId);
          const titleObj = vr.title as { runs?: Array<{ text?: string }>; simpleText?: string } | undefined;
          const title =
            titleObj?.runs?.map((r) => r.text || '').join('') ||
            titleObj?.simpleText ||
            `YouTube (${vr.videoId})`;
          const ownerObj = (vr.ownerText || vr.longBylineText || vr.shortBylineText) as
            | { runs?: Array<{ text?: string }>; simpleText?: string }
            | undefined;
          const channel =
            ownerObj?.runs?.map((r) => r.text || '').join('') || ownerObj?.simpleText || 'YouTube';
          const lenObj = vr.lengthText as { simpleText?: string } | undefined;
          const durationText = lenObj?.simpleText || 'Live / Video';
          const thumbObj = vr.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined;
          const rawThumb = thumbObj?.thumbnails?.[thumbObj.thumbnails.length - 1]?.url || '';
          items.push({
            videoId: vr.videoId,
            title,
            channel,
            durationText,
            thumbnailUrl: rawThumb || getYouTubeThumbnailUrl(vr.videoId),
            url: buildYouTubeWatchUrl(vr.videoId),
          });
          return;
        }
        for (const key of Object.keys(rec)) {
          if (items.length >= 16) break;
          collect(rec[key], depth + 1);
        }
      };

      collect(data);
      if (items.length > 0) {
        res.json({ items });
        return;
      }
    } catch {
      // Fall through to Piped/Invidious public fallback
    }

    // Secondary resilient fallback for YouTube keyword search
    try {
      const invResp = await fetch(
        `https://inv.nadeko.net/api/v1/search?q=${encodeURIComponent(q)}&type=video`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (invResp.ok) {
        const list = (await invResp.json()) as Array<{
          videoId?: string;
          title?: string;
          author?: string;
          lengthSeconds?: number;
          videoThumbnails?: Array<{ url?: string }>;
        }>;
        const mapped: YouTubeVideoItem[] = (list || [])
          .filter((v) => typeof v.videoId === 'string' && v.videoId.length === 11)
          .slice(0, 16)
          .map((v) => {
            const vid = v.videoId as string;
            const sec = Number(v.lengthSeconds || 0);
            const mins = Math.floor(sec / 60);
            const rem = sec % 60;
            return {
              videoId: vid,
              title: String(v.title || `YouTube (${vid})`),
              channel: String(v.author || 'YouTube'),
              durationText: sec > 0 ? `${mins}:${String(rem).padStart(2, '0')}` : 'YouTube',
              thumbnailUrl: v.videoThumbnails?.[0]?.url || getYouTubeThumbnailUrl(vid),
              url: buildYouTubeWatchUrl(vid),
            };
          });
        if (mapped.length > 0) {
          res.json({ items: mapped });
          return;
        }
      }
    } catch {
      // Ignore fallback network errors
    }

    res.json({ items: [], offlineOrBlocked: true });
  });

  router.get('/youtube/stream', async (req, res) => {
    const vid = extractYouTubeVideoId(String(req.query.v || '').trim());
    if (!vid) {
      res.json({ streamUrl: null });
      return;
    }
    const streamUrl = await resolveYouTubeDirectStream(vid);
    res.json({ streamUrl });
  });

  // ==================== WORSHIP PLANNER ====================
  router.get('/services', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM worship_services ORDER BY is_template ASC, service_date DESC, updated_at DESC')
      .all() as Array<
      Record<string, unknown>
    >;
    res.json(
      rows.map((r) => ({
        id: r.id,
        title: r.title,
        serviceDate: r.service_date,
        theme: r.theme,
        isTemplate: Boolean(r.is_template),
        notes: r.notes,
        items: JSON.parse(String(r.items_json || '[]')),
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      }))
    );
  });

  router.post('/services', (req, res) => {
    const body = req.body ?? {};
    if (!body.title) {
      res.status(400).json({ error: 'Judul ibadah wajib diisi.' });
      return;
    }
    const id = `srv-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO worship_services (id, title, service_date, theme, is_template, notes, items_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      String(body.title),
      String(body.serviceDate || now.slice(0, 10)),
      String(body.theme || ''),
      body.isTemplate ? 1 : 0,
      String(body.notes || ''),
      JSON.stringify(body.items || []),
      now,
      now
    );
    res.status(201).json({ id, createdAt: now, updatedAt: now });
  });

  router.put('/services/:id', (req, res) => {
    const { id } = req.params;
    const body = req.body ?? {};
    const now = new Date().toISOString();
    const info = db
      .prepare(
        `UPDATE worship_services SET title = ?, service_date = ?, theme = ?, is_template = ?, notes = ?, items_json = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        String(body.title || ''),
        String(body.serviceDate || now.slice(0, 10)),
        String(body.theme || ''),
        body.isTemplate ? 1 : 0,
        String(body.notes || ''),
        JSON.stringify(body.items || []),
        now,
        id
      );
    if (info.changes === 0) {
      res.status(404).json({ error: 'Jadwal ibadah tidak ditemukan.' });
      return;
    }
    res.json({ id, updatedAt: now });
  });

  router.post('/services/:id/duplicate', (req, res) => {
    const existing = db.prepare('SELECT * FROM worship_services WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Jadwal ibadah tidak ditemukan.' });
      return;
    }
    const id = `srv-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const asTemplate = req.body?.asTemplate ? 1 : 0;
    const title = req.body?.title || `${String(existing.title)} (Salinan)`;
    db.prepare(
      `INSERT INTO worship_services (id, title, service_date, theme, is_template, notes, items_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      String(title),
      now.slice(0, 10),
      String(existing.theme),
      asTemplate,
      String(existing.notes),
      String(existing.items_json),
      now,
      now
    );
    res.status(201).json({ id, title, isTemplate: Boolean(asTemplate) });
  });

  router.delete('/services/:id', (req, res) => {
    db.prepare('DELETE FROM worship_services WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  // ==================== PRESENTATION & STAGE STATE ====================
  router.get('/presentation/state', (_req, res) => {
    res.json({
      liveState: hub.getLiveState(),
      stageState: hub.getStageState(),
      playlist: hub.getPlaylist(),
    });
  });

  router.post('/presentation/live', (req, res) => {
    const rawPatch = req.body && typeof req.body === 'object' ? { ...req.body } : {};
    const current = hub.getLiveState();

    // Enforce Live Lock unless explicitly unlocking
    if (current.isLiveLocked && rawPatch.isLiveLocked !== false) {
      res.status(423).json({
        error: 'Live Display sedang terkunci (Live Lock aktif). Buka kunci terlebih dahulu untuk mengubah tayangan.',
        liveState: current,
      });
      return;
    }

    if (rawPatch.slideIndex !== undefined) {
      const idx = Number(rawPatch.slideIndex);
      rawPatch.slideIndex = Number.isFinite(idx) ? Math.max(0, Math.floor(idx)) : current.slideIndex;
    }
    if (rawPatch.mediaVolume !== undefined) {
      const vol = Number(rawPatch.mediaVolume);
      rawPatch.mediaVolume = Number.isFinite(vol) ? Math.min(1, Math.max(0, vol)) : current.mediaVolume;
    }
    if (rawPatch.activeMediaRate !== undefined) {
      const rate = Number(rawPatch.activeMediaRate);
      rawPatch.activeMediaRate = Number.isFinite(rate) ? Math.min(4, Math.max(0.25, rate)) : current.activeMediaRate;
    }

    const updated = hub.updateLiveState((prev) => ({
      ...prev,
      ...rawPatch,
      typography: rawPatch.typography ? { ...prev.typography, ...rawPatch.typography } : prev.typography,
      bibleTypography: rawPatch.bibleTypography
        ? { ...(prev.bibleTypography || {}), ...rawPatch.bibleTypography }
        : prev.bibleTypography,
    }));
    res.json(updated);
  });

  router.post('/presentation/stage', (req, res) => {
    const rawPatch = req.body && typeof req.body === 'object' ? { ...req.body } : {};
    if (rawPatch.countdownSeconds !== undefined) {
      const sec = Number(rawPatch.countdownSeconds);
      rawPatch.countdownSeconds = Number.isFinite(sec) ? Math.max(0, Math.floor(sec)) : 0;
    }
    if (rawPatch.serviceTimerSeconds !== undefined) {
      const sec = Number(rawPatch.serviceTimerSeconds);
      rawPatch.serviceTimerSeconds = Number.isFinite(sec) ? Math.max(0, Math.floor(sec)) : 0;
    }
    const updated = hub.updateStageState((prev) => ({ ...prev, ...rawPatch }));
    res.json(updated);
  });

  router.post('/presentation/playlist', (req, res) => {
    const items = Array.isArray(req.body?.items) ? (req.body.items as PlaylistItem[]) : [];
    const saved = hub.setPlaylist(items);
    res.json(saved);
  });

  // ==================== REMOTE CONTROLLER (LAN + PAIRING AUTH) ====================
  router.get('/remote/info', (_req, res) => {
    const settingsRow = db.prepare('SELECT value_json FROM app_settings WHERE key = ?').get('app_config') as
      | { value_json: string }
      | undefined;
    const parsed = safeJsonParse<Partial<AppSettings>>(settingsRow?.value_json, {});
    const network = { ...DEFAULT_SETTINGS.network, ...(parsed.network || {}) };
    res.json({
      pairingCode: hub.getPairingCode(),
      lanIps: getLocalLanIps(),
      port: network.remotePort || 3000,
      bindLocalOnly: network.bindLocalOnly,
      enabled: network.remoteServerEnabled,
    });
  });

  router.post('/remote/pairing/regenerate', (_req, res) => {
    res.json({ pairingCode: hub.regeneratePairingCode() });
  });

  router.post('/remote/pair', (req, res) => {
    const netCfg = loadServerSettings().network;
    if (netCfg.remoteServerEnabled === false) {
      res.status(403).json({ error: 'Remote Control Server sedang dinonaktifkan di Pengaturan Jaringan.' });
      return;
    }
    const { pairingCode, deviceName = 'Perangkat Remote' } = req.body ?? {};
    if (String(pairingCode || '').trim() !== hub.getPairingCode()) {
      res.status(401).json({ error: 'Kode pairing salah. Periksa kode 6 digit di layar operator.' });
      return;
    }
    const token = crypto.randomBytes(24).toString('hex');
    const tokenHash = hashToken(token);
    const id = `dev-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO remote_devices (id, device_name, token_hash, last_seen, is_authorized, created_at)
       VALUES (?, ?, ?, ?, 1, ?)`
    ).run(id, String(deviceName).slice(0, 60), tokenHash, now, now);

    res.status(201).json({ id, deviceName, token });
  });

  router.get('/remote/devices', (_req, res) => {
    const rows = db
      .prepare('SELECT id, device_name, last_seen, is_authorized, created_at FROM remote_devices ORDER BY last_seen DESC')
      .all() as Array<Record<string, unknown>>;
    res.json(
      rows.map((r) => ({
        id: r.id,
        deviceName: r.device_name,
        lastSeen: r.last_seen,
        isAuthorized: Boolean(r.is_authorized),
        createdAt: r.created_at,
      }))
    );
  });

  router.delete('/remote/devices/:id', (req, res) => {
    db.prepare('DELETE FROM remote_devices WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  router.post('/remote/command', (req, res) => {
    const netCfg = loadServerSettings().network;
    if (netCfg.remoteServerEnabled === false) {
      res.status(403).json({ error: 'Remote Control Server sedang dinonaktifkan di Pengaturan Jaringan.' });
      return;
    }
    if (!hub.verifyRemoteToken(req.headers.authorization)) {
      res.status(401).json({ error: 'Perangkat belum terotorisasi atau token tidak valid.' });
      return;
    }
    const { action, payload } = req.body ?? {};
    const live = hub.getLiveState();
    const playlist = hub.getPlaylist();

    if (live.isLiveLocked && action !== 'unlock' && action !== 'toggle_lock') {
      res.status(423).json({
        error: 'Live Display sedang terkunci (Live Lock aktif).',
        liveState: live,
      });
      return;
    }

    switch (action) {
      case 'next_slide': {
        const slides = live.item?.slides ?? [];
        const nextIdx = Math.min(Math.max(0, slides.length - 1), live.slideIndex + 1);
        const updated = hub.updateLiveState((prev) => ({
          ...prev,
          slideIndex: nextIdx,
          isBlackScreen: false,
          isClearScreen: false,
        }));
        res.json({ ok: true, liveState: updated });
        return;
      }
      case 'prev_slide': {
        const prevIdx = Math.max(0, live.slideIndex - 1);
        const updated = hub.updateLiveState((prev) => ({
          ...prev,
          slideIndex: prevIdx,
          isBlackScreen: false,
          isClearScreen: false,
        }));
        res.json({ ok: true, liveState: updated });
        return;
      }
      case 'toggle_black': {
        const updated = hub.updateLiveState((prev) => ({ ...prev, isBlackScreen: !prev.isBlackScreen }));
        res.json({ ok: true, liveState: updated });
        return;
      }
      case 'toggle_clear': {
        const updated = hub.updateLiveState((prev) => ({ ...prev, isClearScreen: !prev.isClearScreen }));
        res.json({ ok: true, liveState: updated });
        return;
      }
      case 'toggle_logo': {
        const updated = hub.updateLiveState((prev) => ({
          ...prev,
          isLogoScreen: !prev.isLogoScreen,
          isBlackScreen: false,
        }));
        res.json({ ok: true, liveState: updated });
        return;
      }
      case 'unlock': {
        const updated = hub.updateLiveState((prev) => ({ ...prev, isLiveLocked: false }));
        res.json({ ok: true, liveState: updated });
        return;
      }
      case 'toggle_lock': {
        const updated = hub.updateLiveState((prev) => ({ ...prev, isLiveLocked: !prev.isLiveLocked }));
        res.json({ ok: true, liveState: updated });
        return;
      }
      case 'jump_slide': {
        const slides = live.item?.slides ?? [];
        const rawIdx = Number(payload?.slideIndex);
        if (!Number.isFinite(rawIdx)) {
          res.status(400).json({ error: 'slideIndex tidak valid.' });
          return;
        }
        const clamped = Math.min(Math.max(0, slides.length - 1), Math.max(0, Math.floor(rawIdx)));
        const updated = hub.updateLiveState((prev) => ({
          ...prev,
          slideIndex: clamped,
          isBlackScreen: false,
          isClearScreen: false,
        }));
        res.json({ ok: true, liveState: updated });
        return;
      }
      case 'select_playlist_item': {
        const item = playlist.find((p) => p.id === payload?.itemId);
        if (!item) {
          res.status(404).json({ error: 'Item playlist tidak ditemukan.' });
          return;
        }
        const updated = hub.updateLiveState((prev) => ({
          ...prev,
          item,
          slideIndex: 0,
          isBlackScreen: false,
          isClearScreen: false,
        }));
        res.json({ ok: true, liveState: updated });
        return;
      }
      case 'media_play_pause': {
        const updated = hub.updateLiveState((prev) => ({ ...prev, mediaIsPlaying: !prev.mediaIsPlaying }));
        res.json({ ok: true, liveState: updated });
        return;
      }
      case 'set_volume': {
        const rawVol = Number(payload?.volume ?? 1);
        const vol = Number.isFinite(rawVol) ? Math.min(1, Math.max(0, rawVol)) : 1;
        const updated = hub.updateLiveState((prev) => ({ ...prev, mediaVolume: vol }));
        res.json({ ok: true, liveState: updated });
        return;
      }
      case 'take_live': {
        if (playlist.length > 0 && !live.item) {
          const updated = hub.updateLiveState((prev) => ({
            ...prev,
            item: playlist[0],
            slideIndex: 0,
            isBlackScreen: false,
            isClearScreen: false,
          }));
          res.json({ ok: true, liveState: updated });
          return;
        }
        const updated = hub.updateLiveState((prev) => ({
          ...prev,
          isBlackScreen: false,
          isClearScreen: false,
        }));
        res.json({ ok: true, liveState: updated });
        return;
      }
      default:
        res.status(400).json({ error: `Aksi remote tidak dikenal: ${String(action)}` });
    }
  });

  // ==================== SETTINGS & BACKUP / RESTORE ====================
  const mergeSettingsWithDefaults = (raw: Partial<AppSettings> | null | undefined): AppSettings => {
    const s = raw && typeof raw === 'object' ? raw : {};
    return {
      ...DEFAULT_SETTINGS,
      ...s,
      general: { ...DEFAULT_SETTINGS.general, ...(s.general || {}) },
      appearance: { ...DEFAULT_SETTINGS.appearance, ...(s.appearance || {}) },
      display: {
        ...DEFAULT_SETTINGS.display,
        ...(s.display || {}),
        outputPosition: {
          useCustomPosition: false,
          left: 0,
          top: 0,
          width: 1920,
          height: 1080,
          ...(DEFAULT_SETTINGS.display.outputPosition || {}),
          ...(s.display?.outputPosition || {}),
        },
      },
      typography: { ...DEFAULT_SETTINGS.typography, ...(s.typography || {}) },
      bibleTypography: {
        ...(DEFAULT_SETTINGS.bibleTypography || {}),
        ...(s.bibleTypography || {}),
      } as AppSettings['bibleTypography'],
      logo: {
        ...(DEFAULT_SETTINGS.logo || {}),
        ...(s.logo || {}),
      } as AppSettings['logo'],
      bible: { ...DEFAULT_SETTINGS.bible, ...(s.bible || {}) },
      voice: { ...DEFAULT_SETTINGS.voice, ...(s.voice || {}) },
      media: { ...DEFAULT_SETTINGS.media, ...(s.media || {}) },
      storage: { ...DEFAULT_SETTINGS.storage, ...(s.storage || {}) },
      network: { ...DEFAULT_SETTINGS.network, ...(s.network || {}) },
      shortcuts: { ...DEFAULT_SETTINGS.shortcuts, ...(s.shortcuts || {}) },
      updates: { ...DEFAULT_SETTINGS.updates, ...(s.updates || {}) },
    };
  };

  router.get('/settings', (_req, res) => {
    const row = db.prepare('SELECT value_json FROM app_settings WHERE key = ?').get('app_config') as
      | { value_json: string }
      | undefined;
    res.json(mergeSettingsWithDefaults(safeJsonParse<Partial<AppSettings>>(row?.value_json, {})));
  });

  router.put('/settings', (req, res) => {
    const newSettings = req.body;
    if (!newSettings || typeof newSettings !== 'object' || Array.isArray(newSettings)) {
      res.status(400).json({ error: 'Payload pengaturan tidak valid.' });
      return;
    }
    const existingRow = db.prepare('SELECT value_json FROM app_settings WHERE key = ?').get('app_config') as
      | { value_json: string }
      | undefined;
    const current = mergeSettingsWithDefaults(safeJsonParse<Partial<AppSettings>>(existingRow?.value_json, {}));
    const merged = mergeSettingsWithDefaults({ ...current, ...(newSettings as Partial<AppSettings>) });
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
    ).run('app_config', JSON.stringify(merged), now);
    res.json({ ok: true, updatedAt: now });
  });

  const ALLOWED_BACKUP_ASSET_EXTENSIONS = new Set([...ALLOWED_MEDIA_EXTENSIONS, '.svg']);
  const BUILTIN_BIBLE_IDS = new Set(['tb-id', 'bis-id', 'kjv-en']);

  const resolveManagedAssetUrl = (
    rawUrl: unknown,
    requireAllowedExt = false
  ): { url: string; area: 'uploads' | 'generated'; filename: string; resolvedPath: string } | null => {
    if (typeof rawUrl !== 'string') return null;
    const trimmed = rawUrl.trim().split('?')[0].split('#')[0];
    let area: 'uploads' | 'generated' | null = null;
    let baseDir = '';
    let rest = '';
    if (trimmed.startsWith('/uploads/')) {
      area = 'uploads';
      baseDir = mediaUploadDir;
      rest = trimmed.slice('/uploads/'.length);
    } else if (trimmed.startsWith('/generated/')) {
      area = 'generated';
      baseDir = generatedMediaDir;
      rest = trimmed.slice('/generated/'.length);
    } else {
      return null;
    }

    let decoded = rest;
    try {
      decoded = decodeURIComponent(rest);
    } catch {
      return null;
    }
    if (!decoded || decoded.includes('/') || decoded.includes('\\') || decoded.includes('..') || decoded === '.') {
      return null;
    }
    const cleanName = path.basename(decoded);
    if (cleanName !== decoded) return null;
    if (requireAllowedExt) {
      const ext = path.extname(cleanName).toLowerCase();
      if (!ext || !ALLOWED_BACKUP_ASSET_EXTENSIONS.has(ext)) return null;
    }
    const resolved = path.resolve(baseDir, cleanName);
    if (!resolved.startsWith(baseDir + path.sep)) return null;
    return {
      url: `/${area}/${cleanName}`,
      area,
      filename: cleanName,
      resolvedPath: resolved,
    };
  };

  const listManagedAssetFiles = () => {
    const assets: Array<{ url: string; area: 'uploads' | 'generated'; filename: string; size: number }> = [];
    for (const [area, dir] of [
      ['uploads', mediaUploadDir] as const,
      ['generated', generatedMediaDir] as const,
    ]) {
      if (!fs.existsSync(dir)) continue;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isFile()) continue;
        const full = path.resolve(dir, entry.name);
        if (!full.startsWith(dir + path.sep)) continue;
        try {
          const stat = fs.statSync(full);
          assets.push({
            url: `/${area}/${entry.name}`,
            area,
            filename: entry.name,
            size: stat.size,
          });
        } catch {
          // Ignore unreadable file
        }
      }
    }
    return assets;
  };

  router.get('/backup/export', (req, res) => {
    try {
      const compact = String(req.query.compact || '') === '1' || String(req.query.compact || '') === 'true';
      const bibleVersions = db.prepare('SELECT * FROM bible_versions').all() as Array<Record<string, unknown>>;
      const bibleVerses = compact
        ? db
            .prepare("SELECT * FROM bible_verses WHERE version_id NOT IN ('tb-id', 'bis-id', 'kjv-en')")
            .all()
        : db.prepare('SELECT * FROM bible_verses').all();

      const snapshot = {
        format: 'gendev_worshipme_backup',
        schemaVersion: 2,
        mode: 'server',
        exportedAt: new Date().toISOString(),
        appVersion: '1.0.0',
        bible_versions: bibleVersions,
        bible_verses: bibleVerses,
        bible_bookmarks: db.prepare('SELECT * FROM bible_bookmarks').all(),
        bible_history: db.prepare('SELECT * FROM bible_history').all(),
        songs: db.prepare('SELECT * FROM songs').all(),
        media_items: db.prepare('SELECT * FROM media_items').all(),
        worship_services: db.prepare('SELECT * FROM worship_services').all(),
        presentation_state: {
          liveState: hub.getLiveState(),
          stageState: hub.getStageState(),
          playlist: hub.getPlaylist(),
        },
        app_settings: db.prepare('SELECT * FROM app_settings').all(),
        ai_providers: db.prepare('SELECT * FROM ai_providers').all(),
        media_assets: listManagedAssetFiles(),
      };
      res.json(snapshot);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal mengekspor database backup.',
      });
    }
  });

  router.get('/backup/asset', (req, res) => {
    const target = resolveManagedAssetUrl(req.query.url, false);
    if (!target) {
      res.status(400).json({ error: 'Path aset media tidak valid.' });
      return;
    }
    if (!fs.existsSync(target.resolvedPath) || !fs.statSync(target.resolvedPath).isFile()) {
      res.status(404).json({ error: 'File aset media tidak ditemukan.' });
      return;
    }
    res.sendFile(target.resolvedPath);
  });

  router.post(
    '/backup/import-asset',
    express.raw({ type: 'application/octet-stream', limit: '500mb' }),
    (req, res) => {
      const target = resolveManagedAssetUrl(req.query.url || req.body?.url, true);
      if (!target) {
        res.status(400).json({ error: 'Nama atau lokasi aset media tidak diizinkan.' });
        return;
      }

      let buf: Buffer | null = null;
      if (Buffer.isBuffer(req.body)) {
        buf = req.body;
      } else if (req.body && typeof req.body.dataBase64 === 'string') {
        const cleanB64 = req.body.dataBase64.replace(/^data:[^;]+;base64,/, '');
        buf = Buffer.from(cleanB64, 'base64');
      }

      if (!buf || buf.length === 0) {
        res.status(400).json({ error: 'Data file aset kosong atau tidak valid.' });
        return;
      }

      fs.mkdirSync(path.dirname(target.resolvedPath), { recursive: true });
      fs.writeFileSync(target.resolvedPath, buf);
      res.status(201).json({ ok: true, url: target.url, size: buf.length });
    }
  );

  router.post('/backup/snapshot', (_req, res) => {
    const filename = `worshipme_backup_${Date.now()}.json`;
    const target = path.join(backupDir, filename);
    const snapshot = {
      format: 'gendev_worshipme_backup',
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      songs: db.prepare('SELECT * FROM songs').all(),
      media_items: db.prepare('SELECT * FROM media_items').all(),
      worship_services: db.prepare('SELECT * FROM worship_services').all(),
      bible_bookmarks: db.prepare('SELECT * FROM bible_bookmarks').all(),
      bible_history: db.prepare('SELECT * FROM bible_history').all(),
      presentation_state: {
        liveState: hub.getLiveState(),
        stageState: hub.getStageState(),
        playlist: hub.getPlaylist(),
      },
      app_settings: db.prepare('SELECT * FROM app_settings').all(),
    };
    fs.writeFileSync(target, JSON.stringify(snapshot, null, 2));
    res.status(201).json({ filename, path: target, exportedAt: snapshot.exportedAt });
  });

  router.post('/backup/restore', (req, res) => {
    const data = req.body;
    if (!data || typeof data !== 'object' || !data.exportedAt) {
      res.status(400).json({ error: 'Format file backup tidak valid.' });
      return;
    }

    const restoreMode: 'merge' | 'replace' = data.mode === 'replace' ? 'replace' : 'merge';
    const now = new Date().toISOString();
    let restoredBookmarks = 0;
    let restoredSongs = 0;
    let restoredMedia = 0;
    let restoredServices = 0;
    let restoredHistory = 0;
    let restoredSettings = 0;

    db.exec('BEGIN');
    try {
      if (restoreMode === 'replace') {
        db.prepare('DELETE FROM songs').run();
        db.prepare('DELETE FROM media_items').run();
        db.prepare('DELETE FROM worship_services').run();
        db.prepare('DELETE FROM bible_bookmarks').run();
        db.prepare('DELETE FROM bible_history').run();
        db.prepare('DELETE FROM app_settings').run();
      }

      const incomingSongs = Array.isArray(data.songs) ? data.songs : [];
      if (incomingSongs.length > 0) {
        const stmt = db.prepare(
          `INSERT INTO songs (id, title, artist, author, year, language, category, theme, notes, raw_lyrics, slides_json, cues_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             title = excluded.title, artist = excluded.artist, author = excluded.author,
             year = excluded.year, language = excluded.language, category = excluded.category,
             theme = excluded.theme, notes = excluded.notes, raw_lyrics = excluded.raw_lyrics,
             slides_json = excluded.slides_json, cues_json = excluded.cues_json, updated_at = excluded.updated_at`
        );
        for (const s of incomingSongs) {
          if (!s || typeof s.id !== 'string' || typeof s.title !== 'string') continue;
          const rawLyrics = String(s.raw_lyrics ?? s.rawLyrics ?? '');
          const slidesJson =
            typeof s.slides_json === 'string'
              ? s.slides_json
              : Array.isArray(s.slides)
              ? JSON.stringify(s.slides)
              : '[]';
          const cuesJson =
            typeof s.cues_json === 'string'
              ? s.cues_json
              : s.cues && typeof s.cues === 'object'
              ? JSON.stringify(s.cues)
              : null;
          stmt.run(
            s.id,
            s.title,
            String(s.artist || ''),
            String(s.author || ''),
            s.year ?? null,
            String(s.language || 'Indonesia'),
            String(s.category || 'Pujian & Penyembahan'),
            String(s.theme || ''),
            String(s.notes || ''),
            rawLyrics,
            slidesJson,
            cuesJson,
            String(s.created_at || s.createdAt || now),
            String(s.updated_at || s.updatedAt || now)
          );
          restoredSongs += 1;
        }
      }

      const incomingMedia = Array.isArray(data.media_items)
        ? data.media_items
        : Array.isArray(data.media)
        ? data.media
        : [];
      if (incomingMedia.length > 0) {
        const stmt = db.prepare(
          `INSERT INTO media_items (id, title, category, media_type, file_path, url, mime_type, file_size, duration_sec, thumbnail_url, is_favorite, folder, metadata_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             title = excluded.title, category = excluded.category, media_type = excluded.media_type,
             file_path = excluded.file_path, url = excluded.url, mime_type = excluded.mime_type,
             file_size = excluded.file_size, duration_sec = excluded.duration_sec,
             thumbnail_url = excluded.thumbnail_url, is_favorite = excluded.is_favorite,
             folder = excluded.folder, metadata_json = excluded.metadata_json`
        );
        for (const m of incomingMedia) {
          if (!m || typeof m.id !== 'string' || typeof m.url !== 'string') continue;
          const url = String(m.url);
          const managedTarget = resolveManagedAssetUrl(url, false);
          const remappedFilePath = managedTarget
            ? managedTarget.resolvedPath
            : String(m.file_path ?? m.filePath ?? url);
          const metadataJson =
            typeof m.metadata_json === 'string'
              ? m.metadata_json
              : m.metadata && typeof m.metadata === 'object'
              ? JSON.stringify(m.metadata)
              : '{}';
          stmt.run(
            m.id,
            String(m.title || 'Media'),
            String(m.category || 'Imported Media'),
            String(m.media_type ?? m.mediaType ?? 'image'),
            remappedFilePath,
            url,
            String(m.mime_type ?? m.mimeType ?? 'application/octet-stream'),
            Number(m.file_size ?? m.fileSize ?? 0),
            Number(m.duration_sec ?? m.durationSec ?? 0),
            String(m.thumbnail_url ?? m.thumbnailUrl ?? ''),
            m.is_favorite ?? m.isFavorite ? 1 : 0,
            String(m.folder || 'Utama'),
            metadataJson,
            String(m.created_at || m.createdAt || now)
          );
          restoredMedia += 1;
        }
      }

      const incomingServices = Array.isArray(data.worship_services)
        ? data.worship_services
        : Array.isArray(data.services)
        ? data.services
        : [];
      if (incomingServices.length > 0) {
        const stmt = db.prepare(
          `INSERT INTO worship_services (id, title, service_date, theme, is_template, notes, items_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             title = excluded.title, service_date = excluded.service_date, theme = excluded.theme,
             is_template = excluded.is_template, notes = excluded.notes,
             items_json = excluded.items_json, updated_at = excluded.updated_at`
        );
        for (const srv of incomingServices) {
          if (!srv || typeof srv.id !== 'string' || typeof srv.title !== 'string') continue;
          const itemsJson =
            typeof srv.items_json === 'string'
              ? srv.items_json
              : Array.isArray(srv.items)
              ? JSON.stringify(srv.items)
              : '[]';
          stmt.run(
            srv.id,
            srv.title,
            String(srv.service_date || srv.serviceDate || now.slice(0, 10)),
            String(srv.theme || ''),
            srv.is_template ?? srv.isTemplate ? 1 : 0,
            String(srv.notes || ''),
            itemsJson,
            String(srv.created_at || srv.createdAt || now),
            String(srv.updated_at || srv.updatedAt || now)
          );
          restoredServices += 1;
        }
      }

      const incomingBookmarks = Array.isArray(data.bible_bookmarks)
        ? data.bible_bookmarks
        : Array.isArray(data.bookmarks)
        ? data.bookmarks
        : [];
      if (incomingBookmarks.length > 0) {
        const stmt = db.prepare(
          `INSERT INTO bible_bookmarks (id, version_id, book_name, chapter, verse, highlight_color, note, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             version_id = excluded.version_id, book_name = excluded.book_name,
             chapter = excluded.chapter, verse = excluded.verse,
             highlight_color = excluded.highlight_color, note = excluded.note`
        );
        for (const bm of incomingBookmarks) {
          if (!bm || typeof bm.id !== 'string') continue;
          const bookName = String(bm.book_name || bm.bookName || '');
          if (!bookName) continue;
          stmt.run(
            bm.id,
            String(bm.version_id || bm.versionId || 'tb-id'),
            bookName,
            Number(bm.chapter || 1),
            Number(bm.verse || 1),
            String(bm.highlight_color || bm.highlightColor || '#7c3aed'),
            String(bm.note || ''),
            String(bm.created_at || bm.createdAt || now)
          );
          restoredBookmarks += 1;
        }
      }

      const incomingHistory = Array.isArray(data.bible_history)
        ? data.bible_history
        : Array.isArray(data.history)
        ? data.history
        : [];
      if (incomingHistory.length > 0) {
        const stmt = db.prepare(
          `INSERT INTO bible_history (id, version_id, book_name, chapter, verse, viewed_at, query_text, history_type, result_count)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             version_id = excluded.version_id, book_name = excluded.book_name,
             chapter = excluded.chapter, verse = excluded.verse, viewed_at = excluded.viewed_at,
             query_text = excluded.query_text, history_type = excluded.history_type,
             result_count = excluded.result_count`
        );
        for (const h of incomingHistory) {
          if (!h || typeof h.id !== 'string') continue;
          stmt.run(
            h.id,
            String(h.version_id || h.versionId || 'tb-id'),
            String(h.book_name || h.bookName || 'Kejadian'),
            Number(h.chapter || 1),
            Number(h.verse || 1),
            String(h.viewed_at || h.viewedAt || now),
            h.query_text ?? h.queryText ?? null,
            String(h.history_type || h.historyType || 'read'),
            h.result_count ?? h.resultCount ?? null
          );
          restoredHistory += 1;
        }
      }

      // Custom imported Bible versions & verses (leave built-in TB/BIS/KJV intact)
      if (Array.isArray(data.bible_versions)) {
        const verStmt = db.prepare(
          `INSERT INTO bible_versions (id, code, name, language, copyright, source_info, is_default, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             code = excluded.code, name = excluded.name, language = excluded.language,
             copyright = excluded.copyright, source_info = excluded.source_info, is_default = excluded.is_default`
        );
        for (const v of data.bible_versions) {
          if (!v || typeof v.id !== 'string' || typeof v.code !== 'string') continue;
          verStmt.run(
            v.id,
            v.code,
            String(v.name || v.code),
            String(v.language || 'Indonesia'),
            String(v.copyright || ''),
            String(v.source_info || v.sourceInfo || ''),
            v.is_default ?? v.isDefault ? 1 : 0,
            String(v.created_at || v.createdAt || now)
          );
        }
      }
      const incomingVerses = Array.isArray(data.bible_verses)
        ? data.bible_verses
        : Array.isArray(data.custom_bible_verses)
        ? data.custom_bible_verses
        : [];
      const customVerses = incomingVerses.filter(
        (v: Record<string, unknown>) => v && typeof v.version_id === 'string' && !BUILTIN_BIBLE_IDS.has(v.version_id)
      );
      if (customVerses.length > 0) {
        const customVerIds = Array.from(
          new Set<string>(
            (customVerses as Array<Record<string, unknown>>).map((v) => String(v.version_id))
          )
        );
        const delStmt = db.prepare('DELETE FROM bible_verses WHERE version_id = ?');
        for (const vid of customVerIds) {
          delStmt.run(vid);
        }
        const insVerse = db.prepare(
          `INSERT INTO bible_verses (version_id, testament, book_number, book_name, chapter, verse, text)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        );
        for (const v of customVerses) {
          insVerse.run(
            String(v.version_id),
            String(v.testament || 'OT'),
            Number(v.book_number || v.bookNumber || 1),
            String(v.book_name || v.bookName || 'Kejadian'),
            Number(v.chapter || 1),
            Number(v.verse || 1),
            String(v.text || '')
          );
        }
      }

      let hasAppConfig = false;
      if (Array.isArray(data.app_settings)) {
        const stmt = db.prepare(
          `INSERT INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
        );
        for (const st of data.app_settings) {
          if (!st || typeof st.key !== 'string' || typeof st.value_json !== 'string') continue;
          if (st.key === 'app_config') {
            hasAppConfig = true;
            const normalizedCfg = mergeSettingsWithDefaults(safeJsonParse<Partial<AppSettings>>(st.value_json, {}));
            stmt.run(st.key, JSON.stringify(normalizedCfg), st.updated_at || now);
          } else {
            stmt.run(st.key, st.value_json, st.updated_at || now);
          }
          restoredSettings += 1;
        }
      }
      if (!hasAppConfig && data.settings && typeof data.settings === 'object') {
        const normalizedCfg = mergeSettingsWithDefaults(data.settings as Partial<AppSettings>);
        db.prepare(
          `INSERT INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
        ).run('app_config', JSON.stringify(normalizedCfg), now);
        restoredSettings += 1;
      }

      // Ensure seed flags stay marked so deleted starter songs/services don't resurrect after replace restore
      if (restoreMode === 'replace') {
        const ensureFlag = db.prepare(
          `INSERT OR IGNORE INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?)`
        );
        ensureFlag.run('seed_songs_done_v1', JSON.stringify(true), now);
        ensureFlag.run('seed_depmus_songs_done_v1', JSON.stringify(true), now);
        ensureFlag.run('seed_services_done_v1', JSON.stringify(true), now);
        ensureFlag.run('seed_christmas_media_v1', JSON.stringify(true), now);
      }

      db.exec('COMMIT');

      // Restore presentation_state (active playlist, live/stage snapshots) outside transaction via hub
      const pres =
        (data.presentation_state && typeof data.presentation_state === 'object' ? data.presentation_state : null) ||
        (data.presentation && typeof data.presentation === 'object' ? data.presentation : null);
      if (pres) {
        const p = pres as {
          liveState?: Record<string, unknown>;
          stageState?: Record<string, unknown>;
          playlist?: PlaylistItem[];
        };
        hub.replaceState({
          liveState: p.liveState && typeof p.liveState === 'object' ? (p.liveState as Partial<import('../src/types/index.js').LiveState>) : undefined,
          stageState: p.stageState && typeof p.stageState === 'object' ? (p.stageState as Partial<import('../src/types/index.js').StageState>) : undefined,
          playlist: Array.isArray(p.playlist) ? p.playlist : undefined,
        });
      }

      res.json({
        ok: true,
        mode: restoreMode,
        restoredBookmarks,
        counts: {
          songs: restoredSongs,
          media: restoredMedia,
          services: restoredServices,
          bookmarks: restoredBookmarks,
          history: restoredHistory,
          settings: restoredSettings,
        },
        restoredAt: new Date().toISOString(),
      });
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal me-restore backup.' });
    }
  });

  // ==================== STORAGE DIRECTORY MANAGEMENT ====================
  const getNodeDefaultStoragePaths = () => {
    const isWin = process.platform === 'win32';
    const rootDir = isWin
      ? path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'Documents', 'GENDEV WORSHIPME')
      : path.resolve(process.cwd(), 'data');
    return {
      rootDir,
      mediaLibraryLocation: isWin ? path.join(rootDir, 'Media') : path.join(rootDir, 'media'),
      importFolder: isWin ? path.join(rootDir, 'Imports') : path.join(rootDir, 'imports'),
      cacheLocation: isWin ? path.join(rootDir, 'Cache') : path.join(rootDir, 'cache'),
      aiOutputLocation: isWin ? path.join(rootDir, 'AI-Outputs') : path.join(rootDir, 'ai-outputs'),
      backupLocation: isWin ? path.join(rootDir, 'Backups') : path.join(rootDir, 'backups'),
      isWindowsPublicDocs: isWin,
    };
  };

  const getAllowedStorageRoots = (): string[] => {
    const roots = [path.resolve(process.cwd(), 'data'), path.resolve(os.tmpdir())];
    if (process.platform === 'win32') {
      roots.push(path.resolve(process.env.PUBLIC || 'C:\\Users\\Public', 'Documents', 'GENDEV WORSHIPME'));
    }
    return roots;
  };

  const isPathInsideAllowedStorage = (resolved: string, requireSubdir = false): boolean => {
    const normalized = path.resolve(resolved);
    return getAllowedStorageRoots().some((root) =>
      requireSubdir
        ? normalized.startsWith(root + path.sep)
        : normalized === root || normalized.startsWith(root + path.sep)
    );
  };

  const loadServerSettings = (): AppSettings => {
    const row = db.prepare('SELECT value_json FROM app_settings WHERE key = ?').get('app_config') as
      | { value_json: string }
      | undefined;
    return mergeSettingsWithDefaults(safeJsonParse<Partial<AppSettings>>(row?.value_json, {}));
  };

  const resolveConfiguredPath = (p: string) =>
    path.isAbsolute(p) ? path.resolve(p) : path.resolve(process.cwd(), p);

  const inspectDirRecursiveNode = (dirPath: string, depth = 0): { files: number; bytes: number } => {
    if (depth > 3 || !fs.existsSync(dirPath)) return { files: 0, bytes: 0 };
    let files = 0;
    let bytes = 0;
    try {
      for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
        const full = path.join(dirPath, entry.name);
        if (entry.isFile()) {
          files += 1;
          bytes += fs.statSync(full).size;
        } else if (entry.isDirectory()) {
          const sub = inspectDirRecursiveNode(full, depth + 1);
          files += sub.files;
          bytes += sub.bytes;
        }
      }
    } catch {
      // Ignore permission errors on protected paths
    }
    return { files, bytes };
  };

  const buildStorageStatus = (overrideStorage?: AppSettings['storage']) => {
    const defaults = getNodeDefaultStoragePaths();
    const active = overrideStorage || loadServerSettings().storage || DEFAULT_SETTINGS.storage;
    const defs = [
      { key: 'mediaLibraryLocation' as const, label: 'Media Library (Video, Gambar & Audio)', raw: active.mediaLibraryLocation },
      { key: 'importFolder' as const, label: 'Folder Impor Lagu & Alkitab', raw: active.importFolder },
      { key: 'aiOutputLocation' as const, label: 'Hasil AI Studio & Latar', raw: active.aiOutputLocation },
      { key: 'backupLocation' as const, label: 'Backup & Jadwal Ibadah', raw: active.backupLocation },
      { key: 'cacheLocation' as const, label: 'Cache Sementara & Thumbnail', raw: active.cacheLocation },
    ];
    const folders = defs.map((d) => {
      const resolved = resolveConfiguredPath(d.raw);
      const exists = fs.existsSync(resolved);
      const stats = exists ? inspectDirRecursiveNode(resolved) : { files: 0, bytes: 0 };
      return {
        key: d.key,
        label: d.label,
        path: d.raw,
        exists,
        fileCount: stats.files,
        totalBytes: stats.bytes,
      };
    });
    return {
      defaults,
      active,
      folders,
      totalFiles: folders.reduce((acc, f) => acc + f.fileCount, 0),
      totalBytes: folders.reduce((acc, f) => acc + f.totalBytes, 0),
      platform: process.platform === 'win32' ? ('windows-public-docs' as const) : ('local-server' as const),
    };
  };

  router.get('/storage/status', (_req, res) => {
    res.json(buildStorageStatus());
  });

  router.post('/storage/ensure', (req, res) => {
    const storagePayload = (req.body?.storage as AppSettings['storage'] | undefined) || loadServerSettings().storage;
    const dirs = [
      storagePayload.mediaLibraryLocation,
      storagePayload.importFolder,
      storagePayload.cacheLocation,
      storagePayload.aiOutputLocation,
      storagePayload.backupLocation,
    ];
    for (const d of dirs) {
      if (!d) continue;
      const resolved = resolveConfiguredPath(d);
      if (!isPathInsideAllowedStorage(resolved, true)) {
        res.status(400).json({ error: `Folder penyimpanan harus berada di dalam direktori data aplikasi: ${d}` });
        return;
      }
      fs.mkdirSync(resolved, { recursive: true });
    }
    res.json(buildStorageStatus(storagePayload));
  });

  router.post('/storage/apply-public-docs', (_req, res) => {
    const defaults = getNodeDefaultStoragePaths();
    const current = loadServerSettings();
    const nextStorage: AppSettings['storage'] = {
      mediaLibraryLocation: defaults.mediaLibraryLocation,
      importFolder: defaults.importFolder,
      cacheLocation: defaults.cacheLocation,
      aiOutputLocation: defaults.aiOutputLocation,
      backupLocation: defaults.backupLocation,
    };
    for (const dir of Object.values(nextStorage)) {
      fs.mkdirSync(resolveConfiguredPath(dir), { recursive: true });
    }
    const nextSettings: AppSettings = { ...current, storage: nextStorage };
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
    ).run('app_config', JSON.stringify(nextSettings), now);
    res.json({ settings: nextSettings, status: buildStorageStatus(nextStorage) });
  });

  router.post('/storage/open', (req, res) => {
    const folderPath = String(req.body?.folderPath || '').trim();
    if (!folderPath) {
      res.status(400).json({ error: 'Lokasi folder tidak valid.' });
      return;
    }
    const resolved = resolveConfiguredPath(folderPath);
    if (!isPathInsideAllowedStorage(resolved, false)) {
      res.status(400).json({ error: 'Akses folder di luar direktori penyimpanan aplikasi tidak diizinkan.' });
      return;
    }
    fs.mkdirSync(resolved, { recursive: true });
    res.json({ ok: true, resolvedPath: resolved, openedExternally: false });
  });

  router.post('/storage/pick-folder', (_req, res) => {
    res.json({ supported: false, path: null });
  });

  router.post('/storage/sync-media', (req, res) => {
    const targetRaw = String(req.body?.folderPath || loadServerSettings().storage.mediaLibraryLocation || 'data/media');
    const resolved = resolveConfiguredPath(targetRaw);
    if (!isPathInsideAllowedStorage(resolved, false)) {
      res.status(400).json({ error: 'Folder sinkronisasi media harus berada di dalam direktori penyimpanan aplikasi.' });
      return;
    }
    fs.mkdirSync(resolved, { recursive: true });

    const mimeMap: Record<string, { type: 'image' | 'video' | 'audio'; mime: string }> = {
      '.jpg': { type: 'image', mime: 'image/jpeg' },
      '.jpeg': { type: 'image', mime: 'image/jpeg' },
      '.png': { type: 'image', mime: 'image/png' },
      '.webp': { type: 'image', mime: 'image/webp' },
      '.gif': { type: 'image', mime: 'image/gif' },
      '.mp4': { type: 'video', mime: 'video/mp4' },
      '.webm': { type: 'video', mime: 'video/webm' },
      '.mov': { type: 'video', mime: 'video/quicktime' },
      '.mkv': { type: 'video', mime: 'video/x-matroska' },
      '.mp3': { type: 'audio', mime: 'audio/mpeg' },
      '.wav': { type: 'audio', mime: 'audio/wav' },
      '.flac': { type: 'audio', mime: 'audio/flac' },
      '.m4a': { type: 'audio', mime: 'audio/mp4' },
      '.ogg': { type: 'audio', mime: 'audio/ogg' },
    };

    const existingPaths = new Set(
      (db.prepare('SELECT file_path, title FROM media_items').all() as Array<{ file_path: string; title: string }>).map(
        (r) => `${r.file_path}|${r.title}`.toLowerCase()
      )
    );

    let importedCount = 0;
    let skippedCount = 0;
    let totalScanned = 0;
    const now = new Date().toISOString();

    const walk = (dir: string, depth = 0) => {
      if (depth > 3) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full, depth + 1);
          continue;
        }
        const ext = path.extname(entry.name).toLowerCase();
        const info = mimeMap[ext];
        if (!info) continue;
        totalScanned += 1;
        const title = entry.name.replace(/\.[^.]+$/, '');
        if (existingPaths.has(`${full}|${title}`.toLowerCase())) {
          skippedCount += 1;
          continue;
        }
        const safeName = `${Date.now()}_${entry.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        const uploadTarget = safeResolveInDir(mediaUploadDir, safeName);
        if (!uploadTarget) {
          skippedCount += 1;
          continue;
        }
        fs.copyFileSync(full, uploadTarget);
        const publicUrl = `/uploads/${path.basename(uploadTarget)}`;
        const size = fs.statSync(full).size;
        const cat = info.type === 'video' ? 'Videos' : info.type === 'audio' ? 'Audio' : 'Imported Media';
        db.prepare(
          `INSERT INTO media_items (id, title, category, media_type, file_path, url, mime_type, file_size, duration_sec, thumbnail_url, is_favorite, folder, metadata_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 0, ?, ?, ?)`
        ).run(
          `media-${crypto.randomUUID().slice(0, 8)}`,
          title,
          cat,
          info.type,
          full,
          publicUrl,
          info.mime,
          size,
          info.type === 'image' ? publicUrl : '',
          'Public Documents',
          JSON.stringify({ syncedFrom: full }),
          now
        );
        existingPaths.add(`${full}|${title}`.toLowerCase());
        importedCount += 1;
      }
    };

    try {
      walk(resolved);
    } catch {
      // Ignore unreadable subfolders
    }

    res.json({ importedCount, skippedCount, totalScanned, status: buildStorageStatus() });
  });

  router.post('/storage/clear-cache', (req, res) => {
    const requestedPath =
      typeof req.body?.folderPath === 'string' && req.body.folderPath.trim()
        ? req.body.folderPath.trim()
        : null;
    const cacheRaw = requestedPath || loadServerSettings().storage.cacheLocation || 'data/cache';
    const resolved = resolveConfiguredPath(cacheRaw);
    if (!isPathInsideAllowedStorage(resolved, true)) {
      res.status(400).json({ error: 'Lokasi cache harus berada di dalam subfolder direktori data aplikasi agar aman dibersihkan.' });
      return;
    }
    const before = inspectDirRecursiveNode(resolved);
    if (fs.existsSync(resolved)) {
      for (const entry of fs.readdirSync(resolved)) {
        fs.rmSync(path.join(resolved, entry), { recursive: true, force: true });
      }
    } else {
      fs.mkdirSync(resolved, { recursive: true });
    }
    res.json({
      deletedFiles: before.files,
      freedBytes: before.bytes,
      status: buildStorageStatus(),
    });
  });

  return router;
}
