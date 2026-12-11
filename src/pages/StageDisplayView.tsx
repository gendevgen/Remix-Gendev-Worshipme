import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  ChevronRight,
  Clock,
  FileText,
  ListMusic,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Radio,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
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

type StageThemeMode = 'oled' | 'navy' | 'amber' | 'light';
type MobileStageTab = 'teleprompter' | 'full_lyrics' | 'playlist';
type LyricAlignMode = 'left' | 'center';

const ZOOM_LABELS = ['Kecil', 'Sedang', 'Besar', 'Ekstra', 'Jumbo'] as const;

const THEME_LABELS: Record<StageThemeMode, string> = {
  oled: 'OLED Hitam',
  navy: 'Malam Biru',
  amber: 'Hangat',
  light: 'Terang',
};

const normalizeTitle = (title?: string | null) =>
  String(title || '').trim().toLowerCase().replace(/\s+/g, ' ');

interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
}

export function StageDisplayContent({
  liveState,
  stageState,
  playlist = [],
  standalone = false,
  onClosePopup,
}: StageDisplayContentProps) {
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }),
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileStageTab>('teleprompter');
  const [displaySheetOpen, setDisplaySheetOpen] = useState(false);
  const [showPlaylistSidebar, setShowPlaylistSidebar] = useState(true);
  const [showFullLyricsSidebar, setShowFullLyricsSidebar] = useState(true);
  const [previewItemId, setPreviewItemId] = useState<string | null>(null);
  const [wakeLockActive, setWakeLockActive] = useState(false);

  const [stageThemeMode, setStageThemeMode] = useState<StageThemeMode>(() => {
    try {
      const saved = localStorage.getItem('gw_stage_theme_mode') as StageThemeMode | null;
      return saved && saved in THEME_LABELS ? saved : 'oled';
    } catch {
      return 'oled';
    }
  });

  const [lyricAlign, setLyricAlign] = useState<LyricAlignMode>(() => {
    try {
      const saved = localStorage.getItem('gw_stage_lyric_align');
      return saved === 'center' ? 'center' : 'left';
    } catch {
      return 'left';
    }
  });

  const [lyricZoomIdx, setLyricZoomIdx] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('gw_stage_lyric_zoom') || '2');
      return Number.isFinite(saved) && saved >= 0 && saved <= 4 ? saved : 2;
    } catch {
      return 2;
    }
  });

  const [keepAwakeEnabled, setKeepAwakeEnabled] = useState<boolean>(true);

  const containerRef = useRef<HTMLDivElement>(null);
  const activeDesktopLyricRef = useRef<HTMLDivElement>(null);
  const activeMobileLyricRef = useRef<HTMLDivElement>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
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

  const selectTheme = (mode: StageThemeMode) => {
    setStageThemeMode(mode);
    try {
      localStorage.setItem('gw_stage_theme_mode', mode);
    } catch {
      // ignore storage errors
    }
  };

  const cycleTheme = () => {
    const order: StageThemeMode[] = ['oled', 'navy', 'amber', 'light'];
    const next = order[(order.indexOf(stageThemeMode) + 1) % order.length];
    selectTheme(next);
  };

  const toggleAlign = () => {
    setLyricAlign((prev) => {
      const next: LyricAlignMode = prev === 'left' ? 'center' : 'left';
      try {
        localStorage.setItem('gw_stage_lyric_align', next);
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

  // Clock ticker
  useEffect(() => {
    const timer = window.setInterval(() => {
      setClock(
        new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }),
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Android / Mobile Screen Wake Lock so the phone screen stays bright during worship
  useEffect(() => {
    if (!standalone || !keepAwakeEnabled) {
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
      setWakeLockActive(false);
      return;
    }

    let cancelled = false;
    const requestWakeLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
        };
        if (!nav.wakeLock) return;
        const sentinel = await nav.wakeLock.request('screen');
        if (cancelled) {
          void sentinel.release().catch(() => {});
          return;
        }
        wakeLockRef.current = sentinel;
        setWakeLockActive(true);
      } catch {
        if (!cancelled) setWakeLockActive(false);
      }
    };

    void requestWakeLock();
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
      setWakeLockActive(false);
    };
  }, [standalone, keepAwakeEnabled]);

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

  // Auto-scroll active lyric stanza into center view for both Desktop and Mobile Full Lyrics views
  useEffect(() => {
    if (isPreviewMode) return;
    if (activeDesktopLyricRef.current) {
      activeDesktopLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    if (mobileTab === 'full_lyrics' && activeMobileLyricRef.current) {
      activeMobileLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLyricSlideIdx, targetLyricsItem?.id, isPreviewMode, mobileTab]);

  // High-visibility teleprompter typography scales specifically tuned for Android phones + Stage TVs
  const mobileCurrentTextClass = [
    'text-[26px] leading-[1.32]',
    'text-[31px] leading-[1.28]',
    'text-[36px] leading-[1.24]',
    'text-[42px] leading-[1.2]',
    'text-[48px] leading-[1.16]',
  ][lyricZoomIdx];

  const mobileNextTextClass = [
    'text-[17px] leading-[1.35]',
    'text-[19px] leading-[1.35]',
    'text-[22px] leading-[1.32]',
    'text-[25px] leading-[1.28]',
    'text-[28px] leading-[1.25]',
  ][lyricZoomIdx];

  const mobileFullActiveClass = [
    'text-[21px] leading-[1.35]',
    'text-[24px] leading-[1.32]',
    'text-[28px] leading-[1.28]',
    'text-[32px] leading-[1.24]',
    'text-[36px] leading-[1.2]',
  ][lyricZoomIdx];

  const mobileFullOtherClass = [
    'text-[16px] leading-[1.45]',
    'text-[18px] leading-[1.42]',
    'text-[20px] leading-[1.38]',
    'text-[23px] leading-[1.34]',
    'text-[26px] leading-[1.3]',
  ][lyricZoomIdx];

  const desktopLiveTextSizeClass = [
    'text-3xl xl:text-4xl leading-[1.22]',
    'text-4xl xl:text-[44px] leading-[1.2]',
    'text-4xl xl:text-[52px] leading-[1.18]',
    'text-5xl xl:text-[58px] leading-[1.15]',
    'text-5xl xl:text-[66px] leading-[1.12]',
  ][lyricZoomIdx];

  const desktopNextTextSizeClass = [
    'text-base xl:text-lg',
    'text-lg xl:text-xl',
    'text-xl xl:text-2xl',
    'text-2xl xl:text-[26px]',
    'text-2xl xl:text-3xl',
  ][lyricZoomIdx];

  const desktopFullLyricSizeClass = [
    'text-sm',
    'text-[15px]',
    'text-base',
    'text-lg',
    'text-xl',
  ][lyricZoomIdx];

  const isLightTheme = stageThemeMode === 'light';

  const palette = useMemo(() => {
    switch (stageThemeMode) {
      case 'navy':
        return {
          root: 'bg-[#050C1B] text-slate-50 border-sky-900/40',
          bar: 'bg-[#071124]/95 border-sky-400/15',
          panel: 'bg-[#0A162D]/90 border-sky-400/15',
          subPanel: 'bg-[#0E1D38]/90 border-sky-400/15',
          nextPanel: 'bg-[#19150A]/90 border-amber-400/40',
          textPrimary: 'text-white',
          textSecondary: 'text-slate-200',
          textMuted: 'text-slate-400',
          accentLabel: 'text-sky-300',
          nextLabel: 'text-amber-300',
          nextBody: 'text-amber-50',
          activeCard: 'bg-sky-500/20 border-sky-400/75 text-white',
          nextCard: 'bg-amber-500/12 border-amber-400/45 text-amber-50',
          pastCard: 'bg-white/[0.03] border-white/[0.06] text-slate-400 opacity-50',
          idleCard: 'bg-white/[0.04] border-white/[0.08] text-slate-200',
          btnIdle: 'bg-white/[0.07] hover:bg-white/[0.14] text-slate-100 border-white/[0.1]',
        };
      case 'amber':
        return {
          root: 'bg-[#130C05] text-amber-50 border-amber-900/40',
          bar: 'bg-[#180F06]/95 border-amber-400/15',
          panel: 'bg-[#1E1409]/90 border-amber-400/15',
          subPanel: 'bg-[#25180B]/90 border-amber-400/15',
          nextPanel: 'bg-[#291B09]/95 border-amber-400/45',
          textPrimary: 'text-amber-50',
          textSecondary: 'text-amber-100/90',
          textMuted: 'text-amber-200/60',
          accentLabel: 'text-amber-300',
          nextLabel: 'text-orange-300',
          nextBody: 'text-amber-100',
          activeCard: 'bg-amber-500/22 border-amber-300/75 text-amber-50',
          nextCard: 'bg-orange-500/14 border-orange-400/45 text-amber-100',
          pastCard: 'bg-white/[0.03] border-white/[0.06] text-amber-200/50 opacity-50',
          idleCard: 'bg-white/[0.04] border-white/[0.08] text-amber-100/90',
          btnIdle: 'bg-white/[0.07] hover:bg-white/[0.14] text-amber-50 border-white/[0.1]',
        };
      case 'light':
        return {
          root: 'bg-[#F8FAFC] text-slate-950 border-slate-200',
          bar: 'bg-white/95 border-slate-200',
          panel: 'bg-white border-slate-200',
          subPanel: 'bg-slate-50 border-slate-200',
          nextPanel: 'bg-amber-50 border-amber-300',
          textPrimary: 'text-slate-950',
          textSecondary: 'text-slate-800',
          textMuted: 'text-slate-500',
          accentLabel: 'text-indigo-700',
          nextLabel: 'text-amber-800',
          nextBody: 'text-slate-900',
          activeCard: 'bg-indigo-50 border-indigo-500 text-slate-950',
          nextCard: 'bg-amber-50 border-amber-400 text-slate-900',
          pastCard: 'bg-slate-100/70 border-slate-200 text-slate-500 opacity-60',
          idleCard: 'bg-white border-slate-200 text-slate-800',
          btnIdle: 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200',
        };
      case 'oled':
      default:
        return {
          root: 'bg-[#000000] text-white border-white/10',
          bar: 'bg-[#060608]/95 border-white/12',
          panel: 'bg-[#0A0A0E] border-white/12',
          subPanel: 'bg-[#101016] border-white/10',
          nextPanel: 'bg-[#161105] border-amber-400/45',
          textPrimary: 'text-white',
          textSecondary: 'text-slate-200',
          textMuted: 'text-slate-400',
          accentLabel: 'text-cyan-300',
          nextLabel: 'text-amber-300',
          nextBody: 'text-amber-50',
          activeCard: 'bg-cyan-500/18 border-cyan-400/80 text-white',
          nextCard: 'bg-amber-500/12 border-amber-400/45 text-amber-50',
          pastCard: 'bg-white/[0.03] border-white/[0.06] text-slate-400 opacity-50',
          idleCard: 'bg-white/[0.04] border-white/[0.09] text-slate-200',
          btnIdle: 'bg-white/[0.08] hover:bg-white/[0.15] text-white border-white/[0.12]',
        };
    }
  }, [stageThemeMode]);

  const progressPct =
    slides.length > 0 ? Math.round(((liveState.slideIndex + 1) / slides.length) * 100) : 0;

  const urgentOperatorMessage =
    stageState.stageMessage?.trim() ||
    currentSlide?.operatorNotes?.trim() ||
    liveItem?.operatorNotes?.trim() ||
    '';

  const shortClock = clock.slice(0, 5);
  const alignClass = lyricAlign === 'center' ? 'text-center' : 'text-left';

  const handleSelectPlaylistMobile = (itemKey: string, isActive: boolean) => {
    if (isActive) {
      setPreviewItemId(null);
      setMobileTab('teleprompter');
    } else {
      setPreviewItemId(itemKey);
      setMobileTab('full_lyrics');
    }
  };

  return (
    <div
      ref={containerRef}
      onDoubleClick={standalone ? () => void handleToggleFullscreen() : undefined}
      className={`relative ${
        standalone
          ? 'w-screen h-[100dvh] overflow-hidden'
          : 'w-full h-full min-h-[640px] rounded-2xl border overflow-hidden'
      } ${palette.root} flex flex-col select-none`}
    >
      {/* =====================================================================
          MOBILE / ANDROID WORSHIP LEADER VIEW (< lg)
          Engineered for instant readability on Android phones held on stage
         ===================================================================== */}
      <div className="flex lg:hidden flex-col h-full min-h-0">
        {/* Compact Mobile Top Header (h-12 = 48px) */}
        <header className={`relative shrink-0 h-12 px-3 border-b ${palette.bar} flex items-center justify-between gap-2`}>
          <div className="min-w-0 flex-1">
            <h1 className={`font-display text-[14px] font-bold truncate leading-tight ${palette.textPrimary}`}>
              {liveItem?.title || 'Menunggu Tayangan Live'}
            </h1>
            <div className={`flex items-center gap-1.5 text-[11px] font-medium leading-tight mt-0.5 ${palette.textMuted}`}>
              <span className={`font-mono tabular-nums font-semibold ${palette.accentLabel}`}>
                {slides.length > 0 ? `Slide ${liveState.slideIndex + 1}/${slides.length}` : 'Siap'}
              </span>
              {currentSlide?.label && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{currentSlide.label}</span>
                </>
              )}
              {stageState.countdownSeconds > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums font-bold text-amber-400">
                    {formatTimeHMS(stageState.countdownSeconds)}
                  </span>
                </>
              )}
            </div>
          </div>

          <div
            onDoubleClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1.5 shrink-0"
          >
            {stageState.showClock && (
              <span className={`font-mono tabular-nums text-xs font-semibold pr-1 ${palette.textSecondary}`}>
                {shortClock}
              </span>
            )}
            <button
              type="button"
              onClick={() => updateZoom(-1)}
              disabled={lyricZoomIdx === 0}
              aria-label="Perkecil huruf lirik"
              className={`min-h-[38px] min-w-[38px] rounded-lg border flex items-center justify-center transition-colors disabled:opacity-35 ${palette.btnIdle}`}
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => updateZoom(1)}
              disabled={lyricZoomIdx === 4}
              aria-label="Perbesar huruf lirik"
              className={`min-h-[38px] min-w-[38px] rounded-lg border flex items-center justify-center transition-colors disabled:opacity-35 ${palette.btnIdle}`}
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setDisplaySheetOpen(true)}
              aria-label="Pengaturan tampilan panggung"
              className={`min-h-[38px] min-w-[38px] rounded-lg border flex items-center justify-center transition-colors ${palette.btnIdle}`}
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
          </div>

          {/* Ultra-thin live song progress line */}
          {slides.length > 0 && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2.5px] bg-white/10">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 to-violet-400 transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}
        </header>

        {/* Urgent Operator Cue Banner (only shown when Operator sends a message/note) */}
        {stageState.showNotes && urgentOperatorMessage && (
          <div
            className={`shrink-0 px-3.5 py-2 border-b text-xs font-semibold flex items-center gap-2 ${
              isLightTheme
                ? 'bg-violet-100 border-violet-300 text-violet-950'
                : 'bg-violet-600/25 border-violet-400/40 text-violet-100'
            }`}
          >
            <span className="uppercase tracking-wider text-[10px] font-bold shrink-0 text-amber-400">
              Pesan:
            </span>
            <span className="truncate">{urgentOperatorMessage}</span>
          </div>
        )}

        {/* MOBILE MODE 1: TELEPROMPTER FOKUS WL (Current Huge Lyrics + Clear Next Slide Preview) */}
        {mobileTab === 'teleprompter' && (
          <div className="flex-1 min-h-0 flex flex-col">
            {/* Active Projected Lyric — Primary Reading Area (~68% of screen) */}
            <section
              aria-label="Lirik sedang dinyanyikan"
              className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 flex flex-col justify-center"
            >
              <div className={`w-full max-w-2xl mx-auto ${alignClass}`}>
                <div
                  className={`flex items-center gap-2 mb-3 text-xs font-bold uppercase tracking-wider ${
                    lyricAlign === 'center' ? 'justify-center' : 'justify-between'
                  }`}
                >
                  <span className={palette.accentLabel}>
                    {currentSlide?.label ? `Sedang Live · ${currentSlide.label}` : 'Sedang Dinyanyikan'}
                  </span>
                  {slides.length > 0 && lyricAlign === 'left' && (
                    <span className={`font-mono tabular-nums text-xs ${palette.textMuted}`}>
                      {liveState.slideIndex + 1} / {slides.length}
                    </span>
                  )}
                </div>

                {liveState.isBlackScreen ? (
                  <div
                    className={`rounded-2xl border p-5 ${
                      isLightTheme
                        ? 'bg-rose-50 border-rose-300 text-rose-800'
                        : 'bg-rose-950/50 border-rose-500/50 text-rose-200'
                    }`}
                  >
                    <p className="font-display text-2xl font-extrabold tracking-tight">
                      LAYAR HITAM (BLACK SCREEN)
                    </p>
                    {currentSlide && (
                      <p className={`mt-3 text-lg font-semibold opacity-80 whitespace-pre-line ${palette.textSecondary}`}>
                        {currentSlide.text}
                      </p>
                    )}
                  </div>
                ) : liveState.isClearScreen ? (
                  <div
                    className={`rounded-2xl border p-5 ${
                      isLightTheme
                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                        : 'bg-amber-950/40 border-amber-400/50 text-amber-200'
                    }`}
                  >
                    <p className="font-display text-xl font-extrabold tracking-tight">
                      TEKS DIBERSIHKAN (CLEAR)
                    </p>
                    {currentSlide && (
                      <p className={`mt-3 text-lg font-semibold opacity-85 whitespace-pre-line ${palette.textSecondary}`}>
                        {currentSlide.text}
                      </p>
                    )}
                  </div>
                ) : currentSlide ? (
                  <div className="space-y-3">
                    <p
                      className={`font-display ${mobileCurrentTextClass} font-extrabold tracking-[-0.015em] whitespace-pre-line break-words ${palette.textPrimary}`}
                    >
                      {currentSlide.text}
                    </p>
                    {currentSlide.reference && (
                      <p className={`text-sm font-semibold pt-1 ${palette.accentLabel}`}>
                        {currentSlide.reference}
                        {currentSlide.bibleVersion ? ` (${currentSlide.bibleVersion})` : ''}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="py-10 space-y-2">
                    <p className={`font-display text-2xl font-bold ${palette.textMuted}`}>
                      Menunggu Operator GO LIVE
                    </p>
                    <p className={`text-sm ${palette.textMuted}`}>
                      Lirik lagu atau ayat Alkitab akan langsung muncul besar dan jelas di layar ini.
                    </p>
                  </div>
                )}
              </div>
            </section>

            {/* Next Slide / Next Song Cue Dock — Always Visible at Bottom (~32% max height) */}
            {stageState.showNextSlide && (
              <section
                aria-label="Lirik berikutnya"
                className={`shrink-0 max-h-[36%] overflow-y-auto border-t-2 px-4 sm:px-6 py-3 ${palette.nextPanel}`}
              >
                <div className={`w-full max-w-2xl mx-auto ${alignClass}`}>
                  <div
                    className={`flex items-center gap-2 mb-1.5 text-[11px] font-bold uppercase tracking-wider ${
                      lyricAlign === 'center' ? 'justify-center' : 'justify-between'
                    } ${palette.nextLabel}`}
                  >
                    <span>
                      {nextSlide
                        ? `Berikutnya · ${nextSlide.label || `Slide ${liveState.slideIndex + 2}`}`
                        : nextSongInPlaylist
                          ? 'Lagu Berikutnya di Playlist'
                          : 'Akhir Lagu'}
                    </span>
                    {!nextSlide && nextSongInPlaylist && lyricAlign === 'left' && (
                      <span className="font-mono tabular-nums text-[10px] opacity-80">
                        #{activePlaylistIdx + 2}
                      </span>
                    )}
                  </div>

                  <p
                    className={`font-display ${mobileNextTextClass} font-bold whitespace-pre-line break-words ${palette.nextBody}`}
                  >
                    {nextSlide
                      ? nextSlide.text
                      : nextSongInPlaylist
                        ? nextSongInPlaylist.title
                        : 'Selesai — Menunggu lagu / slide berikutnya'}
                  </p>

                  {!nextSlide && nextSongInPlaylist?.slides?.[0]?.text && (
                    <p className={`mt-1.5 text-sm font-medium line-clamp-2 ${palette.textMuted}`}>
                      Awal lirik: &ldquo;{nextSongInPlaylist.slides[0].text.replace(/\n/g, ' / ')}&rdquo;
                    </p>
                  )}
                </div>
              </section>
            )}
          </div>
        )}

        {/* MOBILE MODE 2: AUTO-SCROLLING FULL SONG TELEPROMPTER */}
        {mobileTab === 'full_lyrics' && (
          <div className="flex-1 min-h-0 flex flex-col">
            {isPreviewMode && targetLyricsItem && (
              <div
                className={`shrink-0 px-3.5 py-2.5 border-b flex items-center justify-between gap-2 ${
                  isLightTheme
                    ? 'bg-amber-100 border-amber-300 text-amber-950'
                    : 'bg-amber-500/20 border-amber-400/50 text-amber-100'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider opacity-80">
                    Sedang Mengintip Lagu
                  </p>
                  <p className="text-sm font-bold truncate">{targetLyricsItem.title}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewItemId(null)}
                  className="shrink-0 min-h-[40px] px-3 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Kembali Live
                </button>
              </div>
            )}

            <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3.5 space-y-3">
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
                        ref={isLiveLine ? activeMobileLyricRef : undefined}
                        className={`rounded-2xl border p-4 transition-all ${alignClass} ${
                          isLiveLine
                            ? `${palette.activeCard} shadow-md`
                            : isNextLine
                              ? palette.nextCard
                              : isPastLine
                                ? palette.pastCard
                                : palette.idleCard
                        }`}
                      >
                        <div
                          className={`flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider mb-1.5 ${
                            lyricAlign === 'center' ? 'justify-center' : 'justify-between'
                          }`}
                        >
                          <span className={isNextLine ? palette.nextLabel : palette.accentLabel}>
                            {s.label || `Bagian ${idx + 1}`}
                          </span>
                          {isLiveLine && (
                            <span className={palette.accentLabel}>▶ Sedang Dinyanyikan</span>
                          )}
                          {isNextLine && <span className={palette.nextLabel}>Berikutnya</span>}
                        </div>
                        <p
                          className={`font-display whitespace-pre-line break-words ${
                            isLiveLine
                              ? `${mobileFullActiveClass} font-extrabold`
                              : `${mobileFullOtherClass} font-semibold`
                          }`}
                        >
                          {s.text}
                        </p>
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
                        className={`rounded-2xl border p-4 ${palette.idleCard} ${alignClass}`}
                      >
                        <p className={`text-[11px] font-bold mb-1 ${palette.accentLabel}`}>
                          Baris {idx + 1}
                        </p>
                        <p className={`font-display ${mobileFullOtherClass} font-semibold`}>{line}</p>
                      </div>
                    ))
                )
              ) : (
                <div className="py-12 text-center space-y-2">
                  <p className={`text-base font-semibold ${palette.textMuted}`}>
                    Belum ada lirik yang aktif.
                  </p>
                  <p className={`text-xs ${palette.textMuted}`}>
                    Buka tab Playlist di bawah untuk mengintip lirik lagu sebelum dimulai.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* MOBILE MODE 3: PLAYLIST RUNDOWN (Tap to Peek Lyrics) */}
        {mobileTab === 'playlist' && (
          <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3.5 space-y-2.5">
            <div className="flex items-center justify-between px-1 pb-1">
              <p className={`text-xs font-bold uppercase tracking-wider ${palette.accentLabel}`}>
                Daftar Lagu Ibadah ({playlist.length})
              </p>
              <span className={`text-xs ${palette.textMuted}`}>Ketuk untuk intip lirik</span>
            </div>

            {playlist.length === 0 ? (
              <div className={`rounded-2xl border p-8 text-center text-sm ${palette.panel} ${palette.textMuted}`}>
                Playlist ibadah masih kosong.
              </div>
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
                    onClick={() => handleSelectPlaylistMobile(itemKey, isActive)}
                    className={`w-full min-h-[60px] text-left px-4 py-3 rounded-2xl border flex items-center justify-between gap-3 transition-colors active:scale-[0.99] cursor-pointer ${
                      isActive
                        ? palette.activeCard
                        : isPreviewing
                          ? palette.nextCard
                          : palette.panel
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`font-mono tabular-nums text-xs font-bold shrink-0 ${
                          isActive ? palette.accentLabel : palette.textMuted
                        }`}
                      >
                        {idx + 1 < 10 ? `0${idx + 1}` : idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className={`font-display text-[15px] font-bold truncate ${palette.textPrimary}`}>
                          {item.title}
                        </p>
                        <p className={`text-xs mt-0.5 ${palette.textMuted}`}>
                          {item.slides?.length ?? 0} slide
                          {isActive ? ' · Sedang Tayang' : isNextUp ? ' · Lagu Berikutnya' : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isActive && (
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-cyan-400">
                          LIVE
                        </span>
                      )}
                      {isNextUp && !isActive && (
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-400">
                          NEXT
                        </span>
                      )}
                      <ChevronRight className={`h-4 w-4 ${palette.textMuted}`} />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}

        {/* Ergonomic Bottom Navigation Bar for Android Thumb Reach (h-14 = 56px + safe area) */}
        <nav
          aria-label="Mode tampilan panggung HP"
          className={`shrink-0 border-t ${palette.bar} grid grid-cols-3 h-14 pb-[env(safe-area-inset-bottom)]`}
        >
          {(
            [
              { id: 'teleprompter', label: 'Lirik Live', icon: Radio },
              { id: 'full_lyrics', label: 'Lirik Penuh', icon: FileText },
              { id: 'playlist', label: `Playlist (${playlist.length})`, icon: ListMusic },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = mobileTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setMobileTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  active
                    ? isLightTheme
                      ? 'text-indigo-700 font-bold'
                      : 'text-cyan-300 font-bold'
                    : `${palette.textMuted} font-medium`
                }`}
              >
                {active && (
                  <span
                    className={`pointer-events-none absolute top-0 inset-x-5 h-[2.5px] rounded-b-full ${
                      isLightTheme ? 'bg-indigo-600' : 'bg-cyan-400'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <Icon className="h-[19px] w-[19px]" />
                <span className="text-[11px] leading-none whitespace-nowrap">{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Android Display Preferences Bottom Sheet */}
        {displaySheetOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end"
            onClick={() => setDisplaySheetOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full rounded-t-3xl border-t p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-5 ${
                isLightTheme
                  ? 'bg-white border-slate-200 text-slate-900'
                  : 'bg-[#101018] border-white/15 text-white'
              }`}
            >
              <div className="w-10 h-1 rounded-full bg-slate-500/40 mx-auto -mt-1" />

              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-base font-bold">Pengaturan Layar WL</h2>
                  <p className={`text-xs ${palette.textMuted}`}>
                    Sesuaikan ukuran huruf &amp; warna agar nyaman dibaca di panggung
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDisplaySheetOpen(false)}
                  aria-label="Tutup pengaturan"
                  className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center ${palette.btnIdle}`}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Font Size Control */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>Ukuran Huruf Lirik</span>
                  <span className={`font-mono ${palette.accentLabel}`}>
                    {ZOOM_LABELS[lyricZoomIdx]} ({lyricZoomIdx + 1}/5)
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {ZOOM_LABELS.map((label, idx) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => {
                        setLyricZoomIdx(idx);
                        try {
                          localStorage.setItem('gw_stage_lyric_zoom', String(idx));
                        } catch {
                          // ignore
                        }
                      }}
                      className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                        lyricZoomIdx === idx
                          ? 'bg-cyan-500 text-slate-950 border-cyan-300 font-bold'
                          : palette.btnIdle
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Stage Theme Presets */}
              <div className="space-y-2">
                <p className="text-xs font-semibold">Tema Kontras Layar</p>
                <div className="grid grid-cols-2 gap-2">
                  {(['oled', 'navy', 'amber', 'light'] as StageThemeMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => selectTheme(mode)}
                      className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-between ${
                        stageThemeMode === mode
                          ? 'bg-cyan-500 text-slate-950 border-cyan-300 font-bold'
                          : palette.btnIdle
                      }`}
                    >
                      <span>{THEME_LABELS[mode]}</span>
                      <span
                        className={`h-3.5 w-3.5 rounded-full border ${
                          mode === 'oled'
                            ? 'bg-black border-white/40'
                            : mode === 'navy'
                              ? 'bg-[#081633] border-sky-300/60'
                              : mode === 'amber'
                                ? 'bg-[#291908] border-amber-300/60'
                                : 'bg-white border-slate-400'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              {/* Alignment, Wake Lock & Fullscreen Row */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={toggleAlign}
                  className={`min-h-[46px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 ${palette.btnIdle}`}
                >
                  {lyricAlign === 'center' ? (
                    <>
                      <AlignCenter className="h-4 w-4" /> Rata Tengah
                    </>
                  ) : (
                    <>
                      <AlignLeft className="h-4 w-4" /> Rata Kiri
                    </>
                  )}
                </button>

                {standalone ? (
                  <button
                    type="button"
                    onClick={() => setKeepAwakeEnabled((v) => !v)}
                    className={`min-h-[46px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 ${
                      keepAwakeEnabled
                        ? 'bg-emerald-600 text-white border-emerald-400'
                        : palette.btnIdle
                    }`}
                  >
                    <Sun className="h-4 w-4" />
                    {keepAwakeEnabled
                      ? wakeLockActive
                        ? 'Layar Menyala'
                        : 'Cegah Tidur: ON'
                      : 'Cegah Tidur: OFF'}
                  </button>
                ) : (
                  <div
                    className={`min-h-[46px] px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-2 ${palette.btnIdle}`}
                  >
                    <Clock className="h-4 w-4" />
                    <span className="font-mono tabular-nums">{formatTimeHMS(stageState.serviceTimerSeconds)}</span>
                  </div>
                )}
              </div>

              {standalone && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setDisplaySheetOpen(false);
                      void handleToggleFullscreen();
                    }}
                    className={`min-h-[46px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 ${palette.btnIdle}`}
                  >
                    {isFullscreen ? (
                      <>
                        <Minimize2 className="h-4 w-4" /> Keluar Fullscreen
                      </>
                    ) : (
                      <>
                        <Maximize2 className="h-4 w-4" /> Layar Penuh
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCloseStage()}
                    className="min-h-[46px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center justify-center gap-2"
                  >
                    <X className="h-4 w-4" /> Tutup Stage
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* =====================================================================
          DESKTOP / STAGE MONITOR 3-COLUMN LAYOUT (lg+)
          Preserves and upgrades the wide monitor experience for stage TVs & PC
         ===================================================================== */}
      <div className="hidden lg:flex flex-col justify-between h-full min-h-0 p-4 xl:p-5">
        {/* Top Bar: Title + Integrated Non-Overlapping Toolbar & Timers */}
        <div className={`shrink-0 flex flex-wrap items-center justify-between gap-3 border-b pb-3 ${isLightTheme ? 'border-slate-200' : 'border-white/12'}`}>
          <div className="min-w-0 flex-1">
            <div className={`flex items-center gap-2 text-xs font-semibold ${palette.textMuted}`}>
              <span className={palette.accentLabel}>Stage Display · WL · MC · Pemusik</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {liveItem ? liveItem.type.toUpperCase() : 'SIAP'}
                {slides.length > 0 && currentSlide
                  ? ` · Slide ${liveState.slideIndex + 1}/${slides.length}`
                  : ''}
              </span>
            </div>
            <h1 className={`font-display text-2xl font-bold truncate mt-0.5 ${palette.textPrimary}`}>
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
                className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${palette.btnIdle}`}
                title="Perkecil Teks Lirik"
              >
                A-
              </button>
              <button
                type="button"
                onClick={() => updateZoom(1)}
                className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${palette.btnIdle}`}
                title="Perbesar Teks Lirik"
              >
                A+
              </button>
              <button
                type="button"
                onClick={toggleAlign}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${palette.btnIdle}`}
                title="Ubah Perataan Teks Lirik"
              >
                {lyricAlign === 'center' ? <AlignCenter className="h-3.5 w-3.5" /> : <AlignLeft className="h-3.5 w-3.5" />}
                <span>{lyricAlign === 'center' ? 'Tengah' : 'Kiri'}</span>
              </button>
              <button
                type="button"
                onClick={cycleTheme}
                className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${palette.btnIdle}`}
                title="Ganti Tema Warna Panggung"
              >
                Tema: {THEME_LABELS[stageThemeMode]}
              </button>
              <button
                type="button"
                onClick={() => setShowPlaylistSidebar(!showPlaylistSidebar)}
                className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  showPlaylistSidebar
                    ? 'bg-violet-600 text-white border-violet-400/50'
                    : palette.btnIdle
                }`}
              >
                Playlist
              </button>
              <button
                type="button"
                onClick={() => setShowFullLyricsSidebar(!showFullLyricsSidebar)}
                className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  showFullLyricsSidebar
                    ? 'bg-cyan-600 text-white border-cyan-400/50'
                    : palette.btnIdle
                }`}
              >
                Lirik Lengkap
              </button>
              {standalone && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleToggleFullscreen()}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${palette.btnIdle}`}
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
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-500 px-2.5 py-1 text-xs font-semibold text-white transition-colors cursor-pointer"
                    title="Tutup Stage Display"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center gap-5">
              {stageState.countdownSeconds > 0 && (
                <div className="text-right">
                  <p className="text-[10px] text-amber-400 uppercase tracking-wide font-semibold">
                    {stageState.countdownLabel}
                  </p>
                  <p className="font-mono text-2xl font-bold text-amber-400 tabular-nums leading-tight">
                    {formatTimeHMS(stageState.countdownSeconds)}
                  </p>
                </div>
              )}
              <div className="text-right">
                <p className={`text-[10px] uppercase tracking-wide font-semibold ${palette.accentLabel}`}>
                  Durasi Ibadah
                </p>
                <p className={`font-mono text-2xl font-semibold tabular-nums leading-tight ${palette.accentLabel}`}>
                  {formatTimeHMS(stageState.serviceTimerSeconds)}
                </p>
              </div>
              {stageState.showClock && (
                <div className="text-right">
                  <p className={`text-[10px] uppercase tracking-wide font-semibold ${palette.textMuted}`}>
                    Waktu Lokal
                  </p>
                  <p className={`font-mono text-2xl font-semibold tabular-nums leading-tight ${palette.textPrimary}`}>
                    {clock}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Main 3-Column Layout */}
        <div className="flex-1 min-h-0 grid grid-cols-12 gap-3.5 py-3 overflow-hidden">
          {/* Left Sidebar: Playlist Rundown (Clickable to Peek Lyrics) */}
          {showPlaylistSidebar && (
            <div className={`col-span-3 rounded-2xl border p-3 flex flex-col min-h-0 overflow-hidden ${palette.panel}`}>
              <div className={`shrink-0 flex items-center gap-1.5 pb-2 mb-2 border-b text-xs font-semibold ${isLightTheme ? 'border-slate-200' : 'border-white/10'} ${palette.accentLabel}`}>
                <ListMusic className="h-4 w-4" />
                <span>Daftar Playlist ({playlist.length})</span>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-1">
                {playlist.length === 0 ? (
                  <p className={`text-xs text-center py-6 ${palette.textMuted}`}>Playlist kosong.</p>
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
                        className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between gap-2 transition-all cursor-pointer border ${
                          isActive
                            ? `${palette.activeCard} font-bold`
                            : isPreviewing
                              ? palette.nextCard
                              : `${palette.idleCard} hover:border-cyan-400/35`
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`font-mono tabular-nums text-[11px] shrink-0 ${palette.textMuted}`}>
                            {idx + 1 < 10 ? `0${idx + 1}` : idx + 1}
                          </span>
                          <span className="truncate">{item.title}</span>
                        </div>
                        {isActive ? (
                          <span className={`shrink-0 text-[10px] font-extrabold uppercase ${palette.accentLabel}`}>
                            LIVE
                          </span>
                        ) : isNextUp ? (
                          <span className={`shrink-0 text-[10px] font-extrabold uppercase ${palette.nextLabel}`}>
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
                ? 'col-span-5'
                : showPlaylistSidebar || showFullLyricsSidebar
                  ? 'col-span-8'
                  : 'col-span-12'
            } rounded-2xl border p-5 overflow-hidden ${palette.panel}`}
          >
            <div className={`flex-1 min-h-0 flex flex-col justify-center py-2 overflow-y-auto ${alignClass}`}>
              <div
                className={`flex items-center gap-2 mb-3 ${
                  lyricAlign === 'center' ? 'justify-center' : 'justify-between'
                }`}
              >
                <p className={`text-xs font-bold uppercase tracking-wider ${palette.accentLabel}`}>
                  {currentSlide?.label ? `Lirik Live · ${currentSlide.label}` : 'Lirik Live Saat Ini'}
                </p>
                {slides.length > 0 && lyricAlign === 'left' && (
                  <span className={`font-mono tabular-nums text-xs font-semibold ${palette.textMuted}`}>
                    Slide {liveState.slideIndex + 1} / {slides.length}
                  </span>
                )}
              </div>

              {liveState.isBlackScreen ? (
                <p className="font-display text-3xl font-extrabold text-rose-400">
                  LAYAR PROYEKTOR HITAM (BLACK SCREEN)
                </p>
              ) : liveState.isClearScreen ? (
                <p className="font-display text-3xl font-extrabold text-amber-400">
                  TEKS PROYEKTOR DIBERSIHKAN (CLEAR SCREEN)
                </p>
              ) : currentSlide ? (
                <div className="space-y-3">
                  <p
                    className={`font-display ${desktopLiveTextSizeClass} font-extrabold whitespace-pre-line tracking-[-0.015em] ${palette.textPrimary}`}
                  >
                    {currentSlide.text}
                  </p>
                  {currentSlide.reference && (
                    <p className={`text-base font-semibold pt-1 ${palette.accentLabel}`}>
                      {currentSlide.reference}{' '}
                      {currentSlide.bibleVersion ? `(${currentSlide.bibleVersion})` : ''}
                    </p>
                  )}
                </div>
              ) : (
                <p className={`text-2xl font-semibold ${palette.textMuted}`}>
                  Operator belum menekan GO LIVE.
                </p>
              )}

              {slides.length > 1 && (
                <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden mt-5">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-400 to-violet-500 transition-all duration-200"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              )}
            </div>

            <div className={`shrink-0 grid grid-cols-1 xl:grid-cols-2 gap-4 border-t pt-3.5 mt-3 ${isLightTheme ? 'border-slate-200' : 'border-white/10'}`}>
              {stageState.showNextSlide && (
                <div className={`rounded-xl border p-3.5 ${palette.nextPanel}`}>
                  <p className={`text-[11px] font-bold uppercase tracking-wider mb-1 ${palette.nextLabel}`}>
                    {nextSlide
                      ? `Slide Berikutnya · ${liveState.slideIndex + 2}`
                      : nextSongInPlaylist
                        ? 'Lagu Berikutnya di Rundown'
                        : 'Slide Berikutnya'}
                  </p>
                  <p className={`font-display ${desktopNextTextSizeClass} font-bold whitespace-pre-line line-clamp-3 ${palette.nextBody}`}>
                    {nextSlide
                      ? nextSlide.text
                      : nextSongInPlaylist
                        ? nextSongInPlaylist.title
                        : 'Akhir lagu / bagian ini'}
                  </p>
                  {!nextSlide && nextSongInPlaylist?.slides?.[0]?.text && (
                    <p className={`text-xs mt-1.5 line-clamp-1 ${palette.textMuted}`}>
                      Awal lirik: &ldquo;{nextSongInPlaylist.slides[0].text.replace(/\n/g, ' / ')}&rdquo;
                    </p>
                  )}
                </div>
              )}

              {stageState.showNotes && (
                <div className={`rounded-xl border p-3.5 ${palette.subPanel}`}>
                  <p className={`text-[11px] font-bold uppercase tracking-wider mb-1 ${palette.accentLabel}`}>
                    Catatan Panggung / Operator
                  </p>
                  <p className={`text-sm whitespace-pre-line line-clamp-3 ${palette.textSecondary}`}>
                    {urgentOperatorMessage || 'Tidak ada catatan khusus.'}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Right Sidebar: Synced Auto-Scroll Full Lyrics & MC Preview */}
          {showFullLyricsSidebar && (
            <div className={`col-span-4 rounded-2xl border p-3 flex flex-col min-h-0 overflow-hidden ${palette.panel}`}>
              <div className={`shrink-0 flex items-center justify-between gap-2 pb-2 mb-2 border-b text-xs font-semibold ${isLightTheme ? 'border-slate-200' : 'border-white/10'} ${palette.accentLabel}`}>
                <div className="flex items-center gap-1.5">
                  <FileText className="h-4 w-4" />
                  <span>Lirik Lengkap &amp; Pemandu WL</span>
                </div>
                {targetLyricsItem?.title && (
                  <span className={`text-[11px] truncate max-w-[45%] ${palette.textMuted}`}>
                    {targetLyricsItem.title}
                  </span>
                )}
              </div>

              {isPreviewMode && targetLyricsItem && (
                <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-2 mb-2 rounded-xl bg-amber-500/18 border border-amber-400/50 text-amber-200 text-xs font-semibold">
                  <span className="truncate">INTIP: {targetLyricsItem.title}</span>
                  <button
                    type="button"
                    onClick={() => setPreviewItemId(null)}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" /> Kembali Live
                  </button>
                </div>
              )}

              <div className={`flex-1 min-h-0 overflow-y-auto space-y-2 pr-1 ${desktopFullLyricSizeClass} leading-relaxed font-sans`}>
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
                          ref={isLiveLine ? activeDesktopLyricRef : undefined}
                          className={`p-3 rounded-xl border transition-all ${alignClass} ${
                            isLiveLine
                              ? `${palette.activeCard} font-bold shadow-sm`
                              : isNextLine
                                ? palette.nextCard
                                : isPastLine
                                  ? palette.pastCard
                                  : palette.idleCard
                          }`}
                        >
                          <div
                            className={`flex items-center gap-2 text-[11px] font-bold mb-1 ${
                              lyricAlign === 'center' ? 'justify-center' : 'justify-between'
                            }`}
                          >
                            <span className={isNextLine ? palette.nextLabel : palette.accentLabel}>
                              {s.label || `Bagian ${idx + 1}`}
                            </span>
                            <span className={isNextLine ? palette.nextLabel : palette.accentLabel}>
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
                          className={`p-3 rounded-xl border ${palette.idleCard}`}
                        >
                          <p className={`text-[11px] font-bold mb-0.5 ${palette.accentLabel}`}>
                            Baris {idx + 1}
                          </p>
                          <p>{line}</p>
                        </div>
                      ))
                  )
                ) : (
                  <p className={`text-center py-6 text-xs ${palette.textMuted}`}>
                    Pilih judul lagu di Playlist untuk melihat lirik lengkap.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Info Banner */}
        <div className={`shrink-0 border-t pt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] ${isLightTheme ? 'border-slate-200' : 'border-white/10'} ${palette.textMuted}`}>
          <span>
            Tips WL / MC: Klik judul lagu di Playlist sebelah kiri untuk mengintip lirik lengkap sebelum lagu dimulai.
          </span>
          <span className="font-mono">GENDEV WORSHIPME STAGE</span>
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
