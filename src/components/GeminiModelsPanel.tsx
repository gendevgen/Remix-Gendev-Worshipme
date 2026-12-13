import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Cpu, FolderOpen, Loader2, PlugZap, RefreshCw, Search, ShieldCheck, Sparkles, XCircle } from 'lucide-react';
import { api } from '@/src/services/api';
import { isTauriDesktop } from '@/src/services/platform';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Input } from '@/src/components/ui/input';
import type { GeminiConnectionTestResponse, GeminiModelInfo, PersonalGeminiStatusInfo } from '@/src/types';

interface GeminiModelsPanelProps {
  compact?: boolean;
  onModelChanged?: (modelId: string) => void;
}

export function GeminiModelsPanel({ compact = false, onModelChanged }: GeminiModelsPanelProps) {
  const { notify } = useWorshipStore();
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState(false);
  const [openingFolder, setOpeningFolder] = useState(false);
  const [testResult, setTestResult] = useState<GeminiConnectionTestResponse | null>(null);
  const [savingModel, setSavingModel] = useState<string | null>(null);
  const [configured, setConfigured] = useState(false);
  const [personalGemini, setPersonalGemini] = useState<PersonalGeminiStatusInfo | null>(null);
  const [source, setSource] = useState<'live' | 'catalog'>('catalog');
  const [activeModel, setActiveModel] = useState('gemini-4-hydrogen');
  const [models, setModels] = useState<GeminiModelInfo[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filterText, setFilterText] = useState('');
  const [onlyTextModels, setOnlyTextModels] = useState(true);

  const loadModels = useCallback(async (showToast = false) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.getGeminiModels();
      setConfigured(res.configured);
      setPersonalGemini(res.personalGemini ?? null);
      setSource(res.source || (res.configured ? 'live' : 'catalog'));
      setActiveModel(res.activeModel || 'gemini-4-hydrogen');
      setModels(res.models || []);
      setMessage(res.message || null);
      if (showToast) {
        notify(`Status AI & ${(res.models || []).length} model gratis berhasil diperbarui.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat daftar model Gemini AI gratis.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadModels(false);
  }, [loadModels]);

  const handleOpenConfigFolder = async () => {
    setOpeningFolder(true);
    try {
      let targetDir = personalGemini?.rootDir || '';
      if (!targetDir) {
        const storage = await api.getStorageStatus();
        targetDir = storage.defaults.rootDir;
      }
      if (!targetDir) {
        notify('Folder konfigurasi PC tersedia di C:\\Users\\Public\\Documents\\GENDEV WORSHIPME.');
        return;
      }
      const res = await api.openStorageFolder(targetDir);
      if (res.openedExternally) {
        notify(`Folder konfigurasi dibuka: ${res.resolvedPath || targetDir}`);
      } else {
        notify(`Lokasi file gemini-personal.key di PC: ${targetDir}`);
      }
    } catch {
      notify('Lokasi konfigurasi PC: C:\\Users\\Public\\Documents\\GENDEV WORSHIPME\\gemini-personal.key');
    } finally {
      setOpeningFolder(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setErrorMsg(null);
    setTestResult(null);
    try {
      const res = await api.testGeminiConnection(activeModel);
      setTestResult(res);
      if (res.personalGemini) {
        setPersonalGemini(res.personalGemini);
      }
      notify(res.message);
      await loadModels(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Tes koneksi Gemini AI gagal.';
      setTestResult({
        ok: false,
        configured,
        activeModel,
        latencyMs: 0,
        message: msg,
      });
      setErrorMsg(msg);
      notify(msg);
    } finally {
      setTesting(false);
    }
  };

  const filteredModels = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return models.filter((m) => {
      if (onlyTextModels && !m.supportsGenerateContent) return false;
      if (!q) return true;
      return (
        m.id.toLowerCase().includes(q) ||
        m.displayName.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.supportedActions.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [filterText, models, onlyTextModels]);

  const handleSelectModel = async (modelId: string) => {
    setSavingModel(modelId);
    setErrorMsg(null);
    try {
      const res = await api.setActiveGeminiModel(modelId);
      setActiveModel(res.activeModel);
      setTestResult(null);
      onModelChanged?.(res.activeModel);
      notify(`Model AI gratis aktif diubah ke ${res.activeModel}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memilih model Gemini gratis.';
      setErrorMsg(msg);
      notify(msg);
    } finally {
      setSavingModel(null);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Sparkles className="h-4 w-4 text-emerald-500 shrink-0" />
              Model Google Gemini AI Gratis (Free Tier)
            </CardTitle>
            <CardDescription className="mt-0.5">
              Khusus model Gemini gratis yang didukung tanpa biaya berlangganan — klik Update Model untuk menyinkronkan daftar terbaru
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="live"
              disabled={testing || loading}
              onClick={() => void handleTestConnection()}
              className="whitespace-nowrap"
            >
              {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlugZap className="h-3.5 w-3.5" />}
              Tes Koneksi
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loading || testing}
              onClick={() => void loadModels(true)}
              className="whitespace-nowrap"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Update Model Gratis
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 text-xs">
        <div className="rounded-xl border border-violet-400/20 bg-[#0D0822]/85 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Cpu className="h-4 w-4 text-emerald-400 shrink-0" />
            <span className="text-violet-200/80">Model Gratis Aktif:</span>
            <code className="font-mono font-semibold text-violet-200 truncate">
              {activeModel}
            </code>
          </div>
          <span className="text-[11px] text-violet-300/70 tabular-nums">
            {models.length} model gratis didukung ({source === 'live' ? 'Sinkron Live' : 'Katalog Bawaan'})
          </span>
        </div>

        {testResult && (
          <div
            className={`rounded-xl border px-3 py-2.5 flex items-start gap-2 leading-relaxed ${
              testResult.ok
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
            }`}
          >
            {testResult.ok ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <p className="font-semibold">
                {testResult.ok ? 'Koneksi Model Gratis Terhubung' : 'Status Koneksi Server AI'}
              </p>
              <p className="text-[11px] opacity-90">{testResult.message}</p>
            </div>
          </div>
        )}

        {errorMsg && !testResult && (
          <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-rose-200">
            {errorMsg}
          </div>
        )}

        {!loading && message && !testResult && (
          <div className="rounded-xl border border-violet-400/20 bg-[#0D0822]/85 px-3 py-2 text-[11px] text-violet-200/80 leading-relaxed">
            {message}
          </div>
        )}

        {/* Google Gemini Status Card (Zero Key Input UI) */}
        <div className="rounded-xl border border-violet-400/25 bg-[#0D0822]/90 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-white">
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Engine Khusus Google Gemini AI (Fast Streaming)</span>
            </div>
            <span
              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                configured || personalGemini?.configured
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-violet-400/35 bg-violet-500/15 text-violet-200'
              }`}
            >
              {personalGemini?.configured
                ? 'Gemini Pribadi Laptop Aktif'
                : configured
                  ? 'Google Gemini Terhubung'
                  : 'Google Gemini Siap'}
            </span>
          </div>

          <div className="space-y-1 text-[11px] text-violet-200/80 leading-relaxed">
            <p>
              <strong className="text-white">Model Aktif Khusus Gemini:</strong> Semua model non-Gemini (Ollama &amp; pihak ketiga) telah dihapus agar koneksi lebih stabil dan respon chat jauh lebih cepat dengan streaming real-time.
            </p>
            <p>
              <strong className="text-white">Kunci Direktori PC (Tanpa Login Google):</strong>{' '}
              {personalGemini?.configured ? (
                <span className="text-emerald-300 font-medium">
                  Terhubung aman melalui konfigurasi Google Gemini di direktori PC ({personalGemini.source === 'os_keyring' ? 'OS Keyring' : 'gemini-personal.key'}).
                </span>
              ) : isTauriDesktop() ? (
                <span>
                  Chatbot AI membaca kunci API Gemini langsung dari file <code className="font-mono text-violet-100">gemini-personal.key</code> di folder <code className="font-mono text-violet-100">C:\Users\Public\Documents\GENDEV WORSHIPME</code> tanpa perlu login akun Google.
                </span>
              ) : (
                <span>
                  Berjalan otomatis via file kunci direktori PC (<code className="font-mono text-violet-100">gemini-personal.key</code> / <code className="font-mono text-violet-100">.env</code>) atau server proxy Gemini dengan streaming langsung tanpa login Google.
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {isTauriDesktop() && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={openingFolder}
                onClick={() => void handleOpenConfigFolder()}
                className="h-7 px-2.5 text-[11px] whitespace-nowrap"
              >
                {openingFolder ? <Loader2 className="h-3 w-3 animate-spin" /> : <FolderOpen className="h-3 w-3" />}
                Buka Folder Konfigurasi Laptop
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={loading || testing}
              onClick={() => void loadModels(true)}
              className="h-7 px-2.5 text-[11px] whitespace-nowrap"
            >
              {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
              Cek Ulang Status Gemini
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="h-3.5 w-3.5 text-violet-300/70 absolute left-2.5 top-2.5" />
            <Input
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Cari model Gemini (mis. gemini-4-hydrogen, gemini-3.5-flash-lite)..."
              className="pl-8 h-8 text-xs"
            />
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-violet-400/20 p-0.5 bg-[#0D0822]/85">
            <button
              type="button"
              onClick={() => setOnlyTextModels(true)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                onlyTextModels
                  ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white'
                  : 'text-violet-200/75 hover:text-white'
              }`}
            >
              Chat &amp; Teks ({models.filter((m) => m.supportsGenerateContent).length})
            </button>
            <button
              type="button"
              onClick={() => setOnlyTextModels(false)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                !onlyTextModels
                  ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white'
                  : 'text-violet-200/75 hover:text-white'
              }`}
            >
              Semua Gemini ({models.length})
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-violet-200/75">
            <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
            Memperbarui daftar model Gemini AI gratis...
          </div>
        ) : filteredModels.length === 0 ? (
          <p className="py-6 text-center text-violet-200/70">
            Tidak ada model gratis yang cocok dengan filter &quot;{filterText}&quot;.
          </p>
        ) : (
          <div
            className={`grid grid-cols-1 ${compact ? '' : 'md:grid-cols-2'} gap-2.5 overflow-y-auto pr-1 ${
              compact ? 'max-h-[280px]' : 'max-h-[380px]'
            }`}
          >
            {filteredModels.map((m) => {
              const isActive = m.id === activeModel;
              const isSaving = savingModel === m.id;
              return (
                <div
                  key={m.id}
                  className={`rounded-xl border p-3 flex flex-col justify-between gap-2 transition-colors ${
                    isActive
                      ? 'border-violet-400/60 bg-violet-500/20 shadow-[0_0_14px_rgba(139,92,246,0.28)]'
                      : 'border-violet-400/15 bg-[#0D0822]/80 hover:border-violet-400/35'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate">
                          {m.displayName}
                        </p>
                        <p className="font-mono text-[11px] text-violet-300 truncate">
                          {m.id}
                        </p>
                      </div>
                      {isActive ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400 shrink-0">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Aktif
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-emerald-400 shrink-0">
                          Gratis
                        </span>
                      )}
                    </div>
                    {m.description && (
                      <p className="text-[11px] text-violet-200/70 line-clamp-2 leading-relaxed">
                        {m.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-violet-400/15">
                    <div className="flex flex-wrap items-center gap-1 text-[10px] text-violet-300/70 font-mono">
                      {m.inputTokenLimit ? <span>In {(m.inputTokenLimit / 1000).toFixed(0)}k</span> : null}
                      {m.outputTokenLimit ? <span>· Out {(m.outputTokenLimit / 1000).toFixed(0)}k</span> : null}
                      {m.supportedActions.length > 0 && (
                        <span>· {m.supportedActions.slice(0, 2).join(', ')}</span>
                      )}
                    </div>
                    {m.supportsGenerateContent && !isActive && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={Boolean(savingModel)}
                        onClick={() => void handleSelectModel(m.id)}
                        className="h-7 px-2.5 text-[11px] whitespace-nowrap"
                      >
                        {isSaving ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                        Gunakan Model
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
