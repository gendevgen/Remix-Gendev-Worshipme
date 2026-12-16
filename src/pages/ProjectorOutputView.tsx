import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, Monitor, X } from 'lucide-react';
import { SlideCanvas } from '@/src/components/SlideCanvas';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import type { BibleTypographyConfig, LiveState, LogoScreenConfig, WorshipTheme } from '@/src/types';
import {
  closeTauriOutputWindow,
  getCachedBrowserScreens,
  isTauriDesktop,
  isTauriOutputFullscreen,
  requestBrowserScreenDetails,
  setTauriOutputFullscreen,
} from '@/src/services/platform';
import { isPersistentMediaRef, useResolvedMediaUrl } from '@/src/utils/persistentMediaDb';
import {
  applyAudioSinkSafe,
  getSavedAudioSinkId,
  recoverMediaElementAudio,
  subscribeAudioDeviceChanges,
} from '@/src/utils/audioDeviceManager';
import {
  buildMediaSyncKey,
  computeDriftSyncAction,
  getMediaAudioHost,
  postMediaSyncMessage,
  subscribeMediaSyncMessages,
  type MediaAudioHost,
} from '@/src/utils/mediaSyncChannel';
import { resolveDesignResolution } from '@/src/utils/dynamicLyrics';

export interface ProjectorOutputContentProps {
  liveState: LiveState;
  churchName: string;
  logoConfig?: LogoScreenConfig;
  bibleTypography?: BibleTypographyConfig;
  fallbackTheme?: WorshipTheme;
  targetMonitorId?: string;
  designResolution?: string;
  onClosePopup?: () => void;
}

/**
 * PURE PROJECTOR OUTPUT CANVAS (LIVE COLUMN ONLY)
 * Zero persistent operator UI during projection.
 * Works identically inside:
 *  - Native Tauri WebviewWindow (Windows HDMI Monitor 2 fullscreen)
 *  - Zero-redirect Browser HDMI Popup (`about:blank` same-origin React root)
 *  - Direct standalone route (`/?view=projector`)
 */
export function ProjectorOutputContent({
  liveState,
  churchName,
  logoConfig,
  bibleTypography,
  fallbackTheme,
  targetMonitorId = 'display-2',
  designResolution = '1920x1080',
  onClosePopup,
}: ProjectorOutputContentProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastAudioSeekNonceRef = useRef<number>(0);
  const lastAudioAutoSeekAtRef = useRef<number>(0);
  const idleTimerRef = useRef<number | null>(null);
  const [audioHost, setAudioHost] = useState<MediaAudioHost>('projector');
  const [audioSinkId, setAudioSinkId] = useState<string>(() => getSavedAudioSinkId());
  const desktopMode = isTauriDesktop();
  const designDims = resolveDesignResolution(designResolution);
  const resolvedAudioUrl = useResolvedMediaUrl(
    liveState.activeMediaType === 'audio' ? liveState.activeMediaUrl : null
  );
  const effectiveAudioSrc =
    liveState.activeMediaType === 'audio'
      ? isPersistentMediaRef(liveState.activeMediaUrl)
        ? resolvedAudioUrl || null
        : resolvedAudioUrl || liveState.activeMediaUrl
      : null;

  const [scale, setScale] = useState(() => {
    const w = typeof window !== 'undefined' ? window.innerWidth || 1280 : 1280;
    const h = typeof window !== 'undefined' ? window.innerHeight || 720 : 720;
    return Math.max(0.2, Math.min(w / designDims.width, h / designDims.height));
  });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [cursorHidden, setCursorHidden] = useState(false);

  const getHostEnv = useCallback(() => {
    const doc = containerRef.current?.ownerDocument ?? document;
    const win = doc.defaultView ?? window;
    return { doc, win };
  }, []);

  const syncFullscreenState = useCallback(async () => {
    const { doc } = getHostEnv();
    if (desktopMode) {
      const nativeFs = await isTauriOutputFullscreen('projector');
      setIsFullscreen(nativeFs || Boolean(doc.fullscreenElement));
    } else {
      setIsFullscreen(Boolean(doc.fullscreenElement));
    }
  }, [desktopMode, getHostEnv]);

  useEffect(() => {
    const { doc, win } = getHostEnv();
    doc.documentElement.style.backgroundColor = '#000000';
    if (doc.body) {
      doc.body.style.backgroundColor = '#000000';
      doc.body.style.margin = '0';
      doc.body.style.overflow = 'hidden';
    }

    const updateScale = () => {
      const rect = containerRef.current?.getBoundingClientRect();
      const w = Math.round(rect?.width || win.innerWidth || doc.documentElement.clientWidth || 1280);
      const h = Math.round(rect?.height || win.innerHeight || doc.documentElement.clientHeight || 720);
      if (w > 0 && h > 0) {
        setScale(Math.max(0.2, Math.min(w / designDims.width, h / designDims.height)));
      }
      void syncFullscreenState();
    };

    updateScale();
    const rafId = win.requestAnimationFrame(updateScale);
    win.addEventListener('resize', updateScale);
    doc.addEventListener('fullscreenchange', updateScale);

    let observer: ResizeObserver | null = null;
    const RO = (win as Window & { ResizeObserver?: typeof ResizeObserver }).ResizeObserver ?? ResizeObserver;
    if (typeof RO === 'function' && containerRef.current) {
      observer = new RO(() => updateScale());
      observer.observe(containerRef.current);
    }

    idleTimerRef.current = win.setTimeout(() => {
      setShowControls(false);
    }, 3500);

    return () => {
      win.cancelAnimationFrame(rafId);
      win.removeEventListener('resize', updateScale);
      doc.removeEventListener('fullscreenchange', updateScale);
      observer?.disconnect();
      if (idleTimerRef.current) win.clearTimeout(idleTimerRef.current);
    };
  }, [designDims.height, designDims.width, getHostEnv, syncFullscreenState]);

  const handleCloseProjector = useCallback(async () => {
    const { doc, win } = getHostEnv();
    if (doc.fullscreenElement) {
      await doc.exitFullscreen?.().catch(() => {});
    }
    if (desktopMode) {
      const closed = await closeTauriOutputWindow('projector');
      if (!closed) {
        win.close();
      }
      return;
    }
    if (onClosePopup) {
      onClosePopup();
    } else {
      win.close();
    }
  }, [desktopMode, getHostEnv, onClosePopup]);

  const handleToggleFullscreen = useCallback(async () => {
    const { doc, win } = getHostEnv();
    if (desktopMode) {
      const currentFs = await isTauriOutputFullscreen('projector');
      const nextFs = await setTauriOutputFullscreen('projector', !currentFs);
      setIsFullscreen(nextFs);
      return;
    }

    if (!doc.fullscreenElement) {
      // Try Chrome/Edge multi-screen fullscreen onto external HDMI monitor
      let targetScreen: unknown = undefined;
      try {
        let list = await requestBrowserScreenDetails(win, true);
        if (list.length === 0 && win.opener && !win.opener.closed) {
          list = await requestBrowserScreenDetails(win.opener, false);
        }
        if (list.length === 0) {
          list = getCachedBrowserScreens();
        }
        if (list.length > 1) {
          const picked =
            targetMonitorId === 'display-1'
              ? list.find((s) => s.isPrimary) ?? list[0]
              : list.find((s) => !s.isPrimary);
          if (picked) {
            targetScreen = picked;
            try {
              win.moveTo(picked.availLeft ?? picked.left ?? 0, picked.availTop ?? picked.top ?? 0);
              win.resizeTo(picked.availWidth || picked.width || 1920, picked.availHeight || picked.height || 1080);
            } catch {
              // Ignore if browser restricts moveTo
            }
          }
        }
      } catch {
        // Fallback to standard fullscreen on the monitor where this window currently sits
      }

      const el = containerRef.current ?? doc.documentElement;
      if (targetScreen) {
        await (el as HTMLElement & { requestFullscreen: (opts?: unknown) => Promise<void> })
          .requestFullscreen({ screen: targetScreen })
          .catch(() => el.requestFullscreen?.().catch(() => {}));
      } else {
        await el.requestFullscreen?.().catch(() => {});
      }
    } else {
      await doc.exitFullscreen?.().catch(() => {});
    }
  }, [desktopMode, getHostEnv, targetMonitorId]);

  useEffect(() => {
    const { doc, win } = getHostEnv();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'f' || e.key === 'F' || e.key === 'F11') {
        e.preventDefault();
        void handleToggleFullscreen();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.key === 'w' || e.key === 'W')) {
        e.preventDefault();
        void handleCloseProjector();
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (desktopMode) {
          void (async () => {
            const currentFs = await isTauriOutputFullscreen('projector');
            if (currentFs) {
              await setTauriOutputFullscreen('projector', false);
              setIsFullscreen(false);
              setShowControls(true);
              setCursorHidden(false);
            } else {
              await handleCloseProjector();
            }
          })();
        } else if (doc.fullscreenElement) {
          void doc.exitFullscreen?.().catch(() => {});
        } else {
          void handleCloseProjector();
        }
      }
    };
    win.addEventListener('keydown', onKeyDown);
    return () => win.removeEventListener('keydown', onKeyDown);
  }, [desktopMode, getHostEnv, handleCloseProjector, handleToggleFullscreen]);

  const handleMouseMove = () => {
    const { doc, win } = getHostEnv();
    setCursorHidden(false);
    setShowControls(true);
    if (idleTimerRef.current) win.clearTimeout(idleTimerRef.current);
    idleTimerRef.current = win.setTimeout(() => {
      setShowControls(false);
      if (isFullscreen || doc.fullscreenElement) {
        setCursorHidden(true);
      }
    }, 2400);
  };

  const activeAudioKey =
    liveState.activeMediaType === 'audio' && liveState.activeMediaUrl
      ? buildMediaSyncKey('audio', liveState.activeMediaUrl)
      : '';

  useEffect(() => {
    if (!activeAudioKey) return;
    setAudioHost(getMediaAudioHost(activeAudioKey));
  }, [activeAudioKey]);

  const audioShouldMute = liveState.mediaVolume <= 0.01 || audioHost === 'console';

  useEffect(() => {
    const el = audioRef.current;
    if (!el || liveState.activeMediaType !== 'audio' || !effectiveAudioSrc) return;
    el.volume = Math.min(1, Math.max(0, liveState.mediaVolume));
    el.muted = audioShouldMute;
    el.playbackRate = Math.min(2, Math.max(0.5, liveState.activeMediaRate || 1));
    el.loop = Boolean(liveState.activeMediaLoop);
    if (!audioShouldMute) {
      void applyAudioSinkSafe(el, audioSinkId);
    }
    if (liveState.mediaIsPlaying) {
      void el.play().catch((err) => {
        const isAutoplayBlock = (err as { name?: string })?.name === 'NotAllowedError';
        if (isAutoplayBlock && !audioShouldMute && activeAudioKey) {
          postMediaSyncMessage({ type: 'audio_blocked', mediaKey: activeAudioKey, host: 'projector' });
        }
      });
    } else {
      el.pause();
    }
  }, [
    activeAudioKey,
    audioShouldMute,
    audioSinkId,
    liveState.activeMediaType,
    effectiveAudioSrc,
    liveState.mediaIsPlaying,
    liveState.mediaVolume,
    liveState.activeMediaRate,
    liveState.activeMediaLoop,
  ]);

  useEffect(() => {
    if (liveState.activeMediaType !== 'audio' || !effectiveAudioSrc) return;
    return subscribeAudioDeviceChanges(() => {
      const el = audioRef.current;
      if (!el) return;
      void recoverMediaElementAudio(el, {
        shouldPlay: Boolean(liveState.mediaIsPlaying),
        volume: liveState.mediaVolume,
        muted: audioShouldMute,
        preferredSinkId: audioSinkId,
        forceResetSink: !audioShouldMute,
      }).then((res) => {
        if (res === 'autoplay_blocked' && !audioShouldMute && activeAudioKey) {
          postMediaSyncMessage({ type: 'audio_blocked', mediaKey: activeAudioKey, host: 'projector' });
        }
      });
    }, 450);
  }, [
    activeAudioKey,
    audioShouldMute,
    audioSinkId,
    effectiveAudioSrc,
    liveState.activeMediaType,
    liveState.mediaIsPlaying,
    liveState.mediaVolume,
  ]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el || liveState.activeMediaType !== 'audio' || !effectiveAudioSrc) return;
    const nonce = liveState.activeMediaSeekNonce ?? 0;
    if (liveState.activeMediaSeekSec != null && nonce !== lastAudioSeekNonceRef.current) {
      lastAudioSeekNonceRef.current = nonce;
      try {
        el.currentTime = Math.max(0, liveState.activeMediaSeekSec);
        lastAudioAutoSeekAtRef.current = performance.now();
      } catch {
        // Ignore seek before metadata is loaded
      }
    }
  }, [
    liveState.activeMediaType,
    effectiveAudioSrc,
    liveState.activeMediaSeekSec,
    liveState.activeMediaSeekNonce,
  ]);

  useEffect(() => {
    if (!activeAudioKey) return;
    return subscribeMediaSyncMessages((msg) => {
      if (msg.type === 'audio_sink') {
        setAudioSinkId(msg.sinkId || 'default');
        return;
      }
      const el = audioRef.current;
      if (!el) return;
      if (msg.type === 'stop') {
        if (msg.mediaKey && msg.mediaKey !== activeAudioKey) return;
        el.pause();
        try {
          el.currentTime = 0;
        } catch {
          // ignore
        }
        return;
      }
      if (msg.mediaKey !== activeAudioKey) return;
      if (msg.type === 'audio_host') {
        setAudioHost(msg.host);
        if (msg.sinkId) setAudioSinkId(msg.sinkId);
        return;
      }
      if (msg.type === 'query_live_time') {
        postMediaSyncMessage({
          type: 'live_time_report',
          mediaKey: activeAudioKey,
          currentTime: el.currentTime || 0,
          isPlaying: !el.paused,
          ts: Date.now(),
        });
        return;
      }
      if (msg.type === 'sync') {
        if (msg.audioHost) setAudioHost(msg.audioHost);
        const targetSec = Math.max(0, msg.currentTime + (msg.isPlaying ? (Date.now() - msg.ts) / 1000 : 0));
        if (el.loop !== msg.loop) el.loop = msg.loop;
        const decision = computeDriftSyncAction({
          currentTime: el.currentTime,
          targetTime: targetSec,
          baseRate: msg.playbackRate,
          isSeeking: el.seeking,
          readyState: el.readyState,
          forceSeek: msg.forceSeek,
          lastAutoSeekAtMs: lastAudioAutoSeekAtRef.current,
          nowMs: performance.now(),
        });
        if (decision.action === 'seek') {
          if (Math.abs(el.playbackRate - decision.rate) > 0.01) el.playbackRate = decision.rate;
          try {
            el.currentTime = decision.targetTime;
            lastAudioAutoSeekAtRef.current = performance.now();
          } catch {
            // ignore pre-metadata
          }
        } else if (decision.action === 'nudge_rate' || decision.action === 'noop') {
          if (Math.abs(el.playbackRate - decision.rate) > 0.01) el.playbackRate = decision.rate;
        }
        if (msg.isPlaying && el.paused) void el.play().catch(() => {});
        else if (!msg.isPlaying && !el.paused) el.pause();
      }
    });
  }, [activeAudioKey]);

  const currentSlide = liveState.item?.slides?.[liveState.slideIndex] ?? null;
  const nextSlide = liveState.item?.slides?.[liveState.slideIndex + 1] ?? null;

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onDoubleClick={() => void handleToggleFullscreen()}
      className={`relative w-screen h-screen bg-black overflow-hidden select-none ${
        cursorHidden ? 'cursor-none' : 'cursor-default'
      }`}
    >
      {liveState.activeMediaType === 'audio' && effectiveAudioSrc && (
        <audio ref={audioRef} src={effectiveAudioSrc} loop={Boolean(liveState.activeMediaLoop)} />
      )}

      <SlideCanvas
        slide={currentSlide}
        peerSlides={liveState.item?.slides}
        nextSlideText={nextSlide?.text ?? null}
        fallbackBackgroundUrl={liveState.item ? liveState.item.backgroundUrl : fallbackTheme?.backgroundUrl}
        fallbackBackgroundType={liveState.item ? liveState.item.backgroundType : fallbackTheme?.backgroundType}
        fallbackMotionPreset={liveState.item ? liveState.item.motionPreset : fallbackTheme?.motionPreset}
        fallbackMotionConfig={liveState.item ? liveState.item.motionConfig : fallbackTheme?.motionConfig}
        fallbackCustomMotionPalette={liveState.item ? liveState.item.customMotionPalette : fallbackTheme?.customMotionPalette}
        fallbackBackgroundColor={liveState.item ? liveState.item.backgroundColor : fallbackTheme?.backgroundColor}
        typography={liveState.typography}
        bibleTypography={liveState.bibleTypography ?? bibleTypography}
        logoConfig={logoConfig}
        isBlackScreen={liveState.isBlackScreen}
        isClearScreen={liveState.isClearScreen}
        isLogoScreen={liveState.isLogoScreen}
        churchName={churchName}
        isEmergencyScreen={liveState.isEmergencyScreen}
        emergencyMessage={liveState.emergencyMessage}
        alertMessage={liveState.alertMessage}
        alertVisible={liveState.alertVisible}
        activeMediaUrl={liveState.activeMediaUrl}
        activeMediaType={liveState.activeMediaType}
        youtubeVideoId={liveState.youtubeVideoId}
        activeMediaSeekSec={liveState.activeMediaSeekSec}
        activeMediaSeekNonce={liveState.activeMediaSeekNonce}
        activeMediaRate={liveState.activeMediaRate}
        activeMediaLoop={liveState.activeMediaLoop}
        mediaIsPlaying={liveState.mediaIsPlaying}
        mediaVolume={liveState.mediaVolume}
        scale={scale}
        designResolution={designResolution}
      />

      {showControls && (
        <div
          onDoubleClick={(e) => e.stopPropagation()}
          className="fixed top-4 right-4 z-50 flex items-center gap-2 rounded-xl bg-black/88 border border-white/15 p-1.5 shadow-2xl"
        >
          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white hover:bg-white/15 transition-colors cursor-pointer"
            title="Kirim Layar Penuh ke Monitor HDMI (F11 / Klik Ganda)"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : !desktopMode ? (
              <Monitor className="h-3.5 w-3.5 text-cyan-400" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
            <span>
              {isFullscreen
                ? 'Keluar Layar Penuh (F11)'
                : desktopMode
                ? 'Layar Penuh (F11)'
                : 'Layar Penuh HDMI (F11)'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => void handleCloseProjector()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer"
            title="Tutup Live Output (Proyektor) (ESC)"
          >
            <X className="h-3.5 w-3.5" />
            <span>Tutup Live Output</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function ProjectorOutputView() {
  const { liveState, settings, defaultTheme } = useWorshipStore();
  return (
    <ProjectorOutputContent
      liveState={liveState}
      churchName={settings.logo?.title || settings.general.churchName}
      logoConfig={settings.logo}
      bibleTypography={settings.bibleTypography}
      fallbackTheme={defaultTheme}
      targetMonitorId={settings.display.projectorMonitorId}
      designResolution={settings.display.projectorResolution}
    />
  );
}
