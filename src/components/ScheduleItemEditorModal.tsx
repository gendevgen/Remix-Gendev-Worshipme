import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  CalendarClock,
  FileText,
  Film,
  HandHeart,
  Image as ImageIcon,
  Maximize2,
  Megaphone,
  Minimize2,
  Palette,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { SlideCanvas } from '@/src/components/SlideCanvas';
import { Button } from '@/src/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, Slider } from '@/src/components/ui/controls';
import { Input, Textarea } from '@/src/components/ui/input';
import { api } from '@/src/services/api';
import { isTauriDesktop } from '@/src/services/platform';
import { generateSlidesFromLyrics } from '@/src/utils/dynamicLyrics';
import { savePersistentMediaFromFile } from '@/src/utils/persistentMediaDb';
import {
  MOTION_BACKDROP_PRESETS,
  TEXT_EFFECT_OPTIONS,
  WORSHIP_FONT_OPTIONS,
} from '@/src/utils/worshipThemes';
import {
  buildCustomScheduleSlides,
  DEFAULT_ANNOUNCEMENT_TEXT,
  DEFAULT_ANNOUNCEMENT_TITLE,
  DEFAULT_PRAYER_TEXT,
  DEFAULT_PRAYER_TITLE,
  DEFAULT_ROSTER_ROWS,
  DEFAULT_ROSTER_TEXT,
  DEFAULT_ROSTER_TITLE,
  formatRosterToText,
  getDefaultBackgroundForScheduleKind,
  parseRosterContent,
  type CustomScheduleKind,
  type RosterRow,
} from '@/src/utils/scheduleSlides';
import type {
  LyricsDisplayMode,
  MediaItem,
  MotionBackdropPreset,
  PlaylistItem,
  TextEffectStyle,
  TypographyConfig,
} from '@/src/types';

const BACKGROUND_CHOICES = [
  { label: 'Cahaya Emas', url: '/src/assets/images/bg_worship_light_rays_1795844114752.jpg' },
  { label: 'Lautan Tenang', url: '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg' },
  { label: 'Gelombang Ungu', url: '/src/assets/images/bg_worship_abstract_waves_1795844117461.jpg' },
  { label: 'Langit Emas', url: '/src/assets/images/bg_worship_golden_sky_1795844115592.jpg' },
];

const SCHEDULE_COLOR_SWATCHES = [
  { label: 'Putih', hex: '#FFFFFF' },
  { label: 'Kuning Emas', hex: '#FEF08A' },
  { label: 'Emas Terang', hex: '#FDE047' },
  { label: 'Biru Langit', hex: '#BAE6FD' },
  { label: 'Hijau Mint', hex: '#BBF7D0' },
  { label: 'Merah Muda', hex: '#FBCFE8' },
];

const DARK_BG_SWATCHES = ['#090D1F', '#0F0720', '#1E1B4B', '#06202B', '#1F0A18', '#09090B'];

const GENERIC_SCHEDULE_BADGES = new Set([
  'Jadwal Pelayanan',
  'Doa-Doa',
  'Pengumuman',
  'Khotbah',
  'Countdown',
  'Media',
  'Lagu',
]);

const DEFAULT_SUBTITLE_BY_KIND: Record<CustomScheduleKind, string> = {
  roster: 'Pelayan Ibadah',
  prayer: 'Pokok Doa Bersama',
  announcement: 'Informasi Jemaat',
  sermon: 'Tema Khotbah',
  countdown: 'Persiapan Ibadah',
};

const KIND_OPTIONS: Array<{
  value: CustomScheduleKind;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: 'roster', label: 'Jadwal Pelayanan', icon: Users },
  { value: 'prayer', label: 'Doa-Doa', icon: HandHeart },
  { value: 'announcement', label: 'Pengumuman / Warta', icon: Megaphone },
  { value: 'sermon', label: 'Poin Khotbah', icon: FileText },
  { value: 'countdown', label: 'Countdown', icon: CalendarClock },
];

interface ScheduleItemEditorModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingItem: PlaylistItem | null;
  typography: TypographyConfig;
  mediaItems?: MediaItem[];
  onMediaUploaded?: () => Promise<void> | void;
  onUpdateTypography?: (patch: Partial<TypographyConfig>) => void;
  onSave: (item: PlaylistItem, options: { sendLive: boolean; isEdit: boolean }) => Promise<void> | void;
}

export function ScheduleItemEditorModal({
  open,
  onOpenChange,
  editingItem,
  typography,
  mediaItems = [],
  onMediaUploaded,
  onUpdateTypography,
  onSave,
}: ScheduleItemEditorModalProps) {
  const isEditingSongOrBible = editingItem?.type === 'song' || editingItem?.type === 'bible';

  const [kind, setKind] = useState<CustomScheduleKind>('roster');
  const [title, setTitle] = useState(DEFAULT_ROSTER_TITLE);
  const [slideSubtitle, setSlideSubtitle] = useState('');
  const [rawContent, setRawContent] = useState(DEFAULT_ROSTER_TEXT);
  const [rosterRows, setRosterRows] = useState<RosterRow[]>(DEFAULT_ROSTER_ROWS);
  const [rosterInputMode, setRosterInputMode] = useState<'form' | 'text'>('form');
  const [backgroundType, setBackgroundType] = useState<'image' | 'motion' | 'color' | 'video'>('image');
  const [motionPreset, setMotionPreset] = useState<MotionBackdropPreset>('fire_rays');
  const [backgroundColor, setBackgroundColor] = useState('#090D1F');
  const [backgroundUrl, setBackgroundUrl] = useState(getDefaultBackgroundForScheduleKind('roster'));
  const [operatorNotes, setOperatorNotes] = useState('');
  const [previewIdx, setPreviewIdx] = useState(0);
  const [isExpanded, setIsExpanded] = useState(false);
  const [colorTarget, setColorTarget] = useState<'body' | 'title' | 'subtitle'>('body');
  const [uploadingBg, setUploadingBg] = useState(false);
  const [uploadStatusMsg, setUploadStatusMsg] = useState<string | null>(null);
  const bgVideoInputRef = useRef<HTMLInputElement | null>(null);
  const bgImageInputRef = useRef<HTMLInputElement | null>(null);

  const [hasItemOverride, setHasItemOverride] = useState(false);
  const [draftTypography, setDraftTypography] = useState<TypographyConfig>(typography);

  const availableVideos = useMemo(
    () => mediaItems.filter((m) => m.mediaType === 'video'),
    [mediaItems]
  );
  const availableImages = useMemo(
    () => mediaItems.filter((m) => m.mediaType === 'image'),
    [mediaItems]
  );

  useEffect(() => {
    if (!open) return;
    setPreviewIdx(0);
    setUploadStatusMsg(null);
    setColorTarget('body');

    if (editingItem) {
      const existingRaw =
        editingItem.rawLyrics ||
        editingItem.slides.map((s) => s.text).filter(Boolean).join('\n\n') ||
        '';

      const resolvedKind: CustomScheduleKind =
        editingItem.type === 'roster' || editingItem.slides.some((s) => s.sectionType === 'roster')
          ? 'roster'
          : editingItem.type === 'prayer'
          ? 'prayer'
          : editingItem.type === 'sermon'
          ? 'sermon'
          : editingItem.type === 'countdown'
          ? 'countdown'
          : 'announcement';

      const existingSlideSub = editingItem.slides?.find((s) => s.slideSubtitle?.trim())?.slideSubtitle?.trim();
      const itemSub =
        editingItem.subtitle && !GENERIC_SCHEDULE_BADGES.has(editingItem.subtitle.trim())
          ? editingItem.subtitle.trim()
          : '';

      const cleanedRaw =
        existingRaw.trim().toLowerCase() === editingItem.title.trim().toLowerCase()
          ? ''
          : existingRaw;

      setKind(resolvedKind);
      setTitle(editingItem.title);
      setSlideSubtitle(existingSlideSub || itemSub || '');
      setRawContent(cleanedRaw);
      const itemBgType = editingItem.backgroundType || 'image';
      setBackgroundType(itemBgType);
      setMotionPreset(editingItem.motionPreset || 'fire_rays');
      setBackgroundColor(editingItem.backgroundColor || '#090D1F');
      setBackgroundUrl(editingItem.backgroundUrl || getDefaultBackgroundForScheduleKind(resolvedKind));
      setOperatorNotes(editingItem.operatorNotes || '');

      const hasExplicitOverride = Boolean(editingItem.customTypography);
      setHasItemOverride(hasExplicitOverride);
      setDraftTypography(
        hasExplicitOverride
          ? { ...typography, ...editingItem.customTypography }
          : { ...typography }
      );

      if (resolvedKind === 'roster') {
        const parsed = parseRosterContent(existingRaw || editingItem.title, editingItem.title);
        setRosterRows(parsed.rows.length > 0 ? parsed.rows : [{ role: 'PDT', person: '' }]);
        setRosterInputMode('form');
      }
      return;
    }

    setKind('roster');
    setTitle(DEFAULT_ROSTER_TITLE);
    setSlideSubtitle(DEFAULT_SUBTITLE_BY_KIND.roster);
    setRosterRows(DEFAULT_ROSTER_ROWS.map((r) => ({ ...r })));
    setRawContent(DEFAULT_ROSTER_TEXT);
    setRosterInputMode('form');
    setBackgroundType('image');
    setMotionPreset('fire_rays');
    setBackgroundColor('#090D1F');
    setBackgroundUrl(getDefaultBackgroundForScheduleKind('roster'));
    setOperatorNotes('');
    setHasItemOverride(false);
    setDraftTypography({ ...typography });
  }, [open, editingItem, typography]);

  const applyPresetKind = (nextKind: CustomScheduleKind) => {
    setKind(nextKind);
    setPreviewIdx(0);
    if (backgroundType !== 'video' && backgroundType !== 'motion') {
      setBackgroundType('image');
      setBackgroundUrl(getDefaultBackgroundForScheduleKind(nextKind));
    }

    if (editingItem) return;

    setSlideSubtitle(DEFAULT_SUBTITLE_BY_KIND[nextKind]);

    if (nextKind === 'roster') {
      setTitle(DEFAULT_ROSTER_TITLE);
      setRosterRows(DEFAULT_ROSTER_ROWS.map((r) => ({ ...r })));
      setRawContent(DEFAULT_ROSTER_TEXT);
      setRosterInputMode('form');
    } else if (nextKind === 'prayer') {
      setTitle(DEFAULT_PRAYER_TITLE);
      setRawContent(DEFAULT_PRAYER_TEXT);
    } else if (nextKind === 'announcement') {
      setTitle(DEFAULT_ANNOUNCEMENT_TITLE);
      setRawContent(DEFAULT_ANNOUNCEMENT_TEXT);
    } else if (nextKind === 'sermon') {
      setTitle('POIN KHOTBAH');
      setRawContent(
        '1. Kasih Tuhan Tidak Pernah Berubah\n2. Tetap Setia di Tengah Tantangan\n3. Hidup Menjadi Berkat Bagi Sesama'
      );
    } else {
      setTitle('IBADAH SEGERA DIMULAI');
      setRawContent(
        'Mohon nonaktifkan nada dering ponsel Anda\nMari siapkan hati menyembah Tuhan'
      );
    }
  };

  const patchDraftTyp = (patch: Partial<TypographyConfig>) => {
    setHasItemOverride(true);
    setDraftTypography((prev) => ({ ...prev, ...patch }));
  };

  const setManualFontPx = (nextSize: number) => {
    const clamped = Math.min(220, Math.max(36, Math.round(nextSize)));
    patchDraftTyp({
      textScalingMode: 'fixed',
      autoFitMode: 'fixed',
      autoFitFullScreen: false,
      maxFontSize: clamped,
      manualFontSize: clamped,
      lockFontSize: true,
    });
  };

  const adjustItemFontSize = (delta: number) => {
    const cur = draftTypography.manualFontSize || draftTypography.maxFontSize || 84;
    setManualFontPx(cur + delta);
  };

  const handleToggleFullScreen = () => {
    const nextFull = !draftTypography.autoFitFullScreen;
    const px = draftTypography.manualFontSize || draftTypography.maxFontSize || 84;
    patchDraftTyp({
      textScalingMode: nextFull ? 'fill' : 'fixed',
      autoFitMode: nextFull ? 'fit_screen' : 'fixed',
      autoFitFullScreen: nextFull,
      autoFitScope: draftTypography.autoFitScope || 'stanza',
      lockFontSize: !nextFull,
      manualFontSize: nextFull ? null : px,
      maxFontSize: px,
    });
  };

  const handleUploadCustomBackground = async (
    e: React.ChangeEvent<HTMLInputElement>,
    expectedKind: 'video' | 'image'
  ) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;

    const cleanTitle = file.name.replace(/\.[^.]+$/, '') || 'Latar Kustom';
    const cat = expectedKind === 'video' ? 'Videos' : 'Worship Backgrounds';
    setUploadingBg(true);
    setUploadStatusMsg(null);

    try {
      let nextUrl = '';
      if (isTauriDesktop() || file.size > 30 * 1024 * 1024) {
        const saved = await savePersistentMediaFromFile(file);
        const created = await api.uploadMedia({
          filename: file.name,
          title: cleanTitle,
          category: cat,
          mediaType: expectedKind,
          mimeType: file.type || (expectedKind === 'video' ? 'video/mp4' : 'image/png'),
          dataBase64: '',
          existingUrl: saved.ref,
          fileSize: file.size,
          folder: 'Latar Slide',
        });
        nextUrl = created?.url || saved.ref;
      } else {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Gagal membaca file'));
          reader.readAsDataURL(file);
        });
        const created = await api.uploadMedia({
          filename: file.name,
          title: cleanTitle,
          category: cat,
          mediaType: expectedKind,
          mimeType: file.type || (expectedKind === 'video' ? 'video/mp4' : 'image/png'),
          dataBase64: dataUrl,
          folder: 'Latar Slide',
        });
        nextUrl = created?.url || dataUrl;
      }

      if (nextUrl) {
        setBackgroundType(expectedKind);
        setBackgroundUrl(nextUrl);
        setUploadStatusMsg(`${expectedKind === 'video' ? 'Video' : 'Gambar'} "${cleanTitle}" siap dipakai.`);
        if (onMediaUploaded) await onMediaUploaded();
      }
    } catch (err) {
      setUploadStatusMsg(err instanceof Error ? err.message : 'Gagal mengunggah latar media.');
    } finally {
      setUploadingBg(false);
    }
  };

  const updateRosterFromRows = (nextHeading: string, nextRows: RosterRow[]) => {
    setTitle(nextHeading);
    setRosterRows(nextRows);
    setRawContent(formatRosterToText(nextHeading, nextRows));
  };

  const updateRosterFromText = (text: string) => {
    setRawContent(text);
    const parsed = parseRosterContent(text, title);
    if (parsed.heading) setTitle(parsed.heading);
    if (parsed.rows.length > 0) setRosterRows(parsed.rows);
  };

  const buildPreviewAndSaveSlides = (itemId: string, safeTitle: string, effectiveRaw: string) => {
    const attachBackground = (sl: PlaylistItem['slides'][number]) => ({
      ...sl,
      backgroundType,
      backgroundUrl: backgroundType === 'image' || backgroundType === 'video' ? backgroundUrl : undefined,
      motionPreset: backgroundType === 'motion' ? motionPreset : undefined,
      backgroundColor: backgroundType === 'color' ? backgroundColor : undefined,
    });

    if (editingItem?.type === 'bible') {
      const blocks = effectiveRaw
        .replace(/\r\n/g, '\n')
        .split(/\n{2,}/)
        .map((b) => b.trim())
        .filter(Boolean);
      const baseSlides = editingItem.slides || [];
      return blocks.map((block, idx) => {
        const existingSlide = baseSlides[idx] || baseSlides[0];
        return attachBackground({
          id: existingSlide?.id || `${itemId}-v-${idx}`,
          label: existingSlide?.label || safeTitle,
          sectionType: 'scripture',
          reference: existingSlide?.reference || safeTitle,
          bibleVersion: existingSlide?.bibleVersion,
          slideTitle: safeTitle,
          slideSubtitle: slideSubtitle.trim() || undefined,
          text: block,
          lines: block.split('\n').map((l) => l.trim()).filter(Boolean),
        });
      });
    }

    if (editingItem?.type === 'song') {
      return generateSlidesFromLyrics(
        effectiveRaw,
        draftTypography.displayMode,
        draftTypography.longTextPolicy
      ).map(attachBackground);
    }

    return buildCustomScheduleSlides(kind, safeTitle, effectiveRaw, itemId, {
      subtitle: slideSubtitle.trim(),
    }).map(attachBackground);
  };

  const generatedSlides = useMemo(() => {
    const safeTitle = title.trim() || (kind === 'roster' ? DEFAULT_ROSTER_TITLE : 'Item Schedule');
    const effectiveRaw =
      !isEditingSongOrBible && kind === 'roster' && rosterInputMode === 'form'
        ? formatRosterToText(safeTitle, rosterRows)
        : rawContent;
    return buildPreviewAndSaveSlides(editingItem?.id || 'preview', safeTitle, effectiveRaw);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isEditingSongOrBible,
    editingItem,
    kind,
    rosterInputMode,
    title,
    slideSubtitle,
    rosterRows,
    rawContent,
    draftTypography.displayMode,
    draftTypography.longTextPolicy,
    backgroundType,
    backgroundUrl,
    motionPreset,
    backgroundColor,
  ]);

  const activePreviewSlide =
    generatedSlides[Math.min(previewIdx, Math.max(0, generatedSlides.length - 1))] ?? null;

  const handleSubmit = async (sendLive: boolean) => {
    const safeTitle = title.trim() || (kind === 'roster' ? DEFAULT_ROSTER_TITLE : 'Item Schedule');
    const effectiveRaw =
      !isEditingSongOrBible && kind === 'roster' && rosterInputMode === 'form'
        ? formatRosterToText(safeTitle, rosterRows)
        : rawContent;

    const itemId = editingItem?.id || `pl-${kind}-${Date.now()}`;
    const slides = buildPreviewAndSaveSlides(itemId, safeTitle, effectiveRaw);

    const defaultBadge =
      kind === 'roster'
        ? 'Jadwal Pelayanan'
        : kind === 'prayer'
        ? 'Doa-Doa'
        : kind === 'sermon'
        ? 'Khotbah'
        : kind === 'countdown'
        ? 'Countdown'
        : 'Pengumuman';

    const resolvedSubtitle =
      slideSubtitle.trim() ||
      (editingItem?.subtitle && !GENERIC_SCHEDULE_BADGES.has(editingItem.subtitle.trim())
        ? editingItem.subtitle
        : defaultBadge);

    const payload: PlaylistItem = {
      id: itemId,
      type: isEditingSongOrBible && editingItem ? editingItem.type : kind,
      sourceId: editingItem?.sourceId,
      themeId: editingItem?.themeId,
      title: safeTitle,
      subtitle: resolvedSubtitle,
      rawLyrics: effectiveRaw,
      slides,
      backgroundType,
      backgroundUrl: backgroundType === 'image' || backgroundType === 'video' ? backgroundUrl : undefined,
      motionPreset: backgroundType === 'motion' ? motionPreset : undefined,
      backgroundColor: backgroundType === 'color' ? backgroundColor : undefined,
      customTypography: hasItemOverride ? draftTypography : undefined,
      operatorNotes: operatorNotes.trim() || undefined,
    };

    await onSave(payload, { sendLive, isEdit: Boolean(editingItem) });
    onOpenChange(false);
  };

  const activeBodyPx = Math.min(220, Math.max(36, draftTypography.manualFontSize || draftTypography.maxFontSize || 84));
  const activeTitlePx = draftTypography.titleFontSize ?? Math.min(240, Math.round(activeBodyPx * 1.15));
  const activeSubtitlePx = draftTypography.subtitleFontSize ?? Math.min(120, Math.round(activeTitlePx * 0.45));
  const activeWidthPct = Math.min(100, Math.max(55, draftTypography.maxWidthPct ?? 92));
  const activeOverlayPct = Math.round((draftTypography.backgroundOverlayOpacity ?? 0.38) * 100);

  const activeSwatchColor =
    colorTarget === 'title'
      ? draftTypography.titleColor || '#FEF08A'
      : colorTarget === 'subtitle'
      ? draftTypography.subtitleColor || '#F1F5F9'
      : draftTypography.textColor;

  const setActiveSwatchColor = (hex: string) => {
    if (colorTarget === 'title') {
      patchDraftTyp({ titleColor: hex });
    } else if (colorTarget === 'subtitle') {
      patchDraftTyp({ subtitleColor: hex });
    } else {
      patchDraftTyp({ textColor: hex });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={`${isExpanded ? 'max-w-[95vw] w-[95vw]' : 'max-w-5xl'} max-h-[92vh] flex flex-col overflow-hidden p-4 sm:p-5`}>
        <DialogHeader className="pr-9 pb-2 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <DialogTitle className="truncate">
              {editingItem
                ? `Edit Item Schedule — ${editingItem.title}`
                : 'Editor Item Schedule Manual (Jadwal Pelayanan, Doa & Slide)'}
            </DialogTitle>
            <button
              type="button"
              onClick={() => setIsExpanded((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-violet-400/25 bg-[#181136] text-[11px] font-medium text-violet-200 hover:text-white hover:border-violet-400/50 whitespace-nowrap transition-colors"
              title={isExpanded ? 'Kembalikan ukuran normal' : 'Perbesar jendela editor & preview'}
            >
              {isExpanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              {isExpanded ? 'Ukuran Normal' : 'Perbesar Editor'}
            </button>
          </div>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto pr-1">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* LEFT: FORM / TEXT EDITOR */}
            <div className={`${isExpanded ? 'lg:col-span-6' : 'lg:col-span-7'} space-y-2.5`}>
            {!isEditingSongOrBible && (
              <div className="flex flex-wrap gap-1.5">
                {KIND_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = kind === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => applyPresetKind(opt.value)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border whitespace-nowrap transition-all ${
                        active
                          ? 'gw-pill-active text-white border-violet-400/50'
                          : 'border-violet-400/20 bg-[#1A133B]/70 text-violet-200/80 hover:bg-violet-500/15 hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* JUDUL & SUB JUDUL RAPI */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-7 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-medium text-violet-200/80">
                    {kind === 'roster' ? 'Judul Jadwal Ibadah' : 'Judul Utama Slide'}
                  </label>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => patchDraftTyp({ titleUppercase: draftTypography.titleUppercase === false })}
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold transition-colors ${
                        draftTypography.titleUppercase !== false
                          ? 'border-violet-400/50 bg-violet-500/25 text-white'
                          : 'border-violet-400/20 bg-[#181136] text-violet-300/75'
                      }`}
                      title="Ganti gaya huruf judul: KAPITAL (AA) vs Normal (Aa)"
                    >
                      {draftTypography.titleUppercase !== false ? 'AA' : 'Aa'}
                    </button>
                    <button
                      type="button"
                      onClick={() => patchDraftTyp({ showTitleDivider: draftTypography.showTitleDivider === false })}
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-medium transition-colors ${
                        draftTypography.showTitleDivider !== false
                          ? 'border-violet-400/50 bg-violet-500/25 text-white'
                          : 'border-violet-400/20 bg-[#181136] text-violet-300/75'
                      }`}
                      title="Tampilkan / sembunyikan garis pemisah di bawah judul"
                    >
                      Garis
                    </button>
                  </div>
                </div>
                <Input
                  value={title}
                  onChange={(e) => {
                    if (!isEditingSongOrBible && kind === 'roster' && rosterInputMode === 'form') {
                      updateRosterFromRows(e.target.value, rosterRows);
                    } else {
                      setTitle(e.target.value);
                    }
                  }}
                  placeholder={kind === 'roster' ? 'Contoh: IBADAH RABU 02-12-2026' : 'Contoh: POIN KHOTBAH'}
                />
              </div>

              <div className="sm:col-span-5 space-y-1">
                <label className="text-[11px] font-medium text-violet-200/80">
                  Sub Judul <span className="text-violet-300/55">(Opsional)</span>
                </label>
                <Input
                  value={slideSubtitle}
                  onChange={(e) => setSlideSubtitle(e.target.value)}
                  placeholder="Misal: Yohanes 3:16 / Pdt. ..."
                />
              </div>
            </div>

            {!isEditingSongOrBible && kind === 'roster' ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex rounded-xl border border-violet-400/20 p-0.5 bg-[#0C0820]/90">
                    <button
                      type="button"
                      onClick={() => setRosterInputMode('form')}
                      className={`px-3 py-1 rounded-lg text-[11px] font-medium transition-all ${
                        rosterInputMode === 'form'
                          ? 'bg-violet-600 text-white'
                          : 'text-violet-200/75 hover:text-white'
                      }`}
                    >
                      Form Petugas (Rapi)
                    </button>
                    <button
                      type="button"
                      onClick={() => setRosterInputMode('text')}
                      className={`px-3 py-1 rounded-lg text-[11px] font-medium transition-all ${
                        rosterInputMode === 'text'
                          ? 'bg-violet-600 text-white'
                          : 'text-violet-200/75 hover:text-white'
                      }`}
                    >
                      Mode Teks Cepat
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => updateRosterFromRows(DEFAULT_ROSTER_TITLE, DEFAULT_ROSTER_ROWS.map((r) => ({ ...r })))}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-violet-300 hover:text-white hover:underline"
                  >
                    <Sparkles className="h-3 w-3" /> Isi Contoh Jadwal
                  </button>
                </div>

                {rosterInputMode === 'form' ? (
                  <div className="space-y-1.5 max-h-[160px] overflow-y-auto pr-1">
                    {rosterRows.map((row, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <Input
                          value={row.role}
                          onChange={(e) => {
                            const next = rosterRows.map((r, i) => (i === idx ? { ...r, role: e.target.value } : r));
                            updateRosterFromRows(title, next);
                          }}
                          placeholder="PERAN (mis. PDT)"
                          className="w-[38%] h-8 text-xs font-semibold uppercase"
                        />
                        <span className="text-violet-300 font-bold">:</span>
                        <Input
                          value={row.person}
                          onChange={(e) => {
                            const next = rosterRows.map((r, i) => (i === idx ? { ...r, person: e.target.value } : r));
                            updateRosterFromRows(title, next);
                          }}
                          placeholder="NAMA PETUGAS"
                          className="flex-1 h-8 text-xs font-medium"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (idx === 0) return;
                            const next = [...rosterRows];
                            [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                            updateRosterFromRows(title, next);
                          }}
                          className="p-1 rounded-lg hover:bg-violet-500/20 text-violet-300/80 hover:text-white"
                          title="Naikkan baris"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (idx >= rosterRows.length - 1) return;
                            const next = [...rosterRows];
                            [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                            updateRosterFromRows(title, next);
                          }}
                          className="p-1 rounded-lg hover:bg-violet-500/20 text-violet-300/80 hover:text-white"
                          title="Turunkan baris"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = rosterRows.filter((_, i) => i !== idx);
                            updateRosterFromRows(title, next.length > 0 ? next : [{ role: '', person: '' }]);
                          }}
                          className="p-1 rounded-lg hover:bg-rose-500/20 text-rose-400"
                          title="Hapus baris"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="w-full h-8 text-xs"
                      onClick={() => updateRosterFromRows(title, [...rosterRows, { role: '', person: '' }])}
                    >
                      <Plus className="h-3.5 w-3.5" /> Tambah Baris Petugas / Doa
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <Textarea
                      rows={5}
                      value={rawContent}
                      onChange={(e) => updateRosterFromText(e.target.value)}
                      placeholder={'IBADAH RABU 02-12-2026\nPDT: D.SIMAMORA\nWL: BUTAR-BUTAR\nMUSIK: MARE-MARE'}
                      className="font-mono text-xs"
                    />
                    <p className="text-[11px] text-violet-200/70">
                      Format: baris pertama = judul ibadah, baris berikutnya <code>PERAN: NAMA</code>. Pisahkan dengan{' '}
                      <code>---</code> untuk multi-slide.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                {!isEditingSongOrBible && kind === 'prayer' && (
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      {
                        label: 'Doa Pembuka',
                        subtitle: 'Mengawali Ibadah',
                        text: 'Mari kita satukan hati menghadap hadirat Tuhan\nMemohon lawatan dan penyertaan Roh Kudus',
                      },
                      { label: "Doa Syafa'at", subtitle: 'Doa Bersama Jemaat', text: DEFAULT_PRAYER_TEXT },
                      {
                        label: 'Doa Persembahan',
                        subtitle: 'Ucapan Syukur',
                        text: 'Ucapan syukur atas berkat dan pemeliharaan Tuhan\nKiranya persembahan ini dipakai bagi kemuliaan nama-Nya',
                      },
                      {
                        label: 'Doa Berkat',
                        subtitle: 'Bilangan 6:24-26',
                        text: 'Tuhan memberkati engkau dan melindungi engkau\nTuhan menyinari engkau dengan wajah-Nya dan memberi engkau damai sejahtera',
                      },
                    ].map((tpl) => (
                      <button
                        key={tpl.label}
                        type="button"
                        onClick={() => {
                          setTitle(tpl.label.toUpperCase());
                          setSlideSubtitle(tpl.subtitle);
                          setRawContent(tpl.text);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-violet-400/20 bg-[#1A133B]/70 text-[11px] text-violet-200 hover:border-violet-400 hover:text-white"
                      >
                        + {tpl.label}
                      </button>
                    ))}
                  </div>
                )}
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-violet-200/75">
                    Isi / Poin Slide <span className="text-violet-300/55">(Kosongkan jika hanya menampilkan Judul &amp; Sub Judul)</span>
                  </label>
                  <Textarea
                    rows={4}
                    value={rawContent}
                    onChange={(e) => setRawContent(e.target.value)}
                    placeholder="Ketik isi poin khotbah, doa, atau pengumuman... (Enter 2x untuk slide baru, kosongkan untuk slide Judul saja)"
                    className="text-xs leading-relaxed"
                  />
                </div>
              </div>
            )}

            {/* GAYA TEKS, UKURAN & POSISI */}
            <div className="rounded-xl border border-violet-400/20 bg-[#0D0822]/85 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-violet-200">
                  <Palette className="h-3.5 w-3.5 text-violet-400" />
                  Gaya Teks &amp; Ukuran ({hasItemOverride ? 'Khusus Item Ini' : 'Mengikuti Default'})
                </span>
                <div className="flex items-center gap-1.5">
                  {hasItemOverride && (
                    <button
                      type="button"
                      onClick={() => {
                        setHasItemOverride(false);
                        setDraftTypography({ ...typography });
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-violet-400/30 bg-[#181136] text-[10px] text-violet-200 hover:text-white"
                      title="Kembalikan gaya item ini agar mengikuti Tema Default"
                    >
                      <RotateCcw className="h-2.5 w-2.5" /> Ikuti Default
                    </button>
                  )}
                  {onUpdateTypography && (
                    <button
                      type="button"
                      onClick={() => onUpdateTypography(draftTypography)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-emerald-400/35 bg-emerald-600/20 text-[10px] text-emerald-200 hover:bg-emerald-600/35"
                      title="Simpan gaya teks ini ke Default semua lagu"
                    >
                      Jadikan Default
                    </button>
                  )}
                </div>
              </div>

              {editingItem?.type === 'song' && (
                <div className="inline-flex flex-wrap items-center rounded-lg border border-violet-400/25 bg-[#181136] overflow-hidden text-[11px] w-full">
                  {(
                    [
                      ['single_line', '1 Baris'],
                      ['double_line', '2 Baris'],
                      ['two_words_progressive', '2 Kata Progresif'],
                      ['progressive', 'Progresif'],
                      ['paragraph', 'Paragraf'],
                    ] as Array<[LyricsDisplayMode, string]>
                  ).map(([modeId, label]) => {
                    const active = draftTypography.displayMode === modeId;
                    return (
                      <button
                        key={modeId}
                        type="button"
                        onClick={() => patchDraftTyp({ displayMode: modeId })}
                        className={`flex-1 min-w-fit h-7 px-2 whitespace-nowrap transition-colors ${
                          active
                            ? 'bg-violet-600 text-white font-semibold'
                            : 'text-violet-200/75 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Font, Effect, Bold, Alignment, Shadows */}
              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  value={draftTypography.fontFamily}
                  onChange={(e) => patchDraftTyp({ fontFamily: e.target.value })}
                  aria-label="Pilih Jenis Font Schedule"
                  className="h-7 rounded-lg border border-violet-400/25 bg-[#181136] text-violet-100 px-2 text-xs font-medium max-w-[140px]"
                >
                  {WORSHIP_FONT_OPTIONS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>

                <select
                  value={draftTypography.textEffect || 'none'}
                  onChange={(e) => patchDraftTyp({ textEffect: e.target.value as TextEffectStyle })}
                  aria-label="Pilih Efek Teks"
                  className="h-7 rounded-lg border border-violet-400/25 bg-[#181136] text-violet-100 px-2 text-xs font-medium max-w-[145px]"
                >
                  {TEXT_EFFECT_OPTIONS.map((ef) => (
                    <option key={ef.id} value={ef.id}>
                      {ef.label}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() =>
                    patchDraftTyp({
                      fontWeight: draftTypography.fontWeight >= 800 ? 600 : 800,
                    })
                  }
                  className={`h-7 px-2 rounded-lg border text-xs font-bold transition-colors ${
                    draftTypography.fontWeight >= 700
                      ? 'border-violet-400/60 bg-violet-500/25 text-white'
                      : 'border-violet-400/25 bg-[#181136] text-violet-200/80'
                  }`}
                  title="Tebal Huruf (Bold)"
                >
                  B
                </button>

                <div className="inline-flex items-center rounded-lg border border-violet-400/25 bg-[#181136] overflow-hidden">
                  {(
                    [
                      ['left', AlignLeft, 'Rata Kiri'],
                      ['center', AlignCenter, 'Rata Tengah'],
                      ['right', AlignRight, 'Rata Kanan'],
                    ] as const
                  ).map(([al, Icon, label]) => (
                    <button
                      key={al}
                      type="button"
                      onClick={() => patchDraftTyp({ textAlign: al })}
                      title={label}
                      className={`h-7 w-7 flex items-center justify-center transition-colors ${
                        draftTypography.textAlign === al
                          ? 'bg-violet-600 text-white'
                          : 'text-violet-300/70 hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  ))}
                </div>

                {/* Vertical Position */}
                <div className="inline-flex items-center rounded-lg border border-violet-400/25 bg-[#181136] overflow-hidden text-[10px]">
                  {(
                    [
                      ['top', 'Atas'],
                      ['middle', 'Tengah'],
                      ['bottom', 'Bawah'],
                    ] as const
                  ).map(([va, vaLabel], idx) => (
                    <button
                      key={va}
                      type="button"
                      onClick={() => patchDraftTyp({ verticalAlign: va })}
                      className={`h-7 px-2 whitespace-nowrap ${idx > 0 ? 'border-l border-violet-400/20' : ''} ${
                        (draftTypography.verticalAlign || 'middle') === va
                          ? 'bg-violet-600 text-white font-semibold'
                          : 'text-violet-300/75 hover:text-white'
                      }`}
                    >
                      {vaLabel}
                    </button>
                  ))}
                </div>

                <div className="inline-flex items-center rounded-lg border border-violet-400/25 bg-[#181136] overflow-hidden text-[11px]">
                  <button
                    type="button"
                    onClick={() => patchDraftTyp({ textShadow: !draftTypography.textShadow })}
                    className={`h-7 px-2 ${
                      draftTypography.textShadow ? 'bg-violet-500/25 text-violet-200 font-medium' : 'text-violet-300/60'
                    }`}
                  >
                    Shadow
                  </button>
                  <button
                    type="button"
                    onClick={() => patchDraftTyp({ textOutline: !draftTypography.textOutline })}
                    className={`h-7 px-2 border-l border-violet-400/20 ${
                      draftTypography.textOutline ? 'bg-violet-500/25 text-violet-200 font-medium' : 'text-violet-300/60'
                    }`}
                  >
                    Outline
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      patchDraftTyp({
                        textBackgroundOpacity: draftTypography.textBackgroundOpacity > 0 ? 0 : 0.48,
                      })
                    }
                    className={`h-7 px-2 border-l border-violet-400/20 ${
                      draftTypography.textBackgroundOpacity > 0
                        ? 'bg-violet-500/25 text-violet-200 font-medium'
                        : 'text-violet-300/60'
                    }`}
                  >
                    Kotak
                  </button>
                </div>
              </div>

              {/* Warna Target Switcher (Judul / Sub Judul / Isi) */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="inline-flex items-center rounded-lg border border-violet-400/25 bg-[#181136] overflow-hidden text-[10px]">
                  {(
                    [
                      ['body', 'Warna Isi'],
                      ['title', 'Warna Judul'],
                      ['subtitle', 'Warna Sub Judul'],
                    ] as const
                  ).map(([targetId, targetLabel], idx) => (
                    <button
                      key={targetId}
                      type="button"
                      onClick={() => setColorTarget(targetId)}
                      className={`h-7 px-2.5 whitespace-nowrap ${idx > 0 ? 'border-l border-violet-400/20' : ''} ${
                        colorTarget === targetId
                          ? 'bg-violet-600 text-white font-semibold'
                          : 'text-violet-200/75 hover:text-white'
                      }`}
                    >
                      {targetLabel}
                    </button>
                  ))}
                </div>

                <div className="inline-flex items-center gap-1.5 px-2 h-7 rounded-lg border border-violet-400/25 bg-[#181136]">
                  {SCHEDULE_COLOR_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      onClick={() => setActiveSwatchColor(sw.hex)}
                      title={`${colorTarget === 'title' ? 'Warna Judul' : colorTarget === 'subtitle' ? 'Warna Sub Judul' : 'Warna Isi'}: ${sw.label}`}
                      className={`h-4 w-4 rounded-sm border transition-transform ${
                        activeSwatchColor.toUpperCase() === sw.hex
                          ? 'border-violet-400 scale-110 ring-1 ring-violet-400'
                          : 'border-white/30'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={activeSwatchColor.startsWith('#') ? activeSwatchColor : '#FFFFFF'}
                    onChange={(e) => setActiveSwatchColor(e.target.value)}
                    title="Pilih Warna Kustom"
                    aria-label="Pilih Warna Teks Kustom"
                    className="h-4 w-5 cursor-pointer bg-transparent border-0 p-0"
                  />
                </div>
              </div>

              {/* RESIZE SLIDERS: Ukuran Judul, Sub Judul, Isi, Lebar, Overlay */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 pt-1 border-t border-violet-400/15">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-violet-200/80">
                    <span>Ukuran Judul</span>
                    <span className="font-mono tabular-nums text-violet-200">
                      {draftTypography.titleFontSize ? `${draftTypography.titleFontSize}px` : `Auto (${activeTitlePx}px)`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Slider
                      value={[activeTitlePx]}
                      min={40}
                      max={240}
                      step={2}
                      onValueChange={([v]) => patchDraftTyp({ titleFontSize: v })}
                    />
                    {draftTypography.titleFontSize ? (
                      <button
                        type="button"
                        onClick={() => patchDraftTyp({ titleFontSize: null })}
                        className="text-[10px] text-violet-300 hover:text-white underline shrink-0"
                      >
                        Auto
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-violet-200/80">
                    <span>Ukuran Sub Judul</span>
                    <span className="font-mono tabular-nums text-violet-200">
                      {draftTypography.subtitleFontSize
                        ? `${draftTypography.subtitleFontSize}px`
                        : `Auto (${activeSubtitlePx}px)`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Slider
                      value={[activeSubtitlePx]}
                      min={20}
                      max={120}
                      step={2}
                      onValueChange={([v]) => patchDraftTyp({ subtitleFontSize: v })}
                    />
                    {draftTypography.subtitleFontSize ? (
                      <button
                        type="button"
                        onClick={() => patchDraftTyp({ subtitleFontSize: null })}
                        className="text-[10px] text-violet-300 hover:text-white underline shrink-0"
                      >
                        Auto
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-violet-200/80">
                    <span>Ukuran Isi / Utama</span>
                    <span className="font-mono tabular-nums text-violet-200">
                      {draftTypography.autoFitFullScreen ? 'Auto Penuh' : `${activeBodyPx}px`}
                    </span>
                  </div>
                  <Slider
                    value={[activeBodyPx]}
                    min={36}
                    max={220}
                    step={2}
                    onValueChange={([v]) => setManualFontPx(v)}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-violet-200/80">
                      <span>Lebar Teks</span>
                      <span className="font-mono tabular-nums text-violet-200">{activeWidthPct}%</span>
                    </div>
                    <Slider
                      value={[activeWidthPct]}
                      min={55}
                      max={100}
                      step={1}
                      onValueChange={([v]) => patchDraftTyp({ maxWidthPct: v })}
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-violet-200/80">
                      <span>Gelap Latar</span>
                      <span className="font-mono tabular-nums text-violet-200">{activeOverlayPct}%</span>
                    </div>
                    <Slider
                      value={[activeOverlayPct]}
                      min={0}
                      max={75}
                      step={1}
                      onValueChange={([v]) => patchDraftTyp({ backgroundOverlayOpacity: Number((v / 100).toFixed(2)) })}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* LATAR BELAKANG SLIDE (Motion / Video / Gambar / Warna) & CATATAN */}
            <div className="rounded-xl border border-violet-400/20 bg-[#0D0822]/75 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-[11px] font-semibold text-violet-200/85">Latar Belakang Slide</label>
                <div className="inline-flex rounded-lg border border-violet-400/25 bg-[#0A061B] overflow-hidden text-[11px]">
                  {(
                    [
                      ['motion', 'Motion', Sparkles],
                      ['video', 'Video', Film],
                      ['image', 'Gambar', ImageIcon],
                      ['color', 'Warna', Palette],
                    ] as const
                  ).map(([tId, tLabel, TIcon]) => (
                    <button
                      key={tId}
                      type="button"
                      onClick={() => setBackgroundType(tId)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 whitespace-nowrap transition-colors ${
                        backgroundType === tId
                          ? 'bg-violet-600 text-white font-semibold'
                          : 'text-violet-200/75 hover:text-white'
                      }`}
                    >
                      <TIcon className="w-3 h-3" />
                      {tLabel}
                    </button>
                  ))}
                </div>
              </div>

              <input
                ref={bgVideoInputRef}
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => void handleUploadCustomBackground(e, 'video')}
              />
              <input
                ref={bgImageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleUploadCustomBackground(e, 'image')}
              />

              {backgroundType === 'motion' ? (
                <select
                  value={motionPreset}
                  onChange={(e) => setMotionPreset(e.target.value as MotionBackdropPreset)}
                  aria-label="Preset Motion Latar Schedule"
                  className="w-full h-9 rounded-lg border border-violet-400/25 bg-[#0D0822] px-2.5 text-xs text-white"
                >
                  {MOTION_BACKDROP_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              ) : backgroundType === 'video' ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-violet-200/75">
                      {availableVideos.length > 0
                        ? `Pilih dari ${availableVideos.length} video pustaka atau unggah baru:`
                        : 'Belum ada video di pustaka — unggah video MP4/WebM sebagai latar:'}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={uploadingBg}
                      onClick={() => bgVideoInputRef.current?.click()}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      <Upload className="h-3 w-3" /> {uploadingBg ? 'Mengunggah...' : 'Upload Video'}
                    </Button>
                  </div>

                  {availableVideos.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-[86px] overflow-y-auto pr-1">
                      {availableVideos.map((vid) => {
                        const selected = backgroundType === 'video' && backgroundUrl === vid.url;
                        return (
                          <button
                            key={vid.id}
                            type="button"
                            onClick={() => {
                              setBackgroundType('video');
                              setBackgroundUrl(vid.url);
                            }}
                            className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-left text-[11px] truncate transition-all ${
                              selected
                                ? 'border-violet-400 bg-violet-600/30 text-white'
                                : 'border-violet-400/20 bg-[#150E30] text-violet-200/80 hover:border-violet-400/50 hover:text-white'
                            }`}
                            title={vid.title}
                          >
                            <Film className="h-3.5 w-3.5 shrink-0 text-violet-300" />
                            <span className="truncate">{vid.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : backgroundType === 'color' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="color"
                    value={backgroundColor}
                    onChange={(e) => setBackgroundColor(e.target.value)}
                    className="w-9 h-8 rounded cursor-pointer bg-transparent border border-violet-400/30"
                  />
                  {DARK_BG_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setBackgroundColor(hex)}
                      className={`h-7 w-7 rounded-lg border transition-transform ${
                        backgroundColor.toUpperCase() === hex.toUpperCase()
                          ? 'border-violet-400 scale-105 ring-1 ring-violet-400'
                          : 'border-white/20'
                      }`}
                      style={{ backgroundColor: hex }}
                      title={hex}
                    />
                  ))}
                  <span className="text-xs font-mono text-violet-200 ml-1">{backgroundColor}</span>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-violet-200/75">Pilih preset gambar atau unggah foto sendiri:</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={uploadingBg}
                      onClick={() => bgImageInputRef.current?.click()}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      <Upload className="h-3 w-3" /> {uploadingBg ? 'Mengunggah...' : 'Upload Gambar'}
                    </Button>
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5 max-h-[88px] overflow-y-auto pr-1">
                    {BACKGROUND_CHOICES.map((bg) => (
                      <button
                        key={bg.url}
                        type="button"
                        onClick={() => {
                          setBackgroundType('image');
                          setBackgroundUrl(bg.url);
                        }}
                        className={`relative h-10 rounded-lg overflow-hidden border-2 transition-all ${
                          backgroundUrl === bg.url
                            ? 'border-violet-400 ring-1 ring-violet-400'
                            : 'border-violet-400/25 opacity-80 hover:opacity-100'
                        }`}
                        title={bg.label}
                      >
                        <img src={bg.url} alt={bg.label} className="w-full h-full object-cover" />
                      </button>
                    ))}
                    {availableImages.map((img) => (
                      <button
                        key={img.id}
                        type="button"
                        onClick={() => {
                          setBackgroundType('image');
                          setBackgroundUrl(img.url);
                        }}
                        className={`relative h-10 rounded-lg overflow-hidden border-2 transition-all ${
                          backgroundUrl === img.url
                            ? 'border-violet-400 ring-1 ring-violet-400'
                            : 'border-violet-400/25 opacity-80 hover:opacity-100'
                        }`}
                        title={img.title}
                      >
                        <img src={img.thumbnailUrl || img.url} alt={img.title} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {uploadStatusMsg && (
                <p className="text-[11px] text-emerald-300">{uploadStatusMsg}</p>
              )}

              <div className="pt-1 border-t border-violet-400/15 flex items-center gap-2">
                <label className="text-[11px] font-medium text-violet-200/75 whitespace-nowrap">Catatan Stage</label>
                <Input
                  value={operatorNotes}
                  onChange={(e) => setOperatorNotes(e.target.value)}
                  placeholder="Opsional, tampil di Stage Display"
                  className="h-8 text-xs flex-1"
                />
              </div>
            </div>
          </div>

          {/* RIGHT: REAL-TIME 16:9 PROJECTOR PREVIEW */}
          <div className={`${isExpanded ? 'lg:col-span-6' : 'lg:col-span-5'} flex flex-col justify-between space-y-3`}>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">Preview Layar Proyektor (16:9)</span>
                <div className="flex items-center gap-1.5">
                  <div className="inline-flex items-center rounded-lg border border-violet-400/25 bg-[#0D0822] px-1 py-0.5 text-[11px] font-mono tabular-nums">
                    <button
                      type="button"
                      onClick={() => adjustItemFontSize(-6)}
                      className="px-1.5 py-0.5 rounded hover:bg-violet-500/20 font-bold text-violet-100"
                      title="Perkecil Ukuran Font (min 36px)"
                    >
                      A-
                    </button>
                    <span className="px-1.5 text-violet-300 font-semibold">
                      {draftTypography.autoFitFullScreen ? 'Penuh' : `${activeBodyPx}px`}
                    </span>
                    <button
                      type="button"
                      onClick={() => adjustItemFontSize(6)}
                      className="px-1.5 py-0.5 rounded hover:bg-violet-500/20 font-bold text-violet-100"
                      title="Perbesar Ukuran Font (maks 220px)"
                    >
                      A+
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleFullScreen}
                      className={`px-1.5 py-0.5 rounded ml-0.5 text-[10px] font-sans font-semibold transition ${
                        draftTypography.autoFitFullScreen
                          ? 'bg-emerald-600/40 text-emerald-100'
                          : 'text-violet-300 hover:bg-violet-500/20'
                      }`}
                      title="Otomatis besarkan font memenuhi layar tanpa keluar batas layar"
                    >
                      Penuh
                    </button>
                  </div>
                  <span className="text-[11px] font-mono text-violet-300 tabular-nums">
                    {generatedSlides.length} slide
                  </span>
                </div>
              </div>

              <div className="aspect-video w-full rounded-xl overflow-hidden border border-violet-400/25 bg-black shadow-lg">
                <SlideCanvas
                  slide={activePreviewSlide}
                  peerSlides={generatedSlides}
                  nextSlideText={
                    generatedSlides[Math.min(previewIdx + 1, generatedSlides.length - 1)]?.text || null
                  }
                  fallbackBackgroundUrl={
                    backgroundType === 'image' || backgroundType === 'video' ? backgroundUrl : undefined
                  }
                  fallbackBackgroundType={backgroundType}
                  fallbackMotionPreset={backgroundType === 'motion' ? motionPreset : undefined}
                  fallbackBackgroundColor={backgroundType === 'color' ? backgroundColor : undefined}
                  typography={draftTypography}
                  scale={isExpanded ? 0.25 : 0.185}
                />
              </div>

              {generatedSlides.length > 1 && (
                <div className="flex flex-wrap gap-1">
                  {generatedSlides.map((sl, i) => (
                    <button
                      key={sl.id}
                      type="button"
                      onClick={() => setPreviewIdx(i)}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono transition-all ${
                        previewIdx === i
                          ? 'bg-violet-600 text-white'
                          : 'bg-[#181136] border border-violet-400/20 text-violet-200/80'
                      }`}
                    >
                      Slide {i + 1}
                    </button>
                  ))}
                </div>
              )}

              <p className="text-[11px] text-violet-200/70 leading-relaxed">
                Judul, sub judul, ukuran, dan latar video/gambar hanya diterapkan ke item ini kecuali Anda klik &quot;Jadikan Default&quot;.
              </p>
            </div>
          </div>
        </div>
        </div>

        <div className="shrink-0 flex flex-wrap justify-end gap-2 pt-3 mt-2 border-t border-violet-400/20">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => void handleSubmit(false)}>
            {editingItem ? 'Simpan Perubahan' : 'Tambah ke Schedule'}
          </Button>
          <Button type="button" variant="live" size="sm" onClick={() => void handleSubmit(true)}>
            <Send className="h-3.5 w-3.5" /> Simpan &amp; Live
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
