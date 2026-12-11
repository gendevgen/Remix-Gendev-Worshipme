import React, { useEffect, useMemo, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  CalendarClock,
  FileText,
  HandHeart,
  Image as ImageIcon,
  Megaphone,
  Palette,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { SlideCanvas } from '@/src/components/SlideCanvas';
import { Button } from '@/src/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/src/components/ui/controls';
import { Input, Textarea } from '@/src/components/ui/input';
import { generateSlidesFromLyrics } from '@/src/utils/dynamicLyrics';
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
  MotionBackdropPreset,
  PlaylistItem,
  TextEffectStyle,
  TypographyConfig,
} from '@/src/types';

const BACKGROUND_CHOICES = [
  { label: 'Cahaya Emas', url: '/src/assets/images/bg_worship_light_rays_1795844114752.jpg' },
  { label: 'Lautan Tenang', url: '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg' },
  { label: 'Gelombang Ungu', url: '/src/assets/images/bg_worship_abstract_waves_1795844117461.jpg' },
  { label: 'Langit Bintang', url: '/src/assets/images/bg_worship_stars_night_1795844118980.jpg' },
];

const SCHEDULE_COLOR_SWATCHES = [
  { label: 'Putih', hex: '#FFFFFF' },
  { label: 'Kuning Emas', hex: '#FEF08A' },
  { label: 'Emas Terang', hex: '#FDE047' },
  { label: 'Biru Langit', hex: '#BAE6FD' },
  { label: 'Hijau Mint', hex: '#BBF7D0' },
  { label: 'Merah Muda', hex: '#FBCFE8' },
];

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
  onUpdateTypography?: (patch: Partial<TypographyConfig>) => void;
  onSave: (item: PlaylistItem, options: { sendLive: boolean; isEdit: boolean }) => Promise<void> | void;
}

export function ScheduleItemEditorModal({
  open,
  onOpenChange,
  editingItem,
  typography,
  onUpdateTypography,
  onSave,
}: ScheduleItemEditorModalProps) {
  const isEditingSongOrBible = editingItem?.type === 'song' || editingItem?.type === 'bible';

  const [kind, setKind] = useState<CustomScheduleKind>('roster');
  const [title, setTitle] = useState(DEFAULT_ROSTER_TITLE);
  const [rawContent, setRawContent] = useState(DEFAULT_ROSTER_TEXT);
  const [rosterRows, setRosterRows] = useState<RosterRow[]>(DEFAULT_ROSTER_ROWS);
  const [rosterInputMode, setRosterInputMode] = useState<'form' | 'text'>('form');
  const [backgroundType, setBackgroundType] = useState<'image' | 'motion' | 'color' | 'video'>('image');
  const [motionPreset, setMotionPreset] = useState<MotionBackdropPreset>('fire_rays');
  const [backgroundColor, setBackgroundColor] = useState('#090D1F');
  const [backgroundUrl, setBackgroundUrl] = useState(getDefaultBackgroundForScheduleKind('roster'));
  const [operatorNotes, setOperatorNotes] = useState('');
  const [previewIdx, setPreviewIdx] = useState(0);

  // Scoped typography draft so editing a Playlist item never unintentionally mutates global defaults
  const [hasItemOverride, setHasItemOverride] = useState(false);
  const [draftTypography, setDraftTypography] = useState<TypographyConfig>(typography);

  useEffect(() => {
    if (!open) return;
    setPreviewIdx(0);

    if (editingItem) {
      const existingRaw =
        editingItem.rawLyrics ||
        editingItem.slides.map((s) => s.text).filter(Boolean).join('\n\n') ||
        editingItem.title;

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

      setKind(resolvedKind);
      setTitle(editingItem.title);
      setRawContent(existingRaw);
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
        const parsed = parseRosterContent(existingRaw, editingItem.title);
        setRosterRows(parsed.rows.length > 0 ? parsed.rows : [{ role: 'PDT', person: '' }]);
        setRosterInputMode('form');
      }
      return;
    }

    setKind('roster');
    setTitle(DEFAULT_ROSTER_TITLE);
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
    setBackgroundType('image');
    setBackgroundUrl(getDefaultBackgroundForScheduleKind(nextKind));

    if (editingItem) return;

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
        'POIN KHOTBAH\n1. Kasih Tuhan Tidak Pernah Berubah\n2. Tetap Setia di Tengah Tantangan\n3. Hidup Menjadi Berkat Bagi Sesama'
      );
    } else {
      setTitle('IBADAH SEGERA DIMULAI');
      setRawContent(
        'IBADAH SEGERA DIMULAI\nMohon nonaktifkan nada dering ponsel Anda\nMari siapkan hati menyembah Tuhan'
      );
    }
  };

  const patchDraftTyp = (patch: Partial<TypographyConfig>) => {
    setHasItemOverride(true);
    setDraftTypography((prev) => ({ ...prev, ...patch }));
  };

  const adjustItemFontSize = (delta: number) => {
    const cur = draftTypography.manualFontSize || draftTypography.maxFontSize || 84;
    const nextSize = Math.min(200, Math.max(36, Math.round(cur + delta)));
    patchDraftTyp({
      autoFitFullScreen: false,
      maxFontSize: nextSize,
      manualFontSize: nextSize,
      lockFontSize: true,
    });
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

    return buildCustomScheduleSlides(kind, safeTitle, effectiveRaw, itemId).map(attachBackground);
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

    const payload: PlaylistItem = {
      id: itemId,
      type: isEditingSongOrBible && editingItem ? editingItem.type : kind,
      sourceId: editingItem?.sourceId,
      themeId: editingItem?.themeId,
      title: safeTitle,
      subtitle:
        editingItem?.subtitle ||
        (kind === 'roster'
          ? 'Jadwal Pelayanan'
          : kind === 'prayer'
          ? 'Doa-Doa'
          : kind === 'sermon'
          ? 'Khotbah'
          : kind === 'countdown'
          ? 'Countdown'
          : 'Pengumuman'),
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl">
        <DialogHeader>
          <DialogTitle>
            {editingItem
              ? `Edit Item Schedule — ${editingItem.title}`
              : 'Editor Item Schedule Manual (Jadwal Pelayanan, Doa & Slide)'}
          </DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mt-2">
          {/* LEFT: FORM / TEXT EDITOR */}
          <div className="lg:col-span-7 space-y-3">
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
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all ${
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

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-violet-200/75">
                {kind === 'roster' ? 'Judul Jadwal Ibadah (Header Besar di Layar)' : 'Judul Item Schedule'}
              </label>
              <Input
                value={title}
                onChange={(e) => {
                  if (!isEditingSongOrBible && kind === 'roster' && rosterInputMode === 'form') {
                    updateRosterFromRows(e.target.value, rosterRows);
                  } else {
                    setTitle(e.target.value);
                  }
                }}
                placeholder={kind === 'roster' ? 'Contoh: IBADAH RABU 02-12-2026' : 'Contoh: DOA SYAFAAT'}
              />
            </div>

            {!isEditingSongOrBible && kind === 'roster' ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex rounded-xl border border-violet-400/20 p-0.5 bg-[#0C0820]/90">
                    <button
                      type="button"
                      onClick={() => setRosterInputMode('form')}
                      className={`px-3 py-1 rounded-lg text-[11px] font-medium transition-all ${
                        rosterInputMode === 'form'
                          ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-[0_0_12px_rgba(139,92,246,0.45)]'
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
                          ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-[0_0_12px_rgba(139,92,246,0.45)]'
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
                  <div className="space-y-1.5 max-h-[190px] overflow-y-auto pr-1">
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
                      rows={7}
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
                        text: 'DOA PEMBUKA\nMari kita satukan hati menghadap hadirat Tuhan\nMemohon lawatan dan penyertaan Roh Kudus',
                      },
                      { label: "Doa Syafa'at", text: DEFAULT_PRAYER_TEXT },
                      {
                        label: 'Doa Persembahan',
                        text: 'DOA PERSEMBAHAN\nUcapan syukur atas berkat dan pemeliharaan Tuhan\nKiranya persembahan ini dipakai bagi kemuliaan nama-Nya',
                      },
                      {
                        label: 'Doa Berkat',
                        text: 'DOA BERKAT\nTuhan memberkati engkau dan melindungi engkau\nTuhan menyinari engkau dengan wajah-Nya dan memberi engkau damai sejahtera',
                      },
                    ].map((tpl) => (
                      <button
                        key={tpl.label}
                        type="button"
                        onClick={() => {
                          setTitle(tpl.label.toUpperCase());
                          setRawContent(tpl.text);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-violet-400/20 bg-[#1A133B]/70 text-[11px] text-violet-200 hover:border-violet-400 hover:text-white"
                      >
                        + {tpl.label}
                      </button>
                    ))}
                  </div>
                )}
                <Textarea
                  rows={6}
                  value={rawContent}
                  onChange={(e) => setRawContent(e.target.value)}
                  placeholder="Ketik isi lirik, doa, pengumuman, atau poin khotbah... (Enter 2x untuk memisahkan ke slide baru)"
                  className="text-xs leading-relaxed"
                />
              </div>
            )}

            {/* Gaya Teks Item Schedule (Terisolasi dari Default Global + Opsi Sinkronkan) */}
            <div className="rounded-xl border border-violet-400/20 bg-[#0D0822]/85 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-violet-200">
                  <Palette className="h-3.5 w-3.5 text-violet-400" />
                  Gaya Teks &amp; Mode Slide ({hasItemOverride ? 'Khusus Item Ini' : 'Mengikuti Default'})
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
                            ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white font-semibold'
                            : 'text-violet-200/75 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  value={draftTypography.fontFamily}
                  onChange={(e) => patchDraftTyp({ fontFamily: e.target.value })}
                  aria-label="Pilih Jenis Font Schedule"
                  className="h-7 rounded-lg border border-violet-400/25 bg-[#181136] text-violet-100 px-2 text-xs font-medium max-w-[145px]"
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
                  className="h-7 rounded-lg border border-violet-400/25 bg-[#181136] text-violet-100 px-2 text-xs font-medium max-w-[160px]"
                >
                  {TEXT_EFFECT_OPTIONS.map((ef) => (
                    <option key={ef.id} value={ef.id}>
                      {ef.label}
                    </option>
                  ))}
                </select>

                <div className="inline-flex items-center gap-1 px-1.5 h-7 rounded-lg border border-violet-400/25 bg-[#181136]">
                  {SCHEDULE_COLOR_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      onClick={() => patchDraftTyp({ textColor: sw.hex })}
                      title={`Warna Teks: ${sw.label}`}
                      className={`h-4 w-4 rounded-sm border transition-transform ${
                        draftTypography.textColor.toUpperCase() === sw.hex
                          ? 'border-violet-400 scale-110 ring-1 ring-violet-400'
                          : 'border-white/30'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={draftTypography.textColor}
                    onChange={(e) => patchDraftTyp({ textColor: e.target.value })}
                    title="Pilih Warna Teks Kustom"
                    aria-label="Pilih Warna Teks Kustom"
                    className="h-4 w-5 cursor-pointer bg-transparent border-0 p-0"
                  />
                </div>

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
                          ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white'
                          : 'text-violet-300/70 hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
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
            </div>

            {/* Background selector (Motion Lyric / Image / Color) & notes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-medium text-violet-200/75">Latar Belakang Slide</label>
                  <div className="inline-flex rounded-lg border border-violet-400/25 bg-[#0D0822] overflow-hidden text-[10px]">
                    {(
                      [
                        ['motion', 'Motion', Sparkles],
                        ['image', 'Gambar', ImageIcon],
                        ['color', 'Warna', Palette],
                      ] as const
                    ).map(([tId, tLabel, TIcon]) => (
                      <button
                        key={tId}
                        type="button"
                        onClick={() => setBackgroundType(tId)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 ${
                          backgroundType === tId
                            ? 'bg-violet-600 text-white font-semibold'
                            : 'text-violet-200/70 hover:text-white'
                        }`}
                      >
                        <TIcon className="w-2.5 h-2.5" />
                        {tLabel}
                      </button>
                    ))}
                  </div>
                </div>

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
                ) : backgroundType === 'color' ? (
                  <div className="flex items-center gap-2 h-9">
                    <input
                      type="color"
                      value={backgroundColor}
                      onChange={(e) => setBackgroundColor(e.target.value)}
                      className="w-9 h-8 rounded cursor-pointer bg-transparent border border-violet-400/30"
                    />
                    <span className="text-xs font-mono text-violet-200">{backgroundColor}</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-4 gap-1.5">
                    {BACKGROUND_CHOICES.map((bg) => (
                      <button
                        key={bg.url}
                        type="button"
                        onClick={() => setBackgroundUrl(bg.url)}
                        className={`relative h-9 rounded-lg overflow-hidden border-2 transition-all ${
                          backgroundUrl === bg.url
                            ? 'border-violet-400 ring-1 ring-violet-400 shadow-[0_0_12px_rgba(139,92,246,0.5)]'
                            : 'border-violet-400/25 opacity-75 hover:opacity-100'
                        }`}
                        title={bg.label}
                      >
                        <img src={bg.url} alt={bg.label} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-violet-200/75">Catatan Operator (Stage Display)</label>
                <Input
                  value={operatorNotes}
                  onChange={(e) => setOperatorNotes(e.target.value)}
                  placeholder="Opsional, tampil di Stage Display"
                  className="h-9 text-xs"
                />
              </div>
            </div>
          </div>

          {/* RIGHT: REAL-TIME 16:9 PROJECTOR PREVIEW */}
          <div className="lg:col-span-5 flex flex-col justify-between space-y-3">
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
                      {draftTypography.autoFitFullScreen
                        ? 'Penuh'
                        : `${Math.min(200, draftTypography.manualFontSize || draftTypography.maxFontSize)}px`}
                    </span>
                    <button
                      type="button"
                      onClick={() => adjustItemFontSize(6)}
                      className="px-1.5 py-0.5 rounded hover:bg-violet-500/20 font-bold text-violet-100"
                      title="Perbesar Ukuran Font (maks 200px)"
                    >
                      A+
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextFull = !draftTypography.autoFitFullScreen;
                        const px = draftTypography.manualFontSize || draftTypography.maxFontSize || 84;
                        patchDraftTyp({
                          autoFitFullScreen: nextFull,
                          autoFitScope: draftTypography.autoFitScope || 'stanza',
                          lockFontSize: !nextFull,
                          manualFontSize: nextFull ? null : px,
                          maxFontSize: px,
                        });
                      }}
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

              <div className="aspect-video w-full rounded-xl overflow-hidden border border-violet-400/25 bg-black shadow-[0_8px_28px_rgba(0,0,0,0.5)]">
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
                  scale={0.185}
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
                          ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white'
                          : 'bg-[#181136] border border-violet-400/20 text-violet-200/80'
                      }`}
                    >
                      Slide {i + 1}
                    </button>
                  ))}
                </div>
              )}

              <p className="text-[11px] text-violet-200/70 leading-relaxed">
                Perubahan warna, font, ukuran (hingga 200px), atau latar hanya diterapkan ke item ini kecuali Anda klik &quot;Jadikan Default&quot;.
              </p>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-violet-400/20">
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
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
