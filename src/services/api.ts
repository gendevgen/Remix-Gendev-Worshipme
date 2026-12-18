import type {
  AiChatMode,
  AiChatResponse,
  AiThemeFromImagePayload,
  AiThemeFromImageResponse,
  AIProviderConfig,
  AppSettings,
  BibleBookmark,
  BibleHistoryItem,
  BibleImportValidationReport,
  BibleVerse,
  BibleVersion,
  GeminiModelsResponse,
  LiveState,
  MediaItem,
  PlaylistItem,
  RemoteDevice,
  SlideContent,
  Song,
  StageState,
  TypographyConfig,
  VoiceModelInfo,
  VoiceSearchResult,
  WorshipService,
  YouTubeVideoItem,
} from '@/src/types';
import type { StorageFolderStat, StoragePathsInfo } from './platform';

import { handleDesktopLocalRequest } from './desktopLocalBackend';
import { isTauriDesktop } from './platform';

function isStandaloneDesktopOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const { protocol, hostname } = window.location;
  if (protocol === 'tauri:' || protocol === 'file:') return true;
  if (hostname === 'tauri.localhost' || hostname.endsWith('.tauri.localhost')) return true;
  return isTauriDesktop() && hostname !== 'localhost' && hostname !== '127.0.0.1';
}

let desktopFallbackUntil = 0;

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  if (isStandaloneDesktopOrigin() || Date.now() < desktopFallbackUntil) {
    return handleDesktopLocalRequest<T>(url, init);
  }
  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      desktopFallbackUntil = Date.now() + 8000;
      return handleDesktopLocalRequest<T>(url, init);
    }
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error || `HTTP ${res.status}`);
    }
    desktopFallbackUntil = 0;
    return data as T;
  } catch (err) {
    if (
      err instanceof TypeError ||
      err instanceof SyntaxError ||
      (err instanceof Error && err.name === 'AbortError')
    ) {
      desktopFallbackUntil = Date.now() + 8000;
      return handleDesktopLocalRequest<T>(url, init);
    }
    throw err;
  }
}

export const api = {
  health: () =>
    request<{
      status: string;
      offlineReady: boolean;
      counts: { songCount: number; verseCount: number; mediaCount: number; serviceCount: number };
      geminiConfigured: boolean;
    }>('/api/health'),

  // Songs
  getSongs: (q = '', category = '') =>
    request<Song[]>(`/api/songs?q=${encodeURIComponent(q)}&category=${encodeURIComponent(category)}`),
  createSong: (song: Partial<Song> & { displayMode?: string }) =>
    request<{ id: string; slides: Song['slides'] }>('/api/songs', {
      method: 'POST',
      body: JSON.stringify(song),
    }),
  updateSong: (id: string, song: Partial<Song> & { displayMode?: string }) =>
    request<{ id: string; slides: Song['slides'] }>(`/api/songs/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(song),
    }),
  deleteSong: (id: string) =>
    request<{ ok: boolean }>(`/api/songs/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  deleteSongsBulk: (ids: string[]) =>
    request<{ ok: boolean; deletedCount: number }>('/api/songs/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    }),
  importSongs: (
    songs: Array<Partial<Song> & { title: string; rawLyrics: string }>,
    options?: { skipDuplicates?: boolean; displayMode?: string }
  ) =>
    request<{ ok: boolean; importedCount: number; skippedCount: number; importedIds: string[] }>(
      '/api/songs/import',
      {
        method: 'POST',
        body: JSON.stringify({
          songs,
          skipDuplicates: options?.skipDuplicates ?? true,
          displayMode: options?.displayMode ?? 'single_line',
        }),
      }
    ),

  // Bible
  getBibleVersions: () => request<BibleVersion[]>('/api/bible/versions'),
  setDefaultBibleVersion: (versionId: string) =>
    request<{ ok: boolean }>('/api/bible/versions/default', {
      method: 'POST',
      body: JSON.stringify({ versionId }),
    }),
  deleteBibleVersion: (id: string) =>
    request<{ ok: boolean }>(`/api/bible/versions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getBibleVerses: (versionId: string, bookName?: string, chapter?: number) => {
    const params = new URLSearchParams({ versionId });
    if (bookName) params.set('bookName', bookName);
    if (chapter) params.set('chapter', String(chapter));
    return request<BibleVerse[]>(`/api/bible/verses?${params.toString()}`);
  },
  compareBibleVerse: (bookName: string, chapter: number, verse: number) =>
    request<Array<BibleVerse & { versionName: string }>>(
      `/api/bible/compare?bookName=${encodeURIComponent(bookName)}&chapter=${chapter}&verse=${verse}`
    ),
  searchBible: (q: string, versionId = '') =>
    request<BibleVerse[]>(`/api/bible/search?q=${encodeURIComponent(q)}&versionId=${encodeURIComponent(versionId)}`),
  syncBibleBook: (versionId: string, bookName: string) =>
    request<{
      ok: boolean;
      versionId: string;
      bookName: string;
      chaptersTotal: number;
      chaptersSynced: number;
      source: string;
    }>('/api/bible/sync-book', {
      method: 'POST',
      body: JSON.stringify({ versionId, bookName }),
    }),
  validateBibleImport: (filename: string, content: string) =>
    request<BibleImportValidationReport>('/api/bible/import/validate', {
      method: 'POST',
      body: JSON.stringify({ filename, content }),
    }),
  commitBibleImport: (payload: {
    filename: string;
    content: string;
    code: string;
    name: string;
    language: string;
    copyright: string;
    sourceInfo: string;
  }) =>
    request<{ versionId: string; importedVerses: number; report: BibleImportValidationReport }>(
      '/api/bible/import/commit',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  getBibleBookmarks: () => request<BibleBookmark[]>('/api/bible/bookmarks'),
  addBibleBookmark: (payload: {
    versionId: string;
    bookName: string;
    chapter: number;
    verse: number;
    highlightColor: string;
    note: string;
  }) => request<{ id: string }>('/api/bible/bookmarks', { method: 'POST', body: JSON.stringify(payload) }),
  deleteBibleBookmark: (id: string) =>
    request<{ ok: boolean }>(`/api/bible/bookmarks/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getBibleHistory: () => request<BibleHistoryItem[]>('/api/bible/history'),
  recordBibleHistory: (payload: {
    versionId: string;
    bookName: string;
    chapter: number;
    verse?: number;
    queryText?: string;
    historyType?: 'search' | 'reference' | 'read';
    resultCount?: number;
  }) => request<{ id: string }>('/api/bible/history', { method: 'POST', body: JSON.stringify(payload) }),
  deleteBibleHistoryItem: (id: string) =>
    request<{ ok: boolean }>(`/api/bible/history/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  clearBibleHistory: () => request<{ ok: boolean }>('/api/bible/history', { method: 'DELETE' }),

  // Offline Voice
  getVoiceModels: () => request<VoiceModelInfo[]>('/api/voice/models'),
  installVoiceModel: (id: string) =>
    request<{ ok: boolean; status: string }>(`/api/voice/models/${encodeURIComponent(id)}/install`, { method: 'POST' }),
  uninstallVoiceModel: (id: string) =>
    request<{ ok: boolean; status: string }>(`/api/voice/models/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  voiceSearch: (transcript: string, versionId: string, engineUsed?: string) =>
    request<VoiceSearchResult>('/api/voice/search', {
      method: 'POST',
      body: JSON.stringify({ transcript, versionId, engineUsed }),
    }),
  transcribeAudioCloud: (audioBase64: string, mimeType: string) =>
    request<{ transcript: string }>('/api/ai/transcribe', {
      method: 'POST',
      body: JSON.stringify({ audioBase64, mimeType }),
    }),

  // Media Library
  getMedia: (category = '', q = '', sort = 'newest') =>
    request<MediaItem[]>(
      `/api/media?category=${encodeURIComponent(category)}&q=${encodeURIComponent(q)}&sort=${encodeURIComponent(sort)}`
    ),
  uploadMedia: (payload: {
    filename: string;
    title: string;
    category: string;
    mediaType: 'image' | 'video' | 'audio';
    mimeType: string;
    dataBase64: string;
    folder: string;
    durationSec?: number;
    existingUrl?: string;
    fileSize?: number;
    thumbnailUrl?: string;
  }) => request<{ id: string; url: string }>('/api/media/upload', { method: 'POST', body: JSON.stringify(payload) }),
  updateMedia: (id: string, patch: Partial<Pick<MediaItem, 'title' | 'isFavorite' | 'folder' | 'category'>>) =>
    request<{ ok: boolean }>(`/api/media/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteMedia: (id: string) =>
    request<{ ok: boolean }>(`/api/media/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  searchYouTube: (q: string) =>
    request<{ items: YouTubeVideoItem[]; offlineOrBlocked?: boolean }>(
      `/api/youtube/search?q=${encodeURIComponent(q)}`
    ),
  getYouTubeStream: (videoId: string) =>
    request<{ streamUrl: string | null }>(`/api/youtube/stream?v=${encodeURIComponent(videoId)}`),

  // Worship Planner
  getServices: () => request<WorshipService[]>('/api/services'),
  createService: (service: Partial<WorshipService>) =>
    request<{ id: string }>('/api/services', { method: 'POST', body: JSON.stringify(service) }),
  updateService: (id: string, service: Partial<WorshipService>) =>
    request<{ id: string }>(`/api/services/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(service) }),
  duplicateService: (id: string, asTemplate = false, title?: string) =>
    request<{ id: string; title: string }>(`/api/services/${encodeURIComponent(id)}/duplicate`, {
      method: 'POST',
      body: JSON.stringify({ asTemplate, title }),
    }),
  deleteService: (id: string) =>
    request<{ ok: boolean }>(`/api/services/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Presentation & Stage
  getPresentationState: () =>
    request<{ liveState: LiveState; stageState: StageState; playlist: PlaylistItem[] }>('/api/presentation/state'),
  updateLiveState: (patch: Partial<LiveState>) =>
    request<LiveState>('/api/presentation/live', { method: 'POST', body: JSON.stringify(patch) }),
  updateStageState: (patch: Partial<StageState>) =>
    request<StageState>('/api/presentation/stage', { method: 'POST', body: JSON.stringify(patch) }),
  updatePlaylist: (items: PlaylistItem[]) =>
    request<PlaylistItem[]>('/api/presentation/playlist', { method: 'POST', body: JSON.stringify({ items }) }),

  // Remote Controller
  getRemoteInfo: () =>
    request<{ pairingCode: string; lanIps: string[]; port: number; bindLocalOnly: boolean; enabled: boolean }>(
      '/api/remote/info'
    ),
  regeneratePairingCode: () =>
    request<{ pairingCode: string }>('/api/remote/pairing/regenerate', { method: 'POST' }),
  pairRemoteDevice: (pairingCode: string, deviceName: string) =>
    request<{ id: string; deviceName: string; token: string }>('/api/remote/pair', {
      method: 'POST',
      body: JSON.stringify({ pairingCode, deviceName }),
    }),
  getRemoteDevices: () => request<RemoteDevice[]>('/api/remote/devices'),
  revokeRemoteDevice: (id: string) =>
    request<{ ok: boolean }>(`/api/remote/devices/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  sendRemoteCommand: (token: string, action: string, payload?: unknown) =>
    request<{ ok: boolean; liveState: LiveState }>('/api/remote/command', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, payload }),
    }),

  // AI Creative Studio & Unified Chatbot AI (Local PC Key + Fast SSE Streaming)
  sendAiChat: async (payload: {
    message: string;
    mode?: AiChatMode;
    model?: string;
    versionId?: string;
    history?: Array<{ role: 'user' | 'assistant'; text: string }>;
    userEmail?: string;
    userName?: string;
  }) => {
    return request<AiChatResponse>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  streamAiChat: async (
    payload: {
      message: string;
      mode?: AiChatMode;
      model?: string;
      versionId?: string;
      history?: Array<{ role: 'user' | 'assistant'; text: string }>;
      userEmail?: string;
      userName?: string;
    },
    handlers: {
      onMeta?: (meta: { intent: string; activeModel: string; accountEmail?: string }) => void;
      onDelta?: (chunk: string) => void;
      signal?: AbortSignal;
    } = {}
  ): Promise<AiChatResponse> => {
    const startedAt = Date.now();
    if (isStandaloneDesktopOrigin() || Date.now() < desktopFallbackUntil) {
      const localResp = await handleDesktopLocalRequest<AiChatResponse>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return { ...localResp, latencyMs: localResp.latencyMs ?? Date.now() - startedAt };
    }

    let res: Response;
    try {
      res = await fetch('/api/ai/chat/stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify(payload),
        signal: handlers.signal,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      if (err instanceof TypeError) {
        desktopFallbackUntil = Date.now() + 8000;
        const localResp = await handleDesktopLocalRequest<AiChatResponse>('/api/ai/chat', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        return { ...localResp, latencyMs: localResp.latencyMs ?? Date.now() - startedAt };
      }
      throw err;
    }

    const contentType = res.headers.get('content-type') || '';
    if (!res.ok) {
      if (contentType.includes('application/json')) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      throw new Error(`HTTP ${res.status}`);
    }

    if (!contentType.includes('text/event-stream') || !res.body) {
      if (contentType.includes('application/json')) {
        return (await res.json()) as AiChatResponse;
      }
      desktopFallbackUntil = Date.now() + 8000;
      return handleDesktopLocalRequest<AiChatResponse>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    desktopFallbackUntil = 0;
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let streamedText = '';
    let activeModel = payload.model || 'gemini-4-hydrogen';
    let intent: AiChatResponse['intent'] = 'general';
    let accountEmail = payload.userEmail;
    let structuredResult: AiChatResponse | null = null;
    let donePayload: Partial<AiChatResponse> | null = null;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split('\n\n');
      buffer = events.pop() || '';
      for (const rawEvent of events) {
        const dataLines = rawEvent
          .split('\n')
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5).trim());
        if (dataLines.length === 0) continue;
        const jsonStr = dataLines.join('\n');
        let evt: Record<string, unknown>;
        try {
          evt = JSON.parse(jsonStr) as Record<string, unknown>;
        } catch {
          continue;
        }
        if (evt.type === 'meta') {
          if (typeof evt.activeModel === 'string') activeModel = evt.activeModel;
          if (typeof evt.intent === 'string') intent = evt.intent as AiChatResponse['intent'];
          if (typeof evt.accountEmail === 'string') accountEmail = evt.accountEmail;
          handlers.onMeta?.({ intent, activeModel, accountEmail });
        } else if (evt.type === 'delta' && typeof evt.text === 'string') {
          streamedText += evt.text;
          handlers.onDelta?.(evt.text);
        } else if (evt.type === 'result' && evt.data && typeof evt.data === 'object') {
          structuredResult = evt.data as AiChatResponse;
        } else if (evt.type === 'done') {
          donePayload = evt as Partial<AiChatResponse>;
        } else if (evt.type === 'error') {
          throw new Error(String(evt.error || 'Gagal menerima respons dari Google Gemini.'));
        }
      }
    }

    if (structuredResult) {
      return {
        ...structuredResult,
        latencyMs: structuredResult.latencyMs ?? donePayload?.latencyMs ?? Date.now() - startedAt,
      };
    }

    return {
      reply:
        (typeof donePayload?.reply === 'string' && donePayload.reply) ||
        streamedText.trim() ||
        'Maaf, Google Gemini belum mengembalikan jawaban.',
      intent: (donePayload?.intent as AiChatResponse['intent']) || intent,
      offlineFallback: Boolean(donePayload?.offlineFallback),
      activeModel: (typeof donePayload?.activeModel === 'string' && donePayload.activeModel) || activeModel,
      accountEmail: (typeof donePayload?.accountEmail === 'string' && donePayload.accountEmail) || accountEmail,
      latencyMs:
        typeof donePayload?.latencyMs === 'number' ? donePayload.latencyMs : Date.now() - startedAt,
    };
  },
  getGeminiModels: () => request<GeminiModelsResponse>('/api/ai/models'),
  testGeminiConnection: (model?: string) =>
    request<import('@/src/types').GeminiConnectionTestResponse>('/api/ai/test-connection', {
      method: 'POST',
      body: JSON.stringify(model ? { model } : {}),
    }),
  setActiveGeminiModel: (model: string) =>
    request<{ ok: boolean; activeModel: string }>('/api/ai/active-model', {
      method: 'POST',
      body: JSON.stringify({ model }),
    }),
  getAiProviders: () => request<AIProviderConfig[]>('/api/ai/providers'),
  addAiProvider: (provider: Omit<AIProviderConfig, 'id' | 'createdAt'>) =>
    request<{ id: string }>('/api/ai/providers', { method: 'POST', body: JSON.stringify(provider) }),
  setDefaultAiProvider: (id: string) =>
    request<{ ok: boolean }>(`/api/ai/providers/${encodeURIComponent(id)}/default`, { method: 'POST' }),
  deleteAiProvider: (id: string) =>
    request<{ ok: boolean }>(`/api/ai/providers/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  runDesignAssistant: (topic: string, mode = 'worship_theme', providerId?: string) =>
    request<{
      provider: string;
      offline: boolean;
      result: {
        themeTitle: string;
        imagePrompt: string;
        paletteHex: string[];
        recommendedFont: string;
        typographyAdvice: string;
        announcementDraft: string;
        scriptureVisualIdea: string;
      };
    }>('/api/ai/design-assistant', { method: 'POST', body: JSON.stringify({ topic, mode, providerId }) }),
  generateAiImage: (payload: {
    prompt: string;
    aspectRatio?: string;
    sourceImageBase64?: string;
    sourceMimeType?: string;
    previousInteractionId?: string;
    title?: string;
    model?: string;
    imageSize?: '1K' | '2K' | '4K';
    enhancePrompt?: boolean;
    providerId?: string;
  }) =>
    request<{
      id: string;
      url: string;
      title: string;
      mimeType: string;
      format: 'webp';
      interactionId?: string;
      refinedPrompt?: string;
      workflowSteps?: Array<{
        id: string;
        name: string;
        model: string;
        status: 'completed' | 'skipped';
        detail: string;
        interactionId?: string;
      }>;
    }>('/api/ai/generate-image', { method: 'POST', body: JSON.stringify(payload) }),
  generateAiVideo: (payload: {
    prompt: string;
    aspectRatio?: string;
    duration?: string;
    sourceImageBase64?: string;
    sourceMimeType?: string;
    previousInteractionId?: string;
    title?: string;
  }) =>
    request<{
      id: string;
      url: string;
      title: string;
      mimeType: string;
      format: 'webm';
      interactionId?: string;
    }>('/api/ai/generate-video', { method: 'POST', body: JSON.stringify(payload) }),
  runWorshipAssistant: (prompt: string) =>
    request<{
      offlineFallback: boolean;
      verifiedDatabaseVerses: Array<{
        book_name: string;
        chapter: number;
        verse: number;
        text: string;
        version_code: string;
      }>;
      verifiedLocalSongs: Array<{ id: string; title: string; artist: string; theme: string }>;
      generativePlan: {
        serviceTitle: string;
        liturgySummary?: string[];
        backgroundIdeas?: string[];
        announcementDraft?: string;
        sermonOutline?: string[];
        note?: string;
      };
    }>('/api/ai/worship-assistant', { method: 'POST', body: JSON.stringify({ prompt }) }),
  runAiLyricsAssist: (payload: {
    mode: 'format' | 'per_line' | 'semantic_search' | 'translate' | 'detect_cues';
    rawLyrics?: string;
    query?: string;
    targetLang?: string;
    slides?: import('@/src/types').SlideContent[];
    options?: Record<string, unknown>;
  }) =>
    request<{
      offlineFallback: boolean;
      suggestedTitle?: string;
      suggestedTheme?: string;
      suggestedCategory?: string;
      suggestedNotes?: string;
      formattedLyrics?: string;
      removedDuplicates?: number;
      lineCount?: number;
      wordCount?: number;
      splitCount?: number;
      cues?: import('@/src/types').SongCueMarkers;
      matches?: Array<{ songId: string; title: string; reason: string }>;
    }>('/api/ai/lyrics-assist', { method: 'POST', body: JSON.stringify(payload) }),
  searchSongLyricsOnline: (payload: { query: string; artist?: string }) =>
    request<{
      offlineFallback: boolean;
      title: string;
      artist: string;
      category: string;
      theme: string;
      rawLyrics: string;
      removedDuplicates: number;
      sources: Array<{ title: string; url: string }>;
      existingSongId?: string | null;
      recommendedSourceId?: import('@/src/types').LyricsSourceId;
      candidates?: import('@/src/types').LyricsSourceCandidate[];
      sourceStatuses?: import('@/src/types').LyricsSourceStatus[];
    }>('/api/ai/lyrics-online-search', { method: 'POST', body: JSON.stringify(payload) }),
  generateFreeBackdrop: (payload: { prompt: string; title?: string; mood?: string }) =>
    request<{
      id: string;
      url: string;
      title: string;
      mimeType: string;
      offlineFallback: boolean;
      designNote: string;
      palette: string[];
      motif: string;
    }>('/api/ai/free-backdrop', { method: 'POST', body: JSON.stringify(payload) }),
  buildSermonSlides: (rawNotes: string, sermonTitle = '', preacher = '') =>
    request<{
      offlineFallback: boolean;
      title: string;
      summary: string;
      slides: SlideContent[];
      verifiedVerses: Array<{ bookName: string; chapter: number; verse: number; text: string; versionCode: string }>;
    }>('/api/ai/sermon-slides', { method: 'POST', body: JSON.stringify({ rawNotes, sermonTitle, preacher }) }),
  buildAnnouncementSlides: (rawText: string) =>
    request<{
      offlineFallback: boolean;
      title: string;
      slides: SlideContent[];
      shortAlert: string;
    }>('/api/ai/announcement-slides', { method: 'POST', body: JSON.stringify({ rawText }) }),
  runAiBibleAssist: (query: string, versionId = 'tb-id') =>
    request<{
      offlineFallback: boolean;
      pastoralSummary: string;
      verses: BibleVerse[];
    }>('/api/ai/bible-assist', { method: 'POST', body: JSON.stringify({ query, versionId }) }),
  buildAiLiturgy: (theme: string, serviceTitle = 'Ibadah Raya Minggu') =>
    request<{
      offlineFallback: boolean;
      serviceTitle: string;
      theme: string;
      items: WorshipService['items'];
    }>('/api/ai/liturgy-build', { method: 'POST', body: JSON.stringify({ theme, serviceTitle }) }),
  autoStyleSlide: (payload: { title: string; text: string; itemType?: string }) =>
    request<{
      offlineFallback: boolean;
      backgroundUrl: string;
      designNote: string;
      typography: {
        fontFamily: string;
        fontWeight: number;
        maxFontSize: number;
        manualFontSize: number | null;
        lockFontSize?: boolean;
        textColor: string;
        accentColor?: string;
        textEffect?: TypographyConfig['textEffect'];
        textAlign: 'left' | 'center' | 'right';
        verticalAlign: 'top' | 'middle' | 'bottom';
        textShadow: boolean;
        textOutline: boolean;
        backgroundOverlayOpacity: number;
      };
    }>('/api/ai/auto-style', { method: 'POST', body: JSON.stringify(payload) }),
  refineThemeTypography: (payload: {
    name: string;
    description?: string;
    sampleText?: string;
    backgroundType?: string;
    motionPreset?: string;
    currentTypography?: Partial<TypographyConfig>;
  }) =>
    request<{
      offlineFallback: boolean;
      designNote: string;
      typography: Partial<TypographyConfig>;
    }>('/api/ai/refine-theme-typography', { method: 'POST', body: JSON.stringify(payload) }),
  createThemeFromImage: async (payload: AiThemeFromImagePayload) => {
    return request<AiThemeFromImageResponse>('/api/ai/theme-from-image', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  runAiQuickCommand: (prompt: string) =>
    request<{
      offlineFallback: boolean;
      actionType: 'slides';
      itemType: 'sermon' | 'announcement' | 'bible' | 'song';
      title: string;
      summary: string;
      shortAlert?: string;
      backgroundUrl: string;
      slides: SlideContent[];
    }>('/api/ai/quick-command', { method: 'POST', body: JSON.stringify({ prompt }) }),

  // Settings & Backup
  getSettings: () => request<AppSettings>('/api/settings'),
  saveSettings: (settings: AppSettings) =>
    request<{ ok: boolean }>('/api/settings', { method: 'PUT', body: JSON.stringify(settings) }),
  exportBackup: (options?: { compact?: boolean }) =>
    request<Record<string, unknown>>(
      options?.compact ? '/api/backup/export?compact=1' : '/api/backup/export'
    ),
  createServerSnapshot: () =>
    request<{ filename: string; path: string; exportedAt: string }>('/api/backup/snapshot', { method: 'POST' }),
  restoreBackup: (data: Record<string, unknown>) =>
    request<{
      ok: boolean;
      mode?: 'merge' | 'replace';
      restoredBookmarks?: number;
      counts?: {
        songs: number;
        media: number;
        services: number;
        bookmarks: number;
        history: number;
        settings: number;
      };
      restoredAt: string;
    }>('/api/backup/restore', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  fetchBackupAssetBlob: async (assetUrl: string): Promise<Blob | null> => {
    if (isStandaloneDesktopOrigin() || Date.now() < desktopFallbackUntil) {
      return null;
    }
    try {
      const res = await fetch(`/api/backup/asset?url=${encodeURIComponent(assetUrl)}`);
      if (!res.ok) return null;
      return await res.blob();
    } catch {
      return null;
    }
  },
  uploadBackupAssetBlob: async (
    assetUrl: string,
    blob: Blob
  ): Promise<{ ok: boolean; url: string; size: number } | null> => {
    if (isStandaloneDesktopOrigin() || Date.now() < desktopFallbackUntil) {
      return null;
    }
    try {
      const res = await fetch(`/api/backup/import-asset?url=${encodeURIComponent(assetUrl)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: blob,
      });
      if (!res.ok) return null;
      return (await res.json()) as { ok: boolean; url: string; size: number };
    } catch {
      return null;
    }
  },

  // Storage Directory Management (Public Documents & Folder Tools)
  getStorageStatus: () =>
    request<{
      defaults: StoragePathsInfo;
      active: AppSettings['storage'];
      folders: StorageFolderStat[];
      totalFiles: number;
      totalBytes: number;
      platform: 'windows-public-docs' | 'local-server';
    }>('/api/storage/status'),
  ensureStorageDirs: (storage?: AppSettings['storage']) =>
    request<{
      defaults: StoragePathsInfo;
      active: AppSettings['storage'];
      folders: StorageFolderStat[];
      totalFiles: number;
      totalBytes: number;
      platform: 'windows-public-docs' | 'local-server';
    }>('/api/storage/ensure', {
      method: 'POST',
      body: JSON.stringify(storage ? { storage } : {}),
    }),
  applyPublicDocsStorage: () =>
    request<{
      settings: AppSettings;
      status: {
        defaults: StoragePathsInfo;
        active: AppSettings['storage'];
        folders: StorageFolderStat[];
        totalFiles: number;
        totalBytes: number;
        platform: 'windows-public-docs' | 'local-server';
      };
    }>('/api/storage/apply-public-docs', { method: 'POST' }),
  openStorageFolder: (folderPath: string) =>
    request<{ ok: boolean; resolvedPath: string; openedExternally: boolean }>('/api/storage/open', {
      method: 'POST',
      body: JSON.stringify({ folderPath }),
    }),
  pickStorageFolder: (initialPath?: string, title?: string) =>
    request<{ supported: boolean; path: string | null }>('/api/storage/pick-folder', {
      method: 'POST',
      body: JSON.stringify({ initialPath, title }),
    }),
  syncStorageMedia: (folderPath?: string) =>
    request<{
      importedCount: number;
      skippedCount: number;
      totalScanned: number;
      status: {
        defaults: StoragePathsInfo;
        active: AppSettings['storage'];
        folders: StorageFolderStat[];
        totalFiles: number;
        totalBytes: number;
        platform: 'windows-public-docs' | 'local-server';
      };
    }>('/api/storage/sync-media', {
      method: 'POST',
      body: JSON.stringify(folderPath ? { folderPath } : {}),
    }),
  clearStorageCache: () =>
    request<{
      deletedFiles: number;
      freedBytes: number;
      status: {
        defaults: StoragePathsInfo;
        active: AppSettings['storage'];
        folders: StorageFolderStat[];
        totalFiles: number;
        totalBytes: number;
        platform: 'windows-public-docs' | 'local-server';
      };
    }>('/api/storage/clear-cache', { method: 'POST' }),
  syncMediaLyricsWithAi: (payload: {
    mode: 'match_song' | 'sync_frame' | 'build_timeline';
    mediaTitle: string;
    currentTimeSec?: number;
    durationSec?: number;
    frameBase64?: string;
    frameMimeType?: string;
    slides?: Array<{ index: number; label?: string; text: string }>;
    candidateSongs?: Array<{ id: string; title: string; snippet: string }>;
  }) =>
    request<{
      mode: string;
      activeModel: string;
      matchedSongId?: string | null;
      matchedTitle?: string;
      matchedSlideIndex?: number;
      phase?: string;
      detectedScreenText?: string;
      confidence?: number;
      reason?: string;
      cues?: Array<{ slideIndex: number; startSec: number; note?: string }>;
      summary?: string;
    }>('/api/ai/media-lyrics-sync', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
