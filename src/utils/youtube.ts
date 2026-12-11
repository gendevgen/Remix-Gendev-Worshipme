import type { YouTubeVideoItem } from '@/src/types';
import { fetchInternetText } from '@/src/services/platform';

const YT_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Extracts a clean 11-character YouTube video ID from URLs (watch, youtu.be, shorts, live, embed)
 * or raw video IDs. Returns null when input is not a valid YouTube link/ID.
 */
export function extractYouTubeVideoId(rawInput: string): string | null {
  const input = (rawInput || '').trim();
  if (!input) return null;

  if (YT_ID_REGEX.test(input)) {
    return input;
  }

  try {
    const withProto = /^https?:\/\//i.test(input) ? input : `https://${input}`;
    const url = new URL(withProto);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');

    if (host === 'youtu.be') {
      const seg = url.pathname.split('/').filter(Boolean)[0] || '';
      return YT_ID_REGEX.test(seg) ? seg : null;
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const vParam = url.searchParams.get('v');
      if (vParam && YT_ID_REGEX.test(vParam)) {
        return vParam;
      }

      const parts = url.pathname.split('/').filter(Boolean);
      // /embed/ID, /shorts/ID, /live/ID, /v/ID
      if (parts.length >= 2 && ['embed', 'shorts', 'live', 'v'].includes(parts[0])) {
        const candidate = parts[1];
        return YT_ID_REGEX.test(candidate) ? candidate : null;
      }
    }
  } catch {
    // Fall back to regex scan for pasted strings containing a YouTube URL
  }

  const inlineMatch = input.match(
    /(?:youtube\.com\/(?:watch\?.*v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  return inlineMatch?.[1] ?? null;
}

export function getYouTubeThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export function buildYouTubeWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

/**
 * Pure embed URL for YouTube player.
 * IMPORTANT: Callers should NOT include mutable playback state (play/pause/volume) in React deps
 * when assigning iframe `src`, so transport controls use `postMessage` without reloading the video.
 */
export function buildYouTubeEmbedUrl(
  videoId: string,
  opts?: {
    autoplay?: boolean;
    muted?: boolean;
    loop?: boolean;
    controls?: boolean;
    useStandardDomain?: boolean;
  }
): string {
  const params = new URLSearchParams({
    autoplay: opts?.autoplay === false ? '0' : '1',
    controls: opts?.controls ? '1' : '0',
    modestbranding: '1',
    rel: '0',
    iv_load_policy: '3',
    disablekb: opts?.controls ? '0' : '1',
    fs: opts?.controls ? '1' : '0',
    playsinline: '1',
    enablejsapi: '1',
  });
  if (opts?.muted) {
    params.set('mute', '1');
  }
  if (opts?.loop) {
    params.set('loop', '1');
    params.set('playlist', videoId);
  }
  if (typeof window !== 'undefined') {
    const { protocol, hostname, origin } = window.location;
    if (
      (protocol === 'https:' || protocol === 'http:') &&
      hostname !== 'tauri.localhost' &&
      !hostname.endsWith('.tauri.localhost') &&
      origin &&
      origin !== 'null'
    ) {
      params.set('origin', origin);
    }
  }
  const host = opts?.useStandardDomain
    ? 'https://www.youtube.com'
    : 'https://www.youtube-nocookie.com';
  return `${host}/embed/${encodeURIComponent(videoId)}?${params.toString()}`;
}

/**
 * Sends a YouTube IFrame Player API command without needing an external script tag.
 */
export function sendYouTubePlayerCommand(
  iframe: HTMLIFrameElement | null,
  func: string,
  args: unknown[] = []
): void {
  if (!iframe?.contentWindow) return;
  try {
    iframe.contentWindow.postMessage(
      JSON.stringify({
        event: 'command',
        func,
        args,
      }),
      '*'
    );
  } catch {
    // Ignore cross-origin frame timing errors before player init
  }
}

export async function fetchYouTubeOEmbedClient(videoId: string): Promise<YouTubeVideoItem | null> {
  try {
    const watchUrl = buildYouTubeWatchUrl(videoId);
    const resp = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
      { signal: AbortSignal.timeout(4500) }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    };
    return {
      videoId,
      title: String(data.title || `YouTube (${videoId})`),
      channel: String(data.author_name || 'YouTube'),
      durationText: 'YouTube',
      thumbnailUrl: String(data.thumbnail_url || getYouTubeThumbnailUrl(videoId)),
      url: watchUrl,
    };
  } catch {
    return null;
  }
}

const STREAM_CACHE = new Map<string, { streamUrl: string; expiresAt: number }>();

const INVIDIOUS_MIRRORS = [
  'https://inv.nadeko.net',
  'https://iv.ggtyler.dev',
  'https://invidious.nerdvpn.de',
];

const PIPED_MIRRORS = [
  'https://pipedapi.kavin.rocks',
  'https://pipedapi.adminforge.de',
  'https://api.piped.private.coffee',
];

/**
 * Extracts YouTube video results directly from official YouTube search HTML (`ytInitialData`).
 * Works reliably in the Windows .exe via native Rust `http_get_text` and via CORS relay.
 */
export function parseYouTubeSearchHtml(html: string): YouTubeVideoItem[] {
  const results: YouTubeVideoItem[] = [];
  const seen = new Set<string>();

  const markerMatch = html.match(/var\s+ytInitialData\s*=\s*(\{[\s\S]*?\});\s*<\/script>/);
  if (markerMatch && markerMatch[1]) {
    try {
      const parsed = JSON.parse(markerMatch[1]) as Record<string, unknown>;
      const visit = (node: unknown) => {
        if (!node || typeof node !== 'object' || results.length >= 18) return;
        if (Array.isArray(node)) {
          for (const child of node) visit(child);
          return;
        }
        const rec = node as Record<string, unknown>;
        if (rec.videoRenderer && typeof rec.videoRenderer === 'object') {
          const vr = rec.videoRenderer as {
            videoId?: string;
            title?: { runs?: Array<{ text?: string }>; simpleText?: string };
            ownerText?: { runs?: Array<{ text?: string }> };
            longBylineText?: { runs?: Array<{ text?: string }> };
            lengthText?: { simpleText?: string };
          };
          const vid = vr.videoId;
          if (typeof vid === 'string' && YT_ID_REGEX.test(vid) && !seen.has(vid)) {
            seen.add(vid);
            const title =
              vr.title?.runs?.map((r) => r.text || '').join('') ||
              vr.title?.simpleText ||
              `YouTube (${vid})`;
            const channel =
              vr.ownerText?.runs?.[0]?.text ||
              vr.longBylineText?.runs?.[0]?.text ||
              'YouTube';
            const durationText = vr.lengthText?.simpleText || 'VIDEO';
            results.push({
              videoId: vid,
              title: title.trim(),
              channel: channel.trim(),
              durationText,
              thumbnailUrl: getYouTubeThumbnailUrl(vid),
              url: buildYouTubeWatchUrl(vid),
            });
          }
        }
        for (const val of Object.values(rec)) {
          visit(val);
        }
      };
      visit(parsed);
    } catch {
      // Fallback to regex extraction below
    }
  }

  if (results.length === 0) {
    const regex = /"videoRenderer":\{"videoId":"([a-zA-Z0-9_-]{11})".*?"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/g;
    let match: RegExpExecArray | null = regex.exec(html);
    while (match && results.length < 16) {
      const vid = match[1];
      if (!seen.has(vid)) {
        seen.add(vid);
        let rawTitle = match[2];
        try {
          rawTitle = JSON.parse(`"${rawTitle}"`) as string;
        } catch {
          // keep raw
        }
        results.push({
          videoId: vid,
          title: rawTitle || `YouTube (${vid})`,
          channel: 'YouTube',
          durationText: 'VIDEO',
          thumbnailUrl: getYouTubeThumbnailUrl(vid),
          url: buildYouTubeWatchUrl(vid),
        });
      }
      match = regex.exec(html);
    }
  }

  return results;
}

/**
 * Resolves a progressive MP4/WebM stream URL for a YouTube video via public Invidious/Piped
 * APIs as a resilient fallback when iframe embeds hit Error 101/150/153 (e.g. desktop WebView2).
 */
export async function resolveYouTubeDirectStream(videoId: string): Promise<string | null> {
  const cleanId = extractYouTubeVideoId(videoId);
  if (!cleanId) return null;

  const cached = STREAM_CACHE.get(cleanId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.streamUrl;
  }

  for (const base of INVIDIOUS_MIRRORS) {
    try {
      const raw = await fetchInternetText(`${base}/api/v1/videos/${encodeURIComponent(cleanId)}`, 5500);
      if (!raw) continue;
      const data = JSON.parse(raw) as {
        formatStreams?: Array<{
          url?: string;
          type?: string;
          container?: string;
          qualityLabel?: string;
          resolution?: string;
        }>;
      };
      const streams = (data.formatStreams || []).filter((s) => typeof s.url === 'string' && s.url.startsWith('http'));
      const mp4 =
        streams.find((s) => (s.container === 'mp4' || s.type?.includes('mp4')) && s.qualityLabel?.includes('720')) ||
        streams.find((s) => s.container === 'mp4' || s.type?.includes('mp4')) ||
        streams[0];
      if (mp4?.url) {
        STREAM_CACHE.set(cleanId, { streamUrl: mp4.url, expiresAt: Date.now() + 10 * 60 * 1000 });
        return mp4.url;
      }
    } catch {
      // Try next mirror
    }
  }

  for (const base of PIPED_MIRRORS) {
    try {
      const raw = await fetchInternetText(`${base}/streams/${encodeURIComponent(cleanId)}`, 5500);
      if (!raw) continue;
      const data = JSON.parse(raw) as {
        videoStreams?: Array<{
          url?: string;
          mimeType?: string;
          quality?: string;
          videoOnly?: boolean;
        }>;
      };
      const progressive = (data.videoStreams || []).filter(
        (s) => !s.videoOnly && typeof s.url === 'string' && s.url.startsWith('http')
      );
      const mp4 =
        progressive.find((s) => s.mimeType?.includes('mp4') && s.quality?.includes('720')) ||
        progressive.find((s) => s.mimeType?.includes('mp4')) ||
        progressive[0];
      if (mp4?.url) {
        STREAM_CACHE.set(cleanId, { streamUrl: mp4.url, expiresAt: Date.now() + 10 * 60 * 1000 });
        return mp4.url;
      }
    } catch {
      // Try next mirror
    }
  }

  return null;
}

export async function searchYouTubeMirrors(query: string): Promise<YouTubeVideoItem[]> {
  // 1. Direct official YouTube search HTML parse (works natively in .exe via curl/PowerShell & CORS relay)
  try {
    const ytHtml = await fetchInternetText(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=id`,
      7500
    );
    if (ytHtml) {
      const directItems = parseYouTubeSearchHtml(ytHtml);
      if (directItems.length > 0) return directItems;
    }
  } catch {
    // Fall back to Invidious / Piped mirrors
  }

  // 2. Invidious mirrors
  for (const base of INVIDIOUS_MIRRORS) {
    try {
      const raw = await fetchInternetText(
        `${base}/api/v1/search?q=${encodeURIComponent(query)}&type=video`,
        5500
      );
      if (!raw) continue;
      const list = JSON.parse(raw) as Array<{
        videoId?: string;
        title?: string;
        author?: string;
        lengthSeconds?: number;
        videoThumbnails?: Array<{ url?: string }>;
      }>;
      const items: YouTubeVideoItem[] = (list || [])
        .filter((v) => typeof v.videoId === 'string' && v.videoId.length === 11)
        .slice(0, 16)
        .map((v) => {
          const vid = v.videoId as string;
          const sec = Number(v.lengthSeconds || 0);
          const mins = Math.floor(sec / 60);
          const rem = sec % 60;
          return {
            videoId: vid,
            title: String(v.title || `YouTube (${vid})`),
            channel: String(v.author || 'YouTube'),
            durationText: sec > 0 ? `${mins}:${String(rem).padStart(2, '0')}` : 'YouTube',
            thumbnailUrl: v.videoThumbnails?.[0]?.url || getYouTubeThumbnailUrl(vid),
            url: buildYouTubeWatchUrl(vid),
          };
        });
      if (items.length > 0) return items;
    } catch {
      // Try next mirror
    }
  }

  // 3. Piped mirrors
  for (const base of PIPED_MIRRORS) {
    try {
      const raw = await fetchInternetText(
        `${base}/search?q=${encodeURIComponent(query)}&filter=videos`,
        5500
      );
      if (!raw) continue;
      const json = JSON.parse(raw) as {
        items?: Array<{
          url?: string;
          title?: string;
          uploaderName?: string;
          duration?: number;
          thumbnail?: string;
        }>;
      };
      const items: YouTubeVideoItem[] = [];
      for (const it of json.items || []) {
        const vid = extractYouTubeVideoId(it.url || '');
        if (!vid) continue;
        const sec = Number(it.duration || 0);
        const mins = Math.floor(sec / 60);
        const rem = sec % 60;
        items.push({
          videoId: vid,
          title: String(it.title || `YouTube (${vid})`),
          channel: String(it.uploaderName || 'YouTube'),
          durationText: sec > 0 ? `${mins}:${String(rem).padStart(2, '0')}` : 'YouTube',
          thumbnailUrl: String(it.thumbnail || getYouTubeThumbnailUrl(vid)),
          url: buildYouTubeWatchUrl(vid),
        });
        if (items.length >= 16) break;
      }
      if (items.length > 0) return items;
    } catch {
      // Try next mirror
    }
  }

  return [];
}

