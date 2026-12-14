import { describe, expect, it } from 'vitest';
import { buildYouTubeEmbedUrl, extractYouTubeVideoId } from '../src/utils/youtube';
import {
  buildPersistentFolderMediaId,
  detectMediaKind,
  relinkPlaylistMediaItems,
} from '../src/utils/localFolderMedia';
import {
  buildMediaSyncKey,
  clearPreviewMediaSnapshot,
  getPreviewMediaSnapshot,
  setPreviewMediaSnapshot,
} from '../src/utils/mediaSyncChannel';
import type { MediaItem, PlaylistItem } from '../src/types';

describe('YouTube Video-Only Helpers', () => {
  it('extracts video IDs from watch, youtu.be, shorts, live, embed, and raw IDs', () => {
    expect(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=12')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://youtube.com/shorts/abcDEF12345')).toBe('abcDEF12345');
    expect(extractYouTubeVideoId('https://www.youtube.com/live/xyz_987-654?feature=share')).toBe('xyz_987-654');
    expect(extractYouTubeVideoId('https://www.youtube.com/embed/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('cari lagu kasih pasti lemah lembut karaoke')).toBeNull();
  });

  it('builds a pure chromeless YouTube embed URL with zero UI chrome for Live Output', () => {
    const url = buildYouTubeEmbedUrl('dQw4w9WgXcQ', { autoplay: true, muted: false, loop: true });
    expect(url).toContain('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(url).toContain('controls=0');
    expect(url).toContain('rel=0');
    expect(url).toContain('modestbranding=1');
    expect(url).toContain('iv_load_policy=3');
    expect(url).toContain('fs=0');
    expect(url).toContain('enablejsapi=1');
    expect(url).toContain('loop=1');
  });

  it('disables autoplay when autoplay: false is requested for Preview embeds', () => {
    const previewUrl = buildYouTubeEmbedUrl('dQw4w9WgXcQ', { autoplay: false, muted: true, loop: false });
    expect(previewUrl).toContain('autoplay=0');
  });

  it('keeps embed URL stable without mutable playback state and omits tauri.localhost origin', () => {
    const urlA = buildYouTubeEmbedUrl('dQw4w9WgXcQ', { autoplay: true, muted: true, loop: false });
    const urlB = buildYouTubeEmbedUrl('dQw4w9WgXcQ', { autoplay: true, muted: true, loop: false });
    expect(urlA).toBe(urlB);
    expect(urlA).not.toContain('tauri.localhost');
  });

  it('builds deterministic media sync keys and stores/clears Preview playback snapshots', () => {
    const key = buildMediaSyncKey('video', 'idb://folder-natal-1');
    expect(buildMediaSyncKey('youtube', ' dQw4w9WgXcQ ')).toBe('youtube:dQw4w9WgXcQ');
    expect(buildMediaSyncKey('video', 'blob:http://localhost/123')).toBe('video:blob:http://localhost/123');
    expect(buildMediaSyncKey(null, null)).toBe('none:');

    setPreviewMediaSnapshot(key, {
      currentTime: 42.5,
      duration: 319,
      isPlaying: true,
      playbackRate: 1.25,
      loop: true,
      volume: 0.85,
      updatedAt: 1000,
    });
    expect(getPreviewMediaSnapshot(key)?.currentTime).toBe(42.5);
    expect(getPreviewMediaSnapshot(key)?.playbackRate).toBe(1.25);
    clearPreviewMediaSnapshot(key);
    expect(getPreviewMediaSnapshot(key)).toBeNull();
  });
});

describe('Local Folder Media Detection & Persistent Relinking', () => {
  it('recognizes Windows & macOS video, audio, and image extensions reliably', () => {
    expect(detectMediaKind('worship_loop.mp4', 'video/mp4')).toBe('video');
    expect(detectMediaKind('ANAK-NA-LILU-PARA.mkv', '')).toBe('video');
    expect(detectMediaKind('pujian.webm', '')).toBe('video');
    expect(detectMediaKind('ambient_pad.wav', 'audio/wav')).toBe('audio');
    expect(detectMediaKind('piano_worship.flac', '')).toBe('audio');
    expect(detectMediaKind('Banner_Natal_2026.png', 'image/png')).toBe('image');
    expect(detectMediaKind('latar-ibadah.jpg', '')).toBe('image');
    expect(detectMediaKind('notes.txt', 'text/plain')).toBeNull();
  });

  it('builds deterministic persistent IDs across app restarts for the same folder file', () => {
    const fileA = { name: 'TOR-TOR-SIGULEMPONG-tortorbatak_001_1080p.mp4', size: 95001234, lastModified: 1700000000000 } as File;
    const fileB = { name: 'TOR-TOR-SIGULEMPONG-tortorbatak_001_1080p.mp4', size: 95001234, lastModified: 1700000000000 } as File;
    const idA = buildPersistentFolderMediaId('Natal 2026', fileA);
    const idB = buildPersistentFolderMediaId('Natal 2026', fileB);
    expect(idA).toBe(idB);
    expect(idA.startsWith('folder-')).toBe(true);
  });

  it('heals legacy saved playlist items containing dead blob: URLs using persisted idb:// media', () => {
    const persistedMedia: MediaItem[] = [
      {
        id: 'folder-natal-abc123',
        title: 'TOR-TOR-SIGULEMPONG-tortorbatak_001_1080p',
        category: 'Videos',
        mediaType: 'video',
        url: 'idb://folder-natal-abc123',
        thumbnailUrl: 'data:image/jpeg;base64,abc',
        filePath: 'idb://folder-natal-abc123',
        mimeType: 'video/mp4',
        fileSize: 95001234,
        durationSec: 185,
        folder: 'Natal 2026',
        isFavorite: false,
        metadata: {},
        createdAt: '2026-12-14T00:00:00.000Z',
      },
    ];

    const savedItems: PlaylistItem[] = [
      {
        id: 'pl-1',
        type: 'media',
        sourceId: 'old-temp-id',
        title: 'TOR-TOR-SIGULEMPONG-tortorbatak_001_1080p',
        backgroundType: 'video',
        backgroundUrl: 'blob:http://tauri.localhost/dead-uuid-1234',
        slides: [
          {
            id: 'sl-1',
            label: 'Video',
            text: '',
            lines: [''],
            backgroundType: 'video',
            backgroundUrl: 'blob:http://tauri.localhost/dead-uuid-1234',
          },
        ],
      },
      {
        id: 'pl-2',
        type: 'song',
        title: 'Malam Kudus',
        slides: [{ id: 'sl-2', label: 'Bait 1', text: 'Malam kudus, sunyi senyap', lines: ['Malam kudus, sunyi senyap'] }],
      },
    ];

    const { items, relinkedCount } = relinkPlaylistMediaItems(savedItems, persistedMedia);
    expect(relinkedCount).toBe(1);
    expect(items[0].backgroundUrl).toBe('idb://folder-natal-abc123');
    expect(items[0].slides[0].backgroundUrl).toBe('idb://folder-natal-abc123');
    expect(items[0].sourceId).toBe('folder-natal-abc123');
    expect(items[1].title).toBe('Malam Kudus');
  });
});
