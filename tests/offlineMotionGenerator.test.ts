import { describe, expect, it } from 'vitest';
import {
  generateOfflineMotionThemes,
  GLOW_ANIMATION_BLOCKLIST,
  GLOW_EFFECT_BLOCKLIST,
  GLOW_LAYOUT_BLOCKLIST,
  OFFLINE_ARCHITECTURES,
} from '../src/utils/offlineMotionGenerator';
import { exportThemesPackToJson, parseImportedThemesJson } from '../src/utils/themePortability';
import { BUILT_IN_WORSHIP_THEMES, buildKineticLyricLines } from '../src/utils/worshipThemes';

describe('Offline Motion Theme Generator (Zero Glow)', () => {
  it('generates 4 distinct, glow-free motion themes by default in mixed architecture mode', () => {
    const themes = generateOfflineMotionThemes({
      architecture: 'all',
      mood: 'auto',
      seed: 20261209,
      songContext: 'Yesus Kau Kekuatan Di Hidupku',
    });

    expect(themes).toHaveLength(4);

    const fonts = new Set(themes.map((t) => t.typography.fontFamily));
    const animations = new Set(themes.map((t) => t.typography.textAnimation));
    const effects = new Set(themes.map((t) => t.typography.textEffect));
    const layouts = new Set(themes.map((t) => t.typography.motionLyricStyle));

    expect(fonts.size).toBe(4);
    expect(animations.size).toBe(4);
    expect(effects.size).toBe(4);
    expect(layouts.size).toBe(4);

    for (const theme of themes) {
      expect(theme.backgroundType).toBe('motion');
      expect(theme.typography.textShadow).toBe(false);
      expect(theme.createdByEmail).toBeUndefined();
      if (theme.typography.textEffect) {
        expect(GLOW_EFFECT_BLOCKLIST.has(theme.typography.textEffect)).toBe(false);
      }
      if (theme.typography.textAnimation) {
        expect(GLOW_ANIMATION_BLOCKLIST.has(theme.typography.textAnimation)).toBe(false);
      }
      if (theme.typography.motionLyricStyle) {
        expect(GLOW_LAYOUT_BLOCKLIST.has(theme.typography.motionLyricStyle)).toBe(false);
      }
    }
  });

  it('produces deterministic variations for a fixed seed and distinct variations across different seeds', () => {
    const first = generateOfflineMotionThemes({ seed: 42, architecture: 'all', mood: 'auto' });
    const second = generateOfflineMotionThemes({ seed: 42, architecture: 'all', mood: 'auto' });
    const third = generateOfflineMotionThemes({ seed: 999, architecture: 'all', mood: 'auto' });

    const normalize = (list: typeof first) =>
      list.map(({ id: _id, createdAt: _ca, updatedAt: _ua, ...rest }) => rest);

    expect(normalize(first)).toEqual(normalize(second));
    expect(normalize(first)).not.toEqual(normalize(third));
  });

  it('supports every specific architecture & color mood and passes JSON export/import round-trip', () => {
    const generated = generateOfflineMotionThemes({
      architecture: 'editorial_serif',
      mood: 'hangat_khidmat',
      displayMode: 'double_line',
      textAlign: 'center',
      seed: 777,
    });

    expect(generated).toHaveLength(4);
    for (const theme of generated) {
      expect(theme.typography.displayMode).toBe('double_line');
      expect(theme.typography.textAlign).toBe('center');
      expect(theme.typography.textShadow).toBe(false);
    }

    const json = exportThemesPackToJson(generated);
    const parsed = parseImportedThemesJson(json);
    expect(parsed).toHaveLength(4);
    expect(parsed.map((t) => t.name)).toEqual(generated.map((t) => t.name));
  });

  it('guarantees zero duplicate fonts, animations, effects, layouts, or presets for every single architecture', () => {
    for (const arch of OFFLINE_ARCHITECTURES) {
      const list = generateOfflineMotionThemes({
        architecture: arch.id,
        mood: 'auto',
        displayMode: 'double_line',
        seed: 123456,
        count: 4,
      });

      expect(list).toHaveLength(4);
      expect(new Set(list.map((t) => t.typography.fontFamily)).size).toBe(4);
      expect(new Set(list.map((t) => t.typography.textAnimation)).size).toBe(4);
      expect(new Set(list.map((t) => t.typography.textEffect)).size).toBe(4);
      expect(new Set(list.map((t) => t.typography.motionLyricStyle)).size).toBe(4);
      expect(new Set(list.map((t) => t.motionPreset)).size).toBe(4);
    }
  });

  it('includes the 3 new signature built-in styles with full portability and poster_hero_stack layout', () => {
    const ids = new Set(BUILT_IN_WORSHIP_THEMES.map((t) => t.id));
    expect(ids.has('theme-style-heavenly-script')).toBe(true);
    expect(ids.has('theme-style-hadirat-poster')).toBe(true);
    expect(ids.has('theme-style-twilight-brush')).toBe(true);

    const newThemes = BUILT_IN_WORSHIP_THEMES.filter((t) =>
      ['theme-style-heavenly-script', 'theme-style-hadirat-poster', 'theme-style-twilight-brush'].includes(t.id)
    );
    const roundTrip = parseImportedThemesJson(exportThemesPackToJson(newThemes));
    expect(roundTrip).toHaveLength(3);
    expect(roundTrip.map((t) => t.motionPreset)).toEqual([
      'heavenly_gold_clouds',
      'celestial_amber_clouds',
      'twilight_magenta_sky',
    ]);
    expect(roundTrip.map((t) => t.typography.textEffect)).toEqual([
      'script_celestial_ink',
      'blockbuster_clean_stack',
      'brush_swoosh_underline',
    ]);

    const stacked = buildKineticLyricLines(['MERASAKAN HADIRAT TUHAN'], 'poster_hero_stack');
    expect(stacked).toEqual([
      { text: 'MERASAKAN', role: 'lead' },
      { text: 'HADIRAT', role: 'hero' },
      { text: 'TUHAN', role: 'tail' },
    ]);
  });

  it('embeds 63 unique, 100% offline built-in worship themes (5 Natal + 50 classic + 8 Engine 2.0) with full JSON portability', () => {
    expect(BUILT_IN_WORSHIP_THEMES).toHaveLength(63);

    const uniqueIds = new Set(BUILT_IN_WORSHIP_THEMES.map((t) => t.id));
    expect(uniqueIds.size).toBe(63);

    const natalThemes = BUILT_IN_WORSHIP_THEMES.filter((t) => t.id.startsWith('theme-natal-'));
    expect(natalThemes).toHaveLength(5);
    expect(new Set(natalThemes.map((t) => t.typography.fontFamily)).size).toBe(5);
    expect(new Set(natalThemes.map((t) => t.typography.textEffect)).size).toBe(5);
    expect(new Set(natalThemes.map((t) => t.backgroundColor)).size).toBe(5);
    expect(new Set(natalThemes.map((t) => t.motionConfig?.imageMotionStyle)).size).toBe(5);
    expect(new Set(natalThemes.map((t) => t.motionConfig?.baseMediaUrl)).size).toBe(5);
    for (const nt of natalThemes) {
      expect(nt.motionPreset).toBe('image_motion');
      expect(nt.motionConfig?.baseMediaType).toBe('image');
      expect(nt.motionConfig?.baseMediaUrl).toMatch(/^\/src\/assets\/images\/natal_/);
    }

    for (const theme of BUILT_IN_WORSHIP_THEMES) {
      expect(theme.isBuiltIn).toBe(true);
      if (theme.backgroundUrl) {
        expect(/^https?:\/\//i.test(theme.backgroundUrl)).toBe(false);
      }
    }

    const roundTrip = parseImportedThemesJson(exportThemesPackToJson(BUILT_IN_WORSHIP_THEMES));
    expect(roundTrip).toHaveLength(63);
    expect(roundTrip.map((t) => t.motionPreset || 'none')).toEqual(
      BUILT_IN_WORSHIP_THEMES.map((t) => t.motionPreset || 'none')
    );
    expect(roundTrip.map((t) => t.typography.textEffect || 'none')).toEqual(
      BUILT_IN_WORSHIP_THEMES.map((t) => t.typography.textEffect || 'none')
    );

    const mag = buildKineticLyricLines(['KASIH SETIA-MU TAK BERUBAH'], 'magazine_spread');
    expect(mag).toHaveLength(2);
    expect(mag[0].role).toBe('lead');
    expect(mag[1].role).toBe('hero');

    const billboard = buildKineticLyricLines(['YESUS RAJA SEGALA RAJA'], 'concert_billboard');
    expect(billboard).toHaveLength(2);
    expect(billboard[0].role).toBe('hero');
    expect(billboard[1].role).toBe('tail');
  });
});
