# Panduan Kontribusi GENDEV WORSHIPME

Terima kasih telah tertarik berkontribusi pada **GENDEV WORSHIPME**! Aplikasi ini dibangun untuk melayani tim multimedia gereja dengan keandalan offline-first dan pengalaman operator yang cepat.

## Alur Kontribusi
1. Fork repositori ini dan buat branch fitur/perbaikan baru (`git checkout -b feat/nama-fitur`).
2. Pastikan standar berikut tetap terjaga:
   - **Offline-First**: Fitur ibadah inti tidak boleh bergantung pada internet.
   - **Isolasi Triple-View**: Perubahan di Editor/Preview tidak boleh memengaruhi Live Output tanpa aksi eksplisit `TAKE / LIVE`.
   - **Keamanan**: Tidak ada API key di sisi klien; seluruh query SQLite wajib terparameterisasi; endpoint remote LAN wajib memeriksa token Bearer.
3. Jalankan seluruh pemeriksaan sebelum membuat Pull Request:
   ```bash
   npm run lint
   npm test
   npm run build
   ```
4. Buat Pull Request dengan deskripsi jelas tentang perubahan dan cara mengujinya.
