import { describe, expect, it } from 'vitest';
import type { PlaylistItem, SlideContent } from '@/src/types';
import {
  PLAYLIST_CATEGORY_OPTIONS,
  applyCompanionLyricPatchToItem,
  filterPlaylistItemsByCategory,
  getPlaylistCategoryCounts,
  isPlayableMediaPlaylistItem,
  resolvePlaylistItemEditorKind,
} from '@/src/utils/playlistCategoryHelpers';
import { BUILT_IN_WORSHIP_THEMES } from '@/src/utils/worshipThemes';
import { DEFAULT_TYPOGRAPHY } from '@/src/utils/dynamicLyrics';
import { DEFAULT_SCHEDULE_TYPOGRAPHY } from '@/src/utils/scheduleSlides';

const makeItem = (
  id: string,
  type: PlaylistItem['type'],
  extra: Partial<PlaylistItem> = {}
): PlaylistItem => ({
  id,
  type,
  title: `${type}-${id}`,
  slides: [{ id: `${id}-s1`, label: 'Slide 1', text: 'Sample', lines: ['Sample'] }],
  backgroundType: 'color',
  backgroundColor: '#0F172A',
  ...extra,
});

describe('Playlist Category Separation, Filtering & Companion Lyrics', () => {
  it('exposes complete playlist category options and accurate category counts', () => {
    const items: PlaylistItem[] = [
      makeItem('1', 'song'),
      makeItem('2', 'song'),
      makeItem('3', 'sermon'),
      makeItem('4', 'announcement'),
      makeItem('5', 'roster'),
      makeItem('6', 'prayer'),
      makeItem('7', 'bible'),
      makeItem('8', 'countdown'),
      makeItem('9', 'media', { operatorNotes: 'video', backgroundType: 'video', backgroundUrl: '/media/bg.mp4' }),
    ];

    const optionIds = PLAYLIST_CATEGORY_OPTIONS.map((o) => o.id);
    expect(optionIds).toEqual([
      'all',
      'song',
      'sermon',
      'announcement',
      'roster',
      'prayer',
      'bible',
      'countdown',
      'media',
    ]);

    const counts = getPlaylistCategoryCounts(items);
    expect(counts.all).toBe(9);
    expect(counts.song).toBe(2);
    expect(counts.sermon).toBe(1);
    expect(counts.announcement).toBe(1);
    expect(counts.roster).toBe(1);
    expect(counts.prayer).toBe(1);
    expect(counts.bible).toBe(1);
    expect(counts.countdown).toBe(1);
    expect(counts.media).toBe(1);

    expect(filterPlaylistItemsByCategory(items, 'all')).toHaveLength(9);
    expect(filterPlaylistItemsByCategory(items, 'song').map((i) => i.id)).toEqual(['1', '2']);
    expect(filterPlaylistItemsByCategory(items, 'sermon').map((i) => i.id)).toEqual(['3']);
    expect(filterPlaylistItemsByCategory(items, 'media').map((i) => i.id)).toEqual(['9']);
  });

  it('routes every playlist item type strictly to its dedicated editor', () => {
    expect(resolvePlaylistItemEditorKind(makeItem('s', 'song'))).toBe('song_editor');
    expect(resolvePlaylistItemEditorKind(makeItem('m', 'media'))).toBe('media_editor');
    expect(resolvePlaylistItemEditorKind(makeItem('b', 'bible'))).toBe('bible_panel');
    expect(resolvePlaylistItemEditorKind(makeItem('r', 'roster'))).toBe('schedule_editor');
    expect(resolvePlaylistItemEditorKind(makeItem('p', 'prayer'))).toBe('schedule_editor');
    expect(resolvePlaylistItemEditorKind(makeItem('a', 'announcement'))).toBe('schedule_editor');
    expect(resolvePlaylistItemEditorKind(makeItem('se', 'sermon'))).toBe('schedule_editor');
    expect(resolvePlaylistItemEditorKind(makeItem('c', 'countdown'))).toBe('schedule_editor');
  });

  it('detects playable video/audio/YouTube media playlist items accurately', () => {
    expect(
      isPlayableMediaPlaylistItem(
        makeItem('v1', 'media', {
          backgroundType: 'video',
          backgroundUrl: '/uploads/worship-loop.mp4',
          operatorNotes: 'video',
        })
      )
    ).toBe(true);

    expect(
      isPlayableMediaPlaylistItem(
        makeItem('yt1', 'media', {
          backgroundType: 'image',
          backgroundUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          operatorNotes: 'youtube',
        })
      )
    ).toBe(true);

    expect(
      isPlayableMediaPlaylistItem(
        makeItem('aud1', 'media', {
          operatorNotes: 'audio',
          backgroundUrl: '/uploads/instrumental.mp3',
        })
      )
    ).toBe(true);

    expect(
      isPlayableMediaPlaylistItem(
        makeItem('img1', 'media', {
          backgroundType: 'image',
          backgroundUrl: '/uploads/poster.png',
          operatorNotes: 'image',
        })
      )
    ).toBe(false);

    expect(isPlayableMediaPlaylistItem(makeItem('song1', 'song'))).toBe(false);
    expect(isPlayableMediaPlaylistItem(null)).toBe(false);
  });

  it('attaches and detaches optional companion lyrics on video items cleanly', () => {
    const videoItem = makeItem('vid-1', 'media', {
      title: 'Intro Ibadah Video',
      backgroundType: 'video',
      backgroundUrl: '/uploads/intro.mp4',
      operatorNotes: 'video',
    });

    const dbAttached = applyCompanionLyricPatchToItem(videoItem, {
      companionSongId: 'song-42',
      companionSongTitle: 'Besar Setia-Mu',
      companionThemeId: 'theme-gold',
    });
    expect(dbAttached.companionSongId).toBe('song-42');
    expect(dbAttached.companionSongTitle).toBe('Besar Setia-Mu');
    expect(dbAttached.companionThemeId).toBe('theme-gold');
    expect(dbAttached.backgroundUrl).toBe('/uploads/intro.mp4');

    const customSlides: SlideContent[] = [
      { id: 'c1', label: 'Bait 1', text: 'Ku bersyukur\nSlamanya', lines: ['Ku bersyukur', 'Slamanya'] },
    ];
    const customAttached = applyCompanionLyricPatchToItem(videoItem, {
      companionSongId: '__custom_media_lyrics__',
      companionSongTitle: 'Lirik Khusus Intro',
      companionRawLyrics: 'Ku bersyukur\nSlamanya',
      companionSlides: customSlides,
      companionThemeId: 'theme-blue',
    });
    expect(customAttached.companionSongId).toBe('__custom_media_lyrics__');
    expect(customAttached.companionRawLyrics).toBe('Ku bersyukur\nSlamanya');
    expect(customAttached.companionSlides).toHaveLength(1);

    const detached = applyCompanionLyricPatchToItem(customAttached, {
      companionSongId: null,
    });
    expect(detached.companionSongId).toBeNull();
    expect(detached.companionSongTitle).toBeUndefined();
    expect(detached.companionRawLyrics).toBeUndefined();
    expect(detached.companionSlides).toBeUndefined();
    expect(detached.companionThemeId).toBeUndefined();
    expect(detached.backgroundUrl).toBe('/uploads/intro.mp4');
  });

  it('enforces zero glow effects across default typographies and all worship theme presets', () => {
    expect(DEFAULT_TYPOGRAPHY.textGlow).toBe(false);
    expect(DEFAULT_TYPOGRAPHY.textGlowIntensity).toBe(0);
    expect(DEFAULT_SCHEDULE_TYPOGRAPHY.textGlow).toBe(false);
    expect(DEFAULT_SCHEDULE_TYPOGRAPHY.textGlowIntensity).toBe(0);

    for (const theme of BUILT_IN_WORSHIP_THEMES) {
      expect(theme.typography.textGlow).toBeFalsy();
      expect(theme.typography.textGlowIntensity ?? 0).toBe(0);
    }
  });
});
