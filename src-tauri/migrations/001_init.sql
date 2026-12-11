-- Migration 001: GENDEV WORSHIPME SQLite + FTS5 Core Schema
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

CREATE VIRTUAL TABLE IF NOT EXISTS bible_verses_fts USING fts5(
  book_name,
  text,
  content='bible_verses',
  content_rowid='id'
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
