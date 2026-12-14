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

const CHANNEL_NAME = 'gendev_media_sync_v1';
const PREVIEW_MEDIA_SNAPSHOTS = new Map<string, PreviewMediaSnapshot>();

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

export function postMediaSyncMessage(msg: MediaSyncMessage): void {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.postMessage(msg);
    ch.close();
  } catch {
    // Ignore BroadcastChannel restriction in isolated contexts
  }
}

export function subscribeMediaSyncMessages(
  handler: (msg: MediaSyncMessage) => void
): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  try {
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.onmessage = (ev: MessageEvent<MediaSyncMessage>) => {
      if (ev.data && typeof ev.data.type === 'string') {
        handler(ev.data);
      }
    };
    return () => ch.close();
  } catch {
    return () => {};
  }
}
