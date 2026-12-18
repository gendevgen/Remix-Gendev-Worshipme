import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { createAppServer } from '../server';
import { buildBackupSummary, StreamingZipBlobBuilder } from '../src/utils/portableBackup';

interface TestServer {
  baseUrl: string;
  close: () => Promise<void>;
}

async function startIsolatedServer(): Promise<TestServer> {
  const { httpServer, db } = await createAppServer({ dbPath: ':memory:', skipVite: true });
  await new Promise<void>((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = httpServer.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () =>
      new Promise<void>((resolve) => {
        httpServer.closeAllConnections?.();
        httpServer.close(() => {
          db.close();
          resolve();
        });
      }),
  };
}

let laptopA: TestServer;
let laptopB: TestServer;
const createdUploadFiles: string[] = [];

beforeAll(async () => {
  laptopA = await startIsolatedServer();
  laptopB = await startIsolatedServer();
});

afterAll(async () => {
  for (const relPath of createdUploadFiles) {
    try {
      const full = path.resolve(process.cwd(), 'public', relPath.replace(/^\//, ''));
      if (fs.existsSync(full)) fs.unlinkSync(full);
    } catch {
      // Ignore cleanup errors
    }
  }
  await laptopA.close();
  await laptopB.close();
});

describe('Portable Cross-Laptop Backup (.gendev) & Server Restore', () => {
  it('migrates songs with cues, custom themes, settings, logo, playlist, media items & binary files between two laptops', async () => {
    // 1. Seed Laptop A with custom song + cues, media file, custom theme + logo, and playlist with companion video lyrics
    const createSongRes = await fetch(`${laptopA.baseUrl}/api/songs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Lagu Migrasi Antar Laptop',
        artist: 'Tim Pujian A',
        rawLyrics: 'Bait 1\nPuji Tuhan\n\nReff\nHaleluya Amin',
        cues: {
          title: 'Lagu Migrasi Antar Laptop',
          tempoBpm: 72,
          markers: [{ slideIndex: 0, label: 'Bait 1', timestampSec: 0 }],
        },
      }),
    });
    expect(createSongRes.status).toBe(201);
    const createdSong = (await createSongRes.json()) as { id: string };

    const tinyPngBytes = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64'
    );
    const uploadRes = await fetch(`${laptopA.baseUrl}/api/media/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: 'migrasi_test_bg.png',
        title: 'Background Migrasi Uji',
        category: 'Worship Backgrounds',
        mediaType: 'image',
        mimeType: 'image/png',
        dataBase64: tinyPngBytes.toString('base64'),
        folder: 'Migrasi',
      }),
    });
    expect(uploadRes.status).toBe(201);
    const uploadedMedia = (await uploadRes.json()) as { id: string; url: string };
    createdUploadFiles.push(uploadedMedia.url);

    // Save custom settings + theme + logo on Laptop A
    const currentSettings = (await (await fetch(`${laptopA.baseUrl}/api/settings`)).json()) as Record<
      string,
      unknown
    >;
    const customSettings = {
      ...currentSettings,
      general: {
        ...(currentSettings.general as Record<string, unknown>),
        churchName: 'Gereja Laptop Baru Uji',
      },
      logo: {
        ...(currentSettings.logo as Record<string, unknown>),
        title: 'GEREJA LAPTOP BARU',
        subtitle: 'Ibadah Raya',
      },
      defaultThemeId: 'theme-custom-migrasi',
      customThemes: [
        {
          id: 'theme-custom-migrasi',
          name: 'Tema Migrasi Khusus',
          description: 'Tema kustom untuk uji pindah laptop',
          category: 'motion',
          backgroundType: 'image',
          backgroundUrl: uploadedMedia.url,
          typography: {
            fontFamily: 'Plus Jakarta Sans',
            fontWeight: 700,
            maxFontSize: 78,
            textColor: '#FFFFFF',
          },
        },
      ],
      songThemeMap: {
        [createdSong.id]: 'theme-custom-migrasi',
      },
    };
    const saveSetRes = await fetch(`${laptopA.baseUrl}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(customSettings),
    });
    expect(saveSetRes.status).toBe(200);

    // Save playlist containing song + video companion lyrics on Laptop A
    const playlistPayload = [
      {
        id: 'pl-migrasi-1',
        type: 'song',
        sourceId: createdSong.id,
        title: 'Lagu Migrasi Antar Laptop',
        themeId: 'theme-custom-migrasi',
        slides: [{ id: 's1', label: 'Bait 1', text: 'Puji Tuhan' }],
      },
      {
        id: 'pl-migrasi-video',
        type: 'media',
        sourceId: uploadedMedia.id,
        title: 'Video Ibadah + Lirik',
        backgroundUrl: uploadedMedia.url,
        backgroundType: 'video',
        slides: [{ id: 'vl1', label: 'Lirik Video 1', text: 'Nyanyi bersama' }],
      },
    ];
    const plRes = await fetch(`${laptopA.baseUrl}/api/presentation/playlist`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: playlistPayload }),
    });
    expect(plRes.status).toBe(200);

    // Record Bible bookmark & history
    const bmRes = await fetch(`${laptopA.baseUrl}/api/bible/bookmarks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        versionId: 'tb-id',
        bookName: 'Yohanes',
        chapter: 3,
        verse: 16,
        highlightColor: '#7c3aed',
        note: 'Ayat Migrasi',
      }),
    });
    expect(bmRes.status).toBe(201);

    const histRes = await fetch(`${laptopA.baseUrl}/api/bible/history`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        versionId: 'tb-id',
        bookName: 'Mazmur',
        chapter: 23,
        verse: 1,
        historyType: 'read',
      }),
    });
    expect(histRes.status).toBe(201);

    // 2. Export compact backup + binary asset from Laptop A and package into .gendev ZIP
    const exportA = (await (
      await fetch(`${laptopA.baseUrl}/api/backup/export?compact=1`)
    ).json()) as Record<string, unknown>;
    expect(exportA.format).toBe('gendev_worshipme_backup');
    expect(exportA.schemaVersion).toBe(2);

    const assetResp = await fetch(
      `${laptopA.baseUrl}/api/backup/asset?url=${encodeURIComponent(uploadedMedia.url)}`
    );
    expect(assetResp.status).toBe(200);
    const assetBytes = Buffer.from(await assetResp.arrayBuffer());
    expect(assetBytes.equals(tinyPngBytes)).toBe(true);

    const zip = new JSZip();
    zip.file('database.json', JSON.stringify(exportA));
    zip.file(
      'client-state.json',
      JSON.stringify({
        gendev_schedule_default_typography_v1: JSON.stringify({ maxFontSize: 72 }),
      })
    );
    zip.file(`assets/server/uploads/${path.basename(uploadedMedia.url)}`, assetBytes);
    const archiveBuf = await zip.generateAsync({ type: 'nodebuffer' });

    // Remove the uploaded file on disk temporarily so we prove Laptop B restore writes it back cleanly
    const uploadedDiskPath = path.resolve(
      process.cwd(),
      'public',
      uploadedMedia.url.replace(/^\//, '')
    );
    if (fs.existsSync(uploadedDiskPath)) fs.unlinkSync(uploadedDiskPath);
    expect(fs.existsSync(uploadedDiskPath)).toBe(false);

    // 3. Unpack ZIP on Laptop B, import binary asset, and restore DB in replace mode
    const loadedZip = await JSZip.loadAsync(archiveBuf);
    const unpackedDb = JSON.parse(await loadedZip.file('database.json')!.async('string')) as Record<
      string,
      unknown
    >;
    const unpackedBytes = await loadedZip
      .file(`assets/server/uploads/${path.basename(uploadedMedia.url)}`)!
      .async('nodebuffer');

    const importAssetRes = await fetch(
      `${laptopB.baseUrl}/api/backup/import-asset?url=${encodeURIComponent(uploadedMedia.url)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: new Uint8Array(unpackedBytes),
      }
    );
    expect(importAssetRes.status).toBe(201);
    expect(fs.existsSync(uploadedDiskPath)).toBe(true);
    expect(fs.readFileSync(uploadedDiskPath).equals(tinyPngBytes)).toBe(true);

    const restoreRes = await fetch(`${laptopB.baseUrl}/api/backup/restore`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...unpackedDb, mode: 'replace' }),
    });
    expect(restoreRes.status).toBe(200);
    const restoreJson = (await restoreRes.json()) as {
      ok: boolean;
      mode: string;
      counts: { songs: number; media: number; bookmarks: number; history: number };
    };
    expect(restoreJson.ok).toBe(true);
    expect(restoreJson.mode).toBe('replace');
    expect(restoreJson.counts.songs).toBeGreaterThan(0);
    expect(restoreJson.counts.media).toBeGreaterThan(0);
    expect(restoreJson.counts.bookmarks).toBe(1);
    expect(restoreJson.counts.history).toBe(1);

    // 4. Verify Laptop B serves restored songs + cues, settings + customThemes, media, and playlist
    const songsB = (await (await fetch(`${laptopB.baseUrl}/api/songs`)).json()) as Array<{
      id: string;
      cues?: { tempoBpm?: number };
    }>;
    const restoredSong = songsB.find((s) => s.id === createdSong.id);
    expect(restoredSong).toBeDefined();
    expect(restoredSong?.cues?.tempoBpm).toBe(72);

    const settingsB = (await (await fetch(`${laptopB.baseUrl}/api/settings`)).json()) as {
      general: { churchName: string };
      defaultThemeId: string;
      customThemes: Array<{ id: string; name: string }>;
      songThemeMap: Record<string, string>;
      logo: { title: string };
    };
    expect(settingsB.general.churchName).toBe('Gereja Laptop Baru Uji');
    expect(settingsB.defaultThemeId).toBe('theme-custom-migrasi');
    expect(settingsB.customThemes.some((t) => t.id === 'theme-custom-migrasi')).toBe(true);
    expect(settingsB.songThemeMap[createdSong.id]).toBe('theme-custom-migrasi');
    expect(settingsB.logo.title).toBe('GEREJA LAPTOP BARU');

    const presB = (await (await fetch(`${laptopB.baseUrl}/api/presentation/state`)).json()) as {
      playlist: Array<{ id: string; slides?: Array<{ text: string }> }>;
    };
    expect(presB.playlist.length).toBe(2);
    expect(presB.playlist[1].slides?.[0]?.text).toBe('Nyanyi bersama');

    const mediaB = (await (await fetch(`${laptopB.baseUrl}/api/media`)).json()) as Array<{
      id: string;
      url: string;
    }>;
    expect(mediaB.some((m) => m.id === uploadedMedia.id && m.url === uploadedMedia.url)).toBe(true);
  });

  it('rejects path traversal and unsafe extensions on backup asset routes', async () => {
    const badFetch1 = await fetch(
      `${laptopA.baseUrl}/api/backup/asset?url=${encodeURIComponent('/uploads/../../server.ts')}`
    );
    expect(badFetch1.status).toBe(400);

    const badFetch2 = await fetch(
      `${laptopA.baseUrl}/api/backup/asset?url=${encodeURIComponent('/etc/passwd')}`
    );
    expect(badFetch2.status).toBe(400);

    const badUploadExt = await fetch(
      `${laptopA.baseUrl}/api/backup/import-asset?url=${encodeURIComponent('/uploads/payload.html')}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: new Uint8Array(Buffer.from('<script>alert(1)</script>')),
      }
    );
    expect(badUploadExt.status).toBe(400);

    const badUploadTraversal = await fetch(
      `${laptopA.baseUrl}/api/backup/import-asset?url=${encodeURIComponent('/uploads/../evil.png')}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: new Uint8Array(Buffer.from('png')),
      }
    );
    expect(badUploadTraversal.status).toBe(400);
  });

  it('computes accurate PortableBackupSummary counts across client and DB snapshots', () => {
    const summary = buildBackupSummary(
      {
        exportedAt: '2026-12-18T00:00:00.000Z',
        mode: 'server',
        songs: [{ id: 's1' }, { id: 's2' }],
        media_items: [{ id: 'm1' }],
        worship_services: [{ id: 'srv1' }],
        bible_bookmarks: [{ id: 'b1' }],
        bible_history: [{ id: 'h1' }, { id: 'h2' }],
        presentation_state: { playlist: [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }] },
      },
      {
        gendev_full_settings_v2: JSON.stringify({
          customThemes: [{ id: 't1' }, { id: 't2' }],
          customBibleThemes: [{ id: 'bt1' }],
          logo: { title: 'Gereja' },
        }),
        gendev_schedule_default_typography_v1: JSON.stringify({ maxFontSize: 70 }),
        gendev_media_song_bindings_v1: JSON.stringify({ m1: { songId: 's1' } }),
      },
      [
        {
          kind: 'idb',
          id: 'blob-1',
          originalUrl: 'idb://blob-1',
          zipPath: 'assets/idb/blob-1__bg.jpg',
          name: 'bg.jpg',
          mimeType: 'image/jpeg',
          size: 2048,
        },
      ],
      'gendev-v2'
    );

    expect(summary.songCount).toBe(2);
    expect(summary.mediaCount).toBe(1);
    expect(summary.serviceCount).toBe(1);
    expect(summary.playlistCount).toBe(3);
    expect(summary.customThemeCount).toBe(2);
    expect(summary.customBibleThemeCount).toBe(1);
    expect(summary.bookmarkCount).toBe(1);
    expect(summary.historyCount).toBe(2);
    expect(summary.assetFileCount).toBe(1);
    expect(summary.assetTotalBytes).toBe(2048);
    expect(summary.hasScheduleTypography).toBe(true);
    expect(summary.hasMediaLyricsBindings).toBe(true);
    expect(summary.hasLogoConfig).toBe(true);
  });

  it('StreamingZipBlobBuilder produces valid ZIP archives readable by JSZip with deflated JSON and stored binary blobs', async () => {
    const builder = new StreamingZipBlobBuilder();
    const manifestJson = JSON.stringify({
      format: 'gendev_worshipme_portable_archive',
      title: 'Gereja袋 — UTF8 ✓',
    });
    const binaryBytes = new Uint8Array([1, 2, 3, 4, 255, 128, 64, 0, 99]);
    const mediaBlob = new Blob([binaryBytes], { type: 'video/mp4' });

    await builder.addTextDeflated('manifest.json', manifestJson);
    const uniqueA = builder.makeUniquePath('assets/idb/video-gereja.mp4');
    const uniqueB = builder.makeUniquePath('assets/idb/video-gereja.mp4');
    expect(uniqueB).toBe('assets/idb/video-gereja_2.mp4');

    await builder.addBlobStored(uniqueA, mediaBlob);
    await builder.addBlobStored(uniqueB, mediaBlob);

    const zipBlob = builder.finalize();
    const loaded = await JSZip.loadAsync(await zipBlob.arrayBuffer());

    const readManifest = await loaded.file('manifest.json')?.async('string');
    expect(readManifest).toBe(manifestJson);

    const readMediaA = await loaded.file(uniqueA)?.async('uint8array');
    expect(Array.from(readMediaA || [])).toEqual(Array.from(binaryBytes));
    const readMediaB = await loaded.file(uniqueB)?.async('uint8array');
    expect(Array.from(readMediaB || [])).toEqual(Array.from(binaryBytes));
  });
});
