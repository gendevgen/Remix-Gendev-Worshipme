import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Eraser,
  FilePlus2,
  Languages,
  Music2,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Tv2,
  Wand2,
  WrapText,
  X,
} from 'lucide-react';
import type { PlaylistItem, Song } from '@/src/types';
import { api } from '@/src/services/api';
import { deduplicateSongLyrics } from '@/src/utils/dynamicLyrics';
import {
  formatLyricsEnterPerBaris,
  runGeneralLyricsCleanup,
} from '@/src/utils/lyricsTools';

interface LyricsToolsModalProps {
  open: boolean;
  onClose: () => void;
  previewItem: PlaylistItem | null;
  selectedSong: Song | null;
  onApplyToPreview: (title: string, rawLyrics: string, targetSongId?: string | null) => void;
  onSaveToSong: (song: Song, title: string, rawLyrics: string) => Promise<void>;
  onCreateNewSong: (title: string, rawLyrics: string) => Promise<void>;
  notify: (msg: string) => void;
}

export function LyricsToolsModal({
  open,
  onClose,
  previewItem,
  selectedSong,
  onApplyToPreview,
  onSaveToSong,
  onCreateNewSong,
  notify,
}: LyricsToolsModalProps) {
  const [title, setTitle] = useState('');
  const [rawLyrics, setRawLyrics] = useState('');
  const [sourceSongId, setSourceSongId] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [busyMode, setBusyMode] = useState<string | null>(null);
  const [lastStats, setLastStats] = useState<{
    removedDuplicates: number;
    splitCount: number;
    note?: string;
  } | null>(null);

  const [maxCharsPerLine, setMaxCharsPerLine] = useState<38 | 48 | 64>(48);
  const [preserveStanzaBreaks, setPreserveStanzaBreaks] = useState(true);
  const [stripLabels, setStripLabels] = useState(true);
  const [stripChords, setStripChords] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const previewLyrics =
      previewItem?.type === 'song'
        ? previewItem.rawLyrics || previewItem.slides.map((s) => s.text).join('\n')
        : '';
    const songLyrics = selectedSong?.rawLyrics || '';

    if (previewLyrics.trim()) {
      setTitle(previewItem?.title || selectedSong?.title || 'Lirik Ibadah');
      setRawLyrics(previewLyrics);
      setSourceSongId(previewItem?.sourceId ?? selectedSong?.id ?? null);
    } else if (songLyrics.trim()) {
      setTitle(selectedSong?.title || 'Lirik Ibadah');
      setRawLyrics(songLyrics);
      setSourceSongId(selectedSong?.id ?? null);
    } else {
      setTitle('');
      setRawLyrics('');
      setSourceSongId(null);
    }
    setHistory([]);
    setLastStats(null);
  }, [open, previewItem, selectedSong]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const metrics = useMemo(() => {
    const lines = rawLyrics
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const words = rawLyrics.trim() ? rawLyrics.trim().split(/\s+/).length : 0;
    return {
      lineCount: lines.length,
      wordCount: words,
    };
  }, [rawLyrics]);

  const pushHistory = (currentText: string) => {
    setHistory((prev) => [...prev.slice(-19), currentText]);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const previous = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setRawLyrics(previous);
    setLastStats(null);
  };

  const handleLoadPreview = () => {
    if (!previewItem) return;
    const text =
      previewItem.rawLyrics || previewItem.slides.map((s) => s.text).join('\n') || '';
    if (!text.trim()) {
      notify('Preview aktif belum memiliki lirik.');
      return;
    }
    pushHistory(rawLyrics);
    setTitle(previewItem.title || title);
    setRawLyrics(text);
    setSourceSongId(previewItem.sourceId ?? null);
    setLastStats(null);
  };

  const handleLoadSelectedSong = () => {
    if (!selectedSong) return;
    pushHistory(rawLyrics);
    setTitle(selectedSong.title || title);
    setRawLyrics(selectedSong.rawLyrics || '');
    setSourceSongId(selectedSong.id);
    setLastStats(null);
  };

  const handleDeduplicateOnly = () => {
    if (!rawLyrics.trim()) {
      notify('Tempel atau muat lirik terlebih dahulu.');
      return;
    }
    pushHistory(rawLyrics);
    const res = deduplicateSongLyrics(rawLyrics);
    const cleaned = res.cleanedLyrics || rawLyrics;
    const removedDuplicates = res.removedSections + res.removedLines;
    setRawLyrics(cleaned);
    setLastStats({
      removedDuplicates,
      splitCount: 0,
      note:
        removedDuplicates > 0
          ? `${removedDuplicates} pengulangan bait/baris dibersihkan.`
          : 'Tidak ditemukan bait atau baris duplikat.',
    });
    notify(
      removedDuplicates > 0
        ? `${removedDuplicates} pengulangan lirik & tanda ulang dihapus.`
        : 'Lirik sudah bersih dari pengulangan.'
    );
  };

  const handleEnterPerBaris = async () => {
    if (!rawLyrics.trim()) {
      notify('Tempel atau muat lirik terlebih dahulu.');
      return;
    }
    pushHistory(rawLyrics);
    setBusyMode('per_line');
    try {
      const opts = {
        maxCharsPerLine,
        preserveStanzaBreaks,
        stripLabels,
        stripChords,
      };
      const res = await api.runAiLyricsAssist({
        mode: 'per_line',
        rawLyrics,
        options: opts,
      });
      const nextText = res.formattedLyrics || formatLyricsEnterPerBaris(rawLyrics, opts).cleanedLyrics;
      setRawLyrics(nextText);
      setLastStats({
        removedDuplicates: res.removedDuplicates ?? 0,
        splitCount: res.splitCount ?? 0,
        note: `Dipecah rapi per baris (maks ${maxCharsPerLine} karakter).`,
      });
      notify('Lirik berhasil diatur menjadi Enter Perbaris siap proyektor.');
    } catch {
      const local = formatLyricsEnterPerBaris(rawLyrics, {
        maxCharsPerLine,
        preserveStanzaBreaks,
        stripLabels,
        stripChords,
      });
      setRawLyrics(local.cleanedLyrics || rawLyrics);
      setLastStats({
        removedDuplicates: local.removedDuplicates,
        splitCount: local.splitCount,
        note: `Dipecah lokal per baris (maks ${maxCharsPerLine} karakter).`,
      });
      notify('Lirik berhasil dipecah Enter Perbaris.');
    } finally {
      setBusyMode(null);
    }
  };

  const handleAiFormat = async () => {
    if (!rawLyrics.trim()) {
      notify('Tempel atau muat lirik terlebih dahulu.');
      return;
    }
    pushHistory(rawLyrics);
    setBusyMode('format');
    try {
      const opts = {
        maxCharsPerLine,
        preserveStanzaBreaks,
        stripLabels,
        stripChords,
      };
      const res = await api.runAiLyricsAssist({
        mode: 'format',
        rawLyrics,
        options: opts,
      });
      if (res.formattedLyrics) {
        setRawLyrics(res.formattedLyrics);
      }
      if (!title.trim() && res.suggestedTitle) {
        setTitle(res.suggestedTitle);
      }
      setLastStats({
        removedDuplicates: res.removedDuplicates ?? 0,
        splitCount: res.splitCount ?? 0,
        note: res.offlineFallback
          ? 'Dirapikan dengan mesin pembersih lokal.'
          : 'Dirapikan & dibersihkan oleh Google AI.',
      });
      notify(
        res.offlineFallback
          ? 'Lirik dirapikan oleh pembersih otomatis lokal.'
          : 'Lirik dirapikan & dibersihkan oleh AI!'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menjalankan AI Rapikan');
    } finally {
      setBusyMode(null);
    }
  };

  const handleAiBilingual = async () => {
    if (!rawLyrics.trim()) {
      notify('Tempel atau muat lirik terlebih dahulu.');
      return;
    }
    pushHistory(rawLyrics);
    setBusyMode('translate');
    try {
      const res = await api.runAiLyricsAssist({
        mode: 'translate',
        rawLyrics,
        targetLang: 'Bilingual Indonesia - English',
      });
      if (res.formattedLyrics) {
        setRawLyrics(res.formattedLyrics);
      }
      setLastStats({
        removedDuplicates: 0,
        splitCount: 0,
        note: res.offlineFallback
          ? 'Mode offline: terjemahan penuh butuh Google AI aktif.'
          : 'Format Bilingual (ID + EN) siap ditayangkan.',
      });
      notify(
        res.offlineFallback
          ? 'Terjemahan AI memerlukan koneksi Google AI aktif.'
          : 'Lirik Bilingual (ID / EN) siap!'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membuat terjemahan bilingual AI');
    } finally {
      setBusyMode(null);
    }
  };

  const handleCleanAllLocal = () => {
    if (!rawLyrics.trim()) {
      notify('Tempel atau muat lirik terlebih dahulu.');
      return;
    }
    pushHistory(rawLyrics);
    const res = runGeneralLyricsCleanup(rawLyrics, {
      maxCharsPerLine,
      preserveStanzaBreaks,
      stripLabels,
      stripChords,
    });
    setRawLyrics(res.cleanedLyrics || rawLyrics);
    setLastStats({
      removedDuplicates: res.removedDuplicates,
      splitCount: res.splitCount,
      note: 'Hapus pengulangan, bersihkan chord/label, dan pecah per baris selesai.',
    });
    notify('Seluruh lirik berhasil dibersihkan & dirapikan per baris!');
  };

  const handleCopy = async () => {
    if (!rawLyrics.trim()) return;
    try {
      await navigator.clipboard.writeText(rawLyrics);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
      notify('Lirik disalin ke clipboard.');
    } catch {
      notify('Gagal menyalin lirik.');
    }
  };

  const handleSaveSelected = async () => {
    if (!selectedSong || !rawLyrics.trim()) return;
    setBusyMode('save_song');
    try {
      await onSaveToSong(selectedSong, title.trim() || selectedSong.title, rawLyrics);
    } finally {
      setBusyMode(null);
    }
  };

  const handleCreateNew = async () => {
    if (!rawLyrics.trim()) {
      notify('Lirik tidak boleh kosong.');
      return;
    }
    const firstLine =
      rawLyrics
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find(Boolean) || 'Lagu Ibadah Baru';
    const finalTitle = title.trim() || firstLine.slice(0, 48);
    setBusyMode('create_song');
    try {
      await onCreateNewSong(finalTitle, rawLyrics);
    } finally {
      setBusyMode(null);
    }
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/75 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Alat Lirik Umum"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[92vh] rounded-2xl border border-violet-400/35 bg-[#120B2B] text-slate-100 shadow-[0_24px_80px_rgba(6,3,24,0.9)] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-violet-400/20 bg-[#181038] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center text-white shrink-0">
              <Wand2 className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white truncate">
                Alat Lirik &amp; Pembersih Umum
              </h2>
              <p className="text-[11px] text-violet-200/75 truncate">
                Hapus Pengulangan · Enter Perbaris · AI Rapikan · AI Bilingual (ID/EN)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={history.length === 0}
              onClick={handleUndo}
              title="Kembalikan perubahan sebelumnya (Undo)"
              className="h-8 px-2.5 rounded-lg border border-violet-400/25 bg-[#1D1442] text-xs text-violet-100 hover:bg-violet-600/30 disabled:opacity-40 inline-flex items-center gap-1 transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Undo</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup Alat Lirik"
              className="h-8 w-8 rounded-lg border border-violet-400/25 bg-[#1D1442] text-violet-200 hover:text-white hover:bg-rose-500/25 inline-flex items-center justify-center transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Source & Title Row */}
        <div className="px-4 py-2.5 border-b border-violet-400/15 bg-[#150E32] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {previewItem && (
              <button
                type="button"
                onClick={handleLoadPreview}
                className="h-7 px-2.5 rounded-lg border border-sky-400/35 bg-sky-500/15 text-[11px] font-medium text-sky-100 hover:bg-sky-500/25 inline-flex items-center gap-1"
              >
                <Tv2 className="h-3 w-3" /> Muat dari Preview
              </button>
            )}
            {selectedSong && (
              <button
                type="button"
                onClick={handleLoadSelectedSong}
                className="h-7 px-2.5 rounded-lg border border-violet-400/35 bg-violet-500/15 text-[11px] font-medium text-violet-100 hover:bg-violet-500/25 inline-flex items-center gap-1"
              >
                <Music2 className="h-3 w-3" /> Muat Lagu: {selectedSong.title.slice(0, 22)}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (rawLyrics.trim()) pushHistory(rawLyrics);
                setRawLyrics('');
                setLastStats(null);
              }}
              className="h-7 px-2.5 rounded-lg border border-violet-400/20 bg-[#1B133D] text-[11px] text-violet-200 hover:text-white inline-flex items-center gap-1"
            >
              <Eraser className="h-3 w-3" /> Kosongkan
            </button>
          </div>

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Judul lagu / teks (opsional)"
            className="h-7 px-2.5 rounded-lg border border-violet-400/25 bg-[#0F0924] text-xs text-white placeholder:text-violet-300/45 min-w-[200px] flex-1 sm:max-w-xs"
          />
        </div>

        {/* Processing Buttons + Per-Line Settings */}
        <div className="px-4 py-2.5 border-b border-violet-400/15 bg-[#120B2B] space-y-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={busyMode !== null}
              onClick={handleDeduplicateOnly}
              className="h-8 px-3 rounded-xl border border-amber-400/35 bg-amber-500/15 hover:bg-amber-500/25 text-xs font-semibold text-amber-100 inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <Eraser className="h-3.5 w-3.5 text-amber-300" />
              Hapus Pengulangan
            </button>

            <button
              type="button"
              disabled={busyMode !== null}
              onClick={() => void handleEnterPerBaris()}
              className="h-8 px-3 rounded-xl border border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25 text-xs font-semibold text-sky-100 inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <WrapText className="h-3.5 w-3.5 text-sky-300" />
              {busyMode === 'per_line' ? 'Memecah Baris...' : 'Enter Perbaris'}
            </button>

            <button
              type="button"
              disabled={busyMode !== null}
              onClick={() => void handleAiFormat()}
              className="h-8 px-3 rounded-xl border border-violet-400/45 bg-violet-600/25 hover:bg-violet-600/40 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-violet-300" />
              {busyMode === 'format' ? 'Merapikan AI...' : 'AI Rapikan'}
            </button>

            <button
              type="button"
              disabled={busyMode !== null}
              onClick={() => void handleAiBilingual()}
              className="h-8 px-3 rounded-xl border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-xs font-semibold text-emerald-100 inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <Languages className="h-3.5 w-3.5 text-emerald-300" />
              {busyMode === 'translate' ? 'Menerjemahkan...' : 'AI Bilingual (ID/EN)'}
            </button>

            <button
              type="button"
              disabled={busyMode !== null}
              onClick={handleCleanAllLocal}
              className="h-8 px-3 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-all disabled:opacity-50 ml-auto"
            >
              <Wand2 className="h-3.5 w-3.5" />
              Rapikan Semua
            </button>
          </div>

          {/* Fine Controls */}
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-violet-200/80 pt-0.5">
            <div className="inline-flex items-center gap-1.5">
              <span>Lebar Baris:</span>
              {([38, 48, 64] as const).map((limit) => (
                <button
                  key={limit}
                  type="button"
                  onClick={() => setMaxCharsPerLine(limit)}
                  className={`px-2 py-0.5 rounded-md font-mono text-[10px] border transition-colors ${
                    maxCharsPerLine === limit
                      ? 'bg-violet-600 border-violet-300 text-white'
                      : 'bg-[#191238] border-violet-400/20 text-violet-200 hover:border-violet-400/45'
                  }`}
                >
                  {limit}
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={preserveStanzaBreaks}
                onChange={(e) => setPreserveStanzaBreaks(e.target.checked)}
                className="accent-violet-500"
              />
              <span>Jaga jeda bait</span>
            </label>

            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={stripLabels}
                onChange={(e) => setStripLabels(e.target.checked)}
                className="accent-violet-500"
              />
              <span>Hapus [Reff]/[Bait]</span>
            </label>

            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={stripChords}
                onChange={(e) => setStripChords(e.target.checked)}
                className="accent-violet-500"
              />
              <span>Hapus chord</span>
            </label>
          </div>
        </div>

        {/* Main Lyrics Editor Area */}
        <div className="p-4 flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-violet-200/75">
            <div className="flex items-center gap-3 font-mono">
              <span>Baris: {metrics.lineCount}</span>
              <span>Kata: {metrics.wordCount}</span>
              {lastStats && lastStats.removedDuplicates > 0 && (
                <span className="text-amber-300">
                  Duplikat dihapus: {lastStats.removedDuplicates}
                </span>
              )}
              {lastStats && lastStats.splitCount > 0 && (
                <span className="text-sky-300">
                  Pecahan baris: {lastStats.splitCount}
                </span>
              )}
            </div>
            {lastStats?.note && (
              <span className="text-emerald-300/90 text-[11px] truncate">{lastStats.note}</span>
            )}
          </div>

          <textarea
            value={rawLyrics}
            onChange={(e) => setRawLyrics(e.target.value)}
            placeholder="Tempel lirik lagu mentah, teks khotbah, atau kalimat panjang di sini lalu pilih alat pembersih di atas..."
            className="w-full flex-1 min-h-[240px] rounded-xl border border-violet-400/25 bg-[#0B071C] p-3 font-mono text-xs text-slate-100 leading-relaxed resize-none focus:outline-none focus:border-violet-400/60"
          />
        </div>

        {/* Footer Output Actions */}
        <div className="px-4 py-3 border-t border-violet-400/20 bg-[#181038] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            disabled={!rawLyrics.trim()}
            onClick={() => void handleCopy()}
            className="h-8 px-3 rounded-xl border border-violet-400/25 bg-[#1D1442] text-xs font-medium text-violet-100 hover:bg-violet-600/25 disabled:opacity-40 inline-flex items-center gap-1.5"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Disalin' : 'Salin Teks'}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!rawLyrics.trim()}
              onClick={() => {
                onApplyToPreview(title.trim() || 'Lirik Siap Tayang', rawLyrics, sourceSongId);
                onClose();
              }}
              className="h-8 px-3 rounded-xl border border-sky-400/40 bg-sky-500/20 hover:bg-sky-500/30 text-xs font-semibold text-sky-100 disabled:opacity-40 inline-flex items-center gap-1.5"
            >
              <Tv2 className="h-3.5 w-3.5" /> Terapkan ke Preview
            </button>

            {selectedSong && (
              <button
                type="button"
                disabled={!rawLyrics.trim() || busyMode !== null}
                onClick={() => void handleSaveSelected()}
                className="h-8 px-3 rounded-xl border border-emerald-400/40 bg-emerald-600/25 hover:bg-emerald-600/35 text-xs font-semibold text-emerald-100 disabled:opacity-40 inline-flex items-center gap-1.5"
              >
                <Save className="h-3.5 w-3.5" />
                {busyMode === 'save_song' ? 'Menyimpan...' : 'Simpan ke Lagu Terpilih'}
              </button>
            )}

            <button
              type="button"
              disabled={!rawLyrics.trim() || busyMode !== null}
              onClick={() => void handleCreateNew()}
              className="h-8 px-3 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-xs font-semibold text-white disabled:opacity-40 inline-flex items-center gap-1.5"
            >
              {busyMode === 'create_song' ? (
                <Plus className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FilePlus2 className="h-3.5 w-3.5" />
              )}
              {busyMode === 'create_song' ? 'Membuat...' : 'Simpan Sebagai Lagu Baru'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
