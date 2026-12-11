import { describe, expect, it } from 'vitest';
import {
  analyzeSongCuesHeuristic,
  extractManualCuesFromRawLyrics,
  formatLyricsEnterPerBaris,
  insertManualCueTagInLyrics,
  mergeSongCuesOnSave,
  resolveSongCueSlides,
  runGeneralLyricsCleanup,
} from '../src/utils/lyricsTools';
import {
  classifyCueMarkerLine,
  deduplicateSongLyrics,
  generateSlidesFromLyrics,
  stripLyricStructuralMarkers,
} from '../src/utils/dynamicLyrics';
import { BUILT_IN_WORSHIP_THEMES } from '../src/utils/worshipThemes';
import {
  generateOfflineMotionThemes,
  GLOW_ANIMATION_BLOCKLIST,
  GLOW_EFFECT_BLOCKLIST,
} from '../src/utils/offlineMotionGenerator';

describe('General Lyrics Tools (Enter Perbaris & Cleanup)', () => {
  it('splits long sentences cleanly into projector-ready lines while stripping chords and labels', () => {
    const messy = `[Bait 1]
C         G        Am         F
Bapa yang kekal di dalam surga, kami datang menyembah-Mu dan meninggikan nama-Mu selamanya

[Reff]
Haleluya ku bersyukur sebab kasih setia-Mu nyata di hidupku (2x)`;

    const result = formatLyricsEnterPerBaris(messy, {
      maxCharsPerLine: 40,
      stripLabels: true,
      stripChords: true,
      preserveStanzaBreaks: true,
    });

    expect(result.cleanedLyrics).not.toContain('[Bait 1]');
    expect(result.cleanedLyrics).not.toContain('[Reff]');
    expect(result.cleanedLyrics).not.toContain('(2x)');
    expect(result.cleanedLyrics).not.toMatch(/^\s*C\s+G\s+Am/m);
    expect(result.splitCount).toBeGreaterThan(0);

    for (const line of result.lines) {
      expect(line.length).toBeLessThanOrEqual(40);
    }
  });

  it('removes duplicate stanzas and cleans per-line in runGeneralLyricsCleanup', () => {
    const duplicated = `[Verse 1]
Yesus Kau kekuatan di hidupku
Ku bersandar hanya kepada-Mu

[Reff]
Sebab Kau besar perbuatan-Mu ajaib
Tiada seperti Engkau Tuhan

[Reff]
Sebab Kau besar perbuatan-Mu ajaib
Tiada seperti Engkau Tuhan`;

    const cleaned = runGeneralLyricsCleanup(duplicated, { maxCharsPerLine: 48 });
    expect(cleaned.removedDuplicates).toBeGreaterThan(0);
    const reffMatches = cleaned.lines.filter((l) =>
      l.toLowerCase().includes('sebab kau besar')
    );
    expect(reffMatches).toHaveLength(1);
  });
});

describe('Song Cues (Awal / Reff / Ending) & Mode-Independent Resolution', () => {
  const sampleSong = `[Bait 1]
Bagaikan bejana siap dibentuk
Demikian hidupku di tangan-Mu

[Reff]
Bentuklah s'turut kehendak-Mu
Pakailah sesuai rencana-Mu

[Ending]
Ku mau s'perti-Mu Yesus`;

  it('detects Awal, Reff, and Ending heuristically from lyrics', () => {
    const cues = analyzeSongCuesHeuristic(sampleSong);
    expect(cues.startText?.toLowerCase()).toContain('bagaikan bejana');
    expect(cues.reffText?.toLowerCase()).toContain('bentuklah');
    expect(cues.endingText?.toLowerCase()).toContain('ku mau');
  });

  it('resolves custom cue anchors reliably across single_line, double_line, and progressive modes', () => {
    const cleanLyrics = `Bagaikan bejana siap dibentuk
Demikian hidupku di tangan-Mu

Bentuklah s'turut kehendak-Mu
Pakailah sesuai rencana-Mu

Ku mau s'perti-Mu Yesus`;

    const customCues = {
      startText: 'Bagaikan bejana siap dibentuk',
      reffText: "Bentuklah s'turut kehendak-Mu",
      endingText: "Ku mau s'perti-Mu Yesus",
    };

    const singleSlides = generateSlidesFromLyrics(cleanLyrics, 'single_line', 'shrink_then_split');
    const resolvedSingle = resolveSongCueSlides(singleSlides, customCues, cleanLyrics);
    expect(resolvedSingle.startIndex).toBe(0);
    expect(singleSlides[resolvedSingle.reffIndex]?.text.toLowerCase()).toContain('bentuklah');
    expect(singleSlides[resolvedSingle.endingIndex]?.text.toLowerCase()).toContain('ku mau');

    const doubleSlides = generateSlidesFromLyrics(cleanLyrics, 'double_line', 'shrink_then_split');
    const resolvedDouble = resolveSongCueSlides(doubleSlides, customCues, cleanLyrics);
    expect(resolvedDouble.startIndex).toBe(0);
    expect(doubleSlides[resolvedDouble.reffIndex]?.text.toLowerCase()).toContain('bentuklah');
    expect(doubleSlides[resolvedDouble.endingIndex]?.text.toLowerCase()).toContain('ku mau');

    const progSlides = generateSlidesFromLyrics(cleanLyrics, 'progressive', 'shrink_then_split');
    const resolvedProg = resolveSongCueSlides(progSlides, customCues, cleanLyrics);
    expect(resolvedProg.startIndex).toBe(0);
    expect(progSlides[resolvedProg.reffIndex]?.text.toLowerCase()).toContain('bentuklah');
    expect(progSlides[resolvedProg.endingIndex]?.text.toLowerCase()).toContain('ku mau');
  });

  it('extracts manual A/R/Ending tags cleanly while ensuring ARE markers never appear in Live slides', () => {
    const manualRaw = `A sebagai awal
Baris pembuka satu
Baris pembuka dua

R reff
Bersorak bagi Tuhan Raja mulia
Haleluya kuasa-Nya nyata

Ending
Terpujilah nama Tuhan selamanya`;

    const extracted = extractManualCuesFromRawLyrics(manualRaw);
    expect(extracted.startText).toBe('Baris pembuka satu');
    expect(extracted.reffText).toBe('Bersorak bagi Tuhan Raja mulia');
    expect(extracted.endingText).toBe('Terpujilah nama Tuhan selamanya');

    const dedup = deduplicateSongLyrics(manualRaw);
    expect(dedup.cleanedLyrics).not.toMatch(/sebagai awal|R reff|^Ending$/im);

    const modes = ['single_line', 'double_line', 'progressive', 'two_words_progressive', 'paragraph'] as const;
    for (const mode of modes) {
      const slides = generateSlidesFromLyrics(dedup.cleanedLyrics, mode, 'shrink_then_split');
      for (const sl of slides) {
        expect(sl.text).not.toMatch(/^(?:A|R|E|A sebagai awal|R reff|Ending|\[Awal\]|\[Reff\]|\[Ending\])$/im);
        expect(sl.text).not.toContain('sebagai awal');
      }
      const cues = mergeSongCuesOnSave(manualRaw, slides, null);
      const resolved = resolveSongCueSlides(slides, cues, dedup.cleanedLyrics);
      expect(slides[resolved.startIndex]?.text).toContain('Baris pembuka');
      expect(slides[resolved.reffIndex]?.text).toContain('Bersorak');
      expect(slides[resolved.endingIndex]?.text).toContain('Terpujilah');
    }
  });

  it('never strips real worship lyrics starting with A/R/E letters and inserts cursor tags accurately', () => {
    expect(stripLyricStructuralMarkers('A mighty fortress is our God')).toBe('A mighty fortress is our God');
    expect(stripLyricStructuralMarkers('Raja di atas segala raja')).toBe('Raja di atas segala raja');
    expect(stripLyricStructuralMarkers('Awal dan Akhir hidupku')).toBe('Awal dan Akhir hidupku');
    expect(stripLyricStructuralMarkers('Engkau Tuhan yang setia')).toBe('Engkau Tuhan yang setia');

    expect(classifyCueMarkerLine('A')).toEqual({ role: 'start', isHeaderOnly: true, strippedText: '' });
    expect(classifyCueMarkerLine('R: Sebab Kau besar')).toEqual({
      role: 'reff',
      isHeaderOnly: false,
      strippedText: 'Sebab Kau besar',
    });

    const base = 'Baris awal lagu\nBaris tengah reff\nBaris akhir penutup';
    const reffStart = base.indexOf('Baris tengah reff');
    const inserted = insertManualCueTagInLyrics(base, 'reff', reffStart);
    expect(inserted.nextLyrics).toContain('[Reff]\nBaris tengah reff');
    const toggledOff = insertManualCueTagInLyrics(inserted.nextLyrics, 'reff', inserted.nextLyrics.indexOf('[Reff]') + 1);
    expect(toggledOff.action).toBe('removed');
    expect(toggledOff.nextLyrics).not.toContain('[Reff]');
  });
});

describe('Theme Style Diversity & Zero-Glow Animations', () => {
  it('ensures built-in Tema 11-18 use distinct glow-free animations, effects, and >=520ms duration', () => {
    const newThemes = BUILT_IN_WORSHIP_THEMES.slice(-8);
    expect(newThemes).toHaveLength(8);

    const presets = new Set(newThemes.map((t) => t.motionPreset));
    const anims = new Set(newThemes.map((t) => t.typography.textAnimation));
    const effects = new Set(newThemes.map((t) => t.typography.textEffect));

    expect(presets.size).toBe(8);
    expect(anims.size).toBe(8);
    expect(effects.size).toBeGreaterThanOrEqual(6);

    for (const theme of newThemes) {
      expect(theme.typography.textShadow).toBe(false);
      expect(theme.typography.transitionDurationMs ?? 0).toBeGreaterThanOrEqual(520);
      if (theme.typography.textEffect) {
        expect(GLOW_EFFECT_BLOCKLIST.has(theme.typography.textEffect)).toBe(false);
      }
      if (theme.typography.textAnimation) {
        expect(GLOW_ANIMATION_BLOCKLIST.has(theme.typography.textAnimation)).toBe(false);
      }
    }
  });

  it('produces distinct motion presets and expressive animation timings in Offline Generator', () => {
    const themes = generateOfflineMotionThemes({
      architecture: 'all',
      mood: 'auto',
      seed: 12345,
    });
    expect(themes).toHaveLength(4);
    for (const t of themes) {
      expect(t.typography.transitionDurationMs ?? 0).toBeGreaterThanOrEqual(520);
    }
  });
});
