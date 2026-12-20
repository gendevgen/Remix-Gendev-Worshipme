import { describe, expect, it } from 'vitest';
import {
  buildMediaThumbnailMap,
  resolvePlaylistThumbDescriptor,
} from '@/src/utils/playlistThumb';
import { DEFAULT_TYPOGRAPHY } from '@/src/utils/dynamicLyrics';
import type { LocalFolderMediaEntry } from '@/src/utils/localFolderMedia';
import type { MediaItem, PlaylistItem, WorshipTheme } from '@/src/types';

function makeTheme(overrides: Partial<WorshipTheme>): WorshipTheme {
  return {
    id: overrides.id || 't-1',
    name: overrides.name || 'Tema Test',
    description: '',
    backgroundType: overrides.backgroundType || 'color',
    backgroundColor: overrides.backgroundColor,
    backgroundUrl: overrides.backgroundUrl,
    motionPreset: overrides.motionPreset,
    motionConfig: overrides.motionConfig,
    customMotionPalette: overrides.customMotionPalette,
    typography: DEFAULT_TYPOGRAPHY,
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function makeItem(overrides: Partial<PlaylistItem>): PlaylistItem {
  return {
    id: overrides.id || 'it-1',
    type: overrides.type || 'song',
    title: overrides.title || 'Test Item',
    slides: overrides.slides || [
      { id: 's-1', label: 'Slide 1', text: 'Halo', lines: ['Halo'] },
    ],
    ...overrides,
  };
}

describe('playlistThumb', () => {
  it('resolves classic motion palette theme instead of generic image fallback', () => {
    const fireTheme = makeTheme({
      id: 'theme-motion-fire-rays',
      name: 'Api Pujian',
      backgroundType: 'motion',
      motionPreset: 'fire_rays',
      backgroundColor: '#260702',
    });
    const item = makeItem({
      type: 'song',
      themeId: fireTheme.id,
      backgroundType: 'motion',
      motionPreset: 'fire_rays',
    });

    const desc = resolvePlaylistThumbDescriptor(item, {
      themes: [fireTheme],
      defaultTheme: fireTheme,
    });
    expect(desc.kind).toBe('motion_palette');
    expect(desc.motionPreset).toBe('fire_rays');
    expect(desc.themeName).toBe('Api Pujian');
  });

  it('uses playlistThemeOverride theme live when edited', () => {
    const oldBg = 'https://example.com/old.jpg';
    const updatedTheme = makeTheme({
      id: 'theme-custom-1',
      name: 'Tema Paskah Baru',
      backgroundType: 'image',
      backgroundUrl: 'https://example.com/new.jpg',
    });
    const item = makeItem({
      type: 'sermon',
      playlistThemeOverride: true,
      themeId: updatedTheme.id,
      backgroundType: 'image',
      backgroundUrl: oldBg,
    });

    const desc = resolvePlaylistThumbDescriptor(item, {
      themes: [updatedTheme],
    });
    expect(desc.kind).toBe('image');
    expect(desc.imageUrl).toBe('https://example.com/new.jpg');
    expect(desc.hasCustomTheme).toBe(true);
    expect(desc.themeName).toBe('Tema Paskah Baru');
  });

  it('resolves video-backed motion theme with saved media thumbnail when present', () => {
    const motionVideoTheme = makeTheme({
      id: 'theme-vid-motion',
      name: 'Video Natal',
      backgroundType: 'motion',
      motionPreset: 'image_motion',
      motionConfig: {
        baseMediaType: 'video',
        baseMediaUrl: 'localmedia://vid-natal-1',
      },
      backgroundColor: '#120820',
    });
    const mediaMap = buildMediaThumbnailMap([
      {
        id: 'm1',
        title: 'Natal Video',
        category: 'Worship Backgrounds',
        mediaType: 'video',
        url: 'localmedia://vid-natal-1',
        filePath: 'localmedia://vid-natal-1',
        mimeType: 'video/mp4',
        fileSize: 1024,
        durationSec: 12,
        thumbnailUrl: 'data:image/jpeg;base64,abc123',
        isFavorite: false,
        folder: '',
        metadata: {},
        createdAt: '2026-01-01T00:00:00.000Z',
      } satisfies MediaItem,
    ]);
    const item = makeItem({
      type: 'song',
      playlistThemeOverride: true,
      themeId: motionVideoTheme.id,
    });

    const desc = resolvePlaylistThumbDescriptor(item, {
      themes: [motionVideoTheme],
      mediaThumbnailMap: mediaMap,
    });
    expect(desc.kind).toBe('video');
    expect(desc.videoUrl).toBe('localmedia://vid-natal-1');
    expect(desc.mediaThumbnailUrl).toBe('data:image/jpeg;base64,abc123');
    expect(desc.themeName).toBe('Video Natal');
  });

  it('resolves image-backed motion theme directly as image for instant crisp thumbnail', () => {
    const natalTheme = makeTheme({
      id: 'theme-natal-1',
      name: 'Natal 1',
      backgroundType: 'motion',
      motionPreset: 'image_motion',
      backgroundUrl: '/src/assets/images/natal_betlehem_star_1797236499471.jpg',
      motionConfig: {
        baseMediaType: 'image',
        baseMediaUrl: '/src/assets/images/natal_betlehem_star_1797236499471.jpg',
      },
    });
    const item = makeItem({
      type: 'prayer',
      themeId: natalTheme.id,
      playlistThemeOverride: true,
    });

    const desc = resolvePlaylistThumbDescriptor(item, { themes: [natalTheme] });
    expect(desc.kind).toBe('image');
    expect(desc.imageUrl).toBe('/src/assets/images/natal_betlehem_star_1797236499471.jpg');
  });

  it('resolves Motion Engine 2.0 preset without base media as motion_engine2', () => {
    const prismTheme = makeTheme({
      id: 'theme-prism',
      name: '2.0 — Prism Immersive',
      backgroundType: 'motion',
      motionPreset: 'prism_immersive',
    });
    const item = makeItem({
      type: 'song',
      themeId: prismTheme.id,
    });

    const desc = resolvePlaylistThumbDescriptor(item, {
      themes: [prismTheme],
      defaultTheme: prismTheme,
    });
    expect(desc.kind).toBe('motion_engine2');
    expect(desc.motionPreset).toBe('prism_immersive');
  });

  it('shows solid color theme as exact color descriptor', () => {
    const solid = makeTheme({
      id: 'theme-navy',
      name: 'Biru Navy',
      backgroundType: 'color',
      backgroundColor: '#0A192F',
    });
    const item = makeItem({
      type: 'roster',
      backgroundType: 'color',
      backgroundColor: '#0A192F',
      themeId: solid.id,
    });
    const desc = resolvePlaylistThumbDescriptor(item, { themes: [solid] });
    expect(desc.kind).toBe('color');
    expect(desc.backgroundColor).toBe('#0A192F');
  });

  it('preserves media video thumbnail and attaches theme swatch when companion/override theme is applied', () => {
    const theme = makeTheme({
      id: 'theme-gold',
      name: 'Emas Mulia',
      backgroundType: 'color',
      backgroundColor: '#D4AF37',
    });
    const folderEntry = {
      id: 'fe-1',
      sourceKind: 'folder',
      folderId: 'src-1',
      folderLabel: 'Media Gereja',
      extensionLabel: 'MP4',
      filePath: 'localfolder://src-1/loop.mp4',
      title: 'Loop',
      mediaType: 'video',
      url: 'localfolder://src-1/loop.mp4',
      mimeType: 'video/mp4',
      fileSize: 2048,
      durationSec: 20,
      thumbnailUrl: 'data:image/jpeg;base64,thumbframe',
      category: 'Videos',
      isFavorite: false,
      folder: 'Media Gereja',
      metadata: {},
      createdAt: '2026-01-01T00:00:00.000Z',
    } satisfies LocalFolderMediaEntry;
    const mediaMap = buildMediaThumbnailMap([], [folderEntry]);

    const item = makeItem({
      type: 'media',
      sourceId: 'fe-1',
      operatorNotes: 'video',
      backgroundType: 'video',
      backgroundUrl: 'localfolder://src-1/loop.mp4',
      companionThemeId: theme.id,
    });
    const desc = resolvePlaylistThumbDescriptor(item, {
      themes: [theme],
      mediaThumbnailMap: mediaMap,
    });
    expect(desc.kind).toBe('video');
    expect(desc.mediaThumbnailUrl).toBe('data:image/jpeg;base64,thumbframe');
    expect(desc.themeSwatch?.themeName).toBe('Emas Mulia');
    expect(desc.themeSwatch?.backgroundColor).toBe('#D4AF37');
  });

  it('shows applied theme backdrop under audio media icon', () => {
    const theme = makeTheme({
      id: 'theme-audio-bg',
      name: 'Aurora Worship',
      backgroundType: 'motion',
      motionPreset: 'aurora_flow',
    });
    const item = makeItem({
      type: 'media',
      operatorNotes: 'audio',
      backgroundUrl: 'localmedia://track.mp3',
      companionThemeId: theme.id,
    });
    const desc = resolvePlaylistThumbDescriptor(item, { themes: [theme] });
    expect(desc.kind).toBe('audio');
    expect(desc.backdropKind).toBe('motion_engine2');
    expect(desc.themeSwatch?.themeName).toBe('Aurora Worship');
  });
});
