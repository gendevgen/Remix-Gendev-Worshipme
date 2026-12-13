import { describe, expect, it } from 'vitest';
import {
  IMAGE_MOTION_STYLE_OPTIONS,
  MOTION_ENGINE_PRESETS,
  computeImageMotionTransform,
  getMotionPresetDefaults,
  isMotionEngine2Preset,
  resolveMotionEngineConfig,
} from '../src/components/MotionCanvasRenderer';
import {
  AUTO_FIT_MODE_OPTIONS,
  PROGRESSIVE_STYLE_OPTIONS,
  TEXT_ANIMATION_2_OPTIONS,
  TEXT_EXIT_ANIMATION_OPTIONS,
  TYPOGRAPHY_STYLE_LIBRARY,
  resolveEasingCss,
} from '../src/utils/typographyLibrary';
import {
  DEFAULT_TYPOGRAPHY,
  applyTextTransform,
  computeDynamicLayout,
  computeTwoLineGroupLayout,
  generateSlidesFromLyrics,
  resolveDesignResolution,
} from '../src/utils/dynamicLyrics';
import {
  exportThemeToJson,
  parseImportedThemesJson,
} from '../src/utils/themePortability';
import { BUILT_IN_WORSHIP_THEMES } from '../src/utils/worshipThemes';
import type { WorshipTheme } from '../src/types';

describe('Motion & Typography Engine 2.0', () => {
  it('defines all 8 unique Motion Engine 2.0 presets (including Motion Gambar) with independent defaults and clamping', () => {
    const ids = MOTION_ENGINE_PRESETS.map((p) => p.id);
    expect(ids).toEqual([
      'prism_immersive',
      'fluid_dimension',
      'kinetic_editorial',
      'monolith_architecture',
      'heavenly_atmosphere',
      'aurora_flow',
      'abstract_luxury',
      'image_motion',
    ]);

    for (const id of ids) {
      expect(isMotionEngine2Preset(id)).toBe(true);
      const defaults = getMotionPresetDefaults(id);
      expect(defaults.speed).toBeGreaterThan(0);
      expect(defaults.primaryColor).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(defaults.secondaryColor).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(defaults.accentColor).toMatch(/^#[0-9a-fA-F]{6}$/);
    }

    expect(isMotionEngine2Preset('fire_rays')).toBe(false);

    const clamped = resolveMotionEngineConfig('prism_immersive', {
      speed: 99,
      intensity: -5,
      brightness: 0.01,
      opacity: 4,
      direction: 'reverse',
      quality: 'low',
      baseMediaType: 'video',
      baseMediaUrl: 'persistent-media://local-worship-loop.webm',
      imageMotionStyle: 'float_parallax',
      canvasOverlayOpacity: 0.55,
    });
    expect(clamped.speed).toBe(3.0);
    expect(clamped.intensity).toBe(0.1);
    expect(clamped.brightness).toBe(0.3);
    expect(clamped.opacity).toBe(1.0);
    expect(clamped.direction).toBe('reverse');
    expect(clamped.quality).toBe('low');
    expect(clamped.baseMediaType).toBe('video');
    expect(clamped.baseMediaUrl).toBe('persistent-media://local-worship-loop.webm');
    expect(clamped.imageMotionStyle).toBe('float_parallax');
    expect(clamped.canvasOverlayOpacity).toBe(0.55);

    expect(IMAGE_MOTION_STYLE_OPTIONS).toHaveLength(6);
    for (const st of IMAGE_MOTION_STYLE_OPTIONS) {
      const tf = computeImageMotionTransform(3.2, st.id, 1.1, 'normal');
      expect(tf).toContain('translate3d(');
      expect(tf).toContain('scale(');
    }

    const mediaMotionTheme: WorshipTheme = {
      ...BUILT_IN_WORSHIP_THEMES.find((t) => t.id === 'theme-v2-image-motion')!,
      motionConfig: {
        ...getMotionPresetDefaults('image_motion'),
        baseMediaType: 'image',
        baseMediaUrl: 'persistent-media://custom-church-photo.webp',
        imageMotionStyle: 'pan_drift',
        canvasOverlayOpacity: 0.15,
      },
    };
    const [reimported] = parseImportedThemesJson(exportThemeToJson(mediaMotionTheme));
    expect(reimported.motionPreset).toBe('image_motion');
    expect(reimported.motionConfig?.baseMediaType).toBe('image');
    expect(reimported.motionConfig?.baseMediaUrl).toBe('persistent-media://custom-church-photo.webp');
    expect(reimported.motionConfig?.imageMotionStyle).toBe('pan_drift');
    expect(reimported.motionConfig?.canvasOverlayOpacity).toBe(0.15);
  });

  it('provides 10 independent Typography Styles that never touch background properties', () => {
    expect(TYPOGRAPHY_STYLE_LIBRARY).toHaveLength(10);
    const ids = TYPOGRAPHY_STYLE_LIBRARY.map((s) => s.id);
    expect(ids).toEqual([
      'editorial_bold',
      'cinematic',
      'swiss_modern',
      'elegant_worship',
      'kinetic',
      'minimal_clean',
      'progressive_lyrics',
      'luxury_serif',
      'modern_geometric',
      'oversized',
    ]);

    for (const style of TYPOGRAPHY_STYLE_LIBRARY) {
      expect(style.patch.fontFamily).toBeTruthy();
      expect((style.patch as Record<string, unknown>).motionPreset).toBeUndefined();
      expect((style.patch as Record<string, unknown>).backgroundType).toBeUndefined();
    }
  });

  it('registers all 17 Engine 2.0 entrance animations, 7 exit options, 6 progressive styles, and 6 auto fit modes', () => {
    const nonNoneEntrance = TEXT_ANIMATION_2_OPTIONS.filter((a) => a.id !== 'none');
    expect(nonNoneEntrance).toHaveLength(17);
    expect(TEXT_EXIT_ANIMATION_OPTIONS).toHaveLength(7);
    expect(PROGRESSIVE_STYLE_OPTIONS).toHaveLength(6);
    expect(AUTO_FIT_MODE_OPTIONS).toHaveLength(6);
    expect(resolveEasingCss('cinematic')).toContain('cubic-bezier');
    expect(resolveEasingCss('linear')).toBe('linear');
  });

  it('enforces strict Font Size Lock (fixed mode) without silently shrinking across slides or long lines', () => {
    const lockedTyp = {
      ...DEFAULT_TYPOGRAPHY,
      fontFamily: 'Montserrat',
      fontWeight: 800,
      maxFontSize: 132,
      manualFontSize: 132,
      lockFontSize: true,
      autoFitMode: 'fixed' as const,
      textScalingMode: 'fixed' as const,
    };

    const shortRes = computeDynamicLayout('YESUS RAJA', lockedTyp, 1920, 1080);
    const longRes = computeDynamicLayout(
      'KAU ALLAH YANG BESAR YANG MEMBUAT MUJIZAT DALAM HIDUPKU SETIAP HARI',
      lockedTyp,
      1920,
      1080
    );

    expect(shortRes.fontSize).toBe(132);
    expect(longRes.fontSize).toBe(132);

    // Even at extreme 260px on a huge paragraph, strict lock keeps exact size and raises overflow warning
    const hugeLocked = computeDynamicLayout(
      'BARIS SATU YANG SANGAT PANJANG\nBARIS DUA YANG SANGAT PANJANG\nBARIS TIGA YANG SANGAT PANJANG\nBARIS EMPAT YANG SANGAT PANJANG',
      { ...lockedTyp, maxFontSize: 260, manualFontSize: 260 },
      1920,
      1080
    );
    expect(hugeLocked.fontSize).toBe(260);
    expect(hugeLocked.overflowsMinFont).toBe(true);
  });

  it('supports all 6 Auto Fit modes, textTransform, and projector resolutions (1920x1080, 1600x900, 1366x768, 1280x720, 4:3)', () => {
    expect(resolveDesignResolution('1920x1080').width).toBe(1920);
    expect(resolveDesignResolution('1600x900').width).toBe(1920);
    expect(resolveDesignResolution('1280x720').width).toBe(1920);
    expect(resolveDesignResolution('1366x768').height).toBe(1080);
    expect(resolveDesignResolution('1440x1080').width).toBe(1440);
    expect(resolveDesignResolution('4:3').width).toBe(1440);

    expect(applyTextTransform('Ku tahu Tuhan', { textTransform: 'uppercase', uppercaseLyrics: false })).toBe('KU TAHU TUHAN');
    expect(applyTextTransform('Ku Tahu Tuhan', { textTransform: 'lowercase', uppercaseLyrics: true })).toBe('ku tahu tuhan');
    expect(applyTextTransform('ku tahu tuhan', { textTransform: 'capitalize', uppercaseLyrics: false })).toBe('Ku Tahu Tuhan');
    expect(applyTextTransform('Ku Tahu Tuhan', { textTransform: 'none', uppercaseLyrics: true })).toBe('Ku Tahu Tuhan');

    for (const mode of ['manual', 'fit_width', 'fit_height', 'fit_screen', 'fit_stanza', 'fixed'] as const) {
      const res = computeDynamicLayout(
        'Kasih setia Tuhan',
        {
          ...DEFAULT_TYPOGRAPHY,
          autoFitMode: mode,
          textScalingMode: mode === 'fit_screen' ? 'fill' : mode === 'fixed' ? 'fixed' : 'consistent',
          lockFontSize: mode === 'fixed',
          maxFontSize: 160,
          manualFontSize: mode === 'fixed' || mode === 'manual' ? 110 : null,
        },
        1920,
        1080
      );
      expect(res.fontSize).toBeGreaterThanOrEqual(44);
      expect(res.fontSize).toBeLessThanOrEqual(300);
    }
  });

  it('keeps identical font size across both lines in Progressive Line mode & generates 1-line, 2-line, and progressive slides', () => {
    const lyrics = 'Ku tahu Tuhan\npasti buka jalan\nBagi setiap orang\nyang percaya pada-Nya';
    expect(generateSlidesFromLyrics(lyrics, 'single_line')).toHaveLength(4);
    expect(generateSlidesFromLyrics(lyrics, 'double_line')).toHaveLength(2);
    const progSlides = generateSlidesFromLyrics(lyrics, 'progressive');
    expect(progSlides).toHaveLength(4);
    expect(progSlides[0].text).toBe('Ku tahu Tuhan');
    expect(progSlides[0].nextLinePreview).toBe('pasti buka jalan');

    const group = computeTwoLineGroupLayout(
      'Ku tahu Tuhan',
      'pasti buka jalan bagi setiap umat yang berharap kepada-Nya',
      {
        ...DEFAULT_TYPOGRAPHY,
        maxFontSize: 108,
        manualFontSize: 108,
        autoFitMode: 'fit_stanza',
      },
      1920,
      1080
    );
    expect(group.fontSize).toBeGreaterThanOrEqual(44);
    expect(group.line1Lines.length).toBeGreaterThanOrEqual(1);
    expect(group.line2Lines.length).toBeGreaterThanOrEqual(1);
    expect(group.line1SlotHeightPx).toBeGreaterThan(0);
    expect(group.line2SlotHeightPx).toBeGreaterThan(0);
  });

  it('preserves all Engine 2.0 fields in backward-compatible JSON format and migrates legacy v1 JSON cleanly', () => {
    const v2Themes = BUILT_IN_WORSHIP_THEMES.filter((t) => t.id.startsWith('theme-v2-'));
    expect(v2Themes).toHaveLength(8);

    const customTheme: WorshipTheme = {
      ...v2Themes[0],
      id: 'theme-v2-custom-roundtrip',
      name: 'Studio Prism Custom 2.0',
      motionConfig: {
        speed: 1.45,
        intensity: 1.3,
        brightness: 1.1,
        opacity: 0.92,
        primaryColor: '#0B1026',
        secondaryColor: '#7C3AED',
        accentColor: '#22D3EE',
        direction: 'left',
        particleDensity: 1.15,
        lighting: 1.25,
        quality: 'medium',
      },
      typography: {
        ...v2Themes[0].typography,
        maxFontSize: 240,
        manualFontSize: 240,
        lockFontSize: true,
        autoFitMode: 'fixed',
        progressiveStyle: 'mask',
        textGlow: true,
        textGlowColor: '#38BDF8',
        textGlowIntensity: 0.7,
        textOpacity: 0.95,
        textTransform: 'capitalize',
        lineSpacingPx: 24,
        offsetX: -5,
        offsetY: 8,
        textAnimation: 'char_stagger',
        textExitAnimation: 'blur_out',
        textAnimationDelayMs: 120,
        textAnimationEasing: 'cinematic',
        textAnimationStaggerMs: 40,
        textAnimationDistancePx: 52,
        textAnimationBlurPx: 12,
        textAnimationScale: 0.85,
        performanceMode: 'low',
      },
    };

    const exported = exportThemeToJson(customTheme);
    const parsedRaw = JSON.parse(exported);
    expect(parsedRaw.format).toBe('gendev_worship_theme_pack');
    expect(parsedRaw.version).toBe(1);

    const [restored] = parseImportedThemesJson(exported);
    expect(restored.motionPreset).toBe('prism_immersive');
    expect(restored.motionConfig?.speed).toBe(1.45);
    expect(restored.motionConfig?.direction).toBe('left');
    expect(restored.motionConfig?.quality).toBe('medium');
    expect(restored.typography.maxFontSize).toBe(240);
    expect(restored.typography.autoFitMode).toBe('fixed');
    expect(restored.typography.progressiveStyle).toBe('mask');
    expect(restored.typography.textGlow).toBe(true);
    expect(restored.typography.textGlowColor).toBe('#38BDF8');
    expect(restored.typography.textTransform).toBe('capitalize');
    expect(restored.typography.lineSpacingPx).toBe(24);
    expect(restored.typography.offsetX).toBe(-5);
    expect(restored.typography.offsetY).toBe(8);
    expect(restored.typography.textAnimation).toBe('char_stagger');
    expect(restored.typography.textExitAnimation).toBe('blur_out');
    expect(restored.typography.performanceMode).toBe('low');

    // Legacy v1 JSON without any 2.0 fields must still import cleanly with safe defaults
    const legacyV1Json = JSON.stringify({
      format: 'gendev_worship_theme_pack',
      version: 1,
      exportedAt: '2025-12-01T00:00:00.000Z',
      themes: [
        {
          id: 'legacy-1',
          name: 'Legacy Sanctuary',
          backgroundType: 'motion',
          motionPreset: 'fire_rays',
          typography: {
            fontFamily: 'Montserrat',
            fontWeight: 700,
            maxFontSize: 88,
            minFontSize: 44,
            textColor: '#FFFFFF',
            displayMode: 'double_line',
          },
        },
      ],
    });
    const [migrated] = parseImportedThemesJson(legacyV1Json);
    expect(migrated.name).toBe('Legacy Sanctuary');
    expect(migrated.motionPreset).toBe('fire_rays');
    expect(migrated.typography.autoFitMode).toBe('fit_stanza');
    expect(migrated.typography.progressiveStyle).toBe('top_to_bottom');
  });
});
