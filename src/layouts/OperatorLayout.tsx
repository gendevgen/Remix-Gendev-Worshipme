import React, { useEffect, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Film,
  Heart,
  HelpCircle,
  Home,
  Lock,
  MessageSquare,
  MonitorOff,
  Pause,
  Play,
  RefreshCw,
  Save,
  Send,
  Settings,
  Sparkles,
  Square,
  Tv2,
  Unlock,
} from 'lucide-react';
import { useToastMessage, useWorshipStore } from '@/src/stores/useWorshipStore';
import { isTauriDesktop } from '@/src/services/platform';
import {
  isOutputWindowOpen,
  subscribeOutputWindowStatus,
  toggleOutputWindow,
} from '@/src/services/outputWindowManager';
import type { AppPage } from '@/src/types';

const StudioToast = React.memo(function StudioToast() {
  const toastMessage = useToastMessage();
  if (!toastMessage) return null;
  return (
    <div className="fixed bottom-16 right-4 z-50 rounded-xl border border-violet-400/35 bg-[#171036]/96 px-4 py-2.5 text-xs font-medium text-white shadow-[0_10px_30px_rgba(8,4,28,0.85)]">
      {toastMessage}
    </div>
  );
});

const PRIMARY_NAV: Array<{
  id: AppPage;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'easyworship', label: 'Beranda', icon: Home },
  { id: 'media-library', label: 'Media', icon: Film },
  { id: 'worship-planner', label: 'Playlist', icon: CalendarDays },
  { id: 'ai-studio', label: 'Chatbot AI', icon: MessageSquare },
  { id: 'settings', label: 'Pengaturan', icon: Settings },
];

export function OperatorLayout({ children }: { children: React.ReactNode }) {
  const {
    activePage,
    setActivePage,
    previewState,
    liveState,
    updateLive,
    takePreviewToLive,
    nextLiveSlide,
    prevLiveSlide,
    nextPreviewSlide,
    prevPreviewSlide,
    fadeOutLiveAudio,
    settings,
    notify,
    autoSaveEnabled,
    setAutoSaveEnabled,
    saveAllState,
    refreshAllState,
    lastSavedAt,
    wsConnected,
  } = useWorshipStore();

  const isFullConsole = activePage === 'easyworship';
  const desktopMode = isTauriDesktop();
  const [projectorOpen, setProjectorOpen] = useState(false);
  const [savingAll, setSavingAll] = useState(false);
  const [refreshingAll, setRefreshingAll] = useState(false);

  useEffect(() => {
    const unsub = subscribeOutputWindowStatus((snap) => {
      setProjectorOpen(snap.projectorOpen);
    });
    if (!desktopMode) {
      return unsub;
    }
    let active = true;
    const pollStatus = async () => {
      const open = await isOutputWindowOpen('projector');
      if (active) setProjectorOpen(open);
    };
    void pollStatus();
    const timer = window.setInterval(() => void pollStatus(), 1500);
    return () => {
      active = false;
      window.clearInterval(timer);
      unsub();
    };
  }, [desktopMode]);

  const handleToggleProjector = async () => {
    const res = await toggleOutputWindow('projector', {
      monitorId: settings.display.projectorMonitorId || 'display-2',
      fullscreen: settings.display.fullscreenOnLaunch,
      outputPosition: settings.display.outputPosition,
    });
    setProjectorOpen(res.isOpen);
    notify(res.message);
  };

  const handleSaveAll = async () => {
    setSavingAll(true);
    try {
      await saveAllState();
    } finally {
      setSavingAll(false);
    }
  };

  const handleRefreshAll = async () => {
    setRefreshingAll(true);
    try {
      await refreshAllState();
    } finally {
      setRefreshingAll(false);
    }
  };

  const hasSyncedLiveItem = Boolean(
    previewState.item && liveState.item && previewState.item.id === liveState.item.id
  );
  const activeSlideCount =
    (hasSyncedLiveItem ? liveState.item?.slides?.length : previewState.item?.slides?.length) ??
    liveState.item?.slides?.length ??
    0;
  const activeSlideIndex = hasSyncedLiveItem
    ? liveState.slideIndex
    : previewState.item
    ? previewState.slideIndex
    : liveState.slideIndex;
  const activeItemTitle =
    liveState.activeMediaTitle ||
    liveState.item?.title ||
    previewState.item?.title ||
    'Siap Tayang';

  return (
    <div className="relative h-screen w-full overflow-hidden flex flex-col gw-cosmic-bg text-slate-100">
      {/* Subtle Top Atmospheric Worship Sky Layer */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-[310px] overflow-hidden z-0">
        <img
          src="/src/assets/images/bg_worship_light_rays_1795844114752.jpg"
          alt=""
          decoding="async"
          className="w-full h-full object-cover object-center opacity-35 saturate-150 scale-105"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(16,8,44,0.42) 0%, rgba(15,8,40,0.72) 55%, #090617 100%)',
          }}
        />
      </div>

      {/* TOP STUDIO HEADER */}
      <header className="relative z-30 h-14 shrink-0 px-3 sm:px-5 border-b border-violet-400/20 bg-[#100A26]/94 flex items-center justify-between gap-3">
        {/* Zone 1: Brand Emblem + Subtitle */}
        <button
          type="button"
          onClick={() => setActivePage('easyworship')}
          className="flex items-center gap-2.5 text-left shrink-0 group cursor-pointer"
        >
          <span className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-700 border border-violet-300/45 shadow-[0_0_18px_rgba(139,92,246,0.55)] flex items-center justify-center group-hover:scale-105 transition-transform">
            <svg viewBox="0 0 24 24" className="h-5 w-5 text-white drop-shadow" fill="currentColor" aria-hidden="true">
              <path d="M10.5 2h3v6.5H20v3h-6.5V22h-3V11.5H4v-3h6.5V2z" />
            </svg>
          </span>
          <div className="leading-tight">
            <div className="font-display text-sm sm:text-[15px] font-bold tracking-tight text-white">
              Gendev Worship
            </div>
            <div className="text-[10px] font-medium tracking-wider text-violet-200/70">
              Worship • Praise • Glory
            </div>
          </div>
        </button>

        {/* Zone 2: Compact Symbol Navigation */}
        <nav className="flex items-center gap-1 overflow-x-auto no-scrollbar py-1 px-1" aria-label="Navigasi Utama">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                title={item.label}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex items-center justify-center h-9 w-9 rounded-xl shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'gw-pill-active text-white'
                    : 'text-violet-100/75 hover:text-white hover:bg-violet-500/15 border border-transparent hover:border-violet-400/25'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Ready Status, Save/Refresh, Live Output Projector, Help */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            className="hidden xl:inline-flex items-center gap-2 h-8 px-3 rounded-xl border border-emerald-400/25 bg-emerald-500/10 text-[11px] font-medium text-emerald-200 whitespace-nowrap"
            title={wsConnected ? 'Sinkronisasi WebSocket Real-Time Aktif' : 'Mode Offline Lokal Aktif'}
          >
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)] animate-pulse" />
            <span>{wsConnected ? 'Siap Digunakan' : 'Mode Lokal'}</span>
          </div>

          <div className="hidden sm:inline-flex items-center rounded-xl border border-violet-400/25 bg-[#19113A]/75 p-0.5 gap-0.5 shrink-0">
            <button
              type="button"
              disabled={savingAll}
              onClick={() => void handleSaveAll()}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-medium text-violet-100 hover:bg-violet-600 hover:text-white whitespace-nowrap transition-colors"
              title={
                lastSavedAt
                  ? `Simpan semua pengaturan, tema & jadwal (terakhir disimpan ${new Date(lastSavedAt).toLocaleTimeString('id-ID')})`
                  : 'Simpan semua pengaturan, tema, gaya teks & jadwal'
              }
            >
              <Save className="h-3 w-3 shrink-0" />
              <span>{savingAll ? 'Menyimpan...' : 'Simpan'}</span>
            </button>
            <button
              type="button"
              aria-pressed={autoSaveEnabled}
              onClick={() => void setAutoSaveEnabled(!autoSaveEnabled)}
              className={`inline-flex items-center gap-1 h-7 px-2 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors ${
                autoSaveEnabled
                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                  : 'text-violet-300/70 hover:bg-white/[0.06]'
              }`}
              title="Aktifkan / nonaktifkan simpan otomatis"
            >
              {autoSaveEnabled && <Check className="h-3 w-3 shrink-0" />}
              <span className="hidden lg:inline">Auto Save</span>
            </button>
            <button
              type="button"
              disabled={refreshingAll}
              onClick={() => void handleRefreshAll()}
              className="inline-flex items-center justify-center h-7 w-7 rounded-lg text-violet-200 hover:bg-violet-500/20 transition-colors"
              title="Muat ulang seluruh data"
              aria-label="Refresh data"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshingAll ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleToggleProjector()}
            aria-pressed={projectorOpen}
            className={`inline-flex items-center gap-2 h-9 px-3 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all border cursor-pointer ${
              projectorOpen
                ? 'bg-emerald-600/90 hover:bg-emerald-500 border-emerald-300/50 text-white shadow-[0_0_16px_rgba(16,185,129,0.45)]'
                : 'bg-[#1D1442]/85 hover:bg-[#271C59] border-violet-400/30 text-violet-100'
            }`}
            title="Klik untuk Toggle ON / OFF Live Output langsung ke Proyektor HDMI"
          >
            <Tv2 className="h-3.5 w-3.5 text-violet-200" />
            <span className="hidden md:inline">Live Output (Proyektor)</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold tracking-wider ${
                projectorOpen
                  ? 'bg-white/25 text-white'
                  : 'bg-violet-500/25 text-violet-200'
              }`}
            >
              {projectorOpen ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActivePage('help')}
            className={`inline-flex items-center justify-center h-9 w-9 rounded-xl border transition-colors shrink-0 ${
              activePage === 'help'
                ? 'gw-pill-active'
                : 'border-violet-400/20 bg-[#19113A]/65 text-violet-200 hover:bg-violet-500/20 hover:text-white'
            }`}
            title="Panduan & Pintasan Keyboard"
            aria-label="Panduan & Pintasan Keyboard"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* MAIN CONTENT VIEWPORT */}
      <main
        className={`relative z-10 flex-1 min-h-0 w-full mx-auto overflow-y-auto ${
          isFullConsole ? 'px-3 py-2 max-w-[1680px] flex flex-col' : 'p-4 md:p-6 max-w-[1440px]'
        }`}
      >
        {children}
      </main>

      {/* COMPACT SLEEK LIVE PLAYBACK & TRANSPORT CONTROL BAR (Replaces Red-Boxed Bar) */}
      <footer className="relative z-30 h-12 shrink-0 px-3 sm:px-5 border-t border-violet-400/20 bg-[#0F0924]/95 flex items-center justify-between gap-2.5 overflow-x-auto no-scrollbar">
        {/* Left: Compact Live Slide / Media Transport */}
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <div className="hidden md:flex items-center gap-2 max-w-[220px] pr-2 border-r border-violet-400/20">
            <span
              className={`h-2 w-2 rounded-full shrink-0 ${
                liveState.item || liveState.activeMediaUrl
                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
                  : 'bg-violet-400/60'
              }`}
            />
            <span className="text-xs font-medium text-violet-100 truncate">{activeItemTitle}</span>
            {activeSlideCount > 0 && !liveState.activeMediaUrl && (
              <span className="text-[11px] font-mono text-violet-300/80 tabular-nums shrink-0">
                {activeSlideIndex + 1}/{activeSlideCount}
              </span>
            )}
          </div>

          <div className="inline-flex items-center gap-1 rounded-xl border border-violet-400/25 bg-[#19113A]/75 p-0.5">
            <button
              type="button"
              onClick={() => {
                if (hasSyncedLiveItem || liveState.item) void prevLiveSlide();
                else prevPreviewSlide();
              }}
              className="h-7 px-2 rounded-lg text-[11px] font-medium text-violet-100 hover:bg-violet-500/25 inline-flex items-center gap-1 transition-colors"
              title="Slide Sebelumnya (←)"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Prev</span>
            </button>
            <button
              type="button"
              onClick={() => void takePreviewToLive()}
              className="h-7 px-2.5 rounded-lg text-[11px] font-semibold gw-btn-live inline-flex items-center gap-1 transition-all"
              title="Tayangkan Preview ke Live Output (F5)"
            >
              <Send className="h-3 w-3" />
              <span>Go Live</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (hasSyncedLiveItem || liveState.item) void nextLiveSlide();
                else nextPreviewSlide();
              }}
              className="h-7 px-2 rounded-lg text-[11px] font-medium text-violet-100 hover:bg-violet-500/25 inline-flex items-center gap-1 transition-colors"
              title="Slide Berikutnya (→ / Spasi)"
            >
              <span className="hidden sm:inline">Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {liveState.activeMediaUrl && (
            <div className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-2 h-8 shrink-0">
              <button
                type="button"
                onClick={() => void updateLive({ mediaIsPlaying: !liveState.mediaIsPlaying })}
                className="text-emerald-300 hover:text-white p-1"
                title={liveState.mediaIsPlaying ? 'Jeda Media Live' : 'Putar Media Live'}
              >
                {liveState.mediaIsPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => fadeOutLiveAudio()}
                className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/20 text-amber-200 hover:bg-amber-500/35 transition-colors"
                title="Fade Out Audio Proyektor"
              >
                Fade
              </button>
              <button
                type="button"
                onClick={() =>
                  void updateLive({
                    activeMediaUrl: null,
                    activeMediaType: null,
                    activeMediaTitle: null,
                    youtubeVideoId: null,
                    mediaIsPlaying: false,
                    isClearScreen: false,
                  })
                }
                className="text-violet-300 hover:text-rose-400 p-1"
                title="Hentikan Media & Kembali ke Slide"
              >
                <Square className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>

        {/* Center: Compact Live Screen Output Toggles */}
        <div className="inline-flex items-center gap-1 rounded-xl border border-violet-400/20 bg-[#171036]/75 p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => void updateLive({ isLogoScreen: !liveState.isLogoScreen, isBlackScreen: false })}
            className={`h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition-all ${
              liveState.isLogoScreen
                ? 'bg-violet-600 text-white shadow-[0_0_12px_rgba(139,92,246,0.5)]'
                : 'text-violet-200/80 hover:text-white hover:bg-violet-500/20'
            }`}
            title="Layar Logo Gereja (G)"
          >
            <Sparkles className="h-3 w-3" />
            <span>Logo (G)</span>
          </button>
          <button
            type="button"
            onClick={() => void updateLive({ isBlackScreen: !liveState.isBlackScreen })}
            className={`h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition-all ${
              liveState.isBlackScreen
                ? 'bg-rose-600 text-white shadow-[0_0_12px_rgba(244,63,94,0.45)]'
                : 'text-violet-200/80 hover:text-white hover:bg-violet-500/20'
            }`}
            title="Layar Hitam Total (B)"
          >
            <MonitorOff className="h-3 w-3" />
            <span>Black (B)</span>
          </button>
          <button
            type="button"
            onClick={() => void updateLive({ isClearScreen: !liveState.isClearScreen })}
            className={`h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition-all ${
              liveState.isClearScreen
                ? 'bg-amber-500 text-white shadow-[0_0_12px_rgba(245,158,11,0.45)]'
                : 'text-violet-200/80 hover:text-white hover:bg-violet-500/20'
            }`}
            title="Bersihkan Teks (C)"
          >
            <EyeOff className="h-3 w-3" />
            <span>Clear (C)</span>
          </button>
          <button
            type="button"
            onClick={() => void updateLive({ isLiveLocked: !liveState.isLiveLocked })}
            className={`h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition-all ${
              liveState.isLiveLocked
                ? 'bg-rose-600 text-white shadow-[0_0_12px_rgba(244,63,94,0.45)]'
                : 'text-violet-200/80 hover:text-white hover:bg-violet-500/20'
            }`}
            title="Kunci Output Live (L)"
          >
            {liveState.isLiveLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
            <span>{liveState.isLiveLocked ? 'Locked' : 'Lock (L)'}</span>
          </button>
        </div>

        {/* Right: Brand Signature matching Reference */}
        <div className="hidden lg:flex items-center gap-2.5 shrink-0 pl-2">
          <span className="h-7 w-7 rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-600 flex items-center justify-center shadow-[0_0_14px_rgba(167,139,250,0.55)]">
            <Heart className="h-3.5 w-3.5 text-white fill-white/80" />
          </span>
          <div className="leading-tight">
            <div className="text-[11px] font-semibold text-white">Gendev Worship v1.0</div>
            <div className="text-[10px] text-violet-200/70">Untuk Kemuliaan Tuhan</div>
          </div>
        </div>
      </footer>

      {/* Non-intrusive Isolated Studio Toast */}
      <StudioToast />
    </div>
  );
}
