import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Eye,
  Layers,
  Play,
  Radio,
  RefreshCw,
  Save,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Type,
  Upload,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import type { LyricsDisplayMode, SlideContent, WorshipTheme } from '@/src/types';
import { SlideCanvas } from '@/src/components/SlideCanvas';
import { generateSlidesFromLyrics } from '@/src/utils/dynamicLyrics';
import {
  generateOfflineMotionThemes,
  OFFLINE_MOODS,
  type OfflineArchitectureId,
  type OfflineMoodId,
} from '@/src/utils/offlineMotionGenerator';
import {
  downloadThemeJsonFile,
  exportThemesPackToJson,
  exportThemeToJson,
  parseImportedThemesJson,
} from '@/src/utils/themePortability';
import {
  BUILT_IN_WORSHIP_THEMES,
  MOTION_BACKDROP_PRESETS,
  MOTION_LYRIC_LAYOUT_OPTIONS,
  TEXT_ANIMATION_OPTIONS,
  TEXT_EFFECT_OPTIONS,
} from '@/src/utils/worshipThemes';

interface AiThemeStudioModalProps {
  open: boolean;
  onClose: () => void;
  onSaveTheme: (theme: WorshipTheme, applyAsDefaultAll?: boolean) => Promise<void> | void;
  onApplyPreview: (theme: WorshipTheme) => void;
  onApplyLive: (theme: WorshipTheme) => void;
  onEditManual?: (theme: WorshipTheme) => void;
  onOpenChatbotAi?: () => void;
}

const DEFAULT_SAMPLE_LYRICS = 'MERASAKAN HADIRAT TUHAN\nDI TEMPAT INI';

const QUICK_SAMPLE_SNIPPETS = [
  { label: 'Tuhan Allah Hadir', text: 'Tuhan Allah Hadir\nPada Saat Ini' },
  { label: 'Hadirat Tuhan', text: 'MERASAKAN HADIRAT TUHAN\nDI TEMPAT INI' },
  { label: 'Hadirnya Kasih', text: 'HADIRNYA KASIH-MU\nMENGUATKAN JIWAKU' },
  { label: 'Kuduslah Tuhan', text: 'KUDUS KUDUSLAH TUHAN\nSEMESTA ALAM' },
];

const QUICK_STYLE_CHIPS: Array<{
  id: OfflineArchitectureId | 'all';
  label: string;
  badge?: string;
  sample?: string;
}> = [
  { id: 'all', label: 'Semua Gaya (4 Berbeda)' },
  {
    id: 'cathedral_modern',
    label: 'Katedral Neo-Gotik',
    badge: 'Baru',
    sample: 'KUDUS KUDUSLAH TUHAN\nSEMESTA ALAM',
  },
  {
    id: 'concert_kinetic_echo',
    label: 'Gema Konser LED',
    badge: 'Baru',
    sample: 'YESUS RAJA SEGALA RAJA\nBERKUASA SELAMANYA',
  },
  {
    id: 'editorial_daylight_minimal',
    label: 'Minimalis Studio',
    badge: 'Baru',
    sample: 'KASIH SETIA-MU\nTAK PERNAH BERUBAH',
  },
  {
    id: 'celestial_script',
    label: 'Skrip Awan Surgawi',
    sample: 'Tuhan Allah Hadir\nPada Saat Ini',
  },
  {
    id: 'blockbuster_poster',
    label: 'Poster Hadirat Awan',
    sample: 'MERASAKAN HADIRAT TUHAN',
  },
  {
    id: 'brush_swoosh',
    label: 'Kuas Senja Swoosh',
    sample: 'HADIRNYA KASIH-MU\nMENGUATKAN JIWAKU',
  },
  { id: 'swiss_architectural', label: 'Arsitektur Swiss' },
  { id: 'editorial_liturgical', label: 'Editorial Liturgi' },
  { id: 'concert_monolith', label: 'Monolit Konser' },
  { id: 'broadcast_blueprint', label: 'Cetak Biru Pujian' },
];

const INITIAL_DISPLAY_MODE: LyricsDisplayMode = 'double_line';

export function AiThemeStudioModal({
  open,
  onClose,
  onSaveTheme,
  onApplyPreview,
  onApplyLive,
  onEditManual,
  onOpenChatbotAi,
}: AiThemeStudioModalProps) {
  const [architecture, setArchitecture] = useState<OfflineArchitectureId | 'all'>('all');
  const [mood, setMood] = useState<OfflineMoodId>('auto');
  const [displayMode, setDisplayMode] = useState<LyricsDisplayMode>(INITIAL_DISPLAY_MODE);
  const [sampleLyrics, setSampleLyrics] = useState(DEFAULT_SAMPLE_LYRICS);
  const [seed, setSeed] = useState<number>(20261211);
  const [variants, setVariants] = useState<WorshipTheme[]>(() =>
    generateOfflineMotionThemes({
      architecture: 'all',
      mood: 'auto',
      displayMode: INITIAL_DISPLAY_MODE,
      songContext: DEFAULT_SAMPLE_LYRICS,
      seed: 20261211,
      count: 4,
    })
  );
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [previewSlideIdx, setPreviewSlideIdx] = useState(0);
  const [animNonce, setAnimNonce] = useState(1);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const safeSelectedIdx = Math.min(selectedIdx, Math.max(0, variants.length - 1));
  const activeTheme = variants[safeSelectedIdx] || variants[0];

  const regenerateOffline = (opts?: {
    nextArch?: OfflineArchitectureId | 'all';
    nextMood?: OfflineMoodId;
    nextDisplay?: LyricsDisplayMode;
    nextLyrics?: string;
    nextSeed?: number;
  }) => {
    const a = opts?.nextArch ?? architecture;
    const m = opts?.nextMood ?? mood;
    const d = opts?.nextDisplay ?? displayMode;
    const l = opts?.nextLyrics ?? sampleLyrics;
    const s = opts?.nextSeed ?? seed + 137;
    setSeed(s);
    setErrorMessage(null);
    const nextList = generateOfflineMotionThemes({
      architecture: a,
      mood: m,
      displayMode: d,
      songContext: l,
      seed: s,
      count: 4,
    });
    setVariants(nextList);
    setSelectedIdx(0);
    setPreviewSlideIdx(0);
    setAnimNonce((n) => n + 1);
  };

  const generatedPreviewSlides = useMemo<SlideContent[]>(() => {
    if (!activeTheme) return [];
    const cleaned = (sampleLyrics || DEFAULT_SAMPLE_LYRICS).trim() || DEFAULT_SAMPLE_LYRICS;
    const sliced = generateSlidesFromLyrics(
      cleaned,
      activeTheme.typography.displayMode || displayMode,
      activeTheme.typography.longTextPolicy || 'shrink_then_split'
    );
    const baseList =
      sliced.length > 0
        ? sliced
        : [
            {
              id: 'preview-fallback-0',
              label: 'Preview Tema Motion',
              text: cleaned,
              lines: cleaned.split('\n').map((s) => s.trim()).filter(Boolean),
            },
          ];

    return baseList.map((sl, idx) => ({
      ...sl,
      id: `motion-studio-${activeTheme.id}-${idx}`,
      label: sl.label || 'Preview Tema Motion',
      backgroundType: activeTheme.backgroundType,
      motionPreset: activeTheme.motionPreset,
      customMotionPalette: activeTheme.customMotionPalette,
      backgroundColor: activeTheme.backgroundColor,
    }));
  }, [activeTheme, displayMode, sampleLyrics]);

  useEffect(() => {
    if (previewSlideIdx >= generatedPreviewSlides.length) {
      setPreviewSlideIdx(0);
    }
  }, [generatedPreviewSlides.length, previewSlideIdx]);

  const activePreviewSlide = generatedPreviewSlides[previewSlideIdx] || generatedPreviewSlides[0] || null;
  const nextPreviewSlideText =
    generatedPreviewSlides[previewSlideIdx + 1]?.text || activePreviewSlide?.nextLinePreview || '';

  const animLabel = useMemo(() => {
    const found = TEXT_ANIMATION_OPTIONS.find((a) => a.id === activeTheme?.typography.textAnimation);
    return found?.label || activeTheme?.typography.textAnimation || 'Clip Reveal';
  }, [activeTheme]);

  const effectLabel = useMemo(() => {
    const found = TEXT_EFFECT_OPTIONS.find((e) => e.id === activeTheme?.typography.textEffect);
    return found?.label || activeTheme?.typography.textEffect || 'Bersih';
  }, [activeTheme]);

  const layoutLabel = useMemo(() => {
    const found = MOTION_LYRIC_LAYOUT_OPTIONS.find((l) => l.id === activeTheme?.typography.motionLyricStyle);
    return found?.label || activeTheme?.typography.motionLyricStyle || 'Standar';
  }, [activeTheme]);

  const presetLabel = useMemo(() => {
    if (activeTheme?.customMotionPalette) return 'Palet Strata Matte';
    const found = MOTION_BACKDROP_PRESETS.find((p) => p.id === activeTheme?.motionPreset);
    return found?.label || activeTheme?.motionPreset || 'Motion Preset';
  }, [activeTheme]);

  if (!open || !activeTheme) return null;

  const handleSave = async (applyDefault: boolean) => {
    setSaving(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      await onSaveTheme(activeTheme, applyDefault);
      setStatusMessage(
        applyDefault
          ? `Tema "${activeTheme.name}" tersimpan & dijadikan Default Semua Lagu.`
          : `Tema "${activeTheme.name}" tersimpan ke Galeri Tema & Motion Lyric.`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleExportSingle = () => {
    const json = exportThemeToJson(activeTheme);
    downloadThemeJsonFile(activeTheme.name, json);
    setStatusMessage(`Tema "${activeTheme.name}" berhasil diekspor ke JSON.`);
  };

  const handleExportAll = () => {
    const json = exportThemesPackToJson(variants);
    downloadThemeJsonFile(`paket-motion-${variants.length}-tema`, json);
    setStatusMessage(`${variants.length} variasi tema berhasil diekspor sebagai paket JSON.`);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseImportedThemesJson(text);
      setVariants(imported);
      setSelectedIdx(0);
      setPreviewSlideIdx(0);
      setErrorMessage(null);
      setAnimNonce((n) => n + 1);
      setStatusMessage(`${imported.length} tema berhasil dimuat dari file JSON.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'File JSON tema tidak valid.');
    }
  };

  const handleSelectStyleChip = (chip: (typeof QUICK_STYLE_CHIPS)[number]) => {
    const nextLyrics = chip.sample || sampleLyrics;
    setArchitecture(chip.id);
    if (chip.sample) {
      setSampleLyrics(chip.sample);
    }
    regenerateOffline({
      nextArch: chip.id,
      nextLyrics,
      nextSeed: seed + 53,
    });
  };

  const handleDisplayModeChange = (nextMode: LyricsDisplayMode) => {
    setDisplayMode(nextMode);
    setVariants((prev) =>
      prev.map((t) => ({
        ...t,
        typography: {
          ...t.typography,
          displayMode: nextMode,
        },
      }))
    );
    setPreviewSlideIdx(0);
    setAnimNonce((n) => n + 1);
  };

  const modalContent = (
    <div className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-6xl max-h-[90dvh] rounded-3xl gw-glass-panel border border-violet-400/35 shadow-[0_24px_80px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-violet-400/20 bg-gradient-to-r from-[#19103c]/95 via-[#120b2d]/95 to-[#0b152a]/95 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-500 flex items-center justify-center shadow-[0_0_24px_rgba(16,185,129,0.45)] shrink-0">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-display font-bold text-white flex flex-wrap items-center gap-2">
                <span>Generator Tema Motion Offline</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/20 text-emerald-200 border border-emerald-400/35">
                  <Zap className="w-3 h-3" />
                  100% Offline Instan • {BUILT_IN_WORSHIP_THEMES.length} Tema Bawaan
                </span>
              </h2>
              <p className="text-[11px] text-violet-200/75 truncate">
                Rancang 4 variasi tema Motion Lyric modern instan tanpa internet — bebas error, kontras proyektor tajam.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onOpenChatbotAi && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenChatbotAi();
                }}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-violet-500/15 hover:bg-violet-500/25 border border-violet-400/30 text-[11px] font-semibold text-violet-100 transition"
              >
                <Wand2 className="w-3.5 h-3.5 text-violet-300" />
                Chatbot AI
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-violet-200 hover:text-white transition"
              title="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Panel: Offline Controls */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            {/* Signature & Architecture Style Picker */}
            <div className="p-3.5 rounded-2xl bg-[#0D0822]/85 border border-violet-400/20 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-violet-200/80 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-emerald-300" />
                  10 Gaya Arsitektur Motion Modern
                </span>
                <button
                  type="button"
                  onClick={() => regenerateOffline({ nextSeed: Date.now() })}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/35 text-[11px] font-semibold text-white transition"
                >
                  <Shuffle className="w-3 h-3" />
                  Acak 4 Baru
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_STYLE_CHIPS.map((chip) => {
                  const active = architecture === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => handleSelectStyleChip(chip)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition ${
                        active
                          ? 'bg-emerald-500/25 border-emerald-300/75 text-white shadow-[0_0_12px_rgba(16,185,129,0.28)]'
                          : 'bg-[#120b2d]/80 border-violet-400/20 text-violet-200/80 hover:border-violet-400/50 hover:text-white'
                      }`}
                    >
                      <span>{chip.label}</span>
                      {chip.badge && (
                        <span className="px-1.5 py-0.2 rounded bg-amber-400/20 text-amber-200 text-[9px] font-bold uppercase">
                          {chip.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-violet-300/80 mb-1">
                    Suasana Warna (Mood)
                  </label>
                  <select
                    value={mood}
                    onChange={(e) => {
                      const val = e.target.value as OfflineMoodId;
                      setMood(val);
                      regenerateOffline({ nextMood: val, nextSeed: seed + 19 });
                    }}
                    className="w-full px-2.5 py-2 rounded-xl bg-[#150E36] border border-violet-400/25 text-xs text-white focus:outline-none focus:border-emerald-400"
                  >
                    <option value="auto">Otomatis dari Lirik</option>
                    {OFFLINE_MOODS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-violet-300/80 mb-1">
                    Mode Baris Proyektor
                  </label>
                  <select
                    value={displayMode}
                    onChange={(e) => handleDisplayModeChange(e.target.value as LyricsDisplayMode)}
                    className="w-full px-2.5 py-2 rounded-xl bg-[#150E36] border border-violet-400/25 text-xs text-white focus:outline-none focus:border-emerald-400"
                  >
                    <option value="double_line">2 Baris Seimbang</option>
                    <option value="single_line">1 Baris Besar</option>
                    <option value="progressive">Progresif (Aktif + Berikut)</option>
                    <option value="two_words_progressive">2 Kata Progresif</option>
                    <option value="paragraph">Paragraf Penuh</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-[10px] font-semibold uppercase tracking-wider text-violet-300/80 flex items-center gap-1">
                    <Type className="w-3 h-3" />
                    Teks Contoh Preview
                  </label>
                  <div className="flex flex-wrap gap-1">
                    {QUICK_SAMPLE_SNIPPETS.map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() => {
                          setSampleLyrics(s.text);
                          setPreviewSlideIdx(0);
                          setAnimNonce((n) => n + 1);
                        }}
                        className="px-1.5 py-0.5 rounded-md bg-white/5 hover:bg-violet-500/25 border border-white/10 text-[9.5px] text-violet-200 transition"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  value={sampleLyrics}
                  onChange={(e) => {
                    setSampleLyrics(e.target.value);
                    setPreviewSlideIdx(0);
                  }}
                  rows={2}
                  placeholder="Ketik 1-3 baris lirik untuk uji tampilan proyektor..."
                  className="w-full px-3 py-2 rounded-xl bg-[#150E36] border border-violet-400/25 text-xs text-white focus:outline-none focus:border-emerald-400 resize-none"
                />
              </div>

              <button
                type="button"
                onClick={() => regenerateOffline({ nextSeed: Date.now() })}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-xs font-bold text-white shadow-[0_0_20px_rgba(16,185,129,0.35)] transition"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Generate 4 Tema Motion Offline Instan
              </button>
            </div>

            {/* Active Theme Technical Breakdown */}
            <div className="p-3.5 rounded-2xl bg-[#0D0822]/85 border border-violet-400/20 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-violet-300/75">
                    Spesifikasi Tema Terpilih
                  </div>
                  <div className="text-sm font-display font-bold text-white truncate">
                    {activeTheme.name}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAnimNonce((n) => n + 1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white transition shrink-0"
                  title="Putar ulang animasi masuk teks"
                >
                  <Play className="w-3 h-3" />
                  Ulangi Animasi
                </button>
              </div>
              <p className="text-[11px] text-violet-200/75 leading-relaxed">{activeTheme.description}</p>
              <div className="grid grid-cols-2 gap-1.5 pt-1 text-[10.5px]">
                <div className="px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10">
                  <span className="text-violet-300/70 block text-[9.5px] uppercase">Font</span>
                  <span className="text-white font-semibold truncate block">{activeTheme.typography.fontFamily}</span>
                </div>
                <div className="px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10">
                  <span className="text-violet-300/70 block text-[9.5px] uppercase">Animasi</span>
                  <span className="text-white font-semibold truncate block">{animLabel}</span>
                </div>
                <div className="px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10">
                  <span className="text-violet-300/70 block text-[9.5px] uppercase">Efek Teks</span>
                  <span className="text-white font-semibold truncate block">{effectLabel}</span>
                </div>
                <div className="px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10">
                  <span className="text-violet-300/70 block text-[9.5px] uppercase">Tata Letak &amp; Latar</span>
                  <span className="text-white font-semibold truncate block">
                    {layoutLabel} • {presetLabel}
                  </span>
                </div>
              </div>
            </div>

            {/* JSON Import / Export */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportSingle}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#150E36] hover:bg-violet-500/20 border border-violet-400/25 text-[11px] font-semibold text-violet-100 transition"
              >
                <Download className="w-3.5 h-3.5" />
                Ekspor Tema
              </button>
              <button
                type="button"
                onClick={handleExportAll}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#150E36] hover:bg-violet-500/20 border border-violet-400/25 text-[11px] font-semibold text-violet-100 transition"
              >
                <Download className="w-3.5 h-3.5" />
                Ekspor 4 Paket
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportJson}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#150E36] hover:bg-violet-500/20 border border-violet-400/25 text-[11px] font-semibold text-violet-100 transition"
              >
                <Upload className="w-3.5 h-3.5" />
                Impor JSON
              </button>
            </div>
          </div>

          {/* Right Panel: Live 16:9 Stage + 4 Variant Cards + Actions */}
          <div className="lg:col-span-7 flex flex-col gap-3">
            {errorMessage && (
              <div className="px-3.5 py-2 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-100">
                {errorMessage}
              </div>
            )}

            {/* Main 16:9 Live Preview */}
            <div className="rounded-2xl overflow-hidden border border-violet-400/35 bg-black shadow-[0_14px_40px_rgba(0,0,0,0.6)]">
              <div className="px-3 py-2 bg-[#120b2d]/95 border-b border-violet-400/20 flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-semibold text-violet-100 truncate">
                    Preview Proyektor 16:9 — {activeTheme.name}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {generatedPreviewSlides.length > 1 && (
                    <div className="inline-flex items-center gap-1 bg-white/10 rounded-lg px-1.5 py-0.5 text-[10px] text-white">
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewSlideIdx((i) => Math.max(0, i - 1));
                          setAnimNonce((n) => n + 1);
                        }}
                        disabled={previewSlideIdx <= 0}
                        className="p-0.5 disabled:opacity-35 hover:text-cyan-300"
                        title="Slide Sebelumnya"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono">
                        {previewSlideIdx + 1}/{generatedPreviewSlides.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewSlideIdx((i) => Math.min(generatedPreviewSlides.length - 1, i + 1));
                          setAnimNonce((n) => n + 1);
                        }}
                        disabled={previewSlideIdx >= generatedPreviewSlides.length - 1}
                        className="p-0.5 disabled:opacity-35 hover:text-cyan-300"
                        title="Slide Berikutnya"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  <span className="text-[10px] font-mono text-violet-300/80">
                    {activeTheme.typography.displayMode.replace(/_/g, ' ')}
                  </span>
                </div>
              </div>
              <div className="relative aspect-video w-full bg-black">
                {activePreviewSlide && (
                  <SlideCanvas
                    slide={activePreviewSlide}
                    nextSlideText={nextPreviewSlideText}
                    typography={activeTheme.typography}
                    fallbackBackgroundType={activeTheme.backgroundType}
                    fallbackMotionPreset={activeTheme.motionPreset}
                    fallbackCustomMotionPalette={activeTheme.customMotionPalette}
                    fallbackBackgroundColor={activeTheme.backgroundColor}
                    animationNonce={animNonce}
                    animateBackdrop
                  />
                )}
              </div>
            </div>

            {/* 4 Generated Variant Thumbnails */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold uppercase tracking-wider text-violet-200/80 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-300" />
                  Pilih Salah Satu dari {variants.length} Variasi Tema Offline
                </span>
                <span className="text-[10.5px] text-violet-300/75">
                  Klik kartu untuk ganti preview &amp; putar animasi
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {variants.map((variant, idx) => {
                  const selected = idx === safeSelectedIdx;
                  const cardLines = (sampleLyrics || DEFAULT_SAMPLE_LYRICS)
                    .split('\n')
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .slice(0, 2);
                  const cardSlide: SlideContent = {
                    id: `thumb-${variant.id}`,
                    label: 'Preview',
                    text: cardLines.join('\n') || 'TUHAN ALLAH HADIR',
                    lines: cardLines.length > 0 ? cardLines : ['TUHAN ALLAH HADIR'],
                    backgroundType: variant.backgroundType,
                    motionPreset: variant.motionPreset,
                    customMotionPalette: variant.customMotionPalette,
                    backgroundColor: variant.backgroundColor,
                  };
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => {
                        setSelectedIdx(idx);
                        setPreviewSlideIdx(0);
                        setAnimNonce((n) => n + 1);
                      }}
                      className={`group rounded-2xl overflow-hidden border text-left transition ${
                        selected
                          ? 'border-emerald-400 ring-2 ring-emerald-400/35 bg-[#19103c]'
                          : 'border-violet-400/20 bg-[#0D0822]/85 hover:border-violet-400/55'
                      }`}
                    >
                      <div className="relative aspect-video w-full overflow-hidden bg-black">
                        <SlideCanvas
                          slide={cardSlide}
                          typography={variant.typography}
                          fallbackBackgroundType={variant.backgroundType}
                          fallbackMotionPreset={variant.motionPreset}
                          fallbackCustomMotionPalette={variant.customMotionPalette}
                          fallbackBackgroundColor={variant.backgroundColor}
                          scale={0.13}
                          thumbnailMode
                          animateBackdrop={false}
                        />
                        {selected && (
                          <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-emerald-400 text-slate-950 flex items-center justify-center shadow">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </div>
                        )}
                      </div>
                      <div className="p-2">
                        <div className="text-[11px] font-bold text-white truncate">{variant.name}</div>
                        <div className="text-[9.5px] text-violet-300/80 truncate">
                          {variant.typography.fontFamily} • {(variant.typography.textAnimation || 'fade').replace(/_/g, ' ')}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {statusMessage && (
              <div className="px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-100 flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>{statusMessage}</span>
              </div>
            )}

            {/* Action Bar */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onApplyPreview(activeTheme);
                  setStatusMessage(`Tema "${activeTheme.name}" diterapkan ke Preview.`);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#19103c] hover:bg-violet-500/25 border border-violet-400/35 text-xs font-semibold text-white transition"
              >
                <Eye className="w-3.5 h-3.5 text-cyan-300" />
                Terapkan ke Preview
              </button>
              <button
                type="button"
                onClick={() => {
                  onApplyLive(activeTheme);
                  setStatusMessage(`Tema "${activeTheme.name}" ditayangkan ke Live Proyektor.`);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-xs font-bold text-white shadow-[0_0_16px_rgba(225,29,72,0.35)] transition"
              >
                <Radio className="w-3.5 h-3.5" />
                Tayangkan Live
              </button>
              {onEditManual && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEditManual(activeTheme);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-violet-100 transition"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Ubah Manual
                </button>
              )}
              <div className="flex-1" />
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-bold text-white transition disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                Simpan ke Galeri
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-xs font-bold text-white shadow-[0_0_18px_rgba(16,185,129,0.35)] transition disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                Simpan &amp; Default Semua Lagu
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
