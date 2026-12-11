import { describe, expect, it } from 'vitest';
import {
  getVisibleSelectionStats,
  pruneMissingSongSelections,
  toggleAllVisibleSongsSelection,
  toggleSongSelection,
} from '../src/utils/songSelection';

const ALL_SONGS = [
  { id: 'song-1' },
  { id: 'song-2' },
  { id: 'song-3' },
  { id: 'song-4' },
  { id: 'song-5' },
];

describe('Song Multi-Select & Pilih Semua Logic', () => {
  it('toggles individual songs without creating duplicates', () => {
    let selected: string[] = ['song-1', 'song-1'];
    selected = toggleSongSelection(selected, 'song-2');
    expect(selected).toEqual(['song-1', 'song-2']);

    selected = toggleSongSelection(selected, 'song-1');
    expect(selected).toEqual(['song-2']);
  });

  it('reports exact counts, allVisibleSelected, and indeterminate someVisibleSelected states', () => {
    const statsPartial = getVisibleSelectionStats(['song-1', 'song-3'], ALL_SONGS);
    expect(statsPartial.selectedCount).toBe(2);
    expect(statsPartial.selectedVisibleCount).toBe(2);
    expect(statsPartial.allVisibleSelected).toBe(false);
    expect(statsPartial.someVisibleSelected).toBe(true);

    const statsAll = getVisibleSelectionStats(
      ALL_SONGS.map((s) => s.id),
      ALL_SONGS
    );
    expect(statsAll.selectedCount).toBe(5);
    expect(statsAll.allVisibleSelected).toBe(true);
    expect(statsAll.someVisibleSelected).toBe(false);
  });

  it('preserves prior selections outside a search filter when toggling visible results', () => {
    // User already selected song-1 and song-2, then searches and sees only [song-3, song-4]
    const filteredVisible = [{ id: 'song-3' }, { id: 'song-4' }];
    const afterSelectFilteredAll = toggleAllVisibleSongsSelection(
      ['song-1', 'song-2'],
      filteredVisible
    );
    expect(afterSelectFilteredAll).toEqual(['song-1', 'song-2', 'song-3', 'song-4']);

    // Clicking again deselects only the visible filtered results, keeping song-1 & song-2 intact
    const afterDeselectFiltered = toggleAllVisibleSongsSelection(
      afterSelectFilteredAll,
      filteredVisible
    );
    expect(afterDeselectFiltered).toEqual(['song-1', 'song-2']);
  });

  it('prunes only songs that no longer exist in the full library', () => {
    const pruned = pruneMissingSongSelections(['song-1', 'deleted-song', 'song-4', 'song-1'], ALL_SONGS);
    expect(pruned).toEqual(['song-1', 'song-4']);
  });
});
