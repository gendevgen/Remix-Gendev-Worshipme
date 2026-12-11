import React, { useEffect, useState } from 'react';
import {
  Bell,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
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
  Save,
  Send,
  Settings,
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
  const [consoleFlags, setConsoleFlags] = useState<ConsoleToolbarFlags>({
    ytOpen: false,
    ytHasResults: false,
    alertBarOpen: false,
    typoOpen: false,
  });

  useEffect(() => {
    return subscribeConsoleToolbarFlags(setConsoleFlags);
  }, []);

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
            <header className="relative z-30 h-[52px] shrink-0 px-2 sm:px-3 border-b border-violet-400/20 bg-[#0E0922]/96 backdrop-blur-xl flex items-center justify-between gap-1 overflow-x-hidden">
        {/* Left: Brand Emblem + Subtitle */}
        <button
          type="button"
          onClick={() => setActivePage('easyworship')}
          className="flex items-center gap-2 text-left shrink-0 group cursor-pointer pr-1"
        >
          <span className="h-7 w-7 rounded-lg bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-700 border border-violet-300/45 shadow-[0_0_14px_rgba(139,92,246,0.55)] flex items-center justify-center group-hover:scale-105 transition-transform">
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-white drop-shadow" fill="currentColor" aria-hidden="true">
              <path d="M10.5 2h3v6.5H20v3h-6.5V22h-3V11.5H4v-3h6.5V2z" />
            </svg>
          </span>
          <div className="leading-tight hidden xl:block">
            <div className="font-display text-xs font-bold tracking-tight text-white whitespace-nowrap">
              Gendev Worship
            </div>
            <div className="text-[9px] font-medium tracking-wider text-violet-200/75 whitespace-nowrap">
              Worship • Praise
            </div>
          </div>
        </button>

        <span className="h-4 w-px bg-violet-400/25 mx-0.5 shrink-0" aria-hidden="true" />

        {/* Default Navigation Symbols (Beranda, Media, Playlist, Chatbot AI, Pengaturan) */}
        <nav className="flex items-center gap-0.5 shrink-0" aria-label="Navigasi Utama">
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
                className={`inline-flex flex-col items-center justify-center h-9 w-[46px] px-0.5 rounded-lg shrink-0 transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-b from-violet-600 to-indigo-700 text-white font-semibold shadow-[0_2px_8px_rgba(109,40,217,0.45)] border border-violet-300/30'
                    : 'text-violet-200/80 hover:text-white hover:bg-violet-500/15 border border-transparent hover:border-violet-400/20'
                }`}
              >
                <Icon className="h-3 w-3 shrink-0" />
                <span className="text-[8px] leading-none tracking-tight mt-0.5 opacity-90 truncate w-full text-center">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <span className="h-4 w-px bg-violet-400/25 mx-0.5 shrink-0" aria-hidden="true" />

        {/* Operator Control & Action Buttons */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => void updateLive({ isLogoScreen: !liveState.isLogoScreen, isBlackScreen: false })}
            title="Layar Logo Gereja (Pintasan: G)"
            aria-label="Layar Logo Gereja (G)"
            aria-pressed={liveState.isLogoScreen}
            className={`inline-flex flex-col items-center justify-center h-9 w-[46px] px-0.5 rounded-lg shrink-0 transition-all cursor-pointer ${
              liveState.isLogoScreen
                ? 'bg-gradient-to-b from-violet-600 to-indigo-700 text-white font-semibold shadow-[0_2px_8px_rgba(109,40,217,0.45)] border border-violet-300/30'
                : 'text-violet-200/80 hover:text-white hover:bg-violet-500/15 border border-transparent hover:border-violet-400/20'
            }`}
          >
            <Sparkles className="h-3 w-3 shrink-0" />
            <span className="text-[8px] leading-none tracking-tight mt-0.5 opacity-90 truncate w-full text-center">Logo</span>
          </button>

          <button
            type="button"
            onClick={() => triggerConsoleAction('edit_logo')}
            title="Edit Teks & Gambar Logo Gereja (G)"
            aria-label="Edit Teks dan Gambar Layar Logo"
            className="inline-flex flex-col items-center justify-center h-9 w-[46px] px-0.5 rounded-lg shrink-0 transition-all cursor-pointer text-violet-200/80 hover:text-white hover:bg-violet-500/15 border border-transparent hover:border-violet-400/20"
          >
            <Edit3 className="h-3 w-3 shrink-0" />
            <span className="text-[8px] leading-none tracking-tight mt-0.5 opacity-90 truncate w-full text-center">Set Logo</span>
          </button>

          <button
            type="button"
            onClick={() => void updateLive({ isBlackScreen: !liveState.isBlackScreen })}
            title="Layar Hitam Total (Pintasan: B)"
            aria-label="Layar Hitam Total (B)"
            aria-pressed={liveState.isBlackScreen}
            className={`inline-flex flex-col items-center justify-center h-9 w-[46px] px-0.5 rounded-lg shrink-0 transition-all cursor-pointer ${
              liveState.isBlackScreen
                ? 'bg-gradient-to-b from-rose-600 to-rose-700 text-white font-semibold shadow-[0_2px_8px_rgba(244,63,94,0.45)] border border-rose-300/30'
                : 'text-violet-200/80 hover:text-white hover:bg-violet-500/15 border border-transparent hover:border-violet-400/20'
            }`}
          >
            <MonitorOff className="h-3 w-3 shrink-0" />
            <span className="text-[8px] leading-none tracking-tight mt-0.5 opacity-90 truncate w-full text-center">Black</span>
          </button>

          <button
            type="button"
            onClick={() => void updateLive({ isClearScreen: !liveState.isClearScreen })}
            title="Bersihkan Teks Saja, Latar Tetap Tampil (Pintasan: C)"
            aria-label="Bersihkan Teks Saja (C)"
            aria-pressed={liveState.isClearScreen}
            className={`inline-flex flex-col items-center justify-center h-9 w-[46px] px-0.5 rounded-lg shrink-0 transition-all cursor-pointer ${
              liveState.isClearScreen
                ? 'bg-gradient-to-b from-amber-500 to-amber-600 text-white font-semibold shadow-[0_2px_8px_rgba(245,158,11,0.45)] border border-amber-300/30'
                : 'text-violet-200/80 hover:text-white hover:bg-violet-500/15 border border-transparent hover:border-violet-400/20'
            }`}
          >
            <EyeOff className="h-3 w-3 shrink-0" />
            <span className="text-[8px] leading-none tracking-tight mt-0.5 opacity-90 truncate w-full text-center">Clear</span>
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
            className={`relative inline-flex flex-col items-center justify-center h-9 w-[46px] px-0.5 rounded-lg shrink-0 transition-all cursor-pointer ${
              liveState.alertVisible || consoleFlags.alertBarOpen
                ? 'bg-gradient-to-b from-amber-500 to-amber-600 text-white font-semibold shadow-[0_2px_8px_rgba(245,158,11,0.4)] border border-amber-300/30'
                : 'text-violet-200/80 hover:text-white hover:bg-violet-500/15 border border-transparent hover:border-violet-400/20'
            }`}
          >
            <Bell className="h-3 w-3 shrink-0" />
            <span className="text-[8px] leading-none tracking-tight mt-0.5 opacity-90 truncate w-full text-center">Alert</span>
            {liveState.alertVisible && (
              <span
                className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-amber-200 shadow-[0_0_6px_rgba(252,211,77,0.95)]"
                aria-hidden="true"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => void updateLive({ isLiveLocked: !liveState.isLiveLocked })}
            title={
              liveState.isLiveLocked
                ? 'Live Output Terkunci (Pintasan: L) — Klik untuk buka kunci'
                : 'Kunci Live agar tidak berubah tak sengaja (Pintasan: L)'
            }
            aria-label={liveState.isLiveLocked ? 'Buka Kunci Live (L)' : 'Kunci Live (L)'}
            aria-pressed={liveState.isLiveLocked}
            className={`inline-flex flex-col items-center justify-center h-9 w-[46px] px-0.5 rounded-lg shrink-0 transition-all cursor-pointer ${
              liveState.isLiveLocked
                ? 'bg-gradient-to-b from-rose-600 to-rose-700 text-white font-semibold shadow-[0_2px_8px_rgba(244,63,94,0.45)] border border-rose-300/30'
                : 'text-violet-200/80 hover:text-white hover:bg-violet-500/15 border border-transparent hover:border-violet-400/20'
            }`}
          >
            {liveState.isLiveLocked ? (
              <Lock className="h-3 w-3 shrink-0" />
            ) : (
              <Unlock className="h-3 w-3 shrink-0" />
            )}
            <span className="text-[8px] leading-none tracking-tight mt-0.5 opacity-90 truncate w-full text-center">
              {liveState.isLiveLocked ? 'Locked' : 'Lock'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => triggerConsoleAction('toggle_youtube')}
            title="Cari YouTube / Karaoke atau tempel link YouTube"
            aria-label="Cari YouTube atau Karaoke"
            aria-pressed={consoleFlags.ytOpen}
            className={`relative inline-flex flex-col items-center justify-center h-9 w-[46px] px-0.5 rounded-lg shrink-0 transition-all cursor-pointer ${
              consoleFlags.ytOpen
                ? 'bg-gradient-to-b from-rose-600 to-rose-700 text-white font-semibold shadow-[0_2px_8px_rgba(244,63,94,0.45)] border border-rose-300/30'
                : 'text-rose-400/90 hover:text-rose-200 hover:bg-rose-500/15 border border-transparent hover:border-rose-400/20'
            }`}
          >
            <Youtube className="h-3 w-3 shrink-0" />
            <span className="text-[8px] leading-none tracking-tight mt-0.5 opacity-90 truncate w-full text-center">YouTube</span>
            {consoleFlags.ytHasResults && (
              <span
                className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-rose-400 shadow-[0_0_6px_rgba(251,113,133,0.95)]"
                aria-hidden="true"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => triggerConsoleAction('toggle_typo')}
            title="Tampilkan / Sembunyikan Pengaturan Gaya Teks & Font"
            aria-label="Pengaturan Gaya Teks dan Font"
            aria-pressed={consoleFlags.typoOpen}
            className={`inline-flex flex-col items-center justify-center h-9 w-[46px] px-0.5 rounded-lg shrink-0 transition-all cursor-pointer ${
              consoleFlags.typoOpen
                ? 'bg-gradient-to-b from-violet-600 to-indigo-700 text-white font-semibold shadow-[0_2px_8px_rgba(109,40,217,0.45)] border border-violet-300/30'
                : 'text-violet-200/80 hover:text-white hover:bg-violet-500/15 border border-transparent hover:border-violet-400/20'
            }`}
          >
            <Sliders className="h-3 w-3 shrink-0" />
            <span className="text-[8px] leading-none tracking-tight mt-0.5 opacity-90 truncate w-full text-center">Gaya Teks</span>
          </button>

          <button
            type="button"
            onClick={() => triggerConsoleAction('open_hdmi')}
            title="Pilih Output Monitor HDMI"
            aria-label="Pilih Output Monitor HDMI"
            className="inline-flex flex-col items-center justify-center h-9 w-[46px] px-0.5 rounded-lg shrink-0 transition-all cursor-pointer text-sky-400/90 hover:text-white hover:bg-sky-500/15 border border-transparent hover:border-sky-400/20"
          >
            <Monitor className="h-3 w-3 shrink-0" />
            <span className="text-[8px] leading-none tracking-tight mt-0.5 opacity-90 truncate w-full text-center">HDMI</span>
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
            className="inline-flex flex-col items-center justify-center h-9 w-[46px] px-0.5 rounded-lg shrink-0 transition-all cursor-pointer text-violet-200/80 hover:text-white hover:bg-violet-500/15 border border-transparent hover:border-violet-400/20"
          >
            <ExternalLink className="h-3 w-3 shrink-0" />
            <span className="text-[8px] leading-none tracking-tight mt-0.5 opacity-90 truncate w-full text-center">Stage</span>
          </button>

          <span className="h-4 w-px bg-violet-400/25 mx-0.5 shrink-0" aria-hidden="true" />

          <span
            role="status"
            aria-label={wsConnected ? 'Siap Digunakan (Real-Time Aktif)' : 'Mode Offline Lokal Aktif'}
            title={wsConnected ? 'Siap Digunakan — Sinkronisasi WebSocket Real-Time Aktif' : 'Mode Offline Lokal Aktif'}
            className="inline-flex flex-col items-center justify-center h-9 w-[46px] px-0.5 rounded-lg border border-transparent shrink-0 text-emerald-300"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.95)] animate-pulse mb-1" />
            <span className="text-[8px] leading-none tracking-tight opacity-90 truncate w-full text-center">Status</span>
          </span>

          <button
            type="button"
            disabled={savingAll}
            onClick={() => void handleSaveAll()}
            aria-label={savingAll ? 'Menyimpan semua data' : 'Simpan semua pengaturan, tema & jadwal'}
            className={`inline-flex flex-col items-center justify-center h-9 w-[46px] px-0.5 rounded-lg shrink-0 transition-all cursor-pointer text-violet-200/80 hover:text-white hover:bg-violet-500/15 border border-transparent hover:border-violet-400/20 ${
              savingAll ? 'opacity-60' : ''
            }`}
            title={
              lastSavedAt
                ? `Simpan Semua (terakhir ${new Date(lastSavedAt).toLocaleTimeString('id-ID')})`
                : 'Simpan Semua Pengaturan, Tema, Gaya Teks & Jadwal'
            }
          >
            <Save className={`h-3 w-3 shrink-0 ${savingAll ? 'animate-pulse' : ''}`} />
            <span className="text-[8px] leading-none tracking-tight mt-0.5 opacity-90 truncate w-full text-center">Simpan</span>
          </button>

          <button
            type="button"
            aria-pressed={autoSaveEnabled}
            aria-label={autoSaveEnabled ? 'Auto Save Aktif' : 'Auto Save Nonaktif'}
            onClick={() => void setAutoSaveEnabled(!autoSaveEnabled)}
            className={`inline-flex flex-col items-center justify-center h-9 w-[46px] px-0.5 rounded-lg shrink-0 transition-all cursor-pointer ${
              autoSaveEnabled
                ? 'text-emerald-300 hover:text-emerald-200 hover:bg-emerald-500/15 border border-transparent hover:border-emerald-400/20'
                : 'text-violet-200/60 hover:text-white hover:bg-violet-500/15 border border-transparent hover:border-violet-400/20'
            }`}
            title={autoSaveEnabled ? 'Auto Save: AKTIF (klik untuk matikan)' : 'Auto Save: NONAKTIF (klik untuk aktifkan)'}
          >
            <Check className="h-3 w-3 shrink-0" />
            <span className="text-[8px] leading-none tracking-tight mt-0.5 opacity-90 truncate w-full text-center">Auto</span>
          </button>

          <button
            type="button"
            disabled={refreshingAll}
            onClick={() => void handleRefreshAll()}
            className="inline-flex flex-col items-center justify-center h-9 w-[46px] px-0.5 rounded-lg shrink-0 transition-all cursor-pointer text-violet-200/80 hover:text-white hover:bg-violet-500/15 border border-transparent hover:border-violet-400/20"
            title="Muat ulang seluruh data"
            aria-label="Muat ulang seluruh data"
          >
            <RefreshCw className={`h-3 w-3 shrink-0 ${refreshingAll ? 'animate-spin' : ''}`} />
            <span className="text-[8px] leading-none tracking-tight mt-0.5 opacity-90 truncate w-full text-center">Refresh</span>
          </button>

          <span className="h-4 w-px bg-violet-400/25 mx-0.5 shrink-0" aria-hidden="true" />

          <button
            type="button"
            onClick={() => void handleToggleProjector()}
            aria-pressed={projectorOpen}
            aria-label={projectorOpen ? 'Live Output Proyektor: ON' : 'Live Output Proyektor: OFF'}
            className={`relative inline-flex flex-col items-center justify-center h-9 w-[46px] px-0.5 rounded-lg shrink-0 transition-all cursor-pointer ${
              projectorOpen
                ? 'bg-gradient-to-b from-emerald-500 to-emerald-700 text-white font-semibold shadow-[0_2px_8px_rgba(16,185,129,0.45)] border border-emerald-300/35'
                : 'text-violet-200/80 hover:text-white hover:bg-violet-500/15 border border-transparent hover:border-violet-400/20'
            }`}
            title={
              projectorOpen
                ? 'Live Output (Proyektor): ON — Klik untuk matikan'
                : 'Live Output (Proyektor): OFF — Klik untuk nyalakan ke Proyektor HDMI'
            }
          >
            <Tv2 className="h-3 w-3 shrink-0" />
            <span className="text-[8px] leading-none tracking-tight mt-0.5 opacity-90 truncate w-full text-center">Proyektor</span>
            <span
              className={`absolute top-1 right-1 h-1.5 w-1.5 rounded-full ${
                projectorOpen
                  ? 'bg-white shadow-[0_0_6px_rgba(255,255,255,0.95)]'
                  : 'bg-violet-300/45'
              }`}
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            onClick={() => setActivePage('help')}
            className={`inline-flex flex-col items-center justify-center h-9 w-[46px] px-0.5 rounded-lg shrink-0 transition-all cursor-pointer ${
              activePage === 'help'
                ? 'bg-gradient-to-b from-violet-600 to-indigo-700 text-white font-semibold shadow-[0_2px_8px_rgba(109,40,217,0.45)] border border-violet-300/30'
                : 'text-violet-200/80 hover:text-white hover:bg-violet-500/15 border border-transparent hover:border-violet-400/20'
            }`}
            title="Panduan & Pintasan Keyboard"
            aria-label="Panduan & Pintasan Keyboard"
          >
            <HelpCircle className="h-3 w-3 shrink-0" />
            <span className="text-[8px] leading-none tracking-tight mt-0.5 opacity-90 truncate w-full text-center">Bantuan</span>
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
