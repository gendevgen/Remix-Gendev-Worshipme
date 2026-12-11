import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, RefreshCw, Smartphone, Wifi, Tv2, Send, Play, Pause, RotateCcw } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { api } from '@/src/services/api';
import { isTauriDesktop, openStageInExternalBrowser } from '@/src/services/platform';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Input } from '@/src/components/ui/input';

export function RemoteControllerPage() {
  const { stageState, updateStage, notify } = useWorshipStore();
  const [info, setInfo] = useState<{
    lanIps: string[];
    port: number;
    enabled: boolean;
  } | null>(null);
  const [msgDraft, setMsgDraft] = useState(stageState.stageMessage || '');
  const desktopMode = isTauriDesktop();

  const loadInfo = useCallback(async () => {
    const rInfo = await api.getRemoteInfo();
    setInfo(rInfo);
  }, []);

  useEffect(() => {
    void loadInfo();
  }, [loadInfo]);

  const port = info?.port || 3000;
  const primaryLanIp = info && info.lanIps.length > 0 ? info.lanIps[0] : '127.0.0.1';
  const primaryStageLanUrl = desktopMode
    ? `http://${primaryLanIp}:${port}/?view=stage`
    : info && info.lanIps.length > 0
    ? `http://${info.lanIps[0]}:${port}/?view=stage`
    : `${window.location.origin}/?view=stage`;

  const localStageBrowserUrl = desktopMode
    ? `http://127.0.0.1:${port}/?view=stage`
    : `${window.location.origin}/?view=stage`;

  const handleOpenBrowserStage = async () => {
    const res = await openStageInExternalBrowser(localStageBrowserUrl);
    notify(res.message);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 gw-glass-panel rounded-2xl px-5 py-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Stage Display HP &amp; Browser PC (LAN Wi-Fi)
          </h1>
          <p className="text-xs text-violet-200/75 mt-0.5">
            Tampilkan lirik live, rundown playlist (judul saja), dan lirik lengkap di browser PC atau HP/Tablet panggung tanpa instal server terpisah
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleOpenBrowserStage()}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-medium whitespace-nowrap transition-all cursor-pointer"
          >
            <Tv2 className="h-4 w-4" /> Buka Stage di Browser PC
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* QR Code & LAN URL for Stage */}
        <Card className="lg:col-span-6">
          <CardHeader className="flex flex-row items-start justify-between space-y-0 gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Smartphone className="h-5 w-5 text-cyan-300" /> QR Code Stage Display HP
              </CardTitle>
              <CardDescription className="mt-1">
                Scan dengan kamera HP/Tablet di panggung untuk melihat lirik live &amp; rundown secara nirkabel
              </CardDescription>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                await loadInfo();
                notify('Alamat IP Wi-Fi / LAN diperbarui.');
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" /> Cek IP
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col sm:flex-row items-center gap-4 rounded-2xl bg-[#0D0822]/85 border border-cyan-400/25 p-4 justify-center">
              <div className="bg-white p-2 rounded-xl shrink-0">
                <QRCodeSVG value={primaryStageLanUrl} size={130} />
              </div>
              <div className="space-y-2 min-w-0">
                <p className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Wifi className="h-3.5 w-3.5 text-cyan-400" /> URL Stage Display LAN (HP/Tablet)
                </p>
                <p className="text-xs font-mono text-cyan-200 break-all">{primaryStageLanUrl}</p>
                <p className="text-[11px] font-mono text-violet-300/80 break-all">
                  Browser PC: {localStageBrowserUrl}
                </p>
                <p className="text-[11px] text-violet-200/75 leading-relaxed">
                  Server Stage sudah tertanam langsung di aplikasi. Pastikan HP dan laptop terhubung ke Wi-Fi yang sama.
                </p>
                <button
                  type="button"
                  onClick={() => void handleOpenBrowserStage()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600/30 border border-cyan-400/40 text-cyan-200 hover:bg-cyan-600/50 text-xs font-semibold transition-colors mt-2 cursor-pointer"
                >
                  Buka Stage di Browser PC <ExternalLink className="h-3 w-3" />
                </button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Quick Stage Controls for Operator */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Tv2 className="h-5 w-5 text-violet-300" /> Kontrol Panggung &amp; Pesan Cepat
            </CardTitle>
            <CardDescription>
              Atur timer hitung mundur dan kirim catatan instan ke HP/Tablet pemusik
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-2xl bg-[#0D0822]/85 border border-violet-400/20 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">Countdown / Hitung Mundur</span>
                <span className="font-mono text-lg font-bold text-amber-400 tabular-nums">
                  {String(Math.floor(stageState.countdownSeconds / 60)).padStart(2, '0')}:
                  {String(stageState.countdownSeconds % 60).padStart(2, '0')}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant={stageState.countdownRunning ? 'destructive' : 'default'}
                  onClick={() => void updateStage({ countdownRunning: !stageState.countdownRunning })}
                >
                  {stageState.countdownRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {stageState.countdownRunning ? 'Jeda' : 'Mulai'}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void updateStage({ countdownSeconds: 300, countdownRunning: false })}
                >
                  05:00
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void updateStage({ countdownSeconds: 600, countdownRunning: false })}
                >
                  10:00
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void updateStage({ serviceTimerRunning: !stageState.serviceTimerRunning })}
                >
                  <RotateCcw className="h-3.5 w-3.5" /> {stageState.serviceTimerRunning ? 'Stop Timer' : 'Mulai Timer'}
                </Button>
              </div>
            </div>

            <div className="rounded-2xl bg-[#0D0822]/85 border border-violet-400/20 p-4 space-y-3">
              <p className="text-xs font-medium text-white">Kirim Pesan Cepat ke Panggung</p>
              <div className="flex gap-2">
                <Input
                  value={msgDraft}
                  onChange={(e) => setMsgDraft(e.target.value)}
                  placeholder="Mis. Ulangi Chorus sekali lagi..."
                  className="text-xs"
                />
                <Button
                  size="sm"
                  onClick={async () => {
                    await updateStage({ stageMessage: msgDraft });
                    notify('Pesan panggung dikirim ke HP/Tablet.');
                  }}
                >
                  <Send className="h-3.5 w-3.5" /> Kirim
                </Button>
                {stageState.stageMessage && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      setMsgDraft('');
                      await updateStage({ stageMessage: '' });
                      notify('Pesan panggung dihapus.');
                    }}
                  >
                    Hapus
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
