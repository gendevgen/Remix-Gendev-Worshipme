import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Columns2,
  FileUp,
  History,
  ListPlus,
  Loader2,
  Play,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '@/src/services/api';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import {
  BIBLE_BOOKS,
  formatIndonesianBibleRefVerbose,
  parseIndonesianBibleVoiceQuery,
} from '@/src/utils/bibleEngine';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/src/components/ui/controls';
import { Input, Textarea } from '@/src/components/ui/input';
import type {
  BibleBookmark,
  BibleHistoryItem,
  BibleImportValidationReport,
  BibleVerse,
  BibleVersion,
  PlaylistItem,
} from '@/src/types';

export function BibleVoicePage() {
  const { sendPlaylistItemToPreview, sendItemDirectlyToLive, addToPlaylist, settings, notify } = useWorshipStore();

  const [versions, setVersions] = useState<BibleVersion[]>([]);
  const [selectedVersionId, setSelectedVersionId] = useState('tb-id');
  const [testamentFilter, setTestamentFilter] = useState<'ALL' | 'OT' | 'NT'>('ALL');
  const [selectedBook, setSelectedBook] = useState('Yohanes');
  const [selectedChapter, setSelectedChapter] = useState(3);
  const [verseStartInput, setVerseStartInput] = useState('');
  const [verseEndInput, setVerseEndInput] = useState('');
  const [verses, setVerses] = useState<BibleVerse[]>([]);
  const [chapterLoading, setChapterLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<BibleVerse[] | null>(null);
  const [searchLabel, setSearchLabel] = useState<string | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const bibleSearchSeqRef = useRef(0);

  const parsedQuickRef = useMemo(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return null;
    const parsed = parseIndonesianBibleVoiceQuery(trimmed);
    if (parsed.intent === 'reference' && parsed.bookName && parsed.chapter) {
      return {
        parsed,
        verbose: formatIndonesianBibleRefVerbose(parsed),
      };
    }
    return null;
  }, [searchQuery]);

  // Compare, Bookmarks, History
  const [compareData, setCompareData] = useState<Array<BibleVerse & { versionName: string }>>([]);
  const [bookmarks, setBookmarks] = useState<BibleBookmark[]>([]);
  const [history, setHistory] = useState<BibleHistoryItem[]>([]);
  const [activeTab, setActiveTab] = useState<'reader' | 'bookmarks' | 'history'>('reader');

  // Bible Import Wizard
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [importFilename, setImportFilename] = useState('');
  const [importContent, setImportContent] = useState('');
  const [importReport, setImportReport] = useState<BibleImportValidationReport | null>(null);
  const [importMeta, setImportMeta] = useState({
    code: '',
    name: '',
    language: 'Indonesia',
    copyright: '',
    sourceInfo: '',
  });

  const loadVersions = useCallback(async () => {
    const list = await api.getBibleVersions();
    setVersions(list);
    const def = list.find((v) => v.isDefault) ?? list[0];
    if (def) setSelectedVersionId((prev) => (list.some((v) => v.id === prev) ? prev : def.id));
  }, []);

  const refreshHistory = useCallback(() => {
    void api.getBibleHistory().then(setHistory).catch(() => {});
  }, []);

  const loadChapterVerses = useCallback(async () => {
    setChapterLoading(true);
    try {
      const list = await api.getBibleVerses(selectedVersionId, selectedBook, selectedChapter);
      setVerses(list);
      if (list.length > 0) {
        void api
          .recordBibleHistory({
            versionId: selectedVersionId,
            bookName: selectedBook,
            chapter: selectedChapter,
            verse: list[0].verse,
            historyType: 'read',
          })
          .then(refreshHistory);
      }
    } finally {
      setChapterLoading(false);
    }
  }, [refreshHistory, selectedBook, selectedChapter, selectedVersionId]);

  useEffect(() => {
    void loadVersions();
    api.getBibleBookmarks().then(setBookmarks).catch(() => {});
    refreshHistory();
  }, [loadVersions, refreshHistory]);

  useEffect(() => {
    void loadChapterVerses();
  }, [loadChapterVerses]);

  const buildVersesPlaylistItem = (list: BibleVerse[], customTitle?: string): PlaylistItem => {
    const first = list[0];
    const last = list[list.length - 1];
    const vCode = first?.versionCode || 'TB';
    let autoTitle = `${first.bookName} ${first.chapter}:${first.verse} (${vCode})`;
    if (list.length > 1) {
      const uniqueBooks = new Set(list.map((x) => x.bookName));
      if (uniqueBooks.size === 1) {
        autoTitle =
          first.chapter === last.chapter
            ? `${first.bookName} ${first.chapter}:${first.verse}-${last.verse} (${vCode})`
            : `${first.bookName} Pasal ${first.chapter}-${last.chapter} (${vCode})`;
      } else {
        autoTitle = `${first.bookName} ${first.chapter}:${first.verse} +${list.length - 1} ayat (${vCode})`;
      }
    }
    return {
      id: `bible-set-${first.versionId}-${first.bookNumber}-${first.chapter}-${first.verse}-${Date.now()}`,
      type: 'bible',
      title: customTitle || autoTitle,
      subtitle: `${list.length} ayat · ${vCode}`,
      backgroundUrl: '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg',
      backgroundType: 'image',
      slides: list.map((v) => {
        const ref = `${v.bookName} ${v.chapter}:${v.verse}`;
        return {
          id: `slide-${v.id}`,
          label: ref,
          sectionType: 'scripture' as const,
          text: settings.bible.showVerseNumbers ? `${v.verse}. ${v.text}` : v.text,
          lines: [v.text],
          reference: ref,
          bibleVersion: settings.bible.showVersionOnProjector ? v.versionCode || 'TB' : undefined,
        };
      }),
    };
  };

  const handleProjectVerse = (v: BibleVerse, mode: 'preview' | 'live' | 'playlist') => {
    const item = buildVersesPlaylistItem([v]);
    if (mode === 'preview') sendPlaylistItemToPreview(item, 0);
    else if (mode === 'live') void sendItemDirectlyToLive(item, 0);
    else void addToPlaylist(item);
  };

  const handleProjectVerseList = (list: BibleVerse[], mode: 'preview' | 'live' | 'playlist', title?: string) => {
    if (list.length === 0) return;
    const item = buildVersesPlaylistItem(list, title);
    if (mode === 'preview') {
      sendPlaylistItemToPreview(item, 0);
      notify(`${list.length} ayat dimuat ke Preview.`);
    } else if (mode === 'live') {
      void sendItemDirectlyToLive(item, 0);
      notify(`${list.length} ayat ditayangkan ke Live Proyektor.`);
    } else {
      void addToPlaylist(item);
    }
  };

  // Fast debounced auto-search for both shorthand references ("maz 1 1-10") and offline keyword queries
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      bibleSearchSeqRef.current += 1;
      setSearchResults(null);
      setSearchLabel(null);
      return;
    }
    if (!parsedQuickRef && trimmed.length < 2) return;
    const seq = ++bibleSearchSeqRef.current;
    const delay = parsedQuickRef ? 180 : 280;
    const timer = window.setTimeout(async () => {
      setSearchLoading(true);
      try {
        const res = await api.searchBible(trimmed, selectedVersionId);
        if (seq !== bibleSearchSeqRef.current) return;
        setSearchResults(res);
        setSearchLabel(parsedQuickRef?.verbose || `Hasil "${trimmed}"`);
        if (parsedQuickRef?.parsed.bookName) setSelectedBook(parsedQuickRef.parsed.bookName);
        if (parsedQuickRef?.parsed.chapter) setSelectedChapter(parsedQuickRef.parsed.chapter);
      } catch {
        // Ignore transient typing lookup errors
      } finally {
        if (seq === bibleSearchSeqRef.current) setSearchLoading(false);
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [parsedQuickRef, searchQuery, selectedVersionId]);

  const handleSearchBible = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const seq = ++bibleSearchSeqRef.current;
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults(null);
      setSearchLabel(null);
      return;
    }
    setSearchLoading(true);
    try {
      const res = await api.searchBible(trimmed, selectedVersionId);
      if (seq !== bibleSearchSeqRef.current) return;
      setSearchResults(res);
      setSearchLabel(parsedQuickRef?.verbose || trimmed);
      if (parsedQuickRef?.parsed.bookName) setSelectedBook(parsedQuickRef.parsed.bookName);
      if (parsedQuickRef?.parsed.chapter) setSelectedChapter(parsedQuickRef.parsed.chapter);
      void api
        .recordBibleHistory({
          versionId: selectedVersionId,
          bookName: res[0]?.bookName || parsedQuickRef?.parsed.bookName || selectedBook,
          chapter: res[0]?.chapter || parsedQuickRef?.parsed.chapter || selectedChapter,
          verse: res[0]?.verse || parsedQuickRef?.parsed.verse || 1,
          queryText: trimmed,
          historyType: parsedQuickRef ? 'reference' : 'search',
          resultCount: res.length,
        })
        .then(refreshHistory);
      if (res.length > 0) {
        sendPlaylistItemToPreview(buildVersesPlaylistItem(res), 0);
        notify(`Ditemukan ${res.length} ayat untuk "${parsedQuickRef?.verbose || trimmed}".`);
      } else {
        notify(`Ayat atau kata kunci "${trimmed}" tidak ditemukan.`);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mencari ayat');
    } finally {
      if (seq === bibleSearchSeqRef.current) setSearchLoading(false);
    }
  };

  const handleBookmarkVerse = async (v: BibleVerse) => {
    await api.addBibleBookmark({
      versionId: v.versionId,
      bookName: v.bookName,
      chapter: v.chapter,
      verse: v.verse,
      highlightColor: '#7c3aed',
      note: 'Ditandai untuk ibadah',
    });
    const updated = await api.getBibleBookmarks();
    setBookmarks(updated);
    notify(`Bookmark ditambahkan: ${v.bookName} ${v.chapter}:${v.verse}`);
  };

  // Bible Import Wizard Handlers
  const handlePickImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFilename(file.name);
    const reader = new FileReader();
    reader.onload = async () => {
      const content = String(reader.result || '');
      setImportContent(content);
      try {
        const report = await api.validateBibleImport(file.name, content);
        setImportReport(report);
        setWizardStep(2);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Gagal membaca file Alkitab');
      }
    };
    reader.readAsText(file);
  };

  const handleValidateRawContent = async () => {
    if (!importContent.trim()) return;
    const report = await api.validateBibleImport(importFilename || 'manual_tb.txt', importContent);
    setImportReport(report);
    setWizardStep(2);
  };

  const handleCommitImport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.commitBibleImport({
        filename: importFilename || 'custom.txt',
        content: importContent,
        ...importMeta,
      });
      notify(`Berhasil mengimpor ${res.importedVerses} ayat (${importMeta.code}).`);
      setWizardOpen(false);
      setWizardStep(1);
      await loadVersions();
      setSelectedVersionId(res.versionId);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan impor Alkitab');
    }
  };

  const filteredBooks = BIBLE_BOOKS.filter((b) => testamentFilter === 'ALL' || b.testament === testamentFilter);
  const activeBookMeta = BIBLE_BOOKS.find((b) => b.nameId === selectedBook) ?? BIBLE_BOOKS[42];
  const parsedVStart = Number(verseStartInput);
  const parsedVEnd = Number(verseEndInput);
  const hasVerseRangeFilter = !searchResults && (parsedVStart > 0 || parsedVEnd > 0);
  const displayedVerses = useMemo(() => {
    if (searchResults) return searchResults;
    if (!hasVerseRangeFilter) return verses;
    const minV = parsedVStart > 0 ? parsedVStart : 1;
    const maxV = parsedVEnd > 0 ? Math.max(minV, parsedVEnd) : verses.length || 200;
    return verses.filter((v) => v.verse >= minV && v.verse <= maxV);
  }, [hasVerseRangeFilter, parsedVEnd, parsedVStart, searchResults, verses]);
  const selectCls =
    'h-9 rounded-full border border-violet-400/25 bg-[#0D0822]/90 text-white px-3.5 text-xs outline-none focus:border-violet-400';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 gw-glass-panel rounded-2xl px-5 py-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-white">
            Alkitab Multiversi Offline
          </h1>
          <p className="text-xs text-violet-200/75 mt-0.5">
            Terjemahan Baru (TB) 66 Kitab lengkap 31.102 ayat full offline · Pencarian cepat kata kunci &amp; rentang ayat
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedVersionId}
            onChange={(e) => setSelectedVersionId(e.target.value)}
            className={`${selectCls} text-sm`}
          >
            {versions.map((v) => (
              <option key={v.id} value={v.id} className="bg-[#140E2C]">
                {v.code} — {v.name} ({v.verseCount} ayat tersimpan)
              </option>
            ))}
          </select>

          <Button variant="outline" onClick={() => setWizardOpen(true)}>
            <FileUp className="h-4 w-4 text-violet-300" /> Import Alkitab
          </Button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-full bg-[#120B2B]/80 w-fit border border-violet-400/20">
        {(
          [
            ['reader', 'Alkitab TB Offline', BookOpen],
            ['bookmarks', `Bookmark (${bookmarks.length})`, Bookmark],
            ['history', 'Riwayat Baca', History],
          ] as const
        ).map(([tabKey, label, Icon]) => (
          <button
            key={tabKey}
            onClick={() => setActiveTab(tabKey)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
              activeTab === tabKey
                ? 'gw-pill-active text-white'
                : 'text-violet-200/75 hover:text-white hover:bg-violet-500/15'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: BIBLE READER */}
      {activeTab === 'reader' && (
        <div className="space-y-4">
          <form onSubmit={handleSearchBible} className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="h-4 w-4 text-violet-300/70 absolute left-3.5 top-2.5" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder='Ketik cepat: "maz 1 1-10", "yoh 3 16", "yoh 1-10", atau kata kunci...'
                className="pl-9 pr-8"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchResults(null);
                    setSearchLabel(null);
                  }}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-2.5 text-violet-300/75 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <Button type="submit" disabled={searchLoading} className="whitespace-nowrap">
              {searchLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              Cari Ayat
            </Button>
            {searchResults && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSearchResults(null);
                  setSearchLabel(null);
                  setSearchQuery('');
                }}
              >
                Reset
              </Button>
            )}
          </form>

          {parsedQuickRef && (
            <div className="rounded-xl border border-violet-400/35 bg-violet-950/40 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-violet-100">
                Pencarian Cepat Terdeteksi:{' '}
                <strong className="font-semibold text-violet-300">
                  {parsedQuickRef.verbose}
                </strong>
                {searchLoading ? ' · Memuat ayat...' : ' · Tekan Enter untuk kirim ke Preview'}
              </span>
              {searchResults && searchResults.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="live"
                  className="h-7 text-[11px]"
                  onClick={() => handleProjectVerseList(searchResults, 'live', parsedQuickRef.verbose)}
                >
                  <Send className="h-3 w-3" /> Tayangkan {parsedQuickRef.verbose}
                </Button>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Book & Chapter Selector */}
            <Card className="lg:col-span-4">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-sm">Navigasi 66 Kitab &amp; Pasal</CardTitle>
                  <div className="flex gap-1">
                    {(['ALL', 'OT', 'NT'] as const).map((tf) => (
                      <button
                        key={tf}
                        onClick={() => setTestamentFilter(tf)}
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium cursor-pointer transition-all ${
                          testamentFilter === tf
                            ? 'gw-pill-active text-white'
                            : 'text-violet-200/70 hover:text-white'
                        }`}
                      >
                        {tf === 'ALL' ? 'Semua' : tf === 'OT' ? 'PL' : 'PB'}
                      </button>
                    ))}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-2 gap-1.5 max-h-[260px] overflow-y-auto pr-1">
                  {filteredBooks.map((b) => (
                    <button
                      key={b.number}
                      onClick={() => {
                        setSelectedBook(b.nameId);
                        setSelectedChapter(1);
                        setVerseStartInput('');
                        setVerseEndInput('');
                        setSearchResults(null);
                        setSearchLabel(null);
                      }}
                      className={`text-left px-2.5 py-1.5 rounded-xl text-xs truncate transition-all cursor-pointer ${
                        selectedBook === b.nameId
                          ? 'gw-pill-active text-white font-medium'
                          : 'bg-[#0D0822]/80 border border-violet-400/15 text-violet-100 hover:border-violet-400/45'
                      }`}
                    >
                      {b.nameId}
                    </button>
                  ))}
                </div>

                <div className="border-t border-violet-400/15 pt-3">
                  <p className="text-xs text-violet-200/75 mb-2">Pasal ({activeBookMeta.nameId})</p>
                  <div className="grid grid-cols-6 gap-1 max-h-[150px] overflow-y-auto">
                    {Array.from({ length: activeBookMeta.chapters }, (_, i) => i + 1).map((ch) => (
                      <button
                        key={ch}
                        onClick={() => {
                          setSelectedChapter(ch);
                          setVerseStartInput('');
                          setVerseEndInput('');
                          setSearchResults(null);
                          setSearchLabel(null);
                        }}
                        className={`h-7 rounded-lg text-xs font-mono transition-all cursor-pointer ${
                          selectedChapter === ch && !searchResults
                            ? 'gw-pill-active text-white font-semibold'
                            : 'bg-[#0D0822]/80 border border-violet-400/15 text-violet-200/75 hover:border-violet-400/45 hover:text-white'
                        }`}
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t border-violet-400/15 pt-3">
                  <p className="text-xs text-violet-200/75 mb-2">Rentang Ayat (Opsional, mis. 1 - 10)</p>
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      min={1}
                      max={verses.length || 176}
                      value={verseStartInput}
                      onChange={(e) => {
                        setVerseStartInput(e.target.value);
                        setSearchResults(null);
                        setSearchLabel(null);
                      }}
                      placeholder="Ayat awal"
                      className="h-8 text-xs font-mono"
                    />
                    <span className="text-xs text-violet-300/70">-</span>
                    <Input
                      type="number"
                      min={1}
                      max={verses.length || 176}
                      value={verseEndInput}
                      onChange={(e) => {
                        setVerseEndInput(e.target.value);
                        setSearchResults(null);
                        setSearchLabel(null);
                      }}
                      placeholder="Ayat akhir"
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Verses Display + Batch Actions + Compare */}
            <Card className="lg:col-span-8">
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <CardTitle className="truncate">
                    {searchResults
                      ? `${searchLabel || 'Hasil Pencarian'} (${searchResults.length} ayat)`
                      : hasVerseRangeFilter
                      ? `${selectedBook} Pasal ${selectedChapter} Ayat ${parsedVStart > 0 ? parsedVStart : 1}-${parsedVEnd > 0 ? Math.max(parsedVStart || 1, parsedVEnd) : verses.length} (${displayedVerses.length} ayat)`
                      : `${selectedBook} Pasal ${selectedChapter} (${verses.length} ayat)`}
                  </CardTitle>
                  <CardDescription>
                    Klik Preview, Live, atau kirim seluruh hasil bacaan sekaligus ke Schedule
                  </CardDescription>
                </div>
                {displayedVerses.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleProjectVerseList(displayedVerses, 'preview')}
                    >
                      <Play className="h-3.5 w-3.5" /> Preview Semua
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleProjectVerseList(displayedVerses, 'playlist')}
                    >
                      <ListPlus className="h-3.5 w-3.5" /> + Schedule
                    </Button>
                    <Button
                      size="sm"
                      variant="live"
                      onClick={() => handleProjectVerseList(displayedVerses, 'live')}
                    >
                      <Send className="h-3.5 w-3.5" /> Go Live
                    </Button>
                  </div>
                )}
              </CardHeader>
              <CardContent className="space-y-2.5 max-h-[540px] overflow-y-auto">
                {chapterLoading || searchLoading ? (
                  <div className="py-12 flex items-center justify-center gap-2 text-sm text-violet-200/75">
                    <Loader2 className="h-4 w-4 animate-spin text-violet-300" />
                    Memuat teks Alkitab Terjemahan Baru...
                  </div>
                ) : displayedVerses.length === 0 ? (
                  <div className="py-10 text-center space-y-2">
                    <p className="text-sm text-violet-200/75">
                      Tidak ada ayat yang ditemukan. Pastikan referensi kitab/pasal/ayat atau kata kunci benar.
                    </p>
                  </div>
                ) : (
                  displayedVerses.map((v) => (
                    <div
                      key={v.id}
                      className="rounded-xl border border-violet-400/20 bg-[#0D0822]/85 p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-display text-xs font-semibold text-violet-300">
                          {v.bookName} {v.chapter}:{v.verse} ({v.versionCode || 'TB'})
                        </span>
                        <div className="flex flex-wrap items-center gap-1">
                          <Button size="sm" variant="ghost" onClick={() => handleProjectVerse(v, 'preview')}>
                            <Play className="h-3.5 w-3.5" /> Preview
                          </Button>
                          <Button size="sm" variant="live" onClick={() => handleProjectVerse(v, 'live')}>
                            <Send className="h-3.5 w-3.5" /> Live
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              const comp = await api.compareBibleVerse(v.bookName, v.chapter, v.verse);
                              setCompareData(comp);
                            }}
                          >
                            <Columns2 className="h-3.5 w-3.5" /> Bandingkan
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => void handleBookmarkVerse(v)}>
                            <Bookmark className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                      <p className="text-sm leading-relaxed text-violet-50">{v.text}</p>
                    </div>
                  ))
                )}

                {compareData.length > 0 && (
                  <div className="rounded-xl border border-violet-400/40 bg-violet-950/35 p-4 space-y-2 mt-4">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-violet-200">
                        Perbandingan Multiversi ({compareData[0].bookName} {compareData[0].chapter}:{compareData[0].verse})
                      </p>
                      <button
                        onClick={() => setCompareData([])}
                        className="text-xs text-violet-300/75 hover:text-white cursor-pointer"
                      >
                        Tutup
                      </button>
                    </div>
                    {compareData.map((c) => (
                      <div key={c.id} className="text-xs space-y-0.5 border-t border-violet-400/15 pt-2">
                        <p className="font-semibold text-violet-300">
                          {c.versionCode} — {c.versionName}
                        </p>
                        <p className="text-violet-100">{c.text}</p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: BOOKMARKS */}
      {activeTab === 'bookmarks' && (
        <Card>
          <CardHeader>
            <CardTitle>Bookmark &amp; Catatan Pribadi Ayat</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {bookmarks.length === 0 ? (
              <p className="text-sm text-violet-200/70 py-6 text-center">Belum ada ayat yang di-bookmark.</p>
            ) : (
              bookmarks.map((bm) => (
                <div
                  key={bm.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-violet-400/20 bg-[#0D0822]/85 p-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-violet-300">
                      {bm.bookName} {bm.chapter}:{bm.verse}
                    </p>
                    <p className="text-sm text-violet-50 mt-0.5">{bm.text || bm.note}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="shrink-0"
                    onClick={async () => {
                      await api.deleteBibleBookmark(bm.id);
                      setBookmarks(await api.getBibleBookmarks());
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-rose-400" />
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 4: HISTORY */}
      {activeTab === 'history' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle>Riwayat Pencarian &amp; Pembacaan Alkitab ({history.length})</CardTitle>
            {history.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 text-xs text-rose-300 border-rose-400/30 hover:bg-rose-500/15 whitespace-nowrap"
                onClick={async () => {
                  await api.clearBibleHistory();
                  setHistory([]);
                  notify('Semua riwayat pencarian Alkitab dihapus.');
                }}
              >
                <Trash2 className="h-3.5 w-3.5" /> Hapus Semua
              </Button>
            )}
          </CardHeader>
          <CardContent className="space-y-2">
            {history.length === 0 ? (
              <p className="text-sm text-violet-200/70 py-6 text-center">Belum ada riwayat pencarian atau pembacaan.</p>
            ) : (
              history.map((h) => (
                <div
                  key={h.id}
                  className="w-full flex items-center justify-between gap-3 p-3 rounded-xl border border-violet-400/20 bg-[#0D0822]/85 hover:border-violet-400/50 transition-colors"
                >
                  <button
                    type="button"
                    onClick={async () => {
                      setSelectedVersionId(h.versionId || 'tb-id');
                      if (h.queryText) {
                        setSearchQuery(h.queryText);
                        const res = await api.searchBible(h.queryText, h.versionId || selectedVersionId);
                        setSearchResults(res);
                        setSearchLabel(h.queryText);
                        if (res[0]) {
                          setSelectedBook(res[0].bookName);
                          setSelectedChapter(res[0].chapter);
                        }
                      } else {
                        setSearchQuery('');
                        setSearchResults(null);
                        setSelectedBook(h.bookName);
                        setSelectedChapter(h.chapter);
                      }
                      setActiveTab('reader');
                    }}
                    className="flex-1 min-w-0 text-left flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <span className="text-sm font-medium text-white block truncate">
                        {h.queryText ? `Cari: "${h.queryText}"` : `${h.bookName} Pasal ${h.chapter}`}
                      </span>
                      <span className="text-xs text-violet-200/70">
                        {h.bookName} {h.chapter}:{h.verse}
                        {typeof h.resultCount === 'number' ? ` · ${h.resultCount} ayat` : ''}
                      </span>
                    </div>
                    <span className="text-xs text-violet-200/70 font-mono tabular-nums shrink-0">
                      {new Date(h.viewedAt).toLocaleString('id-ID')}
                    </span>
                  </button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="shrink-0"
                    aria-label={`Hapus riwayat ${h.queryText || h.bookName}`}
                    onClick={async () => {
                      await api.deleteBibleHistoryItem(h.id);
                      setHistory((prev) => prev.filter((item) => item.id !== h.id));
                      notify('Item riwayat dihapus.');
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-rose-400" />
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {/* BIBLE IMPORT WIZARD MODAL */}
      <Dialog open={wizardOpen} onOpenChange={setWizardOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Bible Import Wizard (Multi-Versi SQLite)</DialogTitle>
          </DialogHeader>

          {wizardStep === 1 && (
            <div className="space-y-4">
              <p className="text-xs text-violet-200/75">
                Mendukung format: USFM (.usfm/.sfm), OSIS XML, Zefania XML, JSON, CSV, dan TXT terstruktur. Impor bersifat non-destruktif (tidak menimpa versi lain).
              </p>

              <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-violet-400/35 bg-[#0D0822]/70 p-6 cursor-pointer hover:border-violet-400/70 transition-colors">
                <FileUp className="h-7 w-7 text-violet-300 mb-2" />
                <span className="text-sm font-medium text-white">Pilih File Alkitab dari Komputer</span>
                <span className="text-xs text-violet-200/70 mt-1">.usfm, .xml, .json, .csv, .txt</span>
                <input type="file" accept=".usfm,.sfm,.xml,.json,.csv,.txt" onChange={handlePickImportFile} className="hidden" />
              </label>

              <div className="space-y-2">
                <label className="text-xs text-violet-200/75">
                  Atau tempel teks terstruktur (contoh: &quot;Yohanes 3:16 | Karena begitu besar...&quot;)
                </label>
                <Textarea
                  rows={5}
                  value={importContent}
                  onChange={(e) => setImportContent(e.target.value)}
                  placeholder="Yohanes 3:16 | Karena begitu besar kasih Allah akan dunia ini..."
                />
                <Button variant="secondary" onClick={() => void handleValidateRawContent()}>
                  Deteksi &amp; Validasi Struktur
                </Button>
              </div>
            </div>
          )}

          {wizardStep === 2 && importReport && (
            <div className="space-y-4">
              <div className="rounded-xl border border-violet-400/20 bg-[#0D0822]/85 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div>
                  <p className="text-[11px] text-violet-200/70">Format</p>
                  <p className="font-mono font-bold text-violet-300 uppercase">{importReport.detectedFormat}</p>
                </div>
                <div>
                  <p className="text-[11px] text-violet-200/70">Kitab</p>
                  <p className="font-mono font-bold text-white">{importReport.totalBooks}</p>
                </div>
                <div>
                  <p className="text-[11px] text-violet-200/70">Ayat Valid</p>
                  <p className="font-mono font-bold text-emerald-400">{importReport.totalVerses}</p>
                </div>
                <div>
                  <p className="text-[11px] text-violet-200/70">Duplikat Ditolak</p>
                  <p className="font-mono font-bold text-amber-300">{importReport.duplicateCount}</p>
                </div>
              </div>

              {importReport.missingSequenceWarnings.length > 0 && (
                <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-amber-200 space-y-1">
                  <p className="font-semibold">Peringatan Urutan Ayat:</p>
                  {importReport.missingSequenceWarnings.map((w, idx) => (
                    <p key={idx}>{w}</p>
                  ))}
                </div>
              )}

              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                <p className="text-xs font-medium text-violet-200/75">Preview Ayat Terbaca:</p>
                {importReport.sampleVerses.map((sv, i) => (
                  <p key={i} className="text-xs text-violet-100 bg-[#0D0822]/85 border border-violet-400/15 rounded-lg p-2">
                    <strong className="text-violet-300">{sv.bookName} {sv.chapter}:{sv.verse}</strong> — {sv.text}
                  </p>
                ))}
              </div>

              <div className="flex justify-between">
                <Button variant="outline" onClick={() => setWizardStep(1)}>
                  Kembali
                </Button>
                <Button onClick={() => setWizardStep(3)} disabled={importReport.totalVerses === 0}>
                  Lanjut ke Informasi Terjemahan
                </Button>
              </div>
            </div>
          )}

          {wizardStep === 3 && (
            <form onSubmit={handleCommitImport} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Input
                  value={importMeta.code}
                  onChange={(e) => setImportMeta({ ...importMeta, code: e.target.value })}
                  placeholder="Kode Singkat (mis. TB2 / BIS / NIV) *"
                  required
                />
                <Input
                  value={importMeta.language}
                  onChange={(e) => setImportMeta({ ...importMeta, language: e.target.value })}
                  placeholder="Bahasa *"
                  required
                />
              </div>
              <Input
                value={importMeta.name}
                onChange={(e) => setImportMeta({ ...importMeta, name: e.target.value })}
                placeholder="Nama Lengkap Terjemahan *"
                required
              />
              <Input
                value={importMeta.sourceInfo}
                onChange={(e) => setImportMeta({ ...importMeta, sourceInfo: e.target.value })}
                placeholder="Sumber File"
              />
              <Input
                value={importMeta.copyright}
                onChange={(e) => setImportMeta({ ...importMeta, copyright: e.target.value })}
                placeholder="Informasi Hak Cipta & Lisensi"
              />

              <div className="flex justify-between pt-2">
                <Button type="button" variant="outline" onClick={() => setWizardStep(2)}>
                  Kembali
                </Button>
                <Button type="submit" variant="live">
                  Simpan ke Database SQLite
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
