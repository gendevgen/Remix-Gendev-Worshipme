<div align="center">

<img src="docs/favicon.svg" alt="Ikon GENDEV WORSHIPME" width="72" height="72" />

# GENDEV WORSHIPME

**Aplikasi Presentasi Ibadah Gereja Modern, Alkitab TB 66 Kitab Full Offline, Generator Tema Motion Offline Tanpa Glow & AI Asisten Ibadah untuk Desktop Windows & Web Operator**

[![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-Situs%20Resmi%20%26%20Unduh-7C3AED?style=for-the-badge&logo=githubpages&logoColor=white)](https://gendevgen.github.io/Gendev-Worshipme-Full/)
[![Windows Release](https://img.shields.io/badge/Unduh%20Windows-Installer%20x64%20(.exe)-0EA5E9?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/gendevgen/Gendev-Worshipme-Full/releases/latest)
[![Tauri 2 + React](https://img.shields.io/badge/Stack-Tauri%202%20%E2%80%A2%20React%2019%20%E2%80%A2%20SQLite-1E1B4B?style=for-the-badge)](docs/ARCHITECTURE.md)
[![License: MIT](https://img.shields.io/badge/Lisensi-MIT-10B981?style=for-the-badge)](LICENSE)

[Situs & Download GitHub Pages](https://gendevgen.github.io/Gendev-Worshipme-Full/) • [Pembaruan Terbaru](#pembaruan-terbaru) • [Sumber Data Resmi](#sumber-data-resmi--referensi) • [11 Screenshot Asli Aplikasi](#dokumentasi-screenshot-ui) • [Penjelasan Rinci Fitur](#penjelasan-rinci-fitur-dan-fungsi) • [Unduh Windows (.exe)](#unduh-aplikasi-desktop-windows) • [Panduan Pengembangan](#menjalankan-secara-lokal)

</div>

---

## Mengapa GENDEV WORSHIPME?

**GENDEV WORSHIPME** adalah perangkat lunak presentasi multimedia ibadah gereja berarsitektur **offline-first**. Seluruh kebutuhan operasional ruang ibadah—mulai dari penayangan lirik pujian di proyektor HDMI, pembacaan Alkitab Terjemahan Baru (TB) 66 kitab, pembuatan tema motion modern tanpa glow, pemutaran video dan musik karaoke YouTube tersinkronisasi, monitor panggung (*Stage Display*) untuk Worship Leader & pemusik, hingga kendali jarak jauh lewat ponsel (*LAN Remote Controller*)—berjalan stabil **100% tanpa koneksi internet**, bahkan di laptop gereja berspesifikasi ringan.

Seluruh perubahan jadwal ibadah, tema kustom lagu & Alkitab, lirik lengkap beserta penanda struktur lagu, riwayat pencarian ayat Alkitab, serta antrean Live tersimpan otomatis di database lokal **SQLite (FTS5)** dan mendukung pemulihan mendadak (*crash recovery*) saat aplikasi dibuka kembali.

---

## Pembaruan Terbaru

Berikut rangkuman lengkap peningkatan dan fitur terbaru di repositori **`gendevgen/Gendev-Worshipme-Full`**:

1. **Pencarian Lirik Lagu 6 Sumber di Chatbot AI & Pencarian Lagu Online**:
   - Kini mendukung pencarian lirik lintas **6 sumber utama**: **Depmus GBI Menorah (Offline & Online)**, **Kidung.com**, **LRCLIB**, **Alkitab.app Songs**, **UnlimitedWorship Resources**, dan **Google AI Search Grounding** (Gemini + Google Search).
   - Di **Chatbot AI** maupun panel **Pencarian Lagu Online**, seluruh hasil dari tiap sumber ditampilkan berdampingan agar operator bebas memilih versi lirik yang paling sesuai sebelum mengirim ke **Preview**, **Go Live**, **Jadwal**, atau **Simpan ke Database Lokal**.
2. **504+ Lagu Rohani Tertanam Langsung Offline (Termasuk 428 Lagu Depmus Tanpa Chord)**:
   - Seluruh **428 lagu** dari direktori Depmus GBI Menorah kini disematkan langsung **murni lirik tanpa chord gitar** di dalam database SQLite lokal aplikasi (**total 504 lagu unik** tersedia 100% offline sejak pertama dijalankan).
   - Katalog ini otomatis tersinkronisasi untuk pengguna upgrade tanpa mengembalikan lagu yang sudah sengaja dihapus, dan **tetap dapat dicari melalui sumber Depmus** meski salinan liriknya sudah tersimpan di pustaka lokal.
3. **Ekspor & Impor 1 Lagu maupun Semua Lagu (`.json` & `.txt`)**:
   - Pustaka lagu kini dilengkapi fitur **Ekspor 1 Lagu**, **Ekspor Semua / Terpilih**, serta **Impor Lagu** berformat `.json` maupun `.txt` agar tim multimedia mudah berbagi atau memindahkan bank lagu antar komputer gereja.
4. **Perbaikan Live Alert Proyektor (Font Lebih Besar & Huruf Kapital Semua)**:
   - Bilah pengumuman bawah proyektor (*Lower-Third Live Alert*) diperbesar secara proporsional mengikuti kanvas 1920×1080 dan otomatis ditampilkan dalam **HURUF KAPITAL PENUH** (*all-uppercase*), tebal, kontras tinggi, serta aman dari terpotong agar jelas terbaca oleh seluruh jemaat dari barisan paling belakang.
5. **Aplikasi Jauh Lebih Ringan, Generator Motion Tanpa Glow & Ketahanan Offline AI**:
   - Optimasi render kanvas, tombol bilah Preview ringkas bebas tumpang tindih, **Generator Tema Motion Offline Tanpa Glow** (*Tema 11–18*, **26 animasi masuk teks**, **21 efek tipografi**, **32 preset motion**, **31 font ibadah**), serta proteksi timeout & fallback offline pada layanan AI agar Chatbot selalu responsif.
6. **Tema Alkitab Dapat Diedit, Penanda Lagu A/R/E, Alat Perapi & Storage `Public Documents`**:
   - **5 tema bawaan Alkitab** bebas diedit/simpan ulang dengan ukuran huruf **Paskan ke Layar** & **Tetap Konsisten Antar Ayat**, **Riwayat Pencarian** persisten, penanda **`[Awal]` / `[Reff]` / `[Ending]`**, **Alat Perapi Lirik** (Hapus Pengulangan, chord, Enter Perbaris, AI Bilingual), kotak centang **Pilih Semua** akurat, **Ayat Harian Acak**, **Live Lock (`L`)** ketat, serta 5 folder terpusat di **`C:\Users\Public\Documents\GENDEV WORSHIPME`**.

---

## Sumber Data Resmi & Referensi

GENDEV WORSHIPME mengintegrasikan katalog lokal tertanam (*embedded offline*) dan pencarian daring resmi dari sumber-sumber berikut sebagai referensi pelayanan multimedia gereja:

| Kategori | Sumber Resmi | Tautan Resmi | Keterangan Integrasi |
| :--- | :--- | :--- | :--- |
| **Lagu Rohani Offline & Online (Sumber Utama)** | **Depmus GBI Menorah** | [`https://depmus.gbimenorah.org/index.php/lagu`](https://depmus.gbimenorah.org/index.php/lagu) | **428 lagu rohani** disematkan langsung secara **offline** dalam bentuk **murni lirik tanpa chord**, langsung tersedia di database lokal dan tetap dapat dicari lewat sumber Depmus. |
| **Lirik Pujian & Kidung Indonesia** | **Kidung.com** | [`https://www.kidung.com/`](https://www.kidung.com/) | Sumber pencarian lirik lagu pujian, penyembahan, dan himne gereja berbahasa Indonesia secara daring. |
| **Database Lirik Lagu Internasional & Sinkron** | **LRCLIB** | [`https://lrclib.net`](https://lrclib.net) | API publik terbuka untuk pencarian cepat lirik lagu pujian rohani berbahasa Inggris maupun multibahasa. |
| **Direktori Lagu Alkitab.app** | **Alkitab.app Songs** | [`https://alkitab.app/songs`](https://alkitab.app/songs) | Sumber pencarian lagu rohani dan kidung jemaat dari katalog web Alkitab.app. |
| **Sumber Daya Pujian & Penyembahan** | **UnlimitedWorship** | [`https://unlimitedworship.org/worship-resources`](https://unlimitedworship.org/worship-resources) | Sumber lirik lagu worship modern & resources pelayanan gereja kontemporer. |
| **Pencarian Cerdas Berbasis Web & AI** | **Google AI Search Grounding** | [`https://ai.google.dev/`](https://ai.google.dev/) | Pencarian lirik kontekstual menggunakan **Google Gemini + Google Search Grounding** via `@google/genai` untuk menemukan lagu baru atau lirik langka langsung di Chatbot AI. |
| **Alkitab Terjemahan Baru (TB) 66 Kitab Offline** | **Alkitab API (`alkitab-api` / `alkitab.mobi`)** | [`https://github.com/sonnylazuardi/alkitab-api`](https://github.com/sonnylazuardi/alkitab-api) | Korpus lengkap **66 Kitab (31.102 ayat)** Alkitab Terjemahan Baru berbahasa Indonesia yang tertanam **100% offline** di database lokal. |

> [!NOTE]
> Hak cipta masing-masing lagu, terjemahan Alkitab, maupun materi sumber tetap dimiliki oleh pencipta, penerbit, atau pengelola situs resmi masing-masing. Penggunaan di dalam aplikasi **GENDEV WORSHIPME** ditujukan khusus untuk keperluan pelayanan ibadah jemaat lokal non-komersial.

---

## Dokumentasi Screenshot UI

Seluruh **11 tangkapan layar** di bawah diambil langsung dari aplikasi **GENDEV WORSHIPME** yang berjalan nyata (tanpa gambar mockup buatan):

### 1. Konsol Utama Operator (`Playlist | Preview | Live Output`)
Antarmuka utama 3 kolom berisolasi status lengkap dengan **Banner Ayat Harian Acak**, bilah pencarian YouTube terintegrasi, pratinjau slide HD dengan tombol ikon ringkas + lompat cepat **Awal / Reff / Ending**, monitor **Live Output (Proyektor)** real-time, info resolusi HDMI, dan bilah transport bawah (`Prev`, `Go Live`, `Next`, `Logo (G)`, `Black (B)`, `Clear (C)`, `Lock (L)`).

![Konsol Utama GENDEV WORSHIPME](docs/screenshots/01-konsol-utama.jpg)

---

### 2. Alkitab Terjemahan Baru (TB) 66 Kitab Full Offline & Riwayat Pencarian
Modul Alkitab di dok sumber daya konsol utama dengan pencarian kilat offline, input singkatan referensi (`"yoh 3 16"`, `"Mazmur 23:1-4"`), filter dua kolom rentang ayat (**Ayat Awal** – **Ayat Akhir**), kontrol cepat **Edit Tema**, **Paskan Layar**, `A-`/`A+`, daftar **Riwayat Pencarian** yang dapat diklik ulang dan dihapus, bookmark ayat, serta tombol kirim ke **Preview** atau **Playlist**.

![Modul Alkitab Full Offline GENDEV WORSHIPME](docs/screenshots/02-alkitab-offline.jpg)

---

### 3. Galeri Tema & Motion Lyric Studio (31+ Tema Bawaan)
Galeri tema siap pakai (termasuk Tema 11–18 bebas glow) dengan pratinjau langsung animasi teks, filter kategori (*Motion Lyric*, *Gambar*, *Video*, *Kustom / Offline*), tombol **Generator Tema Motion**, **Preview**, **Live**, **Terapkan Default**, **Edit**, **Duplikat**, serta impor/ekspor `.json`.

![Galeri Tema & Motion Lyric GENDEV WORSHIPME](docs/screenshots/03-tema-motion-lyric.jpg)

---

### 4. Generator Tema Motion Offline (Tanpa Glow)
Studio pembangkit tema motion 100% offline dan super ringan untuk menciptakan 4 gaya desain modern berbeda sekaligus tanpa pendaran glow menyilaukan, lengkap dengan pratinjau animasi langsung dan uji ketik panjang lirik sebelum menyimpan ke tema atau Default Semua Lagu.

![Generator Tema Motion Offline Tanpa Glow GENDEV WORSHIPME](docs/screenshots/08-generator-motion-offline.jpg)

---

### 5. Pengaturan Gaya Teks Alkitab (Tema Dapat Diedit & Font Konsisten)
Editor khusus tampilan Alkitab dengan 5 tema bawaan yang bebas diedit/disimpan sebagai preset baru, uji konsistensi perbandingan **Ayat Pendek vs Ayat Panjang**, mode ukuran **Paskan ke Layar**, **Besar Konsisten**, **Standar Manual**, dan pengunci **Tetap Konsisten Antar Ayat**.

![Pengaturan Gaya Teks Alkitab GENDEV WORSHIPME](docs/screenshots/09-gaya-teks-alkitab.jpg)

---

### 6. Editor Lagu Penanda Manual `A (Awal) / R (Reff) / E (Ending)` & `Pilih Semua` Akurat
Pustaka lagu lokal dengan indeks pencarian cepat FTS5, jumlah total lagu yang akurat, kotak centang **Pilih Semua**, dan editor lirik dengan tombol penanda manual **`A Awal`**, **`R Reff`**, dan **`E Ending`** yang tersembunyi dari layar Live jemaat.

![Editor Lagu Penanda A R E GENDEV WORSHIPME](docs/screenshots/10-editor-lagu-are-alat.jpg)

---

### 7. Alat Lirik & Pembersih Umum
Modal **Alat** umum untuk membersihkan lirik lagu dari sumber mana pun dalam sekali klik: **Hapus Pengulangan** chorus/baris & kunci gitar, **Enter Perbaris** (pilihan lebar 38/48/64 karakter + jaga jeda bait), **AI Rapikan**, dan **AI Bilingual (ID/EN)** lengkap dengan fitur *Undo* dan simpan ke lagu baru.

![Alat Lirik dan Pembersih Umum GENDEV WORSHIPME](docs/screenshots/11-alat-perapi-lirik.jpg)

---

### 8. Chatbot AI & Asisten Ibadah (Mode Laptop & Akun Google)
Asisten ibadah bertenaga AI dengan opsi login akun Google maupun **Mode Laptop Bebas Popup**, riwayat percakapan persisten, tombol perintah cepat (*Buat Tema AI*, *Cari Lirik*, *Cari Alkitab*, *Slide Khotbah*, *Warta & Alert*, *Latar 16:9*), dikte suara mikrofon, serta panel **Konsol Live** di sisi kanan.

![Chatbot AI GENDEV WORSHIPME](docs/screenshots/04-chatbot-ai-theme-studio.jpg)

---

### 9. Jadwal Ibadah & Editor Schedule (`Playlist`)
Pengelola susunan acara ibadah lengkap (*Countdown*, *Opening*, *Praise*, *Worship*, *Doa-Doa*, *Bible*, *Sermon*, *Offering*) dilengkapi fitur **Simpan**, **Duplicate**, **Template**, **Hapus Jadwal** permanen di SQLite, dan **Kirim ke Konsol Live**.

![Jadwal Ibadah & Editor Schedule GENDEV WORSHIPME](docs/screenshots/05-playlist-jadwal.jpg)

---

### 10. Media Library (Gambar, Video & Audio Ibadah)
Pustaka media visual gereja dengan kategori filter (*Worship Backgrounds*, *Images*, *Videos*, *Audio*, *Announcements*, *Presentations*, *Imported Media*, *Generated AI Media*), **Impor Media Lokal**, favorit, serta tombol **Pakai** langsung ke Preview Konsol dan **Live** ke proyektor.

![Media Library GENDEV WORSHIPME](docs/screenshots/06-media-library.jpg)

---

### 11. Pengaturan Media & Pusat Penyimpanan PC (`Public Documents`)
Pengelolaan 5 folder penyimpanan Windows Explorer (**Media Library**, **Impor Lagu & Alkitab**, **Hasil AI Studio**, **Backup & Snapshot**, **Cache & Thumbnail**) di **`C:\Users\Public\Documents\GENDEV WORSHIPME`** beserta sinkronisasi otomatis folder ke aplikasi.

![Pengaturan Media & Storage GENDEV WORSHIPME](docs/screenshots/07-pengaturan-storage.jpg)

---

## Penjelasan Rinci Fitur dan Fungsi

### 1. Konsol Presentasi (`Playlist | Preview | Live Output`)
- **Isolasi Status Mutlak**: Mengubah lirik, menelusuri lagu lain, atau menyiapkan ayat di kolom **Preview & Kontrol** tidak pernah bocor ke layar proyektor jemaat sebelum operator menekan **Go Live (`F5`)**.
- **Kontrol Cepat Awal / Reff / Ending di Preview**: Lompat langsung ke bait awal (`A`), chorus/reff (`R`), atau penutup (`E`) berdasarkan penanda manual editor maupun deteksi otomatis AI—sementara tag penanda ARE tetap tersembunyi di layar Live.
- **Kontrol Layar Proyektor Instan**:
  - **Black Screen (`B`)**: Menggelapkan layar proyektor seketika saat doa atau pergantian sesi.
  - **Clear Screen (`C`)**: Menghapus teks lirik/ayat sambil tetap mempertahankan latar video/gambar/motion.
  - **Logo Gereja (`G`)**: Menampilkan layar logo jemaat lengkap dengan pengaturan teks sapaan dan gambar kustom.
  - **Live Lock (`L`)**: Mengunci proyektor secara penuh (tombol Go Live, navigasi Live, Remote HP, dan pintasan Live) agar tayangan jemaat aman selama operator bekerja di Preview.
- **Banner Ayat Harian Acak**: Menampilkan kutipan firman di atas konsol secara bersih tanpa badge "24 Jam", berganti acak setiap hari baru aplikasi dibuka.
- **Auto-Save & Crash Recovery**: Seluruh antrean playlist, slide aktif Live, dan konfigurasi tema tersimpan otomatis di database SQLite lokal.

### 2. Dynamic Lyrics & Mesin Render Proyektor HD
- **5 Mode Penampilan Teks Lagu**: `1 Baris`, `2 Baris`, `2 Kata Progresif`, `Progresif`, dan `Paragraf`.
- **Mesin Tata Letak Alkitab Layar Penuh & Konsisten**: Menghitung lebar teks nyata di kanvas 16:9 (*safe-area padding* fleksibel), mendukung mode **Paskan ke Layar**, **Besar Konsisten**, dan **Standar Manual**, serta mengunci ukuran huruf seragam antar ayat dalam satu perikop.
- **31 Pilihan Font & 21 Efek Tipografi**: Mendukung font ibadah modern & klasik (*Plus Jakarta Sans*, *Montserrat*, *Bricolage Grotesque*, *Syne*, *Space Grotesk*, *Big Shoulders Display*, *Fraunces*, *Cinzel*, *Playfair Display*, *Anton*, dll.) serta 21 efek teks termasuk varian bersih tanpa glow (*Badge Editorial Tajam*, *Blok Arsitektural*, *Duotone Kontras Tajam*, *Garis Pita Bawah Minimalis*, *Tinta Outline Presisi*, dll.).

### 3. Generator Tema Motion Offline, Animasi & Portabilitas JSON
- **Generator Tema Motion Offline (Tanpa Glow)**: Menciptakan preset tema motion unik bergaya ProPresenter secara offline dan ringan—memadukan font, tata letak hierarki baris, efek tepi bersih, dan animasi masuk tanpa efek pendaran glow yang mengganggu.
- **31 Tema Bawaan + Editor Kustom (`ThemeEditorModal` & Editor Tema Alkitab)**: Atur jenis latar (*Motion Backdrop*, *Gambar*, *Video Loop* terisolasi per tema, *Warna Solid*), arah perataan, margin aman, warna aksen, transparansi kotak teks, dan animasi per tema lagu maupun tema Alkitab.
- **26 Animasi Masuk Teks & 9 Tata Letak Motion Lyric**: Mencakup *Clip Reveal Up*, *Center Open*, *Skew Snap*, *Staircase Cascade*, *Flip Horizon*, *Swing Door*, *Squeeze Lock*, *Drift Down*, *Diagonal Glide*, *Scale Anchor Left*, *Broadcast Push*, *Accordion Unfold*, *Motion Lyric Kinetic*, *Wipe Kiri-Kanan*, *Turun Tirai*, dan *Split Converge*.
- **Aksi Kartu Tema Lengkap**: Filter kategori (`Semua`, `Motion Lyric`, `Gambar`, `Video`, `Kustom / Offline`), pencarian instan, **Preview**, **Live**, **Terapkan Default**, **Edit**, **Duplikat**, **Ekspor Satuan**, **Ekspor Semua**, dan **Impor Tema `.json`**.

### 4. Alkitab Terjemahan Baru (TB) 66 Kitab Full Offline
- **Basis Data Lokal Lengkap**: 66 kitab Perjanjian Lama & Perjanjian Baru tertanam langsung secara offline tanpa membutuhkan koneksi internet.
- **Pencarian Referensi, Kata Kunci & Riwayat Pencarian**: Mendukung input singkatan bahasa Indonesia (`yoh 3 16`, `maz 23 1-4`, `kej 1:1-5`), filter 2 kolom (**Ayat Awal** – **Ayat Akhir**), dan daftar **Riwayat Pencarian** yang dapat diklik ulang maupun dihapus satuan atau semua.
- **Tema Alkitab Dapat Diedit & Multi-Versi**: Edit kelima preset tema Alkitab, simpan preset tema baru, bandingkan terjemahan antar versi, dan impor berkas **USFM**, **OSIS XML**, **Zefania XML**, **JSON**, **CSV**, dan **TXT** lewat 10-Step Import Wizard.

### 5. Lyrics Library (504+ Lagu Offline), Pencarian 6 Sumber, Ekspor/Impor & Alat Perapi
- **504+ Lagu Rohani Offline & Pencarian FTS5**: Database lokal langsung berisi **504+ lagu** (termasuk **428 lagu Depmus GBI Menorah** murni lirik tanpa chord), kotak centang **Pilih Semua** yang akurat mengikuti daftar tampil, serta hapus satuan maupun multi-hapus permanen.
- **Pencarian Lirik Online 6 Sumber**: Cari lirik dari **Depmus GBI Menorah**, **Kidung.com**, **LRCLIB**, **Alkitab.app Songs**, **UnlimitedWorship Resources**, dan **Google AI Search** secara bersamaan dan pilih hasil mana saja.
- **Ekspor & Impor Lagu Satuan maupun Semua (`.json` / `.txt`)**: Cadangkan atau bagikan 1 lagu terpilih maupun seluruh koleksi lagu gereja dalam format JSON atau teks standar.
- **Alat Merapikan Lirik Umum & Penanda ARE**: Bersihkan pengulangan chorus/baris & chord gitar, rapikan struktur bait dengan AI, terjemahkan bilingual ID/EN, pecah baris **Enter Perbaris**, serta tandai **Awal (`A`)**, **Reff (`R`)**, dan **Ending (`E`)** langsung dari editor lagu.
- **Sinkronisasi Video Lokal & YouTube Preview–Live + Audio Fade Out**: Pemutaran video lokal dan YouTube tersinkronisasi antara Preview dan Live, pembersihan hasil YouTube otomatis setelah dipakai, serta kontrol `Fade Out` audio halus untuk `MP4`, `WebM`, `MOV`, `MP3`, `WAV`, dan `FLAC`.

### 6. Worship Planner, Stage Display, Live Alert Kapital & LAN Remote Controller
- **Worship Planner**: Rancang susunan acara ibadah lengkap, duplikasi jadwal antar minggu, hapus jadwal permanen, dan kirim langsung ke antrean konsol Live.
- **Live Alert Proyektor (Font Besar & Huruf Kapital)**: Tayangkan panggilan darurat/parkir/orang tua Sekolah Minggu di lower-third proyektor dengan huruf besar, tebal, kontras tinggi, dan otomatis **HURUF KAPITAL SEMUA** tanpa menghentikan lirik lagu.
- **Stage Display (`/?view=stage`)**: Layar monitor panggung khusus Worship Leader, pengkhotbah, dan tim musik—menampilkan lirik aktif kontras tinggi, lirik slide berikutnya, label bagian lagu, jam real-time, timer hitung mundur, dan pesan operator langsung.
- **LAN Remote Controller (`/?view=remote`)**: Kendalikan slide **Prev / Next / Go Live / Black / Clear** dari HP lewat Wi-Fi lokal gereja menggunakan pairing kode 6 digit, QR Code, dan otentikasi token sesi **SHA-256** (menghormati status **Live Lock**).

### 7. Chatbot AI (6 Sumber Lirik, Mode Laptop & Akun Google)
- **Login Akun Google & Mode Laptop**: Mendukung autentikasi Google maupun login operator lokal bebas popup agar berjalan lancar di browser maupun software desktop Windows WebView2.
- **Asisten Ibadah Terintegrasi**: Cari lirik pujian sekaligus dari **6 sumber resmi** dan pilih hasilnya, bantu menyusun liturgi, mencari ayat, membuat slide khotbah/warta, menghasilkan latar visual 16:9, serta dikte suara terfokus di dalam halaman Chatbot AI.

---

## Pintasan Keyboard & Mode Layar Output

| Pintasan / URL | Fungsi |
| :--- | :--- |
| **`F5` / `Enter`** | Tayangkan materi dari **Preview** ke **Live Output Proyektor** (terkunci saat **Live Lock** aktif) |
| **`→` (`ArrowRight`)** | Pindah ke **Slide Live berikutnya** (terkunci saat **Live Lock** aktif) |
| **`←` (`ArrowLeft`)** | Kembali ke **Slide Live sebelumnya** (terkunci saat **Live Lock** aktif) |
| **`B`** | Toggle **Black Screen** (layar hitam total) |
| **`C`** | Toggle **Clear Screen** (sembunyikan teks saja, pertahankan latar) |
| **`G`** | Toggle **Logo Gereja Screen** |
| **`L`** | Toggle **Live Lock** (kunci/buka kunci layar proyektor) |
| `http://localhost:3000/` | **Operator Console** utama |
| `http://localhost:3000/?view=projector` | **Projector Output** (layar penuh proyektor HDMI) |
| `http://localhost:3000/?view=stage` | **Stage Display** (monitor panggung WL & pemusik) |
| `http://localhost:3000/?view=remote` | **Mobile LAN Remote Controller** (ponsel via Wi-Fi) |

---

## Unduh Aplikasi Desktop Windows

> [!TIP]
> Kunjungi halaman resmi Bahasa Indonesia dan galeri interaktif lengkap di **[GitHub Pages GENDEV WORSHIPME](https://gendevgen.github.io/Gendev-Worshipme-Full/)**.

| Paket Unduhan | Format | Keterangan | Link Unduhan |
| :--- | :--- | :--- | :--- |
| **GENDEV WORSHIPME Installer (x64)** | `.exe` (NSIS Setup) | Installer Windows 10/11 64-bit *(Direkomendasikan)* | [Unduh Installer (.exe)](https://github.com/gendevgen/Gendev-Worshipme-Full/releases/latest/download/GENDEV-WORSHIPME_1.0.0_x64-release-setup.exe) |
| **GENDEV WORSHIPME Portable Release** | `.exe` (Standalone) | Jalankan langsung tanpa instalasi penuh | [Unduh Portable (.exe)](https://github.com/gendevgen/Gendev-Worshipme-Full/releases/latest/download/gendev-worshipme-release.exe) |
| **GENDEV WORSHIPME Debug Build** | `.exe` (DevTools) | Versi diagnostik dengan panel inspeksi aktif | [Unduh Debug (.exe)](https://github.com/gendevgen/Gendev-Worshipme-Full/releases/latest/download/gendev-worshipme-debug.exe) |
| **Rilis Windows Preview** | Halaman Rilis | Daftar seluruh aset build Windows terbaru | [Buka Windows Preview](https://github.com/gendevgen/Gendev-Worshipme-Full/releases/tag/windows-preview) |
| **Semua Rilis & Kode Sumber** | `.zip` / `.tar.gz` | Arsip seluruh versi rilis di GitHub | [Buka GitHub Releases](https://github.com/gendevgen/Gendev-Worshipme-Full/releases) |

---

## Menjalankan Secara Lokal

### Prasyarat
- **Node.js 22+** (diperlukan untuk modul bawaan `node:sqlite`)
- *(Opsional untuk build desktop `.exe`)* **Rust stable (MSVC)** + **Microsoft Edge WebView2** + **MSVC Build Tools**

### Jalankan Mode Web & Backend Lokal
```bash
git clone https://github.com/gendevgen/Gendev-Worshipme-Full.git
cd Gendev-Worshipme-Full
npm install
cp .env.example .env
npm run dev
```
Buka browser ke **`http://localhost:3000`**.

### Pengujian & Build Produksi
```bash
npm run lint     # Verifikasi TypeScript (tsc --noEmit)
npm test         # Menjalankan unit & integration tests (Vitest)
npm run build    # Build bundle web produksi Vite
```
Untuk panduan kompilasi installer Windows `.exe` via Tauri 2, baca [`docs/BUILD_WINDOWS.md`](docs/BUILD_WINDOWS.md).

---

## Arsitektur Proyek

```text
├── src/                    # Frontend React 19 + TypeScript + Tailwind CSS v4
│   ├── components/         # SlideCanvas HD, ThemeEditorModal, LyricsToolsModal, SongCueEditorToolbar
│   ├── layouts/            # OperatorLayout (header studio, toast, live transport footer)
│   ├── pages/              # EasyWorshipConsole, Alkitab, Chatbot AI, Media, Planner, Stage, Remote, Settings
│   ├── services/           # API client, desktopLocalBackend, googleAuth, outputWindowManager
│   ├── stores/             # State konsol terisolasi, Live Lock, Auto-Save & sinkronisasi storage
│   └── utils/              # dynamicLyrics, bibleEngine, worshipThemes, offlineMotionGenerator, lyricsTools
├── server/                 # Backend Express + WebSocket + SQLite FTS5 + Gemini AI proxy + Storage API
├── src-tauri/              # Aplikasi Desktop Windows Tauri 2 (Rust + SQLite + Public Documents Storage)
├── docs/                   # GitHub Pages (index.html), favicon, 11 screenshot UI asli, arsitektur & panduan build
├── tests/                  # Suite pengujian Vitest (unit & server integration)
└── .github/workflows/      # Pipeline CI/CD Windows EXE Release & Deploy GitHub Pages
```

---

## Lisensi

Didistribusikan di bawah lisensi **MIT**. Lihat [`LICENSE`](LICENSE) untuk detail selengkapnya.
