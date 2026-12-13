import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  ExternalLink,
  EyeOff,
  Film,
  Heart,
  HelpCircle,
  Home,
  Lock,
  MessageSquare,
  Monitor,
  MonitorOff,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Square,
  Tv2,
  Unlock,
  Youtube,
} from 'lucide-react';
import { useToastMessage, useWorshipStore } from '@/src/stores/useWorshipStore';
import { isTauriDesktop } from '@/src/services/platform';
import {
  isOutputWindowOpen,
  openOutputWindow,
  subscribeOutputWindowStatus,
  toggleOutputWindow,
} from '@/src/services/outputWindowManager';
import {
  dispatchConsoleHeaderAction,
  subscribeConsoleToolbarFlags,
  type ConsoleHeaderAction,
  type ConsoleToolbarFlags,
} from '@/src/utils/consoleCommandBridge';
import type { AppPage } from '@/src/types';

const StudioToast = React.memo(function StudioToast() {
  const toastMessage = useToastMessage();
  if (!toastMessage) return null;
  return (
    <div className="fixed bottom-16 right-4 z-[300] rounded-xl border border-violet-400/35 bg-[#171036]/96 px-4 py-2.5 text-xs font-medium text-white shadow-[0_10px_30px_rgba(8,4,28,0.85)]">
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
    safeLiveMode,
    safeLiveGuardActive,
    safeLiveOverrideSecondsLeft,
    hasPendingSafeLiveChanges,
    pendingSafeLiveSummary,
    canUndoLive,
    liveUndoCount,
    setSafeLiveMode,
    activateSafeLiveOverride,
    cancelSafeLiveOverride,
    pushPreviewStyleToLive,
    undoLive,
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
  const [consoleFlags, setConsoleFlags] = useState<ConsoleToolbarFlags>({
    ytOpen: false,
    ytHasResults: false,
    alertBarOpen: false,
    typoOpen: false,
  });

  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    return subscribeConsoleToolbarFlags(setConsoleFlags);
  }, []);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [activePage]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditable) return;
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        void undoLive();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undoLive]);

  const triggerConsoleAction = (action: ConsoleHeaderAction) => {
    if (activePage !== 'easyworship') {
      setActivePage('easyworship');
    }
    dispatchConsoleHeaderAction(action);
  };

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
      <header className="relative z-30 shrink-0 border-b border-white/[0.08] bg-[#0B081A]/95 backdrop-blur-xl">
        {/* Tier 1: Primary Navigation Bar (Brand — Studio Tabs — Live Output & Help) */}
        <div className="h-[50px] px-3 sm:px-4 flex items-center justify-between gap-4 border-b border-white/[0.06]">
          {/* Left: Brand Identity */}
          <button
            type="button"
            onClick={() => setActivePage('easyworship')}
            className="flex items-center gap-2.5 text-left shrink-0 group cursor-pointer rounded-lg py-1 pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70"
          >
            <span className="h-7 w-7 rounded-lg bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-600 ring-1 ring-white/20 shadow-[0_2px_12px_rgba(124,58,237,0.38)] flex items-center justify-center transition-transform duration-150 group-hover:scale-[1.04]">
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-white" fill="currentColor" aria-hidden="true">
                <path d="M10.5 2h3v6.5H20v3h-6.5V22h-3V11.5H4v-3h6.5V2z" />
              </svg>
            </span>
            <span className="hidden lg:inline font-display text-[13.5px] font-bold tracking-[-0.015em] text-white whitespace-nowrap">
              Gendev Worship
            </span>
          </button>

          {/* Center: Modern Primary Navigation Tabs */}
          <nav
            aria-label="Navigasi Utama"
            className="flex items-center gap-0.5 p-1 rounded-xl bg-white/[0.03] border border-white/[0.07] overflow-x-auto no-scrollbar max-w-full"
          >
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
                  className={`group relative inline-flex items-center gap-2 h-8 px-3 sm:px-3.5 rounded-lg text-[12.5px] tracking-[-0.005em] whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 ${
                    active
                      ? 'bg-[#1D163A] text-white font-semibold border border-violet-400/30 shadow-[0_1px_3px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.09)]'
                      : 'text-slate-400 font-medium border border-transparent hover:text-slate-100 hover:bg-white/[0.05]'
                  }`}
                >
                  <Icon
                    className={`h-[15px] w-[15px] shrink-0 transition-colors duration-150 ${
                      active ? 'text-violet-300' : 'text-slate-400 group-hover:text-slate-200'
                    }`}
                  />
                  <span>{item.label}</span>
                  {active && (
                    <span
                      className="pointer-events-none absolute inset-x-3 -bottom-[1px] h-[2px] rounded-full bg-gradient-to-r from-violet-400/75 via-violet-300 to-indigo-400/75"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Real-Time Sync Status, Projector Output CTA & Help */}
          <div className="flex items-center gap-2 shrink-0">
            <span
              role="status"
              aria-label={wsConnected ? 'Siap Digunakan (Real-Time Aktif)' : 'Mode Offline Lokal Aktif'}
              title={wsConnected ? 'Siap Digunakan — Sinkronisasi WebSocket Real-Time Aktif' : 'Mode Offline Lokal Aktif'}
              className="hidden xl:inline-flex items-center gap-1.5 px-2 text-[11px] font-medium text-slate-400 whitespace-nowrap shrink-0 select-none"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                  wsConnected ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.75)]' : 'bg-slate-500'
                }`}
                aria-hidden="true"
              />
              <span>{wsConnected ? 'Sync Aktif' : 'Mode Lokal'}</span>
            </span>

            <button
              type="button"
              onClick={() => void handleToggleProjector()}
              aria-pressed={projectorOpen}
              aria-label={projectorOpen ? 'Live Output Proyektor: ON' : 'Live Output Proyektor: OFF'}
              title={
                projectorOpen
                  ? 'Live Output (Proyektor): ON — Klik untuk matikan'
                  : 'Live Output (Proyektor): OFF — Klik untuk nyalakan ke Proyektor HDMI'
              }
              className={`inline-flex items-center gap-2 h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 ${
                projectorOpen
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-400/45 shadow-[0_0_16px_rgba(16,185,129,0.28)]'
                  : 'bg-white/[0.06] hover:bg-white/[0.11] text-slate-100 border border-white/[0.12]'
              }`}
            >
              <Tv2 className={`h-3.5 w-3.5 shrink-0 ${projectorOpen ? 'text-white' : 'text-slate-300'}`} />
              <span>Proyektor</span>
              <span
                className={`font-mono text-[10px] tracking-wider uppercase ${
                  projectorOpen ? 'text-emerald-100' : 'text-slate-400'
                }`}
              >
                {projectorOpen ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActivePage('help')}
              aria-current={activePage === 'help' ? 'page' : undefined}
              title="Panduan & Pintasan Keyboard"
              aria-label="Panduan & Pintasan Keyboard"
              className={`inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 ${
                activePage === 'help'
                  ? 'bg-[#1D163A] text-white border border-violet-400/35'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.05] border border-transparent'
              }`}
            >
              <HelpCircle className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden xl:inline">Bantuan</span>
            </button>
          </div>
        </div>

        {/* Tier 2: Slim Contextual Studio Command Strip */}
        <div className="h-[38px] px-3 sm:px-4 bg-[#080514]/85 flex items-center justify-between gap-3 overflow-x-auto no-scrollbar">
          {/* Left & Center: Live Screen Overrides + Studio Tools */}
          <div className="flex items-center gap-1 shrink-0">
            {/* Group 1: Broadcast Screen Overrides */}
            <button
              type="button"
              onClick={() => void updateLive({ isLogoScreen: !liveState.isLogoScreen, isBlackScreen: false })}
              title="Layar Logo Gereja (Pintasan: G)"
              aria-label="Layar Logo Gereja (G)"
              aria-pressed={liveState.isLogoScreen}
              className={`inline-flex items-center gap-1.5 h-[26px] px-2.5 rounded-md text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 ${
                liveState.isLogoScreen
                  ? 'bg-violet-500/22 text-violet-100 border border-violet-400/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                  : 'text-slate-300/85 hover:text-white hover:bg-white/[0.06] border border-transparent'
              }`}
            >
              <Sparkles className={`h-3.5 w-3.5 shrink-0 ${liveState.isLogoScreen ? 'text-violet-300' : 'text-slate-400'}`} />
              <span>Logo</span>
            </button>

            <button
              type="button"
              onClick={() => triggerConsoleAction('edit_logo')}
              title="Edit Teks & Gambar Logo Gereja (G)"
              aria-label="Edit Teks dan Gambar Layar Logo"
              className="inline-flex items-center gap-1.5 h-[26px] px-2.5 rounded-md text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer text-slate-400 hover:text-slate-100 hover:bg-white/[0.06] border border-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70"
            >
              <Edit3 className="h-3 w-3 shrink-0" />
              <span>Set Logo</span>
            </button>

            <button
              type="button"
              onClick={() => void updateLive({ isBlackScreen: !liveState.isBlackScreen })}
              title="Layar Hitam Total (Pintasan: B)"
              aria-label="Layar Hitam Total (B)"
              aria-pressed={liveState.isBlackScreen}
              className={`inline-flex items-center gap-1.5 h-[26px] px-2.5 rounded-md text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/70 ${
                liveState.isBlackScreen
                  ? 'bg-rose-600/90 text-white font-semibold border border-rose-400/50 shadow-[0_0_10px_rgba(225,29,72,0.28)]'
                  : 'text-slate-300/85 hover:text-white hover:bg-white/[0.06] border border-transparent'
              }`}
            >
              <MonitorOff className={`h-3.5 w-3.5 shrink-0 ${liveState.isBlackScreen ? 'text-white' : 'text-slate-400'}`} />
              <span>Black</span>
            </button>

            <button
              type="button"
              onClick={() => void updateLive({ isClearScreen: !liveState.isClearScreen })}
              title="Bersihkan Teks Saja, Latar Tetap Tampil (Pintasan: C)"
              aria-label="Bersihkan Teks Saja (C)"
              aria-pressed={liveState.isClearScreen}
              className={`inline-flex items-center gap-1.5 h-[26px] px-2.5 rounded-md text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70 ${
                liveState.isClearScreen
                  ? 'bg-amber-500/90 text-slate-950 font-semibold border border-amber-300/60'
                  : 'text-slate-300/85 hover:text-white hover:bg-white/[0.06] border border-transparent'
              }`}
            >
              <EyeOff className={`h-3.5 w-3.5 shrink-0 ${liveState.isClearScreen ? 'text-slate-950' : 'text-slate-400'}`} />
              <span>Clear</span>
            </button>

            <button
              type="button"
              onClick={() => triggerConsoleAction('toggle_alert')}
              title={
                liveState.alertVisible
                  ? 'Live Alert: AKTIF — Klik untuk atur atau matikan Alert Proyektor'
                  : 'Pesan Live Alert Proyektor (mis. Panggilan Parkir / Sekolah Minggu)'
              }
              aria-label="Pesan Live Alert Proyektor"
              aria-pressed={liveState.alertVisible || consoleFlags.alertBarOpen}
              className={`relative inline-flex items-center gap-1.5 h-[26px] px-2.5 rounded-md text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70 ${
                liveState.alertVisible || consoleFlags.alertBarOpen
                  ? 'bg-amber-500/20 text-amber-200 border border-amber-400/45'
                  : 'text-slate-300/85 hover:text-white hover:bg-white/[0.06] border border-transparent'
              }`}
            >
              <Bell
                className={`h-3.5 w-3.5 shrink-0 ${
                  liveState.alertVisible || consoleFlags.alertBarOpen ? 'text-amber-300' : 'text-slate-400'
                }`}
              />
              <span>Alert</span>
              {liveState.alertVisible && (
                <span
                  className="h-1.5 w-1.5 rounded-full bg-amber-300 shadow-[0_0_6px_rgba(252,211,77,0.9)]"
                  aria-hidden="true"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => void updateLive({ isLiveLocked: !liveState.isLiveLocked })}
              title={
                liveState.isLiveLocked
                  ? 'Live Output Terkunci Total (Pintasan: L) — Klik untuk buka kunci'
                  : 'Kunci Live Total agar semua tombol Live tidak berubah (Pintasan: L)'
              }
              aria-label={liveState.isLiveLocked ? 'Buka Kunci Live (L)' : 'Kunci Live (L)'}
              aria-pressed={liveState.isLiveLocked}
              className={`inline-flex items-center gap-1.5 h-[26px] px-2.5 rounded-md text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/70 ${
                liveState.isLiveLocked
                  ? 'bg-rose-600/90 text-white font-semibold border border-rose-400/50 shadow-[0_0_10px_rgba(225,29,72,0.28)]'
                  : 'text-slate-300/85 hover:text-white hover:bg-white/[0.06] border border-transparent'
              }`}
            >
              {liveState.isLiveLocked ? (
                <Lock className="h-3.5 w-3.5 shrink-0 text-white" />
              ) : (
                <Unlock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              )}
              <span>{liveState.isLiveLocked ? 'Locked' : 'Lock'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (safeLiveMode && !safeLiveGuardActive) {
                  cancelSafeLiveOverride();
                } else {
                  setSafeLiveMode(!safeLiveMode);
                }
              }}
              title={
                safeLiveMode && !safeLiveGuardActive
                  ? `Edit Darurat Live (${safeLiveOverrideSecondsLeft}d) — Klik untuk langsung mengunci Mode Aman Ibadah kembali`
                  : safeLiveMode
                  ? 'Mode Aman Ibadah: AKTIF — Gaya teks, tema & pengaturan hanya mengubah Preview. Klik untuk mematikan.'
                  : 'Aktifkan Mode Aman Ibadah sebelum ibadah dimulai agar salah tekan pengaturan/tema tidak mengganggu layar Live'
              }
              aria-label={safeLiveMode ? 'Mode Aman Ibadah Aktif' : 'Aktifkan Mode Aman Ibadah'}
              aria-pressed={safeLiveMode}
              className={`relative inline-flex items-center gap-1.5 h-[26px] px-2.5 rounded-md text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 ${
                safeLiveMode && !safeLiveGuardActive
                  ? 'bg-amber-500/25 text-amber-200 font-semibold border border-amber-400/55 shadow-[0_0_10px_rgba(245,158,11,0.25)]'
                  : safeLiveMode
                  ? 'bg-emerald-500/22 text-emerald-200 font-semibold border border-emerald-400/50 shadow-[0_0_10px_rgba(16,185,129,0.25)]'
                  : 'text-slate-300/85 hover:text-white hover:bg-emerald-500/12 border border-transparent'
              }`}
            >
              {safeLiveMode && !safeLiveGuardActive ? (
                <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-300" />
              ) : safeLiveMode ? (
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
              ) : (
                <Shield className="h-3.5 w-3.5 shrink-0 text-emerald-400/80" />
              )}
              <span>
                {safeLiveMode && !safeLiveGuardActive
                  ? `Darurat ${safeLiveOverrideSecondsLeft}d`
                  : safeLiveMode
                  ? 'Aman Ibadah'
                  : 'Mode Aman'}
              </span>
              {safeLiveGuardActive && hasPendingSafeLiveChanges && (
                <span
                  className="h-1.5 w-1.5 rounded-full bg-cyan-300 shadow-[0_0_6px_rgba(103,232,249,0.95)]"
                  aria-hidden="true"
                />
              )}
            </button>

            <button
              type="button"
              disabled={!canUndoLive}
              onClick={() => void undoLive()}
              title={
                canUndoLive
                  ? `Undo Live (${liveUndoCount} riwayat tersimpan) — Kembalikan layar proyektor sebelumnya (Alt+Z)`
                  : 'Undo Live (belum ada riwayat perubahan Live)'
              }
              aria-label="Undo Live Proyektor (Alt+Z)"
              className={`inline-flex items-center gap-1 h-[26px] px-2 rounded-md text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 ${
                canUndoLive
                  ? 'text-slate-200 hover:text-white hover:bg-white/[0.08] border border-transparent cursor-pointer'
                  : 'text-slate-500 border border-transparent opacity-50 cursor-not-allowed'
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden xl:inline">Undo</span>
            </button>

            <span className="h-3.5 w-px bg-white/[0.1] mx-1.5 shrink-0" aria-hidden="true" />

            {/* Group 2: Studio Quick Tools */}
            <button
              type="button"
              onClick={() => triggerConsoleAction('toggle_youtube')}
              title="Cari YouTube / Karaoke atau tempel link YouTube"
              aria-label="Cari YouTube atau Karaoke"
              aria-pressed={consoleFlags.ytOpen}
              className={`relative inline-flex items-center gap-1.5 h-[26px] px-2.5 rounded-md text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/70 ${
                consoleFlags.ytOpen
                  ? 'bg-rose-500/20 text-rose-100 border border-rose-400/45'
                  : 'text-slate-300/90 hover:text-white hover:bg-rose-500/12 border border-transparent'
              }`}
            >
              <Youtube className="h-3.5 w-3.5 shrink-0 text-rose-400" />
              <span>YouTube</span>
              {consoleFlags.ytHasResults && (
                <span
                  className="h-1.5 w-1.5 rounded-full bg-rose-400 shadow-[0_0_6px_rgba(251,113,133,0.9)]"
                  aria-hidden="true"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => triggerConsoleAction('toggle_typo')}
              title="Gaya Teks Sementara (Preview & Live saja, tidak mengubah default tema)"
              aria-label="Pengaturan Gaya Teks dan Font"
              aria-pressed={consoleFlags.typoOpen}
              className={`inline-flex items-center gap-1.5 h-[26px] px-2.5 rounded-md text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 ${
                consoleFlags.typoOpen
                  ? 'bg-violet-500/22 text-violet-100 border border-violet-400/45'
                  : 'text-slate-300/85 hover:text-white hover:bg-white/[0.06] border border-transparent'
              }`}
            >
              <Sliders className={`h-3.5 w-3.5 shrink-0 ${consoleFlags.typoOpen ? 'text-violet-300' : 'text-slate-400'}`} />
              <span>Gaya Teks</span>
            </button>

            <button
              type="button"
              onClick={() => triggerConsoleAction('open_hdmi')}
              title="Pilih Output Monitor HDMI"
              aria-label="Pilih Output Monitor HDMI"
              className="inline-flex items-center gap-1.5 h-[26px] px-2.5 rounded-md text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer text-slate-300/90 hover:text-white hover:bg-sky-500/12 border border-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70"
            >
              <Monitor className="h-3.5 w-3.5 shrink-0 text-sky-400" />
              <span>HDMI</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                const res = await openOutputWindow('stage', {
                  monitorId: settings.display.stageMonitorId || 'display-3',
                  fullscreen: false,
                });
                notify(res.message);
              }}
              title="Buka Stage Display untuk Worship Leader"
              aria-label="Buka Stage Display"
              className="inline-flex items-center gap-1.5 h-[26px] px-2.5 rounded-md text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer text-slate-300/85 hover:text-white hover:bg-white/[0.06] border border-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70"
            >
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>Stage</span>
            </button>
          </div>

          {/* Right: Persistence & Workspace Sync Utilities */}
          <div className="flex items-center gap-1 shrink-0 pl-2 border-l border-white/[0.08]">
            <button
              type="button"
              disabled={savingAll}
              onClick={() => void handleSaveAll()}
              aria-label={savingAll ? 'Menyimpan semua data' : 'Simpan semua pengaturan, tema & jadwal'}
              className={`inline-flex items-center gap-1.5 h-[26px] px-2.5 rounded-md text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer text-slate-300/85 hover:text-white hover:bg-white/[0.06] border border-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 ${
                savingAll ? 'opacity-60' : ''
              }`}
              title={
                lastSavedAt
                  ? `Simpan Semua (terakhir ${new Date(lastSavedAt).toLocaleTimeString('id-ID')})`
                  : 'Simpan Semua Pengaturan, Tema, Gaya Teks & Jadwal'
              }
            >
              <Save className={`h-3.5 w-3.5 shrink-0 text-slate-400 ${savingAll ? 'animate-pulse text-violet-300' : ''}`} />
              <span>Simpan</span>
            </button>

            <button
              type="button"
              aria-pressed={autoSaveEnabled}
              aria-label={autoSaveEnabled ? 'Auto Save Aktif' : 'Auto Save Nonaktif'}
              onClick={() => void setAutoSaveEnabled(!autoSaveEnabled)}
              className={`inline-flex items-center gap-1.5 h-[26px] px-2.5 rounded-md text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 ${
                autoSaveEnabled
                  ? 'bg-emerald-500/12 text-emerald-300 border border-emerald-400/25 hover:bg-emerald-500/18'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.06] border border-transparent'
              }`}
              title={autoSaveEnabled ? 'Auto Save: AKTIF (klik untuk matikan)' : 'Auto Save: NONAKTIF (klik untuk aktifkan)'}
            >
              <Check className="h-3.5 w-3.5 shrink-0" />
              <span>Auto</span>
            </button>

            <button
              type="button"
              disabled={refreshingAll}
              onClick={() => void handleRefreshAll()}
              className="inline-flex items-center gap-1.5 h-[26px] px-2.5 rounded-md text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer text-slate-300/85 hover:text-white hover:bg-white/[0.06] border border-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70"
              title="Muat ulang seluruh data"
              aria-label="Muat ulang seluruh data"
            >
              <RefreshCw className={`h-3.5 w-3.5 shrink-0 text-slate-400 ${refreshingAll ? 'animate-spin text-violet-300' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </header>

      {/* SLIM MODE AMAN IBADAH GUARD BANNER (Visible only when Mode Aman Ibadah is armed) */}
      {safeLiveMode && (
        <div
          className={`relative z-20 shrink-0 px-3 sm:px-5 py-1.5 border-b flex flex-wrap items-center justify-between gap-2 text-[11.5px] transition-colors ${
            safeLiveGuardActive
              ? 'bg-emerald-950/75 border-emerald-400/25 text-emerald-100'
              : 'bg-amber-950/80 border-amber-400/35 text-amber-100'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {safeLiveGuardActive ? (
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5 text-amber-300 shrink-0 animate-pulse" />
            )}
            <span className="font-semibold whitespace-nowrap">
              {safeLiveGuardActive
                ? 'Mode Aman Ibadah AKTIF'
                : `EDIT DARURAT LIVE (${safeLiveOverrideSecondsLeft}d)`}
            </span>
            <span className="hidden md:inline text-white/75 truncate">
              {safeLiveGuardActive
                ? hasPendingSafeLiveChanges
                  ? `— Perubahan (${pendingSafeLiveSummary || 'Gaya/Tema'}) ditahan di Preview. Layar Live tetap aman.`
                  : '— Pengaturan, font, tema & Alkitab hanya mengubah Preview. Navigasi slide Live tetap lancar.'
                : '— Edit langsung ke Live dibuka sementara. Akan terkunci kembali otomatis saat waktu habis.'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {safeLiveGuardActive ? (
              <>
                <button
                  type="button"
                  onClick={() => void pushPreviewStyleToLive()}
                  className={`inline-flex items-center gap-1.5 h-6 px-2.5 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                    hasPendingSafeLiveChanges
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-[0_0_12px_rgba(16,185,129,0.45)]'
                      : 'bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-100 border border-emerald-400/35'
                  }`}
                  title="Terapkan font, tema, latar belakang & gaya Alkitab dari Preview ke Live tanpa mengganti lagu yang sedang tayang"
                >
                  <Send className="h-3 w-3 shrink-0" />
                  <span>Kirim Gaya ke Live</span>
                </button>
                <button
                  type="button"
                  onClick={() => activateSafeLiveOverride(60)}
                  className="inline-flex items-center gap-1 h-6 px-2.5 rounded-md text-[11px] font-medium bg-amber-500/18 hover:bg-amber-500/30 text-amber-200 border border-amber-400/35 transition-colors cursor-pointer"
                  title="Buka akses edit langsung ke Live selama 60 detik untuk perbaikan teknis mendesak"
                >
                  <Clock className="h-3 w-3 shrink-0" />
                  <span>Buka Darurat 60d</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => cancelSafeLiveOverride()}
                className="inline-flex items-center gap-1 h-6 px-2.5 rounded-md text-[11px] font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors cursor-pointer"
                title="Selesai perbaikan darurat — kunci kembali Mode Aman Ibadah sekarang"
              >
                <ShieldCheck className="h-3 w-3 shrink-0" />
                <span>Kunci Aman Lagi</span>
              </button>
            )}
            {canUndoLive && (
              <button
                type="button"
                onClick={() => void undoLive()}
                className="inline-flex items-center gap-1 h-6 px-2 rounded-md text-[11px] font-medium bg-white/10 hover:bg-white/20 text-white border border-white/15 transition-colors cursor-pointer"
                title={`Undo Live (${liveUndoCount} riwayat) — Pintasan Alt+Z`}
              >
                <RotateCcw className="h-3 w-3 shrink-0" />
                <span>Undo Live</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* MAIN CONTENT VIEWPORT */}
      <main
        ref={mainRef}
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
            title="Kunci Output Live Total (L)"
          >
            {liveState.isLiveLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
            <span>{liveState.isLiveLocked ? 'Locked' : 'Lock (L)'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (safeLiveMode && !safeLiveGuardActive) cancelSafeLiveOverride();
              else setSafeLiveMode(!safeLiveMode);
            }}
            className={`h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition-all ${
              safeLiveMode && !safeLiveGuardActive
                ? 'bg-amber-500 text-slate-950 font-semibold shadow-[0_0_12px_rgba(245,158,11,0.45)]'
                : safeLiveMode
                ? 'bg-emerald-600 text-white shadow-[0_0_12px_rgba(16,185,129,0.45)]'
                : 'text-violet-200/80 hover:text-white hover:bg-emerald-500/20'
            }`}
            title="Mode Aman Ibadah: Lindungi Live dari salah klik pengaturan, font & tema"
          >
            {safeLiveMode && !safeLiveGuardActive ? (
              <ShieldAlert className="h-3 w-3" />
            ) : (
              <ShieldCheck className="h-3 w-3" />
            )}
            <span>
              {safeLiveMode && !safeLiveGuardActive
                ? `Darurat ${safeLiveOverrideSecondsLeft}d`
                : safeLiveMode
                ? 'Aman ON'
                : 'Aman'}
            </span>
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
