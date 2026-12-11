import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, RefreshCw, ShieldCheck, Smartphone, Trash2, Wifi } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { api } from '@/src/services/api';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import type { RemoteDevice } from '@/src/types';

export function RemoteControllerPage() {
  const { notify } = useWorshipStore();
  const [info, setInfo] = useState<{
    pairingCode: string;
    lanIps: string[];
    port: number;
    bindLocalOnly: boolean;
    enabled: boolean;
  } | null>(null);
  const [devices, setDevices] = useState<RemoteDevice[]>([]);

  const loadRemote = useCallback(async () => {
    const [rInfo, rDevs] = await Promise.all([api.getRemoteInfo(), api.getRemoteDevices()]);
    setInfo(rInfo);
    setDevices(rDevs);
  }, []);

  useEffect(() => {
    void loadRemote();
  }, [loadRemote]);

  const primaryLanUrl =
    info && info.lanIps.length > 0
      ? `http://${info.lanIps[0]}:${info.port}/?view=remote`
      : `${window.location.origin}/?view=remote`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 gw-glass-panel rounded-2xl px-5 py-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Remote Worship Controller (LAN Wi-Fi)
          </h1>
          <p className="text-xs text-violet-200/75 mt-0.5">
            Kendalikan slide, Take Live, Black/Clear Screen, media, dan volume dari Android/Tablet di jaringan Wi-Fi lokal tanpa internet
          </p>
        </div>

        <a
          href="/?view=remote"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 h-9 px-4 rounded-full gw-btn-live text-white text-sm font-medium whitespace-nowrap transition-all"
        >
          <Smartphone className="h-4 w-4" /> Buka Tampilan Remote
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Pairing & QR */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-violet-300" /> Kode Pairing &amp; Koneksi LAN
            </CardTitle>
            <CardDescription>
              Hanya perangkat dengan kode pairing yang dapat mengontrol presentasi
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-2xl bg-[#0D0822]/85 border border-violet-400/25 p-5 text-center space-y-3">
              <p className="text-xs text-violet-200/75 tracking-wider">KODE PAIRING 6 DIGIT</p>
              <p className="font-mono text-4xl font-bold tracking-[0.25em] text-violet-200 tabular-nums">
                {info?.pairingCode || '------'}
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  const res = await api.regeneratePairingCode();
                  setInfo((prev) => (prev ? { ...prev, pairingCode: res.pairingCode } : prev));
                  notify('Kode pairing baru dibuat.');
                }}
              >
                <RefreshCw className="h-3.5 w-3.5" /> Buat Kode Baru
              </Button>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-4 rounded-2xl bg-[#0D0822]/85 border border-violet-400/20 p-4">
              <div className="bg-white p-2 rounded-xl shrink-0">
                <QRCodeSVG value={`${window.location.origin}/?view=remote`} size={110} />
              </div>
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Wifi className="h-3.5 w-3.5 text-emerald-400" /> Alamat Server LAN Lokal
                </p>
                <p className="text-xs font-mono text-violet-200 break-all">{primaryLanUrl}</p>
                <p className="text-[11px] text-violet-200/70">
                  Mode Keamanan: {info?.bindLocalOnly ? 'Hanya Jaringan Lokal (LAN Terbatas)' : 'Terbuka'}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Authorized Devices */}
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Perangkat Terotorisasi ({devices.length})</CardTitle>
              <CardDescription>Cabut akses perangkat kapan saja jika tidak lagi bertugas</CardDescription>
            </div>
            <Button size="sm" variant="outline" onClick={() => void loadRemote()}>
              <RefreshCw className="h-3.5 w-3.5" /> Muat Ulang
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {devices.length === 0 ? (
              <p className="text-sm text-violet-200/70 py-8 text-center">
                Belum ada perangkat remote yang terhubung. Buka tautan Remote di HP/Tablet dan masukkan kode pairing 6 digit.
              </p>
            ) : (
              devices.map((dev) => (
                <div
                  key={dev.id}
                  className="rounded-xl border border-violet-400/20 bg-[#0D0822]/85 p-3.5 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-white">{dev.deviceName}</p>
                    <p className="text-xs text-violet-200/70 font-mono">
                      Aktif terakhir: {new Date(dev.lastSeen).toLocaleString('id-ID')}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={async () => {
                      await api.revokeRemoteDevice(dev.id);
                      await loadRemote();
                      notify(`Akses perangkat "${dev.deviceName}" dicabut.`);
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Cabut Akses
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
