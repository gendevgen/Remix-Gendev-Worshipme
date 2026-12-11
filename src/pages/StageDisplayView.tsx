import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, X } from 'lucide-react';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { formatTimeHMS } from '@/src/lib/utils';
import type { LiveState, StageState } from '@/src/types';
import {
  closeTauriOutputWindow,
  isTauriDesktop,
  isTauriOutputFullscreen,
  setTauriOutputFullscreen,
} from '@/src/services/platform';

export interface StageDisplayContentProps {
  liveState: LiveState;
  stageState: StageState;
  standalone?: boolean;
  onClosePopup?: () => void;
}

export function StageDisplayContent({
  liveState,
  stageState,
  standalone = false,
  onClosePopup,
}: StageDisplayContentProps) {
  const [clock, setClock] = useState(() => new Date().toLocaleTimeString('id-ID', { hour12: false }));
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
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
    idleTimerRef.current = win.setTimeout(() => setShowControls(false), 3000);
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
    idleTimerRef.current = win.setTimeout(() => setShowControls(false), 2400);
  };

  const slides = liveState.item?.slides ?? [];
  const currentSlide = slides[liveState.slideIndex] ?? null;
  const nextSlide = slides[liveState.slideIndex + 1] ?? null;

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onDoubleClick={standalone ? () => void handleToggleFullscreen() : undefined}
      className={`relative ${
        standalone ? 'w-screen h-screen' : 'w-full h-full min-h-[540px] rounded-2xl border border-slate-800'
      } bg-[#06080F] text-slate-100 flex flex-col justify-between p-6 md:p-10 select-none overflow-hidden`}
    >
      {standalone && showControls && (
        <div
          onDoubleClick={(e) => e.stopPropagation()}
          className="fixed top-4 right-4 z-50 flex items-center gap-2 rounded-xl bg-black/80 border border-white/15 p-1.5 shadow-2xl backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white hover:bg-white/15 transition-colors cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span>{isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCloseStage()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
            <span>Tutup Stage</span>
          </button>
        </div>
      )}

      {/* Top Bar: Song / Section / Timers */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div className="min-w-0">
          <p className="text-xs font-medium text-cyan-400 tracking-wide">
            {liveState.item ? liveState.item.type.toUpperCase() : 'MENUNGGU TAYANGAN'}
            {liveState.item?.type === 'song' && currentSlide
              ? ` · Slide ${liveState.slideIndex + 1}/${slides.length}`
              : currentSlide?.label
              ? ` · ${currentSlide.label}`
              : ''}
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-white truncate mt-0.5">
            {liveState.item?.title || 'Belum Ada Slide Aktif'}
          </h1>
          {currentSlide?.reference && (
            <p className="text-sm text-violet-300 mt-1">
              Referensi Alkitab: {currentSlide.reference} {currentSlide.bibleVersion ? `(${currentSlide.bibleVersion})` : ''}
            </p>
          )}
        </div>

        <div className="flex items-center gap-6 shrink-0">
          {stageState.countdownSeconds > 0 && (
            <div className="text-right">
              <p className="text-xs text-slate-400">{stageState.countdownLabel}</p>
              <p className="font-mono text-3xl md:text-4xl font-bold text-amber-400 tabular-nums">
                {formatTimeHMS(stageState.countdownSeconds)}
              </p>
            </div>
          )}
          <div className="text-right">
            <p className="text-xs text-slate-400">Durasi Ibadah</p>
            <p className="font-mono text-2xl md:text-3xl font-semibold text-cyan-300 tabular-nums">
              {formatTimeHMS(stageState.serviceTimerSeconds)}
            </p>
          </div>
          {stageState.showClock && (
            <div className="text-right">
              <p className="text-xs text-slate-400">Waktu Lokal</p>
              <p className="font-mono text-2xl md:text-3xl font-semibold text-slate-200 tabular-nums">
                {clock}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Main Current Lyrics */}
      <div className="flex-1 flex flex-col justify-center py-6">
        <p className="text-xs font-medium text-slate-400 mb-2">Lirik / Konten Saat Ini</p>
        {liveState.isBlackScreen ? (
          <p className="font-display text-3xl font-bold text-rose-400">LAYAR PROYEKTOR HITAM (BLACK SCREEN)</p>
        ) : liveState.isClearScreen ? (
          <p className="font-display text-3xl font-bold text-amber-400">TEKS PROYEKTOR DIBERSIHKAN (CLEAR SCREEN)</p>
        ) : currentSlide ? (
          <div className="space-y-2">
            <p className="font-display text-3xl md:text-5xl font-bold text-white leading-tight whitespace-pre-line">
              {currentSlide.text}
            </p>
          </div>
        ) : (
          <p className="text-2xl text-slate-500">Operator belum menekan TAKE / SEND TO LIVE.</p>
        )}
      </div>

      {/* Bottom: Next Lyrics + Operator Notes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-slate-800/80 pt-5">
        {stageState.showNextSlide && (
          <div>
            <p className="text-xs font-medium text-slate-400 mb-1.5">
              Slide Berikutnya{' '}
              {liveState.item?.type === 'song' && nextSlide
                ? `· Slide ${liveState.slideIndex + 2}`
                : nextSlide?.label
                ? `· ${nextSlide.label}`
                : ''}
            </p>
            <p className="text-lg md:text-2xl font-medium text-slate-300 whitespace-pre-line line-clamp-3">
              {nextSlide ? nextSlide.text : 'Akhir bagian ini'}
            </p>
          </div>
        )}

        {stageState.showNotes && (
          <div>
            <p className="text-xs font-medium text-slate-400 mb-1.5">Catatan Operator &amp; Tim Pelayanan</p>
            <p className="text-base md:text-lg text-violet-200 whitespace-pre-line">
              {stageState.stageMessage ||
                currentSlide?.operatorNotes ||
                liveState.item?.operatorNotes ||
                'Tidak ada catatan khusus untuk bagian ini.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export function StageDisplayCanvas({ standalone = false }: { standalone?: boolean }) {
  const { liveState, stageState } = useWorshipStore();
  return <StageDisplayContent liveState={liveState} stageState={stageState} standalone={standalone} />;
}
