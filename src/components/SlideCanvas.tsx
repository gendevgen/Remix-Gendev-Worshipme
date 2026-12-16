import React, { useMemo, useState } from 'react';
import type {
  BibleTypographyConfig,
  LogoScreenConfig,
  MotionBackdropPreset,
  MotionEngineConfig,
  MotionPalette,
  SlideContent,
  TextEntranceAnimation,
  TypographyConfig,
} from '@/src/types';
import { api } from '@/src/services/api';
import {
  applyTextTransform,
  computeBibleSlideLayout,
  computeSlideAwareLayout,
  computeTwoLineGroupLayout,
  ensureFontLoaded,
  resolveDesignResolution,
  resolveFontStack,
  subscribeFontMetricsChange,
} from '@/src/utils/dynamicLyrics';
import {
  MotionCanvasRenderer,
  isMotionEngine2Preset,
  resolveMotionEngineConfig,
} from '@/src/components/MotionCanvasRenderer';
import { resolveEasingCss } from '@/src/utils/typographyLibrary';
import { requestLocalMediaBlobUrl } from '@/src/utils/localFolderMedia';
import { isPersistentMediaRef, useResolvedMediaUrl } from '@/src/utils/persistentMediaDb';
import {
  buildKineticLyricLines,
  DEFAULT_BIBLE_TYPOGRAPHY,
  DEFAULT_LOGO_CONFIG,
} from '@/src/utils/worshipThemes';
import { isStructuredScheduleSlide, looksLikeRosterSlide, parseRosterContent } from '@/src/utils/scheduleSlides';
import {
  applyAudioSinkSafe,
  getSavedAudioSinkId,
  recoverMediaElementAudio,
  subscribeAudioDeviceChanges,
} from '@/src/utils/audioDeviceManager';
import {
  buildMediaSyncKey,
  computeDriftSyncAction,
  getLiveVideoMirrorSource,
  getMediaAudioHost,
  postMediaSyncMessage,
  subscribeLiveVideoMirrorSource,
  subscribeMediaSyncMessages,
  type MediaAudioHost,
} from '@/src/utils/mediaSyncChannel';
import { buildYouTubeEmbedUrl, extractYouTubeVideoId, sendYouTubePlayerCommand } from '@/src/utils/youtube';

/**
 * Lightweight same-window video mirror canvas for the Console Live Output mini-monitor.
 * Copies decoded frames directly from Preview's <video> at ~15fps (capped at 480x270)
 * -> ZERO second H.264 decoder on the laptop & 100% frame-exact Preview <-> Live sync.
 */
const VideoMirrorCanvas = React.memo(function VideoMirrorCanvas({
  sourceVideo,
  isPlaying,
}: {
  sourceVideo: HTMLVideoElement;
  isPlaying: boolean;
}) {
  const mirrorCanvasRef = React.useRef<HTMLCanvasElement | null>(null);

  React.useEffect(() => {
    const canvas = mirrorCanvasRef.current;
    if (!canvas || !sourceVideo) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    let rafId = 0;
    let lastDrawAt = 0;
    const drawFrame = () => {
      if (!sourceVideo.isConnected || sourceVideo.readyState < 2) return;
      const vw = sourceVideo.videoWidth || 480;
      const vh = sourceVideo.videoHeight || 270;
      const scaleDown = Math.min(1, 480 / Math.max(1, vw));
      const targetW = Math.max(64, Math.round(vw * scaleDown));
      const targetH = Math.max(36, Math.round(vh * scaleDown));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      try {
        ctx.drawImage(sourceVideo, 0, 0, targetW, targetH);
      } catch {
        // Ignore transient tainted/unready frame
      }
    };

    drawFrame();

    const onInstantEvent = () => drawFrame();
    sourceVideo.addEventListener('loadeddata', onInstantEvent);
    sourceVideo.addEventListener('seeked', onInstantEvent);
    sourceVideo.addEventListener('play', onInstantEvent);
    sourceVideo.addEventListener('pause', onInstantEvent);

    const loop = (now: number) => {
      if (now - lastDrawAt >= 66) {
        lastDrawAt = now;
        drawFrame();
      }
      if (isPlaying && !sourceVideo.paused) {
        rafId = window.requestAnimationFrame(loop);
      } else {
        rafId = 0;
      }
    };

    if (isPlaying) {
      rafId = window.requestAnimationFrame(loop);
    }

    const onPlayStart = () => {
      drawFrame();
      if (!rafId) {
        rafId = window.requestAnimationFrame(loop);
      }
    };
    sourceVideo.addEventListener('playing', onPlayStart);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      sourceVideo.removeEventListener('loadeddata', onInstantEvent);
      sourceVideo.removeEventListener('seeked', onInstantEvent);
      sourceVideo.removeEventListener('play', onInstantEvent);
      sourceVideo.removeEventListener('pause', onInstantEvent);
      sourceVideo.removeEventListener('playing', onPlayStart);
    };
  }, [isPlaying, sourceVideo]);

  return (
    <canvas
      ref={mirrorCanvasRef}
      data-video-mirror-canvas="true"
      className="absolute inset-0 w-full h-full object-contain bg-black"
    />
  );
});

const MOTION_PALETTES: Partial<Record<
  Exclude<MotionBackdropPreset, 'none'>,
  { base: string; glow1: string; glow2: string; ray: string; accent: string }
>> = {
  paint_crimson: {
    base: 'radial-gradient(ellipse at 50% 48%, #260622 0%, #150318 58%, #0a010d 100%)',
    glow1: 'radial-gradient(circle at 14% 84%, rgba(225, 29, 72, 0.72), transparent 46%)',
    glow2: 'radial-gradient(circle at 86% 18%, rgba(244, 63, 94, 0.65), transparent 45%)',
    ray: 'radial-gradient(circle at 82% 85%, rgba(190, 24, 93, 0.35), transparent 40%)',
    accent: 'linear-gradient(125deg, transparent 30%, rgba(244, 63, 94, 0.14) 50%, transparent 70%)',
  },
  neon_midnight: {
    base: 'radial-gradient(ellipse at 50% 50%, #091b4c 0%, #050d2a 55%, #020512 100%)',
    glow1: 'radial-gradient(ellipse at 50% 50%, rgba(37, 99, 235, 0.42), transparent 62%)',
    glow2: 'radial-gradient(circle at 50% 55%, rgba(56, 189, 248, 0.22), transparent 52%)',
    ray: 'radial-gradient(circle at 20% 20%, rgba(30, 64, 175, 0.28), transparent 50%)',
    accent: 'linear-gradient(120deg, transparent 28%, rgba(59, 130, 246, 0.18) 50%, transparent 72%)',
  },
  bokeh_violet: {
    base: 'radial-gradient(ellipse at 55% 45%, #3d093e 0%, #1d0426 56%, #0b0212 100%)',
    glow1: 'radial-gradient(circle at 20% 25%, rgba(217, 70, 239, 0.54), transparent 52%)',
    glow2: 'radial-gradient(circle at 78% 72%, rgba(236, 72, 153, 0.56), transparent 54%)',
    ray: 'radial-gradient(circle at 65% 45%, rgba(168, 85, 247, 0.34), transparent 48%)',
    accent: 'linear-gradient(120deg, transparent 25%, rgba(244, 114, 182, 0.16) 50%, transparent 75%)',
  },
  bokeh_teal: {
    base: 'radial-gradient(ellipse at 52% 48%, #073b5c 0%, #051f38 56%, #020c1a 100%)',
    glow1: 'radial-gradient(circle at 24% 72%, rgba(16, 185, 129, 0.56), transparent 52%)',
    glow2: 'radial-gradient(circle at 72% 42%, rgba(14, 165, 233, 0.54), transparent 56%)',
    ray: 'radial-gradient(circle at 85% 22%, rgba(37, 99, 235, 0.38), transparent 46%)',
    accent: 'linear-gradient(115deg, transparent 24%, rgba(52, 211, 153, 0.18) 50%, transparent 76%)',
  },
  bokeh_amber: {
    base: 'radial-gradient(ellipse at 55% 55%, #4a2504 0%, #211002 58%, #0a0501 100%)',
    glow1: 'radial-gradient(circle at 65% 74%, rgba(245, 158, 11, 0.58), transparent 52%)',
    glow2: 'radial-gradient(circle at 28% 34%, rgba(217, 119, 6, 0.44), transparent 54%)',
    ray: 'radial-gradient(circle at 80% 35%, rgba(251, 191, 36, 0.32), transparent 46%)',
    accent: 'linear-gradient(120deg, transparent 25%, rgba(253, 224, 71, 0.14) 50%, transparent 75%)',
  },
  ruby_shards: {
    base: 'radial-gradient(ellipse at 50% 50%, #1a0409 0%, #090204 58%, #030102 100%)',
    glow1: 'radial-gradient(circle at 86% 78%, rgba(225, 29, 72, 0.48), transparent 48%)',
    glow2: 'radial-gradient(circle at 12% 18%, rgba(190, 18, 60, 0.42), transparent 44%)',
    ray: 'linear-gradient(135deg, rgba(244, 63, 94, 0.12) 0%, transparent 35%, transparent 65%, rgba(225, 29, 72, 0.18) 100%)',
    accent: 'linear-gradient(118deg, transparent 35%, rgba(251, 113, 133, 0.14) 50%, transparent 65%)',
  },
  fire_rays: {
    base: 'radial-gradient(ellipse at 50% 42%, #7c1d05 0%, #3b0902 52%, #120201 100%)',
    glow1: 'radial-gradient(circle at 30% 35%, rgba(251, 146, 60, 0.72), transparent 58%)',
    glow2: 'radial-gradient(circle at 74% 68%, rgba(220, 38, 38, 0.68), transparent 60%)',
    ray: 'repeating-linear-gradient(122deg, rgba(255, 195, 113, 0.24) 0%, rgba(255, 195, 113, 0.02) 7%, rgba(234, 88, 12, 0.32) 13%, transparent 20%)',
    accent: 'linear-gradient(115deg, transparent 22%, rgba(254, 215, 170, 0.34) 48%, rgba(251, 146, 60, 0.14) 60%, transparent 78%)',
  },
  golden_glory: {
    base: 'radial-gradient(ellipse at 50% 35%, #5c3a06 0%, #241604 56%, #0b0702 100%)',
    glow1: 'radial-gradient(circle at 50% 25%, rgba(253, 224, 71, 0.56), transparent 60%)',
    glow2: 'radial-gradient(circle at 25% 75%, rgba(217, 119, 6, 0.48), transparent 55%)',
    ray: 'repeating-linear-gradient(132deg, rgba(254, 240, 138, 0.2) 0%, transparent 8%, rgba(234, 179, 8, 0.24) 15%, transparent 23%)',
    accent: 'linear-gradient(125deg, transparent 28%, rgba(254, 249, 195, 0.32) 50%, transparent 74%)',
  },
  ocean_beams: {
    base: 'radial-gradient(ellipse at 50% 45%, #0c4a6e 0%, #071e38 56%, #030914 100%)',
    glow1: 'radial-gradient(circle at 35% 30%, rgba(56, 189, 248, 0.52), transparent 58%)',
    glow2: 'radial-gradient(circle at 72% 72%, rgba(37, 99, 235, 0.5), transparent 60%)',
    ray: 'repeating-linear-gradient(125deg, rgba(125, 211, 252, 0.2) 0%, transparent 9%, rgba(14, 165, 233, 0.24) 16%, transparent 25%)',
    accent: 'linear-gradient(115deg, transparent 24%, rgba(186, 230, 253, 0.28) 50%, transparent 76%)',
  },
  royal_aurora: {
    base: 'radial-gradient(ellipse at 50% 42%, #4c1d95 0%, #1e1042 54%, #090517 100%)',
    glow1: 'radial-gradient(circle at 28% 35%, rgba(167, 139, 250, 0.56), transparent 58%)',
    glow2: 'radial-gradient(circle at 76% 65%, rgba(192, 38, 211, 0.44), transparent 60%)',
    ray: 'repeating-linear-gradient(130deg, rgba(221, 214, 254, 0.18) 0%, transparent 8%, rgba(139, 92, 246, 0.26) 15%, transparent 24%)',
    accent: 'linear-gradient(118deg, transparent 25%, rgba(233, 213, 255, 0.28) 50%, transparent 75%)',
  },
  crimson_dawn: {
    base: 'radial-gradient(ellipse at 50% 40%, #881337 0%, #3b081a 54%, #120309 100%)',
    glow1: 'radial-gradient(circle at 35% 30%, rgba(251, 113, 133, 0.58), transparent 58%)',
    glow2: 'radial-gradient(circle at 72% 72%, rgba(249, 115, 22, 0.48), transparent 60%)',
    ray: 'repeating-linear-gradient(120deg, rgba(254, 205, 211, 0.2) 0%, transparent 8%, rgba(225, 29, 72, 0.28) 15%, transparent 24%)',
    accent: 'linear-gradient(112deg, transparent 25%, rgba(253, 186, 116, 0.3) 50%, transparent 76%)',
  },
  emerald_mist: {
    base: 'radial-gradient(ellipse at 50% 45%, #065f46 0%, #052e26 56%, #020f0d 100%)',
    glow1: 'radial-gradient(circle at 32% 32%, rgba(52, 211, 153, 0.5), transparent 58%)',
    glow2: 'radial-gradient(circle at 75% 70%, rgba(13, 148, 136, 0.46), transparent 60%)',
    ray: 'repeating-linear-gradient(128deg, rgba(167, 243, 208, 0.18) 0%, transparent 9%, rgba(16, 185, 129, 0.24) 16%, transparent 25%)',
    accent: 'linear-gradient(116deg, transparent 25%, rgba(209, 250, 229, 0.26) 50%, transparent 75%)',
  },
  midnight_gold_dust: {
    base: 'radial-gradient(ellipse at 50% 35%, #2b1d07 0%, #0f1126 54%, #050610 100%)',
    glow1: 'radial-gradient(circle at 50% 24%, rgba(250, 204, 21, 0.46), transparent 54%)',
    glow2: 'radial-gradient(circle at 78% 72%, rgba(217, 119, 6, 0.36), transparent 52%)',
    ray: 'repeating-linear-gradient(124deg, rgba(254, 240, 138, 0.16) 0%, transparent 9%, rgba(234, 179, 8, 0.2) 16%, transparent 25%)',
    accent: 'linear-gradient(120deg, transparent 26%, rgba(254, 249, 195, 0.22) 50%, transparent 74%)',
  },
  celestial_cyan: {
    base: 'radial-gradient(ellipse at 50% 48%, #0a365c 0%, #051636 55%, #020714 100%)',
    glow1: 'radial-gradient(circle at 50% 44%, rgba(34, 211, 238, 0.48), transparent 56%)',
    glow2: 'radial-gradient(circle at 22% 76%, rgba(14, 165, 233, 0.42), transparent 54%)',
    ray: 'repeating-linear-gradient(132deg, rgba(165, 243, 252, 0.16) 0%, transparent 8%, rgba(6, 182, 212, 0.22) 15%, transparent 24%)',
    accent: 'linear-gradient(115deg, transparent 24%, rgba(103, 232, 249, 0.24) 50%, transparent 76%)',
  },
  velvet_wine: {
    base: 'radial-gradient(ellipse at 50% 48%, #4c0519 0%, #26030f 56%, #0d0106 100%)',
    glow1: 'radial-gradient(circle at 20% 78%, rgba(225, 29, 72, 0.48), transparent 52%)',
    glow2: 'radial-gradient(circle at 82% 24%, rgba(190, 18, 60, 0.42), transparent 50%)',
    ray: 'radial-gradient(circle at 60% 50%, rgba(251, 113, 133, 0.18), transparent 52%)',
    accent: 'linear-gradient(118deg, transparent 26%, rgba(254, 205, 211, 0.16) 50%, transparent 74%)',
  },
  arctic_silver: {
    base: 'radial-gradient(ellipse at 50% 45%, #1e293b 0%, #0f172a 56%, #060913 100%)',
    glow1: 'radial-gradient(circle at 28% 26%, rgba(148, 163, 184, 0.36), transparent 54%)',
    glow2: 'radial-gradient(circle at 76% 74%, rgba(100, 116, 139, 0.32), transparent 56%)',
    ray: 'repeating-linear-gradient(135deg, rgba(226, 232, 240, 0.12) 0%, transparent 9%, rgba(148, 163, 184, 0.16) 17%, transparent 26%)',
    accent: 'linear-gradient(122deg, transparent 28%, rgba(248, 250, 252, 0.18) 50%, transparent 72%)',
  },
  amber_sunset: {
    base: 'linear-gradient(180deg, #0b0714 0%, #2a0d08 46%, #7c2d12 82%, #1a0903 100%)',
    glow1: 'radial-gradient(ellipse at 50% 92%, rgba(245, 158, 11, 0.62), transparent 62%)',
    glow2: 'radial-gradient(circle at 30% 62%, rgba(234, 88, 12, 0.42), transparent 54%)',
    ray: 'repeating-linear-gradient(116deg, rgba(253, 224, 71, 0.16) 0%, transparent 8%, rgba(249, 115, 22, 0.22) 15%, transparent 24%)',
    accent: 'linear-gradient(110deg, transparent 25%, rgba(254, 215, 170, 0.22) 50%, transparent 75%)',
  },
  obsidian_prism: {
    base: 'radial-gradient(ellipse at 50% 50%, #141026 0%, #07060f 58%, #020205 100%)',
    glow1: 'radial-gradient(circle at 18% 22%, rgba(168, 85, 247, 0.44), transparent 48%)',
    glow2: 'radial-gradient(circle at 84% 78%, rgba(6, 182, 212, 0.44), transparent 48%)',
    ray: 'linear-gradient(128deg, transparent 15%, rgba(168, 85, 247, 0.2) 38%, rgba(34, 211, 238, 0.22) 52%, transparent 78%)',
    accent: 'linear-gradient(122deg, transparent 30%, rgba(255, 255, 255, 0.14) 50%, transparent 70%)',
  },
  swiss_grid_slate: {
    base: 'linear-gradient(148deg, #0B1D26 0%, #113440 55%, #07131A 100%)',
    glow1: 'linear-gradient(130deg, rgba(45, 212, 191, 0.22) 0%, transparent 48%)',
    glow2: 'linear-gradient(315deg, rgba(15, 118, 110, 0.24) 0%, transparent 44%)',
    ray: 'repeating-linear-gradient(90deg, rgba(226, 232, 240, 0.065) 0 1px, transparent 1px 128px)',
    accent: 'linear-gradient(115deg, transparent 42%, rgba(45, 212, 191, 0.14) 50%, transparent 58%)',
  },
  terracotta_strata: {
    base: 'linear-gradient(162deg, #4A1D12 0%, #7C2D12 52%, #290E08 100%)',
    glow1: 'linear-gradient(135deg, rgba(234, 88, 12, 0.26) 0%, transparent 48%)',
    glow2: 'linear-gradient(320deg, rgba(245, 158, 11, 0.22) 0%, transparent 44%)',
    ray: 'repeating-linear-gradient(172deg, rgba(253, 186, 116, 0.08) 0 2px, transparent 2px 92px)',
    accent: 'linear-gradient(118deg, transparent 40%, rgba(255, 237, 213, 0.13) 50%, transparent 60%)',
  },
  forest_contour: {
    base: 'linear-gradient(155deg, #072A20 0%, #0F4A37 54%, #041913 100%)',
    glow1: 'linear-gradient(140deg, rgba(16, 185, 129, 0.24) 0%, transparent 48%)',
    glow2: 'linear-gradient(320deg, rgba(5, 150, 105, 0.22) 0%, transparent 44%)',
    ray: 'repeating-linear-gradient(24deg, rgba(167, 243, 208, 0.075) 0 1px, transparent 1px 118px)',
    accent: 'linear-gradient(114deg, transparent 42%, rgba(110, 231, 183, 0.14) 50%, transparent 58%)',
  },
  cobalt_blueprint: {
    base: 'linear-gradient(152deg, #0E2F6B 0%, #1D4ED8 56%, #07193D 100%)',
    glow1: 'linear-gradient(125deg, rgba(96, 165, 250, 0.28) 0%, transparent 48%)',
    glow2: 'linear-gradient(305deg, rgba(37, 99, 235, 0.24) 0%, transparent 44%)',
    ray: 'repeating-linear-gradient(0deg, rgba(219, 234, 254, 0.085) 0 1px, transparent 1px 112px)',
    accent: 'linear-gradient(112deg, transparent 40%, rgba(219, 234, 254, 0.15) 50%, transparent 60%)',
  },
  monolith_charcoal: {
    base: 'linear-gradient(156deg, #18181B 0%, #27272A 55%, #09090B 100%)',
    glow1: 'linear-gradient(135deg, rgba(244, 244, 245, 0.11) 0%, transparent 44%)',
    glow2: 'linear-gradient(315deg, rgba(250, 204, 21, 0.12) 0%, transparent 42%)',
    ray: 'repeating-linear-gradient(135deg, rgba(255, 255, 255, 0.065) 0 1px, transparent 1px 144px)',
    accent: 'linear-gradient(120deg, transparent 42%, rgba(255, 255, 255, 0.11) 50%, transparent 58%)',
  },
  burgundy_ribbon: {
    base: 'linear-gradient(150deg, #4C0519 0%, #881337 54%, #27030E 100%)',
    glow1: 'linear-gradient(132deg, rgba(251, 113, 133, 0.22) 0%, transparent 46%)',
    glow2: 'linear-gradient(312deg, rgba(225, 29, 72, 0.24) 0%, transparent 44%)',
    ray: 'repeating-linear-gradient(142deg, rgba(254, 205, 211, 0.075) 0 2px, transparent 2px 104px)',
    accent: 'linear-gradient(116deg, transparent 40%, rgba(255, 228, 230, 0.14) 50%, transparent 60%)',
  },
  ochre_horizon: {
    base: 'linear-gradient(180deg, #3B1E08 0%, #78350F 58%, #221003 100%)',
    glow1: 'linear-gradient(170deg, rgba(245, 158, 11, 0.24) 0%, transparent 48%)',
    glow2: 'linear-gradient(350deg, rgba(217, 119, 6, 0.24) 0%, transparent 44%)',
    ray: 'repeating-linear-gradient(180deg, rgba(253, 224, 71, 0.075) 0 1px, transparent 1px 88px)',
    accent: 'linear-gradient(118deg, transparent 42%, rgba(254, 240, 138, 0.14) 50%, transparent 58%)',
  },
  indigo_kinetic_bars: {
    base: 'linear-gradient(145deg, #1E1B4B 0%, #3730A3 54%, #110F33 100%)',
    glow1: 'linear-gradient(125deg, rgba(129, 140, 248, 0.26) 0%, transparent 46%)',
    glow2: 'linear-gradient(305deg, rgba(79, 70, 229, 0.26) 0%, transparent 44%)',
    ray: 'repeating-linear-gradient(90deg, rgba(199, 210, 254, 0.09) 0 3px, transparent 3px 136px)',
    accent: 'linear-gradient(110deg, transparent 40%, rgba(199, 210, 254, 0.15) 50%, transparent 60%)',
  },
  heavenly_gold_clouds: {
    base: 'radial-gradient(ellipse at 50% 34%, #8d7b52 0%, #4e4126 38%, #282112 72%, #130f07 100%)',
    glow1: 'radial-gradient(ellipse at 50% 30%, rgba(235, 224, 186, 0.48), transparent 52%)',
    glow2: 'radial-gradient(circle at 22% 78%, rgba(120, 88, 42, 0.45), transparent 54%)',
    ray: 'repeating-linear-gradient(126deg, rgba(254, 243, 199, 0.12) 0%, transparent 8%, rgba(217, 179, 108, 0.16) 15%, transparent 24%)',
    accent: 'linear-gradient(180deg, rgba(245, 232, 196, 0.14) 0%, transparent 46%, rgba(18, 12, 5, 0.42) 100%)',
  },
  celestial_amber_clouds: {
    base: 'linear-gradient(180deg, #0b1c31 0%, #1d3958 34%, #3d566d 54%, #1b3652 78%, #091524 100%)',
    glow1: 'radial-gradient(ellipse at 58% 22%, rgba(253, 212, 148, 0.62), rgba(245, 158, 11, 0.22) 38%, transparent 64%)',
    glow2: 'radial-gradient(circle at 82% 76%, rgba(249, 115, 22, 0.56), transparent 48%)',
    ray: 'radial-gradient(ellipse at 48% 82%, rgba(125, 190, 235, 0.34), transparent 54%)',
    accent: 'linear-gradient(125deg, rgba(15, 28, 48, 0.32) 0%, transparent 42%, rgba(251, 146, 60, 0.18) 76%, rgba(9, 20, 36, 0.42) 100%)',
  },
  twilight_magenta_sky: {
    base: 'linear-gradient(178deg, #db2777 0%, #e855a8 26%, #d966d0 50%, #c084fc 74%, #9333ea 92%, #2e1042 100%)',
    glow1: 'radial-gradient(ellipse at 32% 24%, rgba(251, 182, 206, 0.48), transparent 56%)',
    glow2: 'radial-gradient(ellipse at 74% 62%, rgba(216, 180, 254, 0.42), transparent 58%)',
    ray: 'linear-gradient(156deg, rgba(244, 114, 182, 0.24) 0%, transparent 40%, rgba(168, 85, 247, 0.26) 72%, transparent 100%)',
    accent: 'linear-gradient(180deg, rgba(131, 24, 67, 0.18) 0%, transparent 42%, rgba(59, 7, 100, 0.28) 100%)',
  },
  cathedral_arch_gold: {
    base: 'radial-gradient(ellipse at 50% 34%, #1a1732 0%, #0d0d1c 56%, #05050b 100%)',
    glow1: 'radial-gradient(ellipse at 50% 24%, rgba(212, 175, 55, 0.28), transparent 52%)',
    glow2: 'radial-gradient(circle at 50% 88%, rgba(161, 98, 7, 0.22), transparent 50%)',
    ray: 'repeating-linear-gradient(90deg, rgba(250, 204, 21, 0.055) 0 1px, transparent 1px 160px)',
    accent: 'linear-gradient(180deg, rgba(253, 224, 71, 0.1) 0%, transparent 48%, rgba(5, 5, 11, 0.52) 100%)',
  },
  topo_relief_sage: {
    base: 'linear-gradient(152deg, #13211b 0%, #1d352a 52%, #0c1712 100%)',
    glow1: 'linear-gradient(130deg, rgba(134, 239, 172, 0.14) 0%, transparent 48%)',
    glow2: 'linear-gradient(312deg, rgba(74, 222, 128, 0.12) 0%, transparent 45%)',
    ray: 'repeating-linear-gradient(35deg, rgba(209, 250, 229, 0.05) 0 1px, transparent 1px 128px)',
    accent: 'linear-gradient(115deg, transparent 42%, rgba(167, 243, 208, 0.11) 50%, transparent 58%)',
  },
  bauhaus_warm_sand: {
    base: 'linear-gradient(154deg, #F5EFE6 0%, #EAE0D0 56%, #DDD0BA 100%)',
    glow1: 'linear-gradient(125deg, rgba(194, 65, 12, 0.08) 0%, transparent 46%)',
    glow2: 'linear-gradient(315deg, rgba(15, 118, 110, 0.08) 0%, transparent 46%)',
    ray: 'repeating-linear-gradient(90deg, rgba(24, 24, 27, 0.04) 0 1px, transparent 1px 140px)',
    accent: 'linear-gradient(118deg, transparent 40%, rgba(255, 255, 255, 0.3) 50%, transparent 60%)',
  },
  kinetic_vinyl_noir: {
    base: 'radial-gradient(circle at 50% 50%, #18181b 0%, #09090b 62%, #030304 100%)',
    glow1: 'radial-gradient(circle at 82% 24%, rgba(228, 228, 231, 0.12), transparent 44%)',
    glow2: 'radial-gradient(circle at 18% 78%, rgba(244, 63, 94, 0.16), transparent 46%)',
    ray: 'repeating-linear-gradient(135deg, rgba(255, 255, 255, 0.04) 0 1px, transparent 1px 110px)',
    accent: 'linear-gradient(118deg, transparent 42%, rgba(255, 255, 255, 0.1) 50%, transparent 58%)',
  },
  aurora_jade_silk: {
    base: 'linear-gradient(158deg, #041d24 0%, #0a3c42 46%, #062834 78%, #020e14 100%)',
    glow1: 'radial-gradient(ellipse at 26% 32%, rgba(45, 212, 191, 0.34), transparent 56%)',
    glow2: 'radial-gradient(ellipse at 78% 70%, rgba(16, 185, 129, 0.3), transparent 58%)',
    ray: 'linear-gradient(124deg, transparent 22%, rgba(94, 234, 212, 0.16) 50%, transparent 78%)',
    accent: 'linear-gradient(180deg, rgba(204, 251, 241, 0.08) 0%, transparent 46%, rgba(2, 14, 20, 0.42) 100%)',
  },
  stained_glass_prism: {
    base: 'linear-gradient(142deg, #101736 0%, #1e1338 48%, #2a1026 78%, #080914 100%)',
    glow1: 'linear-gradient(120deg, rgba(59, 130, 246, 0.24) 0%, transparent 48%)',
    glow2: 'linear-gradient(300deg, rgba(245, 158, 11, 0.22) 0%, transparent 48%)',
    ray: 'repeating-linear-gradient(128deg, rgba(255, 255, 255, 0.055) 0 2px, transparent 2px 150px)',
    accent: 'linear-gradient(114deg, transparent 36%, rgba(253, 224, 71, 0.14) 50%, transparent 64%)',
  },
  desert_dunes_copper: {
    base: 'linear-gradient(176deg, #160d18 0%, #3d1c16 42%, #7c381a 76%, #241008 100%)',
    glow1: 'radial-gradient(ellipse at 72% 24%, rgba(251, 191, 36, 0.34), transparent 52%)',
    glow2: 'radial-gradient(ellipse at 24% 82%, rgba(234, 88, 12, 0.3), transparent 56%)',
    ray: 'linear-gradient(180deg, rgba(254, 215, 170, 0.08) 0%, transparent 55%, rgba(20, 8, 4, 0.45) 100%)',
    accent: 'linear-gradient(120deg, transparent 38%, rgba(253, 186, 116, 0.14) 50%, transparent 62%)',
  },
  nordic_frost_minimal: {
    base: 'linear-gradient(150deg, #F8FAFC 0%, #E2E8F0 54%, #CBD5E1 100%)',
    glow1: 'linear-gradient(125deg, rgba(37, 99, 235, 0.08) 0%, transparent 46%)',
    glow2: 'linear-gradient(315deg, rgba(14, 165, 233, 0.09) 0%, transparent 44%)',
    ray: 'repeating-linear-gradient(0deg, rgba(15, 23, 42, 0.04) 0 1px, transparent 1px 124px)',
    accent: 'linear-gradient(116deg, transparent 40%, rgba(255, 255, 255, 0.45) 50%, transparent 60%)',
  },
  cyber_grid_cobalt: {
    base: 'linear-gradient(180deg, #040717 0%, #09153b 48%, #0c235c 76%, #030612 100%)',
    glow1: 'radial-gradient(ellipse at 50% 62%, rgba(56, 189, 248, 0.34), transparent 54%)',
    glow2: 'radial-gradient(circle at 80% 24%, rgba(99, 102, 241, 0.28), transparent 46%)',
    ray: 'repeating-linear-gradient(90deg, rgba(56, 189, 248, 0.065) 0 1px, transparent 1px 120px)',
    accent: 'linear-gradient(112deg, transparent 38%, rgba(125, 211, 252, 0.16) 50%, transparent 62%)',
  },
  olive_parchment_cross: {
    base: 'linear-gradient(156deg, #1b2217 0%, #2b3524 54%, #121710 100%)',
    glow1: 'radial-gradient(ellipse at 36% 32%, rgba(217, 249, 157, 0.14), transparent 52%)',
    glow2: 'radial-gradient(circle at 78% 76%, rgba(163, 230, 53, 0.1), transparent 48%)',
    ray: 'repeating-linear-gradient(180deg, rgba(236, 252, 203, 0.045) 0 1px, transparent 1px 112px)',
    accent: 'linear-gradient(118deg, transparent 42%, rgba(254, 249, 195, 0.11) 50%, transparent 58%)',
  },
  solar_eclipse_obsidian: {
    base: 'radial-gradient(circle at 50% 50%, #141008 0%, #060608 56%, #010102 100%)',
    glow1: 'radial-gradient(circle at 50% 50%, rgba(253, 224, 71, 0.32) 0%, rgba(245, 158, 11, 0.14) 36%, transparent 60%)',
    glow2: 'radial-gradient(ellipse at 50% 50%, rgba(255, 255, 255, 0.12), transparent 42%)',
    ray: 'linear-gradient(135deg, transparent 36%, rgba(254, 240, 138, 0.12) 50%, transparent 64%)',
    accent: 'linear-gradient(180deg, rgba(0, 0, 0, 0.25) 0%, transparent 50%, rgba(0, 0, 0, 0.45) 100%)',
  },
  coral_horizon_bloom: {
    base: 'linear-gradient(164deg, #2b102c 0%, #6d1f44 38%, #c24155 68%, #eb7a53 94%, #2e1120 100%)',
    glow1: 'radial-gradient(ellipse at 74% 72%, rgba(254, 215, 170, 0.42), transparent 54%)',
    glow2: 'radial-gradient(circle at 22% 26%, rgba(244, 114, 182, 0.32), transparent 52%)',
    ray: 'linear-gradient(132deg, transparent 28%, rgba(255, 237, 213, 0.16) 50%, transparent 72%)',
    accent: 'linear-gradient(180deg, rgba(43, 16, 44, 0.22) 0%, transparent 45%, rgba(43, 16, 44, 0.35) 100%)',
  },
};

function isHexDarkColor(hex?: string): boolean {
  if (!hex || typeof hex !== 'string') return false;
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.42;
}



function renderTemaProceduralArt(preset: MotionBackdropPreset, uid: string) {
  if (preset === 'swiss_grid_slate') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <g stroke="#5EEAD4" strokeOpacity="0.26" strokeWidth="2" fill="none">
          <line x1="220" y1="0" x2="220" y2="1080" />
          <line x1="640" y1="0" x2="640" y2="1080" />
          <line x1="1280" y1="0" x2="1280" y2="1080" />
          <line x1="1700" y1="0" x2="1700" y2="1080" />
          <line x1="0" y1="200" x2="1920" y2="200" />
          <line x1="0" y1="880" x2="1920" y2="880" />
        </g>
        <rect x="0" y="0" width="44" height="1080" fill="#14B8A6" opacity="0.88" />
        <polygon points="1440,0 1920,0 1920,420" fill="#0F766E" opacity="0.58" />
        <rect x="84" y="64" width="1752" height="952" fill="none" stroke="#E2E8F0" strokeOpacity="0.26" strokeWidth="2.5" />
      </svg>
    );
  }
  if (preset === 'terracotta_strata') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <path d="M0,720 L1920,560 L1920,1080 L0,1080 Z" fill="#9A3412" opacity="0.62" />
        <path d="M0,860 L1920,730 L1920,1080 L0,1080 Z" fill="#C2410C" opacity="0.54" />
        <path d="M0,210 L1920,70 L1920,0 L0,0 Z" fill="#2A0F07" opacity="0.72" />
        <line x1="0" y1="720" x2="1920" y2="560" stroke="#FDBA74" strokeOpacity="0.45" strokeWidth="3" />
      </svg>
    );
  }
  if (preset === 'forest_contour') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <g fill="none" stroke="#6EE7B7" strokeOpacity="0.34" strokeWidth="3">
          <path d="M-80,920 C360,740 720,980 1180,800 C1480,695 1740,760 2000,630" />
          <path d="M-80,810 C320,650 760,870 1210,700 C1520,590 1760,650 2000,530" />
          <path d="M-80,250 C340,160 760,300 1240,155 C1540,75 1780,140 2000,65" />
        </g>
        <rect x="0" y="0" width="1920" height="14" fill="#10B981" opacity="0.72" />
        <rect x="64" y="64" width="180" height="10" fill="#6EE7B7" opacity="0.82" />
      </svg>
    );
  }
  if (preset === 'cobalt_blueprint') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <g stroke="#93C5FD" strokeOpacity="0.38" strokeWidth="2.5" fill="none">
          <rect x="96" y="84" width="1728" height="912" />
          <line x1="96" y1="540" x2="220" y2="540" />
          <line x1="1700" y1="540" x2="1824" y2="540" />
          <line x1="960" y1="84" x2="960" y2="168" />
          <line x1="960" y1="912" x2="960" y2="996" />
        </g>
        <polygon points="0,0 480,0 0,340" fill="#2563EB" opacity="0.54" />
        <polygon points="1920,1080 1440,1080 1920,740" fill="#3B82F6" opacity="0.5" />
      </svg>
    );
  }
  if (preset === 'monolith_charcoal') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <polygon points="0,0 520,0 260,1080 0,1080" fill="#09090B" opacity="0.82" />
        <polygon points="1620,0 1920,0 1920,1080 1380,1080" fill="#3F3F46" opacity="0.65" />
        <line x1="520" y1="0" x2="260" y2="1080" stroke="#FDE047" strokeOpacity="0.55" strokeWidth="4" />
        <line x1="1620" y1="0" x2="1380" y2="1080" stroke="#F4F4F5" strokeOpacity="0.32" strokeWidth="2" />
      </svg>
    );
  }
  if (preset === 'burgundy_ribbon') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <polygon points="-40,800 720,1080 -40,1080" fill="#BE123C" opacity="0.62" />
        <polygon points="1280,0 1960,0 1960,440" fill="#E11D48" opacity="0.46" />
        <line x1="76" y1="78" x2="1844" y2="78" stroke="#FECDD3" strokeOpacity="0.45" strokeWidth="3" />
        <line x1="76" y1="1002" x2="1844" y2="1002" stroke="#FECDD3" strokeOpacity="0.45" strokeWidth="3" />
      </svg>
    );
  }
  if (preset === 'ochre_horizon') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <rect x="0" y="720" width="1920" height="360" fill="#B45309" opacity="0.55" />
        <rect x="0" y="870" width="1920" height="210" fill="#451A03" opacity="0.72" />
        <line x1="0" y1="720" x2="1920" y2="720" stroke="#FDE047" strokeOpacity="0.6" strokeWidth="3.5" />
      </svg>
    );
  }
  if (preset === 'indigo_kinetic_bars') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <rect x="72" y="120" width="24" height="840" fill="#818CF8" opacity="0.76" />
        <rect x="1824" y="120" width="24" height="840" fill="#818CF8" opacity="0.76" />
        <polygon points="0,1080 560,1080 340,840 0,840" fill="#4F46E5" opacity="0.58" />
        <polygon points="1560,240 1920,240 1920,0 1340,0" fill="#4338CA" opacity="0.62" />
      </svg>
    );
  }
  if (preset === 'heavenly_gold_clouds') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <defs>
          <radialGradient id={`${uid}-heaven-halo`} cx="50%" cy="32%" r="44%">
            <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.62" />
            <stop offset="42%" stopColor="#d6c087" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#1e170a" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${uid}-heaven-cloud`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#b59d6b" stopOpacity="0.46" />
            <stop offset="58%" stopColor="#5c4928" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#1a1308" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${uid}-heaven-dark`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#1c1409" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#1c1409" stopOpacity="0" />
          </radialGradient>
        </defs>
        {/* Central warm celestial sunlit halo */}
        <ellipse cx="960" cy="360" rx="680" ry="420" fill={`url(#${uid}-heaven-halo)`} />
        {/* Layered volumetric cloud banks on left & right */}
        <ellipse cx="220" cy="240" rx="460" ry="280" fill={`url(#${uid}-heaven-cloud)`} />
        <ellipse cx="1680" cy="260" rx="480" ry="300" fill={`url(#${uid}-heaven-cloud)`} />
        <ellipse cx="340" cy="760" rx="520" ry="320" fill={`url(#${uid}-heaven-cloud)`} />
        <ellipse cx="1600" cy="780" rx="540" ry="340" fill={`url(#${uid}-heaven-cloud)`} />
        <ellipse cx="140" cy="960" rx="460" ry="260" fill={`url(#${uid}-heaven-dark)`} />
        <ellipse cx="1780" cy="960" rx="480" ry="260" fill={`url(#${uid}-heaven-dark)`} />
        <ellipse cx="960" cy="980" rx="760" ry="220" fill={`url(#${uid}-heaven-dark)`} opacity="0.65" />
      </svg>
    );
  }
  if (preset === 'celestial_amber_clouds') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <defs>
          <radialGradient id={`${uid}-amber-sun`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fef3c7" stopOpacity="0.86" />
            <stop offset="35%" stopColor="#f59e0b" stopOpacity="0.46" />
            <stop offset="100%" stopColor="#1e3a5f" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${uid}-blue-cloud`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#5d7c9c" stopOpacity="0.62" />
            <stop offset="60%" stopColor="#1c3554" stopOpacity="0.52" />
            <stop offset="100%" stopColor="#091526" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${uid}-warm-cloud`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fb923c" stopOpacity="0.58" />
            <stop offset="55%" stopColor="#9a3412" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#0b1829" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${uid}-water-shimmer`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#1e3a5f" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#07111e" stopOpacity="0.85" />
          </linearGradient>
        </defs>
        {/* Warm golden sun behind upper clouds */}
        <ellipse cx="1140" cy="210" rx="520" ry="340" fill={`url(#${uid}-amber-sun)`} />
        {/* Shimmering calm water horizon in lower center */}
        <rect x="340" y="640" width="1240" height="440" fill={`url(#${uid}-water-shimmer)`} />
        <g stroke="#bae6fd" strokeOpacity="0.26" strokeWidth="2.5">
          <line x1="680" y1="730" x2="1240" y2="730" />
          <line x1="560" y1="790" x2="1360" y2="790" />
          <line x1="620" y1="855" x2="1280" y2="855" />
          <line x1="500" y1="925" x2="1420" y2="925" />
        </g>
        {/* Towering cumulus cloud banks left & right */}
        <ellipse cx="210" cy="540" rx="470" ry="440" fill={`url(#${uid}-blue-cloud)`} />
        <ellipse cx="480" cy="280" rx="380" ry="300" fill={`url(#${uid}-blue-cloud)`} />
        <ellipse cx="1710" cy="520" rx="470" ry="450" fill={`url(#${uid}-blue-cloud)`} />
        <ellipse cx="1560" cy="790" rx="450" ry="320" fill={`url(#${uid}-warm-cloud)`} />
        <ellipse cx="430" cy="820" rx="340" ry="260" fill={`url(#${uid}-warm-cloud)`} opacity="0.72" />
        {/* Warm floating ember particles */}
        <g fill="#fed7aa">
          <circle cx="320" cy="420" r="4.5" opacity="0.85" />
          <circle cx="510" cy="610" r="3.5" opacity="0.75" />
          <circle cx="740" cy="310" r="3" opacity="0.7" />
          <circle cx="1390" cy="370" r="4" opacity="0.82" />
          <circle cx="1580" cy="760" r="6" opacity="0.92" fill="#fb923c" />
          <circle cx="1670" cy="640" r="3.5" opacity="0.78" />
          <circle cx="1450" cy="890" r="4" opacity="0.8" />
          <circle cx="280" cy="850" r="4.5" opacity="0.78" />
        </g>
      </svg>
    );
  }
  if (preset === 'twilight_magenta_sky') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}-mag-streak`} x1="0%" y1="0%" x2="100%" y2="28%">
            <stop offset="0%" stopColor="#fbcfe8" stopOpacity="0.42" />
            <stop offset="50%" stopColor="#f472b6" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#a855f7" stopOpacity="0.06" />
          </linearGradient>
          <linearGradient id={`${uid}-mag-cloud-dark`} x1="0%" y1="0%" x2="100%" y2="40%">
            <stop offset="0%" stopColor="#831843" stopOpacity="0.34" />
            <stop offset="60%" stopColor="#6b21a8" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#3b0764" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* Diagonal sweeping sunset cloud streaks */}
        <path d="M-80,180 C440,90 980,290 2000,110 L2000,320 C1120,440 520,250 -80,380 Z" fill={`url(#${uid}-mag-streak)`} />
        <path d="M-80,460 C560,340 1220,540 2000,400 L2000,590 C1240,680 540,510 -80,620 Z" fill={`url(#${uid}-mag-cloud-dark)`} />
        <path d="M-80,680 C500,620 1160,760 2000,660 L2000,820 C1200,870 460,760 -80,820 Z" fill={`url(#${uid}-mag-streak)`} opacity="0.65" />
        {/* Distant calm twilight hillside horizon silhouette */}
        <path d="M0,1010 Q420,975 840,992 T1640,956 L1920,932 L1920,1080 L0,1080 Z" fill="#2e1042" opacity="0.82" />
        <path d="M0,1045 Q620,1020 1220,1034 T1920,994 L1920,1080 L0,1080 Z" fill="#1b0729" opacity="0.88" />
      </svg>
    );
  }
  if (preset === 'cathedral_arch_gold') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}-cath-gold`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.68" />
            <stop offset="55%" stopColor="#D97706" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#78350F" stopOpacity="0.06" />
          </linearGradient>
        </defs>
        <g fill="none" stroke={`url(#${uid}-cath-gold)`} strokeWidth="3">
          <path d="M 380 1080 L 380 460 Q 380 110 960 64 Q 1540 110 1540 460 L 1540 1080" />
          <path d="M 460 1080 L 460 480 Q 460 180 960 132 Q 1460 180 1460 480 L 1460 1080" opacity="0.65" />
          <path d="M 140 1080 L 140 430 Q 140 160 420 96" opacity="0.4" />
          <path d="M 1780 1080 L 1780 430 Q 1780 160 1500 96" opacity="0.4" />
          <circle cx="960" cy="240" r="88" opacity="0.42" />
          <polygon points="960,172 1028,240 960,308 892,240" opacity="0.48" />
        </g>
        <line x1="960" y1="0" x2="960" y2="128" stroke="#FDE68A" strokeOpacity="0.42" strokeWidth="2" />
      </svg>
    );
  }
  if (preset === 'topo_relief_sage') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <g fill="none" stroke="#86EFAC" strokeWidth="2.2">
          <path d="M-80,260 C280,140 520,380 900,250 C1300,110 1580,310 2000,170" opacity="0.28" />
          <path d="M-80,320 C300,200 540,440 920,310 C1320,170 1600,370 2000,230" opacity="0.22" />
          <path d="M-80,820 C340,680 680,940 1120,760 C1480,610 1720,830 2000,700" opacity="0.32" />
          <path d="M-80,890 C360,750 700,1010 1140,830 C1500,680 1740,900 2000,770" opacity="0.24" />
          <path d="M-80,960 C380,820 720,1080 1160,900 C1520,750 1760,970 2000,840" opacity="0.18" />
        </g>
        <rect x="64" y="56" width="1792" height="968" fill="none" stroke="#BBF7D0" strokeOpacity="0.18" strokeWidth="2" />
        <rect x="64" y="56" width="220" height="8" fill="#4ADE80" opacity="0.72" />
      </svg>
    );
  }
  if (preset === 'bauhaus_warm_sand') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <circle cx="1720" cy="180" r="290" fill="#C2410C" opacity="0.14" />
        <path d="M 0 1080 L 0 740 A 340 340 0 0 1 340 1080 Z" fill="#0F766E" opacity="0.14" />
        <rect x="78" y="68" width="1764" height="944" fill="none" stroke="#18181B" strokeOpacity="0.18" strokeWidth="2.5" />
        <line x1="78" y1="138" x2="1842" y2="138" stroke="#18181B" strokeOpacity="0.14" strokeWidth="1.5" />
        <rect x="78" y="68" width="28" height="70" fill="#C2410C" opacity="0.82" />
        <rect x="1760" y="960" width="82" height="52" fill="#18181B" opacity="0.78" />
      </svg>
    );
  }
  if (preset === 'kinetic_vinyl_noir') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <g fill="none" stroke="#E4E4E7">
          <circle cx="960" cy="540" r="760" strokeWidth="1.5" opacity="0.1" />
          <circle cx="960" cy="540" r="640" strokeWidth="1.5" opacity="0.13" />
          <circle cx="960" cy="540" r="520" strokeWidth="2" opacity="0.16" />
          <circle cx="960" cy="540" r="400" strokeWidth="1.5" opacity="0.13" />
          <circle cx="960" cy="540" r="280" strokeWidth="1.2" opacity="0.1" />
        </g>
        <path d="M 0 1080 L 420 1080 L 0 660 Z" fill="#F43F5E" opacity="0.18" />
        <rect x="92" y="88" width="110" height="6" fill="#F43F5E" opacity="0.88" />
        <rect x="1718" y="986" width="110" height="6" fill="#E4E4E7" opacity="0.65" />
      </svg>
    );
  }
  if (preset === 'aurora_jade_silk') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}-jade-ribbon`} x1="0%" y1="0%" x2="100%" y2="60%">
            <stop offset="0%" stopColor="#2DD4BF" stopOpacity="0.42" />
            <stop offset="50%" stopColor="#10B981" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#0F766E" stopOpacity="0.04" />
          </linearGradient>
        </defs>
        <path d="M-120,260 C380,60 880,440 1440,220 C1680,125 1840,180 2040,120 L2040,380 C1620,460 1280,260 860,460 C460,640 140,420 -120,520 Z" fill={`url(#${uid}-jade-ribbon)`} />
        <path d="M-120,760 C420,580 940,940 1480,720 C1720,625 1860,680 2040,620 L2040,920 C1580,1020 1180,820 740,980 C360,1100 100,920 -120,980 Z" fill={`url(#${uid}-jade-ribbon)`} opacity="0.72" />
        <path d="M-120,260 C380,60 880,440 1440,220 C1680,125 1840,180 2040,120" fill="none" stroke="#99F6E4" strokeOpacity="0.4" strokeWidth="2.5" />
      </svg>
    );
  }
  if (preset === 'stained_glass_prism') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <polygon points="0,0 560,0 240,560 0,420" fill="#2563EB" opacity="0.28" />
        <polygon points="560,0 1120,0 820,320 240,560" fill="#7C3AED" opacity="0.18" />
        <polygon points="1360,0 1920,0 1920,480 1540,360" fill="#D97706" opacity="0.26" />
        <polygon points="0,680 420,1080 0,1080" fill="#BE123C" opacity="0.32" />
        <polygon points="1460,1080 1920,560 1920,1080" fill="#0891B2" opacity="0.28" />
        <g stroke="#FDE68A" strokeOpacity="0.24" strokeWidth="2" fill="none">
          <line x1="560" y1="0" x2="240" y2="560" />
          <line x1="1540" y1="360" x2="1920" y2="480" />
          <line x1="0" y1="680" x2="420" y2="1080" />
          <line x1="1460" y1="1080" x2="1920" y2="560" />
        </g>
      </svg>
    );
  }
  if (preset === 'desert_dunes_copper') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <defs>
          <radialGradient id={`${uid}-dune-moon`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FEF3C7" stopOpacity="0.72" />
            <stop offset="45%" stopColor="#F59E0B" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#3D1C16" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="1440" cy="240" r="240" fill={`url(#${uid}-dune-moon)`} />
        <circle cx="1440" cy="240" r="64" fill="#FEF3C7" opacity="0.65" />
        <path d="M0,780 Q460,640 960,760 T1920,690 L1920,1080 L0,1080 Z" fill="#9A3412" opacity="0.58" />
        <path d="M0,870 Q520,760 1080,865 T1920,810 L1920,1080 L0,1080 Z" fill="#6B210B" opacity="0.74" />
        <path d="M0,960 Q640,890 1280,960 T1920,925 L1920,1080 L0,1080 Z" fill="#2A0E06" opacity="0.9" />
        <path d="M0,780 Q460,640 960,760 T1920,690" fill="none" stroke="#FDBA74" strokeOpacity="0.45" strokeWidth="2.5" />
      </svg>
    );
  }
  if (preset === 'nordic_frost_minimal') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <polygon points="0,0 640,0 380,1080 0,1080" fill="#FFFFFF" opacity="0.52" />
        <polygon points="1540,0 1920,0 1920,1080 1320,1080" fill="#94A3B8" opacity="0.16" />
        <rect x="72" y="64" width="1776" height="952" fill="none" stroke="#0F172A" strokeOpacity="0.14" strokeWidth="2" />
        <rect x="72" y="64" width="160" height="8" fill="#2563EB" opacity="0.82" />
        <line x1="640" y1="0" x2="380" y2="1080" stroke="#0F172A" strokeOpacity="0.1" strokeWidth="2" />
      </svg>
    );
  }
  if (preset === 'cyber_grid_cobalt') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <g stroke="#38BDF8" fill="none">
          <line x1="0" y1="680" x2="1920" y2="680" strokeWidth="2.5" strokeOpacity="0.5" />
          <line x1="0" y1="740" x2="1920" y2="740" strokeWidth="1.8" strokeOpacity="0.36" />
          <line x1="0" y1="820" x2="1920" y2="820" strokeWidth="1.6" strokeOpacity="0.3" />
          <line x1="0" y1="930" x2="1920" y2="930" strokeWidth="1.5" strokeOpacity="0.24" />
          <line x1="960" y1="680" x2="960" y2="1080" strokeWidth="1.8" strokeOpacity="0.36" />
          <line x1="760" y1="680" x2="480" y2="1080" strokeWidth="1.6" strokeOpacity="0.32" />
          <line x1="560" y1="680" x2="40" y2="1080" strokeWidth="1.5" strokeOpacity="0.26" />
          <line x1="1160" y1="680" x2="1440" y2="1080" strokeWidth="1.6" strokeOpacity="0.32" />
          <line x1="1360" y1="680" x2="1880" y2="1080" strokeWidth="1.5" strokeOpacity="0.26" />
        </g>
        <rect x="84" y="72" width="140" height="6" fill="#38BDF8" opacity="0.85" />
        <rect x="1696" y="72" width="140" height="6" fill="#818CF8" opacity="0.85" />
      </svg>
    );
  }
  if (preset === 'olive_parchment_cross') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <g stroke="#D9F99D" fill="none">
          <line x1="340" y1="0" x2="340" y2="1080" strokeWidth="2.5" strokeOpacity="0.22" />
          <line x1="0" y1="340" x2="1920" y2="340" strokeWidth="2.5" strokeOpacity="0.2" />
          <rect x="84" y="76" width="1752" height="928" strokeWidth="2" strokeOpacity="0.16" />
        </g>
        <circle cx="340" cy="340" r="14" fill="#D9F99D" opacity="0.4" />
        <polygon points="1540,1080 1920,760 1920,1080" fill="#365314" opacity="0.42" />
      </svg>
    );
  }
  if (preset === 'solar_eclipse_obsidian') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <defs>
          <radialGradient id={`${uid}-eclipse-corona`} cx="50%" cy="50%" r="50%">
            <stop offset="68%" stopColor="#020203" stopOpacity="1" />
            <stop offset="76%" stopColor="#FEF08A" stopOpacity="0.86" />
            <stop offset="84%" stopColor="#F59E0B" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#020203" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="960" cy="540" r="460" fill={`url(#${uid}-eclipse-corona)`} />
        <circle cx="960" cy="540" r="326" fill="#030305" />
        <circle cx="960" cy="540" r="330" fill="none" stroke="#FEF9C3" strokeOpacity="0.72" strokeWidth="2.5" />
      </svg>
    );
  }
  if (preset === 'coral_horizon_bloom') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}-coral-wave`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.34" />
            <stop offset="50%" stopColor="#FB7185" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#A855F7" stopOpacity="0.18" />
          </linearGradient>
        </defs>
        <path d="M-80,720 C420,560 980,860 2000,620 L2000,1080 L-80,1080 Z" fill={`url(#${uid}-coral-wave)`} />
        <path d="M-80,860 C520,740 1120,960 2000,790 L2000,1080 L-80,1080 Z" fill="#4A1032" opacity="0.56" />
        <circle cx="1520" cy="240" r="190" fill="#FED7AA" opacity="0.16" />
      </svg>
    );
  }
  if (preset === 'neon_midnight') {
    return (
      <svg
        viewBox="0 0 1920 1080"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`${uid}-neon-glow-core`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.85" />
            <stop offset="50%" stopColor="#1d4ed8" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#091b4c" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="960" cy="540" rx="720" ry="420" fill={`url(#${uid}-neon-glow-core)`} />
        <circle cx="960" cy="540" r="540" fill="none" stroke="#60a5fa" strokeWidth="3" opacity="0.45" />
        <circle cx="960" cy="540" r="380" fill="none" stroke="#38bdf8" strokeWidth="2" opacity="0.55" />
        <path d="M0,540 L1920,540" stroke="#38bdf8" strokeWidth="2" opacity="0.35" />
        <path d="M960,0 L960,1080" stroke="#38bdf8" strokeWidth="2" opacity="0.35" />
      </svg>
    );
  }

  if (preset === 'paint_crimson') {
    return (
      <svg
        viewBox="0 0 1920 1080"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`${uid}-tema1-wash`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#e11d48" stopOpacity="0.82" />
            <stop offset="55%" stopColor="#e11d48" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#e11d48" stopOpacity="0" />
          </radialGradient>
        </defs>
        {/* Bottom-left paint wash & splatter */}
        <g opacity="0.9">
          <ellipse cx="140" cy="960" rx="430" ry="330" fill={`url(#${uid}-tema1-wash)`} />
          <circle cx="95" cy="860" r="85" fill="#fb7185" opacity="0.75" />
          <circle cx="240" cy="980" r="110" fill="#be123c" opacity="0.82" />
          <circle cx="340" cy="1020" r="42" fill="#f43f5e" opacity="0.78" />
          <circle cx="185" cy="740" r="24" fill="#f43f5e" opacity="0.7" />
          <circle cx="275" cy="790" r="14" fill="#fda4af" opacity="0.75" />
          <circle cx="430" cy="950" r="18" fill="#fb7185" opacity="0.65" />
          <circle cx="150" cy="650" r="9" fill="#f43f5e" opacity="0.6" />
          <circle cx="65" cy="690" r="55" fill="#090210" opacity="0.85" />
          <circle cx="310" cy="895" r="38" fill="#0d0314" opacity="0.78" />
        </g>
        {/* Top-right paint wash & splatter */}
        <g opacity="0.92">
          <ellipse cx="1760" cy="130" rx="440" ry="320" fill={`url(#${uid}-tema1-wash)`} />
          <circle cx="1790" cy="120" r="95" fill="#f43f5e" opacity="0.78" />
          <circle cx="1640" cy="70" r="78" fill="#be123c" opacity="0.82" />
          <circle cx="1490" cy="175" r="46" fill="#f43f5e" opacity="0.8" />
          <circle cx="1395" cy="130" r="16" fill="#fb7185" opacity="0.72" />
          <circle cx="1620" cy="365" r="28" fill="#f43f5e" opacity="0.75" />
          <circle cx="1775" cy="325" r="18" fill="#fda4af" opacity="0.7" />
          <circle cx="1550" cy="260" r="12" fill="#f43f5e" opacity="0.65" />
          <circle cx="1850" cy="215" r="54" fill="#0a0210" opacity="0.82" />
          <circle cx="1560" cy="90" r="34" fill="#0c0212" opacity="0.78" />
        </g>
        {/* Subtle dark ink blotches near edges keeping center clean */}
        <circle cx="380" cy="220" r="95" fill="#06010a" opacity="0.58" />
        <circle cx="1540" cy="860" r="120" fill="#06010a" opacity="0.62" />
      </svg>
    );
  }

  if (preset === 'bokeh_violet' || preset === 'bokeh_teal' || preset === 'bokeh_amber') {
    const orbs =
      preset === 'bokeh_violet'
        ? [
            { cx: 240, cy: 180, r: 220, c: '#d946ef', o: 0.28 },
            { cx: 1580, cy: 680, r: 210, c: '#ec4899', o: 0.36 },
            { cx: 1410, cy: 760, r: 150, c: '#f472b6', o: 0.34 },
            { cx: 1710, cy: 840, r: 165, c: '#c026d3', o: 0.3 },
            { cx: 1820, cy: 480, r: 140, c: '#e879f9', o: 0.25 },
            { cx: 460, cy: 890, r: 160, c: '#9333ea', o: 0.24 },
            { cx: 1120, cy: 220, r: 130, c: '#a855f7', o: 0.2 },
          ]
        : preset === 'bokeh_teal'
        ? [
            { cx: 340, cy: 760, r: 280, c: '#10b981', o: 0.4 },
            { cx: 880, cy: 520, r: 300, c: '#0ea5e9', o: 0.34 },
            { cx: 1220, cy: 440, r: 270, c: '#2563eb', o: 0.38 },
            { cx: 1760, cy: 140, r: 240, c: '#3b82f6', o: 0.34 },
            { cx: 610, cy: 360, r: 210, c: '#0284c7', o: 0.28 },
          ]
        : [
            { cx: 1280, cy: 780, r: 125, c: '#fbbf24', o: 0.4 },
            { cx: 1480, cy: 860, r: 110, c: '#f59e0b', o: 0.44 },
            { cx: 1160, cy: 540, r: 90, c: '#fcd34d', o: 0.34 },
            { cx: 1660, cy: 580, r: 100, c: '#d97706', o: 0.38 },
            { cx: 1810, cy: 790, r: 95, c: '#f59e0b', o: 0.4 },
            { cx: 520, cy: 310, r: 85, c: '#fbbf24', o: 0.28 },
            { cx: 380, cy: 240, r: 70, c: '#d97706', o: 0.3 },
            { cx: 820, cy: 840, r: 78, c: '#fbbf24', o: 0.32 },
          ];
    return (
      <svg
        viewBox="0 0 1920 1080"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      >
        <defs>
          {orbs.map((orb, i) => (
            <radialGradient key={i} id={`${uid}-bokeh-${preset}-${i}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={orb.c} stopOpacity={orb.o} />
              <stop offset="55%" stopColor={orb.c} stopOpacity={Number((orb.o * 0.65).toFixed(2))} />
              <stop offset="85%" stopColor={orb.c} stopOpacity={Number((orb.o * 0.2).toFixed(2))} />
              <stop offset="100%" stopColor={orb.c} stopOpacity="0" />
            </radialGradient>
          ))}
        </defs>
        {orbs.map((orb, i) => (
          <circle
            key={i}
            cx={orb.cx}
            cy={orb.cy}
            r={Math.round(orb.r * 1.32)}
            fill={`url(#${uid}-bokeh-${preset}-${i})`}
          />
        ))}
      </svg>
    );
  }

  if (preset === 'ruby_shards') {
    return (
      <svg
        viewBox="0 0 1920 1080"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${uid}-ruby-ribbon-a`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fecdd3" stopOpacity="0.85" />
            <stop offset="45%" stopColor="#e11d48" stopOpacity="0.68" />
            <stop offset="100%" stopColor="#4c0519" stopOpacity="0.1" />
          </linearGradient>
          <linearGradient id={`${uid}-ruby-ribbon-b`} x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffe4e6" stopOpacity="0.9" />
            <stop offset="40%" stopColor="#be123c" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#1f0209" stopOpacity="0.08" />
          </linearGradient>
        </defs>
        {/* Top-left folded crimson shards */}
        <path d="M-40,420 L410,-40 L520,-40 L260,320 L-40,560 Z" fill={`url(#${uid}-ruby-ribbon-a)`} opacity="0.62" />
        <path d="M-40,180 L280,-30 L760,-30 L210,360 L-40,340 Z" fill={`url(#${uid}-ruby-ribbon-b)`} opacity="0.45" />
        <path d="M120,-30 L920,-30 L340,260 Z" fill="none" stroke="#fda4af" strokeWidth="2.5" opacity="0.45" />
        {/* Bottom-right sweeping ruby ribbons */}
        <path d="M680,1110 L1950,360 L1950,510 L1140,1110 Z" fill={`url(#${uid}-ruby-ribbon-b)`} opacity="0.7" />
        <path d="M1080,1110 L1960,180 L1960,360 L1320,1110 Z" fill={`url(#${uid}-ruby-ribbon-a)`} opacity="0.62" />
        <path d="M320,1110 L1960,540 L1960,640 L620,1110 Z" fill={`url(#${uid}-ruby-ribbon-a)`} opacity="0.42" />
        <path d="M880,1110 L1940,390" stroke="#ffe4e6" strokeWidth="3" opacity="0.55" />
        <path d="M1380,1110 L1940,560" stroke="#fb7185" strokeWidth="2" opacity="0.5" />
      </svg>
    );
  }

  if (preset === 'midnight_gold_dust') {
    const specs = [
      { cx: 240, cy: 190, r: 9, o: 0.6 },
      { cx: 480, cy: 120, r: 5, o: 0.75 },
      { cx: 960, cy: 140, r: 14, o: 0.45 },
      { cx: 1450, cy: 190, r: 7, o: 0.7 },
      { cx: 1710, cy: 260, r: 12, o: 0.5 },
      { cx: 190, cy: 860, r: 11, o: 0.55 },
      { cx: 610, cy: 920, r: 6, o: 0.7 },
      { cx: 1320, cy: 900, r: 13, o: 0.48 },
      { cx: 1640, cy: 840, r: 8, o: 0.68 },
      { cx: 1810, cy: 620, r: 5, o: 0.65 },
    ];
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <defs>
          <radialGradient id={`${uid}-gold-cathedral-beam`} cx="50%" cy="10%" r="75%">
            <stop offset="0%" stopColor="#fef08a" stopOpacity="0.45" />
            <stop offset="50%" stopColor="#ca8a04" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#070816" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="960" cy="180" rx="820" ry="440" fill={`url(#${uid}-gold-cathedral-beam)`} />
        {specs.map((s, idx) => (
          <circle key={idx} cx={s.cx} cy={s.cy} r={s.r} fill="#fef08a" opacity={s.o} />
        ))}
      </svg>
    );
  }

  if (preset === 'celestial_cyan') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <defs>
          <radialGradient id={`${uid}-celestial-halo`} cx="50%" cy="46%" r="50%">
            <stop offset="0%" stopColor="#a5f3fc" stopOpacity="0.65" />
            <stop offset="48%" stopColor="#06b6d4" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#020817" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="960" cy="495" rx="760" ry="430" fill={`url(#${uid}-celestial-halo)`} />
        <circle cx="960" cy="540" r="460" fill="none" stroke="#67e8f9" strokeWidth="2.5" opacity="0.4" />
        <circle cx="960" cy="540" r="320" fill="none" stroke="#22d3ee" strokeWidth="1.8" opacity="0.5" />
      </svg>
    );
  }

  if (preset === 'obsidian_prism') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}-prism-violet`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#a855f7" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.08" />
          </linearGradient>
          <linearGradient id={`${uid}-prism-cyan`} x1="100%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#a855f7" stopOpacity="0.08" />
          </linearGradient>
        </defs>
        <polygon points="-40,360 440,-40 620,-40 120,440" fill={`url(#${uid}-prism-violet)`} opacity="0.58" />
        <polygon points="1220,1120 1960,460 1960,680 1480,1120" fill={`url(#${uid}-prism-cyan)`} opacity="0.62" />
        <line x1="0" y1="310" x2="510" y2="-30" stroke="#e9d5ff" strokeWidth="2" opacity="0.55" />
        <line x1="1380" y1="1110" x2="1950" y2="590" stroke="#a5f3fc" strokeWidth="2" opacity="0.55" />
      </svg>
    );
  }

  if (preset === 'arctic_silver') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <line x1="0" y1="180" x2="1920" y2="920" stroke="#cbd5e1" strokeWidth="1.5" opacity="0.18" />
        <line x1="1920" y1="120" x2="0" y2="960" stroke="#94a3b8" strokeWidth="1.5" opacity="0.16" />
        <circle cx="960" cy="540" r="620" fill="none" stroke="#e2e8f0" strokeWidth="1.5" opacity="0.14" />
      </svg>
    );
  }

  if (preset === 'amber_sunset') {
    return (
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <defs>
          <radialGradient id={`${uid}-sunset-arc`} cx="50%" cy="100%" r="65%">
            <stop offset="0%" stopColor="#fde047" stopOpacity="0.62" />
            <stop offset="45%" stopColor="#ea580c" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#0b0714" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="960" cy="1060" rx="1080" ry="380" fill={`url(#${uid}-sunset-arc)`} />
      </svg>
    );
  }

  return null;
}

function getTextAnimationClass(anim?: TextEntranceAnimation, fallbackTransition?: TypographyConfig['transition']): string {
  if (anim && anim !== 'none') {
    if (anim === 'fade') return 'ew-transition-fade';
    return `ew-anim-${anim}`;
  }
  if (anim === 'none') return '';
  if (fallbackTransition === 'fade') return 'ew-transition-fade';
  if (fallbackTransition === 'slide') return 'ew-transition-slide';
  if (fallbackTransition === 'zoom') return 'ew-transition-zoom';
  return '';
}

interface SlideCanvasProps {
  slide?: SlideContent | null;
  peerSlides?: SlideContent[];
  nextSlideText?: string | null;
  fallbackBackgroundUrl?: string;
  fallbackBackgroundType?: 'image' | 'video' | 'color' | 'motion';
  fallbackMotionPreset?: MotionBackdropPreset;
  fallbackMotionConfig?: Partial<MotionEngineConfig>;
  fallbackCustomMotionPalette?: MotionPalette;
  fallbackBackgroundColor?: string;
  typography: TypographyConfig;
  bibleTypography?: BibleTypographyConfig;
  logoConfig?: LogoScreenConfig;
  animationNonce?: number;
  animateBackdrop?: boolean;
  motionPaused?: boolean;
  thumbnailMode?: boolean;
  lowSpecMode?: boolean;
  isBlackScreen?: boolean;
  isClearScreen?: boolean;
  isLogoScreen?: boolean;
  isEmergencyScreen?: boolean;
  churchName?: string;
  emergencyMessage?: string;
  alertMessage?: string;
  alertVisible?: boolean;
  scale?: number; // Scale factor relative to virtual design stage
  designResolution?: string; // Canonical Live Output coordinate resolution (e.g., 1920x1080, 1280x720, 4:3)
  className?: string;
  activeMediaUrl?: string | null;
  activeMediaType?: 'video' | 'audio' | 'image' | 'youtube' | null;
  youtubeVideoId?: string | null;
  activeMediaSeekSec?: number | null;
  activeMediaSeekNonce?: number;
  activeMediaRate?: number;
  activeMediaLoop?: boolean;
  mediaIsPlaying?: boolean;
  mediaVolume?: number;
  consoleMonitorMode?: boolean;
}

export const SlideCanvas = React.memo(function SlideCanvas({
  slide,
  peerSlides,
  nextSlideText,
  fallbackBackgroundUrl,
  fallbackBackgroundType = 'image',
  fallbackMotionPreset = 'none',
  fallbackMotionConfig,
  fallbackCustomMotionPalette,
  fallbackBackgroundColor,
  typography,
  bibleTypography,
  logoConfig,
  animationNonce = 0,
  animateBackdrop,
  motionPaused = false,
  thumbnailMode = false,
  lowSpecMode = false,
  isBlackScreen = false,
  isClearScreen = false,
  isLogoScreen = false,
  isEmergencyScreen = false,
  churchName = 'Gereja Kristen Modern',
  emergencyMessage = '',
  alertMessage = '',
  alertVisible = false,
  scale = 1,
  designResolution = '1920x1080',
  className = '',
  activeMediaUrl,
  activeMediaType,
  youtubeVideoId,
  activeMediaSeekSec = null,
  activeMediaSeekNonce = 0,
  activeMediaRate = 1,
  activeMediaLoop = false,
  mediaIsPlaying = true,
  mediaVolume = 1,
  consoleMonitorMode = false,
}: SlideCanvasProps) {
  const svgUid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const canvasRef = React.useRef<HTMLDivElement | null>(null);
  const safeAreaRef = React.useRef<HTMLDivElement | null>(null);
  const fitInnerRef = React.useRef<HTMLDivElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const ytStreamVideoRef = React.useRef<HTMLVideoElement | null>(null);
  const youtubeIframeRef = React.useRef<HTMLIFrameElement | null>(null);
  const lastSeekNonceRef = React.useRef<number>(0);
  const lastAutoSeekAtRef = React.useRef<number>(0);
  const pendingVideoSyncRef = React.useRef<{ sec: number; ts: number; isPlaying: boolean; rate: number } | null>(null);
  const ytPlayerReadyRef = React.useRef<boolean>(false);
  const ytCurrentTimeRef = React.useRef<number>(0);
  const ytPlayerStateRef = React.useRef<number>(-1);
  const pendingSeekTargetRef = React.useRef<{ sec: number; ts: number } | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [recoveredBlobUrl, setRecoveredBlobUrl] = useState<string | null>(null);
  const [ytDirectStreamUrl, setYtDirectStreamUrl] = useState<string | null>(null);
  const [ytUseStandardDomain, setYtUseStandardDomain] = useState(false);
  const [measuredBox, setMeasuredBox] = useState<{ width: number; height: number } | null>(null);
  const [fontRevision, setFontRevision] = useState(0);
  const [domFitScale, setDomFitScale] = useState(1);
  const [mirrorRegistryRev, setMirrorRegistryRev] = useState(0);
  const [audioHost, setAudioHost] = useState<MediaAudioHost>('projector');
  const [audioSinkId, setAudioSinkId] = useState<string>(() => getSavedAudioSinkId());
  const domFitPassesRef = React.useRef(0);
  const designDims = useMemo(() => resolveDesignResolution(designResolution), [designResolution]);

  React.useEffect(() => {
    if (isBlackScreen || thumbnailMode) return;
    const el = canvasRef.current;
    if (!el || typeof window === 'undefined') return;
    let rafId = 0;
    const updateSizeNow = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      if (w > 0 && h > 0) {
        setMeasuredBox((prev) =>
          prev && prev.width === w && prev.height === h ? prev : { width: w, height: h }
        );
      }
    };
    const scheduleUpdate = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateSizeNow();
      });
    };
    updateSizeNow();
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(scheduleUpdate);
      observer.observe(el);
      return () => {
        if (rafId) window.cancelAnimationFrame(rafId);
        observer.disconnect();
      };
    }
    window.addEventListener('resize', scheduleUpdate);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [isBlackScreen, thumbnailMode]);

  React.useEffect(() => {
    if (thumbnailMode) return;
    const unsub = subscribeFontMetricsChange(() => {
      setFontRevision((v) => v + 1);
    });
    const ownerDoc = canvasRef.current?.ownerDocument;
    void ensureFontLoaded(typography.fontFamily, typography.fontWeight, ownerDoc);
    if (bibleTypography?.fontFamily) {
      void ensureFontLoaded(bibleTypography.fontFamily, bibleTypography.fontWeight ?? 700, ownerDoc);
    }
    return unsub;
  }, [
    thumbnailMode,
    typography.fontFamily,
    typography.fontWeight,
    bibleTypography?.fontFamily,
    bibleTypography?.fontWeight,
  ]);

  const resolvedYoutubeId =
    activeMediaType === 'youtube'
      ? youtubeVideoId || (activeMediaUrl ? extractYouTubeVideoId(activeMediaUrl) : null)
      : null;
  const isYoutubeLive = Boolean(activeMediaType === 'youtube' && resolvedYoutubeId);
  const activeSyncKey = useMemo(
    () =>
      isYoutubeLive && resolvedYoutubeId
        ? buildMediaSyncKey('youtube', resolvedYoutubeId)
        : activeMediaType === 'video' && activeMediaUrl
        ? buildMediaSyncKey('video', activeMediaUrl)
        : '',
    [isYoutubeLive, resolvedYoutubeId, activeMediaType, activeMediaUrl]
  );

  // Subscribe to same-window Preview <video> mirror registry when rendered as Console Live mini-monitor
  React.useEffect(() => {
    if (!consoleMonitorMode || !activeSyncKey) return;
    setMirrorRegistryRev((v) => v + 1);
    return subscribeLiveVideoMirrorSource(() => {
      setMirrorRegistryRev((v) => v + 1);
    });
  }, [consoleMonitorMode, activeSyncKey]);

  const sameWindowMirrorVideo = useMemo(() => {
    if (!consoleMonitorMode || !activeSyncKey) return null;
    void mirrorRegistryRev;
    return getLiveVideoMirrorSource(activeSyncKey);
  }, [consoleMonitorMode, activeSyncKey, mirrorRegistryRev]);

  // Keep local audioHost synchronized with Preview/Console ownership
  React.useEffect(() => {
    if (!activeSyncKey) return;
    setAudioHost(getMediaAudioHost(activeSyncKey));
  }, [activeSyncKey]);

  const isScriptureSlide = Boolean(
    slide &&
      !slide.isVisualSlide &&
      (slide.sectionType === 'scripture' ||
        (Boolean(slide.reference) &&
          slide.sectionType !== 'sermon' &&
          slide.sectionType !== 'announcement' &&
          slide.sectionType !== 'roster' &&
          slide.sectionType !== 'prayer'))
  );
  const resolvedBibleTyp: BibleTypographyConfig = useMemo(
    () => ({ ...DEFAULT_BIBLE_TYPOGRAPHY, ...(bibleTypography || {}) }),
    [bibleTypography]
  );
  const resolvedLogoCfg: LogoScreenConfig = useMemo(
    () => ({
      ...DEFAULT_LOGO_CONFIG,
      title: churchName || DEFAULT_LOGO_CONFIG.title,
      ...(logoConfig || {}),
    }),
    [churchName, logoConfig]
  );

  const rawBgType =
    activeMediaUrl && activeMediaType === 'video'
      ? 'video'
      : isScriptureSlide && resolvedBibleTyp.backgroundType
      ? resolvedBibleTyp.backgroundType
      : slide?.backgroundType || fallbackBackgroundType;

  const rawMotionPreset: MotionBackdropPreset =
    rawBgType === 'motion'
      ? (isScriptureSlide && resolvedBibleTyp.motionPreset && resolvedBibleTyp.motionPreset !== 'none'
          ? resolvedBibleTyp.motionPreset
          : slide?.motionPreset && slide.motionPreset !== 'none'
          ? slide.motionPreset
          : fallbackMotionPreset && fallbackMotionPreset !== 'none'
          ? fallbackMotionPreset
          : 'fire_rays')
      : 'none';

  const rawBgUrl =
    activeMediaUrl && activeMediaType !== 'audio' && !isYoutubeLive
      ? activeMediaUrl
      : isScriptureSlide && resolvedBibleTyp.backgroundUrl && resolvedBibleTyp.backgroundType !== 'motion' && resolvedBibleTyp.backgroundType !== 'color'
      ? resolvedBibleTyp.backgroundUrl
      : slide?.backgroundUrl ||
        fallbackBackgroundUrl ||
        '/src/assets/images/bg_worship_light_rays_1795844114752.jpg';

  const resolvedPersistentBgUrl = useResolvedMediaUrl(rawBgUrl);
  const resolvedLogoImgUrl = useResolvedMediaUrl(resolvedLogoCfg.logoImageUrl);
  const resolvedLogoBgUrl = useResolvedMediaUrl(resolvedLogoCfg.backgroundUrl);

  const bgUrl = isPersistentMediaRef(rawBgUrl) ? resolvedPersistentBgUrl || '' : rawBgUrl;
  const bgType = rawBgType;

  const isRoutedVideo = Boolean(activeMediaUrl && activeMediaType === 'video');
  const effectiveVideoUrl = recoveredBlobUrl || bgUrl;

  React.useEffect(() => {
    setImgFailed(false);
    setRecoveredBlobUrl(null);
  }, [bgUrl]);

  // Reset YouTube fallback state whenever active YouTube video changes
  React.useEffect(() => {
    ytPlayerReadyRef.current = false;
    ytCurrentTimeRef.current = 0;
    ytPlayerStateRef.current = -1;
    pendingSeekTargetRef.current =
      activeMediaSeekSec != null && activeMediaSeekSec > 0
        ? { sec: activeMediaSeekSec, ts: Date.now() }
        : null;
    setYtDirectStreamUrl(null);
    setYtUseStandardDomain(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedYoutubeId]);

  const triggerYoutubeStreamFallback = React.useCallback(async () => {
    if (!resolvedYoutubeId) return;
    try {
      const res = await api.getYouTubeStream(resolvedYoutubeId);
      if (res.streamUrl) {
        setYtDirectStreamUrl(res.streamUrl);
      }
    } catch {
      // Keep iframe if no mirror stream is reachable
    }
  }, [resolvedYoutubeId]);

  // Proactively recover local File/Blob into same-window ObjectURL when cross-window blob: fails or in projector popup
  React.useEffect(() => {
    if (bgType !== 'video' || !bgUrl || !bgUrl.startsWith('blob:')) return;
    let cancelled = false;
    const vid = videoRef.current;
    // If rendered inside another window or video fails to start, request Blob over BroadcastChannel
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      if (vid && vid.readyState === 0) {
        void requestLocalMediaBlobUrl(bgUrl).then((localUrl) => {
          if (!cancelled && localUrl) setRecoveredBlobUrl(localUrl);
        });
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [bgType, bgUrl]);

  const routedVideoEffectivePlaying = Boolean(
    mediaIsPlaying && !isBlackScreen && !isLogoScreen && !isEmergencyScreen
  );
  // Single-source audio guard: if Console owns audio (or mini-monitor volume is 0), Projector video stays muted
  const routedVideoShouldMute =
    !isRoutedVideo || mediaVolume <= 0.01 || consoleMonitorMode || audioHost === 'console';

  React.useEffect(() => {
    const vid = videoRef.current;
    if (!vid || bgType !== 'video') return;
    if (isRoutedVideo) {
      vid.volume = Math.min(1, Math.max(0, mediaVolume));
      vid.muted = routedVideoShouldMute;
      vid.playbackRate = Math.min(2, Math.max(0.5, activeMediaRate || 1));
      vid.loop = Boolean(activeMediaLoop);
      if (!routedVideoShouldMute) {
        void applyAudioSinkSafe(vid, audioSinkId);
      }
      if (routedVideoEffectivePlaying) {
        void vid.play().catch((err) => {
          const isAutoplayBlock = (err as { name?: string })?.name === 'NotAllowedError';
          vid.muted = true;
          void vid.play().catch(() => {});
          if (isAutoplayBlock && !routedVideoShouldMute && activeSyncKey) {
            postMediaSyncMessage({ type: 'audio_blocked', mediaKey: activeSyncKey, host: 'projector' });
          }
        });
      } else {
        vid.pause();
      }
    } else {
      vid.muted = true;
      void vid.play().catch(() => {});
    }
  }, [
    activeSyncKey,
    audioSinkId,
    bgType,
    effectiveVideoUrl,
    isRoutedVideo,
    routedVideoEffectivePlaying,
    routedVideoShouldMute,
    mediaVolume,
    activeMediaRate,
    activeMediaLoop,
  ]);

  // Auto-recover Projector audio pipeline when Bluetooth speaker connects/disconnects
  React.useEffect(() => {
    if (thumbnailMode || consoleMonitorMode || !isRoutedVideo) return;
    return subscribeAudioDeviceChanges(() => {
      const vid = videoRef.current;
      if (!vid) return;
      void recoverMediaElementAudio(vid, {
        shouldPlay: routedVideoEffectivePlaying,
        volume: mediaVolume,
        muted: routedVideoShouldMute,
        preferredSinkId: audioSinkId,
        forceResetSink: !routedVideoShouldMute,
      }).then((res) => {
        if (res === 'autoplay_blocked' && !routedVideoShouldMute && activeSyncKey) {
          postMediaSyncMessage({ type: 'audio_blocked', mediaKey: activeSyncKey, host: 'projector' });
        }
      });
    }, 450);
  }, [
    activeSyncKey,
    audioSinkId,
    consoleMonitorMode,
    isRoutedVideo,
    mediaVolume,
    routedVideoEffectivePlaying,
    routedVideoShouldMute,
    thumbnailMode,
  ]);

  // Apply operator seek updates to routed video
  React.useEffect(() => {
    const targetVideo = isYoutubeLive && ytDirectStreamUrl ? ytStreamVideoRef.current : videoRef.current;
    if (!targetVideo || (!isRoutedVideo && !(isYoutubeLive && ytDirectStreamUrl))) return;
    if (activeMediaSeekSec != null && activeMediaSeekNonce !== lastSeekNonceRef.current) {
      lastSeekNonceRef.current = activeMediaSeekNonce;
      const targetSec = Math.max(0, activeMediaSeekSec);
      if (targetVideo.readyState < 1) {
        pendingVideoSyncRef.current = {
          sec: targetSec,
          ts: Date.now(),
          isPlaying: routedVideoEffectivePlaying,
          rate: activeMediaRate || 1,
        };
        return;
      }
      try {
        targetVideo.currentTime = targetSec;
        lastAutoSeekAtRef.current = performance.now();
      } catch {
        // Ignore seek errors before metadata is loaded
      }
    }
  }, [
    activeMediaRate,
    activeMediaSeekNonce,
    activeMediaSeekSec,
    isRoutedVideo,
    isYoutubeLive,
    routedVideoEffectivePlaying,
    ytDirectStreamUrl,
  ]);

  const youtubeEffectivePlaying = Boolean(
    mediaIsPlaying && !isBlackScreen && !isLogoScreen && !isEmergencyScreen
  );
  const youtubeShouldMute = mediaVolume <= 0.01 || consoleMonitorMode || audioHost === 'console';

  // Keep direct YouTube MP4 fallback <video> synced with operator playback controls
  React.useEffect(() => {
    const vid = ytStreamVideoRef.current;
    if (!vid || !isYoutubeLive || !ytDirectStreamUrl) return;
    vid.volume = Math.min(1, Math.max(0, mediaVolume));
    vid.muted = youtubeShouldMute;
    vid.playbackRate = Math.min(2, Math.max(0.5, activeMediaRate || 1));
    vid.loop = Boolean(activeMediaLoop);
    if (!youtubeShouldMute) {
      void applyAudioSinkSafe(vid, audioSinkId);
    }
    if (youtubeEffectivePlaying) {
      void vid.play().catch((err) => {
        const isAutoplayBlock = (err as { name?: string })?.name === 'NotAllowedError';
        vid.muted = true;
        void vid.play().catch(() => {});
        if (isAutoplayBlock && !youtubeShouldMute && activeSyncKey) {
          postMediaSyncMessage({ type: 'audio_blocked', mediaKey: activeSyncKey, host: 'projector' });
        }
      });
    } else {
      vid.pause();
    }
  }, [
    activeSyncKey,
    audioSinkId,
    isYoutubeLive,
    ytDirectStreamUrl,
    youtubeEffectivePlaying,
    youtubeShouldMute,
    mediaVolume,
    activeMediaRate,
    activeMediaLoop,
  ]);

  // Memoize YouTube embed URL ONLY on videoId/loop/domain so play/pause/volume never reloads the video!
  // Always boot with muted: true so browser autoplay never stalls on boot; syncYoutubeControls unmutes via postMessage once ready.
  const youtubeEmbedSrc = useMemo(() => {
    if (!resolvedYoutubeId) return '';
    return buildYouTubeEmbedUrl(resolvedYoutubeId, {
      autoplay: true,
      muted: true,
      loop: activeMediaLoop,
      controls: false,
      useStandardDomain: ytUseStandardDomain,
    });
  }, [resolvedYoutubeId, activeMediaLoop, ytUseStandardDomain]);

  const syncYoutubeControls = React.useCallback(() => {
    const frame = youtubeIframeRef.current;
    if (!frame || !isYoutubeLive || ytDirectStreamUrl) return;
    const volPct = youtubeShouldMute ? 0 : Math.round(Math.min(1, Math.max(0, mediaVolume)) * 100);
    if (volPct <= 1) {
      sendYouTubePlayerCommand(frame, 'mute');
      sendYouTubePlayerCommand(frame, 'setVolume', [0]);
    } else {
      sendYouTubePlayerCommand(frame, 'unMute');
      sendYouTubePlayerCommand(frame, 'setVolume', [volPct]);
    }
    sendYouTubePlayerCommand(frame, 'setPlaybackRate', [Math.min(2, Math.max(0.5, activeMediaRate || 1))]);
    if (youtubeEffectivePlaying) {
      sendYouTubePlayerCommand(frame, 'playVideo');
    } else {
      sendYouTubePlayerCommand(frame, 'pauseVideo');
    }
  }, [isYoutubeLive, ytDirectStreamUrl, youtubeEffectivePlaying, youtubeShouldMute, mediaVolume, activeMediaRate]);

  React.useEffect(() => {
    syncYoutubeControls();
  }, [syncYoutubeControls]);

  React.useEffect(() => {
    if (!isYoutubeLive || ytDirectStreamUrl || !youtubeIframeRef.current) return;
    if (activeMediaSeekSec != null && activeMediaSeekNonce !== lastSeekNonceRef.current) {
      lastSeekNonceRef.current = activeMediaSeekNonce;
      pendingSeekTargetRef.current = { sec: Math.max(0, activeMediaSeekSec), ts: Date.now() };
      sendYouTubePlayerCommand(youtubeIframeRef.current, 'seekTo', [Math.max(0, activeMediaSeekSec), true]);
    }
  }, [isYoutubeLive, ytDirectStreamUrl, activeMediaSeekSec, activeMediaSeekNonce]);

  // Listen to lockstep sync, audio_host, and audio_sink messages from Preview (with anti-thrash drift correction!)
  React.useEffect(() => {
    if (thumbnailMode || !activeSyncKey) return;
    return subscribeMediaSyncMessages((msg) => {
      if (msg.type === 'audio_sink') {
        setAudioSinkId(msg.sinkId || 'default');
        return;
      }
      if (msg.type === 'stop') {
        if (msg.mediaKey && msg.mediaKey !== activeSyncKey) return;
        pendingVideoSyncRef.current = null;
        if (videoRef.current) {
          videoRef.current.pause();
          try {
            videoRef.current.currentTime = 0;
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
        if (youtubeIframeRef.current) {
          sendYouTubePlayerCommand(youtubeIframeRef.current, 'pauseVideo');
          sendYouTubePlayerCommand(youtubeIframeRef.current, 'stopVideo');
        }
        return;
      }

      if (msg.mediaKey !== activeSyncKey) return;

      if (msg.type === 'audio_host') {
        setAudioHost(msg.host);
        if (msg.sinkId) setAudioSinkId(msg.sinkId);
        return;
      }

      if (msg.type === 'query_live_time') {
        if (consoleMonitorMode) return;
        const cur = isYoutubeLive
          ? ytDirectStreamUrl && ytStreamVideoRef.current
            ? ytStreamVideoRef.current.currentTime
            : ytCurrentTimeRef.current
          : videoRef.current?.currentTime || 0;
        postMediaSyncMessage({
          type: 'live_time_report',
          mediaKey: activeSyncKey,
          currentTime: cur,
          isPlaying: Boolean(mediaIsPlaying),
          ts: Date.now(),
        });
        return;
      }

      if (msg.type === 'sync') {
        if (msg.audioHost) {
          setAudioHost(msg.audioHost);
        }
        // Console Live mini-monitor uses zero-decode canvas mirror when Preview <video> is mounted
        if (consoleMonitorMode && sameWindowMirrorVideo) {
          return;
        }
        const targetSec = Math.max(0, msg.currentTime + (msg.isPlaying ? (Date.now() - msg.ts) / 1000 : 0));
        const shouldPlay = Boolean(msg.isPlaying && !isBlackScreen && !isLogoScreen && !isEmergencyScreen);

        const applyVideoDriftSync = (vid: HTMLVideoElement) => {
          if (vid.loop !== msg.loop) vid.loop = msg.loop;
          const decision = computeDriftSyncAction({
            currentTime: vid.currentTime,
            targetTime: targetSec,
            baseRate: msg.playbackRate,
            isSeeking: vid.seeking,
            readyState: vid.readyState,
            forceSeek: msg.forceSeek,
            lastAutoSeekAtMs: lastAutoSeekAtRef.current,
            nowMs: performance.now(),
          });

          if (decision.action === 'defer') {
            pendingVideoSyncRef.current = {
              sec: msg.currentTime,
              ts: msg.ts,
              isPlaying: shouldPlay,
              rate: msg.playbackRate,
            };
          } else if (decision.action === 'seek') {
            pendingVideoSyncRef.current = null;
            if (Math.abs(vid.playbackRate - decision.rate) > 0.01) vid.playbackRate = decision.rate;
            try {
              vid.currentTime = decision.targetTime;
              lastAutoSeekAtRef.current = performance.now();
            } catch {
              // Ignore seek before metadata
            }
          } else if (decision.action === 'nudge_rate') {
            if (Math.abs(vid.playbackRate - decision.rate) > 0.01) vid.playbackRate = decision.rate;
          } else if (Math.abs(vid.playbackRate - decision.rate) > 0.01) {
            vid.playbackRate = decision.rate;
          }

          if (shouldPlay && vid.paused) {
            void vid.play().catch((err) => {
              const isAutoplayBlock = (err as { name?: string })?.name === 'NotAllowedError';
              vid.muted = true;
              void vid.play().catch(() => {});
              if (isAutoplayBlock && !consoleMonitorMode && mediaVolume > 0.01 && activeSyncKey) {
                postMediaSyncMessage({ type: 'audio_blocked', mediaKey: activeSyncKey, host: 'projector' });
              }
            });
          } else if (!shouldPlay && !vid.paused) {
            vid.pause();
          }
        };

        if (isYoutubeLive) {
          if (ytDirectStreamUrl && ytStreamVideoRef.current) {
            applyVideoDriftSync(ytStreamVideoRef.current);
          } else {
            pendingSeekTargetRef.current = { sec: msg.currentTime, ts: msg.ts };
            const frame = youtubeIframeRef.current;
            if (frame && ytPlayerReadyRef.current) {
              if (msg.forceSeek || Math.abs(ytCurrentTimeRef.current - targetSec) > 0.75) {
                ytCurrentTimeRef.current = targetSec;
                sendYouTubePlayerCommand(frame, 'seekTo', [targetSec, true]);
              }
              if (shouldPlay && ytPlayerStateRef.current !== 1) {
                sendYouTubePlayerCommand(frame, 'playVideo');
              } else if (!shouldPlay && ytPlayerStateRef.current === 1) {
                sendYouTubePlayerCommand(frame, 'pauseVideo');
              }
            }
          }
        } else if (isRoutedVideo && videoRef.current) {
          applyVideoDriftSync(videoRef.current);
        }
      }
    });
  }, [
    activeSyncKey,
    consoleMonitorMode,
    isBlackScreen,
    isEmergencyScreen,
    isLogoScreen,
    isRoutedVideo,
    isYoutubeLive,
    mediaIsPlaying,
    mediaVolume,
    sameWindowMirrorVideo,
    thumbnailMode,
    ytDirectStreamUrl,
  ]);

  // Listen for YouTube onReady / infoDelivery / onError + reliable listening handshake loop
  React.useEffect(() => {
    if (!isYoutubeLive || !resolvedYoutubeId || ytDirectStreamUrl) return;

    const sendHandshake = () => {
      const frame = youtubeIframeRef.current;
      if (!frame?.contentWindow) return;
      try {
        frame.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*');
      } catch {
        // Ignore timing error
      }
    };

    const handshakeInterval = window.setInterval(() => {
      if (ytPlayerReadyRef.current) {
        window.clearInterval(handshakeInterval);
        return;
      }
      sendHandshake();
    }, 300);

    const onMessage = (ev: MessageEvent) => {
      if (typeof ev.origin !== 'string' || !ev.origin.includes('youtube')) return;
      // Ignore messages coming from a different iframe (e.g. Preview iframe)
      if (youtubeIframeRef.current?.contentWindow && ev.source !== youtubeIframeRef.current.contentWindow) {
        return;
      }
      let data: {
        event?: string;
        info?: number | { currentTime?: number; playerState?: number };
      } | null = null;
      try {
        data = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
      } catch {
        return;
      }
      if (!data) return;

      const justBecameReady = !ytPlayerReadyRef.current && (data.event === 'onReady' || data.event === 'infoDelivery');
      if (data.event === 'onReady' || data.event === 'infoDelivery') {
        ytPlayerReadyRef.current = true;
      }

      if (justBecameReady) {
        syncYoutubeControls();
        if (pendingSeekTargetRef.current && youtubeIframeRef.current) {
          const { sec, ts } = pendingSeekTargetRef.current;
          const adjusted = Math.max(0, sec + (mediaIsPlaying ? (Date.now() - ts) / 1000 : 0));
          ytCurrentTimeRef.current = adjusted;
          sendYouTubePlayerCommand(youtubeIframeRef.current, 'seekTo', [adjusted, true]);
          pendingSeekTargetRef.current = null;
        }
        if (activeSyncKey) {
          postMediaSyncMessage({ type: 'query_preview_time', mediaKey: activeSyncKey });
        }
      }

      if (data.event === 'infoDelivery' && data.info && typeof data.info === 'object') {
        if (typeof data.info.currentTime === 'number' && Number.isFinite(data.info.currentTime)) {
          ytCurrentTimeRef.current = data.info.currentTime;
        }
        if (typeof data.info.playerState === 'number') {
          ytPlayerStateRef.current = data.info.playerState;
        }
      }

      if (data.event === 'onError') {
        const code = typeof data.info === 'number' ? data.info : 0;
        if (!ytUseStandardDomain && code !== 101 && code !== 150) {
          setYtUseStandardDomain(true);
        } else {
          void triggerYoutubeStreamFallback();
        }
      }
    };
    const popupWin = canvasRef.current?.ownerDocument?.defaultView;
    const messageTargets: Window[] = [window];
    if (popupWin && popupWin !== window && typeof popupWin.addEventListener === 'function') {
      messageTargets.push(popupWin);
    }
    messageTargets.forEach((targetWin) => targetWin.addEventListener('message', onMessage));

    // On Tauri custom protocol/tauri.localhost where YouTube embed frequently errors silently (153),
    // automatically check direct MP4 fallback if iframe player does not become ready within 4.5s.
    const isTauriOrigin =
      typeof window !== 'undefined' &&
      (window.location.protocol === 'tauri:' ||
        window.location.protocol === 'file:' ||
        window.location.hostname === 'tauri.localhost' ||
        window.location.hostname.endsWith('.tauri.localhost'));
    const readyTimer = isTauriOrigin
      ? window.setTimeout(() => {
          if (!ytPlayerReadyRef.current) {
            void triggerYoutubeStreamFallback();
          }
        }, 4500)
      : null;

    return () => {
      window.clearInterval(handshakeInterval);
      messageTargets.forEach((targetWin) => targetWin.removeEventListener('message', onMessage));
      if (readyTimer) window.clearTimeout(readyTimer);
    };
  }, [
    activeSyncKey,
    isYoutubeLive,
    mediaIsPlaying,
    resolvedYoutubeId,
    syncYoutubeControls,
    triggerYoutubeStreamFallback,
    ytDirectStreamUrl,
    ytUseStandardDomain,
  ]);

  const applyCase = (val: string) => applyTextTransform(val, typography);

  const isRosterSlide = useMemo(() => looksLikeRosterSlide(slide), [slide]);
  const isPrayerOrStructuredSlide = useMemo(
    () =>
      !isRosterSlide &&
      (isStructuredScheduleSlide(slide) ||
        Boolean(slide?.slideTitle?.trim()) ||
        Boolean(slide?.slideSubtitle?.trim())),
    [slide, isRosterSlide]
  );
  const parsedRoster = useMemo(
    () => (isRosterSlide && slide ? parseRosterContent(slide.text || '', slide.label || '') : null),
    [isRosterSlide, slide]
  );

  // Never split Jadwal Pelayanan (roster) or structured Doa/Pengumuman slides into progressive single-line lyric mode
  const isTwoWordsProgressive =
    typography.displayMode === 'two_words_progressive' && !isRosterSlide && !isStructuredScheduleSlide(slide);
  const isProgressiveDualLine =
    typography.displayMode === 'progressive' && !isRosterSlide && !isStructuredScheduleSlide(slide);

  const twoWordsData = useMemo(() => {
    if (!slide || !isTwoWordsProgressive) return { activeLines: [] as string[], previewLines: [] as string[] };
    const rawActive =
      slide.lines && slide.lines.length > 0
        ? slide.lines.slice(0, 2)
        : (slide.text || '')
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean)
            .slice(0, 2);

    const rawNextSource = slide.nextLinePreview || nextSlideText || '';
    const rawPreview = rawNextSource
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 2);

    return {
      activeLines: rawActive.map(applyCase),
      previewLines: rawPreview.map(applyCase),
    };
  }, [slide, isTwoWordsProgressive, nextSlideText, typography.uppercaseLyrics]);

  const progressivePair = useMemo(() => {
    if (!slide) return { activeLine: '', previewLine: '' };
    const firstLine = (slide.text || slide.lines?.[0] || '').split('\n')[0]?.trim() || '';
    const explicitNext = slide.nextLinePreview?.trim() || '';
    const fallbackSecondFromSlide =
      !explicitNext && slide.lines && slide.lines.length > 1 ? slide.lines[1]?.trim() || '' : '';
    const fallbackFromNextSlide =
      !explicitNext && !fallbackSecondFromSlide && nextSlideText
        ? nextSlideText.split('\n')[0]?.trim() || ''
        : '';

    const rawNext = explicitNext || fallbackSecondFromSlide || fallbackFromNextSlide;
    const previewLine = rawNext && rawNext !== firstLine ? rawNext : '';

    return {
      activeLine: applyCase(firstLine),
      previewLine: applyCase(previewLine),
    };
  }, [slide, nextSlideText, typography.uppercaseLyrics]);

  const displayText = useMemo(() => {
    if (!slide) return '';
    if (isTwoWordsProgressive) {
      return twoWordsData.activeLines.join('\n');
    }
    if (isProgressiveDualLine) {
      return progressivePair.activeLine;
    }
    return applyCase(slide.text || '');
  }, [slide, isTwoWordsProgressive, twoWordsData.activeLines, isProgressiveDualLine, progressivePair.activeLine, typography.uppercaseLyrics, typography.textTransform]);

  const isFillMode =
    typography.autoFitMode === 'fit_screen' ||
    typography.autoFitMode === 'fit_width' ||
    typography.autoFitMode === 'fit_height' ||
    typography.textScalingMode === 'fill' ||
    Boolean(typography.autoFitFullScreen);
  const isConsistentMode =
    typography.textScalingMode === 'consistent' || typography.autoFitMode === 'fit_stanza';

  const lockedSizeTarget = isFillMode
    ? null
    : typography.manualFontSize && typography.manualFontSize > 0
    ? Math.min(300, Math.max(24, typography.manualFontSize))
    : typography.lockFontSize ||
      isConsistentMode ||
      typography.textScalingMode === 'fixed' ||
      typography.textScalingMode === 'shrink'
    ? Math.min(300, Math.max(24, typography.maxFontSize))
    : null;

  const layout = useMemo(() => {
    const effectiveTyp: TypographyConfig = isTwoWordsProgressive
      ? {
          ...typography,
          maxFontSize: lockedSizeTarget ?? (isFillMode ? 300 : Math.min(300, typography.maxFontSize)),
          minFontSize: Math.max(24, Math.min(typography.minFontSize, 40)),
          safeAreaPaddingPct: Math.min(typography.safeAreaPaddingPct ?? 4, 6),
        }
      : isProgressiveDualLine
      ? {
          ...typography,
          maxFontSize: lockedSizeTarget ?? Math.min(300, typography.maxFontSize),
          minFontSize: Math.max(24, Math.min(typography.minFontSize, 40)),
          safeAreaPaddingPct: Math.min(typography.safeAreaPaddingPct ?? 4, 6),
        }
      : {
          ...typography,
          maxFontSize: Math.min(300, Math.max(24, typography.maxFontSize || 84)),
          manualFontSize: lockedSizeTarget,
        };

    const getPeerText = (peer: SlideContent) => {
      if (isTwoWordsProgressive) {
        const lines =
          peer.lines && peer.lines.length > 0
            ? peer.lines.slice(0, 2)
            : (peer.text || '')
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean)
                .slice(0, 2);
        return lines.map(applyCase).join('\n');
      }
      if (isProgressiveDualLine) {
        return applyCase((peer.text || peer.lines?.[0] || '').split('\n')[0]?.trim() || '');
      }
      return applyCase(peer.text || '');
    };

    const hasProgressivePreview = isTwoWordsProgressive
      ? twoWordsData.previewLines.length > 0
      : isProgressiveDualLine
      ? Boolean(progressivePair.previewLine)
      : false;

    return computeSlideAwareLayout(
      displayText,
      slide,
      peerSlides,
      getPeerText,
      effectiveTyp,
      designDims.width,
      designDims.height,
      { hasProgressivePreview, alertVisible }
    );
  }, [
    displayText,
    slide,
    peerSlides,
    typography,
    isFillMode,
    isTwoWordsProgressive,
    isProgressiveDualLine,
    twoWordsData.previewLines.length,
    progressivePair.previewLine,
    lockedSizeTarget,
    designDims.width,
    designDims.height,
    alertVisible,
    fontRevision,
  ]);

  const twoLineGroupLayout = useMemo(() => {
    if (!isProgressiveDualLine) return null;
    return computeTwoLineGroupLayout(
      progressivePair.activeLine,
      progressivePair.previewLine,
      {
        ...typography,
        maxFontSize: lockedSizeTarget ?? Math.min(300, typography.maxFontSize),
        minFontSize: Math.max(24, Math.min(typography.minFontSize ?? 36, 40)),
        safeAreaPaddingPct: Math.min(typography.safeAreaPaddingPct ?? 4, 6),
        manualFontSize: lockedSizeTarget,
      },
      designDims.width,
      designDims.height,
      layout.fontSize,
      alertVisible
    );
  }, [
    isProgressiveDualLine,
    progressivePair.activeLine,
    progressivePair.previewLine,
    typography,
    lockedSizeTarget,
    designDims.width,
    designDims.height,
    layout.fontSize,
    alertVisible,
    fontRevision,
  ]);

  const effectiveScale = thumbnailMode
    ? scale
    : measuredBox
    ? Math.max(0.06, Math.min(measuredBox.width / designDims.width, measuredBox.height / designDims.height))
    : scale;
  const textScale = thumbnailMode ? effectiveScale : effectiveScale * domFitScale;
  const docLowSpec =
    typeof document !== 'undefined' && document.documentElement.classList.contains('gw-low-spec');
  const shouldAnimateBackdrop = (animateBackdrop ?? !thumbnailMode) && !lowSpecMode && !docLowSpec;

  const scaledFontPx = Math.max(6.5, Number((layout.fontSize * textScale).toFixed(2)));
  const scaledTwoLinePx = twoLineGroupLayout
    ? Math.max(6.5, Number((twoLineGroupLayout.fontSize * textScale).toFixed(2)))
    : scaledFontPx;
  const safePadPct =
    isProgressiveDualLine || isTwoWordsProgressive
      ? Math.min(typography.safeAreaPaddingPct ?? 4, 6)
      : typography.safeAreaPaddingPct ?? 4;

  const justifyContent =
    typography.verticalAlign === 'top'
      ? 'flex-start'
      : typography.verticalAlign === 'bottom'
      ? 'flex-end'
      : 'center';

  const textAlign = typography.textAlign || 'center';

  const transitionClass = getTextAnimationClass(typography.textAnimation, typography.transition);
  const rawAnimMs = typography.textAnimationSpeedMs ?? typography.transitionDurationMs ?? 540;
  const isExpressiveAnim = Boolean(
    typography.textAnimation && typography.textAnimation !== 'none' && typography.textAnimation !== 'fade'
  );
  const animDurationMs = Math.max(isExpressiveAnim ? 520 : 180, Math.min(1800, rawAnimMs));
  const motionStyle = typography.motionLyricStyle || 'standard';
  const isKineticMotionLyric =
    !isScriptureSlide &&
    !isRosterSlide &&
    !isPrayerOrStructuredSlide &&
    !isTwoWordsProgressive &&
    !isProgressiveDualLine &&
    motionStyle !== 'standard';

  const bibleLayout = useMemo(() => {
    if (!isScriptureSlide || !slide) return null;
    return computeBibleSlideLayout(
      slide,
      peerSlides,
      resolvedBibleTyp,
      designDims.width,
      designDims.height,
      alertVisible
    );
  }, [
    isScriptureSlide,
    slide,
    peerSlides,
    resolvedBibleTyp,
    designDims.width,
    designDims.height,
    alertVisible,
    fontRevision,
  ]);

  const domFitSignature = [
    slide?.id || '',
    displayText,
    slide?.slideTitle || '',
    slide?.slideSubtitle || '',
    slide?.reference || '',
    layout.fontSize,
    twoLineGroupLayout?.fontSize || 0,
    bibleLayout?.fontSize || 0,
    typography.fontFamily,
    typography.fontWeight,
    typography.manualFontSize ?? '',
    typography.maxFontSize,
    typography.titleFontSize ?? '',
    typography.subtitleFontSize ?? '',
    typography.textScalingMode || '',
    typography.autoFitMode || '',
    typography.textEffect || '',
    typography.motionLyricStyle || '',
    typography.displayMode,
    typography.textAlign || '',
    typography.titleUppercase === false ? '0' : '1',
    typography.maxWidthPct ?? 100,
    typography.safeAreaPaddingPct,
    typography.lineHeight ?? 1.15,
    typography.lineSpacingPx ?? 0,
    typography.letterSpacingEm ?? 0,
    typography.textAnimation || '',
    alertVisible ? 1 : 0,
    measuredBox?.width || 0,
    measuredBox?.height || 0,
    designDims.width,
    designDims.height,
    fontRevision,
  ].join('|');

  React.useLayoutEffect(() => {
    domFitPassesRef.current = 0;
    setDomFitScale((prev) => (prev === 1 ? prev : 1));
  }, [domFitSignature]);

  React.useLayoutEffect(() => {
    if (
      thumbnailMode ||
      isBlackScreen ||
      isClearScreen ||
      isLogoScreen ||
      isEmergencyScreen ||
      !slide
    ) {
      return;
    }
    const safeEl = safeAreaRef.current;
    const innerEl = fitInnerRef.current;
    if (!safeEl || !innerEl || typeof window === 'undefined') return;
    const cs = window.getComputedStyle(safeEl);
    const padL = parseFloat(cs.paddingLeft) || 0;
    const padR = parseFloat(cs.paddingRight) || 0;
    const padT = parseFloat(cs.paddingTop) || 0;
    const padB = parseFloat(cs.paddingBottom) || 0;
    const availW = Math.max(36, safeEl.clientWidth - padL - padR);
    const availH = Math.max(28, safeEl.clientHeight - padT - padB);

    const frameEl = innerEl.querySelector<HTMLElement>('[data-text-frame="true"]');
    const usedW = Math.max(innerEl.scrollWidth, frameEl ? frameEl.scrollWidth : 0);
    const usedH = Math.max(innerEl.scrollHeight, frameEl ? frameEl.scrollHeight : 0);
    const frameWOverflow = frameEl ? frameEl.scrollWidth > frameEl.clientWidth + 2 : false;
    const safeWOverflow = safeEl.scrollWidth > safeEl.clientWidth + 2;
    const safeHOverflow = safeEl.scrollHeight > safeEl.clientHeight + 2;

    if (
      (usedW > availW + 2 || usedH > availH + 2 || frameWOverflow || safeWOverflow || safeHOverflow) &&
      domFitPassesRef.current < 4
    ) {
      const ratioW = usedW > availW + 2 ? availW / usedW : 1;
      const ratioH = usedH > availH + 2 ? availH / usedH : 1;
      const safeRatioW = safeWOverflow ? safeEl.clientWidth / Math.max(1, safeEl.scrollWidth) : 1;
      const safeRatioH = safeHOverflow ? safeEl.clientHeight / Math.max(1, safeEl.scrollHeight) : 1;
      const frameRatioW =
        frameEl && frameEl.scrollWidth > frameEl.clientWidth + 2
          ? frameEl.clientWidth / Math.max(1, frameEl.scrollWidth)
          : 1;
      const worstRatio = Math.min(ratioW, ratioH, safeRatioW, safeRatioH, frameRatioW);
      const damped = worstRatio < 0.99 ? Math.max(0.24, Math.min(0.98, worstRatio * 0.96)) : 0.96;
      const nextScale = Math.max(0.2, Number((domFitScale * damped).toFixed(4)));
      if (nextScale < domFitScale - 0.004) {
        domFitPassesRef.current += 1;
        setDomFitScale(nextScale);
      }
    }
  }, [
    domFitScale,
    domFitSignature,
    thumbnailMode,
    isBlackScreen,
    isClearScreen,
    isLogoScreen,
    isEmergencyScreen,
    isYoutubeLive,
    slide,
  ]);

  if (isBlackScreen) {
    return (
      <div
        className={`relative w-full h-full bg-black overflow-hidden select-none ${className}`}
        aria-label="Layar Hitam Proyektor"
      />
    );
  }

  const glowIntensity = typography.textGlow ? Math.max(0.1, Math.min(1, typography.textGlowIntensity ?? 0.45)) : 0;
  const glowColorHex = typography.textGlowColor || typography.accentColor || '#A78BFA';
  const textGlowLayer = typography.textGlow
    ? `0 0 ${Math.max(6, Math.round(28 * glowIntensity * textScale))}px ${glowColorHex}, 0 0 ${Math.max(12, Math.round(56 * glowIntensity * textScale))}px ${glowColorHex}`
    : '';
  const baseDropShadow = typography.textShadow
    ? `0 ${Math.max(1, Math.round(5 * textScale))}px ${Math.max(4, Math.round(24 * textScale))}px rgba(0,0,0,0.95), 0 ${Math.max(1, Math.round(2 * textScale))}px ${Math.max(2, Math.round(8 * textScale))}px rgba(0,0,0,0.88)`
    : '';
  const textShadowStyle = [textGlowLayer, baseDropShadow].filter(Boolean).join(', ') || 'none';
  const previewShadowStyle = typography.textShadow
    ? `0 ${Math.max(1, Math.round(3 * textScale))}px ${Math.max(3, Math.round(16 * textScale))}px rgba(0,0,0,0.88)`
    : 'none';
  const outlineWidthPx = Math.max(0.5, Number((6 * textScale).toFixed(2)));
  const textOutlineStyle = typography.textOutline
    ? `${outlineWidthPx}px ${typography.outlineColor}`
    : undefined;
  const textStrokeExtras: React.CSSProperties = typography.textOutline
    ? {
        WebkitTextStroke: textOutlineStyle,
        paintOrder: 'stroke fill',
      }
    : {};
  const hdFontCrispCss: React.CSSProperties = {
    WebkitFontSmoothing: 'antialiased',
    MozOsxFontSmoothing: 'grayscale',
    textRendering: 'geometricPrecision',
    fontSynthesis: 'none',
  };

  const animDelayMs = Math.max(0, Math.min(1200, Math.round(typography.textAnimationDelayMs ?? 0)));
  const animIntensity = Math.max(0.25, Math.min(2.0, typography.textAnimationIntensity ?? 1));
  const animDistPx = Math.max(8, Math.round((typography.textAnimationDistancePx ?? 36) * animIntensity * effectiveScale));
  const animBlurPx = Math.max(0, Number(((typography.textAnimationBlurPx ?? 8) * animIntensity * Math.max(0.35, effectiveScale)).toFixed(1)));
  const animScaleVal = Math.max(0.5, Math.min(1.35, typography.textAnimationScale ?? 0.92));
  const animEaseCss = resolveEasingCss(typography.textAnimationEasing);

  return (
    <div
      ref={canvasRef}
      className={`relative w-full h-full overflow-hidden select-none gw-hd-text ${
        isYoutubeLive
          ? 'bg-black'
          : bgType !== 'color'
          ? 'bg-gradient-to-br from-[#0b1021] via-[#131a35] to-[#080b14]'
          : ''
      } ${className}`}
      style={{
        backgroundColor: isYoutubeLive
          ? '#000000'
          : (isScriptureSlide ? resolvedBibleTyp.backgroundColor : undefined) ||
            slide?.backgroundColor ||
            fallbackBackgroundColor ||
            '#070910',
        ['--ew-anim-ms' as string]: `${animDurationMs}ms`,
        ['--ew-anim-delay' as string]: `${animDelayMs}ms`,
        ['--ew-anim-ease' as string]: animEaseCss,
        ['--ew-anim-dist' as string]: `${animDistPx}px`,
        ['--ew-anim-blur' as string]: `${animBlurPx}px`,
        ['--ew-anim-scale' as string]: `${animScaleVal}`,
      }}
      aria-label={isYoutubeLive ? 'Live YouTube Video Output' : undefined}
    >
      {/* Layer Dasar (Background / Motion Lyric Canvas / Looping Video / YouTube Stream) */}
      {isYoutubeLive && resolvedYoutubeId ? (
        ytDirectStreamUrl ? (
          <video
            ref={ytStreamVideoRef}
            key={ytDirectStreamUrl}
            src={ytDirectStreamUrl}
            autoPlay={youtubeEffectivePlaying}
            loop={Boolean(activeMediaLoop)}
            muted={mediaVolume <= 0.01}
            playsInline
            onLoadedMetadata={(e) => {
              const el = e.currentTarget;
              if (activeMediaSeekSec != null && activeMediaSeekSec > 0) {
                try {
                  el.currentTime = activeMediaSeekSec;
                } catch {
                  // Ignore pre-seek timing
                }
              }
              if (!thumbnailMode && activeSyncKey) {
                postMediaSyncMessage({ type: 'query_preview_time', mediaKey: activeSyncKey });
              }
            }}
            className="absolute inset-0 w-full h-full object-contain bg-black"
          />
        ) : (
          <iframe
            ref={youtubeIframeRef}
            key={`${resolvedYoutubeId}-${ytUseStandardDomain ? 'std' : 'nc'}`}
            src={youtubeEmbedSrc}
            onLoad={() => {
              const frame = youtubeIframeRef.current;
              if (frame?.contentWindow) {
                try {
                  frame.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1 }), '*');
                } catch {
                  // Ignore frame handshake error
                }
              }
              syncYoutubeControls();
            }}
            title="YouTube Live Video"
            allow="autoplay; encrypted-media; picture-in-picture"
            referrerPolicy="strict-origin-when-cross-origin"
            className="absolute inset-0 w-full h-full border-0 pointer-events-none"
          />
        )
      ) : bgType === 'motion' && (rawMotionPreset !== 'none' || Boolean(slide?.customMotionPalette || fallbackCustomMotionPalette)) ? (
        (() => {
          if (isMotionEngine2Preset(rawMotionPreset)) {
            return (
              <MotionCanvasRenderer
                preset={rawMotionPreset}
                config={slide?.motionConfig || fallbackMotionConfig}
                paused={motionPaused || animateBackdrop === false || thumbnailMode}
                lowSpecMode={lowSpecMode || docLowSpec || typography.performanceMode === 'low'}
                thumbnailMode={thumbnailMode}
                monitorMode={!thumbnailMode && scale <= 0.45}
              />
            );
          }
          const customPalette = slide?.customMotionPalette || fallbackCustomMotionPalette;
          const pal =
            customPalette ||
            (rawMotionPreset !== 'none' ? MOTION_PALETTES[rawMotionPreset] : undefined) ||
            MOTION_PALETTES.fire_rays!;
          return (
            <div className="absolute inset-0 overflow-hidden" style={{ background: pal.base }}>
              <div
                className={`absolute -inset-[16%] ${shouldAnimateBackdrop ? 'ew-motion-orb' : ''}`}
                style={{ background: pal.glow1 }}
              />
              {!thumbnailMode && (
                <div
                  className="absolute inset-0"
                  style={{ background: pal.glow2 }}
                />
              )}
              <div
                className={`absolute -inset-[18%] ${shouldAnimateBackdrop && !thumbnailMode ? 'ew-motion-rays' : ''}`}
                style={{ background: pal.ray }}
              />
              {!thumbnailMode && (
                <div
                  className="absolute inset-0"
                  style={{ background: pal.accent }}
                />
              )}
              {!customPalette && renderTemaProceduralArt(rawMotionPreset, svgUid)}
            </div>
          );
        })()
      ) : bgType === 'video' && isRoutedVideo && consoleMonitorMode && sameWindowMirrorVideo ? (
        <VideoMirrorCanvas
          sourceVideo={sameWindowMirrorVideo}
          isPlaying={routedVideoEffectivePlaying}
        />
      ) : bgType === 'video' && effectiveVideoUrl ? (
        <video
          ref={videoRef}
          key={effectiveVideoUrl}
          src={effectiveVideoUrl}
          autoPlay={thumbnailMode ? false : isRoutedVideo ? routedVideoEffectivePlaying : true}
          preload={thumbnailMode ? 'metadata' : 'auto'}
          loop={isRoutedVideo ? Boolean(activeMediaLoop) : true}
          muted={routedVideoShouldMute}
          playsInline
          onLoadedMetadata={(e) => {
            if (!isRoutedVideo) return;
            const el = e.currentTarget;
            el.muted = routedVideoShouldMute;
            el.volume = Math.min(1, Math.max(0, mediaVolume));
            if (!routedVideoShouldMute) {
              void applyAudioSinkSafe(el, audioSinkId);
            }
            const pending = pendingVideoSyncRef.current;
            const targetSec = pending
              ? Math.max(0, pending.sec + (pending.isPlaying ? (Date.now() - pending.ts) / 1000 : 0))
              : activeMediaSeekSec != null && activeMediaSeekSec > 0
              ? activeMediaSeekSec
              : 0;
            pendingVideoSyncRef.current = null;
            if (targetSec > 0.15) {
              try {
                el.currentTime = targetSec;
                lastAutoSeekAtRef.current = performance.now();
              } catch {
                // Ignore pre-seek timing
              }
            }
            if (!routedVideoEffectivePlaying) {
              el.pause();
            }
            if (!thumbnailMode && activeSyncKey) {
              postMediaSyncMessage({ type: 'query_preview_time', mediaKey: activeSyncKey });
            }
          }}
          onError={() => {
            if (bgUrl && bgUrl.startsWith('blob:') && !recoveredBlobUrl) {
              void requestLocalMediaBlobUrl(bgUrl).then((localUrl) => {
                if (localUrl) setRecoveredBlobUrl(localUrl);
              });
            }
          }}
          className={`absolute inset-0 w-full h-full ${isRoutedVideo ? 'object-contain bg-black' : 'object-cover'}`}
        />
      ) : bgType !== 'color' && bgUrl && !imgFailed ? (
        <img
          src={bgUrl}
          alt={slide?.label || 'Latar Ibadah'}
          referrerPolicy="no-referrer"
          loading={thumbnailMode ? 'lazy' : 'eager'}
          decoding="async"
          onError={() => setImgFailed(true)}
          className={`absolute inset-0 w-full h-full ${
            slide?.imageFit === 'contain' || slide?.isVisualSlide
              ? 'object-contain bg-black'
              : 'object-cover'
          }`}
        />
      ) : null}

      {/* Contrast Overlay Scrim (skipped for pure visual presentation slides so PDF/PPTX graphics keep 100% original brightness) */}
      {!((isRoutedVideo || isYoutubeLive) && isClearScreen) &&
        !(slide?.isVisualSlide && !slide?.text?.trim()) &&
        (() => {
          const isDarkLyricInk = !isScriptureSlide && isHexDarkColor(typography.textColor);
          const scrimOpacity = isScriptureSlide
            ? resolvedBibleTyp.backgroundOverlayOpacity ?? 0.44
            : typography.backgroundOverlayOpacity ?? 0.38;
          if (scrimOpacity <= 0.001) return null;
          return (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                backgroundColor: isDarkLyricInk
                  ? `rgba(250, 246, 238, ${Math.min(0.45, scrimOpacity)})`
                  : `rgba(5, 7, 15, ${scrimOpacity})`,
              }}
            />
          );
        })()}

      {/* Layer Tengah: Editable Logo / Emergency Screen OR Foreground Slide Text */}
      {isLogoScreen || isEmergencyScreen ? (
        <div
          className="relative z-10 w-full h-full flex flex-col items-center justify-center p-4 overflow-hidden"
          style={{
            backgroundColor:
              !isEmergencyScreen && resolvedLogoCfg.backgroundColor
                ? resolvedLogoCfg.backgroundColor
                : 'rgba(0, 0, 0, 0.72)',
          }}
        >
          {isLogoScreen && !isEmergencyScreen && resolvedLogoBgUrl && (
            <>
              <img
                src={resolvedLogoBgUrl}
                alt="Latar Logo"
                referrerPolicy="no-referrer"
                decoding="async"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-black/45 pointer-events-none" />
            </>
          )}
          <div className="relative z-10 max-w-[86%] text-center flex flex-col items-center">
            {isLogoScreen && !isEmergencyScreen && resolvedLogoCfg.showLogoImage && resolvedLogoImgUrl && (
              <img
                src={resolvedLogoImgUrl}
                alt={resolvedLogoCfg.title || 'Logo Gereja'}
                referrerPolicy="no-referrer"
                decoding="async"
                className="object-contain drop-shadow-[0_8px_28px_rgba(0,0,0,0.8)]"
                style={{
                  maxHeight: `${Math.max(28, Math.round((resolvedLogoCfg.logoSizePx || 240) * effectiveScale))}px`,
                  maxWidth: `${Math.max(48, Math.round((resolvedLogoCfg.logoSizePx || 240) * 1.8 * effectiveScale))}px`,
                  marginBottom: resolvedLogoCfg.showLogoText ? `${Math.max(4, Math.round(28 * effectiveScale))}px` : 0,
                }}
              />
            )}
            {(isEmergencyScreen || resolvedLogoCfg.showLogoText !== false) && (
              <>
                <p
                  className="font-display font-bold tracking-tight leading-tight whitespace-pre-wrap"
                  style={{
                    color: !isEmergencyScreen && resolvedLogoCfg.textColor ? resolvedLogoCfg.textColor : '#FFFFFF',
                    fontSize: `${Math.max(9, Math.round(78 * effectiveScale))}px`,
                    textShadow: '0 4px 24px rgba(0,0,0,0.9)',
                  }}
                >
                  {isEmergencyScreen && emergencyMessage
                    ? emergencyMessage
                    : resolvedLogoCfg.title || churchName}
                </p>
                {isLogoScreen && !isEmergencyScreen && resolvedLogoCfg.subtitle?.trim() && (
                  <p
                    className="font-sans font-medium text-amber-200/95 tracking-wide whitespace-pre-wrap"
                    style={{
                      marginTop: `${Math.max(3, Math.round(16 * effectiveScale))}px`,
                      fontSize: `${Math.max(6, Math.round(32 * effectiveScale))}px`,
                      textShadow: '0 2px 12px rgba(0,0,0,0.9)',
                    }}
                  >
                    {resolvedLogoCfg.subtitle}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      ) : !isClearScreen && slide ? (
        <div
          ref={safeAreaRef}
          data-slide-safe-area="true"
          className="relative z-10 w-full h-full flex flex-col pointer-events-none"
          style={{
            justifyContent: isScriptureSlide
              ? resolvedBibleTyp.verticalAlign === 'top'
                ? 'flex-start'
                : resolvedBibleTyp.verticalAlign === 'bottom'
                ? 'flex-end'
                : 'center'
              : justifyContent,
            padding: `${isScriptureSlide ? resolvedBibleTyp.safeAreaPaddingPct : safePadPct}%`,
            paddingBottom:
              alertVisible && alertMessage.trim()
                ? `${Math.max(isScriptureSlide ? resolvedBibleTyp.safeAreaPaddingPct : safePadPct, 15)}%`
                : `${isScriptureSlide ? resolvedBibleTyp.safeAreaPaddingPct : safePadPct}%`,
            textAlign: isScriptureSlide ? resolvedBibleTyp.textAlign : textAlign,
          }}
        >
          <div ref={fitInnerRef} className="w-full max-w-full min-w-0 flex flex-col">
          {isRosterSlide && parsedRoster ? (
            /* STRUCTURED JADWAL PELAYANAN / ROSTER PROJECTOR LAYOUT — LARGE, CRISP, ALIGNED COLONS, BOUNDED INSIDE BOX */
            (() => {
              const rosterTitle = slide.slideTitle?.trim() || parsedRoster.heading;
              const rosterSubtitle = slide.slideSubtitle?.trim() || '';
              const rowCount = Math.max(1, parsedRoster.rows.length);
              const useTwoCols = rowCount >= 11;
              const visibleRowSlots = useTwoCols ? Math.ceil(rowCount / 2) : rowCount;
              const maxRoleLen = Math.max(4, ...parsedRoster.rows.map((r) => r.role.length));
              const maxPersonLen = Math.max(4, ...parsedRoster.rows.map((r) => r.person.length));
              const longestRowChars = maxRoleLen + maxPersonLen + 3;

              const resolvedWidthPct = Math.min(100, Math.max(50, typography.maxWidthPct ?? 94));
              const bottomPadPct = alertVisible && alertMessage.trim() ? Math.max(safePadPct, 15) : safePadPct;
              const availDesignW = designDims.width * Math.max(0.5, 1 - (safePadPct * 2) / 100) * (resolvedWidthPct / 100);
              const availDesignH = designDims.height * Math.max(0.45, 1 - (safePadPct + bottomPadPct) / 100) * 0.94;
              const userTarget = typography.manualFontSize || typography.maxFontSize || 124;
              const fontBoost = Math.max(0.55, Math.min(2.35, userTarget / 112));
              const baseTitle = rowCount <= 5 ? 88 : rowCount <= 8 ? 78 : rowCount <= 11 ? 68 : 60;
              const baseRow = rowCount <= 5 ? 68 : rowCount <= 8 ? 58 : rowCount <= 11 ? 50 : 44;
              const rawTitle = typography.titleFontSize
                ? Math.min(240, Math.max(32, typography.titleFontSize))
                : baseTitle * fontBoost;
              const rawSubtitle = typography.subtitleFontSize
                ? Math.min(140, Math.max(20, typography.subtitleFontSize))
                : Math.round(rawTitle * 0.46);
              const rawRow = baseRow * fontBoost;
              const estHeightAtBoost =
                (rosterTitle ? rawTitle * 1.24 + 42 : 0) +
                (rosterSubtitle ? rawSubtitle * 1.3 + 22 : 0) +
                visibleRowSlots * rawRow * 1.28 +
                Math.max(0, visibleRowSlots - 1) * 14 +
                parsedRoster.extraLines.length * rawRow * 1.15;
              const colWidthLimit = useTwoCols ? availDesignW * 0.47 : availDesignW;
              const estWidthAtBoost = longestRowChars * rawRow * 0.62;
              const estTitleWidth = rosterTitle ? rosterTitle.length * rawTitle * 0.64 : 0;
              const estSubtitleWidth = rosterSubtitle ? rosterSubtitle.length * rawSubtitle * 0.56 : 0;
              const clampFactor = Math.min(
                1,
                availDesignH / Math.max(1, estHeightAtBoost),
                colWidthLimit / Math.max(1, estWidthAtBoost),
                availDesignW / Math.max(1, estTitleWidth, estSubtitleWidth)
              );

              const titlePx = Math.max(8, Math.round(rawTitle * clampFactor * textScale));
              const subtitlePx = Math.max(6, Math.round(rawSubtitle * clampFactor * textScale));
              const rowPx = Math.max(6, Math.round(rawRow * clampFactor * textScale));
              const rowGapPx = Math.max(
                2,
                Math.round((rowCount <= 5 ? 20 : rowCount <= 8 ? 16 : rowCount <= 11 ? 12 : 9) * clampFactor * textScale)
              );
              const colGapPx = Math.max(4, Math.round(24 * clampFactor * textScale));
              const resolvedTitleColor =
                typography.titleColor ||
                (typography.textColor && typography.textColor.toUpperCase() !== '#FFFFFF'
                  ? typography.textColor
                  : '#FEF08A');
              const resolvedSubtitleColor = typography.subtitleColor || 'rgba(241, 245, 249, 0.9)';
              const rosterHeaderAlign =
                textAlign === 'left'
                  ? 'items-start text-left'
                  : textAlign === 'right'
                  ? 'items-end text-right'
                  : 'items-center text-center';

              return (
                <div
                  key={`roster-${slide.id}-${slide.text}-${rosterSubtitle}-${typography.textAnimation || typography.transition || 'none'}-${animDurationMs}-${animationNonce}`}
                  data-text-frame="true"
                  className={`max-w-full min-w-0 flex flex-col items-center justify-center ${transitionClass}`}
                  style={{
                    width: `${resolvedWidthPct}%`,
                    marginLeft: textAlign === 'left' ? 0 : 'auto',
                    marginRight: textAlign === 'right' ? 0 : 'auto',
                    animationDuration: `${animDurationMs}ms`,
                    backgroundColor:
                      typography.textBackgroundOpacity > 0
                        ? `rgba(6, 8, 18, ${Math.max(0.35, typography.textBackgroundOpacity)})`
                        : 'transparent',
                    padding:
                      typography.textBackgroundOpacity > 0
                        ? `${Math.max(6, Math.round(28 * textScale))}px ${Math.max(8, Math.round(40 * textScale))}px`
                        : undefined,
                    borderRadius:
                      typography.textBackgroundOpacity > 0 ? `${Math.max(4, Math.round(22 * textScale))}px` : undefined,
                  }}
                >
                  {(rosterTitle || rosterSubtitle) && (
                    <div
                      className={`w-full max-w-full flex flex-col ${rosterHeaderAlign}`}
                      style={{ marginBottom: `${Math.max(4, Math.round(28 * clampFactor * textScale))}px` }}
                    >
                      {rosterTitle && (
                        <h2
                          className={`font-display font-extrabold leading-[1.12] max-w-full break-words ${
                            typography.titleUppercase === false ? '' : 'uppercase'
                          }`}
                          style={{
                            fontFamily: resolveFontStack(typography.fontFamily),
                            fontSize: `${titlePx}px`,
                            letterSpacing: typography.titleUppercase === false ? '0.01em' : '0.04em',
                            color: resolvedTitleColor,
                            textShadow: textShadowStyle,
                            ...textStrokeExtras,
                            ...hdFontCrispCss,
                          }}
                        >
                          {rosterTitle}
                        </h2>
                      )}
                      {rosterSubtitle && (
                        <p
                          className="font-medium leading-[1.25] max-w-full break-words"
                          style={{
                            marginTop: `${Math.max(2, Math.round(8 * clampFactor * textScale))}px`,
                            fontFamily: resolveFontStack(typography.fontFamily),
                            fontSize: `${subtitlePx}px`,
                            color: resolvedSubtitleColor,
                            letterSpacing: '0.02em',
                            textShadow: textShadowStyle,
                            ...hdFontCrispCss,
                          }}
                        >
                          {rosterSubtitle}
                        </p>
                      )}
                      {typography.showTitleDivider !== false && (
                        <div
                          className="rounded-full bg-gradient-to-r from-transparent via-amber-300/90 to-transparent"
                          style={{
                            marginTop: `${Math.max(2, Math.round(12 * clampFactor * textScale))}px`,
                            height: `${Math.max(1, Math.round(3.5 * textScale))}px`,
                            width: textAlign === 'center' ? '56%' : '72%',
                          }}
                        />
                      )}
                    </div>
                  )}

                  {useTwoCols ? (
                    <div
                      className="grid grid-cols-2 w-full max-w-[94%] mx-auto min-w-0"
                      style={{ columnGap: `${Math.max(6, Math.round(48 * clampFactor * textScale))}px`, rowGap: `${rowGapPx}px` }}
                    >
                      {parsedRoster.rows.map((r, idx) => (
                        <div
                          key={idx}
                          className="grid items-baseline text-left min-w-0"
                          style={{
                            gridTemplateColumns: 'minmax(0, 44%) auto minmax(0, 56%)',
                            columnGap: `${Math.max(2, Math.round(14 * clampFactor * textScale))}px`,
                            fontFamily: `"${typography.fontFamily}", "Plus Jakarta Sans", sans-serif`,
                            fontSize: `${rowPx}px`,
                            lineHeight: 1.2,
                            textShadow: textShadowStyle,
                            ...hdFontCrispCss,
                          }}
                        >
                          <span className="font-bold text-amber-200 tracking-wide break-words min-w-0">{r.role}</span>
                          <span className="font-bold text-amber-300/90">:</span>
                          <span className="font-extrabold text-white tracking-wide break-words min-w-0">{r.person}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div
                      className="inline-grid w-auto max-w-[92%] mx-auto text-left min-w-0"
                      style={{
                        gridTemplateColumns: 'minmax(0, max-content) auto minmax(0, 1fr)',
                        columnGap: `${colGapPx}px`,
                        rowGap: `${rowGapPx}px`,
                        fontFamily: `"${typography.fontFamily}", "Plus Jakarta Sans", sans-serif`,
                        fontSize: `${rowPx}px`,
                        lineHeight: 1.22,
                        textShadow: textShadowStyle,
                        ...textStrokeExtras,
                        ...hdFontCrispCss,
                      }}
                    >
                      {parsedRoster.rows.map((r, idx) => (
                        <React.Fragment key={idx}>
                          <span className="font-bold text-amber-200 tracking-[0.03em] break-words min-w-0">
                            {r.role}
                          </span>
                          <span className="font-bold text-amber-300/95">:</span>
                          <span className="font-extrabold text-white tracking-[0.02em] break-words min-w-0">
                            {r.person}
                          </span>
                        </React.Fragment>
                      ))}
                    </div>
                  )}

                  {parsedRoster.extraLines.length > 0 && (
                    <div
                      className="text-center max-w-[88%] min-w-0"
                      style={{ marginTop: `${Math.max(3, Math.round(24 * clampFactor * textScale))}px` }}
                    >
                      {parsedRoster.extraLines.map((ln, idx) => (
                        <p
                          key={idx}
                          className="font-semibold text-white/95 leading-snug break-words"
                          style={{
                            fontSize: `${Math.max(6, Math.round(rowPx * 0.85))}px`,
                            textShadow: textShadowStyle,
                          }}
                        >
                          {ln}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()
          ) : isPrayerOrStructuredSlide ? (
            /* STRUCTURED DOA-DOA / PENGUMUMAN / POIN KHOTBAH LAYOUT — BIG HEADER + CRISP LIST, BOUNDED INSIDE BOX */
            (() => {
              const allLines = (slide.text || '')
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean);
              const explicitTitle = slide.slideTitle?.trim();
              const explicitSubtitle = slide.slideSubtitle?.trim();

              let heading = explicitTitle || '';
              let bodyLines: string[] = [];

              if (explicitTitle !== undefined) {
                bodyLines = Array.isArray(slide.lines)
                  ? slide.lines.filter((l) => l.trim().length > 0)
                  : allLines.filter((l) => l.toLowerCase() !== explicitTitle.toLowerCase());
              } else {
                const hasListBody =
                  allLines.length >= 2 &&
                  allLines[0].length <= 56 &&
                  !/^\d+[.)]|^[•\-*]/.test(allLines[0]);
                heading = hasListBody ? allLines[0] : slide.label || '';
                bodyLines = hasListBody ? allLines.slice(1) : allLines;
              }

              const isHeroTitleOnly = bodyLines.length === 0;
              const isNumberedOrBulleted = bodyLines.some((l) => /^\d+[.)]|^[•\-*]/.test(l));
              const lineCount = Math.max(1, bodyLines.length);

              const resolvedWidthPct = Math.min(100, Math.max(50, typography.maxWidthPct ?? 92));
              const bottomPadPct = alertVisible && alertMessage.trim() ? Math.max(safePadPct, 15) : safePadPct;
              const availDesignW = designDims.width * Math.max(0.5, 1 - (safePadPct * 2) / 100) * (resolvedWidthPct / 100);
              const availDesignH = designDims.height * Math.max(0.45, 1 - (safePadPct + bottomPadPct) / 100) * 0.94;
              const userTarget = typography.manualFontSize || typography.maxFontSize || 100;
              const fontBoost = Math.max(0.5, Math.min(2.4, userTarget / 100));

              const defaultTitleDesign = isHeroTitleOnly
                ? Math.min(220, Math.max(44, userTarget * 1.18))
                : (lineCount <= 4 ? 84 : lineCount <= 7 ? 74 : 64) * fontBoost;
              const rawHeading = typography.titleFontSize
                ? Math.min(240, Math.max(32, typography.titleFontSize))
                : defaultTitleDesign;
              const rawSubtitle = typography.subtitleFontSize
                ? Math.min(140, Math.max(20, typography.subtitleFontSize))
                : Math.round(rawHeading * (isHeroTitleOnly ? 0.44 : 0.5));
              const baseBody = lineCount <= 4 ? 64 : lineCount <= 6 ? 54 : lineCount <= 8 ? 46 : 40;
              const rawBody = baseBody * fontBoost;

              const estHeadingWrappedLines = heading
                ? Math.max(1, Math.ceil((heading.length * rawHeading * 0.56) / Math.max(240, availDesignW)))
                : 0;
              const estSubtitleWrappedLines = explicitSubtitle
                ? Math.max(1, Math.ceil((explicitSubtitle.length * rawSubtitle * 0.52) / Math.max(240, availDesignW)))
                : 0;
              const estTotalWrappedLines = bodyLines.reduce(
                (acc, ln) => acc + Math.max(1, Math.ceil((ln.length * rawBody * 0.58) / Math.max(200, availDesignW))),
                0
              );
              const estHeight =
                (heading ? estHeadingWrappedLines * rawHeading * 1.15 + 16 : 0) +
                (explicitSubtitle ? estSubtitleWrappedLines * rawSubtitle * 1.28 + 18 : 0) +
                (bodyLines.length > 0 ? estTotalWrappedLines * rawBody * (typography.lineHeight || 1.28) + Math.max(0, lineCount - 1) * 16 + 24 : 0);

              const longestBodyWordWidth = bodyLines.reduce((maxW, ln) => {
                const maxWord = ln.split(/\s+/).reduce((m, w) => Math.max(m, w.length), 0);
                return Math.max(maxW, maxWord * rawBody * 0.62);
              }, 0);
              const longestHeadingWordWidth = heading
                ? heading.split(/\s+/).reduce((m, w) => Math.max(m, w.length), 0) * rawHeading * 0.64
                : 0;

              const clampFactor = Math.min(
                1,
                availDesignH / Math.max(1, estHeight),
                availDesignW / Math.max(1, longestBodyWordWidth, longestHeadingWordWidth)
              );

              const headingPx = Math.max(8, Math.round(rawHeading * clampFactor * textScale));
              const subtitlePx = Math.max(6, Math.round(rawSubtitle * clampFactor * textScale));
              const bodyPx = Math.max(6, Math.round(rawBody * clampFactor * textScale));

              const resolvedTitleColor =
                typography.titleColor ||
                (typography.textColor && typography.textColor.toUpperCase() !== '#FFFFFF'
                  ? typography.textColor
                  : '#FEF08A');
              const resolvedSubtitleColor = typography.subtitleColor || 'rgba(248, 250, 252, 0.92)';
              const alignItemsClass =
                textAlign === 'left' ? 'items-start text-left' : textAlign === 'right' ? 'items-end text-right' : 'items-center text-center';
              const bodyAlignClass =
                textAlign === 'left'
                  ? 'text-left'
                  : textAlign === 'right'
                  ? 'text-right'
                  : isNumberedOrBulleted
                  ? 'text-left'
                  : 'text-center';

              return (
                <div
                  key={`structured-${slide.id}-${slide.text}-${explicitSubtitle || ''}-${typography.textAnimation || typography.transition || 'none'}-${animDurationMs}-${animationNonce}`}
                  data-text-frame="true"
                  className={`max-w-full min-w-0 flex flex-col justify-center ${alignItemsClass} ${transitionClass}`}
                  style={{
                    width: `${resolvedWidthPct}%`,
                    marginLeft: textAlign === 'left' ? 0 : 'auto',
                    marginRight: textAlign === 'right' ? 0 : 'auto',
                    animationDuration: `${animDurationMs}ms`,
                    backgroundColor:
                      typography.textBackgroundOpacity > 0
                        ? `rgba(6, 8, 18, ${Math.max(0.35, typography.textBackgroundOpacity)})`
                        : 'transparent',
                    padding:
                      typography.textBackgroundOpacity > 0
                        ? `${Math.max(6, Math.round(32 * textScale))}px ${Math.max(8, Math.round(48 * textScale))}px`
                        : undefined,
                    borderRadius:
                      typography.textBackgroundOpacity > 0 ? `${Math.max(4, Math.round(24 * textScale))}px` : undefined,
                  }}
                >
                  {(heading || explicitSubtitle) && (
                    <div
                      className={`w-full max-w-full flex flex-col ${alignItemsClass}`}
                      style={{
                        marginBottom:
                          bodyLines.length > 0 ? `${Math.max(4, Math.round(24 * clampFactor * textScale))}px` : 0,
                      }}
                    >
                      {heading && (
                        <h2
                          className={`font-display font-extrabold leading-[1.14] max-w-full break-words ${
                            typography.titleUppercase === false ? '' : 'uppercase'
                          }`}
                          style={{
                            fontFamily: resolveFontStack(typography.fontFamily),
                            fontSize: `${headingPx}px`,
                            letterSpacing: typography.titleUppercase === false ? '0.01em' : '0.03em',
                            color: resolvedTitleColor,
                            textShadow: textShadowStyle,
                            ...textStrokeExtras,
                            ...hdFontCrispCss,
                          }}
                        >
                          {heading}
                        </h2>
                      )}
                      {explicitSubtitle && (
                        <p
                          className="font-medium leading-[1.28] max-w-full break-words"
                          style={{
                            marginTop: `${Math.max(2, Math.round((isHeroTitleOnly ? 16 : 10) * clampFactor * textScale))}px`,
                            fontFamily: resolveFontStack(typography.fontFamily),
                            fontSize: `${subtitlePx}px`,
                            color: resolvedSubtitleColor,
                            letterSpacing: '0.015em',
                            textShadow: textShadowStyle,
                            ...hdFontCrispCss,
                          }}
                        >
                          {explicitSubtitle}
                        </p>
                      )}
                      {typography.showTitleDivider !== false && (heading || explicitSubtitle) && (
                        <div
                          className="rounded-full bg-gradient-to-r from-transparent via-amber-300/85 to-transparent"
                          style={{
                            marginTop: `${Math.max(2, Math.round((isHeroTitleOnly ? 18 : 12) * clampFactor * textScale))}px`,
                            height: `${Math.max(1, Math.round(3 * textScale))}px`,
                            width: textAlign === 'center' ? (isHeroTitleOnly ? '38%' : '46%') : '65%',
                          }}
                        />
                      )}
                    </div>
                  )}

                  {bodyLines.length > 0 && (
                    <div
                      className={`w-full max-w-full min-w-0 flex flex-col ${bodyAlignClass}`}
                      style={{ rowGap: `${Math.max(2, Math.round(16 * clampFactor * textScale))}px` }}
                    >
                      {bodyLines.map((ln, idx) => (
                        <p
                          key={idx}
                          className="leading-[1.28] whitespace-pre-wrap break-words max-w-full min-w-0"
                          style={{
                            fontFamily: resolveFontStack(typography.fontFamily),
                            fontWeight: Math.max(typography.fontWeight, 600),
                            fontSize: `${bodyPx}px`,
                            lineHeight: typography.lineHeight || 1.28,
                            color: typography.textColor,
                            textShadow: textShadowStyle,
                            overflowWrap: 'break-word',
                            ...textStrokeExtras,
                            ...hdFontCrispCss,
                          }}
                        >
                          {ln}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()
          ) : (() => {
            const effect = typography.textEffect || 'none';
            const accentHex = typography.accentColor || '#F43F5E';
            const isDarkInk = isHexDarkColor(typography.textColor);
            const isPureWhiteHeroEffect =
              effect === 'blockbuster_clean_stack' ||
              effect === 'script_celestial_ink' ||
              effect === 'brush_swoosh_underline';
            const neonGlowShadow = `0 0 ${Math.max(2, Math.round(10 * textScale))}px rgba(255,255,255,0.9), 0 0 ${Math.max(4, Math.round(24 * textScale))}px ${typography.accentColor || '#2563EB'}, 0 0 ${Math.max(8, Math.round(48 * textScale))}px #1D4ED8`;
            const neonStrokeWidth = Math.max(1.1, Number((3.4 * textScale).toFixed(2)));
            const ruleWidth = textAlign === 'center' ? '76%' : '88%';
            const ruleHeight = Math.max(1, Math.round(3.5 * textScale));
            const alignItemsClass =
              textAlign === 'left' ? 'items-start' : textAlign === 'right' ? 'items-end' : 'items-center';
            const activeAnimType = typography.textAnimation || 'none';

            const resolveProgressiveKineticRole = (
              idx: number,
              total: number
            ): 'lead' | 'hero' | 'tail' | 'normal' => {
              if (total < 2) return 'normal';
              if (motionStyle === 'poster_hero_stack') {
                const heroIdx = total === 2 ? 1 : Math.floor(total / 2);
                return idx === heroIdx ? 'hero' : idx < heroIdx ? 'lead' : 'tail';
              }
              if (motionStyle === 'magazine_spread') {
                return idx === 0 ? 'lead' : 'hero';
              }
              if (motionStyle === 'concert_billboard') {
                return idx === 0 ? 'hero' : 'tail';
              }
              if (motionStyle === 'kinetic_hero' || motionStyle === 'spotlight_emphasis') {
                return idx === total - 1 ? 'hero' : 'lead';
              }
              if (motionStyle === 'editorial_stack' || motionStyle === 'split_cadence') {
                return idx % 2 === 1 ? 'hero' : 'lead';
              }
              if (motionStyle === 'stanza_contrast' || motionStyle === 'asymmetric_poster') {
                return idx === 0 ? 'hero' : 'tail';
              }
              if (motionStyle === 'monolith_column') {
                return idx === 0 ? 'hero' : idx === total - 1 ? 'tail' : 'normal';
              }
              return 'normal';
            };

            const staggerStepMs = Math.max(12, Math.min(220, Math.round(typography.textAnimationStaggerMs ?? 55)));
            const renderLineWordsForAnim = (node: React.ReactNode, lineText: string, baseDelayMs: number) => {
              if (typeof node !== 'string') return node;
              if (activeAnimType === 'char_stagger') {
                const charStep = Math.max(10, Math.min(80, Math.round(staggerStepMs * 0.48)));
                const words = lineText.trim().split(/\s+/).filter(Boolean);
                let globalCharIdx = 0;
                return words.map((word, wIdx) => (
                  <React.Fragment key={wIdx}>
                    <span className="inline-block whitespace-nowrap max-w-full">
                      {Array.from(word).map((ch, cIdx) => {
                        const myIdx = globalCharIdx++;
                        return (
                          <span
                            key={cIdx}
                            className={`ew-char-cascade inline-block ${transitionClass}`}
                            style={{
                              animationDuration: `${animDurationMs}ms`,
                              animationDelay: `${animDelayMs + baseDelayMs + Math.min(myIdx, 48) * charStep}ms`,
                            }}
                          >
                            {ch}
                          </span>
                        );
                      })}
                    </span>
                    {wIdx < words.length - 1 ? ' ' : null}
                  </React.Fragment>
                ));
              }
              if (
                (activeAnimType === 'word_stagger' ||
                  activeAnimType === 'staircase_cascade' ||
                  activeAnimType === 'split_converge') &&
                lineText.trim().split(/\s+/).length >= 2
              ) {
                const words = lineText.trim().split(/\s+/);
                if (words.length <= 16) {
                  return words.map((w, wIdx) => (
                    <span
                      key={wIdx}
                      className={`ew-word-cascade inline-block ${transitionClass} ${
                        activeAnimType === 'split_converge' && wIdx % 2 === 1 ? 'ew-word-split-right' : ''
                      }`}
                      style={{
                        animationDuration: `${animDurationMs}ms`,
                        animationDelay: `${animDelayMs + baseDelayMs + wIdx * staggerStepMs}ms`,
                        marginRight: wIdx < words.length - 1 ? '0.28em' : undefined,
                      }}
                    >
                      {w}
                    </span>
                  ));
                }
              }
              return node;
            };

            const renderStyledLineContent = (line: string, lineIdx: number, totalLines: number) => {
              if (effect === 'brush_dual' || effect === 'split_highlight' || effect === 'duotone_clean') {
                const words = line.trim().split(/\s+/).filter(Boolean);
                const accentSpanStyle: React.CSSProperties =
                  effect === 'split_highlight'
                    ? {
                        color: accentHex,
                        textShadow: `0 0 ${Math.max(4, Math.round(18 * textScale))}px ${accentHex}, ${textShadowStyle}`,
                      }
                    : effect === 'duotone_clean' && lineIdx % 2 === 1
                    ? { color: typography.textColor }
                    : { color: accentHex };

                if (words.length >= 2 && (lineIdx === 0 || (totalLines > 1 && lineIdx === totalLines - 1))) {
                  const splitAt = lineIdx === 0 ? Math.max(1, Math.ceil(words.length / 2)) : Math.max(1, Math.floor(words.length / 2));
                  return (
                    <>
                      <span style={{ color: effect === 'duotone_clean' && lineIdx % 2 === 1 ? accentHex : typography.textColor }}>
                        {words.slice(0, splitAt).join(' ')}{' '}
                      </span>
                      <span style={accentSpanStyle}>{words.slice(splitAt).join(' ')}</span>
                    </>
                  );
                }
              }
              if ((effect === 'mixed_serif_italic' || effect === 'serif_sans_contrast') && totalLines === 1) {
                const words = line.trim().split(/\s+/).filter(Boolean);
                if (words.length >= 3) {
                  const splitAt = Math.max(1, Math.ceil(words.length * 0.55));
                  return (
                    <>
                      <span>{words.slice(0, splitAt).join(' ')} </span>
                      <span
                        style={{
                          fontFamily:
                            effect === 'serif_sans_contrast'
                              ? resolveFontStack('Fraunces')
                              : resolveFontStack('Playfair Display'),
                          fontStyle: 'italic',
                          fontWeight: 700,
                          color: accentHex,
                        }}
                      >
                        {effect === 'mixed_serif_italic'
                          ? words.slice(splitAt).join(' ').toLowerCase()
                          : words.slice(splitAt).join(' ')}
                      </span>
                    </>
                  );
                }
              }
              return line;
            };

            const getLineStyleForEffect = (
              line: string,
              i: number,
              totalLines: number,
              baseLinePx: number,
              roleOverride?: 'lead' | 'hero' | 'tail' | 'normal'
            ): { text: string; style: React.CSSProperties; gradientCss?: React.CSSProperties } => {
              const isLastLine = i === totalLines - 1;
              const isMixedItalicLine = effect === 'mixed_serif_italic' && isLastLine && totalLines >= 2;
              const isSerifContrastLead = effect === 'serif_sans_contrast' && totalLines >= 2 && i === 0;
              const isEditorialHero =
                (effect === 'editorial_serif' || effect === 'serif_sans_contrast') &&
                (isLastLine || totalLines === 1);
              const isGoldHero = effect === 'gold_leaf_glow' && (isLastLine || totalLines === 1);
              const isHollowEchoLine = effect === 'outline_echo' && totalLines >= 2 && !isLastLine;
              const isCrispOutlineInk = effect === 'outline_crisp_ink';
              const isScriptCelestialInk = effect === 'script_celestial_ink';
              const isBlockbusterStack = effect === 'blockbuster_clean_stack';
              const isBrushSwoosh = effect === 'brush_swoosh_underline';
              const isHighlightTapeLine =
                effect === 'editorial_highlight_tape' && (isLastLine || totalLines === 1);
              const isStackedEcho = effect === 'stacked_echo_ghost';
              const isCathedralCrest = effect === 'cathedral_crest_divider';
              const isRoyalGoldSilver = effect === 'royal_gold_silver';
              const isRoyalSilverLine = isRoyalGoldSilver && totalLines >= 2 && isLastLine;
              const isGradientText = effect === 'gradient_aurora' || isRoyalGoldSilver;
              const lineText = isMixedItalicLine
                ? line.toLowerCase()
                : isSerifContrastLead
                ? line.toUpperCase()
                : line;

              let fontPx = baseLinePx;
              if (roleOverride && roleOverride !== 'normal') {
                const roleScale =
                  motionStyle === 'poster_hero_stack'
                    ? roleOverride === 'hero'
                      ? 1.28
                      : roleOverride === 'lead'
                      ? 0.88
                      : 0.92
                    : motionStyle === 'magazine_spread'
                    ? roleOverride === 'hero'
                      ? 1.26
                      : 0.56
                    : motionStyle === 'concert_billboard'
                    ? roleOverride === 'hero'
                      ? 1.3
                      : 0.84
                    : motionStyle === 'asymmetric_poster'
                    ? roleOverride === 'hero'
                      ? 1.24
                      : roleOverride === 'lead'
                      ? 0.58
                      : 0.72
                    : motionStyle === 'split_cadence'
                    ? roleOverride === 'hero'
                      ? 1.22
                      : 0.64
                    : motionStyle === 'monolith_column'
                    ? roleOverride === 'hero'
                      ? 1.18
                      : roleOverride === 'lead'
                      ? 0.92
                      : 0.76
                    : roleOverride === 'hero'
                    ? 1.22
                    : roleOverride === 'lead'
                    ? 0.68
                    : 0.66;
                fontPx = Math.max(6.5, Number((baseLinePx * roleScale).toFixed(2)));
              } else if (isBrushSwoosh && totalLines >= 2) {
                fontPx = Number((baseLinePx * (i === 0 ? 1.14 : 0.68)).toFixed(2));
              } else if (isEditorialHero) {
                fontPx = Number((baseLinePx * (totalLines >= 2 ? 1.26 : 1.06)).toFixed(2));
              } else if ((effect === 'editorial_serif' || effect === 'serif_sans_contrast') && totalLines >= 2) {
                fontPx = Number((baseLinePx * 0.68).toFixed(2));
              } else if (isMixedItalicLine) {
                fontPx = Number((baseLinePx * 1.06).toFixed(2));
              }

              const weight = isMixedItalicLine
                ? 600
                : isBlockbusterStack || motionStyle === 'concert_billboard'
                ? 900
                : isSerifContrastLead
                ? 700
                : roleOverride === 'hero' || isEditorialHero
                ? Math.max(800, typography.fontWeight)
                : roleOverride === 'lead'
                ? Math.min(600, Math.max(500, typography.fontWeight - 200))
                : roleOverride === 'tail'
                ? Math.min(600, Math.max(400, typography.fontWeight - 200))
                : typography.fontWeight;

              const goldGlowHex = typography.accentColor || '#FACC15';
              const inkShadowOffset = Math.max(1.5, Math.round(5 * textScale));
              const glowTextShadow = isCrispOutlineInk
                ? `${inkShadowOffset}px ${inkShadowOffset}px 0px ${accentHex}`
                : isScriptCelestialInk
                ? `0 ${Math.max(1.5, Math.round(4 * textScale))}px ${Math.max(4, Math.round(14 * textScale))}px rgba(10, 6, 2, 0.88)`
                : isBlockbusterStack
                ? `0 ${Math.max(2, Math.round(6 * textScale))}px ${Math.max(6, Math.round(22 * textScale))}px rgba(4, 12, 24, 0.72)`
                : isBrushSwoosh
                ? `${Math.max(1, Math.round(3 * textScale))}px ${Math.max(2, Math.round(6 * textScale))}px ${Math.max(5, Math.round(16 * textScale))}px rgba(28, 4, 44, 0.78)`
                : isGradientText ||
                  isHollowEchoLine ||
                  isHighlightTapeLine ||
                  isStackedEcho ||
                  isCathedralCrest ||
                  effect === 'kinetic_corner_brackets' ||
                  effect === 'duotone_clean' ||
                  effect === 'architectural_block' ||
                  effect === 'editorial_badge' ||
                  effect === 'lower_band_rule' ||
                  effect === 'serif_sans_contrast'
                ? 'none'
                : effect === 'neon_blue_outline'
                ? neonGlowShadow
                : effect === 'gold_leaf_glow'
                ? `0 0 ${Math.max(4, Math.round(22 * textScale))}px rgba(250, 204, 21, ${
                    isGoldHero ? '0.62' : '0.32'
                  }), ${textShadowStyle}`
                : isRoyalGoldSilver
                ? 'none'
                : motionStyle === 'cinematic_glow'
                ? `0 0 ${Math.max(6, Math.round(28 * textScale))}px rgba(255,255,255,0.34), ${textShadowStyle}`
                : textShadowStyle;

              const color =
                isGradientText || isHollowEchoLine
                  ? 'transparent'
                  : isHighlightTapeLine
                  ? isHexDarkColor(accentHex)
                    ? '#FFFFFF'
                    : '#09090B'
                  : isPureWhiteHeroEffect
                  ? typography.textColor || '#FFFFFF'
                  : effect === 'neon_blue_outline'
                  ? typography.textColor || '#091E54'
                  : effect === 'gold_leaf_glow' && isGoldHero && totalLines >= 2
                  ? goldGlowHex
                  : isSerifContrastLead
                  ? accentHex
                  : roleOverride === 'lead' || roleOverride === 'tail'
                  ? accentHex
                  : typography.textColor;

              const computedLetterSpacing =
                effect === 'cinematic_tracking' || isCathedralCrest
                  ? `${Math.max(typography.letterSpacingEm || 0.1, 0.08)}em`
                  : isBlockbusterStack || motionStyle === 'concert_billboard'
                  ? `${typography.letterSpacingEm ?? 0.01}em`
                  : isSerifContrastLead || (motionStyle === 'magazine_spread' && roleOverride === 'lead')
                  ? '0.16em'
                  : isMixedItalicLine
                  ? '0.02em'
                  : typography.letterSpacingEm
                  ? `${typography.letterSpacingEm}em`
                  : undefined;

              const crispInkWidth = Math.max(1.2, Number((3.4 * textScale).toFixed(2)));
              const scriptInkWidth = Math.max(1.4, Number((4.8 * textScale).toFixed(2)));
              const specialEffectsCss: React.CSSProperties = isHollowEchoLine
                ? {
                    WebkitTextFillColor: 'transparent',
                    WebkitTextStroke: `${Math.max(1, Number((2.6 * textScale).toFixed(2)))}px ${
                      typography.outlineColor || typography.textColor || '#FFFFFF'
                    }`,
                    paintOrder: 'stroke fill',
                    filter: typography.textShadow
                      ? `drop-shadow(0 ${Math.max(1, Math.round(3 * textScale))}px ${Math.max(3, Math.round(12 * textScale))}px rgba(0,0,0,0.85))`
                      : undefined,
                  }
                : isScriptCelestialInk
                ? {
                    WebkitTextStroke: `${scriptInkWidth}px ${typography.outlineColor || '#140E06'}`,
                    paintOrder: 'stroke fill',
                  }
                : isCrispOutlineInk
                ? {
                    WebkitTextStroke: `${crispInkWidth}px ${typography.outlineColor || '#000000'}`,
                    paintOrder: 'stroke fill',
                  }
                : effect === 'neon_blue_outline'
                ? {
                    WebkitTextStroke: `${neonStrokeWidth}px ${typography.outlineColor || '#FFFFFF'}`,
                    paintOrder: 'stroke fill',
                  }
                : isBlockbusterStack || isBrushSwoosh
                ? {}
                : textStrokeExtras;

              const gradientCss: React.CSSProperties | undefined = isRoyalGoldSilver
                ? {
                    backgroundImage: isRoyalSilverLine
                      ? 'linear-gradient(180deg, #FFFFFF 0%, #F1F5F9 44%, #CBD5E1 78%, #94A3B8 100%)'
                      : 'linear-gradient(180deg, #FFF9DB 0%, #FDE08D 28%, #EAB308 58%, #A86B12 88%, #FDE68A 100%)',
                    WebkitBackgroundClip: 'text',
                    backgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    color: 'transparent',
                    filter: isRoyalSilverLine
                      ? `drop-shadow(0 ${Math.max(2, Math.round(5 * textScale))}px ${Math.max(4, Math.round(12 * textScale))}px rgba(2,6,23,0.94)) drop-shadow(0 0 ${Math.max(3, Math.round(10 * textScale))}px rgba(226,232,240,0.32))`
                      : `drop-shadow(0 ${Math.max(2, Math.round(5 * textScale))}px ${Math.max(4, Math.round(14 * textScale))}px rgba(10,6,2,0.95)) drop-shadow(0 0 ${Math.max(4, Math.round(16 * textScale))}px rgba(250,204,21,0.45))`,
                  }
                : isGradientText
                ? {
                    backgroundImage: `linear-gradient(135deg, ${typography.textColor || '#FFFFFF'} 12%, ${accentHex} 90%)`,
                    WebkitBackgroundClip: 'text',
                    backgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    color: 'transparent',
                    filter: typography.textShadow
                      ? `drop-shadow(0 ${Math.max(1, Math.round(4 * textScale))}px ${Math.max(4, Math.round(14 * textScale))}px rgba(0,0,0,0.88))`
                      : undefined,
                  }
                : undefined;

              return {
                text: lineText,
                gradientCss,
                style: {
                  fontFamily: isRoyalSilverLine
                    ? resolveFontStack('Montserrat')
                    : isMixedItalicLine
                    ? resolveFontStack('Playfair Display')
                    : isSerifContrastLead
                    ? resolveFontStack('Manrope')
                    : resolveFontStack(typography.fontFamily),
                  fontWeight: weight,
                  fontStyle: isMixedItalicLine ? 'italic' : 'normal',
                  transform: isBrushSwoosh ? 'skewX(-5deg)' : undefined,
                  lineHeight:
                    typeof typography.lineHeight === 'number' && Number.isFinite(typography.lineHeight)
                      ? Math.min(1.85, Math.max(0.88, typography.lineHeight))
                      : isBlockbusterStack || motionStyle === 'poster_hero_stack'
                      ? 0.94
                      : motionStyle === 'monolith_column'
                      ? 0.98
                      : isScriptCelestialInk
                      ? 1.08
                      : isEditorialHero
                      ? 1.04
                      : effect === 'editorial_serif'
                      ? 1.12
                      : 1.15,
                  fontSize: `${fontPx}px`,
                  letterSpacing: computedLetterSpacing,
                  color,
                  textShadow: glowTextShadow,
                  opacity:
                    !isPureWhiteHeroEffect && roleOverride && roleOverride !== 'hero' && roleOverride !== 'normal'
                      ? 0.95
                      : 1,
                  animationDuration: `${animDurationMs}ms`,
                  animationDelay: `${i * 105}ms`,
                  backgroundColor:
                    effect === 'strip_bars'
                      ? isDarkInk
                        ? 'rgba(255, 252, 245, 0.88)'
                        : 'rgba(6, 5, 4, 0.78)'
                      : isHighlightTapeLine
                      ? accentHex
                      : undefined,
                  padding:
                    effect === 'strip_bars'
                      ? `${Math.max(2, Math.round(10 * textScale))}px ${Math.max(8, Math.round(40 * textScale))}px`
                      : isHighlightTapeLine
                      ? `${Math.max(2, Math.round(8 * textScale))}px ${Math.max(8, Math.round(30 * textScale))}px`
                      : undefined,
                  width: effect === 'strip_bars' ? '88%' : undefined,
                  maxWidth: '100%',
                  boxSizing: 'border-box',
                  overflowWrap: 'break-word',
                  borderRadius:
                    effect === 'strip_bars'
                      ? `${Math.max(2, Math.round(6 * textScale))}px`
                      : isHighlightTapeLine
                      ? `${Math.max(2, Math.round(4 * textScale))}px`
                      : undefined,
                  display: isHighlightTapeLine ? 'inline-block' : undefined,
                  ...hdFontCrispCss,
                  ...specialEffectsCss,
                },
              };
            };

            const bracketArm = Math.max(10, Math.round(44 * textScale));
            const bracketThick = Math.max(2, Math.round(5 * textScale));
            const resolvedMaxWidthPct = Math.min(100, Math.max(50, typography.maxWidthPct ?? 100));
            const activeFrameStyle: React.CSSProperties = {
              boxSizing: 'border-box',
              minWidth: 0,
              backgroundColor:
                effect === 'glass_pill'
                  ? isDarkInk
                    ? 'rgba(255, 252, 245, 0.8)'
                    : 'rgba(10, 8, 28, 0.56)'
                  : effect === 'architectural_block'
                  ? isDarkInk
                    ? 'rgba(255, 252, 245, 0.9)'
                    : 'rgba(7, 17, 24, 0.78)'
                  : typography.textBackgroundOpacity > 0 && effect !== 'strip_bars' && effect !== 'accent_left_bar'
                  ? isDarkInk
                    ? `rgba(255, 252, 245, ${typography.textBackgroundOpacity})`
                    : `rgba(0, 0, 0, ${typography.textBackgroundOpacity})`
                  : 'transparent',
              backgroundImage:
                effect === 'kinetic_corner_brackets'
                  ? [
                      `linear-gradient(${accentHex}, ${accentHex})`,
                      `linear-gradient(${accentHex}, ${accentHex})`,
                      `linear-gradient(${accentHex}, ${accentHex})`,
                      `linear-gradient(${accentHex}, ${accentHex})`,
                      `linear-gradient(${accentHex}, ${accentHex})`,
                      `linear-gradient(${accentHex}, ${accentHex})`,
                      `linear-gradient(${accentHex}, ${accentHex})`,
                      `linear-gradient(${accentHex}, ${accentHex})`,
                    ].join(', ')
                  : effect === 'accent_left_bar'
                  ? isDarkInk
                    ? 'linear-gradient(90deg, rgba(255,252,245,0.72) 0%, rgba(255,252,245,0.2) 82%, transparent 100%)'
                    : 'linear-gradient(90deg, rgba(0,0,0,0.48) 0%, rgba(0,0,0,0.12) 82%, transparent 100%)'
                  : undefined,
              backgroundRepeat: effect === 'kinetic_corner_brackets' ? 'no-repeat' : undefined,
              backgroundPosition:
                effect === 'kinetic_corner_brackets'
                  ? 'top left, top left, top right, top right, bottom left, bottom left, bottom right, bottom right'
                  : undefined,
              backgroundSize:
                effect === 'kinetic_corner_brackets'
                  ? [
                      `${bracketArm}px ${bracketThick}px`,
                      `${bracketThick}px ${bracketArm}px`,
                      `${bracketArm}px ${bracketThick}px`,
                      `${bracketThick}px ${bracketArm}px`,
                      `${bracketArm}px ${bracketThick}px`,
                      `${bracketThick}px ${bracketArm}px`,
                      `${bracketArm}px ${bracketThick}px`,
                      `${bracketThick}px ${bracketArm}px`,
                    ].join(', ')
                  : undefined,
              backdropFilter: effect === 'glass_pill' && !thumbnailMode ? 'blur(10px)' : undefined,
              padding:
                effect === 'square_frame' ||
                effect === 'glass_pill' ||
                effect === 'architectural_block' ||
                effect === 'editorial_badge' ||
                effect === 'kinetic_corner_brackets'
                  ? `${Math.max(6, Math.round(30 * textScale))}px ${Math.max(10, Math.round(48 * textScale))}px`
                  : effect === 'accent_left_bar'
                  ? `${Math.max(4, Math.round(18 * textScale))}px ${Math.max(8, Math.round(36 * textScale))}px`
                  : typography.textBackgroundOpacity > 0 && effect !== 'strip_bars'
                  ? `${Math.max(3, Math.round(20 * textScale))}px ${Math.max(6, Math.round(32 * textScale))}px`
                  : '0',
              border:
                effect === 'square_frame'
                  ? `${Math.max(1.2, Number((5 * textScale).toFixed(1)))}px solid ${isDarkInk ? 'rgba(24,24,27,0.82)' : 'rgba(255,255,255,0.92)'}`
                  : effect === 'architectural_block'
                  ? `${Math.max(1, Number((2.5 * textScale).toFixed(1)))}px solid ${isDarkInk ? 'rgba(24,24,27,0.22)' : 'rgba(255,255,255,0.28)'}`
                  : effect === 'glass_pill'
                  ? `${Math.max(1, Number((2 * textScale).toFixed(1)))}px solid ${isDarkInk ? 'rgba(24,24,27,0.18)' : 'rgba(255,255,255,0.24)'}`
                  : undefined,
              borderTop:
                effect === 'architectural_block'
                  ? `${Math.max(2, Math.round(6 * textScale))}px solid ${accentHex}`
                  : effect === 'editorial_badge'
                  ? `${Math.max(1, Number((2 * textScale).toFixed(1)))}px solid ${accentHex}`
                  : undefined,
              borderBottom:
                effect === 'editorial_badge'
                  ? `${Math.max(1, Number((2 * textScale).toFixed(1)))}px solid ${accentHex}`
                  : undefined,
              borderLeft:
                effect === 'accent_left_bar'
                  ? `${Math.max(2.5, Math.round(10 * textScale))}px solid ${accentHex}`
                  : effect === 'architectural_block'
                  ? `${Math.max(3.5, Math.round(16 * textScale))}px solid ${accentHex}`
                  : undefined,
              boxShadow:
                effect === 'square_frame'
                  ? `0 ${Math.max(1, Math.round(4 * textScale))}px ${Math.max(4, Math.round(20 * textScale))}px rgba(0,0,0,0.45)`
                  : effect === 'glass_pill'
                  ? `0 ${Math.max(2, Math.round(14 * textScale))}px ${Math.max(8, Math.round(32 * textScale))}px rgba(0,0,0,0.5)`
                  : undefined,
              borderRadius:
                effect === 'glass_pill'
                  ? `${Math.max(6, Math.round(26 * textScale))}px`
                  : effect === 'architectural_block' || effect === 'editorial_badge' || effect === 'kinetic_corner_brackets'
                  ? '2px'
                  : effect === 'accent_left_bar'
                  ? `0 ${Math.max(4, Math.round(16 * textScale))}px ${Math.max(4, Math.round(16 * textScale))}px 0`
                  : typography.textBackgroundOpacity > 0 && effect !== 'square_frame' && effect !== 'strip_bars'
                  ? `${Math.max(4, Math.round(20 * textScale))}px`
                  : undefined,
              width:
                effect === 'square_frame' ||
                effect === 'glass_pill' ||
                effect === 'architectural_block' ||
                effect === 'editorial_badge' ||
                effect === 'kinetic_corner_brackets'
                  ? 'fit-content'
                  : '100%',
              maxWidth: `${resolvedMaxWidthPct}%`,
              marginLeft: textAlign === 'left' ? 0 : 'auto',
              marginRight: textAlign === 'right' ? 0 : 'auto',
              opacity:
                typeof typography.textOpacity === 'number' && Number.isFinite(typography.textOpacity)
                  ? Math.max(0.1, Math.min(1, typography.textOpacity))
                  : 1,
              transform:
                typography.offsetX || typography.offsetY
                  ? `translate(${typography.offsetX || 0}%, ${typography.offsetY || 0}%)`
                  : undefined,
              rowGap:
                typography.lineSpacingPx && typography.lineSpacingPx > 0
                  ? `${Math.max(1, Math.round((8 + typography.lineSpacingPx) * textScale))}px`
                  : effect === 'strip_bars'
                  ? `${Math.max(2, Math.round(12 * textScale))}px`
                  : effect === 'blockbuster_clean_stack' ||
                    motionStyle === 'poster_hero_stack' ||
                    motionStyle === 'concert_billboard'
                  ? `${Math.max(0.5, Math.round(2 * textScale))}px`
                  : motionStyle === 'split_cadence' || motionStyle === 'magazine_spread'
                  ? `${Math.max(3, Math.round(16 * textScale))}px`
                  : motionStyle === 'monolith_column'
                  ? `${Math.max(1, Math.round(4 * textScale))}px`
                  : `${Math.max(2, Math.round(8 * textScale))}px`,
            };

            const renderBrushSwooshSvg = (isBetweenLines = false) => (
              <svg
                viewBox="0 0 800 54"
                preserveAspectRatio="none"
                aria-hidden="true"
                style={{
                  width: textAlign === 'center' ? '74%' : '82%',
                  height: `${Math.max(4, Math.round(26 * textScale))}px`,
                  marginTop: `${Math.max(1, Math.round((isBetweenLines ? 4 : 10) * textScale))}px`,
                  marginBottom: isBetweenLines ? `${Math.max(2, Math.round(8 * textScale))}px` : 0,
                  filter: `drop-shadow(0 ${Math.max(1, Math.round(3 * textScale))}px ${Math.max(3, Math.round(10 * textScale))}px rgba(32, 4, 48, 0.72))`,
                }}
              >
                <path
                  d="M 18 46 Q 400 -4 782 42 Q 400 18 18 46 Z"
                  fill={typography.textColor || '#FFFFFF'}
                />
              </svg>
            );

            const renderCathedralCrest = (position: 'top' | 'bottom') => (
              <div
                className="flex items-center justify-center"
                style={{
                  width: textAlign === 'center' ? '44%' : '52%',
                  gap: `${Math.max(4, Math.round(16 * textScale))}px`,
                  marginBottom: position === 'top' ? `${Math.max(3, Math.round(20 * textScale))}px` : 0,
                  marginTop: position === 'bottom' ? `${Math.max(3, Math.round(20 * textScale))}px` : 0,
                }}
              >
                <div
                  style={{
                    flex: 1,
                    height: `${Math.max(1, Math.round(2 * textScale))}px`,
                    background: `linear-gradient(90deg, transparent 0%, ${accentHex} 100%)`,
                    opacity: 0.85,
                  }}
                />
                <div
                  style={{
                    width: `${Math.max(4, Math.round(12 * textScale))}px`,
                    height: `${Math.max(4, Math.round(12 * textScale))}px`,
                    backgroundColor: accentHex,
                    transform: 'rotate(45deg)',
                    flexShrink: 0,
                  }}
                />
                <div
                  style={{
                    flex: 1,
                    height: `${Math.max(1, Math.round(2 * textScale))}px`,
                    background: `linear-gradient(90deg, ${accentHex} 0%, transparent 100%)`,
                    opacity: 0.85,
                  }}
                />
              </div>
            );

            const renderDoubleRuleTop = () =>
              effect === 'double_rule' ? (
                <div
                  className={isDarkInk ? 'bg-zinc-900/85 rounded-full' : 'bg-white/95 rounded-full'}
                  style={{
                    width: ruleWidth,
                    height: `${ruleHeight}px`,
                    marginBottom: `${Math.max(3, Math.round(20 * textScale))}px`,
                    boxShadow: isDarkInk ? 'none' : '0 2px 10px rgba(0,0,0,0.55)',
                  }}
                />
              ) : effect === 'cathedral_crest_divider' ? (
                renderCathedralCrest('top')
              ) : effect === 'editorial_badge' ? (
                <div
                  className="inline-flex items-center font-mono uppercase tracking-[0.22em] font-bold"
                  style={{
                    backgroundColor: accentHex,
                    color: isHexDarkColor(accentHex) ? '#FFFFFF' : '#09090B',
                    fontSize: `${Math.max(5.5, Math.round(22 * textScale))}px`,
                    padding: `${Math.max(2, Math.round(7 * textScale))}px ${Math.max(6, Math.round(20 * textScale))}px`,
                    borderRadius: '2px',
                    marginBottom: `${Math.max(4, Math.round(20 * textScale))}px`,
                  }}
                >
                  {slide?.label && slide.label !== 'Preview Tema Motion' ? slide.label : 'LITURGI PUJIAN'}
                </div>
              ) : effect === 'cinematic_tracking' ? (
                <div
                  className="rounded-full"
                  style={{
                    width: '28%',
                    height: `${Math.max(1, Math.round(2.5 * textScale))}px`,
                    marginBottom: `${Math.max(3, Math.round(18 * textScale))}px`,
                    backgroundColor: accentHex,
                    opacity: 0.78,
                  }}
                />
              ) : null;

            const renderDoubleRuleBottom = (renderedTotalLines = 1) =>
              effect === 'double_rule' ? (
                <div
                  className={isDarkInk ? 'bg-zinc-900/85 rounded-full' : 'bg-white/95 rounded-full'}
                  style={{
                    width: ruleWidth,
                    height: `${ruleHeight}px`,
                    marginTop: `${Math.max(3, Math.round(20 * textScale))}px`,
                    boxShadow: isDarkInk ? 'none' : '0 2px 10px rgba(0,0,0,0.55)',
                  }}
                />
              ) : effect === 'cathedral_crest_divider' ? (
                renderCathedralCrest('bottom')
              ) : effect === 'brush_swoosh_underline' && renderedTotalLines <= 1 ? (
                renderBrushSwooshSvg(false)
              ) : effect === 'lower_band_rule' ? (
                <div
                  className={`flex items-center gap-2 ${textAlign === 'center' ? 'justify-center' : ''}`}
                  style={{
                    width: textAlign === 'center' ? '48%' : '56%',
                    marginTop: `${Math.max(4, Math.round(22 * textScale))}px`,
                  }}
                >
                  <div
                    style={{
                      width: '68%',
                      height: `${Math.max(2, Math.round(8 * textScale))}px`,
                      backgroundColor: accentHex,
                    }}
                  />
                  <div
                    style={{
                      width: '32%',
                      height: `${Math.max(1, Math.round(3 * textScale))}px`,
                      backgroundColor: typography.textColor || '#FFFFFF',
                      opacity: 0.65,
                    }}
                  />
                </div>
              ) : effect === 'cinematic_tracking' ? (
                <div
                  className="rounded-full"
                  style={{
                    width: '28%',
                    height: `${Math.max(1, Math.round(2.5 * textScale))}px`,
                    marginTop: `${Math.max(3, Math.round(18 * textScale))}px`,
                    backgroundColor: accentHex,
                    opacity: 0.78,
                  }}
                />
              ) : null;

            const renderAnimatedParagraph = (
              keyId: string,
              formattedLine: string,
              lineStyle: React.CSSProperties,
              lineIdx: number,
              totalLines: number,
              extraClass = '',
              gradientCss?: React.CSSProperties
            ) => {
              const styledContent = renderStyledLineContent(formattedLine, lineIdx, totalLines);
              const isWordCascade =
                typeof styledContent === 'string' &&
                !gradientCss &&
                (activeAnimType === 'char_stagger' ||
                  activeAnimType === 'word_stagger' ||
                  ((activeAnimType === 'staircase_cascade' || activeAnimType === 'split_converge') &&
                    totalLines === 1 &&
                    formattedLine.trim().split(/\s+/).length >= 2));
              const showBetweenSwoosh =
                effect === 'brush_swoosh_underline' && totalLines >= 2 && lineIdx === 0;
              const showEchoGhost =
                effect === 'stacked_echo_ghost' && (lineIdx === 0 || (totalLines > 1 && lineIdx === totalLines - 1));

              if (effect === 'strip_bars') {
                return (
                  <p
                    key={keyId}
                    className={`whitespace-pre-wrap break-words ${extraClass} ${transitionClass}`}
                    style={lineStyle}
                  >
                    {styledContent}
                  </p>
                );
              }

              const { animationDuration, animationDelay, ...textCss } = lineStyle;
              const echoShiftY = Math.max(2, Math.round(12 * textScale));
              const echoShiftX = Math.max(2, Math.round(10 * textScale));
              return (
                <React.Fragment key={keyId}>
                  <div className="ew-anim-line-wrap max-w-full min-w-0 relative">
                    {showEchoGhost && (
                      <p
                        aria-hidden="true"
                        className={`whitespace-pre-wrap break-words max-w-full min-w-0 pointer-events-none select-none absolute inset-0 ${extraClass}`}
                        style={{
                          ...textCss,
                          color: 'transparent',
                          WebkitTextFillColor: 'transparent',
                          WebkitTextStroke: `${Math.max(1, Number((2 * textScale).toFixed(2)))}px ${accentHex}`,
                          opacity: 0.28,
                          transform: `translate(${echoShiftX}px, ${echoShiftY}px)`,
                          textShadow: 'none',
                          backgroundColor: 'transparent',
                        }}
                      >
                        {formattedLine}
                      </p>
                    )}
                    <p className={`whitespace-pre-wrap break-words max-w-full min-w-0 relative z-[1] ${extraClass}`} style={textCss}>
                      {isWordCascade ? (
                        renderLineWordsForAnim(styledContent, formattedLine, lineIdx * 105)
                      ) : (
                        <span
                          className={`ew-anim-inner inline-block max-w-full min-w-0 break-words ${transitionClass}`}
                          style={{ animationDuration, animationDelay, ...(gradientCss || {}) }}
                        >
                          {styledContent}
                        </span>
                      )}
                    </p>
                  </div>
                  {showBetweenSwoosh && renderBrushSwooshSvg(true)}
                </React.Fragment>
              );
            };

            if (isTwoWordsProgressive) {
              const activePx = Math.max(
                8,
                Math.round(Math.min(layout.fontSize, 300) * textScale)
              );
              const nextPx = Math.max(
                6,
                Math.round(Math.max(36, Math.min(96, layout.fontSize * 0.56)) * textScale)
              );
              return (
                <div className={`w-full max-w-full min-w-0 mx-auto flex flex-col justify-center ${alignItemsClass} transition-opacity duration-200 ease-out`}>
                  <div
                    key={`twp-active-${slide.id}-${twoWordsData.activeLines.join('|')}-${effect}-${motionStyle}-${typography.textAnimation || typography.transition || 'none'}-${animDurationMs}-${animationNonce}`}
                    data-text-frame="true"
                    className={`flex flex-col ${alignItemsClass}`}
                    style={activeFrameStyle}
                  >
                    {renderDoubleRuleTop()}
                    {twoWordsData.activeLines.map((line, i) => {
                      const kineticRole = resolveProgressiveKineticRole(i, twoWordsData.activeLines.length);
                      const { text: formattedLine, style: lineStyle, gradientCss } = getLineStyleForEffect(
                        line,
                        i,
                        twoWordsData.activeLines.length,
                        activePx,
                        kineticRole
                      );
                      return renderAnimatedParagraph(
                        `${i}-${line}`,
                        formattedLine,
                        lineStyle,
                        i,
                        twoWordsData.activeLines.length,
                        'tracking-[-0.015em]',
                        gradientCss
                      );
                    })}
                    {renderDoubleRuleBottom(twoWordsData.activeLines.length)}
                  </div>

                  {twoWordsData.previewLines.length > 0 && (
                    <div
                      key={`twp-next-${slide.id}-${twoWordsData.previewLines.join('|')}`}
                      className={`w-full max-w-full min-w-0 flex flex-col ${alignItemsClass} transition-opacity duration-300 ease-out`}
                      style={{
                        marginTop: `${Math.max(4, Math.round(28 * textScale))}px`,
                        rowGap: `${Math.max(1, Math.round(6 * textScale))}px`,
                      }}
                    >
                      {twoWordsData.previewLines.map((nextLn, i) => (
                        <p
                          key={i}
                          className="leading-[1.2] whitespace-pre-wrap break-words max-w-full min-w-0"
                          style={{
                            fontFamily: resolveFontStack(typography.fontFamily),
                            fontWeight: Math.max(500, typography.fontWeight - 200),
                            fontSize: `${nextPx}px`,
                            color: typography.textColor,
                            opacity: 0.56,
                            textShadow: previewShadowStyle,
                          }}
                        >
                          {nextLn}
                        </p>
                      ))}
                    </div>
                  )}

                  {slide.reference && (
                    <p
                      className="font-medium text-amber-200/95 tracking-wide max-w-full break-words"
                      style={{
                        marginTop: `${Math.max(3, Math.round(20 * textScale))}px`,
                        fontSize: `${Math.max(6, Math.round(32 * textScale))}px`,
                        textShadow: '0 2px 12px rgba(0,0,0,0.92)',
                      }}
                    >
                      {slide.reference}
                      {slide.bibleVersion ? ` (${slide.bibleVersion})` : ''}
                    </p>
                  )}
                </div>
              );
            }

            if (isProgressiveDualLine) {
              const line1Items = twoLineGroupLayout?.line1Lines ?? layout.lines;
              const line2Items = twoLineGroupLayout?.line2Lines ?? (progressivePair.previewLine ? [progressivePair.previewLine] : []);
              const line1MinHeightPx = twoLineGroupLayout
                ? Math.max(10, Math.round(twoLineGroupLayout.line1SlotHeightPx * textScale))
                : undefined;
              const line2MinHeightPx = twoLineGroupLayout
                ? Math.max(10, Math.round(twoLineGroupLayout.line2SlotHeightPx * textScale))
                : undefined;
              const baseGap = twoLineGroupLayout ? Math.max(16, twoLineGroupLayout.fontSize * 0.24) : 24;
              const extraGap = Math.max(0, typography.lineSpacingPx || 0);
              const slotGapPx = Math.max(4, Math.round((baseGap + extraGap) * textScale));

              const progStyle = typography.progressiveStyle || 'top_to_bottom';
              const isBottomToTop = progStyle === 'bottom_to_top';
              const isHighlightProg = progStyle === 'highlight';
              const line2AnimClass =
                progStyle === 'fade'
                  ? 'ew-anim-fade'
                  : progStyle === 'mask'
                  ? 'ew-anim-mask_reveal'
                  : progStyle === 'slide'
                  ? 'ew-anim-slide_right'
                  : progStyle === 'highlight'
                  ? 'ew-anim-progressive_highlight'
                  : progStyle === 'bottom_to_top'
                  ? 'ew-anim-fade_down'
                  : transitionClass || 'ew-anim-fade_up';

              const line1Slot = (
                <div
                  key={`prog-line1-${progressivePair.activeLine}-${effect}-${motionStyle}-${progStyle}-${typography.textAnimation || typography.transition || 'none'}-${animDurationMs}-${animationNonce}`}
                  className={`w-full max-w-full min-w-0 flex flex-col justify-end ${alignItemsClass}`}
                  style={{
                    minHeight: line1MinHeightPx ? `${line1MinHeightPx}px` : undefined,
                    marginTop: isBottomToTop ? `${slotGapPx}px` : undefined,
                  }}
                >
                  {line1Items.map((line, i) => {
                    const kineticRole = resolveProgressiveKineticRole(i, line1Items.length);
                    const { text: formattedLine, style: lineStyle, gradientCss } = getLineStyleForEffect(
                      line,
                      i,
                      line1Items.length,
                      scaledTwoLinePx,
                      kineticRole
                    );
                    const highlightedStyle: React.CSSProperties = isHighlightProg
                      ? {
                          ...lineStyle,
                          color: typography.textColor,
                          opacity: 1,
                        }
                      : lineStyle;
                    return renderAnimatedParagraph(
                      `l1-${i}-${line}`,
                      formattedLine,
                      highlightedStyle,
                      i,
                      line1Items.length,
                      'tracking-[-0.01em]',
                      gradientCss
                    );
                  })}
                </div>
              );

              const line2Slot = (
                <div
                  className={`w-full max-w-full min-w-0 flex flex-col justify-start ${alignItemsClass}`}
                  style={{
                    marginTop: isBottomToTop ? undefined : `${slotGapPx}px`,
                    minHeight: line2MinHeightPx ? `${line2MinHeightPx}px` : undefined,
                  }}
                >
                  {line2Items.length > 0 && (
                    <div
                      key={`prog-line2-${slide.id}-${progressivePair.previewLine}-${progStyle}-${animationNonce}`}
                      className={`w-full max-w-full min-w-0 flex flex-col ${alignItemsClass} ${line2AnimClass}`}
                      style={{ animationDuration: `${animDurationMs}ms` }}
                    >
                      {line2Items.map((nextLn, i) => (
                        <p
                          key={`l2-${i}-${nextLn}`}
                          className="whitespace-pre-wrap break-words max-w-full min-w-0 tracking-[-0.01em]"
                          style={{
                            fontFamily: resolveFontStack(typography.fontFamily),
                            fontWeight: typography.fontWeight,
                            fontSize: `${scaledTwoLinePx}px`,
                            lineHeight: twoLineGroupLayout?.lineHeightMultiplier ?? typography.lineHeight ?? 1.18,
                            letterSpacing: typography.letterSpacingEm ? `${typography.letterSpacingEm}em` : undefined,
                            color: isHighlightProg ? (typography.accentColor || typography.textColor) : typography.textColor,
                            opacity: isHighlightProg ? 0.52 : 0.72,
                            textShadow: textShadowStyle,
                            overflowWrap: 'break-word',
                            ...textStrokeExtras,
                            ...hdFontCrispCss,
                          }}
                        >
                          {nextLn}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              );

              return (
                <div
                  className={`w-full max-w-full min-w-0 flex flex-col justify-center ${alignItemsClass} transition-opacity duration-200 ease-out`}
                  style={{
                    maxWidth: `${resolvedMaxWidthPct}%`,
                    marginLeft: textAlign === 'left' ? 0 : 'auto',
                    marginRight: textAlign === 'right' ? 0 : 'auto',
                  }}
                >
                  {/* Group Container: Line 1 & Line 2 share ONE unified font size & stable vertical anchor */}
                  <div
                    data-text-frame="true"
                    className={`w-full flex flex-col ${alignItemsClass}`}
                    style={activeFrameStyle}
                  >
                    {renderDoubleRuleTop()}
                    {isBottomToTop ? (
                      <>
                        {line2Slot}
                        {line1Slot}
                      </>
                    ) : (
                      <>
                        {line1Slot}
                        {line2Slot}
                      </>
                    )}
                    {renderDoubleRuleBottom(line1Items.length + line2Items.length)}
                  </div>

                  {slide.reference && (
                    <p
                      className="font-medium text-amber-200/95 tracking-wide max-w-full break-words"
                      style={{
                        marginTop: `${Math.max(3, Math.round(20 * textScale))}px`,
                        fontSize: `${Math.max(6, Math.round(32 * textScale))}px`,
                        textShadow: '0 2px 12px rgba(0,0,0,0.92)',
                      }}
                    >
                      {slide.reference}
                      {slide.bibleVersion ? ` (${slide.bibleVersion})` : ''}
                    </p>
                  )}
                </div>
              );
            }

            if (isScriptureSlide && bibleLayout) {
              const bibleAnimClass = getTextAnimationClass(resolvedBibleTyp.textAnimation, 'fade');
              const bibleFontPx = Math.max(7, Number((bibleLayout.fontSize * textScale).toFixed(2)));
              const refBasePx = resolvedBibleTyp.referenceFontSize ?? Math.max(36, Math.round(bibleLayout.fontSize * 0.45));
              const refFontPx = Math.max(6.5, Number((refBasePx * textScale).toFixed(2)));
              const bibleShadow = resolvedBibleTyp.textShadow
                ? `0 ${Math.max(1, Math.round(4 * textScale))}px ${Math.max(4, Math.round(20 * textScale))}px rgba(0,0,0,0.94), 0 ${Math.max(1, Math.round(2 * textScale))}px ${Math.max(2, Math.round(7 * textScale))}px rgba(0,0,0,0.85)`
                : 'none';
              const bibleStroke: React.CSSProperties = resolvedBibleTyp.textOutline
                ? {
                    WebkitTextStroke: `${Math.max(0.5, Number((4.5 * textScale).toFixed(2)))}px ${resolvedBibleTyp.outlineColor}`,
                    paintOrder: 'stroke fill',
                  }
                : {};
              const refBadge = slide.reference ? (
                <div
                  className={`flex flex-col max-w-full min-w-0 ${
                    resolvedBibleTyp.textAlign === 'left'
                      ? 'items-start'
                      : resolvedBibleTyp.textAlign === 'right'
                      ? 'items-end'
                      : 'items-center'
                  }`}
                  style={{
                    marginBottom:
                      resolvedBibleTyp.referencePosition === 'top'
                        ? `${Math.max(4, Math.round(24 * textScale))}px`
                        : 0,
                    marginTop:
                      resolvedBibleTyp.referencePosition === 'bottom'
                        ? `${Math.max(4, Math.round(26 * textScale))}px`
                        : 0,
                  }}
                >
                  <p
                    className="font-display font-extrabold tracking-[0.03em] max-w-full break-words"
                    style={{
                      fontFamily: resolveFontStack(resolvedBibleTyp.fontFamily),
                      fontSize: `${refFontPx}px`,
                      color: resolvedBibleTyp.referenceColor,
                      textShadow: bibleShadow,
                      ...hdFontCrispCss,
                    }}
                  >
                    {slide.reference}
                    {slide.bibleVersion ? ` (${slide.bibleVersion})` : ''}
                  </p>
                  {resolvedBibleTyp.referencePosition === 'top' && (
                    <div
                      className="rounded-full"
                      style={{
                        marginTop: `${Math.max(2, Math.round(10 * textScale))}px`,
                        height: `${Math.max(1, Math.round(3 * textScale))}px`,
                        width: `${Math.max(24, Math.round(220 * textScale))}px`,
                        backgroundColor: resolvedBibleTyp.referenceColor,
                        opacity: 0.72,
                      }}
                    />
                  )}
                </div>
              ) : null;

              return (
                <div
                  key={`bible-${slide.id}-${slide.text}-${resolvedBibleTyp.textAnimation || 'fade'}-${animDurationMs}-${animationNonce}`}
                  data-text-frame="true"
                  className={`w-full max-w-full min-w-0 rounded-2xl ${bibleAnimClass}`}
                  style={{
                    boxSizing: 'border-box',
                    animationDuration: `${animDurationMs}ms`,
                    backgroundColor:
                      resolvedBibleTyp.textBackgroundOpacity > 0
                        ? `rgba(4, 7, 15, ${resolvedBibleTyp.textBackgroundOpacity})`
                        : 'transparent',
                    padding:
                      resolvedBibleTyp.textBackgroundOpacity > 0
                        ? `${Math.max(4, Math.round(30 * textScale))}px ${Math.max(6, Math.round(44 * textScale))}px`
                        : '0',
                  }}
                >
                  {resolvedBibleTyp.referencePosition === 'top' && refBadge}
                  <div className="space-y-0.5 max-w-full min-w-0">
                    {bibleLayout.lines.map((line, i) => (
                      <p
                        key={i}
                        className="whitespace-pre-wrap break-words max-w-full min-w-0"
                        style={{
                          fontFamily: resolveFontStack(resolvedBibleTyp.fontFamily),
                          fontWeight: resolvedBibleTyp.fontWeight,
                          fontSize: `${bibleFontPx}px`,
                          lineHeight: resolvedBibleTyp.lineHeight || 1.32,
                          color: resolvedBibleTyp.textColor,
                          textShadow: bibleShadow,
                          overflowWrap: 'break-word',
                          ...hdFontCrispCss,
                          ...bibleStroke,
                        }}
                      >
                        {line}
                      </p>
                    ))}
                  </div>
                  {resolvedBibleTyp.referencePosition === 'bottom' && refBadge}
                </div>
              );
            }

            if (isKineticMotionLyric) {
              const kineticSourceLines =
                slide.lines && slide.lines.length >= 2
                  ? slide.lines.map(applyCase)
                  : layout.lines.length > 0
                  ? layout.lines
                  : [displayText];
              const kineticRows = buildKineticLyricLines(kineticSourceLines, motionStyle);
              return (
                <div
                  key={`kinetic-${slide.id}-${displayText}-${effect}-${motionStyle}-${typography.textAnimation || typography.transition || 'none'}-${animDurationMs}-${animationNonce}`}
                  data-text-frame="true"
                  className={`w-full flex flex-col justify-center ${alignItemsClass}`}
                  style={activeFrameStyle}
                >
                  {renderDoubleRuleTop()}
                  {kineticRows.map((row, idx) => {
                    const { text: formattedLine, style: lineStyle, gradientCss } = getLineStyleForEffect(
                      row.text,
                      idx,
                      kineticRows.length,
                      scaledFontPx,
                      row.role
                    );
                    return renderAnimatedParagraph(
                      `${idx}-${row.text}`,
                      formattedLine,
                      lineStyle,
                      idx,
                      kineticRows.length,
                      '',
                      gradientCss
                    );
                  })}
                  {renderDoubleRuleBottom(kineticRows.length)}
                  {slide.reference && (
                    <p
                      className="font-medium text-amber-200/95 tracking-wide max-w-full break-words"
                      style={{
                        marginTop: `${Math.max(3, Math.round(20 * textScale))}px`,
                        fontSize: `${Math.max(6, Math.round(32 * textScale))}px`,
                        textShadow: '0 2px 10px rgba(0,0,0,0.9)',
                      }}
                    >
                      {slide.reference}
                      {slide.bibleVersion ? ` (${slide.bibleVersion})` : ''}
                    </p>
                  )}
                </div>
              );
            }

            /* STANDARD / THEMED LYRIC DISPLAY FOR 1 BARIS, 2 BARIS & PARAGRAF */
            return (
              <div
                key={`${slide.id}-${displayText}-${effect}-${motionStyle}-${typography.textAnimation || typography.transition || 'none'}-${animDurationMs}-${animationNonce}`}
                data-text-frame="true"
                className={`w-full rounded-xl flex flex-col ${alignItemsClass}`}
                style={activeFrameStyle}
              >
                {renderDoubleRuleTop()}

                {layout.lines.map((line, i) => {
                  const { text: formattedLine, style: lineStyle, gradientCss } = getLineStyleForEffect(
                    line,
                    i,
                    layout.lines.length,
                    scaledFontPx
                  );
                  return renderAnimatedParagraph(
                    `${i}-${line}`,
                    formattedLine,
                    lineStyle,
                    i,
                    layout.lines.length,
                    '',
                    gradientCss
                  );
                })}

                {renderDoubleRuleBottom(layout.lines.length)}

                {slide.reference && (
                  <p
                    className="font-medium text-amber-200/95 tracking-wide max-w-full break-words"
                    style={{
                      marginTop: `${Math.max(3, Math.round(20 * textScale))}px`,
                      fontSize: `${Math.max(6, Math.round(32 * textScale))}px`,
                      textShadow: '0 2px 10px rgba(0,0,0,0.9)',
                    }}
                  >
                    {slide.reference}
                    {slide.bibleVersion ? ` (${slide.bibleVersion})` : ''}
                  </p>
                )}
              </div>
            );
          })()}
          </div>
        </div>
      ) : null}

      {/* EasyWorship Live Alert / Lower-Third Bar (overlays cleanly without interrupting lyrics) */}
      {alertVisible && alertMessage.trim() && (() => {
        const normalizedAlert = alertMessage.trim().toUpperCase();
        const baseAlertFont =
          normalizedAlert.length <= 28
            ? 74
            : normalizedAlert.length <= 52
            ? 62
            : normalizedAlert.length <= 85
            ? 52
            : 44;
        const scaledAlertFont = Math.max(10, Math.round(baseAlertFont * effectiveScale));
        const alertPadY = Math.max(4, Math.round(22 * effectiveScale));
        const alertPadX = Math.max(8, Math.round(48 * effectiveScale));
        const alertBorderPx = Math.max(1, Math.round(4 * effectiveScale));
        return (
          <div
            className="absolute inset-x-0 bottom-0 z-20 bg-slate-950/94 flex items-center justify-center shadow-[0_-10px_30px_rgba(0,0,0,0.65)]"
            style={{
              borderTop: `${alertBorderPx}px solid rgba(251, 191, 36, 0.88)`,
              paddingTop: `${alertPadY}px`,
              paddingBottom: `${alertPadY}px`,
              paddingLeft: `${alertPadX}px`,
              paddingRight: `${alertPadX}px`,
            }}
          >
            <p
              className="font-display font-extrabold uppercase text-amber-300 text-center w-full break-words line-clamp-2"
              style={{
                fontSize: `${scaledAlertFont}px`,
                lineHeight: 1.16,
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
                textShadow: '0 2px 10px rgba(0, 0, 0, 0.95)',
              }}
            >
              {normalizedAlert}
            </p>
          </div>
        );
      })()}
    </div>
  );
});
