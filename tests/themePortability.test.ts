import { describe, expect, it } from 'vitest';
import {
  TEXT_ANIMATION_OPTIONS,
  BUILT_IN_WORSHIP_THEMES,
  TEXT_EFFECT_OPTIONS,
  MOTION_LYRIC_LAYOUT_OPTIONS,
  WORSHIP_FONT_OPTIONS,
} from '../src/utils/worshipThemes';
import {
  exportThemeToJson,
  exportThemesPackToJson,
  parseImportedThemesJson,
} from '../src/utils/themePortability';
import { DEFAULT_TYPOGRAPHY } from '../src/utils/dynamicLyrics';
import { TYPOGRAPHY_STYLE_LIBRARY } from '../src/utils/typographyLibrary';
import { generateOfflineMotionThemes } from '../src/utils/offlineMotionGenerator';
import type { TextEntranceAnimation, WorshipTheme } from '../src/types';

describe('Theme Portability & New Lyric Animations', () => {
  it('registers all existing and 12 new crisp lyric entrance animations in TEXT_ANIMATION_OPTIONS', () => {
    const ids = new Set(TEXT_ANIMATION_OPTIONS.map((o) => o.id));
    const requiredAnimations: TextEntranceAnimation[] = [
      'typewriter_wipe',
      'rise_rotate',
      'letter_expand',
      'elastic_pop',
      'drop_curtain',
      'split_converge',
      'clip_reveal_up',
      'clip_center_open',
      'skew_snap_in',
      'staircase_cascade',
      'flip_horizon',
      'swing_door',
      'squeeze_lock',
      'drift_settle_down',
      'diagonal_glide',
      'scale_anchor_left',
      'broadcast_push',
      'accordion_unfold',
    ];
    for (const anim of requiredAnimations) {
      expect(ids.has(anim)).toBe(true);
    }
    expect(TEXT_ANIMATION_OPTIONS.length).toBeGreaterThanOrEqual(26);
  });

  it('registers modern glow-free fonts, effects, layouts, and Tema 11-18 built-in themes', () => {
    const fontSet = new Set<string>(WORSHIP_FONT_OPTIONS);
    expect(fontSet.has('Bricolage Grotesque')).toBe(true);
    expect(fontSet.has('Fraunces')).toBe(true);
    expect(fontSet.has('Big Shoulders Display')).toBe(true);

    const effectSet = new Set(TEXT_EFFECT_OPTIONS.map((e) => e.id));
    expect(effectSet.has('architectural_block')).toBe(true);
    expect(effectSet.has('editorial_badge')).toBe(true);
    expect(effectSet.has('serif_sans_contrast')).toBe(true);

    const layoutSet = new Set(MOTION_LYRIC_LAYOUT_OPTIONS.map((l) => l.id));
    expect(layoutSet.has('asymmetric_poster')).toBe(true);
    expect(layoutSet.has('split_cadence')).toBe(true);
    expect(layoutSet.has('monolith_column')).toBe(true);

    const modernThemes = BUILT_IN_WORSHIP_THEMES.filter((t) =>
      t.id.startsWith('theme-modern-')
    );
    expect(modernThemes.length).toBeGreaterThanOrEqual(8);
    for (const theme of modernThemes) {
      expect(theme.typography.textShadow).toBe(false);
    }
  });

  it('round-trips modern glow-free themes with new fonts, effects, layouts, and animations via export/import', () => {
    const source: WorshipTheme = {
      id: 'theme-modern-roundtrip',
      name: 'Swiss Architectural Roundtrip',
      description: 'Tema arsitektural tanpa glow',
      backgroundType: 'motion',
      motionPreset: 'swiss_grid_slate',
      typography: {
        ...DEFAULT_TYPOGRAPHY,
        fontFamily: 'Bricolage Grotesque',
        fontWeight: 800,
        textColor: '#F8FAFC',
        accentColor: '#38BDF8',
        textShadow: false,
        textAnimation: 'clip_reveal_up',
        textAnimationSpeedMs: 440,
        motionLyricStyle: 'asymmetric_poster',
        textEffect: 'architectural_block',
      },
      createdAt: '2026-12-08T10:00:00.000Z',
      updatedAt: '2026-12-08T10:00:00.000Z',
    };

    const json = exportThemeToJson(source);
    const imported = parseImportedThemesJson(json);

    expect(imported).toHaveLength(1);
    const [restored] = imported;
    expect(restored.name).toBe(source.name);
    expect(restored.motionPreset).toBe('swiss_grid_slate');
    expect(restored.typography.fontFamily).toBe('Bricolage Grotesque');
    expect(restored.typography.textAnimation).toBe('clip_reveal_up');
    expect(restored.typography.textEffect).toBe('architectural_block');
    expect(restored.typography.motionLyricStyle).toBe('asymmetric_poster');
    expect(restored.typography.textShadow).toBe(false);
    expect(restored.isBuiltIn).toBe(false);
  });

  it('round-trips a single theme with customMotionPalette and typography via export/import', () => {
    const source: WorshipTheme = {
      id: 'theme-ai-test-1',
      name: 'Sanctuary Aurora Emas',
      description: 'Dihasilkan dari gambar referensi panggung',
      backgroundType: 'motion',
      motionPreset: 'royal_aurora',
      customMotionPalette: {
        base: 'linear-gradient(140deg, #0b0618, #1c103b)',
        glow1: 'radial-gradient(circle, rgba(251,191,36,0.35), transparent 65%)',
        glow2: 'radial-gradient(circle, rgba(139,92,246,0.32), transparent 65%)',
        ray: 'linear-gradient(125deg, rgba(253,230,138,0.22), transparent 70%)',
        accent: '#FDE68A',
      },
      typography: {
        ...DEFAULT_TYPOGRAPHY,
        fontFamily: 'Cinzel',
        fontWeight: 700,
        textColor: '#FFFBEB',
        accentColor: '#FDE68A',
        textAnimation: 'letter_expand',
        textAnimationSpeedMs: 580,
        motionLyricStyle: 'kinetic_hero',
        textEffect: 'gold_leaf_glow',
      },
      createdByEmail: 'worship.team@example.com',
      createdAt: '2026-12-08T10:00:00.000Z',
      updatedAt: '2026-12-08T10:00:00.000Z',
    };

    const json = exportThemeToJson(source);
    const imported = parseImportedThemesJson(json);

    expect(imported).toHaveLength(1);
    const [restored] = imported;
    expect(restored.name).toBe(source.name);
    expect(restored.description).toBe(source.description);
    expect(restored.backgroundType).toBe('motion');
    expect(restored.motionPreset).toBe('royal_aurora');
    expect(restored.customMotionPalette).toEqual(source.customMotionPalette);
    expect(restored.typography.fontFamily).toBe('Cinzel');
    expect(restored.typography.textAnimation).toBe('letter_expand');
    expect(restored.typography.textEffect).toBe('gold_leaf_glow');
    expect(restored.typography.motionLyricStyle).toBe('kinetic_hero');
    expect(restored.createdByEmail).toBe('worship.team@example.com');
    expect(restored.isBuiltIn).toBe(false);
  });

  it('round-trips a multi-theme pack and falls back safely for ephemeral blob URLs', () => {
    const packInput: WorshipTheme[] = [
      ...BUILT_IN_WORSHIP_THEMES.slice(0, 2),
      {
        id: 'theme-blob',
        name: 'Blob Background Test',
        description: 'Should fall back to motion on import',
        backgroundType: 'image',
        backgroundUrl: 'blob:http://localhost:3000/1234-5678',
        typography: {
          ...DEFAULT_TYPOGRAPHY,
          textAnimation: 'typewriter_wipe',
        },
        createdAt: '2026-12-08T10:00:00.000Z',
        updatedAt: '2026-12-08T10:00:00.000Z',
      },
    ];

    const packJson = exportThemesPackToJson(packInput);
    const parsed = parseImportedThemesJson(packJson);

    expect(parsed).toHaveLength(3);
    expect(parsed[0].name).toBe(BUILT_IN_WORSHIP_THEMES[0].name);
    expect(parsed[2].backgroundType).toBe('motion');
    expect(parsed[2].backgroundUrl).toBeUndefined();
    expect(parsed[2].typography.textAnimation).toBe('typewriter_wipe');
  });

  it('rejects empty or invalid theme JSON cleanly', () => {
    expect(() => parseImportedThemesJson('{"hello":"world"}')).toThrow();
    expect(() => parseImportedThemesJson('[]')).toThrow();
    expect(() => parseImportedThemesJson('not-json')).toThrow();
  });

  it('enforces zero glow across all built-in themes, typography library presets, and offline generated themes', () => {
    for (const theme of BUILT_IN_WORSHIP_THEMES) {
      expect(Boolean(theme.typography.textGlow)).toBe(false);
    }
    for (const preset of TYPOGRAPHY_STYLE_LIBRARY) {
      expect(Boolean(preset.patch.textGlow)).toBe(false);
    }
    const generated = generateOfflineMotionThemes({ count: 6, seed: 42 });
    for (const theme of generated) {
      expect(Boolean(theme.typography.textGlow)).toBe(false);
      expect(theme.typography.textGlowIntensity).toBe(0);
    }
  });
});
