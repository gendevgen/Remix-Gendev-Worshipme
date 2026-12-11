import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Edit3,
  FileUp,
  Globe,
  ListPlus,
  Loader2,
  Music2,
  Play,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '@/src/services/api';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { deduplicateSongLyrics, generateSlidesFromLyrics } from '@/src/utils/dynamicLyrics';
import { extractManualCuesFromRawLyrics, mergeSongCuesOnSave } from '@/src/utils/lyricsTools';
import {
  downloadSongExportFile,
  exportSingleSongToJson,
  exportSingleSongToTxt,
  exportSongsPackToJson,
  parseImportedSongsFromFile,
  type ParsedImportedSongInput,
} from '@/src/utils/songPortability';
import {
  getVisibleSelectionStats,
  pruneMissingSongSelections,
  toggleAllVisibleSongsSelection,
  toggleSongSelection,
} from '@/src/utils/songSelection';
import { SongCueEditorToolbar } from '@/src/components/SongCueEditorToolbar';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/src/components/ui/controls';
import { Input, Textarea } from '@/src/components/ui/input';
import type { Song, SongCueMarkers } from '@/src/types';

const CATEGORIES = ['Semua', 'Pujian & Penyembahan', 'Pujian', 'Penyembahan', 'Pujian Pembuka', 'Hymn', 'Sekolah Minggu'];

export function LyricsLibraryPage() {
  const {
    loadSongIntoEditor,
    setActivePage,
    sendPlaylistItemToPreview,
    sendItemDirectlyToLive,
    addToPlaylist,
    buildSongPlaylistItem,
    settings,
    notify,
  } = useWorshipStore();

  const [songs, setSongs] = useState<Song[]>([]);
  const [totalSongCount, setTotalSongCount] = useState(0);
  const [selectedSongIds, setSelectedSongIds] = useState<string[]>([]);
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<{ ids: string[]; label: string } | null>(null);
  const [deletingSongs, setDeletingSongs] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Semua');
  const [selectedSong, setSelectedSong] = useState<Song | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [onlineSearching, setOnlineSearching] = useState(false);
  const [onlineResult, setOnlineResult] = useState<Awaited<ReturnType<typeof api.searchSongLyricsOnline>> | null>(null);
  const [modalOnlineQuery, setModalOnlineQuery] = useState('');
  const [modalOnlineCandidates, setModalOnlineCandidates] = useState<
    import('@/src/types').LyricsSourceCandidate[]
  >([]);

  const modalLyricsRef = useRef<HTMLTextAreaElement | null>(null);
  const [form, setForm] = useState<{
    id: string;
    title: string;
    artist: string;
    author: string;
    year: string;
    language: string;
    category: string;
    theme: string;
    notes: string;
    rawLyrics: string;
    cues: SongCueMarkers | null;
  }>({
    id: '',
    title: '',
    artist: '',
    author: '',
    year: '',
    language: 'Indonesia',
    category: 'Pujian & Penyembahan',
    theme: '',
    notes: '',
    rawLyrics: '',
    cues: null,
  });

  const loadSongs = useCallback(async (q = query, cat = category) => {
    try {
      const isFiltered = Boolean(q.trim()) || (cat && cat !== 'Semua');
      const [list, allList] = await Promise.all([
        api.getSongs(q, cat),
        isFiltered ? api.getSongs('', 'Semua') : Promise.resolve(null),
      ]);
      setSongs(list);
      setTotalSongCount(allList ? allList.length : list.length);
      setSelectedSongIds((prev) => pruneMissingSongSelections(prev, allList ?? list));
      setSelectedSong((prev) => list.find((s) => s.id === prev?.id) ?? list[0] ?? null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memuat daftar lagu');
    }
  }, [category, notify, query]);

  const songSelectionStats = useMemo(
    () => getVisibleSelectionStats(selectedSongIds, songs),
    [selectedSongIds, songs]
  );

  const selectAllCheckboxRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = songSelectionStats.someVisibleSelected;
    }
  }, [songSelectionStats.someVisibleSelected]);

  const toggleSelectSong = (songId: string) => {
    setSelectedSongIds((prev) => toggleSongSelection(prev, songId));
  };

  const allVisibleSelected = songSelectionStats.allVisibleSelected;

  const toggleSelectAllSongs = () => {
    setSelectedSongIds((prev) => toggleAllVisibleSongsSelection(prev, songs));
  };

  const handleConfirmDeleteSongs = async () => {
    if (!deleteConfirmTarget || deleteConfirmTarget.ids.length === 0) return;
    setDeletingSongs(true);
    try {
      const { ids, label } = deleteConfirmTarget;
      const res = await api.deleteSongsBulk(ids);
      setSelectedSongIds((prev) => prev.filter((id) => !ids.includes(id)));
      setDeleteConfirmTarget(null);
      await loadSongs();
      notify(
        ids.length === 1
          ? `Lagu "${label}" berhasil dihapus permanen.`
          : `${res.deletedCount} lagu terpilih berhasil dihapus permanen.`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menghapus lagu.');
    } finally {
      setDeletingSongs(false);
    }
  };

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadSongs(query, category);
    }, 180);
    return () => window.clearTimeout(t);
  }, [query, category, loadSongs]);

  const openCreateModal = () => {
    setForm({
      id: '',
      title: '',
      artist: '',
      author: '',
      year: String(new Date().getFullYear()),
      language: 'Indonesia',
      category: 'Pujian & Penyembahan',
      theme: '',
      notes: '',
      rawLyrics: '',
      cues: null,
    });
    setModalOnlineQuery('');
    setModalOnlineCandidates([]);
    setModalOpen(true);
  };

  const openEditModal = (song: Song) => {
    setForm({
      id: song.id,
      title: song.title,
      artist: song.artist,
      author: song.author,
      year: song.year ? String(song.year) : '',
      language: song.language,
      category: song.category,
      theme: song.theme,
      notes: song.notes,
      rawLyrics: song.rawLyrics,
      cues: song.cues ?? null,
    });
    setModalOnlineQuery(song.title);
    setModalOnlineCandidates([]);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const rawInput = form.rawLyrics;
      const cleaned = deduplicateSongLyrics(rawInput);
      const rawLyrics = cleaned.cleanedLyrics || rawInput;
      const slides = generateSlidesFromLyrics(
        rawLyrics,
        settings.typography.displayMode,
        settings.typography.longTextPolicy
      );
      const cues = mergeSongCuesOnSave(rawInput, slides, form.cues);
      if (form.id) {
        await api.updateSong(form.id, {
          ...form,
          rawLyrics,
          year: form.year ? Number(form.year) : null,
          slides,
          cues,
        });
        notify(`Lagu "${form.title}" diperbarui (penanda A/R/E terintegrasi).`);
      } else {
        await api.createSong({
          ...form,
          rawLyrics,
          year: form.year ? Number(form.year) : null,
          slides,
          cues,
        });
        notify(`Lagu "${form.title}" ditambahkan ke database.`);
      }
      setModalOpen(false);
      await loadSongs();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan lagu');
    }
  };

  const handleImportSongs = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    try {
      const parsedSongs: ParsedImportedSongInput[] = [];
      for (const file of Array.from(files)) {
        const text = await file.text();
        parsedSongs.push(...parseImportedSongsFromFile(file.name, text));
      }
      if (parsedSongs.length === 0) {
        notify('File tidak berisi lagu atau lirik yang valid.');
        return;
      }
      const res = await api.importSongs(parsedSongs, {
        skipDuplicates: true,
        displayMode: settings.typography.displayMode,
      });
      notify(
        res.importedCount > 0
          ? `Berhasil mengimpor ${res.importedCount} lagu${res.skippedCount > 0 ? ` (${res.skippedCount} duplikat dilewati)` : ''}.`
          : `Semua ${res.skippedCount} lagu sudah ada di database lokal.`
      );
      await loadSongs('', 'Semua');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mengimpor lagu.');
    } finally {
      e.target.value = '';
    }
  };

  const handleExportSongsPack = async () => {
    try {
      const selectedSet = new Set(songSelectionStats.uniqueSelectedIds);
      const allSongs =
        query.trim() || category !== 'Semua' || selectedSet.size > 0
          ? await api.getSongs('', '')
          : songs;
      const targetSongs =
        selectedSet.size > 0
          ? allSongs.filter((s) => selectedSet.has(s.id))
          : allSongs;
      if (targetSongs.length === 0) {
        notify('Tidak ada lagu untuk diekspor.');
        return;
      }
      if (targetSongs.length === 1) {
        downloadSongExportFile(targetSongs[0].title, exportSingleSongToJson(targetSongs[0]), 'json');
        notify(`Lagu "${targetSongs[0].title}" berhasil diekspor.`);
        return;
      }
      const dateStr = new Date().toISOString().slice(0, 10);
      downloadSongExportFile(
        `gendev-lagu-${targetSongs.length}-${dateStr}`,
        exportSongsPackToJson(targetSongs),
        'json'
      );
      notify(`${targetSongs.length} lagu berhasil diekspor ke 1 file JSON.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mengekspor lagu.');
    }
  };

  const handleSearchLyricsOnline = async (searchText: string, fillModal = false) => {
    const q = searchText.trim();
    if (!q) {
      notify('Ketik judul lagu atau potongan lirik terlebih dahulu.');
      return;
    }
    setOnlineSearching(true);
    try {
      const res = await api.searchSongLyricsOnline({ query: q });
      if (fillModal) {
        setModalOnlineCandidates(res.candidates ?? []);
        setForm((prev) => ({
          ...prev,
          title: res.title || prev.title || q,
          artist: res.artist || prev.artist,
          category: res.category || prev.category,
          theme: res.theme || prev.theme,
          rawLyrics: res.rawLyrics,
        }));
        notify(`Lirik "${res.title}" dimuat dari ${res.candidates?.length ?? 1} sumber tanpa pengulangan.`);
      } else {
        setOnlineResult(res);
        notify(`Lirik online "${res.title}" ditemukan di ${res.candidates?.length ?? 1} sumber.`);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mencari lirik online');
    } finally {
      setOnlineSearching(false);
    }
  };

  const handleSaveOnlineSong = async (openPreview: boolean) => {
    if (!onlineResult) return;
    try {
      const cleaned = deduplicateSongLyrics(onlineResult.rawLyrics);
      const rawLyrics = cleaned.cleanedLyrics || onlineResult.rawLyrics;
      const slides = generateSlidesFromLyrics(
        rawLyrics,
        settings.typography.displayMode,
        settings.typography.longTextPolicy
      );
      const savedTitle = onlineResult.title;
      const created = await api.createSong({
        title: savedTitle,
        artist: onlineResult.artist,
        category: onlineResult.category,
        language: 'Indonesia',
        theme: onlineResult.theme,
        rawLyrics,
        slides,
      });
      const nowIso = new Date().toISOString();
      const newSong: Song = {
        id: created.id,
        title: savedTitle,
        artist: onlineResult.artist,
        author: '',
        year: null,
        language: 'Indonesia',
        category: onlineResult.category,
        theme: onlineResult.theme,
        notes: '',
        rawLyrics,
        slides: created.slides,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setOnlineResult(null);
      await loadSongs('', 'Semua');
      setSelectedSong(newSong);
      if (openPreview) {
        sendPlaylistItemToPreview(toPlaylistItem(newSong), 0);
        setActivePage('easyworship');
      }
      notify(`Lagu "${savedTitle}" disimpan tanpa pengulangan lirik.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan lagu online');
    }
  };

  const toPlaylistItem = (song: Song) =>
    buildSongPlaylistItem(song, { idPrefix: `pl-${Date.now()}-` });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 gw-glass-panel rounded-2xl px-5 py-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Koleksi Lagu &amp; AI Pencari Lirik Online
          </h1>
          <p className="text-xs text-violet-200/75 mt-0.5">
            Pencarian potongan lirik lokal instan, AI cari lirik lagu online, serta pembersihan pengulangan otomatis
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 h-9 px-3.5 rounded-full border border-violet-400/25 bg-[#120B2B]/80 text-violet-100 text-sm font-medium cursor-pointer hover:bg-violet-500/20 hover:border-violet-400/50 whitespace-nowrap transition-all">
            <FileUp className="h-4 w-4 text-violet-300" />
            Impor Lagu (.txt / .json)
            <input type="file" accept=".txt,.usr,.cho,.json" multiple onChange={(e) => void handleImportSongs(e)} className="hidden" />
          </label>
          <Button variant="outline" onClick={() => void handleExportSongsPack()} className="whitespace-nowrap">
            <Download className="h-4 w-4 text-emerald-300" />
            {songSelectionStats.selectedCount > 0
              ? `Ekspor Terpilih (${songSelectionStats.selectedCount})`
              : `Ekspor Semua (${totalSongCount})`}
          </Button>
          <Button onClick={openCreateModal} className="whitespace-nowrap">
            <Plus className="h-4 w-4" /> Tambah Lagu
          </Button>
        </div>
      </div>

      {/* Smart Search + AI Online Lyrics Search + Category Filter */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1 flex flex-wrap sm:flex-nowrap gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="h-4 w-4 text-violet-300/70 absolute left-3.5 top-2.5" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder='Cari judul, artis, potongan lirik, atau ketik judul lagu untuk dicari online...'
              className="pl-9"
            />
          </div>
          <Button
            variant="secondary"
            disabled={onlineSearching}
            onClick={() => void handleSearchLyricsOnline(query, false)}
            className="whitespace-nowrap"
          >
            {onlineSearching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Globe className="h-4 w-4 text-violet-300" />}
            AI Lirik Online
          </Button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
                category === cat
                  ? 'gw-pill-active text-white'
                  : 'bg-[#120B2B]/80 border border-violet-400/20 text-violet-200/75 hover:text-white hover:border-violet-400/45'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {onlineResult && (
        <Card className="border-violet-400/45 bg-violet-950/35">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2">
            <div>
              <CardTitle className="text-base">{onlineResult.title}</CardTitle>
              <CardDescription>
                {onlineResult.artist} · {onlineResult.category} · Lirik otomatis dibersihkan tanpa pengulangan
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button size="sm" variant="live" onClick={() => void handleSaveOnlineSong(true)}>
                Simpan &amp; Preview
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void handleSaveOnlineSong(false)}>
                Simpan ke Daftar
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setForm({
                    id: '',
                    title: onlineResult.title,
                    artist: onlineResult.artist,
                    author: '',
                    year: String(new Date().getFullYear()),
                    language: 'Indonesia',
                    category: onlineResult.category,
                    theme: onlineResult.theme,
                    notes: '',
                    rawLyrics: onlineResult.rawLyrics,
                    cues: null,
                  });
                  setModalOnlineCandidates(onlineResult.candidates ?? []);
                  setOnlineResult(null);
                  setModalOpen(true);
                }}
              >
                Edit Dulu
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setOnlineResult(null)}>
                Tutup
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {onlineResult.candidates && onlineResult.candidates.length > 0 && (
              <div className="space-y-1.5 border-b border-violet-400/20 pb-2.5">
                <p className="text-[11px] font-semibold text-violet-100">
                  Pilih Sumber Lirik ({onlineResult.candidates.length} tersedia):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(onlineResult.sourceStatuses && onlineResult.sourceStatuses.length > 0
                    ? onlineResult.sourceStatuses.map((st) => ({
                        st,
                        cand: onlineResult.candidates?.find((c) => c.sourceId === st.sourceId) ?? null,
                      }))
                    : onlineResult.candidates.map((c) => ({
                        st: {
                          sourceId: c.sourceId,
                          sourceName: c.sourceName,
                          sourceUrl: c.sourceUrl,
                          status: 'found' as const,
                          count: 1,
                        },
                        cand: c,
                      }))
                  ).map(({ st, cand }) => {
                    if (!cand) {
                      return (
                        <span
                          key={`lib-src-${st.sourceId}`}
                          className="px-2.5 py-1 rounded-lg border border-white/10 bg-[#0D0822]/50 text-[11px] text-violet-300/55"
                        >
                          {st.sourceName} · {st.status === 'skipped' ? 'Nonaktif' : 'Kosong'}
                        </span>
                      );
                    }
                    const active =
                      onlineResult.sources[0]?.title === cand.sources[0]?.title &&
                      onlineResult.title === cand.title;
                    return (
                      <button
                        key={`lib-src-${cand.sourceId}`}
                        type="button"
                        onClick={() =>
                          setOnlineResult((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  title: cand.title,
                                  artist: cand.artist,
                                  category: cand.category,
                                  theme: cand.theme,
                                  rawLyrics: cand.rawLyrics,
                                  removedDuplicates: cand.removedDuplicates,
                                  sources: cand.sources,
                                  existingSongId: cand.existingSongId,
                                  offlineFallback: cand.isOffline,
                                }
                              : prev
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-violet-400 bg-violet-500/30 text-white'
                            : 'border-violet-400/25 bg-[#0D0822] text-violet-200 hover:border-violet-400/60'
                        }`}
                      >
                        {cand.sourceName}
                        {cand.isOffline ? ' (Offline)' : ''} — {cand.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <pre className="rounded-xl bg-[#0D0822]/90 border border-violet-400/20 p-3 text-xs whitespace-pre-wrap font-sans max-h-56 overflow-y-auto text-violet-50">
              {onlineResult.rawLyrics}
            </pre>
            {onlineResult.sources.length > 0 && (
              <p className="text-[11px] text-violet-200/75">
                Sumber aktif: {onlineResult.sources.map((s) => s.title).join(' · ')}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Main Split: Song List & Song Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <Card className="lg:col-span-5">
          <CardHeader className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <span>Daftar Lagu</span>
                <span className="px-2 py-0.5 rounded-full bg-violet-500/20 border border-violet-400/35 text-xs font-mono text-violet-100 tabular-nums">
                  Total {totalSongCount} Lagu
                </span>
              </CardTitle>
              {songs.length !== totalSongCount && (
                <span className="text-[11px] text-violet-200/75 tabular-nums">
                  Tampil: {songs.length}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-violet-100 cursor-pointer select-none">
                <input
                  ref={selectAllCheckboxRef}
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={toggleSelectAllSongs}
                  disabled={songs.length === 0}
                  className="rounded border-violet-400 accent-violet-500"
                />
                <span>
                  {query.trim() || category !== 'Semua'
                    ? allVisibleSelected
                      ? `Batal Hasil (${songs.length})`
                      : `Pilih Hasil (${songs.length})`
                    : allVisibleSelected
                    ? 'Batal Pilih Semua'
                    : 'Pilih Semua'}
                </span>
              </label>
              {songSelectionStats.selectedCount > 0 && (
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs"
                    onClick={() => setSelectedSongIds([])}
                  >
                    Batal ({songSelectionStats.selectedCount})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    className="h-7 px-2.5 text-xs"
                    onClick={() =>
                      setDeleteConfirmTarget({
                        ids: songSelectionStats.uniqueSelectedIds,
                        label: `${songSelectionStats.selectedCount} lagu terpilih`,
                      })
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Hapus Terpilih ({songSelectionStats.selectedCount})
                  </Button>
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-2 max-h-[560px] overflow-y-auto">
            {songs.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <p className="text-sm text-violet-200/70">Tidak ada lagu lokal yang cocok.</p>
                {query.trim() && (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={onlineSearching}
                    onClick={() => void handleSearchLyricsOnline(query, false)}
                  >
                    <Globe className="h-3.5 w-3.5 text-violet-300" /> Cari &quot;{query.trim()}&quot; Online dengan AI
                  </Button>
                )}
              </div>
            ) : (
              songs.map((song) => {
                const isChecked = selectedSongIds.includes(song.id);
                return (
                  <div
                    key={song.id}
                    onClick={() => setSelectedSong(song)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedSong(song);
                      }
                    }}
                    className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer flex items-center gap-2.5 ${
                      selectedSong?.id === song.id
                        ? 'gw-pill-active border-violet-400/60 text-white'
                        : 'border-violet-400/15 bg-[#0D0822]/80 hover:border-violet-400/45 text-violet-100'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleSelectSong(song.id)}
                      onClick={(e) => e.stopPropagation()}
                      aria-label={`Pilih lagu ${song.title}`}
                      className="rounded border-violet-400 accent-violet-500 shrink-0 cursor-pointer"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-sm text-white truncate">{song.title}</p>
                      <p className="text-xs text-violet-200/70 mt-0.5 truncate">
                        {song.artist || 'Anonim'} · {song.category} · {song.slides?.length ?? 0} slide
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Music2 className="h-4 w-4 text-violet-300" />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteConfirmTarget({ ids: [song.id], label: song.title });
                        }}
                        title={`Hapus lagu "${song.title}"`}
                        aria-label={`Hapus lagu ${song.title}`}
                        className="p-1.5 rounded-lg text-violet-300/75 hover:text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          {selectedSong ? (
            <>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <CardTitle className="truncate">{selectedSong.title}</CardTitle>
                  <CardDescription className="truncate">
                    {selectedSong.artist} · {selectedSong.language} · {selectedSong.theme || selectedSong.category}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      loadSongIntoEditor(selectedSong);
                      setActivePage('easyworship');
                    }}
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Konsol
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      sendPlaylistItemToPreview(toPlaylistItem(selectedSong), 0);
                      setActivePage('easyworship');
                    }}
                  >
                    <Play className="h-3.5 w-3.5" /> Preview
                  </Button>
                  <Button
                    size="sm"
                    variant="live"
                    onClick={() => void sendItemDirectlyToLive(toPlaylistItem(selectedSong), 0)}
                  >
                    <Send className="h-3.5 w-3.5" /> Live
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => void addToPlaylist(toPlaylistItem(selectedSong))}>
                    <ListPlus className="h-3.5 w-3.5" /> Schedule
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="rounded-xl bg-[#0D0822]/85 border border-violet-400/20 p-4 whitespace-pre-line text-sm leading-relaxed text-violet-50">
                  {selectedSong.rawLyrics}
                </div>

                {selectedSong.notes && (
                  <p className="text-xs text-violet-200/75">Catatan Operator: {selectedSong.notes}</p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-violet-400/15">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => openEditModal(selectedSong)}>
                      Edit Metadata &amp; Lirik
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        downloadSongExportFile(selectedSong.title, exportSingleSongToJson(selectedSong), 'json');
                        notify(`Lagu "${selectedSong.title}" diekspor ke JSON.`);
                      }}
                    >
                      <Download className="h-3.5 w-3.5 text-emerald-300" /> Ekspor .json
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        downloadSongExportFile(selectedSong.title, exportSingleSongToTxt(selectedSong), 'txt');
                        notify(`Lagu "${selectedSong.title}" diekspor ke TXT.`);
                      }}
                    >
                      <Download className="h-3.5 w-3.5 text-sky-300" /> Ekspor .txt
                    </Button>
                  </div>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() =>
                      setDeleteConfirmTarget({ ids: [selectedSong.id], label: selectedSong.title })
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Hapus
                  </Button>
                </div>
              </CardContent>
            </>
          ) : (
            <CardContent className="py-12 text-center text-sm text-violet-200/70">
              Pilih lagu di sebelah kiri untuk melihat detail dan slide otomatisnya.
            </CardContent>
          )}
        </Card>
      </div>

      {/* Add / Edit Song Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{form.id ? 'Edit Lagu Ibadah' : 'Tambah Lagu Baru'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-3">
            {/* Inline AI Online Lyrics Fetcher inside Modal */}
            <div className="rounded-xl border border-violet-400/30 bg-violet-950/35 p-2.5 space-y-2">
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <Input
                  value={modalOnlineQuery}
                  onChange={(e) => setModalOnlineQuery(e.target.value)}
                  placeholder="Cari lirik dari 6 sumber (Depmus Offline, Kidung, LRCLIB, Google AI, Alkitab.app, UW)..."
                  className="h-8 text-xs flex-1"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-8 text-xs whitespace-nowrap"
                  disabled={onlineSearching}
                  onClick={() => void handleSearchLyricsOnline(modalOnlineQuery || form.title, true)}
                >
                  {onlineSearching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-violet-300" />}
                  Ambil Lirik Online
                </Button>
              </div>
              {modalOnlineCandidates.length > 1 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {modalOnlineCandidates.map((cand) => (
                    <button
                      key={`modal-cand-${cand.sourceId}`}
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          title: cand.title || prev.title,
                          artist: cand.artist || prev.artist,
                          category: cand.category || prev.category,
                          theme: cand.theme || prev.theme,
                          rawLyrics: cand.rawLyrics,
                        }))
                      }
                      className={`px-2 py-0.5 rounded-md border text-[10px] cursor-pointer ${
                        form.rawLyrics === cand.rawLyrics
                          ? 'border-violet-400 bg-violet-500/30 text-white'
                          : 'border-violet-400/20 bg-[#0D0822] text-violet-200 hover:border-violet-400/50'
                      }`}
                    >
                      {cand.sourceName}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Judul Lagu *"
                required
              />
              <Input
                value={form.artist}
                onChange={(e) => setForm({ ...form, artist: e.target.value })}
                placeholder="Penyanyi / Tim Pujian"
              />
              <Input
                value={form.author}
                onChange={(e) => setForm({ ...form, author: e.target.value })}
                placeholder="Penulis Lagu"
              />
              <Input
                value={form.theme}
                onChange={(e) => setForm({ ...form, theme: e.target.value })}
                placeholder="Tema (mis. Kasih, Pengharapan)"
              />
              <Input
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                placeholder="Kategori"
              />
              <Input
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value })}
                placeholder="Bahasa"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-violet-200/75">
                  Lirik (otomatis dibersihkan dari pengulangan &amp; kunci gitar saat disimpan)
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs"
                  onClick={() => {
                    const extracted = extractManualCuesFromRawLyrics(form.rawLyrics);
                    const cleaned = deduplicateSongLyrics(form.rawLyrics);
                    const totalRemoved = cleaned.removedSections + cleaned.removedLines;
                    setForm((prev) => ({
                      ...prev,
                      rawLyrics: cleaned.cleanedLyrics || prev.rawLyrics,
                      cues:
                        extracted.startText || extracted.reffText || extracted.endingText
                          ? { ...(prev.cues || {}), ...extracted }
                          : prev.cues,
                    }));
                    notify(
                      totalRemoved > 0
                        ? `${totalRemoved} bagian/baris berulang dibersihkan.`
                        : 'Lirik sudah bersih tanpa pengulangan.'
                    );
                  }}
                >
                  Hapus Pengulangan
                </Button>
              </div>
              <SongCueEditorToolbar
                rawLyrics={form.rawLyrics}
                cues={form.cues}
                textareaRef={modalLyricsRef}
                onChangeLyrics={(nextLyrics) => setForm((prev) => ({ ...prev, rawLyrics: nextLyrics }))}
                onChangeCues={(nextCues) => setForm((prev) => ({ ...prev, cues: nextCues }))}
                onNotify={notify}
              />
              <Textarea
                ref={modalLyricsRef}
                rows={8}
                value={form.rawLyrics}
                onChange={(e) => setForm({ ...form, rawLyrics: e.target.value })}
                placeholder="Ketik lirik per baris atau sisipkan penanda [Awal] / [Reff] / [Ending]..."
                required
              />
            </div>

            <Input
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Catatan operator (tempo, nada dasar, dll.)"
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Batal
              </Button>
              <Button type="submit">Simpan &amp; Generate Slide</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(deleteConfirmTarget)}
        onOpenChange={(o) => !o && !deletingSongs && setDeleteConfirmTarget(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {deleteConfirmTarget && deleteConfirmTarget.ids.length > 1
                ? `Hapus ${deleteConfirmTarget.ids.length} Lagu Terpilih?`
                : 'Hapus Lagu Ibadah?'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-violet-100/90 leading-relaxed">
              {deleteConfirmTarget && deleteConfirmTarget.ids.length > 1 ? (
                <>
                  Sebanyak{' '}
                  <span className="font-semibold text-white">
                    {deleteConfirmTarget.ids.length} lagu
                  </span>{' '}
                  yang dipilih akan dihapus secara permanen dari koleksi lagu.
                </>
              ) : (
                <>
                  Lagu{' '}
                  <span className="font-semibold text-white">
                    &ldquo;{deleteConfirmTarget?.label}&rdquo;
                  </span>{' '}
                  akan dihapus secara permanen dari koleksi lagu.
                </>
              )}
            </p>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={deletingSongs}
                onClick={() => setDeleteConfirmTarget(null)}
              >
                Batal
              </Button>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={deletingSongs}
                onClick={() => void handleConfirmDeleteSongs()}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deletingSongs ? 'Menghapus...' : 'Ya, Hapus Permanen'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
