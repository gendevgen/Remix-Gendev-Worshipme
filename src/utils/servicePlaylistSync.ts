import type {
  LyricsDisplayMode,
  PlaylistItem,
  ServiceItemType,
  ServiceOrderItem,
  Song,
  TypographyConfig,
} from '@/src/types';
import {
  buildCustomScheduleSlides,
  getDefaultBackgroundForScheduleKind,
} from '@/src/utils/scheduleSlides';
import { generateSlidesFromLyrics } from '@/src/utils/dynamicLyrics';
import { buildYouTubeWatchUrl, extractYouTubeVideoId } from '@/src/utils/youtube';

export function clonePlaylistItem(item: PlaylistItem): PlaylistItem {
  return {
    ...item,
    motionConfig: item.motionConfig ? { ...item.motionConfig } : undefined,
    customMotionPalette: item.customMotionPalette
      ? { ...item.customMotionPalette }
      : undefined,
    customTypography: item.customTypography ? { ...item.customTypography } : undefined,
    cues: item.cues ? { ...item.cues } : item.cues,
    slides: Array.isArray(item.slides)
      ? item.slides.map((sl) => ({
          ...sl,
          lines: Array.isArray(sl.lines) ? [...sl.lines] : [],
          motionConfig: sl.motionConfig ? { ...sl.motionConfig } : undefined,
          customMotionPalette: sl.customMotionPalette
            ? { ...sl.customMotionPalette }
            : undefined,
        }))
      : [],
  };
}

export function mapPlaylistTypeToServiceOrderType(type: PlaylistItem['type']): ServiceItemType {
  switch (type) {
    case 'song':
      return 'worship';
    case 'bible':
      return 'bible';
    case 'roster':
      return 'roster';
    case 'prayer':
      return 'prayer';
    case 'sermon':
      return 'sermon';
    case 'countdown':
      return 'countdown';
    case 'media':
      return 'media';
    case 'announcement':
    default:
      return 'announcement';
  }
}

export function summarizePlaylistForService(playlist: PlaylistItem[]): {
  total: number;
  songs: number;
  bible: number;
  roster: number;
  prayer: number;
  photosAndSlides: number;
  videos: number;
  youtube: number;
  audio: number;
  other: number;
} {
  let songs = 0;
  let bible = 0;
  let roster = 0;
  let prayer = 0;
  let photosAndSlides = 0;
  let videos = 0;
  let youtube = 0;
  let audio = 0;
  let other = 0;

  for (const pl of playlist) {
    if (pl.type === 'song') {
      songs += 1;
      continue;
    }
    if (pl.type === 'bible') {
      bible += 1;
      continue;
    }
    if (pl.type === 'roster') {
      roster += 1;
      continue;
    }
    if (pl.type === 'prayer') {
      prayer += 1;
      continue;
    }
    if (pl.type === 'media') {
      const url = pl.backgroundUrl || pl.slides?.[0]?.backgroundUrl || '';
      const ytId = extractYouTubeVideoId(url || pl.sourceId || '');
      if (ytId || pl.operatorNotes === 'youtube') {
        youtube += 1;
      } else if (
        pl.operatorNotes === 'audio' ||
        /\.(mp3|wav|flac|aac|m4a|ogg|opus|wma)$/i.test(url)
      ) {
        audio += 1;
      } else if (
        pl.backgroundType === 'video' ||
        pl.slides?.[0]?.backgroundType === 'video' ||
        pl.operatorNotes === 'video'
      ) {
        videos += 1;
      } else {
        photosAndSlides += 1;
      }
      continue;
    }
    if (pl.slides?.some((s) => s.isVisualSlide)) {
      photosAndSlides += 1;
      continue;
    }
    other += 1;
  }

  return {
    total: playlist.length,
    songs,
    bible,
    roster,
    prayer,
    photosAndSlides,
    videos,
    youtube,
    audio,
    other,
  };
}

export function playlistItemToServiceOrderItem(
  pl: PlaylistItem,
  idx: number,
  existingId?: string
): ServiceOrderItem {
  const snapshot = clonePlaylistItem(pl);
  const bgUrl = pl.backgroundUrl || pl.slides?.[0]?.backgroundUrl;
  const textFallback =
    pl.rawLyrics ||
    pl.slides
      ?.map((s) => s.text)
      .filter(Boolean)
      .join('\n\n') ||
    (pl.type === 'media' ? pl.subtitle || pl.title : '');

  return {
    id: existingId || `srv-saved-${idx + 1}-${Date.now().toString(36)}`,
    orderType: mapPlaylistTypeToServiceOrderType(pl.type),
    title: pl.title,
    durationMin: 5,
    songId: pl.type === 'song' ? pl.sourceId : undefined,
    bibleRef: pl.type === 'bible' ? pl.subtitle : undefined,
    mediaId: pl.type === 'media' ? pl.sourceId : undefined,
    contentText: textFallback || undefined,
    notes: pl.operatorNotes,
    backgroundUrl: bgUrl,
    playlistItem: snapshot,
  };
}

export function playlistToServiceOrderItems(playlist: PlaylistItem[]): ServiceOrderItem[] {
  return playlist.map((pl, idx) => playlistItemToServiceOrderItem(pl, idx));
}

export interface RestoreServicePlaylistOptions {
  serviceTitle?: string;
  songs: Song[];
  songToPlaylistItem: (song: Song) => PlaylistItem;
  displayMode: LyricsDisplayMode;
  longTextPolicy?: TypographyConfig['longTextPolicy'];
}

export function serviceOrderItemToPlaylistItem(
  it: ServiceOrderItem,
  idx: number,
  options: RestoreServicePlaylistOptions
): PlaylistItem {
  const uniqueSuffix = `${Date.now().toString(36)}-${idx}`;

  if (it.playlistItem && typeof it.playlistItem === 'object') {
    const restored = clonePlaylistItem(it.playlistItem);
    const restoredId = `srv-${it.id}-${uniqueSuffix}`;
    const hasTitleChanged = Boolean(it.title?.trim() && it.title.trim() !== restored.title);
    const nextTitle = hasTitleChanged ? it.title.trim() : restored.title;
    const nextNotes = it.notes !== undefined ? it.notes : restored.operatorNotes;
    const nextBgUrl = it.backgroundUrl || restored.backgroundUrl;

    // If an unstructured/text schedule item was edited inside WorshipPlannerPage, reflect contentText edits cleanly
    const isCustomTextKind =
      restored.type === 'roster' ||
      restored.type === 'prayer' ||
      restored.type === 'announcement' ||
      restored.type === 'sermon' ||
      restored.type === 'countdown';
    const hasVisualSlides = restored.slides.some((s) => Boolean(s.isVisualSlide));
    const originalTextSnapshot =
      restored.rawLyrics ||
      restored.slides
        .map((s) => s.text)
        .filter(Boolean)
        .join('\n\n');

    let nextSlides = restored.slides;
    let nextRawLyrics = restored.rawLyrics;

    if (
      isCustomTextKind &&
      !hasVisualSlides &&
      typeof it.contentText === 'string' &&
      it.contentText.trim().length > 0 &&
      it.contentText.trim() !== originalTextSnapshot.trim()
    ) {
      nextRawLyrics = it.contentText.trim();
      nextSlides = buildCustomScheduleSlides(
        restored.type as 'roster' | 'prayer' | 'announcement' | 'sermon' | 'countdown',
        nextTitle,
        nextRawLyrics,
        restoredId,
        {
          subtitle:
            restored.slides?.find((s) => s.slideSubtitle?.trim())?.slideSubtitle ||
            restored.subtitle,
        }
      ).map((sl) => ({
        ...sl,
        backgroundUrl: nextBgUrl,
        backgroundType: restored.backgroundType,
        motionPreset: restored.motionPreset,
        motionConfig: restored.motionConfig,
        customMotionPalette: restored.customMotionPalette,
        backgroundColor: restored.backgroundColor,
      }));
    } else if (restored.slides.length === 0 && restored.type === 'media') {
      nextSlides = [
        {
          id: `${restoredId}-sl-0`,
          label: nextTitle,
          text: '',
          lines: [],
          backgroundUrl: nextBgUrl,
          backgroundType: restored.backgroundType,
        },
      ];
    } else {
      nextSlides = restored.slides.map((sl, slIdx) => ({
        ...sl,
        id: sl.id || `${restoredId}-sl-${slIdx}`,
      }));
    }

    return {
      ...restored,
      id: restoredId,
      title: nextTitle,
      rawLyrics: nextRawLyrics,
      operatorNotes: nextNotes,
      backgroundUrl: nextBgUrl,
      slides: nextSlides,
    };
  }

  // Legacy / manually authored ServiceOrderItem fallback
  if (it.songId) {
    const matchedSong = options.songs.find((s) => s.id === it.songId);
    if (matchedSong) {
      const built = options.songToPlaylistItem(matchedSong);
      return {
        ...built,
        id: `srv-song-${it.id}-${uniqueSuffix}`,
        subtitle: it.orderType || built.subtitle,
        operatorNotes: it.notes || built.operatorNotes,
      };
    }
  }

  const content = it.contentText || it.title;
  if (it.bibleRef || it.orderType === 'bible') {
    return {
      id: `srv-item-${it.id}-${uniqueSuffix}`,
      type: 'bible',
      title: it.title,
      subtitle: it.bibleRef || options.serviceTitle || 'Alkitab',
      rawLyrics: content,
      backgroundUrl:
        it.backgroundUrl || '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg',
      backgroundType: 'image',
      operatorNotes: it.notes,
      slides: generateSlidesFromLyrics(
        content,
        options.displayMode,
        options.longTextPolicy
      ),
    };
  }

  if (it.orderType === 'media') {
    const mediaUrl = it.backgroundUrl || '';
    const ytId = extractYouTubeVideoId(mediaUrl || it.mediaId || '');
    if (ytId) {
      const watchUrl = mediaUrl || buildYouTubeWatchUrl(ytId);
      return {
        id: `srv-media-${it.id}-${uniqueSuffix}`,
        type: 'media',
        sourceId: ytId,
        title: it.title,
        subtitle: 'YouTube',
        backgroundUrl: watchUrl,
        backgroundType: 'video',
        operatorNotes: 'youtube',
        slides: [
          {
            id: `srv-sl-${it.id}-${uniqueSuffix}`,
            label: it.title,
            text: '',
            lines: [],
            backgroundUrl: watchUrl,
            backgroundType: 'video',
          },
        ],
      };
    }
    const isAudio =
      it.notes === 'audio' || /\.(mp3|wav|flac|aac|m4a|ogg|opus|wma)$/i.test(mediaUrl);
    const isVideo =
      !isAudio &&
      (it.notes === 'video' || /\.(mp4|webm|mov|mkv|avi|m4v)$/i.test(mediaUrl));
    return {
      id: `srv-media-${it.id}-${uniqueSuffix}`,
      type: 'media',
      sourceId: it.mediaId,
      title: it.title,
      subtitle: isAudio ? 'Audio' : isVideo ? 'Video' : 'Foto / Gambar',
      backgroundUrl: mediaUrl || undefined,
      backgroundType: isAudio ? 'color' : isVideo ? 'video' : 'image',
      operatorNotes: it.notes || (isAudio ? 'audio' : isVideo ? 'video' : 'image'),
      slides: [
        {
          id: `srv-sl-${it.id}-${uniqueSuffix}`,
          label: it.title,
          text: '',
          lines: [],
          backgroundUrl: isAudio ? undefined : mediaUrl || undefined,
          backgroundType: isAudio ? undefined : isVideo ? 'video' : 'image',
          isVisualSlide: !isAudio && !isVideo && Boolean(mediaUrl),
          imageFit: !isAudio && !isVideo ? 'contain' : undefined,
        },
      ],
    };
  }

  const customKind =
    it.orderType === 'roster'
      ? 'roster'
      : it.orderType === 'prayer'
      ? 'prayer'
      : it.orderType === 'countdown'
      ? 'countdown'
      : it.orderType === 'sermon'
      ? 'sermon'
      : 'announcement';

  const id = `srv-item-${it.id}-${uniqueSuffix}`;
  return {
    id,
    type: customKind,
    title: it.title,
    subtitle: options.serviceTitle,
    rawLyrics: content,
    backgroundUrl: it.backgroundUrl || getDefaultBackgroundForScheduleKind(customKind),
    backgroundType: 'image',
    operatorNotes: it.notes,
    slides: buildCustomScheduleSlides(customKind, it.title, content, id),
  };
}

export function serviceToPlaylistItems(
  items: ServiceOrderItem[],
  options: RestoreServicePlaylistOptions
): PlaylistItem[] {
  return items.map((it, idx) => serviceOrderItemToPlaylistItem(it, idx, options));
}
