import { describe, expect, it } from 'vitest';
import {
  DAILY_BANNER_VERSES,
  DAILY_BANNER_STORAGE_KEY,
  formatDailyBannerRemaining,
  getOrRotateDailyBannerVerse,
} from '../src/utils/dailyBannerVerse';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

describe('Fresh Random Banner Verse Per App Open', () => {
  it('picks a brand-new verse on every app open and never repeats consecutively', () => {
    const storage = createMemoryStorage();
    let prevIdx = -1;

    for (let i = 0; i < DAILY_BANNER_VERSES.length; i++) {
      const state = getOrRotateDailyBannerVerse(1_700_000_000_000 + i * 1000, storage);
      expect(state.index).not.toBe(prevIdx);
      expect(state.verse).toEqual(DAILY_BANNER_VERSES[state.index]);
      prevIdx = state.index;
    }
  });

  it('cycles through the entire verse pool without repeating before resetting', () => {
    const storage = createMemoryStorage();
    const seen = new Set<number>();

    for (let i = 0; i < DAILY_BANNER_VERSES.length; i++) {
      const state = getOrRotateDailyBannerVerse(Date.now() + i, storage, () => 0.37);
      expect(seen.has(state.index)).toBe(false);
      seen.add(state.index);
    }

    expect(seen.size).toBe(DAILY_BANNER_VERSES.length);

    // Next cycle must still avoid repeating the immediately previous verse
    const prevRecord = JSON.parse(storage.getItem(DAILY_BANNER_STORAGE_KEY)!);
    const nextCycle = getOrRotateDailyBannerVerse(Date.now(), storage, () => 0.12);
    expect(nextCycle.index).not.toBe(prevRecord.index);
  });

  it('recovers gracefully if localStorage contains corrupted data', () => {
    const storage = createMemoryStorage();
    storage.setItem(DAILY_BANNER_STORAGE_KEY, '{corrupt-json');

    const state = getOrRotateDailyBannerVerse(Date.now(), storage, () => 0.5);
    expect(state.index).toBeGreaterThanOrEqual(0);
    expect(state.index).toBeLessThan(DAILY_BANNER_VERSES.length);
  });

  it('formats remaining countdown cleanly in Indonesian hours/minutes', () => {
    expect(formatDailyBannerRemaining(23 * 3600_000 + 45 * 60_000)).toBe('23j 45m');
    expect(formatDailyBannerRemaining(15 * 60_000)).toBe('15m');
  });
});
