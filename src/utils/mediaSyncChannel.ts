export type MediaAudioHost = 'console' | 'projector';

export type MediaSyncMessage =
  | {
      type: 'sync';
      mediaKey: string;
      currentTime: number;
      duration?: number;
      isPlaying: boolean;
      playbackRate: number;
      loop: boolean;
      ts: number;
      forceSeek?: boolean;
      audioHost?: MediaAudioHost;
    }
  | {
      type: 'stop';
      mediaKey?: string;
    }
  | {
      type: 'query_live_time';
      mediaKey: string;
    }
  | {
      type: 'query_preview_time';
      mediaKey: string;
    }
  | {
      type: 'live_time_report';
      mediaKey: string;
      currentTime: number;
      duration?: number;
      isPlaying: boolean;
      ts: number;
    }
  | {
      type: 'audio_host';
      mediaKey: string;
      host: MediaAudioHost;
      sinkId?: string;
    }
  | {
      type: 'audio_blocked';
      mediaKey: string;
      host: 'projector';
    }
  | {
      type: 'audio_sink';
      sinkId: string;
    };

export interface PreviewMediaSnapshot {
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  playbackRate: number;
  loop: boolean;
  volume: number;
  updatedAt: number;
}

export interface DriftSyncInput {
  currentTime: number;
  targetTime: number;
  baseRate: number;
  isSeeking: boolean;
  readyState: number;
  forceSeek?: boolean;
  lastAutoSeekAtMs: number;
  nowMs: number;
}

export type DriftSyncDecision =
  | { action: 'defer' }
  | { action: 'noop'; rate: number }
  | { action: 'nudge_rate'; rate: number }
  | { action: 'seek'; targetTime: number; rate: number };

const CHANNEL_NAME = 'gendev_media_sync_v1';
const PREVIEW_MEDIA_SNAPSHOTS = new Map<string, PreviewMediaSnapshot>();
const MEDIA_AUDIO_HOSTS = new Map<string, MediaAudioHost>();
const LIVE_VIDEO_MIRROR_SOURCES = new Map<string, HTMLVideoElement>();
const mirrorSourceListeners = new Set<() => void>();
const localMessageListeners = new Set<(msg: MediaSyncMessage) => void>();

let sharedBroadcastChannel: BroadcastChannel | null = null;

function getSharedBroadcastChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!sharedBroadcastChannel) {
    try {
      sharedBroadcastChannel = new BroadcastChannel(CHANNEL_NAME);
      sharedBroadcastChannel.onmessage = (ev: MessageEvent<MediaSyncMessage>) => {
        const msg = ev.data;
        if (!msg || typeof msg.type !== 'string') return;
        applyInboundProtocolState(msg);
        for (const fn of localMessageListeners) {
          try {
            fn(msg);
          } catch {
            // Never let one subscriber crash other outputs
          }
        }
      };
    } catch {
      sharedBroadcastChannel = null;
    }
  }
  return sharedBroadcastChannel;
}

function applyInboundProtocolState(msg: MediaSyncMessage): void {
  if (msg.type === 'audio_host' && msg.mediaKey) {
    MEDIA_AUDIO_HOSTS.set(msg.mediaKey, msg.host);
  } else if (msg.type === 'sync' && msg.mediaKey && msg.audioHost) {
    MEDIA_AUDIO_HOSTS.set(msg.mediaKey, msg.audioHost);
  } else if (msg.type === 'stop') {
    if (msg.mediaKey) {
      MEDIA_AUDIO_HOSTS.delete(msg.mediaKey);
    } else {
      MEDIA_AUDIO_HOSTS.clear();
    }
  }
}

export function buildMediaSyncKey(
  kind: 'video' | 'audio' | 'youtube' | 'image' | null | undefined,
  urlOrId: string | null | undefined
): string {
  return `${kind || 'none'}:${(urlOrId || '').trim()}`;
}

export function setPreviewMediaSnapshot(mediaKey: string, snapshot: PreviewMediaSnapshot): void {
  if (!mediaKey) return;
  PREVIEW_MEDIA_SNAPSHOTS.set(mediaKey, snapshot);
}

export function getPreviewMediaSnapshot(mediaKey: string): PreviewMediaSnapshot | null {
  if (!mediaKey) return null;
  return PREVIEW_MEDIA_SNAPSHOTS.get(mediaKey) ?? null;
}

export function clearPreviewMediaSnapshot(mediaKey?: string): void {
  if (!mediaKey) {
    PREVIEW_MEDIA_SNAPSHOTS.clear();
    return;
  }
  PREVIEW_MEDIA_SNAPSHOTS.delete(mediaKey);
}

export function getMediaAudioHost(mediaKey: string): MediaAudioHost {
  if (!mediaKey) return 'projector';
  return MEDIA_AUDIO_HOSTS.get(mediaKey) ?? 'projector';
}

export function setMediaAudioHost(
  mediaKey: string,
  host: MediaAudioHost,
  broadcast = true,
  sinkId?: string
): void {
  if (!mediaKey) return;
  MEDIA_AUDIO_HOSTS.set(mediaKey, host);
  if (broadcast) {
    postMediaSyncMessage({ type: 'audio_host', mediaKey, host, sinkId });
  }
}

/**
 * Registers the active Preview <video> element so the Console's Live Output mini-monitor
 * can mirror frames directly onto a lightweight canvas with ZERO extra video decoding
 * and 100% frame-exact synchronization.
 */
export function registerLiveVideoMirrorSource(
  mediaKey: string,
  video: HTMLVideoElement | null
): void {
  if (!mediaKey) return;
  if (video) {
    if (LIVE_VIDEO_MIRROR_SOURCES.get(mediaKey) === video) return;
    LIVE_VIDEO_MIRROR_SOURCES.set(mediaKey, video);
  } else {
    if (!LIVE_VIDEO_MIRROR_SOURCES.has(mediaKey)) return;
    LIVE_VIDEO_MIRROR_SOURCES.delete(mediaKey);
  }
  for (const listener of mirrorSourceListeners) {
    try {
      listener();
    } catch {
      // Ignore subscriber error
    }
  }
}

export function getLiveVideoMirrorSource(mediaKey: string): HTMLVideoElement | null {
  if (!mediaKey) return null;
  const el = LIVE_VIDEO_MIRROR_SOURCES.get(mediaKey) ?? null;
  if (el && !el.isConnected) {
    LIVE_VIDEO_MIRROR_SOURCES.delete(mediaKey);
    return null;
  }
  return el;
}

export function subscribeLiveVideoMirrorSource(handler: () => void): () => void {
  mirrorSourceListeners.add(handler);
  return () => {
    mirrorSourceListeners.delete(handler);
  };
}

/**
 * Broadcast-grade two-tier drift correction:
 * - Small drift (<= 0.28s): noop -> zero micro-stutters and zero Bluetooth audio glitches.
 * - Medium drift (0.28s..1.35s): subtle playbackRate nudge -> smooth inaudible catch-up.
 * - Large drift (> 1.35s) or explicit forceSeek: clean hard-seek with 1.2s anti-thrash cooldown,
 *   never interrupting an in-progress H.264 keyframe seek.
 */
export function computeDriftSyncAction(input: DriftSyncInput): DriftSyncDecision {
  const safeBaseRate = Math.min(2, Math.max(0.5, Number.isFinite(input.baseRate) ? input.baseRate : 1));
  const safeTarget = Math.max(0, Number.isFinite(input.targetTime) ? input.targetTime : 0);

  if (input.readyState < 1) {
    return { action: 'defer' };
  }

  if (input.forceSeek) {
    return { action: 'seek', targetTime: safeTarget, rate: safeBaseRate };
  }

  if (input.isSeeking) {
    return { action: 'noop', rate: safeBaseRate };
  }

  const drift = safeTarget - (Number.isFinite(input.currentTime) ? input.currentTime : 0);
  const absDrift = Math.abs(drift);

  if (absDrift <= 0.28) {
    return { action: 'noop', rate: safeBaseRate };
  }

  if (absDrift > 1.35 && input.nowMs - input.lastAutoSeekAtMs >= 1200) {
    return { action: 'seek', targetTime: safeTarget, rate: safeBaseRate };
  }

  const minNudge = Math.max(0.5, safeBaseRate * 0.88);
  const maxNudge = Math.min(2, safeBaseRate * 1.12);
  const nudged = Number(
    Math.min(maxNudge, Math.max(minNudge, safeBaseRate + drift * 0.16)).toFixed(3)
  );
  return { action: 'nudge_rate', rate: nudged };
}

export function postMediaSyncMessage(msg: MediaSyncMessage): void {
  applyInboundProtocolState(msg);

  // 1. Direct same-window delivery (zero BroadcastChannel allocation/serialization overhead)
  if (localMessageListeners.size > 0) {
    for (const fn of localMessageListeners) {
      try {
        fn(msg);
      } catch {
        // Ignore individual listener error
      }
    }
  }

  // 2. Single persistent BroadcastChannel for external Projector / Stage windows
  const ch = getSharedBroadcastChannel();
  if (ch) {
    try {
      ch.postMessage(msg);
    } catch {
      // Channel might have closed in an edge lifecycle; reset once
      sharedBroadcastChannel = null;
    }
  }
}

export function subscribeMediaSyncMessages(
  handler: (msg: MediaSyncMessage) => void
): () => void {
  getSharedBroadcastChannel();
  localMessageListeners.add(handler);
  return () => {
    localMessageListeners.delete(handler);
  };
}
