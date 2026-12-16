import { describe, expect, it } from 'vitest';
import { buildCustomScheduleSlides } from '@/src/utils/scheduleSlides';
import { normalizeStableTypography } from '@/src/stores/useWorshipStore';
import { DEFAULT_TYPOGRAPHY } from '@/src/utils/dynamicLyrics';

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
});
