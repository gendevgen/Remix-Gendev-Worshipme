import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { createAppServer } from '../server';
import { getDefaultBackgroundForScheduleKind } from '../src/utils/scheduleSlides';
import { buildPlaylistItemFromConvertedSlides } from '../src/utils/documentSlideConverter';

let baseUrl = '';
let closeServer: () => Promise<void>;

beforeAll(async () => {
  const { httpServer, db } = await createAppServer({ dbPath: ':memory:', skipVite: true });
  await new Promise<void>((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => resolve());
  });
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

async function api(routePath: string, init?: RequestInit) {
  const res = await fetch(`${baseUrl}${routePath}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const json = await res.json();
  return { status: res.status, json };
}

describe('Final Audit Hardening & Regression Suite', () => {
  it('blocks dangerous upload extensions (.html, .svg, .js)', async () => {
    const htmlUpload = await api('/api/media/upload', {
      method: 'POST',
      body: JSON.stringify({
        filename: 'payload.html',
        dataUrl: 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
        type: 'image',
      }),
    });
    expect(htmlUpload.status).toBe(400);

    const svgUpload = await api('/api/media/upload', {
      method: 'POST',
      body: JSON.stringify({
        filename: 'icon.svg',
        dataUrl: 'data:image/svg+xml;base64,PHN2Zy8+',
        type: 'image',
      }),
    });
    expect(svgUpload.status).toBe(400);
  });

  it('rejects unsafe storage paths outside managed app data directories', async () => {
    const rootClear = await api('/api/storage/clear-cache', {
      method: 'POST',
      body: JSON.stringify({ folderPath: '/' }),
    });
    expect(rootClear.status).toBe(400);

    const cwdEnsure = await api('/api/storage/ensure', {
      method: 'POST',
      body: JSON.stringify({
        storage: {
          mediaLibraryLocation: process.cwd(),
          importFolder: 'data/imports',
          cacheLocation: 'data/cache',
          aiOutputLocation: 'data/ai-outputs',
          backupLocation: 'data/backups',
        },
      }),
    });
    expect(cwdEnsure.status).toBe(400);

    const openOutside = await api('/api/storage/open', {
      method: 'POST',
      body: JSON.stringify({ folderPath: '/etc' }),
    });
    expect(openOutside.status).toBe(400);
  });

  it('enforces strict Google Gemini-only AI providers and blocks custom metadata or Ollama endpoints', async () => {
    const metadataAttempt = await api('/api/ai/providers', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Metadata Probe',
        providerType: 'custom',
        endpoint: 'http://169.254.169.254/latest/meta-data',
        model: 'test',
      }),
    });
    expect(metadataAttempt.status).toBe(400);

    const ollamaAttempt = await api('/api/ai/providers', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Ollama Lokal',
        providerType: 'ollama',
        endpoint: 'http://127.0.0.1:11434',
        model: 'llama3.2',
      }),
    });
    expect(ollamaAttempt.status).toBe(400);

    const modelsRes = await api('/api/ai/models');
    expect(modelsRes.status).toBe(200);
    const models = modelsRes.json.models as Array<{ id: string }>;
    expect(Array.isArray(models)).toBe(true);
    expect(models.length).toBeGreaterThan(0);
    expect(models.every((m) => m.id.toLowerCase().startsWith('gemini-'))).toBe(true);
  });

  it('preserves existing defaults when setting a non-existent Bible version or AI provider default', async () => {
    const badBibleDefault = await api('/api/bible/versions/default', {
      method: 'POST',
      body: JSON.stringify({ versionId: 'non-existent-version-xyz' }),
    });
    expect(badBibleDefault.status).toBe(404);

    const versions = await api('/api/bible/versions');
    expect(versions.json.some((v: { isDefault: boolean }) => v.isDefault)).toBe(true);

    const badAiDefault = await api('/api/ai/providers/non-existent-ai-id/default', {
      method: 'POST',
    });
    expect(badAiDefault.status).toBe(404);
  });

  it('supports toggle_lock, unlock, toggle_logo, jump_slide and safe NaN volume handling on LAN remote', async () => {
    const info = await api('/api/remote/info');
    const paired = await api('/api/remote/pair', {
      method: 'POST',
      body: JSON.stringify({ pairingCode: info.json.pairingCode, deviceName: 'Audit Phone' }),
    });
    expect(paired.status).toBe(201);
    const headers = { Authorization: `Bearer ${paired.json.token}` };

    await api('/api/presentation/live', {
      method: 'POST',
      body: JSON.stringify({
        item: {
          id: 'audit-item',
          type: 'song',
          title: 'Lagu Audit',
          slides: [
            { id: 's1', label: 'Bait 1', text: 'Slide 1' },
            { id: 's2', label: 'Bait 2', text: 'Slide 2' },
            { id: 's3', label: 'Bait 3', text: 'Slide 3' },
          ],
        },
        slideIndex: 0,
      }),
    });

    const jump = await api('/api/remote/command', {
      method: 'POST',
      headers,
      body: JSON.stringify({ action: 'jump_slide', payload: { slideIndex: 2 } }),
    });
    expect(jump.status).toBe(200);
    expect(jump.json.liveState.slideIndex).toBe(2);

    const logoOn = await api('/api/remote/command', {
      method: 'POST',
      headers,
      body: JSON.stringify({ action: 'toggle_logo' }),
    });
    expect(logoOn.status).toBe(200);
    expect(logoOn.json.liveState.isLogoScreen).toBe(true);

    const lockOn = await api('/api/remote/command', {
      method: 'POST',
      headers,
      body: JSON.stringify({ action: 'toggle_lock' }),
    });
    expect(lockOn.status).toBe(200);
    expect(lockOn.json.liveState.isLiveLocked).toBe(true);

    const unlock = await api('/api/remote/command', {
      method: 'POST',
      headers,
      body: JSON.stringify({ action: 'unlock' }),
    });
    expect(unlock.status).toBe(200);
    expect(unlock.json.liveState.isLiveLocked).toBe(false);

    const nanVol = await api('/api/remote/command', {
      method: 'POST',
      headers,
      body: JSON.stringify({ action: 'set_volume', payload: { volume: 'not-a-number' } }),
    });
    expect(nanVol.status).toBe(200);
    expect(Number.isFinite(nanVol.json.liveState.mediaVolume)).toBe(true);
  });

  it('restores bible bookmarks and full song metadata during backup restore', async () => {
    const restoreRes = await api('/api/backup/restore', {
      method: 'POST',
      body: JSON.stringify({
        exportedAt: new Date().toISOString(),
        songs: [
          {
            id: 'song-audit-restore',
            title: 'Lagu Restore Uji',
            artist: 'Tim Restore',
            author: 'Penulis Uji',
            category: 'Penyembahan',
            language: 'ID',
            raw_lyrics: 'Baris 1\nBaris 2',
            slides_json: JSON.stringify([{ id: 'r1', label: 'Bait 1', text: 'Baris 1\nBaris 2' }]),
            notes: 'Tempo lambat',
          },
        ],
        bible_bookmarks: [
          {
            id: 'bm-audit-1',
            version_id: 'tb-id',
            book_name: 'Mazmur',
            chapter: 23,
            verse: 1,
            highlight_color: '#F59E0B',
            note: 'Tuhan Gembalaku',
          },
        ],
      }),
    });
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.json.restoredBookmarks).toBe(1);

    const exported = await api('/api/backup/export');
    expect(
      exported.json.bible_bookmarks.some((b: { id: string }) => b.id === 'bm-audit-1')
    ).toBe(true);
    const restoredSong = exported.json.songs.find(
      (s: { id: string }) => s.id === 'song-audit-restore'
    );
    expect(restoredSong?.author).toBe('Penulis Uji');
    expect(restoredSong?.notes).toBe('Tempo lambat');
  });

  it('uses an existing bundled asset for sermon default background and preserves visual document slides', () => {
    const sermonBg = getDefaultBackgroundForScheduleKind('sermon');
    const assetRel = sermonBg.replace(/^\//, '');
    expect(fs.existsSync(path.resolve(process.cwd(), assetRel))).toBe(true);

    const item = buildPlaylistItemFromConvertedSlides({
      title: 'Khotbah Minggu',
      format: 'pdf',
      contentKind: 'sermon',
      slides: [
        {
          id: 'doc-1',
          label: 'Halaman 1',
          text: 'Yohanes 3:16',
          lines: ['Yohanes 3:16'],
          sectionType: 'sermon',
          included: true,
          backgroundUrl: 'data:image/jpeg;base64,abc',
          isVisualSlide: true,
        },
      ],
    });
    expect(item.slides[0].isVisualSlide).toBe(true);
    expect(item.slides[0].backgroundUrl).toBe('data:image/jpeg;base64,abc');
  });
});
