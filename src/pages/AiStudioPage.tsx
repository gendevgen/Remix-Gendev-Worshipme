import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  History,
  Image as ImageIcon,
  ImagePlus,
  ListPlus,
  Loader2,
  LogOut,
  Megaphone,
  MessageSquare,
  Mic,
  MicOff,
  Monitor,
  Music2,
  Palette,
  Plus,
  Save,
  Send,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserCheck,
  Wand2,
  X,
} from 'lucide-react';
import { api } from '@/src/services/api';
import {
  signInWithDesktopProfile,
  signInWithGoogle,
  signOutGoogle,
  subscribeGoogleAuthState,
  type GoogleAccountProfile,
} from '@/src/services/googleAuth';
import { isTauriDesktop } from '@/src/services/platform';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { SlideCanvas } from '@/src/components/SlideCanvas';
import { GeminiModelsPanel } from '@/src/components/GeminiModelsPanel';
import { formatLyricsPerLineClean, generateSlidesFromLyrics } from '@/src/utils/dynamicLyrics';
import { downloadThemeJsonFile, exportThemeToJson } from '@/src/utils/themePortability';
import {
  createFreshSession,
  loadSavedChatSessions,
  nowTimeStr,
  persistChatSessions,
  type ChatMessage,
  type ChatSession,
} from '@/src/utils/aiChatSessions';
import { Button } from '@/src/components/ui/button';
import { Input, Textarea } from '@/src/components/ui/input';
import type {
  AiChatMode,
  AiChatResponse,
  AiThemeFromImagePayload,
  AIProviderConfig,
  BibleVerse,
  BibleVersion,
  LyricsSourceId,
  PlaylistItem,
  WorshipTheme,
} from '@/src/types';

const MODE_OPTIONS: Array<{
  id: AiChatMode;
  label: string;
  placeholder: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'auto',
    label: 'Otomatis',
    placeholder: 'Tanya apa saja, cari lirik, ayat ("maz 1 1-10"), atau tempel gambar referensi tema...',
    icon: Sparkles,
  },
  {
    id: 'theme',
    label: 'Buat Tema AI',
    placeholder: 'Lampirkan/Ctrl+V gambar referensi di bawah & tulis arahan gaya Motion Lyric...',
    icon: Palette,
  },
  {
    id: 'lyrics',
    label: 'Cari Lirik',
    placeholder: 'Ketik judul lagu atau potongan lirik (mis. Bapa Engkau Sungguh Baik, Kubersyukur)...',
    icon: Music2,
  },
  {
    id: 'bible',
    label: 'Cari Alkitab',
    placeholder: 'Ketik referensi singkat ("maz 1 1-10", "yoh 1-10") atau tema ("ayat tentang kasih")...',
    icon: BookOpen,
  },
  {
    id: 'sermon',
    label: 'Slide Khotbah',
    placeholder: 'Tempel catatan atau garis besar khotbah untuk diubah menjadi slide proyektor...',
    icon: FileText,
  },
  {
    id: 'announcement',
    label: 'Warta & Alert',
    placeholder: 'Tempel warta jemaat untuk dirapikan menjadi slide + teks Live Alert...',
    icon: Megaphone,
  },
  {
    id: 'backdrop',
    label: 'Latar 16:9',
    placeholder: 'Deskripsikan latar ibadah 16:9 (mis. cahaya keemasan malam tenang untuk penyembahan)...',
    icon: ImageIcon,
  },
  {
    id: 'general',
    label: 'Chat Umum',
    placeholder: 'Tanya apa saja: susun liturgi, renungan, terjemahan, atau tips multimedia gereja...',
    icon: MessageSquare,
  },
];

const THEME_SAMPLE_SLIDE = {
  id: 'ai-chat-theme-preview',
  label: 'Motion Lyric AI',
  sectionType: 'chorus' as const,
  text: 'YESUS KAU\nTERANG DUNIA\nDI HIDUPKU',
  lines: ['YESUS KAU', 'TERANG DUNIA', 'DI HIDUPKU'],
};

const QUICK_PROMPTS: Array<{ label: string; prompt: string; mode: AiChatMode }> = [
  {
    label: 'Cari lirik Bapa Engkau Sungguh Baik',
    prompt: 'Carikan lirik lagu Bapa Engkau Sungguh Baik',
    mode: 'lyrics',
  },
  {
    label: 'Ayat cepat: maz 1 1-10',
    prompt: 'maz 1 1-10',
    mode: 'bible',
  },
  {
    label: 'Ayat tentang pengharapan',
    prompt: 'Carikan ayat Alkitab tentang pengharapan dan kekuatan dari Tuhan',
    mode: 'bible',
  },
  {
    label: 'Desain latar penyembahan 16:9',
    prompt: 'Buatkan latar belakang ibadah cahaya keemasan lembut langit malam yang tenang',
    mode: 'backdrop',
  },
  {
    label: 'Susun urutan ibadah Minggu',
    prompt: 'Bantu susun urutan ibadah Minggu pagi dengan tema Syukur & Pengharapan',
    mode: 'general',
  },
];

const DEFAULT_SONG_BG = '/src/assets/images/bg_worship_light_rays_1795844114752.jpg';
const DEFAULT_BIBLE_BG = '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg';
const DEFAULT_SERMON_BG = '/src/assets/images/bg_worship_abstract_waves_1795844117461.jpg';
const DEFAULT_ANN_BG = '/src/assets/images/bg_worship_golden_sky_1795844115592.jpg';

function readImageFileToDataUrl(file: File): Promise<{ dataUrl: string; mimeType: string; name: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl.startsWith('data:image/')) {
        reject(new Error('File harus berupa gambar (PNG, JPG, WEBP, atau GIF).'));
        return;
      }
      resolve({
        dataUrl,
        mimeType: file.type || 'image/png',
        name: file.name || 'referensi-tema.png',
      });
    };
    reader.onerror = () => reject(new Error('Gagal membaca gambar referensi.'));
    reader.readAsDataURL(file);
  });
}

export function AiStudioPage() {
  const {
    previewState,
    setPreviewState,
    sendPlaylistItemToPreview,
    nextPreviewSlide,
    prevPreviewSlide,
    liveState,
    takePreviewToLive,
    sendItemDirectlyToLive,
    updateLive,
    playlist,
    setPlaylistAndSync,
    addToPlaylist,
    setActivePage,
    settings,
    defaultTheme,
    saveTheme,
    applyThemeToPlaylistItem,
    applyThemeToAllSongs,
    notify,
  } = useWorshipStore();

  const [authReady, setAuthReady] = useState(false);
  const [googleUser, setGoogleUser] = useState<GoogleAccountProfile | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showDesktopLogin, setShowDesktopLogin] = useState(() => isTauriDesktop());
  const [desktopEmailInput, setDesktopEmailInput] = useState('');
  const [desktopNameInput, setDesktopNameInput] = useState('');

  const [mode, setMode] = useState<AiChatMode>('auto');
  const [rightPanelTab, setRightPanelTab] = useState<'preview' | 'settings'>('preview');
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);
  const [sessions, setSessions] = useState<ChatSession[]>(() => loadSavedChatSessions(null));
  const [activeSessionId, setActiveSessionId] = useState<string>(() => {
    const initial = loadSavedChatSessions(null);
    return initial[0]?.id || '';
  });
  const [inputText, setInputText] = useState('');
  const [pendingRefImage, setPendingRefImage] = useState<{
    dataUrl: string;
    mimeType: string;
    name: string;
  } | null>(null);
  const [themeBackdropMode, setThemeBackdropMode] =
    useState<NonNullable<AiThemeFromImagePayload['backdropMode']>>('motion_ai');
  const [sending, setSending] = useState(false);
  const [savingMsgId, setSavingMsgId] = useState<string | null>(null);
  const [selectedSourceByMsgId, setSelectedSourceByMsgId] = useState<Record<string, LyricsSourceId>>({});
  const [savedSourceKeys, setSavedSourceKeys] = useState<Record<string, string>>({});
  const [listening, setListening] = useState(false);
  const [bibleVersionId, setBibleVersionId] = useState(settings.bible.defaultVersionId || 'tb-id');
  const [bibleVersions, setBibleVersions] = useState<BibleVersion[]>([]);
  const [activeModelLabel, setActiveModelLabel] = useState(() =>
    isTauriDesktop() ? 'Pollinations AI (Gratis · Non-Google)' : 'gemini-4-hydrogen'
  );
  const [geminiConfigured, setGeminiConfigured] = useState(false);

  // Local / LAN Providers inside Settings tab
  const [providers, setProviders] = useState<AIProviderConfig[]>([]);
  const [newProvider, setNewProvider] = useState({
    name: '',
    providerType: 'ollama' as AIProviderConfig['providerType'],
    endpoint: 'http://127.0.0.1:11434',
    model: 'llama3.1:8b',
    requiresInternet: false,
  });

  const googleEmail = googleUser?.email ?? null;

  useEffect(() => {
    return subscribeGoogleAuthState(({ ready, user }) => {
      setAuthReady(ready);
      setGoogleUser(user);
    });
  }, []);

  useEffect(() => {
    if (!authReady) return;
    const accountSessions = loadSavedChatSessions(googleEmail);
    setSessions(accountSessions);
    setActiveSessionId(accountSessions[0]?.id || '');
    setHistoryDrawerOpen(false);
  }, [authReady, googleEmail]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) || sessions[0] || createFreshSession(googleEmail),
    [activeSessionId, googleEmail, sessions]
  );
  const messages = activeSession.messages;

  const setMessages = (updater: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])) => {
    setSessions((prevSessions) => {
      const targetId = activeSession.id;
      const next = prevSessions.map((sess) => {
        if (sess.id !== targetId) return sess;
        const nextMsgs = typeof updater === 'function' ? updater(sess.messages) : updater;
        const firstUser = nextMsgs.find((m) => m.role === 'user');
        const nextTitle = firstUser
          ? firstUser.text.trim().slice(0, 44) + (firstUser.text.trim().length > 44 ? '…' : '')
          : sess.title;
        return {
          ...sess,
          title: nextTitle,
          updatedAt: new Date().toISOString(),
          messages: nextMsgs,
        };
      });
      persistChatSessions(next, googleEmail);
      return next;
    });
  };

  const handleStartNewChat = () => {
    const fresh = createFreshSession(googleEmail);
    setSessions((prev) => {
      const next = [fresh, ...prev];
      persistChatSessions(next, googleEmail);
      return next;
    });
    setActiveSessionId(fresh.id);
    setHistoryDrawerOpen(false);
  };

  const handleDeleteSession = (id: string) => {
    setSessions((prev) => {
      const filtered = prev.filter((s) => s.id !== id);
      const next = filtered.length > 0 ? filtered : [createFreshSession(googleEmail)];
      persistChatSessions(next, googleEmail);
      if (activeSession.id === id) {
        setActiveSessionId(next[0].id);
      }
      return next;
    });
  };

  const handleGoogleLogin = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const profile = await signInWithGoogle();
      setGoogleUser(profile);
      notify(`Berhasil masuk sebagai ${profile.email}. Akun tersimpan untuk Chatbot AI.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.';
      setAuthError(msg);
      setShowDesktopLogin(true);
      notify(msg);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleDesktopProfileLogin = async (presetEmail?: string, presetName?: string) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const profile = await signInWithDesktopProfile(
        presetEmail ?? desktopEmailInput,
        presetName ?? desktopNameInput
      );
      setGoogleUser(profile);
      notify(`Masuk mode laptop sebagai ${profile.email}. Riwayat Chatbot AI tersimpan otomatis.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk ke profil Chatbot AI.';
      setAuthError(msg);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleLogout = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOutGoogle();
      setGoogleUser(null);
      setInputText('');
      notify('Berhasil logout dari akun Google Chatbot AI.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal logout dari akun Google.');
    } finally {
      setAuthBusy(false);
    }
  };

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const themeImageInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    api.getBibleVersions().then(setBibleVersions).catch(() => {});
    api.getAiProviders().then(setProviders).catch(() => {});
    api
      .getGeminiModels()
      .then((res) => {
        setActiveModelLabel(res.activeModel || 'gemini-4-hydrogen');
        setGeminiConfigured(res.configured);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const activeModeMeta = useMemo(
    () => MODE_OPTIONS.find((m) => m.id === mode) || MODE_OPTIONS[0],
    [mode]
  );

  // Helpers to convert chat results directly into Preview / Live / Schedule items
  const buildSongPlaylistItem = (song: NonNullable<AiChatResponse['songResult']>): PlaylistItem => {
    const clean = formatLyricsPerLineClean(song.rawLyrics);
    const activeMode = previewState.typography.displayMode || 'single_line';
    const slides = generateSlidesFromLyrics(
      clean.cleanedLyrics || song.rawLyrics,
      activeMode,
      previewState.typography.longTextPolicy
    );
    return {
      id: `ai-preview-song-${Date.now()}`,
      type: 'song',
      title: song.title,
      subtitle: song.artist || 'Tim Pujian',
      rawLyrics: clean.cleanedLyrics || song.rawLyrics,
      slides:
        slides.length > 0
          ? slides
          : clean.lines.map((ln, idx) => ({
              id: `ai-sl-${idx}-${Date.now()}`,
              label: `Slide ${idx + 1}`,
              sectionType: 'verse' as const,
              text: ln,
              lines: [ln],
            })),
      themeId: defaultTheme?.id,
      backgroundUrl:
        defaultTheme?.backgroundType === 'image' || defaultTheme?.backgroundType === 'video'
          ? defaultTheme.backgroundUrl || DEFAULT_SONG_BG
          : defaultTheme?.backgroundType === 'motion'
          ? undefined
          : DEFAULT_SONG_BG,
      backgroundType: defaultTheme?.backgroundType || 'image',
      motionPreset: defaultTheme?.motionPreset,
      backgroundColor: defaultTheme?.backgroundColor,
      customTypography: defaultTheme?.typography,
    };
  };

  const buildBiblePlaylistItem = (title: string, verses: BibleVerse[]): PlaylistItem => ({
    id: `ai-preview-bible-${Date.now()}`,
    type: 'bible',
    title,
    subtitle: verses[0]?.versionCode || 'TB',
    slides: verses.map((v, idx) => ({
      id: `ai-bv-${idx}-${Date.now()}`,
      label: `${v.bookName} ${v.chapter}:${v.verse}`,
      sectionType: 'scripture',
      text: `${v.verse}. ${v.text}`,
      lines: [`${v.verse}. ${v.text}`],
      reference: `${v.bookName} ${v.chapter}:${v.verse}`,
      bibleVersion: v.versionCode || 'TB',
    })),
    backgroundUrl: DEFAULT_BIBLE_BG,
    backgroundType: 'image',
  });

  const handlePreviewSongDirect = (song: NonNullable<AiChatResponse['songResult']>, startIdx = 0) => {
    const item = buildSongPlaylistItem(song);
    sendPlaylistItemToPreview(item, Math.min(startIdx, Math.max(0, item.slides.length - 1)));
    setRightPanelTab('preview');
    notify(`"${song.title}" ditampilkan langsung di Preview.`);
  };

  const handleLiveSongDirect = (song: NonNullable<AiChatResponse['songResult']>) => {
    const item = buildSongPlaylistItem(song);
    void sendItemDirectlyToLive(item, 0);
    setRightPanelTab('preview');
    notify(`"${song.title}" langsung tayang ke Live Proyektor.`);
  };

  const handleScheduleSongDirect = async (song: NonNullable<AiChatResponse['songResult']>) => {
    const item = buildSongPlaylistItem(song);
    await addToPlaylist(item);
    sendPlaylistItemToPreview(item, 0);
    setRightPanelTab('preview');
  };

  const handleSaveSongToLibrary = async (
    msgId: string,
    song: NonNullable<AiChatResponse['songResult']>,
    sourceId?: string
  ) => {
    setSavingMsgId(msgId);
    try {
      const created = await api.createSong({
        title: song.title,
        artist: song.artist || 'Tim Pujian',
        category: song.category || 'Pujian & Penyembahan',
        theme: song.theme || 'Pujian & Penyembahan',
        language: 'Indonesia',
        rawLyrics: song.rawLyrics,
        notes: `Ditambahkan dari Chatbot AI (${song.sources[0]?.title || 'Multi-Sumber'})`,
      });
      if (sourceId) {
        setSavedSourceKeys((prev) => ({ ...prev, [`${msgId}:${sourceId}`]: created.id }));
      }
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, savedSongId: created.id } : m))
      );
      notify(`Lagu "${song.title}" berhasil disimpan ke Database Lagu baru.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan lagu baru.');
    } finally {
      setSavingMsgId(null);
    }
  };

  const handlePreviewVerses = (label: string, verses: BibleVerse[], startIndex = 0) => {
    if (verses.length === 0) return;
    const item = buildBiblePlaylistItem(label, verses);
    sendPlaylistItemToPreview(item, startIndex);
    setRightPanelTab('preview');
    notify(`${label} ditampilkan di Preview.`);
  };

  const handleLiveVerses = (label: string, verses: BibleVerse[], startIndex = 0) => {
    if (verses.length === 0) return;
    const item = buildBiblePlaylistItem(label, verses);
    void sendItemDirectlyToLive(item, startIndex);
    setRightPanelTab('preview');
  };

  const handleScheduleVerses = async (label: string, verses: BibleVerse[]) => {
    if (verses.length === 0) return;
    const item = buildBiblePlaylistItem(label, verses);
    await addToPlaylist(item);
    sendPlaylistItemToPreview(item, 0);
    setRightPanelTab('preview');
  };

  const applyBackdropToTarget = (url: string, target: 'preview' | 'live' | 'all') => {
    const applyTo = (item: PlaylistItem): PlaylistItem => ({
      ...item,
      backgroundUrl: url,
      backgroundType: 'image',
      slides: item.slides.map((s) => ({ ...s, backgroundUrl: undefined, backgroundType: undefined })),
    });
    if (target === 'preview') {
      setPreviewState((p) => (p.item ? { ...p, item: applyTo(p.item) } : p));
      setRightPanelTab('preview');
      notify('Latar belakang dipasang di Preview.');
    } else if (target === 'live' && liveState.item) {
      void updateLive({ item: applyTo(liveState.item), activeMediaUrl: null, activeMediaType: null });
      notify('Latar belakang dipasang langsung ke Live Proyektor.');
    } else if (target === 'all') {
      const updated = playlist.map(applyTo);
      void setPlaylistAndSync(updated);
      setPreviewState((p) => (p.item ? { ...p, item: applyTo(p.item) } : p));
      if (liveState.item) void updateLive({ item: applyTo(liveState.item) });
      notify(`Latar diterapkan ke seluruh ${updated.length} item Schedule.`);
    }
  };

  const applyGeneratedThemeToTarget = (theme: WorshipTheme, target: 'preview' | 'live' | 'all') => {
    if (target === 'preview') {
      if (previewState.item) {
        const updated = applyThemeToPlaylistItem(previewState.item, theme, {
          inheritGlobalTypography: false,
        });
        setPreviewState((prev) => ({
          ...prev,
          item: updated,
          slideIndex: Math.min(prev.slideIndex, Math.max(0, updated.slides.length - 1)),
          typography: updated.customTypography
            ? { ...prev.typography, ...updated.customTypography }
            : { ...prev.typography, ...theme.typography },
        }));
      } else {
        const sampleItem: PlaylistItem = {
          id: `theme-preview-${Date.now()}`,
          type: 'song',
          title: theme.name,
          subtitle: 'Preview Tema AI',
          themeId: theme.id,
          backgroundType: theme.backgroundType,
          backgroundUrl: theme.backgroundUrl,
          motionPreset: theme.motionPreset,
          customMotionPalette: theme.customMotionPalette,
          backgroundColor: theme.backgroundColor,
          customTypography: theme.typography,
          slides: [
            {
              ...THEME_SAMPLE_SLIDE,
              backgroundType: theme.backgroundType,
              backgroundUrl: theme.backgroundUrl,
              motionPreset: theme.motionPreset,
              customMotionPalette: theme.customMotionPalette,
              backgroundColor: theme.backgroundColor,
            },
          ],
        };
        sendPlaylistItemToPreview(sampleItem, 0);
      }
      setRightPanelTab('preview');
      notify(`Tema "${theme.name}" diterapkan di Preview.`);
    } else if (target === 'live') {
      if (liveState.item) {
        const updatedLive = applyThemeToPlaylistItem(liveState.item, theme, {
          inheritGlobalTypography: false,
        });
        void updateLive({
          item: updatedLive,
          slideIndex: Math.min(liveState.slideIndex, Math.max(0, updatedLive.slides.length - 1)),
          typography: updatedLive.customTypography
            ? { ...liveState.typography, ...updatedLive.customTypography }
            : { ...liveState.typography, ...theme.typography },
          activeMediaUrl: null,
          activeMediaType: null,
          youtubeVideoId: undefined,
          isBlackScreen: false,
          isClearScreen: false,
        });
      } else {
        void updateLive({
          typography: { ...liveState.typography, ...theme.typography },
          activeMediaUrl: null,
          activeMediaType: null,
          youtubeVideoId: undefined,
          isBlackScreen: false,
          isClearScreen: false,
        });
      }
      notify(`Tema "${theme.name}" ditayangkan ke Live Proyektor.`);
    } else {
      void applyThemeToAllSongs(theme.id);
    }
  };

  const handleAttachThemeImageFile = async (file?: File | null) => {
    if (!file) return;
    try {
      const loaded = await readImageFileToDataUrl(file);
      setPendingRefImage(loaded);
      setMode('theme');
      notify(`Gambar "${loaded.name}" siap dijadikan tema oleh Google AI.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'File gambar tidak valid.');
    }
  };

  const handleSendMessage = async (overrideText?: string, overrideMode?: AiChatMode) => {
    if (!googleUser) {
      setAuthError('Silakan masuk dengan akun Google Anda terlebih dahulu untuk menggunakan Chatbot AI.');
      return;
    }
    const rawText = (overrideText ?? inputText).trim();
    const activeMode = overrideMode ?? mode;
    const attachedImage = !overrideText ? pendingRefImage : null;
    if (!rawText && !attachedImage) return;
    if (sending) return;

    // 1. Reference-image theme creation inside Chatbot AI (linked 1:1 with logged-in Google account)
    if (attachedImage) {
      const promptLabel =
        rawText ||
        `Buatkan tema Motion Lyric dari gambar referensi (${attachedImage.name})`;
      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        text: promptLabel,
        timestamp: nowTimeStr(),
        imagePreviewUrl: attachedImage.dataUrl,
      };
      setMessages((prev) => [...prev, userMsg]);
      setInputText('');
      setPendingRefImage(null);
      setSending(true);

      try {
        const res = await api.createThemeFromImage({
          imageBase64: attachedImage.dataUrl,
          mimeType: attachedImage.mimeType,
          prompt: rawText,
          mood: 'auto',
          backdropMode: themeBackdropMode,
          userEmail: googleUser.email,
          userName: googleUser.displayName,
        });

        await saveTheme(res.theme, false);

        const assistantMsg: ChatMessage = {
          id: `ai-theme-${Date.now()}`,
          role: 'assistant',
          text: `${res.designNote}\nTema "${res.theme.name}" sudah otomatis disimpan ke daftar Tema aplikasi (${googleUser.email}).`,
          timestamp: nowTimeStr(),
          intent: 'theme',
          activeModel: res.activeModel,
          themeResult: res.theme,
          extractedPalette: res.extractedPalette,
          suggestedSampleText: res.suggestedSampleText,
          savedThemeId: res.theme.id,
        };
        setMessages((prev) => [...prev, assistantMsg]);
        if (res.activeModel) setActiveModelLabel(res.activeModel);
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Gagal membuat tema dari gambar referensi.';
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            text: `Terjadi kendala saat membuat tema: ${errMsg}`,
            timestamp: nowTimeStr(),
          },
        ]);
      } finally {
        setSending(false);
      }
      return;
    }

    // Guide user to attach or paste a reference image if they chose "Buat Tema AI" mode with text only
    if (activeMode === 'theme') {
      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        text: rawText,
        timestamp: nowTimeStr(),
      };
      const guideMsg: ChatMessage = {
        id: `ai-guide-${Date.now()}`,
        role: 'assistant',
        text: 'Untuk membuat Tema & Motion Lyric dari gambar referensi, klik ikon gambar (Lampirkan Referensi) di kiri kotak ketik atau tekan Ctrl+V untuk menempel gambar terlebih dahulu, lalu kirim instruksi Anda.',
        timestamp: nowTimeStr(),
        intent: 'theme',
      };
      setMessages((prev) => [...prev, userMsg, guideMsg]);
      if (!overrideText) setInputText('');
      return;
    }

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: rawText,
      timestamp: nowTimeStr(),
    };

    const historyPayload = messages
      .filter((m) => !m.id.startsWith('welcome-'))
      .slice(-12)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    if (!overrideText) setInputText('');
    setSending(true);

    try {
      const res = await api.sendAiChat({
        message: rawText,
        mode: activeMode,
        versionId: bibleVersionId,
        history: historyPayload,
        userEmail: googleUser.email,
        userName: googleUser.displayName,
      });

      const assistantMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        text: res.reply,
        timestamp: nowTimeStr(),
        intent: res.intent,
        activeModel: res.activeModel,
        offlineFallback: res.offlineFallback,
        songResult: res.songResult,
        songCandidates: res.songCandidates,
        sourceStatuses: res.sourceStatuses,
        bibleResult: res.bibleResult,
        sermonResult: res.sermonResult,
        announcementResult: res.announcementResult,
        backdropResult: res.backdropResult,
        savedSongId: res.songResult?.existingSongId || null,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      if (res.activeModel) setActiveModelLabel(res.activeModel);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Gagal menghubungi Chatbot AI.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: `Terjadi kendala: ${errMsg}`,
          timestamp: nowTimeStr(),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleToggleVoice = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      notify('Browser tidak mendukung input suara. Ketik langsung di kolom chat.');
      return;
    }

    const rec = new SpeechRec() as {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    rec.lang = 'id-ID';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const handleAddProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.addAiProvider({ ...newProvider, parameters: {}, isDefault: false });
      setProviders(await api.getAiProviders());
      setNewProvider({
        name: '',
        providerType: 'ollama',
        endpoint: 'http://127.0.0.1:11434',
        model: 'llama3.1:8b',
        requiresInternet: false,
      });
      notify('Provider AI lokal ditambahkan.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menambah provider.');
    }
  };

  const previewSlides = previewState.item?.slides ?? [];
  const activePreviewSlide = previewSlides[previewState.slideIndex] ?? null;
  const nextPreviewSlideItem = previewSlides[previewState.slideIndex + 1] ?? null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch min-h-[calc(100vh-5.5rem)]">
      {/* LEFT / MAIN COLUMN: UNIFIED CHATBOT AI WORKSPACE */}
      <section className="lg:col-span-7 xl:col-span-8 flex flex-col rounded-2xl gw-glass-panel overflow-hidden min-h-[600px] max-h-[calc(100vh-5.5rem)]">
        {/* Clean Workspace Header */}
        <div className="px-4 py-3 border-b border-violet-400/20 bg-[#100A24]/70 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h1 className="font-display text-base font-bold text-white leading-tight">
              Chatbot AI
            </h1>
            <p className="text-xs text-violet-200/75 truncate mt-0.5">
              <span>Model: {activeModelLabel}</span>
              <span aria-hidden="true"> · </span>
              <span className="text-emerald-300">
                {googleUser
                  ? googleUser.authMode === 'desktop_local'
                    ? `Profil Operator: ${googleUser.email}`
                    : `Akun Google: ${googleUser.email}`
                  : geminiConfigured
                  ? 'Perlu Login'
                  : 'Mode Gratis Siap'}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {googleUser && (
              <div
                className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/10 pl-1.5 pr-2.5 py-1 max-w-[240px]"
                title={`Terhubung sebagai ${googleUser.displayName} (${googleUser.email})`}
              >
                {googleUser.photoURL ? (
                  <img
                    src={googleUser.photoURL}
                    alt={googleUser.displayName}
                    referrerPolicy="no-referrer"
                    className="h-5 w-5 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <span className="h-5 w-5 rounded-full bg-emerald-500/30 text-emerald-200 text-[10px] font-bold flex items-center justify-center shrink-0">
                    {googleUser.email.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="text-[11px] font-medium text-emerald-100 truncate">
                  {googleUser.email}
                </span>
                <UserCheck className="h-3 w-3 text-emerald-300 shrink-0" />
              </div>
            )}

            {googleUser && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant={historyDrawerOpen ? 'default' : 'outline'}
                  className="h-8 text-xs whitespace-nowrap"
                  onClick={() => setHistoryDrawerOpen((v) => !v)}
                  title="Buka riwayat percakapan yang tersimpan otomatis"
                >
                  <History className="h-3.5 w-3.5" />
                  Riwayat ({sessions.length})
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs whitespace-nowrap"
                  onClick={handleStartNewChat}
                  title="Mulai percakapan baru (percakapan lama tetap tersimpan di Riwayat)"
                >
                  <Plus className="h-3.5 w-3.5" /> Chat Baru
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={authBusy}
                  onClick={() => void handleGoogleLogout()}
                  className="h-8 text-xs whitespace-nowrap border-rose-400/35 text-rose-200 hover:bg-rose-500/15 hover:text-white"
                  title="Keluar dari akun Google ini dan ganti akun lain"
                >
                  <LogOut className="h-3.5 w-3.5" /> Keluar
                </Button>
              </>
            )}

            <Button
              type="button"
              size="sm"
              variant={rightPanelTab === 'settings' ? 'default' : 'outline'}
              className="h-8 text-xs whitespace-nowrap"
              onClick={() => setRightPanelTab(rightPanelTab === 'settings' ? 'preview' : 'settings')}
            >
              <Settings2 className="h-3.5 w-3.5" />
              {rightPanelTab === 'settings' ? 'Lihat Preview' : 'Pengaturan AI'}
            </Button>
          </div>
        </div>

        {/* Auth Loading or Google Sign-In Gate */}
        {!authReady ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-3">
            <Loader2 className="h-7 w-7 animate-spin text-violet-400" />
            <p className="text-sm font-medium text-violet-100">
              Memeriksa akun Google yang tersimpan...
            </p>
          </div>
        ) : !googleUser ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="w-full max-w-md rounded-2xl border border-violet-400/25 bg-[#100A26]/90 p-6 text-center space-y-5 shadow-[0_14px_40px_rgba(4,2,18,0.6)]">
              <div className="mx-auto h-12 w-12 rounded-2xl bg-violet-500/15 border border-violet-400/30 flex items-center justify-center">
                <Sparkles className="h-6 w-6 text-violet-300" />
              </div>

              {isTauriDesktop() ? (
                <>
                  <div className="space-y-2">
                    <h2 className="font-display text-lg font-bold text-white">
                      Masuk Chatbot AI (Mode Laptop)
                    </h2>
                    <p className="text-xs text-violet-200/80 leading-relaxed">
                      Aplikasi desktop Windows memakai AI gratis non-Google (<strong>Pollinations AI</strong>, <strong>Ollama lokal</strong> di PC Anda, dan <strong>Alkitab TB 66 kitab offline</strong>) sehingga tidak memakai kuota Google AI pengembang.
                    </p>
                  </div>

                  {authError && (
                    <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200 text-left">
                      {authError}
                    </div>
                  )}

                  <div className="rounded-xl border border-violet-400/25 bg-[#0B071C]/90 p-4 text-left space-y-3">
                    <p className="text-xs font-semibold text-white">
                      Profil Operator Laptop (Tanpa Popup Browser)
                    </p>
                    <div className="space-y-2">
                      <Input
                        type="email"
                        value={desktopEmailInput}
                        onChange={(e) => setDesktopEmailInput(e.target.value)}
                        placeholder="Email Anda untuk pisahkan riwayat (opsional)"
                        className="h-9 text-xs"
                      />
                      <Input
                        type="text"
                        value={desktopNameInput}
                        onChange={(e) => setDesktopNameInput(e.target.value)}
                        placeholder="Nama tampilan (opsional, mis. Multimedia Gereja)"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="live"
                        disabled={authBusy}
                        onClick={() => void handleDesktopProfileLogin()}
                        className="flex-1"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Masuk &amp; Simpan
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={authBusy}
                        onClick={() =>
                          void handleDesktopProfileLogin('operator@gendevworship.local', 'Operator Gereja')
                        }
                      >
                        Masuk Cepat Operator
                      </Button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="space-y-2">
                    <h2 className="font-display text-lg font-bold text-white">
                      Masuk dengan Akun Google
                    </h2>
                    <p className="text-xs text-violet-200/80 leading-relaxed">
                      Login Google digunakan untuk menyimpan sesi dan riwayat chat per email pengguna (tidak menagih kuota akun Google Anda). Anda bisa logout kapan saja untuk berganti akun.
                    </p>
                  </div>

                  {authError && (
                    <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200 text-left">
                      {authError}
                    </div>
                  )}

                  <div className="flex flex-col items-center gap-3">
                    <button
                      type="button"
                      className="gsi-material-button"
                      disabled={authBusy}
                      onClick={() => void handleGoogleLogin()}
                    >
                      <div className="gsi-material-button-state" />
                      <div className="gsi-material-button-content-wrapper">
                        <div className="gsi-material-button-icon">
                          <svg
                            version="1.1"
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 48 48"
                            style={{ display: 'block' }}
                          >
                            <path
                              fill="#EA4335"
                              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                            />
                            <path
                              fill="#4285F4"
                              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                            />
                            <path
                              fill="#FBBC05"
                              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                            />
                            <path
                              fill="#34A853"
                              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                            />
                            <path fill="none" d="M0 0h48v48H0z" />
                          </svg>
                        </div>
                        <span className="gsi-material-button-contents">
                          {authBusy ? 'Menghubungkan...' : 'Masuk dengan Google'}
                        </span>
                        <span style={{ display: 'none' }}>Sign in with Google</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowDesktopLogin((prev) => !prev)}
                      className="text-xs font-medium text-violet-300/90 hover:text-white underline underline-offset-4 cursor-pointer"
                    >
                      {showDesktopLogin
                        ? 'Sembunyikan Login Langsung'
                        : 'Popup diblokir? Masuk Tanpa Popup'}
                    </button>
                  </div>

                  {showDesktopLogin && (
                    <div className="rounded-xl border border-violet-400/25 bg-[#0B071C]/90 p-4 text-left space-y-3">
                      <div>
                        <p className="text-xs font-semibold text-white">
                          Masuk Langsung (Tanpa Popup)
                        </p>
                        <p className="text-[11px] text-violet-200/75 mt-0.5 leading-relaxed">
                          Simpan profil operator secara lokal tanpa membutuhkan popup browser.
                        </p>
                      </div>
                      <div className="space-y-2">
                        <Input
                          type="email"
                          value={desktopEmailInput}
                          onChange={(e) => setDesktopEmailInput(e.target.value)}
                          placeholder="Email akun Anda (mis. operator@gmail.com)"
                          className="h-9 text-xs"
                        />
                        <Input
                          type="text"
                          value={desktopNameInput}
                          onChange={(e) => setDesktopNameInput(e.target.value)}
                          placeholder="Nama tampilan (opsional, mis. Multimedia Gereja)"
                          className="h-9 text-xs"
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="live"
                          disabled={authBusy}
                          onClick={() => void handleDesktopProfileLogin()}
                          className="flex-1"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          Masuk &amp; Simpan
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={authBusy}
                          onClick={() =>
                            void handleDesktopProfileLogin('operator@gendevworship.local', 'Operator Gereja')
                          }
                        >
                          Masuk Cepat Operator
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Collapsible Persistent Chat History Bar */}
            {historyDrawerOpen && (
              <div className="px-4 py-2.5 border-b border-violet-400/20 bg-[#0B071B]/90 space-y-2 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-violet-100">
                    Riwayat Percakapan ({googleUser.email}) — {sessions.length} sesi
                  </p>
                  <button
                    type="button"
                    onClick={() => setHistoryDrawerOpen(false)}
                    className="text-[11px] text-violet-300/75 hover:text-white cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
                  {sessions.map((sess) => {
                    const isCur = sess.id === activeSession.id;
                    const msgCount = sess.messages.filter((m) => m.role === 'user').length;
                    return (
                      <div
                        key={sess.id}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-all max-w-[260px] ${
                          isCur
                            ? 'gw-pill-active text-white border-violet-400/60 font-medium'
                            : 'border-violet-400/20 bg-[#120B2B]/80 text-violet-200 hover:border-violet-400/50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSessionId(sess.id);
                            setHistoryDrawerOpen(false);
                          }}
                          className="truncate text-left cursor-pointer"
                          title={sess.title}
                        >
                          {sess.title}
                          {msgCount > 0 ? ` (${msgCount})` : ''}
                        </button>
                        {sessions.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteSession(sess.id)}
                            className="text-violet-300/70 hover:text-rose-400 shrink-0 cursor-pointer"
                            title="Hapus riwayat chat ini"
                            aria-label="Hapus riwayat chat"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Conversation Stream */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
              {/* Quick Action Starters when fresh */}
              {messages.length <= 1 && (
                <div className="space-y-2 pb-1">
                  <p className="text-xs font-medium text-violet-200/75">
                    Coba perintah cepat:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_PROMPTS.map((qp) => (
                      <button
                        key={qp.label}
                        type="button"
                        onClick={() => {
                          setMode(qp.mode);
                          void handleSendMessage(qp.prompt, qp.mode);
                        }}
                        className="px-3 py-1.5 rounded-full border border-violet-400/25 bg-[#120B2B]/80 hover:border-violet-400/60 hover:bg-violet-500/15 text-xs text-violet-100 transition-all text-left cursor-pointer"
                      >
                        {qp.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col gap-1.5 ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div className="flex items-center gap-2 text-[11px] text-violet-300/70">
                      <span className="font-medium text-violet-200">
                        {isUser ? googleUser.displayName || googleUser.email : 'Chatbot AI'}
                      </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{msg.timestamp}</span>
                  {!isUser && msg.activeModel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[10px] text-violet-300/80">{msg.activeModel}</span>
                    </>
                  )}
                </div>

                <div
                  className={`max-w-[92%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-line space-y-2 ${
                    isUser
                      ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-[0_6px_20px_rgba(139,92,246,0.35)]'
                      : 'border border-violet-400/20 bg-[#0D0822]/85 text-violet-50'
                  }`}
                >
                  {msg.imagePreviewUrl && (
                    <div className="rounded-xl overflow-hidden border border-white/20 bg-black/50 max-w-[260px]">
                      <img
                        src={msg.imagePreviewUrl}
                        alt="Gambar Referensi Tema"
                        className="w-full max-h-40 object-contain"
                      />
                    </div>
                  )}
                  <div>{msg.text}</div>
                </div>

                {/* RICH RESULT 1: MULTI-SOURCE SONG LYRICS (USER CHOOSES SOURCE FREELY) */}
                {msg.songResult && (() => {
                  const candidates = msg.songCandidates && msg.songCandidates.length > 0 ? msg.songCandidates : [];
                  const chosenId = selectedSourceByMsgId[msg.id];
                  const activeCandidate =
                    candidates.find((c) => c.sourceId === chosenId) ?? candidates[0] ?? null;
                  const activeSong: NonNullable<AiChatResponse['songResult']> = activeCandidate
                    ? {
                        title: activeCandidate.title,
                        artist: activeCandidate.artist,
                        category: activeCandidate.category,
                        theme: activeCandidate.theme,
                        rawLyrics: activeCandidate.rawLyrics,
                        removedDuplicates: activeCandidate.removedDuplicates,
                        sources: activeCandidate.sources,
                        existingSongId: activeCandidate.existingSongId,
                      }
                    : msg.songResult;
                  const activeSourceKey = activeCandidate?.sourceId || 'default';
                  const isCandidateSaved = Boolean(
                    savedSourceKeys[`${msg.id}:${activeSourceKey}`] ||
                      (candidates.length === 0 && msg.savedSongId)
                  );
                  const statuses = msg.sourceStatuses ?? [];

                  return (
                    <div className="w-full max-w-[95%] rounded-2xl border border-violet-400/25 bg-[#110B28]/90 p-3.5 space-y-3">
                      {/* Multi-Source Picker across all 6 sources */}
                      {(candidates.length > 0 || statuses.length > 0) && (
                        <div className="space-y-1.5 border-b border-violet-400/15 pb-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-violet-200/80">
                            <span className="font-semibold text-violet-100">
                              Pilih Sumber Lirik ({candidates.length} tersedia)
                            </span>
                            {activeCandidate?.existingSongId && (
                              <span className="text-[10px] text-emerald-300">
                                Sudah ada di Koleksi Lagu (tetap bisa dipilih &amp; diproyeksikan)
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                            {(statuses.length > 0
                              ? statuses.map((st) => ({
                                  status: st,
                                  candidate: candidates.find((c) => c.sourceId === st.sourceId) ?? null,
                                }))
                              : candidates.map((c) => ({
                                  status: {
                                    sourceId: c.sourceId,
                                    sourceName: c.sourceName,
                                    sourceUrl: c.sourceUrl,
                                    status: 'found' as const,
                                    count: 1,
                                  },
                                  candidate: c,
                                }))
                            ).map(({ status: st, candidate: cand }) => {
                              const isSelected = cand && activeCandidate?.sourceId === cand.sourceId;
                              if (!cand) {
                                return (
                                  <div
                                    key={`${msg.id}-src-${st.sourceId}`}
                                    className="rounded-lg border border-white/10 bg-[#0B071B]/50 px-2.5 py-1.5 text-left opacity-55"
                                  >
                                    <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-violet-200/70">
                                      <span className="truncate">{st.sourceName}</span>
                                      <span className="text-[10px] text-violet-300/60 shrink-0">
                                        {st.status === 'skipped' ? 'Nonaktif' : st.status === 'error' ? 'Gangguan' : 'Kosong'}
                                      </span>
                                    </div>
                                    <p className="text-[10px] text-violet-300/50 truncate">
                                      Tidak ditemukan
                                    </p>
                                  </div>
                                );
                              }
                              return (
                                <button
                                  key={`${msg.id}-src-${cand.sourceId}`}
                                  type="button"
                                  onClick={() =>
                                    setSelectedSourceByMsgId((prev) => ({
                                      ...prev,
                                      [msg.id]: cand.sourceId,
                                    }))
                                  }
                                  className={`rounded-lg border px-2.5 py-1.5 text-left transition-all cursor-pointer ${
                                    isSelected
                                      ? 'border-violet-400 bg-violet-500/25 shadow-sm shadow-violet-500/20'
                                      : 'border-violet-400/20 bg-[#0B071B]/85 hover:border-violet-400/55 hover:bg-violet-500/10'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-white">
                                    <span className="truncate">{cand.sourceName}</span>
                                    <span className="text-[10px] text-emerald-300 shrink-0">
                                      {cand.isOffline ? 'Offline' : 'Online'}
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-violet-200/80 truncate mt-0.5">
                                    {cand.title}
                                  </p>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-white truncate">
                            {activeSong.title}
                          </h3>
                          <p className="text-xs text-violet-200/75">
                            <span>{activeSong.artist}</span>
                            <span aria-hidden="true"> · </span>
                            <span>{activeSong.category}</span>
                            {activeSong.sources[0]?.title && (
                              <>
                                <span aria-hidden="true"> · </span>
                                {activeSong.sources[0].url ? (
                                  <a
                                    href={activeSong.sources[0].url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-sky-300 hover:underline"
                                  >
                                    {activeSong.sources[0].title}
                                  </a>
                                ) : (
                                  <span>{activeSong.sources[0].title}</span>
                                )}
                              </>
                            )}
                            {activeSong.removedDuplicates > 0 && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span className="text-emerald-300">
                                  {activeSong.removedDuplicates} duplikat dibersihkan
                                </span>
                              </>
                            )}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="live"
                            className="h-8 text-xs whitespace-nowrap"
                            onClick={() => handlePreviewSongDirect(activeSong)}
                          >
                            <Eye className="h-3.5 w-3.5" /> Tampilkan di Preview
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            className="h-8 text-xs whitespace-nowrap"
                            onClick={() => handleLiveSongDirect(activeSong)}
                          >
                            <Send className="h-3.5 w-3.5" /> Go Live
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs whitespace-nowrap"
                            onClick={() => void handleScheduleSongDirect(activeSong)}
                          >
                            <ListPlus className="h-3.5 w-3.5" /> + Schedule
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isCandidateSaved || savingMsgId === msg.id}
                            className="h-8 text-xs whitespace-nowrap"
                            onClick={() => void handleSaveSongToLibrary(msg.id, activeSong, activeSourceKey)}
                          >
                            {savingMsgId === msg.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : isCandidateSaved ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <Save className="h-3.5 w-3.5" />
                            )}
                            {isCandidateSaved ? 'Tersimpan di Lagu' : 'Simpan ke Lagu Baru'}
                          </Button>
                        </div>
                      </div>

                      <div className="rounded-xl border border-violet-400/20 bg-[#090617]/85 max-h-60 overflow-y-auto divide-y divide-violet-400/10 font-sans">
                        {formatLyricsPerLineClean(activeSong.rawLyrics).lines.map((line, lineIdx) => (
                          <button
                            key={`${msg.id}-${activeSourceKey}-ln-${lineIdx}`}
                            type="button"
                            onClick={() => handlePreviewSongDirect(activeSong, lineIdx)}
                            className="w-full text-left px-3 py-1.5 hover:bg-violet-500/15 transition-colors flex items-baseline gap-2.5 text-xs cursor-pointer"
                          >
                            <span className="font-mono text-[10px] text-violet-300/70 tabular-nums shrink-0 w-5 text-right">
                              {lineIdx + 1}
                            </span>
                            <span className="text-violet-50 leading-relaxed">
                              {line}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* RICH RESULT 2: BIBLE VERSES */}
                {msg.bibleResult && msg.bibleResult.verses.length > 0 && (
                  <div className="w-full max-w-[95%] rounded-2xl border border-violet-400/25 bg-[#110B28]/90 p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-white">
                          {msg.bibleResult.referenceLabel}
                        </h3>
                        <p className="text-xs text-violet-200/75 tabular-nums">
                          {msg.bibleResult.verses.length} ayat ditemukan · Klik salah satu ayat untuk Preview cepat
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="live"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() =>
                            handlePreviewVerses(msg.bibleResult!.referenceLabel, msg.bibleResult!.verses, 0)
                          }
                        >
                          <Eye className="h-3.5 w-3.5" /> Tampilkan di Preview
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() =>
                            handleLiveVerses(msg.bibleResult!.referenceLabel, msg.bibleResult!.verses, 0)
                          }
                        >
                          <Send className="h-3.5 w-3.5" /> Go Live
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() =>
                            void handleScheduleVerses(msg.bibleResult!.referenceLabel, msg.bibleResult!.verses)
                          }
                        >
                          <ListPlus className="h-3.5 w-3.5" /> + Schedule
                        </Button>
                      </div>
                    </div>

                    <div className="max-h-60 overflow-y-auto divide-y divide-violet-400/10 border border-violet-400/20 rounded-xl bg-[#090617]/85">
                      {msg.bibleResult.verses.map((v, idx) => (
                        <button
                          key={v.id || `${v.bookName}-${v.chapter}-${v.verse}-${idx}`}
                          type="button"
                          onClick={() =>
                            handlePreviewVerses(msg.bibleResult!.referenceLabel, msg.bibleResult!.verses, idx)
                          }
                          className="w-full text-left px-3 py-2 hover:bg-violet-500/15 transition-colors flex items-start gap-2.5 text-xs cursor-pointer"
                        >
                          <span className="font-mono font-semibold text-violet-300 shrink-0 tabular-nums">
                            {v.bookName} {v.chapter}:{v.verse}
                          </span>
                          <span className="text-violet-50 leading-relaxed">{v.text}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* RICH RESULT 3: SERMON SLIDES */}
                {msg.sermonResult && (
                  <div className="w-full max-w-[95%] rounded-2xl border border-violet-400/25 bg-[#110B28]/90 p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-white">
                          {msg.sermonResult.title}
                        </h3>
                        <p className="text-xs text-violet-200/75 tabular-nums">
                          {msg.sermonResult.slides.length} slide khotbah siap tayang
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="live"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() => {
                            const item: PlaylistItem = {
                              id: `ai-sermon-${Date.now()}`,
                              type: 'sermon',
                              title: msg.sermonResult!.title,
                              subtitle: 'Khotbah',
                              slides: msg.sermonResult!.slides,
                              backgroundUrl: DEFAULT_SERMON_BG,
                              backgroundType: 'image',
                            };
                            sendPlaylistItemToPreview(item, 0);
                            setRightPanelTab('preview');
                            notify(`Slide khotbah "${item.title}" ditampilkan di Preview.`);
                          }}
                        >
                          <Eye className="h-3.5 w-3.5" /> Tampilkan di Preview
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={async () => {
                            const item: PlaylistItem = {
                              id: `ai-sermon-${Date.now()}`,
                              type: 'sermon',
                              title: msg.sermonResult!.title,
                              subtitle: 'Khotbah',
                              slides: msg.sermonResult!.slides,
                              backgroundUrl: DEFAULT_SERMON_BG,
                              backgroundType: 'image',
                            };
                            await addToPlaylist(item);
                            sendPlaylistItemToPreview(item, 0);
                            setRightPanelTab('preview');
                          }}
                        >
                          <ListPlus className="h-3.5 w-3.5" /> + Schedule
                        </Button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {msg.sermonResult.slides.map((sl, i) => (
                        <div
                          key={sl.id}
                          className="rounded-xl border border-violet-400/20 bg-[#090617]/85 p-2.5 text-xs space-y-1"
                        >
                          <p className="font-semibold text-violet-300 tabular-nums">
                            Slide {i + 1}
                          </p>
                          <p className="text-violet-50 whitespace-pre-line">{sl.text}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* RICH RESULT 4: ANNOUNCEMENT & LIVE ALERT */}
                {msg.announcementResult && (
                  <div className="w-full max-w-[95%] rounded-2xl border border-violet-400/25 bg-[#110B28]/90 p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-white">
                          {msg.announcementResult.title}
                        </h3>
                        <p className="text-xs text-violet-200/75 tabular-nums">
                          {msg.announcementResult.slides.length} slide pengumuman
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="live"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() => {
                            const item: PlaylistItem = {
                              id: `ai-ann-${Date.now()}`,
                              type: 'announcement',
                              title: msg.announcementResult!.title,
                              slides: msg.announcementResult!.slides,
                              backgroundUrl: DEFAULT_ANN_BG,
                              backgroundType: 'image',
                            };
                            sendPlaylistItemToPreview(item, 0);
                            setRightPanelTab('preview');
                            notify('Slide warta ditampilkan di Preview.');
                          }}
                        >
                          <Eye className="h-3.5 w-3.5" /> Tampilkan di Preview
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() => {
                            void updateLive({
                              alertMessage: msg.announcementResult!.shortAlert.trim().toUpperCase(),
                              alertVisible: true,
                            });
                            notify('Live Alert aktif di proyektor!');
                          }}
                        >
                          <Bell className="h-3.5 w-3.5" /> Tayangkan Alert
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() =>
                            void addToPlaylist({
                              id: `ai-ann-${Date.now()}`,
                              type: 'announcement',
                              title: msg.announcementResult!.title,
                              slides: msg.announcementResult!.slides,
                              backgroundUrl: DEFAULT_ANN_BG,
                              backgroundType: 'image',
                            })
                          }
                        >
                          <ListPlus className="h-3.5 w-3.5" /> + Schedule
                        </Button>
                      </div>
                    </div>
                    {msg.announcementResult.shortAlert && (
                      <p className="text-xs text-amber-200 bg-amber-950/40 border border-amber-400/35 rounded-xl px-3 py-2">
                        Live Alert: {msg.announcementResult.shortAlert}
                      </p>
                    )}
                  </div>
                )}

                {/* RICH RESULT 5: 16:9 BACKDROP */}
                {msg.backdropResult && (
                  <div className="w-full max-w-[95%] rounded-2xl border border-violet-400/25 bg-[#110B28]/90 p-3.5 space-y-3">
                    <div className="aspect-video rounded-xl overflow-hidden border border-violet-400/25 bg-black">
                      <img
                        src={msg.backdropResult.url}
                        alt={msg.backdropResult.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-white">
                          {msg.backdropResult.title}
                        </p>
                        <p className="text-[11px] text-violet-200/75">
                          {msg.backdropResult.designNote}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() => applyBackdropToTarget(msg.backdropResult!.url, 'preview')}
                        >
                          Pasang di Preview
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="live"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() => applyBackdropToTarget(msg.backdropResult!.url, 'live')}
                        >
                          Pasang di Live
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() => applyBackdropToTarget(msg.backdropResult!.url, 'all')}
                        >
                          Semua Schedule
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
                {/* RICH RESULT 6: GENERATED WORSHIP THEME FROM REFERENCE IMAGE */}
                {msg.themeResult && (
                  <div className="w-full max-w-[95%] rounded-2xl border border-violet-400/30 bg-[#110B28]/95 p-3.5 space-y-3">
                    <div className="aspect-video rounded-xl overflow-hidden border border-violet-400/25 bg-black shadow-lg">
                      <SlideCanvas
                        slide={{
                          id: `theme-card-${msg.id}`,
                          label: msg.themeResult.name,
                          sectionType: 'chorus',
                          text:
                            msg.suggestedSampleText ||
                            THEME_SAMPLE_SLIDE.text,
                          lines: (msg.suggestedSampleText || THEME_SAMPLE_SLIDE.text).split('\n'),
                          backgroundType: msg.themeResult.backgroundType,
                          backgroundUrl: msg.themeResult.backgroundUrl,
                          motionPreset: msg.themeResult.motionPreset,
                          customMotionPalette: msg.themeResult.customMotionPalette,
                          backgroundColor: msg.themeResult.backgroundColor,
                        }}
                        typography={msg.themeResult.typography}
                        fallbackBackgroundType={msg.themeResult.backgroundType}
                        fallbackBackgroundUrl={msg.themeResult.backgroundUrl}
                        fallbackMotionPreset={msg.themeResult.motionPreset}
                        fallbackCustomMotionPalette={msg.themeResult.customMotionPalette}
                        fallbackBackgroundColor={msg.themeResult.backgroundColor}
                        scale={0.28}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-bold text-white truncate">
                            {msg.themeResult.name}
                          </h3>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-semibold text-emerald-200 shrink-0">
                            <CheckCircle2 className="h-3 w-3" /> Tersimpan di Tema
                          </span>
                        </div>
                        <p className="text-[11px] text-violet-200/80 mt-0.5">
                          Font: {msg.themeResult.typography.fontFamily} · Animasi:{' '}
                          {msg.themeResult.typography.textAnimation} · Efek:{' '}
                          {msg.themeResult.typography.textEffect || 'none'}
                        </p>
                      </div>

                      {msg.extractedPalette && msg.extractedPalette.length > 0 && (
                        <div className="flex items-center gap-1">
                          {msg.extractedPalette.map((hex, pIdx) => (
                            <span
                              key={`${hex}-${pIdx}`}
                              className="w-4 h-4 rounded-full border border-white/25"
                              style={{ backgroundColor: hex }}
                              title={hex}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="live"
                        className="h-8 text-xs whitespace-nowrap"
                        onClick={() => applyGeneratedThemeToTarget(msg.themeResult!, 'preview')}
                      >
                        <Eye className="h-3.5 w-3.5" /> Terapkan Preview
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="h-8 text-xs whitespace-nowrap"
                        onClick={() => applyGeneratedThemeToTarget(msg.themeResult!, 'live')}
                      >
                        <Send className="h-3.5 w-3.5" /> Tayangkan Live
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs whitespace-nowrap"
                        onClick={() => applyGeneratedThemeToTarget(msg.themeResult!, 'all')}
                      >
                        <Wand2 className="h-3.5 w-3.5" /> Jadikan Default Semua
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs whitespace-nowrap"
                        onClick={() =>
                          downloadThemeJsonFile(
                            msg.themeResult!.name,
                            exportThemeToJson(msg.themeResult!)
                          )
                        }
                      >
                        <Download className="h-3.5 w-3.5" /> Ekspor JSON
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {sending && (
            <div className="flex items-center gap-2 text-xs text-violet-200">
              <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
              <span>Chatbot AI sedang memproses...</span>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Bottom Mode Switcher & Composer */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            const file = e.dataTransfer.files?.[0];
            if (file && file.type.startsWith('image/')) {
              e.preventDefault();
              void handleAttachThemeImageFile(file);
            }
          }}
          className="border-t border-violet-400/20 bg-[#0D0822]/90 p-3 space-y-2.5 shrink-0"
        >
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {MODE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    active
                      ? 'gw-pill-active text-white'
                      : 'text-violet-200/75 hover:bg-violet-500/15 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {pendingRefImage && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-400/35 bg-[#150E30] p-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={pendingRefImage.dataUrl}
                  alt={pendingRefImage.name}
                  className="h-11 w-16 rounded-lg object-cover border border-white/15 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">
                    Referensi Tema: {pendingRefImage.name}
                  </p>
                  <div className="flex flex-wrap items-center gap-1 mt-1">
                    {(
                      [
                        ['motion_ai', 'Motion Dinamis'],
                        ['svg_ai', 'Latar SVG'],
                        ['reference_image', 'Pakai Foto Asli'],
                      ] as const
                    ).map(([bMode, lbl]) => (
                      <button
                        key={bMode}
                        type="button"
                        onClick={() => setThemeBackdropMode(bMode)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-medium border transition cursor-pointer ${
                          themeBackdropMode === bMode
                            ? 'bg-violet-600 border-violet-400 text-white'
                            : 'border-violet-400/25 text-violet-200/75 hover:text-white'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingRefImage(null)}
                className="p-1.5 rounded-full text-violet-300/75 hover:text-white hover:bg-rose-500/25 transition cursor-pointer"
                title="Hapus gambar referensi"
                aria-label="Hapus gambar referensi"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <input
            ref={themeImageInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(e) => {
              void handleAttachThemeImageFile(e.target.files?.[0]);
              e.target.value = '';
            }}
            className="hidden"
          />

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendMessage();
            }}
            className="flex items-end gap-2"
          >
            <Button
              type="button"
              size="sm"
              variant={pendingRefImage ? 'default' : 'outline'}
              className="h-11 w-11 p-0 shrink-0 rounded-full"
              onClick={() => themeImageInputRef.current?.click()}
              title="Kirim gambar referensi untuk dibuatkan Tema & Motion Lyric oleh Google AI"
              aria-label="Lampirkan gambar referensi tema"
            >
              <ImagePlus className="h-4 w-4" />
            </Button>
            <Textarea
              rows={2}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onPaste={(e) => {
                const items = e.clipboardData?.items;
                if (!items) return;
                for (let i = 0; i < items.length; i++) {
                  if (items[i].type.startsWith('image/')) {
                    const blob = items[i].getAsFile();
                    if (blob) {
                      e.preventDefault();
                      void handleAttachThemeImageFile(blob);
                      break;
                    }
                  }
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendMessage();
                }
              }}
              placeholder={activeModeMeta.placeholder}
              className="flex-1 min-h-[44px] max-h-32 resize-none text-sm"
            />
            <Button
              type="button"
              size="sm"
              variant={listening ? 'destructive' : 'outline'}
              className="h-11 w-11 p-0 shrink-0 rounded-full"
              onClick={handleToggleVoice}
              title={listening ? 'Hentikan input suara' : 'Bicara ke Chatbot AI (Bahasa Indonesia)'}
              aria-label="Input suara"
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </Button>
            <Button
              type="submit"
              size="sm"
              variant="live"
              disabled={sending || (!inputText.trim() && !pendingRefImage)}
              className="h-11 px-4 text-xs whitespace-nowrap shrink-0"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Kirim
            </Button>
          </form>
        </div>
          </>
        )}
      </section>

      {/* RIGHT COLUMN: LIVE PREVIEW MONITOR + UNIFIED AI SETTINGS & MODELS */}
      <aside className="lg:col-span-5 xl:col-span-4 flex flex-col rounded-2xl gw-glass-panel overflow-hidden max-h-[calc(100vh-5.5rem)]">
        {/* 2-Tab Header */}
        <div className="px-3 py-2 border-b border-violet-400/20 bg-[#100A24]/70 flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setRightPanelTab('preview')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
              rightPanelTab === 'preview'
                ? 'gw-pill-active text-white'
                : 'text-violet-200/75 hover:text-white hover:bg-violet-500/15'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
            <span>Preview Proyektor</span>
          </button>
          <button
            type="button"
            onClick={() => setRightPanelTab('settings')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
              rightPanelTab === 'settings'
                ? 'gw-pill-active text-white'
                : 'text-violet-200/75 hover:text-white hover:bg-violet-500/15'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Pengaturan &amp; Model</span>
          </button>
        </div>

        {/* TAB 1: INSTANT PREVIEW MONITOR (DIRECTLY CONNECTED TO EASYWORSHIP PREVIEW & LIVE) */}
        {rightPanelTab === 'preview' && (
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 flex flex-col">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-white truncate">
                  {previewState.item ? previewState.item.title : 'Preview Kosong'}
                </p>
                <p className="text-[11px] text-violet-200/75 tabular-nums">
                  {previewSlides.length > 0
                    ? `Slide ${previewState.slideIndex + 1} / ${previewSlides.length}`
                    : 'Klik "Tampilkan di Preview" dari hasil chat'}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-[11px] whitespace-nowrap shrink-0"
                onClick={() => setActivePage('easyworship')}
              >
                Konsol Live
              </Button>
            </div>

            {/* 16:9 Real Projector Preview */}
            <div className="aspect-video w-full rounded-xl overflow-hidden border border-violet-400/25 bg-black shrink-0 shadow-[0_8px_24px_rgba(124,58,237,0.22)]">
              <SlideCanvas
                slide={activePreviewSlide}
                nextSlideText={nextPreviewSlideItem?.text ?? null}
                typography={previewState.typography}
                bibleTypography={settings.bibleTypography}
                fallbackBackgroundUrl={activePreviewSlide?.backgroundUrl || previewState.item?.backgroundUrl}
                fallbackBackgroundType={activePreviewSlide?.backgroundType || previewState.item?.backgroundType}
                fallbackMotionPreset={activePreviewSlide?.motionPreset || previewState.item?.motionPreset}
                fallbackCustomMotionPalette={
                  activePreviewSlide?.customMotionPalette || previewState.item?.customMotionPalette
                }
                fallbackBackgroundColor={activePreviewSlide?.backgroundColor || previewState.item?.backgroundColor}
                logoConfig={settings.logo}
                churchName={settings.general.churchName}
                scale={0.24}
              />
            </div>

            {/* Quick Slide Navigation & Go Live */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 px-2.5 text-xs"
                  disabled={previewSlides.length <= 1}
                  onClick={prevPreviewSlide}
                >
                  <ChevronLeft className="h-4 w-4" /> Prev
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 px-2.5 text-xs"
                  disabled={previewSlides.length <= 1}
                  onClick={nextPreviewSlide}
                >
                  Next <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
              <Button
                type="button"
                size="sm"
                variant="live"
                className="h-8 px-3.5 text-xs whitespace-nowrap"
                disabled={!previewState.item}
                onClick={() => void takePreviewToLive()}
              >
                <Send className="h-3.5 w-3.5" /> Go Live
              </Button>
            </div>

            {/* Clickable Slides List */}
            {previewSlides.length > 0 ? (
              <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
                {previewSlides.map((sl, idx) => {
                  const isActive = idx === previewState.slideIndex;
                  return (
                    <button
                      key={sl.id || idx}
                      type="button"
                      onClick={() => setPreviewState((p) => ({ ...p, slideIndex: idx }))}
                      className={`w-full text-left rounded-xl border p-2.5 text-xs transition-all cursor-pointer ${
                        isActive
                          ? 'gw-pill-active border-violet-400/60 text-white'
                          : 'border-violet-400/15 bg-[#0D0822]/80 text-violet-100 hover:border-violet-400/40'
                      }`}
                    >
                      <p className="text-[10px] font-semibold text-violet-300 tabular-nums">
                        {previewState.item?.type === 'bible' ? sl.reference || `Ayat ${idx + 1}` : `Slide ${idx + 1}`}
                      </p>
                      <p className="mt-0.5 line-clamp-2 whitespace-pre-line">{sl.text}</p>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex-1 rounded-xl border border-dashed border-violet-400/25 bg-[#0D0822]/50 p-4 flex items-center justify-center text-center text-xs text-violet-200/70">
                Hasil lirik lagu atau ayat Alkitab yang Anda klik &quot;Tampilkan di Preview&quot; akan langsung muncul di sini dan siap dikirim ke Proyektor Live.
              </div>
            )}
          </div>
        )}

        {/* TAB 2: ALL AI SETTINGS, SERVER API KEY STATUS, ALL GEMINI MODELS & LOCAL PROVIDERS */}
        {rightPanelTab === 'settings' && (
          <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
            {/* Bible Version used by Chatbot AI */}
            <div className="space-y-1.5">
              <label className="font-semibold text-white block">
                Versi Alkitab untuk Pencarian AI
              </label>
              <select
                value={bibleVersionId}
                onChange={(e) => setBibleVersionId(e.target.value)}
                className="w-full h-9 rounded-xl border border-violet-400/25 bg-[#0D0822]/90 text-white px-2.5 text-xs outline-none focus:border-violet-400"
              >
                {bibleVersions.length > 0 ? (
                  bibleVersions.map((v) => (
                    <option key={v.id} value={v.id} className="bg-[#140E2C]">
                      {v.code} — {v.name}
                    </option>
                  ))
                ) : (
                  <option value="tb-id" className="bg-[#140E2C]">TB — Terjemahan Baru (Indonesia)</option>
                )}
              </select>
            </div>

            {/* Live Gemini Models & Server-Managed API Key Status */}
            <GeminiModelsPanel
              compact
              onModelChanged={(modelId) => {
                setActiveModelLabel(modelId);
                api.getAiProviders().then(setProviders).catch(() => {});
              }}
            />

            {/* Local / LAN AI Providers */}
            <div className="rounded-2xl border border-violet-400/20 bg-[#0D0822]/80 p-3.5 space-y-3">
              <div>
                <h3 className="font-semibold text-white text-xs">
                  Provider AI Terdaftar (Cloud &amp; Offline Lokal)
                </h3>
                <p className="text-[11px] text-violet-200/70 mt-0.5">
                  Tambahkan Ollama atau server AI lokal LAN gereja jika dibutuhkan.
                </p>
              </div>

              <div className="space-y-2">
                {providers.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-violet-400/15 bg-[#120B2B]/80 p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-white flex items-center gap-1.5 truncate">
                        <span className="truncate">{p.name}</span>
                        {p.isDefault && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                      </p>
                      <p className="text-[11px] text-violet-200/70 font-mono truncate">
                        {p.model} · {p.providerType}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {!p.isDefault && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          onClick={async () => {
                            await api.setDefaultAiProvider(p.id);
                            setProviders(await api.getAiProviders());
                            notify(`${p.name} dijadikan default.`);
                          }}
                        >
                          Default
                        </Button>
                      )}
                      {p.id !== 'prov-gemini' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 w-7 p-0"
                          onClick={async () => {
                            await api.deleteAiProvider(p.id);
                            setProviders(await api.getAiProviders());
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddProvider} className="space-y-2 pt-2 border-t border-violet-400/15">
                <p className="font-semibold text-white text-[11px]">
                  Tambah Provider Lokal / LAN
                </p>
                <Input
                  value={newProvider.name}
                  onChange={(e) => setNewProvider({ ...newProvider, name: e.target.value })}
                  placeholder="Nama Provider (mis. Ollama Gereja)"
                  className="h-8 text-xs"
                  required
                />
                <select
                  value={newProvider.providerType}
                  onChange={(e) =>
                    setNewProvider({
                      ...newProvider,
                      providerType: e.target.value as AIProviderConfig['providerType'],
                    })
                  }
                  className="w-full h-8 rounded-xl border border-violet-400/25 bg-[#0D0822]/90 text-white px-2.5 text-xs outline-none focus:border-violet-400"
                >
                  <option value="ollama" className="bg-[#140E2C]">Ollama (Offline Lokal)</option>
                  <option value="stable_diffusion" className="bg-[#140E2C]">Stable Diffusion WebUI (Offline)</option>
                  <option value="comfyui" className="bg-[#140E2C]">ComfyUI Lokal</option>
                  <option value="openai_compatible" className="bg-[#140E2C]">OpenAI-Compatible Endpoint</option>
                </select>
                <Input
                  value={newProvider.endpoint}
                  onChange={(e) => setNewProvider({ ...newProvider, endpoint: e.target.value })}
                  placeholder="http://127.0.0.1:11434"
                  className="h-8 text-xs"
                  required
                />
                <Input
                  value={newProvider.model}
                  onChange={(e) => setNewProvider({ ...newProvider, model: e.target.value })}
                  placeholder="Nama Model"
                  className="h-8 text-xs"
                  required
                />
                <Button type="submit" size="sm" variant="outline" className="w-full h-8 text-xs">
                  <Plus className="h-3.5 w-3.5" /> Tambah Provider
                </Button>
              </form>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
