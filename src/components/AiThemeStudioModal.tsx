import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Download,
  Edit3,
  Layers,
  Play,
  RefreshCw,
  Save,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Tv,
  X,
} from 'lucide-react';
import { SlideCanvas } from '@/src/components/SlideCanvas';
import type { LyricsDisplayMode, SlideContent, WorshipTheme } from '@/src/types';
import {
  downloadThemeJsonFile,
  exportThemeToJson,
} from '@/src/utils/themePortability';
import {
  generateOfflineMotionThemes,
  type OfflineColorMood,
  type OfflineMotionArchitecture,
} from '@/src/utils/offlineMotionGenerator';
import {
  TEXT_ANIMATION_OPTIONS,
  TEXT_EFFECT_OPTIONS,
} from '@/src/utils/worshipThemes';

interface AiThemeStudioModalProps {
  open: boolean;
  onClose: () => void;
  onSaveTheme: (theme: WorshipTheme, applyAsDefaultAllSongs: boolean) => Promise<void> | void;
  onApplyPreview?: (theme: WorshipTheme) => void;
  onApplyLive?: (theme: WorshipTheme) => void;
  onEditManual?: (theme: WorshipTheme) => void;
  onOpenChatbotAi?: () => void;
}

const ARCHITECTURES: Array<{ id: OfflineMotionArchitecture; label: string }> = [
  { id: 'all', label: 'Campur 4 Gaya Unik' },
  { id: 'swiss_architectural', label: 'Swiss Arsitektur' },
  { id: 'editorial_serif', label: 'Liturgi Editorial' },
  { id: 'kinetic_stage', label: 'Kinetik Panggung' },
  { id: 'topographic_calm', label: 'Kontur Teduh' },
  { id: 'broadcast_clean', label: 'Siaran Presisi' },
];

const MOODS: Array<{ id: OfflineColorMood; label: string; swatch: string }> = [
  { id: 'auto', label: 'Otomatis Beragam', swatch: 'linear-gradient(135deg, #0f766e, #4338ca, #b45309)' },
  { id: 'gelap_elegan', label: 'Gelap Arsitektural', swatch: 'linear-gradient(135deg, #0b1116, #1e293b)' },
  { id: 'hangat_khidmat', label: 'Hangat Liturgi', swatch: 'linear-gradient(135deg, #2b130c, #9a3412)' },
  { id: 'alam_teduh', label: 'Alam Teduh Pinus', swatch: 'linear-gradient(135deg, #071712, #059669)' },
  { id: 'cerah_energi', label: 'Kobalt Dinamis', swatch: 'linear-gradient(135deg, #071326, #2563eb)' },
  { id: 'monokrom_tajam', label: 'Monokrom Grafit', swatch: 'linear-gradient(135deg, #09090b, #3f3f46)' },
];

export const AiThemeStudioModal: React.FC<AiThemeStudioModalProps> = ({
  open,
  onClose,
  onSaveTheme,
  onApplyPreview,
  onApplyLive,
  onEditManual,
}) => {
  const [architecture, setArchitecture] = useState<OfflineMotionArchitecture>('all');
  const [mood, setMood] = useState<OfflineColorMood>('auto');
  const [displayMode, setDisplayMode] = useState<LyricsDisplayMode>('double_line');
  const [textAlign, setTextAlign] = useState<'left' | 'center' | 'right' | 'auto'>('auto');
  const [songContext, setSongContext] = useState('');
  const [seed, setSeed] = useState<number>(() => Date.now());
  const [variants, setVariants] = useState<WorshipTheme[]>(() =>
    generateOfflineMotionThemes({ seed: 202612, count: 4 })
  );
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [hoveredVariantIdx, setHoveredVariantIdx] = useState<number | null>(null);
  const [hoverNonces, setHoverNonces] = useState<Record<number, number>>({});
  const [sampleLyrics, setSampleLyrics] = useState('YESUS KAU KEKUATAN\nDI HIDUPKU SELAMANYA');
  const [animationNonce, setAnimationNonce] = useState(0);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savingAll, setSavingAll] = useState(false);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<string | null>(null);

  const regenerateBatch = useCallback(
    (nextSeed?: number, nextArch?: OfflineMotionArchitecture, nextMood?: OfflineColorMood, nextMode?: LyricsDisplayMode, nextAlign?: 'left' | 'center' | 'right' | 'auto', nextContext?: string) => {
      const s = nextSeed ?? Math.floor(Date.now() + Math.random() * 100000);
      setSeed(s);
      const batch = generateOfflineMotionThemes({
        architecture: nextArch ?? architecture,
        mood: nextMood ?? mood,
        displayMode: nextMode ?? displayMode,
        textAlign: (nextAlign ?? textAlign) === 'auto' ? undefined : (nextAlign ?? textAlign) as 'left' | 'center' | 'right',
        songContext: nextContext ?? songContext,
        seed: s,
        count: 4,
      });
      setVariants(batch);
      setSelectedIndex(0);
      setSavedIds({});
      setAnimationNonce((n) => n + 1);
      setNotice(null);
    },
    [architecture, mood, displayMode, textAlign, songContext]
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const activeTheme = variants[selectedIndex] || variants[0];

  const previewSlide: SlideContent = useMemo(() => {
    const rawLines = sampleLyrics
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const lines = rawLines.length > 0 ? rawLines : ['YESUS KAU KEKUATAN', 'DI HIDUPKU SELAMANYA'];
    return {
      id: `offline-gen-preview-${seed}-${selectedIndex}`,
      label: 'Preview Motion Offline',
      text: lines.join('\n'),
      lines,
      backgroundType: 'motion',
      motionPreset: activeTheme?.motionPreset,
      customMotionPalette: activeTheme?.customMotionPalette,
      backgroundColor: activeTheme?.backgroundColor,
    };
  }, [sampleLyrics, seed, selectedIndex, activeTheme]);

  if (!open) return null;

  const handleSaveOne = async (theme: WorshipTheme, applyDefault: boolean) => {
    setSavingId(theme.id);
    try {
      await onSaveTheme(theme, applyDefault);
      setSavedIds((prev) => ({ ...prev, [theme.id]: true }));
      setNotice(
        applyDefault
          ? `"${theme.name}" disimpan & dijadikan tema default semua lagu.`
          : `"${theme.name}" berhasil disimpan ke Tema & Motion Lyric.`
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveAll = async () => {
    setSavingAll(true);
    try {
      for (const variant of variants) {
        if (!savedIds[variant.id]) {
          await onSaveTheme(variant, false);
        }
      }
      const nextSaved: Record<string, boolean> = {};
      variants.forEach((v) => {
        nextSaved[v.id] = true;
      });
      setSavedIds(nextSaved);
      setNotice(`${variants.length} tema Motion offline berhasil ditambahkan ke galeri tema.`);
    } finally {
      setSavingAll(false);
    }
  };

  const animLabel =
    TEXT_ANIMATION_OPTIONS.find((a) => a.id === activeTheme?.typography.textAnimation)?.label ||
    activeTheme?.typography.textAnimation ||
    '';
  const effectLabel =
    TEXT_EFFECT_OPTIONS.find((e) => e.id === activeTheme?.typography.textEffect)?.label ||
    activeTheme?.typography.textEffect ||
    '';

  const modalNode = (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/82 p-3 sm:p-4">
      <div className="w-full max-w-6xl max-h-[93vh] gw-glass-panel border border-violet-400/25 rounded-2xl flex flex-col overflow-hidden text-white">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-violet-400/20 flex flex-wrap items-center justify-between gap-3 bg-[#100A24]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-teal-600/85 border border-teal-300/35 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white truncate">
                Generator Tema Motion Offline · Tanpa Glow
              </h2>
              <p className="text-[11px] text-violet-200/75 truncate">
                100% offline &amp; ringan — menciptakan gaya tipografi &amp; gerak modern unik bebas efek glow menyilaukan
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => regenerateBatch()}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white whitespace-nowrap transition-colors cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" /> Acak 4 Gaya Baru
            </button>
            <button
              type="button"
              disabled={savingAll}
              onClick={() => void handleSaveAll()}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-emerald-400/40 bg-emerald-600/20 hover:bg-emerald-600/35 text-xs font-semibold text-emerald-100 whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50"
            >
              <Layers className="w-3.5 h-3.5" /> {savingAll ? 'Menyimpan...' : 'Simpan Semua (4)'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup generator tema motion offline"
              className="p-1.5 rounded-lg text-violet-300/70 hover:text-white hover:bg-violet-500/20 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Notice Bar */}
        {notice && (
          <div className="px-5 py-2 border-b border-emerald-400/25 bg-emerald-500/15 text-xs text-emerald-100 flex items-center justify-between gap-2">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-[11px] underline opacity-80 hover:opacity-100"
            >
              Tutup
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 sm:p-5">
          {/* Left Column: Controls + 4 Variant Cards */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            {/* Control Deck */}
            <div className="rounded-xl border border-violet-400/20 bg-[#140E2C]/85 p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-teal-300" /> Parameter Desain Motion
                </span>
                <span className="text-[10px] font-mono text-violet-200/70">Offline · Cepat</span>
              </div>

              <div>
                <label className="block text-[11px] text-violet-200/75 mb-1">
                  Arsitektur &amp; Kepribadian Gerak
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {ARCHITECTURES.map((arch) => {
                    const active = architecture === arch.id;
                    return (
                      <button
                        key={arch.id}
                        type="button"
                        onClick={() => {
                          setArchitecture(arch.id);
                          regenerateBatch(undefined, arch.id);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap border transition-colors cursor-pointer ${
                          active
                            ? 'bg-violet-600 border-violet-400 text-white'
                            : 'bg-[#0D0822]/85 border-violet-400/20 text-violet-200/80 hover:text-white'
                        }`}
                      >
                        {arch.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-violet-200/75 mb-1">
                  Nuansa Palet Warna (Matte &amp; Jernih)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {MOODS.map((m) => {
                    const active = mood === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setMood(m.id);
                          regenerateBatch(undefined, undefined, m.id);
                        }}
                        className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[10px] font-medium border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-violet-600/35 border-violet-400 text-white'
                            : 'bg-[#0D0822]/85 border-violet-400/20 text-violet-200/80 hover:text-white'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-sm shrink-0 border border-white/25"
                          style={{ background: m.swatch }}
                        />
                        <span className="truncate">{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-violet-200/75 mb-1">Mode Baris</label>
                  <select
                    value={displayMode}
                    onChange={(e) => {
                      const val = e.target.value as LyricsDisplayMode;
                      setDisplayMode(val);
                      regenerateBatch(undefined, undefined, undefined, val);
                    }}
                    className="w-full h-8 px-2 rounded-lg bg-[#0D0822] border border-violet-400/25 text-xs text-white"
                  >
                    <option value="double_line">2 Baris Seimbang</option>
                    <option value="single_line">1 Baris Besar</option>
                    <option value="progressive">Progresif 2-Baris</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-violet-200/75 mb-1">Perataan</label>
                  <select
                    value={textAlign}
                    onChange={(e) => {
                      const val = e.target.value as 'left' | 'center' | 'right' | 'auto';
                      setTextAlign(val);
                      regenerateBatch(undefined, undefined, undefined, undefined, val);
                    }}
                    className="w-full h-8 px-2 rounded-lg bg-[#0D0822] border border-violet-400/25 text-xs text-white"
                  >
                    <option value="auto">Otomatis Sesuai Gaya</option>
                    <option value="center">Rata Tengah</option>
                    <option value="left">Rata Kiri</option>
                    <option value="right">Rata Kanan</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-violet-200/75 mb-1">
                  Topik Lagu / Kata Kunci Nuansa (Opsional)
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={songContext}
                    onChange={(e) => setSongContext(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') regenerateBatch();
                    }}
                    placeholder="Misal: Sukacita, Kasih Bapa, Ibadah Raya..."
                    className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[#0D0822] border border-violet-400/25 text-xs text-white placeholder:text-violet-300/40"
                  />
                  <button
                    type="button"
                    onClick={() => regenerateBatch()}
                    className="h-8 px-3 rounded-lg bg-[#22194A] hover:bg-violet-600 border border-violet-400/25 text-xs font-medium text-white whitespace-nowrap cursor-pointer"
                  >
                    Buat
                  </button>
                </div>
              </div>
            </div>

            {/* 4 Distinct Generated Variants */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-violet-200/80">
                <span>Pilih Hasil Variasi ({variants.length} Gaya Berbeda)</span>
                <button
                  type="button"
                  onClick={() => regenerateBatch()}
                  className="inline-flex items-center gap-1 text-teal-300 hover:text-white cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Ulangi Semua
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {variants.map((variant, idx) => {
                  const isSelected = idx === selectedIndex;
                  const isSaved = Boolean(savedIds[variant.id]);
                  return (
                    <div
                      key={variant.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setSelectedIndex(idx);
                        setAnimationNonce((n) => n + 1);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedIndex(idx);
                          setAnimationNonce((n) => n + 1);
                        }
                      }}
                      onMouseEnter={() => {
                        setHoveredVariantIdx(idx);
                        setHoverNonces((prev) => ({ ...prev, [idx]: (prev[idx] || 0) + 1 }));
                      }}
                      onMouseLeave={() => setHoveredVariantIdx((cur) => (cur === idx ? null : cur))}
                      className={`rounded-xl border overflow-hidden text-left transition-colors cursor-pointer bg-[#140E2C]/90 ${
                        isSelected
                          ? 'border-teal-400 ring-1 ring-teal-400/50'
                          : 'border-violet-400/20 hover:border-violet-400/55'
                      }`}
                    >
                      <div className="aspect-video w-full bg-black relative overflow-hidden pointer-events-none">
                        <SlideCanvas
                          slide={{
                            id: `var-thumb-${variant.id}`,
                            label: variant.name,
                            text: 'YESUS KAU KEKUATAN\nDI HIDUPKU',
                            lines: ['YESUS KAU KEKUATAN', 'DI HIDUPKU'],
                            backgroundType: 'motion',
                            motionPreset: variant.motionPreset,
                            customMotionPalette: variant.customMotionPalette,
                            backgroundColor: variant.backgroundColor,
                          }}
                          fallbackBackgroundType="motion"
                          fallbackMotionPreset={variant.motionPreset}
                          fallbackCustomMotionPalette={variant.customMotionPalette}
                          fallbackBackgroundColor={variant.backgroundColor}
                          typography={variant.typography}
                          animationNonce={hoverNonces[idx] || 0}
                          animateBackdrop={hoveredVariantIdx === idx}
                          thumbnailMode={true}
                          scale={0.13}
                        />
                        {isSaved && (
                          <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 rounded bg-emerald-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                            <Check className="w-2.5 h-2.5" /> Tersimpan
                          </span>
                        )}
                      </div>
                      <div className="p-2">
                        <p className="text-[11px] font-semibold text-white truncate">{variant.name}</p>
                        <p className="text-[10px] text-violet-200/70 truncate mt-0.5">
                          {variant.typography.fontFamily} · {variant.typography.textAnimation}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Interactive Stage + Actions */}
          <div className="lg:col-span-7 flex flex-col gap-3">
            {activeTheme && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-white truncate">{activeTheme.name}</h3>
                    <p className="text-[11px] text-violet-200/75 truncate">
                      {activeTheme.typography.fontFamily} · {effectLabel} · {animLabel} ·{' '}
                      {activeTheme.typography.motionLyricStyle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAnimationNonce((n) => n + 1)}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-violet-400/30 bg-[#1B133D] hover:bg-violet-600/35 text-xs font-medium text-white whitespace-nowrap cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" /> Putar Ulang Animasi
                  </button>
                </div>

                {/* Large 16:9 Live Preview */}
                <div className="w-full aspect-video rounded-xl overflow-hidden border border-violet-400/30 bg-black">
                  <SlideCanvas
                    slide={previewSlide}
                    fallbackBackgroundType="motion"
                    fallbackMotionPreset={activeTheme.motionPreset}
                    fallbackCustomMotionPalette={activeTheme.customMotionPalette}
                    fallbackBackgroundColor={activeTheme.backgroundColor}
                    typography={activeTheme.typography}
                    animationNonce={animationNonce}
                    animateBackdrop={true}
                    scale={0.34}
                  />
                </div>

                {/* Live Sample Lyric Tester */}
                <div className="rounded-xl border border-violet-400/20 bg-[#140E2C]/80 p-3 space-y-2">
                  <label className="block text-[11px] font-medium text-violet-200/80">
                    Uji Lirik Langsung di Preview (ketik untuk mencoba panjang baris berbeda):
                  </label>
                  <textarea
                    rows={2}
                    value={sampleLyrics}
                    onChange={(e) => setSampleLyrics(e.target.value)}
                    className="w-full rounded-lg bg-[#0D0822] border border-violet-400/25 px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-400"
                  />
                </div>

                {/* Primary & Secondary Action Bar */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={savingId === activeTheme.id}
                    onClick={() => void handleSaveOne(activeTheme, false)}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savedIds[activeTheme.id] ? 'Tersimpan ke Tema' : 'Simpan ke Tema'}
                  </button>
                  <button
                    type="button"
                    disabled={savingId === activeTheme.id}
                    onClick={() => void handleSaveOne(activeTheme, true)}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-xs font-semibold text-white whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" /> Simpan &amp; Default Semua Lagu
                  </button>
                  {onApplyPreview && (
                    <button
                      type="button"
                      onClick={() => onApplyPreview(activeTheme)}
                      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-violet-400/30 bg-[#1B133D] hover:bg-violet-600/35 text-xs font-medium text-violet-100 whitespace-nowrap cursor-pointer"
                    >
                      Terapkan ke Preview
                    </button>
                  )}
                  {onApplyLive && (
                    <button
                      type="button"
                      onClick={() => onApplyLive(activeTheme)}
                      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-sky-400/40 bg-sky-600/20 hover:bg-sky-600/35 text-xs font-medium text-sky-100 whitespace-nowrap cursor-pointer"
                    >
                      <Tv className="w-3.5 h-3.5" /> Live Sekarang
                    </button>
                  )}
                  {onEditManual && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onEditManual(activeTheme);
                      }}
                      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-violet-400/25 bg-[#120C29] hover:border-violet-400 text-xs font-medium text-violet-100 whitespace-nowrap cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit Detail
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      downloadThemeJsonFile(activeTheme.name, exportThemeToJson(activeTheme));
                      setNotice(`Tema "${activeTheme.name}" diekspor ke JSON.`);
                    }}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-violet-400/25 bg-[#120C29] hover:border-violet-400 text-xs font-medium text-violet-100 whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Ekspor JSON
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};
