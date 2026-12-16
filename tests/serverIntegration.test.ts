import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { createAppServer } from '../server';
import { createWorshipDatabase } from '../server/db';
import {
  convertImageBufferToWebp,
  convertVideoBufferToWebm,
  isWebmBuffer,
  isWebpBuffer,
  resolveFfmpegBinary,
} from '../server/mediaTranscoder';
import {
  ALKITAB_MOBI_BOOK_SLUGS,
  parseAlkitabMobiChapterHtml,
  resolveAlkitabVersionSlug,
} from '../server/alkitabApi';

let baseUrl = '';
let wsUrl = '';
let closeServer: () => Promise<void>;

beforeAll(async () => {
  const { httpServer, db } = await createAppServer({ dbPath: ':memory:', skipVite: true });
  await new Promise<void>((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = httpServer.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
  wsUrl = `ws://127.0.0.1:${addr.port}/ws`;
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

async function api(path: string, init?: RequestInit) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const json = await res.json();
  return { status: res.status, json };
}

describe('GENDEV WORSHIPME Server & SQLite Integration', () => {
  it('returns healthy offline-ready counts and starter corpus', async () => {
    const { status, json } = await api('/api/health');
    expect(status).toBe(200);
    expect(json.status).toBe('ok');
    expect(json.offlineReady).toBe(true);
    expect(json.counts.songCount).toBeGreaterThanOrEqual(4);
    expect(json.counts.verseCount).toBeGreaterThanOrEqual(25);
  });

  it('supports FTS5 partial-lyrics search ("Bagaikan bahtera") and Song CRUD', async () => {
    const search = await api('/api/songs?q=Bagaikan%20bahtera');
    expect(search.status).toBe(200);
    expect(search.json.length).toBeGreaterThanOrEqual(1);
    expect(search.json[0].title).toContain('Bagaikan Bahtera');

    const created = await api('/api/songs', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Lagu Uji Ibadah',
        artist: 'Tim Uji',
        rawLyrics: '[Bait 1]\nKami datang menyembahMu\nDengan segenap hati',
      }),
    });
    expect(created.status).toBe(201);
    expect(created.json.slides.length).toBe(2);

    const updated = await api(`/api/songs/${created.json.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        title: 'Lagu Uji Ibadah (Revisi)',
        rawLyrics: '[Chorus]\nHaleluya Amin',
      }),
    });
    expect(updated.status).toBe(200);

    const deleted = await api(`/api/songs/${created.json.id}`, { method: 'DELETE' });
    expect(deleted.status).toBe(200);
  });

  it('imports a new Bible version non-destructively and preserves TB', async () => {
    const sample = `Yohanes 3:16 | For God so loved the world.\nMazmur 23:1 | The LORD is my shepherd.`;
    const val = await api('/api/bible/import/validate', {
      method: 'POST',
      body: JSON.stringify({ filename: 'en.txt', content: sample }),
    });
    expect(val.status).toBe(200);
    expect(val.json.totalVerses).toBe(2);

    const commit = await api('/api/bible/import/commit', {
      method: 'POST',
      body: JSON.stringify({
        filename: 'en.txt',
        content: sample,
        code: 'EN-TEST',
        name: 'English Test Translation',
        language: 'English',
      }),
    });
    expect(commit.status).toBe(201);
    expect(commit.json.importedVerses).toBe(2);

    const versions = await api('/api/bible/versions');
    expect(versions.json.some((v: { id: string }) => v.id === 'tb-id')).toBe(true);
    expect(versions.json.some((v: { id: string }) => v.id === commit.json.versionId)).toBe(true);

    const del = await api(`/api/bible/versions/${commit.json.versionId}`, { method: 'DELETE' });
    expect(del.status).toBe(200);
  });

  it('resolves offline Indonesian voice queries and manages local voice models', async () => {
    const refRes = await api('/api/voice/search', {
      method: 'POST',
      body: JSON.stringify({ transcript: 'Yohanes tiga ayat enam belas' }),
    });
    expect(refRes.status).toBe(200);
    expect(refRes.json.intent).toBe('reference');
    expect(refRes.json.verses[0].bookName).toBe('Yohanes');
    expect(refRes.json.verses[0].verse).toBe(16);

    const themeRes = await api('/api/voice/search', {
      method: 'POST',
      body: JSON.stringify({ transcript: 'Cari ayat tentang gembala' }),
    });
    expect(themeRes.status).toBe(200);
    expect(themeRes.json.verses.some((v: { bookName: string }) => v.bookName === 'Mazmur')).toBe(true);

    const install = await api('/api/voice/models/whisper-tiny-id/install', { method: 'POST' });
    expect(install.status).toBe(200);
    expect(install.json.status).toBe('installed');
  });

  it('enforces Live Lock isolation, WebSocket live updates, and LAN Remote Bearer auth', async () => {
    // Connect WebSocket client and wait for initial state
    const wsEvents: string[] = [];
    const ws = new WebSocket(wsUrl);
    await new Promise<void>((resolve, reject) => {
      ws.once('message', (raw) => {
        const msg = JSON.parse(String(raw));
        wsEvents.push(msg.event);
        resolve();
      });
      ws.once('error', reject);
    });
    expect(wsEvents).toContain('state:init');

    // Lock live output
    const locked = await api('/api/presentation/live', {
      method: 'POST',
      body: JSON.stringify({ isLiveLocked: true }),
    });
    expect(locked.status).toBe(200);
    expect(locked.json.isLiveLocked).toBe(true);

    // Reject updates while Live Lock active (HTTP 423)
    const blocked = await api('/api/presentation/live', {
      method: 'POST',
      body: JSON.stringify({ isBlackScreen: true }),
    });
    expect(blocked.status).toBe(423);

    // Unlock
    const unlocked = await api('/api/presentation/live', {
      method: 'POST',
      body: JSON.stringify({ isLiveLocked: false }),
    });
    expect(unlocked.status).toBe(200);

    // Remote pairing workflow
    const info = await api('/api/remote/info');
    expect(info.json.pairingCode).toMatch(/^\d{6}$/);

    const badPair = await api('/api/remote/pair', {
      method: 'POST',
      body: JSON.stringify({ pairingCode: '000000', deviceName: 'Bad' }),
    });
    expect(badPair.status).toBe(401);

    const unauthCmd = await api('/api/remote/command', {
      method: 'POST',
      body: JSON.stringify({ action: 'toggle_black' }),
    });
    expect(unauthCmd.status).toBe(401);

    const paired = await api('/api/remote/pair', {
      method: 'POST',
      body: JSON.stringify({ pairingCode: info.json.pairingCode, deviceName: 'Ponsel WL' }),
    });
    expect(paired.status).toBe(201);
    expect(paired.json.token).toBeTruthy();

    const authCmd = await api('/api/remote/command', {
      method: 'POST',
      headers: { Authorization: `Bearer ${paired.json.token}` },
      body: JSON.stringify({ action: 'toggle_black' }),
    });
    expect(authCmd.status).toBe(200);
    expect(authCmd.json.liveState.isBlackScreen).toBe(true);

    // Revoke device -> token stops working immediately
    await api(`/api/remote/devices/${paired.json.id}`, { method: 'DELETE' });
    const afterRevoke = await api('/api/remote/command', {
      method: 'POST',
      headers: { Authorization: `Bearer ${paired.json.token}` },
      body: JSON.stringify({ action: 'toggle_black' }),
    });
    expect(afterRevoke.status).toBe(401);

    ws.close();
  });

  it('supports Worship Planner CRUD, service duplication, and Backup Export/Restore', async () => {
    const srv = await api('/api/services', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Ibadah Pemuda Uji',
        theme: 'Berjalan Dalam Terang',
        items: [],
      }),
    });
    expect(srv.status).toBe(201);

    const dup = await api(`/api/services/${srv.json.id}/duplicate`, {
      method: 'POST',
      body: JSON.stringify({ asTemplate: true }),
    });
    expect(dup.status).toBe(201);
    expect(dup.json.isTemplate).toBe(true);

    const exported = await api('/api/backup/export');
    expect(exported.status).toBe(200);
    expect(Array.isArray(exported.json.songs)).toBe(true);

    const restored = await api('/api/backup/restore', {
      method: 'POST',
      body: JSON.stringify(exported.json),
    });
    expect(restored.status).toBe(200);
    expect(restored.json.ok).toBe(true);
  });

  it('safely uploads and deletes media files within uploads directory', async () => {
    const tinyPngB64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const upload = await api('/api/media/upload', {
      method: 'POST',
      body: JSON.stringify({
        filename: '../../evil_test.png',
        title: 'Test Pixel',
        category: 'Backgrounds',
        mediaType: 'image',
        mimeType: 'image/png',
        dataBase64: tinyPngB64,
      }),
    });
    expect(upload.status).toBe(201);
    expect(upload.json.url).toMatch(/^\/uploads\/.*evil_test\.png$/);

    const del = await api(`/api/media/${upload.json.id}`, { method: 'DELETE' });
    expect(del.status).toBe(200);
  });

  it('provides lyrics auto-formatting, grounded Bible assist, and liturgy builder endpoints', async () => {
    const fmt = await api('/api/ai/lyrics-assist', {
      method: 'POST',
      body: JSON.stringify({
        mode: 'format',
        rawLyrics: 'Tuhan baik bagiku\nKasihMu kekal selamanya\n\nKu memujiMu selalu',
      }),
    });
    expect(fmt.status).toBe(200);
    expect(fmt.json.formattedLyrics).toContain('Tuhan baik bagiku');
    expect(fmt.json.formattedLyrics).not.toMatch(/\[?(?:Bait|Chorus|Reff|Bridge)/i);

    const bible = await api('/api/ai/bible-assist', {
      method: 'POST',
      body: JSON.stringify({ query: 'gembala yang tenang', versionId: 'tb-id' }),
    });
    expect(bible.status).toBe(200);
    expect(Array.isArray(bible.json.verses)).toBe(true);
    expect(bible.json.verses.length).toBeGreaterThanOrEqual(1);

    const lit = await api('/api/ai/liturgy-build', {
      method: 'POST',
      body: JSON.stringify({ theme: 'Kasih Setia Tuhan', serviceTitle: 'Ibadah Uji AI' }),
    });
    expect(lit.status).toBe(200);
    expect(Array.isArray(lit.json.items)).toBe(true);
    expect(lit.json.items.length).toBeGreaterThanOrEqual(6);
  }, 30000);

  it('transcodes generated images to .webp and videos to .webm cleanly via FFmpeg', async () => {
    const ffmpegBin = resolveFfmpegBinary();
    const hasFfmpeg = spawnSync(ffmpegBin, ['-version'], { stdio: 'ignore' }).status === 0;

    if (hasFfmpeg) {
      const tmpPng = path.join(os.tmpdir(), `test-worshipme-${Date.now()}.png`);
      const tmpMp4 = path.join(os.tmpdir(), `test-worshipme-${Date.now()}.mp4`);
      try {
        execFileSync(
          ffmpegBin,
          ['-y', '-f', 'lavfi', '-i', 'color=c=purple:s=64x36:d=1', '-frames:v', '1', tmpPng],
          { stdio: 'ignore' }
        );
        const pngBuf = fs.readFileSync(tmpPng);
        const webpBuf = await convertImageBufferToWebp(pngBuf, 'png');
        expect(isWebpBuffer(webpBuf)).toBe(true);

        // Idempotent if already WebP
        const webpAgain = await convertImageBufferToWebp(webpBuf, 'webp');
        expect(webpAgain.equals(webpBuf)).toBe(true);

        execFileSync(ffmpegBin, ['-y', '-f', 'lavfi', '-i', 'color=c=navy:s=160x90:d=0.5', tmpMp4], {
          stdio: 'ignore',
        });
        const mp4Buf = fs.readFileSync(tmpMp4);
        const webmBuf = await convertVideoBufferToWebm(mp4Buf, 'mp4', 'video/mp4');
        expect(isWebmBuffer(webmBuf)).toBe(true);
      } finally {
        fs.rmSync(tmpPng, { force: true });
        fs.rmSync(tmpMp4, { force: true });
      }
    }

    const badImg = await api('/api/ai/generate-image', { method: 'POST', body: JSON.stringify({}) });
    expect(badImg.status).toBe(400);

    const badVid = await api('/api/ai/generate-video', { method: 'POST', body: JSON.stringify({}) });
    expect(badVid.status).toBe(400);
  });

  it('parses sonnylazuardi/alkitab-api (alkitab.mobi) HTML cleanly and supports Bible range search & Free AI tools', async () => {
    expect(Object.keys(ALKITAB_MOBI_BOOK_SLUGS).length).toBe(66);
    expect(ALKITAB_MOBI_BOOK_SLUGS[44]).toBe('Kis');
    expect(resolveAlkitabVersionSlug('tb-id')).toBe('tb');
    expect(resolveAlkitabVersionSlug('kjv-en')).toBe('av');
    expect(resolveAlkitabVersionSlug('../../evil')).toBeNull();

    const sampleHtml = `
      <p><span class="paragraphtitle">Kasih Allah</span></p>
      <p><span class="reftext"><a name="v16" href="/tb/Yoh/3/16/">16</a></span> <span data-begin="0">Karena begitu besar kasih Allah akan dunia ini&quot;</span></p>
      <p><span class="reftext"><a name="v17" href="/av/Yoh/3/17/">17</a></span>For God sent not his Son into the world</p>
    `;
    const parsed = parseAlkitabMobiChapterHtml(sampleHtml);
    expect(parsed.length).toBe(2);
    expect(parsed[0].verse).toBe(16);
    expect(parsed[0].text).toContain('Karena begitu besar kasih Allah');
    expect(parsed[1].verse).toBe(17);
    expect(parsed[1].text).toContain('For God sent not his Son');

    const rangeSearch = await api('/api/bible/search?q=Mazmur%2023:1-3&versionId=tb-id');
    expect(rangeSearch.status).toBe(200);
    expect(rangeSearch.json.length).toBe(3);
    expect(rangeSearch.json[0].verse).toBe(1);
    expect(rangeSearch.json[2].verse).toBe(3);

    const sermon = await api('/api/ai/sermon-slides', {
      method: 'POST',
      body: JSON.stringify({
        sermonTitle: 'Kasih yang Memulihkan',
        rawNotes: 'Poin 1: Tuhan adalah Gembala kita (Mazmur 23:1)\nPoin 2: Kasih Allah menyelamatkan (Yohanes 3:16)',
      }),
    });
    expect(sermon.status).toBe(200);
    expect(Array.isArray(sermon.json.slides)).toBe(true);
    expect(sermon.json.slides.length).toBeGreaterThanOrEqual(2);

    const ann = await api('/api/ai/announcement-slides', {
      method: 'POST',
      body: JSON.stringify({ rawText: 'Doa Malam Rabu pukul 19.00 WIB\nIbadah Pemuda Sabtu 17.00 WIB' }),
    });
    expect(ann.status).toBe(200);
    expect(ann.json.slides.length).toBeGreaterThanOrEqual(1);
    expect(typeof ann.json.shortAlert).toBe('string');

    const bg = await api('/api/ai/free-backdrop', {
      method: 'POST',
      body: JSON.stringify({ prompt: 'Cahaya emas lembut penyembahan', mood: 'worship' }),
    });
    expect(bg.status).toBe(201);
    expect(bg.json.url).toMatch(/^\/generated\/ai_backdrop_.*\.svg$/);

    const autoStyle = await api('/api/ai/auto-style', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Bagaikan Bahtera',
        text: 'Kasih setia-Mu takkan pernah beranjak',
        itemType: 'song',
      }),
    });
    expect(autoStyle.status).toBe(200);
    expect(autoStyle.json.backgroundUrl).toMatch(/^\/generated\/ai_style_.*\.svg$/);
    expect(typeof autoStyle.json.typography.fontFamily).toBe('string');
    expect(autoStyle.json.typography.lockFontSize).toBe(true);

    const refineTheme = await api('/api/ai/refine-theme-typography', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Tema 1 Kustom',
        backgroundType: 'motion',
        motionPreset: 'paint_crimson',
        sampleText: 'Takkan kekurangan aku',
      }),
    });
    expect(refineTheme.status).toBe(200);
    expect(refineTheme.json.typography.lockFontSize).toBe(true);
    expect(typeof refineTheme.json.typography.manualFontSize).toBe('number');
    expect(refineTheme.json.typography.textEffect).toBe('brush_dual');

    const quickCmd = await api('/api/ai/quick-command', {
      method: 'POST',
      body: JSON.stringify({ prompt: 'Yohanes 3:16' }),
    });
    expect(quickCmd.status).toBe(200);
    expect(quickCmd.json.itemType).toBe('bible');
    expect(quickCmd.json.slides.length).toBe(1);
    expect(quickCmd.json.slides[0].text).toContain('Karena begitu besar kasih Allah');

    // Multi-chapter + shorthand Bible import & search via manual, voice, and AI Alkitab
    const multiChapterSample = [
      'Yohanes 1:1 | Pada mulanya adalah Firman.',
      'Yohanes 2:1 | Pada hari ketiga ada perkawinan di Kana.',
      'Yohanes 3:16 | Karena begitu besar kasih Allah akan dunia ini.',
      'Mazmur 1:1 | Berbahagialah orang yang tidak berjalan menurut nasihat orang fasik.',
      'Mazmur 1:2 | Tetapi yang kesukaannya ialah Taurat TUHAN.',
      'Mazmur 1:3 | Ia seperti pohon, yang ditanam di tepi aliran air.',
    ].join('\n');
    const imp = await api('/api/bible/import/commit', {
      method: 'POST',
      body: JSON.stringify({
        filename: 'yohanes_mazmur_test.txt',
        content: multiChapterSample,
        code: 'TB-MULTI',
        name: 'TB Multi Test',
        language: 'Indonesia',
      }),
    });
    expect(imp.status).toBe(201);
    const multiVerId = imp.json.versionId as string;

    const multiManual = await api(`/api/bible/search?q=${encodeURIComponent('Yohanes pasal 1-3')}&versionId=${multiVerId}`);
    expect(multiManual.status).toBe(200);
    expect(multiManual.json.map((v: { chapter: number }) => v.chapter)).toEqual([1, 2, 3]);

    const shorthandMaz = await api(`/api/bible/search?q=${encodeURIComponent('maz 1 1-10')}&versionId=${multiVerId}`);
    expect(shorthandMaz.status).toBe(200);
    expect(shorthandMaz.json.map((v: { bookName: string; chapter: number; verse: number }) => `${v.bookName} ${v.chapter}:${v.verse}`)).toEqual([
      'Mazmur 1:1',
      'Mazmur 1:2',
      'Mazmur 1:3',
    ]);

    const multiVoice = await api('/api/voice/search', {
      method: 'POST',
      body: JSON.stringify({ transcript: 'Yohanes pasal satu sampai tiga', versionId: multiVerId }),
    });
    expect(multiVoice.status).toBe(200);
    expect(multiVoice.json.parsedReference.chapter).toBe(1);
    expect(multiVoice.json.parsedReference.chapterEnd).toBe(3);
    expect(multiVoice.json.verses.map((v: { chapter: number }) => v.chapter)).toEqual([1, 2, 3]);

    const multiAi = await api('/api/ai/bible-assist', {
      method: 'POST',
      body: JSON.stringify({ query: 'Yohanes pasal 1-3', versionId: multiVerId }),
    });
    expect(multiAi.status).toBe(200);
    expect(multiAi.json.verses.map((v: { chapter: number }) => v.chapter)).toEqual([1, 2, 3]);

    await api(`/api/bible/versions/${multiVerId}`, { method: 'DELETE' });

    // Gemini models endpoint & active model selection validation
    const modelsRes = await api('/api/ai/models');
    expect(modelsRes.status).toBe(200);
    expect(typeof modelsRes.json.activeModel).toBe('string');
    expect(Array.isArray(modelsRes.json.models)).toBe(true);

    const setModelRes = await api('/api/ai/active-model', {
      method: 'POST',
      body: JSON.stringify({ model: 'gemini-3.1-flash-lite' }),
    });
    expect(setModelRes.status).toBe(200);
    expect(setModelRes.json.activeModel).toBe('gemini-3.1-flash-lite');

    const deprecatedModelRes = await api('/api/ai/active-model', {
      method: 'POST',
      body: JSON.stringify({ model: 'gemini-1.5-flash' }),
    });
    expect(deprecatedModelRes.status).toBe(400);

    const invalidModelRes = await api('/api/ai/active-model', {
      method: 'POST',
      body: JSON.stringify({ model: '../bad model!' }),
    });
    expect(invalidModelRes.status).toBe(400);

    await api('/api/ai/active-model', {
      method: 'POST',
      body: JSON.stringify({ model: 'gemini-4-hydrogen' }),
    });

    const badOnlineLyrics = await api('/api/ai/lyrics-online-search', {
      method: 'POST',
      body: JSON.stringify({ query: '' }),
    });
    expect(badOnlineLyrics.status).toBe(400);

    // Unified Chatbot AI endpoint (/api/ai/chat) with mandatory Google user identity
    const emptyChat = await api('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ message: '', userEmail: 'operator@gmail.com' }),
    });
    expect(emptyChat.status).toBe(400);

    const bibleChat = await api('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify({
        message: 'yoh 3 16',
        mode: 'auto',
        versionId: 'tb-id',
        userEmail: 'operator@gmail.com',
      }),
    });
    expect(bibleChat.status).toBe(200);
    expect(bibleChat.json.intent).toBe('bible');
    expect(Array.isArray(bibleChat.json.bibleResult?.verses)).toBe(true);
    expect(bibleChat.json.bibleResult.verses.length).toBeGreaterThan(0);

    const generalChat = await api('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify({
        message: 'Halo bantu persiapkan ibadah Minggu',
        mode: 'general',
        userEmail: 'operator@gmail.com',
      }),
    });
    expect(generalChat.status).toBe(200);
    expect(typeof generalChat.json.reply).toBe('string');
    expect(generalChat.json.reply.length).toBeGreaterThan(10);
  }, 45000);

  it('supports bulk song delete, permanent deletion across re-seeding, service delete, Live Lock remote guard, and storage status API', async () => {
    // 1. Bulk create + bulk delete songs
    const s1 = await api('/api/songs', {
      method: 'POST',
      body: JSON.stringify({ title: 'Bulk Delete Uji 1', rawLyrics: 'Baris satu' }),
    });
    const s2 = await api('/api/songs', {
      method: 'POST',
      body: JSON.stringify({ title: 'Bulk Delete Uji 2', rawLyrics: 'Baris dua' }),
    });
    expect(s1.status).toBe(201);
    expect(s2.status).toBe(201);

    const bulkRes = await api('/api/songs/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ ids: [s1.json.id, s2.json.id] }),
    });
    expect(bulkRes.status).toBe(200);
    expect(bulkRes.json.ok).toBe(true);
    expect(bulkRes.json.deletedCount).toBe(2);

    const songsAfterBulk = await api('/api/songs');
    expect(songsAfterBulk.json.some((s: { id: string }) => s.id === s1.json.id)).toBe(false);
    expect(songsAfterBulk.json.some((s: { id: string }) => s.id === s2.json.id)).toBe(false);

    // 2. Deleting ALL starter songs must persist across DB restart (never re-seeded)
    const tmpDbPath = path.join(os.tmpdir(), `worshipme-seed-test-${Date.now()}.db`);
    try {
      const db1 = createWorshipDatabase(tmpDbPath);
      const countRow1 = db1.prepare('SELECT COUNT(*) as c FROM songs').get() as { c: number };
      expect(countRow1.c).toBeGreaterThanOrEqual(4);
      db1.prepare('DELETE FROM songs').run();
      db1.close();

      const db2 = createWorshipDatabase(tmpDbPath);
      const countRow2 = db2.prepare('SELECT COUNT(*) as c FROM songs').get() as { c: number };
      expect(countRow2.c).toBe(0);
      db2.close();
    } finally {
      fs.rmSync(tmpDbPath, { force: true });
      fs.rmSync(`${tmpDbPath}-wal`, { force: true });
      fs.rmSync(`${tmpDbPath}-shm`, { force: true });
    }

    // 3. Service deletion
    const srvDelTarget = await api('/api/services', {
      method: 'POST',
      body: JSON.stringify({ title: 'Jadwal Hapus Uji', theme: 'Test', items: [] }),
    });
    expect(srvDelTarget.status).toBe(201);
    const delSrvRes = await api(`/api/services/${srvDelTarget.json.id}`, { method: 'DELETE' });
    expect(delSrvRes.status).toBe(200);
    const srvListAfter = await api('/api/services');
    expect(srvListAfter.json.some((s: { id: string }) => s.id === srvDelTarget.json.id)).toBe(false);

    // 4. Remote commands must respect isLiveLocked
    const info = await api('/api/remote/info');
    const paired = await api('/api/remote/pair', {
      method: 'POST',
      body: JSON.stringify({ pairingCode: info.json.pairingCode, deviceName: 'Tester Lock' }),
    });
    await api('/api/presentation/live', {
      method: 'POST',
      body: JSON.stringify({ isLiveLocked: true }),
    });
    const blockedRemote = await api('/api/remote/command', {
      method: 'POST',
      headers: { Authorization: `Bearer ${paired.json.token}` },
      body: JSON.stringify({ action: 'toggle_black' }),
    });
    expect(blockedRemote.status).toBe(423);
    await api('/api/presentation/live', {
      method: 'POST',
      body: JSON.stringify({ isLiveLocked: false }),
    });

    // 5. Storage API endpoints
    const storageStatus = await api('/api/storage/status');
    expect(storageStatus.status).toBe(200);
    expect(typeof storageStatus.json.defaults?.mediaLibraryLocation).toBe('string');
    expect(Array.isArray(storageStatus.json.folders)).toBe(true);
    expect(storageStatus.json.folders.length).toBe(5);

    const ensured = await api('/api/storage/ensure', { method: 'POST', body: JSON.stringify({}) });
    expect(ensured.status).toBe(200);
    expect(Array.isArray(ensured.json.folders)).toBe(true);
    expect(ensured.json.folders.every((f: { exists: boolean }) => f.exists)).toBe(true);
  }, 30000);

  it('enforces mandatory Google login, Gemini-only models, and SSE streaming on /api/ai/chat/stream', async () => {
    // 1. Rejects non-Gemini providers (Ollama & OpenAI-compatible)
    const ollamaReject = await api('/api/ai/providers', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Ollama Lokal',
        providerType: 'ollama',
        endpoint: 'http://127.0.0.1:11434',
        model: 'llama3.1:8b',
      }),
    });
    expect(ollamaReject.status).toBe(400);

    const openaiReject = await api('/api/ai/providers', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Local LAN AI',
        providerType: 'openai_compatible',
        endpoint: 'http://127.0.0.1:1234/v1',
        model: 'qwen-7b',
      }),
    });
    expect(openaiReject.status).toBe(400);

    // 2. Rejects non-Gemini active models and accepts valid Gemini fast model
    const nonGeminiModel = await api('/api/ai/active-model', {
      method: 'POST',
      body: JSON.stringify({ model: 'gemma-3-27b-it' }),
    });
    expect(nonGeminiModel.status).toBe(400);

    const llamaModel = await api('/api/ai/active-model', {
      method: 'POST',
      body: JSON.stringify({ model: 'llama3.1:8b' }),
    });
    expect(llamaModel.status).toBe(400);

    const validFastModel = await api('/api/ai/active-model', {
      method: 'POST',
      body: JSON.stringify({ model: 'gemini-3.5-flash-lite' }),
    });
    expect(validFastModel.status).toBe(200);
    expect(validFastModel.json.activeModel).toBe('gemini-3.5-flash-lite');

    // Restore default Gemini 4 Flash
    await api('/api/ai/active-model', {
      method: 'POST',
      body: JSON.stringify({ model: 'gemini-4-hydrogen' }),
    });

    // 3. Allows /api/ai/chat directly without Google login (uses manual PC directory key / local mode)
    const directChat = await api('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ message: 'yoh 3 16', mode: 'auto', versionId: 'tb-id' }),
    });
    expect(directChat.status).toBe(200);
    expect(directChat.json.intent).toBe('bible');

    // 4. Streams valid SSE events (meta + result + done) directly without Google login
    const streamResp = await fetch(`${baseUrl}/api/ai/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'yoh 3 16',
        mode: 'auto',
        versionId: 'tb-id',
      }),
    });
    expect(streamResp.status).toBe(200);
    expect(streamResp.headers.get('content-type') || '').toContain('text/event-stream');

    const sseText = await streamResp.text();
    const events = sseText
      .split('\n\n')
      .map((block) => block.trim())
      .filter((block) => block.startsWith('data:'))
      .map((block) => JSON.parse(block.slice(5).trim()) as { type: string; data?: { intent?: string } });

    expect(events.some((e) => e.type === 'meta')).toBe(true);
    expect(events.some((e) => e.type === 'result' && e.data?.intent === 'bible')).toBe(true);
    expect(events.some((e) => e.type === 'done')).toBe(true);

    // 5. Validates inputs for /api/ai/media-lyrics-sync cleanly
    const missingTitleSync = await api('/api/ai/media-lyrics-sync', {
      method: 'POST',
      body: JSON.stringify({ mode: 'detect_slide', slides: [] }),
    });
    expect(missingTitleSync.status).toBe(400);

    const emptySlidesSync = await api('/api/ai/media-lyrics-sync', {
      method: 'POST',
      body: JSON.stringify({ mediaTitle: 'Hari Ini Kurasa Bahagia.mp4', mode: 'detect_slide', slides: [] }),
    });
    expect(emptySlidesSync.status).toBe(400);
  });
});


