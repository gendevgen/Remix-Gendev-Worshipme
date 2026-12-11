import { describe, expect, it } from 'vitest';
import {
  generateOfflineMotionThemes,
  GLOW_ANIMATION_BLOCKLIST,
  GLOW_EFFECT_BLOCKLIST,
  GLOW_LAYOUT_BLOCKLIST,
} from '../src/utils/offlineMotionGenerator';
import { exportThemesPackToJson, parseImportedThemesJson } from '../src/utils/themePortability';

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
});
