import type { SlideContent, Song } from '@/src/types';

export interface MediaLyricCue {
  slideIndex: number;
  startSec: number;
  note?: string;
}

export interface MediaSongBinding {
  songId: string;
  themeId?: string;
  cues?: MediaLyricCue[];
  updatedAt: number;
}

export type MediaLiveOutputMode = 'video_only' | 'video_with_lyrics' | 'lyrics_only';

const MEDIA_SONG_BINDINGS_KEY = 'gendev_media_song_bindings_v1';

const NOISE_WORDS_RE =
  /\b(karaoke|rohani|kristen|lagu|natal|pujian|penyembahan|worship|lyrics|lyric|lirik|teks|video|official|music|mv|hd|fhd|uhd|4k|1080p|720p|480p|360p|nada|pria|wanita|cowok|cewek|keyboard|organ|piano|musik|minus\s*one|instrumental|cover|live|session|full|album|version|ver)\b/gi;

export function normalizeMediaTitleForSongMatch(rawTitle: string): string {
  if (!rawTitle) return '';
  let clean = rawTitle
    .replace(/\.(mp4|mkv|webm|mov|avi|m4v|mp3|wav|flac|aac|m4a|ogg|opus|wma)$/i, '')
    .replace(/^\s*\d{1,3}\s*[.\-_)\]]+\s*/, '')
    .replace(/['"`()[\]]+/g, ' ')
    .replace(/[_|/\\-]+/g, ' ')
    .replace(/\b(?:do\s*=\s*[a-g][#b]?|[a-g][#b]?\s+do|do\s+[a-g][#b]?)\b/gi, ' ')
    .replace(NOISE_WORDS_RE, ' ')
    .replace(/\b\d{3,4}p\b/gi, ' ')
    .replace(/\b0+\d+\b/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  clean = clean
    .split(' ')
    .filter((tok) => tok.length > 1 || /^\d+$/.test(tok))
    .join(' ')
    .trim();

  return clean;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

export function findBestMatchingSongs(
  mediaTitle: string,
  songs: Song[],
  limit = 8
): Array<{ song: Song; score: number }> {
  if (!mediaTitle || !songs || songs.length === 0) return [];
  const normMedia = normalizeMediaTitleForSongMatch(mediaTitle);
  const mediaTokens = tokenize(normMedia || mediaTitle);
  if (mediaTokens.length === 0) return [];

  const scored: Array<{ song: Song; score: number }> = [];

  for (const song of songs) {
    const normSongTitle = normalizeMediaTitleForSongMatch(song.title || '') || (song.title || '').toLowerCase().trim();
    const titleTokens = tokenize(normSongTitle);
    const lyricsSample = (song.rawLyrics || song.slides?.map((s) => s.text).join(' ') || '').slice(0, 320);
    const lyricsTokens = new Set(tokenize(lyricsSample));

    let score = 0;

    if (normSongTitle && normMedia) {
      if (normSongTitle === normMedia) {
        score += 100;
      } else if (normMedia.includes(normSongTitle) && normSongTitle.length >= 4) {
        score += 78;
      } else if (normSongTitle.includes(normMedia) && normMedia.length >= 4) {
        score += 74;
      }
    }

    if (titleTokens.length > 0) {
      let titleHits = 0;
      for (const mt of mediaTokens) {
        if (titleTokens.some((tt) => tt === mt || (mt.length >= 4 && tt.includes(mt)) || (tt.length >= 4 && mt.includes(tt)))) {
          titleHits += 1;
        }
      }
      if (titleHits > 0) {
        score += (titleHits / Math.max(mediaTokens.length, titleTokens.length)) * 65 + titleHits * 8;
      }
    }

    let lyricHits = 0;
    for (const mt of mediaTokens) {
      if (lyricsTokens.has(mt)) lyricHits += 1;
    }
    if (lyricHits > 0) {
      score += (lyricHits / mediaTokens.length) * 24;
    }

    if (score >= 22) {
      scored.push({ song, score: Number(score.toFixed(1)) });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

export function findCueSlideIndexAtTime(
  cues: MediaLyricCue[] | undefined | null,
  currentTimeSec: number
): number | null {
  if (!cues || cues.length === 0 || !Number.isFinite(currentTimeSec)) return null;
  const sorted = [...cues]
    .filter((c) => Number.isFinite(c.startSec) && c.slideIndex >= 0)
    .sort((a, b) => a.startSec - b.startSec);
  if (sorted.length === 0) return null;

  let active: MediaLyricCue | null = null;
  for (const cue of sorted) {
    if (cue.startSec <= currentTimeSec + 0.35) {
      active = cue;
    } else {
      break;
    }
  }
  return active ? active.slideIndex : null;
}

export function captureVideoFrameBase64(
  videoEl: HTMLVideoElement | null | undefined,
  maxWidth = 480
): { base64: string; mimeType: 'image/jpeg' } | null {
  if (!videoEl || typeof document === 'undefined') return null;
  if (videoEl.readyState < 2 || videoEl.videoWidth <= 0 || videoEl.videoHeight <= 0) {
    return null;
  }

  try {
    const scale = Math.min(1, maxWidth / videoEl.videoWidth);
    const w = Math.max(64, Math.round(videoEl.videoWidth * scale));
    const h = Math.max(36, Math.round(videoEl.videoHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(videoEl, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx < 0) return null;
    const base64 = dataUrl.slice(commaIdx + 1).trim();
    if (!base64) return null;
    return { base64, mimeType: 'image/jpeg' };
  } catch {
    return null;
  }
}

export function serializeSlidesForAiSync(slides: SlideContent[]) {
  return slides.map((sl, index) => ({
    index,
    label: sl.label || `Slide ${index + 1}`,
    text: (sl.text || sl.lines?.join(' ') || '').replace(/\s+/g, ' ').trim(),
  }));
}

export function loadMediaSongBindings(): Record<string, MediaSongBinding> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(MEDIA_SONG_BINDINGS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, MediaSongBinding>) : {};
  } catch {
    return {};
  }
}

export function getMediaSongBinding(mediaKey: string): MediaSongBinding | null {
  if (!mediaKey) return null;
  const all = loadMediaSongBindings();
  return all[mediaKey] ?? null;
}

export function saveMediaSongBinding(
  mediaKey: string,
  binding: MediaSongBinding | null
): void {
  if (!mediaKey || typeof window === 'undefined') return;
  try {
    const all = loadMediaSongBindings();
    if (!binding) {
      delete all[mediaKey];
    } else {
      all[mediaKey] = binding;
    }
    const entries = Object.entries(all)
      .sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0))
      .slice(0, 120);
    window.localStorage.setItem(MEDIA_SONG_BINDINGS_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore storage errors
  }
}

const ATTACH_SONG_EVENT = 'gendev-attach-media-song';

export function dispatchAttachSongToPreviewMedia(songId: string): void {
  if (typeof window === 'undefined' || !songId) return;
  window.dispatchEvent(new CustomEvent<{ songId: string }>(ATTACH_SONG_EVENT, { detail: { songId } }));
}

export function subscribeAttachSongToPreviewMedia(callback: (songId: string) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (ev: Event) => {
    const custom = ev as CustomEvent<{ songId?: string }>;
    if (custom?.detail?.songId) {
      callback(custom.detail.songId);
    }
  };
  window.addEventListener(ATTACH_SONG_EVENT, handler);
  return () => window.removeEventListener(ATTACH_SONG_EVENT, handler);
}
