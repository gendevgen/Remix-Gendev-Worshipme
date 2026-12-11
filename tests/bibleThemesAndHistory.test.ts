import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { createAppServer } from '../server';
import { computeBibleSlideLayout } from '../src/utils/dynamicLyrics';
import {
  BUILT_IN_BIBLE_THEMES,
  DEFAULT_BIBLE_TYPOGRAPHY,
  getBibleThemeById,
  mergeWithBuiltInBibleThemes,
} from '../src/utils/worshipThemes';
import type { BibleThemePreset, SlideContent } from '../src/types';

describe('Bible Full-Screen Layout & Uniform Passage Sizing', () => {
  const shortVerse: SlideContent = {
    id: 'slide-short',
    text: '15. supaya setiap orang yang percaya kepada-Nya beroleh hidup yang kekal.',
    lines: ['15. supaya setiap orang yang percaya kepada-Nya beroleh hidup yang kekal.'],
    reference: 'Yohanes 3:15 (TB)',
    sectionType: 'scripture',
    label: 'Yohanes 3:15',
  };

  const longVerse: SlideContent = {
    id: 'slide-long',
    text: '16. Karena begitu besar kasih Allah akan dunia ini, sehingga Ia telah mengaruniakan Anak-Nya yang tunggal, supaya setiap orang yang percaya kepada-Nya tidak binasa, melainkan beroleh hidup yang kekal.',
    lines: [
      '16. Karena begitu besar kasih Allah akan dunia ini, sehingga Ia telah mengaruniakan Anak-Nya yang tunggal, supaya setiap orang yang percaya kepada-Nya tidak binasa, melainkan beroleh hidup yang kekal.',
    ],
    reference: 'Yohanes 3:16 (TB)',
    sectionType: 'scripture',
    label: 'Yohanes 3:16',
  };

  it('wraps Bible verses across full 1920x1080 safe width without narrow 40-char wrapping', () => {
    const wideLayout = computeBibleSlideLayout(
      longVerse,
      [longVerse],
      {
        ...DEFAULT_BIBLE_TYPOGRAPHY,
        sizingMode: 'manual',
        fontSize: 60,
        manualFontSize: 60,
        lockFontSize: true,
        safeAreaPaddingPct: 4,
      },
      1920,
      1080
    );

    expect(wideLayout.lines.length).toBeLessThanOrEqual(5);
    expect(wideLayout.lines.some((line) => line.length > 42)).toBe(true);
    expect(wideLayout.overflowsMinFont).toBe(false);

    const largeLayout = computeBibleSlideLayout(
      longVerse,
      [longVerse],
      {
        ...DEFAULT_BIBLE_TYPOGRAPHY,
        sizingMode: 'uniform',
        fontSize: 96,
        manualFontSize: 96,
        lockFontSize: true,
        safeAreaPaddingPct: 4,
      },
      1920,
      1080
    );

    expect(largeLayout.fontSize).toBeGreaterThanOrEqual(80);
    expect(largeLayout.overflowsMinFont).toBe(false);
    expect(largeLayout.lines.join(' ')).toBe(longVerse.text);
  });

  it('scales font size up to fill the screen in autofit mode', () => {
    const autoFitShort = computeBibleSlideLayout(
      shortVerse,
      [shortVerse],
      {
        ...DEFAULT_BIBLE_TYPOGRAPHY,
        sizingMode: 'autofit',
        autoFitFullScreen: true,
        lockFontSize: false,
        safeAreaPaddingPct: 4,
      },
      1920,
      1080
    );

    expect(autoFitShort.fontSize).toBeGreaterThanOrEqual(120);
    expect(autoFitShort.overflowsMinFont).toBe(false);
  });

  it('keeps font size strictly identical across short and long peer verses when lockFontSize is enabled', () => {
    const passage = [shortVerse, longVerse];
    const lockedCfg = {
      ...DEFAULT_BIBLE_TYPOGRAPHY,
      sizingMode: 'uniform' as const,
      lockFontSize: true,
      fontSize: 112,
      manualFontSize: 112,
      safeAreaPaddingPct: 5,
    };

    const shortFit = computeBibleSlideLayout(shortVerse, passage, lockedCfg, 1920, 1080);
    const longFit = computeBibleSlideLayout(longVerse, passage, lockedCfg, 1920, 1080);

    expect(shortFit.fontSize).toBe(longFit.fontSize);
    expect(shortFit.fontSize).toBeGreaterThanOrEqual(64);
    expect(longFit.overflowsMinFont).toBe(false);
  });
});

describe('Editable, Creatable & Resettable Bible Themes', () => {
  it('merges edited built-in overrides, includes custom themes, and restores defaults on reset', () => {
    const basePreset = BUILT_IN_BIBLE_THEMES[0];
    const editedOverride: BibleThemePreset = {
      ...basePreset,
      name: 'Samudra Edit Paskah',
      config: {
        ...basePreset.config,
        fontFamily: 'Cinzel',
        sizingMode: 'autofit',
        autoFitFullScreen: true,
        safeAreaPaddingPct: 3,
      },
    };
    const customCreated: BibleThemePreset = {
      id: 'bible-theme-custom-uji',
      name: 'Tema Mimbar Kustom',
      description: 'Tema Alkitab baru buatan operator',
      previewGradient: 'linear-gradient(135deg, #090d16 0%, #1e293b 100%)',
      isBuiltIn: false,
      config: {
        ...DEFAULT_BIBLE_TYPOGRAPHY,
        themeId: 'bible-theme-custom-uji',
        fontFamily: 'Montserrat',
        sizingMode: 'uniform',
      },
    };

    const merged = mergeWithBuiltInBibleThemes([editedOverride, customCreated]);
    expect(merged).toHaveLength(BUILT_IN_BIBLE_THEMES.length + 1);

    const updatedBuiltIn = getBibleThemeById(merged, basePreset.id);
    expect(updatedBuiltIn?.isBuiltIn).toBe(true);
    expect(updatedBuiltIn?.name).toBe('Samudra Edit Paskah');
    expect(updatedBuiltIn?.config.fontFamily).toBe('Cinzel');
    expect(updatedBuiltIn?.config.sizingMode).toBe('autofit');

    const addedCustom = getBibleThemeById(merged, 'bible-theme-custom-uji');
    expect(addedCustom?.isBuiltIn).toBe(false);
    expect(addedCustom?.config.fontFamily).toBe('Montserrat');

    // Removing the built-in override restores the original built-in preset
    const afterReset = mergeWithBuiltInBibleThemes([customCreated]);
    const restoredBuiltIn = getBibleThemeById(afterReset, basePreset.id);
    expect(restoredBuiltIn?.name).toBe(basePreset.name);
    expect(restoredBuiltIn?.config.fontFamily).toBe(basePreset.config.fontFamily);
  });
});

describe('Bible Search History API (Record, Deduplicate, Delete & Clear)', () => {
  let baseUrl = '';
  let closeServer: () => Promise<void>;

  beforeAll(async () => {
    const { httpServer, db } = await createAppServer({ dbPath: ':memory:', skipVite: true });
    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = httpServer.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
    closeServer = () =>
      new Promise<void>((resolve) => {
        httpServer.close(() => {
          db.close();
          resolve();
        });
      });
  });

  afterAll(async () => {
    if (closeServer) await closeServer();
  });

  async function api(path: string, init?: RequestInit) {
    const res = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
    const json = await res.json();
    return { status: res.status, json };
  }

  it('records, deduplicates case-insensitively, deletes one item, and clears all Bible history', async () => {
    await api('/api/bible/history', { method: 'DELETE' });

    const first = await api('/api/bible/history', {
      method: 'POST',
      body: JSON.stringify({
        versionId: 'tb-id',
        bookName: 'Yohanes',
        chapter: 3,
        verse: 16,
        queryText: 'Yohanes 3:16',
        historyType: 'reference',
        resultCount: 1,
      }),
    });
    expect(first.status).toBe(201);

    await new Promise((r) => setTimeout(r, 10));

    const second = await api('/api/bible/history', {
      method: 'POST',
      body: JSON.stringify({
        versionId: 'tb-id',
        bookName: 'Mazmur',
        chapter: 23,
        verse: 1,
        queryText: 'gembala',
        historyType: 'search',
        resultCount: 6,
      }),
    });
    expect(second.status).toBe(201);

    await new Promise((r) => setTimeout(r, 10));

    // Re-searching same query with different casing must deduplicate instead of creating duplicate row
    const duplicateCase = await api('/api/bible/history', {
      method: 'POST',
      body: JSON.stringify({
        versionId: 'tb-id',
        bookName: 'Yohanes',
        chapter: 3,
        verse: 16,
        queryText: 'yohanes 3:16',
        historyType: 'reference',
        resultCount: 1,
      }),
    });
    expect(duplicateCase.status).toBe(201);

    const list1 = await api('/api/bible/history');
    expect(list1.status).toBe(200);
    expect(list1.json).toHaveLength(2);
    // Newest first
    expect(list1.json[0].queryText).toBe('yohanes 3:16');
    expect(list1.json[0].historyType).toBe('reference');
    expect(list1.json[1].queryText).toBe('gembala');
    expect(list1.json[1].resultCount).toBe(6);

    // Delete single item
    const delOne = await api(`/api/bible/history/${encodeURIComponent(list1.json[0].id)}`, {
      method: 'DELETE',
    });
    expect(delOne.status).toBe(200);

    const list2 = await api('/api/bible/history');
    expect(list2.json).toHaveLength(1);
    expect(list2.json[0].queryText).toBe('gembala');

    // Clear all
    const clearAll = await api('/api/bible/history', { method: 'DELETE' });
    expect(clearAll.status).toBe(200);

    const list3 = await api('/api/bible/history');
    expect(list3.json).toEqual([]);
  });
});
