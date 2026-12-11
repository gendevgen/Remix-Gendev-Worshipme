import React from 'react';
import { BookCheck, Cpu, Keyboard, Shield, WifiOff } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';

export function HelpAboutPage() {
  return (
    <div className="space-y-5">
      <div className="gw-glass-panel rounded-2xl px-5 py-4">
        <h1 className="font-display text-2xl font-bold text-white">
          Bantuan, Dokumentasi &amp; Tentang GENDEV WORSHIPME
        </h1>
        <p className="text-xs text-violet-200/75 mt-0.5">
          Desktop Worship Presentation &amp; AI Multimedia Suite — Versi 1.0.0 · Tauri 2 + React + TypeScript + Rust + SQLite
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Keyboard className="h-4 w-4 text-violet-300" /> Pintasan Keyboard Operator
            </CardTitle>
            <CardDescription>Kontrol cepat saat ibadah berlangsung tanpa menyentuh mouse</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-violet-100">
            <div className="flex justify-between py-1.5 border-b border-violet-400/15">
              <span>Slide Live Berikutnya</span>
              <kbd className="font-mono px-2.5 py-0.5 rounded-full bg-[#0D0822] border border-violet-400/30 text-violet-200">ArrowRight (→)</kbd>
            </div>
            <div className="flex justify-between py-1.5 border-b border-violet-400/15">
              <span>Slide Live Sebelumnya</span>
              <kbd className="font-mono px-2.5 py-0.5 rounded-full bg-[#0D0822] border border-violet-400/30 text-violet-200">ArrowLeft (←)</kbd>
            </div>
            <div className="flex justify-between py-1.5 border-b border-violet-400/15">
              <span>Toggle Black Screen (Layar Hitam)</span>
              <kbd className="font-mono px-2.5 py-0.5 rounded-full bg-[#0D0822] border border-violet-400/30 text-violet-200">B</kbd>
            </div>
            <div className="flex justify-between py-1.5 border-b border-violet-400/15">
              <span>Toggle Clear Screen (Sembunyikan Teks)</span>
              <kbd className="font-mono px-2.5 py-0.5 rounded-full bg-[#0D0822] border border-violet-400/30 text-violet-200">C</kbd>
            </div>
            <div className="flex justify-between py-1.5">
              <span>Toggle Live Lock (Kunci Proyektor)</span>
              <kbd className="font-mono px-2.5 py-0.5 rounded-full bg-[#0D0822] border border-violet-400/30 text-violet-200">L</kbd>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <WifiOff className="h-4 w-4 text-violet-300" /> Prinsip Offline-First
            </CardTitle>
            <CardDescription>Internet boleh mati, ibadah harus tetap berjalan</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-violet-100/85 leading-relaxed">
            <p>
              Seluruh Presentation Engine, Triple-View (Editor / Preview / Live), Lyrics Library (FTS5), Bible Reader &amp; Search 66 Kitab, Media Library, Media Player (Fade Out Audio), Worship Planner, Stage Display, dan LAN Remote Controller bekerja 100% tanpa internet.
            </p>
            <p>
              Database Alkitab TB dan lagu pujian berjalan langsung secara lokal agar laptop berspesifikasi ringan (Intel Celeron N4020, RAM 4 GB) tetap responsif selama ibadah berlangsung.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Cpu className="h-4 w-4 text-fuchsia-300" /> Kompatibilitas Codec &amp; Windows Build
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-violet-100/85 leading-relaxed">
            <p>
              Target Platform: Windows 10 &amp; Windows 11 64-bit melalui Tauri 2 Bundler (NSIS Setup EXE &amp; MSI + Portable).
            </p>
            <p>
              Format media yang didukung langsung: MP4 (H.264/AAC), WebM (VP9/Opus), MOV, MP3, WAV, FLAC. Untuk MKV/HEVC, pastikan WebView2 HEVC Video Extensions terpasang atau konversi ke MP4 H.264.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Shield className="h-4 w-4 text-emerald-400" /> Keamanan &amp; Lisensi Alkitab
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-violet-100/85 leading-relaxed">
            <p>
              Kredensial AI cloud dikelola di sisi server / OS Keyring (tidak pernah disimpan di repository atau browser). Remote Controller memakai kode pairing 6 digit acak dan token sesi ter-hash SHA-256.
            </p>
            <p className="flex items-center gap-1.5 text-violet-200">
              <BookCheck className="h-4 w-4 shrink-0 text-violet-300" />
              Alkitab Terjemahan Baru (TB) lengkap dapat diimpor secara sah lewat menu Alkitab &rarr; Bible Import Wizard (USFM / OSIS / Zefania / JSON / CSV / TXT).
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
