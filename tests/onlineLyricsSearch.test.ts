import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { createAppServer } from '../server';
import { DEPMUS_EMBEDDED_SONGS } from '../src/data/depmusSongs';
import {
  isChordOnlyLine,
  parseAlkitabAppSearchHtml,
  parseAlkitabAppSongHtml,
  parseDepmusCatalogHtml,
  parseKidungWpJsonPosts,
  parseUnlimitedWorshipSearchHtml,
  parseUnlimitedWorshipSongHtml,
  stripChordsFromLyrics,
} from '../src/utils/onlineLyricsParsers';

describe('Multi-Source Worship Lyrics Search & Offline Depmus Embedding', () => {
  it('embeds 400+ songs from Depmus GBI Menorah with zero chords and zero structural labels', () => {
    expect(DEPMUS_EMBEDDED_SONGS.length).toBeGreaterThanOrEqual(400);

    for (const song of DEPMUS_EMBEDDED_SONGS) {
      expect(song.title.length).toBeGreaterThan(0);
      expect(song.rawLyrics.length).toBeGreaterThanOrEqual(10);
      expect(song.rawLyrics).not.toMatch(/\[[A-G](#|b)?m?\d*\]/);
      for (const line of song.rawLyrics.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        expect(isChordOnlyLine(trimmed)).toBe(false);
        expect(trimmed).not.toMatch(/^(?:Reff|Chorus|Verse|Bait|Bridge|Pre-?Chorus|Intro|Outro)\s*\d*\s*:?$/i);
      }
    }
  });

  it('strips inline chords, chord-over-lyric rows, and section markers cleanly', () => {
    const raw = [
      'INTRO: A - AM - C/G - G',
      'Verse 1:',
      'G        Bm/F#   Em      C',
      'Allah itu baik, sungguh baik bagiku',
      '[D]Ditunjukkan-Nya [G]kasih setia-Nya (2x)',
      'Reff:',
      '|: Kasih setia-Nya tak pernah berubah :|',
      'F Dsus-D',
      'CODA: INTRO',
    ].join('\n');

    const cleaned = stripChordsFromLyrics(raw);
    expect(cleaned).toContain('Allah itu baik, sungguh baik bagiku');
    expect(cleaned).toContain('Ditunjukkan-Nya kasih setia-Nya');
    expect(cleaned).toContain('Kasih setia-Nya tak pernah berubah');
    expect(cleaned).not.toMatch(/\bBm\/F#\b|\bDsus\b|\bC\/G\b/);
    expect(cleaned).not.toMatch(/INTRO|Verse|Reff|CODA|\(2x\)|\|:/i);
  });

  it('parses Depmus, Kidung.com WP-JSON, Alkitab.app, and UnlimitedWorship HTML accurately', () => {
    const depmusHtml = `
      <table><tbody>
        <tr class="clickable-row" data-url="https://depmus.gbimenorah.org/index.php/lagu/allah-itu-baik">
          <td>Allah itu baik</td>
          <td>A</td>
          <td><span class="badge">Praise</span></td>
          <td>Kebaikan Tuhan</td>
          <td>G   D/F#   Em\nAllah itu baik sungguh baik bagiku\nReff:\nKasih setiaNya tak pernah berubah</td>
        </tr>
      </tbody></table>
    `;
    const depmusParsed = parseDepmusCatalogHtml(depmusHtml);
    expect(depmusParsed).toHaveLength(1);
    expect(depmusParsed[0].title).toBe('Allah itu baik');
    expect(depmusParsed[0].rawLyrics).not.toContain('D/F#');
    expect(depmusParsed[0].rawLyrics).not.toContain('Reff:');

    const kidungParsed = parseKidungWpJsonPosts([
      {
        link: 'https://www.kidung.com/contoh-lagu/',
        title: { rendered: 'Lirik &#038; Chord Lagu Bagi Anak Domba &#8211; Youth Fire Worship' },
        content: {
          rendered:
            '<p>Kami bawa pujian bagi Allah Bapa<br />Datang dengan darah anak domba</p><p><em>Words &amp; Music : Axel</em></p>',
        },
      },
    ]);
    expect(kidungParsed).toHaveLength(1);
    expect(kidungParsed[0].title).toBe('Lagu Bagi Anak Domba'.replace(/^Lagu /, '') === 'Bagi Anak Domba' ? 'Bagi Anak Domba' : kidungParsed[0].title);
    expect(kidungParsed[0].artist).toBe('Youth Fire Worship');
    expect(kidungParsed[0].rawLyrics).toContain('Kami bawa pujian bagi Allah Bapa');

    const alkitabSearchHtml = `
      <div class='hasil-cari'>
        <div class='judul-lagu-hasil'><a href='/KJ/1'>KJ 1 Haleluya, Pujilah</a></div>
        Haleluya! Pujilah Allah Yang Agung, Mahaesa! ...
      </div>
    `;
    const alkitabHits = parseAlkitabAppSearchHtml(alkitabSearchHtml);
    expect(alkitabHits).toHaveLength(1);
    expect(alkitabHits[0].url).toBe('https://alkitab.app/KJ/1');

    const alkitabDetailHtml = `
      <div class="code-badge">KJ 1</div>
      <div class="p role-title judul">Haleluya, Pujilah</div>
      <div class="lirik">
        <div class="bait reff"><div class="bait-text"><div class="baris">Haleluya! Pujilah Allah Yang Agung, Mahaesa!</div></div></div>
        <div class="bait"><div class="bait-text"><div class="baris">Langit, buana semesta patut memuji kuasa-Nya</div></div></div>
      </div>
      <div class='footer-song'>Kidung Jemaat (c) YAMUGER</div>
    `;
    const alkitabSong = parseAlkitabAppSongHtml(alkitabDetailHtml, 'https://alkitab.app/KJ/1');
    expect(alkitabSong?.title).toBe('KJ 1 Haleluya, Pujilah');
    expect(alkitabSong?.rawLyrics).toContain('Haleluya! Pujilah Allah Yang Agung, Mahaesa!');

    const uwSearchHtml = `<a href='https://unlimitedworship.org/songs/detail/10/KJ-1-Haleluya-Pujilah'>KJ 1. Haleluya! Pujilah</a>`;
    const uwHits = parseUnlimitedWorshipSearchHtml(uwSearchHtml);
    expect(uwHits).toHaveLength(1);

    const uwDetailHtml = `
      <div class="now-playing-title">KJ 1. Haleluya! Pujilah</div>
      <pre class="lyric-content active" data-index="1"><p><strong>Ayat 1</strong></p><p>Haleluya! Pujilah<br/>Allah yang agung, maha esa</p></pre>
      <div class="lyric-content" data-index="2">C G Am F</div>
    `;
    const uwSong = parseUnlimitedWorshipSongHtml(uwDetailHtml, uwHits[0].url);
    expect(uwSong?.title).toBe('KJ 1. Haleluya! Pujilah');
    expect(uwSong?.rawLyrics).not.toContain('Ayat 1');
    expect(uwSong?.rawLyrics).not.toContain('C G Am F');
  });

  describe('Server API multi-source endpoints & Depmus persistence guarantee', () => {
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

    it('returns candidates & all 6 sourceStatuses, and still finds Depmus even after lyrics are saved', async () => {
      // Save "Allah itu baik" into the local songs library first ("sudah diambil")
      const saveRes = await fetch(`${baseUrl}/api/songs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Allah itu baik',
          artist: 'Depmus GBI Menorah',
          rawLyrics: 'Allah itu baik, sungguh baik bagiku',
        }),
      });
      expect(saveRes.status).toBe(201);
      const savedSong = (await saveRes.json()) as { id: string };

      // 1. Online lyrics search endpoint
      const searchRes = await fetch(`${baseUrl}/api/ai/lyrics-online-search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'Allah itu baik' }),
      });
      expect(searchRes.status).toBe(200);
      const searchJson = (await searchRes.json()) as {
        candidates: Array<{ sourceId: string; existingSongId?: string | null; rawLyrics: string }>;
        sourceStatuses: Array<{ sourceId: string; status: string }>;
      };

      expect(searchJson.sourceStatuses.map((s) => s.sourceId)).toEqual([
        'depmus',
        'kidung',
        'lrclib',
        'google_ai',
        'alkitab_app',
        'unlimited_worship',
      ]);
      const depmusCand = searchJson.candidates.find((c) => c.sourceId === 'depmus');
      expect(depmusCand).toBeDefined();
      expect(depmusCand?.existingSongId).toBe(savedSong.id);
      expect(depmusCand?.rawLyrics).toContain('Allah itu baik');

      // 2. Chatbot AI endpoint returns songCandidates and sourceStatuses for free user selection
      const chatRes = await fetch(`${baseUrl}/api/ai/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: 'cari lirik lagu Allah itu baik',
          mode: 'lyrics',
          userEmail: 'tester@gmail.com',
        }),
      });
      expect(chatRes.status).toBe(200);
      const chatJson = (await chatRes.json()) as {
        intent: string;
        songResult?: { title: string };
        songCandidates?: Array<{ sourceId: string }>;
        sourceStatuses?: Array<{ sourceId: string }>;
      };
      expect(chatJson.intent).toBe('lyrics');
      expect(chatJson.songResult?.title).toBeDefined();
      expect(chatJson.songCandidates?.some((c) => c.sourceId === 'depmus')).toBe(true);
      expect(chatJson.sourceStatuses?.length).toBe(6);
    }, 30000);
  });
});
