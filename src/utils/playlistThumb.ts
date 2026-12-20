import type {
  MediaItem,
  MotionBackdropPreset,
  MotionEngineConfig,
  MotionPalette,
  PlaylistItem,
  WorshipTheme,
} from '@/src/types';
import { isMotionEngine2Preset } from '@/src/components/MotionCanvasRenderer';
import { extractYouTubeVideoId, getYouTubeThumbnailUrl } from '@/src/utils/youtube';
import {
  probeLocalMediaMetadata,
  type LocalFolderMediaEntry,
} from '@/src/utils/localFolderMedia';
import { isPersistentMediaRef } from '@/src/utils/persistentMediaDb';

export type PlaylistThumbKind =
  | 'youtube'
  | 'image'
  | 'video'
  | 'motion_engine2'
  | 'motion_palette'
  | 'color'
  | 'audio';

export interface PlaylistThemeSwatch {
  themeName: string;
  backgroundType: 'motion' | 'image' | 'video' | 'color';
  backgroundUrl?: string;
  backgroundColor?: string;
  motionPreset?: MotionBackdropPreset;
  customMotionPalette?: MotionPalette;
}

export interface PlaylistThumbDescriptor {
  kind: PlaylistThumbKind;
  themeName?: string;
  hasCustomTheme?: boolean;
  /** Resolved image URL (for kind === 'image', or poster/base image if available). */
  imageUrl?: string;
  /** Video URL to probe for a cached frame when mediaThumbnailUrl is absent. */
  videoUrl?: string;
  /** Pre-saved lightweight thumbnail URL from media library / folder index. */
  mediaThumbnailUrl?: string;
  /** YouTube thumbnail URL when kind === 'youtube'. */
  youtubeThumbUrl?: string;
  /** Motion preset & config for motion backdrops (or overlay on video theme). */
  motionPreset?: MotionBackdropPreset;
  motionConfig?: Partial<MotionEngineConfig>;
  customMotionPalette?: MotionPalette;
  /** Solid or base fallback color. */
  backgroundColor?: string;
  /** For audio media with an applied theme backdrop underneath the icon. */
  backdropKind?: 'image' | 'video' | 'motion_engine2' | 'motion_palette' | 'color';
  /** Optional corner swatch for media items that have an explicit/companion theme applied. */
  themeSwatch?: PlaylistThemeSwatch;
}

const VIDEO_EXT_RE = /\.(mp4|webm|mov|mkv|avi|m4v)(\?|#|$)/i;

function looksLikeVideoUrl(url?: string): boolean {
  if (!url) return false;
  return VIDEO_EXT_RE.test(url);
}

export function buildMediaThumbnailMap(
  mediaItems: MediaItem[] = [],
  folderEntries: LocalFolderMediaEntry[] = []
): Map<string, string> {
  const map = new Map<string, string>();
  const register = (key: string | undefined, thumb: string | undefined, mediaType?: string) => {
    if (!key || !thumb) return;
    if (mediaType === 'video' && thumb === key) return;
    if (looksLikeVideoUrl(thumb)) return;
    if (!map.has(key)) map.set(key, thumb);
  };

  for (const m of mediaItems) {
    const thumb = m.thumbnailUrl || (m.mediaType === 'image' ? m.url : '');
    register(m.id, thumb, m.mediaType);
    register(m.url, thumb, m.mediaType);
  }
  for (const e of folderEntries) {
    const thumb = e.thumbnailUrl || (e.mediaType === 'image' ? e.url : '');
    register(e.id, thumb, e.mediaType);
    register(e.url, thumb, e.mediaType);
  }
  return map;
}

function findTheme(
  themes: WorshipTheme[] | undefined,
  id?: string | null
): WorshipTheme | undefined {
  if (!id || !themes || themes.length === 0) return undefined;
  return themes.find((t) => t.id === id);
}

function buildSwatch(theme: WorshipTheme): PlaylistThemeSwatch {
  const motionBaseImage =
    theme.backgroundType === 'motion' &&
    theme.motionConfig?.baseMediaType === 'image' &&
    theme.motionConfig?.baseMediaUrl
      ? theme.motionConfig.baseMediaUrl
      : undefined;
  return {
    themeName: theme.name,
    backgroundType: theme.backgroundType,
    backgroundUrl:
      theme.backgroundType === 'image' ? theme.backgroundUrl : motionBaseImage,
    backgroundColor: theme.backgroundColor || theme.motionConfig?.primaryColor,
    motionPreset: theme.motionPreset,
    customMotionPalette: theme.customMotionPalette,
  };
}

function lookupSavedThumb(
  map: Map<string, string> | undefined,
  keys: Array<string | undefined>
): string | undefined {
  if (!map || map.size === 0) return undefined;
  for (const k of keys) {
    if (!k) continue;
    const hit = map.get(k);
    if (hit) return hit;
  }
  return undefined;
}

function resolveVisualBackdropDescriptor(
  source: {
    backgroundType?: 'image' | 'video' | 'color' | 'motion';
    backgroundUrl?: string;
    motionPreset?: MotionBackdropPreset;
    motionConfig?: Partial<MotionEngineConfig>;
    customMotionPalette?: MotionPalette;
    backgroundColor?: string;
  },
  extra: {
    themeName?: string;
    hasCustomTheme?: boolean;
    mediaThumbnailMap?: Map<string, string>;
    sourceId?: string;
  }
): PlaylistThumbDescriptor {
  const bgType = source.backgroundType;
  const rawUrl = source.backgroundUrl || '';
  const motionBaseUrl =
    bgType === 'motion' && source.motionConfig?.baseMediaUrl
      ? source.motionConfig.baseMediaUrl
      : '';
  const motionBaseType =
    bgType === 'motion' ? source.motionConfig?.baseMediaType : undefined;
  const rawPreset = source.motionPreset;
  const hasCustomPalette = Boolean(source.customMotionPalette);
  const bgColor = source.backgroundColor || source.motionConfig?.primaryColor;

  const ytId = extractYouTubeVideoId(rawUrl || motionBaseUrl || extra.sourceId || '');
  if (ytId) {
    return {
      kind: 'youtube',
      youtubeThumbUrl: getYouTubeThumbnailUrl(ytId),
      themeName: extra.themeName,
      hasCustomTheme: extra.hasCustomTheme,
      backgroundColor: bgColor,
    };
  }

  // Video-backed motion theme (e.g. custom motion theme with video background)
  if (bgType === 'motion' && motionBaseType === 'video' && (motionBaseUrl || rawUrl)) {
    const vidUrl = motionBaseUrl || rawUrl;
    const savedThumb = lookupSavedThumb(extra.mediaThumbnailMap, [vidUrl, rawUrl, extra.sourceId]);
    return {
      kind: 'video',
      videoUrl: vidUrl,
      mediaThumbnailUrl: savedThumb,
      motionPreset: rawPreset,
      motionConfig: source.motionConfig,
      customMotionPalette: source.customMotionPalette,
      backgroundColor: bgColor || '#140D32',
      themeName: extra.themeName,
      hasCustomTheme: extra.hasCustomTheme,
    };
  }

  // Image-backed motion theme (e.g. Natal 1-5, Ken Burns themes)
  if (bgType === 'motion' && motionBaseType === 'image' && (motionBaseUrl || rawUrl)) {
    return {
      kind: 'image',
      imageUrl: motionBaseUrl || rawUrl,
      motionPreset: rawPreset,
      motionConfig: source.motionConfig,
      backgroundColor: bgColor,
      themeName: extra.themeName,
      hasCustomTheme: extra.hasCustomTheme,
    };
  }

  // Motion Engine 2.0 procedural canvas preset (prism_immersive, aurora_flow, etc.)
  if (bgType === 'motion' && rawPreset && isMotionEngine2Preset(rawPreset)) {
    if (rawPreset === 'image_motion' && (motionBaseUrl || rawUrl) && !looksLikeVideoUrl(motionBaseUrl || rawUrl)) {
      return {
        kind: 'image',
        imageUrl: motionBaseUrl || rawUrl,
        motionPreset: rawPreset,
        motionConfig: source.motionConfig,
        backgroundColor: bgColor,
        themeName: extra.themeName,
        hasCustomTheme: extra.hasCustomTheme,
      };
    }
    return {
      kind: 'motion_engine2',
      motionPreset: rawPreset,
      motionConfig: source.motionConfig,
      backgroundColor: bgColor || '#0D0824',
      themeName: extra.themeName,
      hasCustomTheme: extra.hasCustomTheme,
    };
  }

  // Classic CSS/SVG motion palette or custom motion palette
  if (bgType === 'motion' && ((rawPreset && rawPreset !== 'none') || hasCustomPalette)) {
    return {
      kind: 'motion_palette',
      motionPreset: rawPreset,
      customMotionPalette: source.customMotionPalette,
      backgroundColor: bgColor || '#0D0824',
      themeName: extra.themeName,
      hasCustomTheme: extra.hasCustomTheme,
    };
  }

  // Direct video background (e.g. video theme on song/sermon/prayer/roster)
  if (bgType === 'video' || (!bgType && looksLikeVideoUrl(rawUrl))) {
    const savedThumb = lookupSavedThumb(extra.mediaThumbnailMap, [rawUrl, extra.sourceId]);
    return {
      kind: 'video',
      videoUrl: rawUrl || undefined,
      mediaThumbnailUrl: savedThumb,
      backgroundColor: bgColor || '#140D32',
      themeName: extra.themeName,
      hasCustomTheme: extra.hasCustomTheme,
    };
  }

  // Solid color theme
  if (bgType === 'color') {
    return {
      kind: 'color',
      backgroundColor: bgColor || '#090D1F',
      themeName: extra.themeName,
      hasCustomTheme: extra.hasCustomTheme,
    };
  }

  // Direct image background
  if (rawUrl) {
    return {
      kind: 'image',
      imageUrl: rawUrl,
      backgroundColor: bgColor,
      themeName: extra.themeName,
      hasCustomTheme: extra.hasCustomTheme,
    };
  }

  return {
    kind: 'color',
    backgroundColor: bgColor || '#120C2B',
    themeName: extra.themeName,
    hasCustomTheme: extra.hasCustomTheme,
  };
}

export interface ResolvePlaylistThumbContext {
  themes?: WorshipTheme[];
  defaultTheme?: WorshipTheme;
  songThemeMap?: Record<string, string>;
  mediaThumbnailMap?: Map<string, string>;
}

export function resolvePlaylistThumbDescriptor(
  item: PlaylistItem,
  ctx: ResolvePlaylistThumbContext = {}
): PlaylistThumbDescriptor {
  const { themes, defaultTheme, songThemeMap, mediaThumbnailMap } = ctx;
  const firstSlide = item.slides?.[0];

  // Determine the WorshipTheme associated with this item (if any)
  const overrideTheme = item.playlistThemeOverride
    ? findTheme(themes, item.themeId)
    : undefined;
  const itemTheme = findTheme(themes, item.themeId);
  const companionTheme = findTheme(themes, item.companionThemeId);
  const mappedSongTheme =
    item.type === 'song' && item.sourceId && songThemeMap?.[item.sourceId]
      ? findTheme(themes, songThemeMap[item.sourceId])
      : undefined;

  const appliedTheme =
    overrideTheme ||
    itemTheme ||
    companionTheme ||
    mappedSongTheme ||
    defaultTheme;

  // 1) Pure visual slides (PDF/PPTX graphics) always display the actual slide image
  if (firstSlide?.isVisualSlide && firstSlide.backgroundUrl) {
    return {
      kind: 'image',
      imageUrl: firstSlide.backgroundUrl,
      themeName: appliedTheme?.name,
      hasCustomTheme: Boolean(item.playlistThemeOverride),
    };
  }

  // 2) Playable/library Media items: show actual media thumbnail + optional corner swatch if a theme is applied
  if (item.type === 'media') {
    const rawCandidate = item.backgroundUrl || firstSlide?.backgroundUrl || '';
    const ytId = extractYouTubeVideoId(rawCandidate || item.sourceId || '');
    const explicitTheme = overrideTheme || companionTheme || itemTheme;
    const themeSwatch = explicitTheme ? buildSwatch(explicitTheme) : undefined;

    if (ytId) {
      return {
        kind: 'youtube',
        youtubeThumbUrl: getYouTubeThumbnailUrl(ytId),
        themeName: explicitTheme?.name,
        hasCustomTheme: Boolean(item.playlistThemeOverride || item.companionThemeId),
        themeSwatch,
      };
    }

    const isVideo =
      item.backgroundType === 'video' ||
      firstSlide?.backgroundType === 'video' ||
      item.operatorNotes === 'video' ||
      looksLikeVideoUrl(rawCandidate);
    const isAudio = !isVideo && item.operatorNotes === 'audio';

    if (isAudio) {
      const backdropTheme = explicitTheme || defaultTheme;
      const backdropDesc = backdropTheme
        ? resolveVisualBackdropDescriptor(backdropTheme, {
            themeName: backdropTheme.name,
            hasCustomTheme: Boolean(item.playlistThemeOverride || item.companionThemeId),
            mediaThumbnailMap,
            sourceId: item.sourceId,
          })
        : undefined;
      return {
        kind: 'audio',
        themeName: backdropTheme?.name,
        hasCustomTheme: Boolean(item.playlistThemeOverride || item.companionThemeId),
        backdropKind:
          backdropDesc && backdropDesc.kind !== 'youtube' && backdropDesc.kind !== 'audio'
            ? backdropDesc.kind
            : undefined,
        imageUrl: backdropDesc?.imageUrl,
        videoUrl: backdropDesc?.videoUrl,
        mediaThumbnailUrl: backdropDesc?.mediaThumbnailUrl,
        motionPreset: backdropDesc?.motionPreset,
        motionConfig: backdropDesc?.motionConfig,
        customMotionPalette: backdropDesc?.customMotionPalette,
        backgroundColor: backdropDesc?.backgroundColor || '#0D0A26',
        themeSwatch,
      };
    }

    if (isVideo) {
      const savedThumb = lookupSavedThumb(mediaThumbnailMap, [item.sourceId, rawCandidate]);
      return {
        kind: 'video',
        videoUrl: rawCandidate || undefined,
        mediaThumbnailUrl: savedThumb,
        backgroundColor: '#140D32',
        themeName: explicitTheme?.name,
        hasCustomTheme: Boolean(item.playlistThemeOverride || item.companionThemeId),
        themeSwatch,
      };
    }

    const savedImg = lookupSavedThumb(mediaThumbnailMap, [item.sourceId, rawCandidate]);
    return {
      kind: 'image',
      imageUrl: savedImg || rawCandidate || undefined,
      themeName: explicitTheme?.name,
      hasCustomTheme: Boolean(item.playlistThemeOverride || item.companionThemeId),
      themeSwatch,
    };
  }

  // 3) All non-media items (Lagu, Khotbah, Doa-Doa, Pengumuman, Jadwal, Alkitab, Countdown)
  // Priority 1: Active playlistThemeOverride pointing to an existing theme (stays in sync when theme is edited)
  if (overrideTheme) {
    return resolveVisualBackdropDescriptor(overrideTheme, {
      themeName: overrideTheme.name,
      hasCustomTheme: true,
      mediaThumbnailMap,
      sourceId: item.sourceId,
    });
  }

  // Priority 2: Explicit visual properties stored directly on the item (or its first slide)
  const itemBgType = item.backgroundType || firstSlide?.backgroundType;
  const itemBgUrl = item.backgroundUrl || firstSlide?.backgroundUrl;
  const itemMotionPreset = item.motionPreset || firstSlide?.motionPreset;
  const itemMotionConfig = item.motionConfig || firstSlide?.motionConfig;
  const itemCustomPalette = item.customMotionPalette || firstSlide?.customMotionPalette;
  const itemBgColor = item.backgroundColor || firstSlide?.backgroundColor;

  const hasExplicitVisual = Boolean(
    itemBgType || itemBgUrl || (itemMotionPreset && itemMotionPreset !== 'none') || itemCustomPalette || itemBgColor
  );

  if (hasExplicitVisual) {
    const inferredThemeName = itemTheme?.name || mappedSongTheme?.name || defaultTheme?.name;
    // Enrich missing motionConfig/customMotionPalette from matching itemTheme when item came from an older saved snapshot
    const mergedMotionConfig =
      itemMotionConfig || (itemTheme?.backgroundType === 'motion' ? itemTheme.motionConfig : undefined);
    const mergedPalette =
      itemCustomPalette || (itemTheme?.backgroundType === 'motion' ? itemTheme.customMotionPalette : undefined);
    const mergedBgUrl =
      itemBgUrl ||
      (itemBgType === 'image' || itemBgType === 'video' ? itemTheme?.backgroundUrl : undefined);

    return resolveVisualBackdropDescriptor(
      {
        backgroundType: itemBgType,
        backgroundUrl: mergedBgUrl,
        motionPreset: itemMotionPreset || (itemTheme?.backgroundType === 'motion' ? itemTheme.motionPreset : undefined),
        motionConfig: mergedMotionConfig,
        customMotionPalette: mergedPalette,
        backgroundColor: itemBgColor || itemTheme?.backgroundColor,
      },
      {
        themeName: inferredThemeName,
        hasCustomTheme: Boolean(item.playlistThemeOverride),
        mediaThumbnailMap,
        sourceId: item.sourceId,
      }
    );
  }

  // Priority 3: Inherit resolved WorshipTheme (songThemeMap or defaultTheme)
  if (appliedTheme) {
    return resolveVisualBackdropDescriptor(appliedTheme, {
      themeName: appliedTheme.name,
      hasCustomTheme: Boolean(item.playlistThemeOverride),
      mediaThumbnailMap,
      sourceId: item.sourceId,
    });
  }

  return {
    kind: 'color',
    backgroundColor: '#120C2B',
  };
}

// ---------------------------------------------------------------------------
// Sequential in-memory video-frame thumbnail extractor (max 1 concurrent)
// ---------------------------------------------------------------------------

const videoFrameCache = new Map<string, string>(); // key -> dataURL (or '' if failed)
const videoFrameListeners = new Map<string, Set<(thumb: string) => void>>();
const videoFrameQueue: string[] = [];
const videoFrameQueuedSet = new Set<string>();
let videoFrameWorkerRunning = false;

function notifyVideoFrameListeners(key: string, thumb: string) {
  const subs = videoFrameListeners.get(key);
  if (!subs) return;
  for (const cb of subs) cb(thumb);
  videoFrameListeners.delete(key);
}

async function pumpVideoFrameQueue() {
  if (videoFrameWorkerRunning) return;
  videoFrameWorkerRunning = true;
  try {
    while (videoFrameQueue.length > 0) {
      const nextUrl = videoFrameQueue.shift()!;
      videoFrameQueuedSet.delete(nextUrl);
      if (videoFrameCache.has(nextUrl)) {
        notifyVideoFrameListeners(nextUrl, videoFrameCache.get(nextUrl) || '');
        continue;
      }
      try {
        const res = await probeLocalMediaMetadata(nextUrl, 'video');
        const thumb = res.thumbnailUrl && !looksLikeVideoUrl(res.thumbnailUrl) ? res.thumbnailUrl : '';
        videoFrameCache.set(nextUrl, thumb);
        notifyVideoFrameListeners(nextUrl, thumb);
      } catch {
        videoFrameCache.set(nextUrl, '');
        notifyVideoFrameListeners(nextUrl, '');
      }
    }
  } finally {
    videoFrameWorkerRunning = false;
  }
}

export function getCachedVideoThumbnail(videoUrl?: string): string | undefined {
  if (!videoUrl) return undefined;
  return videoFrameCache.get(videoUrl);
}

export function subscribeVideoThumbnail(
  videoUrl: string,
  onReady: (thumb: string) => void
): () => void {
  if (!videoUrl || typeof document === 'undefined') return () => {};
  // Skip non-HTTP/non-blob/non-persistent empty strings
  if (!isPersistentMediaRef(videoUrl) && !/^(https?:|blob:|data:|\/)/i.test(videoUrl)) {
    return () => {};
  }
  if (videoFrameCache.has(videoUrl)) {
    onReady(videoFrameCache.get(videoUrl) || '');
    return () => {};
  }

  let subs = videoFrameListeners.get(videoUrl);
  if (!subs) {
    subs = new Set();
    videoFrameListeners.set(videoUrl, subs);
  }
  subs.add(onReady);

  if (!videoFrameQueuedSet.has(videoUrl)) {
    videoFrameQueuedSet.add(videoUrl);
    videoFrameQueue.push(videoUrl);
    void pumpVideoFrameQueue();
  }

  return () => {
    const current = videoFrameListeners.get(videoUrl);
    if (current) {
      current.delete(onReady);
      if (current.size === 0) videoFrameListeners.delete(videoUrl);
    }
  };
}
