import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  CheckSquare,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Layers,
  Loader2,
  Music2,
  Palette,
  Presentation,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { api } from '@/src/services/api';
import { SlideCanvas } from '@/src/components/SlideCanvas';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import {
  ACCEPTED_DOCUMENT_EXTENSIONS,
  buildPlaylistItemFromConvertedSlides,
  convertDocumentFilesToSlides,
  detectDocumentFormat,
  type ConvertedSlideDraft,
  type DocumentConversionResult,
  type ImportedContentKind,
  type PdfConversionMode,
  type SlideDensityPreset,
} from '@/src/utils/documentSlideConverter';
import { generateSlidesFromLyrics } from '@/src/utils/dynamicLyrics';
import type { PlaylistItem, SlideContent } from '@/src/types';

interface DocumentImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported?: (item: PlaylistItem, options?: { savedAsSong?: boolean; wentLive?: boolean }) => void;
}

const FORMAT_BADGES: Array<{ label: string; ext: string; tone: string }> = [
  { label: 'PDF', ext: '.pdf', tone: 'bg-rose-500/20 text-rose-200 border-rose-400/35' },
  { label: 'PowerPoint', ext: '.pptx / .odp', tone: 'bg-amber-500/20 text-amber-200 border-amber-400/35' },
  { label: 'Word', ext: '.docx / .doc / .rtf', tone: 'bg-sky-500/20 text-sky-200 border-sky-400/35' },
  { label: 'Teks / MD', ext: '.txt / .md / .html', tone: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35' },
  { label: 'Gambar Slide', ext: '.png / .jpg / .webp', tone: 'bg-violet-500/20 text-violet-200 border-violet-400/35' },
];

export function DocumentImportModal({ open, onClose, onImported }: DocumentImportModalProps) {
  const {
    themes,
    defaultTheme,
    settings,
    addToPlaylist,
    sendPlaylistItemToPreview,
    sendItemDirectlyToLive,
    safeLiveGuardActive,
    notify,
  } = useWorshipStore();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [sourceFiles, setSourceFiles] = useState<File[]>([]);
  const [pdfMode, setPdfMode] = useState<PdfConversionMode>('visual');
  const [density, setDensity] = useState<SlideDensityPreset>('balanced');
  const [converting, setConverting] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number; message: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [result, setResult] = useState<DocumentConversionResult | null>(null);
  const [docTitle, setDocTitle] = useState('');
  const [contentKind, setContentKind] = useState<ImportedContentKind>('sermon');
  const [selectedThemeId, setSelectedThemeId] = useState<string>(defaultTheme?.id || themes[0]?.id || '');
  const [applyBibleStyle, setApplyBibleStyle] = useState(true);
  const [draftSlides, setDraftSlides] = useState<ConvertedSlideDraft[]>([]);
  const [selectedSlideIdx, setSelectedSlideIdx] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!selectedThemeId && (defaultTheme?.id || themes[0]?.id)) {
      setSelectedThemeId(defaultTheme?.id || themes[0]?.id || '');
    }
  }, [defaultTheme?.id, selectedThemeId, themes]);

  const activeTheme = useMemo(
    () => themes.find((t) => t.id === selectedThemeId) || defaultTheme || themes[0],
    [defaultTheme, selectedThemeId, themes]
  );

  const runConversion = async (
    files: File[],
    nextPdfMode: PdfConversionMode = pdfMode,
    nextDensity: SlideDensityPreset = density
  ) => {
    if (files.length === 0) return;
    setConverting(true);
    setErrorMsg(null);
    setProgress({ current: 0, total: 1, message: 'Menganalisis dokumen...' });

    try {
      const converted = await convertDocumentFilesToSlides(files, {
        pdfMode: nextPdfMode,
        density: nextDensity,
        onProgress: (current, total, message) => {
          setProgress({ current, total, message });
        },
      });
      setResult(converted);
      setDocTitle(converted.title);
      setContentKind(converted.detectedKind);
      setDraftSlides(converted.slides);
      setSelectedSlideIdx(0);
      if (converted.slides.length === 0 && converted.warnings.length > 0) {
        setErrorMsg(converted.warnings[0]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengonversi dokumen.');
      setResult(null);
      setDraftSlides([]);
    } finally {
      setConverting(false);
      setProgress(null);
    }
  };

  const handleFilesSelected = (fileList: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0) return;
    const arr = Array.from(fileList);
    const fmt = detectDocumentFormat(arr);
    if (!fmt) {
      setErrorMsg(
        'Format file tidak dikenali. Gunakan PDF, PPTX, DOCX, DOC, RTF, ODP, ODT, TXT, MD, HTML, atau Gambar.'
      );
      return;
    }
    setSourceFiles(arr);
    void runConversion(arr, pdfMode, density);
  };

  const handleReconvertWithOptions = (nextPdfMode: PdfConversionMode, nextDensity: SlideDensityPreset) => {
    setPdfMode(nextPdfMode);
    setDensity(nextDensity);
    if (sourceFiles.length > 0) {
      void runConversion(sourceFiles, nextPdfMode, nextDensity);
    }
  };

  const resetModal = () => {
    setSourceFiles([]);
    setResult(null);
    setDraftSlides([]);
    setDocTitle('');
    setErrorMsg(null);
    setSelectedSlideIdx(0);
  };

  const activeDraft = draftSlides[selectedSlideIdx] ?? null;
  const includedCount = useMemo(() => draftSlides.filter((s) => s.included).length, [draftSlides]);
  const hasTextSlides = useMemo(
    () => draftSlides.some((s) => !s.isVisualSlide && s.included),
    [draftSlides]
  );

  const previewSlideObj: SlideContent | null = useMemo(() => {
    if (!activeDraft) return null;
    const isVisual = Boolean(activeDraft.isVisualSlide && activeDraft.backgroundUrl);
    const useBible = Boolean(!isVisual && applyBibleStyle && activeDraft.reference);
    if (isVisual) {
      return {
        id: activeDraft.id,
        label: activeDraft.label,
        sectionType: 'sermon',
        text: activeDraft.text || '',
        lines: activeDraft.lines || [],
        backgroundType: 'image',
        backgroundUrl: activeDraft.backgroundUrl,
        operatorNotes: activeDraft.operatorNotes,
        reference: activeDraft.reference,
        isVisualSlide: true,
        imageFit: activeDraft.imageFit || 'contain',
      };
    }
    return {
      id: activeDraft.id,
      label: activeDraft.label,
      sectionType: useBible
        ? 'scripture'
        : contentKind === 'announcement'
        ? 'announcement'
        : contentKind === 'song'
        ? 'verse'
        : 'sermon',
      text: activeDraft.text,
      lines: activeDraft.lines.length > 0 ? activeDraft.lines : activeDraft.text.split('\n').filter(Boolean),
      backgroundType: activeTheme?.backgroundType,
      backgroundUrl:
        activeTheme?.backgroundType === 'image' || activeTheme?.backgroundType === 'video'
          ? activeTheme.backgroundUrl
          : undefined,
      motionPreset: activeTheme?.backgroundType === 'motion' ? activeTheme.motionPreset : undefined,
      customMotionPalette:
        activeTheme?.backgroundType === 'motion' ? activeTheme.customMotionPalette : undefined,
      backgroundColor: activeTheme?.backgroundType === 'color' ? activeTheme.backgroundColor : undefined,
      operatorNotes: activeDraft.operatorNotes,
      reference: activeDraft.reference,
      bibleVersion: useBible ? 'TB' : undefined,
    };
  }, [activeDraft, activeTheme, applyBibleStyle, contentKind]);

  const previewTypography = useMemo(
    () => ({
      ...settings.typography,
      ...(activeTheme?.typography || {}),
      displayMode: contentKind === 'song' ? activeTheme?.typography.displayMode || settings.typography.displayMode : 'paragraph',
    }),
    [activeTheme?.typography, contentKind, settings.typography]
  );

  const updateSlideAt = (idx: number, patch: Partial<ConvertedSlideDraft>) => {
    setDraftSlides((prev) => prev.map((sl, i) => (i === idx ? { ...sl, ...patch } : sl)));
  };

  const moveSlide = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= draftSlides.length) return;
    setDraftSlides((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
    setSelectedSlideIdx(target);
  };

  const removeSlideAt = (idx: number) => {
    setDraftSlides((prev) => prev.filter((_, i) => i !== idx));
    setSelectedSlideIdx((prevIdx) => Math.max(0, Math.min(prevIdx, draftSlides.length - 2)));
  };

  const toggleAllSlides = (checked: boolean) => {
    setDraftSlides((prev) => prev.map((sl) => ({ ...sl, included: checked })));
  };

  const handleConfirmImport = async (mode: 'schedule' | 'live' | 'song_library') => {
    if (!result || includedCount === 0) return;
    setSaving(true);
    try {
      const playlistItem = buildPlaylistItemFromConvertedSlides({
        title: docTitle || result.title,
        format: result.format,
        contentKind,
        slides: draftSlides,
        theme: activeTheme,
        applyBibleStyleToScriptureSlides: applyBibleStyle,
      });

      if (mode === 'song_library') {
        const rawLyrics = playlistItem.slides
          .map((s) => s.text.trim())
          .filter(Boolean)
          .join('\n\n');
        const songSlides = generateSlidesFromLyrics(
          rawLyrics || playlistItem.title,
          settings.typography.displayMode,
          settings.typography.longTextPolicy
        );
        await api.createSong({
          title: playlistItem.title,
          artist: 'Impor Dokumen',
          author: '',
          category: 'Pujian & Penyembahan',
          language: 'id',
          rawLyrics,
          slides: songSlides,
        });
        await addToPlaylist(playlistItem);
        sendPlaylistItemToPreview(playlistItem, 0);
        notify(`"${playlistItem.title}" disimpan ke Perpustakaan Lagu & Schedule (${playlistItem.slides.length} slide).`);
        onImported?.(playlistItem, { savedAsSong: true });
        resetModal();
        onClose();
        return;
      }

      await addToPlaylist(playlistItem);
      sendPlaylistItemToPreview(playlistItem, 0);

      if (mode === 'live') {
        if (safeLiveGuardActive) {
          notify(
            `Mode Aman Ibadah: "${playlistItem.title}" ditambahkan ke Schedule & Preview dulu agar Live tidak terganggu. Klik "Go Live" jika siap.`
          );
          onImported?.(playlistItem, { wentLive: false });
        } else {
          await sendItemDirectlyToLive(playlistItem, 0);
          onImported?.(playlistItem, { wentLive: true });
        }
      } else {
        notify(`"${playlistItem.title}" berhasil dikonversi (${playlistItem.slides.length} slide) ke Schedule & Preview.`);
        onImported?.(playlistItem, { wentLive: false });
      }

      resetModal();
      onClose();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menambahkan hasil konversi ke Schedule.');
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  const modalContent = (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/78 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[1160px] max-h-[90dvh] rounded-2xl border border-violet-400/30 bg-[#0D0822] text-white shadow-[0_24px_80px_rgba(5,2,20,0.9)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-violet-400/20 bg-gradient-to-r from-[#170F38] via-[#130C2E] to-[#110B28] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 flex items-center justify-center shadow-[0_0_16px_rgba(139,92,246,0.5)] shrink-0">
              <Presentation className="h-4.5 w-4.5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-white truncate">
                Studio Import Dokumen ke Slide (Offline)
              </h2>
              <p className="text-[11px] text-violet-200/75 truncate">
                Konversi instan PDF, PowerPoint (PPTX), Word (DOCX/DOC/RTF), ODP/ODT, TXT/MD &amp; Gambar langsung ke Proyektor
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {result && (
              <button
                type="button"
                onClick={resetModal}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-violet-400/25 bg-white/[0.04] hover:bg-white/[0.1] text-xs font-medium text-violet-100 transition-colors cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Ganti File
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal impor dokumen"
              className="h-8 w-8 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.12] inline-flex items-center justify-center text-violet-200 hover:text-white transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ACCEPTED_DOCUMENT_EXTENSIONS}
            onChange={(e) => {
              handleFilesSelected(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />

          {/* Step 1: Dropzone when no result yet */}
          {!result && !converting && (
            <div className="space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  handleFilesSelected(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`rounded-2xl border-2 border-dashed p-8 sm:p-12 text-center transition-all cursor-pointer ${
                  dragActive
                    ? 'border-violet-400 bg-violet-500/15 shadow-[0_0_30px_rgba(139,92,246,0.28)]'
                    : 'border-violet-400/30 bg-[#140E2E]/70 hover:border-violet-400/60 hover:bg-[#19123A]/85'
                }`}
              >
                <div className="mx-auto h-14 w-14 rounded-2xl bg-violet-500/20 border border-violet-400/35 flex items-center justify-center mb-4">
                  <Upload className="h-7 w-7 text-violet-200" />
                </div>
                <p className="text-base font-bold text-white">
                  Seret &amp; Lepas File Dokumen di Sini, atau Klik untuk Memilih
                </p>
                <p className="text-xs text-violet-200/75 mt-1.5 max-w-xl mx-auto leading-relaxed">
                  Bisa pilih 1 file presentasi/dokumen khotbah, atau pilih banyak gambar slide sekaligus (otomatis diurutkan 1, 2, 3...). 100% berjalan offline di perangkat Anda.
                </p>

                <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                  {FORMAT_BADGES.map((b) => (
                    <span
                      key={b.label}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium ${b.tone}`}
                    >
                      <span>{b.label}</span>
                      <span className="opacity-70 font-mono text-[10px]">{b.ext}</span>
                    </span>
                  ))}
                </div>
              </div>

              {/* Pre-conversion Smart Options */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-xl border border-violet-400/20 bg-[#140E2D]/75 p-3.5 space-y-2">
                  <p className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5 text-rose-300" /> Mode Konversi PDF
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['visual', 'Slide HD Asli', 'Utuh 100% grafik'],
                        ['hybrid', 'Pintar', 'Otomatis'],
                        ['smart_text', 'Teks Ber-Tema', 'Pakai 50 Tema'],
                      ] as const
                    ).map(([id, title, sub]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPdfMode(id)}
                        className={`rounded-lg border px-2 py-2 text-left transition-all cursor-pointer ${
                          pdfMode === id
                            ? 'border-violet-400 bg-violet-500/25 text-white'
                            : 'border-white/10 bg-white/[0.03] text-violet-200/75 hover:bg-white/[0.07]'
                        }`}
                      >
                        <div className="text-[11px] font-semibold leading-tight">{title}</div>
                        <div className="text-[10px] opacity-70 mt-0.5">{sub}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-violet-400/20 bg-[#140E2D]/75 p-3.5 space-y-2">
                  <p className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5 text-sky-300" /> Kepadatan Teks Word / Dokumen
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['compact', 'Ringkas', '3 baris · huruf besar'],
                        ['balanced', 'Standar', '5 baris · khotbah'],
                        ['detailed', 'Lengkap', '8 baris · poin utuh'],
                      ] as const
                    ).map(([id, title, sub]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setDensity(id)}
                        className={`rounded-lg border px-2 py-2 text-left transition-all cursor-pointer ${
                          density === id
                            ? 'border-violet-400 bg-violet-500/25 text-white'
                            : 'border-white/10 bg-white/[0.03] text-violet-200/75 hover:bg-white/[0.07]'
                        }`}
                      >
                        <div className="text-[11px] font-semibold leading-tight">{title}</div>
                        <div className="text-[10px] opacity-70 mt-0.5">{sub}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-rose-400/40 bg-rose-950/50 px-4 py-3 text-xs text-rose-200 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </div>
          )}

          {/* Converting Progress */}
          {converting && (
            <div className="py-16 flex flex-col items-center justify-center text-center space-y-4">
              <Loader2 className="h-10 w-10 text-violet-400 animate-spin" />
              <div>
                <p className="text-sm font-semibold text-white">
                  {progress?.message || 'Mengonversi dokumen ke slide proyektor...'}
                </p>
                {progress && progress.total > 1 && (
                  <p className="text-xs text-violet-200/75 mt-1 tabular-nums">
                    Halaman {progress.current} dari {progress.total}
                  </p>
                )}
              </div>
              {progress && progress.total > 0 && (
                <div className="w-full max-w-md h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-violet-500 to-fuchsia-500 transition-all duration-200"
                    style={{
                      width: `${Math.min(100, Math.round((progress.current / progress.total) * 100))}%`,
                    }}
                  />
                </div>
              )}
            </div>
          )}

          {/* Step 2: Smart Studio Review, Theme Picker & Live 16:9 Preview */}
          {result && !converting && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left: Slide List */}
              <div className="lg:col-span-4 flex flex-col rounded-xl border border-violet-400/20 bg-[#120C2A]/90 overflow-hidden max-h-[540px]">
                <div className="px-3 py-2.5 border-b border-violet-400/15 flex items-center justify-between gap-2 shrink-0">
                  <span className="text-xs font-semibold text-white">
                    Daftar Slide ({includedCount}/{draftSlides.length})
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => toggleAllSlides(true)}
                      className="text-[10.5px] px-2 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.12] text-violet-200 cursor-pointer"
                    >
                      Pilih Semua
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleAllSlides(false)}
                      className="text-[10.5px] px-2 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.12] text-violet-300/75 cursor-pointer"
                    >
                      Kosongkan
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                  {draftSlides.map((sl, idx) => {
                    const isSelected = idx === selectedSlideIdx;
                    return (
                      <div
                        key={sl.id}
                        onClick={() => setSelectedSlideIdx(idx)}
                        className={`rounded-xl border p-2 cursor-pointer transition-all flex items-start gap-2 ${
                          isSelected
                            ? 'border-violet-400 bg-violet-600/25 shadow-[0_0_14px_rgba(139,92,246,0.25)]'
                            : sl.included
                            ? 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07]'
                            : 'border-white/5 bg-black/20 opacity-50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateSlideAt(idx, { included: !sl.included });
                          }}
                          className="mt-0.5 text-violet-200 hover:text-white shrink-0 cursor-pointer"
                          title={sl.included ? 'Kecualikan slide ini' : 'Sertakan slide ini'}
                        >
                          {sl.included ? (
                            <CheckSquare className="h-4 w-4 text-emerald-400" />
                          ) : (
                            <Square className="h-4 w-4 text-slate-500" />
                          )}
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-mono text-violet-300/75">#{idx + 1}</span>
                            <span className="text-xs font-semibold text-white truncate">{sl.label}</span>
                            {sl.isVisualSlide && (
                              <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-[9.5px] text-sky-200 shrink-0">
                                HD
                              </span>
                            )}
                            {sl.reference && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-[9.5px] text-amber-200 shrink-0">
                                Ayat
                              </span>
                            )}
                          </div>
                          <p className="text-[10.5px] text-violet-200/70 line-clamp-2 mt-0.5 leading-snug">
                            {sl.isVisualSlide
                              ? sl.operatorNotes || 'Slide Visual HD (PDF/Gambar Asli)'
                              : sl.text}
                          </p>
                        </div>

                        <div className="flex flex-col gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              moveSlide(idx, -1);
                            }}
                            className="p-0.5 rounded text-violet-300/70 hover:text-white disabled:opacity-30 cursor-pointer"
                            title="Naikkan urutan"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === draftSlides.length - 1}
                            onClick={(e) => {
                              e.stopPropagation();
                              moveSlide(idx, 1);
                            }}
                            className="p-0.5 rounded text-violet-300/70 hover:text-white disabled:opacity-30 cursor-pointer"
                            title="Turunkan urutan"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeSlideAt(idx);
                            }}
                            className="p-0.5 rounded text-rose-300/70 hover:text-rose-200 cursor-pointer"
                            title="Hapus slide"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right: Live 16:9 SlideCanvas Preview + Smart Options + Slide Editor */}
              <div className="lg:col-span-8 space-y-3.5">
                {/* Metadata & Reconvert Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-5">
                    <label className="text-[11px] font-medium text-violet-200/80 block mb-1">
                      Judul Item di Schedule
                    </label>
                    <Input
                      value={docTitle}
                      onChange={(e) => setDocTitle(e.target.value)}
                      placeholder="Judul khotbah / presentasi..."
                      className="h-8.5 text-xs bg-[#140E2E] border-violet-400/25"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="text-[11px] font-medium text-violet-200/80 block mb-1">
                      Jenis Konten
                    </label>
                    <select
                      value={contentKind}
                      onChange={(e) => setContentKind(e.target.value as ImportedContentKind)}
                      className="w-full h-8.5 rounded-lg border border-violet-400/25 bg-[#140E2E] text-white px-2.5 text-xs outline-none focus:border-violet-400"
                    >
                      <option value="sermon" className="bg-[#140E2C]">Khotbah / Presentasi</option>
                      <option value="announcement" className="bg-[#140E2C]">Warta / Pengumuman</option>
                      <option value="song" className="bg-[#140E2C]">Lagu / Pujian</option>
                    </select>
                  </div>

                  {result.format === 'pdf' ? (
                    <div className="sm:col-span-4">
                      <label className="text-[11px] font-medium text-violet-200/80 block mb-1">
                        Mode PDF (Konversi Ulang)
                      </label>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            ['visual', 'HD Asli'],
                            ['hybrid', 'Pintar'],
                            ['smart_text', 'Teks'],
                          ] as const
                        ).map(([id, lbl]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => handleReconvertWithOptions(id, density)}
                            className={`h-8.5 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                              pdfMode === id
                                ? 'border-violet-400 bg-violet-600/35 text-white'
                                : 'border-white/10 bg-white/[0.04] text-violet-200/80 hover:bg-white/[0.08]'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : result.format !== 'images' && result.format !== 'pptx' && result.format !== 'odp' ? (
                    <div className="sm:col-span-4">
                      <label className="text-[11px] font-medium text-violet-200/80 block mb-1">
                        Kepadatan Teks per Slide
                      </label>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            ['compact', 'Ringkas'],
                            ['balanced', 'Standar'],
                            ['detailed', 'Lengkap'],
                          ] as const
                        ).map(([id, lbl]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => handleReconvertWithOptions(pdfMode, id)}
                            className={`h-8.5 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                              density === id
                                ? 'border-violet-400 bg-violet-600/35 text-white'
                                : 'border-white/10 bg-white/[0.04] text-violet-200/80 hover:bg-white/[0.08]'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="sm:col-span-4 flex items-center gap-1.5 h-8.5 px-2.5 rounded-lg border border-violet-400/20 bg-violet-500/10 text-[11px] text-violet-200">
                      {result.format === 'images' ? (
                        <ImageIcon className="h-3.5 w-3.5 text-violet-300 shrink-0" />
                      ) : (
                        <FileSpreadsheet className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                      )}
                      <span className="truncate">
                        Format {result.format.toUpperCase()} • {result.totalSourcePages} halaman/slide
                      </span>
                    </div>
                  )}
                </div>

                {/* Live 16:9 Preview + Theme & Scripture Detection */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                  <div className="md:col-span-7 space-y-2">
                    <div className="w-full aspect-video rounded-xl overflow-hidden border border-violet-400/35 bg-black shadow-[0_10px_32px_rgba(8,4,28,0.8)]">
                      {previewSlideObj ? (
                        <SlideCanvas
                          slide={previewSlideObj}
                          fallbackBackgroundType={activeTheme?.backgroundType}
                          fallbackBackgroundUrl={activeTheme?.backgroundUrl}
                          fallbackMotionPreset={activeTheme?.motionPreset}
                          fallbackCustomMotionPalette={activeTheme?.customMotionPalette}
                          fallbackBackgroundColor={activeTheme?.backgroundColor}
                          typography={previewTypography}
                          bibleTypography={settings.bibleTypography}
                          scale={0.28}
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-violet-200/60">
                          Pilih slide untuk melihat pratinjau proyektor
                        </div>
                      )}
                    </div>

                    {result.detectedBibleRefs.length > 0 && (
                      <div className="rounded-xl border border-amber-400/30 bg-amber-950/40 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-1.5 text-amber-200 min-w-0">
                          <BookOpen className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                          <span className="truncate">
                            Terdeteksi {result.detectedBibleRefs.length} ayat: {result.detectedBibleRefs.slice(0, 3).join(', ')}
                            {result.detectedBibleRefs.length > 3 ? '…' : ''}
                          </span>
                        </div>
                        <label className="inline-flex items-center gap-1.5 text-amber-100 cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={applyBibleStyle}
                            onChange={(e) => setApplyBibleStyle(e.target.checked)}
                            className="accent-amber-400 rounded"
                          />
                          <span>Pakai Gaya Alkitab</span>
                        </label>
                      </div>
                    )}
                  </div>

                  {/* Right Column: Theme Selector & Quick Slide Editor */}
                  <div className="md:col-span-5 space-y-2.5">
                    {hasTextSlides && (
                      <div className="rounded-xl border border-violet-400/20 bg-[#140E2D]/85 p-2.5 space-y-1.5">
                        <label className="text-[11px] font-semibold text-violet-100 flex items-center gap-1.5">
                          <Palette className="h-3.5 w-3.5 text-violet-300" /> Tema Proyektor (50 Tema Tersedia)
                        </label>
                        <select
                          value={selectedThemeId}
                          onChange={(e) => setSelectedThemeId(e.target.value)}
                          className="w-full h-8 rounded-lg border border-violet-400/25 bg-[#0C0820] text-white px-2 text-xs outline-none focus:border-violet-400"
                        >
                          {themes.map((t) => (
                            <option key={t.id} value={t.id} className="bg-[#140E2C]">
                              {t.name} ({t.typography.fontFamily})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {activeDraft && (
                      <div className="rounded-xl border border-violet-400/20 bg-[#140E2D]/85 p-2.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-white">
                            Edit Slide #{selectedSlideIdx + 1}
                          </span>
                          {activeDraft.isVisualSlide && (
                            <select
                              value={activeDraft.imageFit || 'contain'}
                              onChange={(e) =>
                                updateSlideAt(selectedSlideIdx, {
                                  imageFit: e.target.value as 'contain' | 'cover',
                                })
                              }
                              className="h-6 rounded border border-violet-400/25 bg-[#0C0820] text-[10.5px] text-violet-100 px-1.5"
                            >
                              <option value="contain" className="bg-[#140E2C]">Utuh (Contain)</option>
                              <option value="cover" className="bg-[#140E2C]">Penuhi Layar (Cover)</option>
                            </select>
                          )}
                        </div>

                        <Input
                          value={activeDraft.label}
                          onChange={(e) => updateSlideAt(selectedSlideIdx, { label: e.target.value })}
                          placeholder="Label slide..."
                          className="h-7.5 text-xs bg-[#0C0820] border-violet-400/20"
                        />

                        {!activeDraft.isVisualSlide && (
                          <textarea
                            rows={4}
                            value={activeDraft.text}
                            onChange={(e) =>
                              updateSlideAt(selectedSlideIdx, {
                                text: e.target.value,
                                lines: e.target.value.split('\n').filter(Boolean),
                              })
                            }
                            placeholder="Isi teks slide..."
                            className="w-full rounded-lg border border-violet-400/20 bg-[#0C0820] p-2 text-xs text-white leading-relaxed outline-none focus:border-violet-400 resize-none"
                          />
                        )}

                        <div>
                          <label className="text-[10.5px] text-violet-200/70 block mb-1">
                            Catatan Stage Display (WL / Pendeta)
                          </label>
                          <textarea
                            rows={2}
                            value={activeDraft.operatorNotes || ''}
                            onChange={(e) =>
                              updateSlideAt(selectedSlideIdx, { operatorNotes: e.target.value })
                            }
                            placeholder="Catatan dari Speaker Notes PPTX / teks halaman PDF..."
                            className="w-full rounded-lg border border-violet-400/15 bg-[#0C0820] p-2 text-[11px] text-violet-100 outline-none focus:border-violet-400 resize-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {result.warnings.length > 0 && (
                  <div className="rounded-xl border border-amber-400/30 bg-amber-950/40 px-3 py-2 text-[11px] text-amber-200 flex items-start gap-2">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-300" />
                    <span>{result.warnings.join(' ')}</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 border-t border-violet-400/20 bg-[#0A061C] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="text-[11px] text-violet-200/75 flex items-center gap-2">
            {safeLiveGuardActive ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-300 font-medium">
                <ShieldCheck className="h-3.5 w-3.5" /> Mode Aman Ibadah Aktif — Impor masuk ke Schedule &amp; Preview tanpa mengganggu Live.
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-violet-300" /> Hasil konversi tersimpan lokal &amp; siap tayang offline di Proyektor HDMI.
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Batal
            </Button>

            {result && contentKind === 'song' && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={saving || includedCount === 0}
                onClick={() => void handleConfirmImport('song_library')}
              >
                <Music2 className="h-3.5 w-3.5" /> Simpan ke Lagu &amp; Schedule
              </Button>
            )}

            {result && (
              <>
                <Button
                  type="button"
                  variant="live"
                  size="sm"
                  disabled={saving || includedCount === 0}
                  onClick={() => void handleConfirmImport('schedule')}
                >
                  <Check className="h-3.5 w-3.5" />
                  {saving ? 'Menyimpan...' : `Masuk Schedule & Preview (${includedCount} Slide)`}
                </Button>

                {!safeLiveGuardActive && (
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    disabled={saving || includedCount === 0}
                    onClick={() => void handleConfirmImport('live')}
                  >
                    <Send className="h-3.5 w-3.5" /> Langsung Go Live
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
