import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SCHEDULE_TYPOGRAPHY,
  computeIndependentScheduleFontSizes,
} from '../src/utils/scheduleSlides';
import {
  sortWorshipThemesForGallery,
  BUILT_IN_WORSHIP_THEMES,
} from '../src/utils/worshipThemes';
import { pushLiveUndoSnapshot } from '../src/utils/safeLiveGuard';
import type { LiveState, WorshipTheme } from '../src/types';

describe('Independent Schedule Font Sizing', () => {
  it('enlarging Judul never shrinks Sub Judul or Isi / Baris Petugas', () => {
    const base = {
      designWidth: 1920,
      designHeight: 1080,
      safePadPct: 6,
      bottomPadPct: 6,
      textScale: 1,
      titleText: 'IBADAH MINGGU',
      subtitleText: 'Yohanes 3:16',
      bodyLongestChars: 24,
      isRoster: true,
      rowOrLineCount: 8,
    };

    const smallTitle = computeIndependentScheduleFontSizes({
      ...base,
      typography: { ...DEFAULT_SCHEDULE_TYPOGRAPHY, titleFontSize: 60, subtitleFontSize: 36, manualFontSize: 84, maxFontSize: 84 },
    });
    const hugeTitle = computeIndependentScheduleFontSizes({
      ...base,
      typography: { ...DEFAULT_SCHEDULE_TYPOGRAPHY, titleFontSize: 200, subtitleFontSize: 36, manualFontSize: 84, maxFontSize: 84 },
    });

    expect(hugeTitle.titlePx).toBeGreaterThan(smallTitle.titlePx);
    expect(hugeTitle.subtitlePx).toBe(smallTitle.subtitlePx);
    expect(hugeTitle.bodyPx).toBe(smallTitle.bodyPx);
  });

  it('enlarging Isi never shifts Auto Judul or Auto Sub Judul', () => {
    const base = {
      designWidth: 1920,
      designHeight: 1080,
      safePadPct: 6,
      bottomPadPct: 6,
      textScale: 1,
      titleText: 'POIN KHOTBAH',
      subtitleText: 'Renungan Pagi',
      bodyLongestChars: 18,
      isRoster: false,
      rowOrLineCount: 4,
    };

    const smallBody = computeIndependentScheduleFontSizes({
      ...base,
      typography: { ...DEFAULT_SCHEDULE_TYPOGRAPHY, titleFontSize: null, subtitleFontSize: null, manualFontSize: 56, maxFontSize: 56 },
    });
    const largeBody = computeIndependentScheduleFontSizes({
      ...base,
      typography: { ...DEFAULT_SCHEDULE_TYPOGRAPHY, titleFontSize: null, subtitleFontSize: null, manualFontSize: 160, maxFontSize: 160 },
    });

    expect(largeBody.bodyPx).toBeGreaterThan(smallBody.bodyPx);
    expect(largeBody.titlePx).toBe(smallBody.titlePx);
    expect(largeBody.subtitlePx).toBe(smallBody.subtitlePx);
  });
});

describe('Theme Gallery Sorting', () => {
  it('places default theme first, newest custom themes right after, and built-ins after that', () => {
    const builtInA = BUILT_IN_WORSHIP_THEMES[0];
    const builtInB = BUILT_IN_WORSHIP_THEMES[1];
    const builtInC = BUILT_IN_WORSHIP_THEMES[2];

    const oldCustom: WorshipTheme = {
      ...builtInA,
      id: 'custom-old',
      name: 'Tema Lama',
      isBuiltIn: false,
      createdAt: '2026-01-10T00:00:00.000Z',
      updatedAt: '2026-01-10T00:00:00.000Z',
    };
    const newCustom: WorshipTheme = {
      ...builtInA,
      id: 'custom-new',
      name: 'Tema Baru',
      isBuiltIn: false,
      createdAt: '2026-12-19T12:00:00.000Z',
      updatedAt: '2026-12-19T12:00:00.000Z',
    };

    const sorted = sortWorshipThemesForGallery(
      [builtInA, builtInB, oldCustom, builtInC, newCustom],
      builtInC.id
    );

    expect(sorted.map((t) => t.id)).toEqual([
      builtInC.id,
      'custom-new',
      'custom-old',
      builtInA.id,
      builtInB.id,
    ]);
  });
});

describe('Lightweight Slide-Step Undo Snapshot', () => {
  it('creates shallow undo snapshots on slideIndex-only steps without mutating slides reference', () => {
    const slides = [{ id: 's1', label: 'Bait 1', text: 'Halo', lines: ['Halo'] }];
    const baseState: LiveState = {
      item: {
        id: 'song-1',
        type: 'song',
        title: 'Lagu Uji',
        slides,
      },
      slideIndex: 0,
      progressiveStep: 0,
      typography: DEFAULT_SCHEDULE_TYPOGRAPHY,
      isBlackScreen: false,
      isClearScreen: false,
      isLogoScreen: false,
      isLiveLocked: false,
      isEmergencyScreen: false,
      emergencyMessage: '',
      alertMessage: '',
      alertVisible: false,
      activeMediaUrl: null,
      activeMediaType: null,
      activeMediaTitle: null,
      youtubeVideoId: null,
      mediaIsPlaying: false,
      mediaVolume: 0.9,
      updatedAt: '2026-12-19T00:00:00.000Z',
    };

    const stack = pushLiveUndoSnapshot([], baseState, { slideIndex: 1, isBlackScreen: false });
    expect(stack).toHaveLength(1);
    expect(stack[0].slideIndex).toBe(0);
    // Shallow copy keeps slides array reference intact (zero deep-clone cost)
    expect(stack[0].item?.slides).toBe(slides);
  });
});
