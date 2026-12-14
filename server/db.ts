import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { AppSettings } from '../src/types/index.js';
import { BIBLE_BOOKS } from '../src/utils/bibleEngine.js';
import { getEmbeddedTbBooks } from './alkitabApi.js';
import { DEFAULT_TYPOGRAPHY, generateSlidesFromLyrics } from '../src/utils/dynamicLyrics.js';
import { DEFAULT_BIBLE_TYPOGRAPHY } from '../src/utils/worshipThemes.js';
import { DEPMUS_AS_EMBEDDED_SONGS, EMBEDDED_BIBLE_VERSES, EMBEDDED_SONGS } from '../src/data/embeddedCatalog.js';

export const DEFAULT_SETTINGS: AppSettings = {
  general: {
    churchName: 'Gereja Kristen Modern',
    autoSaveIntervalSec: 15,
    crashRecoveryEnabled: true,
    installationProfile: 'standard',
    lowSpecMode: false,
  },
  appearance: {
    theme: 'dark',
    accentColor: 'violet',
    language: 'id',
    compactSidebar: false,
  },
  display: {
    projectorMonitorId: 'display-2',
    stageMonitorId: 'display-3',
    projectorResolution: '1920x1080',
    fullscreenOnLaunch: true,
    outputPosition: {
      useCustomPosition: false,
      left: 1920,
      top: 0,
      width: 1920,
      height: 1080,
    },
  },
  typography: DEFAULT_TYPOGRAPHY,
  bibleTypography: DEFAULT_BIBLE_TYPOGRAPHY,
  customBibleThemes: [],
  bible: {
    defaultVersionId: 'tb-id',
    showVerseNumbers: true,
    showVersionOnProjector: true,
    versesPerSlide: 1,
  },
  voice: {
    activeModelId: 'vosk-model-small-id',
    microphoneDeviceId: 'default',
    speechLanguage: 'id-ID',
    autoLoadModelOnStartup: false,
    offlineOnlyMode: true,
  },
  media: {
    fadeDurationSec: 3,
    autoFadeNearEndSec: 4,
    hardwareAcceleration: true,
    thumbnailCaching: true,
  },
  storage: {
    mediaLibraryLocation: 'data/media',
    importFolder: 'data/imports',
    cacheLocation: 'data/cache',
    aiOutputLocation: 'data/ai-outputs',
    backupLocation: 'data/backups',
  },
  network: {
    remoteServerEnabled: true,
    remotePort: 3000,
    bindLocalOnly: true,
    requirePairingCode: true,
  },
  shortcuts: {
    nextSlide: 'ArrowRight',
    prevSlide: 'ArrowLeft',
    takeLive: 'Enter',
    blackScreen: 'b',
    clearScreen: 'c',
    toggleLock: 'l',
  },
  updates: {
    channel: 'stable',
    autoCheckUpdates: false,
    currentVersion: '1.0.0',
  },
};

export function createWorshipDatabase(dbPath?: string): DatabaseSync {
  const resolvedPath = dbPath || process.env.WORSHIPME_DB_PATH || path.resolve(process.cwd(), 'data/worshipme.db');
  if (resolvedPath !== ':memory:') {
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  }

  const db = new DatabaseSync(resolvedPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  runMigrations(db);
  seedInitialData(db);
  return db;
}

function runMigrations(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const applied = new Set<number>(
    (db.prepare('SELECT version FROM schema_migrations').all() as Array<{ version: number }>).map(
      (r) => r.version
    )
  );

  if (!applied.has(1)) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS bible_versions (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL,
        name TEXT NOT NULL,
        language TEXT NOT NULL,
        copyright TEXT NOT NULL DEFAULT '',
        source_info TEXT NOT NULL DEFAULT '',
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS bible_verses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        version_id TEXT NOT NULL,
        testament TEXT NOT NULL,
        book_number INTEGER NOT NULL,
        book_name TEXT NOT NULL,
        chapter INTEGER NOT NULL,
        verse INTEGER NOT NULL,
        text TEXT NOT NULL,
        FOREIGN KEY (version_id) REFERENCES bible_versions(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_bible_verses_lookup
        ON bible_verses(version_id, book_number, chapter, verse);
      CREATE INDEX IF NOT EXISTS idx_bible_verses_bookname
        ON bible_verses(version_id, book_name, chapter, verse);

      CREATE VIRTUAL TABLE IF NOT EXISTS bible_verses_fts USING fts5(
        book_name,
        text,
        content='bible_verses',
        content_rowid='id'
      );

      CREATE TRIGGER IF NOT EXISTS bible_verses_ai AFTER INSERT ON bible_verses BEGIN
        INSERT INTO bible_verses_fts(rowid, book_name, text) VALUES (new.id, new.book_name, new.text);
      END;
      CREATE TRIGGER IF NOT EXISTS bible_verses_ad AFTER DELETE ON bible_verses BEGIN
        INSERT INTO bible_verses_fts(bible_verses_fts, rowid, book_name, text) VALUES ('delete', old.id, old.book_name, old.text);
      END;

      CREATE TABLE IF NOT EXISTS bible_bookmarks (
        id TEXT PRIMARY KEY,
        version_id TEXT NOT NULL,
        book_name TEXT NOT NULL,
        chapter INTEGER NOT NULL,
        verse INTEGER NOT NULL,
        highlight_color TEXT NOT NULL DEFAULT '#7c3aed',
        note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS bible_history (
        id TEXT PRIMARY KEY,
        version_id TEXT NOT NULL,
        book_name TEXT NOT NULL,
        chapter INTEGER NOT NULL,
        verse INTEGER NOT NULL,
        viewed_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS songs (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        artist TEXT NOT NULL DEFAULT '',
        author TEXT NOT NULL DEFAULT '',
        year INTEGER,
        language TEXT NOT NULL DEFAULT 'Indonesia',
        category TEXT NOT NULL DEFAULT 'Pujian & Penyembahan',
        theme TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        raw_lyrics TEXT NOT NULL,
        slides_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE VIRTUAL TABLE IF NOT EXISTS songs_fts USING fts5(
        title,
        artist,
        theme,
        raw_lyrics,
        content='songs',
        content_rowid='rowid'
      );

      CREATE TRIGGER IF NOT EXISTS songs_ai AFTER INSERT ON songs BEGIN
        INSERT INTO songs_fts(rowid, title, artist, theme, raw_lyrics)
        VALUES (new.rowid, new.title, new.artist, new.theme, new.raw_lyrics);
      END;
      CREATE TRIGGER IF NOT EXISTS songs_au AFTER UPDATE ON songs BEGIN
        INSERT INTO songs_fts(songs_fts, rowid, title, artist, theme, raw_lyrics)
        VALUES ('delete', old.rowid, old.title, old.artist, old.theme, old.raw_lyrics);
        INSERT INTO songs_fts(rowid, title, artist, theme, raw_lyrics)
        VALUES (new.rowid, new.title, new.artist, new.theme, new.raw_lyrics);
      END;
      CREATE TRIGGER IF NOT EXISTS songs_ad AFTER DELETE ON songs BEGIN
        INSERT INTO songs_fts(songs_fts, rowid, title, artist, theme, raw_lyrics)
        VALUES ('delete', old.rowid, old.title, old.artist, old.theme, old.raw_lyrics);
      END;

      CREATE TABLE IF NOT EXISTS media_items (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        media_type TEXT NOT NULL,
        file_path TEXT NOT NULL,
        url TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        file_size INTEGER NOT NULL DEFAULT 0,
        duration_sec REAL NOT NULL DEFAULT 0,
        thumbnail_url TEXT NOT NULL DEFAULT '',
        is_favorite INTEGER NOT NULL DEFAULT 0,
        folder TEXT NOT NULL DEFAULT 'Utama',
        metadata_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS worship_services (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        service_date TEXT NOT NULL,
        theme TEXT NOT NULL DEFAULT '',
        is_template INTEGER NOT NULL DEFAULT 0,
        notes TEXT NOT NULL DEFAULT '',
        items_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS presentation_state (
        id TEXT PRIMARY KEY,
        live_json TEXT NOT NULL,
        stage_json TEXT NOT NULL,
        playlist_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ai_providers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        provider_type TEXT NOT NULL,
        endpoint TEXT NOT NULL,
        model TEXT NOT NULL,
        parameters_json TEXT NOT NULL DEFAULT '{}',
        is_default INTEGER NOT NULL DEFAULT 0,
        requires_internet INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS voice_models (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        engine TEXT NOT NULL,
        language TEXT NOT NULL,
        size_mb INTEGER NOT NULL,
        status TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        local_path TEXT NOT NULL DEFAULT '',
        installed_at TEXT
      );

      CREATE TABLE IF NOT EXISTS remote_devices (
        id TEXT PRIMARY KEY,
        device_name TEXT NOT NULL,
        token_hash TEXT NOT NULL,
        last_seen TEXT NOT NULL,
        is_authorized INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );
    `);

    db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)').run(
      1,
      'initial_worshipme_schema',
      new Date().toISOString()
    );
  }

  if (!applied.has(2)) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS bible_synced_chapters (
        version_id TEXT NOT NULL,
        book_number INTEGER NOT NULL,
        chapter INTEGER NOT NULL,
        source TEXT NOT NULL DEFAULT 'sonnylazuardi/alkitab-api',
        synced_at TEXT NOT NULL,
        PRIMARY KEY (version_id, book_number, chapter),
        FOREIGN KEY (version_id) REFERENCES bible_versions(id) ON DELETE CASCADE
      );
    `);

    db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)').run(
      2,
      'alkitab_api_chapter_cache',
      new Date().toISOString()
    );
  }

  if (!applied.has(3)) {
    const songCols = db.prepare('PRAGMA table_info(songs)').all() as Array<{ name?: string }>;
    const hasCuesCol = songCols.some((c) => c.name === 'cues_json');
    if (!hasCuesCol) {
      db.exec('ALTER TABLE songs ADD COLUMN cues_json TEXT DEFAULT NULL;');
    }
    db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)').run(
      3,
      'song_cue_markers',
      new Date().toISOString()
    );
  }

  if (!applied.has(4)) {
    const histCols = db.prepare('PRAGMA table_info(bible_history)').all() as Array<{ name?: string }>;
    const hasQueryCol = histCols.some((c) => c.name === 'query_text');
    const hasTypeCol = histCols.some((c) => c.name === 'history_type');
    const hasCountCol = histCols.some((c) => c.name === 'result_count');
    if (!hasQueryCol) {
      db.exec('ALTER TABLE bible_history ADD COLUMN query_text TEXT;');
    }
    if (!hasTypeCol) {
      db.exec("ALTER TABLE bible_history ADD COLUMN history_type TEXT NOT NULL DEFAULT 'read';");
    }
    if (!hasCountCol) {
      db.exec('ALTER TABLE bible_history ADD COLUMN result_count INTEGER;');
    }
    db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)').run(
      4,
      'bible_search_history_columns',
      new Date().toISOString()
    );
  }
}

function seedInitialData(db: DatabaseSync) {
  const now = new Date().toISOString();

  // 1. Settings
  const existingSettings = db.prepare('SELECT key FROM app_settings WHERE key = ?').get('app_config');
  if (!existingSettings) {
    db.prepare('INSERT INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?)').run(
      'app_config',
      JSON.stringify(DEFAULT_SETTINGS),
      now
    );
  }

  // 2. Bible Versions (TB Starter Corpus + KJV Starter Corpus)
  const versionCount = (db.prepare('SELECT COUNT(*) as c FROM bible_versions').get() as { c: number }).c;
  if (versionCount === 0) {
    db.prepare(
      `INSERT INTO bible_versions (id, code, name, language, copyright, source_info, is_default, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'tb-id',
      'TB',
      'Alkitab Terjemahan Baru (TB)',
      'Indonesia',
      'Alkitab Terjemahan Baru — Lembaga Alkitab Indonesia (via Alkitab API / SABDA)',
      'sonnylazuardi/alkitab-api (alkitab.mobi) + Cache Offline SQLite',
      1,
      now
    );

    db.prepare(
      `INSERT INTO bible_versions (id, code, name, language, copyright, source_info, is_default, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'bis-id',
      'BIS',
      'Bahasa Indonesia Sehari-hari (BIS)',
      'Indonesia',
      'Alkitab Kabar Baik (BIS) via Alkitab API / SABDA',
      'sonnylazuardi/alkitab-api (alkitab.mobi) + Cache Offline SQLite',
      0,
      now
    );

    db.prepare(
      `INSERT INTO bible_versions (id, code, name, language, copyright, source_info, is_default, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'kjv-en',
      'KJV',
      'King James Version (KJV)',
      'English',
      'Public Domain',
      'sonnylazuardi/alkitab-api (alkitab.mobi) + Cache Offline SQLite',
      0,
      now
    );

    const starterVerses: Array<[string, 'OT' | 'NT', number, string, number, number, string]> = [
      ['tb-id', 'OT', 1, 'Kejadian', 1, 1, 'Pada mulanya Allah menciptakan langit dan bumi.'],
      ['tb-id', 'OT', 1, 'Kejadian', 1, 3, 'Berfirmanlah Allah: "Jadilah terang." Lalu terang itu jadi.'],
      ['tb-id', 'OT', 19, 'Mazmur', 23, 1, 'TUHAN adalah gembalaku, takkan kekurangan aku.'],
      ['tb-id', 'OT', 19, 'Mazmur', 23, 2, 'Ia membaringkan aku di padang yang berumput hijau, Ia membimbing aku ke air yang tenang;'],
      ['tb-id', 'OT', 19, 'Mazmur', 23, 3, 'Ia menyegarkan jiwaku. Ia menuntun aku di jalan yang benar oleh karena nama-Nya.'],
      ['tb-id', 'OT', 19, 'Mazmur', 23, 4, 'Sekalipun aku berjalan dalam lembah kekelaman, aku tidak takut bahaya, sebab Engkau besertaku; gada-Mu dan tongkat-Mu, itulah yang menghibur aku.'],
      ['tb-id', 'OT', 19, 'Mazmur', 23, 5, 'Engkau menyediakan hidangan bagiku, di hadapan lawanku; Engkau mengurapi kepalaku dengan minyak; pialaku penuh melimpah.'],
      ['tb-id', 'OT', 19, 'Mazmur', 23, 6, 'Kebajikan dan kemurahan belaka akan mengikuti aku, seumur hidupku; dan aku akan diam dalam rumah TUHAN sepanjang masa.'],
      ['tb-id', 'OT', 19, 'Mazmur', 119, 105, 'Firman-Mu itu pelita bagi kakiku dan terang bagi jalanku.'],
      ['tb-id', 'OT', 20, 'Amsal', 3, 5, 'Percayalah kepada TUHAN dengan segenap hatimu, dan janganlah bersandar kepada pengertianmu sendiri.'],
      ['tb-id', 'OT', 20, 'Amsal', 3, 6, 'Akuilah Dia dalam segala lakumu, maka Ia akan meluruskan jalanmu.'],
      ['tb-id', 'OT', 23, 'Yesaya', 40, 31, 'tetapi orang-orang yang menanti-nantikan TUHAN mendapat kekuatan baru: mereka seumpama rajawali yang naik terbang dengan kekuatan sayapnya; mereka berlari dan tidak menjadi lesu, mereka berjalan dan tidak menjadi lelah.'],
      ['tb-id', 'OT', 23, 'Yesaya', 41, 10, 'janganlah takut, sebab Aku menyertai engkau, janganlah bimbang, sebab Aku ini Allahmu; Aku akan meneguhkan, bahkan akan menolong engkau; Aku akan memegang engkau dengan tangan kanan-Ku yang membawa kemenangan.'],
      ['tb-id', 'OT', 24, 'Yeremia', 29, 11, 'Sebab Aku ini mengetahui rancangan-rancangan apa yang ada pada-Ku mengenai kamu, demikianlah firman TUHAN, yaitu rancangan damai sejahtera dan bukan rancangan kecelakaan, untuk memberikan kepadamu hari depan yang penuh harapan.'],
      ['tb-id', 'NT', 40, 'Matius', 11, 28, 'Marilah kepada-Ku, semua yang letih lesu dan berbeban berat, Aku akan memberi kelegaan kepadamu.'],
      ['tb-id', 'NT', 40, 'Matius', 28, 19, 'Karena itu pergilah, jadikanlah semua bangsa murid-Ku dan baptislah mereka dalam nama Bapa dan Anak dan Roh Kudus,'],
      ['tb-id', 'NT', 43, 'Yohanes', 1, 1, 'Pada mulanya adalah Firman; Firman itu bersama-sama dengan Allah dan Firman itu adalah Allah.'],
      ['tb-id', 'NT', 43, 'Yohanes', 3, 16, 'Karena begitu besar kasih Allah akan dunia ini, sehingga Ia telah mengaruniakan Anak-Nya yang tunggal, supaya setiap orang yang percaya kepada-Nya tidak binasa, melainkan beroleh hidup yang kekal.'],
      ['tb-id', 'NT', 43, 'Yohanes', 14, 6, 'Kata Yesus kepadanya: "Akulah jalan dan kebenaran dan hidup. Tidak ada seorangpun yang datang kepada Bapa, kalau tidak melalui Aku."'],
      ['tb-id', 'NT', 45, 'Roma', 5, 5, 'Dan pengharapan tidak mengecewakan, karena kasih Allah telah dicurahkan di dalam hati kita oleh Roh Kudus yang telah dikaruniakan kepada kita.'],
      ['tb-id', 'NT', 45, 'Roma', 8, 28, 'Kita tahu sekarang, bahwa Allah turut bekerja dalam segala sesuatu untuk mendatangkan kebaikan bagi mereka yang mengasihi Dia, yaitu bagi mereka yang terpanggil sesuai dengan rencana Allah.'],
      ['tb-id', 'NT', 45, 'Roma', 12, 12, 'Bersukacitalah dalam pengharapan, sabarlah dalam kesesakan, dan bertekunlah dalam doa!'],
      ['tb-id', 'NT', 45, 'Roma', 15, 13, 'Semoga Allah, sumber pengharapan, memenuhi kamu dengan segala sukacita dan damai sejahtera dalam iman kamu, supaya oleh kekuatan Roh Kudus kamu berlimpah-limpah dalam pengharapan.'],
      ['tb-id', 'NT', 46, '1 Korintus', 13, 4, 'Kasih itu sabar; kasih itu murah hati; ia tidak cemburu. Ia tidak memegahkan diri dan tidak sombong.'],
      ['tb-id', 'NT', 46, '1 Korintus', 13, 13, 'Demikianlah tinggal ketiga hal ini, yaitu iman, pengharapan dan kasih, dan yang paling besar di antaranya ialah kasih.'],
      ['tb-id', 'NT', 48, 'Galatia', 5, 22, 'Tetapi buah Roh ialah: kasih, sukacita, damai sejahtera, kesabaran, kemurahan, kebaikan, kesetiaan,'],
      ['tb-id', 'NT', 50, 'Filipi', 4, 6, 'Janganlah hendaknya kamu kuatir tentang apapun juga, tetapi nyatakanlah dalam segala hal keinginanmu kepada Allah dalam doa dan permohonan dengan ucapan syukur.'],
      ['tb-id', 'NT', 50, 'Filipi', 4, 13, 'Segala perkara dapat kutanggung di dalam Dia yang memberi kekuatan kepadaku.'],
      ['tb-id', 'NT', 58, 'Ibrani', 11, 1, 'Iman adalah dasar dari segala sesuatu yang kita harapkan dan bukti dari segala sesuatu yang tidak kita lihat.'],
      ['tb-id', 'NT', 59, 'Yakobus', 5, 7, 'Karena itu, saudara-saudara, bersabarlah sampai kepada kedatangan Tuhan! Sesungguhnya petani menantikan hasil yang berharga dari tanahnya dan ia sabar sampai telah turun hujan musim gugur dan hujan musim semi.'],
      ['tb-id', 'NT', 62, '1 Yohanes', 4, 8, 'Barangsiapa tidak mengasihi, ia tidak mengenal Allah, sebab Allah adalah kasih.'],
      ['tb-id', 'NT', 62, '1 Yohanes', 4, 16, 'Kita telah mengenal dan telah percaya akan kasih Allah kepada kita. Allah adalah kasih, dan barangsiapa tetap berada di dalam kasih, ia tetap berada di dalam Allah dan Allah di dalam dia.'],
      ['tb-id', 'NT', 66, 'Wahyu', 21, 4, 'Dan Ia akan menghapus segala air mata dari mata mereka, dan maut tidak akan ada lagi; tidak akan ada lagi perkabungan, atau ratap tangis, atau dukacita, sebab segala sesuatu yang lama itu telah berlalu.'],

      // KJV comparison verses
      ['kjv-en', 'OT', 1, 'Kejadian', 1, 1, 'In the beginning God created the heaven and the earth.'],
      ['kjv-en', 'OT', 19, 'Mazmur', 23, 1, 'The LORD is my shepherd; I shall not want.'],
      ['kjv-en', 'OT', 19, 'Mazmur', 23, 2, 'He maketh me to lie down in green pastures: he leadeth me beside the still waters.'],
      ['kjv-en', 'OT', 24, 'Yeremia', 29, 11, 'For I know the thoughts that I think toward you, saith the LORD, thoughts of peace, and not of evil, to give you an expected end.'],
      ['kjv-en', 'NT', 43, 'Yohanes', 3, 16, 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.'],
      ['kjv-en', 'NT', 45, 'Roma', 8, 28, 'And we know that all things work together for good to them that love God, to them who are the called according to his purpose.'],
      ['kjv-en', 'NT', 46, '1 Korintus', 13, 4, 'Charity suffereth long, and is kind; charity envieth not; charity vaunteth not itself, is not puffed up,'],
      ['kjv-en', 'NT', 50, 'Filipi', 4, 13, 'I can do all things through Christ which strengtheneth me.'],
    ];

    const insertVerse = db.prepare(
      `INSERT INTO bible_verses (version_id, testament, book_number, book_name, chapter, verse, text)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const v of starterVerses) {
      insertVerse.run(...v);
    }
  } else {
    // Upgrade existing persisted SQLite database labels seamlessly for Alkitab API
    db.prepare(
      `UPDATE bible_versions
       SET name = 'Alkitab Terjemahan Baru (TB)',
           source_info = 'sonnylazuardi/alkitab-api (alkitab.mobi) + Cache Offline SQLite'
       WHERE id = 'tb-id'`
    ).run();
    const hasBis = db.prepare('SELECT id FROM bible_versions WHERE id = ?').get('bis-id');
    if (!hasBis) {
      db.prepare(
        `INSERT INTO bible_versions (id, code, name, language, copyright, source_info, is_default, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
      ).run(
        'bis-id',
        'BIS',
        'Bahasa Indonesia Sehari-hari (BIS)',
        'Indonesia',
        'Alkitab Kabar Baik (BIS) via Alkitab API / SABDA',
        'sonnylazuardi/alkitab-api (alkitab.mobi) + Cache Offline SQLite',
        now
      );
    }
  }

  // 3. Songs (seed embedded worship catalog + Depmus offline catalog once so deleted songs never reappear)
  const normalizeTitleKey = (title: string) => title.toLowerCase().replace(/[^a-z0-9]/g, '');
  const songsSeedFlag = db
    .prepare('SELECT value_json FROM app_settings WHERE key = ?')
    .get('seed_songs_done_v1') as { value_json: string } | undefined;
  const depmusSeedFlag = db
    .prepare('SELECT value_json FROM app_settings WHERE key = ?')
    .get('seed_depmus_songs_done_v1') as { value_json: string } | undefined;

  if (!songsSeedFlag || !depmusSeedFlag) {
    const existingSongs = db.prepare('SELECT id, title FROM songs').all() as Array<{ id: string; title: string }>;
    const existingSongIds = new Set<string>(existingSongs.map((r) => r.id));
    const existingSongTitles = new Set<string>(existingSongs.map((r) => normalizeTitleKey(r.title)));
    const insertSong = db.prepare(
      `INSERT OR IGNORE INTO songs (id, title, artist, author, year, language, category, theme, notes, raw_lyrics, slides_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const songsToSeed = !songsSeedFlag ? EMBEDDED_SONGS : DEPMUS_AS_EMBEDDED_SONGS;

    db.exec('BEGIN');
    try {
      for (const s of songsToSeed) {
        const titleKey = normalizeTitleKey(s.title);
        if (existingSongIds.has(s.id) || (titleKey && existingSongTitles.has(titleKey))) continue;
        existingSongIds.add(s.id);
        if (titleKey) existingSongTitles.add(titleKey);
        const slides = generateSlidesFromLyrics(
          s.rawLyrics,
          'single_line',
          'shrink_then_split',
          '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
          'image'
        );
        insertSong.run(
          s.id,
          s.title,
          s.artist,
          s.author,
          s.year,
          s.language,
          s.category,
          s.theme,
          s.notes,
          s.rawLyrics,
          JSON.stringify(slides),
          now,
          now
        );
      }
      db.exec('COMMIT');
    } catch {
      db.exec('ROLLBACK');
    }

    if (!songsSeedFlag) {
      db.prepare(
        `INSERT OR REPLACE INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?)`
      ).run('seed_songs_done_v1', JSON.stringify(true), now);
    }
    if (!depmusSeedFlag) {
      db.prepare(
        `INSERT OR REPLACE INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?)`
      ).run('seed_depmus_songs_done_v1', JSON.stringify(true), now);
    }
  }

  // Ensure ALL 31,102 TB verses across 66 books & 1,189 chapters are embedded offline in SQLite + FTS5
  const tbVerseCount = (
    db.prepare(`SELECT COUNT(*) as c FROM bible_verses WHERE version_id = 'tb-id'`).get() as { c: number }
  ).c;
  const fullTbBooks = tbVerseCount < 31102 ? getEmbeddedTbBooks() : null;
  if (fullTbBooks && fullTbBooks.length >= 66) {
    db.exec('BEGIN');
    try {
      db.prepare(`DELETE FROM bible_verses WHERE version_id = 'tb-id'`).run();
      const insertTbVerse = db.prepare(
        `INSERT INTO bible_verses (version_id, testament, book_number, book_name, chapter, verse, text)
         VALUES ('tb-id', ?, ?, ?, ?, ?, ?)`
      );
      const insertSyncedChapter = db.prepare(
        `INSERT OR REPLACE INTO bible_synced_chapters (version_id, book_number, chapter, source, synced_at)
         VALUES ('tb-id', ?, ?, 'sonnylazuardi/alkitab-api (offline full)', ?)`
      );
      for (let bIdx = 0; bIdx < BIBLE_BOOKS.length; bIdx++) {
        const meta = BIBLE_BOOKS[bIdx];
        const chapters = fullTbBooks[bIdx];
        if (!meta || !Array.isArray(chapters)) continue;
        for (let cIdx = 0; cIdx < chapters.length; cIdx++) {
          const verses = chapters[cIdx];
          if (!Array.isArray(verses)) continue;
          const chapterNum = cIdx + 1;
          for (let vIdx = 0; vIdx < verses.length; vIdx++) {
            const text = String(verses[vIdx] || '').trim();
            if (!text) continue;
            insertTbVerse.run(meta.testament, meta.number, meta.nameId, chapterNum, vIdx + 1, text);
          }
          insertSyncedChapter.run(meta.number, chapterNum, now);
        }
      }
      db.exec('COMMIT');
    } catch {
      db.exec('ROLLBACK');
    }
  }

  // Ensure non-TB embedded starter verses (e.g. BIS/KJV) are also present
  const nonTbStarter = EMBEDDED_BIBLE_VERSES.filter((v) => v.versionId !== 'tb-id');
  const currentVerseCount = (db.prepare('SELECT COUNT(*) as c FROM bible_verses').get() as { c: number }).c;
  if (currentVerseCount < EMBEDDED_BIBLE_VERSES.length || nonTbStarter.length > 0) {
    const checkVerse = db.prepare(
      `SELECT id FROM bible_verses WHERE version_id = ? AND book_number = ? AND chapter = ? AND verse = ? LIMIT 1`
    );
    const insertVerseExtra = db.prepare(
      `INSERT INTO bible_verses (version_id, testament, book_number, book_name, chapter, verse, text)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    const starterList = tbVerseCount < 31102 && !fullTbBooks ? EMBEDDED_BIBLE_VERSES : nonTbStarter;
    for (const v of starterList) {
      const exists = checkVerse.get(v.versionId, v.bookNumber, v.chapter, v.verse);
      if (!exists) {
        insertVerseExtra.run(v.versionId, v.testament, v.bookNumber, v.bookName, v.chapter, v.verse, v.text);
      }
    }
  }

  // 4. Media Library (Generated 4 backgrounds)
  const mediaCount = (db.prepare('SELECT COUNT(*) as c FROM media_items').get() as { c: number }).c;
  if (mediaCount === 0) {
    const starterMedia = [
      {
        id: 'media-bg-rays',
        title: 'Sanctuary Light Rays (16:9)',
        category: 'Worship Backgrounds',
        media_type: 'image',
        file_path: 'src/assets/images/bg_worship_light_rays_1795844114752.jpg',
        url: '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
        mime_type: 'image/jpeg',
        file_size: 482000,
        duration_sec: 0,
        thumbnail_url: '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
        is_favorite: 1,
        folder: 'Backgrounds',
        metadata_json: JSON.stringify({ resolution: '1920x1080', aspect: '16:9', source: 'AI Worship Pack' }),
      },
      {
        id: 'media-bg-ocean',
        title: 'Calm Twilight Ocean (16:9)',
        category: 'Worship Backgrounds',
        media_type: 'image',
        file_path: 'src/assets/images/bg_worship_ocean_calm_1795844116168.jpg',
        url: '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg',
        mime_type: 'image/jpeg',
        file_size: 418000,
        duration_sec: 0,
        thumbnail_url: '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg',
        is_favorite: 1,
        folder: 'Backgrounds',
        metadata_json: JSON.stringify({ resolution: '1920x1080', aspect: '16:9', source: 'AI Worship Pack' }),
      },
      {
        id: 'media-bg-dawn',
        title: 'Golden Dawn Clouds (16:9)',
        category: 'Worship Backgrounds',
        media_type: 'image',
        file_path: 'src/assets/images/bg_worship_golden_sky_1795844115592.jpg',
        url: '/src/assets/images/bg_worship_golden_sky_1795844115592.jpg',
        mime_type: 'image/jpeg',
        file_size: 451000,
        duration_sec: 0,
        thumbnail_url: '/src/assets/images/bg_worship_golden_sky_1795844115592.jpg',
        is_favorite: 0,
        folder: 'Backgrounds',
        metadata_json: JSON.stringify({ resolution: '1920x1080', aspect: '16:9', source: 'AI Worship Pack' }),
      },
      {
        id: 'media-bg-waves',
        title: 'Violet Silk Waves (16:9)',
        category: 'Worship Backgrounds',
        media_type: 'image',
        file_path: 'src/assets/images/bg_worship_abstract_waves_1795844117461.jpg',
        url: '/src/assets/images/bg_worship_abstract_waves_1795844117461.jpg',
        mime_type: 'image/jpeg',
        file_size: 394000,
        duration_sec: 0,
        thumbnail_url: '/src/assets/images/bg_worship_abstract_waves_1795844117461.jpg',
        is_favorite: 1,
        folder: 'Backgrounds',
        metadata_json: JSON.stringify({ resolution: '1920x1080', aspect: '16:9', source: 'AI Worship Pack' }),
      },
    ];

    const insertMedia = db.prepare(
      `INSERT INTO media_items (id, title, category, media_type, file_path, url, mime_type, file_size, duration_sec, thumbnail_url, is_favorite, folder, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const m of starterMedia) {
      insertMedia.run(
        m.id, m.title, m.category, m.media_type, m.file_path, m.url, m.mime_type,
        m.file_size, m.duration_sec, m.thumbnail_url, m.is_favorite, m.folder, m.metadata_json, now
      );
    }
  }

  // 4b. Christmas 2026 HD 16:9 Backgrounds (one-time upgrade for existing & fresh DBs)
  const christmasMediaFlag = db
    .prepare('SELECT value_json FROM app_settings WHERE key = ?')
    .get('seed_christmas_media_v1') as { value_json: string } | undefined;
  if (!christmasMediaFlag) {
    const christmasStarterMedia = [
      {
        id: 'media-bg-natal-1',
        title: 'Natal 1 — Bintang Betlehem & Palungan (16:9 HD)',
        file_path: 'src/assets/images/natal_betlehem_star_1797236499471.jpg',
        url: '/src/assets/images/natal_betlehem_star_1797236499471.jpg',
        is_favorite: 1,
      },
      {
        id: 'media-bg-natal-2',
        title: 'Natal 2 — Gereja Crimson & Lilin Adven (16:9 HD)',
        file_path: 'src/assets/images/natal_crimson_candle_1797236502480.jpg',
        url: '/src/assets/images/natal_crimson_candle_1797236502480.jpg',
        is_favorite: 1,
      },
      {
        id: 'media-bg-natal-3',
        title: 'Natal 3 — Malam Kudus Salju & Aurora (16:9 HD)',
        file_path: 'src/assets/images/natal_salju_perak_1797236503053.jpg',
        url: '/src/assets/images/natal_salju_perak_1797236503053.jpg',
        is_favorite: 1,
      },
      {
        id: 'media-bg-natal-4',
        title: 'Natal 4 — Panggung Zamrud & Cahaya Emas (16:9 HD)',
        file_path: 'src/assets/images/natal_zamrud_cahaya_1797236499805.jpg',
        url: '/src/assets/images/natal_zamrud_cahaya_1797236499805.jpg',
        is_favorite: 1,
      },
      {
        id: 'media-bg-natal-5',
        title: 'Natal 5 — Altar Hangat & Lentera Natal (16:9 HD)',
        file_path: 'src/assets/images/natal_kasih_hangat_1797236506196.jpg',
        url: '/src/assets/images/natal_kasih_hangat_1797236506196.jpg',
        is_favorite: 1,
      },
    ];
    const insertNatalMedia = db.prepare(
      `INSERT OR IGNORE INTO media_items (id, title, category, media_type, file_path, url, mime_type, file_size, duration_sec, thumbnail_url, is_favorite, folder, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const m of christmasStarterMedia) {
      insertNatalMedia.run(
        m.id,
        m.title,
        'Worship Backgrounds',
        'image',
        m.file_path,
        m.url,
        'image/jpeg',
        520000,
        0,
        m.url,
        m.is_favorite,
        'Natal',
        JSON.stringify({ resolution: '1920x1080', aspect: '16:9', source: 'Natal Worship Pack' }),
        now
      );
    }
    db.prepare(
      'INSERT OR REPLACE INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?)'
    ).run('seed_christmas_media_v1', JSON.stringify(true), now);
  }

  // 5. Worship Services (seed starter schedules once so user deletions persist)
  const servicesSeedFlag = db
    .prepare('SELECT value_json FROM app_settings WHERE key = ?')
    .get('seed_services_done_v1') as { value_json: string } | undefined;
  const serviceCount = (db.prepare('SELECT COUNT(*) as c FROM worship_services').get() as { c: number }).c;
  if (!servicesSeedFlag && serviceCount === 0) {
    const sundayItems = [
      { id: 'srv-1', orderType: 'countdown', title: 'Countdown Ibadah Raya', durationMin: 5, contentText: 'Ibadah Raya akan dimulai dalam beberapa saat', notes: 'Putar musik instrumental pelan' },
      { id: 'srv-2', orderType: 'opening', title: 'Saat Teduh & Panggilan Beribadah', durationMin: 3, bibleRef: 'Mazmur 23:1', contentText: 'TUHAN adalah gembalaku, takkan kekurangan aku.' },
      { id: 'srv-3', orderType: 'praise', title: 'Agunglah Kasih-Mu', durationMin: 6, songId: 'song-agung-kasih', notes: 'Stand up congregational praise' },
      { id: 'srv-4', orderType: 'worship', title: 'Bagaikan Bahtera (Kasih Setia-Mu)', durationMin: 8, songId: 'song-bahtera', notes: 'Single line worship flow' },
      { id: 'srv-5', orderType: 'prayer', title: 'Doa Syafaat Jemaat', durationMin: 5, contentText: 'Mari kita bersatu hati di dalam doa syafaat', notes: 'Background gelap lembut' },
      { id: 'srv-6', orderType: 'bible', title: 'Pembacaan Alkitab: Yohanes 3:16', durationMin: 4, bibleRef: 'Yohanes 3:16', contentText: 'Karena begitu besar kasih Allah akan dunia ini...' },
      { id: 'srv-7', orderType: 'sermon', title: 'Khotbah: Pengharapan yang Tidak Mengecewakan', durationMin: 35, bibleRef: 'Roma 5:5', contentText: '1. Kasih Allah dicurahkan\n2. Pengharapan di tengah badai\n3. Hidup yang berbuah' },
      { id: 'srv-8', orderType: 'offering', title: 'Persembahan Syukur — Tuhan Adalah Gembalaku', durationMin: 6, songId: 'song-gembalaku' },
      { id: 'srv-9', orderType: 'announcement', title: 'Warta Jemaat Minggu Ini', durationMin: 4, contentText: 'Doa Malam Rabu pukul 19.00 WIB\nPersekutuan Pemuda Sabtu pukul 17.00 WIB' },
      { id: 'srv-10', orderType: 'closing', title: 'Berkat & Penutup — Amazing Grace', durationMin: 4, songId: 'song-amazing-grace' },
    ];

    db.prepare(
      `INSERT INTO worship_services (id, title, service_date, theme, is_template, notes, items_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'service-sunday-1',
      'Ibadah Raya Minggu Pagi',
      new Date().toISOString().slice(0, 10),
      'Pengharapan yang Tidak Mengecewakan',
      0,
      'Pastikan Stage Display aktif untuk Worship Leader.',
      JSON.stringify(sundayItems),
      now,
      now
    );

    db.prepare(
      `INSERT INTO worship_services (id, title, service_date, theme, is_template, notes, items_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'template-sunday-std',
      'Template Standar Ibadah Minggu',
      new Date().toISOString().slice(0, 10),
      'Liturgi Ibadah Lengkap (10 Bagian)',
      1,
      'Template siap pakai untuk ibadah mingguan.',
      JSON.stringify(sundayItems),
      now,
      now
    );
  }
  if (!servicesSeedFlag) {
    db.prepare(
      `INSERT OR REPLACE INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?)`
    ).run('seed_services_done_v1', JSON.stringify(true), now);
  }

  // 6. AI Providers (Google Gemini Only — prune any legacy non-Gemini providers such as Ollama/SD/ComfyUI)
  db.prepare(`DELETE FROM ai_providers WHERE provider_type != 'gemini'`).run();
  const geminiProv = db.prepare(`SELECT id FROM ai_providers WHERE provider_type = 'gemini' LIMIT 1`).get() as { id: string } | undefined;
  if (!geminiProv) {
    db.prepare(
      `INSERT INTO ai_providers (id, name, provider_type, endpoint, model, parameters_json, is_default, requires_internet, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'prov-gemini',
      'Google Gemini AI',
      'gemini',
      '/api/ai',
      'gemini-4-hydrogen',
      JSON.stringify({ fastModel: 'gemini-3.5-flash-lite', thinkingLevel: 'LOW' }),
      1,
      1,
      now
    );
  } else {
    db.prepare(`UPDATE ai_providers SET is_default = 1 WHERE id = ?`).run(geminiProv.id);
  }

  // 7. Voice Models
  const voiceCount = (db.prepare('SELECT COUNT(*) as c FROM voice_models').get() as { c: number }).c;
  if (voiceCount === 0) {
    const insertVoice = db.prepare(
      `INSERT INTO voice_models (id, name, engine, language, size_mb, status, description, local_path, installed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertVoice.run(
      'vosk-model-small-id',
      'Vosk Indonesian Small (Offline)',
      'vosk',
      'id-ID',
      45,
      'installed',
      'Model pengenalan suara Bahasa Indonesia ringan (~45 MB) optimal untuk CPU Celeron & RAM 4GB.',
      'data/models/vosk-model-small-id',
      now
    );
    insertVoice.run(
      'whisper-tiny-id',
      'Whisper.cpp Tiny Multilingual',
      'whisper.cpp',
      'id-ID',
      75,
      'not_installed',
      'Whisper.cpp quantized Q5_1 cepat untuk Bahasa Indonesia & Inggris offline.',
      'data/models/ggml-tiny-q5_1.bin',
      null
    );
    insertVoice.run(
      'whisper-base-id',
      'Whisper.cpp Base Multilingual',
      'whisper.cpp',
      'id-ID',
      142,
      'not_installed',
      'Akurasi tinggi untuk istilah kitab Alkitab Bahasa Indonesia (disarankan RAM >= 4GB).',
      'data/models/ggml-base-q5_1.bin',
      null
    );
  }
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}
