import { describe, expect, it, vi } from 'vitest';
import { buildYouTubeEmbedUrl, extractYouTubeVideoId } from '../src/utils/youtube';
import {
  buildPersistentFolderMediaId,
  detectMediaKind,
  relinkPlaylistMediaItems,
} from '../src/utils/localFolderMedia';
import {
  buildMediaSyncKey,
  clearPreviewMediaSnapshot,
  computeDriftSyncAction,
  getLiveVideoMirrorSource,
  getMediaAudioHost,
  getPreviewMediaSnapshot,
  postMediaSyncMessage,
  registerLiveVideoMirrorSource,
  setMediaAudioHost,
  setPreviewMediaSnapshot,
  subscribeLiveVideoMirrorSource,
  subscribeMediaSyncMessages,
} from '../src/utils/mediaSyncChannel';
import {
  applyAudioSinkSafe,
  isBluetoothAudioLabel,
} from '../src/utils/audioDeviceManager';
import {
  captureVideoFrameBase64,
  findBestMatchingSongs,
  findCueSlideIndexAtTime,
  normalizeMediaTitleForSongMatch,
} from '../src/utils/mediaLyricsSync';
import type { MediaItem, PlaylistItem, Song } from '../src/types';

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

describe('Two-Tier Media Drift Sync, Mirror Registry & Bluetooth Audio Safety', () => {
  it('defers when metadata is not loaded and never interrupts an active H.264 keyframe seek', () => {
    expect(
      computeDriftSyncAction({
        currentTime: 0,
        targetTime: 21,
        baseRate: 1,
        isSeeking: false,
        readyState: 0,
        lastAutoSeekAtMs: 0,
        nowMs: 5000,
      })
    ).toEqual({ action: 'defer' });

    expect(
      computeDriftSyncAction({
        currentTime: 0,
        targetTime: 21,
        baseRate: 1,
        isSeeking: true,
        readyState: 4,
        lastAutoSeekAtMs: 0,
        nowMs: 5000,
      })
    ).toEqual({ action: 'noop', rate: 1 });
  });

  it('ignores tiny drift (<=0.28s), smoothly nudges medium drift, and throttles large hard-seeks', () => {
    expect(
      computeDriftSyncAction({
        currentTime: 20.85,
        targetTime: 21.0,
        baseRate: 1,
        isSeeking: false,
        readyState: 4,
        lastAutoSeekAtMs: 0,
        nowMs: 5000,
      })
    ).toEqual({ action: 'noop', rate: 1 });

    const nudge = computeDriftSyncAction({
      currentTime: 20.2,
      targetTime: 21.0,
      baseRate: 1,
      isSeeking: false,
      readyState: 4,
      lastAutoSeekAtMs: 0,
      nowMs: 5000,
    });
    expect(nudge.action).toBe('nudge_rate');
    if (nudge.action === 'nudge_rate') {
      expect(nudge.rate).toBeGreaterThan(1);
      expect(nudge.rate).toBeLessThanOrEqual(1.12);
    }

    // Large drift inside 1200ms cooldown avoids seek-thrash by nudging instead
    const cooldownDecision = computeDriftSyncAction({
      currentTime: 10,
      targetTime: 21,
      baseRate: 1,
      isSeeking: false,
      readyState: 4,
      lastAutoSeekAtMs: 4500,
      nowMs: 5000,
    });
    expect(cooldownDecision.action).toBe('nudge_rate');

    // Large drift after cooldown performs a clean hard-seek
    expect(
      computeDriftSyncAction({
        currentTime: 10,
        targetTime: 21,
        baseRate: 1,
        isSeeking: false,
        readyState: 4,
        lastAutoSeekAtMs: 3000,
        nowMs: 5000,
      })
    ).toEqual({ action: 'seek', targetTime: 21, rate: 1 });

    // Explicit forceSeek always seeks immediately even during cooldown/seeking
    expect(
      computeDriftSyncAction({
        currentTime: 20.9,
        targetTime: 21.0,
        baseRate: 1,
        isSeeking: true,
        readyState: 4,
        forceSeek: true,
        lastAutoSeekAtMs: 4990,
        nowMs: 5000,
      })
    ).toEqual({ action: 'seek', targetTime: 21, rate: 1 });
  });

  it('tracks single-source audio host, local sync delivery, and zero-decode mirror video sources', () => {
    const key = buildMediaSyncKey('video', '/media/karaoke-hari-ini.mp4');
    const received: string[] = [];
    const unsubMsg = subscribeMediaSyncMessages((msg) => {
      received.push(msg.type);
    });

    setMediaAudioHost(key, 'console', true);
    expect(getMediaAudioHost(key)).toBe('console');
    expect(received).toContain('audio_host');

    postMediaSyncMessage({
      type: 'sync',
      mediaKey: key,
      currentTime: 21,
      isPlaying: true,
      playbackRate: 1,
      loop: false,
      ts: Date.now(),
      audioHost: 'projector',
    });
    expect(getMediaAudioHost(key)).toBe('projector');
    unsubMsg();

    const mirrorChanges = vi.fn();
    const unsubMirror = subscribeLiveVideoMirrorSource(mirrorChanges);
    const fakeVideo = { isConnected: true } as unknown as HTMLVideoElement;
    registerLiveVideoMirrorSource(key, fakeVideo);
    expect(getLiveVideoMirrorSource(key)).toBe(fakeVideo);
    expect(mirrorChanges).toHaveBeenCalledTimes(1);

    registerLiveVideoMirrorSource(key, null);
    expect(getLiveVideoMirrorSource(key)).toBeNull();
    unsubMirror();
  });

  it('identifies Bluetooth audio device labels and safely falls back to default sink on disconnect', async () => {
    expect(isBluetoothAudioLabel('Headphones (JBL Flip 6 Stereo)')).toBe(true);
    expect(isBluetoothAudioLabel('Bluetooth Hands-Free AG Audio')).toBe(true);
    expect(isBluetoothAudioLabel('AirPods Pro Stereo')).toBe(true);
    expect(isBluetoothAudioLabel('Speakers (Realtek High Definition Audio)')).toBe(false);

    const calls: string[] = [];
    const fakeMediaEl = {
      sinkId: 'default',
      setSinkId: vi.fn(async (id: string) => {
        calls.push(id);
        if (id === 'bt-disconnected-123') {
          const err = new Error('Requested device not found');
          err.name = 'NotFoundError';
          throw err;
        }
        fakeMediaEl.sinkId = id;
      }),
    } as unknown as HTMLMediaElement & { sinkId: string };

    // Redundant binding to already-active 'default' skips setSinkId completely
    const skipRes = await applyAudioSinkSafe(fakeMediaEl, 'default');
    expect(skipRes.appliedSinkId).toBe('default');
    expect(calls).toHaveLength(0);

    // Disconnected Bluetooth sink falls back cleanly to 'default'
    const fallbackRes = await applyAudioSinkSafe(fakeMediaEl, 'bt-disconnected-123');
    expect(fallbackRes.fellBackToDefault).toBe(true);
    expect(fallbackRes.appliedSinkId).toBe('default');
    expect(calls).toEqual(['bt-disconnected-123', 'default']);
  });
});

describe('Media-Lyrics Companion & AI Sync Helpers', () => {
  it('normalizes karaoke/youtube media filenames into clean searchable titles', () => {
    expect(normalizeMediaTitleForSongMatch('01.HARI-INI-KURASA-BAHAGIA-KARAOKE-ROHANI-NADA-PRIA-E-DO_001_720p.mp4')).toBe(
      'hari ini kurasa bahagia'
    );
    expect(normalizeMediaTitleForSongMatch('12 - Bagaikan Bahtera (Live Worship HD 1080p).mkv')).toBe(
      'bagaikan bahtera'
    );
  });

  it('matches noisy karaoke media titles against the Songs library accurately', () => {
    const sampleSongs: Song[] = [
      {
        id: 'song-hari-ini',
        title: 'Hari Ini Kurasa Bahagia',
        artist: 'Traditional',
        author: '',
        year: 2024,
        language: 'Indonesia',
        category: 'Praise',
        theme: '',
        notes: '',
        rawLyrics: 'Hari ini kurasa bahagia berkumpul bersama saudara seiman',
        slides: [
          {
            id: 'sl-1',
            label: 'Bait 1',
            text: 'Hari ini kurasa bahagia\nberkumpul bersama saudara seiman',
            lines: ['Hari ini kurasa bahagia', 'berkumpul bersama saudara seiman'],
          },
        ],
        createdAt: '2026-12-15T00:00:00.000Z',
        updatedAt: '2026-12-15T00:00:00.000Z',
      },
      {
        id: 'song-bagaikan',
        title: 'Bagaikan Bahtera',
        artist: 'JPCC',
        author: '',
        year: 2024,
        language: 'Indonesia',
        category: 'Worship',
        theme: '',
        notes: '',
        rawLyrics: 'Bagaikan bahtera di tengah samudra',
        slides: [
          {
            id: 'sl-2',
            label: 'Bait 1',
            text: 'Bagaikan bahtera di tengah samudra',
            lines: ['Bagaikan bahtera di tengah samudra'],
          },
        ],
        createdAt: '2026-12-15T00:00:00.000Z',
        updatedAt: '2026-12-15T00:00:00.000Z',
      },
    ];

    const matches = findBestMatchingSongs(
      '01.HARI-INI-KURASA-BAHAGIA-KARAOKE-ROHANI-NADA-PRIA-DO=E_720p.mp4',
      sampleSongs
    );
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(matches[0].song.id).toBe('song-hari-ini');
    expect(matches[0].score).toBeGreaterThan(70);
  });

  it('resolves active lyric cue slide from timestamps and returns null safely on null video', () => {
    const cues = [
      { slideIndex: 0, startSec: 12 },
      { slideIndex: 1, startSec: 28 },
      { slideIndex: 2, startSec: 46 },
    ];
    expect(findCueSlideIndexAtTime(cues, 4)).toBeNull();
    expect(findCueSlideIndexAtTime(cues, 12.1)).toBe(0);
    expect(findCueSlideIndexAtTime(cues, 31.5)).toBe(1);
    expect(findCueSlideIndexAtTime(cues, 60)).toBe(2);
    expect(captureVideoFrameBase64(null)).toBeNull();
  });
});


