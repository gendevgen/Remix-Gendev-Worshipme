import { describe, expect, it } from 'vitest';
import type { AppSettings, LiveState, PlaylistItem, PreviewState } from '@/src/types';
import { DEFAULT_TYPOGRAPHY } from '@/src/utils/dynamicLyrics';
import { DEFAULT_BIBLE_TYPOGRAPHY } from '@/src/utils/worshipThemes';
import {
  buildPushPreviewStylePatch,
  getOverrideSecondsRemaining,
  isMeaningfulLiveChange,
  isSafeLiveGuardActive,
  LIVE_UNDO_MAX_HISTORY,
  pushLiveUndoSnapshot,
  shouldAutoEnableSafeLiveOnFirstGoLive,
} from '@/src/utils/safeLiveGuard';

function makeSongItem(id: string, title: string, rawLyrics: string): PlaylistItem {
  return {
    id,
    type: 'song',
    title,
    rawLyrics,
    backgroundType: 'motion',
    motionPreset: 'fire_rays',
    slides: [
      { id: `${id}-s1`, label: 'Bait 1', text: 'Baris satu\nBaris dua', lines: ['Baris satu', 'Baris dua'] },
      { id: `${id}-s2`, label: 'Bait 2', text: 'Baris tiga\nBaris empat', lines: ['Baris tiga', 'Baris empat'] },
      { id: `${id}-s3`, label: 'Chorus', text: 'Haleluya\nPuji Tuhan', lines: ['Haleluya', 'Puji Tuhan'] },
    ],
  };
}

function makeLiveState(overrides: Partial<LiveState> = {}): LiveState {
  return {
    item: makeSongItem('song-live-1', 'Lagu Sedang Live', 'Baris satu\nBaris dua\n\nBaris tiga\nBaris empat'),
    slideIndex: 1,
    progressiveStep: 0,
    typography: { ...DEFAULT_TYPOGRAPHY, fontFamily: 'Plus Jakarta Sans', maxFontSize: 84, manualFontSize: 84, lockFontSize: true },
    bibleTypography: { ...DEFAULT_BIBLE_TYPOGRAPHY, fontSize: 64 },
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
    mediaIsPlaying: false,
    mediaVolume: 1,
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeSettings(overrides: Partial<AppSettings> = {}): AppSettings {
  return {
    general: {
      churchName: 'Gereja Uji',
      autoSaveIntervalSec: 15,
      crashRecoveryEnabled: true,
      installationProfile: 'standard',
      lowSpecMode: false,
    },
    appearance: {
      theme: 'dark',
      accentColor: 'violet',
      language: 'id',
      compactSidebar: false,
    },
    display: {
      projectorMonitorId: 'display-2',
      stageMonitorId: 'display-3',
      projectorResolution: '1920x1080',
      fullscreenOnLaunch: true,
    },
    typography: { ...DEFAULT_TYPOGRAPHY, fontFamily: 'Montserrat', maxFontSize: 92, manualFontSize: 92, lockFontSize: true },
    bibleTypography: { ...DEFAULT_BIBLE_TYPOGRAPHY, fontSize: 78, textColor: '#FEF08A' },
    bible: {
      defaultVersionId: 'tb-id',
      showVerseNumbers: true,
      showVersionOnProjector: true,
      versesPerSlide: 1,
    },
    voice: {
      activeModelId: 'browser-offline',
      microphoneDeviceId: 'default',
      speechLanguage: 'id-ID',
      autoLoadModelOnStartup: false,
      offlineOnlyMode: true,
    },
    media: {
      fadeDurationSec: 1,
      autoFadeNearEndSec: 3,
      hardwareAcceleration: true,
      thumbnailCaching: true,
    },
    storage: {
      mediaLibraryLocation: '',
      importFolder: '',
      cacheLocation: '',
      aiOutputLocation: '',
      backupLocation: '',
    },
    network: {
      remoteServerEnabled: true,
      remotePort: 3000,
      bindLocalOnly: false,
      requirePairingCode: false,
    },
    shortcuts: {
      nextSlide: 'ArrowRight',
      prevSlide: 'ArrowLeft',
      takeLive: 'F5',
      blackScreen: 'b',
      clearScreen: 'c',
      toggleLock: 'l',
    },
    updates: {
      channel: 'stable',
      autoCheckUpdates: false,
      currentVersion: '1.0.0',
    },
    ...overrides,
  };
}

describe('Mode Aman Ibadah (safeLiveGuard)', () => {
  it('activates guard only when safeLiveMode is ON and no active emergency override exists', () => {
    const now = 1_000_000;
    expect(isSafeLiveGuardActive(false, null, now)).toBe(false);
    expect(isSafeLiveGuardActive(true, null, now)).toBe(true);
    // Active 60s override disables the guard temporarily
    expect(isSafeLiveGuardActive(true, now + 45_000, now)).toBe(false);
    expect(getOverrideSecondsRemaining(now + 45_100, now)).toBe(46);
    // Expired override automatically re-engages the guard
    expect(isSafeLiveGuardActive(true, now - 1, now)).toBe(true);
    expect(getOverrideSecondsRemaining(now - 1, now)).toBe(0);
  });

  it('records meaningful Live changes for Undo, ignores lock-only changes, clones snapshots, and caps history at 10', () => {
    const initial = makeLiveState({ slideIndex: 0 });
    expect(isMeaningfulLiveChange(initial, { isLiveLocked: true })).toBe(false);
    expect(isMeaningfulLiveChange(initial, { slideIndex: 0 })).toBe(false);
    expect(isMeaningfulLiveChange(initial, { slideIndex: 1 })).toBe(true);
    expect(isMeaningfulLiveChange(initial, { isBlackScreen: true })).toBe(true);

    let stack: LiveState[] = [];
    stack = pushLiveUndoSnapshot(stack, initial, { isLiveLocked: true });
    expect(stack).toHaveLength(0);

    // Push 14 meaningful changes and ensure cap stays at LIVE_UNDO_MAX_HISTORY (10)
    let cur = initial;
    for (let i = 1; i <= 14; i += 1) {
      const patch = { slideIndex: i };
      stack = pushLiveUndoSnapshot(stack, cur, patch, LIVE_UNDO_MAX_HISTORY);
      cur = { ...cur, ...patch };
    }
    expect(stack).toHaveLength(LIVE_UNDO_MAX_HISTORY);
    expect(stack[0].slideIndex).toBe(4);
    expect(stack[stack.length - 1].slideIndex).toBe(13);

    // Verify stored snapshot is isolated from later mutations
    const originalFont = stack[0].typography.fontFamily;
    cur.typography.fontFamily = 'Mutated Font';
    expect(stack[0].typography.fontFamily).toBe(originalFont);
  });

  it('pushes Preview typography, backdrop, and Bible typography to Live WITHOUT replacing a different Live song', () => {
    const live = makeLiveState({ slideIndex: 1 });
    const previewSong = makeSongItem('song-preview-2', 'Lagu Berikutnya di Preview', 'Lirik lagu kedua');
    previewSong.backgroundType = 'motion';
    previewSong.motionPreset = 'cathedral_arch_gold';
    previewSong.themeId = 'theme-cathedral-gold';

    const preview: PreviewState = {
      item: previewSong,
      slideIndex: 0,
      progressiveStep: 0,
      typography: {
        ...DEFAULT_TYPOGRAPHY,
        fontFamily: 'Cinzel',
        maxFontSize: 96,
        manualFontSize: 96,
        lockFontSize: true,
        displayMode: 'double_line',
      },
    };
    const settings = makeSettings();

    const patch = buildPushPreviewStylePatch(preview, live, settings);

    // Must keep the currently sung Live song identity & lyrics, NOT switch to Preview's song
    expect(patch.item?.id).toBe('song-live-1');
    expect(patch.item?.title).toBe('Lagu Sedang Live');
    // Must carry over the polished Preview visual theme/backdrop and typography
    expect(patch.item?.motionPreset).toBe('cathedral_arch_gold');
    expect(patch.item?.themeId).toBe('theme-cathedral-gold');
    expect(patch.typography?.fontFamily).toBe('Cinzel');
    expect(patch.typography?.manualFontSize).toBe(96);
    // Must sync current Bible typography from settings
    expect(patch.bibleTypography?.fontSize).toBe(78);
    expect(patch.bibleTypography?.textColor).toBe('#FEF08A');
    // Slide index stays safely clamped within Live song's slides
    expect(patch.slideIndex).toBeGreaterThanOrEqual(0);
    expect(patch.slideIndex).toBeLessThan(patch.item!.slides.length);
  });

  it('clamps slideIndex safely when Preview reflows matching song into fewer slides', () => {
    const live = makeLiveState({ slideIndex: 2 });
    const previewSame = makeSongItem('song-live-1', 'Lagu Sedang Live', 'Satu bait saja');
    const preview: PreviewState = {
      item: previewSame,
      slideIndex: 0,
      progressiveStep: 0,
      typography: { ...DEFAULT_TYPOGRAPHY, displayMode: 'paragraph' },
    };
    const patch = buildPushPreviewStylePatch(preview, live, makeSettings());
    expect(patch.item?.id).toBe('song-live-1');
    expect(patch.slideIndex).toBe(0);
  });

  it('syncs typography and bibleTypography cleanly even when Live has no active item yet', () => {
    const live = makeLiveState({ item: null, slideIndex: 0 });
    const preview: PreviewState = {
      item: null,
      slideIndex: 0,
      progressiveStep: 0,
      typography: { ...DEFAULT_TYPOGRAPHY, fontFamily: 'Oswald', maxFontSize: 88, manualFontSize: 88, lockFontSize: true },
    };
    const patch = buildPushPreviewStylePatch(preview, live, makeSettings());
    expect(patch.item).toBeUndefined();
    expect(patch.typography?.fontFamily).toBe('Oswald');
    expect(patch.bibleTypography?.fontSize).toBe(78);
  });

  it('auto-enables Mode Aman only on first Go Live and respects manual OFF afterwards', () => {
    // First Go Live when currently OFF -> auto-enables
    expect(shouldAutoEnableSafeLiveOnFirstGoLive(false, false)).toBe(true);
    // Already ON on first Go Live -> no redundant toggle needed
    expect(shouldAutoEnableSafeLiveOnFirstGoLive(false, true)).toBe(false);
    // After already auto-triggered once (or manually disabled by operator) -> stays OFF on next Go Live
    expect(shouldAutoEnableSafeLiveOnFirstGoLive(true, false)).toBe(false);
    expect(shouldAutoEnableSafeLiveOnFirstGoLive(true, true)).toBe(false);
  });
});
