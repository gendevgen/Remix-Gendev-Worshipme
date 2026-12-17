import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SCHEDULE_TYPOGRAPHY,
  buildCustomScheduleSlides,
  isIndependentScheduleType,
  loadDefaultScheduleTypography,
  resetDefaultScheduleTypography,
  saveDefaultScheduleTypography,
} from '@/src/utils/scheduleSlides';
import { normalizeStableTypography } from '@/src/stores/useWorshipStore';
import { DEFAULT_TYPOGRAPHY } from '@/src/utils/dynamicLyrics';
import { buildPushPreviewStylePatch } from '@/src/utils/safeLiveGuard';
import type { AppSettings, LiveState, PlaylistItem, PreviewState } from '@/src/types';
import { DEFAULT_SETTINGS } from '@/server/db';

describe('buildCustomScheduleSlides & schedule sizing', () => {
  it('separates slideTitle, slideSubtitle, and body points without duplicating title', () => {
    const slides = buildCustomScheduleSlides(
      'sermon',
      'POIN KHOTBAH',
      'POIN KHOTBAH\n1. Kasih Tuhan Kekal\n2. Tetap Setia',
      'test-sermon',
      { subtitle: 'Yohanes 3:16' }
    );

    expect(slides).toHaveLength(1);
    expect(slides[0].slideTitle).toBe('POIN KHOTBAH');
    expect(slides[0].slideSubtitle).toBe('Yohanes 3:16');
    expect(slides[0].lines).toEqual(['1. Kasih Tuhan Kekal', '2. Tetap Setia']);
  });

  it('produces clean Hero Title + Subtitle slide when body is empty or equals title', () => {
    const slides = buildCustomScheduleSlides(
      'sermon',
      'POIN KHOTBAH',
      'POIN KHOTBAH',
      'test-hero',
      { subtitle: 'Tema Ibadah Raya' }
    );

    expect(slides).toHaveLength(1);
    expect(slides[0].slideTitle).toBe('POIN KHOTBAH');
    expect(slides[0].slideSubtitle).toBe('Tema Ibadah Raya');
    expect(slides[0].lines).toEqual([]);
  });

  it('preserves fixed manual font sizes and custom title/subtitle typography through normalizeStableTypography', () => {
    const normalized = normalizeStableTypography({
      ...DEFAULT_TYPOGRAPHY,
      textScalingMode: 'fixed',
      autoFitMode: 'fixed',
      autoFitFullScreen: false,
      lockFontSize: true,
      manualFontSize: 132,
      maxFontSize: 132,
      titleFontSize: 148,
      subtitleFontSize: 64,
      titleColor: '#FDE047',
      subtitleColor: '#BAE6FD',
      titleUppercase: false,
      showTitleDivider: false,
    });

    expect(normalized.textScalingMode).toBe('fixed');
    expect(normalized.autoFitFullScreen).toBe(false);
    expect(normalized.manualFontSize).toBe(132);
    expect(normalized.titleFontSize).toBe(148);
    expect(normalized.subtitleFontSize).toBe(64);
    expect(normalized.titleColor).toBe('#FDE047');
    expect(normalized.subtitleColor).toBe('#BAE6FD');
    expect(normalized.titleUppercase).toBe(false);
    expect(normalized.showTitleDivider).toBe(false);
  });

  it('isolates Schedule item types and defaults from Song DEFAULT_TYPOGRAPHY and strips glow', () => {
    expect(isIndependentScheduleType('roster')).toBe(true);
    expect(isIndependentScheduleType('prayer')).toBe(true);
    expect(isIndependentScheduleType('announcement')).toBe(true);
    expect(isIndependentScheduleType('sermon')).toBe(true);
    expect(isIndependentScheduleType('countdown')).toBe(true);
    expect(isIndependentScheduleType('song')).toBe(false);
    expect(isIndependentScheduleType('bible')).toBe(false);

    expect(DEFAULT_SCHEDULE_TYPOGRAPHY.textGlow).toBe(false);
    expect(DEFAULT_SCHEDULE_TYPOGRAPHY.textGlowIntensity).toBe(0);

    const storageMap = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window: unknown }).window = {
      localStorage: {
        getItem: (k: string) => storageMap.get(k) ?? null,
        setItem: (k: string, v: string) => storageMap.set(k, v),
        removeItem: (k: string) => storageMap.delete(k),
      },
    };

    try {
      const saved = saveDefaultScheduleTypography({
        fontFamily: 'Cinzel',
        maxFontSize: 120,
        manualFontSize: 120,
        titleColor: '#38BDF8',
        textGlow: true,
        textGlowIntensity: 0.9,
      });

      expect(saved.fontFamily).toBe('Cinzel');
      expect(saved.maxFontSize).toBe(120);
      expect(saved.textGlow).toBe(false);
      expect(saved.textGlowIntensity).toBe(0);
      // Song default typography must remain untouched
      expect(DEFAULT_TYPOGRAPHY.fontFamily).toBe('Plus Jakarta Sans');
      expect(DEFAULT_TYPOGRAPHY.maxFontSize).toBe(104);

      const loaded = loadDefaultScheduleTypography();
      expect(loaded.fontFamily).toBe('Cinzel');
      expect(loaded.titleColor).toBe('#38BDF8');
      expect(loaded.textGlow).toBe(false);

      const reset = resetDefaultScheduleTypography();
      expect(reset.fontFamily).toBe(DEFAULT_SCHEDULE_TYPOGRAPHY.fontFamily);
      expect(loadDefaultScheduleTypography().maxFontSize).toBe(DEFAULT_SCHEDULE_TYPOGRAPHY.maxFontSize);
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window: unknown }).window = prevWindow;
      }
    }
  });

  it('blocks buildPushPreviewStylePatch from leaking styles between Schedule items and Live Songs', () => {
    const songItem: PlaylistItem = {
      id: 'pl-song',
      type: 'song',
      title: 'Lagu Pujian',
      rawLyrics: 'Ku memuji-Mu\nSelamanya',
      slides: [{ id: 's1', label: 'Slide 1', text: 'Ku memuji-Mu', lines: ['Ku memuji-Mu'] }],
      backgroundType: 'motion',
      motionPreset: 'fire_rays',
    };
    const scheduleItem: PlaylistItem = {
      id: 'pl-sermon',
      type: 'sermon',
      title: 'Poin Khotbah',
      slides: [{ id: 'sc1', label: 'Slide 1', slideTitle: 'Poin Khotbah', text: 'Poin 1', lines: ['Poin 1'] }],
      backgroundType: 'color',
      backgroundColor: '#1E293B',
    };

    const settings: AppSettings = {
      ...DEFAULT_SETTINGS,
      typography: { ...DEFAULT_TYPOGRAPHY, fontFamily: 'Montserrat', maxFontSize: 100 },
    };

    const scheduleTyp = {
      ...DEFAULT_SCHEDULE_TYPOGRAPHY,
      fontFamily: 'Cinzel',
      maxFontSize: 140,
      manualFontSize: 140,
    };

    const previewSchedule: PreviewState = {
      item: { ...scheduleItem, customTypography: scheduleTyp },
      slideIndex: 0,
      progressiveStep: 0,
      typography: scheduleTyp,
    };
    const liveSong: LiveState = {
      item: songItem,
      slideIndex: 0,
      progressiveStep: 0,
      typography: settings.typography,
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
      mediaIsPlaying: false,
      mediaVolume: 1,
      updatedAt: new Date().toISOString(),
    };

    // Preview is Schedule, Live is Song: Live Song must keep Song Default Theme & Song backdrop!
    const crossToSong = buildPushPreviewStylePatch(previewSchedule, liveSong, settings);
    expect(crossToSong.typography?.fontFamily).toBe('Montserrat');
    expect(crossToSong.typography?.maxFontSize).toBe(100);
    expect(crossToSong.item?.backgroundType).toBe('motion');
    expect(crossToSong.item?.customTypography).toBeUndefined();

    // Preview is Song, Live is Schedule: Live Schedule must keep its own Schedule typography & backdrop!
    const previewSong: PreviewState = {
      item: songItem,
      slideIndex: 0,
      progressiveStep: 0,
      typography: { ...settings.typography, fontFamily: 'Archivo Black' },
    };
    const liveSchedule: LiveState = {
      ...liveSong,
      item: { ...scheduleItem, customTypography: scheduleTyp },
      typography: scheduleTyp,
    };
    const crossToSchedule = buildPushPreviewStylePatch(previewSong, liveSchedule, settings);
    expect(crossToSchedule.typography?.fontFamily).toBe('Cinzel');
    expect(crossToSchedule.typography?.maxFontSize).toBe(140);
    expect(crossToSchedule.item?.backgroundType).toBe('color');

    // Same-item Schedule -> Live Schedule pushes updated Schedule typography cleanly
    const sameSched = buildPushPreviewStylePatch(previewSchedule, liveSchedule, settings);
    expect(sameSched.typography?.fontFamily).toBe('Cinzel');
    expect(sameSched.typography?.maxFontSize).toBe(140);
  });
});
