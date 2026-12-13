import { describe, expect, it } from 'vitest';
import {
  playlistItemToServiceOrderItem,
  playlistToServiceOrderItems,
  serviceOrderItemToPlaylistItem,
  serviceToPlaylistItems,
  summarizePlaylistForService,
} from '@/src/utils/servicePlaylistSync';
import type { PlaylistItem, ServiceOrderItem, Song } from '@/src/types';

const SAMPLE_SONG: Song = {
  id: 'song-1',
  title: 'Bagaikan Bahtera',
  artist: 'Worship Team',
  author: 'Anon',
  year: 2020,
  category: 'Worship',
  language: 'ID',
  theme: 'Kasih',
  notes: '',
  rawLyrics: '[Verse 1]\nKasih setiaMu yang kurasakan\nLebih tinggi dari langit biru',
  slides: [
    {
      id: 'song-1-sl-1',
      label: 'Verse 1',
      sectionType: 'verse',
      text: 'Kasih setiaMu yang kurasakan\nLebih tinggi dari langit biru',
      lines: ['Kasih setiaMu yang kurasakan', 'Lebih tinggi dari langit biru'],
    },
  ],
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};

const songToPlaylistItemStub = (song: Song): PlaylistItem => ({
  id: `song-${song.id}`,
  type: 'song',
  sourceId: song.id,
  title: song.title,
  subtitle: song.artist,
  rawLyrics: song.rawLyrics,
  backgroundUrl: '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg',
  backgroundType: 'image',
  slides: song.slides,
});

describe('servicePlaylistSync lossless Playlist <-> Jadwal Ibadah sync', () => {
  it('saves and restores every Home Playlist item type losslessly', () => {
    const originalPlaylist: PlaylistItem[] = [
      {
        id: 'pl-roster-1',
        type: 'roster',
        title: 'JADWAL PELAYANAN IBADAH MINGGU',
        subtitle: 'Jadwal Pelayanan',
        rawLyrics: 'WL: YOHANES\nMUSIK: TIM PEMUJI',
        backgroundUrl: '/assets/bg-roster.jpg',
        backgroundType: 'image',
        operatorNotes: 'Tampilkan 10 menit sebelum ibadah',
        slides: [
          {
            id: 'r-sl-1',
            label: 'Jadwal Pelayanan',
            text: 'WL: YOHANES\nMUSIK: TIM PEMUJI',
            lines: ['WL: YOHANES', 'MUSIK: TIM PEMUJI'],
          },
        ],
      },
      {
        id: 'pl-prayer-1',
        type: 'prayer',
        title: 'POKOK DOA SYAFAAT',
        subtitle: 'Doa-Doa',
        rawLyrics: '1. Doa bagi jemaat\n2. Doa bagi bangsa',
        backgroundUrl: '/assets/bg-prayer.jpg',
        backgroundType: 'image',
        slides: [
          {
            id: 'p-sl-1',
            label: 'Doa 1',
            text: '1. Doa bagi jemaat\n2. Doa bagi bangsa',
            lines: ['1. Doa bagi jemaat', '2. Doa bagi bangsa'],
          },
        ],
      },
      {
        ...songToPlaylistItemStub(SAMPLE_SONG),
        themeId: 'aurora-flow',
        motionPreset: 'aurora_flow',
        motionConfig: { speed: 1.2, intensity: 0.85, opacity: 1, brightness: 1, direction: 'normal' },
        customMotionPalette: {
          base: '#090617',
          glow1: '#7c3aed',
          glow2: '#06b6d4',
          ray: '#a78bfa',
          accent: '#f472b6',
        },
        customTypography: {
          fontFamily: 'Plus Jakarta Sans',
          maxFontSize: 72,
          fontWeight: 800,
          displayMode: 'double_line',
        },
        cues: {
          startText: 'Kasih setiaMu',
          reffText: 'Lebih tinggi',
          startSlideHint: 0,
        },
      },
      {
        id: 'pl-bible-1',
        type: 'bible',
        title: 'Yohanes 3:16',
        subtitle: 'Yohanes 3:16 (TB)',
        rawLyrics: 'Karena begitu besar kasih Allah akan dunia ini...',
        backgroundUrl: '/assets/bg-bible.jpg',
        backgroundType: 'image',
        slides: [
          {
            id: 'b-sl-1',
            label: 'Yohanes 3:16',
            sectionType: 'scripture',
            text: 'Karena begitu besar kasih Allah akan dunia ini...',
            lines: ['Karena begitu besar kasih Allah akan dunia ini...'],
            reference: 'Yohanes 3:16',
          },
        ],
      },
      {
        id: 'pl-photo-1',
        type: 'media',
        sourceId: 'media-img-1',
        title: 'Foto Selamat Datang',
        subtitle: 'Foto / Gambar',
        backgroundUrl: '/media/welcome.jpg',
        backgroundType: 'image',
        operatorNotes: 'image',
        slides: [
          {
            id: 'ph-sl-1',
            label: 'Foto Selamat Datang',
            text: '',
            lines: [],
            backgroundUrl: '/media/welcome.jpg',
            backgroundType: 'image',
            isVisualSlide: true,
            imageFit: 'contain',
          },
        ],
      },
      {
        id: 'pl-video-1',
        type: 'media',
        sourceId: 'media-vid-1',
        title: 'Video Bumper Ibadah',
        subtitle: 'Video',
        backgroundUrl: '/media/bumper.mp4',
        backgroundType: 'video',
        operatorNotes: 'video',
        slides: [
          {
            id: 'vid-sl-1',
            label: 'Video Bumper Ibadah',
            text: '',
            lines: [],
            backgroundUrl: '/media/bumper.mp4',
            backgroundType: 'video',
          },
        ],
      },
      {
        id: 'pl-yt-1',
        type: 'media',
        sourceId: 'dQw4w9WgXcQ',
        title: 'YouTube Kesaksian',
        subtitle: 'YouTube',
        backgroundUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        backgroundType: 'video',
        operatorNotes: 'youtube',
        slides: [
          {
            id: 'yt-sl-1',
            label: 'YouTube Kesaksian',
            text: '',
            lines: [],
            backgroundUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
            backgroundType: 'video',
          },
        ],
      },
      {
        id: 'pl-audio-1',
        type: 'media',
        sourceId: 'media-aud-1',
        title: 'Instrumental Doa',
        subtitle: 'Audio',
        backgroundUrl: '/media/doa.mp3',
        backgroundType: 'color',
        operatorNotes: 'audio',
        slides: [
          {
            id: 'aud-sl-1',
            label: 'Instrumental Doa',
            text: '',
            lines: [],
          },
        ],
      },
      {
        id: 'pl-pdf-1',
        type: 'announcement',
        title: 'Warta Jemaat PDF',
        subtitle: 'PDF Import',
        backgroundType: 'image',
        slides: [
          {
            id: 'pdf-sl-1',
            label: 'Slide 1',
            text: '',
            lines: [],
            backgroundUrl: 'data:image/png;base64,iVBORw0KGgo=',
            backgroundType: 'image',
            isVisualSlide: true,
            imageFit: 'contain',
          },
        ],
      },
    ];

    const summary = summarizePlaylistForService(originalPlaylist);
    expect(summary).toEqual({
      total: 9,
      songs: 1,
      bible: 1,
      roster: 1,
      prayer: 1,
      photosAndSlides: 2,
      videos: 1,
      youtube: 1,
      audio: 1,
      other: 0,
    });

    const serviceItems = playlistToServiceOrderItems(originalPlaylist);
    expect(serviceItems).toHaveLength(9);
    expect(serviceItems[2].songId).toBe('song-1');
    expect(serviceItems[4].orderType).toBe('media');
    expect(serviceItems[6].backgroundUrl).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');

    const restored = serviceToPlaylistItems(serviceItems, {
      serviceTitle: 'Ibadah Minggu',
      songs: [SAMPLE_SONG],
      songToPlaylistItem: songToPlaylistItemStub,
      displayMode: 'double_line',
    });

    expect(restored).toHaveLength(9);
    expect(restored[0].type).toBe('roster');
    expect(restored[0].operatorNotes).toBe('Tampilkan 10 menit sebelum ibadah');
    expect(restored[1].type).toBe('prayer');
    expect(restored[2].motionPreset).toBe('aurora_flow');
    expect(restored[2].customTypography?.fontFamily).toBe('Plus Jakarta Sans');
    expect(restored[2].cues?.startText).toBe('Kasih setiaMu');
    expect(restored[3].type).toBe('bible');
    expect(restored[3].slides[0].reference).toBe('Yohanes 3:16');
    expect(restored[4].type).toBe('media');
    expect(restored[4].slides[0].isVisualSlide).toBe(true);
    expect(restored[4].backgroundType).toBe('image');
    expect(restored[5].operatorNotes).toBe('video');
    expect(restored[5].backgroundType).toBe('video');
    expect(restored[6].operatorNotes).toBe('youtube');
    expect(restored[6].sourceId).toBe('dQw4w9WgXcQ');
    expect(restored[7].operatorNotes).toBe('audio');
    expect(restored[8].slides[0].isVisualSlide).toBe(true);
    expect(restored[8].slides[0].backgroundUrl).toBe('data:image/png;base64,iVBORw0KGgo=');
  });

  it('propagates title, notes, and contentText edits made in WorshipPlannerPage while preserving custom background', () => {
    const originalPlaylistItem: PlaylistItem = {
      id: 'pl-roster-edit',
      type: 'roster',
      title: 'Jadwal Awal',
      rawLyrics: 'WL: A',
      backgroundUrl: '/custom-bg.jpg',
      backgroundType: 'image',
      motionPreset: 'heavenly_atmosphere',
      slides: [{ id: 's1', label: 'Jadwal Awal', text: 'WL: A', lines: ['WL: A'] }],
    };

    const savedOrderItem = playlistItemToServiceOrderItem(originalPlaylistItem, 0, 'srv-item-1');
    const editedOrderItem: ServiceOrderItem = {
      ...savedOrderItem,
      title: 'Jadwal Baru Minggu',
      contentText: 'WL: B\nMUSIK: C',
      notes: 'Tampilkan jam 08.45',
    };

    const [restored] = serviceToPlaylistItems([editedOrderItem], {
      serviceTitle: 'Ibadah Minggu',
      songs: [],
      songToPlaylistItem: songToPlaylistItemStub,
      displayMode: 'double_line',
    });

    expect(restored.title).toBe('Jadwal Baru Minggu');
    expect(restored.operatorNotes).toBe('Tampilkan jam 08.45');
    expect(restored.rawLyrics).toBe('WL: B\nMUSIK: C');
    expect(restored.slides[0].lines).toEqual(['WL: B', 'MUSIK: C']);
    expect(restored.backgroundUrl).toBe('/custom-bg.jpg');
    expect(restored.motionPreset).toBe('heavenly_atmosphere');
  });

  it('restores legacy ServiceOrderItem records without playlistItem snapshot (including YouTube and image media)', () => {
    const legacyItems: ServiceOrderItem[] = [
      {
        id: 'leg-song',
        orderType: 'worship',
        title: 'Bagaikan Bahtera',
        durationMin: 6,
        songId: 'song-1',
      },
      {
        id: 'leg-yt',
        orderType: 'media',
        title: 'Video YouTube Lama',
        durationMin: 4,
        backgroundUrl: 'https://youtu.be/dQw4w9WgXcQ',
        notes: 'youtube',
      },
      {
        id: 'leg-img',
        orderType: 'media',
        title: 'Poster Acara',
        durationMin: 3,
        backgroundUrl: '/uploads/poster.png',
        notes: 'image',
      },
    ];

    const restored = serviceToPlaylistItems(legacyItems, {
      serviceTitle: 'Ibadah Legacy',
      songs: [SAMPLE_SONG],
      songToPlaylistItem: songToPlaylistItemStub,
      displayMode: 'double_line',
    });

    expect(restored[0].type).toBe('song');
    expect(restored[0].title).toBe('Bagaikan Bahtera');
    expect(restored[1].type).toBe('media');
    expect(restored[1].operatorNotes).toBe('youtube');
    expect(restored[1].sourceId).toBe('dQw4w9WgXcQ');
    expect(restored[2].type).toBe('media');
    expect(restored[2].backgroundType).toBe('image');
    expect(restored[2].slides[0].isVisualSlide).toBe(true);
  });
});
