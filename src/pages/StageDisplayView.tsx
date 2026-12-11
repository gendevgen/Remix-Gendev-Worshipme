import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minimize2, X, ListMusic, FileText, Sparkles, Eye, RotateCcw } from 'lucide-react';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { formatTimeHMS } from '@/src/lib/utils';
import type { LiveState, StageState, PlaylistItem } from '@/src/types';
import {
  closeTauriOutputWindow,
  isTauriDesktop,
  isTauriOutputFullscreen,
  setTauriOutputFullscreen,
} from '@/src/services/platform';

export interface StageDisplayContentProps {
  liveState: LiveState;
  stageState: StageState;
  playlist?: PlaylistItem[];
  standalone?: boolean;
  onClosePopup?: () => void;
}

const normalizeTitle = (title?: string | null) =>
  String(title || '').trim().toLowerCase().replace(/\s+/g, ' ');

export function StageDisplayContent({
  liveState,
  stageState,
  playlist = [],
  standalone = false,
  onClosePopup,
}: StageDisplayContentProps) {
  const [clock, setClock] = useState(() => new Date().toLocaleTimeString('id-ID', { hour12: false }));
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [stageThemeMode, setStageThemeMode] = useState<'oled' | 'cyan' | 'amber'>('oled');
  const [showPlaylistSidebar, setShowPlaylistSidebar] = useState(true);
  const [showFullLyricsSidebar, setShowFullLyricsSidebar] = useState(true);
  const [previewItemId, setPreviewItemId] = useState<string | null>(null);
  const [lyricZoomIdx, setLyricZoomIdx] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('gw_stage_lyric_zoom') || '2');
      return Number.isFinite(saved) && saved >= 0 && saved <= 4 ? saved : 2;
    } catch {
      return 2;
    }
  });
  const containerRef = useRef<HTMLDivElement>(null);
  const activeLyricBlockRef = useRef<HTMLDivElement>(null);
  const desktopMode = isTauriDesktop();

  const updateZoom = (delta: number) => {
    setLyricZoomIdx((prev) => {
      const next = Math.max(0, Math.min(4, prev + delta));
      try {
        localStorage.setItem('gw_stage_lyric_zoom', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const getHostEnv = useCallback(() => {
    const doc = containerRef.current?.ownerDocument ?? document;
    const win = doc.defaultView ?? window;
    return { doc, win };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClock(new Date().toLocaleTimeString('id-ID', { hour12: false }));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleCloseStage = useCallback(async () => {
    const { doc, win } = getHostEnv();
    if (doc.fullscreenElement) {
      await doc.exitFullscreen?.().catch(() => {});
    }
    if (desktopMode) {
      const closed = await closeTauriOutputWindow('stage');
      if (!closed) win.close();
      return;
    }
    if (onClosePopup) {
      onClosePopup();
    } else {
      win.close();
    }
  }, [desktopMode, getHostEnv, onClosePopup]);

  const handleToggleFullscreen = useCallback(async () => {
    const { doc } = getHostEnv();
    if (desktopMode) {
      const cur = await isTauriOutputFullscreen('stage');
      const next = await setTauriOutputFullscreen('stage', !cur);
      setIsFullscreen(next);
      return;
    }
    if (!doc.fullscreenElement) {
      await containerRef.current?.requestFullscreen?.().catch(() => {});
    } else {
      await doc.exitFullscreen?.().catch(() => {});
    }
  }, [desktopMode, getHostEnv]);

  useEffect(() => {
    if (!standalone) return;
    const { doc, win } = getHostEnv();
    const syncFs = () => setIsFullscreen(Boolean(doc.fullscreenElement));
    doc.addEventListener('fullscreenchange', syncFs);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F11' || e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        void handleToggleFullscreen();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (desktopMode) {
          void (async () => {
            const cur = await isTauriOutputFullscreen('stage');
            if (cur) {
              await setTauriOutputFullscreen('stage', false);
              setIsFullscreen(false);
            } else {
              await handleCloseStage();
            }
          })();
        } else if (doc.fullscreenElement) {
          void doc.exitFullscreen?.().catch(() => {});
        } else {
          void handleCloseStage();
        }
      }
    };
    win.addEventListener('keydown', onKeyDown);
    return () => {
      doc.removeEventListener('fullscreenchange', syncFs);
      win.removeEventListener('keydown', onKeyDown);
    };
  }, [standalone, desktopMode, getHostEnv, handleCloseStage, handleToggleFullscreen]);

  const liveItem = liveState.item;
  const slides = liveItem?.slides ?? [];
  const currentSlide = slides[liveState.slideIndex] ?? null;
  const nextSlide = slides[liveState.slideIndex + 1] ?? null;

  const activePlaylistIdx = useMemo(() => {
    if (!liveItem || playlist.length === 0) return -1;
    const byId = playlist.findIndex((p) => p.id && liveItem.id && p.id === liveItem.id);
    if (byId !== -1) return byId;
    const targetTitle = normalizeTitle(liveItem.title);
    if (!targetTitle) return -1;
    return playlist.findIndex((p) => normalizeTitle(p.title) === targetTitle);
  }, [playlist, liveItem]);

  const nextSongInPlaylist =
    activePlaylistIdx >= 0 && activePlaylistIdx + 1 < playlist.length
      ? playlist[activePlaylistIdx + 1]
      : null;

  const previewItem = useMemo(() => {
    if (!previewItemId) return null;
    const found =
      playlist.find((p, idx) => p.id === previewItemId || `idx-${idx}` === previewItemId) ?? null;
    if (!found) return null;
    if (
      liveItem &&
      ((found.id && found.id === liveItem.id) ||
        normalizeTitle(found.title) === normalizeTitle(liveItem.title))
    ) {
      return null;
    }
    return found;
  }, [playlist, previewItemId, liveItem]);

  const targetLyricsItem = previewItem ?? liveItem;
  const isPreviewMode = Boolean(previewItem);
  const targetSlides = targetLyricsItem?.slides ?? [];
  const activeLyricSlideIdx = isPreviewMode ? -1 : liveState.slideIndex;

  useEffect(() => {
    if (!isPreviewMode && activeLyricBlockRef.current) {
      activeLyricBlockRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLyricSlideIdx, targetLyricsItem?.id, isPreviewMode]);

  const liveTextSizeClass = [
    'text-2xl md:text-3xl lg:text-4xl',
    'text-3xl md:text-4xl lg:text-[42px]',
    'text-3xl md:text-4xl lg:text-5xl',
    'text-4xl md:text-5xl lg:text-[54px]',
    'text-4xl md:text-5xl lg:text-6xl',
  ][lyricZoomIdx];

  const fullLyricSizeClass = ['text-xs', 'text-[13px]', 'text-sm', 'text-base', 'text-lg'][
    lyricZoomIdx
  ];

  const themeClasses = {
    oled: 'bg-[#000000] text-slate-100 border-slate-900',
    cyan: 'bg-[#060D1A] text-cyan-50 border-cyan-900/40',
    amber: 'bg-[#150D05] text-amber-50 border-amber-900/40',
  }[stageThemeMode];

  const progressPct =
    slides.length > 1 ? Math.round(((liveState.slideIndex + 1) / slides.length) * 100) : 0;

  return (
    <div
      ref={containerRef}
      onDoubleClick={standalone ? () => void handleToggleFullscreen() : undefined}
      className={`relative ${
        standalone ? 'w-screen min-h-screen lg:h-screen' : 'w-full h-full min-h-[640px] rounded-2xl border'
      } ${themeClasses} flex flex-col justify-between p-3 md:p-5 select-none lg:overflow-hidden`}
    >
      {/* Top Bar: Title + Integrated Non-Overlapping Toolbar & Timers */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-500/20 text-cyan-300 text-[11px] font-semibold tracking-wider">
              <Sparkles className="h-3 w-3" /> STAGE DISPLAY (MC · WL · PEMUSIK)
            </span>
            <span className="text-xs text-violet-300 font-medium">
              {liveItem ? liveItem.type.toUpperCase() : 'SIAP'}
              {slides.length > 0 && currentSlide
                ? ` · Slide ${liveState.slideIndex + 1}/${slides.length}`
                : ''}
            </span>
          </div>
          <h1 className="font-display text-xl md:text-2xl font-bold text-white truncate mt-1">
            {liveItem?.title || 'Menunggu Tayangan Live dari Operator'}
          </h1>
        </div>

        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <div
            onDoubleClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1.5 flex-wrap justify-end"
          >
            <button
              type="button"
              onClick={() => updateZoom(-1)}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-white/10 hover:bg-white/20 text-white transition-colors"
              title="Perkecil Teks Lirik"
            >
              A-
            </button>
            <button
              type="button"
              onClick={() => updateZoom(1)}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-white/10 hover:bg-white/20 text-white transition-colors"
              title="Perbesar Teks Lirik"
            >
              A+
            </button>
            <button
              type="button"
              onClick={() =>
                setStageThemeMode(
                  stageThemeMode === 'oled' ? 'cyan' : stageThemeMode === 'cyan' ? 'amber' : 'oled',
                )
              }
              className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/10 hover:bg-white/20 text-white transition-colors"
              title="Ganti Tema Warna Panggung"
            >
              Tema: {stageThemeMode.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={() => setShowPlaylistSidebar(!showPlaylistSidebar)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                showPlaylistSidebar
                  ? 'bg-violet-600 text-white'
                  : 'bg-white/10 text-white/70 hover:bg-white/20'
              }`}
            >
              Playlist
            </button>
            <button
              type="button"
              onClick={() => setShowFullLyricsSidebar(!showFullLyricsSidebar)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                showFullLyricsSidebar
                  ? 'bg-cyan-600 text-white'
                  : 'bg-white/10 text-white/70 hover:bg-white/20'
              }`}
            >
              Lirik Lengkap
            </button>
            {standalone && (
              <>
                <button
                  type="button"
                  onClick={() => void handleToggleFullscreen()}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium bg-white/10 text-white hover:bg-white/20 transition-colors cursor-pointer"
                  title="Layar Penuh"
                >
                  {isFullscreen ? (
                    <Minimize2 className="h-3.5 w-3.5" />
                  ) : (
                    <Maximize2 className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCloseStage()}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-500 px-2 py-1 text-xs font-semibold text-white transition-colors cursor-pointer"
                  title="Tutup Stage Display"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-4">
            {stageState.countdownSeconds > 0 && (
              <div className="text-right">
                <p className="text-[10px] text-amber-300/80 uppercase tracking-wide">
                  {stageState.countdownLabel}
                </p>
                <p className="font-mono text-lg md:text-2xl font-bold text-amber-400 tabular-nums leading-tight">
                  {formatTimeHMS(stageState.countdownSeconds)}
                </p>
              </div>
            )}
            <div className="text-right">
              <p className="text-[10px] text-cyan-300/80 uppercase tracking-wide">Durasi Ibadah</p>
              <p className="font-mono text-lg md:text-2xl font-semibold text-cyan-300 tabular-nums leading-tight">
                {formatTimeHMS(stageState.serviceTimerSeconds)}
              </p>
            </div>
            {stageState.showClock && (
              <div className="text-right">
                <p className="text-[10px] text-slate-300/80 uppercase tracking-wide">Waktu Lokal</p>
                <p className="font-mono text-lg md:text-2xl font-semibold text-white tabular-nums leading-tight">
                  {clock}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main 3-Column Layout */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5 py-3 overflow-hidden">
        {/* Left Sidebar: Playlist Rundown (Clickable to Peek Lyrics) */}
        {showPlaylistSidebar && (
          <div className="lg:col-span-3 rounded-2xl bg-black/55 border border-white/10 p-3 flex flex-col min-h-0 overflow-hidden">
            <div className="shrink-0 flex items-center gap-1.5 pb-2 mb-2 border-b border-white/10 text-[11px] font-semibold text-violet-300">
              <ListMusic className="h-4 w-4 text-violet-400" />
              <span>DAFTAR PLAYLIST (KLIK UNTUK INTIP)</span>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-1">
              {playlist.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">Playlist kosong.</p>
              ) : (
                playlist.map((item, idx) => {
                  const isActive = idx === activePlaylistIdx;
                  const isNextUp = activePlaylistIdx >= 0 && idx === activePlaylistIdx + 1;
                  const itemKey = item.id || `idx-${idx}`;
                  const isPreviewing = Boolean(previewItem) && previewItemId === itemKey && !isActive;
                  return (
                    <button
                      type="button"
                      key={itemKey}
                      onClick={() => setPreviewItemId(isActive ? null : itemKey)}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-between gap-2 transition-all cursor-pointer ${
                        isActive
                          ? 'bg-violet-600/40 border border-violet-400/75 text-white font-bold shadow-md'
                          : isPreviewing
                            ? 'bg-amber-500/20 border border-amber-400/65 text-amber-100'
                            : 'bg-white/5 text-slate-300 hover:bg-white/10 border border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[10px] text-violet-400/80 shrink-0">
                          {idx + 1 < 10 ? `0${idx + 1}` : idx + 1}
                        </span>
                        <span className="truncate">{item.title}</span>
                      </div>
                      {isActive ? (
                        <span className="shrink-0 inline-flex items-center px-1.5 py-0.5 rounded text-[9px] bg-violet-500 text-white font-bold">
                          LIVE
                        </span>
                      ) : isNextUp ? (
                        <span className="shrink-0 inline-flex items-center px-1.5 py-0.5 rounded text-[9px] bg-amber-500/20 border border-amber-400/50 text-amber-300 font-bold">
                          NEXT
                        </span>
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Center Main Area: Current Projected Slide & Next Slide / Next Song Cue */}
        <div
          className={`flex flex-col justify-between min-h-0 ${
            showPlaylistSidebar && showFullLyricsSidebar
              ? 'lg:col-span-5'
              : showPlaylistSidebar || showFullLyricsSidebar
                ? 'lg:col-span-8'
                : 'lg:col-span-12'
          } rounded-2xl bg-black/65 border border-white/15 p-4 md:p-5 overflow-hidden`}
        >
          <div className="flex-1 min-h-0 flex flex-col justify-center py-2 overflow-y-auto">
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="text-[11px] font-medium text-cyan-400 uppercase tracking-wider flex items-center gap-1">
                <Eye className="h-3.5 w-3.5" /> Lirik Live Saat Ini (Proyektor)
              </p>
              {slides.length > 0 && (
                <span className="text-xs font-semibold text-violet-300">
                  Slide {liveState.slideIndex + 1} / {slides.length}
                </span>
              )}
            </div>
            {liveState.isBlackScreen ? (
              <p className="font-display text-2xl font-bold text-rose-400">
                LAYAR PROYEKTOR HITAM (BLACK SCREEN)
              </p>
            ) : liveState.isClearScreen ? (
              <p className="font-display text-2xl font-bold text-amber-400">
                TEKS PROYEKTOR DIBERSIHKAN (CLEAR SCREEN)
              </p>
            ) : currentSlide ? (
              <div className="space-y-2">
                <p
                  className={`font-display ${liveTextSizeClass} font-bold text-white leading-tight whitespace-pre-line`}
                >
                  {currentSlide.text}
                </p>
                {currentSlide.reference && (
                  <p className="text-sm font-medium text-violet-300 pt-1">
                    Ref: {currentSlide.reference}{' '}
                    {currentSlide.bibleVersion ? `(${currentSlide.bibleVersion})` : ''}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xl text-slate-500">Operator belum menekan GO LIVE.</p>
            )}

            {slides.length > 1 && (
              <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden mt-4">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 to-violet-500 transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}
          </div>

          <div className="shrink-0 grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-white/10 pt-3 mt-2">
            {stageState.showNextSlide && (
              <div>
                <p className="text-[11px] font-bold text-amber-300 uppercase tracking-wide mb-1">
                  {nextSlide
                    ? `Slide Berikutnya · ${liveState.slideIndex + 2}`
                    : nextSongInPlaylist
                      ? 'Lagu / Item Berikutnya di Rundown'
                      : 'Slide Berikutnya'}
                </p>
                <p className="text-sm md:text-base font-semibold text-slate-100 whitespace-pre-line line-clamp-2">
                  {nextSlide
                    ? nextSlide.text
                    : nextSongInPlaylist
                      ? nextSongInPlaylist.title
                      : 'Akhir lagu / bagian ini'}
                </p>
                {!nextSlide && nextSongInPlaylist?.slides?.[0]?.text && (
                  <p className="text-xs text-slate-400 mt-1 line-clamp-1">
                    Awal lirik: &ldquo;{nextSongInPlaylist.slides[0].text.replace(/\n/g, ' / ')}&rdquo;
                  </p>
                )}
              </div>
            )}

            {stageState.showNotes && (
              <div>
                <p className="text-[11px] font-bold text-violet-400 uppercase tracking-wide mb-1">
                  Catatan Panggung / Operator
                </p>
                <p className="text-xs md:text-sm text-violet-200 whitespace-pre-line line-clamp-2">
                  {stageState.stageMessage ||
                    currentSlide?.operatorNotes ||
                    liveItem?.operatorNotes ||
                    'Tidak ada catatan khusus.'}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right Sidebar: Synced Auto-Scroll Full Lyrics & MC Preview */}
        {showFullLyricsSidebar && (
          <div className="lg:col-span-4 rounded-2xl bg-black/55 border border-white/10 p-3 flex flex-col min-h-0 overflow-hidden">
            <div className="shrink-0 flex items-center justify-between gap-2 pb-2 mb-2 border-b border-white/10 text-[11px] font-semibold text-cyan-300">
              <div className="flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-cyan-400" />
                <span>LIRIK LENGKAP &amp; PEMANDU MC</span>
              </div>
              {targetLyricsItem?.title && (
                <span className="text-[10px] text-slate-400 truncate max-w-[45%]">
                  {targetLyricsItem.title}
                </span>
              )}
            </div>

            {isPreviewMode && targetLyricsItem && (
              <div className="shrink-0 flex items-center justify-between gap-2 px-2.5 py-1.5 mb-2 rounded-lg bg-amber-500/15 border border-amber-400/45 text-amber-200 text-[11px] font-semibold">
                <span className="truncate">INTIP LIRIK: {targetLyricsItem.title}</span>
                <button
                  type="button"
                  onClick={() => setPreviewItemId(null)}
                  className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/25 border border-amber-400/50 text-amber-100 hover:bg-amber-500/35"
                >
                  <RotateCcw className="h-3 w-3" /> Kembali ke Live
                </button>
              </div>
            )}

            <div className={`flex-1 min-h-0 overflow-y-auto space-y-2 pr-1 ${fullLyricSizeClass} text-slate-200 leading-relaxed font-sans`}>
              {targetLyricsItem && (targetSlides.length > 0 || targetLyricsItem.rawLyrics) ? (
                targetSlides.length > 0 ? (
                  targetSlides.map((s, idx) => {
                    const isLiveLine = !isPreviewMode && idx === activeLyricSlideIdx;
                    const isNextLine = !isPreviewMode && idx === activeLyricSlideIdx + 1;
                    const isPastLine =
                      !isPreviewMode && activeLyricSlideIdx >= 0 && idx < activeLyricSlideIdx;
                    return (
                      <div
                        key={idx}
                        ref={isLiveLine ? activeLyricBlockRef : undefined}
                        className={`p-2.5 rounded-xl border transition-all ${
                          isLiveLine
                            ? 'bg-cyan-500/25 border-cyan-400/80 text-white font-bold shadow-sm'
                            : isNextLine
                              ? 'bg-amber-500/10 border-amber-400/45 text-amber-50'
                              : isPastLine
                                ? 'bg-white/5 border-white/5 text-slate-300 opacity-60'
                                : 'bg-white/5 border-white/10 text-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-bold mb-0.5">
                          <span className={isNextLine ? 'text-amber-300' : 'text-cyan-400'}>
                            {s.label || `Bagian ${idx + 1}`}
                          </span>
                          <span className={isNextLine ? 'text-amber-300' : 'text-cyan-300'}>
                            {isLiveLine ? '▶ SEDANG DINYANYIKAN' : isNextLine ? 'BERIKUTNYA' : ''}
                          </span>
                        </div>
                        <p className="whitespace-pre-line">{s.text}</p>
                      </div>
                    );
                  })
                ) : (
                  String(targetLyricsItem.rawLyrics)
                    .split(/\r?\n/)
                    .filter((l) => l.trim().length > 0)
                    .map((line, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-200"
                      >
                        <p className="text-[10px] font-bold text-cyan-400 mb-0.5">Baris {idx + 1}</p>
                        <p>{line}</p>
                      </div>
                    ))
                )
              ) : (
                <p className="text-slate-500 text-center py-6 text-xs">
                  Pilih atau klik judul lagu di Playlist untuk melihat lirik lengkap.
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer Info Banner */}
      <div className="shrink-0 border-t border-white/10 pt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
        <div className="flex items-center gap-3">
          <span>
            💡 <strong className="text-slate-300">Tips MC / WL</strong>: Klik judul lagu di
            Playlist sebelah kiri untuk mengintip lirik lengkap sebelum lagu dimulai.
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span>GENDEV WORSHIPME STAGE DISPLAY v1.0</span>
        </div>
      </div>
    </div>
  );
}

export function StageDisplayCanvas({ standalone = false }: { standalone?: boolean }) {
  const { liveState, stageState, playlist } = useWorshipStore();
  return (
    <StageDisplayContent
      liveState={liveState}
      stageState={stageState}
      playlist={playlist}
      standalone={standalone}
    />
  );
}
