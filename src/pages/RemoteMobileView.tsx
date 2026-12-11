import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Lock,
  MonitorOff,
  Play,
  Pause,
  Send,
  ShieldCheck,
  Sparkles,
  Volume2,
  EyeOff,
} from 'lucide-react';
import { api } from '@/src/services/api';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Slider } from '@/src/components/ui/controls';

export function RemoteMobileView() {
  const { liveState, playlist } = useWorshipStore();
  const [pairingCode, setPairingCode] = useState('');
  const [deviceName, setDeviceName] = useState('HP Operator Ibadah');
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handlePair = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.pairRemoteDevice(pairingCode, deviceName);
      setToken(res.token);
      setStatusMsg(`Terhubung sebagai ${res.deviceName}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal melakukan pairing.');
    }
  };

  const runCmd = async (action: string, payload?: unknown) => {
    if (!token) return;
    setError(null);
    try {
      await api.sendRemoteCommand(token, action, payload);
      setStatusMsg(`Perintah ${action} terkirim`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Perintah ditolak');
    }
  };

  if (!token) {
    return (
      <div className="min-h-screen gw-cosmic-bg text-slate-100 flex items-center justify-center p-5">
        <form
          onSubmit={handlePair}
          className="w-full max-w-sm rounded-2xl gw-glass-panel p-6 space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-6 w-6 text-violet-300" />
            <div>
              <h1 className="font-display text-lg font-bold text-white">GENDEV WORSHIPME</h1>
              <p className="text-xs text-violet-200/75">Remote Worship Controller (LAN Wi-Fi)</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-violet-100">Nama Perangkat</label>
            <Input value={deviceName} onChange={(e) => setDeviceName(e.target.value)} required />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-violet-100">Kode Pairing 6 Digit</label>
            <Input
              value={pairingCode}
              onChange={(e) => setPairingCode(e.target.value)}
              placeholder="Contoh: 482910"
              maxLength={6}
              className="font-mono text-center text-lg tracking-widest"
              required
            />
          </div>

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <Button type="submit" className="w-full" variant="live">
            Hubungkan ke Operator
          </Button>
        </form>
      </div>
    );
  }

  const currentSlide = liveState.item?.slides?.[liveState.slideIndex];

  return (
    <div className="min-h-screen gw-cosmic-bg text-slate-100 p-4 max-w-md mx-auto flex flex-col gap-4">
      <div className="flex items-center justify-between gw-glass-panel rounded-2xl px-4 py-3">
        <div>
          <h1 className="font-display text-base font-bold text-white">Remote Worship Controller</h1>
          <p className="text-xs text-violet-200/75">{statusMsg || 'Terkoneksi lewat LAN lokal'}</p>
        </div>
        <Button size="sm" variant="outline" onClick={() => setToken(null)}>
          Putus
        </Button>
      </div>

      {error && <p className="text-xs text-rose-300 bg-rose-950/50 border border-rose-500/40 rounded-xl p-2.5">{error}</p>}

      {/* Active Live Info */}
      <div className="rounded-2xl gw-glass-panel p-4 space-y-2">
        <div className="flex items-center justify-between text-xs text-violet-200/75">
          <span>TAYANG SAAT INI</span>
          <span className="font-mono tabular-nums">
            Slide {liveState.item ? liveState.slideIndex + 1 : 0}/{liveState.item?.slides?.length ?? 0}
          </span>
        </div>
        <p className="font-display font-semibold text-base text-white">
          {liveState.item?.title || 'Belum ada item aktif'}
        </p>
        <p className="text-sm text-violet-50 bg-[#0D0822]/85 border border-violet-400/20 rounded-xl p-3 min-h-[68px] whitespace-pre-line">
          {currentSlide?.text || 'Tekan Take Live atau pilih item playlist di bawah.'}
        </p>
      </div>

      {/* Slide Navigation */}
      <div className="grid grid-cols-2 gap-3">
        <Button size="lg" variant="secondary" className="h-14 text-base" onClick={() => runCmd('prev_slide')}>
          <ChevronLeft className="h-5 w-5" /> Previous
        </Button>
        <Button size="lg" variant="live" className="h-14 text-base" onClick={() => runCmd('next_slide')}>
          Next <ChevronRight className="h-5 w-5" />
        </Button>
      </div>

      {/* Screen & Media Controls */}
      <div className="grid grid-cols-3 gap-2">
        <Button variant="default" className="h-11" onClick={() => runCmd('take_live')}>
          <Send className="h-4 w-4" /> Take Live
        </Button>
        <Button
          variant={liveState.isBlackScreen ? 'destructive' : 'outline'}
          className="h-11"
          onClick={() => runCmd('toggle_black')}
        >
          <MonitorOff className="h-4 w-4" /> Black
        </Button>
        <Button
          variant={liveState.isClearScreen ? 'cyan' : 'outline'}
          className="h-11"
          onClick={() => runCmd('toggle_clear')}
        >
          <EyeOff className="h-4 w-4" /> Clear
        </Button>
      </div>

      {/* Media & Volume */}
      <div className="rounded-2xl gw-glass-panel p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-violet-100 flex items-center gap-1.5">
            <Volume2 className="h-4 w-4 text-violet-300" /> Volume &amp; Media
          </span>
          <Button size="sm" variant="secondary" onClick={() => runCmd('media_play_pause')}>
            {liveState.mediaIsPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {liveState.mediaIsPlaying ? 'Pause' : 'Play'}
          </Button>
        </div>
        <Slider
          value={[Math.round((liveState.mediaVolume ?? 1) * 100)]}
          max={100}
          step={2}
          onValueChange={(v) => runCmd('set_volume', { volume: (v[0] ?? 100) / 100 })}
        />
      </div>

      {/* Playlist Navigator */}
      <div className="rounded-2xl gw-glass-panel p-4 space-y-2 flex-1">
        <p className="text-xs font-medium text-violet-200/75">Navigasi Playlist</p>
        <div className="space-y-1.5 max-h-56 overflow-y-auto">
          {playlist.map((item) => (
            <button
              key={item.id}
              onClick={() => runCmd('select_playlist_item', { itemId: item.id })}
              className={`w-full text-left px-3 py-2.5 rounded-xl text-sm transition-all flex items-center justify-between cursor-pointer ${
                liveState.item?.id === item.id
                  ? 'gw-pill-active border border-violet-400/60 text-white'
                  : 'bg-[#0D0822]/80 border border-violet-400/15 hover:border-violet-400/40 text-violet-100'
              }`}
            >
              <span className="truncate">{item.title}</span>
              <span className="text-xs text-violet-300/75 ml-2 shrink-0">{item.slides.length} slide</span>
            </button>
          ))}
        </div>
      </div>

      {liveState.isLiveLocked && (
        <div className="flex items-center justify-center gap-2 text-xs text-amber-300 py-1">
          <Lock className="h-3.5 w-3.5" /> Live Lock aktif di Operator
        </div>
      )}
    </div>
  );
}
