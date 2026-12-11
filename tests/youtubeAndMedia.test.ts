import { describe, expect, it } from 'vitest';
import { buildYouTubeEmbedUrl, extractYouTubeVideoId } from '../src/utils/youtube';
import { detectMediaKind } from '../src/utils/localFolderMedia';
import { buildMediaSyncKey } from '../src/utils/mediaSyncChannel';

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

  it('keeps embed URL stable without mutable playback state and omits tauri.localhost origin', () => {
    const urlA = buildYouTubeEmbedUrl('dQw4w9WgXcQ', { autoplay: true, muted: true, loop: false });
    const urlB = buildYouTubeEmbedUrl('dQw4w9WgXcQ', { autoplay: true, muted: true, loop: false });
    expect(urlA).toBe(urlB);
    expect(urlA).not.toContain('tauri.localhost');
  });

  it('builds deterministic media sync keys for Preview and Live lockstep mirroring', () => {
    expect(buildMediaSyncKey('youtube', ' dQw4w9WgXcQ ')).toBe('youtube:dQw4w9WgXcQ');
    expect(buildMediaSyncKey('video', 'blob:http://localhost/123')).toBe('video:blob:http://localhost/123');
    expect(buildMediaSyncKey(null, null)).toBe('none:');
  });
});

describe('Local Folder Media Detection', () => {
  it('recognizes Windows & macOS video and audio extensions reliably', () => {
    expect(detectMediaKind('worship_loop.mp4', 'video/mp4')).toBe('video');
    expect(detectMediaKind('ANAK-NA-LILU-PARA.mkv', '')).toBe('video');
    expect(detectMediaKind('pujian.webm', '')).toBe('video');
    expect(detectMediaKind('ambient_pad.wav', 'audio/wav')).toBe('audio');
    expect(detectMediaKind('piano_worship.flac', '')).toBe('audio');
    expect(detectMediaKind('notes.txt', 'text/plain')).toBeNull();
  });
});
