import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  ExternalLink,
  Film,
  MonitorPlay,
  Music2,
  Play,
  Send,
  Smartphone,
  Sparkles,
  Tv2,
} from 'lucide-react';
import { api } from '@/src/services/api';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { SlideCanvas } from '@/src/components/SlideCanvas';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { openOutputWindow } from '@/src/services/outputWindowManager';
import type { WorshipService } from '@/src/types';

export function DashboardPage() {
  const { setActivePage, liveState, previewState, playlist, settings, takePreviewToLive, notify } =
    useWorshipStore();
  const [counts, setCounts] = useState({ songCount: 0, verseCount: 0, mediaCount: 0, serviceCount: 0 });
  const [services, setServices] = useState<WorshipService[]>([]);

  useEffect(() => {
    api.health().then((h) => setCounts(h.counts)).catch(() => {});
    api.getServices().then((s) => setServices(s.filter((item) => !item.isTemplate).slice(0, 3))).catch(() => {});
  }, []);

  const currentLiveSlide = liveState.item?.slides?.[liveState.slideIndex] ?? null;
  const currentPreviewSlide = previewState.item?.slides?.[previewState.slideIndex] ?? null;

  return (
    <div className="space-y-5">
      {/* Hero Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 gw-glass-panel rounded-2xl px-5 py-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-white">
            Selamat Datang di GENDEV WORSHIPME
          </h1>
          <p className="text-sm text-violet-200/75 mt-1">
            {settings.general.churchName} · Mode Offline-First Siap Ibadah · Triple-View Presentation Engine
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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
            className="inline-flex items-center gap-2 h-9 px-4 rounded-full text-sm font-medium gw-btn-live text-white whitespace-nowrap shrink-0 cursor-pointer transition-all"
          >
            <MonitorPlay className="h-4 w-4" /> Live Output (Proyektor)
            <ExternalLink className="h-3.5 w-3.5 opacity-85" />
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
            className="inline-flex items-center gap-2 h-9 px-4 rounded-full text-sm font-medium border border-violet-400/25 bg-[#120B2B]/80 text-violet-100 hover:bg-violet-500/20 hover:border-violet-400/50 whitespace-nowrap shrink-0 cursor-pointer transition-all"
          >
            <Tv2 className="h-4 w-4 text-violet-300" /> Buka Stage Display
          </button>
        </div>
      </div>

      {/* Quantitative Overview Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          onClick={() => setActivePage('lyrics')}
          className="text-left rounded-2xl gw-glass-card p-4 hover:border-violet-400/55 transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-violet-200/75">
            <span>Koleksi Lagu Ibadah</span>
            <Music2 className="h-4 w-4 text-violet-300" />
          </div>
          <p className="font-mono text-2xl font-bold mt-2 tabular-nums text-white">
            {counts.songCount}
          </p>
          <p className="text-xs text-violet-300/65 mt-1">Database FTS5 lokal siap offline</p>
        </button>

        <button
          onClick={() => setActivePage('bible')}
          className="text-left rounded-2xl gw-glass-card p-4 hover:border-violet-400/55 transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-violet-200/75">
            <span>Ayat Alkitab Lokal</span>
            <BookOpen className="h-4 w-4 text-violet-300" />
          </div>
          <p className="font-mono text-2xl font-bold mt-2 tabular-nums text-white">
            {counts.verseCount}
          </p>
          <p className="text-xs text-violet-300/65 mt-1">66 Kitab Full Offline</p>
        </button>

        <button
          onClick={() => setActivePage('media-library')}
          className="text-left rounded-2xl gw-glass-card p-4 hover:border-violet-400/55 transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-violet-200/75">
            <span>Aset Media &amp; Latar</span>
            <Film className="h-4 w-4 text-violet-300" />
          </div>
          <p className="font-mono text-2xl font-bold mt-2 tabular-nums text-white">
            {counts.mediaCount}
          </p>
          <p className="text-xs text-violet-300/65 mt-1">Gambar, Video, Audio &amp; AI Media</p>
        </button>

        <button
          onClick={() => setActivePage('worship-planner')}
          className="text-left rounded-2xl gw-glass-card p-4 hover:border-violet-400/55 transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-violet-200/75">
            <span>Susunan Ibadah</span>
            <CalendarDays className="h-4 w-4 text-violet-300" />
          </div>
          <p className="font-mono text-2xl font-bold mt-2 tabular-nums text-white">
            {counts.serviceCount}
          </p>
          <p className="text-xs text-violet-300/65 mt-1">Jadwal &amp; Template Liturgi</p>
        </button>
      </div>

      {/* Dual Monitor Live & Preview Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Preview Monitor</CardTitle>
              <CardDescription>
                {previewState.item ? `${previewState.item.title} · Slide ${previewState.slideIndex + 1}` : 'Belum ada item di Preview'}
              </CardDescription>
            </div>
            <Button size="sm" variant="live" onClick={() => void takePreviewToLive()}>
              <Send className="h-3.5 w-3.5" /> Take Live
            </Button>
          </CardHeader>
          <CardContent>
            <div className="aspect-video rounded-xl overflow-hidden border border-violet-400/25 bg-black shadow-[0_8px_24px_rgba(124,58,237,0.2)]">
              <SlideCanvas
                slide={currentPreviewSlide}
                peerSlides={previewState.item?.slides}
                fallbackBackgroundUrl={previewState.item?.backgroundUrl}
                fallbackBackgroundType={previewState.item?.backgroundType}
                fallbackMotionPreset={previewState.item?.motionPreset}
                fallbackCustomMotionPalette={previewState.item?.customMotionPalette}
                fallbackBackgroundColor={previewState.item?.backgroundColor}
                typography={previewState.typography}
                bibleTypography={settings.bibleTypography}
                scale={0.28}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Live Output Proyektor</CardTitle>
              <CardDescription>
                {liveState.item ? `${liveState.item.title} · Slide ${liveState.slideIndex + 1}` : 'Menunggu tayangan dari Operator'}
              </CardDescription>
            </div>
            <Button size="sm" variant="outline" onClick={() => setActivePage('easyworship')}>
              Buka Konsol Utama
            </Button>
          </CardHeader>
          <CardContent>
            <div className="aspect-video rounded-xl overflow-hidden border border-emerald-400/35 bg-black shadow-[0_8px_24px_rgba(16,185,129,0.18)]">
              <SlideCanvas
                slide={currentLiveSlide}
                peerSlides={liveState.item?.slides}
                fallbackBackgroundUrl={liveState.item?.backgroundUrl}
                fallbackBackgroundType={liveState.item?.backgroundType}
                fallbackMotionPreset={liveState.item?.motionPreset}
                fallbackCustomMotionPalette={liveState.item?.customMotionPalette}
                fallbackBackgroundColor={liveState.item?.backgroundColor}
                typography={liveState.typography}
                bibleTypography={settings.bibleTypography}
                isBlackScreen={liveState.isBlackScreen}
                isClearScreen={liveState.isClearScreen}
                isEmergencyScreen={liveState.isEmergencyScreen}
                emergencyMessage={liveState.emergencyMessage}
                activeMediaUrl={liveState.activeMediaUrl}
                activeMediaType={liveState.activeMediaType}
                youtubeVideoId={liveState.youtubeVideoId}
                mediaIsPlaying={liveState.mediaIsPlaying}
                mediaVolume={0}
                scale={0.28}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quick Actions & Upcoming Services */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Akses Cepat Operator</CardTitle>
            <CardDescription>Alur kerja utama untuk persiapan dan pelaksanaan ibadah</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              onClick={() => setActivePage('easyworship')}
              className="flex items-center gap-3 p-3.5 rounded-xl border border-violet-400/20 bg-[#0D0822]/80 hover:bg-violet-500/15 hover:border-violet-400/50 text-left transition-all cursor-pointer"
            >
              <MonitorPlay className="h-5 w-5 text-violet-300 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-white">Konsol Utama Operator</p>
                <p className="text-xs text-violet-200/70">Playlist, Preview, dan Live Output Proyektor</p>
              </div>
            </button>

            <button
              onClick={() => setActivePage('bible')}
              className="flex items-center gap-3 p-3.5 rounded-xl border border-violet-400/20 bg-[#0D0822]/80 hover:bg-violet-500/15 hover:border-violet-400/50 text-left transition-all cursor-pointer"
            >
              <BookOpen className="h-5 w-5 text-violet-300 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-white">Alkitab TB Full Offline</p>
                <p className="text-xs text-violet-200/70">Cari kitab, pasal &amp; rentang ayat dengan cepat</p>
              </div>
            </button>

            <button
              onClick={() => setActivePage('ai-studio')}
              className="flex items-center gap-3 p-3.5 rounded-xl border border-violet-400/20 bg-[#0D0822]/80 hover:bg-violet-500/15 hover:border-violet-400/50 text-left transition-all cursor-pointer"
            >
              <Sparkles className="h-5 w-5 text-fuchsia-300 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-white">AI Creative Studio</p>
                <p className="text-xs text-violet-200/70">Buat latar 16:9 &amp; susunan ibadah otomatis</p>
              </div>
            </button>

            <button
              onClick={() => setActivePage('remote-controller')}
              className="flex items-center gap-3 p-3.5 rounded-xl border border-violet-400/20 bg-[#0D0822]/80 hover:bg-violet-500/15 hover:border-violet-400/50 text-left transition-all cursor-pointer"
            >
              <Smartphone className="h-5 w-5 text-cyan-300 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-white">Stage Display HP (LAN Wi-Fi)</p>
                <p className="text-xs text-violet-200/70">Tampilkan lirik &amp; rundown panggung di HP/Tablet &amp; Browser PC</p>
              </div>
            </button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Playlist &amp; Jadwal</CardTitle>
              <CardDescription>{playlist.length} item di antrean presentasi</CardDescription>
            </div>
            <Button size="sm" variant="ghost" onClick={() => setActivePage('worship-planner')}>
              Kelola
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {services.length === 0 ? (
              <p className="text-xs text-violet-200/70">Belum ada jadwal ibadah aktif.</p>
            ) : (
              services.map((srv) => (
                <div
                  key={srv.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-[#0D0822]/80 border border-violet-400/20"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{srv.title}</p>
                    <p className="text-xs text-violet-200/70">
                      {srv.serviceDate} · {srv.items.length} bagian
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setActivePage('worship-planner');
                      notify(`Membuka jadwal ${srv.title}`);
                    }}
                  >
                    <Play className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
