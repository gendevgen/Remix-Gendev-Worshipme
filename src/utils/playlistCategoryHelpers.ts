import type { PlaylistItem, SlideContent } from '@/src/types';
import { isIndependentScheduleType } from '@/src/utils/scheduleSlides';
import { extractYouTubeVideoId } from '@/src/utils/youtube';

export type PlaylistCategoryFilter = 'all' | PlaylistItem['type'];

export type PlaylistEditorKind =
  | 'song_editor'
  | 'media_editor'
  | 'bible_panel'
  | 'schedule_editor';

export const PLAYLIST_CATEGORY_OPTIONS: Array<{
  id: PlaylistCategoryFilter;
  label: string;
  shortLabel: string;
}> = [
  { id: 'all', label: 'Semua Item', shortLabel: 'Semua' },
  { id: 'song', label: 'Lagu', shortLabel: 'Lagu' },
  { id: 'sermon', label: 'Khotbah & Poin', shortLabel: 'Khotbah' },
  { id: 'announcement', label: 'Pengumuman', shortLabel: 'Pengumuman' },
  { id: 'roster', label: 'Jadwal Pelayanan', shortLabel: 'Jadwal' },
  { id: 'prayer', label: 'Doa-Doa', shortLabel: 'Doa-Doa' },
  { id: 'bible', label: 'Alkitab', shortLabel: 'Alkitab' },
  { id: 'countdown', label: 'Countdown', shortLabel: 'Countdown' },
  { id: 'media', label: 'Media & Video', shortLabel: 'Media' },
];

export function filterPlaylistItemsByCategory(
  items: PlaylistItem[],
  category: PlaylistCategoryFilter
): PlaylistItem[] {
  if (category === 'all') return items;
  return items.filter((item) => item.type === category);
}

export function getPlaylistCategoryCounts(
  items: PlaylistItem[]
): Record<PlaylistCategoryFilter, number> {
  const counts: Record<PlaylistCategoryFilter, number> = {
    all: items.length,
    song: 0,
    bible: 0,
    media: 0,
    announcement: 0,
    sermon: 0,
    countdown: 0,
    prayer: 0,
    roster: 0,
  };
  for (const it of items) {
    if (it.type in counts) {
      counts[it.type] += 1;
    }
  }
  return counts;
}

export function resolvePlaylistItemEditorKind(item: PlaylistItem): PlaylistEditorKind {
  if (item.type === 'song') return 'song_editor';
  if (item.type === 'media') return 'media_editor';
  if (item.type === 'bible') return 'bible_panel';
  if (isIndependentScheduleType(item.type)) return 'schedule_editor';
  return 'schedule_editor';
}

export function isPlayableMediaPlaylistItem(item: PlaylistItem | null | undefined): boolean {
  if (!item || item.type !== 'media') return false;
  const url = item.backgroundUrl || item.slides?.[0]?.backgroundUrl || '';
  if (extractYouTubeVideoId(url || item.sourceId || '')) return true;
  if (item.operatorNotes === 'youtube' || item.operatorNotes === 'video' || item.operatorNotes === 'audio') {
    return true;
  }
  if (item.backgroundType === 'video' || item.slides?.[0]?.backgroundType === 'video') {
    return true;
  }
  return /\.(mp4|webm|mov|mkv|avi|m4v|mp3|wav|flac|aac|m4a|ogg|opus|wma)$/i.test(url);
}

export interface CompanionLyricPatch {
  companionSongId: string | null;
  companionSongTitle?: string;
  companionRawLyrics?: string;
  companionSlides?: SlideContent[];
  companionThemeId?: string;
}

export function applyCompanionLyricPatchToItem(
  item: PlaylistItem,
  patch: CompanionLyricPatch
): PlaylistItem {
  return {
    ...item,
    companionSongId: patch.companionSongId,
    companionSongTitle: patch.companionSongId ? patch.companionSongTitle : undefined,
    companionRawLyrics: patch.companionSongId ? patch.companionRawLyrics : undefined,
    companionSlides: patch.companionSongId ? patch.companionSlides : undefined,
    companionThemeId: patch.companionSongId ? patch.companionThemeId : undefined,
  };
}
