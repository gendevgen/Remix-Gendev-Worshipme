import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  EyeOff,
  FileAudio,
  FilePlus,
  Film,
  FolderOpen,
  FolderPlus,
  Headphones,
  Layers,
  Maximize2,
  Mic2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  Search,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  Tv2,
  Volume2,
  VolumeX,
  X,
  Youtube,
} from 'lucide-react';
import { api } from '@/src/services/api';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import {
  isOutputWindowOpen,
  openOutputWindow,
  subscribeOutputWindowStatus,
} from '@/src/services/outputWindowManager';
import { isTauriDesktop } from '@/src/services/platform';
import { formatDuration } from '@/src/lib/utils';
import { Button } from '@/src/components/ui/button';
import { Slider } from '@/src/components/ui/controls';
import { Input } from '@/src/components/ui/input';
import { requestLocalMediaBlobUrl } from '@/src/utils/localFolderMedia';
import { isPersistentMediaRef, useResolvedMediaUrl } from '@/src/utils/persistentMediaDb';
import {
  buildYouTubeEmbedUrl,
  buildYouTubeWatchUrl,
  extractYouTubeVideoId,
  getYouTubeThumbnailUrl,
  sendYouTubePlayerCommand,
} from '@/src/utils/youtube';
import type { MediaItem, PlaylistItem, YouTubeVideoItem } from '@/src/types';

type DeckSectionMode = 'offline' | 'youtube';
type OfflineFilterMode = 'all' | 'video' | 'audio';

type OfflineTrack = {
  kind: 'media';
  id: string;
  title: string;
  mediaType: 'video' | 'audio';
  url: string;
  thumbnailUrl: string;
  durationSec: number;
  extensionLabel: string;
  folderId: string;
  folderLabel: string;
  sourceKind: 'folder' | 'library';
};

type YoutubeTrack = {
  kind: 'youtube';
  id: string;
  videoId: string;
  title: string;
  channel: string;
  durationText: string;
  thumbnailUrl: string;
  url: string;
};

type ActiveDeckTrack = OfflineTrack | YoutubeTrack;

export function VideoKaraokeDeck({ compact = false }: { compact?: boolean }) {
  const {
    settings,
    liveState,
    updateLive,
    notify,
    addToPlaylist,
    folderSources,
    folderMediaEntries,
    selectMediaFolder,
    importFolderFileList,
    grantFolderPermission,
    refreshFolderSources,
    removeFolderSource,
    youtubeQueue,
    addToYouTubeQueue,
    removeFromYouTubeQueue,
  } = useWorshipStore();

  // Strict column separation: Offline Folder Media vs YouTube Video-Only
  const [deckMode, setDeckMode] = useState<DeckSectionMode>('offline');

  // Offline library state
  const [serverMedia, setServerMedia] = useState<MediaItem[]>([]);
  const [selectedFolderFilter, setSelectedFolderFilter] = useState<string>('all');
  const [offlineFilter, setOfflineFilter] = useState<OfflineFilterMode>('all');
  const [offlineSearch, setOfflineSearch] = useState('');
  const [activeOfflineTrack, setActiveOfflineTrack] = useState<OfflineTrack | null>(null);
  const [offlineRecoveredUrl, setOfflineRecoveredUrl] = useState<string | null>(null);
  const [offlineCodecError, setOfflineCodecError] = useState<string | null>(null);

  // YouTube online column state (strictly YouTube videos only)
  const [ytQuery, setYtQuery] = useState('');
  const [ytKaraokeSuffix, setYtKaraokeSuffix] = useState(false);
  const [ytSearching, setYtSearching] = useState(false);
  const [ytResults, setYtResults] = useState<YouTubeVideoItem[]>([]);
  const [ytNotice, setYtNotice] = useState<string | null>(null);
  const [activeYtTrack, setActiveYtTrack] = useState<YoutubeTrack | null>(null);
  const [ytDirectStreamUrl, setYtDirectStreamUrl] = useState<string | null>(null);
  const [ytResolvingStream, setYtResolvingStream] = useState(false);
  const [ytUseStandardDomain, setYtUseStandardDomain] = useState(false);
  const [ytEmbedErrorNote, setYtEmbedErrorNote] = useState<string | null>(null);

  // Shared transport & stage controls for currently active column
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.9);
  const [savedVolume, setSavedVolume] = useState(0.9);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [loop, setLoop] = useState(false);
  const [monitorOperatorAudio, setMonitorOperatorAudio] = useState(false);

  // Fade Out / Fade In
  const [fadeDurationSec, setFadeDurationSec] = useState(settings.media.fadeDurationSec || 5);
  const [autoFadeEndSec, setAutoFadeEndSec] = useState<number>(settings.media.autoFadeNearEndSec || 15);
  const [fadeMode, setFadeMode] = useState<'idle' | 'out' | 'in'>('idle');

  // Projector status
  const [projectorOpen, setProjectorOpen] = useState(false);

  const stageViewportRef = useRef<HTMLDivElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const ytStreamVideoRef = useRef<HTMLVideoElement | null>(null);
  const ytStageIframeRef = useRef<HTMLIFrameElement | null>(null);
  const ytPlayerReadyRef = useRef<boolean>(false);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const fadeRafRef = useRef<number | null>(null);
  const autoFadedIdRef = useRef<string | null>(null);
  const lastLiveVolPushRef = useRef<number>(0);

  const activeTrack: ActiveDeckTrack | null = deckMode === 'offline' ? activeOfflineTrack : activeYtTrack;

  const loadServerMedia = useCallback(async () => {
    try {
      const list = await api.getMedia();
      setServerMedia(list.filter((m) => m.mediaType === 'video' || m.mediaType === 'audio'));
    } catch {
      // Ignore fallback fetch failure
    }
  }, []);

  useEffect(() => {
    void loadServerMedia();
  }, [loadServerMedia]);

  // Keep projector window open status synced
  useEffect(() => {
    const desktopMode = isTauriDesktop();
    if (!desktopMode) {
      return subscribeOutputWindowStatus((snap) => setProjectorOpen(snap.projectorOpen));
    }
    let active = true;
    const poll = async () => {
      const open = await isOutputWindowOpen('projector');
      if (active) setProjectorOpen(open);
    };
    void poll();
    const t = window.setInterval(() => void poll(), 1500);
    return () => {
      active = false;
      window.clearInterval(t);
    };
  }, []);

  // Build strictly OFFLINE library (local picked folders + local server media)
  const offlineLibrary = useMemo<OfflineTrack[]>(() => {
    const folderTracks: OfflineTrack[] = folderMediaEntries.map((entry) => ({
      kind: 'media',
      id: entry.id,
      title: entry.title,
      mediaType: entry.mediaType === 'audio' ? 'audio' : 'video',
      url: entry.url,
      thumbnailUrl: entry.thumbnailUrl || '',
      durationSec: entry.durationSec || 0,
      extensionLabel: entry.extensionLabel || entry.mediaType.toUpperCase(),
      folderId: entry.folderId,
      folderLabel: entry.folderLabel,
      sourceKind: 'folder',
    }));

    const serverTracks: OfflineTrack[] = serverMedia.map((m) => {
      const ext = (m.filePath.split('.').pop() || m.mediaType).toUpperCase();
      return {
        kind: 'media',
        id: m.id,
        title: m.title,
        mediaType: m.mediaType === 'audio' ? 'audio' : 'video',
        url: m.url,
        thumbnailUrl: m.thumbnailUrl || '',
        durationSec: m.durationSec || 0,
        extensionLabel: ext.length <= 5 ? ext : m.mediaType.toUpperCase(),
        folderId: 'server-library',
        folderLabel: m.folder || 'Pustaka Aplikasi',
        sourceKind: 'library',
      };
    });

    return [...folderTracks, ...serverTracks];
  }, [folderMediaEntries, serverMedia]);

  const filteredOfflineTracks = useMemo(() => {
    const q = offlineSearch.trim().toLowerCase();
    return offlineLibrary.filter((item) => {
      if (selectedFolderFilter !== 'all' && item.folderId !== selectedFolderFilter) return false;
      if (offlineFilter === 'video' && item.mediaType !== 'video') return false;
      if (offlineFilter === 'audio' && item.mediaType !== 'audio') return false;
      if (!q) return true;
      return item.title.toLowerCase().includes(q) || item.folderLabel.toLowerCase().includes(q);
    });
  }, [offlineLibrary, selectedFolderFilter, offlineFilter, offlineSearch]);

  const youtubeQueueTracks = useMemo<YoutubeTrack[]>(
    () =>
      youtubeQueue.map((yt) => ({
        kind: 'youtube',
        id: `yt-${yt.videoId}`,
        videoId: yt.videoId,
        title: yt.title,
        channel: yt.channel,
        durationText: yt.durationText || 'YouTube',
        thumbnailUrl: yt.thumbnailUrl || getYouTubeThumbnailUrl(yt.videoId),
        url: yt.url,
      })),
    [youtubeQueue]
  );

  // Auto-select initial track per column if empty
  useEffect(() => {
    if (!activeOfflineTrack && offlineLibrary.length > 0) {
      setActiveOfflineTrack(offlineLibrary[0]);
    }
  }, [activeOfflineTrack, offlineLibrary]);

  useEffect(() => {
    if (!activeYtTrack && youtubeQueueTracks.length > 0) {
      setActiveYtTrack(youtubeQueueTracks[0]);
    }
  }, [activeYtTrack, youtubeQueueTracks]);

  const isCurrentOnLive = useMemo(() => {
    if (!activeTrack) return false;
    if (activeTrack.kind === 'youtube') {
      return liveState.activeMediaType === 'youtube' && liveState.youtubeVideoId === activeTrack.videoId;
    }
    return liveState.activeMediaUrl === activeTrack.url && liveState.activeMediaType === activeTrack.mediaType;
  }, [activeTrack, liveState.activeMediaType, liveState.activeMediaUrl, liveState.youtubeVideoId]);

  const anyMediaOnLive = Boolean(
    liveState.activeMediaType === 'video' ||
      liveState.activeMediaType === 'audio' ||
      liveState.activeMediaType === 'youtube'
  );

  // Mute operator preview only when this track is actively outputting audio inside an open Projector popup/window
  const muteOperatorPreview = isCurrentOnLive && projectorOpen && !monitorOperatorAudio;

  // Reset offline error/recovery when offline track changes
  useEffect(() => {
    setOfflineRecoveredUrl(null);
    setOfflineCodecError(null);
  }, [activeOfflineTrack?.url]);

  // Reset YouTube stream fallback state when YouTube track changes
  useEffect(() => {
    ytPlayerReadyRef.current = false;
    setYtDirectStreamUrl(null);
    setYtUseStandardDomain(false);
    setYtEmbedErrorNote(null);
  }, [activeYtTrack?.videoId]);

  const triggerYtStreamFallback = useCallback(async (videoId: string) => {
    setYtResolvingStream(true);
    try {
      const res = await api.getYouTubeStream(videoId);
      if (res.streamUrl) {
        setYtDirectStreamUrl(res.streamUrl);
        setYtEmbedErrorNote(null);
        return true;
      }
      setYtEmbedErrorNote('Video ini membatasi embed & mirror stream sedang tidak merespons. Coba video YouTube lain atau periksa koneksi internet.');
      return false;
    } catch {
      setYtEmbedErrorNote('Gagal memuat stream YouTube. Periksa koneksi internet.');
      return false;
    } finally {
      setYtResolvingStream(false);
    }
  }, []);

  // Apply volume, speed, loop cleanly to local HTML5 video/audio
  useEffect(() => {
    const el = localVideoRef.current;
    if (!el || deckMode !== 'offline' || !activeOfflineTrack) return;
    el.volume = Math.min(1, Math.max(0, volume));
    el.muted = muteOperatorPreview || volume <= 0.005;
    el.playbackRate = playbackRate;
    el.loop = loop;
  }, [deckMode, activeOfflineTrack, volume, muteOperatorPreview, playbackRate, loop]);

  // Apply volume, speed, loop to YouTube Direct Stream <video> fallback
  useEffect(() => {
    const el = ytStreamVideoRef.current;
    if (!el || deckMode !== 'youtube' || !activeYtTrack || !ytDirectStreamUrl) return;
    el.volume = Math.min(1, Math.max(0, volume));
    el.muted = muteOperatorPreview || volume <= 0.005;
    el.playbackRate = playbackRate;
    el.loop = loop;
  }, [deckMode, activeYtTrack, ytDirectStreamUrl, volume, muteOperatorPreview, playbackRate, loop]);

  // Apply volume, speed, play/pause to Operator YouTube stage iframe via postMessage (NO iframe reload!)
  useEffect(() => {
    const frame = ytStageIframeRef.current;
    if (!frame || deckMode !== 'youtube' || !activeYtTrack || ytDirectStreamUrl) return;
    const effectiveVol = muteOperatorPreview ? 0 : Math.round(volume * 100);
    if (effectiveVol <= 1) {
      sendYouTubePlayerCommand(frame, 'mute');
      sendYouTubePlayerCommand(frame, 'setVolume', [0]);
    } else {
      sendYouTubePlayerCommand(frame, 'unMute');
      sendYouTubePlayerCommand(frame, 'setVolume', [effectiveVol]);
    }
    sendYouTubePlayerCommand(frame, 'setPlaybackRate', [playbackRate]);
    if (isPlaying) {
      sendYouTubePlayerCommand(frame, 'playVideo');
    } else {
      sendYouTubePlayerCommand(frame, 'pauseVideo');
    }
  }, [deckMode, activeYtTrack, ytDirectStreamUrl, volume, muteOperatorPreview, playbackRate, isPlaying]);

  // Listen for YouTube infoDelivery, onReady, and onError (101 / 150 / 153)
  useEffect(() => {
    if (deckMode !== 'youtube' || !activeYtTrack || ytDirectStreamUrl) return;
    const onMessage = (ev: MessageEvent) => {
      if (typeof ev.origin !== 'string' || !ev.origin.includes('youtube')) return;
      let data: {
        event?: string;
        info?: number | { currentTime?: number; duration?: number; playerState?: number };
      } | null = null;
      try {
        data = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
      } catch {
        return;
      }
      if (!data) return;

      if (data.event === 'onReady') {
        ytPlayerReadyRef.current = true;
      }

      if (data.event === 'onError') {
        const errCode = typeof data.info === 'number' ? data.info : 0;
        if (!ytUseStandardDomain && errCode !== 101 && errCode !== 150) {
          setYtUseStandardDomain(true);
        } else {
          void triggerYtStreamFallback(activeYtTrack.videoId);
        }
        return;
      }

      if (data.event === 'infoDelivery' && data.info && typeof data.info === 'object') {
        ytPlayerReadyRef.current = true;
        if (typeof data.info.duration === 'number' && data.info.duration > 0) {
          setDuration(data.info.duration);
        }
        if (typeof data.info.currentTime === 'number' && Number.isFinite(data.info.currentTime)) {
          setCurrentTime(data.info.currentTime);
        }
        if (data.info.playerState === 1) {
          setIsPlaying(true);
        } else if (data.info.playerState === 2) {
          setIsPlaying(false);
        } else if (data.info.playerState === 0) {
          if (loop && ytStageIframeRef.current) {
            sendYouTubePlayerCommand(ytStageIframeRef.current, 'seekTo', [0, true]);
            sendYouTubePlayerCommand(ytStageIframeRef.current, 'playVideo');
          } else {
            setIsPlaying(false);
          }
        }
      }
    };
    window.addEventListener('message', onMessage);

    // On Tauri desktop origin where YouTube embed often refuses localhost origin silently, auto-fallback after 4.5s
    const isTauriOrigin =
      typeof window !== 'undefined' &&
      (window.location.protocol === 'tauri:' ||
        window.location.protocol === 'file:' ||
        window.location.hostname === 'tauri.localhost' ||
        window.location.hostname.endsWith('.tauri.localhost'));
    const readyTimer = isTauriOrigin
      ? window.setTimeout(() => {
          if (!ytPlayerReadyRef.current) {
            void triggerYtStreamFallback(activeYtTrack.videoId);
          }
        }, 4500)
      : null;

    return () => {
      window.removeEventListener('message', onMessage);
      if (readyTimer) window.clearTimeout(readyTimer);
    };
  }, [deckMode, activeYtTrack, ytDirectStreamUrl, ytUseStandardDomain, loop, triggerYtStreamFallback]);

  const cancelFade = useCallback(() => {
    if (fadeRafRef.current) {
      cancelAnimationFrame(fadeRafRef.current);
      fadeRafRef.current = null;
    }
    setFadeMode('idle');
  }, []);

  const pushLiveMediaPatch = useCallback(
    (patch: Parameters<typeof updateLive>[0]) => {
      if (!isCurrentOnLive) return;
      void updateLive(patch);
    },
    [isCurrentOnLive, updateLive]
  );

  const handleSelectOfflineTrack = useCallback(
    (track: OfflineTrack, autoPlay = false) => {
      cancelFade();
      autoFadedIdRef.current = null;
      setDeckMode('offline');
      setActiveOfflineTrack(track);
      setCurrentTime(0);
      setDuration(track.durationSec || 0);
      setIsPlaying(autoPlay);
      if (volume <= 0.05) {
        setVolume(savedVolume > 0.1 ? savedVolume : 0.9);
      }
    },
    [cancelFade, savedVolume, volume]
  );

  const handleSelectYtTrack = useCallback(
    (track: YoutubeTrack, autoPlay = false) => {
      cancelFade();
      autoFadedIdRef.current = null;
      setDeckMode('youtube');
      setActiveYtTrack(track);
      setCurrentTime(0);
      setDuration(0);
      setIsPlaying(autoPlay);
      if (volume <= 0.05) {
        setVolume(savedVolume > 0.1 ? savedVolume : 0.9);
      }
    },
    [cancelFade, savedVolume, volume]
  );

  const handleAddOfflineToSchedule = useCallback(
    async (track: OfflineTrack) => {
      const playlistItem: PlaylistItem = {
        id: `pl-media-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'media',
        sourceId: track.id,
        title: track.title,
        subtitle: `${track.extensionLabel} · ${track.folderLabel}`,
        backgroundUrl: track.mediaType === 'video' ? track.url : undefined,
        backgroundType: track.mediaType === 'video' ? 'video' : undefined,
        slides: [
          {
            id: `sl-media-${Date.now()}`,
            label: track.title,
            text: '',
            lines: [],
            backgroundUrl: track.mediaType === 'video' ? track.url : undefined,
            backgroundType: track.mediaType === 'video' ? 'video' : undefined,
          },
        ],
      };
      await addToPlaylist(playlistItem);
    },
    [addToPlaylist]
  );

  const handlePlayPause = useCallback(async () => {
    if (!activeTrack) return;
    cancelFade();
    const nextPlaying = !isPlaying;

    if (activeTrack.kind === 'media') {
      const el = localVideoRef.current;
      if (el) {
        if (nextPlaying) {
          await el.play().catch(() => {});
        } else {
          el.pause();
        }
      }
    } else if (ytDirectStreamUrl && ytStreamVideoRef.current) {
      if (nextPlaying) {
        await ytStreamVideoRef.current.play().catch(() => {});
      } else {
        ytStreamVideoRef.current.pause();
      }
    } else {
      sendYouTubePlayerCommand(ytStageIframeRef.current, nextPlaying ? 'playVideo' : 'pauseVideo');
    }

    setIsPlaying(nextPlaying);
    pushLiveMediaPatch({ mediaIsPlaying: nextPlaying });
  }, [activeTrack, cancelFade, isPlaying, pushLiveMediaPatch, ytDirectStreamUrl]);

  const handleStop = useCallback(() => {
    if (!activeTrack) return;
    cancelFade();
    if (activeTrack.kind === 'media' && localVideoRef.current) {
      localVideoRef.current.pause();
      localVideoRef.current.currentTime = 0;
    } else if (activeTrack.kind === 'youtube') {
      if (ytDirectStreamUrl && ytStreamVideoRef.current) {
        ytStreamVideoRef.current.pause();
        ytStreamVideoRef.current.currentTime = 0;
      } else {
        sendYouTubePlayerCommand(ytStageIframeRef.current, 'pauseVideo');
        sendYouTubePlayerCommand(ytStageIframeRef.current, 'seekTo', [0, true]);
      }
    }
    setCurrentTime(0);
    setIsPlaying(false);
    pushLiveMediaPatch({
      mediaIsPlaying: false,
      activeMediaSeekSec: 0,
      activeMediaSeekNonce: Date.now(),
    });
  }, [activeTrack, cancelFade, pushLiveMediaPatch, ytDirectStreamUrl]);

  const handleSeekTo = useCallback(
    (sec: number) => {
      if (!activeTrack) return;
      const clamped = Math.max(0, duration > 0 ? Math.min(duration, sec) : sec);
      setCurrentTime(clamped);
      if (activeTrack.kind === 'media' && localVideoRef.current) {
        localVideoRef.current.currentTime = clamped;
      } else if (activeTrack.kind === 'youtube') {
        if (ytDirectStreamUrl && ytStreamVideoRef.current) {
          ytStreamVideoRef.current.currentTime = clamped;
        } else {
          sendYouTubePlayerCommand(ytStageIframeRef.current, 'seekTo', [clamped, true]);
        }
      }
      pushLiveMediaPatch({
        activeMediaSeekSec: clamped,
        activeMediaSeekNonce: Date.now(),
      });
    },
    [activeTrack, duration, pushLiveMediaPatch, ytDirectStreamUrl]
  );

  const handleVolumeChange = useCallback(
    (nextVol: number) => {
      cancelFade();
      const clamped = Math.min(1, Math.max(0, Number(nextVol.toFixed(2))));
      setVolume(clamped);
      if (clamped > 0.02) setSavedVolume(clamped);
      const now = performance.now();
      if (isCurrentOnLive && now - lastLiveVolPushRef.current > 60) {
        lastLiveVolPushRef.current = now;
        void updateLive({ mediaVolume: clamped });
      }
    },
    [cancelFade, isCurrentOnLive, updateLive]
  );

  const handleSpeedChange = useCallback(
    (nextRate: number) => {
      setPlaybackRate(nextRate);
      if (activeTrack?.kind === 'media' && localVideoRef.current) {
        localVideoRef.current.playbackRate = nextRate;
      } else if (activeTrack?.kind === 'youtube') {
        if (ytDirectStreamUrl && ytStreamVideoRef.current) {
          ytStreamVideoRef.current.playbackRate = nextRate;
        } else {
          sendYouTubePlayerCommand(ytStageIframeRef.current, 'setPlaybackRate', [nextRate]);
        }
      }
      pushLiveMediaPatch({ activeMediaRate: nextRate });
    },
    [activeTrack, pushLiveMediaPatch, ytDirectStreamUrl]
  );

  const handleToggleLoop = useCallback(() => {
    const next = !loop;
    setLoop(next);
    pushLiveMediaPatch({ activeMediaLoop: next });
  }, [loop, pushLiveMediaPatch]);

  const handleFadeOut = useCallback(
    (pauseAtEnd = true) => {
      if (!activeTrack || fadeMode === 'out') return;
      cancelFade();
      setFadeMode('out');

      const startVol = volume;
      if (startVol <= 0.01) {
        if (pauseAtEnd) {
          if (activeTrack.kind === 'media') localVideoRef.current?.pause();
          else if (ytDirectStreamUrl && ytStreamVideoRef.current) ytStreamVideoRef.current.pause();
          else sendYouTubePlayerCommand(ytStageIframeRef.current, 'pauseVideo');
          setIsPlaying(false);
          pushLiveMediaPatch({ mediaVolume: 0, mediaIsPlaying: false });
        }
        setFadeMode('idle');
        return;
      }

      setSavedVolume(startVol);
      const durationMs = Math.max(500, fadeDurationSec * 1000);
      const startTs = performance.now();
      let lastLiveSync = 0;

      const step = (now: number) => {
        const progress = Math.min(1, (now - startTs) / durationMs);
        const nextVol = Math.max(0, Number((startVol * (1 - progress * progress)).toFixed(2)));
        setVolume(nextVol);

        if (isCurrentOnLive && now - lastLiveSync > 110) {
          lastLiveSync = now;
          void updateLive({ mediaVolume: nextVol });
        }

        if (progress < 1) {
          fadeRafRef.current = requestAnimationFrame(step);
        } else {
          setFadeMode('idle');
          if (pauseAtEnd) {
            if (activeTrack.kind === 'media') localVideoRef.current?.pause();
            else if (ytDirectStreamUrl && ytStreamVideoRef.current) ytStreamVideoRef.current.pause();
            else sendYouTubePlayerCommand(ytStageIframeRef.current, 'pauseVideo');
            setIsPlaying(false);
            pushLiveMediaPatch({ mediaVolume: 0, mediaIsPlaying: false });
          } else {
            pushLiveMediaPatch({ mediaVolume: 0 });
          }
        }
      };

      fadeRafRef.current = requestAnimationFrame(step);
      notify(`Fade Out halus (${fadeDurationSec} detik)...`);
    },
    [
      activeTrack,
      cancelFade,
      fadeDurationSec,
      fadeMode,
      isCurrentOnLive,
      notify,
      pushLiveMediaPatch,
      updateLive,
      volume,
      ytDirectStreamUrl,
    ]
  );

  const handleFadeIn = useCallback(async () => {
    if (!activeTrack || fadeMode === 'in') return;
    cancelFade();
    setFadeMode('in');

    const targetVol = savedVolume > 0.1 ? savedVolume : 0.9;
    const startVol = Math.min(volume, 0.05);
    setVolume(startVol);

    if (!isPlaying) {
      if (activeTrack.kind === 'media' && localVideoRef.current) {
        await localVideoRef.current.play().catch(() => {});
      } else if (activeTrack.kind === 'youtube') {
        if (ytDirectStreamUrl && ytStreamVideoRef.current) {
          await ytStreamVideoRef.current.play().catch(() => {});
        } else {
          sendYouTubePlayerCommand(ytStageIframeRef.current, 'playVideo');
        }
      }
      setIsPlaying(true);
      pushLiveMediaPatch({ mediaIsPlaying: true, mediaVolume: startVol });
    }

    const durationMs = 3000;
    const startTs = performance.now();
    let lastLiveSync = 0;

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTs) / durationMs);
      const nextVol = Math.min(targetVol, Number((startVol + (targetVol - startVol) * progress).toFixed(2)));
      setVolume(nextVol);

      if (isCurrentOnLive && now - lastLiveSync > 110) {
        lastLiveSync = now;
        void updateLive({ mediaVolume: nextVol });
      }

      if (progress < 1) {
        fadeRafRef.current = requestAnimationFrame(step);
      } else {
        setFadeMode('idle');
        pushLiveMediaPatch({ mediaVolume: targetVol });
      }
    };

    fadeRafRef.current = requestAnimationFrame(step);
    notify('Fade In suara (3 detik)...');
  }, [
    activeTrack,
    cancelFade,
    fadeMode,
    isCurrentOnLive,
    isPlaying,
    notify,
    pushLiveMediaPatch,
    savedVolume,
    updateLive,
    volume,
    ytDirectStreamUrl,
  ]);

  // Auto-fade trigger near end
  useEffect(() => {
    if (!activeTrack || !isPlaying || autoFadeEndSec <= 0 || duration <= autoFadeEndSec + 2) return;
    if (duration - currentTime <= autoFadeEndSec && autoFadedIdRef.current !== activeTrack.id) {
      autoFadedIdRef.current = activeTrack.id;
      handleFadeOut(true);
    }
  }, [activeTrack, autoFadeEndSec, currentTime, duration, handleFadeOut, isPlaying]);

  const sendTrackToLiveOutput = useCallback(
    async (track: ActiveDeckTrack, openProjectorIfClosed = false) => {
      cancelFade();
      if (track.kind === 'youtube') {
        setDeckMode('youtube');
        setActiveYtTrack(track);
      } else {
        setDeckMode('offline');
        setActiveOfflineTrack(track);
      }
      setIsPlaying(true);
      const startVol = volume > 0.05 ? volume : 0.9;
      if (volume <= 0.05) setVolume(startVol);

      const resumeSec =
        currentTime > 1 && activeTrack?.id === track.id ? Math.floor(currentTime) : 0;

      if (track.kind === 'youtube') {
        await updateLive({
          activeMediaUrl: track.url,
          activeMediaType: 'youtube',
          activeMediaTitle: track.title,
          youtubeVideoId: track.videoId,
          activeMediaSeekSec: resumeSec,
          activeMediaSeekNonce: Date.now(),
          activeMediaRate: playbackRate,
          activeMediaLoop: loop,
          mediaIsPlaying: true,
          mediaVolume: startVol,
          isBlackScreen: false,
          isLogoScreen: false,
          isEmergencyScreen: false,
          isClearScreen: true,
        });
        notify(`YouTube tayang ke Live Output (Video Saja): ${track.title}`);
      } else {
        await updateLive({
          activeMediaUrl: track.url,
          activeMediaType: track.mediaType,
          activeMediaTitle: track.title,
          youtubeVideoId: null,
          activeMediaSeekSec: resumeSec,
          activeMediaSeekNonce: Date.now(),
          activeMediaRate: playbackRate,
          activeMediaLoop: loop,
          mediaIsPlaying: true,
          mediaVolume: startVol,
          isBlackScreen: false,
          isLogoScreen: false,
          isEmergencyScreen: false,
          isClearScreen: track.mediaType === 'video',
        });
        notify(`Video Offline tayang ke Live Output (Video Saja): ${track.title}`);
      }

      if (openProjectorIfClosed && !projectorOpen) {
        const res = await openOutputWindow('projector', {
          monitorId: settings.display.projectorMonitorId || 'display-2',
          fullscreen: settings.display.fullscreenOnLaunch,
          outputPosition: settings.display.outputPosition,
        });
        setProjectorOpen(res.isOpen);
      }
    },
    [
      activeTrack?.id,
      cancelFade,
      currentTime,
      loop,
      notify,
      playbackRate,
      projectorOpen,
      settings.display.fullscreenOnLaunch,
      settings.display.outputPosition,
      settings.display.projectorMonitorId,
      updateLive,
      volume,
    ]
  );

  const handleReturnToSlides = useCallback(async () => {
    cancelFade();
    await updateLive({
      activeMediaUrl: null,
      activeMediaType: null,
      activeMediaTitle: null,
      youtubeVideoId: null,
      mediaIsPlaying: false,
      isClearScreen: false,
      isBlackScreen: false,
      isLogoScreen: false,
    });
    notify('Live Output kembali ke tampilan Slide & Lirik.');
  }, [cancelFade, notify, updateLive]);

  const handlePickFolderClick = useCallback(async () => {
    const status = await selectMediaFolder();
    if (status === 'unsupported' || status === 'error') {
      folderInputRef.current?.click();
    }
  }, [selectMediaFolder]);

  const handlePrevNextTrack = useCallback(
    (dir: -1 | 1) => {
      if (deckMode === 'offline') {
        if (filteredOfflineTracks.length === 0) return;
        const idx = activeOfflineTrack
          ? filteredOfflineTracks.findIndex((t) => t.id === activeOfflineTrack.id)
          : 0;
        const nextIdx =
          idx < 0 ? 0 : (idx + dir + filteredOfflineTracks.length) % filteredOfflineTracks.length;
        const nextTrack = filteredOfflineTracks[nextIdx];
        if (!nextTrack) return;
        handleSelectOfflineTrack(nextTrack, true);
        if (isCurrentOnLive) void sendTrackToLiveOutput(nextTrack);
      } else {
        if (youtubeQueueTracks.length === 0) return;
        const idx = activeYtTrack
          ? youtubeQueueTracks.findIndex((t) => t.id === activeYtTrack.id)
          : 0;
        const nextIdx =
          idx < 0 ? 0 : (idx + dir + youtubeQueueTracks.length) % youtubeQueueTracks.length;
        const nextTrack = youtubeQueueTracks[nextIdx];
        if (!nextTrack) return;
        handleSelectYtTrack(nextTrack, true);
        if (isCurrentOnLive) void sendTrackToLiveOutput(nextTrack);
      }
    },
    [
      activeOfflineTrack,
      activeYtTrack,
      deckMode,
      filteredOfflineTracks,
      handleSelectOfflineTrack,
      handleSelectYtTrack,
      isCurrentOnLive,
      sendTrackToLiveOutput,
      youtubeQueueTracks,
    ]
  );

  const handleYouTubeSearch = useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      const raw = ytQuery.trim();
      if (!raw) return;

      const directId = extractYouTubeVideoId(raw);
      const effectiveQuery =
        directId || !ytKaraokeSuffix || /karaoke|instrumental|minus one/i.test(raw)
          ? raw
          : `${raw} karaoke`;

      setYtSearching(true);
      setYtNotice(null);

      try {
        const res = await api.searchYouTube(effectiveQuery);
        if (res.items.length > 0) {
          setYtResults(res.items);
          if (directId && res.items[0]) {
            const ytItem = res.items[0];
            addToYouTubeQueue(ytItem);
            handleSelectYtTrack(
              {
                kind: 'youtube',
                id: `yt-${ytItem.videoId}`,
                videoId: ytItem.videoId,
                title: ytItem.title,
                channel: ytItem.channel,
                durationText: ytItem.durationText,
                thumbnailUrl: ytItem.thumbnailUrl,
                url: ytItem.url,
              },
              false
            );
          }
        } else if (directId) {
          const fallbackItem: YouTubeVideoItem = {
            videoId: directId,
            title: `YouTube Video (${directId})`,
            channel: 'YouTube',
            durationText: 'YouTube',
            thumbnailUrl: getYouTubeThumbnailUrl(directId),
            url: buildYouTubeWatchUrl(directId),
          };
          setYtResults([fallbackItem]);
          addToYouTubeQueue(fallbackItem);
          handleSelectYtTrack(
            {
              kind: 'youtube',
              id: `yt-${fallbackItem.videoId}`,
              videoId: fallbackItem.videoId,
              title: fallbackItem.title,
              channel: fallbackItem.channel,
              durationText: fallbackItem.durationText,
              thumbnailUrl: fallbackItem.thumbnailUrl,
              url: fallbackItem.url,
            },
            false
          );
        } else {
          setYtResults([]);
          setYtNotice(
            res.offlineOrBlocked
              ? 'Pencarian kata kunci YouTube sedang offline/dibatasi. Anda tetap bisa menempel URL atau ID video YouTube langsung.'
              : `Tidak ada video ditemukan untuk "${effectiveQuery}".`
          );
        }
      } catch {
        setYtNotice('Gagal menghubungi YouTube. Tempel URL YouTube langsung untuk memutar video.');
      } finally {
        setYtSearching(false);
      }
    },
    [addToYouTubeQueue, handleSelectYtTrack, ytKaraokeSuffix, ytQuery]
  );

  // IMPORTANT: Memoized ONLY on videoId, loop, domain so Play/Pause/Volume NEVER reloads the YouTube video!
  const ytStageUrl = useMemo(() => {
    if (!activeYtTrack) return '';
    return buildYouTubeEmbedUrl(activeYtTrack.videoId, {
      autoplay: false,
      muted: false,
      loop,
      controls: true,
      useStandardDomain: ytUseStandardDomain,
    });
  }, [activeYtTrack, loop, ytUseStandardDomain]);

  const resolvedOfflinePersistentUrl = useResolvedMediaUrl(activeOfflineTrack?.url);
  const effectiveOfflineVideoUrl =
    offlineRecoveredUrl ||
    (isPersistentMediaRef(activeOfflineTrack?.url)
      ? resolvedOfflinePersistentUrl || ''
      : activeOfflineTrack?.url || '');
  const pendingFolders = folderSources.filter((f) => f.permissionState === 'prompt');

  const handleImportOfflineFiles = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return;
      const entries = await importFolderFileList(files);
      if (entries.length > 0) {
        const first = entries[0];
        handleSelectOfflineTrack(
          {
            kind: 'media',
            id: first.id,
            title: first.title,
            mediaType: first.mediaType === 'audio' ? 'audio' : 'video',
            url: first.url,
            thumbnailUrl: first.thumbnailUrl || '',
            durationSec: first.durationSec || 0,
            extensionLabel: first.extensionLabel || first.mediaType.toUpperCase(),
            folderId: first.folderId,
            folderLabel: first.folderLabel,
            sourceKind: 'folder',
          },
          false
        );
      }
    },
    [handleSelectOfflineTrack, importFolderFileList]
  );

  return (
    <div className="space-y-3">
      {/* Hidden Folder & File Pickers */}
      <input
        ref={folderInputRef}
        type="file"
        multiple
        {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
        onChange={(e) => {
          void handleImportOfflineFiles(e.target.files);
          e.currentTarget.value = '';
        }}
        className="hidden"
      />
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="video/*,audio/*,.mkv,.flac,.mov,.avi"
        onChange={(e) => {
          void handleImportOfflineFiles(e.target.files);
          e.currentTarget.value = '';
        }}
        className="hidden"
      />

      {/* TOP MODE SWITCHER: STRICTLY SEPARATED VIDEO OFFLINE vs YOUTUBE ONLINE */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-violet-400/20 bg-[#140E2C]/94 px-3.5 py-2.5 shadow-[0_8px_24px_rgba(6,3,18,0.45)]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDeckMode('offline')}
            className={`h-8 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap ${
              deckMode === 'offline'
                ? 'gw-pill-active text-white'
                : 'bg-[#1D1542] text-violet-200/80 hover:text-white border border-violet-400/20'
            }`}
          >
            <Film className="h-3.5 w-3.5" />
            <span>Video Offline (Folder PC)</span>
            <span className="font-mono text-[10px] opacity-80 tabular-nums">({offlineLibrary.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setDeckMode('youtube')}
            className={`h-8 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap ${
              deckMode === 'youtube'
                ? 'bg-gradient-to-r from-rose-600 to-fuchsia-600 text-white shadow-[0_0_16px_rgba(225,29,72,0.45)]'
                : 'bg-[#1D1542] text-violet-200/80 hover:text-white border border-violet-400/20'
            }`}
          >
            <Youtube className="h-3.5 w-3.5" />
            <span>YouTube Online (Khusus Video)</span>
            <span className="font-mono text-[10px] opacity-80 tabular-nums">({youtubeQueue.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {anyMediaOnLive && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void handleReturnToSlides()}
              className="h-8 px-2.5 text-xs whitespace-nowrap"
              title="Hentikan video/YouTube dan kembalikan Live Output ke slide lirik"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Kembali ke Slide
            </Button>
          )}
          {activeTrack && (
            <Button
              type="button"
              size="sm"
              variant={isCurrentOnLive ? 'live' : 'default'}
              onClick={() => void sendTrackToLiveOutput(activeTrack, true)}
              className="h-8 px-3 text-xs whitespace-nowrap"
            >
              <Tv2 className="h-3.5 w-3.5" />
              {isCurrentOnLive ? 'Sedang Live (Video Saja)' : 'Live Video Saja'}
            </Button>
          )}
        </div>
      </div>

      {/* MAIN TWO-COLUMN LAYOUT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: STRICTLY FILTERED TO ACTIVE MODE */}
        <aside className="lg:col-span-5 xl:col-span-5 gw-glass-panel rounded-2xl p-3.5 flex flex-col gap-3">
          {deckMode === 'offline' ? (
            <>
              {/* OFFLINE FOLDER HEADER */}
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-display text-xs font-bold tracking-[0.06em] uppercase text-white">
                    Video &amp; Audio Offline (Lokal)
                  </h2>
                  <p className="text-[11px] text-violet-200/70 tabular-nums">
                    {filteredOfflineTracks.length} item · Khusus Media Offline
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handlePickFolderClick()}
                    className="h-8 w-8 rounded-xl border border-violet-400/25 bg-[#1B1340] hover:border-violet-400 text-violet-200 inline-flex items-center justify-center transition-colors"
                    title="Pilih Folder Video dari Komputer"
                    aria-label="Pilih Folder Video"
                  >
                    <FolderPlus className="h-4 w-4 text-violet-300" />
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-8 w-8 rounded-xl border border-violet-400/25 bg-[#1B1340] hover:border-violet-400 text-violet-200 inline-flex items-center justify-center transition-colors"
                    title="Tambah File Video / Audio"
                    aria-label="Tambah File Media"
                  >
                    <FilePlus className="h-4 w-4 text-fuchsia-300" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void refreshFolderSources();
                      void loadServerMedia();
                    }}
                    className="h-8 w-8 rounded-xl border border-violet-400/25 bg-[#1B1340] hover:border-violet-400 text-violet-200 inline-flex items-center justify-center transition-colors"
                    title="Muat Ulang Daftar Folder & Media"
                    aria-label="Refresh Media"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* FOLDER SELECTOR DROPDOWN */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1 min-w-0">
                    <FolderOpen className="h-3.5 w-3.5 text-violet-300/75 absolute left-2.5 top-2.5 pointer-events-none" />
                    <select
                      value={selectedFolderFilter}
                      onChange={(e) => setSelectedFolderFilter(e.target.value)}
                      className="w-full h-8 pl-8 pr-2 rounded-xl border border-violet-400/25 bg-[#0D0822]/90 text-xs font-medium text-white"
                      aria-label="Pilih Folder Sumber Video"
                    >
                      <option value="all">Semua Folder Lokal ({offlineLibrary.length})</option>
                      {folderSources.map((fld) => (
                        <option key={fld.id} value={fld.id}>
                          Folder: {fld.name} ({fld.count})
                        </option>
                      ))}
                      <option value="server-library">Pustaka Aplikasi ({serverMedia.length})</option>
                    </select>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handlePickFolderClick()}
                    className="h-8 px-2.5 text-xs whitespace-nowrap shrink-0"
                  >
                    Pilih Folder
                  </Button>
                  {folderSources.some((f) => f.id === selectedFolderFilter) && (
                    <button
                      type="button"
                      onClick={() => {
                        const idToRemove = selectedFolderFilter;
                        setSelectedFolderFilter('all');
                        void removeFolderSource(idToRemove);
                      }}
                      className="h-8 w-8 rounded-xl border border-violet-400/25 text-violet-300 hover:text-rose-400 hover:border-rose-400/50 inline-flex items-center justify-center shrink-0"
                      title="Hapus folder ini dari daftar"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {pendingFolders.length > 0 && (
                  <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 p-2 space-y-1.5">
                    <p className="text-[11px] font-medium text-amber-200">
                      Klik untuk mengaktifkan kembali akses folder lokal:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {pendingFolders.map((pf) => (
                        <button
                          key={pf.id}
                          type="button"
                          onClick={() => void grantFolderPermission(pf.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-medium"
                        >
                          <FolderOpen className="h-3 w-3" /> {pf.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* OFFLINE SEARCH + TYPE FILTER */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="h-3.5 w-3.5 text-violet-300/70 absolute left-3 top-2.5" />
                  <Input
                    value={offlineSearch}
                    onChange={(e) => setOfflineSearch(e.target.value)}
                    placeholder="Cari file video/audio offline..."
                    className="pl-8 h-8 text-xs"
                  />
                </div>
                <div className="grid grid-cols-3 rounded-xl bg-[#0D0822]/90 border border-violet-400/20 p-0.5 shrink-0">
                  {(
                    [
                      ['all', 'Semua'],
                      ['video', 'Video'],
                      ['audio', 'Audio'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setOfflineFilter(key)}
                      className={`h-7 px-2 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                        offlineFilter === key
                          ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-sm'
                          : 'text-violet-200/75 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* OFFLINE MEDIA LIST WITH Preview | Live Video Saja | + BUTTONS */}
              <div
                className={`space-y-2 overflow-y-auto pr-1 ${
                  compact ? 'max-h-[340px]' : 'max-h-[500px]'
                }`}
              >
                {filteredOfflineTracks.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-violet-400/25 p-5 text-center space-y-2.5">
                    <Film className="h-8 w-8 text-violet-300/70 mx-auto" />
                    <p className="text-xs text-violet-200/75 leading-relaxed">
                      Pilih folder video dari komputer Anda untuk memutar video offline &amp; menayangkannya ke proyektor.
                    </p>
                    <div className="flex items-center justify-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handlePickFolderClick()}
                        className="h-8 text-xs"
                      >
                        <FolderPlus className="h-3.5 w-3.5" /> Pilih Folder Video
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => fileInputRef.current?.click()}
                        className="h-8 text-xs"
                      >
                        <FilePlus className="h-3.5 w-3.5" /> Pilih File
                      </Button>
                    </div>
                  </div>
                ) : (
                  filteredOfflineTracks.map((item) => {
                    const isSelected = activeOfflineTrack?.id === item.id;
                    const isLiveMatch =
                      liveState.activeMediaUrl === item.url && liveState.activeMediaType === item.mediaType;

                    return (
                      <div
                        key={item.id}
                        onClick={() => handleSelectOfflineTrack(item, false)}
                        className={`rounded-xl border p-2 cursor-pointer flex items-center gap-2.5 transition-all ${
                          isLiveMatch
                            ? 'border-emerald-400/60 bg-emerald-500/15'
                            : isSelected
                            ? 'border-violet-400/60 bg-violet-500/20 shadow-[0_0_14px_rgba(139,92,246,0.28)]'
                            : 'border-violet-400/15 bg-[#120B2B]/70 hover:border-violet-400/35'
                        }`}
                      >
                        <div className="w-20 h-12 rounded-lg overflow-hidden bg-[#0D0822] border border-violet-400/20 shrink-0 flex items-center justify-center">
                          {item.mediaType === 'audio' ? (
                            <FileAudio className="h-5 w-5 text-violet-300" />
                          ) : item.thumbnailUrl ? (
                            <img src={item.thumbnailUrl} alt={item.title} className="w-full h-full object-cover" />
                          ) : (
                            <Film className="h-5 w-5 text-violet-400" />
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-white line-clamp-1">
                            {item.title}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-violet-200/70 truncate mt-0.5">
                            {item.extensionLabel}
                            {item.durationSec > 0 ? ` · ${formatDuration(item.durationSec)}` : ''}
                            {` · ${item.folderLabel}`}
                            {isLiveMatch ? ' · LIVE' : ''}
                          </p>
                          <div className="flex items-center gap-1 mt-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectOfflineTrack(item, false);
                              }}
                              className="px-2 py-0.5 rounded-lg bg-[#23194B] hover:bg-violet-600 text-violet-100 hover:text-white text-[11px] font-medium transition-colors"
                            >
                              Preview
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void sendTrackToLiveOutput(item, true);
                              }}
                              className={`px-2 py-0.5 rounded-lg text-[11px] font-medium transition-colors ${
                                isLiveMatch
                                  ? 'gw-btn-live text-white'
                                  : 'bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:brightness-110 text-white'
                              }`}
                            >
                              Live Video Saja
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleAddOfflineToSchedule(item);
                              }}
                              className="px-1.5 py-0.5 rounded-lg border border-violet-400/25 text-[11px] text-violet-200 hover:border-violet-400"
                              title="Tambahkan Video Offline ini ke Schedule Ibadah"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-display text-xs font-bold tracking-[0.06em] uppercase text-white flex items-center gap-1.5">
                    <Youtube className="h-3.5 w-3.5 text-rose-400" />
                    <span>Kolom YouTube (Video Saja)</span>
                  </h2>
                  <p className="text-[11px] text-violet-200/70">
                    Cari &amp; putar YouTube online — tampil video saja di kolom kanan &amp; Live Output
                  </p>
                </div>
              </div>

              <form onSubmit={handleYouTubeSearch} className="space-y-2">
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1 min-w-0">
                    <Youtube className="h-4 w-4 text-rose-400 absolute left-2.5 top-2 pointer-events-none" />
                    <Input
                      value={ytQuery}
                      onChange={(e) => {
                        const next = e.target.value;
                        setYtQuery(next);
                        if (!next.trim()) {
                          setYtResults([]);
                          setYtNotice(null);
                        }
                      }}
                      placeholder="Cari video YouTube atau tempel link..."
                      className={`pl-8 ${ytQuery ? 'pr-7' : ''} h-8 text-xs`}
                    />
                    {ytQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setYtQuery('');
                          setYtResults([]);
                          setYtNotice(null);
                        }}
                        aria-label="Hapus pencarian YouTube"
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-violet-300/70 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    variant="secondary"
                    disabled={ytSearching || !ytQuery.trim()}
                    className="h-8 px-3 text-xs whitespace-nowrap shrink-0"
                  >
                    <Search className="h-3.5 w-3.5" /> {ytSearching ? 'Cari...' : 'Cari'}
                  </Button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setYtKaraokeSuffix((v) => !v)}
                    className={`h-7 px-2.5 rounded-full border text-[11px] font-medium whitespace-nowrap transition-colors ${
                      ytKaraokeSuffix
                        ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                        : 'border-violet-400/20 text-violet-200/75 hover:text-white'
                    }`}
                    title="Aktifkan untuk otomatis menambahkan kata kunci karaoke"
                  >
                    <Mic2 className="h-3 w-3 inline mr-1" />+ Mode Karaoke
                  </button>
                  <span className="text-[11px] text-violet-200/70 tabular-nums">
                    Hasil: {ytResults.length} · Antrean: {youtubeQueueTracks.length}
                  </span>
                </div>
              </form>

              {ytNotice && (
                <p className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-2.5 py-2 text-xs text-amber-200">
                  {ytNotice}
                </p>
              )}

              <div
                className={`space-y-3 overflow-y-auto pr-1 ${
                  compact ? 'max-h-[340px]' : 'max-h-[480px]'
                }`}
              >
                {ytResults.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-rose-400">
                      Hasil Pencarian YouTube
                    </p>
                    {ytResults.map((yt) => {
                      const track: YoutubeTrack = {
                        kind: 'youtube',
                        id: `yt-${yt.videoId}`,
                        videoId: yt.videoId,
                        title: yt.title,
                        channel: yt.channel,
                        durationText: yt.durationText,
                        thumbnailUrl: yt.thumbnailUrl,
                        url: yt.url,
                      };
                      const isLiveMatch =
                        liveState.activeMediaType === 'youtube' && liveState.youtubeVideoId === yt.videoId;
                      return (
                        <div
                          key={`res-${yt.videoId}`}
                          onClick={() => {
                            addToYouTubeQueue(yt);
                            handleSelectYtTrack(track, false);
                          }}
                          className={`rounded-xl border p-2 cursor-pointer flex items-center gap-2.5 transition-colors ${
                            activeYtTrack?.videoId === yt.videoId
                              ? 'border-rose-400/60 bg-rose-500/15'
                              : 'border-violet-400/15 bg-[#120B2B]/70 hover:border-violet-400/40'
                          }`}
                        >
                          <img
                            src={yt.thumbnailUrl}
                            alt={yt.title}
                            referrerPolicy="no-referrer"
                            className="w-20 h-12 rounded-lg object-cover shrink-0 bg-black"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold text-white line-clamp-1">
                              {yt.title}
                            </p>
                            <p className="text-[11px] text-violet-200/70 truncate tabular-nums">
                              {yt.channel} · {yt.durationText}
                            </p>
                            <div className="flex items-center gap-1 mt-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  addToYouTubeQueue(yt);
                                  handleSelectYtTrack(track, false);
                                }}
                                className="px-2 py-0.5 rounded-lg bg-[#23194B] hover:bg-violet-600 text-violet-100 hover:text-white text-[11px] font-medium transition-colors"
                              >
                                Preview
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  addToYouTubeQueue(yt);
                                  void sendTrackToLiveOutput(track, true);
                                }}
                                className={`px-2 py-0.5 rounded-lg text-[11px] font-medium transition-colors ${
                                  isLiveMatch
                                    ? 'gw-btn-live text-white'
                                    : 'bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:brightness-110 text-white'
                                }`}
                              >
                                Live Video Saja
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  addToYouTubeQueue(yt);
                                  notify(`Disimpan ke Antrean YouTube: ${yt.title}`);
                                }}
                                className="px-1.5 py-0.5 rounded-lg border border-violet-400/25 text-[11px] text-violet-200 hover:border-violet-400"
                                title="Simpan ke Antrean YouTube"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-violet-200/75">
                    Antrean Video YouTube ({youtubeQueueTracks.length})
                  </p>
                  {youtubeQueueTracks.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-violet-400/25 p-5 text-center space-y-2">
                      <Youtube className="h-8 w-8 text-rose-400/80 mx-auto" />
                      <p className="text-xs text-violet-200/75">
                        Ketik judul lagu/video atau tempel link YouTube di atas lalu tekan Cari.
                      </p>
                    </div>
                  ) : (
                    youtubeQueueTracks.map((yt) => {
                      const isSelected = activeYtTrack?.videoId === yt.videoId;
                      const isLiveMatch =
                        liveState.activeMediaType === 'youtube' && liveState.youtubeVideoId === yt.videoId;

                      return (
                        <div
                          key={yt.id}
                          onClick={() => handleSelectYtTrack(yt, false)}
                          className={`rounded-xl border p-2 cursor-pointer flex items-center gap-2.5 transition-colors ${
                            isLiveMatch
                              ? 'border-emerald-400/60 bg-emerald-500/15'
                              : isSelected
                              ? 'border-rose-400/60 bg-rose-500/15'
                              : 'border-violet-400/15 bg-[#120B2B]/70 hover:border-violet-400/40'
                          }`}
                        >
                          <img
                            src={yt.thumbnailUrl}
                            alt={yt.title}
                            referrerPolicy="no-referrer"
                            className="w-20 h-12 rounded-lg object-cover shrink-0 bg-black"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold text-white line-clamp-1">
                              {yt.title}
                            </p>
                            <p className="text-[11px] text-violet-200/70 truncate tabular-nums">
                              {yt.channel} · {yt.durationText}
                              {isLiveMatch ? ' · LIVE' : ''}
                            </p>
                            <div className="flex items-center gap-1 mt-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSelectYtTrack(yt, false);
                                }}
                                className="px-2 py-0.5 rounded-lg bg-[#23194B] hover:bg-violet-600 text-violet-100 hover:text-white text-[11px] font-medium transition-colors"
                              >
                                Preview
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void sendTrackToLiveOutput(yt, true);
                                }}
                                className={`px-2 py-0.5 rounded-lg text-[11px] font-medium transition-colors ${
                                  isLiveMatch
                                    ? 'gw-btn-live text-white'
                                    : 'bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:brightness-110 text-white'
                                }`}
                              >
                                Live Video Saja
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void addToPlaylist({
                                    id: `pl-yt-${yt.videoId}-${Date.now()}`,
                                    type: 'media',
                                    sourceId: yt.videoId,
                                    title: yt.title,
                                    subtitle: `${yt.channel} · YouTube`,
                                    backgroundUrl: yt.url,
                                    backgroundType: 'video',
                                    slides: [
                                      {
                                        id: `sl-yt-${yt.videoId}-${Date.now()}`,
                                        label: yt.title,
                                        text: '',
                                        lines: [],
                                        backgroundUrl: yt.url,
                                        backgroundType: 'video',
                                      },
                                    ],
                                  });
                                }}
                                className="px-1.5 py-0.5 rounded-lg border border-violet-400/25 text-[11px] text-violet-200 hover:border-violet-400"
                                title="Tambahkan ke Schedule"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeFromYouTubeQueue(yt.videoId);
                                }}
                                className="px-1.5 py-0.5 rounded-lg border border-violet-400/25 text-[11px] text-violet-300 hover:text-rose-400"
                                title="Hapus dari Antrean YouTube"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </>
          )}
        </aside>

        {/* RIGHT COLUMN: DEDICATED VIDEO STAGE PER MODE + TRANSPORT CONTROLS */}
        <section className="lg:col-span-7 xl:col-span-7 space-y-3">
          {/* STAGE HEADER */}
          <div className="gw-glass-panel rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex items-center gap-2">
              {deckMode === 'youtube' ? (
                <Youtube className="h-4 w-4 text-rose-400 shrink-0" />
              ) : (
                <Film className="h-4 w-4 text-violet-400 shrink-0" />
              )}
              <p className="text-xs text-violet-100 truncate font-mono tabular-nums">
                {activeTrack ? (
                  <>
                    <span className="font-sans font-semibold text-white">
                      {activeTrack.title}
                    </span>
                    {' · '}
                    {activeTrack.kind === 'youtube'
                      ? ytDirectStreamUrl
                        ? 'YOUTUBE STREAM (VIDEO SAJA)'
                        : 'YOUTUBE PLAYER (VIDEO SAJA)'
                      : `${activeTrack.extensionLabel} OFFLINE`}
                    {' · '}
                    {formatDuration(currentTime)} / {duration > 0 ? formatDuration(duration) : '--:--'}
                  </>
                ) : deckMode === 'youtube' ? (
                  'Kolom YouTube (Khusus Video) — pilih atau cari video YouTube'
                ) : (
                  'Kolom Video Offline — pilih video dari folder lokal Anda'
                )}
              </p>
            </div>

            {deckMode === 'youtube' && activeYtTrack && (
              <div className="flex items-center gap-1.5 shrink-0">
                {ytDirectStreamUrl ? (
                  <button
                    type="button"
                    onClick={() => setYtDirectStreamUrl(null)}
                    className="h-7 px-2.5 rounded-lg border border-violet-400/25 text-[11px] text-violet-200 hover:border-rose-400"
                  >
                    Pakai Embed YouTube
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={ytResolvingStream}
                    onClick={() => void triggerYtStreamFallback(activeYtTrack.videoId)}
                    className="h-7 px-2.5 rounded-lg border border-violet-400/25 text-[11px] text-violet-200 hover:border-violet-400 disabled:opacity-50"
                    title="Jika video YouTube menolak embed (Error 153/150), klik untuk memutar lewat Direct Stream MP4"
                  >
                    {ytResolvingStream ? 'Memuat Stream...' : 'Putar Direct Stream'}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 16:9 DEDICATED VIDEO PLAYER BOX */}
          <div
            ref={stageViewportRef}
            className="aspect-video w-full rounded-2xl border border-violet-400/25 bg-black overflow-hidden relative flex items-center justify-center shadow-[0_12px_36px_rgba(0,0,0,0.6)]"
          >
            {deckMode === 'youtube' ? (
              activeYtTrack ? (
                ytDirectStreamUrl ? (
                  <video
                    ref={ytStreamVideoRef}
                    key={ytDirectStreamUrl}
                    src={ytDirectStreamUrl}
                    controls
                    autoPlay={isPlaying}
                    loop={loop}
                    playsInline
                    onLoadedMetadata={(e) => {
                      const el = e.currentTarget;
                      setDuration(el.duration || 0);
                      el.volume = Math.min(1, Math.max(0, volume));
                      el.muted = muteOperatorPreview || volume <= 0.005;
                      el.playbackRate = playbackRate;
                      if (isPlaying) void el.play().catch(() => {});
                    }}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                    onEnded={() => {
                      if (!loop) setIsPlaying(false);
                    }}
                    className="w-full h-full object-contain bg-black"
                  />
                ) : (
                  <>
                    <iframe
                      ref={ytStageIframeRef}
                      key={`${activeYtTrack.videoId}-${ytUseStandardDomain ? 'std' : 'nc'}`}
                      src={ytStageUrl}
                      onLoad={() => {
                        const frame = ytStageIframeRef.current;
                        if (!frame?.contentWindow) return;
                        try {
                          frame.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1 }), '*');
                        } catch {
                          // Ignore origin handshake timing
                        }
                        const effVol = muteOperatorPreview ? 0 : Math.round(volume * 100);
                        if (effVol <= 1) sendYouTubePlayerCommand(frame, 'mute');
                        else {
                          sendYouTubePlayerCommand(frame, 'unMute');
                          sendYouTubePlayerCommand(frame, 'setVolume', [effVol]);
                        }
                        sendYouTubePlayerCommand(frame, 'setPlaybackRate', [playbackRate]);
                        if (isPlaying) sendYouTubePlayerCommand(frame, 'playVideo');
                        else sendYouTubePlayerCommand(frame, 'pauseVideo');
                      }}
                      title={activeYtTrack.title}
                      allow="autoplay; encrypted-media; picture-in-picture"
                      referrerPolicy="strict-origin-when-cross-origin"
                      className="w-full h-full border-0"
                    />
                    {ytEmbedErrorNote && (
                      <div className="absolute inset-x-3 bottom-3 rounded-lg bg-black/85 border border-amber-500/40 px-3 py-2 text-xs text-amber-200 flex items-center justify-between gap-2">
                        <span>{ytEmbedErrorNote}</span>
                        <button
                          type="button"
                          onClick={() => void triggerYtStreamFallback(activeYtTrack.videoId)}
                          className="px-2 py-1 rounded bg-cyan-600 text-white text-[11px] shrink-0"
                        >
                          Coba Lagi
                        </button>
                      </div>
                    )}
                  </>
                )
              ) : (
                <div className="text-center px-6 py-8 space-y-2">
                  <Youtube className="h-10 w-10 text-rose-500/70 mx-auto" />
                  <p className="text-xs text-slate-300 font-medium">
                    Kolom Video YouTube (Khusus Video YouTube Saja)
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Cari video di kolom kiri atau tempel link YouTube untuk memutar videonya di sini.
                  </p>
                </div>
              )
            ) : activeOfflineTrack ? (
              <>
                <video
                  ref={localVideoRef}
                  key={effectiveOfflineVideoUrl}
                  src={effectiveOfflineVideoUrl}
                  controls={activeOfflineTrack.mediaType === 'video'}
                  autoPlay={isPlaying}
                  loop={loop}
                  playsInline
                  onLoadedMetadata={(e) => {
                    const el = e.currentTarget;
                    setDuration(el.duration || 0);
                    el.volume = Math.min(1, Math.max(0, volume));
                    el.muted = muteOperatorPreview || volume <= 0.005;
                    el.playbackRate = playbackRate;
                    if (isPlaying) void el.play().catch(() => {});
                  }}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  onEnded={() => {
                    if (!loop) setIsPlaying(false);
                  }}
                  onError={() => {
                    const rawUrl = activeOfflineTrack.url;
                    if (rawUrl.startsWith('blob:') && !offlineRecoveredUrl) {
                      void requestLocalMediaBlobUrl(rawUrl).then((resolved) => {
                        if (resolved) {
                          setOfflineRecoveredUrl(resolved);
                        } else {
                          setOfflineCodecError(
                            `Format atau codec file "${activeOfflineTrack.title}" tidak didukung langsung oleh pemutar. Gunakan MP4 (H.264/AAC) atau WEBM agar lancar.`
                          );
                        }
                      });
                    } else {
                      setOfflineCodecError(
                        `Gagal memuat video offline "${activeOfflineTrack.title}". Pastikan file ada dan berformat MP4/WEBM.`
                      );
                    }
                  }}
                  className={`w-full h-full object-contain bg-black ${
                    activeOfflineTrack.mediaType === 'audio' ? 'hidden' : ''
                  }`}
                />
                {activeOfflineTrack.mediaType === 'audio' && (
                  <div className="text-center px-6 py-8 space-y-2.5">
                    <p className="text-[11px] font-semibold tracking-[0.18em] uppercase text-indigo-400">
                      Audio Offline Playback
                    </p>
                    <p className="font-display text-xl sm:text-2xl font-bold text-white max-w-xl mx-auto leading-snug">
                      {activeOfflineTrack.title}
                    </p>
                    <div className="inline-flex items-center justify-center h-9 w-9 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 mt-1">
                      <FileAudio className="h-4 w-4" />
                    </div>
                  </div>
                )}
                {offlineCodecError && (
                  <div className="absolute inset-x-3 bottom-3 rounded-lg bg-black/90 border border-amber-500/40 px-3 py-2 text-xs text-amber-200">
                    {offlineCodecError}
                  </div>
                )}
              </>
            ) : (
              <div className="text-center px-6 py-8 space-y-2">
                <Film className="h-10 w-10 text-slate-600 mx-auto" />
                <p className="text-xs text-slate-400">
                  Pilih folder video dari komputer di sebelah kiri untuk memutar video offline di sini.
                </p>
              </div>
            )}
          </div>

          {/* OPERATOR SCREEN CONTROLS */}
          <div className="gw-glass-panel rounded-2xl p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold tracking-[0.06em] uppercase text-violet-200/80">
                Operator Screen Controls
              </p>

              <div className="flex flex-wrap items-center gap-1.5">
                {isCurrentOnLive && projectorOpen && (
                  <button
                    type="button"
                    onClick={() => setMonitorOperatorAudio((v) => !v)}
                    className={`h-7 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap ${
                      monitorOperatorAudio
                        ? 'border-violet-400/60 bg-violet-500/20 text-white'
                        : 'border-violet-400/25 text-violet-200 hover:bg-violet-500/15'
                    }`}
                    title="Matikan/nyalakan suara pratinjau laptop agar tidak dobel dengan proyektor"
                  >
                    <Headphones className="h-3.5 w-3.5" />
                    <span>{monitorOperatorAudio ? 'Monitor Laptop: Nyala' : 'Audio di Proyektor'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void updateLive({ isClearScreen: !liveState.isClearScreen })}
                  className={`h-7 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap ${
                    liveState.isClearScreen
                      ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                      : 'border-violet-400/25 text-violet-200 hover:border-violet-400'
                  }`}
                  title="Bersihkan teks di atas video latar"
                >
                  <EyeOff className="h-3.5 w-3.5" /> Tutup Teks
                </button>

                <select
                  value={playbackRate}
                  onChange={(e) => handleSpeedChange(Number(e.target.value))}
                  className="h-7 rounded-xl border border-violet-400/25 bg-[#1B1340] px-2 text-xs font-mono tabular-nums text-white"
                  aria-label="Kecepatan Putar"
                >
                  <option value={0.5}>0.5x</option>
                  <option value={0.75}>0.75x</option>
                  <option value={1}>1x</option>
                  <option value={1.25}>1.25x</option>
                  <option value={1.5}>1.5x</option>
                </select>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void stageViewportRef.current?.requestFullscreen?.().catch(() => {})}
                  className="h-7 px-2.5 text-xs whitespace-nowrap"
                >
                  <Maximize2 className="h-3.5 w-3.5" /> Fullscreen Stage
                </Button>
              </div>
            </div>

            {/* Seek Timeline Row */}
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono tabular-nums text-violet-200/75 w-11 shrink-0">
                  {formatDuration(currentTime)}
                </span>
                <button
                  type="button"
                  onClick={() => handleSeekTo(currentTime - 5)}
                  disabled={!activeTrack}
                  className="h-6 px-2 rounded-lg border border-violet-400/25 bg-[#1B1340] text-[11px] font-mono text-violet-100 hover:border-violet-400 disabled:opacity-40 shrink-0"
                >
                  -5s
                </button>
                <div className="flex-1 min-w-0">
                  <Slider
                    value={[Math.min(currentTime, Math.max(1, duration || 100))]}
                    max={Math.max(1, duration || 100)}
                    step={0.5}
                    onValueChange={(v) => handleSeekTo(v[0] ?? 0)}
                    disabled={!activeTrack}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleSeekTo(currentTime + 5)}
                  disabled={!activeTrack}
                  className="h-6 px-2 rounded-lg border border-violet-400/25 bg-[#1B1340] text-[11px] font-mono text-violet-100 hover:border-violet-400 disabled:opacity-40 shrink-0"
                >
                  +5s
                </button>
                <span className="text-xs font-mono tabular-nums text-violet-200/75 w-11 text-right shrink-0">
                  {duration > 0 ? formatDuration(duration) : '--:--'}
                </span>
              </div>
            </div>

            {/* Transport + Volume Row */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  onClick={() => handlePrevNextTrack(-1)}
                  disabled={
                    deckMode === 'offline' ? filteredOfflineTracks.length === 0 : youtubeQueueTracks.length === 0
                  }
                  title="Media Sebelumnya"
                  className="h-9 w-9"
                >
                  <SkipBack className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="default"
                  onClick={() => void handlePlayPause()}
                  disabled={!activeTrack}
                  className="h-9 px-5 font-semibold whitespace-nowrap"
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  {isPlaying ? 'PAUSE' : 'PLAY'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleStop}
                  disabled={!activeTrack}
                  className="h-9 px-3.5 whitespace-nowrap"
                >
                  <Square className="h-3.5 w-3.5" /> STOP
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  onClick={() => handlePrevNextTrack(1)}
                  disabled={
                    deckMode === 'offline' ? filteredOfflineTracks.length === 0 : youtubeQueueTracks.length === 0
                  }
                  title="Media Berikutnya"
                  className="h-9 w-9"
                >
                  <SkipForward className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant={loop ? 'default' : 'outline'}
                  onClick={handleToggleLoop}
                  title="Ulangi (Loop)"
                  className="h-9 w-9"
                >
                  <Repeat className="h-4 w-4" />
                </Button>
              </div>

              {/* Volume Control */}
              <div className="flex items-center gap-2.5 min-w-[190px] flex-1 max-w-[260px]">
                <button
                  type="button"
                  onClick={() => {
                    if (volume > 0.02) {
                      setSavedVolume(volume);
                      handleVolumeChange(0);
                    } else {
                      handleVolumeChange(savedVolume > 0.1 ? savedVolume : 0.9);
                    }
                  }}
                  className="h-9 w-9 rounded-xl border border-violet-400/25 bg-[#1B1340] inline-flex items-center justify-center text-violet-200 hover:text-white shrink-0"
                  aria-label="Mute / Unmute"
                >
                  {volume <= 0.02 ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <div className="flex-1 min-w-0">
                  <Slider
                    value={[Math.round(volume * 100)]}
                    max={100}
                    step={2}
                    onValueChange={(v) => handleVolumeChange((v[0] ?? 90) / 100)}
                  />
                </div>
                <span className="text-xs font-mono tabular-nums text-violet-100 w-9 text-right shrink-0">
                  {Math.round(volume * 100)}%
                </span>
              </div>
            </div>
          </div>

          {/* SMART FADE OUT / FADE IN */}
          <div className="gw-glass-panel rounded-2xl p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold tracking-[0.06em] uppercase text-violet-300">
                Smart Fade Out / Fade In
              </p>
              <p className="text-[11px] text-violet-200/70">
                Transisi volume halus ke stage &amp; Live Output
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-stretch">
              <button
                type="button"
                onClick={() => handleFadeOut(true)}
                disabled={!activeTrack || fadeMode === 'out'}
                className="sm:col-span-5 h-11 px-3.5 rounded-xl gw-pill-active disabled:opacity-45 text-white flex items-center justify-between gap-2 font-semibold text-xs transition-all"
              >
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Layers className="h-4 w-4" />
                  {fadeMode === 'out' ? 'FADING OUT...' : 'FADE OUT'}
                </span>
                <span className="font-mono text-[11px] opacity-90 whitespace-nowrap">
                  {fadeDurationSec}s → PAUSE
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleFadeIn()}
                disabled={!activeTrack || fadeMode === 'in'}
                className="sm:col-span-3 h-11 px-3 rounded-xl border border-violet-400/35 bg-violet-500/15 hover:bg-violet-500/25 disabled:opacity-45 text-violet-100 flex items-center justify-between gap-2 font-semibold text-xs transition-colors"
              >
                <span className="whitespace-nowrap">{fadeMode === 'in' ? 'FADING IN...' : 'FADE IN'}</span>
                <span className="font-mono text-[11px] opacity-85">3s</span>
              </button>

              <div className="sm:col-span-2 rounded-xl border border-violet-400/20 bg-[#0D0822]/90 px-2.5 py-1 flex flex-col justify-center">
                <span className="text-[10px] text-violet-300/70">Fade Out Time</span>
                <select
                  value={fadeDurationSec}
                  onChange={(e) => setFadeDurationSec(Number(e.target.value))}
                  className="bg-transparent text-xs font-medium text-white outline-none"
                >
                  <option value={2} className="bg-[#140E2C]">2 seconds</option>
                  <option value={3} className="bg-[#140E2C]">3 seconds</option>
                  <option value={5} className="bg-[#140E2C]">5 seconds</option>
                  <option value={8} className="bg-[#140E2C]">8 seconds</option>
                  <option value={10} className="bg-[#140E2C]">10 seconds</option>
                </select>
              </div>

              <div className="sm:col-span-2 rounded-xl border border-violet-400/20 bg-[#0D0822]/90 px-2.5 py-1 flex flex-col justify-center">
                <span className="text-[10px] text-violet-300/70">Auto-Fade End</span>
                <select
                  value={autoFadeEndSec}
                  onChange={(e) => setAutoFadeEndSec(Number(e.target.value))}
                  className="bg-transparent text-xs font-medium text-white outline-none"
                >
                  <option value={0} className="bg-[#140E2C]">Off</option>
                  <option value={5} className="bg-[#140E2C]">Last 5s</option>
                  <option value={10} className="bg-[#140E2C]">Last 10s</option>
                  <option value={15} className="bg-[#140E2C]">Last 15s</option>
                </select>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
