import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Image as ImageIcon, Save, Trash2, Type, Upload, X } from 'lucide-react';
import type { LogoScreenConfig, TypographyConfig } from '@/src/types';
import { SlideCanvas } from '@/src/components/SlideCanvas';
import { DEFAULT_LOGO_CONFIG } from '@/src/utils/worshipThemes';
import { savePersistentMediaFromFile } from '@/src/utils/persistentMediaDb';

interface LogoConfigModalProps {
  open: boolean;
  logoConfig: LogoScreenConfig;
  typography: TypographyConfig;
  onClose: () => void;
  onSave: (next: LogoScreenConfig) => Promise<void> | void;
}

export function LogoConfigModal({
  open,
  logoConfig,
  typography,
  onClose,
  onSave,
}: LogoConfigModalProps) {
  const [draft, setDraft] = useState<LogoScreenConfig>({
    ...DEFAULT_LOGO_CONFIG,
    ...logoConfig,
  });
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingBg, setUploadingBg] = useState(false);
  const [saving, setSaving] = useState(false);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const bgInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraft({
      ...DEFAULT_LOGO_CONFIG,
      ...logoConfig,
    });
  }, [open, logoConfig]);

  if (!open) return null;

  const handleUploadLogoImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const saved = await savePersistentMediaFromFile(file, 'church-logo');
      setDraft((prev) => ({
        ...prev,
        logoImageUrl: saved.ref,
        showLogoImage: true,
      }));
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleUploadBackgroundImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBg(true);
    try {
      const saved = await savePersistentMediaFromFile(file, 'logo-bg');
      setDraft((prev) => ({
        ...prev,
        backgroundUrl: saved.ref,
      }));
    } finally {
      setUploadingBg(false);
      e.target.value = '';
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(draft);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const modalNode = (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/82 p-3 sm:p-4">
      <div className="w-full max-w-4xl max-h-[92vh] gw-glass-panel border border-violet-400/25 rounded-2xl shadow-[0_24px_80px_rgba(4,2,18,0.85)] flex flex-col overflow-hidden text-white">
        <div className="px-5 py-3.5 border-b border-violet-400/20 flex items-center justify-between bg-[#100A24]/90">
          <div>
            <h2 className="text-sm font-bold text-white">Edit Layar Logo (G)</h2>
            <p className="text-[11px] text-violet-200/70">
              Ubah teks sambutan, nama gereja, tampilkan/sembunyikan gambar logo, dan latar belakang
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-violet-300/75 hover:text-white hover:bg-violet-500/20 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5 p-5">
          {/* Live Preview */}
          <div className="lg:col-span-6 space-y-2.5">
            <div className="text-xs font-semibold text-violet-100">Preview Proyektor Layar Logo (G)</div>
            <div className="rounded-xl overflow-hidden border border-violet-400/25 bg-black shadow-xl">
              <SlideCanvas
                slide={null}
                typography={typography}
                isLogoScreen
                logoConfig={draft}
              />
            </div>
            <p className="text-[11px] text-violet-200/70">
              Semua perubahan termasuk gambar logo tersimpan permanen meskipun aplikasi ditutup dan dibuka kembali.
            </p>
          </div>

          {/* Controls */}
          <div className="lg:col-span-6 space-y-4">
            <div className="rounded-2xl border border-violet-400/20 bg-[#140E2C]/75 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Type className="w-3.5 h-3.5 text-violet-400" />
                  Teks Layar Logo
                </span>
                <label className="inline-flex items-center gap-2 text-xs text-violet-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.showLogoText}
                    onChange={(e) => setDraft((p) => ({ ...p, showLogoText: e.target.checked }))}
                    className="accent-violet-500 rounded"
                  />
                  Tampilkan Teks
                </label>
              </div>

              <div>
                <label className="block text-[11px] text-violet-200/75 mb-1">Judul Utama (Nama Gereja)</label>
                <input
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Gereja Kristen Modern"
                  className="w-full px-3 py-2 rounded-xl bg-[#0D0822]/85 border border-violet-400/25 text-xs text-white focus:outline-none focus:border-violet-400"
                />
              </div>

              <div>
                <label className="block text-[11px] text-violet-200/75 mb-1">Subjudul / Kalimat Sambutan</label>
                <input
                  type="text"
                  value={draft.subtitle}
                  onChange={(e) => setDraft((p) => ({ ...p, subtitle: e.target.value }))}
                  placeholder="Selamat Datang di Ibadah"
                  className="w-full px-3 py-2 rounded-xl bg-[#0D0822]/85 border border-violet-400/25 text-xs text-white focus:outline-none focus:border-violet-400"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-violet-400/20 bg-[#140E2C]/75 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                  <ImageIcon className="w-3.5 h-3.5 text-violet-400" />
                  Gambar Logo Gereja
                </span>
                <label className="inline-flex items-center gap-2 text-xs text-violet-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.showLogoImage}
                    onChange={(e) => setDraft((p) => ({ ...p, showLogoImage: e.target.checked }))}
                    className="accent-violet-500 rounded"
                  />
                  Tampilkan Logo
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadLogoImage}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingLogo}
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl gw-pill-active text-xs font-semibold text-white transition"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingLogo ? 'Menyimpan...' : 'Unggah Gambar Logo'}
                </button>
                {draft.logoImageUrl && (
                  <button
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, logoImageUrl: '', showLogoImage: false }))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/35 text-rose-200 text-xs font-semibold transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus Gambar
                  </button>
                )}
              </div>
              <p className="text-[11px] text-violet-200/70">
                Jika &quot;Tampilkan Logo&quot; dimatikan, hanya teks sambutan yang akan tampil di layar proyektor.
              </p>
            </div>

            <div className="rounded-2xl border border-violet-400/20 bg-[#140E2C]/75 p-3.5 space-y-2.5">
              <div className="text-xs font-semibold text-white">Latar Belakang Layar Logo (Opsional)</div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={bgInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadBackgroundImage}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingBg}
                  onClick={() => bgInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1D1542] hover:bg-violet-500/20 border border-violet-400/25 text-xs font-semibold text-violet-100 transition"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingBg ? 'Menyimpan...' : 'Unggah Latar Logo'}
                </button>
                {draft.backgroundUrl && (
                  <button
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, backgroundUrl: '' }))}
                    className="px-2.5 py-1.5 rounded-xl bg-[#0D0822]/70 hover:bg-violet-500/20 border border-violet-400/20 text-xs text-violet-200"
                  >
                    Reset Latar Bawaan
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-violet-400/20 bg-[#100A24]/90 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full bg-[#1C143D] hover:bg-violet-500/20 border border-violet-400/25 text-xs font-semibold text-violet-200 transition"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full gw-pill-active text-xs font-semibold text-white transition disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            Simpan Layar Logo
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}
