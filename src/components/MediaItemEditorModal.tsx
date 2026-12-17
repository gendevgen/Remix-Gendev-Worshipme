import React, { useEffect, useMemo, useState } from 'react';
import { Film, Image as ImageIcon, Music2, Repeat, Search, Send, Trash2, Volume2, Youtube } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, Slider } from '@/src/components/ui/controls';
import { Input, Textarea } from '@/src/components/ui/input';
import { generateSlidesFromLyrics } from '@/src/utils/dynamicLyrics';
import { findBestMatchingSongs, saveMediaSongBinding } from '@/src/utils/mediaLyricsSync';
import { buildMediaSyncKey } from '@/src/utils/mediaSyncChannel';
import { extractYouTubeVideoId } from '@/src/utils/youtube';
import { MEDIA_CATEGORIES, type MediaCategory, type MediaItem, type PlaylistItem, type Song, type TypographyConfig, type WorshipTheme } from '@/src/types';

export interface MediaEditorTarget {
  playlistItem?: PlaylistItem;
  mediaItem?: MediaItem;
  initialFocus?: 'general' | 'lyrics';
}

interface MediaItemEditorModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: MediaEditorTarget | null;
  songs: Song[];
  themes: WorshipTheme[];
  typography: TypographyConfig;
  onSavePlaylistMedia: (
    updatedItem: PlaylistItem,
    options: { sendToPreview?: boolean; sendToLive?: boolean; addIfMissing?: boolean }
  ) => Promise<void> | void;
  onSaveLibraryMedia?: (
    mediaId: string,
    patch: { title: string; folder: string; category: MediaCategory }
  ) => Promise<void> | void;
}

type CompanionMode = 'none' | 'song' | 'custom';

export function MediaItemEditorModal({
  open,
  onOpenChange,
  target,
  songs,
  themes,
  typography,
  onSavePlaylistMedia,
  onSaveLibraryMedia,
}: MediaItemEditorModalProps) {
  const plItem = target?.playlistItem ?? null;
  const libItem = target?.mediaItem ?? null;

  const detectedKind = useMemo<'video' | 'audio' | 'youtube' | 'image'>(() => {
    if (libItem) {
      return libItem.mediaType === 'audio'
        ? 'audio'
        : libItem.mediaType === 'video'
        ? 'video'
        : 'image';
    }
    const url = plItem?.backgroundUrl || plItem?.slides?.[0]?.backgroundUrl || '';
    if (plItem?.operatorNotes === 'youtube' || extractYouTubeVideoId(url || plItem?.sourceId || '')) {
      return 'youtube';
    }
    if (
      plItem?.operatorNotes === 'audio' ||
      /\.(mp3|wav|flac|aac|m4a|ogg|opus|wma)$/i.test(url)
    ) {
      return 'audio';
    }
    if (
      plItem?.backgroundType === 'video' ||
      plItem?.slides?.[0]?.backgroundType === 'video' ||
      plItem?.operatorNotes === 'video' ||
      /\.(mp4|webm|mov|mkv|avi|m4v)$/i.test(url)
    ) {
      return 'video';
    }
    return 'image';
  }, [libItem, plItem]);

  const supportsPlaybackAndLyrics = detectedKind === 'video' || detectedKind === 'youtube' || detectedKind === 'audio';

  const mediaUrl =
    plItem?.backgroundUrl ||
    plItem?.slides?.[0]?.backgroundUrl ||
    libItem?.url ||
    '';

  const syncMediaKey = useMemo(() => {
    if (!supportsPlaybackAndLyrics) return '';
    if (detectedKind === 'youtube') {
      const ytId = extractYouTubeVideoId(mediaUrl || plItem?.sourceId || '');
      return ytId ? buildMediaSyncKey('youtube', ytId) : '';
    }
    if (!mediaUrl) return '';
    return buildMediaSyncKey(detectedKind === 'audio' ? 'audio' : 'video', mediaUrl);
  }, [detectedKind, mediaUrl, plItem?.sourceId, supportsPlaybackAndLyrics]);

  const [title, setTitle] = useState('');
  const [subtitleOrFolder, setSubtitleOrFolder] = useState('');
  const [category, setCategory] = useState<MediaCategory>('Videos');
  const [mediaFit, setMediaFit] = useState<'contain' | 'cover'>('contain');
  const [mediaLoop, setMediaLoop] = useState(false);
  const [mediaVolume, setMediaVolume] = useState(0.9);
  const [mediaRate, setMediaRate] = useState(1);

  const [companionMode, setCompanionMode] = useState<CompanionMode>('none');
  const [companionSongId, setCompanionSongId] = useState<string>('');
  const [companionTitle, setCompanionTitle] = useState('');
  const [companionRawLyrics, setCompanionRawLyrics] = useState('');
  const [companionThemeId, setCompanionThemeId] = useState('');
  const [songQuery, setSongQuery] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !target) return;
    setSongQuery('');

    if (plItem) {
      setTitle(plItem.title || '');
      setSubtitleOrFolder(plItem.subtitle || '');
      setMediaFit(plItem.mediaFit || plItem.slides?.[0]?.imageFit || 'contain');
      setMediaLoop(Boolean(plItem.mediaLoop));
      setMediaVolume(typeof plItem.mediaVolume === 'number' ? plItem.mediaVolume : 0.9);
      setMediaRate(typeof plItem.mediaRate === 'number' ? plItem.mediaRate : 1);

      if (plItem.companionSongId) {
        setCompanionMode('song');
        setCompanionSongId(plItem.companionSongId);
        const matched = songs.find((s) => s.id === plItem.companionSongId);
        setCompanionTitle(plItem.companionSongTitle || matched?.title || '');
        setCompanionRawLyrics(plItem.companionRawLyrics || matched?.rawLyrics || '');
      } else if (plItem.companionRawLyrics?.trim()) {
        setCompanionMode('custom');
        setCompanionSongId('');
        setCompanionTitle(plItem.companionSongTitle || plItem.title || '');
        setCompanionRawLyrics(plItem.companionRawLyrics);
      } else if (target.initialFocus === 'lyrics') {
        setCompanionMode('song');
        setCompanionSongId('');
        setCompanionTitle('');
        setCompanionRawLyrics('');
      } else {
        setCompanionMode('none');
        setCompanionSongId('');
        setCompanionTitle('');
        setCompanionRawLyrics('');
      }
      setCompanionThemeId(plItem.companionThemeId || '');
      return;
    }

    if (libItem) {
      setTitle(libItem.title || '');
      setSubtitleOrFolder(libItem.folder || '');
      setCategory(libItem.category || 'Videos');
      setMediaFit('contain');
      setMediaLoop(false);
      setMediaVolume(0.9);
      setMediaRate(1);
      setCompanionMode('none');
      setCompanionSongId('');
      setCompanionTitle('');
      setCompanionRawLyrics('');
      setCompanionThemeId('');
    }
  }, [libItem, open, plItem, songs, target]);

  const suggestedSongs = useMemo(
    () => findBestMatchingSongs(title || plItem?.title || '', songs, 6).map((m) => m.song),
    [plItem?.title, songs, title]
  );

  const filteredSongs = useMemo(() => {
    const q = songQuery.trim().toLowerCase();
    const pool = q
      ? songs.filter(
          (s) =>
            (s.title || '').toLowerCase().includes(q) ||
            (s.artist || '').toLowerCase().includes(q) ||
            (s.rawLyrics || '').toLowerCase().includes(q)
        )
      : [...suggestedSongs, ...songs];
    const seen = new Set<string>();
    const out: Song[] = [];
    for (const s of pool) {
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      out.push(s);
      if (out.length >= 28) break;
    }
    return out;
  }, [songQuery, songs, suggestedSongs]);

  const selectedDbSong = useMemo(
    () => (companionSongId ? songs.find((s) => s.id === companionSongId) ?? null : null),
    [companionSongId, songs]
  );

  const customSlidesPreview = useMemo(() => {
    if (companionMode !== 'custom' || !companionRawLyrics.trim()) return [];
    return generateSlidesFromLyrics(
      companionRawLyrics,
      typography.displayMode,
      typography.longTextPolicy
    );
  }, [companionMode, companionRawLyrics, typography.displayMode, typography.longTextPolicy]);

  const handleSave = async (opts: { sendToPreview?: boolean; sendToLive?: boolean; addToPlaylist?: boolean }) => {
    if (!target) return;
    setSaving(true);
    try {
      const safeTitle = title.trim() || plItem?.title || libItem?.title || 'Media Ibadah';

      if (libItem && onSaveLibraryMedia && !libItem.id.startsWith('folder-') && !libItem.id.startsWith('media-bg-')) {
        await onSaveLibraryMedia(libItem.id, {
          title: safeTitle,
          folder: subtitleOrFolder.trim(),
          category,
        });
      }

      if (plItem || opts.addToPlaylist || opts.sendToPreview || opts.sendToLive) {
        let nextCompanionId: string | null = null;
        let nextCompanionTitle: string | undefined;
        let nextCompanionRaw: string | undefined;
        let nextCompanionSlides: PlaylistItem['companionSlides'] | undefined;

        if (supportsPlaybackAndLyrics) {
          if (companionMode === 'song' && selectedDbSong) {
            nextCompanionId = selectedDbSong.id;
            nextCompanionTitle = selectedDbSong.title;
            nextCompanionRaw = selectedDbSong.rawLyrics;
            nextCompanionSlides = selectedDbSong.slides;
            if (syncMediaKey) {
              saveMediaSongBinding(syncMediaKey, {
                songId: selectedDbSong.id,
                themeId: companionThemeId || undefined,
                updatedAt: Date.now(),
              });
            }
          } else if (companionMode === 'custom' && companionRawLyrics.trim()) {
            const customSlides = generateSlidesFromLyrics(
              companionRawLyrics,
              typography.displayMode,
              typography.longTextPolicy
            );
            nextCompanionId = `custom-video-lyric-${plItem?.id || Date.now()}`;
            nextCompanionTitle = companionTitle.trim() || safeTitle;
            nextCompanionRaw = companionRawLyrics.trim();
            nextCompanionSlides = customSlides;
          } else if (syncMediaKey) {
            saveMediaSongBinding(syncMediaKey, null);
          }
        }

        const baseSlides: PlaylistItem['slides'] = plItem?.slides?.length
          ? plItem.slides.map((sl) => ({
              ...sl,
              label: safeTitle,
              imageFit: detectedKind === 'image' ? mediaFit : sl.imageFit,
            }))
          : [
              {
                id: `sl-media-${Date.now()}`,
                label: safeTitle,
                text: '',
                lines: [],
                backgroundUrl: detectedKind === 'audio' ? undefined : mediaUrl,
                backgroundType:
                  detectedKind === 'audio'
                    ? undefined
                    : detectedKind === 'image'
                    ? 'image'
                    : 'video',
                isVisualSlide: detectedKind === 'image',
                imageFit: detectedKind === 'image' ? mediaFit : undefined,
              },
            ];

        const nextPlaylistItem: PlaylistItem = plItem
          ? {
              ...plItem,
              title: safeTitle,
              subtitle: subtitleOrFolder.trim() || plItem.subtitle,
              slides: baseSlides,
              mediaFit: detectedKind === 'image' ? mediaFit : plItem.mediaFit,
              mediaLoop: supportsPlaybackAndLyrics ? mediaLoop : undefined,
              mediaVolume: supportsPlaybackAndLyrics ? mediaVolume : undefined,
              mediaRate: supportsPlaybackAndLyrics ? mediaRate : undefined,
              companionSongId: nextCompanionId,
              companionSongTitle: nextCompanionTitle,
              companionRawLyrics: nextCompanionRaw,
              companionSlides: nextCompanionSlides,
              companionThemeId: nextCompanionId ? companionThemeId || undefined : undefined,
            }
          : {
              id: `pl-media-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              type: 'media',
              sourceId: libItem?.id || mediaUrl,
              title: safeTitle,
              subtitle: subtitleOrFolder.trim() || (detectedKind === 'image' ? 'FOTO / GAMBAR' : detectedKind.toUpperCase()),
              backgroundUrl: mediaUrl,
              backgroundType: detectedKind === 'audio' ? 'color' : detectedKind === 'image' ? 'image' : 'video',
              operatorNotes: detectedKind,
              slides: baseSlides,
              mediaFit: detectedKind === 'image' ? mediaFit : undefined,
              mediaLoop: supportsPlaybackAndLyrics ? mediaLoop : undefined,
              mediaVolume: supportsPlaybackAndLyrics ? mediaVolume : undefined,
              mediaRate: supportsPlaybackAndLyrics ? mediaRate : undefined,
              companionSongId: nextCompanionId,
              companionSongTitle: nextCompanionTitle,
              companionRawLyrics: nextCompanionRaw,
              companionSlides: nextCompanionSlides,
              companionThemeId: nextCompanionId ? companionThemeId || undefined : undefined,
            };

        await onSavePlaylistMedia(nextPlaylistItem, {
          sendToPreview: opts.sendToPreview,
          sendToLive: opts.sendToLive,
          addIfMissing: Boolean(!plItem && opts.addToPlaylist),
        });
      }

      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  const KindIcon =
    detectedKind === 'youtube'
      ? Youtube
      : detectedKind === 'audio'
      ? Music2
      : detectedKind === 'image'
      ? ImageIcon
      : Film;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col overflow-hidden bg-[#100A24] border-violet-400/30 text-violet-50 p-4 sm:p-5">
        <DialogHeader className="pb-2 shrink-0 pr-8">
          <DialogTitle className="flex items-center gap-2 text-base font-bold text-white truncate">
            <KindIcon className="h-4 w-4 text-violet-300 shrink-0" />
            <span className="truncate">
              Editor Media — {title || plItem?.title || libItem?.title || 'Item Media'}
            </span>
          </DialogTitle>
          <p className="text-xs text-violet-200/70">
            Atur judul media, preferensi pemutaran, serta lirik lagu opsional khusus untuk media ini.
          </p>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto space-y-4 pr-1">
          {/* Identitas Media */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7 space-y-1">
              <label className="text-[11px] font-medium text-violet-200/80">Judul Media</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Nama video / lagu instrumen / gambar..."
                className="h-9 text-xs bg-[#171033] border-violet-400/25"
              />
            </div>
            <div className="sm:col-span-5 space-y-1">
              <label className="text-[11px] font-medium text-violet-200/80">
                {libItem ? 'Folder / Label' : 'Keterangan / Sub Judul'}
              </label>
              <Input
                value={subtitleOrFolder}
                onChange={(e) => setSubtitleOrFolder(e.target.value)}
                placeholder={libItem ? 'Mis. Latar Ibadah' : 'Opsional'}
                className="h-9 text-xs bg-[#171033] border-violet-400/25"
              />
            </div>
          </div>

          {libItem && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-violet-400/15">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-violet-200/80">Kategori Pustaka Media</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as MediaCategory)}
                  aria-label="Kategori Media"
                  className="w-full h-9 rounded-lg border border-violet-400/25 bg-[#171033] px-2.5 text-xs text-white"
                >
                  {MEDIA_CATEGORIES.filter((c: MediaCategory) => c !== 'Generated AI Media').map((cat: MediaCategory) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1 flex flex-col justify-end">
                <span className="text-[11px] text-violet-200/70 truncate">
                  Tipe: {detectedKind.toUpperCase()}
                  {libItem.durationSec ? ` · ${Math.round(libItem.durationSec)} dtk` : ''}
                </span>
              </div>
            </div>
          )}

          {/* Pengaturan Gambar atau Pemutaran Video/Audio */}
          {detectedKind === 'image' ? (
            <div className="pt-3 border-t border-violet-400/15 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-white">Mode Tampilan Gambar di Proyektor</p>
                <p className="text-[11px] text-violet-200/65">
                  Pilih utuh (Contain) agar tidak terpotong atau penuh layar (Cover).
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-violet-400/25 bg-[#171033] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setMediaFit('contain')}
                  className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap transition-colors ${
                    mediaFit === 'contain' ? 'bg-violet-600 text-white' : 'text-violet-200/80 hover:text-white'
                  }`}
                >
                  Utuh (Contain)
                </button>
                <button
                  type="button"
                  onClick={() => setMediaFit('cover')}
                  className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap transition-colors ${
                    mediaFit === 'cover' ? 'bg-violet-600 text-white' : 'text-violet-200/80 hover:text-white'
                  }`}
                >
                  Penuh Layar (Cover)
                </button>
              </div>
            </div>
          ) : (
            <div className="pt-3 border-t border-violet-400/15 space-y-3">
              <p className="text-xs font-semibold text-white">Pengaturan Pemutaran Bawaan</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                <label className="inline-flex items-center gap-2 text-xs text-violet-100 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={mediaLoop}
                    onChange={(e) => setMediaLoop(e.target.checked)}
                    className="rounded border-violet-400 accent-violet-500"
                  />
                  <Repeat className="h-3.5 w-3.5 text-violet-300" />
                  Ulang Otomatis (Loop)
                </label>

                <div className="flex items-center gap-2">
                  <Volume2 className="h-3.5 w-3.5 text-violet-300 shrink-0" />
                  <span className="text-[11px] text-violet-200/80 whitespace-nowrap">Volume</span>
                  <Slider
                    value={[Math.round(mediaVolume * 100)]}
                    min={0}
                    max={100}
                    step={5}
                    onValueChange={([v]) => setMediaVolume(v / 100)}
                  />
                  <span className="text-[11px] font-mono tabular-nums text-violet-200 w-9 text-right">
                    {Math.round(mediaVolume * 100)}%
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2">
                  <span className="text-[11px] text-violet-200/80">Kecepatan</span>
                  <select
                    value={String(mediaRate)}
                    onChange={(e) => setMediaRate(Number(e.target.value) || 1)}
                    aria-label="Kecepatan Putar Media"
                    className="h-8 rounded-lg border border-violet-400/25 bg-[#171033] px-2 text-xs text-white font-mono tabular-nums"
                  >
                    {[0.5, 0.75, 1, 1.25, 1.5].map((r) => (
                      <option key={r} value={r}>
                        {r}x
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Lirik Pendamping Opsional (Khusus Video / YouTube / Audio) */}
          {supportsPlaybackAndLyrics && (
            <div className="pt-3 border-t border-violet-400/15 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-white">
                    Lirik Lagu di Video Ini <span className="font-normal text-violet-300/75">(Opsional)</span>
                  </p>
                  <p className="text-[11px] text-violet-200/65">
                    Jika dipasang, saat video diputar Anda langsung bisa klik/geser lirik Live tanpa memasukkan lagu ulang. Biarkan kosong untuk putar video biasa.
                  </p>
                </div>
              </div>

              <div className="inline-flex flex-wrap rounded-lg border border-violet-400/25 bg-[#171033] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setCompanionMode('none')}
                  className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap transition-colors ${
                    companionMode === 'none'
                      ? 'bg-violet-600 text-white'
                      : 'text-violet-200/80 hover:text-white'
                  }`}
                >
                  Video Saja (Bawaan)
                </button>
                <button
                  type="button"
                  onClick={() => setCompanionMode('song')}
                  className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap transition-colors ${
                    companionMode === 'song'
                      ? 'bg-violet-600 text-white'
                      : 'text-violet-200/80 hover:text-white'
                  }`}
                >
                  Pilih dari Database Lagu
                </button>
                <button
                  type="button"
                  onClick={() => setCompanionMode('custom')}
                  className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap transition-colors ${
                    companionMode === 'custom'
                      ? 'bg-violet-600 text-white'
                      : 'text-violet-200/80 hover:text-white'
                  }`}
                >
                  Tulis / Tempel Lirik Khusus
                </button>
              </div>

              {companionMode === 'song' && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="h-3.5 w-3.5 text-violet-300/65 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <Input
                        value={songQuery}
                        onChange={(e) => setSongQuery(e.target.value)}
                        placeholder="Cari judul lagu atau potongan lirik..."
                        className="pl-8 h-8 text-xs bg-[#171033] border-violet-400/25"
                      />
                    </div>
                    <select
                      value={companionThemeId}
                      onChange={(e) => setCompanionThemeId(e.target.value)}
                      aria-label="Tema Teks Lirik Video"
                      className="h-8 rounded-lg border border-violet-400/25 bg-[#171033] px-2.5 text-xs text-white max-w-[220px]"
                    >
                      <option value="">Tema Lirik Default Global</option>
                      {themes.map((th) => (
                        <option key={th.id} value={th.id}>
                          Tema: {th.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedDbSong && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-400/35 bg-emerald-950/25 px-3 py-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-emerald-100 truncate">
                          Lagu terpasang: {selectedDbSong.title}
                        </p>
                        <p className="text-[11px] text-emerald-200/75 truncate">
                          {selectedDbSong.artist || 'Database Songs'} · {selectedDbSong.slides?.length || 0} slide
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCompanionSongId('');
                          setCompanionMode('none');
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-rose-200 hover:bg-rose-500/25 whitespace-nowrap"
                      >
                        <Trash2 className="h-3 w-3" /> Lepas Lirik
                      </button>
                    </div>
                  )}

                  <div className="max-h-44 overflow-y-auto divide-y divide-violet-400/15 rounded-lg border border-violet-400/20 bg-[#140E2C]">
                    {filteredSongs.map((s) => {
                      const active = companionSongId === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setCompanionSongId(s.id);
                            setCompanionTitle(s.title);
                            setCompanionRawLyrics(s.rawLyrics || '');
                          }}
                          className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                            active
                              ? 'bg-violet-600/30 text-white'
                              : 'hover:bg-violet-500/15 text-violet-100'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium truncate">{s.title}</p>
                            <p className="text-[10.5px] text-violet-200/65 truncate">
                              {s.artist || 'Tanpa Artis'} · {(s.rawLyrics || '').replace(/\n+/g, ' / ').slice(0, 75)}
                            </p>
                          </div>
                          {active && (
                            <span className="text-[10.5px] font-semibold text-emerald-300 shrink-0">
                              Dipilih
                            </span>
                          )}
                        </button>
                      );
                    })}
                    {filteredSongs.length === 0 && (
                      <p className="p-4 text-center text-xs text-violet-200/65">
                        Tidak ada lagu yang cocok dengan pencarian &quot;{songQuery}&quot;.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {companionMode === 'custom' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Input
                      value={companionTitle}
                      onChange={(e) => setCompanionTitle(e.target.value)}
                      placeholder="Judul Lirik Pendamping (opsional)..."
                      className="h-8 text-xs bg-[#171033] border-violet-400/25"
                    />
                    <select
                      value={companionThemeId}
                      onChange={(e) => setCompanionThemeId(e.target.value)}
                      aria-label="Tema Lirik Khusus Video"
                      className="h-8 rounded-lg border border-violet-400/25 bg-[#171033] px-2.5 text-xs text-white"
                    >
                      <option value="">Tema Lirik Default Global</option>
                      {themes.map((th) => (
                        <option key={th.id} value={th.id}>
                          Tema: {th.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Textarea
                    rows={5}
                    value={companionRawLyrics}
                    onChange={(e) => setCompanionRawLyrics(e.target.value)}
                    placeholder="Ketik atau tempel lirik lagu khusus untuk video ini... (baris kosong memisahkan bait)"
                    className="text-xs bg-[#171033] border-violet-400/25 leading-relaxed"
                  />
                  <p className="text-[11px] text-violet-200/65 tabular-nums">
                    Terbaca {customSlidesPreview.length} slide lirik siap tampil saat video diputar.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="shrink-0 flex flex-wrap justify-end gap-2 pt-3 mt-2 border-t border-violet-400/20">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          {plItem ? (
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={saving}
                onClick={() => void handleSave({ sendToPreview: false })}
              >
                Simpan Perubahan
              </Button>
              <Button
                type="button"
                variant="live"
                size="sm"
                disabled={saving}
                onClick={() => void handleSave({ sendToPreview: true })}
              >
                <Send className="h-3.5 w-3.5" /> Simpan &amp; Preview
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={saving}
                onClick={() => void handleSave({ addToPlaylist: false })}
              >
                Simpan Info Media
              </Button>
              <Button
                type="button"
                variant="live"
                size="sm"
                disabled={saving}
                onClick={() => void handleSave({ addToPlaylist: true, sendToPreview: true })}
              >
                <Send className="h-3.5 w-3.5" /> Simpan &amp; Tambah ke Playlist
              </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
