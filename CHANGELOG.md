# Changelog

## [1.2.0] - 2026-12-10
### Ditambahkan & Diperbarui
- **Pencarian Lirik 6 Sumber di Chatbot AI & Pencarian Lagu Online**: Integrasi pencarian paralel lintas **Depmus GBI Menorah**, **Kidung.com**, **LRCLIB**, **Alkitab.app Songs**, **UnlimitedWorship Resources**, dan **Google AI Search Grounding** dengan kebebasan memilih sumber langsung sebelum Preview, Go Live, Schedule, atau Simpan.
- **504+ Lagu Rohani Offline (428 Lagu Depmus Tanpa Chord)**: Menanamkan 428 lagu Depmus GBI Menorah murni lirik tanpa chord langsung ke SQLite lokal dan katalog offline aplikasi (auto-migrasi aman untuk database lama tanpa memunculkan kembali lagu yang dihapus).
- **Ekspor & Impor 1 Lagu maupun Semua Lagu (`.json` & `.txt`)**: Tambahan utilitas portabilitas lagu satuan dan massal di Konsol Utama serta Pustaka Lirik.
- **Perbaikan Live Alert Proyektor**: Peningkatan ukuran font proporsional jauh lebih besar dan otomatis **HURUF KAPITAL SEMUA** pada lower-third Live Alert di `SlideCanvas`, Konsol Operator, dan AI Studio, serta peningkatan timeout/fallback offline AI.

## [1.1.0] - 2026-12-09
### Diperbaiki & Ditingkatkan
- **Isolasi Video Upload & Animasi Teks Theme Editor**: ID unik penyimpanan video per tema di IndexedDB dan kloning state mendalam agar unggahan video di Tema 1 tidak menimpa Tema 3D atau tema lainnya; perbaikan animasi masuk teks pada `SlideCanvas` dan scoping `prefers-reduced-motion`.
- **Penyimpanan Media PC (`Public Documents`) & Penjelasan Pengaturan Storage**: Inisialisasi otomatis `C:\Users\Public\Documents\GENDEV WORSHIPME\{Media, Imports, AI-Outputs, Backups, Cache}` di desktop Tauri Windows, endpoint `/api/storage/*` di backend Node, serta antarmuka Pengaturan `Media & Storage` yang menjelaskan fungsi tiap folder beserta tombol aksi langsung.
- **Login Chatbot AI Bebas Error Popup di Desktop**: Dukungan `signInWithRedirect`, `getRedirectResult`, dan mode **Masuk Langsung (Mode Laptop / Tanpa Popup)** agar akses Chatbot AI di laptop Windows tetap lancar tanpa blokir popup.
- **Penghapusan Pengalihan Bug Triple View**: Tombol **Pakai** di Media Library langsung memuat media ke kolom Preview Konsol Utama tanpa mengalihkan ke halaman Triple View Engine lama.
- **Penegakan Ketat Live Lock (`L`)**: Mengunci seluruh pembaruan tayangan Live (Go Live, navigasi slide Live, tombol Live kartu tema, pintasan keyboard Live, dan endpoint `/api/remote/command`) ketika Live Lock aktif.
- **Hapus Jadwal Ibadah & Multi-Hapus Lagu Permanen**: Tombol hapus jadwal ibadah dengan dialog konfirmasi, indikator jumlah lagu di tab **Lagu**, pemilihan satuan maupun multi-select (`Pilih Semua` & `Hapus Terpilih`), serta flag one-time seed SQLite agar lagu/jadwal terhapus tidak muncul lagi.
- **Pembersihan Pencarian YouTube Otomatis**: Menghapus teks pencarian YouTube atau menekan **Tutup** langsung membersihkan hasil pencarian dan menyembunyikan tombol **Hasil (N)** hingga pencarian baru dijalankan.

## [1.0.0] - 2026-11-28
### Ditambahkan
- **Konsol Presentasi Operator**: Preview dan Live Output terisolasi dengan dukungan `Go Live (F5)`, Black Screen, Clear Text, Logo Screen, Live Lock, dan Crash Recovery.
- **Dynamic Lyrics Engine**: Mode default `1 Baris` dengan auto-scaling font, word-boundary splitting, `2 Baris`, `2 Kata Progresif`, `Progresif`, `Paragraf`, safe area, shadow/outline, serta 14 animasi Motion Lyric.
- **Lyrics Library & FTS5 Smart Search**: Pencarian parsial lirik instan, Auto Slide Generator, dan impor `.txt`/`.usr`/`.cho`.
- **Multi-Version Bible & 10-Step Import Wizard**: Metadata 66 kitab, korpus lengkap TB offline, dukungan USFM, OSIS XML, Zefania XML, JSON, CSV, TXT, bookmark, catatan, perbandingan versi, dan filter 2 kolom ayat.
- **Stage Display & LAN Remote Controller**: Tampilan panggung terpisah (`?view=stage`) dengan countdown & service timer, serta remote ponsel (`?view=remote`) berotorisasi pairing 6 digit + QR code + Bearer token SHA-256.
- **Worship Planner, Media Library & Media Player**: Urutan ibadah 10 bagian, perpustakaan media 8 kategori, serta pemutar video/audio dengan Fade Out Audio mulus.
- **AI Creative Studio**: Integrasi Gemini server-side untuk gambar/desain/latar 16:9 dan asisten ibadah.
- **Tauri 2 Windows Desktop Target & CI/CD**: Struktur `src-tauri/` lengkap (Rust backend, capabilities, migrasi SQLite, bundel NSIS) dan workflow GitHub Actions Windows release & GitHub Pages.
