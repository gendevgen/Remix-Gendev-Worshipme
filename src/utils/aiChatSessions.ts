import type { AiChatResponse, WorshipTheme } from '@/src/types';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  intent?: AiChatResponse['intent'];
  activeModel?: string;
  offlineFallback?: boolean;
  latencyMs?: number;
  imagePreviewUrl?: string;
  songResult?: AiChatResponse['songResult'];
  songCandidates?: AiChatResponse['songCandidates'];
  sourceStatuses?: AiChatResponse['sourceStatuses'];
  bibleResult?: AiChatResponse['bibleResult'];
  sermonResult?: AiChatResponse['sermonResult'];
  announcementResult?: AiChatResponse['announcementResult'];
  backdropResult?: AiChatResponse['backdropResult'];
  themeResult?: WorshipTheme;
  extractedPalette?: string[];
  suggestedSampleText?: string;
  savedSongId?: string | null;
  savedThemeId?: string | null;
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
}

const CHAT_SESSIONS_STORAGE_KEY = 'gendev_ai_chat_sessions_v1';

export function nowTimeStr(): string {
  return new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

export function getChatStorageKey(email?: string | null): string {
  const normalized = email?.trim().toLowerCase();
  return normalized ? `${CHAT_SESSIONS_STORAGE_KEY}_${normalized}` : `${CHAT_SESSIONS_STORAGE_KEY}_guest`;
}

export function createWelcomeMessage(email?: string | null): ChatMessage {
  return {
    id: `welcome-${Date.now()}`,
    role: 'assistant',
    timestamp: nowTimeStr(),
    text: email
      ? `Halo! Anda masuk sebagai ${email}. Saya siap membantu ibadah & multimedia gereja Anda secara online (lirik lagu, ayat Alkitab, slide khotbah/warta, latar 16:9, maupun merancang Tema & Motion Lyric otomatis dari gambar referensi yang Anda unggah/tempel). Semua percakapan & pembuatan tema tersimpan per akun Google Anda.`
      : 'Halo! Silakan masuk dengan akun Google Anda untuk menggunakan Chatbot AI dan pembuat Tema Motion Lyric otomatis per akun.',
  };
}

export function createFreshSession(email?: string | null): ChatSession {
  const nowIso = new Date().toISOString();
  return {
    id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: 'Percakapan Baru',
    createdAt: nowIso,
    updatedAt: nowIso,
    messages: [createWelcomeMessage(email)],
  };
}

export function loadSavedChatSessions(email?: string | null): ChatSession[] {
  if (typeof window === 'undefined') return [createFreshSession(email)];
  try {
    const raw = window.localStorage.getItem(getChatStorageKey(email));
    if (!raw) return [createFreshSession(email)];
    const parsed = JSON.parse(raw) as ChatSession[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      const valid = parsed.filter(
        (s) => s && typeof s.id === 'string' && Array.isArray(s.messages) && s.messages.length > 0
      );
      if (valid.length > 0) return valid;
    }
  } catch {
    // ignore storage errors
  }
  return [createFreshSession(email)];
}

export function persistChatSessions(sessions: ChatSession[], email?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const capped = sessions.slice(0, 30).map((s) => ({
      ...s,
      messages: s.messages.slice(-60).map((m) => {
        // Avoid storing huge inline data URLs inside localStorage quota; keep compact references
        if (m.imagePreviewUrl && m.imagePreviewUrl.startsWith('data:') && m.imagePreviewUrl.length > 90000) {
          return { ...m, imagePreviewUrl: undefined };
        }
        return m;
      }),
    }));
    window.localStorage.setItem(getChatStorageKey(email), JSON.stringify(capped));
  } catch {
    // ignore quota error
  }
}

/**
 * Appends a theme-creation exchange to the Google account's dedicated Chatbot AI history
 * so themes created from the quick modal also appear inside the account's Chatbot AI stream.
 */
export function appendThemeCreationToAccountChat(
  email: string,
  entry: {
    promptText: string;
    imageUrl?: string;
    theme: WorshipTheme;
    designNote: string;
    extractedPalette?: string[];
    suggestedSampleText?: string;
    activeModel?: string;
  }
): void {
  if (!email?.trim()) return;
  const sessions = loadSavedChatSessions(email);
  const nowIso = new Date().toISOString();
  const timeStr = nowTimeStr();
  const userMsg: ChatMessage = {
    id: `user-theme-${Date.now()}`,
    role: 'user',
    text: entry.promptText || `Buat tema Motion Lyric dari gambar referensi`,
    timestamp: timeStr,
    imagePreviewUrl: entry.imageUrl,
  };
  const aiMsg: ChatMessage = {
    id: `ai-theme-${Date.now() + 1}`,
    role: 'assistant',
    text: entry.designNote || `Tema "${entry.theme.name}" berhasil dibuat & disimpan ke daftar Tema aplikasi.`,
    timestamp: timeStr,
    intent: 'theme',
    activeModel: entry.activeModel || 'gemini-4-hydrogen',
    themeResult: entry.theme,
    extractedPalette: entry.extractedPalette,
    suggestedSampleText: entry.suggestedSampleText,
    savedThemeId: entry.theme.id,
  };

  let targetIdx = sessions.findIndex((s) => s.title.toLowerCase().includes('tema'));
  if (targetIdx === -1) {
    const themeSession: ChatSession = {
      id: `chat-theme-${Date.now()}`,
      title: `Tema: ${entry.theme.name}`.slice(0, 44),
      createdAt: nowIso,
      updatedAt: nowIso,
      messages: [createWelcomeMessage(email), userMsg, aiMsg],
    };
    persistChatSessions([themeSession, ...sessions], email);
    return;
  }

  const updated = sessions.map((s, idx) =>
    idx === targetIdx
      ? {
          ...s,
          updatedAt: nowIso,
          messages: [...s.messages, userMsg, aiMsg],
        }
      : s
  );
  persistChatSessions(updated, email);
}
