import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppServer } from '../server';
import { createWorshipDatabase } from '../server/db';
import { DEPMUS_AS_EMBEDDED_SONGS, EMBEDDED_SONGS } from '../src/data/embeddedCatalog';
import {
  exportSingleSongToJson,
  exportSingleSongToTxt,
  exportSongsPackToJson,
  exportSongsPackToTxt,
  parseImportedSongsFromFile,
} from '../src/utils/songPortability';
import type { Song } from '../src/types';

describe('Offline Depmus Local DB Embedding & 1/All Song Import/Export', () => {
  it('embeds 500+ songs including all Depmus offline songs directly in EMBEDDED_SONGS', () => {
    expect(EMBEDDED_SONGS.length).toBeGreaterThanOrEqual(500);
    expect(DEPMUS_AS_EMBEDDED_SONGS.length).toBeGreaterThanOrEqual(420);
    expect(EMBEDDED_SONGS.some((s) => s.id === 'depmus-benteng-hidupku')).toBe(true);
    expect(EMBEDDED_SONGS.some((s) => s.id === 'song-bahtera')).toBe(true);
  });

  it('upgrades existing 104-song DB with Depmus songs once while keeping deletions permanent', () => {
    const tmpDbPath = path.join(os.tmpdir(), `worshipme-depmus-upgrade-${Date.now()}.db`);
    try {
      const db1 = createWorshipDatabase(tmpDbPath);
      const initialCount = (db1.prepare('SELECT COUNT(*) as c FROM songs').get() as { c: number }).c;
      expect(initialCount).toBeGreaterThanOrEqual(500);

      // Simulate an older DB that only had starter songs seeded (seed_depmus_songs_done_v1 absent)
      db1.prepare("DELETE FROM songs WHERE id LIKE 'depmus-%'").run();
      db1.prepare("DELETE FROM app_settings WHERE key = 'seed_depmus_songs_done_v1'").run();
      const beforeUpgrade = (db1.prepare('SELECT COUNT(*) as c FROM songs').get() as { c: number }).c;
      expect(beforeUpgrade).toBeLessThan(150);
      db1.close();

      // Restarting upgrades it with all Depmus songs cleanly
      const db2 = createWorshipDatabase(tmpDbPath);
      const afterUpgrade = (db2.prepare('SELECT COUNT(*) as c FROM songs').get() as { c: number }).c;
      expect(afterUpgrade).toBeGreaterThanOrEqual(500);

      // Deleting all songs afterwards must persist across restart
      db2.prepare('DELETE FROM songs').run();
      db2.close();

      const db3 = createWorshipDatabase(tmpDbPath);
      const afterDeleteRestart = (db3.prepare('SELECT COUNT(*) as c FROM songs').get() as { c: number }).c;
      expect(afterDeleteRestart).toBe(0);
      db3.close();
    } finally {
      fs.rmSync(tmpDbPath, { force: true });
      fs.rmSync(`${tmpDbPath}-wal`, { force: true });
      fs.rmSync(`${tmpDbPath}-shm`, { force: true });
    }
  }, 30000);

  it('exports and parses 1 song and all-song packs in JSON and TXT formats', () => {
    const sampleSongs: Song[] = [
      {
        id: 's1',
        title: 'Uji Ekspor Satu',
        artist: 'Tim Pujian',
        author: 'Penulis',
        year: 2025,
        language: 'Indonesia',
        category: 'Penyembahan',
        theme: 'Kasih',
        notes: 'Catatan',
        rawLyrics: 'Ku menyembahMu Tuhan\nKau sumber hidupku',
        slides: [],
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 's2',
        title: 'Uji Ekspor Dua',
        artist: 'Paduan Suara',
        author: 'Anonim',
        year: 2024,
        language: 'Indonesia',
        category: 'Pujian',
        theme: 'Sukacita',
        notes: '',
        rawLyrics: 'Bersorak bagi Tuhan\nHaleluya amin',
        slides: [],
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ];

    const singleJson = exportSingleSongToJson(sampleSongs[0]);
    const parsedSingleJson = parseImportedSongsFromFile('uji.json', singleJson);
    expect(parsedSingleJson).toHaveLength(1);
    expect(parsedSingleJson[0].title).toBe('Uji Ekspor Satu');
    expect(parsedSingleJson[0].rawLyrics).toContain('Ku menyembahMu Tuhan');

    const packJson = exportSongsPackToJson(sampleSongs);
    const parsedPackJson = parseImportedSongsFromFile('pack.json', packJson);
    expect(parsedPackJson).toHaveLength(2);
    expect(parsedPackJson.map((s) => s.title)).toEqual(['Uji Ekspor Satu', 'Uji Ekspor Dua']);

    const singleTxt = exportSingleSongToTxt(sampleSongs[0]);
    const parsedSingleTxt = parseImportedSongsFromFile('fallback.txt', singleTxt);
    expect(parsedSingleTxt).toHaveLength(1);
    expect(parsedSingleTxt[0].title).toBe('Uji Ekspor Satu');

    const packTxt = exportSongsPackToTxt(sampleSongs);
    const parsedPackTxt = parseImportedSongsFromFile('bundle.txt', packTxt);
    expect(parsedPackTxt).toHaveLength(2);
    expect(parsedPackTxt[1].title).toBe('Uji Ekspor Dua');

    const rawTxtWithChords = 'G  D/F#  Em\nAllah itu baik bagiku\nReff:\nKasihNya selamanya';
    const parsedTxtChords = parseImportedSongsFromFile('Allah Itu Baik Baru.txt', rawTxtWithChords);
    expect(parsedTxtChords).toHaveLength(1);
    expect(parsedTxtChords[0].title).toBe('Allah Itu Baik Baru');
    expect(parsedTxtChords[0].rawLyrics).not.toContain('D/F#');
    expect(parsedTxtChords[0].rawLyrics).not.toContain('Reff:');
  });

  describe('POST /api/songs/import server integration', () => {
    let baseUrl = '';
    let closeServer: () => Promise<void>;

    beforeAll(async () => {
      const { httpServer, db } = await createAppServer({ dbPath: ':memory:', skipVite: true });
      await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', () => resolve()));
      const addr = httpServer.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      closeServer = () =>
        new Promise<void>((resolve) => {
          httpServer.closeAllConnections?.();
          httpServer.close(() => {
            db.close();
            resolve();
          });
        });
    });

    afterAll(async () => {
      if (closeServer) await closeServer();
    });

    it('imports 1 or multiple songs cleanly and skips duplicate titles', async () => {
      const songsRes = await fetch(`${baseUrl}/api/songs`);
      const initialSongs = (await songsRes.json()) as Song[];
      expect(initialSongs.length).toBeGreaterThanOrEqual(500);

      const imp = await fetch(`${baseUrl}/api/songs/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          songs: [
            {
              title: 'Lagu Impor Unik 1',
              artist: 'Tim Uji',
              rawLyrics: 'Baris pertama\nBaris kedua',
            },
            {
              title: 'Lagu Impor Unik 2',
              artist: 'Tim Uji',
              rawLyrics: 'Baris tiga\nBaris empat',
            },
            {
              title: 'Allah itu baik', // already embedded from Depmus -> should skip as duplicate
              artist: 'Depmus',
              rawLyrics: 'Allah itu baik',
            },
          ],
        }),
      });
      expect(imp.status).toBe(201);
      const impJson = (await imp.json()) as { importedCount: number; skippedCount: number };
      expect(impJson.importedCount).toBe(2);
      expect(impJson.skippedCount).toBe(1);

      const afterRes = await fetch(`${baseUrl}/api/songs`);
      const afterSongs = (await afterRes.json()) as Song[];
      expect(afterSongs.length).toBe(initialSongs.length + 2);
    });
  });
});
