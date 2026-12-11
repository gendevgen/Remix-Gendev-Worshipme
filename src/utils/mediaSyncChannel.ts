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

const CHANNEL_NAME = 'gendev_media_sync_v1';

export function buildMediaSyncKey(
  kind: 'video' | 'audio' | 'youtube' | 'image' | null | undefined,
  urlOrId: string | null | undefined
): string {
  return `${kind || 'none'}:${(urlOrId || '').trim()}`;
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
