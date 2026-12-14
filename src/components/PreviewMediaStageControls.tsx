import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  EyeOff,
  FileAudio,
  Headphones,
  Layers,
  Pause,
  Play,
  Repeat,
  Square,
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
  setPreviewMediaSnapshot,
  subscribeMediaSyncMessages,
} from '@/src/utils/mediaSyncChannel';
import {
  buildYouTubeEmbedUrl,
  extractYouTubeVideoId,
  sendYouTubePlayerCommand,
} from '@/src/utils/youtube';
import { Button } from '@/src/components/ui/button';
import { Slider } from '@/src/components/ui/controls';

export interface PreviewMediaDescriptor {
  kind: 'video' | 'audio' | 'youtube';
  title: string;
  url: string;
  youtubeVideoId?: string | null;
}

interface PreviewMediaStageControlsProps {
  media: PreviewMediaDescriptor;
  autoPlayOnLoad?: boolean;
  onExitMediaPreview?: () => void | Promise<void>;
}

export function PreviewMediaStageControls({
  media,
  autoPlayOnLoad = false,
  onExitMediaPreview,
}: PreviewMediaStageControlsProps) {
  const { settings, liveState, updateLive, folderMediaEntries, notify } = useWorshipStore();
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
    isCurrentOnLive ? (liveState.mediaVolume ?? 0.9) : 0.9
  );
  const [savedVolume, setSavedVolume] = useState(0.9);
  const [playbackRate, setPlaybackRate] = useState<number>(liveState.activeMediaRate || 1);
  const [loop, setLoop] = useState<boolean>(Boolean(liveState.activeMediaLoop));
  const [monitorOperatorAudio, setMonitorOperatorAudio] = useState(false);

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

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const ytStreamVideoRef = useRef<HTMLVideoElement | null>(null);
  const ytIframeRef = useRef<HTMLIFrameElement | null>(null);
  const ytReadyRef = useRef(false);
  const pendingYtSeekRef = useRef<number | null>(null);
  const fadeRafRef = useRef<number | null>(null);
  const autoFadedKeyRef = useRef<string | null>(null);
  const lastLiveVolPushRef = useRef(0);
  const lastLocalVolEditRef = useRef(0);
  const lastLocalPlayEditRef = useRef(0);
  const currentTimeRef = useRef(0);
  const durationRef = useRef(0);
  const isPlayingRef = useRef(isPlaying);
  const awaitingLiveSnapRef = useRef(false);
  const ytClockAnchorRef = useRef<{ time: number; atMs: number }>({ time: 0, atMs: 0 });

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  const syncMediaKey = useMemo(
    () =>
      media.kind === 'youtube' && resolvedYoutubeId
        ? buildMediaSyncKey('youtube', resolvedYoutubeId)
        : media.kind === 'video' || media.kind === 'audio'
        ? buildMediaSyncKey(media.kind, media.url)
        : '',
    [media.kind, media.url, resolvedYoutubeId]
  );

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
      });
    },
    [getAuthoritativeTime, isCurrentOnLive, isPlaying, loop, playbackRate, syncMediaKey]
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
  }, [media.url, media.kind, resolvedYoutubeId, autoPlayOnLoad]);

  // Keep in-memory Preview snapshot fresh so pressing Go Live (F5) mirrors exact timecode, speed, loop & volume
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
  }, [syncMediaKey, currentTime, duration, isPlaying, playbackRate, loop, volume]);

  // Ensure Preview media ALWAYS stops cleanly when PreviewMediaStageControls unmounts (zero phantom background audio/video!)
  useEffect(() => {
    return () => {
      if (fadeRafRef.current) {
        cancelAnimationFrame(fadeRafRef.current);
        fadeRafRef.current = null;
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
      if (msg.mediaKey !== syncMediaKey) return;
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
        });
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
  }, [getAuthoritativeTime, isCurrentOnLive, isPlaying, loop, media.kind, playbackRate, syncMediaKey, ytDirectStreamUrl]);

  // Continuous 250ms master sync heartbeat from Preview -> Live Output (tight frame & timecode lock)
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
      });
    };
    sendHeartbeat();
    const timer = window.setInterval(sendHeartbeat, 250);
    return () => window.clearInterval(timer);
  }, [getAuthoritativeTime, isCurrentOnLive, isPlaying, loop, playbackRate, syncMediaKey]);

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

  const muteOperatorPreview = isCurrentOnLive && projectorOpen && !monitorOperatorAudio;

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

  // Apply play/pause, volume, speed, loop strictly to offline <video> so Preview NEVER lags behind Live!
  useEffect(() => {
    const el = localVideoRef.current;
    if (!el || media.kind === 'youtube') return;
    el.volume = Math.min(1, Math.max(0, volume));
    el.muted = muteOperatorPreview || volume <= 0.005;
    el.playbackRate = playbackRate;
    el.loop = loop;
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
  }, [media.kind, isPlaying, volume, muteOperatorPreview, playbackRate, loop, resolvedPersistentUrl, recoveredBlobUrl]);

  // Apply play/pause, volume, speed, loop strictly to YouTube direct stream <video> fallback
  useEffect(() => {
    const el = ytStreamVideoRef.current;
    if (!el || media.kind !== 'youtube' || !ytDirectStreamUrl) return;
    el.volume = Math.min(1, Math.max(0, volume));
    el.muted = muteOperatorPreview || volume <= 0.005;
    el.playbackRate = playbackRate;
    el.loop = loop;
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
  }, [media.kind, ytDirectStreamUrl, isPlaying, volume, muteOperatorPreview, playbackRate, loop]);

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
    });
  }, [broadcastSyncToLive, cancelFade, getAuthoritativeTime, isPlaying, media.kind, pushLiveMediaPatch, ytDirectStreamUrl]);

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
          broadcastSyncToLive({ currentTime, isPlaying: false });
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
            broadcastSyncToLive({ currentTime, isPlaying: false });
            pushLiveMediaPatch({ mediaVolume: 0, mediaIsPlaying: false });
          } else {
            pushLiveMediaPatch({ mediaVolume: 0 });
          }
        }
      };

      fadeRafRef.current = requestAnimationFrame(step);
      notify(`Fade Out halus (${fadeDurationSec} detik)...`);
    },
    [broadcastSyncToLive, cancelFade, currentTime, fadeDurationSec, fadeMode, isCurrentOnLive, media.kind, notify, pushLiveMediaPatch, updateLive, volume, ytDirectStreamUrl]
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
      broadcastSyncToLive({ currentTime, isPlaying: true });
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
  }, [broadcastSyncToLive, cancelFade, currentTime, fadeMode, isCurrentOnLive, isPlaying, media.kind, notify, pushLiveMediaPatch, savedVolume, updateLive, volume, ytDirectStreamUrl]);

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

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-y-auto divide-y divide-violet-400/15">
      {/* 16:9 VIDEO / YOUTUBE PREVIEW STAGE */}
      <div className="p-2 shrink-0 bg-[#0B071C]/90">
        <div className="relative w-full max-w-[260px] aspect-video mx-auto rounded-xl overflow-hidden border border-violet-400/25 bg-black flex items-center justify-center shadow-[0_8px_24px_rgba(0,0,0,0.5)]">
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
                  setCurrentTime(t);
                }}
                onEnded={() => {
                  if (!loop) setIsPlaying(false);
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
                    <span className="h-11 w-11 rounded-full gw-pill-active text-white flex items-center justify-center shadow-lg">
                      <Play className="h-5 w-5 ml-0.5" />
                    </span>
                  )}
                </button>
                {ytErrorNote && (
                  <div className="absolute inset-x-2 bottom-2 rounded-lg bg-black/90 border border-amber-400/40 px-2.5 py-1 text-[11px] text-amber-200 flex items-center justify-between gap-2">
                    <span className="truncate">{ytErrorNote}</span>
                    <button
                      type="button"
                      disabled={ytResolvingStream}
                      onClick={() => void triggerYtStreamFallback()}
                      className="px-2 py-0.5 rounded bg-violet-600 text-white text-[10px] shrink-0"
                    >
                      Coba Stream
                    </button>
                  </div>
                )}
              </>
            )
          ) : (
            <>
              {isResolvingPersistent ? (
                <div className="text-center px-4 py-3 text-[11px] text-violet-200/80">
                  Memuat media lokal...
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
                      setCurrentTime(t);
                    }}
                    onEnded={() => {
                      if (!loop) {
                        setIsPlaying(false);
                        broadcastSyncToLive({ currentTime: durationRef.current, isPlaying: false });
                        pushLiveMediaPatch({ mediaIsPlaying: false });
                      }
                    }}
                    onError={() => {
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
                            'Media lokal sesi lama belum tersimpan permanen. Klik "Pilih Folder" atau "Impor Media" sekali lagi agar tersimpan otomatis.'
                          );
                        })();
                      } else if (isPersistentMediaRef(media.url)) {
                        setCodecError(
                          'File media lokal tidak ditemukan di penyimpanan browser/aplikasi. Impor ulang atau pilih folder kembali.'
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
                        <span className="h-11 w-11 rounded-full gw-pill-active text-white flex items-center justify-center shadow-lg">
                          <Play className="h-5 w-5 ml-0.5" />
                        </span>
                      )}
                    </button>
                  )}
                </>
              ) : null}
              {media.kind === 'audio' && (
                <div className="text-center px-4 py-3 space-y-1">
                  <FileAudio className="h-6 w-6 text-violet-400 mx-auto" />
                  <p className="text-xs font-semibold text-white truncate max-w-[260px]">{media.title}</p>
                </div>
              )}
              {codecError && (
                <div className="absolute inset-x-2 bottom-2 rounded-lg bg-black/90 border border-amber-400/40 px-2 py-1 text-[11px] text-amber-200 leading-snug">
                  {codecError}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* UNIFIED TRANSPORT, TIMELINE & VOLUME DECK */}
      <div className="px-3 py-2.5 space-y-2.5 flex-1 flex flex-col justify-between bg-[#110B28]/85">
        {/* Header Options Strip */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            {media.kind === 'youtube' && <Youtube className="h-3.5 w-3.5 text-rose-400 shrink-0" />}
            <span className="text-xs font-semibold text-white truncate">
              {media.title}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {isCurrentOnLive && projectorOpen && (
              <button
                type="button"
                onClick={() => setMonitorOperatorAudio((v) => !v)}
                className={`h-7 px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                  monitorOperatorAudio
                    ? 'border-violet-400/60 bg-violet-500/25 text-white'
                    : 'border-violet-400/20 text-violet-200 hover:bg-violet-500/15'
                }`}
                title="Monitor audio pratinjau di laptop"
              >
                <Headphones className="h-3 w-3" />
                {monitorOperatorAudio ? 'Laptop Nyala' : 'Audio Proyektor'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void updateLive({ isClearScreen: !liveState.isClearScreen })}
              className={`h-7 px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                liveState.isClearScreen
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                  : 'border-violet-400/20 text-violet-200 hover:bg-violet-500/15'
              }`}
              title="Tutup teks di atas video"
            >
              <EyeOff className="h-3 w-3" /> Tutup Teks
            </button>
            <select
              value={playbackRate}
              onChange={(e) => handleSpeedChange(Number(e.target.value))}
              className="h-7 rounded-lg border border-violet-400/20 bg-[#1B1340] px-1.5 text-[11px] font-mono tabular-nums text-violet-100"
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
                className="h-7 px-2 rounded-lg border border-violet-400/20 text-[11px] text-violet-200 hover:border-violet-400 transition-colors"
                title="Putar lewat Direct Stream MP4 jika embed bermasalah"
              >
                {ytResolvingStream ? '...' : 'Stream'}
              </button>
            )}
          </div>
        </div>

        {/* Scrub Bar */}
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono tabular-nums text-violet-200/75 w-10 shrink-0">
            {formatDuration(currentTime)}
          </span>
          <button
            type="button"
            onClick={() => handleSeekTo(currentTime - 5)}
            className="h-6 px-1.5 rounded-lg border border-violet-400/20 bg-[#1B1340] text-[10px] font-mono text-violet-100 hover:border-violet-400 shrink-0"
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
            className="h-6 px-1.5 rounded-lg border border-violet-400/20 bg-[#1B1340] text-[10px] font-mono text-violet-100 hover:border-violet-400 shrink-0"
          >
            +5s
          </button>
          <span className="text-[11px] font-mono tabular-nums text-violet-200/75 w-10 text-right shrink-0">
            {duration > 0 ? formatDuration(duration) : '--:--'}
          </span>
        </div>

        {/* Transport + Volume Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              onClick={() => void handlePlayPause()}
              className="h-8 px-3.5 text-xs font-semibold"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {isPlaying ? 'Pause' : 'Play'}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={handleStop} className="h-8 px-2.5 text-xs">
              <Square className="h-3 w-3" /> Stop
            </Button>
            <Button
              type="button"
              size="icon"
              variant={loop ? 'default' : 'outline'}
              onClick={handleToggleLoop}
              title="Ulangi (Loop)"
              className="h-8 w-8"
            >
              <Repeat className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant={isCurrentOnLive ? 'live' : 'default'}
              onClick={() => void handleSendToLiveVideoSaja()}
              className="h-8 px-3 text-xs whitespace-nowrap"
            >
              <Tv2 className="h-3.5 w-3.5" /> {isCurrentOnLive ? 'Live Aktif' : 'Live Video Saja'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void handleCloseMedia()}
              className="h-8 px-2.5 text-xs border-rose-400/45 bg-rose-500/15 text-rose-100 hover:bg-rose-500/30 hover:text-white whitespace-nowrap"
              title="Tutup media di Preview & Live — otomatis lanjut ke playlist berikutnya (atau Black Screen jika tidak ada)"
            >
              <X className="h-3.5 w-3.5" /> Tutup Media
            </Button>
          </div>

          <div className="flex items-center gap-2 min-w-[140px] flex-1 max-w-[195px]">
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
              className="h-8 w-8 rounded-lg border border-violet-400/20 bg-[#1B1340] inline-flex items-center justify-center text-violet-200 shrink-0 hover:bg-violet-500/20"
              aria-label="Mute / Unmute"
            >
              {volume <= 0.02 ? <VolumeX className="h-3.5 w-3.5 text-rose-400" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
            <div className="flex-1 min-w-0">
              <Slider
                value={[Math.round(volume * 100)]}
                max={100}
                step={2}
                onValueChange={(v) => handleVolumeChange((v[0] ?? 90) / 100)}
              />
            </div>
            <span className="text-[11px] font-mono tabular-nums text-violet-200 w-8 text-right shrink-0">
              {Math.round(volume * 100)}%
            </span>
          </div>
        </div>
      </div>

      {/* SMART FADE OUT / FADE IN CONSOLE STRIP */}
      <div className="px-3 py-2.5 bg-[#0D0822]/90 space-y-1.5 shrink-0">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold text-white">
            Smart Fade Out / Fade In
          </span>
          <span className="text-violet-300/70">Transisi audio &amp; Live Output</span>
        </div>
        <div className="grid grid-cols-12 gap-1.5 items-stretch">
          <button
            type="button"
            onClick={() => handleFadeOut(true)}
            disabled={fadeMode === 'out'}
            className="col-span-5 h-8 px-3 rounded-xl gw-pill-active disabled:opacity-45 text-white flex items-center justify-between gap-1 font-semibold text-xs transition-all"
          >
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <Layers className="h-3.5 w-3.5" />
              {fadeMode === 'out' ? 'Fading...' : 'Fade Out'}
            </span>
            <span className="font-mono text-[11px] opacity-90 tabular-nums">{fadeDurationSec}s</span>
          </button>

          <button
            type="button"
            onClick={() => void handleFadeIn()}
            disabled={fadeMode === 'in'}
            className="col-span-3 h-8 px-2.5 rounded-xl border border-violet-400/35 bg-violet-500/15 hover:bg-violet-500/25 disabled:opacity-45 text-violet-100 flex items-center justify-between gap-1 font-semibold text-xs transition-colors"
          >
            <span>{fadeMode === 'in' ? '...' : 'Fade In'}</span>
            <span className="font-mono text-[11px] opacity-85 tabular-nums">3s</span>
          </button>

          <select
            value={fadeDurationSec}
            onChange={(e) => setFadeDurationSec(Number(e.target.value))}
            className="col-span-2 h-8 rounded-xl border border-violet-400/25 bg-[#1B1340] px-1.5 text-[11px] font-mono tabular-nums text-white"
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
            className="col-span-2 h-8 rounded-xl border border-violet-400/25 bg-[#1B1340] px-1.5 text-[11px] font-mono tabular-nums text-white"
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
    </div>
  );
}
