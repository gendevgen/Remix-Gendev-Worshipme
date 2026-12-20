import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bluetooth,
  EyeOff,
  FileAudio,
  Headphones,
  Layers,
  Maximize2,
  Minimize2,
  Pause,
  PictureInPicture2,
  Play,
  RefreshCw,
  Repeat,
  Square,
  Tv2,
  Type,
  Volume2,
  VolumeX,
  X,
  Youtube,
} from 'lucide-react';
import { api } from '@/src/services/api';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import type { PlaylistItem, SlideContent, Song, TypographyConfig } from '@/src/types';
import { generateSlidesFromLyrics } from '@/src/utils/dynamicLyrics';
import {
  isOutputWindowOpen,
  openOutputWindow,
  subscribeOutputWindowStatus,
} from '@/src/services/outputWindowManager';
import { isTauriDesktop } from '@/src/services/platform';
import { formatDuration } from '@/src/lib/utils';
import {
  applyAudioSinkSafe,
  getSavedAudioSinkId,
  isSetSinkIdSupported,
  listAudioOutputDevices,
  recoverMediaElementAudio,
  saveAudioSinkId,
  subscribeAudioDeviceChanges,
  type AudioOutputDeviceInfo,
} from '@/src/utils/audioDeviceManager';
import {
  findMatchingPersistentMedia,
  requestLocalMediaBlobUrl,
} from '@/src/utils/localFolderMedia';
import {
  isPersistentMediaRef,
  resolvePersistentMediaUrl,
  useResolvedMediaUrl,
} from '@/src/utils/persistentMediaDb';
import {
  buildMediaSyncKey,
  clearPreviewMediaSnapshot,
  postMediaSyncMessage,
  registerLiveVideoMirrorSource,
  setMediaAudioHost,
  setPreviewMediaSnapshot,
  subscribeMediaSyncMessages,
  type MediaAudioHost,
} from '@/src/utils/mediaSyncChannel';
import {
  buildYouTubeEmbedUrl,
  extractYouTubeVideoId,
  sendYouTubePlayerCommand,
} from '@/src/utils/youtube';
import type { MediaLiveOutputMode } from '@/src/utils/mediaLyricsSync';
import { getThemeById } from '@/src/utils/worshipThemes';
import { MediaLyricsCompanionDeck } from '@/src/components/MediaLyricsCompanionDeck';
import { Button } from '@/src/components/ui/button';
import { Slider } from '@/src/components/ui/controls';

export interface PreviewMediaDescriptor {
  kind: 'video' | 'audio' | 'youtube';
  title: string;
  url: string;
  youtubeVideoId?: string | null;
  playlistItemId?: string;
  companionSongId?: string | null;
  companionSongTitle?: string;
  companionRawLyrics?: string;
  companionSlides?: SlideContent[];
  companionThemeId?: string;
  initialLoop?: boolean;
  initialVolume?: number;
  initialRate?: number;
}

interface PreviewMediaStageControlsProps {
  media: PreviewMediaDescriptor;
  autoPlayOnLoad?: boolean;
  songs?: Song[];
  headerSlotEl?: HTMLElement | null;
  onExitMediaPreview?: () => void | Promise<void>;
  onSyncPlaylistCompanion?: (
    playlistItemId: string,
    patch: {
      companionSongId: string | null;
      companionSongTitle?: string;
      companionRawLyrics?: string;
      companionSlides?: SlideContent[];
      companionThemeId?: string;
    }
  ) => void;
}

export function PreviewMediaStageControls({
  media,
  autoPlayOnLoad = false,
  songs = [],
  headerSlotEl = null,
  onExitMediaPreview,
  onSyncPlaylistCompanion,
}: PreviewMediaStageControlsProps) {
  const {
    settings,
    themes,
    liveState,
    updateLive,
    buildSongPlaylistItem,
    folderMediaEntries,
    notify,
  } = useWorshipStore();
  const resolvedPersistentUrl = useResolvedMediaUrl(
    media.kind === 'youtube' ? undefined : media.url
  );

  const resolvedYoutubeId =
    media.kind === 'youtube'
      ? media.youtubeVideoId || extractYouTubeVideoId(media.url) || null
      : null;

  const isCurrentOnLive = useMemo(() => {
    if (media.kind === 'youtube' && resolvedYoutubeId) {
      return liveState.activeMediaType === 'youtube' && liveState.youtubeVideoId === resolvedYoutubeId;
    }
    return liveState.activeMediaUrl === media.url && liveState.activeMediaType === media.kind;
  }, [liveState.activeMediaType, liveState.activeMediaUrl, liveState.youtubeVideoId, media.kind, media.url, resolvedYoutubeId]);

  const [isPlaying, setIsPlaying] = useState<boolean>(
    isCurrentOnLive ? Boolean(liveState.mediaIsPlaying) : autoPlayOnLoad
  );
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState<number>(
    isCurrentOnLive
      ? (liveState.mediaVolume ?? 0.9)
      : typeof media.initialVolume === 'number'
      ? media.initialVolume
      : 0.9
  );
  const [savedVolume, setSavedVolume] = useState(0.9);
  const [playbackRate, setPlaybackRate] = useState<number>(
    isCurrentOnLive
      ? (liveState.activeMediaRate || 1)
      : typeof media.initialRate === 'number'
      ? media.initialRate
      : 1
  );
  const [loop, setLoop] = useState<boolean>(
    isCurrentOnLive ? Boolean(liveState.activeMediaLoop) : Boolean(media.initialLoop)
  );
  // Single-source audio ownership: default 'console' (Laptop/Bluetooth/Mixer) eliminates
  // secondary-window autoplay failures, double audio echo, and Bluetooth dropouts.
  const [audioHostMode, setAudioHostMode] = useState<MediaAudioHost>('console');
  const [audioDevices, setAudioDevices] = useState<AudioOutputDeviceInfo[]>([]);
  const [selectedAudioSinkId, setSelectedAudioSinkId] = useState<string>(() => getSavedAudioSinkId());
  const [recoveringAudio, setRecoveringAudio] = useState(false);

  const [fadeDurationSec, setFadeDurationSec] = useState(settings.media.fadeDurationSec || 5);
  const [autoFadeEndSec, setAutoFadeEndSec] = useState<number>(settings.media.autoFadeNearEndSec || 15);
  const [fadeMode, setFadeMode] = useState<'idle' | 'out' | 'in'>('idle');

  const [projectorOpen, setProjectorOpen] = useState(false);
  const [recoveredBlobUrl, setRecoveredBlobUrl] = useState<string | null>(null);
  const [codecError, setCodecError] = useState<string | null>(null);

  const [ytDirectStreamUrl, setYtDirectStreamUrl] = useState<string | null>(null);
  const [ytUseStandardDomain, setYtUseStandardDomain] = useState(false);
  const [ytResolvingStream, setYtResolvingStream] = useState(false);
  const [ytErrorNote, setYtErrorNote] = useState<string | null>(null);

  const [attachedSongId, setAttachedSongId] = useState<string | null>(null);
  const [attachedSlideIndex, setAttachedSlideIndex] = useState(0);
  const [selectedLyricThemeId, setSelectedLyricThemeId] = useState<string>('');
  const [videoExpanded, setVideoExpanded] = useState(false);
  const [floatingPinOpen, setFloatingPinOpen] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const ytStreamVideoRef = useRef<HTMLVideoElement | null>(null);
  const ytIframeRef = useRef<HTMLIFrameElement | null>(null);
  const floatingCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lyricsScrollContainerRef = useRef<HTMLDivElement | null>(null);
  const ytReadyRef = useRef(false);
  const pendingYtSeekRef = useRef<number | null>(null);
  const fadeRafRef = useRef<number | null>(null);
  const autoFadedKeyRef = useRef<string | null>(null);
  const lastLiveVolPushRef = useRef(0);
  const lastLocalVolEditRef = useRef(0);
  const lastLocalPlayEditRef = useRef(0);
  const lastUiTimePushRef = useRef(0);
  const btErrorRetryCountRef = useRef(0);
  const currentTimeRef = useRef(0);
  const durationRef = useRef(0);
  const isPlayingRef = useRef(isPlaying);
  const isCurrentOnLiveRef = useRef(isCurrentOnLive);
  const syncMediaKeyRef = useRef('');
  const selectedSinkRef = useRef(selectedAudioSinkId);
  const volumeRef = useRef(volume);
  const muteOperatorPreviewRef = useRef(false);
  const awaitingLiveSnapRef = useRef(false);
  const ytClockAnchorRef = useRef<{ time: number; atMs: number }>({ time: 0, atMs: 0 });

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    isCurrentOnLiveRef.current = isCurrentOnLive;
  }, [isCurrentOnLive]);
  useEffect(() => {
    selectedSinkRef.current = selectedAudioSinkId;
  }, [selectedAudioSinkId]);
  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);

  const syncMediaKey = useMemo(
    () =>
      media.kind === 'youtube' && resolvedYoutubeId
        ? buildMediaSyncKey('youtube', resolvedYoutubeId)
        : media.kind === 'video' || media.kind === 'audio'
        ? buildMediaSyncKey(media.kind, media.url)
        : '',
    [media.kind, media.url, resolvedYoutubeId]
  );

  useEffect(() => {
    syncMediaKeyRef.current = syncMediaKey;
  }, [syncMediaKey]);

  const getAuthoritativeTime = useCallback(() => {
    if (media.kind !== 'youtube' && localVideoRef.current) {
      return Number.isFinite(localVideoRef.current.currentTime)
        ? localVideoRef.current.currentTime
        : currentTimeRef.current;
    }
    if (ytDirectStreamUrl && ytStreamVideoRef.current) {
      return Number.isFinite(ytStreamVideoRef.current.currentTime)
        ? ytStreamVideoRef.current.currentTime
        : currentTimeRef.current;
    }
    const anchor = ytClockAnchorRef.current;
    if (media.kind === 'youtube' && anchor.atMs > 0) {
      const elapsedSec = isPlaying ? ((performance.now() - anchor.atMs) / 1000) * playbackRate : 0;
      const extrapolated = Math.max(0, anchor.time + Math.min(2.5, elapsedSec));
      return durationRef.current > 0 ? Math.min(durationRef.current, extrapolated) : extrapolated;
    }
    return currentTimeRef.current;
  }, [isPlaying, media.kind, playbackRate, ytDirectStreamUrl]);

  const broadcastSyncToLive = useCallback(
    (
      override?: { currentTime?: number; isPlaying?: boolean; forceSeek?: boolean },
      forceWhenPreviewing = false
    ) => {
      if (!syncMediaKey || (!isCurrentOnLive && !forceWhenPreviewing)) return;
      const exactTime = override?.currentTime ?? getAuthoritativeTime();
      postMediaSyncMessage({
        type: 'sync',
        mediaKey: syncMediaKey,
        currentTime: exactTime,
        duration: durationRef.current > 0 ? durationRef.current : undefined,
        isPlaying: override?.isPlaying ?? isPlaying,
        playbackRate,
        loop,
        ts: Date.now(),
        forceSeek: override?.forceSeek,
        audioHost: audioHostMode,
      });
    },
    [audioHostMode, getAuthoritativeTime, isCurrentOnLive, isPlaying, loop, playbackRate, syncMediaKey]
  );

  // Sync projector window status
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
    const timer = window.setInterval(() => void poll(), 1500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  // Reset per-track errors/fallbacks strictly when track identity changes
  useEffect(() => {
    setRecoveredBlobUrl(null);
    setCodecError(null);
    currentTimeRef.current = 0;
    durationRef.current = 0;
    ytClockAnchorRef.current = { time: 0, atMs: 0 };
    setCurrentTime(0);
    setDuration(0);
    ytReadyRef.current = false;
    pendingYtSeekRef.current = null;
    setYtDirectStreamUrl(null);
    setYtUseStandardDomain(false);
    setYtErrorNote(null);
    autoFadedKeyRef.current = null;
    if (isCurrentOnLive) {
      awaitingLiveSnapRef.current = true;
      setIsPlaying(Boolean(liveState.mediaIsPlaying));
      setVolume(liveState.mediaVolume ?? 0.9);
      if (syncMediaKey) {
        postMediaSyncMessage({ type: 'query_live_time', mediaKey: syncMediaKey });
      }
      const releaseTimer = window.setTimeout(() => {
        awaitingLiveSnapRef.current = false;
      }, 600);
      return () => window.clearTimeout(releaseTimer);
    } else {
      awaitingLiveSnapRef.current = false;
      setIsPlaying(Boolean(autoPlayOnLoad));
      if (typeof media.initialVolume === 'number') setVolume(media.initialVolume);
      if (typeof media.initialRate === 'number') setPlaybackRate(media.initialRate);
      if (typeof media.initialLoop === 'boolean') setLoop(media.initialLoop);
      if (localVideoRef.current) {
        localVideoRef.current.pause();
        try {
          localVideoRef.current.currentTime = 0;
        } catch {
          // ignore pre-metadata reset
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [media.url, media.kind, resolvedYoutubeId, autoPlayOnLoad, media.playlistItemId]);

  // Keep in-memory Preview snapshot fresh without re-running on every 250ms tick
  useEffect(() => {
    if (!syncMediaKey) return;
    setPreviewMediaSnapshot(syncMediaKey, {
      currentTime: currentTimeRef.current,
      duration: durationRef.current,
      isPlaying,
      playbackRate,
      loop,
      volume,
      updatedAt: Date.now(),
    });
  }, [syncMediaKey, duration, isPlaying, playbackRate, loop, volume]);

  // Broadcast active single-source audio host whenever track goes Live or operator toggles Console vs Projector
  useEffect(() => {
    if (!syncMediaKey || !isCurrentOnLive) return;
    setMediaAudioHost(syncMediaKey, audioHostMode, true, selectedAudioSinkId);
  }, [audioHostMode, isCurrentOnLive, selectedAudioSinkId, syncMediaKey]);

  // Enumerate OS audio output devices (Bluetooth / Speaker / HDMI) and auto-recover on Bluetooth devicechange
  const refreshAudioDevicesAndRecover = useCallback(
    async (opts?: { forceResetSink?: boolean; showToast?: boolean }) => {
      setRecoveringAudio(true);
      try {
        const devices = await listAudioOutputDevices();
        setAudioDevices(devices);
        const saved = selectedSinkRef.current || 'default';
        const stillExists = saved === 'default' || devices.some((d) => d.deviceId === saved);
        const effectiveSink = stillExists ? saved : 'default';
        if (!stillExists) {
          saveAudioSinkId('default');
          setSelectedAudioSinkId('default');
          postMediaSyncMessage({ type: 'audio_sink', sinkId: 'default' });
        }

        const activeEl =
          media.kind !== 'youtube'
            ? localVideoRef.current
            : ytDirectStreamUrl
            ? ytStreamVideoRef.current
            : null;
        if (activeEl) {
          const result = await recoverMediaElementAudio(activeEl, {
            shouldPlay: isPlayingRef.current,
            volume: volumeRef.current,
            muted: muteOperatorPreviewRef.current,
            preferredSinkId: effectiveSink,
            forceResetSink: opts?.forceResetSink,
          });
          if (!stillExists) {
            notify('Perangkat Bluetooth terputus — audio otomatis kembali ke Speaker Sistem Default.');
          } else if (opts?.showToast) {
            notify(
              result === 'autoplay_blocked'
                ? 'Klik Play sekali untuk mengaktifkan kembali suara pada perangkat audio.'
                : 'Audio & perangkat Bluetooth berhasil disegarkan.'
            );
          }
        }
      } finally {
        setRecoveringAudio(false);
      }
    },
    [media.kind, notify, ytDirectStreamUrl]
  );

  useEffect(() => {
    void listAudioOutputDevices().then(setAudioDevices);
    return subscribeAudioDeviceChanges(() => {
      void refreshAudioDevicesAndRecover({ forceResetSink: true, showToast: false });
    }, 450);
  }, [refreshAudioDevicesAndRecover]);

  const handleSelectAudioSink = useCallback(
    async (nextSinkId: string) => {
      const normalized = saveAudioSinkId(nextSinkId);
      setSelectedAudioSinkId(normalized);
      postMediaSyncMessage({ type: 'audio_sink', sinkId: normalized });
      const activeEl =
        media.kind !== 'youtube'
          ? localVideoRef.current
          : ytDirectStreamUrl
          ? ytStreamVideoRef.current
          : null;
      if (activeEl) {
        const res = await applyAudioSinkSafe(activeEl, normalized);
        if (res.fellBackToDefault) {
          saveAudioSinkId('default');
          setSelectedAudioSinkId('default');
          notify('Perangkat audio tidak merespons — beralih ke Speaker Default Sistem.');
          return;
        }
        if (isPlayingRef.current) {
          await recoverMediaElementAudio(activeEl, {
            shouldPlay: true,
            volume: volumeRef.current,
            muted: muteOperatorPreviewRef.current,
            preferredSinkId: res.appliedSinkId,
          });
        }
      }
      const picked = audioDevices.find((d) => d.deviceId === normalized);
      notify(`Output audio dialihkan ke: ${picked?.label || 'Default Sistem'}`);
    },
    [audioDevices, media.kind, notify, ytDirectStreamUrl]
  );

  // Ensure Preview media ALWAYS stops cleanly when PreviewMediaStageControls unmounts;
  // if media is STILL Live on Projector when Preview switches away, hand off audio cleanly to Projector!
  useEffect(() => {
    return () => {
      if (fadeRafRef.current) {
        cancelAnimationFrame(fadeRafRef.current);
        fadeRafRef.current = null;
      }
      const key = syncMediaKeyRef.current;
      if (key) {
        registerLiveVideoMirrorSource(key, null);
        if (isCurrentOnLiveRef.current) {
          setMediaAudioHost(key, 'projector', true, selectedSinkRef.current);
        }
      }
      if (localVideoRef.current) {
        localVideoRef.current.pause();
      }
      if (ytStreamVideoRef.current) {
        ytStreamVideoRef.current.pause();
      }
      if (ytIframeRef.current) {
        sendYouTubePlayerCommand(ytIframeRef.current, 'pauseVideo');
      }
    };
  }, []);

  // If Preview just mounted while Live is already playing, snap Preview once to Live's timestamp;
  // also answer query_preview_time from Live/Projector immediately so new outputs start in lockstep.
  useEffect(() => {
    if (!syncMediaKey || !isCurrentOnLive) return;
    let snapped = false;
    return subscribeMediaSyncMessages((msg) => {
      if (!('mediaKey' in msg) || msg.mediaKey !== syncMediaKey) return;
      if (msg.type === 'query_preview_time') {
        if (awaitingLiveSnapRef.current) return;
        postMediaSyncMessage({
          type: 'sync',
          mediaKey: syncMediaKey,
          currentTime: getAuthoritativeTime(),
          duration: durationRef.current > 0 ? durationRef.current : undefined,
          isPlaying,
          playbackRate,
          loop,
          ts: Date.now(),
          forceSeek: true,
          audioHost: audioHostMode,
        });
        return;
      }
      if (msg.type === 'audio_blocked' && msg.host === 'projector') {
        // Projector window hit browser autoplay block — immediately reclaim audio in Console so sound NEVER goes silent!
        setAudioHostMode('console');
        setMediaAudioHost(syncMediaKey, 'console', true, selectedSinkRef.current);
        notify('Audio Proyektor diblokir browser — audio otomatis dialihkan ke Laptop/Bluetooth agar tetap terdengar.');
        return;
      }
      if (snapped || msg.type !== 'live_time_report') return;
      snapped = true;
      awaitingLiveSnapRef.current = false;
      const targetSec = Math.max(
        0,
        msg.currentTime + (msg.isPlaying ? (Date.now() - msg.ts) / 1000 : 0)
      );
      if (targetSec > 0.25) {
        currentTimeRef.current = targetSec;
        ytClockAnchorRef.current = { time: targetSec, atMs: performance.now() };
        setCurrentTime(targetSec);
        if (media.kind !== 'youtube' && localVideoRef.current) {
          try {
            localVideoRef.current.currentTime = targetSec;
          } catch {
            // ignore before metadata
          }
        } else if (ytDirectStreamUrl && ytStreamVideoRef.current) {
          try {
            ytStreamVideoRef.current.currentTime = targetSec;
          } catch {
            // ignore before metadata
          }
        } else {
          pendingYtSeekRef.current = targetSec;
          if (ytReadyRef.current && ytIframeRef.current) {
            sendYouTubePlayerCommand(ytIframeRef.current, 'seekTo', [targetSec, true]);
          }
        }
      }
    });
  }, [audioHostMode, getAuthoritativeTime, isCurrentOnLive, isPlaying, loop, media.kind, notify, playbackRate, syncMediaKey, ytDirectStreamUrl]);

  // Low-overhead 1000ms master sync heartbeat from Preview -> External Projector (plus instant push on Play/Pause/Seek)
  useEffect(() => {
    if (!isCurrentOnLive || !syncMediaKey) return;
    const sendHeartbeat = () => {
      if (awaitingLiveSnapRef.current) return;
      postMediaSyncMessage({
        type: 'sync',
        mediaKey: syncMediaKey,
        currentTime: getAuthoritativeTime(),
        duration: durationRef.current > 0 ? durationRef.current : undefined,
        isPlaying,
        playbackRate,
        loop,
        ts: Date.now(),
        audioHost: audioHostMode,
      });
    };
    sendHeartbeat();
    const timer = window.setInterval(sendHeartbeat, 1000);
    return () => window.clearInterval(timer);
  }, [audioHostMode, getAuthoritativeTime, isCurrentOnLive, isPlaying, loop, playbackRate, syncMediaKey]);

  // Sync play/volume from Live without resetting playback position
  useEffect(() => {
    if (!isCurrentOnLive) return;
    const now = performance.now();
    if (now - lastLocalPlayEditRef.current > 260) {
      setIsPlaying(Boolean(liveState.mediaIsPlaying));
    }
    if (fadeMode === 'idle' && now - lastLocalVolEditRef.current > 260) {
      setVolume(liveState.mediaVolume ?? 0.9);
    }
  }, [isCurrentOnLive, liveState.mediaIsPlaying, liveState.mediaVolume, fadeMode]);

  // Only mute operator Preview when Projector is open AND explicitly selected as audio host
  const muteOperatorPreview = isCurrentOnLive && projectorOpen && audioHostMode === 'projector';
  muteOperatorPreviewRef.current = muteOperatorPreview;

  const triggerYtStreamFallback = useCallback(async () => {
    if (!resolvedYoutubeId) return;
    setYtResolvingStream(true);
    try {
      const res = await api.getYouTubeStream(resolvedYoutubeId);
      if (res.streamUrl) {
        setYtDirectStreamUrl(res.streamUrl);
        setYtErrorNote(null);
      } else {
        setYtErrorNote('Embed dibatasi; klik "Coba Stream" jika koneksi YouTube tersedia.');
      }
    } catch {
      setYtErrorNote('Gagal memuat stream YouTube.');
    } finally {
      setYtResolvingStream(false);
    }
  }, [resolvedYoutubeId]);

  // Register local <video> (or YouTube direct stream) so Console Live Output mirrors frames directly with ZERO extra decoder!
  useEffect(() => {
    if (!syncMediaKey) return;
    const sourceEl =
      media.kind === 'video'
        ? localVideoRef.current
        : media.kind === 'youtube' && ytDirectStreamUrl
        ? ytStreamVideoRef.current
        : null;
    if (sourceEl) {
      registerLiveVideoMirrorSource(syncMediaKey, sourceEl);
    }
    return () => {
      if (sourceEl) {
        registerLiveVideoMirrorSource(syncMediaKey, null);
      }
    };
  }, [media.kind, syncMediaKey, resolvedPersistentUrl, recoveredBlobUrl, ytDirectStreamUrl]);

  // Apply play/pause, volume, speed, loop & Bluetooth sink strictly to offline <video>
  useEffect(() => {
    const el = localVideoRef.current;
    if (!el || media.kind === 'youtube') return;
    el.volume = Math.min(1, Math.max(0, volume));
    el.muted = muteOperatorPreview || volume <= 0.005;
    el.playbackRate = playbackRate;
    el.loop = loop;
    void applyAudioSinkSafe(el, selectedAudioSinkId);
    if (isPlaying) {
      if (el.paused) {
        void el.play().catch(() => {
          // If unmuted autoplay was blocked by browser policy, mute preview and still keep lockstep playback running
          el.muted = true;
          void el.play().catch(() => {});
        });
      }
    } else if (!el.paused) {
      el.pause();
    }
  }, [media.kind, isPlaying, volume, muteOperatorPreview, playbackRate, loop, selectedAudioSinkId, resolvedPersistentUrl, recoveredBlobUrl]);

  // Apply play/pause, volume, speed, loop & Bluetooth sink strictly to YouTube direct stream <video> fallback
  useEffect(() => {
    const el = ytStreamVideoRef.current;
    if (!el || media.kind !== 'youtube' || !ytDirectStreamUrl) return;
    el.volume = Math.min(1, Math.max(0, volume));
    el.muted = muteOperatorPreview || volume <= 0.005;
    el.playbackRate = playbackRate;
    el.loop = loop;
    void applyAudioSinkSafe(el, selectedAudioSinkId);
    if (isPlaying) {
      if (el.paused) {
        void el.play().catch(() => {
          el.muted = true;
          void el.play().catch(() => {});
        });
      }
    } else if (!el.paused) {
      el.pause();
    }
  }, [media.kind, ytDirectStreamUrl, isPlaying, volume, muteOperatorPreview, playbackRate, loop, selectedAudioSinkId]);

  const applyYtPlayerControls = useCallback(() => {
    const frame = ytIframeRef.current;
    if (!frame || media.kind !== 'youtube' || !resolvedYoutubeId || ytDirectStreamUrl) return;
    const effVol = muteOperatorPreview ? 0 : Math.round(volume * 100);
    if (effVol <= 1) {
      sendYouTubePlayerCommand(frame, 'mute');
      sendYouTubePlayerCommand(frame, 'setVolume', [0]);
    } else {
      sendYouTubePlayerCommand(frame, 'unMute');
      sendYouTubePlayerCommand(frame, 'setVolume', [effVol]);
    }
    sendYouTubePlayerCommand(frame, 'setPlaybackRate', [playbackRate]);
    if (isPlaying) {
      sendYouTubePlayerCommand(frame, 'playVideo');
    } else {
      sendYouTubePlayerCommand(frame, 'pauseVideo');
    }
  }, [isPlaying, media.kind, muteOperatorPreview, playbackRate, resolvedYoutubeId, volume, ytDirectStreamUrl]);

  // Apply transport & volume commands to YouTube iframe via postMessage (zero reload!)
  useEffect(() => {
    applyYtPlayerControls();
  }, [applyYtPlayerControls]);

  // Listen for YouTube infoDelivery, onReady, onError (strictly filtered to THIS iframe!)
  useEffect(() => {
    if (media.kind !== 'youtube' || !resolvedYoutubeId || ytDirectStreamUrl) return;

    const sendListening = () => {
      const frame = ytIframeRef.current;
      if (!frame?.contentWindow) return;
      try {
        frame.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*');
      } catch {
        // Ignore timing
      }
    };

    const handshakeInterval = window.setInterval(() => {
      if (ytReadyRef.current) {
        window.clearInterval(handshakeInterval);
        return;
      }
      sendListening();
    }, 300);

    const onMessage = (ev: MessageEvent) => {
      if (typeof ev.origin !== 'string' || !ev.origin.includes('youtube')) return;
      if (ytIframeRef.current?.contentWindow && ev.source !== ytIframeRef.current.contentWindow) {
        return;
      }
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

      const justBecameReady = !ytReadyRef.current && (data.event === 'onReady' || data.event === 'infoDelivery');
      if (data.event === 'onReady') {
        ytReadyRef.current = true;
      }
      if (data.event === 'onError') {
        const code = typeof data.info === 'number' ? data.info : 0;
        if (!ytUseStandardDomain && code !== 101 && code !== 150) {
          setYtUseStandardDomain(true);
        } else {
          void triggerYtStreamFallback();
        }
        return;
      }
      if (justBecameReady) {
        applyYtPlayerControls();
        if (pendingYtSeekRef.current != null && ytIframeRef.current) {
          sendYouTubePlayerCommand(ytIframeRef.current, 'seekTo', [pendingYtSeekRef.current, true]);
          pendingYtSeekRef.current = null;
        }
      }
      if (data.event === 'infoDelivery' && data.info && typeof data.info === 'object') {
        ytReadyRef.current = true;
        if (typeof data.info.duration === 'number' && data.info.duration > 0) {
          durationRef.current = data.info.duration;
          setDuration(data.info.duration);
        }
        if (typeof data.info.currentTime === 'number' && Number.isFinite(data.info.currentTime)) {
          currentTimeRef.current = data.info.currentTime;
          ytClockAnchorRef.current = { time: data.info.currentTime, atMs: performance.now() };
          setCurrentTime(data.info.currentTime);
        }
        if (data.info.playerState === 1) {
          // Guard against YouTube iframe unsolicited autoplay when Preview is supposed to remain paused
          if (!isPlayingRef.current && performance.now() - lastLocalPlayEditRef.current > 350) {
            if (ytIframeRef.current) {
              sendYouTubePlayerCommand(ytIframeRef.current, 'pauseVideo');
            }
          } else if (performance.now() - lastLocalPlayEditRef.current > 350) {
            setIsPlaying(true);
          }
        } else if (data.info.playerState === 2) {
          if (performance.now() - lastLocalPlayEditRef.current > 350) {
            setIsPlaying(false);
          }
        } else if (data.info.playerState === 0) {
          if (loop && ytIframeRef.current) {
            sendYouTubePlayerCommand(ytIframeRef.current, 'seekTo', [0, true]);
            sendYouTubePlayerCommand(ytIframeRef.current, 'playVideo');
          } else {
            setIsPlaying(false);
          }
        }
      }
    };
    window.addEventListener('message', onMessage);

    const isTauriOrigin =
      typeof window !== 'undefined' &&
      (window.location.protocol === 'tauri:' ||
        window.location.protocol === 'file:' ||
        window.location.hostname === 'tauri.localhost' ||
        window.location.hostname.endsWith('.tauri.localhost'));
    const readyTimer = isTauriOrigin
      ? window.setTimeout(() => {
          if (!ytReadyRef.current) {
            void triggerYtStreamFallback();
          }
        }, 4500)
      : null;

    return () => {
      window.clearInterval(handshakeInterval);
      window.removeEventListener('message', onMessage);
      if (readyTimer) window.clearTimeout(readyTimer);
    };
  }, [applyYtPlayerControls, media.kind, resolvedYoutubeId, ytDirectStreamUrl, ytUseStandardDomain, loop, triggerYtStreamFallback]);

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

  const handlePlayPause = useCallback(async () => {
    cancelFade();
    awaitingLiveSnapRef.current = false;
    lastLocalPlayEditRef.current = performance.now();
    const nextPlaying = !isPlaying;
    const exactNow = getAuthoritativeTime();
    if (media.kind !== 'youtube') {
      const el = localVideoRef.current;
      if (el) {
        if (nextPlaying) await el.play().catch(() => {});
        else el.pause();
      }
    } else if (ytDirectStreamUrl && ytStreamVideoRef.current) {
      if (nextPlaying) await ytStreamVideoRef.current.play().catch(() => {});
      else ytStreamVideoRef.current.pause();
    } else {
      sendYouTubePlayerCommand(ytIframeRef.current, nextPlaying ? 'playVideo' : 'pauseVideo');
    }
    setIsPlaying(nextPlaying);
    broadcastSyncToLive({ currentTime: exactNow, isPlaying: nextPlaying, forceSeek: true });
    pushLiveMediaPatch({
      mediaIsPlaying: nextPlaying,
      activeMediaSeekSec: exactNow,
      activeMediaSeekNonce: Date.now(),
      ...(nextPlaying
        ? {
            isBlackScreen: false,
            isLogoScreen: false,
            isEmergencyScreen: false,
            isClearScreen: media.kind !== 'audio' && !attachedSongId,
          }
        : {}),
    });
  }, [attachedSongId, broadcastSyncToLive, cancelFade, getAuthoritativeTime, isPlaying, media.kind, pushLiveMediaPatch, ytDirectStreamUrl]);

  const handleStop = useCallback(() => {
    cancelFade();
    awaitingLiveSnapRef.current = false;
    lastLocalPlayEditRef.current = performance.now();
    currentTimeRef.current = 0;
    ytClockAnchorRef.current = { time: 0, atMs: performance.now() };
    if (media.kind !== 'youtube' && localVideoRef.current) {
      localVideoRef.current.pause();
      localVideoRef.current.currentTime = 0;
    } else if (media.kind === 'youtube') {
      if (ytDirectStreamUrl && ytStreamVideoRef.current) {
        ytStreamVideoRef.current.pause();
        ytStreamVideoRef.current.currentTime = 0;
      } else {
        sendYouTubePlayerCommand(ytIframeRef.current, 'pauseVideo');
        sendYouTubePlayerCommand(ytIframeRef.current, 'seekTo', [0, true]);
      }
    }
    setCurrentTime(0);
    setIsPlaying(false);
    broadcastSyncToLive({ currentTime: 0, isPlaying: false, forceSeek: true });
    pushLiveMediaPatch({
      mediaIsPlaying: false,
      activeMediaSeekSec: 0,
      activeMediaSeekNonce: Date.now(),
    });
  }, [broadcastSyncToLive, cancelFade, media.kind, pushLiveMediaPatch, ytDirectStreamUrl]);

  const handleSeekTo = useCallback(
    (sec: number) => {
      awaitingLiveSnapRef.current = false;
      const clamped = Math.max(0, duration > 0 ? Math.min(duration, sec) : sec);
      currentTimeRef.current = clamped;
      ytClockAnchorRef.current = { time: clamped, atMs: performance.now() };
      setCurrentTime(clamped);
      if (media.kind !== 'youtube' && localVideoRef.current) {
        localVideoRef.current.currentTime = clamped;
      } else if (media.kind === 'youtube') {
        if (ytDirectStreamUrl && ytStreamVideoRef.current) {
          ytStreamVideoRef.current.currentTime = clamped;
        } else {
          sendYouTubePlayerCommand(ytIframeRef.current, 'seekTo', [clamped, true]);
        }
      }
      broadcastSyncToLive({ currentTime: clamped, isPlaying, forceSeek: true });
      pushLiveMediaPatch({
        activeMediaSeekSec: clamped,
        activeMediaSeekNonce: Date.now(),
      });
    },
    [broadcastSyncToLive, duration, isPlaying, media.kind, pushLiveMediaPatch, ytDirectStreamUrl]
  );

  const handleVolumeChange = useCallback(
    (nextVol: number) => {
      cancelFade();
      const now = performance.now();
      lastLocalVolEditRef.current = now;
      const clamped = Math.min(1, Math.max(0, Number(nextVol.toFixed(2))));
      setVolume(clamped);
      if (clamped > 0.02) setSavedVolume(clamped);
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
      if (media.kind !== 'youtube' && localVideoRef.current) {
        localVideoRef.current.playbackRate = nextRate;
      } else if (media.kind === 'youtube') {
        if (ytDirectStreamUrl && ytStreamVideoRef.current) {
          ytStreamVideoRef.current.playbackRate = nextRate;
        } else {
          sendYouTubePlayerCommand(ytIframeRef.current, 'setPlaybackRate', [nextRate]);
        }
      }
      pushLiveMediaPatch({ activeMediaRate: nextRate });
    },
    [media.kind, pushLiveMediaPatch, ytDirectStreamUrl]
  );

  const handleToggleLoop = useCallback(() => {
    const next = !loop;
    setLoop(next);
    pushLiveMediaPatch({ activeMediaLoop: next });
  }, [loop, pushLiveMediaPatch]);

  const handleFadeOut = useCallback(
    (pauseAtEnd = true) => {
      if (fadeMode === 'out') return;
      cancelFade();
      setFadeMode('out');

      const startVol = volume;
      if (startVol <= 0.01) {
        lastLocalVolEditRef.current = performance.now();
        if (pauseAtEnd) {
          lastLocalPlayEditRef.current = performance.now();
          if (media.kind !== 'youtube') localVideoRef.current?.pause();
          else if (ytDirectStreamUrl && ytStreamVideoRef.current) ytStreamVideoRef.current.pause();
          else sendYouTubePlayerCommand(ytIframeRef.current, 'pauseVideo');
          setIsPlaying(false);
          broadcastSyncToLive({ currentTime: getAuthoritativeTime(), isPlaying: false });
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
        lastLocalVolEditRef.current = now;
        setVolume(nextVol);

        if (isCurrentOnLive && now - lastLiveSync > 110) {
          lastLiveSync = now;
          void updateLive({ mediaVolume: nextVol });
        }

        if (progress < 1) {
          fadeRafRef.current = requestAnimationFrame(step);
        } else {
          lastLocalVolEditRef.current = performance.now();
          setFadeMode('idle');
          if (pauseAtEnd) {
            lastLocalPlayEditRef.current = performance.now();
            if (media.kind !== 'youtube') localVideoRef.current?.pause();
            else if (ytDirectStreamUrl && ytStreamVideoRef.current) ytStreamVideoRef.current.pause();
            else sendYouTubePlayerCommand(ytIframeRef.current, 'pauseVideo');
            setIsPlaying(false);
            broadcastSyncToLive({ currentTime: getAuthoritativeTime(), isPlaying: false });
            pushLiveMediaPatch({ mediaVolume: 0, mediaIsPlaying: false });
          } else {
            pushLiveMediaPatch({ mediaVolume: 0 });
          }
        }
      };

      fadeRafRef.current = requestAnimationFrame(step);
      notify(`Fade Out halus (${fadeDurationSec} detik)...`);
    },
    [broadcastSyncToLive, cancelFade, fadeDurationSec, fadeMode, getAuthoritativeTime, isCurrentOnLive, media.kind, notify, pushLiveMediaPatch, updateLive, volume, ytDirectStreamUrl]
  );

  const handleFadeIn = useCallback(async () => {
    if (fadeMode === 'in') return;
    cancelFade();
    setFadeMode('in');

    const targetVol = savedVolume > 0.1 ? savedVolume : 0.9;
    const startVol = Math.min(volume, 0.05);
    lastLocalVolEditRef.current = performance.now();
    setVolume(startVol);

    if (!isPlaying) {
      lastLocalPlayEditRef.current = performance.now();
      if (media.kind !== 'youtube' && localVideoRef.current) {
        await localVideoRef.current.play().catch(() => {});
      } else if (media.kind === 'youtube') {
        if (ytDirectStreamUrl && ytStreamVideoRef.current) {
          await ytStreamVideoRef.current.play().catch(() => {});
        } else {
          sendYouTubePlayerCommand(ytIframeRef.current, 'playVideo');
        }
      }
      setIsPlaying(true);
      broadcastSyncToLive({ currentTime: getAuthoritativeTime(), isPlaying: true });
      pushLiveMediaPatch({ mediaIsPlaying: true, mediaVolume: startVol });
    }

    const durationMs = 3000;
    const startTs = performance.now();
    let lastLiveSync = 0;

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTs) / durationMs);
      const nextVol = Math.min(targetVol, Number((startVol + (targetVol - startVol) * progress).toFixed(2)));
      lastLocalVolEditRef.current = now;
      setVolume(nextVol);

      if (isCurrentOnLive && now - lastLiveSync > 110) {
        lastLiveSync = now;
        void updateLive({ mediaVolume: nextVol });
      }

      if (progress < 1) {
        fadeRafRef.current = requestAnimationFrame(step);
      } else {
        lastLocalVolEditRef.current = performance.now();
        setFadeMode('idle');
        pushLiveMediaPatch({ mediaVolume: targetVol });
      }
    };

    fadeRafRef.current = requestAnimationFrame(step);
    notify('Fade In suara (3 detik)...');
  }, [broadcastSyncToLive, cancelFade, fadeMode, getAuthoritativeTime, isCurrentOnLive, isPlaying, media.kind, notify, pushLiveMediaPatch, savedVolume, updateLive, volume, ytDirectStreamUrl]);

  // Auto-fade trigger near end
  useEffect(() => {
    const key = `${media.kind}:${media.url}`;
    if (!isPlaying || autoFadeEndSec <= 0 || duration <= autoFadeEndSec + 2) return;
    if (duration - currentTime <= autoFadeEndSec && autoFadedKeyRef.current !== key) {
      autoFadedKeyRef.current = key;
      handleFadeOut(true);
    }
  }, [autoFadeEndSec, currentTime, duration, handleFadeOut, isPlaying, media.kind, media.url]);

  const handleSendToLiveVideoSaja = useCallback(async () => {
    cancelFade();
    awaitingLiveSnapRef.current = false;
    lastLocalPlayEditRef.current = performance.now();
    const startVol = volume > 0.05 ? volume : 0.9;
    if (volume <= 0.05) setVolume(startVol);
    const exactNow = getAuthoritativeTime();
    const resumeSec = exactNow > 0.25 ? Number(exactNow.toFixed(2)) : 0;

    // Start Preview player immediately inside user gesture so Preview and Live stay in 100% lockstep
    setIsPlaying(true);
    if (media.kind !== 'youtube' && localVideoRef.current) {
      void localVideoRef.current.play().catch(() => {
        if (localVideoRef.current) {
          localVideoRef.current.muted = true;
          void localVideoRef.current.play().catch(() => {});
        }
      });
    } else if (media.kind === 'youtube') {
      if (ytDirectStreamUrl && ytStreamVideoRef.current) {
        void ytStreamVideoRef.current.play().catch(() => {});
      } else {
        sendYouTubePlayerCommand(ytIframeRef.current, 'playVideo');
      }
    }

    if (media.kind === 'youtube' && resolvedYoutubeId) {
      await updateLive({
        activeMediaUrl: media.url,
        activeMediaType: 'youtube',
        activeMediaTitle: media.title,
        youtubeVideoId: resolvedYoutubeId,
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
      notify(`YouTube tayang ke Live Output (Video Saja): ${media.title}`);
    } else {
      await updateLive({
        activeMediaUrl: media.url,
        activeMediaType: media.kind === 'audio' ? 'audio' : 'video',
        activeMediaTitle: media.title,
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
        isClearScreen: media.kind === 'video',
      });
      notify(`Video Offline tayang ke Live Output (Video Saja): ${media.title}`);
    }

    if (!projectorOpen) {
      const res = await openOutputWindow('projector', {
        monitorId: settings.display.projectorMonitorId || 'display-2',
        fullscreen: settings.display.fullscreenOnLaunch,
        outputPosition: settings.display.outputPosition,
      });
      setProjectorOpen(res.isOpen);
    }
    broadcastSyncToLive({ currentTime: resumeSec, isPlaying: true, forceSeek: true }, true);
  }, [
    broadcastSyncToLive,
    cancelFade,
    getAuthoritativeTime,
    loop,
    media.kind,
    media.title,
    media.url,
    notify,
    playbackRate,
    projectorOpen,
    resolvedYoutubeId,
    settings.display.fullscreenOnLaunch,
    settings.display.outputPosition,
    settings.display.projectorMonitorId,
    updateLive,
    volume,
    ytDirectStreamUrl,
  ]);

  const virtualCompanionSong = useMemo<Song | null>(() => {
    if (!media.companionSongId && !media.companionRawLyrics?.trim()) return null;
    if (media.companionSongId) {
      const dbMatch = songs.find((s) => s.id === media.companionSongId);
      if (dbMatch) return dbMatch;
    }
    const raw = media.companionRawLyrics?.trim() || '';
    if (!raw) return null;
    const slides = media.companionSlides?.length
      ? media.companionSlides
      : generateSlidesFromLyrics(
          raw,
          settings.typography.displayMode,
          settings.typography.longTextPolicy
        );
    return {
      id: media.companionSongId || `custom-video-lyric-${media.playlistItemId || 'preview'}`,
      title: media.companionSongTitle || media.title,
      artist: 'Lirik Video Playlist',
      author: 'Operator',
      year: null,
      category: 'Video Lirik',
      theme: '',
      notes: '',
      language: 'Indonesia',
      rawLyrics: raw,
      slides,
      createdAt: '',
      updatedAt: '',
    };
  }, [
    media.companionRawLyrics,
    media.companionSlides,
    media.companionSongId,
    media.companionSongTitle,
    media.playlistItemId,
    media.title,
    settings.typography.displayMode,
    settings.typography.longTextPolicy,
    songs,
  ]);

  const attachedSong = useMemo(() => {
    if (!attachedSongId) return null;
    const dbMatch = songs.find((s) => s.id === attachedSongId);
    if (dbMatch) return dbMatch;
    if (virtualCompanionSong && virtualCompanionSong.id === attachedSongId) {
      return virtualCompanionSong;
    }
    return null;
  }, [attachedSongId, songs, virtualCompanionSong]);

  const liveOutputMode: MediaLiveOutputMode | 'none' = useMemo(() => {
    if (isCurrentOnLive) {
      return liveState.isClearScreen ? 'video_only' : 'video_with_lyrics';
    }
    if (
      attachedSong &&
      !liveState.activeMediaType &&
      !liveState.isBlackScreen &&
      !liveState.isClearScreen &&
      liveState.item?.type === 'song' &&
      liveState.item.sourceId === attachedSong.id
    ) {
      return 'lyrics_only';
    }
    return 'none';
  }, [
    attachedSong,
    isCurrentOnLive,
    liveState.activeMediaType,
    liveState.isBlackScreen,
    liveState.isClearScreen,
    liveState.item?.sourceId,
    liveState.item?.type,
  ]);

  const buildSongLiveBundle = useCallback(
    (song: Song, themeOverrideId?: string): { item: PlaylistItem; typography: TypographyConfig } => {
      const baseItem = buildSongPlaylistItem(song, { idPrefix: 'media-lyric-' });
      let typography: TypographyConfig = baseItem.customTypography
        ? { ...settings.typography, ...baseItem.customTypography }
        : { ...settings.typography };

      const targetThemeId = themeOverrideId ?? selectedLyricThemeId;
      if (targetThemeId) {
        const theme = getThemeById(themes, targetThemeId);
        if (theme) {
          const bgType = theme.backgroundType || 'motion';
          const bgUrl = bgType === 'image' || bgType === 'video' ? theme.backgroundUrl : undefined;
          const motion = bgType === 'motion' ? theme.motionPreset || 'fire_rays' : undefined;
          const motionConfig = bgType === 'motion' ? theme.motionConfig : undefined;
          const customPalette = bgType === 'motion' ? theme.customMotionPalette : undefined;
          const bgColor = bgType === 'color' ? theme.backgroundColor || '#090D1F' : undefined;
          typography = {
            ...typography,
            ...theme.typography,
          };
          const themedItem: PlaylistItem = {
            ...baseItem,
            themeId: theme.id,
            backgroundType: bgType,
            backgroundUrl: bgUrl,
            motionPreset: motion,
            motionConfig,
            customMotionPalette: customPalette,
            backgroundColor: bgColor,
            customTypography: typography,
            slides: baseItem.slides.map((sl) => ({
              ...sl,
              backgroundType: bgType,
              backgroundUrl: bgUrl,
              motionPreset: motion,
              motionConfig,
              customMotionPalette: customPalette,
              backgroundColor: bgColor,
            })),
          };
          return { item: themedItem, typography };
        }
      }
      return { item: baseItem, typography };
    },
    [buildSongPlaylistItem, selectedLyricThemeId, settings.typography, themes]
  );

  const pushLyricsToLive = useCallback(
    async (
      targetMode: 'video_with_lyrics' | 'lyrics_only',
      slideIdx: number,
      openProjectorIfNeeded = true,
      songOverride?: Song,
      themeOverrideId?: string
    ) => {
      const songToUse = songOverride ?? attachedSong;
      if (!songToUse) {
        notify('Pilih atau pasang lagu dari database Songs di bawah media terlebih dahulu.');
        return;
      }

      const { item, typography } = buildSongLiveBundle(songToUse, themeOverrideId);
      const clampedIdx = Math.min(Math.max(0, item.slides.length - 1), Math.max(0, slideIdx));
      setAttachedSlideIndex(clampedIdx);

      if (targetMode === 'lyrics_only') {
        // Live Projector switches cleanly to Song Lyrics + Theme while Preview Video & Audio stay active!
        await updateLive({
          item,
          slideIndex: clampedIdx,
          progressiveStep: 0,
          typography,
          bibleTypography: settings.bibleTypography ? { ...settings.bibleTypography } : undefined,
          activeMediaUrl: null,
          activeMediaType: null,
          activeMediaTitle: null,
          youtubeVideoId: null,
          activeMediaSeekSec: 0,
          activeMediaSeekNonce: Date.now(),
          mediaIsPlaying: false,
          isClearScreen: false,
          isBlackScreen: false,
          isLogoScreen: false,
          isEmergencyScreen: false,
        });
        if (syncMediaKey) {
          setMediaAudioHost(syncMediaKey, 'console', true, selectedSinkRef.current);
          setAudioHostMode('console');
        }
        if (openProjectorIfNeeded && !projectorOpen) {
          const res = await openOutputWindow('projector', {
            monitorId: settings.display.projectorMonitorId || 'display-2',
            fullscreen: settings.display.fullscreenOnLaunch,
            outputPosition: settings.display.outputPosition,
          });
          setProjectorOpen(res.isOpen);
        }
        return;
      }

      // targetMode === 'video_with_lyrics'
      if (isCurrentOnLive) {
        await updateLive({
          item,
          slideIndex: clampedIdx,
          progressiveStep: 0,
          typography,
          isClearScreen: false,
          isBlackScreen: false,
          isLogoScreen: false,
          isEmergencyScreen: false,
        });
        return;
      }

      cancelFade();
      awaitingLiveSnapRef.current = false;
      lastLocalPlayEditRef.current = performance.now();
      const startVol = volume > 0.05 ? volume : 0.9;
      if (volume <= 0.05) setVolume(startVol);
      const exactNow = getAuthoritativeTime();
      const resumeSec = exactNow > 0.25 ? Number(exactNow.toFixed(2)) : 0;

      setIsPlaying(true);
      if (media.kind !== 'youtube' && localVideoRef.current) {
        void localVideoRef.current.play().catch(() => {});
      } else if (media.kind === 'youtube') {
        if (ytDirectStreamUrl && ytStreamVideoRef.current) {
          void ytStreamVideoRef.current.play().catch(() => {});
        } else {
          sendYouTubePlayerCommand(ytIframeRef.current, 'playVideo');
        }
      }

      await updateLive({
        item,
        slideIndex: clampedIdx,
        progressiveStep: 0,
        typography,
        activeMediaUrl: media.url,
        activeMediaType:
          media.kind === 'youtube' && resolvedYoutubeId
            ? 'youtube'
            : media.kind === 'audio'
            ? 'audio'
            : 'video',
        activeMediaTitle: media.title,
        youtubeVideoId: media.kind === 'youtube' && resolvedYoutubeId ? resolvedYoutubeId : null,
        activeMediaSeekSec: resumeSec,
        activeMediaSeekNonce: Date.now(),
        activeMediaRate: playbackRate,
        activeMediaLoop: loop,
        mediaIsPlaying: true,
        mediaVolume: startVol,
        isBlackScreen: false,
        isLogoScreen: false,
        isEmergencyScreen: false,
        isClearScreen: false,
      });

      if (openProjectorIfNeeded && !projectorOpen) {
        const res = await openOutputWindow('projector', {
          monitorId: settings.display.projectorMonitorId || 'display-2',
          fullscreen: settings.display.fullscreenOnLaunch,
          outputPosition: settings.display.outputPosition,
        });
        setProjectorOpen(res.isOpen);
      }
      broadcastSyncToLive({ currentTime: resumeSec, isPlaying: true, forceSeek: true }, true);
    },
    [
      attachedSong,
      broadcastSyncToLive,
      buildSongLiveBundle,
      cancelFade,
      getAuthoritativeTime,
      isCurrentOnLive,
      loop,
      media.kind,
      media.title,
      media.url,
      notify,
      playbackRate,
      projectorOpen,
      resolvedYoutubeId,
      settings.bibleTypography,
      settings.display.fullscreenOnLaunch,
      settings.display.outputPosition,
      settings.display.projectorMonitorId,
      syncMediaKey,
      updateLive,
      volume,
      ytDirectStreamUrl,
    ]
  );

  const getCaptureVideoElement = useCallback(
    () =>
      media.kind === 'video'
        ? localVideoRef.current
        : ytDirectStreamUrl
        ? ytStreamVideoRef.current
        : null,
    [media.kind, ytDirectStreamUrl]
  );

  const getDurationSnapshot = useCallback(() => durationRef.current, []);

  const handleCloseMedia = useCallback(async () => {
    cancelFade();
    awaitingLiveSnapRef.current = false;
    lastLocalPlayEditRef.current = performance.now();
    currentTimeRef.current = 0;
    ytClockAnchorRef.current = { time: 0, atMs: performance.now() };
    setIsPlaying(false);
    setCurrentTime(0);

    // Immediately halt local Preview video/audio/YouTube so nothing keeps running in background
    if (localVideoRef.current) {
      localVideoRef.current.pause();
      try {
        localVideoRef.current.currentTime = 0;
      } catch {
        // ignore
      }
    }
    if (ytStreamVideoRef.current) {
      ytStreamVideoRef.current.pause();
      try {
        ytStreamVideoRef.current.currentTime = 0;
      } catch {
        // ignore
      }
    }
    if (ytIframeRef.current) {
      sendYouTubePlayerCommand(ytIframeRef.current, 'pauseVideo');
      sendYouTubePlayerCommand(ytIframeRef.current, 'stopVideo');
    }

    clearPreviewMediaSnapshot(syncMediaKey);
    // Broadcast immediate stop to Live console monitor and external Projector window
    postMediaSyncMessage({ type: 'stop', mediaKey: syncMediaKey || undefined });

    if (onExitMediaPreview) {
      await onExitMediaPreview();
    } else {
      await updateLive({
        activeMediaUrl: null,
        activeMediaType: null,
        activeMediaTitle: null,
        youtubeVideoId: null,
        activeMediaSeekSec: 0,
        activeMediaSeekNonce: Date.now(),
        mediaIsPlaying: false,
        isClearScreen: false,
        isBlackScreen: false,
        isLogoScreen: false,
      });
      notify('Media ditutup — Live Output kembali ke tampilan slide.');
    }
  }, [cancelFade, notify, onExitMediaPreview, syncMediaKey, updateLive]);

  const ytEmbedUrl = useMemo(() => {
    if (!resolvedYoutubeId) return '';
    return buildYouTubeEmbedUrl(resolvedYoutubeId, {
      autoplay: false,
      muted: true,
      loop,
      controls: false,
      useStandardDomain: ytUseStandardDomain,
    });
  }, [resolvedYoutubeId, loop, ytUseStandardDomain]);

  const isResolvingPersistent =
    media.kind !== 'youtube' && isPersistentMediaRef(media.url) && !resolvedPersistentUrl && !recoveredBlobUrl;
  const effectiveOfflineUrl =
    recoveredBlobUrl ||
    (isPersistentMediaRef(media.url) ? resolvedPersistentUrl || '' : media.url);

  // Floating Mini Monitor mirror loop (zero extra decoder; active ONLY when operator pins Mini Monitor)
  useEffect(() => {
    if (!floatingPinOpen) return;
    let rafId = 0;
    let lastDraw = 0;
    const draw = (now: number) => {
      if (now - lastDraw >= 40) {
        lastDraw = now;
        const src = getCaptureVideoElement();
        const canvas = floatingCanvasRef.current;
        if (src && canvas && src.readyState >= 2 && src.videoWidth > 0) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            try {
              ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
            } catch {
              // ignore cross-frame draw errors
            }
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [floatingPinOpen, getCaptureVideoElement]);

  const handleToggleNativePip = useCallback(async () => {
    const src = getCaptureVideoElement();
    if (!src) return;
    try {
      if (document.pictureInPictureElement === src) {
        await document.exitPictureInPicture();
      } else if (typeof src.requestPictureInPicture === 'function') {
        await src.requestPictureInPicture();
      }
    } catch {
      notify('Gunakan Mini Monitor melayang di layar agar video selalu terlihat.');
    }
  }, [getCaptureVideoElement, notify]);

  // AREA 3 PRIMARY CONTROLS (Portaled directly into Preview Top Header Toolbar)
  const primaryHeaderButtons = (
    <div className="flex flex-wrap items-center justify-center gap-0.5 min-w-0">
      <Button
        type="button"
        size="sm"
        onClick={() => void handlePlayPause()}
        className="h-6 px-1.5 text-[10px] font-semibold whitespace-nowrap shrink-0"
      >
        {isPlaying ? <Pause className="h-2.5 w-2.5" /> : <Play className="h-2.5 w-2.5" />}
        {isPlaying ? 'Pause' : 'Play'}
      </Button>
      <Button
        type="button"
        size="icon"
        variant="outline"
        onClick={handleStop}
        title="Stop"
        aria-label="Stop"
        className="h-6 w-6 shrink-0"
      >
        <Square className="h-2.5 w-2.5" />
      </Button>
      <Button
        type="button"
        size="icon"
        variant={loop ? 'default' : 'outline'}
        onClick={handleToggleLoop}
        title="Ulangi (Loop)"
        aria-label="Loop"
        className="h-6 w-6 shrink-0"
      >
        <Repeat className="h-2.5 w-2.5" />
      </Button>
      <Button
        type="button"
        size="sm"
        variant={liveOutputMode === 'video_only' ? 'live' : 'outline'}
        onClick={() => void handleSendToLiveVideoSaja()}
        className="h-6 px-1.5 text-[10px] whitespace-nowrap shrink-0"
        title="Tayangkan video ke Proyektor tanpa teks lirik"
      >
        <Tv2 className="h-2.5 w-2.5" /> {liveOutputMode === 'video_only' ? 'Live Aktif' : 'Live Video'}
      </Button>
      {(media.kind === 'video' || media.kind === 'youtube') && (
        <Button
          type="button"
          size="sm"
          variant={liveOutputMode === 'video_with_lyrics' ? 'live' : 'outline'}
          onClick={() => void pushLyricsToLive('video_with_lyrics', attachedSlideIndex, true)}
          className="h-6 px-1.5 text-[10px] whitespace-nowrap border-violet-400/35 shrink-0"
          title="Tayangkan Video beserta Lirik Lagu di atasnya"
        >
          <Layers className="h-2.5 w-2.5" /> Video+Lirik
        </Button>
      )}
      <Button
        type="button"
        size="sm"
        variant={liveOutputMode === 'lyrics_only' ? 'live' : 'outline'}
        onClick={() => void pushLyricsToLive('lyrics_only', attachedSlideIndex, true)}
        className="h-6 px-1.5 text-[10px] whitespace-nowrap border-emerald-400/45 bg-emerald-500/10 text-emerald-100 hover:bg-emerald-500/20 shrink-0"
        title="Tayangkan Lirik Lagu di Proyektor sementara Video & Audio Preview tetap berjalan"
      >
        <Type className="h-2.5 w-2.5" /> Live Lirik
      </Button>
      <Button
        type="button"
        size="icon"
        variant="outline"
        onClick={() => void handleCloseMedia()}
        className="h-6 w-6 border-rose-400/45 bg-rose-500/15 text-rose-100 hover:bg-rose-500/30 hover:text-white shrink-0"
        title="Tutup media di Preview & Live"
        aria-label="Tutup"
      >
        <X className="h-3 w-3" />
      </Button>
    </div>
  );

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden divide-y divide-violet-400/15">
      {/* AREA 3: ALL BUTTONS MOVED ABOVE VIDEO (Header Portal + Compact Audio/Volume/Fade Strip) */}
      {headerSlotEl ? (
        createPortal(primaryHeaderButtons, headerSlotEl)
      ) : (
        <div className="px-2 py-1 bg-[#120C2B] shrink-0">{primaryHeaderButtons}</div>
      )}

      {/* AREA 3B: ULTRA-SLIM AUDIO / VOLUME / FADE BAR ABOVE BOX 1 VIDEO */}
      <div className="px-2 py-1 bg-[#110B28]/95 shrink-0 flex flex-wrap items-center justify-between gap-1">
        <div className="flex flex-wrap items-center gap-1 min-w-0">
          {isCurrentOnLive && projectorOpen && (
            <button
              type="button"
              onClick={() => {
                const nextHost: MediaAudioHost = audioHostMode === 'console' ? 'projector' : 'console';
                setAudioHostMode(nextHost);
                if (syncMediaKey) {
                  setMediaAudioHost(syncMediaKey, nextHost, true, selectedAudioSinkId);
                }
                notify(
                  nextHost === 'console'
                    ? 'Audio tunggal aktif di Laptop/Bluetooth (Proyektor dibisukan agar bebas gema).'
                    : 'Audio tunggal dialihkan ke jendela Proyektor (HDMI).'
                );
              }}
              className={`h-5.5 px-1.5 rounded-md border text-[9.5px] font-medium inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                audioHostMode === 'console'
                  ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-100'
                  : 'border-violet-400/35 bg-violet-500/15 text-violet-100 hover:bg-violet-500/25'
              }`}
              title="Pilih 1 sumber audio utama (Laptop/Bluetooth atau Proyektor)"
            >
              {audioHostMode === 'console' ? (
                <Bluetooth className="h-2.5 w-2.5 text-emerald-300" />
              ) : (
                <Headphones className="h-2.5 w-2.5" />
              )}
              {audioHostMode === 'console' ? 'Laptop/BT' : 'Proyektor'}
            </button>
          )}
          {media.kind !== 'youtube' && isSetSinkIdSupported() && audioDevices.length > 1 && (
            <select
              value={selectedAudioSinkId}
              onChange={(e) => void handleSelectAudioSink(e.target.value)}
              className="h-5.5 max-w-[95px] rounded-md border border-sky-400/30 bg-[#141033] px-1 text-[9.5px] text-sky-100 truncate"
              title="Pilih perangkat output audio (Speaker / Bluetooth / HDMI)"
              aria-label="Pilih Output Audio / Bluetooth"
            >
              {audioDevices.map((dev) => (
                <option key={dev.deviceId} value={dev.deviceId}>
                  {dev.isBluetooth ? `BT: ${dev.label}` : dev.label}
                </option>
              ))}
            </select>
          )}
          {media.kind !== 'youtube' && (
            <button
              type="button"
              disabled={recoveringAudio}
              onClick={() => void refreshAudioDevicesAndRecover({ forceResetSink: true, showToast: true })}
              className="h-5.5 px-1.5 rounded-md border border-sky-400/30 bg-sky-500/10 text-sky-100 hover:bg-sky-500/20 text-[9.5px] font-medium inline-flex items-center gap-1 whitespace-nowrap transition-colors disabled:opacity-50"
              title="Segarkan jalur suara Bluetooth"
              aria-label="Segarkan Audio Bluetooth"
            >
              <RefreshCw className={`h-2.5 w-2.5 ${recoveringAudio ? 'animate-spin' : ''}`} />
              <span>BT</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void updateLive({ isClearScreen: !liveState.isClearScreen })}
            className={`h-5.5 px-1.5 rounded-md border text-[9.5px] font-medium inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
              liveState.isClearScreen
                ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                : 'border-violet-400/20 text-violet-200 hover:bg-violet-500/15'
            }`}
            title="Tutup teks di atas video"
          >
            <EyeOff className="h-2.5 w-2.5" /> Teks
          </button>
          <select
            value={playbackRate}
            onChange={(e) => handleSpeedChange(Number(e.target.value))}
            className="h-5.5 rounded-md border border-violet-400/20 bg-[#1B1340] px-1 text-[9.5px] font-mono tabular-nums text-violet-100"
            aria-label="Kecepatan Putar"
          >
            <option value={0.5}>0.5x</option>
            <option value={0.75}>0.75x</option>
            <option value={1}>1x</option>
            <option value={1.25}>1.25x</option>
            <option value={1.5}>1.5x</option>
          </select>
          {media.kind === 'youtube' && !ytDirectStreamUrl && (
            <button
              type="button"
              disabled={ytResolvingStream}
              onClick={() => void triggerYtStreamFallback()}
              className="h-5.5 px-1.5 rounded-md border border-violet-400/20 text-[9.5px] text-violet-200 hover:border-violet-400 transition-colors"
              title="Putar lewat Direct Stream MP4"
            >
              {ytResolvingStream ? '...' : 'Stream'}
            </button>
          )}
        </div>

        {/* Compact Volume + Smart Fade Strip */}
        <div className="flex flex-wrap items-center gap-1">
          <div className="flex items-center gap-1 w-[86px]">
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
              className="h-5.5 w-5.5 rounded-md border border-violet-400/20 bg-[#1B1340] inline-flex items-center justify-center text-violet-200 shrink-0 hover:bg-violet-500/20"
              aria-label="Mute / Unmute"
            >
              {volume <= 0.02 ? <VolumeX className="h-2.5 w-2.5 text-rose-400" /> : <Volume2 className="h-2.5 w-2.5" />}
            </button>
            <div className="flex-1 min-w-0">
              <Slider
                value={[Math.round(volume * 100)]}
                max={100}
                step={2}
                onValueChange={(v) => handleVolumeChange((v[0] ?? 90) / 100)}
              />
            </div>
            <span className="text-[9px] font-mono tabular-nums text-violet-200 w-6 text-right shrink-0">
              {Math.round(volume * 100)}%
            </span>
          </div>

          <button
            type="button"
            onClick={() => handleFadeOut(true)}
            disabled={fadeMode === 'out'}
            className="h-5.5 px-1.5 rounded-md gw-pill-active disabled:opacity-45 text-white inline-flex items-center gap-1 font-semibold text-[9.5px] whitespace-nowrap"
          >
            <Layers className="h-2.5 w-2.5" />
            {fadeMode === 'out' ? 'Fading' : 'Fade Out'}
            <span className="font-mono text-[9px] opacity-90 tabular-nums">{fadeDurationSec}s</span>
          </button>
          <button
            type="button"
            onClick={() => void handleFadeIn()}
            disabled={fadeMode === 'in'}
            className="h-5.5 px-1.5 rounded-md border border-violet-400/35 bg-violet-500/15 hover:bg-violet-500/25 disabled:opacity-45 text-violet-100 inline-flex items-center gap-1 font-semibold text-[9.5px] whitespace-nowrap"
          >
            {fadeMode === 'in' ? '...' : 'Fade In'}
          </button>
          <select
            value={fadeDurationSec}
            onChange={(e) => setFadeDurationSec(Number(e.target.value))}
            className="h-5.5 rounded-md border border-violet-400/25 bg-[#1B1340] px-1 text-[9px] font-mono tabular-nums text-white shrink-0"
            aria-label="Fade Out Time"
            title="Durasi Fade Out"
          >
            <option value={2}>2s</option>
            <option value={3}>3s</option>
            <option value={5}>5s</option>
            <option value={8}>8s</option>
            <option value={10}>10s</option>
          </select>
          <select
            value={autoFadeEndSec}
            onChange={(e) => setAutoFadeEndSec(Number(e.target.value))}
            className="h-5.5 rounded-md border border-violet-400/25 bg-[#1B1340] px-1 text-[9px] font-mono tabular-nums text-white shrink-0"
            aria-label="Auto-Fade End"
            title="Auto-Fade menjelang akhir"
          >
            <option value={0}>Off</option>
            <option value={5}>-5s</option>
            <option value={10}>-10s</option>
            <option value={15}>-15s</option>
          </select>
        </div>
      </div>

      {/* BOX 1: FIXED NON-SCROLLING 16:9 VIDEO MONITOR + SCRUB + PIN/SIZE SOLUTIONS */}
      <div
        data-fixed-media-stage="true"
        className="shrink-0 sticky top-0 z-10 px-2.5 py-1.5 bg-[#0B071C] flex items-center gap-2.5"
      >
        <div
          className={`relative shrink-0 aspect-video rounded-lg overflow-hidden border border-violet-400/30 bg-black flex items-center justify-center shadow-[0_6px_20px_rgba(0,0,0,0.45)] transition-[width] duration-150 ${
            videoExpanded ? 'w-[224px]' : 'w-[172px]'
          }`}
        >
          {media.kind === 'youtube' && resolvedYoutubeId ? (
            ytDirectStreamUrl ? (
              <video
                ref={ytStreamVideoRef}
                key={ytDirectStreamUrl}
                src={ytDirectStreamUrl}
                onClick={() => void handlePlayPause()}
                autoPlay={false}
                loop={loop}
                playsInline
                preload="metadata"
                onLoadedMetadata={(e) => {
                  const el = e.currentTarget;
                  const dur = el.duration || 0;
                  durationRef.current = dur;
                  setDuration(dur);
                  el.volume = Math.min(1, Math.max(0, volume));
                  el.muted = muteOperatorPreview || volume <= 0.005;
                  el.playbackRate = playbackRate;
                  if (syncMediaKey) {
                    registerLiveVideoMirrorSource(syncMediaKey, el);
                  }
                  void applyAudioSinkSafe(el, selectedSinkRef.current);
                  if (currentTimeRef.current > 0.25) {
                    try {
                      el.currentTime = currentTimeRef.current;
                    } catch {
                      // ignore pre-seek
                    }
                  }
                  if (isPlayingRef.current) {
                    void el.play().catch(() => {
                      el.muted = true;
                      void el.play().catch(() => {});
                    });
                  } else {
                    el.pause();
                  }
                }}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onTimeUpdate={(e) => {
                  const t = e.currentTarget.currentTime;
                  currentTimeRef.current = t;
                  if (syncMediaKey) {
                    setPreviewMediaSnapshot(syncMediaKey, {
                      currentTime: t,
                      duration: durationRef.current,
                      isPlaying: isPlayingRef.current,
                      playbackRate,
                      loop,
                      volume: volumeRef.current,
                      updatedAt: Date.now(),
                    });
                  }
                  const now = performance.now();
                  if (now - lastUiTimePushRef.current >= 350) {
                    lastUiTimePushRef.current = now;
                    setCurrentTime(t);
                  }
                }}
                onEnded={() => {
                  if (!loop) {
                    setIsPlaying(false);
                    pushLiveMediaPatch({ mediaIsPlaying: false, isBlackScreen: true });
                  }
                }}
                className="w-full h-full object-contain bg-black cursor-pointer"
              />
            ) : (
              <>
                <iframe
                  ref={ytIframeRef}
                  key={`${resolvedYoutubeId}-${ytUseStandardDomain ? 'std' : 'nc'}`}
                  src={ytEmbedUrl}
                  onLoad={() => {
                    const frame = ytIframeRef.current;
                    if (frame?.contentWindow) {
                      try {
                        frame.contentWindow.postMessage(
                          JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }),
                          '*'
                        );
                      } catch {
                        // Ignore origin handshake timing
                      }
                    }
                    applyYtPlayerControls();
                  }}
                  title={media.title}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  referrerPolicy="strict-origin-when-cross-origin"
                  className="w-full h-full border-0 pointer-events-none"
                />
                <button
                  type="button"
                  onClick={() => void handlePlayPause()}
                  aria-label={isPlaying ? 'Pause Video' : 'Play Video'}
                  className="absolute inset-0 w-full h-full flex items-center justify-center bg-transparent hover:bg-black/20 transition-colors"
                >
                  {!isPlaying && (
                    <span className="h-9 w-9 rounded-full gw-pill-active text-white flex items-center justify-center shadow-lg">
                      <Play className="h-4 w-4 ml-0.5" />
                    </span>
                  )}
                </button>
                {ytErrorNote && (
                  <div className="absolute inset-x-1 bottom-1 rounded bg-black/90 border border-amber-400/40 px-1.5 py-0.5 text-[9.5px] text-amber-200 flex items-center justify-between gap-1">
                    <span className="truncate">{ytErrorNote}</span>
                    <button
                      type="button"
                      disabled={ytResolvingStream}
                      onClick={() => void triggerYtStreamFallback()}
                      className="px-1.5 py-0.5 rounded bg-violet-600 text-white text-[9px] shrink-0"
                    >
                      Stream
                    </button>
                  </div>
                )}
              </>
            )
          ) : (
            <>
              {isResolvingPersistent ? (
                <div className="text-center px-2 py-2 text-[10px] text-violet-200/80">
                  Memuat media...
                </div>
              ) : effectiveOfflineUrl ? (
                <>
                  <video
                    ref={localVideoRef}
                    key={effectiveOfflineUrl}
                    src={effectiveOfflineUrl}
                    autoPlay={false}
                    loop={loop}
                    playsInline
                    preload="metadata"
                    onLoadedMetadata={(e) => {
                      const el = e.currentTarget;
                      const dur = el.duration || 0;
                      durationRef.current = dur;
                      setDuration(dur);
                      setCodecError(null);
                      el.volume = Math.min(1, Math.max(0, volume));
                      el.muted = muteOperatorPreview || volume <= 0.005;
                      el.playbackRate = playbackRate;
                      btErrorRetryCountRef.current = 0;
                      if (syncMediaKey && media.kind === 'video') {
                        registerLiveVideoMirrorSource(syncMediaKey, el);
                      }
                      void applyAudioSinkSafe(el, selectedSinkRef.current);
                      if (currentTimeRef.current > 0.25) {
                        try {
                          el.currentTime = currentTimeRef.current;
                        } catch {
                          // ignore pre-seek
                        }
                      }
                      if (isPlayingRef.current) {
                        void el.play().catch(() => {
                          el.muted = true;
                          void el.play().catch(() => {});
                        });
                      } else {
                        el.pause();
                      }
                    }}
                    onPlay={() => {
                      if (syncMediaKey && media.kind === 'video' && localVideoRef.current) {
                        registerLiveVideoMirrorSource(syncMediaKey, localVideoRef.current);
                      }
                      if (!isPlayingRef.current && performance.now() - lastLocalPlayEditRef.current > 350) {
                        setIsPlaying(true);
                      }
                    }}
                    onPause={() => {
                      if (isPlayingRef.current && performance.now() - lastLocalPlayEditRef.current > 350) {
                        setIsPlaying(false);
                      }
                    }}
                    onTimeUpdate={(e) => {
                      const t = e.currentTarget.currentTime;
                      currentTimeRef.current = t;
                      if (syncMediaKey) {
                        setPreviewMediaSnapshot(syncMediaKey, {
                          currentTime: t,
                          duration: durationRef.current,
                          isPlaying: isPlayingRef.current,
                          playbackRate,
                          loop,
                          volume: volumeRef.current,
                          updatedAt: Date.now(),
                        });
                      }
                      const now = performance.now();
                      if (now - lastUiTimePushRef.current >= 350) {
                        lastUiTimePushRef.current = now;
                        setCurrentTime(t);
                      }
                    }}
                    onEnded={() => {
                      if (!loop) {
                        setIsPlaying(false);
                        setCurrentTime(durationRef.current);
                        broadcastSyncToLive({ currentTime: durationRef.current, isPlaying: false });
                        pushLiveMediaPatch({ mediaIsPlaying: false, isBlackScreen: true });
                      }
                    }}
                    onError={(e) => {
                      const el = e.currentTarget;
                      if (
                        el.error &&
                        (el.error.code === 3 || el.error.code === 4) &&
                        currentTimeRef.current > 0.4 &&
                        btErrorRetryCountRef.current < 2
                      ) {
                        btErrorRetryCountRef.current += 1;
                        void recoverMediaElementAudio(el, {
                          shouldPlay: isPlayingRef.current,
                          volume: volumeRef.current,
                          muted: muteOperatorPreviewRef.current,
                          preferredSinkId: 'default',
                          forceResetSink: true,
                        }).then((res) => {
                          if (res === 'ok' || res === 'recovered_reload') {
                            setCodecError(null);
                            notify('Audio/media dipulihkan otomatis setelah perubahan perangkat Bluetooth.');
                          }
                        });
                        return;
                      }
                      if (media.url.startsWith('blob:') && !recoveredBlobUrl) {
                        void (async () => {
                          const direct = await requestLocalMediaBlobUrl(media.url);
                          if (direct) {
                            setRecoveredBlobUrl(direct);
                            setCodecError(null);
                            return;
                          }
                          const matched = findMatchingPersistentMedia(
                            { title: media.title, url: media.url },
                            folderMediaEntries
                          );
                          if (matched?.url) {
                            const resolved = await resolvePersistentMediaUrl(matched.url);
                            if (resolved) {
                              setRecoveredBlobUrl(resolved);
                              setCodecError(null);
                              return;
                            }
                          }
                          setCodecError(
                            'Media lokal sesi lama belum tersimpan permanen. Impor ulang sekali lagi.'
                          );
                        })();
                      } else if (isPersistentMediaRef(media.url)) {
                        setCodecError(
                          'File media lokal tidak ditemukan. Impor ulang atau pilih folder kembali.'
                        );
                      } else {
                        setCodecError('Format codec file tidak didukung pemutar. Gunakan MP4/WEBM.');
                      }
                    }}
                    className={`w-full h-full object-contain bg-black ${media.kind === 'audio' ? 'hidden' : ''}`}
                  />
                  {media.kind === 'video' && (
                    <button
                      type="button"
                      onClick={() => void handlePlayPause()}
                      aria-label={isPlaying ? 'Pause Video' : 'Play Video'}
                      className="absolute inset-0 w-full h-full flex items-center justify-center bg-transparent hover:bg-black/20 transition-colors"
                    >
                      {!isPlaying && (
                        <span className="h-9 w-9 rounded-full gw-pill-active text-white flex items-center justify-center shadow-lg">
                          <Play className="h-4 w-4 ml-0.5" />
                        </span>
                      )}
                    </button>
                  )}
                </>
              ) : null}
              {media.kind === 'audio' && (
                <div className="text-center px-2 py-2 space-y-1">
                  <FileAudio className="h-5 w-5 text-violet-400 mx-auto" />
                  <p className="text-[10px] font-semibold text-white truncate max-w-[140px]">{media.title}</p>
                </div>
              )}
              {codecError && (
                <div className="absolute inset-x-1 bottom-1 rounded bg-black/90 border border-amber-400/40 px-1.5 py-0.5 text-[9.5px] text-amber-200 leading-tight">
                  {codecError}
                </div>
              )}
            </>
          )}
        </div>

        {/* Right of Fixed Video: Title + Extra Monitor Solutions (Pin & Resize) + Scrub Bar */}
        <div className="flex-1 min-w-0 flex flex-col justify-between gap-2 py-0.5">
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <div className="flex items-center gap-1 min-w-0">
              {media.kind === 'youtube' && <Youtube className="h-3.5 w-3.5 text-rose-400 shrink-0" />}
              <span className="text-[11.5px] font-semibold text-white truncate" title={media.title}>
                {media.title}
              </span>
            </div>
            {media.kind !== 'audio' && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setFloatingPinOpen((v) => !v)}
                  className={`h-6 px-1.5 rounded-md border text-[10px] font-medium inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                    floatingPinOpen
                      ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                      : 'border-violet-400/25 bg-[#150E32] text-violet-200 hover:text-white'
                  }`}
                  title="Sematkan Mini Monitor melayang agar video tetap terlihat meski Anda menggulir halaman"
                >
                  <PictureInPicture2 className="h-3 w-3" />
                  <span>Pin Layar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVideoExpanded((v) => !v)}
                  className="h-6 w-6 rounded-md border border-violet-400/25 bg-[#150E32] text-violet-200 hover:text-white inline-flex items-center justify-center shrink-0"
                  title={videoExpanded ? 'Perkecil tampilan video agar lirik lebih luas' : 'Perbesar tampilan video Preview'}
                  aria-label="Ubah Ukuran Video"
                >
                  {videoExpanded ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
                </button>
              </div>
            )}
          </div>

          {/* Scrub Bar */}
          <div className="flex items-center gap-1.5">
            <span className="text-[10.5px] font-mono tabular-nums text-violet-200/80 w-9 shrink-0">
              {formatDuration(currentTime)}
            </span>
            <button
              type="button"
              onClick={() => handleSeekTo(currentTime - 5)}
              className="h-5.5 px-1.5 rounded border border-violet-400/20 bg-[#1B1340] text-[9.5px] font-mono text-violet-100 hover:border-violet-400 shrink-0"
            >
              -5s
            </button>
            <div className="flex-1 min-w-0">
              <Slider
                value={[Math.min(currentTime, Math.max(1, duration || 100))]}
                max={Math.max(1, duration || 100)}
                step={0.5}
                onValueChange={(v) => handleSeekTo(v[0] ?? 0)}
              />
            </div>
            <button
              type="button"
              onClick={() => handleSeekTo(currentTime + 5)}
              className="h-5.5 px-1.5 rounded border border-violet-400/20 bg-[#1B1340] text-[9.5px] font-mono text-violet-100 hover:border-violet-400 shrink-0"
            >
              +5s
            </button>
            <span className="text-[10.5px] font-mono tabular-nums text-violet-200/80 w-9 text-right shrink-0">
              {duration > 0 ? formatDuration(duration) : '--:--'}
            </span>
          </div>

          {/* Clean unboxed operator guidance (zero pill clutter) */}
          <div className="flex items-center gap-1.5 text-[10px] text-violet-200/70 truncate">
            <span className="text-emerald-300 font-medium">Video Tetap Terkunci</span>
            <span aria-hidden="true">·</span>
            <span>
              {liveOutputMode === 'lyrics_only'
                ? 'Proyektor: Lirik Lagu'
                : liveOutputMode === 'video_with_lyrics'
                ? 'Proyektor: Video + Lirik'
                : liveOutputMode === 'video_only'
                ? 'Proyektor: Video Saja'
                : 'Preview Lokal'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate">Panah ← → ganti bait di kotak bawah</span>
          </div>
        </div>
      </div>

      {/* BOX 2: DEDICATED SCROLLABLE LYRICS WORKSPACE (ALL LYRICS & CUES HERE, VIDEO NEVER SCROLLS) */}
      <div
        ref={lyricsScrollContainerRef}
        data-lyrics-companion-box="true"
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-[#0F0924]/95"
      >
        <MediaLyricsCompanionDeck
          mediaTitle={media.title}
          mediaKind={media.kind}
          syncMediaKey={syncMediaKey}
          songs={songs}
          isPlaying={isPlaying}
          currentTime={currentTime}
          getAuthoritativeTime={getAuthoritativeTime}
          getDuration={getDurationSnapshot}
          getCaptureVideoElement={getCaptureVideoElement}
          liveOutputMode={liveOutputMode}
          attachedSong={attachedSong}
          attachedSlideIndex={attachedSlideIndex}
          selectedLyricThemeId={selectedLyricThemeId}
          scrollContainerRef={lyricsScrollContainerRef}
          onAttachedSongChange={setAttachedSongId}
          onAttachedSlideIndexChange={setAttachedSlideIndex}
          onSelectedLyricThemeChange={setSelectedLyricThemeId}
          onPushLyricsToLive={pushLyricsToLive}
          onBuildSongLiveBundle={buildSongLiveBundle}
          initialCompanionSongId={media.companionSongId ?? null}
          initialCompanionThemeId={media.companionThemeId || ''}
          virtualCompanionSong={virtualCompanionSong}
          onCompanionBindingChange={
            media.playlistItemId && onSyncPlaylistCompanion
              ? (patch) => onSyncPlaylistCompanion(media.playlistItemId!, patch)
              : undefined
          }
        />
      </div>

      {/* EXTRA SOLUTION: FLOATING CORNER MINI MONITOR (Zero-decode mirror stays visible when scrolling) */}
      {floatingPinOpen &&
        media.kind !== 'audio' &&
        createPortal(
          <div className="fixed bottom-16 right-4 z-50 w-60 rounded-xl border border-violet-400/55 bg-[#0B071C]/95 shadow-[0_14px_40px_rgba(0,0,0,0.75)] overflow-hidden">
            <div className="px-2 py-1 bg-[#140E2E] border-b border-violet-400/20 flex items-center justify-between gap-1.5">
              <span className="text-[10px] font-semibold text-white truncate">
                Monitor: {media.title}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                {getCaptureVideoElement() && typeof document.exitPictureInPicture === 'function' && (
                  <button
                    type="button"
                    onClick={() => void handleToggleNativePip()}
                    className="px-1.5 py-0.5 rounded bg-violet-600/60 hover:bg-violet-500 text-[9px] text-white"
                    title="Buka jendela Picture-in-Picture OS"
                  >
                    PiP
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFloatingPinOpen(false)}
                  className="h-4.5 w-4.5 rounded inline-flex items-center justify-center text-violet-200 hover:bg-rose-500/30 hover:text-white"
                  title="Tutup Mini Monitor"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </div>
            <div className="relative aspect-video bg-black">
              <canvas
                ref={floatingCanvasRef}
                width={320}
                height={180}
                className="w-full h-full object-contain"
              />
              <div className="px-2 py-1 bg-black/75 flex items-center justify-between text-[9.5px] font-mono tabular-nums text-violet-100">
                <span>{formatDuration(currentTime)} / {duration > 0 ? formatDuration(duration) : '--:--'}</span>
                <button
                  type="button"
                  onClick={() => void handlePlayPause()}
                  className="px-1.5 py-0.5 rounded bg-violet-600 text-white text-[9px]"
                >
                  {isPlaying ? 'Pause' : 'Play'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

