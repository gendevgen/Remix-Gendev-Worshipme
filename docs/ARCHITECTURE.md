# Arsitektur Teknis — GENDEV WORSHIPME

## 1. Gambaran Umum Dual-Runtime (Web Operator + Desktop Windows Tauri 2)
GENDEV WORSHIPME memakai satu basis kode React + TypeScript yang dapat dijalankan melalui dua target:
1. **Web / LAN Server Mode (`server.ts`)**: Express + Vite middleware + WebSocket (`/ws`) + `node:sqlite` (FTS5) berjalan pada port `3000`, melayani Operator Console (`/`), Projector Output (`/?view=projector`), Stage Display (`/?view=stage`), dan LAN Mobile Remote (`/?view=remote`).
2. **Desktop Windows 64-bit (`src-tauri/`)**: Tauri 2 + Rust (`src-tauri/src/`) menyediakan manajemen jendela multi-monitor native (`main`, `projector`, `stage`), SQLite lokal (`rusqlite` + migrasi `001_init.sql`), IPC command aman, serta bundel installer Windows NSIS/MSI.

---

## 2. Triple-View State Isolation
```text
[ Editor State (Lokal) ]  -->  [ Preview State (Staged) ]  -- (TAKE / LIVE) -->  [ Authoritative Live State ]
                                                                                            |
                                                          +---------------------------------+---------------------------------+
                                                          |                                 |                                 |
                                                   Projector View                    Stage Display                     Remote Controller
```
- **Editor State**: berada di memori lokal halaman Editor/Library; pengeditan lirik tidak menyentuh antrean Live.
- **Preview State**: menampilkan slide yang sedang di-staging operator sebelum ditayangkan.
- **Live State**: satu sumber kebenaran (*single source of truth*) pada `server/realtime.ts` (`PresentationHub`), disiarkan ke semua klien melalui WebSocket `live:update`, serta otomatis disimpan ke tabel `presentation_state` SQLite untuk pemulihan jika terjadi crash (*Crash Recovery*).
- **Live Lock**: mengunci mutasi API `POST /api/presentation/live` dan `POST /api/remote/command` dengan status HTTP `423 Locked` sampai kunci dibuka.

---

## 3. Skema Basis Data SQLite (`server/db.ts` & `src-tauri/migrations/001_init.sql`)
- `songs` + `songs_fts` (`fts5`): judul, artis, tema, lirik mentah, dan array slide JSON dengan trigger sinkronisasi `INSERT/UPDATE/DELETE`.
- `bible_versions`: metadata versi Alkitab non-destruktif (kode, nama, bahasa, hak cipta, `is_default`).
- `bible_verses` + `bible_verses_fts` (`fts5`): kitab, pasal, ayat, teks lengkap dengan pencarian teks penuh instan.
- `bible_bookmarks` & `bible_history`: bookmark warna, catatan, dan riwayat akses ayat.
- `voice_models`: inventaris model suara offline (Vosk / Whisper.cpp) beserta status instalasi lokal.
- `media_items`: katalog 8 kategori media lokal maupun aset hasil Studio AI.
- `worship_services`: jadwal liturgi ibadah dan template urutan ibadah.
- `presentation_state`: snapshot pemulihan otomatis untuk Live, Stage, dan Playlist.
- `remote_devices`: daftar perangkat remote yang diotorisasi, menyimpan `token_hash` (SHA-256) — token mentah tidak pernah disimpan di DB.
- `ai_providers` & `app_settings`: konfigurasi penyedia AI lokal/LAN dan 20 bagian pengaturan aplikasi.

---

## 4. Keamanan & Privasi
- **Zero Client Secrets**: `GEMINI_API_KEY` dibaca eksklusif di sisi server (`server/aiRoutes.ts`) melalui `process.env.GEMINI_API_KEY`.
- **Otorisasi Remote LAN**: pairing 6 digit mengembalikan token acak 24-byte yang disimpan sebagai hash SHA-256; setiap perintah `POST /api/remote/command` wajib menyertakan `Authorization: Bearer <token>` dan pencabutan perangkat membatalkan token seketika.
- **Path Traversal Guard**: seluruh unggahan media melewati `path.basename` + sanitasi karakter + pengecekan prefiks direktori `public/uploads/`.
- **Anti-Hallucination Bible Guardrail**: respons AI Creative Studio memisahkan data ayat Alkitab terverifikasi dari SQLite dengan teks inspiratif generatif.
