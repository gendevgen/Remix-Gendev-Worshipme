import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, X, ListMusic, FileText, Sparkles, Clock, Timer, Eye } from 'lucide-react';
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

export function StageDisplayContent({
  liveState,
  stageState,
  playlist = [],
  standalone = false,
  onClosePopup,
}: StageDisplayContentProps) {
  const [clock, setClock] = useState(() => new Date().toLocaleTimeString('id-ID', { hour12: false }));
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [stageThemeMode, setStageThemeMode] = useState<'oled' | 'cyan' | 'amber'>('oled');
  const [showPlaylistSidebar, setShowPlaylistSidebar] = useState(true);
  const [showFullLyricsSidebar, setShowFullLyricsSidebar] = useState(true);
  const idleTimerRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const desktopMode = isTauriDesktop();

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
    idleTimerRef.current = win.setTimeout(() => setShowControls(false), 3500);
    return () => {
      doc.removeEventListener('fullscreenchange', syncFs);
      win.removeEventListener('keydown', onKeyDown);
      if (idleTimerRef.current) win.clearTimeout(idleTimerRef.current);
    };
  }, [standalone, desktopMode, getHostEnv, handleCloseStage, handleToggleFullscreen]);

  const handleMouseMove = () => {
    if (!standalone) return;
    const { win } = getHostEnv();
    setShowControls(true);
    if (idleTimerRef.current) win.clearTimeout(idleTimerRef.current);
    idleTimerRef.current = win.setTimeout(() => setShowControls(false), 3000);
  };

  const slides = liveState.item?.slides ?? [];
  const currentSlide = slides[liveState.slideIndex] ?? null;
  const nextSlide = slides[liveState.slideIndex + 1] ?? null;

  // Theme styling
  const themeClasses = {
    oled: 'bg-[#000000] text-slate-100 border-slate-900',
    cyan: 'bg-[#060D1A] text-cyan-50 border-cyan-900/40',
    amber: 'bg-[#150D05] text-amber-50 border-amber-900/40',
  }[stageThemeMode];

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onDoubleClick={standalone ? () => void handleToggleFullscreen() : undefined}
      className={`relative ${
        standalone ? 'w-screen h-screen' : 'w-full h-full min-h-[640px] rounded-2xl border'
      } ${themeClasses} flex flex-col justify-between p-4 md:p-6 select-none overflow-hidden`}
    >
      {standalone && showControls && (
        <div
          onDoubleClick={(e) => e.stopPropagation()}
          className="fixed top-3 right-3 z-50 flex items-center gap-2 rounded-xl bg-black/90 border border-white/25 p-1.5 shadow-2xl backdrop-blur-md"
        >
          {/* Theme Mode Selector */}
          <button
            type="button"
            onClick={() => setStageThemeMode(stageThemeMode === 'oled' ? 'cyan' : stageThemeMode === 'cyan' ? 'amber' : 'oled')}
            className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/10 hover:bg-white/20 text-white transition-colors"
            title="Ganti Tema Warna Panggung"
          >
            Tema: {stageThemeMode.toUpperCase()}
          </button>
          <button
            type="button"
            onClick={() => setShowPlaylistSidebar(!showPlaylistSidebar)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
              showPlaylistSidebar ? 'bg-violet-600 text-white' : 'bg-white/10 text-white/70 hover:bg-white/20'
            }`}
          >
            Playlist
          </button>
          <button
            type="button"
            onClick={() => setShowFullLyricsSidebar(!showFullLyricsSidebar)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
              showFullLyricsSidebar ? 'bg-cyan-600 text-white' : 'bg-white/10 text-white/70 hover:bg-white/20'
            }`}
          >
            Lirik Lengkap
          </button>
          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-white hover:bg-white/15 transition-colors cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => void handleCloseStage()}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-500 px-2.5 py-1 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Top Bar: Title & Timers */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-500/20 text-cyan-300 text-[11px] font-semibold tracking-wider">
              <Sparkles className="h-3 w-3" /> STAGE DISPLAY (WL &amp; PEMUSIK)
            </span>
            <span className="text-xs text-violet-300 font-medium">
              {liveState.item ? liveState.item.type.toUpperCase() : 'SIAP'}
              {liveState.item?.type === 'song' && currentSlide
                ? ` · Slide ${liveState.slideIndex + 1}/${slides.length}`
                : ''}
            </span>
          </div>
          <h1 className="font-display text-xl md:text-2xl font-bold text-white truncate mt-0.5">
            {liveState.item?.title || 'Menunggu Tayangan Live dari Operator'}
          </h1>
        </div>

        <div className="flex items-center gap-5 shrink-0">
          {stageState.countdownSeconds > 0 && (
            <div className="text-right">
              <p className="text-[10px] text-amber-300/80">{stageState.countdownLabel}</p>
              <p className="font-mono text-2xl md:text-3xl font-bold text-amber-400 tabular-nums">
                {formatTimeHMS(stageState.countdownSeconds)}
              </p>
            </div>
          )}
          <div className="text-right">
            <p className="text-[10px] text-cyan-300/80">Durasi Ibadah</p>
            <p className="font-mono text-xl md:text-2xl font-semibold text-cyan-300 tabular-nums">
              {formatTimeHMS(stageState.serviceTimerSeconds)}
            </p>
          </div>
          {stageState.showClock && (
            <div className="text-right">
              <p className="text-[10px] text-slate-300/80">Waktu Lokal</p>
              <p className="font-mono text-xl md:text-2xl font-semibold text-white tabular-nums">
                {clock}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Main 3-Column Layout: Left Playlist (Titles Only) | Center Active Slide | Right Full Lyrics (Text Only) */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 py-4 min-h-0 overflow-hidden">
        {/* Left Sidebar: Playlist Rundown (Song Titles Only) */}
        {showPlaylistSidebar && (
          <div className="lg:col-span-3 rounded-2xl bg-black/50 border border-white/10 p-3 flex flex-col overflow-hidden">
            <div className="flex items-center gap-1.5 pb-2.5 mb-2 border-b border-white/10 text-xs font-semibold text-violet-300">
              <ListMusic className="h-4 w-4 text-violet-400" />
              <span>DAFTAR PLAYLIST (RUNDOWN)</span>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
              {playlist.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">Playlist kosong.</p>
              ) : (
                playlist.map((item, idx) => {
                  const isActive = liveState.item?.id === item.id;
                  return (
                    <div
                      key={item.id || idx}
                      className={`px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-between gap-2 transition-all ${
                        isActive
                          ? 'bg-violet-600/40 border border-violet-400/60 text-white shadow-md'
                          : 'bg-white/5 text-slate-300 hover:bg-white/10 border border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[10px] text-violet-400/80 shrink-0">
                          {idx + 1 < 10 ? `0${idx + 1}` : idx + 1}
                        </span>
                        <span className="truncate">{item.title}</span>
                      </div>
                      {isActive && (
                        <span className="shrink-0 inline-flex items-center px-1.5 py-0.5 rounded text-[9px] bg-violet-500 text-white font-bold animate-pulse">
                          LIVE
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Center Main Area: Current Projected Slide & Next Slide */}
        <div className={`flex flex-col justify-between ${showPlaylistSidebar && showFullLyricsSidebar ? 'lg:col-span-6' : showPlaylistSidebar || showFullLyricsSidebar ? 'lg:col-span-9' : 'lg:col-span-12'} rounded-2xl bg-black/60 border border-white/15 p-5 overflow-hidden`}>
          <div className="flex-1 flex flex-col justify-center py-2">
            <p className="text-[11px] font-medium text-cyan-400 mb-2 uppercase tracking-wider flex items-center gap-1">
              <Eye className="h-3.5 w-3.5" /> Lirik Live Saat Ini (Proyektor)
            </p>
            {liveState.isBlackScreen ? (
              <p className="font-display text-2xl font-bold text-rose-400">LAYAR PROYEKTOR HITAM (BLACK SCREEN)</p>
            ) : liveState.isClearScreen ? (
              <p className="font-display text-2xl font-bold text-amber-400">TEKS PROYEKTOR DIBERSIHKAN (CLEAR SCREEN)</p>
            ) : currentSlide ? (
              <div className="space-y-2">
                <p className="font-display text-28px md:text-4xl lg:text-5xl font-bold text-white leading-tight whitespace-pre-line">
                  {currentSlide.text}
                </p>
                {currentSlide.reference && (
                  <p className="text-sm font-medium text-violet-300 pt-1">
                    Ref: {currentSlide.reference} {currentSlide.bibleVersion ? `(${currentSlide.bibleVersion})` : ''}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xl text-slate-500">Operator belum menekan GO LIVE.</p>
            )}
          </div>

          {/* Bottom Row inside Center: Next slide + Operator notes */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-white/10 pt-4 mt-2">
            {stageState.showNextSlide && (
              <div>
                <p className="text-[11px] font-medium text-slate-400 mb-1">
                  Slide Berikutnya{' '}
                  {liveState.item?.type === 'song' && nextSlide
                    ? `· ${liveState.slideIndex + 2}`
                    : ''}
                </p>
                <p className="text-sm md:text-base font-medium text-slate-300 whitespace-pre-line line-clamp-2">
                  {nextSlide ? nextSlide.text : 'Akhir bagian ini'}
                </p>
              </div>
            )}

            {stageState.showNotes && (
              <div>
                <p className="text-[11px] font-medium text-violet-400 mb-1">Catatan Panggung / Operator</p>
                <p className="text-xs md:text-sm text-violet-200 whitespace-pre-line line-clamp-2">
                  {stageState.stageMessage ||
                    currentSlide?.operatorNotes ||
                    liveState.item?.operatorNotes ||
                    'Tidak ada catatan khusus.'}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right Sidebar: Complete Lyrics of Current Song (Text Only) */}
        {showFullLyricsSidebar && (
          <div className="lg:col-span-3 rounded-2xl bg-black/50 border border-white/10 p-3 flex flex-col overflow-hidden">
            <div className="flex items-center gap-1.5 pb-2.5 mb-2 border-b border-white/10 text-xs font-semibold text-cyan-300">
              <FileText className="h-4 w-4 text-cyan-400" />
              <span>LIRIK LENGKAP (TEKS SAJA)</span>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2 pr-1 text-xs text-slate-200 leading-relaxed font-sans">
              {liveState.item?.type === 'song' ? (
                liveState.item.rawLyrics ? (
                  <div className="whitespace-pre-line text-slate-200 space-y-1">
                    {liveState.item.rawLyrics}
                  </div>
                ) : liveState.item.slides && liveState.item.slides.length > 0 ? (
                  <div className="space-y-3">
                    {liveState.item.slides.map((s, idx) => (
                      <div
                        key={idx}
                        className={`p-2 rounded-lg transition-colors ${
                          idx === liveState.slideIndex
                            ? 'bg-cyan-500/20 border border-cyan-400/50 text-white font-semibold'
                            : 'bg-white/5 text-slate-300'
                        }`}
                      >
                        <p className="text-[10px] text-cyan-400 mb-0.5">{s.label || `Slide ${idx + 1}`}</p>
                        <p className="whitespace-pre-line">{s.text}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-500 text-center py-6">Tidak ada lirik teks untuk lagu ini.</p>
                )
              ) : (
                <p className="text-slate-500 text-center py-6">Pilih lagu untuk melihat lirik lengkap.</p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer Ideas & Info Banner */}
      <div className="border-t border-white/10 pt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
        <div className="flex items-center gap-3">
          <span>💡 <strong className="text-slate-300">Ide Tambahan Stage</strong>: Gunakan tema OLED hitam untuk hemat daya tablet &amp; kurangi silau panggung.</span>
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
  return <StageDisplayContent liveState={liveState} stageState={stageState} playlist={playlist} standalone={standalone} />;
}
