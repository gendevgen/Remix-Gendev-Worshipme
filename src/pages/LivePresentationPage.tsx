import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  EyeOff,
  Lock,
  MonitorOff,
  Play,
  Plus,
  Save,
  Send,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import { api } from '@/src/services/api';
import { openOutputWindow } from '@/src/services/outputWindowManager';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { SlideCanvas } from '@/src/components/SlideCanvas';
import { computeDynamicLayout, generateSlidesFromLyrics } from '@/src/utils/dynamicLyrics';
import { Button } from '@/src/components/ui/button';
import { Input, Textarea } from '@/src/components/ui/input';
import { Slider, Switch } from '@/src/components/ui/controls';
import type { LongTextPolicy, LyricsDisplayMode, MediaItem, SlideTransition } from '@/src/types';

export function LivePresentationPage() {
  const {
    editorState,
    setEditorState,
    previewState,
    setPreviewState,
    sendEditorToPreview,
    sendPlaylistItemToPreview,
    liveState,
    takePreviewToLive,
    updateLive,
    nextLiveSlide,
    prevLiveSlide,
    playlist,
    setPlaylistAndSync,
    addToPlaylist,
    settings,
    notify,
  } = useWorshipStore();

  const [backgrounds, setBackgrounds] = useState<MediaItem[]>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [autoSaveTimerMsg, setAutoSaveTimerMsg] = useState<string>('');

  useEffect(() => {
    api.getMedia().then((items) => setBackgrounds(items.filter((m) => m.mediaType !== 'audio'))).catch(() => {});
  }, []);

  // Auto-save draft changes in Editor to SQLite if linked to an existing song, WITHOUT touching Live!
  useEffect(() => {
    if (!editorState.isDirty || !editorState.songId) return;
    const timer = window.setTimeout(async () => {
      try {
        await api.updateSong(editorState.songId!, {
          title: editorState.title,
          artist: editorState.artist,
          author: editorState.author,
          category: editorState.category,
          language: editorState.language,
          notes: editorState.operatorNotes,
          rawLyrics: editorState.rawLyrics,
          slides: editorState.slides,
        });
        setEditorState((prev) => ({
          ...prev,
          isDirty: false,
          lastSavedAt: new Date().toISOString(),
        }));
        setAutoSaveTimerMsg('Tersimpan otomatis');
      } catch {
        // Ignore silent autosave error
      }
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [editorState, setEditorState]);

  const rebuildEditorSlides = (
    rawLyrics: string,
    mode: LyricsDisplayMode,
    policy: LongTextPolicy,
    bgUrl: string,
    bgType: 'image' | 'video' | 'color'
  ) => {
    return generateSlidesFromLyrics(rawLyrics, mode, policy, bgUrl, bgType);
  };

  const handleLyricsChange = (nextRaw: string) => {
    setEditorState((prev) => {
      const nextSlides = rebuildEditorSlides(
        nextRaw,
        prev.typography.displayMode,
        prev.typography.longTextPolicy,
        prev.backgroundUrl,
        prev.backgroundType
      );
      return {
        ...prev,
        rawLyrics: nextRaw,
        slides: nextSlides,
        selectedSlideIndex: Math.min(prev.selectedSlideIndex, Math.max(0, nextSlides.length - 1)),
        isDirty: true,
      };
    });
  };

  const handleDisplayModeChange = (mode: LyricsDisplayMode) => {
    setEditorState((prev) => {
      const nextTypography = { ...prev.typography, displayMode: mode };
      const nextSlides = rebuildEditorSlides(
        prev.rawLyrics,
        mode,
        prev.typography.longTextPolicy,
        prev.backgroundUrl,
        prev.backgroundType
      );
      return {
        ...prev,
        typography: nextTypography,
        slides: nextSlides,
        selectedSlideIndex: 0,
        isDirty: true,
      };
    });
  };

  const handleSaveEditorSong = async () => {
    try {
      if (editorState.songId) {
        await api.updateSong(editorState.songId, {
          title: editorState.title,
          artist: editorState.artist,
          category: editorState.category,
          language: editorState.language,
          notes: editorState.operatorNotes,
          rawLyrics: editorState.rawLyrics,
          slides: editorState.slides,
        });
        notify(`Lagu "${editorState.title}" diperbarui di SQLite.`);
      } else {
        const created = await api.createSong({
          title: editorState.title,
          artist: editorState.artist,
          category: editorState.category,
          language: editorState.language,
          notes: editorState.operatorNotes,
          rawLyrics: editorState.rawLyrics,
          slides: editorState.slides,
        });
        setEditorState((prev) => ({ ...prev, songId: created.id, isDirty: false }));
        notify(`Lagu baru "${editorState.title}" disimpan ke Lyrics Library.`);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan lagu');
    }
  };

  const handleAddEditorToPlaylist = async () => {
    await addToPlaylist({
      id: `pl-${Date.now()}`,
      type: 'song',
      sourceId: editorState.songId ?? undefined,
      title: editorState.title || 'Lagu Tanpa Judul',
      subtitle: editorState.artist,
      slides: editorState.slides,
      backgroundUrl: editorState.backgroundUrl,
      backgroundType: editorState.backgroundType,
      operatorNotes: editorState.operatorNotes,
    });
  };

  const handleSplitLongSlide = (slideIdx: number) => {
    const slide = editorState.slides[slideIdx];
    if (!slide) return;
    const words = slide.text.split(/\s+/);
    if (words.length < 4) return;
    const half = Math.ceil(words.length / 2);
    const partA = words.slice(0, half).join(' ');
    const partB = words.slice(half).join(' ');
    const updatedSlides = [...editorState.slides];
    updatedSlides.splice(
      slideIdx,
      1,
      { ...slide, id: `${slide.id}-a`, text: partA, lines: [partA], label: `${slide.label} (A)` },
      { ...slide, id: `${slide.id}-b`, text: partB, lines: [partB], label: `${slide.label} (B)` }
    );
    setEditorState((prev) => ({ ...prev, slides: updatedSlides, isDirty: true }));
    notify('Slide panjang berhasil dipecah menjadi 2 slide.');
  };

  const movePlaylistItem = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= playlist.length) return;
    const copy = [...playlist];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    void setPlaylistAndSync(copy);
  };

  const previewSlide = previewState.item?.slides?.[previewState.slideIndex] ?? null;
  const previewNextSlide = previewState.item?.slides?.[previewState.slideIndex + 1] ?? null;
  const liveSlide = liveState.item?.slides?.[liveState.slideIndex] ?? null;
  const selectedEditorSlide = editorState.slides[editorState.selectedSlideIndex] ?? null;

  const selectedEditorLayout = selectedEditorSlide
    ? computeDynamicLayout(selectedEditorSlide.text, editorState.typography, 1920, 1080)
    : null;

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 gw-glass-panel rounded-2xl px-5 py-3.5">
        <div>
          <h1 className="font-display text-xl font-bold text-white">
            Live Presentation — Triple View Engine
          </h1>
          <p className="text-xs text-violet-200/75">
            Editor terisolasi dari Proyektor · Perubahan baru tayang setelah menekan TAKE / SEND TO LIVE
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              const res = await openOutputWindow('projector', {
                monitorId: settings.display.projectorMonitorId || 'display-2',
                fullscreen: settings.display.fullscreenOnLaunch,
                outputPosition: settings.display.outputPosition,
              });
              notify(res.message);
            }}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full text-xs font-medium border border-violet-400/30 bg-[#120B2B]/80 text-violet-100 hover:bg-violet-500/20 whitespace-nowrap cursor-pointer transition-all"
          >
            Live Output (Proyektor) <ExternalLink className="h-3.5 w-3.5" />
          </button>

          <Button
            size="sm"
            variant={liveState.isLiveLocked ? 'destructive' : 'outline'}
            onClick={() => void updateLive({ isLiveLocked: !liveState.isLiveLocked })}
          >
            {liveState.isLiveLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
            {liveState.isLiveLocked ? 'Live Terkunci' : 'Live Lock'}
          </Button>

          <Button
            size="sm"
            variant={liveState.isBlackScreen ? 'destructive' : 'secondary'}
            onClick={() => void updateLive({ isBlackScreen: !liveState.isBlackScreen })}
          >
            <MonitorOff className="h-3.5 w-3.5" /> Black (B)
          </Button>

          <Button
            size="sm"
            variant={liveState.isClearScreen ? 'cyan' : 'secondary'}
            onClick={() => void updateLive({ isClearScreen: !liveState.isClearScreen })}
          >
            <EyeOff className="h-3.5 w-3.5" /> Clear (C)
          </Button>

          <Button
            size="sm"
            variant={liveState.isEmergencyScreen ? 'destructive' : 'outline'}
            onClick={() => void updateLive({ isEmergencyScreen: !liveState.isEmergencyScreen })}
          >
            <AlertTriangle className="h-3.5 w-3.5" /> Emergency
          </Button>

          <Button size="sm" variant="live" onClick={() => void takePreviewToLive()}>
            <Send className="h-3.5 w-3.5" /> TAKE / SEND TO LIVE
          </Button>
        </div>
      </div>

      {/* Main 4-Zone Triple View Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT: Playlist Queue (Col 3) */}
        <div className="xl:col-span-3 rounded-2xl gw-glass-panel p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-white">Presentation Playlist</h2>
            <Button size="sm" variant="ghost" onClick={handleAddEditorToPlaylist}>
              <Plus className="h-3.5 w-3.5" /> Dari Editor
            </Button>
          </div>

          <div className="space-y-1.5 max-h-[580px] overflow-y-auto pr-1">
            {playlist.length === 0 ? (
              <p className="text-xs text-violet-200/70 py-6 text-center">
                Playlist kosong. Tambahkan lagu, ayat, atau media.
              </p>
            ) : (
              playlist.map((item, idx) => {
                const isPreview = previewState.item?.id === item.id;
                const isLive = liveState.item?.id === item.id;
                return (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={() => setDragIndex(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIndex !== null && dragIndex !== idx) {
                        movePlaylistItem(dragIndex, idx);
                      }
                      setDragIndex(null);
                    }}
                    className={`rounded-xl border p-2.5 transition-all cursor-pointer ${
                      isLive
                        ? 'border-emerald-400/70 bg-emerald-500/15'
                        : isPreview
                        ? 'gw-pill-active border-violet-400/70'
                        : 'border-violet-400/15 bg-[#0D0822]/80 hover:border-violet-400/40'
                    }`}
                    onClick={() => sendPlaylistItemToPreview(item, 0)}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">{item.title}</p>
                        <p className="text-[11px] text-violet-200/70 truncate">
                          {item.type} · {item.slides.length} slide
                          {isLive ? ' · LIVE' : isPreview ? ' · PREVIEW' : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          title="Naikkan"
                          onClick={(e) => {
                            e.stopPropagation();
                            movePlaylistItem(idx, idx - 1);
                          }}
                          className="p-1 text-violet-300/75 hover:text-white cursor-pointer"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          title="Turunkan"
                          onClick={(e) => {
                            e.stopPropagation();
                            movePlaylistItem(idx, idx + 1);
                          }}
                          className="p-1 text-violet-300/75 hover:text-white cursor-pointer"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          title="Hapus dari playlist"
                          onClick={(e) => {
                            e.stopPropagation();
                            void setPlaylistAndSync(playlist.filter((p) => p.id !== item.id));
                          }}
                          className="p-1 text-violet-300/75 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* CENTER: A. LYRICS & SLIDE EDITOR (Col 5) */}
        <div className="xl:col-span-5 rounded-2xl gw-glass-panel p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-white">A. Lyrics &amp; Dynamic Slide Editor</h2>
              <p className="text-[11px] text-violet-200/70">
                {autoSaveTimerMsg || (editorState.isDirty ? 'Perubahan belum disimpan' : 'State terpisah dari Live')}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Button size="sm" variant="outline" onClick={sendEditorToPreview}>
                <Play className="h-3.5 w-3.5" /> Kirim ke Preview
              </Button>
              <Button size="sm" variant="default" onClick={() => void handleSaveEditorSong()}>
                <Save className="h-3.5 w-3.5" /> Simpan
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Input
              value={editorState.title}
              onChange={(e) => setEditorState((p) => ({ ...p, title: e.target.value, isDirty: true }))}
              placeholder="Judul Lagu / Slide"
            />
            <Input
              value={editorState.artist}
              onChange={(e) => setEditorState((p) => ({ ...p, artist: e.target.value, isDirty: true }))}
              placeholder="Penyanyi / Penulis"
            />
          </div>

          {/* Dynamic Display Mode Selector (Default: SINGLE LINE) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-violet-200/75">
              <span>Mode Tampilan Lirik Dinamis</span>
              <span className="font-mono text-violet-300">{editorState.slides.length} slide dihasilkan</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 p-1 rounded-2xl bg-[#0D0822]/85 border border-violet-400/20">
              {(
                [
                  ['single_line', '1 Baris'],
                  ['double_line', '2 Baris'],
                  ['two_words_progressive', '2 Kata Progresif'],
                  ['progressive', 'Progresif'],
                  ['paragraph', 'Paragraf'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  onClick={() => handleDisplayModeChange(mode)}
                  className={`py-1.5 px-2 rounded-full text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
                    editorState.typography.displayMode === mode
                      ? 'gw-pill-active text-white'
                      : 'text-violet-200/70 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Warning if long text hits minimum font */}
          {selectedEditorLayout?.suggestSplit && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/40 bg-amber-950/35 px-3 py-2 text-xs text-amber-200">
              <span>Teks slide ini terlalu panjang untuk satu baris besar.</span>
              <Button size="sm" variant="secondary" onClick={() => handleSplitLongSlide(editorState.selectedSlideIndex)}>
                Pecah Slide
              </Button>
            </div>
          )}

          {/* Raw Lyrics Textarea */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-violet-200/80">
              Teks Lirik (Satu kalimat per baris, tanpa label Chorus / Bait)
            </label>
            <Textarea
              rows={7}
              value={editorState.rawLyrics}
              onChange={(e) => handleLyricsChange(e.target.value)}
              className="font-sans text-sm leading-relaxed"
            />
          </div>

          {/* Slide Strip */}
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-violet-200/80">Slide Terbentuk (Klik untuk edit di Preview)</span>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {editorState.slides.map((sl, i) => (
                <button
                  key={sl.id}
                  onClick={() => {
                    setEditorState((p) => ({ ...p, selectedSlideIndex: i }));
                    setPreviewState((prev) => ({
                      ...prev,
                      item: {
                        id: editorState.songId ? `ed-${editorState.songId}` : 'ed-draft',
                        type: 'song',
                        title: editorState.title,
                        subtitle: editorState.artist,
                        slides: editorState.slides,
                        backgroundUrl: editorState.backgroundUrl,
                        backgroundType: editorState.backgroundType,
                        operatorNotes: editorState.operatorNotes,
                      },
                      slideIndex: i,
                      typography: { ...editorState.typography },
                    }));
                  }}
                  className={`min-w-[140px] max-w-[160px] text-left rounded-xl border p-2.5 shrink-0 transition-all cursor-pointer ${
                    editorState.selectedSlideIndex === i
                      ? 'gw-pill-active border-violet-400/70'
                      : 'border-violet-400/15 bg-[#0D0822]/80 hover:border-violet-400/40'
                  }`}
                >
                  <p className="text-[11px] font-medium text-violet-300 truncate">Slide {i + 1}</p>
                  <p className="text-xs text-violet-50 line-clamp-2 mt-0.5">{sl.text}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Typography & Background Controls */}
          <div className="grid grid-cols-2 gap-3 pt-3 border-t border-violet-400/15">
            <div className="space-y-1">
              <label className="text-xs text-violet-200/75">Font Presentasi</label>
              <select
                value={editorState.typography.fontFamily}
                onChange={(e) =>
                  setEditorState((p) => ({
                    ...p,
                    typography: { ...p.typography, fontFamily: e.target.value },
                    isDirty: true,
                  }))
                }
                className="w-full h-9 rounded-xl border border-violet-400/25 bg-[#0D0822]/90 px-2.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-violet-500/40"
              >
                <option value="Plus Jakarta Sans" className="bg-[#140E2C]">Plus Jakarta Sans</option>
                <option value="DM Sans" className="bg-[#140E2C]">DM Sans</option>
                <option value="Outfit" className="bg-[#140E2C]">Outfit</option>
                <option value="Georgia" className="bg-[#140E2C]">Georgia Serif</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-violet-200/75">Transisi Slide</label>
              <select
                value={editorState.typography.transition}
                onChange={(e) =>
                  setEditorState((p) => ({
                    ...p,
                    typography: { ...p.typography, transition: e.target.value as SlideTransition },
                  }))
                }
                className="w-full h-9 rounded-xl border border-violet-400/25 bg-[#0D0822]/90 px-2.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-violet-500/40"
              >
                <option value="fade" className="bg-[#140E2C]">Smooth Fade</option>
                <option value="slide" className="bg-[#140E2C]">Slide</option>
                <option value="zoom" className="bg-[#140E2C]">Zoom</option>
                <option value="none" className="bg-[#140E2C]">Instant (Tanpa Transisi)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-violet-200/75">Perataan Teks</label>
              <div className="flex gap-1">
                {(['left', 'center', 'right'] as const).map((al) => (
                  <button
                    key={al}
                    onClick={() =>
                      setEditorState((p) => ({
                        ...p,
                        typography: { ...p.typography, textAlign: al },
                      }))
                    }
                    className={`flex-1 h-8 rounded-lg text-xs border transition-all cursor-pointer ${
                      editorState.typography.textAlign === al
                        ? 'gw-pill-active border-violet-400/70 text-white'
                        : 'border-violet-400/20 bg-[#0D0822]/80 text-violet-200/75 hover:text-white'
                    }`}
                  >
                    {al === 'left' ? 'Kiri' : al === 'center' ? 'Tengah' : 'Kanan'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-violet-200/75">Posisi Vertikal</label>
              <div className="flex gap-1">
                {(['top', 'middle', 'bottom'] as const).map((va) => (
                  <button
                    key={va}
                    onClick={() =>
                      setEditorState((p) => ({
                        ...p,
                        typography: { ...p.typography, verticalAlign: va },
                      }))
                    }
                    className={`flex-1 h-8 rounded-lg text-xs border transition-all cursor-pointer ${
                      editorState.typography.verticalAlign === va
                        ? 'gw-pill-active border-violet-400/70 text-white'
                        : 'border-violet-400/20 bg-[#0D0822]/80 text-violet-200/75 hover:text-white'
                    }`}
                  >
                    {va === 'top' ? 'Atas' : va === 'middle' ? 'Tengah' : 'Bawah'}
                  </button>
                ))}
              </div>
            </div>

            <div className="col-span-2 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-violet-200/75">
                <span>Ukuran Maksimum Otomatis</span>
                <span className="font-mono text-violet-200">{editorState.typography.maxFontSize}px</span>
              </div>
              <Slider
                value={[editorState.typography.maxFontSize]}
                min={48}
                max={140}
                step={2}
                onValueChange={(v) =>
                  setEditorState((p) => ({
                    ...p,
                    typography: { ...p.typography, maxFontSize: v[0] ?? 108 },
                  }))
                }
              />
            </div>

            <div className="col-span-2 flex flex-wrap items-center gap-5 text-xs text-violet-100">
              <label className="flex items-center gap-2 cursor-pointer">
                <Switch
                  checked={editorState.typography.textShadow}
                  onCheckedChange={(v) =>
                    setEditorState((p) => ({ ...p, typography: { ...p.typography, textShadow: v } }))
                  }
                />
                Shadow
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <Switch
                  checked={editorState.typography.textOutline}
                  onCheckedChange={(v) =>
                    setEditorState((p) => ({ ...p, typography: { ...p.typography, textOutline: v } }))
                  }
                />
                Outline
              </label>
              <label className="flex items-center gap-2">
                Warna Teks
                <input
                  type="color"
                  value={editorState.typography.textColor}
                  onChange={(e) =>
                    setEditorState((p) => ({
                      ...p,
                      typography: { ...p.typography, textColor: e.target.value },
                    }))
                  }
                  className="h-6 w-8 rounded border border-violet-400/25 bg-transparent cursor-pointer"
                />
              </label>
            </div>

            {/* Background Thumbnail Strip */}
            <div className="col-span-2 space-y-1.5">
              <label className="text-xs text-violet-200/75">Pilih Latar Presentasi</label>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {backgrounds.map((bg) => (
                  <button
                    key={bg.id}
                    onClick={() =>
                      setEditorState((p) => ({
                        ...p,
                        backgroundUrl: bg.url,
                        backgroundType: bg.mediaType === 'video' ? 'video' : 'image',
                        slides: p.slides.map((sl) => ({
                          ...sl,
                          backgroundUrl: bg.url,
                          backgroundType: bg.mediaType === 'video' ? 'video' : 'image',
                        })),
                      }))
                    }
                    className={`w-20 aspect-video rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer transition-all ${
                      editorState.backgroundUrl === bg.url
                        ? 'border-violet-400 shadow-[0_0_12px_rgba(139,92,246,0.45)]'
                        : 'border-violet-400/20 opacity-75 hover:opacity-100'
                    }`}
                  >
                    {bg.mediaType === 'video' ? (
                      <div className="w-full h-full bg-[#0D0822] flex items-center justify-center text-[10px] text-violet-200">VIDEO</div>
                    ) : (
                      <img src={bg.url} alt={bg.title} className="w-full h-full object-cover" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="col-span-2">
              <Input
                value={editorState.operatorNotes}
                onChange={(e) => setEditorState((p) => ({ ...p, operatorNotes: e.target.value, isDirty: true }))}
                placeholder="Catatan operator / stage cue (hanya tampil di Operator & Stage Display)..."
              />
            </div>
          </div>
        </div>

        {/* RIGHT: B. PREVIEW & C. LIVE DISPLAY (Col 4) */}
        <div className="xl:col-span-4 space-y-4">
          {/* B. PREVIEW */}
          <div className="gw-glass-panel rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-display text-sm font-semibold text-violet-300">B. PREVIEW (Pra-Tayang)</h2>
                <p className="text-[11px] text-violet-200/70 truncate max-w-[210px]">
                  {previewState.item?.title || 'Kosong'} · Slide {previewState.item ? previewState.slideIndex + 1 : 0}/
                  {previewState.item?.slides?.length ?? 0}
                </p>
              </div>
              <Button size="sm" variant="live" onClick={() => void takePreviewToLive()}>
                <Send className="h-3.5 w-3.5" /> TAKE LIVE
              </Button>
            </div>

            <div className="aspect-video rounded-xl overflow-hidden border border-violet-400/25 bg-black">
              <SlideCanvas
                slide={previewSlide}
                peerSlides={previewState.item?.slides}
                fallbackBackgroundUrl={previewState.item?.backgroundUrl}
                fallbackBackgroundType={previewState.item?.backgroundType}
                fallbackMotionPreset={previewState.item?.motionPreset}
                fallbackMotionConfig={previewState.item?.motionConfig}
                fallbackCustomMotionPalette={previewState.item?.customMotionPalette}
                fallbackBackgroundColor={previewState.item?.backgroundColor}
                typography={previewState.typography}
                bibleTypography={settings.bibleTypography}
                scale={0.22}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setPreviewState((p) => ({ ...p, slideIndex: Math.max(0, p.slideIndex - 1) }))
                  }
                >
                  <ChevronLeft className="h-4 w-4" /> Prev
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setPreviewState((p) => ({
                      ...p,
                      slideIndex: Math.min(Math.max(0, (p.item?.slides?.length ?? 1) - 1), p.slideIndex + 1),
                    }))
                  }
                >
                  Next <ChevronRight className="h-4 w-4" />
                </Button>
              </div>

              <span className="text-[11px] text-violet-200/70 truncate max-w-[160px]">
                Berikutnya: {previewNextSlide?.text || 'Akhir'}
              </span>
            </div>
          </div>

          {/* C. LIVE DISPLAY */}
          <div className="gw-glass-panel rounded-2xl border-emerald-400/35 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-display text-sm font-semibold text-emerald-300 flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  C. LIVE DISPLAY (Proyektor Jemaat)
                </h2>
                <p className="text-[11px] text-violet-200/70 truncate max-w-[230px]">
                  {liveState.item?.title || 'Belum tayang'} · Slide {liveState.item ? liveState.slideIndex + 1 : 0}/
                  {liveState.item?.slides?.length ?? 0}
                </p>
              </div>
              {liveState.isLiveLocked && (
                <span className="text-[11px] font-medium text-amber-300 flex items-center gap-1 shrink-0">
                  <Lock className="h-3 w-3" /> Terkunci
                </span>
              )}
            </div>

            <div className="aspect-video rounded-xl overflow-hidden border border-emerald-400/30 bg-black">
              <SlideCanvas
                slide={liveSlide}
                peerSlides={liveState.item?.slides}
                fallbackBackgroundUrl={liveState.item?.backgroundUrl}
                fallbackBackgroundType={liveState.item?.backgroundType}
                fallbackMotionPreset={liveState.item?.motionPreset}
                fallbackMotionConfig={liveState.item?.motionConfig}
                fallbackCustomMotionPalette={liveState.item?.customMotionPalette}
                fallbackBackgroundColor={liveState.item?.backgroundColor}
                typography={liveState.typography}
                bibleTypography={liveState.bibleTypography ?? settings.bibleTypography}
                isBlackScreen={liveState.isBlackScreen}
                isClearScreen={liveState.isClearScreen}
                isEmergencyScreen={liveState.isEmergencyScreen}
                emergencyMessage={liveState.emergencyMessage}
                activeMediaUrl={liveState.activeMediaUrl}
                activeMediaType={liveState.activeMediaType}
                youtubeVideoId={liveState.youtubeVideoId}
                activeMediaSeekSec={liveState.activeMediaSeekSec}
                activeMediaSeekNonce={liveState.activeMediaSeekNonce}
                activeMediaRate={liveState.activeMediaRate}
                activeMediaLoop={liveState.activeMediaLoop}
                mediaIsPlaying={liveState.mediaIsPlaying}
                mediaVolume={0}
                scale={0.22}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => void prevLiveSlide()}>
                  <ChevronLeft className="h-4 w-4" /> Prev Live
                </Button>
                <Button size="sm" variant="live" onClick={() => void nextLiveSlide()}>
                  Next Live <ChevronRight className="h-4 w-4" />
                </Button>
              </div>

              <span className="text-[11px] font-mono text-violet-200/70">
                Shortcut: ← / → / B / C / L
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
