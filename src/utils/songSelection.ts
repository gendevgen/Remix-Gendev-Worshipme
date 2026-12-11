export function toggleSongSelection(selectedIds: string[], songId: string): string[] {
  const unique = Array.from(new Set(selectedIds));
  if (!songId) return unique;
  if (unique.includes(songId)) {
    return unique.filter((id) => id !== songId);
  }
  return [...unique, songId];
}

export function toggleAllVisibleSongsSelection(
  selectedIds: string[],
  visibleSongs: Array<{ id: string }>
): string[] {
  const uniqueSelected = Array.from(new Set(selectedIds));
  const visibleIds = Array.from(new Set(visibleSongs.map((s) => s.id).filter(Boolean)));
  if (visibleIds.length === 0) return uniqueSelected;

  const selectedSet = new Set(uniqueSelected);
  const allVisibleSelected = visibleIds.every((id) => selectedSet.has(id));

  if (allVisibleSelected) {
    const visibleSet = new Set(visibleIds);
    return uniqueSelected.filter((id) => !visibleSet.has(id));
  }

  for (const id of visibleIds) {
    selectedSet.add(id);
  }
  return Array.from(selectedSet);
}

export function pruneMissingSongSelections(
  selectedIds: string[],
  allLibrarySongs: Array<{ id: string }>
): string[] {
  const validSet = new Set(allLibrarySongs.map((s) => s.id).filter(Boolean));
  return Array.from(new Set(selectedIds)).filter((id) => validSet.has(id));
}

export function getVisibleSelectionStats(
  selectedIds: string[],
  visibleSongs: Array<{ id: string }>
) {
  const uniqueSelected = Array.from(new Set(selectedIds));
  const uniqueVisibleIds = Array.from(new Set(visibleSongs.map((s) => s.id).filter(Boolean)));
  const selectedSet = new Set(uniqueSelected);

  let selectedVisibleCount = 0;
  for (const id of uniqueVisibleIds) {
    if (selectedSet.has(id)) selectedVisibleCount += 1;
  }

  const visibleCount = uniqueVisibleIds.length;
  const allVisibleSelected = visibleCount > 0 && selectedVisibleCount === visibleCount;
  const someVisibleSelected = selectedVisibleCount > 0 && selectedVisibleCount < visibleCount;

  return {
    uniqueSelectedIds: uniqueSelected,
    selectedCount: uniqueSelected.length,
    visibleCount,
    selectedVisibleCount,
    allVisibleSelected,
    someVisibleSelected,
  };
}
