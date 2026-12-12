<div align="center">

<img src="docs/favicon.svg" alt="Ikon GENDEV WORSHIPME" width="76" height="76" />

# GENDEV WORSHIPME

**Sistem Presentasi Multimedia Ibadah Gereja Berarsitektur *Offline-First*, Alkitab TB 66 Kitab Tertanam, 50 Tema Motion Bawaan, Mode Aman Ibadah, Konverter Dokumen Universal ke Slide, Stage Display Android & Asisten Ibadah Google Gemini**

[![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-Situs%20Resmi%20%26%20Unduh-7C3AED?style=for-the-badge&logo=githubpages&logoColor=white)](https://gendevgen.github.io/Remix-Gendev-Worshipme/)
[![Windows Release](https://img.shields.io/badge/Windows%20x64-Installer%20%26%20Portable%20(.exe)-0EA5E9?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/gendevgen/Remix-Gendev-Worshipme/releases/latest)
[![Architecture](https://img.shields.io/badge/Stack-Tauri%202%20%E2%80%A2%20React%2019%20%E2%80%A2%20SQLite%20FTS5-1E1B4B?style=for-the-badge)](docs/ARCHITECTURE.md)
[![AI Engine](https://img.shields.io/badge/AI%20Engine-Google%20Gemini%20SSE-2563EB?style=for-the-badge&logo=googlegemini&logoColor=white)](#57-chatbot-ai-google-gemini-login-google-wajib-browser-bawaan-desktop--streaming-sse)
[![License: MIT](https://img.shields.io/badge/Lisensi-MIT-10B981?style=for-the-badge)](LICENSE)

[Situs Resmi & Download](https://gendevgen.github.io/Remix-Gendev-Worshipme/) • [Ringkasan Kapabilitas](#ringkasan-kapabilitas--pembaruan-arsitektur) • [16 Screenshot Asli](#dokumentasi-antarmuka-16-tangkapan-layar-asli) • [Dokumentasi Fitur End-to-End](#dokumentasi-fungsional-end-to-end) • [Pintasan & Multi-Layar](#pintasan-keyboard--alamat-multi-layar) • [Roadmap & Ide Tambahan](#rekomendasi-pengembangan-lanjutan-ide-tambahan) • [Unduh Windows](#unduh-aplikasi-desktop-windows)

</div>

---

## Ikhtisar Sistem & Nilai Rekayasa

**GENDEV WORSHIPME** adalah perangkat lunak presentasi multimedia ibadah gereja kelas produksi yang dirancang dengan prinsip ***offline-first***, **isolasi status Live yang ketat**, serta **efisiensi tinggi pada perangkat keras standar**. Seluruh alur operasional ruang ibadah—mulai dari penyusunan liturgi, konversi materi khotbah (`PDF`, `PPTX`, `DOCX`, gambar) menjadi slide proyektor, penayangan lirik pujian dinamis dengan 50 tema motion bawaan, pembacaan Alkitab Terjemahan Baru (TB) 66 kitab, pemutaran video/audio/YouTube tersinkronisasi, tampilan panggung (*Stage Display*) untuk TV maupun ponsel Android, hingga kendali jarak jauh berbasis jaringan lokal (*LAN Remote Controller*)—dapat beroperasi secara deterministik **100% tanpa ketergantungan koneksi internet**.

Seluruh data persisten—meliputi **500+ lagu rohani tertanam**, **66 kitab Alkitab TB (31.112 ayat)**, jadwal ibadah, riwayat pencarian ayat, bookmark, konfigurasi tema lagu & Alkitab, hingga status antrean Live—dikelola di dalam database lokal **SQLite dengan indeks pencarian teks penuh (FTS5)** dan dilengkapi penyimpanan otomatis (*Auto-Save*) serta pemulihan mendadak (*Crash Recovery*).

---

## Ringkasan Kapabilitas & Pembaruan Arsitektur

| Domain Sistem | Kapabilitas Teknis & Peningkatan Terkini |
| :--- | :--- |
| **Mode Aman Ibadah (*Worship Safe Mode*)** | Lapisan proteksi khusus saat ibadah berlangsung: mencegah perubahan tema, tipografi, gaya teks, dan pengaturan global bocor ke layar proyektor Live. Dilengkapi tombol eksplisit **Kirim Gaya ke Live**, jendela **Buka Darurat 60 Detik** untuk perbaikan teknis mendesak, serta **Undo Live (`Alt+Z`)** hingga 10 riwayat status terakhir. |
| **50 Tema Bawaan & Generator Motion Offline** | Menyediakan **50 tema presentasi bawaan offline**, **41 preset latar motion**, **12 tata letak Motion Lyric**, **26 animasi masuk teks**, **28 efek tipografi** (termasuk varian bersih tanpa glow), dan **31 font ibadah**. Dilengkapi **Generator Tema Motion Offline** berbasis **10 Gaya Arsitektur Motion Modern** yang menghasilkan 4 variasi desain unik secara instan tanpa internet. |
| **Konverter Dokumen Universal ke Slide** | Mengonversi berkas **PDF**, **PowerPoint (`.pptx`, `.odp`)**, **Word (`.docx`, `.doc`, `.rtf`)**, **Teks/Markdown/HTML (`.txt`, `.md`, `.html`, `.csv`)**, maupun **kumpulan gambar slide** secara offline menjadi slide proyektor siap tayang dengan pilihan mode PDF (*Slide HD Asli*, *Pintar*, *Teks Ber-Tema*) dan kepadatan teks dokumen (*Ringkas*, *Standar*, *Lengkap*). |
| **Stage Display Desktop & Android OLED** | Monitor panggung real-time (`/?view=stage`) yang dirancang ulang secara khusus untuk **layar TV panggung** maupun **ponsel Android** bagi Worship Leader, penyanyi, dan pemusik. Menampilkan huruf kontras tinggi berlatar OLED Hitam, kontrol zoom `A-`/`A+`, pratinjau slide berikutnya, tab **Lirik Penuh**, **Daftar Playlist**, jam lokal, hitung mundur, durasi ibadah, dan catatan operator langsung. |
| **Chatbot AI Google Gemini (*Strict Gemini-Only*)** | Terintegrasi eksklusif dengan **Google Gemini** (`@google/genai`) melalui protokol **Server-Sent Events (SSE) Streaming** untuk latensi respons super cepat (dengan tombol **Hentikan** & indikator milidetik), pilihan cepat **Cepat (`gemini-3.5-flash-lite`)** vs **Cerdas (`gemini-4-hydrogen`)**, serta **autentikasi Akun Google wajib per pengguna** (di aplikasi desktop laptop otomatis membuka browser bawaan sistem via RFC 8252 loopback dan kembali ke jendela aplikasi). |
| **500+ Lagu Offline & Pencarian 6 Sumber** | Database lokal tertanam langsung membawa **500+ lagu rohani** (termasuk **428 lagu Depmus GBI Menorah** murni lirik tanpa chord), pencarian lintas **6 sumber resmi** secara paralel, penanda struktur lagu manual **`[Awal]` / `[Reff]` / `[Ending]`** (tersembunyi dari layar Live), **Alat Perapi Lirik**, serta ekspor/impor satuan maupun massal (`.json` & `.txt`). |
| **Alkitab TB 66 Kitab Full Offline** | Korpus lengkap **66 kitab Perjanjian Lama & Baru (31.112 ayat)**, pencarian singkatan cepat (`yoh 3 16`, `Mazmur 23:1-4`), filter rentang ayat, **5 tema Alkitab dapat diedit**, mode **Paskan ke Layar** & **Besar Konsisten**, **Riwayat Pencarian**, **Bookmark**, serta **10-Step Import Wizard** multi-format (`USFM`, `OSIS`, `Zefania`, `JSON`, `CSV`, `TXT`). |
| **Live Alert Kapital & Penyimpanan Terpusat** | Pengumuman lower-third proyektor berhuruf besar, tebal, kontras tinggi, dan otomatis **HURUF KAPITAL PENUH** tanpa mengganggu lirik berjalan. Seluruh berkas media, hasil AI, impor, backup, dan cache dikelola rapi di 5 folder terpusat (`C:\Users\Public\Documents\GENDEV WORSHIPME`). |

---

## Sumber Data Resmi & Atribusi

GENDEV WORSHIPME mengintegrasikan basis data lokal tertanam (*embedded offline*) serta pencarian daring resmi dari sumber-sumber berikut untuk mendukung pelayanan multimedia gereja:

| Kategori | Sumber Resmi | Tautan Resmi | Keterangan Integrasi |
| :--- | :--- | :--- | :--- |
| **Katalog Lagu Offline & Online (Utama)** | **Depmus GBI Menorah** | [`https://depmus.gbimenorah.org/index.php/lagu`](https://depmus.gbimenorah.org/index.php/lagu) | **428 lagu rohani** disematkan langsung secara offline dalam format murni lirik tanpa chord gitar, tetap dapat ditelusuri melalui sumber Depmus meskipun telah tersimpan di pustaka lokal. |
| **Lirik Kidung & Pujian Indonesia** | **Kidung.com** | [`https://www.kidung.com/`](https://www.kidung.com/) | Pencarian daring lirik kidung jemaat, himne gereja klasik, dan pujian berbahasa Indonesia. |
| **API Lirik Internasional** | **LRCLIB** | [`https://lrclib.net`](https://lrclib.net) | API publik terbuka untuk pencarian cepat lagu pujian berbahasa Inggris maupun multibahasa. |
| **Direktori Lagu Alkitab.app** | **Alkitab.app Songs** | [`https://alkitab.app/songs`](https://alkitab.app/songs) | Direktori lagu rohani dan nyanyian jemaat daring terintegrasi pada pencarian multi-sumber. |
| **Worship Resources Kontemporer** | **UnlimitedWorship** | [`https://unlimitedworship.org/worship-resources`](https://unlimitedworship.org/worship-resources) | Sumber lirik pujian dan penyembahan kontemporer untuk pelayanan ibadah modern. |
| **Pencarian Cerdas Web & AI** | **Google Gemini Search Grounding** | [`https://ai.google.dev/`](https://ai.google.dev/) | Pencarian lirik kontekstual dan penyusunan materi pelayanan berbasis **Google Gemini** (`@google/genai`). |
| **Korpus Alkitab TB 66 Kitab** | **Alkitab API (`alkitab-api` / `alkitab.mobi`)** | [`https://github.com/sonnylazuardi/alkitab-api`](https://github.com/sonnylazuardi/alkitab-api) | Korpus lengkap **66 kitab (31.112 ayat)** Alkitab Terjemahan Baru (TB) yang tertanam 100% offline. |

> [!NOTE]
> Hak cipta seluruh lirik lagu, komposisi musik, dan naskah terjemahan Alkitab tetap dimiliki oleh pencipta, penerbit, dan pengelola situs resmi masing-masing. Integrasi di dalam **GENDEV WORSHIPME** ditujukan semata-mata untuk kebutuhan pelayanan ibadah jemaat lokal non-komersial.

---

## Dokumentasi Antarmuka (16 Tangkapan Layar Asli)

Seluruh **16 tangkapan layar** berikut diambil secara langsung dari instans **GENDEV WORSHIPME** yang berjalan nyata (tanpa ilustrasi atau rekayasa mockup), disusun berurutan mengikuti alur operasional operator multimedia dari awal persiapan hingga akhir ibadah.

### 1. Konsol Utama Operator (`Playlist | Preview | Live Output`)
Ruang kendali 3-kolom terisolasi lengkap dengan **Banner Ayat Harian Acak**, tombol **Import Dok**, panel **Playlist**, jendela **Preview** dengan kontrol lompat cepat **`Awal` / `Reff` / `Ending`** + **`AI Cue`**, monitor **Live Output (Proyektor)** real-time 1920×1080, dok sumber daya (`Lagu (500)`, `Alkitab`, `Media & Tema`, `Stage HP (LAN)`), serta bilah transport bawah.

![Konsol Utama Operator GENDEV WORSHIPME](docs/screenshots/01-konsol-utama.jpg)

---

### 2. Mode Aman Ibadah (*Worship Safe Mode*) & Panel Gaya Teks
Saat **Mode Aman Ibadah** diaktifkan sebelum ibadah dimulai, seluruh perubahan font, tata letak, tema, dan gaya teks hanya diterapkan ke **Preview** (`Mode Aman: Preview Saja`) sehingga layar jemaat terlindungi dari salah tekan. Tersedia aksi terkontrol **Kirim Gaya ke Live**, **Buka Darurat 60d**, dan **Undo Live (`Alt+Z`)**.

![Mode Aman Ibadah Aktif GENDEV WORSHIPME](docs/screenshots/02-mode-aman-ibadah.jpg)

---

### 3. Alkitab Terjemahan Baru (TB) 66 Kitab Full Offline & Riwayat Pencarian
Pencarian instan referensi singkat (`Mazmur 23:1-4`, `yoh 3 16`), filter rentang ayat (**Ayat Awal – Ayat Akhir**), pilihan tema Alkitab langsung, tombol **Edit Tema**, **Paskan Layar**, `A-`/`A+`, **Bookmark Ayat**, serta daftar **Riwayat Pencarian** yang persisten dan dapat dihapus.

![Modul Alkitab TB 66 Kitab Full Offline](docs/screenshots/03-alkitab-offline.jpg)

---

### 4. Galeri 50 Tema Bawaan & Motion Lyric Studio
Katalog **50 tema bawaan offline** dengan pratinjau animasi teks langsung pada setiap kartu, filter kategori (*Semua*, *Motion Lyric*, *Gambar*, *Video*, *Kustom / Offline*), pencarian instan, serta aksi **Preview**, **Live**, **Terapkan Default**, **Edit**, **Duplikat**, **Impor Tema**, **Ekspor Semua**, dan **Buat Tema Sendiri**.

![Galeri 50 Tema Bawaan & Motion Lyric Studio](docs/screenshots/04-tema-motion-50.jpg)

---

### 5. Generator Tema Motion Offline (10 Gaya Arsitektur Modern Tanpa Glow)
Mesin komposisi tema 100% offline yang menawarkan **10 Gaya Arsitektur Motion Modern** (*Katedral Neo-Gotik*, *Gema Konser LED*, *Minimalis Studio*, *Skrip Awan Surgawi*, *Poster Hadirat Awan*, *Kuas Senja Swoosh*, *Arsitektur Swiss*, *Editorial Liturgi*, *Monolit Konser*, *Cetak Biru Pujian*), mampu membangkitkan 4 variasi tema sekaligus dalam satu klik dengan uji teks langsung.

![Generator Tema Motion Offline 10 Gaya Modern](docs/screenshots/05-generator-motion-offline.jpg)

---

### 6. Studio Konverter Dokumen Universal ke Slide (`PDF / PPTX / DOCX / Gambar`)
Mengubah materi khotbah, warta, maupun presentasi berformat **PDF**, **PowerPoint (`.pptx`, `.odp`)**, **Word (`.docx`, `.doc`, `.rtf`)**, **Teks/Markdown/HTML**, serta kumpulan gambar menjadi slide proyektor siap tayang secara offline dengan kontrol **Mode Konversi PDF** (*Slide HD Asli*, *Pintar*, *Teks Ber-Tema*) dan **Kepadatan Teks Dokumen** (*Ringkas*, *Standar*, *Lengkap*).

![Studio Import Dokumen Universal ke Slide Offline](docs/screenshots/06-konverter-dokumen-slide.jpg)

---

### 7. Pustaka 500+ Lagu Offline, Penanda Manual `A / R / E` & Ekspor/Impor
Indeks cepat FTS5 untuk **500+ lagu rohani offline** (termasuk 428 lagu Depmus tanpa chord), kotak centang **Pilih Semua** presisi, penandaan langsung **`A` (Awal)**, **`R` (Reff)**, **`E` (Ending)** per baris slide, **`AI Cue`**, serta tombol ekspor/impor satuan dan massal (`.json` & `.txt`).

![Pustaka 500 Lagu Offline dan Penanda A R E](docs/screenshots/07-editor-lagu-are.jpg)

---

### 8. Alat Lirik & Pembersih Umum
Perkakas pembersihan dan pemformatan lirik serbaguna: **Hapus Pengulangan** bait/chorus, hapus kunci gitar (chord) dan tag struktur, **Enter Perbaris** dengan pilihan lebar 38/48/64 karakter, **AI Rapikan**, **AI Bilingual (ID/EN)**, **Rapikan Semua**, **Undo**, serta opsi simpan langsung ke Preview, Lagu Terpilih, atau Lagu Baru.

![Alat Lirik dan Pembersih Umum](docs/screenshots/08-alat-perapi-lirik.jpg)

---

### 9. Chatbot AI Google Gemini (Login Akun Google Wajib & Streaming Cepat)
Asisten ibadah yang secara eksklusif ditenagai **Google Gemini** (tanpa penyedia non-Gemini/Ollama) dengan gerbang **autentikasi Akun Google wajib per pengguna**—menjaga privasi riwayat chat terpisah per akun, membuka browser bawaan laptop secara otomatis di aplikasi Desktop, dan dilengkapi panel **Preview Proyektor** langsung di sisi kanan.

![Chatbot AI Google Gemini Wajib Login Google](docs/screenshots/09-chatbot-ai-gemini.jpg)

---

### 10. Jadwal Ibadah & Editor Schedule (*Worship Planner*)
Manajemen susunan liturgi lengkap (*Countdown*, *Opening*, *Praise*, *Worship*, *Doa-Doa*, *Bible*, *Sermon*, *Offering*) dengan fitur **Buat Jadwal Ibadah**, **Simpan**, **Duplicate**, **Template**, **Hapus Jadwal** permanen di SQLite, serta tombol **Kirim ke Konsol Live**.

![Jadwal Ibadah dan Editor Schedule](docs/screenshots/10-playlist-jadwal.jpg)

---

### 11. Media Library (Gambar, Video, Audio & Konversi Dokumen)
Pustaka aset multimedia gereja terorganisasi dalam 9 kategori (*Worship Backgrounds*, *Images*, *Videos*, *Audio*, *Announcements*, *Presentations*, *Imported Media*, *Generated AI Media*), mendukung penandaan favorit, **Impor Media Lokal**, pintasan **Import PDF/PPT/Doc → Slide**, serta tombol **Pakai** (ke Preview) dan **Live** instan.

![Media Library GENDEV WORSHIPME](docs/screenshots/11-media-library.jpg)

---

### 12. Pengaturan Gaya Teks Alkitab (5 Tema Dapat Diedit & Konsistensi Huruf)
Editor visual khusus penayangan Alkitab dengan 5 tema bawaan (*Samudra Klasik*, *Katedral Emas*, *Mimbar Zamrud*, *Fajar Harapan*, *Cahaya Sanctuary*) yang bebas diedit atau dijadikan preset baru, dilengkapi uji konsistensi **Ayat Pendek (3:15)** vs **Ayat Panjang (3:16)** serta mode **Paskan ke Layar**, **Besar Konsisten**, dan **Standar Manual**.

![Pengaturan Gaya Teks Alkitab](docs/screenshots/12-gaya-teks-alkitab.jpg)

---

### 13. Pusat Pengaturan (10 Tab) & Penyimpanan PC (`Public Documents`)
Pusat konfigurasi terpadu mencakup 10 modul pengaturan (*Tema & Teks Default*, *Gaya Teks Alkitab*, *Layar Logo (G)*, *General & Tampilan*, *AI Gratis & Model*, *Monitor & Proyektor HDMI*, *Alkitab*, *Media & Storage*, *Remote & Shortcuts*, *Backup & Restore*) dengan pengelolaan 5 folder penyimpanan otomatis di **`C:\Users\Public\Documents\GENDEV WORSHIPME`**.

![Pengaturan Pusat Penyimpanan Public Documents](docs/screenshots/13-pengaturan-storage.jpg)

---

### 14. Stage Display Desktop / TV Panggung (`/?view=stage`)
Layar monitor panggung berlatar **OLED Hitam** kontras tinggi untuk Worship Leader, MC, dan tim musik: menampilkan lirik aktif berukuran besar, **Slide Berikutnya**, **Catatan Panggung / Operator**, daftar **Lirik Lengkap & Pemandu WL** di sisi kanan, **Daftar Playlist** di sisi kiri, serta **Hitung Mundur**, **Durasi Ibadah**, dan **Waktu Lokal**.

![Stage Display Desktop TV Panggung](docs/screenshots/14-stage-display-desktop.jpg)

---

### 15 & 16. Tampilan Mobile Android: Stage Display HP (`/?view=stage`) & LAN Remote Controller (`/?view=remote`)
Dirancang responsif khusus perangkat Android/ponsel di ruang ibadah: **Stage Display HP** menghadirkan huruf lirik ekstra besar dengan navigasi cepat (`Lirik Live`, `Lirik Penuh`, `Playlist`) dan tombol zoom `-`/`+` agar Worship Leader dan penyanyi yang belum hafal lirik dapat membaca dengan sangat nyaman; sementara **LAN Remote Controller** memungkinkan kendali slide via Wi-Fi lokal menggunakan kode pairing 6 digit terautentikasi.

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/15-stage-display-android.jpg" alt="Stage Display Mobile Android GENDEV WORSHIPME" width="320" /><br />
      <strong>15. Stage Display Mobile / Android (<code>/?view=stage</code>)</strong><br />
      <sub>Lirik kontras tinggi, pratinjau baris berikutnya, pesan operator, kontrol zoom &amp; tab Lirik Penuh untuk WL/penyanyi.</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/16-lan-remote-mobile.jpg" alt="LAN Remote Controller Mobile GENDEV WORSHIPME" width="320" /><br />
      <strong>16. LAN Remote Controller Mobile (<code>/?view=remote</code>)</strong><br />
      <sub>Kendali jarak jauh via Wi-Fi gereja dengan nama perangkat, kode pairing 6 digit &amp; token sesi SHA-256.</sub>
    </td>
  </tr>
</table>

---

## Dokumentasi Fungsional End-to-End

Penjelasan menyeluruh mengenai setiap subsistem dan alur kerja **GENDEV WORSHIPME** dari persiapan pra-ibadah hingga penutupan dan pencadangan data.

### 5.1 Konsol Presentasi Operator (`Playlist | Preview | Live Output`)
- **Arsitektur 3-Kolom Terisolasi**: Kolom **Playlist** mengelola urutan acara aktif, kolom **Preview** menjadi area persiapan aman untuk menguji slide/tema/edit lirik, dan kolom **Live Output (Proyektor)** memantau keluaran aktual ke jemaat secara real-time.
- **Tata Letak Modular (*Drag-and-Drop*)**: Header panel Playlist, Preview, Live Output, serta widget Info Tampilan dan Tips Cepat mendukung penataan ulang posisi panel sesuai preferensi operator.
- **Navigasi Cue Cepat (`Awal / Reff / Ending`) & `AI Cue`**: Memungkinkan operator melompat seketika ke bagian awal lagu, chorus/reff, atau penutup saat Worship Leader mengulang bagian lagu secara spontan—mengikuti penanda manual editor maupun analisis otomatis AI.
- **Kontrol Layar Proyektor Seketika**:
  - **Logo Gereja (`G`)**: Menampilkan layar identitas/sapaan gereja dengan gambar dan teks yang dapat dikustomisasi melalui **Set Logo**.
  - **Black Screen (`B`)**: Menggelapkan proyektor seketika saat saat teduh, doa syafaat, atau transisi khotbah.
  - **Clear Screen (`C`)**: Menghapus teks lirik/ayat sambil tetap mempertahankan latar gambar, video loop, atau animasi motion.
  - **Live Alert**: Menayangkan pengumuman mendesak (parkir, Sekolah Minggu, informasi jemaat) pada bilah bawah proyektor dengan huruf besar, tebal, kontras tinggi, dan otomatis **HURUF KAPITAL PENUH**.
  - **Live Lock (`L`)**: Mengunci penuh output proyektor (tombol Go Live, navigasi panah Live, pintasan keyboard Live, dan Remote HP) agar tayangan tidak berubah saat operator menyiapkan materi berikutnya.
- **Banner Ayat Harian Acak**: Menampilkan kutipan ayat firman pilihan di bagian atas konsol yang berganti secara acak setiap hari baru dan dapat diringkas (*Ringkas*) untuk memaksimalkan ruang kerja.

### 5.2 Mode Aman Ibadah (*Worship Safe Mode*), *Emergency Override* & *Live Undo*
- **Pencegahan Kesalahan Operasional Saat Live**: Ketika diaktifkan sebelum ibadah dimulai (via tombol **Mode Aman** di bilah kontrol atas atau **Aman** di bilah bawah), segala perubahan pengaturan global, gaya teks, ukuran huruf, pilihan tema, latar belakang, maupun gaya Alkitab **otomatis diisolasi hanya ke Preview**—tidak pernah memengaruhi layar Live yang sedang ditatap jemaat.
- **Kirim Gaya ke Live (Terkendali)**: Apabila operator telah selesai memoles tampilan di Preview dan siap menerapkannya ke jemaat, cukup tekan tombol **Kirim Gaya ke Live** untuk menyinkronkan tipografi, tema, atau latar belakang ke tayangan aktif secara mulus tanpa mengganti lagu atau memindahkan posisi slide yang sedang dinyanyikan.
- **Buka Darurat 60 Detik (*Emergency Override*)**: Memberikan jendela izin sementara berdurasi 60 detik ketika terjadi kebutuhan perbaikan teknis mendesak di tengah ibadah, lalu secara otomatis mengunci kembali Mode Aman setelah waktu habis (atau dapat dikunci segera dengan sekali klik).
- **Undo Live (`Alt+Z`)**: Menyimpan hingga **10 snapshot riwayat perubahan Live** terakhir agar kesalahan tayangan apa pun dapat dikembalikan dalam hitungan milidetik.

### 5.3 Mesin Tipografi Dinamis, 50 Tema Bawaan & Generator Motion Offline
- **5 Mode Penampilan Teks Lagu**: `1 Baris Besar`, `2 Baris (Double Line)`, `2 Kata/Baris Progresif`, `Progresif 2-Baris`, dan `Paragraf`, didukung kebijakan pemotongan teks panjang adaptif.
- **50 Tema Bawaan Offline**: Tertanam langsung di aplikasi dengan keseimbangan kontras tinggi untuk layar proyektor maupun LED videotron ruang ibadah, mencakup tema sinematik, editorial, arsitektural, klasik, hingga seri bebas glow.
- **Spesifikasi Mesin Visual**:
  - **31 Pilihan Font Ibadah**: Mencakup tipografi modern, display, hingga serif khidmat (*Plus Jakarta Sans*, *Montserrat*, *Bricolage Grotesque*, *Syne*, *Space Grotesk*, *Big Shoulders Display*, *Archivo Black*, *Fraunces*, *Cinzel*, *Playfair Display*, *Anton*, *Dancing Script*, dll.).
  - **41 Preset Latar Motion**, **12 Tata Letak Motion Lyric**, **26 Animasi Masuk Teks** (*Clip Reveal Up*, *Center Open*, *Skew Snap*, *Staircase Cascade*, *Flip Horizon*, *Swing Door*, *Squeeze Lock*, *Drift Down*, *Diagonal Glide*, *Scale Anchor Left*, *Broadcast Push*, *Accordion Unfold*, dll.), serta **28 Efek Tipografi** (termasuk varian kontras tajam tanpa pendaran glow).
- **Generator Tema Motion Offline (10 Gaya Arsitektur Modern)**: Bekerja 100% tanpa internet untuk membangkitkan 4 variasi tema sekaligus dari 10 aliran desain modern (*Katedral Neo-Gotik*, *Gema Konser LED*, *Minimalis Studio*, *Skrip Awan Surgawi*, *Poster Hadirat Awan*, *Kuas Senja Swoosh*, *Arsitektur Swiss*, *Editorial Liturgi*, *Monolit Konser*, *Cetak Biru Pujian*), lengkap dengan pemilihan mood warna otomatis dari lirik, uji ketik teks preview, simpan ke galeri, atau terapkan langsung sebagai **Default Semua Lagu**.
- **Portabilitas & Isolasi Aset**: Setiap tema dapat diedit penuh (`ThemeEditorModal`), diduplikasi, diekspor satuan maupun massal (`.json`), diimpor kembali, dan memiliki isolasi unggahan video/gambar latar per tema.

### 5.4 Studio Konverter Dokumen Universal ke Slide
- **Dukungan Multi-Format Lengkap (100% Offline)**:
  - **Presentasi**: `.pdf`, `.pptx` (PowerPoint), `.odp` (LibreOffice Impress)
  - **Dokumen Naskah**: `.docx`, `.doc` (Microsoft Word), `.rtf`, `.odt` (LibreOffice Writer)
  - **Teks & Web**: `.txt`, `.md` / `.markdown`, `.html` / `.htm`, `.csv`
  - **Kumpulan Gambar Slide**: `.png`, `.jpg`, `.jpeg`, `.webp`, `.bmp` (otomatis diurutkan secara natural `1, 2, 3...`)
- **3 Mode Konversi PDF Cerdas**:
  - **Slide HD Asli**: Merender setiap halaman PDF sebagai visual 100% utuh untuk mempertahankan grafik, tabel, dan tata letak asli pembicara.
  - **Pintar (Otomatis)**: Mendeteksi komposisi tiap halaman dan menyesuaikan antara visual penuh atau teks terstruktur.
  - **Teks Ber-Tema**: Mengekstrak teks dokumen dan membungkusnya dengan 50 tema ibadah GENDEV WORSHIPME.
- **Kontrol Kepadatan Teks & Deteksi Ayat**: Memilih kepadatan slide (*Ringkas 3 baris*, *Standar 5 baris khotbah*, *Lengkap 8 baris*), mendeteksi referensi ayat Alkitab secara otomatis di dalam dokumen khotbah, menyaring halaman yang ingin disertakan, serta menyimpan aset slide secara persisten untuk penayangan offline.

### 5.5 Modul Alkitab Terjemahan Baru (TB) 66 Kitab Full Offline & 10-Step Importer
- **Basis Data 66 Kitab (31.112 Ayat)**: Tersedia 100% offline sejak pertama dijalankan tanpa memerlukan akses internet.
- **Pencarian Cerdas & Riwayat Persisten**: Mengenali referensi singkat bahasa Indonesia maupun Inggris (`yoh 3 16`, `maz 23 1-4`, `kej 1:1-5`), pencarian kata kunci lintas kitab, filter dua kolom **Ayat Awal – Ayat Akhir**, **Bookmark Ayat**, serta **Riwayat Pencarian** persisten yang dapat diklik ulang atau dihapus.
- **5 Tema Alkitab Dapat Diedit & Konsistensi Tipografi**: Seluruh tema bawaan Alkitab bebas dimodifikasi atau disimpan sebagai preset baru. Mesin tata letak otomatis menghitung dimensi aman 16:9 dengan mode **Paskan ke Layar**, **Besar Konsisten**, dan **Standar Manual**, serta pengunci konsistensi ukuran font antara ayat pendek dan ayat panjang.
- **Multi-Versi & 10-Step Import Wizard**: Memungkinkan penambahan terjemahan Alkitab tambahan (mis. BIS, FAYH, NIV, ESV, KJV, bahasa daerah) melalui wizard impor 10 langkah untuk format **USFM**, **OSIS XML**, **Zefania XML**, **JSON**, **CSV**, dan **TXT** tanpa menimpa korpus TB bawaan.

### 5.6 Pustaka 500+ Lagu Offline, Penanda Manual `A/R/E`, Alat Perapi Lirik & Pencarian 6 Sumber
- **500+ Lagu Rohani Tertanam Offline**: Menggabungkan koleksi inti ibadah dan **428 lagu Depmus GBI Menorah** yang telah dibersihkan menjadi murni lirik tanpa chord gitar, diindeks penuh dengan **SQLite FTS5** (mencari judul, artis, maupun potongan bait lirik dalam milidetik).
- **Penghapusan Permanen & Seleksi Akurat**: Kotak centang **Pilih Semua** mengikuti daftar terfilter secara akurat, mendukung multi-hapus permanen yang tetap terjaga meski aplikasi di-upgrade atau di-seed ulang.
- **Penanda Struktur Manual (`A / R / E`)**: Operator dapat menandai slide **Awal (`A`)**, **Reff (`R`)**, dan **Ending (`E`)** secara langsung dari editor lagu; seluruh penanda dipakai untuk lompat cepat di Preview dan **otomatis disembunyikan dari layar Live jemaat**.
- **Alat Lirik & Pembersih Umum**: Membersihkan duplikasi baris/chorus dan chord gitar secara otomatis, memformat **Enter Perbaris** (38/48/64 karakter per baris dengan opsi jaga jeda bait), merapikan bait menggunakan AI, menerjemahkan lirik bilingual ID/EN, lengkap dengan **Undo**.
- **Pencarian Lirik 6 Sumber Resmi & Portabilitas File**: Menelusuri lirik secara paralel dari Depmus, Kidung.com, LRCLIB, Alkitab.app, UnlimitedWorship, dan Google AI Search Grounding. Mendukung **Ekspor 1 Lagu**, **Ekspor Semua/Terpilih**, dan **Impor Lagu** dalam format `.json`, `.txt`, `.usr`, dan `.cho`.

### 5.7 Chatbot AI Google Gemini (Login Google Wajib, Browser Bawaan Desktop & Streaming SSE)
- **Autentikasi Akun Google Wajib per Pengguna**: Setiap operator/pengguna wajib masuk menggunakan akun Google masing-masing melalui Firebase Auth (`select_account`) tanpa jalur bypass lokal. Riwayat sesi percakapan tersimpan terpisah per akun Google, dan backend memverifikasi token identitas Google (`Authorization: Bearer`) pada setiap permintaan AI.
- **Alur Browser Bawaan Laptop (Desktop Tauri v2)**: Pada aplikasi desktop Windows, menekan **Masuk dengan Google** secara otomatis membuka browser default laptop (Chrome/Edge/Firefox) melalui loopback lokal RFC 8252 (`http://localhost:<port>/google-login`), menyimpan kredensial sesi secara aman di **OS Keyring**, dan mengembalikan fokus jendela otomatis ke GENDEV WORSHIPME.
- **Eksklusif Google Gemini (*Zero Non-Gemini / Zero Ollama*)**: Seluruh penyedia model eksternal non-Gemini (termasuk Ollama, Pollinations, Gemma, Stable Diffusion, ComfyUI, dan endpoint pihak ketiga) telah dihapus demi stabilitas, kecepatan, dan konsistensi keluaran.
- **Streaming SSE Real-Time & Koneksi Cepat**: Menggunakan endpoint `POST /api/ai/chat/stream` berbasis `@google/genai` dengan koneksi klien server persisten (*warm singleton*), tombol **Hentikan** (*AbortController*), indikator waktu respons (`ms`/`dtk`), serta pemilih cepat mode **Cepat (`gemini-3.5-flash-lite`, Minimal Thinking)** dan **Cerdas (`gemini-4-hydrogen`, Low Thinking)**.
- **Aksi Pelayanan Terpadu**: Mendukung pencarian lirik 6 sumber, pencarian ayat Alkitab, penyusunan kerangka slide khotbah & liturgi, pembuatan warta/alert, pembuatan latar visual 16:9, dikte suara, serta kontrol **Preview Proyektor & Go Live** langsung dari panel kanan.

### 5.8 Perencana Jadwal Ibadah (*Worship Planner*), Media Library & Sinkronisasi Video/YouTube
- **Worship Planner (`Playlist`)**: Merancang susunan acara lengkap dari *Countdown* hingga *Offering*, menyimpan template liturgi berulang, menduplikasi jadwal antar minggu, menghapus jadwal secara permanen di SQLite, dan mengirim seluruh susunan langsung ke antrean Konsol Live.
- **Media Library**: Mengelola latar visual 16:9, video loop (`MP4`, `WebM`, `MOV`), audio pengiring (`MP3`, `WAV`, `FLAC`), pengumuman, presentasi, dan hasil generasi AI dalam 9 kategori, lengkap dengan tombol **Pakai** (Preview) dan **Live**.
- **Sinkronisasi Video Lokal & YouTube + Audio Fade Out**: Pemutaran video lokal dan pencarian karaoke/video YouTube tersinkronisasi antara kolom Preview dan layar Live proyektor, dibersihkan otomatis setelah dipakai, dan dilengkapi kontrol **Audio Fade Out** halus agar transisi musik berjalan elegan.

### 5.9 Stage Display Multi-Perangkat (TV Panggung & Android), Output Proyektor HDMI & LAN Remote Controller
- **Output Proyektor HDMI (`/?view=projector`)**: Jendela layar penuh 16:9 bersih (1920×1080 hingga 4K) tanpa elemen UI operator, mendukung pemetaan layar sekunder HDMI secara otomatis.
- **Stage Display Responsif (`/?view=stage`)**:
  - **Mode TV Panggung / Desktop**: Panel 3-area berlatar OLED Hitam (Daftar Playlist, Lirik Live + Slide Berikutnya + Catatan Operator, serta Lirik Lengkap Pemandu WL) dilengkapi jam lokal, hitung mundur, dan durasi ibadah.
  - **Mode Ponsel Android**: Tata letak vertikal dengan tipografi ekstra besar ber kontras maksimal, pratinjau bait berikutnya, spanduk pesan operator, tombol zoom `-`/`+`, dan navigasi bawah (`Lirik Live`, `Lirik Penuh`, `Playlist`) agar WL dan penyanyi yang belum hafal lirik dapat bernyanyi dengan tenang tanpa menyipitkan mata.
- **LAN Remote Controller (`/?view=remote`)**: Akses langsung dari browser HP melalui Wi-Fi lokal gereja (tanpa install aplikasi tambahan) menggunakan QR Code dan kode pairing 6 digit berkeamanan token hash **SHA-256**. Menghormati status **Live Lock (`L`)** secara penuh.

### 5.10 Pusat Pengaturan (10 Modul Konfigurasi), Storage `Public Documents`, Backup/Restore & Crash Recovery
- **10 Tab Konfigurasi Terpusat**: *Tema & Teks Default*, *Gaya Teks Alkitab*, *Layar Logo (G)*, *General & Tampilan*, *AI Gratis & Model*, *Monitor & Proyektor HDMI*, *Alkitab*, *Media & Storage*, *Remote & Shortcuts*, serta *Backup & Restore*.
- **Pusat Penyimpanan PC (`Public Documents`)**: Mengatur 5 direktori otomatis di `C:\Users\Public\Documents\GENDEV WORSHIPME` (*Media Library*, *Impor Lagu & Alkitab*, *Hasil AI Studio*, *Backup & Snapshot*, *Cache & Thumbnail*) agar file mudah dikelola langsung lewat Windows Explorer dan disinkronkan ke aplikasi.
- **Backup, Restore & Crash Recovery**: Ekspor dan pemulihan penuh database lagu, metadata, bookmark Alkitab, tema kustom, dan jadwal ibadah ke berkas snapshot JSON, ditambah *Auto-Save* berkala untuk pemulihan instan apabila daya listrik atau sistem terganggu.

---

## Pintasan Keyboard & Alamat Multi-Layar

| Pintasan / Endpoint URL | Fungsi Utama | Perilaku & Pengamanan |
| :--- | :--- | :--- |
| **`F5`** / **`Enter`** | **Go Live** — Tayangkan materi dari Preview ke Proyektor | Terkunci otomatis apabila **Live Lock (`L`)** aktif. |
| **`→` (`ArrowRight`)** | Pindah ke **Slide Live Berikutnya** | Sinkron real-time ke Proyektor, Stage Display & Remote HP. |
| **`←` (`ArrowLeft`)** | Kembali ke **Slide Live Sebelumnya** | Sinkron real-time ke Proyektor, Stage Display & Remote HP. |
| **`B`** | Toggle **Black Screen** | Menggelapkan layar proyektor seketika saat doa atau transisi. |
| **`C`** | Toggle **Clear Screen** | Menyembunyikan teks saja sambil mempertahankan latar visual. |
| **`G`** | Toggle **Layar Logo Gereja** | Menampilkan visual & teks sapaan identitas gereja. |
| **`L`** | Toggle **Live Lock** | Mengunci total keluaran Live dari tombol lokal maupun Remote HP. |
| **`Alt + Z`** | **Undo Live Proyektor** | Mengembalikan status Live ke snapshot sebelumnya (hingga 10 tingkat). |
| `http://localhost:3000/` | **Operator Console Utama** | Antarmuka kendali utama operator multimedia. |
| `http://localhost:3000/?view=projector` | **Projector HDMI Output** | Keluaran layar penuh 16:9 bersih untuk jemaat. |
| `http://localhost:3000/?view=stage` | **Stage Display (TV & Android)** | Monitor panggung khusus WL, penyanyi, MC & pemusik. |
| `http://localhost:3000/?view=remote` | **Mobile LAN Remote Controller** | Kendali jarak jauh via Wi-Fi lokal dengan QR Code + PIN 6 digit. |

---

## Rekomendasi Pengembangan Lanjutan (Ide Tambahan)

Sebagai peta jalan pengembangan (*product roadmap*) jangka menengah hingga panjang untuk membawa **GENDEV WORSHIPME** ke tingkat ekosistem produksi siaran gereja modern:

1. **Output Lower-Third Transparan (`/?view=stream-overlay`) untuk OBS Studio & Live Streaming YouTube**
   - Menyediakan kanal keluaran terpisah berlatar transparan (*alpha channel* / *chroma key*) dengan tata letak lower-third khusus siaran langsung (2 baris ringkas di bagian bawah layar kamera), tersinkronisasi otomatis dengan slide Live proyektor tanpa mengganggu format layar penuh di ruang ibadah.
2. **Paket Ibadah Portabel 1-Berkas (`.gwpack`)**
   - Mengemas seluruh kebutuhan ibadah satu hari Minggu (urutan Playlist, lirik lagu terkait, ayat Alkitab, tema motion, slide hasil konversi PDF/PPTX, hingga aset video/gambar latar) ke dalam satu arsip `.gwpack` terkompresi agar tim multimedia dapat menyiapkan ibadah dari rumah lalu membukanya dalam 1 klik di komputer gereja tanpa kehilangan link media.
3. **Mode Proyektor Bilingual Simultan (Dua Bahasa pada Satu Kanvas)**
   - Memungkinkan penayangan terjemahan ganda secara serentak (misalnya Bahasa Indonesia di baris utama dan Bahasa Inggris/Mandarin/Batak/Jawa di sub-baris dengan warna aksen berbeda) untuk ibadah gereja multibahasa maupun KKR internasional, baik untuk lirik lagu maupun ayat Alkitab.
4. **Sinkronisasi Multi-Operator & Jadwal Tim Pelayanan Berbasis Cloud Opsional**
   - Memungkinkan Worship Leader, pembicara khotbah, dan operator LCD berkolaborasi menyusun urutan lagu serta mengunggah slide khotbah sebelum hari Minggu dengan sinkronisasi selektif saat online, sementara ruang ibadah tetap beroperasi 100% offline.
5. **Pemicu Otomatis Pencahayaan & Mixer (*MIDI / OSC / DMX Cue Trigger*)**
   - Menambahkan opsi sinyal cue MIDI/OSC pada tiap item jadwal (misalnya saat masuk sesi *Worship*, otomatis memicu preset pencahayaan panggung temaram atau mengganti adegan kamera di OBS/vMix).
6. **Asisten Deteksi Pergantian Lirik Otomatis (*Audio-Assisted Lyric Follow*)**
   - Memanfaatkan pemrosesan mikrofon ruang panggung berlatensi rendah untuk menyorot otomatis baris lagu yang sedang dinyanyikan sebagai rekomendasi perpindahan slide bagi operator baru (tetap dengan konfirmasi manual atau mode semi-otomatis demi keamanan Live).
7. **Pelaporan Penggunaan Lagu & Arsip Liturgi Tahunan**
   - Mencatat otomatis statistik lagu yang dinyanyikan per tanggal ibadah untuk mempermudah evaluasi repertoar tim musik gereja dan pelaporan lisensi lagu (seperti CCLI) dalam format CSV/PDF.

---

## Unduh Aplikasi Desktop Windows

> [!TIP]
> Kunjungi situs dokumentasi interaktif & pusat unduhan resmi di **[GitHub Pages GENDEV WORSHIPME](https://gendevgen.github.io/Remix-Gendev-Worshipme/)**.

| Paket Unduhan | Format | Keterangan | Tautan Unduhan |
| :--- | :--- | :--- | :--- |
| **GENDEV WORSHIPME Installer (x64)** | `.exe` (NSIS Setup) | Installer Windows 10/11 64-bit *(Direkomendasikan)* | [Unduh Installer (.exe)](https://github.com/gendevgen/Remix-Gendev-Worshipme/releases/latest/download/GENDEV-WORSHIPME_1.0.0_x64-release-setup.exe) |
| **GENDEV WORSHIPME Portable Release** | `.exe` (Standalone) | Berjalan langsung tanpa proses instalasi penuh | [Unduh Portable (.exe)](https://github.com/gendevgen/Remix-Gendev-Worshipme/releases/latest/download/gendev-worshipme-release.exe) |
| **GENDEV WORSHIPME Debug Build** | `.exe` (DevTools) | Versi diagnostik dengan panel inspeksi teknis | [Unduh Debug (.exe)](https://github.com/gendevgen/Remix-Gendev-Worshipme/releases/latest/download/gendev-worshipme-debug.exe) |
| **Rilis Windows Preview** | Halaman Rilis | Daftar seluruh artefak build Windows terbaru | [Buka Windows Preview](https://github.com/gendevgen/Remix-Gendev-Worshipme/releases/tag/windows-preview) |
| **Semua Rilis & Kode Sumber** | `.zip` / `.tar.gz` | Arsip lengkap seluruh versi rilis di GitHub | [Buka GitHub Releases](https://github.com/gendevgen/Remix-Gendev-Worshipme/releases) |

---

## Menjalankan Secara Lokal

### Prasyarat Lingkungan
- **Node.js 22+** (wajib untuk dukungan modul bawaan `node:sqlite`)
- *(Opsional — khusus kompilasi Desktop `.exe`)* **Rust stable (MSVC)** + **Microsoft Edge WebView2** + **MSVC Build Tools**

### Instalasi & Menjalankan Server Lokal
```bash
git clone https://github.com/gendevgen/Remix-Gendev-Worshipme.git
cd Remix-Gendev-Worshipme
npm install
cp .env.example .env
```

*(Opsional untuk mengaktifkan Chatbot AI Google Gemini secara lokal)*: isi variabel **`WORSHIPME_GEMINI_KEY`** pada berkas `.env` dengan kunci API Google Gemini Anda, lalu jalankan:

```bash
npm run dev
```

Akses aplikasi melalui browser di **`http://localhost:3000`**.

### Verifikasi Kode, Pengujian & Build Produksi
```bash
npm run lint     # Pemeriksaan tipe statis TypeScript (tsc --noEmit)
npm test         # Menjalankan seluruh suite pengujian unit & integrasi (Vitest)
npm run build    # Kompilasi bundle produksi Vite
```

Panduan kompilasi installer Windows `.exe` berbasis Tauri 2 tersedia secara terperinci di [`docs/BUILD_WINDOWS.md`](docs/BUILD_WINDOWS.md).

---

## Arsitektur Kode Sumber

```text
├── src/                    # Frontend React 19 + TypeScript + Tailwind CSS v4
│   ├── components/         # SlideCanvas HD, ThemeEditorModal, DocumentSlideImportModal,
│   │                       # OfflineMotionThemeModal, LyricsToolsModal, GeminiModelsPanel
│   ├── layouts/            # OperatorLayout (navigasi studio, Mode Aman Ibadah, Live Undo, transport)
│   ├── pages/              # EasyWorshipConsole, AiStudioPage, MediaLibraryPage, WorshipPlannerPage,
│   │                       # SettingsPage, ProjectorOutputView, StageDisplayView, RemoteMobileView
│   ├── services/           # API client (SSE streaming), desktopLocalBackend, googleAuth, platform
│   ├── stores/             # State konsol terisolasi, Safe Live Guard, Live Lock & Auto-Save
│   └── utils/              # dynamicLyrics, bibleEngine, worshipThemes (50 tema), safeLiveGuard,
│                           # offlineMotionGenerator (10 gaya), documentSlideConverter, lyricsTools
├── server/                 # Backend Express + WebSocket + SQLite FTS5 + Gemini SSE proxy + Storage API
├── src-tauri/              # Desktop Windows Tauri 2 (Rust, RFC 8252 Google Browser Login, OS Keyring, SQLite)
├── docs/                   # GitHub Pages (index.html), favicon, 16 screenshot asli, arsitektur & panduan build
├── tests/                  # Suite pengujian otomatis Vitest (15 file uji, 95+ kasus uji)
└── .github/workflows/      # Pipeline CI/CD build Windows EXE & publikasi GitHub Pages
```

---

## Lisensi

Proyek ini didistribusikan di bawah lisensi **MIT**. Informasi selengkapnya dapat dibaca pada berkas [`LICENSE`](LICENSE).
