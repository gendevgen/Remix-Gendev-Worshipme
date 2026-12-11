import React, { useState } from 'react';
import { ExternalLink, Pause, Play, RotateCcw, Send, Tv2 } from 'lucide-react';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { StageDisplayCanvas } from '@/src/pages/StageDisplayView';
import { openOutputWindow } from '@/src/services/outputWindowManager';
import { openStageInExternalBrowser } from '@/src/services/platform';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Switch } from '@/src/components/ui/controls';
import { Input } from '@/src/components/ui/input';

export function StageDisplayPage() {
  const { stageState, updateStage, settings, notify } = useWorshipStore();
  const [countdownMins, setCountdownMins] = useState(5);
  const [msgDraft, setMsgDraft] = useState(stageState.stageMessage || '');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 gw-glass-panel rounded-2xl px-5 py-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Stage Display Control
          </h1>
          <p className="text-xs text-violet-200/75 mt-0.5">
            Layar khusus Worship Leader &amp; Tim Pelayanan: Daftar playlist, lirik saat ini, lirik lengkap, timer &amp; catatan
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              const res = await openStageInExternalBrowser();
              notify(res.message);
            }}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-medium whitespace-nowrap cursor-pointer transition-all"
          >
            <ExternalLink className="h-4 w-4" /> Buka di Browser PC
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
            className="inline-flex items-center gap-2 h-9 px-4 rounded-full gw-btn-live text-white text-sm font-medium whitespace-nowrap cursor-pointer transition-all"
          >
            <Tv2 className="h-4 w-4" /> Buka Stage Display Monitor
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Countdown Ibadah</CardTitle>
            <CardDescription>Tampil di Stage Display sebelum ibadah dimulai</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2">
              <Input
                type="number"
                min={1}
                max={120}
                value={countdownMins}
                onChange={(e) => setCountdownMins(Number(e.target.value))}
                className="w-24 font-mono"
              />
              <Button
                variant="outline"
                onClick={() =>
                  void updateStage({
                    countdownSeconds: Math.max(1, countdownMins) * 60,
                    countdownRunning: false,
                  })
                }
              >
                Set Menit
              </Button>
              <Button
                variant={stageState.countdownRunning ? 'destructive' : 'live'}
                onClick={() => void updateStage({ countdownRunning: !stageState.countdownRunning })}
              >
                {stageState.countdownRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </Button>
            </div>
            <Input
              value={stageState.countdownLabel}
              onChange={(e) => void updateStage({ countdownLabel: e.target.value })}
              placeholder="Label Countdown"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Service Timer &amp; Elemen</CardTitle>
            <CardDescription>Penghitung durasi ibadah berjalan</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-2">
              <Button
                variant={stageState.serviceTimerRunning ? 'destructive' : 'default'}
                onClick={() => void updateStage({ serviceTimerRunning: !stageState.serviceTimerRunning })}
              >
                {stageState.serviceTimerRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {stageState.serviceTimerRunning ? 'Jeda Timer' : 'Mulai Timer'}
              </Button>
              <Button
                variant="outline"
                onClick={() => void updateStage({ serviceTimerSeconds: 0, serviceTimerRunning: false })}
              >
                <RotateCcw className="h-4 w-4" /> Reset
              </Button>
            </div>

            <div className="flex flex-wrap gap-4 text-xs text-violet-100 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <Switch
                  checked={stageState.showClock}
                  onCheckedChange={(v) => void updateStage({ showClock: v })}
                />
                Jam Lokal
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <Switch
                  checked={stageState.showNextSlide}
                  onCheckedChange={(v) => void updateStage({ showNextSlide: v })}
                />
                Slide Berikutnya
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <Switch
                  checked={stageState.showNotes}
                  onCheckedChange={(v) => void updateStage({ showNotes: v })}
                />
                Catatan Operator
              </label>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Pesan Cepat ke Panggung</CardTitle>
            <CardDescription>Tampil instan untuk WL/Pemusik (tidak tampil di jemaat)</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input
              value={msgDraft}
              onChange={(e) => setMsgDraft(e.target.value)}
              placeholder="Mis. Ulangi Chorus 2x atau Mic 2 siap..."
            />
            <div className="flex gap-2">
              <Button
                className="flex-1"
                onClick={async () => {
                  await updateStage({ stageMessage: msgDraft });
                  notify('Pesan panggung dikirim.');
                }}
              >
                <Send className="h-3.5 w-3.5" /> Kirim Pesan
              </Button>
              <Button
                variant="outline"
                onClick={async () => {
                  setMsgDraft('');
                  await updateStage({ stageMessage: '' });
                }}
              >
                Hapus
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Live Preview of Stage Display */}
      <StageDisplayCanvas />
    </div>
  );
}
