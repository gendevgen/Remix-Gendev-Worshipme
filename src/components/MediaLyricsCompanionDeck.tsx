import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Music,
  Repeat,
  Search,
  SkipBack,
  SkipForward,
  Sparkles,
  X,
} from 'lucide-react';
import { api } from '@/src/services/api';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import type { PlaylistItem, SlideContent, Song, TypographyConfig } from '@/src/types';
import { formatDuration } from '@/src/lib/utils';
import { resolveSongCueSlides } from '@/src/utils/lyricsTools';
import {
  captureVideoFrameBase64,
  findBestMatchingSongs,
  findCueSlideIndexAtTime,
  getMediaSongBinding,
  saveMediaSongBinding,
  serializeSlidesForAiSync,
  subscribeAttachSongToPreviewMedia,
  type MediaLiveOutputMode,
  type MediaLyricCue,
} from '@/src/utils/mediaLyricsSync';
import { getThemeById } from '@/src/utils/worshipThemes';

export interface MediaLyricsCompanionDeckProps {
  mediaTitle: string;
  mediaKind: 'video' | 'audio' | 'youtube';
  syncMediaKey: string;
  songs: Song[];
  isPlaying: boolean;
  currentTime: number;
  getAuthoritativeTime: () => number;
  getDuration: () => number;
  getCaptureVideoElement: () => HTMLVideoElement | null;
  liveOutputMode: MediaLiveOutputMode | 'none';
  attachedSong: Song | null;
  attachedSlideIndex: number;
  selectedLyricThemeId: string;
  onAttachedSongChange: (songId: string | null) => void;
  onAttachedSlideIndexChange: (slideIdx: number) => void;
  onSelectedLyricThemeChange: (themeId: string) => void;
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
  onPushLyricsToLive: (
    mode: 'video_with_lyrics' | 'lyrics_only',
    slideIndex: number,
    openProjectorIfNeeded?: boolean,
    songOverride?: Song,
    themeOverrideId?: string
  ) => Promise<void>;
  onBuildSongLiveBundle: (
    song: Song,
    themeOverrideId?: string
  ) => { item: PlaylistItem; typography: TypographyConfig };
  initialCompanionSongId?: string | null;
  initialCompanionThemeId?: string;
  virtualCompanionSong?: Song | null;
  onCompanionBindingChange?: (patch: {
    companionSongId: string | null;
    companionSongTitle?: string;
    companionRawLyrics?: string;
    companionSlides?: SlideContent[];
    companionThemeId?: string;
  }) => void;
}

export function MediaLyricsCompanionDeck({
  mediaTitle,
  mediaKind,
  syncMediaKey,
  songs,
  isPlaying,
  currentTime,
  getAuthoritativeTime,
  getDuration,
  getCaptureVideoElement,
  liveOutputMode,
  attachedSong,
  attachedSlideIndex,
  selectedLyricThemeId,
  onAttachedSongChange,
  onAttachedSlideIndexChange,
  onSelectedLyricThemeChange,
  scrollContainerRef,
  onPushLyricsToLive,
  onBuildSongLiveBundle,
  initialCompanionSongId = null,
  initialCompanionThemeId = '',
  virtualCompanionSong = null,
  onCompanionBindingChange,
}: MediaLyricsCompanionDeckProps) {
  const { settings, themes, playlist, liveState, updateLive, notify } = useWorshipStore();

  const [songSearchQuery, setSongSearchQuery] = useState('');
  const [showSongPicker, setShowSongPicker] = useState(false);
  const [aiCues, setAiCues] = useState<MediaLyricCue[]>([]);
  const [aiFollowEnabled, setAiFollowEnabled] = useState(false);
  const [aiBusyMode, setAiBusyMode] = useState<'match' | 'sync' | 'timeline' | null>(null);
  const [aiStatusNote, setAiStatusNote] = useState<string | null>(null);

  const slideRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const lastAiVisionCheckAtRef = useRef(0);
  const lastAutoFollowedCueKeyRef = useRef('');

  // Restore saved or Playlist-attached media->song binding cleanly when media or companion metadata switches
  useEffect(() => {
    setSongSearchQuery('');
    setAiStatusNote(null);
    lastAutoFollowedCueKeyRef.current = '';
    if (!syncMediaKey) {
      onAttachedSongChange(null);
      onAttachedSlideIndexChange(0);
      onSelectedLyricThemeChange('');
      setAiCues([]);
      setShowSongPicker(false);
      return;
    }

    const saved = getMediaSongBinding(syncMediaKey);

    if (initialCompanionSongId || virtualCompanionSong) {
      const explicitSongId = initialCompanionSongId || virtualCompanionSong?.id || null;
      const explicitExists =
        Boolean(virtualCompanionSong && virtualCompanionSong.id === explicitSongId) ||
        Boolean(explicitSongId && songs.some((s) => s.id === explicitSongId));
      if (explicitSongId && explicitExists) {
        onAttachedSongChange(explicitSongId);
        onSelectedLyricThemeChange(initialCompanionThemeId || saved?.themeId || '');
        setAiCues(
          saved && saved.songId === explicitSongId && Array.isArray(saved.cues)
            ? saved.cues
            : []
        );
        const liveMatchesExplicit =
          liveState.item?.type === 'song' &&
          liveState.item.id?.startsWith('media-lyric-') &&
          liveState.item.sourceId === explicitSongId;
        onAttachedSlideIndexChange(liveMatchesExplicit ? Math.max(0, liveState.slideIndex) : 0);
        setShowSongPicker(false);
        return;
      }
    }

    if (saved && songs.some((s) => s.id === saved.songId)) {
      onAttachedSongChange(saved.songId);
      onSelectedLyricThemeChange(saved.themeId || '');
      setAiCues(Array.isArray(saved.cues) ? saved.cues : []);
      const liveMatchesSaved =
        liveState.item?.type === 'song' &&
        liveState.item.id?.startsWith('media-lyric-') &&
        liveState.item.sourceId === saved.songId;
      onAttachedSlideIndexChange(liveMatchesSaved ? Math.max(0, liveState.slideIndex) : 0);
      setShowSongPicker(false);
      return;
    }

    if (
      liveState.item?.type === 'song' &&
      liveState.item.id?.startsWith('media-lyric-') &&
      liveState.item.sourceId &&
      songs.some((s) => s.id === liveState.item?.sourceId)
    ) {
      onAttachedSongChange(liveState.item.sourceId);
      onAttachedSlideIndexChange(Math.max(0, liveState.slideIndex));
      onSelectedLyricThemeChange('');
      setAiCues([]);
      setShowSongPicker(false);
      return;
    }

    onAttachedSongChange(null);
    onAttachedSlideIndexChange(0);
    onSelectedLyricThemeChange('');
    setAiCues([]);
    setShowSongPicker(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncMediaKey, initialCompanionSongId, initialCompanionThemeId, virtualCompanionSong?.id]);

  // Restore saved binding if songs catalog finishes loading after media mount
  useEffect(() => {
    if (!syncMediaKey || attachedSong || songs.length === 0) return;
    if (initialCompanionSongId && songs.some((s) => s.id === initialCompanionSongId)) {
      onAttachedSongChange(initialCompanionSongId);
      onSelectedLyricThemeChange(initialCompanionThemeId || '');
      return;
    }
    const saved = getMediaSongBinding(syncMediaKey);
    if (saved && songs.some((s) => s.id === saved.songId)) {
      onAttachedSongChange(saved.songId);
      onSelectedLyricThemeChange(saved.themeId || '');
      setAiCues(Array.isArray(saved.cues) ? saved.cues : []);
    }
  }, [
    attachedSong,
    initialCompanionSongId,
    initialCompanionThemeId,
    onAttachedSongChange,
    onSelectedLyricThemeChange,
    songs,
    syncMediaKey,
  ]);

  const suggestedSongMatches = useMemo(
    () => findBestMatchingSongs(mediaTitle, songs, 5),
    [mediaTitle, songs]
  );

  const filteredSongsForPicker = useMemo(() => {
    const q = songSearchQuery.trim().toLowerCase();
    const playlistSongIds = new Set(
      playlist.filter((p) => p.type === 'song' && p.sourceId).map((p) => p.sourceId!)
    );
    const pool = q
      ? songs.filter(
          (s) =>
            (s.title || '').toLowerCase().includes(q) ||
            (s.artist || '').toLowerCase().includes(q) ||
            (s.rawLyrics || '').toLowerCase().includes(q)
        )
      : [
          ...suggestedSongMatches.map((m) => m.song),
          ...songs.filter((s) => playlistSongIds.has(s.id)),
          ...songs,
        ];

    const seen = new Set<string>();
    const deduped: Song[] = [];
    for (const s of pool) {
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      deduped.push(s);
      if (deduped.length >= 30) break;
    }
    return deduped;
  }, [playlist, songSearchQuery, songs, suggestedSongMatches]);

  const attachedBundle = useMemo(() => {
    if (!attachedSong) return null;
    return onBuildSongLiveBundle(attachedSong, selectedLyricThemeId);
  }, [attachedSong, onBuildSongLiveBundle, selectedLyricThemeId]);

  const attachedSlides: SlideContent[] = attachedBundle?.item.slides ?? [];
  const safeSlideIdx = Math.min(Math.max(0, attachedSlides.length - 1), Math.max(0, attachedSlideIndex));

  // Identical A / R / E cue calculation as regular Song Lyrics panel in EasyWorshipConsole.tsx!
  const resolvedCues = useMemo(() => {
    if (!attachedSong || attachedSlides.length === 0) return null;
    return resolveSongCueSlides(attachedSlides, attachedSong.cues, attachedSong.rawLyrics || '');
  }, [attachedSlides, attachedSong]);

  const handleAttachSong = useCallback(
    (song: Song, initialCues?: MediaLyricCue[]) => {
      onAttachedSongChange(song.id);
      onAttachedSlideIndexChange(0);
      setShowSongPicker(false);
      setSongSearchQuery('');
      const cuesToSave = initialCues ?? [];
      setAiCues(cuesToSave);
      if (syncMediaKey) {
        saveMediaSongBinding(syncMediaKey, {
          songId: song.id,
          themeId: selectedLyricThemeId || undefined,
          cues: cuesToSave.length > 0 ? cuesToSave : undefined,
          updatedAt: Date.now(),
        });
      }
      onCompanionBindingChange?.({
        companionSongId: song.id,
        companionSongTitle: song.title,
        companionRawLyrics: song.rawLyrics,
        companionSlides: song.slides,
        companionThemeId: selectedLyricThemeId || undefined,
      });
      // If Live Lirik or Video+Lirik is already active, seamlessly swap lyrics on Live without stopping Preview video!
      if (liveOutputMode === 'lyrics_only' || liveOutputMode === 'video_with_lyrics') {
        void onPushLyricsToLive(liveOutputMode, 0, false, song, selectedLyricThemeId);
      }
      notify(`Lagu "${song.title}" ditambahkan di bawah media.`);
    },
    [
      liveOutputMode,
      notify,
      onAttachedSlideIndexChange,
      onAttachedSongChange,
      onCompanionBindingChange,
      onPushLyricsToLive,
      selectedLyricThemeId,
      syncMediaKey,
    ]
  );

  // Listen for "+ Lirik ke Media" clicks from the bottom Songs database tab
  useEffect(() => {
    return subscribeAttachSongToPreviewMedia((songId) => {
      const target = songs.find((s) => s.id === songId);
      if (target) handleAttachSong(target);
    });
  }, [handleAttachSong, songs]);

  const handleDetachSong = useCallback(() => {
    onAttachedSongChange(null);
    onAttachedSlideIndexChange(0);
    setAiCues([]);
    setAiFollowEnabled(false);
    setAiStatusNote(null);
    if (syncMediaKey) {
      saveMediaSongBinding(syncMediaKey, null);
    }
    onCompanionBindingChange?.({
      companionSongId: null,
      companionSongTitle: undefined,
      companionRawLyrics: undefined,
      companionSlides: undefined,
      companionThemeId: undefined,
    });
  }, [onAttachedSlideIndexChange, onAttachedSongChange, onCompanionBindingChange, syncMediaKey]);

  const handleSelectSlide = useCallback(
    async (nextIdx: number, forceGoLiveLyrics = false) => {
      if (attachedSlides.length === 0) return;
      const maxIdx = Math.max(0, attachedSlides.length - 1);
      const clamped = Math.min(maxIdx, Math.max(0, nextIdx));
      onAttachedSlideIndexChange(clamped);

      if (forceGoLiveLyrics) {
        const targetMode =
          liveOutputMode === 'video_with_lyrics' ? 'video_with_lyrics' : 'lyrics_only';
        await onPushLyricsToLive(targetMode, clamped, true);
      } else if (liveOutputMode === 'lyrics_only' || liveOutputMode === 'video_with_lyrics') {
        await onPushLyricsToLive(liveOutputMode, clamped, false);
      }
    },
    [attachedSlides.length, liveOutputMode, onAttachedSlideIndexChange, onPushLyricsToLive]
  );

  const handleJumpCue = useCallback(
    (role: 'start' | 'reff' | 'ending') => {
      if (!resolvedCues) return;
      const targetIdx =
        role === 'start'
          ? resolvedCues.startIndex
          : role === 'reff'
          ? resolvedCues.reffIndex
          : resolvedCues.endingIndex;
      void handleSelectSlide(targetIdx, false);
    },
    [handleSelectSlide, resolvedCues]
  );

  // Scroll ONLY inside the Box 2 lyrics container — never scroll Box 1 video or parent page
  useEffect(() => {
    const container = scrollContainerRef?.current;
    const btn = slideRefs.current[safeSlideIdx];
    if (!container || !btn) return;
    const cRect = container.getBoundingClientRect();
    const bRect = btn.getBoundingClientRect();
    if (bRect.top < cRect.top + 6 || bRect.bottom > cRect.bottom - 6) {
      const targetTop =
        container.scrollTop +
        (bRect.top - cRect.top) -
        Math.max(8, (cRect.height - bRect.height) / 3);
      container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    }
  }, [safeSlideIdx, attachedSong?.id, scrollContainerRef]);

  // IDENTICAL Keyboard Shortcuts as regular Song Lyrics:
  // ArrowRight / ArrowDown -> Next Lyric Slide; ArrowLeft / ArrowUp -> Prev Lyric Slide
  // Captured in capture phase so useWorshipStore's global shortcut doesn't overwrite Preview media.
  useEffect(() => {
    if (!attachedSong || attachedSlides.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          target.getAttribute('role') === 'slider')
      ) {
        return;
      }
      const nextKey = settings.shortcuts?.nextSlide || 'ArrowRight';
      const prevKey = settings.shortcuts?.prevSlide || 'ArrowLeft';

      if (e.key === nextKey || e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        void handleSelectSlide(safeSlideIdx + 1, false);
      } else if (e.key === prevKey || e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        void handleSelectSlide(safeSlideIdx - 1, false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    attachedSlides.length,
    attachedSong,
    handleSelectSlide,
    safeSlideIdx,
    settings.shortcuts?.nextSlide,
    settings.shortcuts?.prevSlide,
  ]);

  const handleThemeChange = useCallback(
    (nextThemeId: string) => {
      onSelectedLyricThemeChange(nextThemeId);
      if (syncMediaKey && attachedSong) {
        saveMediaSongBinding(syncMediaKey, {
          songId: attachedSong.id,
          themeId: nextThemeId || undefined,
          cues: aiCues.length > 0 ? aiCues : undefined,
          updatedAt: Date.now(),
        });
      }
      if (attachedSong) {
        onCompanionBindingChange?.({
          companionSongId: attachedSong.id,
          companionSongTitle: attachedSong.title,
          companionRawLyrics: attachedSong.rawLyrics,
          companionSlides: attachedSong.slides,
          companionThemeId: nextThemeId || undefined,
        });
      }
      if (liveOutputMode === 'lyrics_only' && attachedSong) {
        const { item, typography } = onBuildSongLiveBundle(attachedSong, nextThemeId);
        void updateLive({
          item,
          typography,
          slideIndex: safeSlideIdx,
        });
      }
    },
    [
      aiCues,
      attachedSong,
      liveOutputMode,
      onBuildSongLiveBundle,
      onCompanionBindingChange,
      onSelectedLyricThemeChange,
      safeSlideIdx,
      syncMediaKey,
      updateLive,
    ]
  );

  // Google Gemini AI: Match Song from DB
  const handleAiMatchSong = useCallback(async () => {
    if (songs.length === 0) {
      notify('Daftar lagu di database Songs masih kosong.');
      return;
    }
    setAiBusyMode('match');
    setAiStatusNote(null);
    try {
      const frame = captureVideoFrameBase64(getCaptureVideoElement(), 480);
      const topFuzzy = findBestMatchingSongs(mediaTitle, songs, 10).map((m) => m.song);
      const plSongs = playlist
        .filter((p) => p.type === 'song' && p.sourceId)
        .map((p) => songs.find((s) => s.id === p.sourceId))
        .filter((s): s is Song => Boolean(s));
      const pool: Song[] = [];
      const seen = new Set<string>();
      for (const s of [...topFuzzy, ...plSongs, ...songs]) {
        if (seen.has(s.id)) continue;
        seen.add(s.id);
        pool.push(s);
        if (pool.length >= 24) break;
      }

      const res = await api.syncMediaLyricsWithAi({
        mode: 'match_song',
        mediaTitle,
        frameBase64: frame?.base64,
        frameMimeType: frame?.mimeType,
        candidateSongs: pool.map((s) => ({
          id: s.id,
          title: s.title,
          snippet: (s.rawLyrics || s.slides?.[0]?.text || '').slice(0, 120),
        })),
      });

      const found = res.matchedSongId ? songs.find((s) => s.id === res.matchedSongId) : null;
      if (found) {
        handleAttachSong(found);
        setAiStatusNote(`Gemini (${res.activeModel}): ${res.reason || found.title}`);
      } else {
        setAiStatusNote(res.reason || 'Belum ada lagu yang cocok otomatis di Songs.');
        setShowSongPicker(true);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mencocokkan lagu dengan Google Gemini.';
      setAiStatusNote(msg);
      notify(msg);
    } finally {
      setAiBusyMode(null);
    }
  }, [getCaptureVideoElement, handleAttachSong, mediaTitle, notify, playlist, songs]);

  // Google Gemini AI: Sync Current Video Frame + Timestamp to Slide
  const handleAiSyncNow = useCallback(
    async (silentIfNoChange = false) => {
      if (!attachedSong || attachedSlides.length === 0) {
        if (!silentIfNoChange) {
          setShowSongPicker(true);
          notify('Pasang lagu dari Songs terlebih dahulu sebelum AI Sync.');
        }
        return;
      }
      setAiBusyMode('sync');
      lastAiVisionCheckAtRef.current = performance.now();
      try {
        const frame = captureVideoFrameBase64(getCaptureVideoElement(), 480);
        const res = await api.syncMediaLyricsWithAi({
          mode: 'sync_frame',
          mediaTitle,
          currentTimeSec: getAuthoritativeTime(),
          durationSec: getDuration(),
          frameBase64: frame?.base64,
          frameMimeType: frame?.mimeType,
          slides: serializeSlidesForAiSync(attachedSlides),
        });

        const nextIdx = Math.min(
          attachedSlides.length - 1,
          Math.max(0, Math.round(res.matchedSlideIndex ?? 0))
        );
        const screenTag = res.detectedScreenText ? ` "${res.detectedScreenText}" ->` : '';
        setAiStatusNote(`Gemini:${screenTag} Slide #${nextIdx + 1} (${res.reason || res.phase || 'Sinkron'})`);
        await handleSelectSlide(nextIdx, false);
      } catch (err) {
        if (!silentIfNoChange) {
          const msg = err instanceof Error ? err.message : 'Gagal menjalankan Google Gemini AI Sync.';
          setAiStatusNote(msg);
          notify(msg);
        }
      } finally {
        setAiBusyMode(null);
      }
    },
    [
      attachedSlides,
      attachedSong,
      getAuthoritativeTime,
      getCaptureVideoElement,
      getDuration,
      handleSelectSlide,
      mediaTitle,
      notify,
    ]
  );

  // Google Gemini AI: Build Timestamp Cues across the entire song + A/R/E Song Cues
  const handleAiCueAndTimeline = useCallback(async () => {
    if (!attachedSong || attachedSlides.length === 0) {
      setShowSongPicker(true);
      notify('Pasang lagu dari Songs terlebih dahulu.');
      return;
    }
    setAiBusyMode('timeline');
    try {
      const res = await api.syncMediaLyricsWithAi({
        mode: 'build_timeline',
        mediaTitle,
        durationSec: getDuration() || 210,
        slides: serializeSlidesForAiSync(attachedSlides),
      });
      const cues = Array.isArray(res.cues) ? res.cues : [];
      setAiCues(cues);
      if (syncMediaKey) {
        saveMediaSongBinding(syncMediaKey, {
          songId: attachedSong.id,
          themeId: selectedLyricThemeId || undefined,
          cues,
          updatedAt: Date.now(),
        });
      }
      if (cues.length > 0) setAiFollowEnabled(true);
      setAiStatusNote(res.summary || `Gemini menyusun ${cues.length} penanda waktu lirik.`);
      notify(res.summary || `AI Cue & Peta Waktu siap (${cues.length} cue) — Auto-Ikuti aktif.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyusun peta waktu lirik Gemini.';
      setAiStatusNote(msg);
      notify(msg);
    } finally {
      setAiBusyMode(null);
    }
  }, [attachedSlides, attachedSong, getDuration, notify, selectedLyricThemeId, syncMediaKey]);

  // Auto-Follow Lyrics as Preview video plays
  useEffect(() => {
    if (!aiFollowEnabled || !isPlaying || !attachedSong || attachedSlides.length === 0) return;
    if (aiCues.length > 0) {
      const targetIdx = findCueSlideIndexAtTime(aiCues, currentTime);
      if (targetIdx !== null && targetIdx >= 0 && targetIdx < attachedSlides.length) {
        const cueKey = `${attachedSong.id}:${targetIdx}`;
        if (lastAutoFollowedCueKeyRef.current !== cueKey) {
          lastAutoFollowedCueKeyRef.current = cueKey;
          if (targetIdx !== safeSlideIdx) {
            void handleSelectSlide(targetIdx, false);
          }
        }
      }
      return;
    }
    const now = performance.now();
    if (mediaKind !== 'audio' && !aiBusyMode && now - lastAiVisionCheckAtRef.current >= 7000) {
      void handleAiSyncNow(true);
    }
  }, [
    aiBusyMode,
    aiCues,
    aiFollowEnabled,
    attachedSlides.length,
    attachedSong,
    currentTime,
    handleAiSyncNow,
    handleSelectSlide,
    isPlaying,
    mediaKind,
    safeSlideIdx,
  ]);

  // Also allow theme validation
  void getThemeById;

  return (
    <div className="px-2.5 py-2 space-y-1.5">
      {/* Header: Song Title / Picker + Slide Prev/Next (Left/Right Arrows) + AI Match */}
      <div className="flex flex-wrap items-center justify-between gap-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <Music className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
          <span className="text-[11px] font-semibold text-white truncate">
            {attachedSong ? attachedSong.title : 'Lirik Lagu dari Songs'}
          </span>
          {liveOutputMode === 'lyrics_only' && (
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/25 border border-emerald-400/50 text-[9.5px] font-semibold text-emerald-200 shrink-0">
              Live Lirik · Preview Jalan
            </span>
          )}
          {liveOutputMode === 'video_with_lyrics' && (
            <span className="px-1.5 py-0.5 rounded bg-violet-500/25 border border-violet-400/50 text-[9.5px] font-semibold text-violet-100 shrink-0">
              Video + Lirik
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {attachedSong && attachedSlides.length > 0 && (
            <div className="inline-flex items-center h-6 rounded-full border border-violet-400/25 bg-[#150F30]/90 px-0.5 gap-0.5">
              <button
                type="button"
                onClick={() => void handleSelectSlide(safeSlideIdx - 1, false)}
                disabled={safeSlideIdx <= 0}
                title="Slide Sebelumnya (Panah Kiri / Atas)"
                aria-label="Slide Sebelumnya"
                className="h-5 w-5 rounded-full inline-flex items-center justify-center text-violet-200 hover:bg-violet-500/25 hover:text-white disabled:opacity-35"
              >
                <ChevronLeft className="h-3 w-3" />
              </button>
              <span className="px-1 text-[10px] font-mono tabular-nums text-violet-100">
                {safeSlideIdx + 1}/{attachedSlides.length}
              </span>
              <button
                type="button"
                onClick={() => void handleSelectSlide(safeSlideIdx + 1, false)}
                disabled={safeSlideIdx >= attachedSlides.length - 1}
                title="Slide Berikutnya (Panah Kanan / Bawah)"
                aria-label="Slide Berikutnya"
                className="h-5 w-5 rounded-full inline-flex items-center justify-center text-violet-200 hover:bg-violet-500/25 hover:text-white disabled:opacity-35"
              >
                <ChevronRight className="h-3 w-3" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowSongPicker((prev) => !prev)}
            className="h-6 px-2 rounded-lg border border-violet-400/30 bg-[#1B1340] hover:bg-violet-500/20 text-[10px] font-medium text-violet-100 inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Search className="h-3 w-3" />
            {attachedSong ? (showSongPicker ? 'Tutup' : 'Ganti Lagu') : 'Pilih Lagu'}
          </button>
          <button
            type="button"
            disabled={aiBusyMode !== null || songs.length === 0}
            onClick={() => void handleAiMatchSong()}
            className="h-6 px-2 rounded-lg border border-sky-400/35 bg-sky-500/15 hover:bg-sky-500/25 disabled:opacity-45 text-[10px] font-medium text-sky-100 inline-flex items-center gap-1 whitespace-nowrap"
            title="Cocokkan video/layar dengan database Songs menggunakan Google Gemini"
          >
            <Sparkles className={`h-3 w-3 text-sky-300 ${aiBusyMode === 'match' ? 'animate-pulse' : ''}`} />
            {aiBusyMode === 'match' ? 'Mencari...' : 'AI Cari'}
          </button>
          {attachedSong && (
            <button
              type="button"
              onClick={handleDetachSong}
              title="Lepas lagu pendamping"
              className="h-6 w-6 rounded-lg border border-rose-400/25 bg-rose-500/10 hover:bg-rose-500/25 text-rose-200 inline-flex items-center justify-center"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Auto-Suggested Match from Songs library */}
      {!attachedSong && suggestedSongMatches.length > 0 && !showSongPicker && (
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2 py-1">
          <span className="text-[10px] text-emerald-200 font-medium">Cocok dari Songs:</span>
          {suggestedSongMatches.slice(0, 2).map(({ song }) => (
            <button
              key={song.id}
              type="button"
              onClick={() => handleAttachSong(song)}
              className="px-2 py-0.5 rounded-md bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-300/40 text-[10px] font-semibold text-white inline-flex items-center gap-1 transition-colors"
            >
              <Check className="h-3 w-3 text-emerald-200" />
              {song.title}
            </button>
          ))}
        </div>
      )}

      {/* Searchable Songs Database Picker (Directly Under Media!) */}
      {(showSongPicker || !attachedSong) && (
        <div className="rounded-xl border border-violet-400/25 bg-[#0A0619] p-1.5 space-y-1.5">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-violet-300/60 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={songSearchQuery}
              onChange={(e) => setSongSearchQuery(e.target.value)}
              placeholder={`Cari dari ${songs.length} lagu di database Songs...`}
              className="w-full h-7 rounded-lg border border-violet-400/25 bg-[#150E32] pl-7 pr-2 text-[11px] text-white placeholder:text-violet-300/45 focus:outline-none focus:border-violet-400"
            />
          </div>
          <div className="max-h-56 overflow-y-auto space-y-1 pr-0.5">
            {filteredSongsForPicker.length === 0 ? (
              <p className="text-[10.5px] text-violet-300/60 px-2 py-1">
                {songs.length === 0
                  ? 'Database Songs belum dimuat atau masih kosong.'
                  : 'Tidak ada lagu yang cocok dengan kata pencarian.'}
              </p>
            ) : (
              filteredSongsForPicker.map((song) => {
                const firstLine =
                  (song.rawLyrics || song.slides?.[0]?.text || '')
                    .split('\n')
                    .find((l) => l.trim() && !l.trim().startsWith('[')) || '';
                return (
                  <button
                    key={song.id}
                    type="button"
                    onClick={() => handleAttachSong(song)}
                    className={`w-full text-left px-2 py-1 rounded-lg border transition-colors flex items-center justify-between gap-2 ${
                      attachedSong?.id === song.id
                        ? 'border-emerald-400/55 bg-emerald-500/20 text-white'
                        : 'border-violet-400/15 bg-[#161032]/85 hover:border-violet-400/45 text-violet-100'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold truncate">{song.title}</p>
                      {firstLine && (
                        <p className="text-[9.5px] text-violet-300/65 truncate">{firstLine}</p>
                      )}
                    </div>
                    <span className="text-[10px] font-semibold text-emerald-300 shrink-0">
                      Pasang
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Active Song Lyrics Deck: IDENTICAL Awal/Reff/Ending (A/R/E) + Arrow Nav + Gemini Sync */}
      {attachedSong && !showSongPicker && (
        <div className="space-y-1.5">
          {/* Quick-Jump Cue Bar: Awal · Reff · Ending + AI Cue (Exact Song Lyrics Parity!) */}
          {resolvedCues && (
            <div className="flex flex-wrap items-center justify-between gap-1 border-b border-violet-400/10 pb-1">
              <div className="flex items-center gap-1 min-w-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleJumpCue('start')}
                  title={`Kembali ke Awal Lagu (Slide #${resolvedCues.startIndex + 1})`}
                  className={`h-6 px-2 rounded-lg text-[10.5px] font-semibold inline-flex items-center gap-1 border transition-colors ${
                    safeSlideIdx === resolvedCues.startIndex
                      ? 'bg-emerald-600/35 border-emerald-400/70 text-emerald-100'
                      : 'bg-[#171133]/85 border-violet-400/20 text-violet-200 hover:text-white hover:border-emerald-400/50'
                  }`}
                >
                  <SkipBack className="h-3 w-3 text-emerald-300" />
                  <span>Awal</span>
                  <span className="font-mono text-[9.5px] opacity-80">#{resolvedCues.startIndex + 1}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleJumpCue('reff')}
                  title={`Lompat ke Reff / Chorus (Slide #${resolvedCues.reffIndex + 1})`}
                  className={`h-6 px-2 rounded-lg text-[10.5px] font-semibold inline-flex items-center gap-1 border transition-colors ${
                    safeSlideIdx === resolvedCues.reffIndex
                      ? 'bg-amber-600/35 border-amber-400/70 text-amber-100'
                      : 'bg-[#171133]/85 border-violet-400/20 text-violet-200 hover:text-white hover:border-amber-400/50'
                  }`}
                >
                  <Repeat className="h-3 w-3 text-amber-300" />
                  <span>Reff</span>
                  <span className="font-mono text-[9.5px] opacity-80">#{resolvedCues.reffIndex + 1}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleJumpCue('ending')}
                  title={`Lompat ke Ending Lagu (Slide #${resolvedCues.endingIndex + 1})`}
                  className={`h-6 px-2 rounded-lg text-[10.5px] font-semibold inline-flex items-center gap-1 border transition-colors ${
                    safeSlideIdx === resolvedCues.endingIndex
                      ? 'bg-rose-600/35 border-rose-400/70 text-rose-100'
                      : 'bg-[#171133]/85 border-violet-400/20 text-violet-200 hover:text-white hover:border-rose-400/50'
                  }`}
                >
                  <SkipForward className="h-3 w-3 text-rose-300" />
                  <span>Ending</span>
                  <span className="font-mono text-[9.5px] opacity-80">#{resolvedCues.endingIndex + 1}</span>
                </button>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={aiBusyMode !== null}
                  onClick={() => void handleAiSyncNow(false)}
                  className="h-6 px-2 rounded-lg border border-sky-400/45 bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-45 text-[10px] font-semibold text-sky-100 inline-flex items-center gap-1 whitespace-nowrap"
                  title="Google Gemini membaca frame video Preview & waktu saat ini lalu langsung menyesuaikan slide lirik"
                >
                  <Sparkles className={`h-3 w-3 text-sky-300 ${aiBusyMode === 'sync' ? 'animate-spin' : ''}`} />
                  {aiBusyMode === 'sync' ? 'Membaca...' : 'AI Sync Layar'}
                </button>
                <button
                  type="button"
                  disabled={aiBusyMode !== null}
                  onClick={() => void handleAiCueAndTimeline()}
                  className="h-6 px-2 rounded-lg border border-violet-400/30 bg-[#171133]/85 hover:border-violet-400/55 disabled:opacity-45 text-[10px] font-medium text-violet-100 inline-flex items-center gap-1 whitespace-nowrap"
                  title="Google Gemini menyusun peta waktu otomatis setiap slide"
                >
                  <Clock className={`h-3 w-3 text-violet-300 ${aiBusyMode === 'timeline' ? 'animate-spin' : ''}`} />
                  {aiBusyMode === 'timeline' ? '...' : 'AI Peta'}
                </button>
                <button
                  type="button"
                  onClick={() => setAiFollowEnabled((v) => !v)}
                  className={`h-6 px-2 rounded-lg border text-[10px] font-medium inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                    aiFollowEnabled
                      ? 'border-emerald-400/60 bg-emerald-500/25 text-emerald-100'
                      : 'border-violet-400/25 bg-[#171133] text-violet-200 hover:bg-violet-500/15'
                  }`}
                  title="Otomatis mengikuti video saat Preview diputar"
                >
                  <span>Auto</span>
                  <span className="font-mono text-[9px]">{aiFollowEnabled ? 'ON' : 'OFF'}</span>
                </button>
                <select
                  value={selectedLyricThemeId}
                  onChange={(e) => handleThemeChange(e.target.value)}
                  className="h-6 max-w-[115px] rounded-lg border border-violet-400/25 bg-[#1B1340] px-1.5 text-[10px] text-violet-100 truncate"
                  aria-label="Tema Latar Mode Live Lirik"
                  title="Tema latar Mode Live Lirik Lagu"
                >
                  <option value="">Tema Default</option>
                  {themes.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {aiStatusNote && (
            <p className="text-[10px] text-sky-200/90 bg-sky-500/10 border border-sky-400/25 rounded-lg px-2 py-1 leading-snug">
              {aiStatusNote}
            </p>
          )}

          {/* Scrollable Numbered Lyric Cards — Same A / R / E badges & LIVE feedback as Song Lyrics */}
          <div className="space-y-1 pr-0.5">
            {attachedSlides.map((sl, idx) => {
              const isSelectedCue = idx === safeSlideIdx;
              const isActuallyLive =
                (liveOutputMode === 'lyrics_only' || liveOutputMode === 'video_with_lyrics') &&
                liveState.slideIndex === idx;
              const isStartCue = resolvedCues?.startIndex === idx;
              const isReffCue = resolvedCues?.reffIndex === idx;
              const isEndingCue = resolvedCues?.endingIndex === idx;
              const cueEntry = aiCues.find((c) => c.slideIndex === idx);
              const renderedText = settings.typography.uppercaseLyrics
                ? (sl.text || '').toUpperCase()
                : sl.text;

              return (
                <div
                  key={sl.id || idx}
                  className={`rounded-xl border px-2.5 py-1.5 flex items-center justify-between gap-2 transition-all ${
                    isActuallyLive
                      ? 'bg-gradient-to-r from-emerald-600/35 via-teal-600/25 to-emerald-500/25 border-emerald-400/70'
                      : isSelectedCue
                      ? 'bg-gradient-to-r from-violet-600/45 to-indigo-600/30 border-violet-400/70'
                      : 'bg-[#140E2C]/80 border-violet-400/15 hover:border-violet-400/45 hover:bg-[#1C143D]/85'
                  }`}
                >
                  <button
                    ref={(el) => {
                      slideRefs.current[idx] = el;
                    }}
                    data-deck-slide="media-lyrics"
                    type="button"
                    onClick={() => void handleSelectSlide(idx, false)}
                    className="flex-1 min-w-0 text-left flex items-center gap-2"
                  >
                    <span
                      className={`h-5 w-5 rounded-full font-mono text-[10px] font-bold tabular-nums inline-flex items-center justify-center shrink-0 ${
                        isActuallyLive
                          ? 'bg-emerald-500 text-white'
                          : isSelectedCue
                          ? 'bg-violet-500 text-white'
                          : 'bg-[#211847] text-violet-200/80 border border-violet-400/20'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-medium text-white leading-snug line-clamp-2 whitespace-pre-line break-words">
                        {renderedText || sl.lines?.join(' / ')}
                      </p>
                    </div>
                  </button>

                  <div className="shrink-0 flex items-center gap-1">
                    {cueEntry && (
                      <span className="text-[9.5px] font-mono px-1 rounded bg-sky-500/20 text-sky-200">
                        {formatDuration(cueEntry.startSec)}
                      </span>
                    )}
                    {isStartCue && (
                      <span
                        title="Awal Lagu"
                        className="h-5 px-1.5 rounded-md bg-emerald-500/25 border border-emerald-400/50 text-[10px] font-bold text-emerald-200 inline-flex items-center"
                      >
                        A
                      </span>
                    )}
                    {isReffCue && (
                      <span
                        title="Reff / Chorus"
                        className="h-5 px-1.5 rounded-md bg-amber-500/25 border border-amber-400/50 text-[10px] font-bold text-amber-200 inline-flex items-center"
                      >
                        R
                      </span>
                    )}
                    {isEndingCue && (
                      <span
                        title="Ending Lagu"
                        className="h-5 px-1.5 rounded-md bg-rose-500/25 border border-rose-400/50 text-[10px] font-bold text-rose-200 inline-flex items-center"
                      >
                        E
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleSelectSlide(idx, true)}
                      title="Tayangkan slide ini ke Live Lirik sekarang (video Preview tetap berjalan)"
                      className={`h-5 px-2 rounded-full text-[9.5px] font-bold shrink-0 transition-colors ${
                        isActuallyLive
                          ? 'bg-emerald-500 text-white'
                          : 'bg-violet-600/75 hover:bg-violet-500 text-white'
                      }`}
                    >
                      {isActuallyLive ? 'LIVE' : 'Live Lirik'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
