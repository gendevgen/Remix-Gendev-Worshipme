import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Layers,
  Lock,
  Maximize2,
  Minimize2,
  Minus,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sliders,
  Sparkles,
  Trash2,
  Type as TypeIcon,
  Unlock,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import type {
  AutoFitMode,
  ImageMotionStyle,
  LyricsDisplayMode,
  MediaItem,
  MotionBackdropPreset,
  MotionDirection,
  MotionEngineConfig,
  MotionLyricLayout,
  MotionPalette,
  MotionQuality,
  ProgressiveLineStyle,
  SlideContent,
  TextAnimationEasing,
  TextEffectStyle,
  TextEntranceAnimation,
  TextExitAnimation,
  TypographyConfig,
  TypographyStyleId,
  WorshipTheme,
} from '@/src/types';
import { SlideCanvas } from '@/src/components/SlideCanvas';
import {
  DEFAULT_IMAGE_MOTION_URL,
  IMAGE_MOTION_STYLE_OPTIONS,
  MOTION_ENGINE_PRESETS,
  getMotionPresetDefaults,
  isMotionEngine2Preset,
  resolveMotionEngineConfig,
} from '@/src/components/MotionCanvasRenderer';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { api } from '@/src/services/api';
import {
  DEFAULT_TYPOGRAPHY,
  computeSlideAwareLayout,
  generateSlidesFromLyrics,
  resolveDesignResolution,
  resolveFontStack,
} from '@/src/utils/dynamicLyrics';
import {
  AUTO_FIT_MODE_OPTIONS,
  PROGRESSIVE_STYLE_OPTIONS,
  TEXT_ANIMATION_2_OPTIONS,
  TEXT_EXIT_ANIMATION_OPTIONS,
  TYPOGRAPHY_STYLE_LIBRARY,
} from '@/src/utils/typographyLibrary';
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
  onDelete?: (themeId: string) => Promise<void> | void;
  onResetBuiltIn?: (themeId: string) => Promise<void> | void;
  onOpenAiThemeStudio?: () => void;
}

type EditorTabId = 'background' | 'typography' | 'layout' | 'motion' | 'advanced';

const SOLID_SWATCHES = ['#090D1F', '#140B1A', '#071724', '#160B09', '#0B1A14', '#111827', '#000000'];
const QUICK_FONT_SIZES = [56, 76, 96, 120, 156, 210];
const PREVIEW_RESOLUTIONS = [
  { id: '1920x1080', label: '1920×1080 (Full HD 16:9)' },
  { id: '1600x900', label: '1600×900 (HD+ 16:9)' },
  { id: '1366x768', label: '1366×768 (Laptop 16:9)' },
  { id: '1280x720', label: '1280×720 (HD 16:9)' },
  { id: '1440x1080', label: '1440×1080 (Proyektor 4:3)' },
];
const MOTION_DIRECTIONS: Array<{ id: MotionDirection; label: string }> = [
  { id: 'normal', label: 'Normal' },
  { id: 'reverse', label: 'Mundur' },
  { id: 'up', label: 'Atas' },
  { id: 'down', label: 'Bawah' },
  { id: 'left', label: 'Kiri' },
  { id: 'right', label: 'Kanan' },
];
const EASING_OPTIONS: Array<{ id: TextAnimationEasing; label: string }> = [
  { id: 'ease_out', label: 'Ease Out (Studio)' },
  { id: 'cinematic', label: 'Cinematic Slow' },
  { id: 'spring', label: 'Spring Kinetic' },
  { id: 'ease_in_out', label: 'Ease In-Out' },
  { id: 'linear', label: 'Linear' },
];

const DEFAULT_SAMPLE_LYRICS =
  'Ku tahu Tuhan pasti buka jalan\nKasih setia-Mu tak pernah berubah\nEngkau Allah yang besar dan mulia\nSegala pujian hanya bagi-Mu';

const LEGACY_MOTION_PRESETS = MOTION_BACKDROP_PRESETS.filter(
  (p) => !isMotionEngine2Preset(p.id)
);

const LEGACY_ANIMATION_OPTIONS = TEXT_ANIMATION_OPTIONS.filter(
  (opt) => !TEXT_ANIMATION_2_OPTIONS.some((v2) => v2.id === opt.id)
);

export function ThemeEditorModal({
  open,
  initialTheme,
  mediaItems,
  onClose,
  onSave,
  onDelete,
  onResetBuiltIn,
  onOpenAiThemeStudio,
}: ThemeEditorModalProps) {
  const { settings } = useWorshipStore();
  const isEditing = Boolean(initialTheme);
  const [activeTab, setActiveTab] = useState<EditorTabId>('background');
  const [isFullscreenModal, setIsFullscreenModal] = useState(false);

  // Theme identity
  const [name, setName] = useState(initialTheme?.name || 'Tema Motion 2.0 Baru');
  const [description, setDescription] = useState(
    initialTheme?.description || 'Tema Motion Engine 2.0 & Tipografi modern siap proyektor'
  );

  // Background state
  const [backgroundType, setBackgroundType] = useState<WorshipTheme['backgroundType']>(
    initialTheme?.backgroundType || 'motion'
  );
  const [motionPreset, setMotionPreset] = useState<MotionBackdropPreset>(
    initialTheme?.motionPreset || 'prism_immersive'
  );
  const [motionConfig, setMotionConfig] = useState<MotionEngineConfig>(() =>
    resolveMotionEngineConfig(
      isMotionEngine2Preset(initialTheme?.motionPreset) ? initialTheme?.motionPreset : 'prism_immersive',
      initialTheme?.motionConfig
    )
  );
  const [customMotionPalette, setCustomMotionPalette] = useState<MotionPalette | undefined>(
    initialTheme?.customMotionPalette
  );
  const [backgroundUrl, setBackgroundUrl] = useState<string>(initialTheme?.backgroundUrl || '');
  const [backgroundColor, setBackgroundColor] = useState<string>(
    initialTheme?.backgroundColor || '#090D1F'
  );

  // Typography state (completely decoupled from Background)
  const [typography, setTypography] = useState<TypographyConfig>(() => {
    const base = {
      ...DEFAULT_TYPOGRAPHY,
      maxFontSize: 96,
      manualFontSize: 96,
      minFontSize: 36,
      maxWidthPct: 92,
      lineHeight: 1.15,
      autoFitMode: 'fit_stanza' as AutoFitMode,
      textScalingMode: 'consistent' as TypographyConfig['textScalingMode'],
      displayMode: 'double_line' as LyricsDisplayMode,
      progressiveStyle: 'top_to_bottom' as ProgressiveLineStyle,
      textAnimation: 'mask_reveal' as TextEntranceAnimation,
      textExitAnimation: 'fade_out' as TextExitAnimation,
      textAnimationSpeedMs: 560,
      ...(initialTheme?.typography || {}),
    };
    return base;
  });

  // Preview controls
  const [previewResolution, setPreviewResolution] = useState<string>(
    settings.display.projectorResolution || '1920x1080'
  );
  const [motionPaused, setMotionPaused] = useState(false);
  const [animNonce, setAnimNonce] = useState(0);
  const [sampleLyrics, setSampleLyrics] = useState(DEFAULT_SAMPLE_LYRICS);
  const [previewSlideIdx, setPreviewSlideIdx] = useState(0);
  const [fontSearch, setFontSearch] = useState('');
  const [fontPickerOpen, setFontPickerOpen] = useState(false);

  // Action feedback
  const [bgSourceTab, setBgSourceTab] = useState<'motion2' | 'legacy' | 'color' | 'media'>(() => {
    if (initialTheme?.backgroundType === 'color') return 'color';
    if (initialTheme?.backgroundType === 'image' || initialTheme?.backgroundType === 'video') return 'media';
    if (initialTheme?.motionPreset && !isMotionEngine2Preset(initialTheme.motionPreset)) return 'legacy';
    return 'motion2';
  });
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const designDims = useMemo(() => resolveDesignResolution(previewResolution), [previewResolution]);

  // Lock page scroll while modal is open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const visualMedia = useMemo(
    () => mediaItems.filter((m) => m.mediaType === 'image' || m.mediaType === 'video'),
    [mediaItems]
  );

  const filteredFonts = useMemo(() => {
    const q = fontSearch.trim().toLowerCase();
    if (!q) return WORSHIP_FONT_OPTIONS;
    return WORSHIP_FONT_OPTIONS.filter((f) => f.toLowerCase().includes(q));
  }, [fontSearch]);

  const previewSlides: SlideContent[] = useMemo(() => {
    const generated = generateSlidesFromLyrics(
      sampleLyrics || DEFAULT_SAMPLE_LYRICS,
      typography.displayMode,
      typography.longTextPolicy
    );
    const baseSlides: SlideContent[] =
      generated.length > 0
        ? generated
        : [
            {
              id: 'theme-preview-fallback',
              label: 'Preview',
              text: sampleLyrics.trim() || 'Ku tahu Tuhan pasti buka jalan',
              lines: [sampleLyrics.trim() || 'Ku tahu Tuhan pasti buka jalan'],
            },
          ];

    return baseSlides.map((s) => ({
      ...s,
      backgroundType,
      backgroundUrl: backgroundType === 'image' || backgroundType === 'video' ? backgroundUrl : undefined,
      backgroundColor,
      motionPreset: backgroundType === 'motion' ? motionPreset : 'none',
      motionConfig: backgroundType === 'motion' ? motionConfig : undefined,
      customMotionPalette: backgroundType === 'motion' ? customMotionPalette : undefined,
    }));
  }, [
    sampleLyrics,
    typography.displayMode,
    typography.longTextPolicy,
    backgroundType,
    backgroundUrl,
    backgroundColor,
    motionPreset,
    motionConfig,
    customMotionPalette,
  ]);

  const safeSlideIdx = Math.min(previewSlideIdx, Math.max(0, previewSlides.length - 1));
  const activePreviewSlide = previewSlides[safeSlideIdx] || previewSlides[0];
  const nextPreviewSlide = previewSlides[safeSlideIdx + 1] || null;

  const computedPreviewLayout = useMemo(() => {
    if (!activePreviewSlide) return { fontSize: typography.maxFontSize, lines: [''], overflowsMinFont: false, suggestSplit: false };
    return computeSlideAwareLayout(
      activePreviewSlide.text || '',
      activePreviewSlide,
      previewSlides,
      (s) => s.text || '',
      typography,
      designDims.width,
      designDims.height
    );
  }, [activePreviewSlide, previewSlides, typography, designDims.width, designDims.height]);

  if (!open) return null;

  const updateTyp = (patch: Partial<TypographyConfig>) => {
    setTypography((prev) => ({ ...prev, ...patch }));
  };

  const updateMotionCfg = (patch: Partial<MotionEngineConfig>) => {
    setMotionConfig((prev) => ({ ...prev, ...patch }));
  };

  const currentFontSize =
    typography.manualFontSize && typography.manualFontSize > 0
      ? typography.manualFontSize
      : typography.maxFontSize;

  const setExactFontSize = (px: number) => {
    const clamped = Math.min(300, Math.max(24, Math.round(px)));
    updateTyp({
      maxFontSize: clamped,
      manualFontSize: clamped,
      minFontSize: Math.min(typography.minFontSize, clamped),
    });
  };

  const applyTypographyStyle = (styleId: TypographyStyleId) => {
    const found = TYPOGRAPHY_STYLE_LIBRARY.find((s) => s.id === styleId);
    if (!found) return;
    // Strictly updates ONLY Typography properties — never touches Background / Motion!
    updateTyp({
      ...found.patch,
      typographyStyleId: styleId,
    });
    setAnimNonce((n) => n + 1);
    setStatusMsg(`Gaya tipografi "${found.name}" diterapkan (background tetap utuh).`);
  };

  const selectMotion2Preset = (presetId: MotionBackdropPreset) => {
    setBackgroundType('motion');
    setMotionPreset(presetId);
    setCustomMotionPalette(undefined);
    if (isMotionEngine2Preset(presetId)) {
      const defaults = getMotionPresetDefaults(presetId);
      const hasCustomBase =
        motionConfig.baseMediaType &&
        motionConfig.baseMediaType !== 'none' &&
        Boolean(motionConfig.baseMediaUrl) &&
        motionConfig.baseMediaUrl !== DEFAULT_IMAGE_MOTION_URL;
      if (hasCustomBase) {
        setMotionConfig({
          ...defaults,
          baseMediaType: motionConfig.baseMediaType,
          baseMediaUrl: motionConfig.baseMediaUrl,
          imageMotionStyle: motionConfig.imageMotionStyle || 'ken_burns',
          canvasOverlayOpacity: presetId === 'image_motion' ? 0.2 : 0.72,
        });
      } else {
        setMotionConfig(defaults);
      }
    }
    setBgSourceTab('motion2');
  };

  const handleResetMotion = () => {
    if (isMotionEngine2Preset(motionPreset)) {
      setMotionConfig(getMotionPresetDefaults(motionPreset));
      setStatusMsg('Pengaturan Motion Engine dikembalikan ke default preset.');
    }
  };

  const handleAutoFitModeChange = (mode: AutoFitMode) => {
    if (mode === 'fixed') {
      updateTyp({
        autoFitMode: 'fixed',
        textScalingMode: 'fixed',
        autoFitFullScreen: false,
        lockFontSize: true,
        manualFontSize: currentFontSize,
        maxFontSize: currentFontSize,
      });
    } else if (mode === 'manual') {
      updateTyp({
        autoFitMode: 'manual',
        textScalingMode: 'fixed',
        autoFitFullScreen: false,
        lockFontSize: false,
        manualFontSize: currentFontSize,
        maxFontSize: currentFontSize,
      });
    } else if (mode === 'fit_screen') {
      updateTyp({
        autoFitMode: 'fit_screen',
        textScalingMode: 'fill',
        autoFitFullScreen: true,
        lockFontSize: false,
        manualFontSize: null,
        maxFontSize: Math.max(currentFontSize, 220),
      });
    } else if (mode === 'fit_width' || mode === 'fit_height') {
      updateTyp({
        autoFitMode: mode,
        textScalingMode: 'fill',
        autoFitFullScreen: false,
        lockFontSize: false,
        manualFontSize: null,
        maxFontSize: Math.max(currentFontSize, 200),
      });
    } else {
      // fit_stanza
      updateTyp({
        autoFitMode: 'fit_stanza',
        textScalingMode: 'consistent',
        autoFitFullScreen: false,
        autoFitScope: 'stanza',
        lockFontSize: false,
        manualFontSize: currentFontSize,
        maxFontSize: currentFontSize,
      });
    }
  };

  const toggleLockFontSize = () => {
    const nextLock = !typography.lockFontSize;
    if (nextLock) {
      updateTyp({
        lockFontSize: true,
        autoFitMode: 'fixed',
        textScalingMode: 'fixed',
        autoFitFullScreen: false,
        manualFontSize: currentFontSize,
        maxFontSize: currentFontSize,
      });
    } else {
      updateTyp({
        lockFontSize: false,
        autoFitMode: typography.autoFitMode === 'fixed' ? 'fit_stanza' : typography.autoFitMode || 'fit_stanza',
        textScalingMode: typography.autoFitMode === 'fixed' ? 'consistent' : typography.textScalingMode,
      });
    }
  };

  const persistLocalMediaFile = async (file: File): Promise<{ url: string; isVideo: boolean }> => {
    const isVideo = file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogv)$/i.test(file.name);
    const persisted = await savePersistentMediaFromFile(file);
    let finalUrl = persisted.ref;
    if (isTauriDesktop()) {
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('read failed'));
          reader.readAsDataURL(file);
        });
        const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
        const savedPath = await saveFileToTauriStorage('themes', file.name, b64);
        if (savedPath) finalUrl = savedPath;
      } catch {
        // fallback to persistent IndexedDB ref
      }
    } else if (file.size <= 14 * 1024 * 1024) {
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('read failed'));
          reader.readAsDataURL(file);
        });
        const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
        const uploaded = await api.uploadMedia({
          filename: file.name,
          title: file.name,
          category: 'worship_backgrounds',
          mediaType: isVideo ? 'video' : 'image',
          mimeType: file.type || (isVideo ? 'video/mp4' : 'image/jpeg'),
          dataBase64: b64,
          folder: 'Themes',
        });
        if (uploaded?.url) finalUrl = uploaded.url;
      } catch {
        // offline persistent IndexedDB ref already ready
      }
    }
    return { url: finalUrl, isVideo };
  };

  const handleUploadBg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setStatusMsg(null);
    try {
      const { url, isVideo } = await persistLocalMediaFile(file);
      setBackgroundType(isVideo ? 'video' : 'image');
      setBackgroundUrl(url);
      setStatusMsg(`Media latar "${file.name}" berhasil diterapkan.`);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const applyLocalMediaToMotionEngine = (
    url: string,
    mediaKind: 'image' | 'video',
    mode: 'pure_motion' | 'base_layer',
    label?: string
  ) => {
    setBackgroundType('motion');
    setBgSourceTab('motion2');
    if (mode === 'pure_motion') {
      const defaults = getMotionPresetDefaults('image_motion');
      setMotionPreset('image_motion');
      setMotionConfig({
        ...defaults,
        speed: motionConfig.speed || defaults.speed,
        intensity: motionConfig.intensity || defaults.intensity,
        brightness: motionConfig.brightness || defaults.brightness,
        opacity: motionConfig.opacity || defaults.opacity,
        direction: motionConfig.direction || defaults.direction,
        baseMediaType: mediaKind,
        baseMediaUrl: url,
        imageMotionStyle: motionConfig.imageMotionStyle || 'ken_burns',
        canvasOverlayOpacity: mediaKind === 'video' ? 0 : 0.15,
      });
      setStatusMsg(
        mediaKind === 'video'
          ? `Video lokal "${label || 'Video'}" aktif sebagai Motion Video!`
          : `Gambar lokal "${label || 'Gambar'}" aktif sebagai Motion Gambar!`
      );
    } else {
      const activePreset = isMotionEngine2Preset(motionPreset) ? motionPreset : 'prism_immersive';
      setMotionPreset(activePreset);
      updateMotionCfg({
        baseMediaType: mediaKind,
        baseMediaUrl: url,
        imageMotionStyle: motionConfig.imageMotionStyle || 'ken_burns',
        canvasOverlayOpacity: activePreset === 'image_motion' ? 0.15 : 0.7,
      });
      setStatusMsg(
        `${mediaKind === 'video' ? 'Video' : 'Gambar'} lokal "${label || 'Media'}" dipasang sebagai lapisan dasar Motion Engine.`
      );
    }
  };

  const handleUploadMotionMedia = async (
    e: React.ChangeEvent<HTMLInputElement>,
    mode: 'pure_motion' | 'base_layer'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setStatusMsg(null);
    try {
      const { url, isVideo } = await persistLocalMediaFile(file);
      applyLocalMediaToMotionEngine(url, isVideo ? 'video' : 'image', mode, file.name);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const buildThemePayload = (asNewCopy = false, customNameOverride?: string): WorshipTheme => {
    const now = new Date().toISOString();
    const isMotion2 = backgroundType === 'motion' && isMotionEngine2Preset(motionPreset);
    const id =
      !asNewCopy && initialTheme?.id
        ? initialTheme.id
        : `theme-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const resolvedName = customNameOverride || (asNewCopy ? `${name.trim() || 'Tema Baru'} (Salinan)` : name.trim() || 'Tema Kustom');
    return {
      id,
      name: resolvedName,
      description: description.trim() || 'Tema Motion & Tipografi 2.0',
      isBuiltIn: !asNewCopy ? Boolean(initialTheme?.isBuiltIn) : false,
      backgroundType,
      motionPreset: backgroundType === 'motion' ? motionPreset : undefined,
      motionConfig: isMotion2 ? { ...motionConfig } : undefined,
      customMotionPalette: backgroundType === 'motion' && !isMotion2 ? customMotionPalette : undefined,
      backgroundUrl: backgroundType === 'image' || backgroundType === 'video' ? backgroundUrl : undefined,
      backgroundColor: backgroundType === 'color' ? backgroundColor : undefined,
      typography: {
        ...typography,
        uppercaseLyrics: typography.textTransform === 'uppercase',
      },
      createdAt: !asNewCopy && initialTheme?.createdAt ? initialTheme.createdAt : now,
      updatedAt: now,
    };
  };

  const handleSaveAction = async (setAsDefaultAll: boolean, asNew = false) => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const payload = buildThemePayload(asNew);
      await onSave(payload, setAsDefaultAll);
      if (asNew) {
        setStatusMsg(`Tersimpan sebagai tema baru "${payload.name}".`);
      } else {
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async () => {
    setSaving(true);
    try {
      const dup = buildThemePayload(true, `${name.trim() || 'Tema'} (Copy)`);
      await onSave(dup, false);
      setName(dup.name);
      setStatusMsg(`Tema berhasil diduplikasi sebagai "${dup.name}".`);
    } finally {
      setSaving(false);
    }
  };

  const handleResetTheme = async () => {
    if (initialTheme?.isBuiltIn) {
      const original = BUILT_IN_WORSHIP_THEMES.find((t) => t.id === initialTheme.id);
      if (original) {
        setName(original.name);
        setDescription(original.description);
        setBackgroundType(original.backgroundType);
        setMotionPreset(original.motionPreset || 'prism_immersive');
        setMotionConfig(
          resolveMotionEngineConfig(
            isMotionEngine2Preset(original.motionPreset) ? original.motionPreset : 'prism_immersive',
            original.motionConfig
          )
        );
        setCustomMotionPalette(original.customMotionPalette);
        setBackgroundUrl(original.backgroundUrl || '');
        setBackgroundColor(original.backgroundColor || '#090D1F');
        setTypography({ ...DEFAULT_TYPOGRAPHY, ...original.typography });
        if (onResetBuiltIn) {
          await onResetBuiltIn(original.id);
        }
        setStatusMsg('Tema bawaan berhasil direset ke pengaturan awal.');
        return;
      }
    }
    setBackgroundType('motion');
    setMotionPreset('prism_immersive');
    setMotionConfig(getMotionPresetDefaults('prism_immersive'));
    setCustomMotionPalette(undefined);
    setTypography({
      ...DEFAULT_TYPOGRAPHY,
      maxFontSize: 96,
      manualFontSize: 96,
      displayMode: 'double_line',
      textAnimation: 'mask_reveal',
    });
    setStatusMsg('Tema direset ke setelan standar 2.0.');
  };

  const handleExportJson = () => {
    const payload = buildThemePayload(false);
    const jsonStr = exportThemeToJson(payload);
    downloadThemeJsonFile(payload.name, jsonStr);
    setStatusMsg(`Tema "${payload.name}" diekspor ke file JSON (Format 2.0 kompatibel).`);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      const importedList = parseImportedThemesJson(raw);
      const first = importedList[0];
      setName(first.name);
      setDescription(first.description);
      setBackgroundType(first.backgroundType);
      setMotionPreset(first.motionPreset || 'prism_immersive');
      setMotionConfig(
        resolveMotionEngineConfig(
          isMotionEngine2Preset(first.motionPreset) ? first.motionPreset : 'prism_immersive',
          first.motionConfig
        )
      );
      setCustomMotionPalette(first.customMotionPalette);
      setBackgroundUrl(first.backgroundUrl || '');
      setBackgroundColor(first.backgroundColor || '#090D1F');
      setTypography(first.typography);
      setBgSourceTab(
        first.backgroundType === 'color'
          ? 'color'
          : first.backgroundType === 'image' || first.backgroundType === 'video'
          ? 'media'
          : first.motionPreset && isMotionEngine2Preset(first.motionPreset)
          ? 'motion2'
          : 'legacy'
      );
      setAnimNonce((n) => n + 1);
      setStatusMsg(`Berhasil memuat tema "${first.name}" dari JSON.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'File JSON tema tidak valid.');
    } finally {
      e.target.value = '';
    }
  };

  const tabs: Array<{ id: EditorTabId; label: string; icon: React.ReactNode }> = [
    { id: 'background', label: 'Background', icon: <Sparkles className="h-3.5 w-3.5" /> },
    { id: 'typography', label: 'Typography', icon: <TypeIcon className="h-3.5 w-3.5" /> },
    { id: 'layout', label: 'Lyrics Layout', icon: <Layers className="h-3.5 w-3.5" /> },
    { id: 'motion', label: 'Text Motion', icon: <Film className="h-3.5 w-3.5" /> },
    { id: 'advanced', label: 'Advanced', icon: <Sliders className="h-3.5 w-3.5" /> },
  ];

  const is4x3Preview = previewResolution === '1440x1080';

  const modalContent = (
    <div
      className="fixed inset-0 z-[140] flex items-center justify-center bg-[#04020e]/85 backdrop-blur-md p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Theme Editor Studio 2.0"
    >
      <div
        className={`relative flex flex-col overflow-hidden border border-violet-400/25 bg-[#0d0820] text-slate-100 shadow-[0_24px_80px_rgba(0,0,0,0.85)] ${
          isFullscreenModal
            ? 'w-full h-full rounded-none'
            : 'w-full max-w-[1380px] h-[94vh] max-h-[920px] rounded-2xl'
        }`}
      >
        {/* Top Studio Header */}
        <header className="flex items-center justify-between gap-3 border-b border-violet-400/20 bg-[#120b2c] px-4 py-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-lg shadow-violet-600/30">
              <Palette className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-sm font-bold text-white truncate">
                  Theme Studio 2.0
                </h2>
                <span className="rounded bg-violet-500/20 border border-violet-400/30 px-1.5 py-0.5 text-[10px] font-semibold text-violet-200">
                  {isEditing ? 'Edit Tema' : 'Tema Baru'}
                </span>
              </div>
              <p className="text-[11px] text-violet-200/65 truncate">
                Motion Engine 2.0 · Typography Library · Lyrics Mode 1/2 Baris & Progresif
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenAiThemeStudio && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAiThemeStudio();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400/30 bg-violet-500/15 px-2.5 py-1.5 text-xs font-medium text-violet-100 hover:bg-violet-500/25 transition-colors whitespace-nowrap"
              >
                <Wand2 className="h-3.5 w-3.5 text-violet-300" />
                Generator Otomatis
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsFullscreenModal((v) => !v)}
              className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-violet-200 hover:bg-white/10 hover:text-white transition-colors"
              title={isFullscreenModal ? 'Keluar Layar Penuh' : 'Perbesar Editor'}
            >
              {isFullscreenModal ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-violet-200 hover:bg-rose-500/25 hover:text-rose-200 transition-colors"
              title="Tutup (Esc)"
              aria-label="Tutup Theme Editor"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Main 2-Column Studio Workspace */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* LEFT PINNED PREVIEW STAGE (6 cols on lg) */}
          <aside className="lg:col-span-6 flex flex-col min-h-0 border-b lg:border-b-0 lg:border-r border-violet-400/20 bg-[#090518] p-4 gap-3 overflow-y-auto">
            {/* Live Preview Canvas Frame */}
            <div className="flex flex-col items-center justify-center rounded-xl border border-violet-400/25 bg-black/70 p-2 shadow-inner">
              <div
                className={`relative w-full overflow-hidden rounded-lg bg-black shadow-[0_12px_40px_rgba(0,0,0,0.75)] ${
                  is4x3Preview ? 'aspect-[4/3] max-h-[340px]' : 'aspect-video'
                }`}
              >
                <SlideCanvas
                  slide={activePreviewSlide}
                  peerSlides={previewSlides}
                  nextSlideText={nextPreviewSlide?.text ?? null}
                  fallbackBackgroundType={backgroundType}
                  fallbackBackgroundUrl={backgroundUrl}
                  fallbackMotionPreset={motionPreset}
                  fallbackMotionConfig={motionConfig}
                  fallbackCustomMotionPalette={customMotionPalette}
                  fallbackBackgroundColor={backgroundColor}
                  typography={typography}
                  animationNonce={animNonce}
                  motionPaused={motionPaused}
                  designResolution={previewResolution}
                  scale={0.38}
                />
              </div>
            </div>

            {/* Preview Transport & Resolution Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-400/20 bg-[#130c2e]/80 px-3 py-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMotionPaused((p) => !p)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    motionPaused
                      ? 'border-amber-400/40 bg-amber-500/20 text-amber-200'
                      : 'border-violet-400/25 bg-white/5 text-violet-100 hover:bg-violet-500/20'
                  }`}
                >
                  {motionPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                  {motionPaused ? 'Resume Motion' : 'Pause Motion'}
                </button>
                <button
                  type="button"
                  onClick={() => setAnimNonce((n) => n + 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-violet-400/25 bg-white/5 px-2.5 py-1 text-xs font-medium text-violet-100 hover:bg-violet-500/20 transition-colors whitespace-nowrap"
                >
                  <Play className="h-3 w-3 text-violet-300" />
                  Ulang Animasi
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewSlideIdx((i) => Math.max(0, i - 1))}
                  disabled={safeSlideIdx <= 0}
                  className="rounded-lg border border-white/10 bg-white/5 p-1 text-violet-200 hover:bg-white/10 disabled:opacity-40"
                  aria-label="Slide sebelumnya"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="text-[11px] font-mono tabular-nums text-violet-200/80 px-1">
                  {safeSlideIdx + 1}/{previewSlides.length}
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewSlideIdx((i) => Math.min(previewSlides.length - 1, i + 1))}
                  disabled={safeSlideIdx >= previewSlides.length - 1}
                  className="rounded-lg border border-white/10 bg-white/5 p-1 text-violet-200 hover:bg-white/10 disabled:opacity-40"
                  aria-label="Slide berikutnya"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
                <select
                  value={previewResolution}
                  onChange={(e) => setPreviewResolution(e.target.value)}
                  className="ml-1 rounded-lg border border-violet-400/25 bg-[#0d0822] px-2 py-1 text-[11px] text-violet-100 focus:outline-none focus:border-violet-400"
                  aria-label="Resolusi Preview"
                >
                  {PREVIEW_RESOLUTIONS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.id}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Live Typography Telemetry & Overflow Warning */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-3 tabular-nums">
                <span className="text-violet-200/70">
                  Ukuran Aktual:{' '}
                  <strong className="font-mono text-white">{computedPreviewLayout.fontSize}px</strong>
                </span>
                <span className="text-violet-200/70">
                  Font: <strong className="text-violet-200">{typography.fontFamily}</strong>
                </span>
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    typography.lockFontSize ? 'text-amber-300' : 'text-emerald-300'
                  }`}
                >
                  {typography.lockFontSize ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                  {typography.lockFontSize ? 'Terkunci' : typography.autoFitMode || 'Auto'}
                </span>
              </div>
              <span className="text-violet-300/70 font-mono">
                {designDims.width}×{designDims.height}
              </span>
            </div>

            {computedPreviewLayout.overflowsMinFont && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-300" />
                <span>
                  Teks melebihi batas area aman saat Font Size Lock aktif. Anda bisa memperkecil ukuran font, memperlebar area teks, atau mematikan Lock Font Size.
                </span>
              </div>
            )}

            {/* Theme Name, Description & Test Lyrics */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-violet-200/80 mb-1">
                  Nama Tema
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nama tema worship..."
                  className="w-full rounded-lg border border-violet-400/25 bg-[#140d30] px-3 py-1.5 text-xs text-white placeholder:text-violet-300/40 focus:border-violet-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-violet-200/80 mb-1">
                  Deskripsi Singkat
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Catatan gaya tema..."
                  className="w-full rounded-lg border border-violet-400/25 bg-[#140d30] px-3 py-1.5 text-xs text-white placeholder:text-violet-300/40 focus:border-violet-400 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-medium text-violet-200/80">
                  Lirik Uji Preview (Uji 1 baris, 2 baris & Progresif)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setSampleLyrics(DEFAULT_SAMPLE_LYRICS);
                    setPreviewSlideIdx(0);
                  }}
                  className="text-[10px] text-violet-300 hover:text-white"
                >
                  Reset Lirik Uji
                </button>
              </div>
              <textarea
                rows={2}
                value={sampleLyrics}
                onChange={(e) => {
                  setSampleLyrics(e.target.value);
                  setPreviewSlideIdx(0);
                }}
                className="w-full rounded-lg border border-violet-400/20 bg-[#140d30] px-3 py-1.5 text-xs text-slate-100 focus:border-violet-400 focus:outline-none resize-none"
              />
            </div>

            {statusMsg && (
              <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-200">
                {statusMsg}
              </div>
            )}
          </aside>

          {/* RIGHT 5-TAB CONTROL STUDIO (6 cols on lg) */}
          <section className="lg:col-span-6 flex flex-col min-h-0 overflow-hidden bg-[#0e0924]">
            {/* 5 Clean Studio Tabs */}
            <nav
              className="flex items-center gap-1 border-b border-violet-400/20 bg-[#130c2e] px-3 py-2 overflow-x-auto no-scrollbar shrink-0"
              aria-label="Tab Pengaturan Tema"
            >
              {tabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-md shadow-violet-700/40'
                        : 'text-violet-200/75 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    {tab.icon}
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            {/* Tab Panel Body */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-5">
              {/* TAB 1: BACKGROUND & MOTION ENGINE 2.0 */}
              {activeTab === 'background' && (
                <>
                  {/* Background Type Switcher */}
                  <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-[#160f36] p-1 border border-violet-400/20">
                    {(
                      [
                        { id: 'motion2', label: 'Motion 2.0' },
                        { id: 'legacy', label: 'Motion Klasik' },
                        { id: 'color', label: 'Warna Solid' },
                        { id: 'media', label: 'Gambar/Video' },
                      ] as const
                    ).map((src) => (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => {
                          setBgSourceTab(src.id);
                          if (src.id === 'motion2') {
                            setBackgroundType('motion');
                            if (!isMotionEngine2Preset(motionPreset)) {
                              selectMotion2Preset('prism_immersive');
                            }
                          } else if (src.id === 'legacy') {
                            setBackgroundType('motion');
                            if (isMotionEngine2Preset(motionPreset) || motionPreset === 'none') {
                              setMotionPreset('fire_rays');
                            }
                          } else if (src.id === 'color') {
                            setBackgroundType('color');
                          } else if (src.id === 'media') {
                            setBackgroundType(backgroundUrl.match(/\.(mp4|webm|mov)$/i) ? 'video' : 'image');
                          }
                        }}
                        className={`rounded-lg py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          bgSourceTab === src.id
                            ? 'bg-violet-600 text-white shadow'
                            : 'text-violet-200/75 hover:text-white'
                        }`}
                      >
                        {src.label}
                      </button>
                    ))}
                  </div>

                  {/* Motion Engine 2.0 — 7 Real Canvas Renderers */}
                  {bgSourceTab === 'motion2' && (
                    <div className="space-y-4">
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-violet-200">
                            8 Motion Engine 2.0 Presets (Canvas & Motion Gambar)
                          </h3>
                          <button
                            type="button"
                            onClick={handleResetMotion}
                            className="inline-flex items-center gap-1 rounded-md border border-violet-400/25 bg-white/5 px-2 py-1 text-[11px] text-violet-200 hover:bg-violet-500/20"
                          >
                            <RotateCcw className="h-3 w-3" /> Reset Motion
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {MOTION_ENGINE_PRESETS.map((preset) => {
                            const selected = backgroundType === 'motion' && motionPreset === preset.id;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => selectMotion2Preset(preset.id)}
                                className={`flex items-center gap-3 rounded-xl border p-2.5 text-left transition-all ${
                                  selected
                                    ? 'border-violet-400 bg-violet-600/20 shadow-[0_0_20px_rgba(139,92,246,0.28)]'
                                    : 'border-white/10 bg-[#150e33]/75 hover:border-violet-400/40'
                                }`}
                              >
                                <div
                                  className="h-11 w-14 shrink-0 rounded-lg border border-white/15 shadow-inner flex items-center justify-center"
                                  style={{ background: preset.previewGradient }}
                                >
                                  {preset.id === 'image_motion' && (
                                    <ImageIcon className="h-4 w-4 text-white/90 drop-shadow" />
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-xs font-bold text-white truncate">
                                      {preset.label}
                                    </span>
                                    {selected && <Check className="h-3.5 w-3.5 text-violet-300 shrink-0" />}
                                  </div>
                                  <p className="text-[10px] text-violet-200/70 line-clamp-2 mt-0.5">
                                    {preset.desc}
                                  </p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Local Image / Video Motion & Base Layer Studio */}
                      <div className="rounded-xl border border-violet-400/25 bg-[#150d34]/95 p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                              <ImageIcon className="h-3.5 w-3.5 text-violet-300" />
                              Media Lokal sebagai Motion / Lapisan Dasar
                            </h4>
                            <p className="text-[10px] text-violet-200/70 mt-0.5">
                              Unggah gambar/video dari PC untuk dijadikan Motion Gambar saja atau latar dasar di balik efek Motion 2.0.
                            </p>
                          </div>
                          {motionConfig.baseMediaType &&
                            motionConfig.baseMediaType !== 'none' &&
                            motionPreset !== 'image_motion' && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateMotionCfg({
                                    baseMediaType: 'none',
                                    baseMediaUrl: undefined,
                                    canvasOverlayOpacity: 1,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-rose-400/30 bg-rose-500/15 px-2 py-1 text-[10px] font-semibold text-rose-200 hover:bg-rose-500/25"
                              >
                                <X className="h-3 w-3" /> Hapus Dasar
                              </button>
                            )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-violet-400/45 bg-violet-500/15 px-3 py-2.5 text-[11px] font-semibold text-violet-100 hover:bg-violet-500/25 cursor-pointer transition-colors text-center">
                            <Upload className="h-3.5 w-3.5 shrink-0 text-violet-300" />
                            <span>
                              {uploading ? 'Mengunggah...' : 'Unggah Gambar/Video → Motion Saja'}
                            </span>
                            <input
                              type="file"
                              accept="image/*,video/*"
                              onChange={(e) => void handleUploadMotionMedia(e, 'pure_motion')}
                              className="hidden"
                            />
                          </label>

                          <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-indigo-400/40 bg-indigo-500/10 px-3 py-2.5 text-[11px] font-semibold text-indigo-100 hover:bg-indigo-500/20 cursor-pointer transition-colors text-center">
                            <Layers className="h-3.5 w-3.5 shrink-0 text-indigo-300" />
                            <span>
                              {uploading ? 'Mengunggah...' : 'Unggah Gambar/Video → Dasar Efek'}
                            </span>
                            <input
                              type="file"
                              accept="image/*,video/*"
                              onChange={(e) => void handleUploadMotionMedia(e, 'base_layer')}
                              className="hidden"
                            />
                          </label>
                        </div>

                        {(motionPreset === 'image_motion' ||
                          (motionConfig.baseMediaType &&
                            motionConfig.baseMediaType !== 'none' &&
                            Boolean(motionConfig.baseMediaUrl))) && (
                          <div className="space-y-3 rounded-lg border border-white/10 bg-black/25 p-2.5">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="text-violet-200/80">
                                Sumber Aktif:{' '}
                                <strong className="text-white">
                                  {motionConfig.baseMediaType === 'video'
                                    ? 'Video Lokal (Looping Motion)'
                                    : motionConfig.baseMediaUrl &&
                                      motionConfig.baseMediaUrl !== DEFAULT_IMAGE_MOTION_URL
                                    ? 'Gambar Lokal (Motion Gambar)'
                                    : 'Gambar Bawaan (Motion Gambar)'}
                                </strong>
                              </span>
                              <span className="rounded bg-violet-500/20 border border-violet-400/30 px-1.5 py-0.5 text-[10px] font-semibold text-violet-200">
                                {motionPreset === 'image_motion' ? 'Motion Media' : 'Dasar + Efek 2.0'}
                              </span>
                            </div>

                            {motionConfig.baseMediaType !== 'video' && (
                              <div>
                                <div className="text-[11px] font-semibold text-violet-200/85 mb-1.5">
                                  Gaya Gerakan Motion Gambar (6 Mode)
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                                  {IMAGE_MOTION_STYLE_OPTIONS.map((st) => {
                                    const active = (motionConfig.imageMotionStyle || 'ken_burns') === st.id;
                                    return (
                                      <button
                                        key={st.id}
                                        type="button"
                                        onClick={() => updateMotionCfg({ imageMotionStyle: st.id as ImageMotionStyle })}
                                        className={`rounded-lg border px-2 py-1.5 text-left transition-colors ${
                                          active
                                            ? 'border-violet-400 bg-violet-600/30 text-white'
                                            : 'border-white/10 bg-white/5 text-violet-200/80 hover:border-violet-400/40'
                                        }`}
                                      >
                                        <div className="text-[11px] font-bold truncate">{st.label}</div>
                                        <div className="text-[9px] text-violet-200/65 truncate">{st.desc}</div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            <label className="block space-y-1">
                              <div className="flex justify-between text-[11px]">
                                <span className="text-violet-200/85">
                                  {motionPreset === 'image_motion'
                                    ? 'Efek Cahaya & Partikel Tambahan (0% = Murni Gambar/Video)'
                                    : 'Intensitas Efek Motion di Atas Dasar Lokal'}
                                </span>
                                <span className="font-mono tabular-nums text-white">
                                  {Math.round(
                                    (motionConfig.canvasOverlayOpacity ??
                                      (motionPreset === 'image_motion' ? 0.25 : 0.72)) * 100
                                  )}
                                  %
                                </span>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={1}
                                step={0.05}
                                value={
                                  motionConfig.canvasOverlayOpacity ??
                                  (motionPreset === 'image_motion' ? 0.25 : 0.72)
                                }
                                onChange={(e) => updateMotionCfg({ canvasOverlayOpacity: Number(e.target.value) })}
                                className="w-full accent-violet-500"
                              />
                            </label>
                          </div>
                        )}

                        {visualMedia.length > 0 && (
                          <div>
                            <div className="text-[10px] font-semibold text-violet-200/75 mb-1.5">
                              Atau Pilih Cepat dari Pustaka Media Lokal ({visualMedia.length})
                            </div>
                            <div className="grid grid-cols-4 gap-1.5 max-h-28 overflow-y-auto pr-1">
                              {visualMedia.slice(0, 12).map((m) => {
                                const isActiveBase = motionConfig.baseMediaUrl === m.url;
                                return (
                                  <button
                                    key={m.id}
                                    type="button"
                                    onClick={() =>
                                      applyLocalMediaToMotionEngine(
                                        m.url,
                                        m.mediaType === 'video' ? 'video' : 'image',
                                        motionPreset === 'image_motion' ? 'pure_motion' : 'base_layer',
                                        m.title
                                      )
                                    }
                                    className={`relative aspect-video rounded-md overflow-hidden border transition-all ${
                                      isActiveBase
                                        ? 'border-violet-400 ring-2 ring-violet-400/50'
                                        : 'border-white/10 hover:border-violet-400/50'
                                    }`}
                                    title={`Gunakan "${m.title}" di Motion Engine`}
                                  >
                                    {m.mediaType === 'video' ? (
                                      <div className="flex h-full w-full items-center justify-center bg-[#1c1342] text-violet-300">
                                        <Film className="h-4 w-4" />
                                      </div>
                                    ) : (
                                      <img src={m.url} alt={m.title} className="h-full w-full object-cover" />
                                    )}
                                    <span className="absolute inset-x-0 bottom-0 bg-black/75 px-1 py-0.5 text-[9px] text-white truncate">
                                      {m.title}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Motion Parameter Sliders */}
                      <div className="rounded-xl border border-violet-400/20 bg-[#140d30]/90 p-3.5 space-y-3">
                        <h4 className="text-xs font-bold text-violet-100">Kontrol Animasi & Pencahayaan</h4>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <label className="space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span className="text-violet-200/80">Kecepatan Motion</span>
                              <span className="font-mono tabular-nums text-white">{motionConfig.speed.toFixed(2)}x</span>
                            </div>
                            <input
                              type="range"
                              min={0.1}
                              max={3}
                              step={0.05}
                              value={motionConfig.speed}
                              onChange={(e) => updateMotionCfg({ speed: Number(e.target.value) })}
                              className="w-full accent-violet-500"
                            />
                          </label>

                          <label className="space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span className="text-violet-200/80">Intensitas Motion</span>
                              <span className="font-mono tabular-nums text-white">{Math.round(motionConfig.intensity * 100)}%</span>
                            </div>
                            <input
                              type="range"
                              min={0.1}
                              max={2}
                              step={0.05}
                              value={motionConfig.intensity}
                              onChange={(e) => updateMotionCfg({ intensity: Number(e.target.value) })}
                              className="w-full accent-violet-500"
                            />
                          </label>

                          <label className="space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span className="text-violet-200/80">Kecerahan Background</span>
                              <span className="font-mono tabular-nums text-white">{Math.round(motionConfig.brightness * 100)}%</span>
                            </div>
                            <input
                              type="range"
                              min={0.3}
                              max={1.7}
                              step={0.05}
                              value={motionConfig.brightness}
                              onChange={(e) => updateMotionCfg({ brightness: Number(e.target.value) })}
                              className="w-full accent-violet-500"
                            />
                          </label>

                          <label className="space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span className="text-violet-200/80">Opacity Background</span>
                              <span className="font-mono tabular-nums text-white">{Math.round(motionConfig.opacity * 100)}%</span>
                            </div>
                            <input
                              type="range"
                              min={0.2}
                              max={1}
                              step={0.05}
                              value={motionConfig.opacity}
                              onChange={(e) => updateMotionCfg({ opacity: Number(e.target.value) })}
                              className="w-full accent-violet-500"
                            />
                          </label>

                          <label className="space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span className="text-violet-200/80">Kepadatan Partikel</span>
                              <span className="font-mono tabular-nums text-white">{Math.round(motionConfig.particleDensity * 100)}%</span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={1.5}
                              step={0.05}
                              value={motionConfig.particleDensity}
                              onChange={(e) => updateMotionCfg({ particleDensity: Number(e.target.value) })}
                              className="w-full accent-violet-500"
                            />
                          </label>

                          <label className="space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span className="text-violet-200/80">Pencahayaan / Lighting</span>
                              <span className="font-mono tabular-nums text-white">{Math.round(motionConfig.lighting * 100)}%</span>
                            </div>
                            <input
                              type="range"
                              min={0.2}
                              max={1.8}
                              step={0.05}
                              value={motionConfig.lighting}
                              onChange={(e) => updateMotionCfg({ lighting: Number(e.target.value) })}
                              className="w-full accent-violet-500"
                            />
                          </label>
                        </div>

                        {/* 3 Custom Motion Colors */}
                        <div className="grid grid-cols-3 gap-2 pt-1">
                          {(
                            [
                              { key: 'primaryColor', label: 'Warna Dasar' },
                              { key: 'secondaryColor', label: 'Warna Utama' },
                              { key: 'accentColor', label: 'Warna Aksen' },
                            ] as const
                          ).map((item) => (
                            <label
                              key={item.key}
                              className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 cursor-pointer"
                            >
                              <input
                                type="color"
                                value={motionConfig[item.key]}
                                onChange={(e) => updateMotionCfg({ [item.key]: e.target.value })}
                                className="h-6 w-6 rounded border-0 bg-transparent cursor-pointer"
                              />
                              <div className="min-w-0">
                                <div className="text-[10px] text-violet-200/70">{item.label}</div>
                                <div className="text-[10px] font-mono text-white uppercase">
                                  {motionConfig[item.key]}
                                </div>
                              </div>
                            </label>
                          ))}
                        </div>

                        {/* Animation Direction */}
                        <div>
                          <span className="block text-[11px] text-violet-200/80 mb-1.5">Arah Gerakan</span>
                          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                            {MOTION_DIRECTIONS.map((dir) => (
                              <button
                                key={dir.id}
                                type="button"
                                onClick={() => updateMotionCfg({ direction: dir.id })}
                                className={`rounded-lg border py-1 text-[11px] font-medium transition-colors ${
                                  motionConfig.direction === dir.id
                                    ? 'border-violet-400 bg-violet-600/30 text-white'
                                    : 'border-white/10 bg-white/5 text-violet-200/75 hover:text-white'
                                }`}
                              >
                                {dir.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Legacy Motion Presets */}
                  {bgSourceTab === 'legacy' && (
                    <div className="grid grid-cols-2 gap-2">
                      {LEGACY_MOTION_PRESETS.map((preset) => {
                        const selected = backgroundType === 'motion' && motionPreset === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setBackgroundType('motion');
                              setMotionPreset(preset.id);
                              setCustomMotionPalette(undefined);
                            }}
                            className={`flex items-center gap-2.5 rounded-xl border p-2 text-left transition-all ${
                              selected
                                ? 'border-violet-400 bg-violet-600/20'
                                : 'border-white/10 bg-[#150e33]/75 hover:border-violet-400/40'
                            }`}
                          >
                            <div
                              className="h-9 w-12 shrink-0 rounded-md border border-white/15"
                              style={{ background: preset.previewGradient }}
                            />
                            <span className="text-[11px] font-semibold text-white line-clamp-2">
                              {preset.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Solid Color Background */}
                  {bgSourceTab === 'color' && (
                    <div className="rounded-xl border border-violet-400/20 bg-[#140d30] p-4 space-y-3">
                      <div className="flex items-center gap-3">
                        <input
                          type="color"
                          value={backgroundColor}
                          onChange={(e) => {
                            setBackgroundType('color');
                            setBackgroundColor(e.target.value);
                          }}
                          className="h-10 w-14 rounded-lg border border-white/20 bg-transparent cursor-pointer"
                        />
                        <div>
                          <div className="text-xs font-bold text-white">Warna Latar Solid</div>
                          <div className="text-[11px] font-mono text-violet-200/70">{backgroundColor.toUpperCase()}</div>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {SOLID_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => {
                              setBackgroundType('color');
                              setBackgroundColor(hex);
                            }}
                            className={`h-8 w-8 rounded-lg border-2 ${
                              backgroundColor.toLowerCase() === hex.toLowerCase()
                                ? 'border-violet-400 scale-110'
                                : 'border-white/20'
                            }`}
                            style={{ backgroundColor: hex }}
                            title={hex}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Image / Video Background */}
                  {bgSourceTab === 'media' && (
                    <div className="space-y-3">
                      <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-violet-400/40 bg-violet-500/10 py-4 text-xs font-semibold text-violet-100 hover:bg-violet-500/20 cursor-pointer transition-colors">
                        <Upload className="h-4 w-4 text-violet-300" />
                        {uploading ? 'Mengunggah media...' : 'Unggah Gambar / Video Latar dari PC'}
                        <input
                          type="file"
                          accept="image/*,video/*"
                          onChange={handleUploadBg}
                          className="hidden"
                        />
                      </label>

                      {backgroundUrl && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-400/30 bg-violet-600/15 px-3 py-2.5">
                          <span className="text-[11px] text-violet-100">
                            Ingin menggerakkan {backgroundType === 'video' ? 'video' : 'gambar'} ini dengan Motion Engine 2.0?
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                applyLocalMediaToMotionEngine(
                                  backgroundUrl,
                                  backgroundType === 'video' ? 'video' : 'image',
                                  'pure_motion',
                                  'Media Latar'
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-violet-500"
                            >
                              <Sparkles className="h-3 w-3" /> Jadikan Motion Gambar/Video
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                applyLocalMediaToMotionEngine(
                                  backgroundUrl,
                                  backgroundType === 'video' ? 'video' : 'image',
                                  'base_layer',
                                  'Media Latar'
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-violet-400/35 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-violet-100 hover:bg-white/10"
                            >
                              <Layers className="h-3 w-3" /> Pakai sbg Dasar Efek
                            </button>
                          </div>
                        </div>
                      )}

                      {visualMedia.length > 0 && (
                        <div>
                          <div className="text-[11px] font-semibold text-violet-200/80 mb-2">
                            Pilih dari Pustaka Media ({visualMedia.length})
                          </div>
                          <div className="grid grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                            {visualMedia.map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => {
                                  setBackgroundType(m.mediaType === 'video' ? 'video' : 'image');
                                  setBackgroundUrl(m.url);
                                }}
                                className={`group relative aspect-video rounded-lg overflow-hidden border ${
                                  backgroundUrl === m.url
                                    ? 'border-violet-400 ring-2 ring-violet-400/50'
                                    : 'border-white/10 hover:border-violet-400/50'
                                }`}
                              >
                                {m.mediaType === 'video' ? (
                                  <div className="flex h-full w-full items-center justify-center bg-[#150e33] text-violet-300">
                                    <Film className="h-5 w-5" />
                                  </div>
                                ) : (
                                  <img src={m.url} alt={m.title} className="h-full w-full object-cover" />
                                )}
                                <span className="absolute inset-x-0 bottom-0 bg-black/75 px-1.5 py-0.5 text-[10px] text-white truncate">
                                  {m.title}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              {/* TAB 2: TYPOGRAPHY ENGINE */}
              {activeTab === 'typography' && (
                <>
                  {/* 10 Independent Typography Style Library */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-violet-200">
                        Typography Style Library (10 Gaya Independen)
                      </h3>
                      <span className="text-[10px] text-violet-300/70">
                        Tidak mengubah background
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {TYPOGRAPHY_STYLE_LIBRARY.map((style) => {
                        const selected = typography.typographyStyleId === style.id;
                        return (
                          <button
                            key={style.id}
                            type="button"
                            onClick={() => applyTypographyStyle(style.id)}
                            className={`rounded-xl border px-3 py-2 text-left transition-all ${
                              selected
                                ? 'border-violet-400 bg-violet-600/25 shadow-sm'
                                : 'border-white/10 bg-[#150e33]/75 hover:border-violet-400/40'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className="text-xs font-bold text-white truncate"
                                style={{ fontFamily: resolveFontStack(style.patch.fontFamily) }}
                              >
                                {style.name}
                              </span>
                              {selected && <Check className="h-3.5 w-3.5 text-violet-300 shrink-0" />}
                            </div>
                            <p className="text-[10px] text-violet-200/70 truncate mt-0.5">
                              {style.patch.fontFamily} · {style.desc}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Prominent Font Size Studio */}
                  <div className="rounded-xl border border-violet-400/25 bg-[#140d30] p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-bold text-white">Ukuran Font & Pengunci</h4>
                      <button
                        type="button"
                        onClick={toggleLockFontSize}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          typography.lockFontSize
                            ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                            : 'border-white/15 bg-white/5 text-violet-200 hover:bg-white/10'
                        }`}
                      >
                        {typography.lockFontSize ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                        {typography.lockFontSize ? 'Font Size Lock AKTIF' : 'Lock Font Size'}
                      </button>
                    </div>

                    {/* Stepper + Numeric Input + Slider */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setExactFontSize(currentFontSize - 4)}
                        className="rounded-lg border border-white/15 bg-white/5 p-2 text-white hover:bg-violet-500/25"
                        aria-label="Perkecil ukuran font"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <input
                        type="range"
                        min={24}
                        max={300}
                        step={1}
                        value={currentFontSize}
                        onChange={(e) => setExactFontSize(Number(e.target.value))}
                        className="flex-1 accent-violet-500"
                        aria-label="Slider ukuran font"
                      />
                      <button
                        type="button"
                        onClick={() => setExactFontSize(currentFontSize + 4)}
                        className="rounded-lg border border-white/15 bg-white/5 p-2 text-white hover:bg-violet-500/25"
                        aria-label="Perbesar ukuran font"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <div className="flex items-center rounded-lg border border-violet-400/30 bg-[#0b061d] px-2 py-1">
                        <input
                          type="number"
                          min={24}
                          max={300}
                          value={currentFontSize}
                          onChange={(e) => setExactFontSize(Number(e.target.value) || 24)}
                          className="w-12 bg-transparent text-right font-mono text-xs font-bold text-white focus:outline-none tabular-nums"
                          aria-label="Input angka ukuran font"
                        />
                        <span className="ml-1 text-[10px] text-violet-300">px</span>
                      </div>
                    </div>

                    {/* Quick Presets + Reset Size */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1">
                        {QUICK_FONT_SIZES.map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => setExactFontSize(sz)}
                            className={`rounded-md border px-2 py-0.5 font-mono text-[11px] tabular-nums transition-colors ${
                              currentFontSize === sz
                                ? 'border-violet-400 bg-violet-600 text-white'
                                : 'border-white/10 bg-white/5 text-violet-200 hover:bg-white/10'
                            }`}
                          >
                            {sz}px
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setExactFontSize(96)}
                        className="text-[11px] text-violet-300 hover:text-white inline-flex items-center gap-1"
                      >
                        <RotateCcw className="h-3 w-3" /> Reset 96px
                      </button>
                    </div>

                    {/* Min / Max Font Size Bounds */}
                    <div className="grid grid-cols-2 gap-3 pt-1 border-t border-white/10">
                      <label className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-violet-200/75">Min Font Size</span>
                          <span className="font-mono tabular-nums text-white">{typography.minFontSize}px</span>
                        </div>
                        <input
                          type="range"
                          min={24}
                          max={Math.min(180, typography.maxFontSize)}
                          step={2}
                          value={typography.minFontSize}
                          onChange={(e) => updateTyp({ minFontSize: Number(e.target.value) })}
                          className="w-full accent-violet-500"
                        />
                      </label>
                      <label className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-violet-200/75">Max Font Size</span>
                          <span className="font-mono tabular-nums text-white">{typography.maxFontSize}px</span>
                        </div>
                        <input
                          type="range"
                          min={40}
                          max={300}
                          step={2}
                          value={typography.maxFontSize}
                          onChange={(e) =>
                            updateTyp({
                              maxFontSize: Number(e.target.value),
                              manualFontSize: typography.manualFontSize ? Number(e.target.value) : null,
                            })
                          }
                          className="w-full accent-violet-500"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Visual Font Picker (Shows Rendered Sample for Every Font!) */}
                  <div className="rounded-xl border border-violet-400/20 bg-[#140d30] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">Font Family</span>
                      <button
                        type="button"
                        onClick={() => setFontPickerOpen((o) => !o)}
                        className="rounded-lg border border-violet-400/35 bg-violet-500/15 px-3 py-1 text-xs font-semibold text-white hover:bg-violet-500/25"
                        style={{ fontFamily: resolveFontStack(typography.fontFamily) }}
                      >
                        {typography.fontFamily} ▾
                      </button>
                    </div>

                    {fontPickerOpen && (
                      <div className="space-y-2 pt-1">
                        <div className="relative">
                          <Search className="h-3.5 w-3.5 text-violet-300/60 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={fontSearch}
                            onChange={(e) => setFontSearch(e.target.value)}
                            placeholder="Cari font (Montserrat, Playfair, Inter, Bebas...)"
                            className="w-full rounded-lg border border-white/15 bg-[#0b061d] pl-8 pr-3 py-1.5 text-xs text-white focus:border-violet-400 focus:outline-none"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
                          {filteredFonts.map((font) => {
                            const selected = typography.fontFamily === font;
                            return (
                              <button
                                key={font}
                                type="button"
                                onClick={() => {
                                  updateTyp({ fontFamily: font });
                                  setFontPickerOpen(false);
                                }}
                                className={`flex flex-col rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                                  selected
                                    ? 'border-violet-400 bg-violet-600/25'
                                    : 'border-white/10 bg-black/25 hover:border-violet-400/40'
                                }`}
                              >
                                <span className="text-[10px] text-violet-300/80">{font}</span>
                                <span
                                  className="text-sm text-white truncate"
                                  style={{ fontFamily: resolveFontStack(font) }}
                                >
                                  Kasih Setia Tuhan
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Weight, Letter Spacing, Line Height, Transform */}
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <label className="space-y-1">
                        <span className="text-[11px] text-violet-200/80">Font Weight</span>
                        <select
                          value={typography.fontWeight}
                          onChange={(e) => updateTyp({ fontWeight: Number(e.target.value) })}
                          className="w-full rounded-lg border border-white/15 bg-[#0b061d] px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value={400}>400 — Regular</option>
                          <option value={500}>500 — Medium</option>
                          <option value={600}>600 — SemiBold</option>
                          <option value={700}>700 — Bold</option>
                          <option value={800}>800 — ExtraBold</option>
                          <option value={900}>900 — Black</option>
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="text-[11px] text-violet-200/80">Text Transform</span>
                        <select
                          value={typography.textTransform || (typography.uppercaseLyrics ? 'uppercase' : 'none')}
                          onChange={(e) => {
                            const val = e.target.value as NonNullable<TypographyConfig['textTransform']>;
                            updateTyp({ textTransform: val, uppercaseLyrics: val === 'uppercase' });
                          }}
                          className="w-full rounded-lg border border-white/15 bg-[#0b061d] px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="none">Normal (Sesuai Lirik)</option>
                          <option value="uppercase">UPPERCASE (Kapital)</option>
                          <option value="capitalize">Title Case</option>
                          <option value="lowercase">lowercase</option>
                        </select>
                      </label>

                      <label className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-violet-200/80">Line Height</span>
                          <span className="font-mono tabular-nums text-white">{(typography.lineHeight ?? 1.15).toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={0.9}
                          max={1.8}
                          step={0.02}
                          value={typography.lineHeight ?? 1.15}
                          onChange={(e) => updateTyp({ lineHeight: Number(e.target.value) })}
                          className="w-full accent-violet-500"
                        />
                      </label>

                      <label className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-violet-200/80">Letter Spacing</span>
                          <span className="font-mono tabular-nums text-white">{(typography.letterSpacingEm ?? 0).toFixed(2)}em</span>
                        </div>
                        <input
                          type="range"
                          min={-0.05}
                          max={0.24}
                          step={0.01}
                          value={typography.letterSpacingEm ?? 0}
                          onChange={(e) => updateTyp({ letterSpacingEm: Number(e.target.value) })}
                          className="w-full accent-violet-500"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Colors, Shadow, Outline, Glow, Opacity, Text Background */}
                  <div className="rounded-xl border border-violet-400/20 bg-[#140d30] p-3.5 space-y-3">
                    <h4 className="text-xs font-bold text-white">Warna & Efek Teks</h4>

                    <div className="grid grid-cols-3 gap-2">
                      <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 cursor-pointer">
                        <input
                          type="color"
                          value={typography.textColor}
                          onChange={(e) => updateTyp({ textColor: e.target.value })}
                          className="h-6 w-6 bg-transparent border-0 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <div className="text-[10px] text-violet-200/70">Teks</div>
                          <div className="text-[10px] font-mono text-white uppercase">{typography.textColor}</div>
                        </div>
                      </label>

                      <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 cursor-pointer">
                        <input
                          type="color"
                          value={typography.accentColor || '#A78BFA'}
                          onChange={(e) => updateTyp({ accentColor: e.target.value })}
                          className="h-6 w-6 bg-transparent border-0 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <div className="text-[10px] text-violet-200/70">Aksen</div>
                          <div className="text-[10px] font-mono text-white uppercase">{typography.accentColor || '#A78BFA'}</div>
                        </div>
                      </label>

                      <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 cursor-pointer">
                        <input
                          type="color"
                          value={typography.outlineColor}
                          onChange={(e) => updateTyp({ outlineColor: e.target.value })}
                          className="h-6 w-6 bg-transparent border-0 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <div className="text-[10px] text-violet-200/70">Outline</div>
                          <div className="text-[10px] font-mono text-white uppercase">{typography.outlineColor}</div>
                        </div>
                      </label>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => updateTyp({ textShadow: !typography.textShadow })}
                        className={`rounded-lg border py-1.5 text-xs font-semibold transition-colors ${
                          typography.textShadow
                            ? 'border-violet-400 bg-violet-600/30 text-white'
                            : 'border-white/10 bg-white/5 text-violet-200/70'
                        }`}
                      >
                        Shadow {typography.textShadow ? 'ON' : 'OFF'}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateTyp({ textOutline: !typography.textOutline })}
                        className={`rounded-lg border py-1.5 text-xs font-semibold transition-colors ${
                          typography.textOutline
                            ? 'border-violet-400 bg-violet-600/30 text-white'
                            : 'border-white/10 bg-white/5 text-violet-200/70'
                        }`}
                      >
                        Outline {typography.textOutline ? 'ON' : 'OFF'}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateTyp({ textGlow: !typography.textGlow })}
                        className={`rounded-lg border py-1.5 text-xs font-semibold transition-colors ${
                          typography.textGlow
                            ? 'border-violet-400 bg-violet-600/30 text-white'
                            : 'border-white/10 bg-white/5 text-violet-200/70'
                        }`}
                      >
                        Glow {typography.textGlow ? 'ON' : 'OFF'}
                      </button>
                    </div>

                    {typography.textGlow && (
                      <div className="grid grid-cols-2 gap-3 rounded-lg border border-violet-400/20 bg-black/25 p-2.5">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="color"
                            value={typography.textGlowColor || typography.accentColor || '#A78BFA'}
                            onChange={(e) => updateTyp({ textGlowColor: e.target.value })}
                            className="h-6 w-6 bg-transparent border-0 cursor-pointer"
                          />
                          <span className="text-[11px] text-violet-200">Warna Glow</span>
                        </label>
                        <label className="space-y-1">
                          <div className="flex justify-between text-[10px]">
                            <span className="text-violet-200/75">Intensitas Glow</span>
                            <span className="font-mono text-white">{Math.round((typography.textGlowIntensity ?? 0.45) * 100)}%</span>
                          </div>
                          <input
                            type="range"
                            min={0.1}
                            max={1}
                            step={0.05}
                            value={typography.textGlowIntensity ?? 0.45}
                            onChange={(e) => updateTyp({ textGlowIntensity: Number(e.target.value) })}
                            className="w-full accent-violet-500"
                          />
                        </label>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-violet-200/80">Text Opacity</span>
                          <span className="font-mono tabular-nums text-white">{Math.round((typography.textOpacity ?? 1) * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0.2}
                          max={1}
                          step={0.05}
                          value={typography.textOpacity ?? 1}
                          onChange={(e) => updateTyp({ textOpacity: Number(e.target.value) })}
                          className="w-full accent-violet-500"
                        />
                      </label>

                      <label className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-violet-200/80">Text Box Background</span>
                          <span className="font-mono tabular-nums text-white">{Math.round((typography.textBackgroundOpacity ?? 0) * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={0.85}
                          step={0.05}
                          value={typography.textBackgroundOpacity ?? 0}
                          onChange={(e) => updateTyp({ textBackgroundOpacity: Number(e.target.value) })}
                          className="w-full accent-violet-500"
                        />
                      </label>
                    </div>

                    {/* Optional Decorative Text Effect (Backward Compatible) */}
                    <label className="block space-y-1">
                      <span className="text-[11px] text-violet-200/80">Bingkai / Efek Dekoratif Tambahan</span>
                      <select
                        value={typography.textEffect || 'none'}
                        onChange={(e) => updateTyp({ textEffect: e.target.value as TextEffectStyle })}
                        className="w-full rounded-lg border border-white/15 bg-[#0b061d] px-2.5 py-1.5 text-xs text-white"
                      >
                        {TEXT_EFFECT_OPTIONS.map((eff) => (
                          <option key={eff.id} value={eff.id}>
                            {eff.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </>
              )}

              {/* TAB 3: LYRICS LAYOUT (1 BARIS, 2 BARIS, PROGRESIF) */}
              {activeTab === 'layout' && (
                <>
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-violet-200 mb-2">
                      Mode Tampilan Lirik Utama
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {(
                        [
                          {
                            id: 'single_line' as LyricsDisplayMode,
                            title: '1 Baris (Single Line)',
                            desc: 'Satu baris besar, fokus maksimal, ukuran konsisten.',
                          },
                          {
                            id: 'double_line' as LyricsDisplayMode,
                            title: '2 Baris (Double Line)',
                            desc: 'Dua baris serentak dengan ukuran font identik.',
                          },
                          {
                            id: 'progressive' as LyricsDisplayMode,
                            title: 'Progresif (Progressive)',
                            desc: 'Baris 1 stabil, Baris 2 muncul halus tanpa menggeser Baris 1.',
                          },
                        ] as const
                      ).map((mode) => {
                        const selected = typography.displayMode === mode.id;
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() => {
                              updateTyp({ displayMode: mode.id });
                              setPreviewSlideIdx(0);
                              setAnimNonce((n) => n + 1);
                            }}
                            className={`rounded-xl border p-3 text-left transition-all ${
                              selected
                                ? 'border-violet-400 bg-violet-600/25 shadow-[0_0_20px_rgba(139,92,246,0.22)]'
                                : 'border-white/10 bg-[#150e33]/75 hover:border-violet-400/40'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold text-white">{mode.title}</span>
                              {selected && <Check className="h-3.5 w-3.5 text-violet-300 shrink-0" />}
                            </div>
                            <p className="text-[10px] text-violet-200/75 mt-1 leading-relaxed">
                              {mode.desc}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    {/* Secondary Modes */}
                    <div className="flex items-center gap-2 mt-2">
                      {(
                        [
                          { id: 'two_words_progressive' as LyricsDisplayMode, label: '2 Kata Progresif' },
                          { id: 'paragraph' as LyricsDisplayMode, label: 'Paragraf (4 Baris)' },
                        ] as const
                      ).map((extra) => (
                        <button
                          key={extra.id}
                          type="button"
                          onClick={() => {
                            updateTyp({ displayMode: extra.id });
                            setPreviewSlideIdx(0);
                          }}
                          className={`rounded-lg border px-3 py-1 text-[11px] font-medium transition-colors ${
                            typography.displayMode === extra.id
                              ? 'border-violet-400 bg-violet-600/25 text-white'
                              : 'border-white/10 bg-white/5 text-violet-200/75 hover:text-white'
                          }`}
                        >
                          {extra.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 6 Progressive Styles */}
                  {typography.displayMode === 'progressive' && (
                    <div className="rounded-xl border border-violet-400/30 bg-violet-950/35 p-3.5 space-y-2.5">
                      <h4 className="text-xs font-bold text-violet-100">
                        Gaya Animasi Progresif (6 Mode)
                      </h4>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                        {PROGRESSIVE_STYLE_OPTIONS.map((opt) => {
                          const active = (typography.progressiveStyle || 'top_to_bottom') === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                updateTyp({ progressiveStyle: opt.id });
                                setAnimNonce((n) => n + 1);
                              }}
                              className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                                active
                                  ? 'border-violet-400 bg-violet-600/30 text-white'
                                  : 'border-white/10 bg-black/25 text-violet-200/80 hover:border-violet-400/40'
                              }`}
                            >
                              <div className="text-[11px] font-bold">{opt.label}</div>
                              <div className="text-[10px] text-violet-200/65 line-clamp-1">{opt.desc}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Alignment & Vertical Position */}
                  <div className="rounded-xl border border-violet-400/20 bg-[#140d30] p-3.5 space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <span className="block text-[11px] text-violet-200/80 mb-1.5">Perataan Horizontal</span>
                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              { id: 'left', icon: <AlignLeft className="h-3.5 w-3.5" />, label: 'Kiri' },
                              { id: 'center', icon: <AlignCenter className="h-3.5 w-3.5" />, label: 'Tengah' },
                              { id: 'right', icon: <AlignRight className="h-3.5 w-3.5" />, label: 'Kanan' },
                            ] as const
                          ).map((al) => (
                            <button
                              key={al.id}
                              type="button"
                              onClick={() => updateTyp({ textAlign: al.id })}
                              className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-semibold ${
                                typography.textAlign === al.id
                                  ? 'border-violet-400 bg-violet-600/30 text-white'
                                  : 'border-white/10 bg-white/5 text-violet-200/75'
                              }`}
                            >
                              {al.icon} {al.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="block text-[11px] text-violet-200/80 mb-1.5">Posisi Vertikal</span>
                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              { id: 'top', label: 'Atas' },
                              { id: 'middle', label: 'Tengah' },
                              { id: 'bottom', label: 'Bawah' },
                            ] as const
                          ).map((va) => (
                            <button
                              key={va.id}
                              type="button"
                              onClick={() => updateTyp({ verticalAlign: va.id })}
                              className={`rounded-lg border py-1.5 text-[11px] font-semibold ${
                                typography.verticalAlign === va.id
                                  ? 'border-violet-400 bg-violet-600/30 text-white'
                                  : 'border-white/10 bg-white/5 text-violet-200/75'
                              }`}
                            >
                              {va.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Spacing & Box Sliders */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <label className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-violet-200/80">Jarak Antar Baris (Line Spacing)</span>
                          <span className="font-mono tabular-nums text-white">{typography.lineSpacingPx ?? 0}px</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={64}
                          step={2}
                          value={typography.lineSpacingPx ?? 0}
                          onChange={(e) => updateTyp({ lineSpacingPx: Number(e.target.value) })}
                          className="w-full accent-violet-500"
                        />
                      </label>

                      <label className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-violet-200/80">Lebar Maksimal Teks</span>
                          <span className="font-mono tabular-nums text-white">{typography.maxWidthPct ?? 92}%</span>
                        </div>
                        <input
                          type="range"
                          min={50}
                          max={100}
                          step={2}
                          value={typography.maxWidthPct ?? 92}
                          onChange={(e) => updateTyp({ maxWidthPct: Number(e.target.value) })}
                          className="w-full accent-violet-500"
                        />
                      </label>

                      <label className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-violet-200/80">Safe Area Margin</span>
                          <span className="font-mono tabular-nums text-white">{typography.safeAreaPaddingPct ?? 6}%</span>
                        </div>
                        <input
                          type="range"
                          min={2}
                          max={20}
                          step={1}
                          value={typography.safeAreaPaddingPct ?? 6}
                          onChange={(e) => updateTyp({ safeAreaPaddingPct: Number(e.target.value) })}
                          className="w-full accent-violet-500"
                        />
                      </label>

                      <label className="space-y-1">
                        <span className="text-[11px] text-violet-200/80">Komposisi Kinetic Baris</span>
                        <select
                          value={typography.motionLyricStyle || 'standard'}
                          onChange={(e) => updateTyp({ motionLyricStyle: e.target.value as MotionLyricLayout })}
                          className="w-full rounded-lg border border-white/15 bg-[#0b061d] px-2.5 py-1.5 text-xs text-white"
                        >
                          {MOTION_LYRIC_LAYOUT_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>
                </>
              )}

              {/* TAB 4: TEXT MOTION ENGINE (17 ANIMATIONS + EXIT) */}
              {activeTab === 'motion' && (
                <>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-violet-200">
                        17 Animasi Masuk Teks (Text Animation Engine 2.0)
                      </h3>
                      <button
                        type="button"
                        onClick={() => setAnimNonce((n) => n + 1)}
                        className="inline-flex items-center gap-1 rounded-md border border-violet-400/35 bg-violet-500/20 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-violet-500/30"
                      >
                        <Play className="h-3 w-3" /> Putar Preview
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {TEXT_ANIMATION_2_OPTIONS.map((anim) => {
                        const active = typography.textAnimation === anim.id;
                        return (
                          <button
                            key={anim.id}
                            type="button"
                            onClick={() => {
                              updateTyp({ textAnimation: anim.id });
                              setAnimNonce((n) => n + 1);
                            }}
                            className={`rounded-xl border px-2.5 py-2 text-left transition-all ${
                              active
                                ? 'border-violet-400 bg-violet-600/25 shadow-sm'
                                : 'border-white/10 bg-[#150e33]/75 hover:border-violet-400/40'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11px] font-bold text-white truncate">{anim.label}</span>
                              {active && <Check className="h-3 w-3 text-violet-300 shrink-0" />}
                            </div>
                            <span className="text-[9px] uppercase tracking-wider text-violet-300/70">
                              {anim.category}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Legacy Entrance Animations Dropdown */}
                    <div className="mt-2.5">
                      <label className="block text-[11px] text-violet-200/75 mb-1">
                        Animasi Klasik Lainnya
                      </label>
                      <select
                        value={
                          LEGACY_ANIMATION_OPTIONS.some((a) => a.id === typography.textAnimation)
                            ? typography.textAnimation
                            : ''
                        }
                        onChange={(e) => {
                          if (!e.target.value) return;
                          updateTyp({ textAnimation: e.target.value as TextEntranceAnimation });
                          setAnimNonce((n) => n + 1);
                        }}
                        className="w-full rounded-lg border border-white/15 bg-[#0b061d] px-2.5 py-1.5 text-xs text-white"
                      >
                        <option value="">— Pilih animasi klasik (opsional) —</option>
                        {LEGACY_ANIMATION_OPTIONS.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Exit Animation + Easing + Fine-Tuning Sliders */}
                  <div className="rounded-xl border border-violet-400/20 bg-[#140d30] p-3.5 space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="text-[11px] text-violet-200/80">Exit Animation</span>
                        <select
                          value={typography.textExitAnimation || 'fade_out'}
                          onChange={(e) => updateTyp({ textExitAnimation: e.target.value as TextExitAnimation })}
                          className="w-full rounded-lg border border-white/15 bg-[#0b061d] px-2.5 py-1.5 text-xs text-white"
                        >
                          {TEXT_EXIT_ANIMATION_OPTIONS.map((ex) => (
                            <option key={ex.id} value={ex.id}>
                              {ex.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="text-[11px] text-violet-200/80">Easing Curve</span>
                        <select
                          value={typography.textAnimationEasing || 'smooth'}
                          onChange={(e) => {
                            updateTyp({ textAnimationEasing: e.target.value as TextAnimationEasing });
                            setAnimNonce((n) => n + 1);
                          }}
                          className="w-full rounded-lg border border-white/15 bg-[#0b061d] px-2.5 py-1.5 text-xs text-white"
                        >
                          {EASING_OPTIONS.map((es) => (
                            <option key={es.id} value={es.id}>
                              {es.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-violet-200/80">Durasi Animasi</span>
                          <span className="font-mono tabular-nums text-white">{typography.textAnimationSpeedMs ?? 560}ms</span>
                        </div>
                        <input
                          type="range"
                          min={180}
                          max={1600}
                          step={20}
                          value={typography.textAnimationSpeedMs ?? 560}
                          onChange={(e) => updateTyp({ textAnimationSpeedMs: Number(e.target.value) })}
                          className="w-full accent-violet-500"
                        />
                      </label>

                      <label className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-violet-200/80">Delay Masuk</span>
                          <span className="font-mono tabular-nums text-white">{typography.textAnimationDelayMs ?? 0}ms</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={600}
                          step={20}
                          value={typography.textAnimationDelayMs ?? 0}
                          onChange={(e) => updateTyp({ textAnimationDelayMs: Number(e.target.value) })}
                          className="w-full accent-violet-500"
                        />
                      </label>

                      <label className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-violet-200/80">Stagger Kata / Huruf</span>
                          <span className="font-mono tabular-nums text-white">{typography.textAnimationStaggerMs ?? 55}ms</span>
                        </div>
                        <input
                          type="range"
                          min={15}
                          max={180}
                          step={5}
                          value={typography.textAnimationStaggerMs ?? 55}
                          onChange={(e) => updateTyp({ textAnimationStaggerMs: Number(e.target.value) })}
                          className="w-full accent-violet-500"
                        />
                      </label>

                      <label className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-violet-200/80">Jarak Gerak (Distance)</span>
                          <span className="font-mono tabular-nums text-white">{typography.textAnimationDistancePx ?? 36}px</span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={120}
                          step={2}
                          value={typography.textAnimationDistancePx ?? 36}
                          onChange={(e) => updateTyp({ textAnimationDistancePx: Number(e.target.value) })}
                          className="w-full accent-violet-500"
                        />
                      </label>

                      <label className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-violet-200/80">Blur Reveal</span>
                          <span className="font-mono tabular-nums text-white">{typography.textAnimationBlurPx ?? 8}px</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={20}
                          step={1}
                          value={typography.textAnimationBlurPx ?? 8}
                          onChange={(e) => updateTyp({ textAnimationBlurPx: Number(e.target.value) })}
                          className="w-full accent-violet-500"
                        />
                      </label>

                      <label className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-violet-200/80">Scale Awal</span>
                          <span className="font-mono tabular-nums text-white">{(typography.textAnimationScale ?? 0.92).toFixed(2)}x</span>
                        </div>
                        <input
                          type="range"
                          min={0.6}
                          max={1.25}
                          step={0.02}
                          value={typography.textAnimationScale ?? 0.92}
                          onChange={(e) => updateTyp({ textAnimationScale: Number(e.target.value) })}
                          className="w-full accent-violet-500"
                        />
                      </label>
                    </div>
                  </div>
                </>
              )}

              {/* TAB 5: ADVANCED (LOCK, 6 AUTO FIT MODES, POSITION, OVERLAY, PERFORMANCE) */}
              {activeTab === 'advanced' && (
                <>
                  {/* 6 Auto Fit Modes */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-violet-200">
                        Auto Fit Engine (6 Mode)
                      </h3>
                      <button
                        type="button"
                        onClick={() => handleAutoFitModeChange('fit_screen')}
                        className="rounded-lg border border-violet-400/35 bg-violet-600/25 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-violet-600/40"
                      >
                        Screen Fill Penuh Layar
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {AUTO_FIT_MODE_OPTIONS.map((m) => {
                        const active = (typography.autoFitMode || 'fit_stanza') === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => handleAutoFitModeChange(m.id)}
                            className={`rounded-xl border p-2.5 text-left transition-all ${
                              active
                                ? 'border-violet-400 bg-violet-600/25 shadow-sm'
                                : 'border-white/10 bg-[#150e33]/75 hover:border-violet-400/40'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold text-white">{m.label}</span>
                              {active && <Check className="h-3.5 w-3.5 text-violet-300 shrink-0" />}
                            </div>
                            <p className="text-[10px] text-violet-200/70 mt-0.5 leading-snug">{m.desc}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Manual X/Y Position & Background Overlay */}
                  <div className="rounded-xl border border-violet-400/20 bg-[#140d30] p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-white">Posisi Manual & Lapisan Gelap</h4>
                      <button
                        type="button"
                        onClick={() => updateTyp({ offsetX: 0, offsetY: 0 })}
                        className="text-[11px] text-violet-300 hover:text-white inline-flex items-center gap-1"
                      >
                        <RotateCcw className="h-3 w-3" /> Reset Posisi
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-violet-200/80">Geser Horizontal (X)</span>
                          <span className="font-mono tabular-nums text-white">{typography.offsetX ?? 0}%</span>
                        </div>
                        <input
                          type="range"
                          min={-25}
                          max={25}
                          step={1}
                          value={typography.offsetX ?? 0}
                          onChange={(e) => updateTyp({ offsetX: Number(e.target.value) })}
                          className="w-full accent-violet-500"
                        />
                      </label>

                      <label className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-violet-200/80">Geser Vertikal (Y)</span>
                          <span className="font-mono tabular-nums text-white">{typography.offsetY ?? 0}%</span>
                        </div>
                        <input
                          type="range"
                          min={-25}
                          max={25}
                          step={1}
                          value={typography.offsetY ?? 0}
                          onChange={(e) => updateTyp({ offsetY: Number(e.target.value) })}
                          className="w-full accent-violet-500"
                        />
                      </label>
                    </div>

                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-violet-200/80">Background Overlay Gelap (Kontras Teks)</span>
                        <span className="font-mono tabular-nums text-white">
                          {Math.round((typography.backgroundOverlayOpacity ?? 0.25) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={0.85}
                        step={0.05}
                        value={typography.backgroundOverlayOpacity ?? 0.25}
                        onChange={(e) => updateTyp({ backgroundOverlayOpacity: Number(e.target.value) })}
                        className="w-full accent-violet-500"
                      />
                    </label>
                  </div>

                  {/* Resolution & Laptop Performance Mode */}
                  <div className="rounded-xl border border-violet-400/20 bg-[#140d30] p-3.5 space-y-3">
                    <h4 className="text-xs font-bold text-white">Resolusi Proyektor & Performa Laptop</h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="text-[11px] text-violet-200/80">Uji Resolusi Output</span>
                        <select
                          value={previewResolution}
                          onChange={(e) => setPreviewResolution(e.target.value)}
                          className="w-full rounded-lg border border-white/15 bg-[#0b061d] px-2.5 py-1.5 text-xs text-white"
                        >
                          {PREVIEW_RESOLUTIONS.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="text-[11px] text-violet-200/80">Kualitas Motion Canvas</span>
                        <select
                          value={motionConfig.quality}
                          onChange={(e) => updateMotionCfg({ quality: e.target.value as MotionQuality })}
                          className="w-full rounded-lg border border-white/15 bg-[#0b061d] px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="high">High (60 FPS, DPR Tajam)</option>
                          <option value="medium">Medium (Seimbang)</option>
                          <option value="low">Low (30 FPS, Hemat GPU Laptop)</option>
                        </select>
                      </label>
                    </div>

                    <div>
                      <span className="block text-[11px] text-violet-200/80 mb-1.5">Mode Performa Render</span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'auto', label: 'Otomatis' },
                            { id: 'high', label: 'Maksimal 60 FPS' },
                            { id: 'low', label: 'Laptop Ringan (30 FPS)' },
                          ] as const
                        ).map((pm) => (
                          <button
                            key={pm.id}
                            type="button"
                            onClick={() => {
                              updateTyp({ performanceMode: pm.id });
                              if (pm.id === 'low') updateMotionCfg({ quality: 'low' });
                              if (pm.id === 'high') updateMotionCfg({ quality: 'high' });
                            }}
                            className={`rounded-lg border py-1.5 text-[11px] font-semibold ${
                              (typography.performanceMode || 'auto') === pm.id
                                ? 'border-violet-400 bg-violet-600/30 text-white'
                                : 'border-white/10 bg-white/5 text-violet-200/75'
                            }`}
                          >
                            {pm.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </section>
        </div>

        {/* Footer Action Bar: Import / Export / Duplicate / Reset / Delete / Save */}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-violet-400/20 bg-[#120b2c] px-4 py-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              ref={jsonInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportJson}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-violet-100 hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" /> Import JSON
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-violet-100 hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" /> Export JSON
            </button>
            <button
              type="button"
              onClick={() => void handleDuplicate()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-violet-100 hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              <Copy className="h-3.5 w-3.5" /> Duplikat
            </button>
            <button
              type="button"
              onClick={() => void handleResetTheme()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-violet-100 hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>

            {isEditing && !initialTheme?.isBuiltIn && onDelete && initialTheme?.id && (
              confirmDelete ? (
                <button
                  type="button"
                  onClick={() => void onDelete(initialTheme.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-400/60 bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Konfirmasi Hapus
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-400/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20 whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Hapus
                </button>
              )
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isEditing && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveAction(false, true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400/35 bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-100 hover:bg-violet-500/25 disabled:opacity-50 whitespace-nowrap"
              >
                Simpan Baru
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveAction(false, false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-300/40 bg-violet-600/80 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-600 disabled:opacity-50 whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5" /> Simpan Tema
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveAction(true, false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 px-4 py-1.5 text-xs font-bold text-white shadow-lg shadow-violet-600/35 hover:brightness-110 disabled:opacity-50 whitespace-nowrap"
            >
              <Check className="h-3.5 w-3.5" /> Simpan & Default Semua
            </button>
          </div>
        </footer>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
