import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TYPOGRAPHY,
  computeDynamicLayout,
  computeSlideAwareLayout,
  deduplicateSongLyrics,
  formatLyricsPerLineClean,
  generateSlidesFromLyrics,
  splitLineAtWordBoundary,
} from '../src/utils/dynamicLyrics';

const SAMPLE_LYRICS = `[Bait 1]
Saat badai menerpa hidupku
Ku tetap percaya kepadaMu Tuhan
[Chorus]
Engkaulah gunung batuku dan keselamatanku
Takkan goyah selamanya bersamaMu
[Bridge]
Haleluya kupuji namaMu`;

describe('Dynamic Lyrics Engine', () => {
  it('generates single-line slides by default with section metadata', () => {
    const slides = generateSlidesFromLyrics(SAMPLE_LYRICS, 'single_line');
    expect(slides.length).toBe(5);
    expect(slides[0].label).toBe('Bait 1');
    expect(slides[0].sectionType).toBe('verse');
    expect(slides[0].lines).toEqual(['Saat badai menerpa hidupku']);
    expect(slides[2].sectionType).toBe('chorus');
    expect(slides[4].sectionType).toBe('bridge');
  });

  it('supports double_line, paragraph, progressive, and two_words_progressive slide modes', () => {
    const doubleSlides = generateSlidesFromLyrics(SAMPLE_LYRICS, 'double_line');
    expect(doubleSlides).toHaveLength(3);
    expect(doubleSlides[0].lines).toHaveLength(2);

    const paragraphSlides = generateSlidesFromLyrics(SAMPLE_LYRICS, 'paragraph');
    expect(paragraphSlides).toHaveLength(3);

    const progressiveSlides = generateSlidesFromLyrics(SAMPLE_LYRICS, 'progressive');
    expect(progressiveSlides).toHaveLength(5);
    expect(progressiveSlides[0].text).toBe('Saat badai menerpa hidupku');
    expect(progressiveSlides[0].nextLinePreview).toBe('Ku tetap percaya kepadaMu Tuhan');
    expect(progressiveSlides[0].progressiveIndex).toBe(0);
    expect(progressiveSlides[1].progressiveIndex).toBe(1);
    expect(progressiveSlides[1].lines).toHaveLength(2);
    // Bridges seamlessly from Bait 1 into Chorus preview line
    expect(progressiveSlides[1].nextLinePreview).toBe('Engkaulah gunung batuku dan keselamatanku');
    expect(progressiveSlides[4].nextLinePreview).toBeUndefined();

    const twoWordSlides = generateSlidesFromLyrics(
      'Saudara dengarlah sangkakala membawa kebebasan bagi semua orang',
      'two_words_progressive'
    );
    expect(twoWordSlides.length).toBeGreaterThanOrEqual(2);
    expect(twoWordSlides[0].lines.length).toBeLessThanOrEqual(2);
    expect(twoWordSlides[0].nextLinePreview).toBeTruthy();

    const capsLayout = computeDynamicLayout('Kasih Setia Tuhan', {
      ...DEFAULT_TYPOGRAPHY,
      uppercaseLyrics: true,
    });
    expect(capsLayout.lines).toEqual(['KASIH SETIA TUHAN']);
  });

  it('wraps medium worship sentences into balanced 2 lines for EasyWorship-scale display', () => {
    const layout = computeDynamicLayout('Saudara dengarlah sangkakala', DEFAULT_TYPOGRAPHY, 1920, 1080);
    expect(layout.lines).toEqual(['SAUDARA DENGARLAH', 'SANGKAKALA']);
    expect(layout.fontSize).toBeGreaterThanOrEqual(85);
  });

  it('never breaks words mid-word when splitting long lines', () => {
    const longLine = 'Kasih setia Tuhan selalu baru setiap pagi dan menuntun langkah umatNya';
    const pieces = splitLineAtWordBoundary(longLine, 28);
    expect(pieces.length).toBeGreaterThan(1);
    for (const p of pieces) {
      expect(p.length).toBeLessThanOrEqual(28);
    }
    expect(pieces.join(' ')).toBe(longLine);
  });

  it('scales font size down smoothly within min/max bounds for long text', () => {
    const shortLayout = computeDynamicLayout('Haleluya', DEFAULT_TYPOGRAPHY, 1920, 1080);
    const mediumLayout = computeDynamicLayout(
      'Engkaulah gunung batuku dan tempat perlindunganku selamanya',
      DEFAULT_TYPOGRAPHY,
      1920,
      1080
    );
    expect(shortLayout.fontSize).toBe(DEFAULT_TYPOGRAPHY.maxFontSize);
    expect(mediumLayout.fontSize).toBeLessThan(shortLayout.fontSize);
    expect(mediumLayout.fontSize).toBeGreaterThanOrEqual(DEFAULT_TYPOGRAPHY.minFontSize);
    expect(mediumLayout.overflowsMinFont).toBe(false);
  });

  it('respects manual font size override and wrap_two_lines policy', () => {
    const manual = computeDynamicLayout('Puji Tuhan', {
      ...DEFAULT_TYPOGRAPHY,
      manualFontSize: 72,
    });
    expect(manual.fontSize).toBe(72);

    const veryLong =
      'Segala kemuliaan hormat dan kuasa hanya bagi Dia Sang Raja segala raja yang bertahta di tempat maha tinggi sampai selama-lamanya';
    const wrapped = computeDynamicLayout(veryLong, {
      ...DEFAULT_TYPOGRAPHY,
      longTextPolicy: 'wrap_two_lines',
      minFontSize: 44,
    });
    expect(wrapped.lines.length).toBeGreaterThanOrEqual(2);
  });

  it('deduplicates repeated sections, consecutive lines, guitar chords, and (2x) cues', () => {
    const dirtyLyrics = `[Bait 1]
G          D/F#      Em7
Saat ku masuk ke hadirat-Mu (2x)
Saat ku masuk ke hadirat-Mu
[Chorus]
[C]Kasih-Mu [G]tiada berkesudahan
Ulangi Reff
[Chorus]
Kasih-Mu tiada berkesudahan
[Bridge]
Haleluya kupuji nama-Mu`;

    const res = deduplicateSongLyrics(dirtyLyrics);
    expect(res.removedSections + res.removedLines).toBeGreaterThan(0);
    expect(res.cleanedLyrics).not.toContain('D/F#');
    expect(res.cleanedLyrics).not.toContain('(2x)');
    expect(res.cleanedLyrics).not.toContain('Ulangi Reff');
    expect(res.cleanedLyrics).not.toContain('[C]');
    // Chorus should appear exactly once
    const chorusMatches = res.cleanedLyrics.match(/Kasih-Mu tiada berkesudahan/g) ?? [];
    expect(chorusMatches).toHaveLength(1);
    expect(res.cleanedLyrics).toContain('Haleluya kupuji nama-Mu');

    const perLine = formatLyricsPerLineClean(dirtyLyrics);
    expect(perLine.cleanedLyrics).not.toMatch(/\[?(?:Bait|Chorus|Bridge|Reff)/i);
    expect(perLine.lines).toEqual([
      'Saat ku masuk ke hadirat-Mu',
      'Kasih-Mu tiada berkesudahan',
      'Haleluya kupuji nama-Mu',
    ]);
  });

  it('keeps locked font size identical between short and long worship lines without sudden shrinkage', () => {
    const lockedTyp = {
      ...DEFAULT_TYPOGRAPHY,
      fontFamily: 'Montserrat',
      maxFontSize: 84,
      manualFontSize: 84,
      lockFontSize: true,
      displayMode: 'progressive' as const,
    };
    const shortSlide = computeDynamicLayout('Takkan kekurangan aku', lockedTyp, 1920, 1080);
    const longSlide = computeDynamicLayout(
      'Ia membaringkanku di padang rumput hijau',
      lockedTyp,
      1920,
      1080
    );
    expect(shortSlide.fontSize).toBe(84);
    expect(longSlide.fontSize).toBe(84);
    expect(longSlide.lines.length).toBeGreaterThanOrEqual(2);
    expect(longSlide.lines.join(' ')).toBe('IA MEMBARINGKANKU DI PADANG RUMPUT HIJAU');
  });
});

describe('Worship Themes & Tema 1-4 Presets', () => {
  it('includes Tema 1-4 presets and expanded fonts with locked uniform typography', async () => {
    const { BUILT_IN_WORSHIP_THEMES, WORSHIP_FONT_OPTIONS } = await import('../src/utils/worshipThemes');
    const ids = BUILT_IN_WORSHIP_THEMES.map((t) => t.id);
    expect(ids).toContain('theme-tema1-crimson-paint');
    expect(ids).toContain('theme-tema2-neon-blue');
    expect(ids).toContain('theme-tema3a-bokeh-violet');
    expect(ids).toContain('theme-tema3b-bokeh-teal');
    expect(ids).toContain('theme-tema3c-bokeh-indigo');
    expect(ids).toContain('theme-tema3d-bokeh-amber');
    expect(ids).toContain('theme-tema4-ruby-shards');

    expect(WORSHIP_FONT_OPTIONS).toContain('Permanent Marker');
    expect(WORSHIP_FONT_OPTIONS).toContain('Anton');
    expect(WORSHIP_FONT_OPTIONS).toContain('Cinzel');

    for (const theme of BUILT_IN_WORSHIP_THEMES) {
      expect(theme.typography.lockFontSize).toBe(true);
      expect(theme.typography.manualFontSize).toBeGreaterThanOrEqual(72);
    }
  });

  it('supports locked font sizes up to 200px and generates slides across all 5 display modes for every theme', async () => {
    const { BUILT_IN_WORSHIP_THEMES } = await import('../src/utils/worshipThemes');
    const hugeLayout = computeDynamicLayout(
      'Yesus Raja',
      {
        ...DEFAULT_TYPOGRAPHY,
        maxFontSize: 200,
        manualFontSize: 200,
        lockFontSize: true,
      },
      1920,
      1080
    );
    expect(hugeLayout.fontSize).toBe(200);

    const modes = ['single_line', 'double_line', 'two_words_progressive', 'progressive', 'paragraph'] as const;
    for (const theme of BUILT_IN_WORSHIP_THEMES) {
      for (const mode of modes) {
        const slides = generateSlidesFromLyrics(SAMPLE_LYRICS, mode, theme.typography.longTextPolicy);
        expect(slides.length).toBeGreaterThan(0);
      }
    }
  });

  it('includes 10 additional curated worship themes and expanded fonts, effects, backdrops, and kinetic layouts', async () => {
    const {
      BUILT_IN_WORSHIP_THEMES,
      MOTION_BACKDROP_PRESETS,
      MOTION_LYRIC_LAYOUT_OPTIONS,
      TEXT_EFFECT_OPTIONS,
      WORSHIP_FONT_OPTIONS,
      buildKineticLyricLines,
    } = await import('../src/utils/worshipThemes');

    expect(BUILT_IN_WORSHIP_THEMES.length).toBeGreaterThanOrEqual(23);
    expect(WORSHIP_FONT_OPTIONS).toEqual(
      expect.arrayContaining(['Sora', 'Space Grotesk', 'Syne', 'Barlow Condensed'])
    );
    expect(TEXT_EFFECT_OPTIONS.length).toBeGreaterThanOrEqual(15);
    expect(MOTION_LYRIC_LAYOUT_OPTIONS.length).toBeGreaterThanOrEqual(6);
    expect(MOTION_BACKDROP_PRESETS.length).toBeGreaterThanOrEqual(18);

    const ids = BUILT_IN_WORSHIP_THEMES.map((t) => t.id);
    const newThemeIds = [
      'theme-worship-gold-cathedral',
      'theme-worship-frosted-aurora',
      'theme-worship-prism-concert',
      'theme-worship-celestial-cyan',
      'theme-worship-velvet-communion',
      'theme-worship-youth-kinetic',
      'theme-worship-silver-sanctuary',
      'theme-worship-amber-horizon',
      'theme-worship-dawn-clouds',
      'theme-worship-calm-waves',
    ];
    for (const id of newThemeIds) {
      expect(ids).toContain(id);
    }

    const spotlight = buildKineticLyricLines(['Baris pembuka', 'Baris penutup utama'], 'spotlight_emphasis');
    expect(spotlight).toEqual([
      { text: 'Baris pembuka', role: 'lead' },
      { text: 'Baris penutup utama', role: 'hero' },
    ]);

    const stanza = buildKineticLyricLines(['Baris pertama', 'Baris kedua', 'Baris ketiga'], 'stanza_contrast');
    expect(stanza).toEqual([
      { text: 'Baris pertama', role: 'hero' },
      { text: 'Baris kedua', role: 'tail' },
      { text: 'Baris ketiga', role: 'hero' },
    ]);
  });

  it('keeps locked font sizes 100% consistent across short and long slides without jumping or skinny wrapping', () => {
    const songLyrics = `[Bait 1]
Aku mengasihi Engkau Yesus
Dengan segenap hatiku
Kurenungkan firmanMu siang dan malam
Kupegang p'rintahMu dan kulakukan`;

    const slides = generateSlidesFromLyrics(songLyrics, 'double_line');
    expect(slides).toHaveLength(2);
    expect(slides[0].stanzaKey).toBe('Bait 1');
    expect(slides[1].stanzaKey).toBe('Bait 1');

    const lockedHighTyp = {
      ...DEFAULT_TYPOGRAPHY,
      fontFamily: 'Anton',
      maxFontSize: 168,
      manualFontSize: 168,
      lockFontSize: true,
      autoFitFullScreen: false,
      displayMode: 'double_line' as const,
      textEffect: 'split_highlight' as const,
    };

    const layout1 = computeSlideAwareLayout(
      slides[0].text.toUpperCase(),
      slides[0],
      slides,
      (s) => s.text.toUpperCase(),
      lockedHighTyp,
      1920,
      1080
    );
    const layout2 = computeSlideAwareLayout(
      slides[1].text.toUpperCase(),
      slides[1],
      slides,
      (s) => s.text.toUpperCase(),
      lockedHighTyp,
      1920,
      1080
    );

    expect(layout1.fontSize).toBe(layout2.fontSize);
    expect(layout1.fontSize).toBeGreaterThanOrEqual(80);
    expect(layout2.lines.length).toBeLessThanOrEqual(5);
    expect(layout2.overflowsMinFont).toBe(false);
  });

  it('supports autoFitFullScreen per stanza and per song up to 200px without screen overflow', () => {
    const lyrics = `[Bait 1]
Aku mengasihi Engkau Yesus
Dengan segenap hatiku
Kurenungkan firmanMu siang dan malam
Kupegang p'rintahMu dan kulakukan

[Chorus]
Haleluya
Yesus Raja`;

    const slides = generateSlidesFromLyrics(lyrics, 'double_line');
    expect(slides.length).toBe(3);

    const fullScreenStanzaTyp = {
      ...DEFAULT_TYPOGRAPHY,
      maxFontSize: 84,
      manualFontSize: null,
      lockFontSize: false,
      autoFitFullScreen: true,
      autoFitScope: 'stanza' as const,
      displayMode: 'double_line' as const,
    };

    const baitSlide1 = computeSlideAwareLayout(
      slides[0].text.toUpperCase(),
      slides[0],
      slides,
      (s) => s.text.toUpperCase(),
      fullScreenStanzaTyp,
      1920,
      1080
    );
    const baitSlide2 = computeSlideAwareLayout(
      slides[1].text.toUpperCase(),
      slides[1],
      slides,
      (s) => s.text.toUpperCase(),
      fullScreenStanzaTyp,
      1920,
      1080
    );
    const chorusSlide = computeSlideAwareLayout(
      slides[2].text.toUpperCase(),
      slides[2],
      slides,
      (s) => s.text.toUpperCase(),
      fullScreenStanzaTyp,
      1920,
      1080
    );

    // Same Bait stays uniform; short Chorus fills screen even larger without exceeding 200px or overflowing
    expect(baitSlide1.fontSize).toBe(baitSlide2.fontSize);
    expect(baitSlide1.fontSize).toBeGreaterThan(84);
    expect(chorusSlide.fontSize).toBeGreaterThan(baitSlide1.fontSize);
    expect(chorusSlide.fontSize).toBeLessThanOrEqual(200);
    expect(baitSlide2.overflowsMinFont).toBe(false);
    expect(chorusSlide.overflowsMinFont).toBe(false);

    // Whole-song uniformity locks all baits & chorus to the exact same full-screen size
    const fullScreenSongTyp = {
      ...fullScreenStanzaTyp,
      autoFitScope: 'song' as const,
    };
    const songBait1 = computeSlideAwareLayout(
      slides[0].text.toUpperCase(),
      slides[0],
      slides,
      (s) => s.text.toUpperCase(),
      fullScreenSongTyp,
      1920,
      1080
    );
    const songChorus = computeSlideAwareLayout(
      slides[2].text.toUpperCase(),
      slides[2],
      slides,
      (s) => s.text.toUpperCase(),
      fullScreenSongTyp,
      1920,
      1080
    );
    expect(songBait1.fontSize).toBe(songChorus.fontSize);
  });

  it('provides 5 distinct curated Bible projection themes with valid typography and backdrops', async () => {
    const { BUILT_IN_BIBLE_THEMES, WORSHIP_FONT_OPTIONS } = await import('../src/utils/worshipThemes');
    expect(BUILT_IN_BIBLE_THEMES).toHaveLength(5);

    const ids = new Set(BUILT_IN_BIBLE_THEMES.map((t) => t.id));
    expect(ids.size).toBe(5);

    for (const preset of BUILT_IN_BIBLE_THEMES) {
      expect(preset.config.themeId).toBe(preset.id);
      expect(WORSHIP_FONT_OPTIONS).toContain(preset.config.fontFamily);
      expect(preset.config.fontSize).toBeGreaterThanOrEqual(72);
      expect(['image', 'motion', 'color']).toContain(preset.config.backgroundType);
      expect(['top', 'bottom']).toContain(preset.config.referencePosition);
    }
  });
});


