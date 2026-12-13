import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Palette,
  Play,
  Save,
  Sparkles,
  Type as TypeIcon,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import type {
  LyricsDisplayMode,
  MediaItem,
  MotionBackdropPreset,
  MotionLyricLayout,
  MotionPalette,
  SlideContent,
  TextEffectStyle,
  TextEntranceAnimation,
  TypographyConfig,
  WorshipTheme,
} from '@/src/types';
import { SlideCanvas } from '@/src/components/SlideCanvas';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { api } from '@/src/services/api';
import {
  DEFAULT_TYPOGRAPHY,
  computeSlideAwareLayout,
  generateSlidesFromLyrics,
  resolveDesignResolution,
} from '@/src/utils/dynamicLyrics';
import {
  BUILT_IN_WORSHIP_THEMES,
  MOTION_BACKDROP_PRESETS,
  MOTION_LYRIC_LAYOUT_OPTIONS,
  TEXT_ANIMATION_OPTIONS,
  TEXT_EFFECT_OPTIONS,
  WORSHIP_FONT_OPTIONS,
} from '@/src/utils/worshipThemes';
import { savePersistentMediaFromFile } from '@/src/utils/persistentMediaDb';
import { isTauriDesktop, saveFileToTauriStorage } from '@/src/services/platform';
import {
  downloadThemeJsonFile,
  exportThemeToJson,
  parseImportedThemesJson,
} from '@/src/utils/themePortability';

interface ThemeEditorModalProps {
  open: boolean;
  initialTheme?: WorshipTheme | null;
  mediaItems: MediaItem[];
  onClose: () => void;
  onSave: (theme: WorshipTheme, setAsDefaultAll: boolean) => Promise<void> | void;
  onOpenAiThemeStudio?: () => void;
}

const SOLID_SWATCHES = ['#090D1F', '#140B1A', '#071724', '#160B09', '#0B1A14', '#111827', '#000000'];

export function ThemeEditorModal({
  open,
  initialTheme,
  mediaItems,
  onClose,
  onSave,
  onOpenAiThemeStudio,
}: ThemeEditorModalProps) {
  const { settings } = useWorshipStore();
  const projectorResolution = settings.display.projectorResolution || '1920x1080';
  const designDims = useMemo(() => resolveDesignResolution(projectorResolution), [projectorResolution]);
  const isEditing = Boolean(initialTheme);
  const [name, setName] = useState(initialTheme?.name || 'Tema Motion Lyric Kustom');
  const [description, setDescription] = useState(
    initialTheme?.description || 'Latar bergaya Motion Lyric dengan animasi teks elegan'
  );
  const [backgroundType, setBackgroundType] = useState<WorshipTheme['backgroundType']>(
    initialTheme?.backgroundType || 'motion'
  );
  const [motionPreset, setMotionPreset] = useState<MotionBackdropPreset>(
    initialTheme?.motionPreset || 'fire_rays'
  );
  const [backgroundUrl, setBackgroundUrl] = useState<string>(initialTheme?.backgroundUrl || '');
  const [backgroundColor, setBackgroundColor] = useState<string>(
    initialTheme?.backgroundColor || '#090D1F'
  );
  const [typography, setTypography] = useState<TypographyConfig>({
    ...DEFAULT_TYPOGRAPHY,
    maxFontSize: 96,
    manualFontSize: 96,
    minFontSize: 36,
    maxWidthPct: 92,
    lockFontSize: true,
    textScalingMode: 'consistent',
    autoFitScope: 'song',
    safeAreaPaddingPct: 4,
    lineHeight: 1.15,
    motionLyricStyle: 'standard',
    textAnimation: 'motion_lyric',
    textAnimationSpeedMs: 520,
    ...(initialTheme?.typography || {}),
  });
  const [sampleText, setSampleText] = useState(
    'TAKKAN KEKURANGAN AKU\n\nIA MEMBARINGKANKU DI PADANG RUMPUT HIJAU\nMEMBIMBINGKU KE AIR YANG TENANG'
  );
  const [previewSlideIndex, setPreviewSlideIndex] = useState(0);
  const [animationNonce, setAnimationNonce] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [customMotionPalette, setCustomMotionPalette] = useState<MotionPalette | undefined>(
    initialTheme?.customMotionPalette
  );
  const [ioNotice, setIoNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [templateNotice, setTemplateNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialTheme) {
      setName(initialTheme.name);
      setDescription(initialTheme.description || '');
      setBackgroundType(initialTheme.backgroundType || 'motion');
      setMotionPreset(initialTheme.motionPreset || 'fire_rays');
      setCustomMotionPalette(initialTheme.customMotionPalette);
      setBackgroundUrl(initialTheme.backgroundUrl || '');
      setBackgroundColor(initialTheme.backgroundColor || '#090D1F');
      const resolvedMode: 'consistent' | 'fill' | 'fixed' =
        initialTheme.typography.textScalingMode === 'fill'
          ? 'fill'
          : initialTheme.typography.textScalingMode === 'fixed'
          ? 'fixed'
          : initialTheme.typography.textScalingMode === 'consistent' ||
            initialTheme.typography.textScalingMode === 'shrink'
          ? 'consistent'
          : initialTheme.typography.autoFitFullScreen
          ? 'fill'
          : 'consistent';
      const resolvedSize = Math.min(
        300,
        Math.max(
          24,
          Math.round(
            initialTheme.typography.manualFontSize ??
              initialTheme.typography.maxFontSize ??
              96
          )
        )
      );
      const resolvedMin = Math.min(
        resolvedSize,
        Math.max(24, Math.round(initialTheme.typography.minFontSize ?? 36))
      );
      setTypography({
        ...DEFAULT_TYPOGRAPHY,
        motionLyricStyle: 'standard',
        textAnimation: 'motion_lyric',
        textAnimationSpeedMs: 520,
        ...initialTheme.typography,
        safeAreaPaddingPct: initialTheme.typography.safeAreaPaddingPct ?? 4,
        maxWidthPct: initialTheme.typography.maxWidthPct ?? 92,
        lineHeight: initialTheme.typography.lineHeight ?? 1.15,
        textScalingMode: resolvedMode,
        autoFitFullScreen: resolvedMode === 'fill',
        autoFitScope: resolvedMode === 'consistent' ? 'song' : 'slide',
        minFontSize: resolvedMin,
        maxFontSize: resolvedSize,
        manualFontSize: resolvedMode === 'fill' ? null : resolvedSize,
        lockFontSize: resolvedMode !== 'fill',
      });
    } else {
      setName('Tema Motion Lyric Kustom');
      setDescription('Latar bergaya Motion Lyric dengan animasi teks elegan');
      setBackgroundType('motion');
      setMotionPreset('fire_rays');
      setCustomMotionPalette(undefined);
      setBackgroundUrl('');
      setBackgroundColor('#090D1F');
      setTypography({
        ...DEFAULT_TYPOGRAPHY,
        maxFontSize: 96,
        manualFontSize: 96,
        minFontSize: 36,
        maxWidthPct: 92,
        lockFontSize: true,
        textScalingMode: 'consistent',
        autoFitFullScreen: false,
        autoFitScope: 'song',
        safeAreaPaddingPct: 4,
        lineHeight: 1.15,
        motionLyricStyle: 'standard',
        textAnimation: 'motion_lyric',
        textAnimationSpeedMs: 520,
      });
    }
    setTemplateNotice(null);
    setIoNotice(null);
    setPreviewSlideIndex(0);
    setAnimationNonce((n) => n + 1);
  }, [open, initialTheme]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const themeJsonInputRef = useRef<HTMLInputElement | null>(null);

  const previewSlides: SlideContent[] = useMemo(() => {
    const generated = generateSlidesFromLyrics(
      sampleText,
      typography.displayMode || 'double_line',
      typography.longTextPolicy || 'shrink_then_split'
    );
    const list =
      generated.length > 0
        ? generated
        : [
            {
              id: 'theme-editor-preview',
              label: 'Preview Tema',
              sectionType: 'chorus' as const,
              text: sampleText,
              lines: sampleText.split('\n').filter(Boolean),
            },
          ];
    return list.map((sl, idx) => ({
      ...sl,
      id: `theme-editor-preview-${idx}`,
      backgroundType,
      backgroundUrl:
        backgroundType === 'image' || backgroundType === 'video' ? backgroundUrl || undefined : undefined,
      motionPreset: backgroundType === 'motion' ? motionPreset : undefined,
      customMotionPalette: backgroundType === 'motion' ? customMotionPalette : undefined,
      backgroundColor: backgroundType === 'color' ? backgroundColor : undefined,
    }));
  }, [backgroundColor, backgroundType, backgroundUrl, customMotionPalette, motionPreset, sampleText, typography.displayMode, typography.longTextPolicy]);

  const safeSlideIndex = Math.min(previewSlideIndex, Math.max(0, previewSlides.length - 1));
  const previewSlide = previewSlides[safeSlideIndex];
  const nextPreviewSlideText = previewSlides[safeSlideIndex + 1]?.text || null;

  const previewComputedPx = useMemo(() => {
    if (!previewSlide) return typography.manualFontSize || typography.maxFontSize || 84;
    const isUpper = Boolean(typography.uppercaseLyrics);
    const formatText = (sl: SlideContent) => {
      const txt =
        typography.displayMode === 'two_words_progressive'
          ? (sl.lines && sl.lines.length > 0 ? sl.lines.slice(0, 2) : (sl.text || '').split('\n').slice(0, 2)).join('\n')
          : typography.displayMode === 'progressive'
          ? (sl.text || sl.lines?.[0] || '').split('\n')[0] || ''
          : sl.text || '';
      return isUpper ? txt.toUpperCase() : txt;
    };
    const res = computeSlideAwareLayout(
      formatText(previewSlide),
      previewSlide,
      previewSlides,
      formatText,
      typography,
      designDims.width,
      designDims.height,
      {
        hasProgressivePreview:
          (typography.displayMode === 'progressive' || typography.displayMode === 'two_words_progressive') &&
          Boolean(previewSlide.nextLinePreview || nextPreviewSlideText),
      }
    );
    return res.fontSize;
  }, [previewSlide, previewSlides, nextPreviewSlideText, typography, designDims.width, designDims.height]);

  if (!open) return null;

  const updateTyp = (patch: Partial<TypographyConfig>) => {
    setTypography((prev) => ({ ...prev, ...patch }));
  };

  const handleUploadBackground = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const isVideo = file.type.startsWith('video/');
      const safeThemeSlug = (initialTheme?.id || 'custom')
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, '-')
        .slice(0, 32);
      const uniqueMediaId = `theme-bg-${safeThemeSlug}-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 6)}`;
      const saved = await savePersistentMediaFromFile(file, uniqueMediaId);
      setBackgroundType(isVideo ? 'video' : 'image');
      setBackgroundUrl(saved.ref);
      let diskSavedPath: string | null = null;
      if (isTauriDesktop()) {
        try {
          const storageStatus = await api.getStorageStatus();
          const baseDir =
            storageStatus.active?.mediaLibraryLocation ||
            storageStatus.defaults?.mediaLibraryLocation;
          if (baseDir) {
            const reader = new FileReader();
            const dataUrl = await new Promise<string>((resolve) => {
              reader.onload = () => resolve(String(reader.result || ''));
              reader.readAsDataURL(file);
            });
            if (dataUrl) {
              const sep = baseDir.includes('\\') ? '\\' : '/';
              diskSavedPath = await saveFileToTauriStorage(
                `${baseDir}${sep}Themes`,
                `${uniqueMediaId}-${file.name}`,
                dataUrl
              );
            }
          }
        } catch {
          // Non-fatal: IndexedDB copy remains available
        }
      }
      setIoNotice({
        type: 'ok',
        text: diskSavedPath
          ? `${isVideo ? 'Video' : 'Gambar'} "${file.name}" disimpan khusus tema ini & disalin ke ${diskSavedPath}.`
          : `${isVideo ? 'Video' : 'Gambar'} "${file.name}" disimpan khusus untuk tema ini.`,
      });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const buildThemePayload = (): WorshipTheme => {
    const now = new Date().toISOString();
    return {
      id: initialTheme?.id || `theme-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim() || 'Tema Kustom',
      description: description.trim() || 'Tema pujian kustom',
      backgroundType,
      motionPreset: backgroundType === 'motion' ? motionPreset : undefined,
      customMotionPalette:
        backgroundType === 'motion' && customMotionPalette
          ? { ...customMotionPalette }
          : undefined,
      backgroundUrl:
        backgroundType === 'image' || backgroundType === 'video' ? backgroundUrl : undefined,
      backgroundColor: backgroundType === 'color' ? backgroundColor : undefined,
      typography: { ...typography },
      isBuiltIn: initialTheme?.isBuiltIn,
      createdByEmail: initialTheme?.createdByEmail,
      createdAt: initialTheme?.createdAt || now,
      updatedAt: now,
    };
  };

  const handleExportCurrentTheme = () => {
    const payload = buildThemePayload();
    downloadThemeJsonFile(payload.name, exportThemeToJson(payload));
    setIoNotice({ type: 'ok', text: `Tema & gaya Motion Lyric "${payload.name}" diekspor ke JSON.` });
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const rawText = await file.text();
      const parsed = parseImportedThemesJson(rawText);
      const first = parsed[0];
      if (!first) return;
      setName(first.name);
      setDescription(first.description || '');
      setBackgroundType(first.backgroundType);
      setMotionPreset(first.motionPreset || 'fire_rays');
      setCustomMotionPalette(first.customMotionPalette);
      setBackgroundUrl(first.backgroundUrl || '');
      setBackgroundColor(first.backgroundColor || '#090D1F');
      setTypography({
        ...DEFAULT_TYPOGRAPHY,
        ...first.typography,
      });
      setAnimationNonce((n) => n + 1);
      setIoNotice({
        type: 'ok',
        text:
          parsed.length > 1
            ? `Berhasil memuat "${first.name}" dari paket ${parsed.length} tema. Klik Simpan Tema untuk menyimpan.`
            : `Tema "${first.name}" berhasil dimuat dari JSON. Klik Simpan Tema untuk menyimpan.`,
      });
    } catch (err) {
      setIoNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membaca file JSON tema.',
      });
    }
  };

  const handleConfirm = async (setAsDefaultAll: boolean) => {
    setSaving(true);
    try {
      await onSave(buildThemePayload(), setAsDefaultAll);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const selectableMedia = mediaItems.filter((m) =>
    backgroundType === 'video' ? m.mediaType === 'video' : m.mediaType === 'image'
  );

  const starterTemplates = BUILT_IN_WORSHIP_THEMES;

  const handleApplyStarterTemplate = (tpl: WorshipTheme) => {
    setBackgroundType(tpl.backgroundType);
    if (tpl.motionPreset) setMotionPreset(tpl.motionPreset);
    setCustomMotionPalette(tpl.customMotionPalette);
    if (tpl.backgroundUrl) setBackgroundUrl(tpl.backgroundUrl);
    if (tpl.backgroundColor) setBackgroundColor(tpl.backgroundColor);
    const tplMode: 'consistent' | 'fill' | 'fixed' =
      tpl.typography.textScalingMode === 'fill'
        ? 'fill'
        : tpl.typography.textScalingMode === 'fixed'
        ? 'fixed'
        : tpl.typography.autoFitFullScreen
        ? 'fill'
        : 'consistent';
    const tplSize = Math.min(
      300,
      Math.max(24, Math.round(tpl.typography.manualFontSize ?? tpl.typography.maxFontSize ?? 96))
    );
    setTypography({
      ...DEFAULT_TYPOGRAPHY,
      ...tpl.typography,
      safeAreaPaddingPct: tpl.typography.safeAreaPaddingPct ?? 4,
      maxWidthPct: tpl.typography.maxWidthPct ?? 92,
      lineHeight: tpl.typography.lineHeight ?? 1.15,
      textScalingMode: tplMode,
      autoFitFullScreen: tplMode === 'fill',
      autoFitScope: tplMode === 'consistent' ? 'song' : 'slide',
      lockFontSize: tplMode !== 'fill',
      minFontSize: Math.min(tplSize, Math.max(24, tpl.typography.minFontSize ?? 36)),
      maxFontSize: tplSize,
      manualFontSize: tplMode === 'fill' ? null : tplSize,
    });
    if (!isEditing) {
      setName(`${tpl.name} (Kustom)`);
      setDescription(tpl.description);
    }
    setTemplateNotice(`Template "${tpl.name}" diterapkan — ukuran font, posisi & latar bebas disesuaikan.`);
    setAnimationNonce((n) => n + 1);
  };

  const activeScalingMode: 'consistent' | 'fill' | 'fixed' =
    typography.textScalingMode === 'fill'
      ? 'fill'
      : typography.textScalingMode === 'fixed'
      ? 'fixed'
      : typography.textScalingMode === 'consistent' || typography.textScalingMode === 'shrink'
      ? 'consistent'
      : typography.autoFitFullScreen
      ? 'fill'
      : 'consistent';

  const currentManualPx = Math.min(
    300,
    Math.max(24, Math.round(typography.manualFontSize || typography.maxFontSize || 96))
  );

  const applyManualFontSize = (nextPx: number) => {
    const val = Math.min(300, Math.max(24, Math.round(nextPx)));
    const nextMin = Math.min(val, Math.max(24, typography.minFontSize ?? 36));
    if (activeScalingMode === 'fill') {
      updateTyp({
        maxFontSize: val,
        minFontSize: nextMin,
      });
      return;
    }
    const nextMode: 'consistent' | 'fixed' = activeScalingMode === 'fixed' ? 'fixed' : 'consistent';
    updateTyp({
      textScalingMode: nextMode,
      autoFitFullScreen: false,
      autoFitScope: nextMode === 'consistent' ? 'song' : 'slide',
      minFontSize: nextMin,
      maxFontSize: val,
      manualFontSize: val,
      lockFontSize: true,
    });
  };

  const modalNode = (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/82 p-3 sm:p-4">
      <div className="w-full max-w-5xl max-h-[92vh] gw-glass-panel border border-violet-400/25 rounded-2xl shadow-[0_24px_80px_rgba(4,2,18,0.85)] flex flex-col overflow-hidden text-white">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-violet-400/20 flex flex-wrap items-center justify-between gap-3 bg-[#100A24]/90">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 shadow-[0_0_16px_rgba(139,92,246,0.5)] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold truncate text-white">
                {isEditing ? `Edit Tema: ${initialTheme?.name}` : 'Buat Tema & Motion Lyric Baru'}
              </h2>
              <p className="text-[11px] text-violet-200/70 truncate">
                Atur latar (Motion Lyric, Gambar, atau Video), tipografi, dan animasi teks saat muncul
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              ref={themeJsonInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleImportJsonFile(e)}
              className="hidden"
            />
            {onOpenAiThemeStudio && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAiThemeStudio();
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-violet-600/80 to-indigo-600/80 hover:brightness-110 border border-violet-300/40 text-white text-[11px] font-semibold transition whitespace-nowrap"
                title="Buka Generator Tema Motion 100% Offline Tanpa Glow"
              >
                <Wand2 className="w-3.5 h-3.5" />
                Generator Motion Offline
              </button>
            )}
            <button
              type="button"
              onClick={() => themeJsonInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#1C143D] hover:bg-violet-500/20 border border-violet-400/25 text-violet-100 text-[11px] font-semibold transition"
              title="Impor file JSON Tema & Motion Lyric ke editor ini"
            >
              <Upload className="w-3.5 h-3.5" />
              Impor JSON
            </button>
            <button
              type="button"
              onClick={handleExportCurrentTheme}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#1C143D] hover:bg-violet-500/20 border border-violet-400/25 text-violet-100 text-[11px] font-semibold transition"
              title="Ekspor tema & gaya Motion Lyric ini sebagai file JSON"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor JSON
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-violet-300/70 hover:text-white hover:bg-violet-500/20 transition"
              aria-label="Tutup editor tema"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {ioNotice && (
          <div
            className={`px-5 py-2 text-xs border-b flex items-center justify-between gap-2 ${
              ioNotice.type === 'err'
                ? 'bg-rose-500/15 border-rose-400/30 text-rose-200'
                : 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200'
            }`}
          >
            <span>{ioNotice.text}</span>
            <button
              type="button"
              onClick={() => setIoNotice(null)}
              className="text-[11px] underline opacity-80 hover:opacity-100"
            >
              Tutup
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 gap-5 p-5">
          {/* Left: Live 16:9 Preview & Sample Text (Pinned beside Inspector on desktop) */}
          <div className="lg:col-span-6 lg:overflow-y-auto flex flex-col gap-3 lg:pr-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-violet-100">Preview 16:9 Live Motion</span>
              <div className="flex items-center gap-1.5">
                {previewSlides.length > 1 && (
                  <div className="inline-flex items-center rounded-xl border border-violet-400/25 bg-[#120B2B] overflow-hidden text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewSlideIndex((idx) => Math.max(0, idx - 1));
                        setAnimationNonce((n) => n + 1);
                      }}
                      disabled={safeSlideIndex === 0}
                      className="px-1.5 py-1 text-violet-200 hover:bg-violet-500/20 disabled:opacity-35 transition"
                      title="Slide sebelumnya"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-2 py-1 font-mono text-violet-100 tabular-nums">
                      {safeSlideIndex + 1}/{previewSlides.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewSlideIndex((idx) => Math.min(previewSlides.length - 1, idx + 1));
                        setAnimationNonce((n) => n + 1);
                      }}
                      disabled={safeSlideIndex >= previewSlides.length - 1}
                      className="px-1.5 py-1 text-violet-200 hover:bg-violet-500/20 disabled:opacity-35 transition"
                      title="Slide berikutnya"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setAnimationNonce((n) => n + 1)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-600/30 hover:bg-violet-600/45 border border-violet-400/40 text-violet-100 text-xs font-semibold transition whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  Putar Ulang Animasi
                </button>
              </div>
            </div>

            <div className="rounded-xl overflow-hidden border border-violet-400/25 bg-black shadow-xl aspect-video">
              <SlideCanvas
                slide={previewSlide}
                peerSlides={previewSlides}
                nextSlideText={nextPreviewSlideText}
                typography={typography}
                fallbackBackgroundUrl={
                  backgroundType === 'image' || backgroundType === 'video' ? backgroundUrl || undefined : undefined
                }
                fallbackBackgroundType={backgroundType}
                fallbackMotionPreset={backgroundType === 'motion' ? motionPreset : undefined}
                fallbackCustomMotionPalette={backgroundType === 'motion' ? customMotionPalette : undefined}
                fallbackBackgroundColor={backgroundType === 'color' ? backgroundColor : undefined}
                animationNonce={animationNonce}
                designResolution={projectorResolution}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-violet-200/75 mb-1">Nama Tema</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Mis. Motion Api Pujian"
                  className="w-full px-3 py-2 rounded-xl bg-[#0D0822]/85 border border-violet-400/25 text-xs text-white focus:outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-violet-200/75 mb-1">Deskripsi Singkat</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Keterangan tema..."
                  className="w-full px-3 py-2 rounded-xl bg-[#0D0822]/85 border border-violet-400/25 text-xs text-white focus:outline-none focus:border-violet-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-violet-200/75 mb-1">
                Teks Uji Coba Preview (tiap baris jadi tumpukan Motion Lyric)
              </label>
              <textarea
                rows={3}
                value={sampleText}
                onChange={(e) => setSampleText(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#0D0822]/85 border border-violet-400/25 text-xs text-white focus:outline-none focus:border-violet-400 resize-none"
              />
            </div>
          </div>

          {/* Right: Controls (Independently scrollable ProPresenter Inspector) */}
          <div className="lg:col-span-6 lg:overflow-y-auto space-y-4 lg:pr-1.5">
            {/* 0. Quick Starter Presets (Tema 1-4) */}
            <div className="rounded-2xl border border-violet-400/25 bg-[#140E2C]/85 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">
                  Preset Dasar Cepat ({starterTemplates.length} Preset Tema)
                </span>
                <span className="text-[10px] text-violet-200/70">Klik untuk jadikan dasar tema sendiri</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 max-h-44 overflow-y-auto pr-1">
                {starterTemplates.map((tpl) => {
                  const presetMeta = MOTION_BACKDROP_PRESETS.find((p) => p.id === tpl.motionPreset);
                  const isActivePreset =
                    backgroundType === tpl.backgroundType &&
                    motionPreset === tpl.motionPreset &&
                    (typography.textEffect || 'none') === (tpl.typography.textEffect || 'none') &&
                    (typography.fontFamily || '') === (tpl.typography.fontFamily || '');
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleApplyStarterTemplate(tpl)}
                      className={`p-1.5 rounded-xl border text-left transition ${
                        isActivePreset
                          ? 'border-violet-400 bg-violet-600/25 shadow-[0_0_12px_rgba(139,92,246,0.35)]'
                          : 'border-violet-400/20 bg-[#0D0822]/75 hover:border-violet-400/45'
                      }`}
                    >
                      <div
                        className="h-5 rounded-md mb-1 border border-white/10"
                        style={{
                          background: presetMeta?.previewGradient || tpl.backgroundColor || '#140E2C',
                        }}
                      />
                      <div className="text-[10px] font-semibold text-white truncate">{tpl.name}</div>
                      <div className="text-[9px] text-violet-200/65 truncate">{tpl.typography.fontFamily}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 1. Background Mode */}
            <div className="rounded-2xl border border-violet-400/20 bg-[#140E2C]/75 p-3.5 space-y-3">
              <div className="text-xs font-semibold text-white">1. Latar Belakang Tema</div>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { id: 'motion', label: 'Motion Lyric', icon: Sparkles },
                  { id: 'image', label: 'Gambar', icon: ImageIcon },
                  { id: 'video', label: 'Video', icon: Film },
                  { id: 'color', label: 'Warna', icon: Palette },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = backgroundType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBackgroundType(opt.id as WorshipTheme['backgroundType'])}
                      className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-[11px] font-semibold border transition whitespace-nowrap ${
                        active
                          ? 'gw-pill-active border-violet-400/50 text-white'
                          : 'bg-[#0D0822]/70 border-violet-400/20 text-violet-200/80 hover:bg-violet-500/15 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {backgroundType === 'motion' && (
                <div className="space-y-2">
                  {customMotionPalette && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/10 text-[11px] text-emerald-100">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/30 shrink-0"
                          style={{
                            background: customMotionPalette.base,
                          }}
                        />
                        Palet Motion AI Kustom Aktif
                      </span>
                      <button
                        type="button"
                        onClick={() => setCustomMotionPalette(undefined)}
                        className="text-[10px] underline text-emerald-200 hover:text-white"
                      >
                        Gunakan Preset Standar
                      </button>
                    </div>
                  )}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {MOTION_BACKDROP_PRESETS.map((preset) => {
                      const active = !customMotionPalette && motionPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setCustomMotionPalette(undefined);
                            setMotionPreset(preset.id);
                          }}
                          className={`p-2 rounded-xl border text-left transition ${
                            active
                              ? 'border-violet-400 bg-violet-500/20 shadow-[0_0_14px_rgba(139,92,246,0.35)]'
                              : 'border-violet-400/20 bg-[#0D0822]/70 hover:border-violet-400/40'
                          }`}
                        >
                          <div
                            className="h-7 rounded-lg mb-1.5"
                            style={{
                              background: preset.previewGradient,
                            }}
                          />
                          <div className="text-[11px] font-semibold text-white truncate">{preset.label}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {(backgroundType === 'image' || backgroundType === 'video') && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={backgroundType === 'video' ? 'video/*' : 'image/*'}
                      onChange={handleUploadBackground}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl gw-pill-active text-white text-xs font-semibold transition whitespace-nowrap disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {uploading
                        ? 'Menyimpan...'
                        : backgroundType === 'video'
                        ? 'Unggah Video (Permanen)'
                        : 'Unggah Gambar (Permanen)'}
                    </button>
                    {backgroundUrl && (
                      <span className="text-[11px] text-emerald-300 truncate">
                        Latar terpilih & siap disimpan
                      </span>
                    )}
                  </div>

                  {selectableMedia.length > 0 && (
                    <div>
                      <div className="text-[11px] text-violet-200/75 mb-1.5">
                        Atau pilih dari Pustaka Media ({selectableMedia.length}):
                      </div>
                      <div className="grid grid-cols-3 gap-2 max-h-28 overflow-y-auto pr-1">
                        {selectableMedia.slice(0, 12).map((m) => {
                          const selected = backgroundUrl === m.url;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setBackgroundUrl(m.url)}
                              className={`relative rounded-xl overflow-hidden border text-left p-1.5 transition ${
                                selected
                                  ? 'border-violet-400 bg-violet-500/20'
                                  : 'border-violet-400/20 bg-[#0D0822]/70 hover:border-violet-400/40'
                              }`}
                            >
                              <div className="text-[10px] font-medium text-violet-100 truncate">
                                {m.title}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {backgroundType === 'color' && (
                <div className="flex flex-wrap items-center gap-2">
                  {SOLID_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setBackgroundColor(hex)}
                      className={`w-7 h-7 rounded-lg border-2 transition ${
                        backgroundColor === hex ? 'border-white scale-110' : 'border-violet-300/30'
                      }`}
                      style={{ backgroundColor: hex }}
                      title={hex}
                    />
                  ))}
                  <input
                    type="color"
                    value={backgroundColor}
                    onChange={(e) => setBackgroundColor(e.target.value)}
                    className="w-8 h-7 rounded cursor-pointer bg-transparent border border-violet-400/30"
                  />
                </div>
              )}
            </div>

            {/* 2. Mode Tampilan Baris, Motion Lyric Style & Entrance Animation */}
            <div className="rounded-2xl border border-violet-400/20 bg-[#140E2C]/75 p-3.5 space-y-3">
              <div className="text-xs font-semibold text-white">2. Mode Baris Lirik, Motion Lyric &amp; Animasi</div>

              <div>
                <label className="block text-[11px] text-violet-200/75 mb-1.5">Mode Tampilan Baris Lirik</label>
                <div className="inline-flex flex-wrap items-center rounded-xl border border-violet-400/25 bg-[#0D0822] overflow-hidden text-[11px] w-full">
                  {(
                    [
                      ['single_line', '1 Baris'],
                      ['double_line', '2 Baris'],
                      ['two_words_progressive', '2 Kata Progresif'],
                      ['progressive', 'Progresif'],
                      ['paragraph', 'Paragraf'],
                    ] as Array<[LyricsDisplayMode, string]>
                  ).map(([modeId, label]) => {
                    const active = (typography.displayMode || 'double_line') === modeId;
                    return (
                      <button
                        key={modeId}
                        type="button"
                        onClick={() => {
                          updateTyp({ displayMode: modeId });
                          setPreviewSlideIndex(0);
                          setAnimationNonce((n) => n + 1);
                        }}
                        className={`flex-1 min-w-fit h-8 px-2.5 whitespace-nowrap transition-colors ${
                          active
                            ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white font-semibold'
                            : 'text-violet-200/75 hover:text-white hover:bg-violet-500/15'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-violet-200/75 mb-1">Gaya Layout Teks</label>
                  <select
                    value={typography.motionLyricStyle || 'standard'}
                    onChange={(e) => {
                      updateTyp({ motionLyricStyle: e.target.value as MotionLyricLayout });
                      setAnimationNonce((n) => n + 1);
                    }}
                    className="w-full px-2.5 py-2 rounded-xl bg-[#0D0822] border border-violet-400/25 text-xs text-white focus:outline-none focus:border-violet-400"
                  >
                    {MOTION_LYRIC_LAYOUT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-violet-200/75 mb-1">Animasi Saat Teks Muncul</label>
                  <select
                    value={typography.textAnimation || 'motion_lyric'}
                    onChange={(e) => {
                      updateTyp({ textAnimation: e.target.value as TextEntranceAnimation });
                      setAnimationNonce((n) => n + 1);
                    }}
                    className="w-full px-2.5 py-2 rounded-xl bg-[#0D0822] border border-violet-400/25 text-xs text-white focus:outline-none focus:border-violet-400"
                  >
                    {TEXT_ANIMATION_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-[11px] text-violet-200/75 mb-1">
                    <span>Kecepatan Animasi</span>
                    <span className="text-white font-semibold">
                      {typography.textAnimationSpeedMs ?? 560} ms
                    </span>
                  </div>
                  <input
                    type="range"
                    min={250}
                    max={1200}
                    step={30}
                    value={typography.textAnimationSpeedMs ?? 560}
                    onChange={(e) => {
                      updateTyp({ textAnimationSpeedMs: Number(e.target.value) });
                      setAnimationNonce((n) => n + 1);
                    }}
                    className="w-full accent-violet-500"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-violet-200/75 mb-1">
                    <span>Gelap Latar (Overlay)</span>
                    <span className="text-white font-semibold">
                      {Math.round((typography.backgroundOverlayOpacity ?? 0.35) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={80}
                    step={5}
                    value={Math.round((typography.backgroundOverlayOpacity ?? 0.35) * 100)}
                    onChange={(e) => updateTyp({ backgroundOverlayOpacity: Number(e.target.value) / 100 })}
                    className="w-full accent-violet-500"
                  />
                </div>
              </div>
            </div>

            {/* 3. ProPresenter-Style Typography, Scaling & Text Box Controls */}
            <div className="rounded-2xl border border-violet-400/20 bg-[#140E2C]/75 p-3.5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-white">
                  3. Pengaturan Font, Skala Layar &amp; Kotak Teks (Ala ProPresenter)
                </div>
                <span className="text-[10px] font-mono text-emerald-300 tabular-nums px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30">
                  Ukuran Tampil: {previewComputedPx}px
                </span>
              </div>

              {templateNotice && (
                <div className="rounded-xl border border-violet-400/30 bg-violet-500/15 px-3 py-1.5 text-[11px] text-violet-100">
                  {templateNotice}
                </div>
              )}

              {/* Smart Typography Mode Selector (Consistent / Smart Adaptive / Manual) */}
              <div className="rounded-xl border border-violet-400/25 bg-[#0D0822]/90 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-violet-100">Mode Typography Engine</span>
                  <span className="text-[10px] text-violet-300/75">
                    {activeScalingMode === 'consistent'
                      ? 'Ukuran font stabil antar-slide ibadah (disarankan)'
                      : activeScalingMode === 'fill'
                      ? 'Adaptif Pintar: lirik pendek besar, panjang membungkus seimbang'
                      : 'Manual: ukuran exact pengguna + pelindung batas layar'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      updateTyp({
                        textScalingMode: 'consistent',
                        autoFitFullScreen: false,
                        autoFitScope: 'song',
                        lockFontSize: true,
                        manualFontSize: currentManualPx,
                        maxFontSize: currentManualPx,
                      })
                    }
                    className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                      activeScalingMode === 'consistent'
                        ? 'bg-violet-600/55 border-violet-400 text-white shadow-[0_0_12px_rgba(139,92,246,0.35)]'
                        : 'bg-[#140E2C]/80 border-violet-400/20 text-violet-200/80 hover:text-white'
                    }`}
                    title="Consistent Size: ukuran font stabil antar-slide dalam satu lagu"
                  >
                    <Minimize2 className="w-3 h-3 shrink-0" />
                    <span className="truncate">Konsisten</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      updateTyp({
                        textScalingMode: 'fill',
                        autoFitFullScreen: true,
                        autoFitScope: 'slide',
                        lockFontSize: false,
                        manualFontSize: null,
                        maxFontSize: Math.max(200, currentManualPx),
                      })
                    }
                    className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                      activeScalingMode === 'fill'
                        ? 'bg-gradient-to-r from-emerald-600 to-teal-600 border-emerald-400 text-white shadow-[0_0_12px_rgba(16,185,129,0.4)]'
                        : 'bg-[#140E2C]/80 border-violet-400/20 text-violet-200/80 hover:text-white'
                    }`}
                    title="Smart Adaptive: lirik pendek membesar optimal, lirik panjang membungkus seimbang"
                  >
                    <Maximize2 className="w-3 h-3 shrink-0" />
                    <span className="truncate">Adaptif Pintar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      updateTyp({
                        textScalingMode: 'fixed',
                        autoFitFullScreen: false,
                        autoFitScope: 'slide',
                        lockFontSize: true,
                        manualFontSize: currentManualPx,
                        maxFontSize: currentManualPx,
                      })
                    }
                    className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                      activeScalingMode === 'fixed'
                        ? 'bg-fuchsia-600/45 border-fuchsia-400 text-white'
                        : 'bg-[#140E2C]/80 border-violet-400/20 text-violet-200/80 hover:text-white'
                    }`}
                    title="Manual Size: ukuran font persis pengguna (24–300px) dengan perlindungan batas layar"
                  >
                    <TypeIcon className="w-3 h-3 shrink-0" />
                    <span className="truncate">Manual</span>
                  </button>
                </div>
              </div>

              {/* Font Size Slider (24-300px) + Numeric Input + Presets */}
              <div className="space-y-2">
                <div className="flex justify-between items-center text-[11px] text-violet-200/85 gap-2">
                  <span className="font-medium">
                    {activeScalingMode === 'fill' ? 'Batas Maksimal Penuh Layar' : 'Ukuran Font (Fleksibel 24–300px)'}
                  </span>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={24}
                      max={300}
                      value={activeScalingMode === 'fill' ? previewComputedPx : currentManualPx}
                      onChange={(e) => {
                        const raw = Number(e.target.value);
                        if (!Number.isFinite(raw)) return;
                        applyManualFontSize(raw);
                      }}
                      aria-label="Ukuran Font Tema (px)"
                      className="w-16 px-1.5 py-0.5 rounded-lg bg-[#0D0822] border border-violet-400/35 text-[11px] text-white font-semibold tabular-nums text-right focus:outline-none focus:border-violet-400"
                    />
                    <span className="text-[10px] text-violet-300/75">px</span>
                  </div>
                </div>
                <input
                  type="range"
                  min={24}
                  max={300}
                  step={2}
                  value={activeScalingMode === 'fill' ? Math.min(300, Math.max(24, previewComputedPx)) : currentManualPx}
                  onChange={(e) => applyManualFontSize(Number(e.target.value))}
                  className="w-full accent-violet-500"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] text-violet-300/70 mr-0.5">Cepat:</span>
                  {[48, 72, 96, 120, 150, 180, 220, 260, 300].map((px) => {
                    const isActive = activeScalingMode !== 'fill' && currentManualPx === px;
                    return (
                      <button
                        key={px}
                        type="button"
                        onClick={() => applyManualFontSize(px)}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-semibold border transition cursor-pointer ${
                          isActive
                            ? 'bg-violet-600 border-violet-400 text-white shadow-[0_0_8px_rgba(139,92,246,0.6)]'
                            : 'bg-[#0D0822]/80 border-violet-400/20 text-violet-200/80 hover:text-white hover:border-violet-400/50'
                        }`}
                      >
                        {px}px
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Font Family, Weight, Text Effect */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-violet-200/75 mb-1">Jenis Font</label>
                  <select
                    value={typography.fontFamily}
                    onChange={(e) => updateTyp({ fontFamily: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-[#0D0822] border border-violet-400/25 text-xs text-white"
                  >
                    {WORSHIP_FONT_OPTIONS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-violet-200/75 mb-1">Ketebalan</label>
                  <select
                    value={typography.fontWeight}
                    onChange={(e) => updateTyp({ fontWeight: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-[#0D0822] border border-violet-400/25 text-xs text-white"
                  >
                    <option value={400}>Regular (400)</option>
                    <option value={500}>Medium (500)</option>
                    <option value={600}>SemiBold (600)</option>
                    <option value={700}>Bold (700)</option>
                    <option value={800}>ExtraBold (800)</option>
                    <option value={900}>Black (900)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-violet-200/75 mb-1">Gaya &amp; Efek Teks</label>
                  <select
                    value={typography.textEffect || 'none'}
                    onChange={(e) => {
                      updateTyp({ textEffect: e.target.value as TextEffectStyle });
                      setAnimationNonce((n) => n + 1);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-[#0D0822] border border-violet-400/25 text-xs text-white"
                  >
                    {TEXT_EFFECT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* ProPresenter Text Box Alignment & Position */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-violet-200/75 mb-1">Perataan Horizontal</label>
                  <div className="grid grid-cols-3 gap-1 rounded-xl border border-violet-400/25 bg-[#0D0822] p-0.5 text-[11px]">
                    {(
                      [
                        ['left', 'Kiri'],
                        ['center', 'Tengah'],
                        ['right', 'Kanan'],
                      ] as const
                    ).map(([alignId, label]) => (
                      <button
                        key={alignId}
                        type="button"
                        onClick={() => updateTyp({ textAlign: alignId })}
                        className={`py-1 rounded-lg font-medium transition cursor-pointer ${
                          typography.textAlign === alignId
                            ? 'bg-violet-600 text-white'
                            : 'text-violet-200/75 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-violet-200/75 mb-1">Posisi Vertikal</label>
                  <div className="grid grid-cols-3 gap-1 rounded-xl border border-violet-400/25 bg-[#0D0822] p-0.5 text-[11px]">
                    {(
                      [
                        ['top', 'Atas'],
                        ['middle', 'Tengah'],
                        ['bottom', 'Bawah'],
                      ] as const
                    ).map(([vId, label]) => (
                      <button
                        key={vId}
                        type="button"
                        onClick={() => updateTyp({ verticalAlign: vId })}
                        className={`py-1 rounded-lg font-medium transition cursor-pointer ${
                          (typography.verticalAlign || 'middle') === vId
                            ? 'bg-violet-600 text-white'
                            : 'text-violet-200/75 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Smart Typography Bounds: Max Width, Min Font, Max Font */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <div className="flex justify-between text-[11px] text-violet-200/75 mb-1">
                    <span>Lebar Maksimal</span>
                    <span className="text-white font-semibold tabular-nums">
                      {Math.min(100, Math.max(50, typography.maxWidthPct ?? 92))}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={100}
                    step={2}
                    value={Math.min(100, Math.max(50, typography.maxWidthPct ?? 92))}
                    onChange={(e) => updateTyp({ maxWidthPct: Number(e.target.value) })}
                    className="w-full accent-violet-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-violet-200/75 mb-1">
                    <span>Min Font</span>
                    <span className="text-white font-semibold tabular-nums">
                      {Math.min(currentManualPx, Math.max(24, typography.minFontSize ?? 36))}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={24}
                    max={160}
                    step={2}
                    value={Math.min(160, Math.max(24, typography.minFontSize ?? 36))}
                    onChange={(e) => {
                      const nextMin = Number(e.target.value);
                      updateTyp({
                        minFontSize: nextMin,
                        maxFontSize: Math.max(nextMin, typography.maxFontSize || 96),
                      });
                    }}
                    className="w-full accent-violet-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-violet-200/75 mb-1">
                    <span>Max Font</span>
                    <span className="text-white font-semibold tabular-nums">
                      {Math.min(300, Math.max(24, typography.maxFontSize || 96))}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={48}
                    max={300}
                    step={2}
                    value={Math.min(300, Math.max(48, typography.maxFontSize || 96))}
                    onChange={(e) => {
                      const nextMax = Number(e.target.value);
                      updateTyp({
                        maxFontSize: nextMax,
                        minFontSize: Math.min(nextMax, typography.minFontSize ?? 36),
                        ...(activeScalingMode !== 'fill' ? { manualFontSize: nextMax } : {}),
                      });
                    }}
                    className="w-full accent-violet-500"
                  />
                </div>
              </div>

              {/* ProPresenter Spacing & Margin Sliders */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <div className="flex justify-between text-[11px] text-violet-200/75 mb-1">
                    <span>Margin Layar</span>
                    <span className="text-white font-semibold tabular-nums">
                      {typography.safeAreaPaddingPct ?? 4}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={18}
                    step={1}
                    value={Math.min(18, Math.max(1, typography.safeAreaPaddingPct ?? 4))}
                    onChange={(e) => updateTyp({ safeAreaPaddingPct: Number(e.target.value) })}
                    className="w-full accent-violet-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-violet-200/75 mb-1">
                    <span>Tinggi Baris</span>
                    <span className="text-white font-semibold tabular-nums">
                      {(typography.lineHeight ?? 1.15).toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={90}
                    max={180}
                    step={5}
                    value={Math.round((typography.lineHeight ?? 1.15) * 100)}
                    onChange={(e) => updateTyp({ lineHeight: Number(e.target.value) / 100 })}
                    className="w-full accent-violet-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-violet-200/75 mb-1">
                    <span>Jarak Huruf</span>
                    <span className="text-white font-semibold tabular-nums">
                      {(typography.letterSpacingEm ?? 0).toFixed(2)}em
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-4}
                    max={24}
                    step={1}
                    value={Math.round((typography.letterSpacingEm ?? 0) * 100)}
                    onChange={(e) => updateTyp({ letterSpacingEm: Number(e.target.value) / 100 })}
                    className="w-full accent-violet-500"
                  />
                </div>
              </div>

              {/* Colors & Text Box Opacity */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-center pt-0.5">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="color"
                    value={typography.textColor}
                    onChange={(e) => updateTyp({ textColor: e.target.value })}
                    className="w-7 h-7 rounded cursor-pointer bg-transparent border border-violet-400/30"
                  />
                  <span className="text-[11px] text-violet-100">Teks</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="color"
                    value={typography.accentColor || '#FDE68A'}
                    onChange={(e) => updateTyp({ accentColor: e.target.value })}
                    className="w-7 h-7 rounded cursor-pointer bg-transparent border border-violet-400/30"
                  />
                  <span className="text-[11px] text-violet-100">Aksen</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="color"
                    value={typography.outlineColor || '#000000'}
                    onChange={(e) => updateTyp({ outlineColor: e.target.value })}
                    className="w-7 h-7 rounded cursor-pointer bg-transparent border border-violet-400/30"
                  />
                  <span className="text-[11px] text-violet-100">Outline</span>
                </label>

                <div>
                  <div className="flex justify-between text-[10px] text-violet-200/75 mb-0.5">
                    <span>Kotak Teks</span>
                    <span className="text-white font-semibold tabular-nums">
                      {Math.round((typography.textBackgroundOpacity ?? 0) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={85}
                    step={5}
                    value={Math.round((typography.textBackgroundOpacity ?? 0) * 100)}
                    onChange={(e) => updateTyp({ textBackgroundOpacity: Number(e.target.value) / 100 })}
                    className="w-full accent-violet-500"
                  />
                </div>
              </div>

              {/* Clean Readability Toggles */}
              <div className="flex flex-wrap gap-2 pt-0.5">
                {[
                  { key: 'uppercaseLyrics' as const, label: 'HURUF BESAR' },
                  { key: 'textShadow' as const, label: 'Bayangan' },
                  { key: 'textOutline' as const, label: 'Outline' },
                ].map((toggle) => {
                  const active = Boolean(typography[toggle.key]);
                  return (
                    <button
                      key={toggle.key}
                      type="button"
                      onClick={() => updateTyp({ [toggle.key]: !active })}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition cursor-pointer ${
                        active
                          ? 'bg-violet-600/30 border-violet-400/60 text-white'
                          : 'bg-[#0D0822]/70 border-violet-400/20 text-violet-200/75 hover:text-white'
                      }`}
                    >
                      {active && <Check className="w-3 h-3" />}
                      {toggle.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-violet-400/20 bg-[#100A24]/90 flex flex-wrap items-center justify-end gap-2.5">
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
            onClick={() => void handleConfirm(false)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#241A4E] hover:bg-violet-500/30 border border-violet-400/30 text-xs font-semibold text-white transition disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            Simpan Tema
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleConfirm(true)}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full gw-pill-active text-xs font-semibold text-white transition disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Simpan & Jadikan Default Semua Lagu
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}
