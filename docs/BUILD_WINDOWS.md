# Panduan Build Desktop Windows 10/11 64-bit (Tauri 2)

## 1. Kebutuhan Lingkungan Windows
Untuk mengompilasi aplikasi menjadi installer Windows (`.exe` NSIS dan `.msi`) atau executable portabel:
1. **Windows 10 / 11 (64-bit)**
2. **Node.js 22 LTS** (`winget install OpenJS.NodeJS.LTS`)
3. **Rust Toolchain (`x86_64-pc-windows-msvc`)** melalui [rustup.rs](https://rustup.rs)
4. **Microsoft C++ Build Tools (MSVC)** — komponen *Desktop development with C++*
5. **Microsoft Edge WebView2 Runtime** (sudah terpasang bawaan di Windows 11; tersedia sebagai bootstrapper otomatis di installer NSIS untuk Windows 10)

---

## 2. Langkah Build Lokal di Windows
```powershell
# 1. Pasang dependensi frontend & backend
npm ci

# 2. Verifikasi TypeScript & tes otomatis
npm run lint
npm test

# 3. Jalankan mode pengembangan desktop Tauri
npx tauri dev

# 4. Build Installer Windows 64-bit (NSIS .exe & MSI)
npx tauri build --target x86_64-pc-windows-msvc
```

Hasil build akan tersimpan di:
- `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/GENDEV WORSHIPME_1.0.0_x64-setup.exe`
- `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/msi/GENDEV WORSHIPME_1.0.0_x64_en-US.msi`
- `src-tauri/target/x86_64-pc-windows-msvc/release/gendev-worshipme.exe` (Executable mandiri)

---

## 3. Build Otomatis via GitHub Actions
Repositori ini menyertakan pipeline CI/CD di `.github/workflows/release-windows.yml` yang otomatis:
1. Menjalankan `npm run lint`, `npm test`, dan `npm run build` di runner Linux.
2. Menjalankan `tauri-apps/tauri-action` di runner `windows-latest` untuk menghasilkan installer NSIS `.exe` dan `.msi`.
3. Membuat draft GitHub Release setiap kali tag versi (`v*`, misalnya `v1.0.0`) di-push.

---

## 4. Konfigurasi Codec Video & Model Suara Offline di Komputer Gereja
- **Codec Media**: WebView2 di Windows 10/11 mendukung MP4 (H.264 + AAC) dan WebM (VP9/AV1) secara native. Untuk video H.265/HEVC atau MKV/MOV tertentu, pasang ekstensi *HEVC Video Extensions* di Windows atau konversi ke MP4 H.264 sebelum ibadah.
- **Model Pencarian Suara Offline**: Buka menu **Bible & Voice Search -> Pengelola Model Offline** untuk mengunduh/mengaktifkan manifest model **Vosk Bahasa Indonesia** atau **Whisper.cpp** ke direktori lokal aplikasi tanpa bergantung internet saat ibadah berlangsung.
- **Multi-Monitor Proyektor**: Hubungkan proyektor/LED wall melalui HDMI dengan mode Windows **Extend these displays** (`Win + P` -> Extend), lalu pilih monitor tujuan di **Pengaturan -> Layar & Proyektor**.
