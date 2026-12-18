import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  Archive,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FolderCheck,
  FolderOpen,
  FolderSearch,
  HardDrive,
  Image as ImageIcon,
  Laptop,
  Maximize2,
  MessageSquare,
  Monitor,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '@/src/services/api';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import {
  getAvailableMonitors,
  getDisplayEnvironmentInfo,
  isTauriDesktop,
  type DisplayEnvironmentInfo,
  type DisplayMonitorInfo,
  type StorageFolderStat,
  type StoragePathsInfo,
} from '@/src/services/platform';
import {
  closeOutputWindow,
  isOutputWindowOpen,
  openOutputWindow,
  subscribeOutputWindowStatus,
} from '@/src/services/outputWindowManager';
import { GeminiModelsPanel } from '@/src/components/GeminiModelsPanel';
import { SlideCanvas } from '@/src/components/SlideCanvas';
import {
  buildBibleThemePreviewGradient,
  DEFAULT_BIBLE_TYPOGRAPHY,
  DEFAULT_LOGO_CONFIG,
  MOTION_BACKDROP_PRESETS,
  MOTION_LYRIC_LAYOUT_OPTIONS,
  TEXT_ANIMATION_OPTIONS,
  TEXT_EFFECT_OPTIONS,
  WORSHIP_FONT_OPTIONS,
} from '@/src/utils/worshipThemes';
import {
  listAllPersistentMediaRecords,
  savePersistentMediaFromFile,
} from '@/src/utils/persistentMediaDb';
import {
  createPortableBackupArchive,
  formatBackupBytes,
  inspectPortableBackupFile,
  restorePortableBackupFile,
  type BackupProgressInfo,
  type BackupRestoreMode,
  type PortableBackupSummary,
} from '@/src/utils/portableBackup';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Slider, Switch } from '@/src/components/ui/controls';
import { Input } from '@/src/components/ui/input';
import type {
  AppSettings,
  BibleThemePreset,
  BibleTypographyConfig,
  BibleVersion,
  LogoScreenConfig,
  LyricsDisplayMode,
  MotionBackdropPreset,
  MotionLyricLayout,
  SlideTransition,
  TextEffectStyle,
  TextEntranceAnimation,
  TypographyConfig,
} from '@/src/types';

const SAMPLE_SONG_SLIDE = {
  id: 'settings-song-preview',
  label: 'Preview Lirik',
  sectionType: 'chorus' as const,
  text: 'YESUS KAU\nKEKUATAN\nDI HIDUPKU',
  lines: ['YESUS KAU', 'KEKUATAN', 'DI HIDUPKU'],
};

const SAMPLE_BIBLE_SLIDE = {
  id: 'settings-bible-preview',
  label: 'Yohanes 3:16',
  sectionType: 'scripture' as const,
  text: '16. Karena begitu besar kasih Allah akan dunia ini, sehingga Ia telah mengaruniakan Anak-Nya yang tunggal, supaya setiap orang yang percaya kepada-Nya tidak binasa, melainkan beroleh hidup yang kekal.',
  lines: [
    '16. Karena begitu besar kasih Allah akan dunia ini, sehingga Ia telah mengaruniakan Anak-Nya yang tunggal, supaya setiap orang yang percaya kepada-Nya tidak binasa, melainkan beroleh hidup yang kekal.',
  ],
  reference: 'Yohanes 3:16',
  bibleVersion: 'TB',
};

const SAMPLE_BIBLE_SLIDES = [
  {
    id: 'settings-bible-preview-short',
    label: 'Yohanes 3:15',
    sectionType: 'scripture' as const,
    text: '15. supaya setiap orang yang percaya kepada-Nya beroleh hidup yang kekal.',
    lines: ['15. supaya setiap orang yang percaya kepada-Nya beroleh hidup yang kekal.'],
    reference: 'Yohanes 3:15',
    bibleVersion: 'TB',
  },
  SAMPLE_BIBLE_SLIDE,
];

export function SettingsPage() {
  const {
    settings,
    updateSettings,
    setActivePage,
    notify,
    themes,
    defaultTheme,
    applyThemeToAllSongs,
    updateGlobalTypography,
    updateLogoConfig,
    updateBibleTypography,
    bibleThemes,
    saveBibleTheme,
    deleteBibleTheme,
    resetBuiltInBibleTheme,
    requestedSettingsSection,
    clearRequestedSettingsSection,
    autoSaveEnabled,
    setAutoSaveEnabled,
    refreshAllState,
    safeLiveGuardActive,
    pushPreviewStyleToLive,
    activateSafeLiveOverride,
  } = useWorshipStore();
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [monitors, setMonitors] = useState<DisplayMonitorInfo[]>([]);
  const [displayEnv, setDisplayEnv] = useState<DisplayEnvironmentInfo | null>(null);
  const [versions, setVersions] = useState<BibleVersion[]>([]);
  const [projectorOpen, setProjectorOpen] = useState(false);
  const [songAnimNonce, setSongAnimNonce] = useState(0);
  const [bibleAnimNonce, setBibleAnimNonce] = useState(0);
  const [bibleSampleIdx, setBibleSampleIdx] = useState<0 | 1>(1);
  const [editingBibleTheme, setEditingBibleTheme] = useState<{
    id: string;
    name: string;
    description: string;
    isBuiltIn: boolean;
    isNew: boolean;
  } | null>(null);
  const [uploadingLogoAsset, setUploadingLogoAsset] = useState(false);
  const [storageStatus, setStorageStatus] = useState<{
    defaults: StoragePathsInfo;
    active: AppSettings['storage'];
    folders: StorageFolderStat[];
    totalFiles: number;
    totalBytes: number;
    platform: 'windows-public-docs' | 'local-server';
  } | null>(null);
  const [storageBusy, setStorageBusy] = useState(false);
  const [includeMediaInBackup, setIncludeMediaInBackup] = useState(true);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupProgress, setBackupProgress] = useState<BackupProgressInfo | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [currentLaptopStats, setCurrentLaptopStats] = useState<{
    songs: number;
    media: number;
    services: number;
    playlist: number;
    customThemes: number;
    idbCount: number;
    idbBytes: number;
  } | null>(null);
  const [pendingRestoreFile, setPendingRestoreFile] = useState<File | null>(null);
  const [pendingRestoreSummary, setPendingRestoreSummary] = useState<PortableBackupSummary | null>(null);
  const [restoreMode, setRestoreMode] = useState<BackupRestoreMode>('replace');
  const [restoreCompleteInfo, setRestoreCompleteInfo] = useState<{
    summary: PortableBackupSummary;
    restoredAssets: number;
    mode: BackupRestoreMode;
  } | null>(null);
  const desktopMode = isTauriDesktop();
  const [activeSection, setActiveSection] = useState<
    | 'general'
    | 'theme_text'
    | 'bible_style'
    | 'logo_screen'
    | 'ai_gemini'
    | 'display'
    | 'bible_voice'
    | 'media_storage'
    | 'network_shortcuts'
    | 'backup'
  >('theme_text');

  const selectCls =
    'w-full h-9 rounded-xl border border-violet-400/25 bg-[#0D0822]/90 text-white px-3 text-xs mt-1 outline-none focus:border-violet-400';
  const inlineSelectCls =
    'h-9 rounded-full border border-violet-400/25 bg-[#0D0822]/90 text-white px-3.5 text-xs outline-none focus:border-violet-400';

  const loadStorageInfo = async () => {
    try {
      const st = await api.getStorageStatus();
      setStorageStatus(st);
    } catch {
      // Ignore transient storage inspection failure
    }
  };

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  useEffect(() => {
    if (requestedSettingsSection) {
      setActiveSection(requestedSettingsSection as typeof activeSection);
      clearRequestedSettingsSection();
    }
  }, [clearRequestedSettingsSection, requestedSettingsSection]);

  useEffect(() => {
    getAvailableMonitors().then(setMonitors).catch(() => {});
    getDisplayEnvironmentInfo().then(setDisplayEnv).catch(() => {});
    api.getBibleVersions().then(setVersions).catch(() => {});
    void loadStorageInfo();
    const unsub = subscribeOutputWindowStatus((snap) => {
      if (!desktopMode) setProjectorOpen(snap.projectorOpen);
    });
    if (desktopMode) {
      isOutputWindowOpen('projector').then(setProjectorOpen).catch(() => {});
    }
    return unsub;
  }, [desktopMode]);

  const activeBibleTyp: BibleTypographyConfig = {
    ...DEFAULT_BIBLE_TYPOGRAPHY,
    ...(draft.bibleTypography || {}),
  };

  const activeLogoCfg: LogoScreenConfig = {
    ...DEFAULT_LOGO_CONFIG,
    ...(draft.logo || {}),
    title: draft.logo?.title ?? draft.general.churchName ?? DEFAULT_LOGO_CONFIG.title,
  };

  const patchDefaultTypography = (patch: Partial<TypographyConfig>) => {
    const nextTyp = { ...draft.typography, ...patch };
    const nextDraft = { ...draft, typography: nextTyp };
    setDraft(nextDraft);
    if (autoSaveEnabled) {
      void updateGlobalTypography(patch, { syncLive: true });
    }
  };

  const patchBibleTyp = (patch: Partial<BibleTypographyConfig>) => {
    const nextBibleTyp = { ...activeBibleTyp, ...patch };
    setDraft((prev) => ({ ...prev, bibleTypography: nextBibleTyp }));
    if (autoSaveEnabled) {
      void updateBibleTypography(nextBibleTyp);
    }
  };

  const patchLogoCfg = (patch: Partial<LogoScreenConfig>) => {
    const nextLogo = { ...activeLogoCfg, ...patch };
    setDraft((prev) => ({
      ...prev,
      logo: nextLogo,
      general: { ...prev.general, churchName: nextLogo.title || prev.general.churchName },
    }));
    if (autoSaveEnabled) {
      void updateLogoConfig(nextLogo);
    }
  };

  const handleUploadLogoFile = async (e: React.ChangeEvent<HTMLInputElement>, field: 'logoImageUrl' | 'backgroundUrl') => {
    const file = e.target.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    setUploadingLogoAsset(true);
    try {
      const id = `logo-${field}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const saved = await savePersistentMediaFromFile(file, id);
      if (field === 'logoImageUrl') {
        patchLogoCfg({ logoImageUrl: saved.ref, showLogoImage: true });
      } else {
        patchLogoCfg({ backgroundUrl: saved.ref });
      }
      notify('Gambar layar Logo disimpan permanen.');
    } catch {
      notify('Gagal menyimpan file gambar.');
    } finally {
      setUploadingLogoAsset(false);
    }
  };

  useEffect(() => {
    if (activeSection !== 'backup') return;
    let active = true;
    void (async () => {
      try {
        const [songs, media, services, pres, idbRecords] = await Promise.all([
          api.getSongs().catch(() => []),
          api.getMedia().catch(() => []),
          api.getServices().catch(() => []),
          api.getPresentationState().catch(() => null),
          listAllPersistentMediaRecords().catch(() => []),
        ]);
        if (!active) return;
        setCurrentLaptopStats({
          songs: Array.isArray(songs) ? songs.length : 0,
          media: Array.isArray(media) ? media.length : 0,
          services: Array.isArray(services) ? services.length : 0,
          playlist: Array.isArray(pres?.playlist) ? pres.playlist.length : 0,
          customThemes: Array.isArray(settings.customThemes) ? settings.customThemes.length : 0,
          idbCount: idbRecords.length,
          idbBytes: idbRecords.reduce((acc, r) => acc + (Number(r.size) || 0), 0),
        });
      } catch {
        // Ignore transient stats lookup error
      }
    })();
    return () => {
      active = false;
    };
  }, [activeSection, settings.customThemes]);

  const handleSave = async () => {
    await updateSettings(draft);
    notify('Semua pengaturan berhasil disimpan permanen.');
  };

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  const handleExportPortableArchive = async (includeMediaOverride?: boolean) => {
    const includeMedia =
      typeof includeMediaOverride === 'boolean' ? includeMediaOverride : includeMediaInBackup;
    setBackupBusy(true);
    setBackupError(null);
    setBackupProgress({ phase: 'collecting', percent: 5, detail: 'Menyiapkan paket migrasi...' });
    try {
      const { blob, filename, manifest } = await createPortableBackupArchive({
        includeMediaAssets: includeMedia,
        onProgress: (info) => setBackupProgress(info),
      });
      triggerBlobDownload(blob, filename);
      const skippedNote =
        manifest.summary.skippedAssetCount && manifest.summary.skippedAssetCount > 0
          ? ` (${manifest.summary.skippedAssetCount} file lokal dilewati karena tidak terbaca)`
          : '';
      notify(
        `Paket migrasi (${manifest.summary.songCount} lagu, ${manifest.summary.customThemeCount} tema kustom, ${manifest.summary.assetFileCount} file media) berhasil diunduh.${skippedNote}`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat paket backup migrasi.';
      setBackupError(msg);
      notify(msg);
    } finally {
      setBackupBusy(false);
    }
  };

  const handleExportBackupJson = async () => {
    setBackupBusy(true);
    setBackupError(null);
    try {
      const data = await api.exportBackup({ compact: true });
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      triggerBlobDownload(blob, `gendev-worshipme-backup-${new Date().toISOString().slice(0, 10)}.json`);
      notify('Backup ringkas (.json) berhasil diunduh.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengekspor backup JSON.';
      setBackupError(msg);
      notify(msg);
    } finally {
      setBackupBusy(false);
    }
  };

  const handleSelectRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    setRestoreCompleteInfo(null);
    setBackupError(null);
    setBackupBusy(true);
    try {
      const summary = await inspectPortableBackupFile(file);
      setPendingRestoreFile(file);
      setPendingRestoreSummary(summary);
    } catch (err) {
      setPendingRestoreFile(null);
      setPendingRestoreSummary(null);
      const msg = err instanceof Error ? err.message : 'File backup tidak valid atau rusak.';
      setBackupError(msg);
      notify(msg);
    } finally {
      setBackupBusy(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestoreFile) return;
    setBackupBusy(true);
    setBackupError(null);
    setBackupProgress({ phase: 'unpacking', percent: 5, detail: 'Memulai pemulihan data...' });
    try {
      const result = await restorePortableBackupFile(pendingRestoreFile, {
        mode: restoreMode,
        onProgress: (info) => setBackupProgress(info),
      });
      setRestoreCompleteInfo(result);
      setPendingRestoreFile(null);
      setPendingRestoreSummary(null);
      await refreshAllState();
      notify(
        `Restore selesai (${result.summary.songCount} lagu, ${result.summary.customThemeCount} tema, ${result.restoredAssets} file media dipulihkan).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memulihkan data backup.';
      setBackupError(msg);
      notify(msg);
    } finally {
      setBackupBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 gw-glass-panel rounded-2xl px-5 py-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Pengaturan &amp; Konfigurasi Default
          </h1>
          <p className="text-xs text-violet-200/75 mt-0.5">
            Semua pengaturan tema, gaya teks lagu, gaya ayat Alkitab, layar Logo (G), dan media tersimpan permanen
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 h-9 px-3.5 rounded-full border border-violet-400/25 bg-[#120B2B]/80 text-xs font-medium text-violet-100 cursor-pointer">
            <span>Auto Save</span>
            <Switch checked={autoSaveEnabled} onCheckedChange={(v) => void setAutoSaveEnabled(v)} />
          </label>
          <Button variant="outline" size="sm" className="h-9" onClick={() => void refreshAllState()}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
          <Button variant="live" size="sm" className="h-9" onClick={() => void handleSave()}>
            <Save className="h-4 w-4" /> Simpan Semua Pengaturan
          </Button>
        </div>
      </div>

      {safeLiveGuardActive && (
        <div className="rounded-2xl border border-emerald-400/35 bg-emerald-950/55 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-100">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="h-4 w-4 text-emerald-300 shrink-0" />
            <p className="leading-relaxed">
              <span className="font-semibold text-white">Mode Aman Ibadah Aktif:</span>{' '}
              Semua perubahan pengaturan, tema, font, dan gaya Alkitab di halaman ini hanya mengubah Preview &amp; tersimpan aman tanpa mengganggu layar Live proyektor.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="live"
              className="h-8 text-xs"
              onClick={() => void pushPreviewStyleToLive()}
            >
              <Send className="h-3.5 w-3.5" /> Kirim Gaya ke Live
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 text-xs border-amber-400/40 text-amber-200 hover:bg-amber-500/20"
              onClick={() => activateSafeLiveOverride(60)}
            >
              <Clock className="h-3.5 w-3.5" /> Edit Darurat 60d
            </Button>
          </div>
        </div>
      )}

      {/* Category Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-[#120B2B]/80 border border-violet-400/20 w-fit">
        {(
          [
            ['theme_text', 'Tema & Teks Default'],
            ['bible_style', 'Gaya Teks Alkitab'],
            ['logo_screen', 'Layar Logo (G)'],
            ['general', 'General & Tampilan'],
            ['ai_gemini', 'AI Gratis & Model'],
            ['display', 'Monitor & Proyektor HDMI'],
            ['bible_voice', 'Alkitab'],
            ['media_storage', 'Media & Storage'],
            ['network_shortcuts', 'Remote & Shortcuts'],
            ['backup', 'Backup & Restore'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setActiveSection(k)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
              activeSection === k
                ? 'gw-pill-active text-white'
                : 'text-violet-200/75 hover:text-white hover:bg-violet-500/15'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Section 0A: TEMA & TEKS DEFAULT (Moved from bottom bar to Settings) */}
      {activeSection === 'theme_text' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Palette className="h-4 w-4 text-violet-300" /> Preview Gaya Lirik &amp; Tema Default
              </CardTitle>
              <CardDescription>
                Tema &amp; gaya teks default ini otomatis dipakai untuk semua lagu baru maupun yang dibuka
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="aspect-video w-full rounded-xl overflow-hidden border border-violet-400/25 bg-black shadow-[0_8px_24px_rgba(124,58,237,0.22)]">
                <SlideCanvas
                  slide={SAMPLE_SONG_SLIDE}
                  fallbackBackgroundType={defaultTheme?.backgroundType || 'motion'}
                  fallbackBackgroundUrl={defaultTheme?.backgroundUrl}
                  fallbackMotionPreset={defaultTheme?.motionPreset || 'fire_rays'}
                  fallbackMotionConfig={defaultTheme?.motionConfig}
                  fallbackCustomMotionPalette={defaultTheme?.customMotionPalette}
                  fallbackBackgroundColor={defaultTheme?.backgroundColor}
                  typography={draft.typography}
                  animationNonce={songAnimNonce}
                  scale={0.34}
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  onClick={() => setSongAnimNonce((n) => n + 1)}
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-400" /> Putar Ulang Animasi
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="live"
                  className="h-8 text-xs"
                  onClick={() => void handleSave()}
                >
                  <Save className="h-3.5 w-3.5" /> Simpan Default
                </Button>
              </div>

              <div className="pt-2 border-t border-violet-400/15 space-y-2">
                <label className="text-violet-100 font-semibold block">
                  Pilih Tema Default untuk Semua Lagu
                </label>
                <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
                  {themes.map((t) => {
                    const isDef = defaultTheme?.id === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => void applyThemeToAllSongs(t.id)}
                        className={`text-left rounded-xl border px-2.5 py-2 transition-all cursor-pointer ${
                          isDef
                            ? 'gw-pill-active border-violet-400/70 text-white font-semibold'
                            : 'border-violet-400/15 bg-[#0D0822]/80 text-violet-100 hover:border-violet-400/45'
                        }`}
                      >
                        <p className="text-[11px] truncate">{t.name}</p>
                        <p className="text-[10px] text-violet-200/70 truncate">
                          {t.typography.fontFamily} · {t.typography.textAnimation || 'fade_up'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="text-base">Pengaturan Default Gaya Teks, Motion Lyric &amp; Animasi</CardTitle>
              <CardDescription>
                Setiap perubahan otomatis tersimpan jika Auto Save aktif, atau klik Simpan Semua Pengaturan
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="text-violet-200/75">Mode Tampilan Lirik</label>
                <select
                  value={draft.typography.displayMode}
                  onChange={(e) =>
                    patchDefaultTypography({ displayMode: e.target.value as LyricsDisplayMode })
                  }
                  className={selectCls}
                >
                  <option value="single_line" className="bg-[#140E2C]">1 Baris Besar</option>
                  <option value="double_line" className="bg-[#140E2C]">2 Baris (Double Line)</option>
                  <option value="two_words_progressive" className="bg-[#140E2C]">2 Kata/Baris Progresif</option>
                  <option value="progressive" className="bg-[#140E2C]">Progresif 2-Baris</option>
                  <option value="paragraph" className="bg-[#140E2C]">Paragraf</option>
                </select>
              </div>

              <div>
                <label className="text-violet-200/75">Jenis Font Default</label>
                <select
                  value={draft.typography.fontFamily}
                  onChange={(e) => patchDefaultTypography({ fontFamily: e.target.value })}
                  className={selectCls}
                >
                  {WORSHIP_FONT_OPTIONS.map((f) => (
                    <option key={f} value={f} className="bg-[#140E2C]">
                      {f}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-violet-200/75">Gaya Motion Lyric</label>
                <select
                  value={draft.typography.motionLyricStyle || 'standard'}
                  onChange={(e) => {
                    patchDefaultTypography({ motionLyricStyle: e.target.value as MotionLyricLayout });
                    setSongAnimNonce((n) => n + 1);
                  }}
                  className={selectCls}
                >
                  {MOTION_LYRIC_LAYOUT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id} className="bg-[#140E2C]">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-violet-200/75">Animasi Muncul Teks</label>
                <select
                  value={draft.typography.textAnimation || 'fade_up'}
                  onChange={(e) => {
                    patchDefaultTypography({ textAnimation: e.target.value as TextEntranceAnimation });
                    setSongAnimNonce((n) => n + 1);
                  }}
                  className={selectCls}
                >
                  {TEXT_ANIMATION_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id} className="bg-[#140E2C]">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-violet-200/75">Gaya &amp; Efek Teks (Text Effect)</label>
                <select
                  value={draft.typography.textEffect || 'none'}
                  onChange={(e) => {
                    patchDefaultTypography({ textEffect: e.target.value as TextEffectStyle });
                    setSongAnimNonce((n) => n + 1);
                  }}
                  className={selectCls}
                >
                  {TEXT_EFFECT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id} className="bg-[#140E2C]">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-violet-200/75 tabular-nums">
                    {draft.typography.autoFitFullScreen
                      ? 'Ukuran Font: Penuh Layar Otomatis'
                      : `Ukuran Font Default: ${draft.typography.manualFontSize || draft.typography.maxFontSize}px`}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={36}
                      max={200}
                      value={draft.typography.manualFontSize || draft.typography.maxFontSize}
                      onChange={(e) => {
                        const raw = Number(e.target.value);
                        if (!Number.isFinite(raw)) return;
                        const clamped = Math.min(200, Math.max(36, Math.round(raw)));
                        patchDefaultTypography({
                          autoFitFullScreen: false,
                          maxFontSize: clamped,
                          manualFontSize: clamped,
                          lockFontSize: true,
                        });
                      }}
                      className="h-6 w-14 rounded-lg border border-violet-400/30 bg-[#0D0822] text-center text-[11px] font-mono text-white outline-none focus:border-violet-400"
                      aria-label="Input angka ukuran font default"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      patchDefaultTypography({
                        autoFitFullScreen: true,
                        autoFitScope: draft.typography.autoFitScope || 'stanza',
                        lockFontSize: false,
                        manualFontSize: null,
                      })
                    }
                    className={`rounded-lg px-2 py-1 text-[10px] font-semibold border transition-colors ${
                      draft.typography.autoFitFullScreen
                        ? 'border-emerald-400 bg-emerald-600/30 text-white'
                        : 'border-violet-400/25 bg-[#0D0822] text-violet-200/75 hover:text-white'
                    }`}
                  >
                    Penuh Layar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const px = draft.typography.manualFontSize || draft.typography.maxFontSize || 84;
                      patchDefaultTypography({
                        autoFitFullScreen: false,
                        lockFontSize: true,
                        manualFontSize: px,
                        maxFontSize: px,
                      });
                    }}
                    className={`rounded-lg px-2 py-1 text-[10px] font-semibold border transition-colors ${
                      !draft.typography.autoFitFullScreen && (draft.typography.lockFontSize ?? true)
                        ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                        : 'border-violet-400/25 bg-[#0D0822] text-violet-200/75 hover:text-white'
                    }`}
                  >
                    Tetap Seragam
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const px = draft.typography.manualFontSize || draft.typography.maxFontSize || 84;
                      patchDefaultTypography({
                        autoFitFullScreen: false,
                        lockFontSize: false,
                        manualFontSize: null,
                        maxFontSize: px,
                      });
                    }}
                    className={`rounded-lg px-2 py-1 text-[10px] font-semibold border transition-colors ${
                      !draft.typography.autoFitFullScreen && !(draft.typography.lockFontSize ?? true)
                        ? 'border-violet-400 bg-violet-600/35 text-white'
                        : 'border-violet-400/25 bg-[#0D0822] text-violet-200/75 hover:text-white'
                    }`}
                  >
                    Auto Dinamis
                  </button>
                </div>
                {(draft.typography.autoFitFullScreen || (draft.typography.lockFontSize ?? true)) && (
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="text-violet-200/70">Konsistensi:</span>
                    <div className="inline-flex rounded-lg border border-violet-400/25 bg-[#0D0822] overflow-hidden">
                      {(
                        [
                          ['stanza', 'Per Bait'],
                          ['song', '1 Lagu'],
                          ['slide', 'Per Slide'],
                        ] as const
                      ).map(([scopeId, scopeLbl]) => {
                        const activeScope =
                          draft.typography.autoFitScope ||
                          (draft.typography.autoFitFullScreen ? 'stanza' : 'song');
                        return (
                          <button
                            key={scopeId}
                            type="button"
                            onClick={() => patchDefaultTypography({ autoFitScope: scopeId })}
                            className={`px-2 py-0.5 font-medium transition-colors ${
                              activeScope === scopeId
                                ? 'bg-violet-600 text-white'
                                : 'text-violet-200/70 hover:text-white'
                            }`}
                          >
                            {scopeLbl}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                <Slider
                  value={[draft.typography.manualFontSize || draft.typography.maxFontSize]}
                  min={36}
                  max={200}
                  step={2}
                  onValueChange={([v]) =>
                    patchDefaultTypography({
                      autoFitFullScreen: false,
                      maxFontSize: v,
                      manualFontSize: v,
                      lockFontSize: true,
                    })
                  }
                />
              </div>

              <div>
                <label className="text-violet-200/75 block mb-1 tabular-nums">
                  Durasi Animasi Teks: {draft.typography.textAnimationSpeedMs ?? 480}ms
                </label>
                <Slider
                  value={[draft.typography.textAnimationSpeedMs ?? 480]}
                  min={200}
                  max={1200}
                  onValueChange={([v]) => patchDefaultTypography({ textAnimationSpeedMs: v })}
                />
              </div>

              <div>
                <label className="text-violet-200/75 block mb-1 tabular-nums">
                  Safe Area Padding: {draft.typography.safeAreaPaddingPct}%
                </label>
                <Slider
                  value={[draft.typography.safeAreaPaddingPct]}
                  min={4}
                  max={18}
                  onValueChange={([v]) => patchDefaultTypography({ safeAreaPaddingPct: v })}
                />
              </div>

              <div>
                <label className="text-violet-200/75 block mb-1 tabular-nums">
                  Gelap Overlay Latar: {Math.round(draft.typography.backgroundOverlayOpacity * 100)}%
                </label>
                <Slider
                  value={[Math.round(draft.typography.backgroundOverlayOpacity * 100)]}
                  min={0}
                  max={85}
                  onValueChange={([v]) => patchDefaultTypography({ backgroundOverlayOpacity: v / 100 })}
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-violet-100">Warna Teks &amp; Aksen</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={draft.typography.textColor}
                    onChange={(e) => patchDefaultTypography({ textColor: e.target.value })}
                    className="h-7 w-9 rounded border border-violet-400/25 bg-transparent cursor-pointer"
                    title="Warna teks utama"
                  />
                  <input
                    type="color"
                    value={draft.typography.accentColor || '#FDE68A'}
                    onChange={(e) => patchDefaultTypography({ accentColor: e.target.value })}
                    className="h-7 w-9 rounded border border-violet-400/25 bg-transparent cursor-pointer"
                    title="Warna aksen Motion Lyric"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-violet-100">Perataan Teks</span>
                <div className="inline-flex rounded-full border border-violet-400/25 bg-[#0D0822]/80 overflow-hidden p-0.5 gap-0.5">
                  {(
                    [
                      ['left', AlignLeft],
                      ['center', AlignCenter],
                      ['right', AlignRight],
                    ] as const
                  ).map(([al, Icon]) => (
                    <button
                      key={al}
                      type="button"
                      onClick={() => patchDefaultTypography({ textAlign: al })}
                      className={`h-7 w-7 rounded-full flex items-center justify-center cursor-pointer transition-all ${
                        draft.typography.textAlign === al
                          ? 'gw-pill-active text-white'
                          : 'text-violet-200/70 hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between">
                <span className="text-violet-100">Bayangan Teks (Shadow)</span>
                <Switch
                  checked={draft.typography.textShadow}
                  onCheckedChange={(v) => patchDefaultTypography({ textShadow: v })}
                />
              </label>

              <label className="flex items-center justify-between">
                <span className="text-violet-100">Garis Luar (Outline)</span>
                <Switch
                  checked={draft.typography.textOutline}
                  onCheckedChange={(v) => patchDefaultTypography({ textOutline: v })}
                />
              </label>

              <label className="flex items-center justify-between">
                <span className="text-violet-100">Lirik Huruf Kapital (ALL CAPS)</span>
                <Switch
                  checked={Boolean(draft.typography.uppercaseLyrics)}
                  onCheckedChange={(v) => patchDefaultTypography({ uppercaseLyrics: v })}
                />
              </label>

              <div>
                <label className="text-violet-200/75 block mb-1">Transisi Slide</label>
                <div className="grid grid-cols-4 gap-1">
                  {(['none', 'fade', 'slide', 'zoom'] as SlideTransition[]).map((tr) => (
                    <button
                      key={tr}
                      type="button"
                      onClick={() => patchDefaultTypography({ transition: tr })}
                      className={`px-2 py-1 rounded-full border uppercase text-[10px] transition-all cursor-pointer ${
                        draft.typography.transition === tr
                          ? 'gw-pill-active border-violet-400/70 text-white font-semibold'
                          : 'border-violet-400/20 bg-[#0D0822]/70 text-violet-200/75 hover:text-white'
                      }`}
                    >
                      {tr}
                    </button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Section 0B: GAYA TEKS KHUSUS ALKITAB (EDITABLE & FULLSCREEN) */}
      {activeSection === 'bible_style' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <BookOpen className="h-4 w-4 text-violet-300" /> Preview Tampilan Ayat Alkitab
              </CardTitle>
              <CardDescription>
                Atur ukuran huruf agar memenuhi layar atau tetap konsisten seragam antar ayat pendek dan panjang
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="aspect-video w-full rounded-xl overflow-hidden border border-violet-400/25 bg-black shadow-lg">
                <SlideCanvas
                  slide={SAMPLE_BIBLE_SLIDES[bibleSampleIdx]}
                  peerSlides={SAMPLE_BIBLE_SLIDES}
                  fallbackBackgroundType="image"
                  fallbackBackgroundUrl="/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg"
                  typography={draft.typography}
                  bibleTypography={activeBibleTyp}
                  animationNonce={bibleAnimNonce}
                  scale={0.34}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-violet-200/75">
                <span>Uji konsistensi ukuran antar ayat:</span>
                <div className="inline-flex rounded-lg border border-violet-400/25 bg-[#0D0822]/90 p-0.5 gap-0.5">
                  <button
                    type="button"
                    onClick={() => setBibleSampleIdx(0)}
                    className={`px-2 py-0.5 rounded-md transition-colors whitespace-nowrap ${
                      bibleSampleIdx === 0 ? 'bg-violet-600 text-white' : 'text-violet-200 hover:text-white'
                    }`}
                  >
                    Ayat Pendek (3:15)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBibleSampleIdx(1)}
                    className={`px-2 py-0.5 rounded-md transition-colors whitespace-nowrap ${
                      bibleSampleIdx === 1 ? 'bg-violet-600 text-white' : 'text-violet-200 hover:text-white'
                    }`}
                  >
                    Ayat Panjang (3:16)
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs whitespace-nowrap"
                  onClick={() => setBibleAnimNonce((n) => n + 1)}
                >
                  <Sparkles className="h-3.5 w-3.5 text-violet-300" /> Uji Animasi Ayat
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-8 text-xs whitespace-nowrap"
                  onClick={() => {
                    setDraft((prev) => ({ ...prev, bibleTypography: { ...DEFAULT_BIBLE_TYPOGRAPHY } }));
                    void updateBibleTypography({ ...DEFAULT_BIBLE_TYPOGRAPHY });
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset Default Alkitab
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle className="text-base">Tema Alkitab (Dapat Diedit &amp; Buat Baru)</CardTitle>
                <CardDescription>
                  Pilih tema, edit langsung gaya font/latar/ukurannya, atau buat preset tema Alkitab baru
                </CardDescription>
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="h-8 text-xs whitespace-nowrap shrink-0"
                onClick={() => {
                  setEditingBibleTheme({
                    id: `bible-custom-${Date.now()}`,
                    name: 'Tema Alkitab Kustom',
                    description: 'Preset gaya tampilan ayat buatan operator',
                    isBuiltIn: false,
                    isNew: true,
                  });
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Buat Tema Baru
              </Button>
            </CardHeader>
            <CardContent className="space-y-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {bibleThemes.map((preset) => {
                  const isActive =
                    activeBibleTyp.themeId === preset.id ||
                    (!activeBibleTyp.themeId &&
                      activeBibleTyp.fontFamily === preset.config.fontFamily &&
                      activeBibleTyp.referenceColor === preset.config.referenceColor);
                  const isOverriddenBuiltIn = Boolean(
                    preset.isBuiltIn && settings.customBibleThemes?.some((c) => c.id === preset.id)
                  );
                  return (
                    <div
                      key={preset.id}
                      onClick={() => {
                        const nextCfg = { ...preset.config };
                        setDraft((prev) => ({ ...prev, bibleTypography: nextCfg }));
                        void updateBibleTypography(nextCfg);
                        setBibleAnimNonce((n) => n + 1);
                        notify(`Tema Alkitab "${preset.name}" diterapkan.`);
                      }}
                      className={`text-left rounded-xl border p-2.5 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                        isActive
                          ? 'border-violet-400 bg-violet-500/15'
                          : 'border-violet-400/20 bg-[#0D0822]/75 hover:border-violet-400/45 hover:bg-violet-500/10'
                      }`}
                    >
                      <div>
                        <div
                          className="h-12 w-full rounded-lg mb-2 border border-white/10 flex flex-col items-center justify-center px-2 overflow-hidden"
                          style={{ background: preset.previewGradient }}
                        >
                          <span
                            className="text-[9px] font-bold tracking-wide truncate max-w-full"
                            style={{ color: preset.config.referenceColor }}
                          >
                            Yohanes 3:16
                          </span>
                          <span
                            className="text-[10px] font-semibold truncate max-w-full"
                            style={{
                              color: preset.config.textColor,
                              fontFamily: `"${preset.config.fontFamily}", sans-serif`,
                            }}
                          >
                            Karena begitu besar kasih...
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-semibold text-white truncate">{preset.name}</span>
                          {isActive && (
                            <span className="shrink-0 text-[10px] font-semibold text-violet-300">
                              Aktif
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-violet-200/70 line-clamp-2 mt-0.5">{preset.description}</p>
                      </div>

                      <div
                        className="flex items-center justify-between gap-1.5 pt-1.5 border-t border-violet-400/15 text-[11px]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            const nextCfg = { ...preset.config };
                            setDraft((prev) => ({ ...prev, bibleTypography: nextCfg }));
                            void updateBibleTypography(nextCfg);
                            setEditingBibleTheme({
                              id: preset.id,
                              name: preset.name,
                              description: preset.description,
                              isBuiltIn: Boolean(preset.isBuiltIn),
                              isNew: false,
                            });
                          }}
                          className="inline-flex items-center gap-1 text-violet-200 hover:text-white font-medium whitespace-nowrap"
                        >
                          <Pencil className="h-3 w-3" /> Edit Tema
                        </button>
                        <div className="flex items-center gap-2">
                          {isOverriddenBuiltIn && (
                            <button
                              type="button"
                              onClick={() => void resetBuiltInBibleTheme(preset.id)}
                              className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 whitespace-nowrap"
                              title="Kembalikan tema bawaan ini ke setelan awal"
                            >
                              <RotateCcw className="h-3 w-3" /> Reset
                            </button>
                          )}
                          {!preset.isBuiltIn && (
                            <button
                              type="button"
                              onClick={() => {
                                if (editingBibleTheme?.id === preset.id) {
                                  setEditingBibleTheme(null);
                                }
                                void deleteBibleTheme(preset.id);
                              }}
                              className="inline-flex items-center gap-1 text-rose-400 hover:text-rose-300 whitespace-nowrap"
                              title="Hapus tema kustom ini"
                            >
                              <Trash2 className="h-3 w-3" /> Hapus
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Editor Tema Alkitab Aktif */}
              {editingBibleTheme ? (
                <div className="rounded-xl border border-violet-400/35 bg-[#120B2B]/90 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-white flex items-center gap-1.5">
                      <Palette className="h-3.5 w-3.5 text-amber-300" />
                      {editingBibleTheme.isNew ? 'Buat Preset Tema Alkitab Baru' : `Edit Tema: ${editingBibleTheme.name}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingBibleTheme(null)}
                      className="text-[11px] text-violet-300 hover:text-white"
                    >
                      Tutup Editor
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-violet-200/75 block mb-1">Nama Tema Alkitab</label>
                      <Input
                        value={editingBibleTheme.name}
                        onChange={(e) =>
                          setEditingBibleTheme((prev) => (prev ? { ...prev, name: e.target.value } : prev))
                        }
                        placeholder="Nama tema Alkitab..."
                        className="h-8 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-violet-200/75 block mb-1">Deskripsi Singkat</label>
                      <Input
                        value={editingBibleTheme.description}
                        onChange={(e) =>
                          setEditingBibleTheme((prev) =>
                            prev ? { ...prev, description: e.target.value } : prev
                          )
                        }
                        placeholder="Keterangan tema..."
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-violet-200/70">
                    Sesuaikan font, warna, latar, dan ukuran teks pada kontrol di bawah, lalu klik Simpan Tema.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="live"
                      className="h-8 text-xs whitespace-nowrap"
                      onClick={() => {
                        const targetPreset: BibleThemePreset = {
                          id: editingBibleTheme.id,
                          name: editingBibleTheme.name.trim() || 'Tema Alkitab Kustom',
                          description: editingBibleTheme.description.trim() || 'Preset tema Alkitab kustom',
                          isBuiltIn: editingBibleTheme.isBuiltIn,
                          previewGradient: buildBibleThemePreviewGradient(activeBibleTyp),
                          config: {
                            ...activeBibleTyp,
                            themeId: editingBibleTheme.id,
                          },
                        };
                        void saveBibleTheme(targetPreset, true);
                        setEditingBibleTheme(null);
                      }}
                    >
                      <Save className="h-3.5 w-3.5" />
                      {editingBibleTheme.isNew ? 'Simpan Tema Baru' : 'Simpan Perubahan Tema Ini'}
                    </Button>
                    {!editingBibleTheme.isNew && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs whitespace-nowrap"
                        onClick={() => {
                          const newId = `bible-custom-${Date.now()}`;
                          const clonedPreset: BibleThemePreset = {
                            id: newId,
                            name: `${editingBibleTheme.name.trim() || 'Tema Alkitab'} (Kustom)`,
                            description: editingBibleTheme.description.trim() || 'Duplikat preset kustom',
                            isBuiltIn: false,
                            previewGradient: buildBibleThemePreviewGradient(activeBibleTyp),
                            config: {
                              ...activeBibleTyp,
                              themeId: newId,
                            },
                          };
                          void saveBibleTheme(clonedPreset, true);
                          setEditingBibleTheme(null);
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" /> Simpan Sebagai Tema Baru
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-400/20 bg-[#0D0822]/75 px-3 py-2">
                  <span className="text-violet-200/80">
                    Sedang mengedit tampilan langsung. Simpan perubahan ke tema aktif atau buat preset baru:
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {(() => {
                      const activePreset = bibleThemes.find((t) => t.id === activeBibleTyp.themeId);
                      return activePreset ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 px-2.5 text-[11px] whitespace-nowrap"
                          onClick={() => {
                            void saveBibleTheme(
                              {
                                ...activePreset,
                                previewGradient: buildBibleThemePreviewGradient(activeBibleTyp),
                                config: { ...activeBibleTyp, themeId: activePreset.id },
                              },
                              true
                            );
                          }}
                        >
                          <Save className="h-3 w-3" /> Simpan ke "{activePreset.name}"
                        </Button>
                      ) : null;
                    })()}
                  </div>
                </div>
              )}

              {/* Mode Ukuran & Konsistensi Layar Penuh */}
              <div className="border-t border-violet-400/15 pt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white flex items-center gap-1.5">
                    <Maximize2 className="h-4 w-4 text-violet-300" /> Ukuran Huruf Layar Penuh &amp; Konsistensi Ayat
                  </span>
                  <div className="inline-flex rounded-lg border border-violet-400/25 bg-[#0D0822]/90 p-0.5 gap-0.5">
                    {(
                      [
                        ['autofit', 'Paskan ke Layar'],
                        ['uniform', 'Besar Konsisten'],
                        ['manual', 'Standar Manual'],
                      ] as const
                    ).map(([mode, label]) => {
                      const activeMode =
                        activeBibleTyp.sizingMode ||
                        (activeBibleTyp.autoFitFullScreen
                          ? 'autofit'
                          : activeBibleTyp.lockFontSize !== false
                          ? 'uniform'
                          : 'manual');
                      const selected = activeMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => {
                            if (mode === 'autofit') {
                              patchBibleTyp({
                                sizingMode: 'autofit',
                                autoFitFullScreen: true,
                                manualFontSize: null,
                                fontSize: Math.max(activeBibleTyp.fontSize || 96, 136),
                                safeAreaPaddingPct: Math.min(activeBibleTyp.safeAreaPaddingPct ?? 5, 5),
                              });
                            } else if (mode === 'uniform') {
                              const sz = Math.max(72, activeBibleTyp.fontSize || 96);
                              patchBibleTyp({
                                sizingMode: 'uniform',
                                autoFitFullScreen: false,
                                lockFontSize: true,
                                fontSize: sz,
                                manualFontSize: sz,
                              });
                            } else {
                              patchBibleTyp({
                                sizingMode: 'manual',
                                autoFitFullScreen: false,
                                lockFontSize: false,
                                manualFontSize: activeBibleTyp.fontSize || 92,
                              });
                            }
                          }}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                            selected
                              ? 'bg-violet-600 text-white'
                              : 'text-violet-200/80 hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-violet-200/80 tabular-nums">
                        Ukuran Font Ayat (44–180px):{' '}
                        <span className="text-white font-semibold">
                          {activeBibleTyp.sizingMode === 'autofit' || activeBibleTyp.autoFitFullScreen
                            ? 'Otomatis Penuh Layar'
                            : `${activeBibleTyp.fontSize}px`}
                        </span>
                      </label>
                      <input
                        type="number"
                        min={44}
                        max={180}
                        aria-label="Ukuran Font Ayat px"
                        value={activeBibleTyp.fontSize}
                        onChange={(e) => {
                          const v = Math.max(44, Math.min(180, Number(e.target.value) || 96));
                          patchBibleTyp({
                            sizingMode:
                              activeBibleTyp.sizingMode === 'autofit'
                                ? 'uniform'
                                : activeBibleTyp.sizingMode || 'uniform',
                            autoFitFullScreen: false,
                            fontSize: v,
                            manualFontSize: v,
                          });
                        }}
                        className="w-16 h-7 rounded-md bg-[#0D0822] border border-violet-400/25 text-center text-xs text-white font-mono tabular-nums outline-none focus:border-violet-400"
                      />
                    </div>
                    <Slider
                      value={[activeBibleTyp.fontSize]}
                      min={44}
                      max={180}
                      step={2}
                      onValueChange={([v]) =>
                        patchBibleTyp({
                          sizingMode:
                            activeBibleTyp.sizingMode === 'autofit'
                              ? 'uniform'
                              : activeBibleTyp.sizingMode || 'uniform',
                          autoFitFullScreen: false,
                          fontSize: v,
                          manualFontSize: v,
                        })
                      }
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="flex items-center justify-between rounded-lg border border-violet-400/20 bg-[#0D0822]/70 px-3 py-2 cursor-pointer">
                      <div>
                        <span className="text-violet-100 font-medium block">Tetap Konsisten Antar Ayat</span>
                        <span className="text-[11px] text-violet-200/65">
                          Menjaga ukuran font seragam saat berpindah ayat dalam satu pasal
                        </span>
                      </div>
                      <Switch
                        checked={activeBibleTyp.lockFontSize !== false}
                        onCheckedChange={(v) => patchBibleTyp({ lockFontSize: v })}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="border-t border-violet-400/15 pt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-violet-200/75">Jenis Latar Tema Alkitab</label>
                <select
                  value={activeBibleTyp.backgroundType || 'image'}
                  onChange={(e) =>
                    patchBibleTyp({
                      backgroundType: e.target.value as 'image' | 'motion' | 'color',
                    })
                  }
                  className={selectCls}
                >
                  <option value="image" className="bg-[#140E2C]">Gambar Latar Ibadah</option>
                  <option value="motion" className="bg-[#140E2C]">Motion Lyric Bergerak</option>
                  <option value="color" className="bg-[#140E2C]">Warna Solid Bersih</option>
                </select>
              </div>

              {(activeBibleTyp.backgroundType || 'image') === 'motion' ? (
                <div>
                  <label className="text-violet-200/75">Preset Latar Motion Alkitab</label>
                  <select
                    value={activeBibleTyp.motionPreset || 'ocean_beams'}
                    onChange={(e) =>
                      patchBibleTyp({
                        motionPreset: e.target.value as MotionBackdropPreset,
                      })
                    }
                    className={selectCls}
                  >
                    {MOTION_BACKDROP_PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id} className="bg-[#140E2C]">
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (activeBibleTyp.backgroundType || 'image') === 'color' ? (
                <div className="flex items-center justify-between gap-3 pt-4">
                  <span className="text-violet-100">Warna Latar Solid Alkitab</span>
                  <input
                    type="color"
                    value={activeBibleTyp.backgroundColor || '#061428'}
                    onChange={(e) => patchBibleTyp({ backgroundColor: e.target.value })}
                    className="h-8 w-12 rounded border border-violet-400/25 bg-transparent cursor-pointer"
                  />
                </div>
              ) : (
                <div>
                  <label className="text-violet-200/75">Gambar Latar Alkitab</label>
                  <select
                    value={activeBibleTyp.backgroundUrl || '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg'}
                    onChange={(e) => patchBibleTyp({ backgroundUrl: e.target.value })}
                    className={selectCls}
                  >
                    <option value="/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg" className="bg-[#140E2C]">
                      Calm Twilight Ocean
                    </option>
                    <option value="/src/assets/images/bg_worship_golden_sky_1795844115592.jpg" className="bg-[#140E2C]">
                      Golden Dawn Clouds
                    </option>
                    <option value="/src/assets/images/bg_worship_light_rays_1795844114752.jpg" className="bg-[#140E2C]">
                      Sanctuary Light Rays
                    </option>
                    <option value="/src/assets/images/bg_worship_abstract_waves_1795844117461.jpg" className="bg-[#140E2C]">
                      Violet Silk Waves
                    </option>
                  </select>
                </div>
              )}

              <div>
                <label className="text-violet-200/75">Jenis Font Alkitab</label>
                <select
                  value={activeBibleTyp.fontFamily}
                  onChange={(e) => patchBibleTyp({ fontFamily: e.target.value })}
                  className={selectCls}
                >
                  {WORSHIP_FONT_OPTIONS.map((f) => (
                    <option key={f} value={f} className="bg-[#140E2C]">
                      {f}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-violet-200/75">Ketebalan Font</label>
                <select
                  value={activeBibleTyp.fontWeight}
                  onChange={(e) => patchBibleTyp({ fontWeight: Number(e.target.value) })}
                  className={selectCls}
                >
                  <option value={500} className="bg-[#140E2C]">Medium (500)</option>
                  <option value={600} className="bg-[#140E2C]">SemiBold (600)</option>
                  <option value={700} className="bg-[#140E2C]">Bold (700) — Direkomendasikan</option>
                  <option value={800} className="bg-[#140E2C]">ExtraBold (800)</option>
                </select>
              </div>

              <div>
                <label className="text-violet-200/75 block mb-1 tabular-nums">
                  Margin Tepi Layar (Lebar Area Teks):{' '}
                  <span className="text-white font-semibold">{activeBibleTyp.safeAreaPaddingPct ?? 5}%</span>
                </label>
                <Slider
                  value={[activeBibleTyp.safeAreaPaddingPct ?? 5]}
                  min={2}
                  max={14}
                  step={1}
                  onValueChange={([v]) => patchBibleTyp({ safeAreaPaddingPct: v })}
                />
              </div>

              <div>
                <label className="text-violet-200/75 block mb-1 tabular-nums">
                  Ukuran Referensi Kitab: <span className="text-white font-semibold">{activeBibleTyp.referenceFontSize ?? 44}px</span>
                </label>
                <Slider
                  value={[activeBibleTyp.referenceFontSize ?? 44]}
                  min={28}
                  max={72}
                  onValueChange={([v]) => patchBibleTyp({ referenceFontSize: v })}
                />
              </div>

              <div>
                <label className="text-violet-200/75 block mb-1 tabular-nums">
                  Spasi Antar Baris: <span className="text-white font-semibold">{activeBibleTyp.lineHeight.toFixed(2)}</span>
                </label>
                <Slider
                  value={[Math.round(activeBibleTyp.lineHeight * 100)]}
                  min={115}
                  max={165}
                  onValueChange={([v]) => patchBibleTyp({ lineHeight: v / 100 })}
                />
              </div>

              <div>
                <label className="text-violet-200/75 block mb-1 tabular-nums">
                  Gelap Overlay Latar: <span className="text-white font-semibold">{Math.round(activeBibleTyp.backgroundOverlayOpacity * 100)}%</span>
                </label>
                <Slider
                  value={[Math.round(activeBibleTyp.backgroundOverlayOpacity * 100)]}
                  min={10}
                  max={90}
                  onValueChange={([v]) => patchBibleTyp({ backgroundOverlayOpacity: v / 100 })}
                />
              </div>

              <div>
                <label className="text-violet-200/75">Posisi Referensi Ayat</label>
                <select
                  value={activeBibleTyp.referencePosition}
                  onChange={(e) =>
                    patchBibleTyp({ referencePosition: e.target.value as 'top' | 'bottom' })
                  }
                  className={selectCls}
                >
                  <option value="top" className="bg-[#140E2C]">Di Atas Ayat (Rapi &amp; Jelas)</option>
                  <option value="bottom" className="bg-[#140E2C]">Di Bawah Ayat</option>
                </select>
              </div>

              <div>
                <label className="text-violet-200/75">Animasi Muncul Ayat</label>
                <select
                  value={activeBibleTyp.textAnimation || 'fade_up'}
                  onChange={(e) => {
                    patchBibleTyp({ textAnimation: e.target.value as TextEntranceAnimation });
                    setBibleAnimNonce((n) => n + 1);
                  }}
                  className={selectCls}
                >
                  {TEXT_ANIMATION_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id} className="bg-[#140E2C]">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-violet-100">Warna Teks &amp; Referensi</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={activeBibleTyp.textColor}
                    onChange={(e) => patchBibleTyp({ textColor: e.target.value })}
                    className="h-7 w-9 rounded border border-violet-400/25 bg-transparent cursor-pointer"
                    title="Warna teks ayat"
                  />
                  <input
                    type="color"
                    value={activeBibleTyp.referenceColor}
                    onChange={(e) => patchBibleTyp({ referenceColor: e.target.value })}
                    className="h-7 w-9 rounded border border-violet-400/25 bg-transparent cursor-pointer"
                    title="Warna label kitab & pasal"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-violet-100">Perataan Ayat</span>
                <div className="inline-flex rounded-lg border border-violet-400/25 bg-[#0D0822]/85 overflow-hidden">
                  {(
                    [
                      ['left', AlignLeft],
                      ['center', AlignCenter],
                      ['right', AlignRight],
                    ] as const
                  ).map(([al, Icon]) => (
                    <button
                      key={al}
                      type="button"
                      onClick={() => patchBibleTyp({ textAlign: al })}
                      className={`h-8 w-8 flex items-center justify-center cursor-pointer transition-colors ${
                        activeBibleTyp.textAlign === al
                          ? 'gw-pill-active text-white'
                          : 'text-violet-200/75 hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between">
                <span className="text-violet-100">Bayangan Teks (Shadow)</span>
                <Switch
                  checked={activeBibleTyp.textShadow}
                  onCheckedChange={(v) => patchBibleTyp({ textShadow: v })}
                />
              </label>

              <label className="flex items-center justify-between">
                <span className="text-violet-100">Garis Luar (Outline)</span>
                <Switch
                  checked={activeBibleTyp.textOutline}
                  onCheckedChange={(v) => patchBibleTyp({ textOutline: v })}
                />
              </label>

              <div className="md:col-span-2">
                <label className="text-violet-200/75 block mb-1 tabular-nums">
                  Kotak Baca Kontras di Belakang Ayat: <span className="text-white font-semibold">{Math.round(activeBibleTyp.textBackgroundOpacity * 100)}%</span>
                </label>
                <Slider
                  value={[Math.round(activeBibleTyp.textBackgroundOpacity * 100)]}
                  min={0}
                  max={75}
                  onValueChange={([v]) => patchBibleTyp({ textBackgroundOpacity: v / 100 })}
                />
              </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Section 0C: LAYAR LOGO (G) EDITABLE */}
      {activeSection === 'logo_screen' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ImageIcon className="h-4 w-4 text-violet-300" /> Preview Layar Logo (Tombol G)
              </CardTitle>
              <CardDescription>
                Ubah seluruh teks sambutan, nama gereja, dan tampilkan atau sembunyikan logo gambar
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="aspect-video w-full rounded-xl overflow-hidden border border-violet-400/25 bg-black shadow-lg">
                <SlideCanvas
                  slide={null}
                  typography={draft.typography}
                  isLogoScreen={true}
                  logoConfig={activeLogoCfg}
                  churchName={activeLogoCfg.title}
                  scale={0.34}
                />
              </div>
              <Button
                type="button"
                size="sm"
                variant="live"
                className="w-full"
                onClick={() => void updateLogoConfig(activeLogoCfg)}
              >
                <Save className="h-3.5 w-3.5" /> Simpan Layar Logo (G)
              </Button>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="text-base">Pengaturan Teks &amp; Gambar Layar Logo (G)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-center justify-between rounded-xl border border-violet-400/20 bg-[#0D0822]/85 px-3 py-2">
                  <span className="font-medium text-violet-100">Tampilkan Teks Judul &amp; Sambutan</span>
                  <Switch
                    checked={activeLogoCfg.showLogoText}
                    onCheckedChange={(v) => patchLogoCfg({ showLogoText: v })}
                  />
                </label>
                <label className="flex items-center justify-between rounded-xl border border-violet-400/20 bg-[#0D0822]/85 px-3 py-2">
                  <span className="font-medium text-violet-100">Tampilkan Logo Gambar</span>
                  <Switch
                    checked={activeLogoCfg.showLogoImage}
                    onCheckedChange={(v) => patchLogoCfg({ showLogoImage: v })}
                  />
                </label>
              </div>

              <div>
                <label className="text-violet-200/75">Judul Utama (Nama Gereja / Acara)</label>
                <Input
                  value={activeLogoCfg.title}
                  onChange={(e) => patchLogoCfg({ title: e.target.value })}
                  placeholder="Contoh: Gereja Kristen Modern"
                  className="mt-1 h-9 text-xs"
                />
              </div>

              <div>
                <label className="text-violet-200/75">Subjudul / Pesan Sambutan</label>
                <Input
                  value={activeLogoCfg.subtitle}
                  onChange={(e) => patchLogoCfg({ subtitle: e.target.value })}
                  placeholder="Contoh: Selamat Datang di Ibadah"
                  className="mt-1 h-9 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-2 rounded-xl border border-violet-400/20 bg-[#0D0822]/85 p-3">
                  <p className="font-semibold text-white">Gambar Logo Gereja (PNG/JPG)</p>
                  <div className="flex flex-wrap gap-1.5">
                    <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg gw-pill-active text-white font-medium cursor-pointer">
                      <Upload className="h-3.5 w-3.5" /> {uploadingLogoAsset ? 'Menyimpan...' : 'Pilih Gambar Logo'}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleUploadLogoFile(e, 'logoImageUrl')}
                        className="hidden"
                      />
                    </label>
                    {activeLogoCfg.logoImageUrl && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-rose-400"
                        onClick={() => patchLogoCfg({ logoImageUrl: '' })}
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Hapus
                      </Button>
                    )}
                  </div>
                </div>

                <div className="space-y-2 rounded-xl border border-violet-400/20 bg-[#0D0822]/85 p-3">
                  <p className="font-semibold text-white">Gambar Latar Logo (Opsional)</p>
                  <div className="flex flex-wrap gap-1.5">
                    <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-violet-400/25 bg-[#140E2C]/80 hover:border-violet-400/60 text-violet-100 font-medium cursor-pointer transition-colors">
                      <Upload className="h-3.5 w-3.5" /> Pilih Latar
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleUploadLogoFile(e, 'backgroundUrl')}
                        className="hidden"
                      />
                    </label>
                    {activeLogoCfg.backgroundUrl && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-rose-400"
                        onClick={() => patchLogoCfg({ backgroundUrl: '' })}
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Hapus
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-violet-200/75 block mb-1 tabular-nums">
                    Ukuran Logo Gambar: <span className="text-white font-semibold">{activeLogoCfg.logoSizePx ?? 220}px</span>
                  </label>
                  <Slider
                    value={[activeLogoCfg.logoSizePx ?? 220]}
                    min={90}
                    max={420}
                    onValueChange={([v]) => patchLogoCfg({ logoSizePx: v })}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 pt-2">
                  <span className="text-violet-100">Warna Latar &amp; Teks</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={activeLogoCfg.backgroundColor ?? '#050816'}
                      onChange={(e) => patchLogoCfg({ backgroundColor: e.target.value })}
                      className="h-7 w-9 rounded border border-violet-400/25 bg-transparent cursor-pointer"
                      title="Warna latar"
                    />
                    <input
                      type="color"
                      value={activeLogoCfg.textColor ?? '#FFFFFF'}
                      onChange={(e) => patchLogoCfg({ textColor: e.target.value })}
                      className="h-7 w-9 rounded border border-violet-400/25 bg-transparent cursor-pointer"
                      title="Warna teks"
                    />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Section 1: General, Appearance, Theme, Language & Server AI Key Info */}
      {activeSection === 'general' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          <Card>
            <CardHeader>
              <CardTitle>General &amp; Profil Performa</CardTitle>
              <CardDescription>Optimasi untuk perangkat spesifikasi rendah hingga menengah (RAM 4GB)</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <label className="text-xs text-violet-200/75">Nama Gereja / Organisasi</label>
                <Input
                  value={draft.general.churchName}
                  onChange={(e) => setDraft({ ...draft, general: { ...draft.general, churchName: e.target.value } })}
                  className="mt-1"
                />
              </div>

              <div>
                <label className="text-xs text-violet-200/75">Profil Instalasi</label>
                <select
                  value={draft.general.installationProfile}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      general: {
                        ...draft.general,
                        installationProfile: e.target.value as AppSettings['general']['installationProfile'],
                      },
                    })
                  }
                  className={selectCls}
                >
                  <option value="minimal" className="bg-[#140E2C]">Minimal Installation (Ringan, tanpa model AI lokal)</option>
                  <option value="standard" className="bg-[#140E2C]">Standard Installation (Direkomendasikan)</option>
                  <option value="full" className="bg-[#140E2C]">Full Installation (Lengkap)</option>
                </select>
              </div>

              <label className="flex items-center justify-between pt-2">
                <span className="text-xs text-violet-100">Mode Hemat RAM (Celeron N4020 / 4GB)</span>
                <Switch
                  checked={draft.general.lowSpecMode}
                  onCheckedChange={(v) => setDraft({ ...draft, general: { ...draft.general, lowSpecMode: v } })}
                />
              </label>

              <label className="flex items-center justify-between">
                <span className="text-xs text-violet-100">Crash Recovery &amp; Auto-Save Presentasi</span>
                <Switch
                  checked={draft.general.crashRecoveryEnabled}
                  onCheckedChange={(v) =>
                    setDraft({ ...draft, general: { ...draft.general, crashRecoveryEnabled: v } })
                  }
                />
              </label>
            </CardContent>
          </Card>

          <div className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle>Appearance, Theme &amp; Language</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-violet-100">Tema Utama (Dark Mode Direkomendasikan)</span>
                  <select
                    value={draft.appearance.theme}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        appearance: { ...draft.appearance, theme: e.target.value as 'dark' | 'light' },
                      })
                    }
                    className={inlineSelectCls}
                  >
                    <option value="dark" className="bg-[#140E2C]">Dark Mode</option>
                    <option value="light" className="bg-[#140E2C]">Light Mode</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-violet-100">Bahasa Antarmuka</span>
                  <select
                    value={draft.appearance.language}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        appearance: { ...draft.appearance, language: e.target.value as 'id' | 'en' },
                      })
                    }
                    className={inlineSelectCls}
                  >
                    <option value="id" className="bg-[#140E2C]">Bahasa Indonesia</option>
                    <option value="en" className="bg-[#140E2C]">English</option>
                  </select>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>AI Gratis &amp; Pilihan Model Gemini</CardTitle>
                <CardDescription>
                  Aplikasi berjalan pada mode Gemini gratis (Free Tier). Anda dapat menguji koneksi serta memperbarui dan memilih model AI gratis yang didukung.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                <Button variant="live" size="sm" onClick={() => setActiveSection('ai_gemini')}>
                  <Sparkles className="h-4 w-4" /> Buka AI Gratis &amp; Model
                </Button>
                <Button variant="outline" size="sm" onClick={() => setActivePage('ai-studio')}>
                  <MessageSquare className="h-4 w-4" /> Buka Chatbot AI
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Section 1B: AI Gratis & Model Gemini (Tes Koneksi + Update Model Gratis) */}
      {activeSection === 'ai_gemini' && (
        <div className="space-y-4">
          <GeminiModelsPanel />
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-400/20 bg-[#0D0822]/85 px-4 py-3 text-xs">
            <p className="text-violet-100">
              Mode aktif: <strong className="text-white">Gemini Free Tier (Gratis)</strong> — model berbayar otomatis disaring agar tidak menimbulkan biaya atau error kuota.
            </p>
            <Button variant="outline" size="sm" onClick={() => setActivePage('ai-studio')}>
              <MessageSquare className="h-4 w-4" /> Buka Chatbot AI
            </Button>
          </div>
        </div>
      )}

      {/* Section 2: Display, Projector, Stage Display, Typography, Lyrics */}
      {activeSection === 'display' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Monitor className="h-4 w-4 text-violet-300" /> Live Output (Proyektor) &amp; Monitor HDMI
              </CardTitle>
              <CardDescription>
                Fitur <strong>Live Output (Proyektor)</strong> hanya menayangkan kolom <strong>Live Output</strong> ke proyektor/monitor melalui kabel HDMI tanpa kontrol operator.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="rounded-xl border border-violet-400/30 bg-violet-500/15 px-3 py-2 text-violet-100 flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">
                  {displayEnv?.isExtended
                    ? `Mode Extend Aktif (${displayEnv.detectedMonitorCount} Layar Terdeteksi)`
                    : '1 Layar Terdeteksi — Tekan Win + P → Extend untuk Proyektor HDMI'}
                </span>
                {!desktopMode && displayEnv?.hasWindowManagementApi && (
                  <span className="text-[11px] font-mono text-violet-200/85">
                    {displayEnv.permissionState === 'granted' ? 'Multi-Layar: Diizinkan' : 'Multi-Layar: Perlu Deteksi'}
                  </span>
                )}
              </div>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label className="text-violet-200/75">Select Output Monitor (Kabel HDMI)</label>
                  <button
                    type="button"
                    onClick={() => {
                      void (async () => {
                        const mons = await getAvailableMonitors(true).catch(() => []);
                        const env = await getDisplayEnvironmentInfo().catch(() => null);
                        if (env) setDisplayEnv(env);
                        if (mons.length > 0) {
                          setMonitors(mons);
                          const ext = mons.find((m) => !m.isPrimary);
                          if (ext) {
                            setDraft((prev) => ({
                              ...prev,
                              display: {
                                ...prev.display,
                                projectorMonitorId: ext.id,
                                outputPosition: {
                                  useCustomPosition: false,
                                  left: ext.left ?? prev.display.outputPosition?.left ?? 1920,
                                  top: ext.top ?? prev.display.outputPosition?.top ?? 0,
                                  width: ext.width || prev.display.outputPosition?.width || 1920,
                                  height: ext.height || prev.display.outputPosition?.height || 1080,
                                },
                              },
                            }));
                          }
                        }
                        notify('Daftar monitor HDMI & status Extend diperbarui.');
                      })();
                    }}
                    className="text-[11px] font-semibold text-violet-300 hover:text-white hover:underline cursor-pointer"
                  >
                    Deteksi &amp; Izinkan Monitor HDMI
                  </button>
                </div>
                <select
                  value={draft.display.projectorMonitorId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    const picked = monitors.find((m) => m.id === nextId);
                    setDraft({
                      ...draft,
                      display: {
                        ...draft.display,
                        projectorMonitorId: nextId,
                        outputPosition: {
                          useCustomPosition: nextId === 'custom',
                          left: picked?.left ?? draft.display.outputPosition?.left ?? 1920,
                          top: picked?.top ?? draft.display.outputPosition?.top ?? 0,
                          width: picked?.width ?? draft.display.outputPosition?.width ?? 1920,
                          height: picked?.height ?? draft.display.outputPosition?.height ?? 1080,
                        },
                      },
                    });
                  }}
                  className={selectCls}
                >
                  {monitors.map((m) => (
                    <option key={m.id} value={m.id} className="bg-[#140E2C]">
                      {m.name} ({m.width}x{m.height}){m.isPrimary ? ' — Monitor Utama' : ' — Proyektor HDMI'}
                    </option>
                  ))}
                  <option value="custom" className="bg-[#140E2C]">Custom Position (Manual Left / Top / Width / Height)</option>
                </select>
              </div>

              <div className="rounded-xl border border-violet-400/20 bg-[#0D0822]/85 p-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-violet-100">
                    Output Position (PC Extend HDMI)
                  </span>
                  <span className="text-[10px] text-violet-200/70 font-mono">
                    {draft.display.projectorMonitorId === 'custom' ? 'Custom' : 'Auto Monitor'}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  <div>
                    <label className="text-[10px] text-violet-200/70">Left</label>
                    <Input
                      type="number"
                      className="h-8 text-xs font-mono mt-0.5"
                      value={draft.display.outputPosition?.left ?? 1920}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          display: {
                            ...draft.display,
                            outputPosition: {
                              useCustomPosition: draft.display.projectorMonitorId === 'custom',
                              left: Number(e.target.value) || 0,
                              top: draft.display.outputPosition?.top ?? 0,
                              width: draft.display.outputPosition?.width ?? 1920,
                              height: draft.display.outputPosition?.height ?? 1080,
                            },
                          },
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-violet-200/70">Top</label>
                    <Input
                      type="number"
                      className="h-8 text-xs font-mono mt-0.5"
                      value={draft.display.outputPosition?.top ?? 0}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          display: {
                            ...draft.display,
                            outputPosition: {
                              useCustomPosition: draft.display.projectorMonitorId === 'custom',
                              left: draft.display.outputPosition?.left ?? 1920,
                              top: Number(e.target.value) || 0,
                              width: draft.display.outputPosition?.width ?? 1920,
                              height: draft.display.outputPosition?.height ?? 1080,
                            },
                          },
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-violet-200/70">Width</label>
                    <Input
                      type="number"
                      className="h-8 text-xs font-mono mt-0.5"
                      value={draft.display.outputPosition?.width ?? 1920}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          display: {
                            ...draft.display,
                            outputPosition: {
                              useCustomPosition: draft.display.projectorMonitorId === 'custom',
                              left: draft.display.outputPosition?.left ?? 1920,
                              top: draft.display.outputPosition?.top ?? 0,
                              width: Math.max(320, Number(e.target.value) || 1920),
                              height: draft.display.outputPosition?.height ?? 1080,
                            },
                          },
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-violet-200/70">Height</label>
                    <Input
                      type="number"
                      className="h-8 text-xs font-mono mt-0.5"
                      value={draft.display.outputPosition?.height ?? 1080}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          display: {
                            ...draft.display,
                            outputPosition: {
                              useCustomPosition: draft.display.projectorMonitorId === 'custom',
                              left: draft.display.outputPosition?.left ?? 1920,
                              top: draft.display.outputPosition?.top ?? 0,
                              width: draft.display.outputPosition?.width ?? 1920,
                              height: Math.max(240, Number(e.target.value) || 1080),
                            },
                          },
                        })
                      }
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="text-violet-200/75">Monitor Stage Display</label>
                <select
                  value={draft.display.stageMonitorId}
                  onChange={(e) => setDraft({ ...draft, display: { ...draft.display, stageMonitorId: e.target.value } })}
                  className={selectCls}
                >
                  {monitors.map((m) => (
                    <option key={m.id} value={m.id} className="bg-[#140E2C]">
                      {m.name} ({m.width}x{m.height})
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center justify-between pt-1">
                <span className="text-violet-100">Layar Penuh Otomatis di Proyektor HDMI</span>
                <Switch
                  checked={Boolean(draft.display.fullscreenOnLaunch)}
                  onCheckedChange={(v) =>
                    setDraft({ ...draft, display: { ...draft.display, fullscreenOnLaunch: v } })
                  }
                />
              </label>

              <div className="flex flex-wrap gap-2 pt-2">
                <Button
                  type="button"
                  size="sm"
                  variant="live"
                  onClick={async () => {
                    await updateSettings(draft);
                    const res = await openOutputWindow('projector', {
                      monitorId: draft.display.projectorMonitorId || 'display-2',
                      fullscreen: draft.display.fullscreenOnLaunch,
                      outputPosition: draft.display.outputPosition,
                    });
                    setProjectorOpen(res.isOpen);
                    notify(res.message);
                  }}
                >
                  {projectorOpen ? 'Terapkan & Fokus Live Output' : 'Buka Live Output (Proyektor)'}
                </Button>
                {projectorOpen && (
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={async () => {
                      await closeOutputWindow('projector');
                      setProjectorOpen(false);
                      notify('Live Output (Proyektor) ditutup.');
                    }}
                  >
                    Tutup Live Output (Proyektor)
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Default Typography &amp; Dynamic Lyrics</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-violet-200/75">Mode Default</label>
                  <select
                    value={draft.typography.displayMode}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        typography: {
                          ...draft.typography,
                          displayMode: e.target.value as AppSettings['typography']['displayMode'],
                        },
                      })
                    }
                    className={selectCls}
                  >
                    <option value="single_line" className="bg-[#140E2C]">1 Baris Besar (EasyWorship Default)</option>
                    <option value="double_line" className="bg-[#140E2C]">2 Baris (Double Line)</option>
                    <option value="two_words_progressive" className="bg-[#140E2C]">2 Kata/Baris + 2 Baris Progresif</option>
                    <option value="progressive" className="bg-[#140E2C]">Progresif 2-Baris</option>
                    <option value="paragraph" className="bg-[#140E2C]">Paragraf</option>
                  </select>
                </div>

                <div>
                  <label className="text-violet-200/75">Kebijakan Teks Panjang</label>
                  <select
                    value={draft.typography.longTextPolicy}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        typography: {
                          ...draft.typography,
                          longTextPolicy: e.target.value as AppSettings['typography']['longTextPolicy'],
                        },
                      })
                    }
                    className={selectCls}
                  >
                    <option value="shrink_then_split" className="bg-[#140E2C]">Kecilkan Proporsional lalu Pecah Slide</option>
                    <option value="auto_split" className="bg-[#140E2C]">Pecah Slide Otomatis Tanpa Memotong Kata</option>
                    <option value="wrap_two_lines" className="bg-[#140E2C]">Bungkus Maksimal 2 Baris</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center justify-between pt-2">
                <span className="text-violet-100">Lirik Huruf Kapital Semua (ALL CAPS)</span>
                <Switch
                  checked={Boolean(draft.typography.uppercaseLyrics)}
                  onCheckedChange={(v) =>
                    setDraft({
                      ...draft,
                      typography: { ...draft.typography, uppercaseLyrics: v },
                    })
                  }
                />
              </label>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Section 3: Bible Settings */}
      {activeSection === 'bible_voice' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          <Card>
            <CardHeader>
              <CardTitle>Pengaturan Alkitab</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div>
                <label className="text-violet-200/75">Versi Alkitab Default</label>
                <select
                  value={draft.bible.defaultVersionId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setDraft({ ...draft, bible: { ...draft.bible, defaultVersionId: id } });
                    void api.setDefaultBibleVersion(id);
                  }}
                  className={selectCls}
                >
                  {versions.map((v) => (
                    <option key={v.id} value={v.id} className="bg-[#140E2C]">
                      {v.code} — {v.name}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center justify-between pt-1">
                <span className="text-violet-100">Tampilkan Nomor Ayat di Proyektor</span>
                <Switch
                  checked={draft.bible.showVerseNumbers}
                  onCheckedChange={(v) => setDraft({ ...draft, bible: { ...draft.bible, showVerseNumbers: v } })}
                />
              </label>
              <label className="flex items-center justify-between">
                <span className="text-violet-100">Tampilkan Kode Versi (mis. TB) di Proyektor</span>
                <Switch
                  checked={draft.bible.showVersionOnProjector}
                  onCheckedChange={(v) =>
                    setDraft({ ...draft, bible: { ...draft.bible, showVersionOnProjector: v } })
                  }
                />
              </label>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Section 4: Media & Storage Paths */}
      {activeSection === 'media_storage' && (
        <div className="space-y-5">
          {/* Overview & Public Documents PC Setup */}
          <Card>
            <CardHeader className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <HardDrive className="h-4 w-4 text-violet-300" /> Pusat Penyimpanan PC &amp; Media Ibadah
                </CardTitle>
                <CardDescription>
                  Atur lokasi penyimpanan file video, gambar tema, hasil AI, impor lagu, dan backup agar mudah dikelola langsung lewat Windows Explorer di folder Publik Dokumen (C:\Users\Public\Documents\GENDEV WORSHIPME).
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  variant="live"
                  disabled={storageBusy}
                  onClick={async () => {
                    setStorageBusy(true);
                    try {
                      const res = await api.applyPublicDocsStorage();
                      const nextDraft = { ...draft, storage: res.settings.storage };
                      setDraft(nextDraft);
                      await updateSettings(nextDraft, { silent: true });
                      setStorageStatus(res.status);
                      notify(`Folder standar PC aktif: ${res.status.defaults.rootDir}`);
                    } catch (err) {
                      notify(err instanceof Error ? err.message : 'Gagal menyiapkan folder Public Documents');
                    } finally {
                      setStorageBusy(false);
                    }
                  }}
                >
                  <FolderCheck className="h-3.5 w-3.5" /> Gunakan Folder Public Documents (C:)
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={storageBusy}
                  onClick={async () => {
                    setStorageBusy(true);
                    try {
                      const res = await api.syncStorageMedia(draft.storage.mediaLibraryLocation);
                      setStorageStatus(res.status);
                      notify(
                        res.importedCount > 0
                          ? `${res.importedCount} file media baru dari folder PC berhasil dimasukkan ke Pustaka Media.`
                          : `Sinkron selesai (${res.totalScanned} file dipindai, semua sudah ada di Pustaka).`
                      );
                    } catch (err) {
                      notify(err instanceof Error ? err.message : 'Gagal menyinkronkan media dari folder PC');
                    } finally {
                      setStorageBusy(false);
                    }
                  }}
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Sinkronkan Media dari Folder PC
                </Button>
              </div>
            </CardHeader>

            <CardContent className="space-y-4 text-xs">
              <div className="rounded-xl border border-violet-400/25 bg-violet-950/35 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-violet-100 font-semibold">
                    Lokasi Standar PC Windows: <span className="font-mono text-emerald-300">{storageStatus?.defaults.rootDir || 'C:\\Users\\Public\\Documents\\GENDEV WORSHIPME'}</span>
                  </div>
                  <p className="text-[11px] text-violet-200/75 leading-relaxed">
                    Semua folder di bawah ini dapat Anda buka langsung di Windows Explorer. File video atau gambar yang Anda salin ke folder <strong>Media</strong> akan otomatis terbaca di Pustaka Media setelah klik <strong>Sinkronkan Media</strong>.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      const root = storageStatus?.defaults.rootDir || 'C:\\Users\\Public\\Documents\\GENDEV WORSHIPME';
                      const res = await api.openStorageFolder(root);
                      notify(
                        res.openedExternally
                          ? `Membuka Explorer: ${root}`
                          : `Folder siap digunakan di: ${res.resolvedPath}`
                      );
                    }}
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> Buka Folder Utama PC
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {(
                  [
                    {
                      key: 'mediaLibraryLocation' as const,
                      title: '1. Folder Media Library (Video, Gambar & Audio)',
                      purpose:
                        'Fungsi: Tempat menyimpan video latar tema, gambar pujian, dan musik/audio yang siap dipilih di tab Media & Editor Tema.',
                    },
                    {
                      key: 'importFolder' as const,
                      title: '2. Folder Impor Lagu & Alkitab',
                      purpose:
                        'Fungsi: Folder tujuan saat Anda mengimpor file lirik lagu, jadwal ibadah JSON, atau modul Alkitab offline.',
                    },
                    {
                      key: 'aiOutputLocation' as const,
                      title: '3. Folder Hasil AI Studio & Latar',
                      purpose:
                        'Fungsi: Menyimpan gambar latar, poster pengumuman, dan visual tema yang dibuat otomatis oleh Chatbot AI / AI Studio.',
                    },
                    {
                      key: 'backupLocation' as const,
                      title: '4. Folder Backup & Snapshot Jadwal',
                      purpose:
                        'Fungsi: Menyimpan cadangan otomatis database lagu, jadwal ibadah, dan konfigurasi agar aman saat pindah laptop.',
                    },
                    {
                      key: 'cacheLocation' as const,
                      title: '5. Folder Cache Sementara & Thumbnail',
                      purpose:
                        'Fungsi: Menyimpan pratinjau cepat (thumbnail) video dan file sementara agar slide tampil responsif tanpa jeda.',
                    },
                  ] as const
                ).map((field) => {
                  const stat = storageStatus?.folders.find((f) => f.key === field.key);
                  const currentVal = draft.storage[field.key];
                  return (
                    <div
                      key={field.key}
                      className="rounded-xl border border-violet-400/20 bg-[#0D0822]/85 p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-white">{field.title}</span>
                        {stat && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                              stat.exists
                                ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                                : 'bg-amber-500/15 border-amber-400/35 text-amber-200'
                            }`}
                          >
                            {stat.exists
                              ? `${stat.fileCount} file · ${(stat.totalBytes / (1024 * 1024)).toFixed(1)} MB`
                              : 'Belum dibuat'}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-violet-200/70 leading-relaxed">{field.purpose}</p>
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
                        <Input
                          value={currentVal}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              storage: { ...draft.storage, [field.key]: e.target.value },
                            })
                          }
                          className="font-mono text-[11px] flex-1"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            const picked = await api.pickStorageFolder(currentVal, field.title);
                            if (picked.path) {
                              const nextStorage = { ...draft.storage, [field.key]: picked.path };
                              setDraft({ ...draft, storage: nextStorage });
                              await api.ensureStorageDirs(nextStorage);
                              await loadStorageInfo();
                              notify(`Lokasi "${field.title}" diubah ke ${picked.path}`);
                            } else if (!picked.supported) {
                              notify('Pemilih folder grafis tersedia di aplikasi Windows PC. Anda tetap bisa mengetik path folder langsung di kolom ini.');
                            }
                          }}
                          title="Pilih folder dari PC"
                        >
                          <FolderSearch className="h-3.5 w-3.5" /> Pilih
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            await api.ensureStorageDirs(draft.storage);
                            const res = await api.openStorageFolder(currentVal);
                            await loadStorageInfo();
                            notify(
                              res.openedExternally
                                ? `Membuka folder di Explorer: ${currentVal}`
                                : `Folder diverifikasi siap: ${res.resolvedPath}`
                            );
                          }}
                          title="Buat & Buka Folder"
                        >
                          <FolderOpen className="h-3.5 w-3.5" /> Buka
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-violet-400/15">
                <span className="text-[11px] text-violet-200/75">
                  Klik <strong>Buat &amp; Verifikasi Semua Folder</strong> setelah mengubah lokasi secara manual agar seluruh direktori langsung dibuat di disk PC.
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={storageBusy}
                    onClick={async () => {
                      setStorageBusy(true);
                      try {
                        const st = await api.ensureStorageDirs(draft.storage);
                        setStorageStatus(st);
                        await updateSettings(draft, { silent: true });
                        notify('Semua folder penyimpanan berhasil dibuat dan disimpan.');
                      } finally {
                        setStorageBusy(false);
                      }
                    }}
                  >
                    <Save className="h-3.5 w-3.5" /> Buat &amp; Simpan Semua Folder
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={storageBusy}
                    onClick={async () => {
                      setStorageBusy(true);
                      try {
                        const res = await api.clearStorageCache();
                        setStorageStatus(res.status);
                        notify(
                          `Cache dibersihkan (${res.deletedFiles} file, ${(res.freedBytes / (1024 * 1024)).toFixed(2)} MB dibebaskan).`
                        );
                      } finally {
                        setStorageBusy(false);
                      }
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Bersihkan Cache
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Audio Fade & Playback Behavior */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Pengaturan Audio Fade &amp; Performa Pemutar Media</CardTitle>
              <CardDescription>
                Mengatur kehalusan volume musik/video saat dihentikan atau berpindah antar lagu/slide di Proyektor
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-xl border border-violet-400/20 bg-[#0D0822]/85 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">Durasi Audio Fade Out (detik)</span>
                  <span className="font-mono font-bold text-violet-200">{draft.media.fadeDurationSec} dtk</span>
                </div>
                <p className="text-[11px] text-violet-200/70">
                  Fungsi: Menentukan berapa lama suara musik/video turun perlahan hingga senyap saat menekan tombol Fade Out di pemutar media.
                </p>
                <Input
                  type="number"
                  min={1}
                  max={15}
                  value={draft.media.fadeDurationSec}
                  onChange={(e) =>
                    setDraft({ ...draft, media: { ...draft.media, fadeDurationSec: Number(e.target.value) || 3 } })
                  }
                />
              </div>

              <div className="rounded-xl border border-violet-400/20 bg-[#0D0822]/85 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">Auto-Fade Menjelang Akhir Video (detik)</span>
                  <span className="font-mono font-bold text-violet-200">{draft.media.autoFadeNearEndSec} dtk</span>
                </div>
                <p className="text-[11px] text-violet-200/70">
                  Fungsi: Mengecilkan suara secara otomatis sekian detik sebelum video berakhir agar transisi ke doa atau khotbah terdengar halus.
                </p>
                <Input
                  type="number"
                  min={0}
                  max={20}
                  value={draft.media.autoFadeNearEndSec}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      media: { ...draft.media, autoFadeNearEndSec: Number(e.target.value) || 0 },
                    })
                  }
                />
              </div>

              <label className="flex items-center justify-between rounded-xl border border-violet-400/20 bg-[#0D0822]/85 p-3.5 cursor-pointer">
                <div>
                  <div className="font-semibold text-white">Akselerasi GPU Video (Hardware Acceleration)</div>
                  <p className="text-[11px] text-violet-200/70 mt-0.5">
                    Membantu video HD 1080p dan animasi latar tema berjalan mulus di laptop.
                  </p>
                </div>
                <Switch
                  checked={draft.media.hardwareAcceleration}
                  onCheckedChange={(v) =>
                    setDraft({ ...draft, media: { ...draft.media, hardwareAcceleration: v } })
                  }
                />
              </label>

              <label className="flex items-center justify-between rounded-xl border border-violet-400/20 bg-[#0D0822]/85 p-3.5 cursor-pointer">
                <div>
                  <div className="font-semibold text-white">Simpan Cache Thumbnail Media</div>
                  <p className="text-[11px] text-violet-200/70 mt-0.5">
                    Mempercepat pembukaan daftar tema video &amp; tab Media Library.
                  </p>
                </div>
                <Switch
                  checked={draft.media.thumbnailCaching}
                  onCheckedChange={(v) =>
                    setDraft({ ...draft, media: { ...draft.media, thumbnailCaching: v } })
                  }
                />
              </label>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Section 5: Network, Remote & Keyboard Shortcuts */}
      {activeSection === 'network_shortcuts' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          <Card>
            <CardHeader>
              <CardTitle>Network &amp; Stage Display LAN Server</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <label className="flex items-center justify-between">
                <span className="text-violet-100">Aktifkan Stage Display LAN Server (Wi-Fi)</span>
                <Switch
                  checked={draft.network.remoteServerEnabled}
                  onCheckedChange={(v) =>
                    setDraft({ ...draft, network: { ...draft.network, remoteServerEnabled: v } })
                  }
                />
              </label>
              <label className="flex items-center justify-between">
                <span className="text-violet-100">Batasi Hanya Jaringan Lokal (Tidak ke Publik)</span>
                <Switch
                  checked={draft.network.bindLocalOnly}
                  onCheckedChange={(v) => setDraft({ ...draft, network: { ...draft.network, bindLocalOnly: v } })}
                />
              </label>
              <div>
                <label className="text-violet-200/75">Port Server LAN</label>
                <Input
                  type="number"
                  value={draft.network.remotePort}
                  onChange={(e) =>
                    setDraft({ ...draft, network: { ...draft.network, remotePort: Number(e.target.value) } })
                  }
                  className="mt-1"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Keyboard Shortcuts</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-violet-200/75">Slide Berikutnya</label>
                <Input
                  value={draft.shortcuts.nextSlide}
                  onChange={(e) =>
                    setDraft({ ...draft, shortcuts: { ...draft.shortcuts, nextSlide: e.target.value } })
                  }
                  className="mt-1"
                />
              </div>
              <div>
                <label className="text-violet-200/75">Slide Sebelumnya</label>
                <Input
                  value={draft.shortcuts.prevSlide}
                  onChange={(e) =>
                    setDraft({ ...draft, shortcuts: { ...draft.shortcuts, prevSlide: e.target.value } })
                  }
                  className="mt-1"
                />
              </div>
              <div>
                <label className="text-violet-200/75">Black Screen</label>
                <Input
                  value={draft.shortcuts.blackScreen}
                  onChange={(e) =>
                    setDraft({ ...draft, shortcuts: { ...draft.shortcuts, blackScreen: e.target.value } })
                  }
                  className="mt-1"
                />
              </div>
              <div>
                <label className="text-violet-200/75">Clear Screen</label>
                <Input
                  value={draft.shortcuts.clearScreen}
                  onChange={(e) =>
                    setDraft({ ...draft, shortcuts: { ...draft.shortcuts, clearScreen: e.target.value } })
                  }
                  className="mt-1"
                />
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Section 6: Backup, Pindah Laptop & Restore */}
      {activeSection === 'backup' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Panel 1: Export Paket Migrasi (.gendev) */}
            <Card className="lg:col-span-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Archive className="h-4 w-4 text-violet-300" />
                  Backup Penuh &amp; Pindah Laptop (.gendev)
                </CardTitle>
                <CardDescription>
                  Kemas seluruh lagu, tema, pengaturan, playlist, jadwal ibadah, dan file media asli ke dalam 1 file portabel untuk dipindahkan ke laptop lain.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                {currentLaptopStats && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 rounded-xl border border-violet-400/20 bg-[#0D0822]/75 p-3">
                    <div>
                      <div className="text-violet-200/60">Lagu &amp; Cue</div>
                      <div className="text-base font-semibold text-white tabular-nums mt-0.5">
                        {currentLaptopStats.songs}
                      </div>
                    </div>
                    <div>
                      <div className="text-violet-200/60">Tema Kustom</div>
                      <div className="text-base font-semibold text-white tabular-nums mt-0.5">
                        {currentLaptopStats.customThemes}
                      </div>
                    </div>
                    <div>
                      <div className="text-violet-200/60">Item Media</div>
                      <div className="text-base font-semibold text-white tabular-nums mt-0.5">
                        {currentLaptopStats.media}
                      </div>
                    </div>
                    <div>
                      <div className="text-violet-200/60">Jadwal Ibadah</div>
                      <div className="text-base font-semibold text-white tabular-nums mt-0.5">
                        {currentLaptopStats.services}
                      </div>
                    </div>
                    <div>
                      <div className="text-violet-200/60">Playlist Aktif</div>
                      <div className="text-base font-semibold text-white tabular-nums mt-0.5">
                        {currentLaptopStats.playlist}
                      </div>
                    </div>
                    <div>
                      <div className="text-violet-200/60">Aset Media Lokal</div>
                      <div className="text-base font-semibold text-white tabular-nums mt-0.5">
                        {currentLaptopStats.idbCount} ({formatBackupBytes(currentLaptopStats.idbBytes)})
                      </div>
                    </div>
                  </div>
                )}

                <div className="space-y-1.5 text-violet-100/85 rounded-xl border border-violet-400/15 bg-[#120B2B]/55 p-3">
                  <div className="font-semibold text-white">Yang ikut tersimpan di dalam paket migrasi:</div>
                  <ul className="space-y-1 text-[11px] text-violet-200/80 list-disc pl-4">
                    <li>Semua pengaturan aplikasi, monitor, pintasan keyboard, dan Layar Logo (G)</li>
                    <li>Semua tema kustom, gaya teks default Lagu, Alkitab, dan Jadwal Pelayanan</li>
                    <li>Semua daftar lagu, lirik, slide kustom, cue marker, dan pemetaan tema lagu</li>
                    <li>Playlist aktif (termasuk lirik pendamping video) &amp; semua jadwal ibadah tersimpan</li>
                    <li>Bookmark, riwayat Alkitab, versi Alkitab impor, serta file gambar/video/audio</li>
                  </ul>
                </div>

                <label className="flex items-start gap-2.5 rounded-xl border border-violet-400/20 bg-[#0D0822]/70 p-3 cursor-pointer hover:border-violet-400/45 transition-colors">
                  <input
                    type="checkbox"
                    checked={includeMediaInBackup}
                    onChange={(e) => setIncludeMediaInBackup(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-violet-500 cursor-pointer"
                  />
                  <div>
                    <div className="font-medium text-white">
                      Sertakan file media asli (Gambar, Video, Audio &amp; Logo)
                    </div>
                    <div className="text-[11px] text-violet-200/70 mt-0.5">
                      Wajib dicentang saat pindah ke laptop baru agar video, gambar background, dan logo tetap tampil tanpa perlu unggah ulang.
                    </div>
                  </div>
                </label>

                <div className="flex flex-wrap gap-2.5 pt-1">
                  <Button
                    type="button"
                    variant="live"
                    disabled={backupBusy}
                    onClick={() => void handleExportPortableArchive()}
                  >
                    <Download className="h-4 w-4" />
                    {backupBusy ? 'Memproses...' : 'Unduh Paket Migrasi (.gendev)'}
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    disabled={backupBusy}
                    onClick={() => void handleExportBackupJson()}
                  >
                    <Download className="h-4 w-4" /> Backup Ringkas (.json)
                  </Button>

                  <Button
                    type="button"
                    variant="secondary"
                    disabled={backupBusy}
                    onClick={async () => {
                      setBackupBusy(true);
                      setBackupError(null);
                      try {
                        const snap = await api.createServerSnapshot();
                        notify(`Snapshot tersimpan di server: ${snap.filename}`);
                      } catch (err) {
                        const msg = err instanceof Error ? err.message : 'Gagal menyimpan snapshot lokal.';
                        setBackupError(msg);
                        notify(msg);
                      } finally {
                        setBackupBusy(false);
                      }
                    }}
                  >
                    Simpan Snapshot Lokal
                  </Button>
                </div>

                {backupProgress &&
                  backupBusy &&
                  (backupProgress.phase === 'collecting' ||
                    backupProgress.phase === 'assets' ||
                    backupProgress.phase === 'packaging') && (
                    <div className="space-y-1.5 rounded-xl border border-violet-400/25 bg-[#0D0822]/85 p-3">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-violet-100 truncate pr-2">{backupProgress.detail}</span>
                        <span className="font-semibold text-white tabular-nums shrink-0">
                          {backupProgress.percent}%
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-violet-950/80 overflow-hidden">
                        <div
                          className="h-full bg-violet-500 transition-all duration-200"
                          style={{ width: `${Math.max(4, Math.min(100, backupProgress.percent))}%` }}
                        />
                      </div>
                    </div>
                  )}

                {backupError && (
                  <div className="rounded-xl border border-rose-400/35 bg-rose-950/40 p-3 space-y-2 text-[11px] text-rose-100">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 text-rose-300 shrink-0 mt-0.5" />
                      <span className="leading-relaxed">{backupError}</span>
                    </div>
                    {includeMediaInBackup && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={backupBusy}
                        onClick={() => void handleExportPortableArchive(false)}
                      >
                        Unduh Backup .gendev Tanpa File Media
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Panel 2: Pulihkan Backup di Laptop Ini */}
            <Card className="lg:col-span-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Laptop className="h-4 w-4 text-violet-300" />
                  Pulihkan Data di Laptop Ini (Restore)
                </CardTitle>
                <CardDescription>
                  Buka file <span className="font-mono text-violet-200">.gendev</span> atau{' '}
                  <span className="font-mono text-violet-200">.json</span> dari laptop sebelumnya untuk memindahkan semua data secara utuh.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-violet-400/35 bg-[#0D0822]/75 px-4 py-6 text-center cursor-pointer hover:border-violet-400/70 hover:bg-violet-500/10 transition-colors">
                  <Upload className="h-6 w-6 text-violet-300" />
                  <div className="font-medium text-white">
                    Pilih File Backup (.gendev / .json)
                  </div>
                  <div className="text-[11px] text-violet-200/70">
                    Isi paket akan diperiksa terlebih dahulu sebelum data diterapkan ke laptop ini
                  </div>
                  <input
                    type="file"
                    accept=".gendev,.gwbackup,.zip,.json,application/json,application/zip"
                    onChange={(e) => void handleSelectRestoreFile(e)}
                    disabled={backupBusy}
                    className="hidden"
                  />
                </label>

                {pendingRestoreFile && pendingRestoreSummary && (
                  <div className="space-y-3 rounded-xl border border-violet-400/35 bg-[#120B2B]/90 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">
                          {pendingRestoreFile.name}
                        </div>
                        <div className="text-[11px] text-violet-200/75 mt-0.5 tabular-nums">
                          {formatBackupBytes(pendingRestoreFile.size)} · Diekspor{' '}
                          {new Date(pendingRestoreSummary.exportedAt).toLocaleString('id-ID')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPendingRestoreFile(null);
                          setPendingRestoreSummary(null);
                        }}
                        className="text-[11px] text-violet-300 hover:text-white cursor-pointer whitespace-nowrap"
                      >
                        Batal
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 rounded-lg border border-violet-400/15 bg-[#0D0822]/80 p-2.5">
                      <div>
                        <span className="text-violet-200/60">Lagu: </span>
                        <span className="font-semibold text-white tabular-nums">
                          {pendingRestoreSummary.songCount}
                        </span>
                      </div>
                      <div>
                        <span className="text-violet-200/60">Tema Kustom: </span>
                        <span className="font-semibold text-white tabular-nums">
                          {pendingRestoreSummary.customThemeCount}
                        </span>
                      </div>
                      <div>
                        <span className="text-violet-200/60">Media: </span>
                        <span className="font-semibold text-white tabular-nums">
                          {pendingRestoreSummary.mediaCount}
                        </span>
                      </div>
                      <div>
                        <span className="text-violet-200/60">Jadwal: </span>
                        <span className="font-semibold text-white tabular-nums">
                          {pendingRestoreSummary.serviceCount}
                        </span>
                      </div>
                      <div>
                        <span className="text-violet-200/60">Playlist: </span>
                        <span className="font-semibold text-white tabular-nums">
                          {pendingRestoreSummary.playlistCount}
                        </span>
                      </div>
                      <div>
                        <span className="text-violet-200/60">File Aset: </span>
                        <span className="font-semibold text-white tabular-nums">
                          {pendingRestoreSummary.assetFileCount} ({formatBackupBytes(pendingRestoreSummary.assetTotalBytes)})
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="font-medium text-white">Mode Pemulihan:</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setRestoreMode('replace')}
                          className={`text-left rounded-xl border p-2.5 transition-colors cursor-pointer ${
                            restoreMode === 'replace'
                              ? 'border-violet-400 bg-violet-600/20 text-white'
                              : 'border-violet-400/20 bg-[#0D0822]/70 text-violet-200/80 hover:border-violet-400/45'
                          }`}
                        >
                          <div className="font-semibold">Timpa Penuh (Pindah Laptop)</div>
                          <div className="text-[11px] opacity-80 mt-0.5">
                            Mengganti data laptop ini persis seperti laptop asal.
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setRestoreMode('merge')}
                          className={`text-left rounded-xl border p-2.5 transition-colors cursor-pointer ${
                            restoreMode === 'merge'
                              ? 'border-violet-400 bg-violet-600/20 text-white'
                              : 'border-violet-400/20 bg-[#0D0822]/70 text-violet-200/80 hover:border-violet-400/45'
                          }`}
                        >
                          <div className="font-semibold">Gabungkan (Merge)</div>
                          <div className="text-[11px] opacity-80 mt-0.5">
                            Mempertahankan data yang ada &amp; menambah data dari backup.
                          </div>
                        </button>
                      </div>
                    </div>

                    {restoreMode === 'replace' && (
                      <div className="flex items-start gap-2 rounded-lg border border-amber-400/30 bg-amber-950/35 px-3 py-2 text-[11px] text-amber-100">
                        <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
                        <span>
                          Mode Timpa Penuh akan mengganti seluruh daftar lagu, media, jadwal, tema, dan pengaturan pada laptop ini dengan isi paket backup.
                        </span>
                      </div>
                    )}

                    <Button
                      type="button"
                      variant="live"
                      className="w-full"
                      disabled={backupBusy}
                      onClick={() => void handleConfirmRestore()}
                    >
                      <Upload className="h-4 w-4" />
                      {backupBusy ? 'Memulihkan Data...' : 'Pulihkan Data Sekarang'}
                    </Button>
                  </div>
                )}

                {restoreCompleteInfo && (
                  <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/40 p-3.5 space-y-2.5 text-emerald-100">
                    <div className="flex items-center gap-2 font-semibold text-white">
                      <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0" />
                      <span>Semua Data Berhasil Dipulihkan</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-emerald-100/85 tabular-nums">
                      {restoreCompleteInfo.summary.songCount} lagu,{' '}
                      {restoreCompleteInfo.summary.customThemeCount} tema kustom,{' '}
                      {restoreCompleteInfo.summary.mediaCount} item media,{' '}
                      {restoreCompleteInfo.restoredAssets} file aset media, dan{' '}
                      {restoreCompleteInfo.summary.playlistCount} item playlist telah aktif.
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="border-emerald-400/40 text-emerald-100 hover:bg-emerald-500/20"
                      onClick={() => window.location.reload()}
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Muat Ulang Aplikasi Sekarang
                    </Button>
                  </div>
                )}

                {backupProgress &&
                  backupBusy &&
                  (backupProgress.phase === 'unpacking' ||
                    backupProgress.phase === 'restoring_assets' ||
                    backupProgress.phase === 'restoring_db' ||
                    backupProgress.phase === 'finalizing') && (
                    <div className="space-y-1.5 rounded-xl border border-violet-400/25 bg-[#0D0822]/85 p-3">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-violet-100 truncate pr-2">{backupProgress.detail}</span>
                        <span className="font-semibold text-white tabular-nums shrink-0">
                          {backupProgress.percent}%
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-violet-950/80 overflow-hidden">
                        <div
                          className="h-full bg-violet-500 transition-all duration-200"
                          style={{ width: `${Math.max(4, Math.min(100, backupProgress.percent))}%` }}
                        />
                      </div>
                    </div>
                  )}

                <div className="text-[11px] text-violet-200/65 pt-1">
                  Versi Aplikasi: <span className="font-mono text-violet-200">{draft.updates.currentVersion}</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
