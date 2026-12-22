import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bell,
  Bookmark,
  BookOpen,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  EyeOff,
  FileUp,
  Film,
  Filter,
  FolderOpen,
  FolderPlus,
  Globe,
  GripVertical,
  History,
  Image as ImageIcon,
  Languages,
  LayoutGrid,
  Layers,
  ListChecks,
  ListPlus,
  Lock,
  Maximize2,
  MessageSquare,
  Monitor,
  MonitorOff,
  MoreVertical,
  Music2,
  Palette,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  Save,
  Search,
  Send,
  SkipBack,
  SkipForward,
  Sliders,
  Smartphone,
  Sparkles,
  Square,
  Star,
  Trash2,
  Tv2,
  Type as TypeIcon,
  Unlock,
  Upload,
  VolumeX,
  Wand2,
  X,
  Youtube,
  Zap,
} from 'lucide-react';
import { api } from '@/src/services/api';
import {
  getAvailableMonitors,
  getDisplayEnvironmentInfo,
  isTauriDesktop,
  isTauriOutputFullscreen,
  openStageInExternalBrowser,
  setTauriOutputFullscreen,
  type DisplayEnvironmentInfo,
  type DisplayMonitorInfo,
} from '@/src/services/platform';
import {
  closeOutputWindow,
  isOutputWindowOpen,
  openOutputWindow,
  subscribeOutputWindowStatus,
  toggleOutputWindow,
} from '@/src/services/outputWindowManager';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import {
  MOTION_PALETTES,
  SlideCanvas,
  renderTemaProceduralArt,
} from '@/src/components/SlideCanvas';
import {
  MotionCanvasRenderer,
  isMotionEngine2Preset,
} from '@/src/components/MotionCanvasRenderer';
import {
  buildMediaThumbnailMap,
  getCachedVideoThumbnail,
  resolvePlaylistThumbDescriptor,
  subscribeVideoThumbnail,
  type PlaylistThemeSwatch,
} from '@/src/utils/playlistThumb';
import { ScheduleItemEditorModal } from '@/src/components/ScheduleItemEditorModal';
import {
  MediaItemEditorModal,
  type MediaEditorTarget,
} from '@/src/components/MediaItemEditorModal';
import { ThemeEditorModal } from '@/src/components/ThemeEditorModal';
import { AiThemeStudioModal } from '@/src/components/AiThemeStudioModal';
import { LogoConfigModal } from '@/src/components/LogoConfigModal';
import { LyricsToolsModal } from '@/src/components/LyricsToolsModal';
import { DocumentImportModal } from '@/src/components/DocumentImportModal';
import { SongCueEditorToolbar } from '@/src/components/SongCueEditorToolbar';
import {
  PreviewMediaStageControls,
  type PreviewMediaDescriptor,
} from '@/src/components/PreviewMediaStageControls';
import {
  publishConsoleToolbarFlags,
  subscribeConsoleHeaderActions,
} from '@/src/utils/consoleCommandBridge';
import {
  dispatchAttachSongToPreviewMedia,
  saveMediaSongBinding,
} from '@/src/utils/mediaLyricsSync';
import { deduplicateSongLyrics, generateSlidesFromLyrics, resolveFontStack } from '@/src/utils/dynamicLyrics';
import {
  analyzeSongCuesHeuristic,
  extractManualCuesFromRawLyrics,
  mergeSongCuesOnSave,
  normalizeCueAnchor,
  resolveSongCueSlides,
} from '@/src/utils/lyricsTools';
import {
  DEFAULT_LOGO_CONFIG,
  MOTION_BACKDROP_PRESETS,
  MOTION_LYRIC_LAYOUT_OPTIONS,
  TEXT_ANIMATION_OPTIONS,
  TEXT_EFFECT_OPTIONS,
  WORSHIP_FONT_OPTIONS,
  sortWorshipThemesForGallery,
} from '@/src/utils/worshipThemes';
import {
  downloadThemeJsonFile,
  exportThemeToJson,
  exportThemesPackToJson,
  parseImportedThemesJson,
} from '@/src/utils/themePortability';
import {
  downloadSongExportFile,
  exportSingleSongToJson,
  exportSingleSongToTxt,
  exportSongsPackToJson,
  parseImportedSongsFromFile,
  type ParsedImportedSongInput,
} from '@/src/utils/songPortability';
import { getOrRotateDailyBannerVerse } from '@/src/utils/dailyBannerVerse';
import {
  getVisibleSelectionStats,
  pruneMissingSongSelections,
  toggleAllVisibleSongsSelection,
  toggleSongSelection,
} from '@/src/utils/songSelection';
import {
  isPersistentMediaRef,
  savePersistentMediaFromFile,
  useResolvedMediaUrl,
} from '@/src/utils/persistentMediaDb';
import { relinkPlaylistMediaItems } from '@/src/utils/localFolderMedia';
import {
  buildYouTubeWatchUrl,
  extractYouTubeVideoId,
  getYouTubeThumbnailUrl,
} from '@/src/utils/youtube';
import {
  buildCustomScheduleSlides,
  getDefaultBackgroundForScheduleKind,
  getScheduleKindBadge,
  isIndependentScheduleType,
  loadDefaultScheduleTypography,
  resetDefaultScheduleTypography,
  saveDefaultScheduleTypography,
} from '@/src/utils/scheduleSlides';
import {
  applyCompanionLyricPatchToItem,
  filterPlaylistItemsByCategory,
  getPlaylistCategoryCounts,
  isPlayableMediaPlaylistItem,
  PLAYLIST_CATEGORY_OPTIONS,
  resolvePlaylistItemEditorKind,
  type CompanionLyricPatch,
  type PlaylistCategoryFilter,
} from '@/src/utils/playlistCategoryHelpers';
import {
  playlistToServiceOrderItems,
  serviceToPlaylistItems,
  summarizePlaylistForService,
} from '@/src/utils/servicePlaylistSync';
import {
  BIBLE_BOOKS,
  formatIndonesianBibleRefVerbose,
  parseIndonesianBibleVoiceQuery,
} from '@/src/utils/bibleEngine';
import {
  buildMediaSyncKey,
  clearPreviewMediaSnapshot,
  postMediaSyncMessage,
  subscribeMediaSyncMessages,
} from '@/src/utils/mediaSyncChannel';
import { formatBytes, formatDuration } from '@/src/lib/utils';
import { Button } from '@/src/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, Switch } from '@/src/components/ui/controls';
import { Input, Textarea } from '@/src/components/ui/input';
import type {
  BibleBookmark,
  BibleHistoryItem,
  BibleImportValidationReport,
  BibleVerse,
  BibleVersion,
  LyricsDisplayMode,
  MediaCategory,
  MediaItem,
  MotionLyricLayout,
  PlaylistItem,
  RemoteDevice,
  SlideContent,
  Song,
  SongCueMarkers,
  TextEffectStyle,
  TextEntranceAnimation,
  MotionBackdropPreset,
  MotionPalette,
  TypographyConfig,
  WorshipService,
  WorshipTheme,
  YouTubeVideoItem,
} from '@/src/types';

type ResourceTab = 'songs' | 'bible' | 'media' | 'stage_lan';

const ResolvedMediaThumb = React.memo(function ResolvedMediaThumb({ item }: { item: MediaItem }) {
  // For videos, NEVER read multi-hundred-MB video blobs from IndexedDB or mount live <video> decoders
  // just to show a card thumbnail — only resolve lightweight image URLs or static JPEG thumbnails!
  const shouldResolveMainUrl = item.mediaType === 'image';
  const resolvedUrl = useResolvedMediaUrl(shouldResolveMainUrl ? item.url : undefined);
  const resolvedThumb = useResolvedMediaUrl(item.thumbnailUrl);
  const safeUrl = shouldResolveMainUrl
    ? isPersistentMediaRef(item.url)
      ? resolvedUrl
      : resolvedUrl || item.url
    : undefined;
  const safeThumb = isPersistentMediaRef(item.thumbnailUrl)
    ? resolvedThumb
    : resolvedThumb || item.thumbnailUrl;

  if (item.mediaType === 'image') {
    return safeUrl ? (
      <img
        src={safeUrl}
        alt={item.title}
        loading="lazy"
        decoding="async"
        className="w-full h-full object-cover"
      />
    ) : (
      <div className="w-full h-full flex items-center justify-center bg-slate-950 text-violet-300/60 text-[10px]">
        Memuat foto...
      </div>
    );
  }
  if (item.mediaType === 'video') {
    if (safeThumb && safeThumb !== item.url) {
      return (
        <img
          src={safeThumb}
          alt={item.title}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover"
        />
      );
    }
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0F0A24] via-[#171038] to-[#1D1342] text-violet-200/85 gap-1">
        <Film className="h-5 w-5 text-violet-300" />
        <span className="text-[10px] font-semibold tracking-wide">VIDEO</span>
      </div>
    );
  }
  return (
    <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0D0822] to-sky-950/60 text-sky-300 gap-1">
      <Music2 className="h-5 w-5" />
      <span className="text-[10px] font-semibold">AUDIO TRACK</span>
    </div>
  );
});

const LiveMediaClockLabel = React.memo(function LiveMediaClockLabel({
  activeMediaKey,
}: {
  activeMediaKey: string;
}) {
  const [clock, setClock] = useState<{ sec: number; dur: number } | null>(null);

  useEffect(() => {
    if (!activeMediaKey) {
      setClock(null);
      return;
    }
    return subscribeMediaSyncMessages((msg) => {
      if (!('mediaKey' in msg) || msg.mediaKey !== activeMediaKey) return;
      if (msg.type === 'sync' || msg.type === 'live_time_report') {
        const nextSec = Math.max(0, Math.floor(msg.currentTime || 0));
        const nextDur = msg.duration && msg.duration > 0 ? Math.floor(msg.duration) : 0;
        setClock((prev) => {
          const resolvedDur = nextDur > 0 ? nextDur : prev?.dur ?? 0;
          if (prev && prev.sec === nextSec && prev.dur === resolvedDur) return prev;
          return { sec: nextSec, dur: resolvedDur };
        });
      }
    });
  }, [activeMediaKey]);

  if (!clock) return <>Sinkron dengan Preview</>;
  return (
    <>
      Durasi Sinkron {formatDuration(clock.sec)}
      {clock.dur > 0 ? ` / ${formatDuration(clock.dur)}` : ''}
    </>
  );
});

const WORSHIP_FONTS = WORSHIP_FONT_OPTIONS;

const TEXT_COLOR_SWATCHES = [
  { hex: '#FFFFFF', label: 'Putih' },
  { hex: '#FEF08A', label: 'Kuning Emas' },
  { hex: '#BAE6FD', label: 'Biru Terang' },
  { hex: '#FDE68A', label: 'Krem Hangat' },
] as const;

const MEDIA_CATEGORIES: Array<'Semua' | MediaCategory> = [
  'Semua',
  'Worship Backgrounds',
  'Videos',
  'Audio',
  'Generated AI Media',
  'Imported Media',
];

const THEME_PREVIEW_SLIDE = {
  id: 'theme-card-sample',
  label: 'Motion Lyric',
  sectionType: 'chorus' as const,
  text: 'YESUS KAU\nKEKUATAN\nDI HIDUPKU',
  lines: ['YESUS KAU', 'KEKUATAN', 'DI HIDUPKU'],
};

interface ThemeGalleryCardProps {
  theme: WorshipTheme;
  isDefault: boolean;
  isPreviewActive: boolean;
  isOverriddenBuiltIn: boolean;
  lowSpecMode: boolean;
  onApply: (theme: WorshipTheme, target: 'preview' | 'live') => void;
  onSetDefault: (themeId: string) => void;
  onPickPlaylist: (theme: WorshipTheme) => void;
  onDragThemeStart: (themeId: string) => void;
  onDragThemeEnd: () => void;
  onEdit: (theme: WorshipTheme) => void;
  onDuplicate: (theme: WorshipTheme) => void;
  onExport: (theme: WorshipTheme) => void;
  onResetBuiltIn: (themeId: string) => void;
  onDelete: (themeId: string) => void;
}

const ThemeGalleryCard = React.memo(function ThemeGalleryCard({
  theme: t,
  isDefault,
  isPreviewActive,
  isOverriddenBuiltIn,
  lowSpecMode,
  onApply,
  onSetDefault,
  onPickPlaylist,
  onDragThemeStart,
  onDragThemeEnd,
  onEdit,
  onDuplicate,
  onExport,
  onResetBuiltIn,
  onDelete,
}: ThemeGalleryCardProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [hoverNonce, setHoverNonce] = useState(0);

  const motionPresetMeta = MOTION_BACKDROP_PRESETS.find((p) => p.id === t.motionPreset);
  const animMeta = TEXT_ANIMATION_OPTIONS.find(
    (a) => a.id === (t.typography.textAnimation || 'motion_lyric')
  );
  const motionBadgeText = t.customMotionPalette
    ? 'Motion Kustom'
    : t.backgroundType === 'motion'
    ? motionPresetMeta?.label || 'Motion Lyric'
    : t.backgroundType === 'video'
    ? 'Video Loop'
    : t.backgroundType === 'image'
    ? 'Latar Gambar'
    : 'Warna Solid';

  return (
    <div
      draggable
      data-theme-card-id={t.id}
      onDragStart={(e) => {
        e.stopPropagation();
        try {
          e.dataTransfer.setData('application/x-gendev-theme-id', t.id);
          e.dataTransfer.setData('text/plain', t.id);
          e.dataTransfer.effectAllowed = 'copy';
        } catch {
          // ignore synthetic DataTransfer restrictions
        }
        onDragThemeStart(t.id);
      }}
      onDragEnd={() => {
        onDragThemeEnd();
      }}
      onMouseEnter={() => {
        setIsHovered(true);
        setHoverNonce((n) => n + 1);
      }}
      onMouseLeave={() => setIsHovered(false)}
      title={`Seret kartu tema "${t.name}" ke item Playlist untuk tema khusus Playlist saja`}
      className={`gw-card-cv rounded-xl border overflow-hidden flex flex-col shrink-0 bg-[#140E2C]/95 transition-colors cursor-grab active:cursor-grabbing ${
        isDefault
          ? 'border-violet-400/90 ring-1 ring-violet-400/50'
          : isPreviewActive
          ? 'border-sky-400/80 ring-1 ring-sky-400/35'
          : 'border-violet-400/25 hover:border-violet-400/55'
      }`}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={() => onApply(t, 'preview')}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onApply(t, 'preview');
          }
        }}
        title={`Klik untuk menerapkan tema "${t.name}" ke Preview`}
        className="w-full aspect-video min-h-[126px] shrink-0 bg-black relative overflow-hidden cursor-pointer select-none group"
      >
        <div className="w-full h-full pointer-events-none">
          <SlideCanvas
            slide={THEME_PREVIEW_SLIDE}
            fallbackBackgroundType={t.backgroundType}
            fallbackBackgroundUrl={t.backgroundUrl}
            fallbackMotionPreset={t.motionPreset}
            fallbackMotionConfig={t.motionConfig}
            fallbackCustomMotionPalette={t.customMotionPalette}
            fallbackBackgroundColor={t.backgroundColor}
            typography={t.typography}
            animateBackdrop={isHovered && !lowSpecMode}
            animationNonce={hoverNonce}
            thumbnailMode={true}
            lowSpecMode={lowSpecMode}
            scale={0.14}
          />
        </div>
        <div className="absolute top-1.5 left-1.5 flex flex-wrap items-center gap-1 pointer-events-none">
          {isDefault && (
            <span className="inline-flex items-center gap-1 rounded-md bg-violet-600 px-2 py-0.5 text-[9px] font-bold text-white">
              <Check className="h-2.5 w-2.5" /> DEFAULT SEMUA
            </span>
          )}
          {!isDefault && isPreviewActive && (
            <span className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-2 py-0.5 text-[9px] font-bold text-white">
              PREVIEW AKTIF
            </span>
          )}
          {!t.isBuiltIn && (
            <span className="inline-flex items-center gap-1 rounded-md bg-indigo-600/95 px-1.5 py-0.5 text-[9px] font-bold text-white">
              <Sparkles className="h-2.5 w-2.5" /> Kustom
            </span>
          )}
        </div>

        <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-md bg-black/80 border border-white/15 px-2 py-0.5 text-[9px] font-medium text-violet-100 pointer-events-none">
          {motionBadgeText} · {animMeta?.label || 'Motion Lyric'}
        </span>

        <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-0.5 rounded-md bg-amber-500/85 px-1.5 py-0.5 text-[9px] font-semibold text-slate-950 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
          <GripVertical className="h-2.5 w-2.5" /> Seret
        </span>

        <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(t);
            }}
            className="p-1.5 rounded-full bg-black/75 text-violet-100 hover:text-white hover:bg-violet-600 transition-colors cursor-pointer"
            title="Edit tema"
            aria-label={`Edit tema ${t.name}`}
          >
            <Edit3 className="h-3 w-3" />
          </button>
          {isOverriddenBuiltIn && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onResetBuiltIn(t.id);
              }}
              className="p-1.5 rounded-full bg-black/75 text-amber-200 hover:text-white hover:bg-amber-600 transition-colors cursor-pointer"
              title="Kembalikan tema ke setelan bawaan"
              aria-label={`Reset tema ${t.name}`}
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          )}
          {!t.isBuiltIn && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(t.id);
              }}
              className="p-1.5 rounded-full bg-black/75 text-violet-200 hover:text-rose-300 hover:bg-rose-600/90 transition-colors cursor-pointer"
              title="Hapus tema kustom"
              aria-label={`Hapus tema ${t.name}`}
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      <div className="p-2.5 space-y-2 flex flex-col justify-between bg-[#140E2C]">
        <div
          onClick={() => onApply(t, 'preview')}
          className="cursor-pointer"
          title={`Terapkan "${t.name}" ke Preview`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <p className="text-xs font-semibold text-white truncate">{t.name}</p>
            <span className="text-[10px] font-mono text-violet-200/75 shrink-0">
              {t.backgroundType === 'motion'
                ? 'Motion'
                : t.backgroundType === 'video'
                ? 'Video'
                : t.backgroundType === 'image'
                ? 'Gambar'
                : 'Warna'}
            </span>
          </div>
          <p className="text-[10px] text-violet-200/70 truncate mt-0.5">
            {t.typography.displayMode === 'single_line'
              ? '1 Baris'
              : t.typography.displayMode === 'double_line'
              ? '2 Baris'
              : t.typography.displayMode === 'two_words_progressive'
              ? '2 Kata Progresif'
              : t.typography.displayMode === 'progressive'
              ? 'Progresif'
              : 'Paragraf'}{' '}
            · {t.typography.fontFamily} · {t.typography.manualFontSize || t.typography.maxFontSize}px
          </p>
        </div>

        <div className="flex flex-wrap gap-1 pt-0.5">
          <button
            type="button"
            onClick={() => onApply(t, 'preview')}
            className="rounded-full border border-violet-400/30 bg-violet-500/10 px-2.5 py-0.5 text-[10px] font-medium text-violet-100 hover:border-violet-400 hover:bg-violet-500/25 cursor-pointer transition-colors whitespace-nowrap"
          >
            Preview
          </button>
          <button
            type="button"
            onClick={() => onApply(t, 'live')}
            className="rounded-full border border-sky-400/45 bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-medium text-sky-200 hover:bg-sky-500/30 cursor-pointer transition-colors whitespace-nowrap"
          >
            Live
          </button>
          <button
            type="button"
            onClick={() => onPickPlaylist(t)}
            className="rounded-full border border-amber-400/45 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-amber-100 hover:bg-amber-500/30 hover:text-white inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
            title={`Pilih lagu/item di Playlist untuk memakai tema "${t.name}" (khusus Playlist, Default tetap aman)`}
          >
            <ListChecks className="h-2.5 w-2.5" /> Pilih Playlist
          </button>
          <button
            type="button"
            onClick={() => onSetDefault(t.id)}
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              isDefault
                ? 'bg-violet-600 text-white'
                : 'border border-violet-400/45 bg-violet-500/20 text-violet-100 hover:bg-violet-600 hover:text-white'
            }`}
          >
            {isDefault ? 'Default Aktif' : 'Terapkan Default'}
          </button>
          <button
            type="button"
            onClick={() => onEdit(t)}
            className="rounded-full border border-violet-400/25 px-2 py-0.5 text-[10px] font-medium text-violet-200 hover:border-violet-400 inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Edit3 className="h-2.5 w-2.5" /> Edit
          </button>
          <button
            type="button"
            onClick={() => onDuplicate(t)}
            className="rounded-full border border-violet-400/25 px-2 py-0.5 text-[10px] font-medium text-violet-200 hover:border-violet-400 inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
            title="Duplikat tema ini untuk dimodifikasi cepat"
          >
            <Copy className="h-2.5 w-2.5" /> Duplikat
          </button>
          <button
            type="button"
            onClick={() => onExport(t)}
            className="rounded-full border border-violet-400/25 px-2 py-0.5 text-[10px] font-medium text-violet-200 hover:border-violet-400 inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
            title={`Ekspor tema "${t.name}" ke file JSON`}
          >
            <Download className="h-2.5 w-2.5" /> Ekspor
          </button>
        </div>
      </div>
    </div>
  );
});

const ThemeSwatchCornerBadge = React.memo(function ThemeSwatchCornerBadge({
  swatch,
}: {
  swatch: PlaylistThemeSwatch;
}) {
  const resolvedUrl = useResolvedMediaUrl(swatch.backgroundUrl);
  const src = swatch.backgroundUrl
    ? isPersistentMediaRef(swatch.backgroundUrl)
      ? resolvedUrl
      : resolvedUrl || swatch.backgroundUrl
    : undefined;
  const pal =
    swatch.customMotionPalette ||
    (swatch.motionPreset && swatch.motionPreset !== 'none'
      ? MOTION_PALETTES[swatch.motionPreset]
      : undefined);

  return (
    <span
      title={`Tema diterapkan: ${swatch.themeName}`}
      aria-hidden="true"
      className="absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-[4px] border border-white/80 overflow-hidden shadow-sm bg-[#140D32]"
      style={{
        background:
          !src && pal
            ? pal.glow1 || pal.base
            : !src
            ? swatch.backgroundColor || '#6d28d9'
            : undefined,
      }}
    >
      {src ? (
        <img src={src} alt="" className="w-full h-full object-cover" />
      ) : null}
    </span>
  );
});

const PlaylistVideoFrameThumb = React.memo(function PlaylistVideoFrameThumb({
  videoUrl,
  savedThumbUrl,
  backgroundColor,
  fallback,
  showFallbackIcon = true,
}: {
  videoUrl?: string;
  savedThumbUrl?: string;
  backgroundColor?: string;
  fallback: string;
  showFallbackIcon?: boolean;
}) {
  const resolvedSaved = useResolvedMediaUrl(savedThumbUrl);
  const safeSaved = savedThumbUrl
    ? isPersistentMediaRef(savedThumbUrl)
      ? resolvedSaved
      : resolvedSaved || savedThumbUrl
    : undefined;

  const [capturedFrame, setCapturedFrame] = useState<string>(() =>
    !safeSaved && videoUrl ? getCachedVideoThumbnail(videoUrl) || '' : ''
  );

  useEffect(() => {
    if (safeSaved || !videoUrl) return;
    const cached = getCachedVideoThumbnail(videoUrl);
    if (cached !== undefined) {
      setCapturedFrame(cached);
      return;
    }
    let active = true;
    const unsub = subscribeVideoThumbnail(videoUrl, (thumb) => {
      if (active) setCapturedFrame(thumb);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [safeSaved, videoUrl]);

  const finalImg = safeSaved || capturedFrame;
  if (finalImg) {
    return (
      <img
        src={finalImg}
        alt=""
        loading="lazy"
        decoding="async"
        className="w-full h-full object-cover"
      />
    );
  }

  return (
    <div
      className="w-full h-full flex items-center justify-center relative overflow-hidden"
      style={{
        background: backgroundColor
          ? `linear-gradient(135deg, ${backgroundColor} 0%, #09061a 100%)`
          : 'linear-gradient(135deg, #140D32 0%, #261854 100%)',
      }}
    >
      {fallback && !showFallbackIcon ? (
        <img src={fallback} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover opacity-50" />
      ) : (
        <Film className="h-4 w-4 text-violet-300/90" />
      )}
    </div>
  );
});

const PlaylistThumbImg = React.memo(function PlaylistThumbImg({
  item,
  fallback,
  themes,
  defaultTheme,
  songThemeMap,
  mediaThumbnailMap,
}: {
  item: PlaylistItem;
  fallback: string;
  themes?: WorshipTheme[];
  defaultTheme?: WorshipTheme;
  songThemeMap?: Record<string, string>;
  mediaThumbnailMap?: Map<string, string>;
}) {
  const svgUid = useId().replace(/:/g, '');
  const desc = useMemo(
    () =>
      resolvePlaylistThumbDescriptor(item, {
        themes,
        defaultTheme,
        songThemeMap,
        mediaThumbnailMap,
      }),
    [item, themes, defaultTheme, songThemeMap, mediaThumbnailMap]
  );

  const imgCandidate =
    desc.kind === 'image' || desc.backdropKind === 'image'
      ? desc.imageUrl
      : undefined;
  const resolvedImg = useResolvedMediaUrl(imgCandidate);
  const safeImg = imgCandidate
    ? isPersistentMediaRef(imgCandidate)
      ? resolvedImg
      : resolvedImg || imgCandidate
    : undefined;

  const tooltip = desc.themeName
    ? `Tema: ${desc.themeName}${desc.hasCustomTheme ? ' (Khusus)' : ''}`
    : item.title;

  const renderMotionPalette = (
    preset?: MotionBackdropPreset,
    customPalette?: MotionPalette,
    bgColor?: string
  ) => {
    const pal =
      customPalette ||
      (preset && preset !== 'none' ? MOTION_PALETTES[preset] : undefined) ||
      MOTION_PALETTES.fire_rays;
    if (!pal) {
      return <div className="w-full h-full" style={{ backgroundColor: bgColor || '#0D0824' }} />;
    }
    return (
      <div className="w-full h-full relative overflow-hidden" style={{ background: pal.base }}>
        <div className="absolute -inset-[16%]" style={{ background: pal.glow1 }} />
        <div className="absolute -inset-[18%]" style={{ background: pal.ray }} />
        {!customPalette && preset && preset !== 'none'
          ? renderTemaProceduralArt(preset, `pl-${svgUid}`)
          : null}
      </div>
    );
  };

  let content: React.ReactNode = null;

  if (desc.kind === 'youtube' && desc.youtubeThumbUrl) {
    content = (
      <img
        src={desc.youtubeThumbUrl}
        alt=""
        loading="lazy"
        decoding="async"
        className="w-full h-full object-cover"
      />
    );
  } else if (desc.kind === 'audio') {
    let audioBackdrop: React.ReactNode = (
      <div className="w-full h-full bg-gradient-to-br from-[#0D0A26] to-sky-950/80" />
    );
    if (desc.backdropKind === 'image' && safeImg) {
      audioBackdrop = (
        <img src={safeImg} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />
      );
    } else if (desc.backdropKind === 'video') {
      audioBackdrop = (
        <PlaylistVideoFrameThumb
          videoUrl={desc.videoUrl}
          savedThumbUrl={desc.mediaThumbnailUrl}
          backgroundColor={desc.backgroundColor}
          fallback={fallback}
          showFallbackIcon={false}
        />
      );
    } else if (desc.backdropKind === 'motion_engine2' && isMotionEngine2Preset(desc.motionPreset)) {
      audioBackdrop = (
        <div className="absolute inset-0 pointer-events-none">
          <MotionCanvasRenderer
            preset={desc.motionPreset}
            config={desc.motionConfig}
            paused={true}
            thumbnailMode={true}
            lowSpecMode={true}
          />
        </div>
      );
    } else if (desc.backdropKind === 'motion_palette') {
      audioBackdrop = renderMotionPalette(desc.motionPreset, desc.customMotionPalette, desc.backgroundColor);
    } else if (desc.backdropKind === 'color') {
      audioBackdrop = <div className="w-full h-full" style={{ backgroundColor: desc.backgroundColor || '#0D0A26' }} />;
    }
    content = (
      <div className="w-full h-full relative overflow-hidden">
        {audioBackdrop}
        <div className="absolute inset-0 bg-black/30 flex items-center justify-center text-sky-200">
          <Music2 className="h-3.5 w-3.5 drop-shadow" />
        </div>
      </div>
    );
  } else if (desc.kind === 'video') {
    content = (
      <PlaylistVideoFrameThumb
        videoUrl={desc.videoUrl}
        savedThumbUrl={desc.mediaThumbnailUrl}
        backgroundColor={desc.backgroundColor}
        fallback={fallback}
      />
    );
  } else if (desc.kind === 'motion_engine2' && isMotionEngine2Preset(desc.motionPreset)) {
    content = (
      <div className="w-full h-full relative overflow-hidden pointer-events-none">
        <MotionCanvasRenderer
          preset={desc.motionPreset}
          config={desc.motionConfig}
          paused={true}
          thumbnailMode={true}
          lowSpecMode={true}
        />
      </div>
    );
  } else if (desc.kind === 'motion_palette') {
    content = renderMotionPalette(desc.motionPreset, desc.customMotionPalette, desc.backgroundColor);
  } else if (desc.kind === 'color') {
    content = (
      <div
        className="w-full h-full"
        style={{ backgroundColor: desc.backgroundColor || '#120C2B' }}
      />
    );
  } else {
    content = (
      <img
        src={safeImg || fallback}
        alt=""
        loading="lazy"
        decoding="async"
        className="w-full h-full object-cover"
      />
    );
  }

  return (
    <div className="w-full h-full relative overflow-hidden" title={tooltip}>
      {content}
      {desc.themeSwatch ? <ThemeSwatchCornerBadge swatch={desc.themeSwatch} /> : null}
    </div>
  );
});

const VisualSlideInlineThumb = React.memo(function VisualSlideInlineThumb({
  url,
  title,
}: {
  url: string;
  title: string;
}) {
  const resolved = useResolvedMediaUrl(url);
  const src = isPersistentMediaRef(url) ? resolved : resolved || url;
  if (!src) return null;
  return (
    <div className="mt-2 w-full max-w-[260px] aspect-video rounded-lg overflow-hidden border border-violet-300/25 bg-black/80">
      <img src={src} alt={title} loading="lazy" decoding="async" className="w-full h-full object-contain" />
    </div>
  );
});

export function EasyWorshipConsole() {
  const {
    editorState,
    setEditorState,
    previewState,
    setPreviewState,
    sendPlaylistItemToPreview,
    nextPreviewSlide,
    prevPreviewSlide,
    focusedDeck,
    setFocusedDeck,
    liveState,
    takePreviewToLive,
    sendItemDirectlyToLive,
    nextScheduleItemToLive,
    prevScheduleItemToLive,
    updateLive,
    nextLiveSlide,
    prevLiveSlide,
    safeLiveGuardActive,
    markSafeLivePendingChange,
    pushPreviewStyleToLive,
    stageState,
    updateStage,
    playlist,
    setPlaylistAndSync,
    addToPlaylist,
    setActivePage,
    settings,
    updateSettings,
    themes,
    defaultTheme,
    saveTheme,
    saveImportedThemes,
    deleteTheme,
    resetBuiltInTheme,
    applyThemeToAllSongs,
    applyThemeToPlaylistItems,
    resetPlaylistItemThemeToDefault,
    resetPlaylistItemsThemeToDefault,
    applyThemeToPlaylistItem,
    buildSongPlaylistItem,
    updateGlobalTypography,
    hasTemporaryTypographyOverride,
    updateTemporaryTypography,
    resetTemporaryTypography,
    clearTemporaryTypographyFlag,
    updateBibleTypography,
    bibleThemes,
    openSettingsSection,
    updateLogoConfig,
    refreshNonce,
    fadeOutLiveAudio,
    folderSources,
    folderMediaEntries,
    selectMediaFolder,
    importFolderFileList,
    grantFolderPermission,
    removeFolderSource,
    removeFolderMediaEntry,
    addToYouTubeQueue,
    notify,
  } = useWorshipStore();

  const folderFallbackInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<ResourceTab>('songs');
  const [mediaSubTab, setMediaSubTab] = useState<'themes' | 'files'>('themes');
  const [themeFilter, setThemeFilter] = useState<'all' | 'motion' | 'image' | 'video' | 'custom'>('all');
  const [themeSearchQuery, setThemeSearchQuery] = useState('');
  const [themeEditorOpen, setThemeEditorOpen] = useState(false);
  const [aiThemeStudioOpen, setAiThemeStudioOpen] = useState(false);
  const [editingTheme, setEditingTheme] = useState<WorshipTheme | null>(null);
  const themeImportInputRef = useRef<HTMLInputElement | null>(null);
  const [dailyBanner] = useState(() => getOrRotateDailyBannerVerse());
  const [logoModalOpen, setLogoModalOpen] = useState(false);
  const [lyricsToolsOpen, setLyricsToolsOpen] = useState(false);
  const [docImportOpen, setDocImportOpen] = useState(false);
  const [previewAnimNonce, setPreviewAnimNonce] = useState(0);
  const [liveAnimNonce, setLiveAnimNonce] = useState(0);
  const [aiCueBusy, setAiCueBusy] = useState(false);
  const [savingCueId, setSavingCueId] = useState<string | null>(null);
  const [inlineEditMode, setInlineEditMode] = useState(false);
  const [previewMediaHeaderSlot, setPreviewMediaHeaderSlot] = useState<HTMLDivElement | null>(null);
  const [projectorSetupOpen, setProjectorSetupOpen] = useState(false);
  const [availableMonitors, setAvailableMonitors] = useState<DisplayMonitorInfo[]>([]);
  const [displayEnv, setDisplayEnv] = useState<DisplayEnvironmentInfo | null>(null);
  const [projectorMonitorId, setProjectorMonitorId] = useState(settings.display.projectorMonitorId || 'display-2');
  const [projectorFullscreenPref, setProjectorFullscreenPref] = useState(
    Boolean(settings.display.fullscreenOnLaunch)
  );
  const [outputPosDraft, setOutputPosDraft] = useState({
    useCustomPosition: Boolean(settings.display.outputPosition?.useCustomPosition),
    left: settings.display.outputPosition?.left ?? 1920,
    top: settings.display.outputPosition?.top ?? 0,
    width: settings.display.outputPosition?.width ?? 1920,
    height: settings.display.outputPosition?.height ?? 1080,
  });
  const [projectorWindowActive, setProjectorWindowActive] = useState(false);
  const [songVisibleCount, setSongVisibleCount] = useState(80);
  const [themeVisibleCount, setThemeVisibleCount] = useState(20);

  // Instant Font Toolbar Sync-to-Live Toggle + AI Auto-Style
  const [syncFontToLive, setSyncFontToLive] = useState(true);
  const [aiStyleBusy, setAiStyleBusy] = useState(false);

  // Ref for auto-scrolling active Preview lyric cards inside their local container
  const previewSlideRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // EasyWorship Live Alert Lower-Third Bar
  const [alertBarOpen, setAlertBarOpen] = useState(false);
  const [alertDraft, setAlertDraft] = useState(liveState.alertMessage || '');

  // Schedule, Song, Media Editors & Planner State
  const [services, setServices] = useState<WorshipService[]>([]);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [quickItemModalOpen, setQuickItemModalOpen] = useState(false);
  const [editingScheduleItem, setEditingScheduleItem] = useState<PlaylistItem | null>(null);
  const [mediaEditorOpen, setMediaEditorOpen] = useState(false);
  const [mediaEditorTarget, setMediaEditorTarget] = useState<MediaEditorTarget | null>(null);
  const [editingPlaylistSongItemId, setEditingPlaylistSongItemId] = useState<string | null>(null);
  const [aiLiturgyOpen, setAiLiturgyOpen] = useState(false);
  const [aiLiturgyTopic, setAiLiturgyTopic] = useState('Pengharapan di Tengah Badai');
  const [aiLiturgyTitle, setAiLiturgyTitle] = useState('Ibadah Raya Minggu');
  const [aiLiturgyBusy, setAiLiturgyBusy] = useState(false);

  // Songs & Schedule Delete State
  const [songs, setSongs] = useState<Song[]>([]);
  const [totalSongCount, setTotalSongCount] = useState(0);
  const [selectedSongIds, setSelectedSongIds] = useState<string[]>([]);
  const [deleteConfirmSongs, setDeleteConfirmSongs] = useState<{ ids: string[]; label: string } | null>(null);
  const [deletingSongs, setDeletingSongs] = useState(false);
  const [deleteConfirmService, setDeleteConfirmService] = useState<WorshipService | null>(null);
  const [deletingService, setDeletingService] = useState(false);
  const [saveServiceOpen, setSaveServiceOpen] = useState(false);
  const [saveServiceMode, setSaveServiceMode] = useState<'new' | 'update'>('new');
  const [saveServiceTargetId, setSaveServiceTargetId] = useState('');
  const [saveServiceTitle, setSaveServiceTitle] = useState('');
  const [saveServiceDate, setSaveServiceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [saveServiceTheme, setSaveServiceTheme] = useState('');
  const [saveServiceNotes, setSaveServiceNotes] = useState('');
  const [saveServiceIsTemplate, setSaveServiceIsTemplate] = useState(false);
  const [savingService, setSavingService] = useState(false);
  const [songQuery, setSongQuery] = useState('');
  const [selectedSong, setSelectedSong] = useState<Song | null>(null);
  const [editingSongInline, setEditingSongInline] = useState(false);
  const [savingInlineSong, setSavingInlineSong] = useState(false);
  const [inlineSongDraft, setInlineSongDraft] = useState<{
    id: string;
    title: string;
    artist: string;
    category: string;
    theme: string;
    rawLyrics: string;
    cues: SongCueMarkers | null;
  }>({
    id: '',
    title: '',
    artist: '',
    category: 'Pujian & Penyembahan',
    theme: '',
    rawLyrics: '',
    cues: null,
  });
  const [songModalOpen, setSongModalOpen] = useState(false);
  const [songForm, setSongForm] = useState<{
    id: string;
    title: string;
    artist: string;
    category: string;
    theme: string;
    notes: string;
    rawLyrics: string;
    cues: SongCueMarkers | null;
  }>({
    id: '',
    title: '',
    artist: '',
    category: 'Pujian & Penyembahan',
    theme: '',
    notes: '',
    rawLyrics: '',
    cues: null,
  });
  const previewInlineLyricsRef = useRef<HTMLTextAreaElement | null>(null);
  const songInlineLyricsRef = useRef<HTMLTextAreaElement | null>(null);
  const songModalLyricsRef = useRef<HTMLTextAreaElement | null>(null);
  const [aiSongTip, setAiSongTip] = useState<string | null>(null);
  const [onlineLyricsBusy, setOnlineLyricsBusy] = useState(false);
  const [onlineLyricsResult, setOnlineLyricsResult] = useState<Awaited<ReturnType<typeof api.searchSongLyricsOnline>> | null>(null);
  const [bibleSearchChapterFilter, setBibleSearchChapterFilter] = useState<number | null>(null);
  const [aiSongBusy, setAiSongBusy] = useState(false);

  // Bible State
  const [versions, setVersions] = useState<BibleVersion[]>([]);
  const [selectedVersionId, setSelectedVersionId] = useState('tb-id');
  const [selectedBook, setSelectedBook] = useState('Yohanes');
  const [selectedChapter, setSelectedChapter] = useState(3);
  const [bibleVerseStart, setBibleVerseStart] = useState('');
  const [bibleVerseEnd, setBibleVerseEnd] = useState('');
  const [verses, setVerses] = useState<BibleVerse[]>([]);
  const [bibleLoading, setBibleLoading] = useState(false);
  const [syncingBook, setSyncingBook] = useState(false);
  const [bibleSearchQuery, setBibleSearchQuery] = useState('');
  const [bibleSearchResults, setBibleSearchResults] = useState<BibleVerse[] | null>(null);
  const [aiBibleSummary, setAiBibleSummary] = useState<string | null>(null);
  const [compareVerses, setCompareVerses] = useState<Array<BibleVerse & { versionName: string }>>([]);
  const [bookmarks, setBookmarks] = useState<BibleBookmark[]>([]);
  const [bibleHistory, setBibleHistory] = useState<BibleHistoryItem[]>([]);
  const [bibleImportOpen, setBibleImportOpen] = useState(false);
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

  // Media Library & Main UI YouTube Quick Search State (playback + controls live in Preview column)
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const mediaThumbnailMap = useMemo(
    () => buildMediaThumbnailMap(mediaItems, folderMediaEntries),
    [mediaItems, folderMediaEntries]
  );
  const [mediaCat, setMediaCat] = useState<'Semua' | MediaCategory>('Semua');
  const [selectedMediaFolderId, setSelectedMediaFolderId] = useState<string | null>(null);
  const pendingAutoSelectFolderRef = useRef(false);
  const prevFolderIdsRef = useRef<Set<string>>(new Set());
  const [mediaQuery, setMediaQuery] = useState('');
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [ytSearchInput, setYtSearchInput] = useState('');
  const [ytKaraokeOpt, setYtKaraokeOpt] = useState(true);
  const [ytSearchLoading, setYtSearchLoading] = useState(false);
  const [ytSearchItems, setYtSearchItems] = useState<YouTubeVideoItem[]>([]);
  const [ytSearchNote, setYtSearchNote] = useState<string | null>(null);
  const [ytSearchBarOpen, setYtSearchBarOpen] = useState(false);
  const [ytDrawerOpen, setYtDrawerOpen] = useState(false);
  const ytInputRef = useRef<HTMLInputElement | null>(null);
  const [typoToolbarOpen, setTypoToolbarOpen] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('gendev_typo_toolbar_open_v1');
      return saved === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem('gendev_typo_toolbar_open_v1', String(typoToolbarOpen));
    } catch {
      // ignore storage error
    }
  }, [typoToolbarOpen]);

  useEffect(() => {
    publishConsoleToolbarFlags({
      ytOpen: ytSearchBarOpen || ytDrawerOpen,
      ytHasResults: ytSearchItems.length > 0,
      alertBarOpen,
      typoOpen: typoToolbarOpen,
    });
  }, [ytSearchBarOpen, ytDrawerOpen, ytSearchItems.length, alertBarOpen, typoToolbarOpen]);

  useEffect(() => {
    return subscribeConsoleHeaderActions((action) => {
      if (action === 'edit_logo') {
        setLogoModalOpen(true);
      } else if (action === 'toggle_alert') {
        setAlertDraft((prev) => liveState.alertMessage || prev);
        setAlertBarOpen((v) => !v);
      } else if (action === 'toggle_youtube') {
        setYtSearchBarOpen((prev) => {
          const next = !prev;
          if (!next) {
            setYtDrawerOpen(false);
          } else {
            window.setTimeout(() => ytInputRef.current?.focus(), 40);
          }
          return next;
        });
      } else if (action === 'toggle_typo') {
        setTypoToolbarOpen((v) => !v);
      } else if (action === 'open_hdmi') {
        setProjectorSetupOpen(true);
      }
    });
  }, [liveState.alertMessage]);

  const [previewDisplayMode, setPreviewDisplayMode] = useState<'text' | 'image'>(() => {
    try {
      const saved = window.localStorage.getItem('gendev_preview_mode_v1');
      return saved === 'text' ? 'text' : 'image';
    } catch {
      return 'image';
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem('gendev_preview_mode_v1', previewDisplayMode);
    } catch {
      // ignore storage error
    }
  }, [previewDisplayMode]);

  // Drag-and-drop layout & Live Dashboard UX state
  type ConsoleColumnId = 'playlist' | 'preview' | 'live';
  type RightWidgetId = 'live_monitor' | 'display_info' | 'quick_tips';

  const [playlistQuery, setPlaylistQuery] = useState('');
  const [scheduleDrawerOpen, setScheduleDrawerOpen] = useState(false);
  const [heroCollapsed, setHeroCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('gendev_hero_collapsed_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [showQuickTips, setShowQuickTips] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('gendev_quick_tips_hidden_v1') !== 'true';
    } catch {
      return true;
    }
  });
  const [colOrder, setColOrder] = useState<ConsoleColumnId[]>(() => {
    try {
      const raw = window.localStorage.getItem('gendev_console_col_order_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as ConsoleColumnId[];
        if (
          Array.isArray(parsed) &&
          parsed.length === 3 &&
          parsed.includes('playlist') &&
          parsed.includes('preview') &&
          parsed.includes('live')
        ) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return ['playlist', 'preview', 'live'];
  });
  const [rightWidgetOrder, setRightWidgetOrder] = useState<RightWidgetId[]>(() => {
    try {
      const raw = window.localStorage.getItem('gendev_right_widget_order_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as RightWidgetId[];
        if (
          Array.isArray(parsed) &&
          parsed.length === 3 &&
          parsed.includes('live_monitor') &&
          parsed.includes('display_info') &&
          parsed.includes('quick_tips')
        ) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return ['live_monitor', 'display_info', 'quick_tips'];
  });
  const [draggingCol, setDraggingCol] = useState<ConsoleColumnId | null>(null);
  const [dragOverCol, setDragOverCol] = useState<ConsoleColumnId | null>(null);
  const [draggingRightWidget, setDraggingRightWidget] = useState<RightWidgetId | null>(null);
  const [dragOverRightWidget, setDragOverRightWidget] = useState<RightWidgetId | null>(null);
  const [draggingPlaylistIdx, setDraggingPlaylistIdx] = useState<number | null>(null);
  const [dragOverPlaylistIdx, setDragOverPlaylistIdx] = useState<number | null>(null);
  const [draggingThemeId, setDraggingThemeId] = useState<string | null>(null);
  const draggingThemeIdRef = useRef<string | null>(null);
  const draggingThemeRafRef = useRef<number | null>(null);
  const [dragOverThemePlaylistId, setDragOverThemePlaylistId] = useState<string | null>(null);
  const [themePlaylistPickerTheme, setThemePlaylistPickerTheme] = useState<WorshipTheme | null>(null);
  const [themePickerSelectedIds, setThemePickerSelectedIds] = useState<string[]>([]);
  const [themePickerQuery, setThemePickerQuery] = useState('');
  const [themePickerCategory, setThemePickerCategory] = useState<PlaylistCategoryFilter>('all');
  const [playlistThemeStudioOpen, setPlaylistThemeStudioOpen] = useState(false);
  const [playlistThemeStudioSelectedIds, setPlaylistThemeStudioSelectedIds] = useState<string[]>([]);
  const [playlistThemeStudioCategory, setPlaylistThemeStudioCategory] = useState<PlaylistCategoryFilter>('all');
  const [playlistThemeStudioFilter, setPlaylistThemeStudioFilter] = useState<
    'all' | 'natal' | 'motion' | 'image' | 'video'
  >('all');
  const [playlistThemeStudioQuery, setPlaylistThemeStudioQuery] = useState('');
  const [playlistCategoryFilter, setPlaylistCategoryFilter] = useState<PlaylistCategoryFilter>('all');

  useEffect(() => {
    try {
      window.localStorage.setItem('gendev_hero_collapsed_v1', String(heroCollapsed));
    } catch {
      // ignore
    }
  }, [heroCollapsed]);

  useEffect(() => {
    try {
      window.localStorage.setItem('gendev_quick_tips_hidden_v1', String(!showQuickTips));
    } catch {
      // ignore
    }
  }, [showQuickTips]);

  useEffect(() => {
    try {
      window.localStorage.setItem('gendev_console_col_order_v1', JSON.stringify(colOrder));
    } catch {
      // ignore
    }
  }, [colOrder]);

  useEffect(() => {
    try {
      window.localStorage.setItem('gendev_right_widget_order_v1', JSON.stringify(rightWidgetOrder));
    } catch {
      // ignore
    }
  }, [rightWidgetOrder]);

  const handleDropColumn = (targetCol: ConsoleColumnId) => {
    if (!draggingCol || draggingCol === targetCol) {
      setDraggingCol(null);
      setDragOverCol(null);
      return;
    }
    setColOrder((prev) => {
      const next = [...prev];
      const fromIdx = next.indexOf(draggingCol);
      const toIdx = next.indexOf(targetCol);
      if (fromIdx === -1 || toIdx === -1) return prev;
      next.splice(fromIdx, 1);
      next.splice(toIdx, 0, draggingCol);
      return next;
    });
    setDraggingCol(null);
    setDragOverCol(null);
    notify('Tata letak panel diperbarui.');
  };

  const handleDropRightWidget = (targetWidget: RightWidgetId) => {
    if (!draggingRightWidget || draggingRightWidget === targetWidget) {
      setDraggingRightWidget(null);
      setDragOverRightWidget(null);
      return;
    }
    setRightWidgetOrder((prev) => {
      const next = [...prev];
      const fromIdx = next.indexOf(draggingRightWidget);
      const toIdx = next.indexOf(targetWidget);
      if (fromIdx === -1 || toIdx === -1) return prev;
      next.splice(fromIdx, 1);
      next.splice(toIdx, 0, draggingRightWidget);
      return next;
    });
    setDraggingRightWidget(null);
    setDragOverRightWidget(null);
    notify('Urutan widget kanan diperbarui.');
  };

  const handleDropPlaylistItem = (targetIdx: number) => {
    if (draggingPlaylistIdx === null || draggingPlaylistIdx === targetIdx) {
      setDraggingPlaylistIdx(null);
      setDragOverPlaylistIdx(null);
      return;
    }
    const copy = [...playlist];
    const [moved] = copy.splice(draggingPlaylistIdx, 1);
    if (moved) {
      copy.splice(targetIdx, 0, moved);
      void setPlaylistAndSync(copy);
    }
    setDraggingPlaylistIdx(null);
    setDragOverPlaylistIdx(null);
  };

  const isLayoutCustomized =
    colOrder.join(',') !== 'playlist,preview,live' ||
    rightWidgetOrder.join(',') !== 'live_monitor,display_info,quick_tips' ||
    !showQuickTips;

  const resetConsoleLayout = () => {
    setColOrder(['playlist', 'preview', 'live']);
    setRightWidgetOrder(['live_monitor', 'display_info', 'quick_tips']);
    setShowQuickTips(true);
    notify('Tata letak panel dikembalikan ke default.');
  };

  // Stage Display LAN State
  const [stageMsgDraft, setStageMsgDraft] = useState(stageState.stageMessage || '');
  const [stageLanInfo, setStageLanInfo] = useState<{ lanIps: string[]; port: number }>({
    lanIps: ['127.0.0.1'],
    port: 3000,
  });

  const totalSongCountRef = useRef<number>(0);

  const selectedSongSlides = useMemo(() => {
    if (!selectedSong?.rawLyrics) return [];
    return generateSlidesFromLyrics(
      selectedSong.rawLyrics,
      previewState.typography.displayMode,
      previewState.typography.longTextPolicy
    );
  }, [
    selectedSong?.id,
    selectedSong?.rawLyrics,
    previewState.typography.displayMode,
    previewState.typography.longTextPolicy,
  ]);

  const loadSongs = useCallback(async (forceRefreshTotal = false) => {
    try {
      const hasQuery = Boolean(songQuery.trim());
      const needTotal = hasQuery && (forceRefreshTotal || totalSongCountRef.current === 0);
      const [list, allList] = await Promise.all([
        api.getSongs(songQuery, ''),
        needTotal ? api.getSongs('', '') : Promise.resolve(null),
      ]);
      setSongs(list);
      if (!hasQuery) {
        totalSongCountRef.current = list.length;
        setTotalSongCount(list.length);
        setSelectedSongIds((prev) => pruneMissingSongSelections(prev, list));
      } else if (allList) {
        totalSongCountRef.current = allList.length;
        setTotalSongCount(allList.length);
        setSelectedSongIds((prev) => pruneMissingSongSelections(prev, allList));
      }
      setSelectedSong((prev) => list.find((s) => s.id === prev?.id) ?? list[0] ?? null);
    } catch {
      // ignore transient
    }
  }, [songQuery]);

  const songSelectionStats = useMemo(
    () => getVisibleSelectionStats(selectedSongIds, songs),
    [selectedSongIds, songs]
  );

  const handleImportSongFiles = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return;
      try {
        const parsedSongs: ParsedImportedSongInput[] = [];
        for (const file of Array.from(files)) {
          const text = await file.text();
          parsedSongs.push(...parseImportedSongsFromFile(file.name, text));
        }
        if (parsedSongs.length === 0) {
          notify('File tidak berisi lagu atau lirik yang valid untuk diimpor.');
          return;
        }
        const res = await api.importSongs(parsedSongs, {
          skipDuplicates: true,
          displayMode: previewState.typography.displayMode,
        });
        await loadSongs(true);
        notify(
          res.importedCount > 0
            ? `Berhasil mengimpor ${res.importedCount} lagu${res.skippedCount > 0 ? ` (${res.skippedCount} duplikat dilewati)` : ''}.`
            : `Semua ${res.skippedCount} lagu sudah ada di database lokal.`
        );
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Gagal mengimpor file lagu.');
      }
    },
    [loadSongs, notify, previewState.typography.displayMode]
  );

  const handleExportSongsPack = useCallback(async () => {
    try {
      const selectedSet = new Set(songSelectionStats.uniqueSelectedIds);
      const sourceList = songQuery.trim() || selectedSet.size > 0 ? await api.getSongs('', '') : songs;
      const targetSongs =
        selectedSet.size > 0
          ? sourceList.filter((s) => selectedSet.has(s.id))
          : sourceList;
      if (targetSongs.length === 0) {
        notify('Tidak ada lagu untuk diekspor.');
        return;
      }
      if (targetSongs.length === 1) {
        downloadSongExportFile(targetSongs[0].title, exportSingleSongToJson(targetSongs[0]), 'json');
        notify(`Lagu "${targetSongs[0].title}" berhasil diekspor ke JSON.`);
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
  }, [notify, songQuery, songSelectionStats.uniqueSelectedIds, songs]);

  const selectAllSongsCheckboxRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (selectAllSongsCheckboxRef.current) {
      selectAllSongsCheckboxRef.current.indeterminate = songSelectionStats.someVisibleSelected;
    }
  }, [songSelectionStats.someVisibleSelected]);

  const toggleSelectSong = (songId: string) => {
    setSelectedSongIds((prev) => toggleSongSelection(prev, songId));
  };

  const allVisibleSongsSelected = songSelectionStats.allVisibleSelected;

  const toggleSelectAllSongs = () => {
    setSelectedSongIds((prev) => toggleAllVisibleSongsSelection(prev, songs));
  };

  const handleConfirmDeleteSongs = async () => {
    if (!deleteConfirmSongs || deleteConfirmSongs.ids.length === 0) return;
    setDeletingSongs(true);
    try {
      const { ids, label } = deleteConfirmSongs;
      const res = await api.deleteSongsBulk(ids);
      setSelectedSongIds((prev) => prev.filter((id) => !ids.includes(id)));
      setDeleteConfirmSongs(null);
      await loadSongs(true);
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

  const handleConfirmDeleteService = async () => {
    if (!deleteConfirmService) return;
    setDeletingService(true);
    try {
      const target = deleteConfirmService;
      await api.deleteService(target.id);
      const remaining = await api.getServices();
      setServices(remaining);
      setSelectedServiceId((prev) => (prev === target.id ? remaining[0]?.id || '' : prev));
      setDeleteConfirmService(null);
      notify(`Jadwal "${target.title}" berhasil dihapus.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menghapus jadwal ibadah.');
    } finally {
      setDeletingService(false);
    }
  };

  const loadMedia = useCallback(async () => {
    try {
      const list = await api.getMedia(mediaCat === 'Semua' ? '' : mediaCat, mediaQuery, 'newest');
      setMediaItems(list);
    } catch {
      // ignore
    }
  }, [mediaCat, mediaQuery]);

  useEffect(() => {
    const prevIds = prevFolderIdsRef.current;
    const currentIds = new Set(folderSources.map((f) => f.id));

    if (selectedMediaFolderId && !currentIds.has(selectedMediaFolderId)) {
      setSelectedMediaFolderId(null);
    }

    if (pendingAutoSelectFolderRef.current && folderSources.length > 0) {
      const newlyAdded =
        folderSources.find((f) => !prevIds.has(f.id)) ||
        folderSources[folderSources.length - 1];
      if (newlyAdded) {
        setSelectedMediaFolderId(newlyAdded.id);
      }
      pendingAutoSelectFolderRef.current = false;
    }

    prevFolderIdsRef.current = currentIds;
  }, [folderSources, selectedMediaFolderId]);

  const combinedMediaTabItems = useMemo(() => {
    const q = mediaQuery.trim().toLowerCase();
    // Saat filter folder spesifik aktif, HANYA tampilkan isi dari folder tersebut
    if (selectedMediaFolderId) {
      const selectedSrc = folderSources.find((f) => f.id === selectedMediaFolderId);
      return folderMediaEntries.filter((entry) => {
        const matchesFolder =
          entry.folderId === selectedMediaFolderId ||
          Boolean(selectedSrc && entry.folderLabel === selectedSrc.name);
        if (!matchesFolder) return false;
        if (!q) return true;
        return (
          entry.title.toLowerCase().includes(q) ||
          entry.folderLabel.toLowerCase().includes(q)
        );
      });
    }
    const filteredFolder = folderMediaEntries.filter((entry) => {
      if (mediaCat === 'Videos' && entry.mediaType !== 'video') return false;
      if (mediaCat === 'Audio' && entry.mediaType !== 'audio') return false;
      if (mediaCat === 'Worship Backgrounds' && entry.mediaType !== 'image') return false;
      if (mediaCat === 'Generated AI Media') return false;
      if (
        mediaCat !== 'Semua' &&
        mediaCat !== 'Videos' &&
        mediaCat !== 'Audio' &&
        mediaCat !== 'Worship Backgrounds' &&
        mediaCat !== 'Imported Media'
      ) {
        return false;
      }
      if (!q) return true;
      return entry.title.toLowerCase().includes(q) || entry.folderLabel.toLowerCase().includes(q);
    });
    const seenIds = new Set(filteredFolder.map((e) => e.id));
    return [...filteredFolder, ...mediaItems.filter((m) => !seenIds.has(m.id))];
  }, [folderMediaEntries, folderSources, mediaCat, mediaItems, mediaQuery, selectedMediaFolderId]);

  const lastSyncedLiveMediaKeyRef = useRef<string | null>(null);
  const lastNonMediaPreviewRef = useRef<{ item: PlaylistItem; slideIndex: number } | null>(null);

  useEffect(() => {
    const it = previewState.item;
    if (!it) return;
    const url = it.backgroundUrl || it.slides?.[0]?.backgroundUrl || '';
    const isMediaPlayerItem =
      it.type === 'media' &&
      (Boolean(extractYouTubeVideoId(url || it.sourceId || '')) ||
        it.operatorNotes === 'audio' ||
        it.operatorNotes === 'video' ||
        it.backgroundType === 'video' ||
        it.slides?.[0]?.backgroundType === 'video' ||
        /\.(mp4|webm|mov|mkv|avi|m4v|mp3|wav|flac|aac|m4a|ogg|opus|wma)$/i.test(url));
    if (!isMediaPlayerItem) {
      lastNonMediaPreviewRef.current = {
        item: it,
        slideIndex: previewState.slideIndex,
      };
    }
  }, [previewState.item, previewState.slideIndex]);

  const openMediaInPreview = useCallback(
    async (descriptor: PreviewMediaDescriptor, goLiveNow = false) => {
      const ytId =
        descriptor.kind === 'youtube'
          ? descriptor.youtubeVideoId || extractYouTubeVideoId(descriptor.url)
          : null;
      const matchingExisting = playlist.find((p) => {
        const pUrl = p.backgroundUrl || p.slides?.[0]?.backgroundUrl || p.sourceId || '';
        if (ytId) return extractYouTubeVideoId(pUrl) === ytId;
        return p.backgroundUrl === descriptor.url || p.slides?.[0]?.backgroundUrl === descriptor.url;
      });
      const item: PlaylistItem = matchingExisting ?? {
        id: `pl-media-ctrl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'media',
        sourceId: ytId || descriptor.url,
        title: descriptor.title,
        subtitle:
          descriptor.kind === 'youtube'
            ? 'YouTube Video'
            : descriptor.kind === 'audio'
            ? 'Audio Offline'
            : 'Video Offline',
        backgroundUrl: descriptor.url,
        backgroundType: descriptor.kind === 'audio' ? 'color' : 'video',
        operatorNotes: descriptor.kind,
        slides: [
          {
            id: `sl-media-ctrl-${Date.now()}`,
            label: descriptor.title,
            text: '',
            lines: [],
            backgroundUrl: descriptor.kind === 'audio' ? undefined : descriptor.url,
            backgroundType: descriptor.kind === 'audio' ? undefined : 'video',
          },
        ],
      };

      setPreviewState((prev) => ({
        ...prev,
        item,
        slideIndex: 0,
        progressiveStep: 0,
      }));
      setFocusedDeck('preview');

      if (goLiveNow) {
        const key = `${descriptor.kind}:${ytId || descriptor.url}`;
        lastSyncedLiveMediaKeyRef.current = key;
        await updateLive({
          item,
          slideIndex: 0,
          progressiveStep: 0,
          activeMediaUrl: descriptor.url,
          activeMediaType: descriptor.kind,
          activeMediaTitle: descriptor.title,
          youtubeVideoId: ytId,
          activeMediaSeekSec: 0,
          activeMediaSeekNonce: Date.now(),
          mediaIsPlaying: true,
          mediaVolume: liveState.mediaVolume > 0.05 ? liveState.mediaVolume : 0.9,
          isBlackScreen: false,
          isLogoScreen: false,
          isEmergencyScreen: false,
          isClearScreen: descriptor.kind !== 'audio',
        });
        notify(
          descriptor.kind === 'youtube'
            ? `YouTube Video Saja aktif di Live + Kontrol Preview: ${descriptor.title}`
            : `Video Offline aktif di Live + Kontrol Preview: ${descriptor.title}`
        );
      }
    },
    [liveState.mediaVolume, notify, playlist, setFocusedDeck, setPreviewState, updateLive]
  );

  const handleCloseMediaAndSyncLive = useCallback(async () => {
    lastSyncedLiveMediaKeyRef.current = null;
    clearPreviewMediaSnapshot();
    postMediaSyncMessage({ type: 'stop' });

    const isVideoOrAudioItem = (item: PlaylistItem | null | undefined): boolean => {
      if (!item || item.type !== 'media') return false;
      const url = item.backgroundUrl || item.slides?.[0]?.backgroundUrl || '';
      return Boolean(
        extractYouTubeVideoId(url || item.sourceId || '') ||
          item.operatorNotes === 'audio' ||
          item.operatorNotes === 'video' ||
          item.backgroundType === 'video' ||
          item.slides?.[0]?.backgroundType === 'video' ||
          /\.(mp4|webm|mov|mkv|avi|m4v|mp3|wav|flac|aac|m4a|ogg|opus|wma)$/i.test(url)
      );
    };

    const currentPreview = previewState.item;
    const isCurrentPreviewMedia = isVideoOrAudioItem(currentPreview);

    // If operator already navigated Preview to a non-media slide and clicked Live header Close,
    // immediately stop Live media and match Live Output to that exact Preview slide.
    if (currentPreview && !isCurrentPreviewMedia) {
      const effectiveTyp = currentPreview.customTypography
        ? { ...settings.typography, ...currentPreview.customTypography }
        : { ...settings.typography };
      const targetSlideIndex = Math.min(
        Math.max(0, (currentPreview.slides?.length ?? 1) - 1),
        Math.max(0, previewState.slideIndex)
      );

      await updateLive({
        item: currentPreview,
        slideIndex: targetSlideIndex,
        progressiveStep: 0,
        typography: effectiveTyp,
        bibleTypography: safeLiveGuardActive
          ? liveState.bibleTypography
          : settings.bibleTypography
          ? { ...settings.bibleTypography }
          : undefined,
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

      notify(`Media ditutup — Live Output kembali sama persis dengan Preview (${currentPreview.title}).`);
      return;
    }

    // Never auto-advance to the next playlist item when media closes/ends — show pure Black Screen only
    setPreviewState((prev) => ({
      ...prev,
      item: null,
      slideIndex: 0,
      progressiveStep: 0,
    }));

    await updateLive({
      item: null,
      slideIndex: 0,
      progressiveStep: 0,
      activeMediaUrl: null,
      activeMediaType: null,
      activeMediaTitle: null,
      youtubeVideoId: null,
      activeMediaSeekSec: 0,
      activeMediaSeekNonce: Date.now(),
      mediaIsPlaying: false,
      isClearScreen: false,
      isBlackScreen: true,
      isLogoScreen: false,
      isEmergencyScreen: false,
    });

    notify('Media ditutup — Menampilkan Black Screen (tanpa lanjut otomatis).');
  }, [
    liveState.bibleTypography,
    notify,
    previewState.item,
    previewState.slideIndex,
    safeLiveGuardActive,
    setPreviewState,
    settings.bibleTypography,
    settings.typography,
    updateLive,
  ]);

  // Automatically bring active Live offline video / YouTube controls into Center Preview
  // IMPORTANT: Never replace an existing matching PlaylistItem with a synthetic ID so Next/Prev playlist order never breaks!
  useEffect(() => {
    const activeType = liveState.activeMediaType;
    const activeUrl = liveState.activeMediaUrl;
    const ytId = liveState.youtubeVideoId;
    if (activeType !== 'video' && activeType !== 'youtube' && activeType !== 'audio') {
      lastSyncedLiveMediaKeyRef.current = null;
      return;
    }
    const key = `${activeType}:${ytId || activeUrl || ''}`;
    if (!key || lastSyncedLiveMediaKeyRef.current === key) return;
    lastSyncedLiveMediaKeyRef.current = key;

    const url = activeUrl || (ytId ? buildYouTubeWatchUrl(ytId) : '');
    if (!url) return;
    const title =
      liveState.activeMediaTitle ||
      (activeType === 'youtube' ? `YouTube (${ytId})` : 'Video Live');

    setPreviewState((prev) => {
      // Keep current Preview item untouched if it already matches this Live media (preserves real playlist ID!)
      if (prev.item?.type === 'media') {
        const curUrl = prev.item.backgroundUrl || prev.item.slides?.[0]?.backgroundUrl || '';
        const curYt = extractYouTubeVideoId(curUrl || prev.item.sourceId || '');
        if ((ytId && curYt === ytId) || (activeUrl && curUrl === activeUrl)) {
          return prev;
        }
      }

      // Reuse matching real item from Playlist or liveState.item before falling back to synthetic ID
      const matchingInPlaylist = playlist.find((pl) => {
        const pUrl = pl.backgroundUrl || pl.slides?.[0]?.backgroundUrl || pl.sourceId || '';
        if (ytId) return extractYouTubeVideoId(pUrl) === ytId;
        return Boolean(activeUrl) && (pl.backgroundUrl === activeUrl || pl.slides?.[0]?.backgroundUrl === activeUrl);
      });
      if (matchingInPlaylist) {
        return {
          ...prev,
          item: matchingInPlaylist,
          slideIndex: 0,
          progressiveStep: 0,
        };
      }

      if (liveState.item?.type === 'media') {
        const lUrl = liveState.item.backgroundUrl || liveState.item.slides?.[0]?.backgroundUrl || '';
        const lYt = extractYouTubeVideoId(lUrl || liveState.item.sourceId || '');
        if ((ytId && lYt === ytId) || (activeUrl && lUrl === activeUrl)) {
          return {
            ...prev,
            item: liveState.item,
            slideIndex: 0,
            progressiveStep: 0,
          };
        }
      }

      return {
        ...prev,
        item: {
          id: `pl-live-sync-${Date.now()}`,
          type: 'media',
          sourceId: ytId || url,
          title,
          subtitle: activeType === 'youtube' ? 'YouTube Live' : 'Media Offline',
          backgroundUrl: url,
          backgroundType: activeType === 'audio' ? 'color' : 'video',
          operatorNotes: activeType,
          slides: [
            {
              id: `sl-live-sync-${Date.now()}`,
              label: title,
              text: '',
              lines: [],
              backgroundUrl: activeType === 'audio' ? undefined : url,
              backgroundType: activeType === 'audio' ? undefined : 'video',
            },
          ],
        },
        slideIndex: 0,
        progressiveStep: 0,
      };
    });
  }, [
    liveState.activeMediaTitle,
    liveState.activeMediaType,
    liveState.activeMediaUrl,
    liveState.item,
    liveState.youtubeVideoId,
    playlist,
    setPreviewState,
  ]);

  const handleSearchYouTubeInMediaTab = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const raw = ytSearchInput.trim();
    if (!raw) {
      notify('Ketik judul lagu, lirik karaoke, atau tempel link YouTube.');
      return;
    }
    const directId = extractYouTubeVideoId(raw);
    if (directId) {
      const item: YouTubeVideoItem = {
        videoId: directId,
        title: `Video YouTube (${directId})`,
        channel: 'YouTube Direct Link',
        durationText: 'LIVE / VIDEO',
        thumbnailUrl: getYouTubeThumbnailUrl(directId),
        url: buildYouTubeWatchUrl(directId),
      };
      setYtSearchItems([item]);
      setYtSearchNote(null);
      setYtDrawerOpen(true);
      await openMediaInPreview(
        { kind: 'youtube', title: item.title, url: item.url, youtubeVideoId: item.videoId },
        false
      );
      return;
    }

    setYtSearchLoading(true);
    setYtSearchNote(null);
    setYtDrawerOpen(true);
    try {
      const q = ytKaraokeOpt && !/karaoke|minus one|lirik/i.test(raw) ? `${raw} karaoke` : raw;
      const res = await api.searchYouTube(q);
      setYtSearchItems(res.items || []);
      if (res.items.length === 0) {
        setYtSearchNote('Tidak ada hasil video. Coba kata kunci lain atau tempel link YouTube langsung.');
      }
    } catch {
      setYtSearchNote('Gagal mencari YouTube. Periksa koneksi internet atau tempel link YouTube langsung.');
    } finally {
      setYtSearchLoading(false);
    }
  };

  const closeAndClearYouTubeSearch = () => {
    setYtSearchBarOpen(false);
    setYtDrawerOpen(false);
    setYtSearchItems([]);
    setYtSearchNote(null);
    setYtSearchInput('');
  };

  const addMediaEntryToSchedule = (m: MediaItem) => {
    const isAudio = m.mediaType === 'audio';
    const isVideo = m.mediaType === 'video';
    const isImage = !isAudio && !isVideo;
    void addToPlaylist({
      id: `pl-media-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'media',
      sourceId: m.id,
      title: m.title,
      subtitle: m.folder || (isImage ? 'FOTO / GAMBAR' : m.mediaType.toUpperCase()),
      backgroundUrl: m.url,
      backgroundType: isAudio ? 'color' : isVideo ? 'video' : 'image',
      operatorNotes: isAudio ? 'audio' : isVideo ? 'video' : 'image',
      slides: [
        {
          id: `sl-media-${Date.now()}`,
          label: m.title,
          text: '',
          lines: [],
          backgroundUrl: isAudio ? undefined : m.url,
          backgroundType: isAudio ? undefined : isVideo ? 'video' : 'image',
          isVisualSlide: isImage,
          imageFit: isImage ? 'contain' : undefined,
        },
      ],
    });
  };

  const addYouTubeToSchedule = (yt: YouTubeVideoItem) => {
    addToYouTubeQueue(yt);
    void addToPlaylist({
      id: `pl-yt-${yt.videoId}-${Date.now()}`,
      type: 'media',
      sourceId: yt.videoId,
      title: yt.title,
      subtitle: `${yt.channel} · YouTube`,
      backgroundUrl: yt.url || buildYouTubeWatchUrl(yt.videoId),
      backgroundType: 'video',
      operatorNotes: 'youtube',
      slides: [
        {
          id: `sl-yt-${yt.videoId}-${Date.now()}`,
          label: yt.title,
          text: '',
          lines: [],
          backgroundUrl: yt.url || buildYouTubeWatchUrl(yt.videoId),
          backgroundType: 'video',
        },
      ],
    });
  };

  const loadInitialData = useCallback(async () => {
    try {
      const [srvs, vers, bms, hists, rInfo] = await Promise.all([
        api.getServices(),
        api.getBibleVersions(),
        api.getBibleBookmarks(),
        api.getBibleHistory().catch(() => []),
        api.getRemoteInfo(),
      ]);
      setServices(srvs);
      if (srvs.length > 0) setSelectedServiceId((prev) => prev || srvs[0].id);
      setVersions(vers);
      const defVer = vers.find((v) => v.isDefault) ?? vers[0];
      if (defVer) setSelectedVersionId(defVer.id);
      setBookmarks(bms);
      setBibleHistory(hists);
      setStageLanInfo({ lanIps: rInfo.lanIps, port: rInfo.port });
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData, refreshNonce]);

  useEffect(() => {
    if (refreshNonce === 0) return;
    void loadSongs();
    void loadMedia();
  }, [refreshNonce, loadSongs, loadMedia]);

  useEffect(() => {
    setProjectorMonitorId(settings.display.projectorMonitorId || 'display-2');
    setProjectorFullscreenPref(Boolean(settings.display.fullscreenOnLaunch));
    setOutputPosDraft({
      useCustomPosition: Boolean(settings.display.outputPosition?.useCustomPosition),
      left: settings.display.outputPosition?.left ?? 1920,
      top: settings.display.outputPosition?.top ?? 0,
      width: settings.display.outputPosition?.width ?? 1920,
      height: settings.display.outputPosition?.height ?? 1080,
    });
  }, [settings.display.fullscreenOnLaunch, settings.display.outputPosition, settings.display.projectorMonitorId]);

  useEffect(() => {
    const unsub = subscribeOutputWindowStatus((snap) => {
      if (!isTauriDesktop()) {
        setProjectorWindowActive(snap.projectorOpen);
      }
    });
    if (isTauriDesktop()) {
      void isOutputWindowOpen('projector').then(setProjectorWindowActive);
    }
    return unsub;
  }, []);

  const refreshProjectorStatus = useCallback(async (promptBrowserPermission = false) => {
    const mons = await getAvailableMonitors(promptBrowserPermission).catch(() => []);
    const env = await getDisplayEnvironmentInfo().catch(() => null);
    if (env) setDisplayEnv(env);
    if (mons.length > 0) {
      setAvailableMonitors(mons);
      const externalMon = mons.find((m) => !m.isPrimary);
      if (externalMon) {
        setProjectorMonitorId((cur) => {
          if (cur === 'custom') return cur;
          const matched = mons.find((m) => m.id === cur && !m.isPrimary) ?? externalMon;
          setOutputPosDraft((prev) =>
            prev.useCustomPosition
              ? prev
              : {
                  useCustomPosition: false,
                  left: matched.left ?? prev.left,
                  top: matched.top ?? prev.top,
                  width: matched.width || prev.width,
                  height: matched.height || prev.height,
                }
          );
          return matched.id;
        });
      }
    }
    const open = await isOutputWindowOpen('projector');
    setProjectorWindowActive(open);
  }, []);

  useEffect(() => {
    if (!projectorSetupOpen) return;
    void refreshProjectorStatus(false);
  }, [projectorSetupOpen, refreshProjectorStatus]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadSongs(), 150);
    return () => window.clearTimeout(t);
  }, [loadSongs]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadMedia(), 150);
    return () => window.clearTimeout(t);
  }, [loadMedia]);

  useEffect(() => {
    let active = true;
    setBibleLoading(true);
    api
      .getBibleVerses(selectedVersionId, selectedBook, selectedChapter)
      .then((rows) => {
        if (active) setVerses(rows);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setBibleLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedVersionId, selectedBook, selectedChapter]);

  // --- Core EasyWorship Helpers ---
  // ALWAYS generate song slides from rawLyrics using the current active displayMode & longTextPolicy
  // so every song obeys the operator's active lyric & typography settings with zero Chorus/Bait clutter.
  const songToPlaylistItem = (song: Song): PlaylistItem =>
    buildSongPlaylistItem(song, { idPrefix: `pl-${Date.now()}-` });

  // Authentic EasyWorship Bible projection: load all visible verses (chapter or range) as slides starting at clicked verse
  const versesToPlaylistItem = (list: BibleVerse[], startVerseId?: number): { item: PlaylistItem; startIndex: number } => {
    const safeList = list.length > 0 ? list : [];
    const first = safeList[0];
    const last = safeList[safeList.length - 1];
    const startIndex = startVerseId ? Math.max(0, safeList.findIndex((x) => x.id === startVerseId)) : 0;

    const rangeLabel =
      first && last && first.bookName === last.bookName && first.chapter !== last.chapter
        ? `${first.bookName} Pasal ${first.chapter}–${last.chapter}`
        : first && last && first.bookName === last.bookName && first.chapter === last.chapter && first.verse !== last.verse
        ? `${first.bookName} ${first.chapter}:${first.verse}-${last.verse}`
        : first
        ? `${first.bookName} ${first.chapter}:${first.verse}`
        : 'Alkitab';

    const item: PlaylistItem = {
      id: `bible-${first?.versionId || 'tb'}-${first?.bookNumber || 0}-${first?.chapter || 0}-${Date.now()}`,
      type: 'bible',
      title: `${rangeLabel} (${first?.versionCode || 'TB'})`,
      subtitle: first?.bookName || 'Alkitab',
      backgroundUrl: '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg',
      backgroundType: 'image',
      slides: safeList.map((v) => {
        const ref = `${v.bookName} ${v.chapter}:${v.verse}`;
        return {
          id: `slide-${v.versionId}-${v.id}`,
          label: ref,
          sectionType: 'scripture',
          text: settings.bible.showVerseNumbers ? `${v.verse}. ${v.text}` : v.text,
          lines: [v.text],
          reference: ref,
          bibleVersion: settings.bible.showVersionOnProjector ? v.versionCode || 'TB' : undefined,
        };
      }),
    };
    return { item, startIndex };
  };

  const applyBackground = (url: string, bgType: 'image' | 'video', target: 'preview' | 'live' | 'all') => {
    const clearSlideBg = (item: PlaylistItem): PlaylistItem => ({
      ...item,
      themeId: undefined,
      backgroundUrl: url,
      backgroundType: bgType,
      motionPreset: undefined,
      backgroundColor: undefined,
      slides: item.slides.map((s) => ({
        ...s,
        backgroundUrl: undefined,
        backgroundType: undefined,
        motionPreset: undefined,
        backgroundColor: undefined,
      })),
    });

    if (target === 'preview') {
      setPreviewState((prev) => (prev.item ? { ...prev, item: clearSlideBg(prev.item) } : prev));
      notify('Latar belakang diterapkan ke Preview.');
    } else if (target === 'live') {
      if (safeLiveGuardActive) {
        setPreviewState((prev) => (prev.item ? { ...prev, item: clearSlideBg(prev.item) } : prev));
        markSafeLivePendingChange('Latar Belakang');
        notify(
          'Mode Aman Ibadah: Latar belakang hanya diterapkan ke Preview. Klik "Kirim Gaya ke Live" jika siap.'
        );
        return;
      }
      if (!liveState.item) return;
      if (liveState.isLiveLocked) {
        notify('Live Output sedang terkunci (Locked). Buka kunci dengan tombol Locked atau tekan L.');
        return;
      }
      void updateLive({
        item: clearSlideBg(liveState.item),
        activeMediaUrl: null,
        activeMediaType: null,
        youtubeVideoId: undefined,
        isBlackScreen: false,
      });
      notify('Latar belakang diterapkan ke Live Proyektor.');
    } else if (target === 'all') {
      const updatedPlaylist = playlist.map(clearSlideBg);
      void setPlaylistAndSync(updatedPlaylist);
      setPreviewState((prev) => (prev.item ? { ...prev, item: clearSlideBg(prev.item) } : prev));
      if (safeLiveGuardActive) {
        markSafeLivePendingChange('Latar Belakang Semua Jadwal');
        notify(
          `Latar belakang diterapkan ke Preview & ${updatedPlaylist.length} item Schedule (Mode Aman Ibadah: Live tetap aman).`
        );
        return;
      }
      if (liveState.item && !liveState.isLiveLocked) {
        void updateLive({
          item: clearSlideBg(liveState.item),
          activeMediaUrl: null,
          activeMediaType: null,
          youtubeVideoId: undefined,
        });
      }
      notify(`Latar belakang diterapkan ke seluruh ${updatedPlaylist.length} item Schedule.`);
    }
  };

  const themeCardHandlersRef = useRef<{
    applyTheme: (t: WorshipTheme, target: 'preview' | 'live' | 'all') => void;
    applyThemeToAllSongs: (themeId: string) => Promise<void>;
    saveTheme: (theme: WorshipTheme, applyAsDefault?: boolean) => Promise<void>;
    deleteTheme: (themeId: string) => Promise<void>;
    resetBuiltInTheme: (themeId: string) => Promise<void>;
    notify: (msg: string) => void;
  }>({
    applyTheme: () => {},
    applyThemeToAllSongs: async () => {},
    saveTheme: async () => {},
    deleteTheme: async () => {},
    resetBuiltInTheme: async () => {},
    notify: () => {},
  });

  const handleThemeCardApply = useCallback((t: WorshipTheme, target: 'preview' | 'live') => {
    themeCardHandlersRef.current.applyTheme(t, target);
  }, []);

  const handleThemeCardSetDefault = useCallback((themeId: string) => {
    void themeCardHandlersRef.current.applyThemeToAllSongs(themeId);
  }, []);

  const handleThemeDragStart = useCallback((themeId: string) => {
    draggingThemeIdRef.current = themeId;
    if (draggingThemeRafRef.current !== null) {
      window.cancelAnimationFrame(draggingThemeRafRef.current);
    }
    draggingThemeRafRef.current = window.requestAnimationFrame(() => {
      draggingThemeRafRef.current = null;
      setDraggingThemeId(themeId);
      setDragOverThemePlaylistId(null);
    });
  }, []);

  const handleThemeDragEnd = useCallback(() => {
    draggingThemeIdRef.current = null;
    if (draggingThemeRafRef.current !== null) {
      window.cancelAnimationFrame(draggingThemeRafRef.current);
      draggingThemeRafRef.current = null;
    }
    setDraggingThemeId(null);
    setDragOverThemePlaylistId(null);
  }, []);

  useEffect(() => {
    return () => {
      if (draggingThemeRafRef.current !== null) {
        window.cancelAnimationFrame(draggingThemeRafRef.current);
      }
    };
  }, []);

  const handleOpenThemePlaylistPicker = useCallback(
    (t: WorshipTheme) => {
      setThemePlaylistPickerTheme(t);
      setThemePickerQuery('');
      setThemePickerCategory('all');
      const alreadyAssigned = playlist
        .filter((it) => it.playlistThemeOverride && it.themeId === t.id)
        .map((it) => it.id);
      if (alreadyAssigned.length > 0) {
        setThemePickerSelectedIds(alreadyAssigned);
      } else if (previewState.item && playlist.some((it) => it.id === previewState.item?.id)) {
        setThemePickerSelectedIds([previewState.item.id]);
      } else {
        setThemePickerSelectedIds([]);
      }
    },
    [playlist, previewState.item]
  );

  const handleDropThemeOnPlaylistItem = useCallback(
    async (itemId: string, droppedThemeId: string) => {
      draggingThemeIdRef.current = null;
      if (draggingThemeRafRef.current !== null) {
        window.cancelAnimationFrame(draggingThemeRafRef.current);
        draggingThemeRafRef.current = null;
      }
      setDraggingThemeId(null);
      setDragOverThemePlaylistId(null);
      if (!droppedThemeId) return;
      await applyThemeToPlaylistItems([itemId], droppedThemeId);
      setPreviewAnimNonce((n) => n + 1);
      if (!safeLiveGuardActive) {
        setLiveAnimNonce((n) => n + 1);
      }
    },
    [applyThemeToPlaylistItems, safeLiveGuardActive]
  );

  const handleConfirmThemePlaylistPicker = useCallback(async () => {
    if (!themePlaylistPickerTheme || themePickerSelectedIds.length === 0) return;
    await applyThemeToPlaylistItems(themePickerSelectedIds, themePlaylistPickerTheme.id);
    setPreviewAnimNonce((n) => n + 1);
    if (!safeLiveGuardActive) {
      setLiveAnimNonce((n) => n + 1);
    }
    setThemePlaylistPickerTheme(null);
    setThemePickerSelectedIds([]);
  }, [
    applyThemeToPlaylistItems,
    safeLiveGuardActive,
    themePickerSelectedIds,
    themePlaylistPickerTheme,
  ]);

  const handleOpenPlaylistThemeStudio = useCallback(
    (initialItemId?: string) => {
      if (playlist.length === 0) {
        notify('Susunan Playlist masih kosong. Tambahkan lagu atau slide terlebih dahulu.');
        return;
      }
      const targetItem =
        (initialItemId && playlist.find((it) => it.id === initialItemId)) ||
        (previewState.item && playlist.find((it) => it.id === previewState.item?.id)) ||
        playlist.find((it) => it.type === 'song') ||
        playlist[0];
      setPlaylistThemeStudioSelectedIds(targetItem?.id ? [targetItem.id] : []);
      setPlaylistThemeStudioCategory('all');
      setPlaylistThemeStudioQuery('');
      setPlaylistThemeStudioOpen(true);
    },
    [notify, playlist, previewState.item]
  );

  const handleApplyStudioTheme = useCallback(
    async (themeId: string) => {
      if (playlistThemeStudioSelectedIds.length === 0) {
        notify('Pilih minimal satu item Playlist di sebelah kiri.');
        return;
      }
      await applyThemeToPlaylistItems(playlistThemeStudioSelectedIds, themeId);
      setPreviewAnimNonce((n) => n + 1);
      if (!safeLiveGuardActive) {
        setLiveAnimNonce((n) => n + 1);
      }
    },
    [applyThemeToPlaylistItems, notify, playlistThemeStudioSelectedIds, safeLiveGuardActive]
  );

  const handleThemeCardEdit = useCallback((t: WorshipTheme) => {
    setEditingTheme(t);
    setThemeEditorOpen(true);
  }, []);

  const handleThemeCardDuplicate = useCallback((t: WorshipTheme) => {
    const nowIso = new Date().toISOString();
    const copyTheme: WorshipTheme = {
      ...t,
      id: `theme-copy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${t.name} (Salinan)`,
      isBuiltIn: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    void themeCardHandlersRef.current.saveTheme(copyTheme, false);
    themeCardHandlersRef.current.notify(`Salinan tema "${copyTheme.name}" dibuat.`);
  }, []);

  const handleThemeCardExport = useCallback((t: WorshipTheme) => {
    downloadThemeJsonFile(t.name, exportThemeToJson(t));
    themeCardHandlersRef.current.notify(`Tema "${t.name}" diekspor ke JSON.`);
  }, []);

  const handleThemeCardReset = useCallback((themeId: string) => {
    void themeCardHandlersRef.current.resetBuiltInTheme(themeId);
  }, []);

  const handleThemeCardDelete = useCallback((themeId: string) => {
    void themeCardHandlersRef.current.deleteTheme(themeId);
  }, []);

  const applyTheme = (t: WorshipTheme, target: 'preview' | 'live' | 'all') => {
    const themeScalingMode =
      t.typography.textScalingMode ?? (t.typography.autoFitFullScreen ? 'fill' : 'consistent');
    const resolvedThemeTyp: TypographyConfig = {
      ...settings.typography,
      ...t.typography,
      textScalingMode: themeScalingMode,
      autoFitFullScreen: themeScalingMode === 'fill',
    };
    if (target === 'preview') {
      clearTemporaryTypographyFlag();
      const mergedTyp: TypographyConfig = resolvedThemeTyp;
      if (previewState.item) {
        const updated = applyThemeToPlaylistItem(previewState.item, t, {
          inheritGlobalTypography: false,
        });
        setPreviewState((prev) => ({
          ...prev,
          item: updated,
          slideIndex: Math.min(prev.slideIndex, Math.max(0, updated.slides.length - 1)),
          typography: updated.customTypography
            ? { ...mergedTyp, ...updated.customTypography }
            : mergedTyp,
        }));
      } else {
        setPreviewState((prev) => ({
          ...prev,
          typography: mergedTyp,
        }));
      }
      notify(`Tema "${t.name}" diterapkan ke Preview.`);
      setPreviewAnimNonce((n) => n + 1);
    } else if (target === 'live') {
      clearTemporaryTypographyFlag();
      if (safeLiveGuardActive) {
        const mergedTyp: TypographyConfig = resolvedThemeTyp;
        if (previewState.item) {
          const updated = applyThemeToPlaylistItem(previewState.item, t, {
            inheritGlobalTypography: false,
          });
          setPreviewState((prev) => ({
            ...prev,
            item: updated,
            slideIndex: Math.min(prev.slideIndex, Math.max(0, updated.slides.length - 1)),
            typography: updated.customTypography
              ? { ...mergedTyp, ...updated.customTypography }
              : mergedTyp,
          }));
        } else {
          setPreviewState((prev) => ({
            ...prev,
            typography: mergedTyp,
          }));
        }
        setPreviewAnimNonce((n) => n + 1);
        markSafeLivePendingChange(`Tema "${t.name}"`);
        notify(
          `Mode Aman Ibadah: Tema "${t.name}" diterapkan ke Preview saja agar Live tetap aman. Klik "Kirim Gaya ke Live" jika siap.`
        );
        return;
      }
      if (liveState.isLiveLocked) {
        notify('Live Output sedang terkunci (Locked). Buka kunci dengan tombol Locked atau tekan L.');
        return;
      }
      const mergedLiveTyp: TypographyConfig = resolvedThemeTyp;
      if (liveState.item) {
        const updatedLive = applyThemeToPlaylistItem(liveState.item, t, {
          inheritGlobalTypography: false,
        });
        void updateLive({
          item: updatedLive,
          slideIndex: Math.min(liveState.slideIndex, Math.max(0, updatedLive.slides.length - 1)),
          typography: updatedLive.customTypography
            ? { ...mergedLiveTyp, ...updatedLive.customTypography }
            : mergedLiveTyp,
          activeMediaUrl: null,
          activeMediaType: null,
          youtubeVideoId: undefined,
          isBlackScreen: false,
          isClearScreen: false,
        });
      } else {
        void updateLive({
          typography: mergedLiveTyp,
          activeMediaUrl: null,
          activeMediaType: null,
          youtubeVideoId: undefined,
          isBlackScreen: false,
          isClearScreen: false,
        });
      }
      setLiveAnimNonce((n) => n + 1);
      notify(`Tema "${t.name}" ditayangkan ke Live Proyektor.`);
    } else if (target === 'all') {
      void applyThemeToAllSongs(t.id);
      setPreviewAnimNonce((n) => n + 1);
      if (!safeLiveGuardActive) {
        setLiveAnimNonce((n) => n + 1);
      }
    }
  };

  // --- Schedule Controls ---
  const loadServiceIntoSchedule = async (srvId: string, mode: 'replace' | 'append' = 'replace') => {
    const freshServices = await api.getServices().catch(() => services);
    if (freshServices.length > 0) {
      setServices(freshServices);
    }
    const srv = freshServices.find((s) => s.id === srvId) || services.find((s) => s.id === srvId);
    if (!srv) return;
    const [allSongs, allLibraryMedia] = await Promise.all([
      api.getSongs().catch(() => songs),
      api.getMedia('', '', 'newest').catch(() => mediaItems),
    ]);
    const rawMapped = serviceToPlaylistItems(srv.items, {
      serviceTitle: srv.title,
      songs: allSongs,
      songToPlaylistItem,
      displayMode: previewState.typography.displayMode || 'single_line',
      longTextPolicy: previewState.typography.longTextPolicy,
    });
    const { items: mapped } = relinkPlaylistMediaItems(rawMapped, [
      ...folderMediaEntries,
      ...allLibraryMedia,
    ]);
    if (mode === 'append' && playlist.length > 0) {
      const merged = [...playlist, ...mapped];
      await setPlaylistAndSync(merged);
      if (mapped[0]) sendPlaylistItemToPreview(mapped[0], 0);
      notify(`+${mapped.length} item dari "${srv.title}" digabungkan ke Playlist (Total ${merged.length} item).`);
      return;
    }
    await setPlaylistAndSync(mapped);
    if (mapped[0]) sendPlaylistItemToPreview(mapped[0], 0);
    notify(`Jadwal "${srv.title}" dimuat ke Playlist (${mapped.length} item).`);
  };

  const handleSaveScheduleItemModal = async (
    item: PlaylistItem,
    options: { sendLive: boolean; isEdit: boolean }
  ) => {
    if (options.isEdit) {
      const nextList = playlist.map((pl) => (pl.id === item.id ? item : pl));
      await setPlaylistAndSync(nextList);
      if (previewState.item?.id === item.id) {
        sendPlaylistItemToPreview(item, 0);
      }
      if (options.sendLive) {
        await sendItemDirectlyToLive(item, 0);
      } else if (liveState.item?.id === item.id) {
        if (safeLiveGuardActive) {
          markSafeLivePendingChange(`Edit Schedule "${item.title}"`);
          notify(`Mode Aman Ibadah: "${item.title}" tersimpan di Preview & Schedule tanpa mengganggu Live.`);
          return;
        }
        await sendItemDirectlyToLive(item, 0);
      }
      notify(`Item Schedule "${item.title}" diperbarui.`);
    } else {
      await addToPlaylist(item);
      sendPlaylistItemToPreview(item, 0);
      if (options.sendLive) {
        await sendItemDirectlyToLive(item, 0);
      }
      notify(`"${item.title}" ditambahkan ke Schedule.`);
    }
  };

  const handleSyncPlaylistCompanion = useCallback(
    (playlistItemId: string, patch: CompanionLyricPatch) => {
      const nextList = playlist.map((pl) =>
        pl.id === playlistItemId ? applyCompanionLyricPatchToItem(pl, patch) : pl
      );
      if (nextList.some((pl, i) => pl !== playlist[i])) {
        void setPlaylistAndSync(nextList);
      }
      setPreviewState((prev) => {
        if (!prev.item || prev.item.id !== playlistItemId) return prev;
        return {
          ...prev,
          item: applyCompanionLyricPatchToItem(prev.item, patch),
        };
      });
    },
    [playlist, setPlaylistAndSync, setPreviewState]
  );

  const handleSavePlaylistMedia = useCallback(
    async (
      updatedItem: PlaylistItem,
      options: { sendToPreview?: boolean; sendToLive?: boolean; addIfMissing?: boolean }
    ) => {
      if (options.addIfMissing) {
        await addToPlaylist(updatedItem);
      } else if (playlist.some((pl) => pl.id === updatedItem.id)) {
        await setPlaylistAndSync(
          playlist.map((pl) => (pl.id === updatedItem.id ? updatedItem : pl))
        );
      }
      if (options.sendToPreview || previewState.item?.id === updatedItem.id) {
        setPreviewState((prev) => ({
          ...prev,
          item: updatedItem,
          slideIndex: 0,
          progressiveStep: 0,
        }));
      }
      if (options.sendToLive) {
        await sendItemDirectlyToLive(updatedItem, 0);
      } else if (
        !liveState.isLiveLocked &&
        !safeLiveGuardActive &&
        liveState.item?.id === updatedItem.id
      ) {
        await updateLive({
          item: updatedItem,
          activeMediaRate: typeof updatedItem.mediaRate === 'number' ? updatedItem.mediaRate : liveState.activeMediaRate,
          activeMediaLoop: typeof updatedItem.mediaLoop === 'boolean' ? updatedItem.mediaLoop : liveState.activeMediaLoop,
          mediaVolume: typeof updatedItem.mediaVolume === 'number' ? updatedItem.mediaVolume : liveState.mediaVolume,
        });
      }
      notify(
        updatedItem.companionSongId
          ? `Media "${updatedItem.title}" & lirik "${updatedItem.companionSongTitle || 'Lagu'}" disimpan.`
          : `Media "${updatedItem.title}" diperbarui.`
      );
    },
    [
      addToPlaylist,
      liveState.activeMediaLoop,
      liveState.activeMediaRate,
      liveState.isLiveLocked,
      liveState.item?.id,
      liveState.mediaVolume,
      notify,
      playlist,
      previewState.item?.id,
      safeLiveGuardActive,
      sendItemDirectlyToLive,
      setPlaylistAndSync,
      setPreviewState,
      updateLive,
    ]
  );

  const handleSaveLibraryMedia = useCallback(
    async (
      mediaId: string,
      patch: { title: string; folder: string; category: MediaCategory }
    ) => {
      await api.updateMedia(mediaId, patch);
      await loadMedia();
      if (playlist.some((pl) => pl.type === 'media' && pl.sourceId === mediaId)) {
        await setPlaylistAndSync(
          playlist.map((pl) =>
            pl.type === 'media' && pl.sourceId === mediaId
              ? { ...pl, title: patch.title, subtitle: patch.folder || pl.subtitle }
              : pl
          )
        );
      }
      notify(`Media "${patch.title}" diperbarui di pustaka.`);
    },
    [loadMedia, notify, playlist, setPlaylistAndSync]
  );

  const handleEditPlaylistItem = useCallback(
    (item: PlaylistItem, options?: { mediaFocus?: 'general' | 'lyrics' }) => {
      const editorKind = resolvePlaylistItemEditorKind(item);
      if (editorKind === 'song_editor') {
        const dbSong = item.sourceId ? songs.find((s) => s.id === item.sourceId) : undefined;
        const fallbackRaw =
          item.rawLyrics || item.slides.map((s) => s.text).filter(Boolean).join('\n\n') || '';
        setEditingPlaylistSongItemId(item.id);
        setSongForm({
          id: dbSong?.id || item.sourceId || '',
          title: dbSong?.title || item.title,
          artist: dbSong?.artist || item.subtitle || '',
          category: dbSong?.category || 'Pujian & Penyembahan',
          theme: dbSong?.theme || '',
          notes: dbSong?.notes || item.operatorNotes || '',
          rawLyrics: dbSong?.rawLyrics || fallbackRaw,
          cues: dbSong?.cues ?? item.cues ?? null,
        });
        setSongModalOpen(true);
        return;
      }
      if (editorKind === 'media_editor') {
        setMediaEditorTarget({
          playlistItem: item,
          initialFocus: options?.mediaFocus || 'general',
        });
        setMediaEditorOpen(true);
        return;
      }
      if (editorKind === 'bible_panel') {
        scrollToResourceDock('bible');
        sendPlaylistItemToPreview(item, 0);
        setTypoToolbarOpen(true);
        notify(`Pengaturan ayat "${item.title}" dibuka pada panel Alkitab & gaya teks Alkitab.`);
        return;
      }
      setEditingScheduleItem(item);
      setQuickItemModalOpen(true);
    },
    [notify, sendPlaylistItemToPreview, songs]
  );

  const movePlaylistItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= playlist.length) return;
    const copy = [...playlist];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    void setPlaylistAndSync(copy);
  };

  const removePlaylistItem = (idx: number) => {
    const copy = playlist.filter((_, i) => i !== idx);
    void setPlaylistAndSync(copy);
  };

  const openSaveScheduleToServiceModal = async () => {
    if (playlist.length === 0) {
      notify('Playlist masih kosong untuk disimpan.');
      return;
    }
    const latestServices = await api.getServices().catch(() => services);
    if (latestServices.length > 0) {
      setServices(latestServices);
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    const todayPretty = new Date().toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const matchedSelected =
      latestServices.find((s) => s.id === selectedServiceId) ||
      services.find((s) => s.id === selectedServiceId) ||
      latestServices[0] ||
      null;
    setSaveServiceMode('new');
    setSaveServiceTargetId(matchedSelected?.id || '');
    setSaveServiceTitle(`Jadwal Ibadah (${todayPretty})`);
    setSaveServiceDate(todayIso);
    setSaveServiceTheme(playlist[0]?.title || 'Ibadah Raya');
    setSaveServiceNotes('');
    setSaveServiceIsTemplate(false);
    setSaveServiceOpen(true);
  };

  const handleConfirmSaveScheduleToService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (playlist.length === 0) {
      notify('Playlist masih kosong untuk disimpan.');
      return;
    }
    const cleanTitle = saveServiceTitle.trim();
    if (!cleanTitle) {
      notify('Isi nama Jadwal Ibadah terlebih dahulu.');
      return;
    }
    setSavingService(true);
    try {
      const items = playlistToServiceOrderItems(playlist);
      let savedId = saveServiceTargetId;
      if (saveServiceMode === 'update' && saveServiceTargetId) {
        const target = services.find((s) => s.id === saveServiceTargetId);
        await api.updateService(saveServiceTargetId, {
          title: cleanTitle,
          serviceDate: saveServiceDate || target?.serviceDate || new Date().toISOString().slice(0, 10),
          theme: saveServiceTheme.trim(),
          notes: saveServiceNotes.trim(),
          isTemplate: saveServiceIsTemplate,
          items,
        });
      } else {
        const created = await api.createService({
          title: cleanTitle,
          theme: saveServiceTheme.trim() || playlist[0]?.title || 'Ibadah Raya',
          serviceDate: saveServiceDate || new Date().toISOString().slice(0, 10),
          isTemplate: saveServiceIsTemplate,
          notes: saveServiceNotes.trim(),
          items,
        });
        savedId = created.id;
      }
      const refreshed = await api.getServices();
      setServices(refreshed);
      if (savedId) setSelectedServiceId(savedId);
      setSaveServiceOpen(false);
      notify(
        saveServiceMode === 'update'
          ? `Jadwal "${cleanTitle}" diperbarui (${items.length} item lengkap tersimpan).`
          : `Playlist (${items.length} item lengkap) disimpan ke Jadwal "${cleanTitle}".`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan Playlist ke Jadwal Ibadah.');
    } finally {
      setSavingService(false);
    }
  };

  const handleBuildAiLiturgy = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiLiturgyBusy(true);
    try {
      const res = await api.buildAiLiturgy(aiLiturgyTopic, aiLiturgyTitle);
      const created = await api.createService({
        title: res.serviceTitle,
        theme: res.theme,
        serviceDate: new Date().toISOString().slice(0, 10),
        isTemplate: false,
        notes: 'Disusun dengan Google AI gratis + koleksi lagu & ayat lokal.',
        items: res.items,
      });
      const updatedSrvs = await api.getServices();
      setServices(updatedSrvs);
      setSelectedServiceId(created.id);

      const allSongs = await api.getSongs();
      const mapped: PlaylistItem[] = res.items.map((it) => {
        const s = it.songId ? allSongs.find((x) => x.id === it.songId) : undefined;
        if (s) return songToPlaylistItem(s);
        const content = it.contentText || it.title;
        return {
          id: `ai-pl-${it.id}-${Date.now()}`,
          type: it.bibleRef ? 'bible' : it.orderType === 'sermon' ? 'sermon' : 'announcement',
          title: it.title,
          subtitle: it.bibleRef || res.theme,
          rawLyrics: content,
          backgroundUrl: it.bibleRef
            ? '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg'
            : '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
          backgroundType: 'image',
          operatorNotes: it.notes,
          slides: generateSlidesFromLyrics(content, previewState.typography.displayMode),
        };
      });
      await setPlaylistAndSync(mapped);
      if (mapped[0]) sendPlaylistItemToPreview(mapped[0], 0);
      setAiLiturgyOpen(false);
      notify(`Liturgi "${res.serviceTitle}" dibuat & dimuat ke Schedule!`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyusun liturgi AI');
    } finally {
      setAiLiturgyBusy(false);
    }
  };

  // --- Inline Preview Edit + Strict Editor Routing ---
  const handleOpenInlineEdit = () => {
    if (!previewState.item) return;
    const itemType = previewState.item.type;
    if (isIndependentScheduleType(itemType)) {
      setEditingScheduleItem(previewState.item);
      setQuickItemModalOpen(true);
      return;
    }
    if (itemType === 'media') {
      setMediaEditorTarget({ playlistItem: previewState.item, initialFocus: 'general' });
      setMediaEditorOpen(true);
      return;
    }
    if (itemType === 'bible') {
      scrollToResourceDock('bible');
      setTypoToolbarOpen(true);
      notify(`Panel & pengaturan Alkitab dibuka untuk "${previewState.item.title}".`);
      return;
    }
    const raw =
      previewState.item.rawLyrics ||
      previewState.item.slides.map((s) => s.text).join('\n') ||
      '';
    setEditorState((prev) => ({
      ...prev,
      songId: previewState.item?.sourceId ?? null,
      title: previewState.item?.title || 'Slide Preview',
      artist: previewState.item?.subtitle || '',
      rawLyrics: raw,
      slides: previewState.item?.slides ?? [],
    }));
    setInlineEditMode((v) => !v);
  };

  const handleApplyInlineEditToPreview = async (saveToDb: boolean) => {
    const itemType = previewState.item?.type;
    const isCustomScheduleType =
      itemType === 'roster' ||
      itemType === 'prayer' ||
      itemType === 'announcement' ||
      itemType === 'sermon' ||
      itemType === 'countdown';

    const cleanRaw = editorState.rawLyrics;

    const slides = isCustomScheduleType
      ? buildCustomScheduleSlides(
          itemType,
          editorState.title,
          editorState.rawLyrics,
          previewState.item?.id || `preview-${Date.now()}`
        )
      : generateSlidesFromLyrics(
          cleanRaw,
          previewState.typography.displayMode,
          previewState.typography.longTextPolicy
        );

    const mergedCues = isCustomScheduleType
      ? previewState.item?.cues ?? null
      : mergeSongCuesOnSave(editorState.rawLyrics, slides, previewState.item?.cues ?? null);

    const updatedItem: PlaylistItem = previewState.item
      ? {
          ...previewState.item,
          title: editorState.title,
          rawLyrics: cleanRaw,
          slides,
          cues: mergedCues,
        }
      : {
          id: `preview-${Date.now()}`,
          type: 'song',
          title: editorState.title,
          rawLyrics: cleanRaw,
          slides,
          cues: mergedCues,
        };

    setPreviewState((prev) => ({
      ...prev,
      item: updatedItem,
      slideIndex: 0,
    }));

    // Also update matching item in Schedule so Schedule stays in sync with Preview edits
    if (playlist.some((pl) => pl.id === updatedItem.id)) {
      await setPlaylistAndSync(playlist.map((pl) => (pl.id === updatedItem.id ? updatedItem : pl)));
    }
    if (liveState.item?.id === updatedItem.id) {
      if (safeLiveGuardActive) {
        markSafeLivePendingChange(`Edit Lirik "${updatedItem.title}"`);
      } else {
        await updateLive({ item: updatedItem });
      }
    }

    if (saveToDb && editorState.songId) {
      await api.updateSong(editorState.songId, {
        title: editorState.title,
        artist: editorState.artist,
        rawLyrics: cleanRaw,
        slides,
        cues: mergedCues,
      });
      await loadSongs();
      notify('Lirik disimpan ke database & Preview (penanda A/R/E disinkronkan).');
    } else {
      notify('Perubahan diterapkan ke Preview & Schedule.');
    }
    setInlineEditMode(false);
  };

  const handleAiLyricsTransform = async (target: 'inline' | 'modal', mode: 'format' | 'translate') => {
    const raw = target === 'inline' ? editorState.rawLyrics : songForm.rawLyrics;
    if (!raw.trim()) {
      notify('Masukkan lirik terlebih dahulu.');
      return;
    }
    const preExtractedCues = extractManualCuesFromRawLyrics(raw);
    setAiSongBusy(true);
    try {
      const res = await api.runAiLyricsAssist({ mode, rawLyrics: raw });
      if (target === 'inline') {
        setEditorState((prev) => ({
          ...prev,
          rawLyrics: res.formattedLyrics || prev.rawLyrics,
          title: prev.title || res.suggestedTitle || 'Lagu Baru',
        }));
      } else {
        setSongForm((prev) => ({
          ...prev,
          title: prev.title || res.suggestedTitle || '',
          theme: prev.theme || res.suggestedTheme || '',
          category: res.suggestedCategory || prev.category,
          notes: prev.notes || res.suggestedNotes || '',
          rawLyrics: res.formattedLyrics || prev.rawLyrics,
          cues:
            preExtractedCues.startText || preExtractedCues.reffText || preExtractedCues.endingText
              ? { ...(prev.cues || {}), ...preExtractedCues }
              : prev.cues,
        }));
      }
      if (mode === 'translate') {
        // Automatically switch preview display mode to double_line for bilingual singing
        setPreviewState((p) => ({ ...p, typography: { ...p.typography, displayMode: 'double_line' } }));
        notify(
          res.offlineFallback
            ? 'Mode offline: terjemahan otomatis memerlukan Google AI aktif.'
            : 'Lirik Bilingual (ID + EN) siap! Mode Double Line diaktifkan.'
        );
      } else {
        notify(res.offlineFallback ? 'Lirik dirapikan dengan formatter lokal.' : 'Lirik dirapikan & chord dibersihkan oleh Google AI!');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memproses lirik AI');
    } finally {
      setAiSongBusy(false);
    }
  };

  const handleAiSongSearch = async () => {
    if (!songQuery.trim()) {
      notify('Ketik tema atau kata kunci di kotak pencarian lagu.');
      return;
    }
    setAiSongBusy(true);
    try {
      const res = await api.runAiLyricsAssist({ mode: 'semantic_search', query: songQuery });
      if (res.matches?.length) {
        setAiSongTip(res.matches.map((m) => `${m.title} — ${m.reason}`).join(' • '));
        const firstMatch = songs.find((s) => s.id === res.matches?.[0]?.songId);
        if (firstMatch) setSelectedSong(firstMatch);
      } else {
        setAiSongTip('Belum ada kecocokan tema di koleksi lagu lokal.');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menjalankan AI Pencari Lagu');
    } finally {
      setAiSongBusy(false);
    }
  };

  const handleSearchOnlineLyrics = async (customQuery?: string, customArtist?: string, fillModalOnly = false) => {
    const q = (customQuery ?? songQuery).trim();
    if (!q) {
      notify('Ketik judul lagu (mis. "S\'bab Kau Besar" atau "Goodness of God") terlebih dahulu.');
      return;
    }
    setOnlineLyricsBusy(true);
    setOnlineLyricsResult(null);
    try {
      const res = await api.searchSongLyricsOnline({ query: q, artist: customArtist });
      if (fillModalOnly) {
        setSongForm((prev) => ({
          ...prev,
          title: res.title || prev.title || q,
          artist: res.artist || prev.artist,
          category: res.category || prev.category,
          theme: res.theme || prev.theme,
          rawLyrics: res.rawLyrics,
        }));
        notify(`Lirik "${res.title}" ditemukan online tanpa pengulangan & dimasukkan ke editor!`);
      } else {
        setOnlineLyricsResult(res);
        notify(`Lirik "${res.title}" ditemukan online (${res.removedDuplicates > 0 ? `${res.removedDuplicates} pengulangan dibersihkan` : 'tanpa pengulangan'}).`);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mencari lirik lagu online');
    } finally {
      setOnlineLyricsBusy(false);
    }
  };

  const handleSaveOnlineLyrics = async (andPreview = false) => {
    if (!onlineLyricsResult) return;
    const cleanRaw = onlineLyricsResult.rawLyrics;
    const slides = generateSlidesFromLyrics(cleanRaw, previewState.typography.displayMode);
    const cues = mergeSongCuesOnSave(onlineLyricsResult.rawLyrics, slides, null);
    const created = await api.createSong({
      title: onlineLyricsResult.title,
      artist: onlineLyricsResult.artist,
      category: onlineLyricsResult.category || 'Pujian & Penyembahan',
      theme: onlineLyricsResult.theme,
      notes: 'Diambil via AI Pencari Lirik Online',
      rawLyrics: cleanRaw,
      slides,
      cues,
    });
    const refreshed = await api.getSongs(songQuery, '');
    setSongs(refreshed);
    const savedSong = refreshed.find((s) => s.id === created.id) ?? refreshed[0] ?? null;
    if (savedSong) {
      setSelectedSong(savedSong);
      if (andPreview) {
        sendPlaylistItemToPreview(songToPlaylistItem(savedSong), 0);
      }
    }
    setOnlineLyricsResult(null);
    notify(`Lagu "${onlineLyricsResult.title}" disimpan ke koleksi tanpa pengulangan.`);
  };

  // --- Fast Shorthand Bible Reference Parsing & Auto-Search ---
  const bibleSearchSeqRef = useRef(0);
  const parsedBibleQuickRef = useMemo(() => {
    const trimmed = bibleSearchQuery.trim();
    if (!trimmed) return null;
    const parsed = parseIndonesianBibleVoiceQuery(trimmed);
    if (parsed.intent === 'reference' && parsed.bookName && parsed.chapter) {
      return {
        parsed,
        verbose: formatIndonesianBibleRefVerbose(parsed),
      };
    }
    return null;
  }, [bibleSearchQuery]);

  useEffect(() => {
    const trimmed = bibleSearchQuery.trim();
    if (!trimmed) {
      setBibleSearchResults(null);
      setAiBibleSummary(null);
      setBibleSearchChapterFilter(null);
      return;
    }
    const isRef = Boolean(parsedBibleQuickRef);
    if (!isRef && trimmed.length < 2) return;

    const seq = ++bibleSearchSeqRef.current;
    const delayMs = isRef ? 180 : 280;
    const timer = window.setTimeout(async () => {
      setBibleLoading(true);
      setBibleSearchChapterFilter(null);
      try {
        const res = await api.searchBible(trimmed, selectedVersionId);
        if (seq !== bibleSearchSeqRef.current) return;
        setBibleSearchResults(res);
        if (isRef && parsedBibleQuickRef) {
          if (parsedBibleQuickRef.parsed.bookName) setSelectedBook(parsedBibleQuickRef.parsed.bookName);
          if (parsedBibleQuickRef.parsed.chapter) setSelectedChapter(parsedBibleQuickRef.parsed.chapter);
          if (parsedBibleQuickRef.parsed.verse) {
            setBibleVerseStart(String(parsedBibleQuickRef.parsed.verse));
            setBibleVerseEnd(
              parsedBibleQuickRef.parsed.verseEnd
                ? String(parsedBibleQuickRef.parsed.verseEnd)
                : String(parsedBibleQuickRef.parsed.verse)
            );
          } else {
            setBibleVerseStart('');
            setBibleVerseEnd('');
          }
          if (res.length > 0) {
            const verCode = res[0].versionCode || 'TB';
            setAiBibleSummary(`${parsedBibleQuickRef.verbose} (${verCode}) · ${res.length} ayat`);
          } else {
            setAiBibleSummary(`Tidak ditemukan ayat untuk ${parsedBibleQuickRef.verbose}.`);
          }
        } else if (res.length > 0) {
          const verCode = res[0].versionCode || 'TB';
          setAiBibleSummary(`Hasil teks cepat "${trimmed}" (${verCode}) · ${res.length} ayat ditemukan`);
        } else {
          setAiBibleSummary(`Tidak ada ayat yang cocok dengan "${trimmed}".`);
        }
      } catch {
        // Ignore transient typing lookup errors
      } finally {
        if (seq === bibleSearchSeqRef.current) setBibleLoading(false);
      }
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [bibleSearchQuery, parsedBibleQuickRef, selectedVersionId]);

  const recordBibleSearchHistory = useCallback(
    async (payload: {
      versionId: string;
      bookName: string;
      chapter: number;
      verse?: number;
      queryText?: string;
      historyType?: 'search' | 'reference' | 'read';
      resultCount?: number;
    }) => {
      try {
        await api.recordBibleHistory(payload);
        const refreshed = await api.getBibleHistory();
        setBibleHistory(refreshed);
      } catch {
        // Ignore transient history error
      }
    },
    []
  );

  const handleSearchBible = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const seq = ++bibleSearchSeqRef.current;
    setAiBibleSummary(null);
    setBibleSearchChapterFilter(null);
    const trimmed = bibleSearchQuery.trim();
    if (!trimmed) {
      setBibleSearchResults(null);
      return;
    }
    setBibleLoading(true);
    try {
      const res = await api.searchBible(trimmed, selectedVersionId);
      if (seq !== bibleSearchSeqRef.current) return;
      setBibleSearchResults(res);
      if (parsedBibleQuickRef?.parsed.bookName) setSelectedBook(parsedBibleQuickRef.parsed.bookName);
      if (parsedBibleQuickRef?.parsed.chapter) setSelectedChapter(parsedBibleQuickRef.parsed.chapter);
      void recordBibleSearchHistory({
        versionId: selectedVersionId,
        bookName: res[0]?.bookName || parsedBibleQuickRef?.parsed.bookName || selectedBook,
        chapter: res[0]?.chapter || parsedBibleQuickRef?.parsed.chapter || selectedChapter,
        verse: res[0]?.verse || parsedBibleQuickRef?.parsed.verse || 1,
        queryText: trimmed,
        historyType: parsedBibleQuickRef ? 'reference' : 'search',
        resultCount: res.length,
      });
      if (res.length > 0) {
        const first = res[0];
        const last = res[res.length - 1];
        const rangeText =
          parsedBibleQuickRef?.verbose ||
          (first.bookName === last.bookName && first.chapter !== last.chapter
            ? `${first.bookName} Pasal ${first.chapter}–${last.chapter}`
            : first.bookName === last.bookName && first.verse !== last.verse
            ? `${first.bookName} Pasal ${first.chapter} Ayat ${first.verse}-${last.verse}`
            : `${first.bookName} Pasal ${first.chapter} Ayat ${first.verse}`);
        setAiBibleSummary(`${rangeText} (${first.versionCode || 'TB'}) · ${res.length} ayat`);
        const { item } = versesToPlaylistItem(res);
        sendPlaylistItemToPreview(item, 0);
      } else {
        setAiBibleSummary(`Tidak ditemukan ayat untuk "${trimmed}".`);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mencari ayat Alkitab');
    } finally {
      if (seq === bibleSearchSeqRef.current) setBibleLoading(false);
    }
  };

  // --- Media Upload (persists images, videos & audio across restarts in IndexedDB / SQLite uploads) ---
  const handlePickMediaFolderClick = async () => {
    pendingAutoSelectFolderRef.current = true;
    const status = await selectMediaFolder();
    if (status === 'cancelled') {
      pendingAutoSelectFolderRef.current = false;
    } else if (status === 'unsupported' || status === 'error') {
      folderFallbackInputRef.current?.click();
    }
  };

  const handleMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;

    const isVideo =
      file.type.startsWith('video') || /\.(mp4|webm|mov|mkv|m4v|avi|ogv|mpeg|mpg)$/i.test(file.name);
    const isAudio =
      file.type.startsWith('audio') || /\.(mp3|wav|flac|aac|m4a|ogg|opus|wma)$/i.test(file.name);
    const mType: 'image' | 'video' | 'audio' = isVideo ? 'video' : isAudio ? 'audio' : 'image';
    const cat: MediaCategory =
      mType === 'video' ? 'Videos' : mType === 'audio' ? 'Audio' : 'Worship Backgrounds';
    const cleanTitle = file.name.replace(/\.[^.]+$/, '');

    // For Tauri desktop / local mode OR large media (>35MB), persist directly into IndexedDB (zero base64 RAM spike)
    // so media stays permanently saved across app restarts AND works reliably in saved Playlists.
    if (isTauriDesktop() || file.size > 35 * 1024 * 1024) {
      setUploadingMedia(true);
      try {
        const saved = await savePersistentMediaFromFile(file);
        const created = await api.uploadMedia({
          filename: file.name,
          title: cleanTitle,
          category: cat,
          mediaType: mType,
          mimeType: file.type || (isVideo ? 'video/mp4' : isAudio ? 'audio/mpeg' : 'image/png'),
          dataBase64: '',
          existingUrl: saved.ref,
          fileSize: file.size,
          folder: 'Impor Lokal',
        });
        notify(`Media "${file.name}" disimpan permanen & siap dipakai kapan saja.`);
        await loadMedia();
        if ((mType === 'video' || mType === 'audio') && (created?.url || saved.ref)) {
          await openMediaInPreview(
            { kind: mType, title: cleanTitle, url: created?.url || saved.ref },
            false
          );
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Gagal menyimpan media lokal');
      } finally {
        setUploadingMedia(false);
      }
      return;
    }

    setUploadingMedia(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const created = await api.uploadMedia({
          filename: file.name,
          title: cleanTitle,
          category: cat,
          mediaType: mType,
          mimeType: file.type || 'application/octet-stream',
          dataBase64: String(reader.result || ''),
          folder: 'Impor Lokal',
        });
        notify(`Media "${file.name}" disimpan permanen & siap dipakai.`);
        await loadMedia();
        if ((mType === 'video' || mType === 'audio') && created?.url) {
          await openMediaInPreview(
            { kind: mType, title: cleanTitle, url: created.url },
            false
          );
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Gagal mengunggah media');
      } finally {
        setUploadingMedia(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const hasMountedScrollRef = useRef(false);

  // Auto-scroll active Preview card strictly inside its own scrollable container (never scrolling header out of view)
  useEffect(() => {
    if (!hasMountedScrollRef.current) {
      hasMountedScrollRef.current = true;
      return;
    }
    const card = previewSlideRefs.current[previewState.slideIndex];
    const container = card?.parentElement;
    if (!card || !container) return;
    const containerRect = container.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const cardTop = cardRect.top - containerRect.top + container.scrollTop;
    const cardBottom = cardTop + cardRect.height;
    const viewTop = container.scrollTop;
    const viewBottom = viewTop + container.clientHeight;
    if (cardTop < viewTop) {
      container.scrollTop = Math.max(0, cardTop - 8);
    } else if (cardBottom > viewBottom) {
      container.scrollTop = cardBottom - container.clientHeight + 8;
    }
  }, [previewState.slideIndex, previewState.item?.id]);

  // Temporary Preview & Live typography updater ONLY for the Gaya Teks bar (never alters default theme/settings/playlist)
  const updateTypography = (patch: Partial<TypographyConfig>) => {
    updateTemporaryTypography(patch, { syncLive: syncFontToLive });
  };

  // Strictly isolated Schedule quick settings updater — never mutates Song settings.typography
  const updateSchedulePreviewTypography = (patch: Partial<TypographyConfig>) => {
    const currentItem = previewState.item;
    if (!currentItem || !isIndependentScheduleType(currentItem.type)) return;
    const baseSched: TypographyConfig = {
      ...loadDefaultScheduleTypography(),
      ...(currentItem.customTypography || {}),
      ...patch,
      textGlow: false,
      textGlowIntensity: 0,
    };
    const nextItem: PlaylistItem = {
      ...currentItem,
      customTypography: baseSched,
    };
    setPreviewState((prev) => ({
      ...prev,
      item: nextItem,
      typography: baseSched,
    }));
    if (playlist.some((pl) => pl.id === nextItem.id)) {
      void setPlaylistAndSync(playlist.map((pl) => (pl.id === nextItem.id ? nextItem : pl)));
    }
    if (
      syncFontToLive &&
      !liveState.isLiveLocked &&
      !safeLiveGuardActive &&
      liveState.item?.id === nextItem.id
    ) {
      void updateLive({
        item: nextItem,
        typography: baseSched,
      });
    }
  };

  const adjustFontSize = (delta: number) => {
    const currentPx = previewState.typography.manualFontSize || previewState.typography.maxFontSize || 84;
    const nextPx = Math.min(300, Math.max(24, currentPx + delta));
    const nextMode = previewState.typography.textScalingMode === 'fixed' ? 'fixed' : 'consistent';
    updateTypography({
      textScalingMode: nextMode,
      autoFitMode: nextMode === 'fixed' ? 'manual' : 'fit_stanza',
      autoFitFullScreen: false,
      autoFitScope: nextMode === 'consistent' ? 'song' : 'slide',
      manualFontSize: nextPx,
      maxFontSize: nextPx,
      lockFontSize: true,
    });
  };

  // --- Temporary Display Mode reflow for current Preview (& Live if Sync Live) ONLY ---
  const handleChangeDisplayMode = (mode: LyricsDisplayMode) => {
    updateTemporaryTypography({ displayMode: mode }, { syncLive: syncFontToLive });
  };

  // --- Free Google AI: 1-Click Auto-Style & Matching Backdrop (Temporary Preview/Live only, does not alter default theme) ---
  const handleAiAutoStyle = async () => {
    const currentItem = previewState.item;
    if (!currentItem) {
      notify('Pilih lagu atau ayat di Preview terlebih dahulu.');
      return;
    }
    setAiStyleBusy(true);
    try {
      const sampleText = currentItem.slides.slice(0, 3).map((s) => s.text).join('\n');
      const res = await api.autoStyleSlide({
        title: currentItem.title,
        text: sampleText,
        itemType: currentItem.type,
      });
      const lockedSize = Math.min(
        200,
        Math.max(36, Math.round(res.typography.manualFontSize ?? res.typography.maxFontSize ?? 84))
      );
      const nextTyp: TypographyConfig = {
        ...previewState.typography,
        ...res.typography,
        maxFontSize: lockedSize,
        manualFontSize: lockedSize,
        lockFontSize: true,
      };
      updateTemporaryTypography(nextTyp, { syncLive: false });
      setPreviewState((prev) =>
        prev.item
          ? {
              ...prev,
              typography: nextTyp,
              item: {
                ...prev.item,
                themeId: undefined,
                motionPreset: undefined,
                backgroundColor: undefined,
                backgroundUrl: res.backgroundUrl,
                backgroundType: 'image',
                customTypography: nextTyp,
                slides: prev.item.slides.map((s) => ({
                  ...s,
                  backgroundUrl: undefined,
                  backgroundType: undefined,
                  motionPreset: undefined,
                  backgroundColor: undefined,
                })),
              },
            }
          : prev
      );
      if (syncFontToLive && !liveState.isLiveLocked && liveState.item?.id === currentItem.id) {
        if (safeLiveGuardActive) {
          markSafeLivePendingChange('AI Desain Slide');
        } else {
          void updateLive({
            typography: nextTyp,
            item: {
              ...liveState.item,
              themeId: undefined,
              motionPreset: undefined,
              backgroundColor: undefined,
              backgroundUrl: res.backgroundUrl,
              backgroundType: 'image',
              customTypography: nextTyp,
              slides: liveState.item.slides.map((s) => ({
                ...s,
                backgroundUrl: undefined,
                backgroundType: undefined,
                motionPreset: undefined,
                backgroundColor: undefined,
              })),
            },
          });
        }
      }
      await loadMedia();
      notify(`AI Desain Slide: ${res.designNote}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menjalankan AI Desain Slide');
    } finally {
      setAiStyleBusy(false);
    }
  };

  const startInlineSongEdit = (song: Song) => {
    setSelectedSong(song);
    setInlineSongDraft({
      id: song.id,
      title: song.title,
      artist: song.artist || '',
      category: song.category || 'Pujian & Penyembahan',
      theme: song.theme || '',
      rawLyrics: song.rawLyrics || '',
      cues: song.cues ?? null,
    });
    setEditingSongInline(true);
  };

  const handleSaveInlineSong = async () => {
    if (!inlineSongDraft.id || !inlineSongDraft.title.trim()) return;
    setSavingInlineSong(true);
    try {
      const rawInput = inlineSongDraft.rawLyrics;
      const cleanRaw = rawInput;
      const updatedSlides = generateSlidesFromLyrics(
        cleanRaw,
        previewState.typography.displayMode,
        previewState.typography.longTextPolicy
      );
      const mergedCues = mergeSongCuesOnSave(
        rawInput,
        updatedSlides,
        inlineSongDraft.cues ?? selectedSong?.cues ?? null
      );
      await api.updateSong(inlineSongDraft.id, {
        title: inlineSongDraft.title.trim(),
        artist: inlineSongDraft.artist.trim(),
        category: inlineSongDraft.category,
        theme: inlineSongDraft.theme.trim(),
        rawLyrics: cleanRaw,
        slides: updatedSlides,
        cues: mergedCues,
      });
      await loadSongs();
      const updatedSong: Song = {
        ...(selectedSong || ({} as Song)),
        id: inlineSongDraft.id,
        title: inlineSongDraft.title.trim(),
        artist: inlineSongDraft.artist.trim(),
        category: inlineSongDraft.category,
        theme: inlineSongDraft.theme.trim(),
        rawLyrics: cleanRaw,
        slides: updatedSlides,
        cues: mergedCues,
      };
      setSelectedSong(updatedSong);
      // Sync to Preview & Schedule immediately if this song is currently loaded
      if (previewState.item?.sourceId === updatedSong.id) {
        sendPlaylistItemToPreview(songToPlaylistItem(updatedSong), 0);
      }
      if (playlist.some((it) => it.sourceId === updatedSong.id)) {
        const nextList = playlist.map((it) =>
          it.sourceId === updatedSong.id
            ? {
                ...it,
                title: updatedSong.title,
                subtitle: updatedSong.artist,
                rawLyrics: updatedSong.rawLyrics,
                slides: updatedSlides,
                cues: updatedSong.cues ?? null,
              }
            : it
        );
        void setPlaylistAndSync(nextList);
      }
      setEditingSongInline(false);
      notify(`Lirik "${updatedSong.title}" berhasil disimpan (penanda A/R/E terintegrasi).`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan perubahan lirik.');
    } finally {
      setSavingInlineSong(false);
    }
  };

  // --- Song Cues (Awal / Reff / Ending) + Preview Quick-Jump + General Lyrics Tools ---
  const selectedSongResolvedCues = useMemo(() => {
    if (!selectedSong || selectedSongSlides.length === 0) return null;
    return resolveSongCueSlides(selectedSongSlides, selectedSong.cues, selectedSong.rawLyrics);
  }, [selectedSong, selectedSongSlides]);

  const resolvedPreviewCues = useMemo(() => {
    const it = previewState.item;
    if (!it || it.type !== 'song' || !it.slides || it.slides.length === 0) return null;
    return resolveSongCueSlides(it.slides, it.cues, it.rawLyrics);
  }, [previewState.item]);

  const syncSongCuesAcrossWorkspace = useCallback(
    (songId: string, nextCues: SongCueMarkers | null) => {
      setSongs((prev) => prev.map((s) => (s.id === songId ? { ...s, cues: nextCues } : s)));
      setSelectedSong((prev) => (prev?.id === songId ? { ...prev, cues: nextCues } : prev));
      setPreviewState((prev) => {
        if (!prev.item || prev.item.sourceId !== songId) return prev;
        return { ...prev, item: { ...prev.item, cues: nextCues } };
      });
      if (playlist.some((it) => it.sourceId === songId)) {
        void setPlaylistAndSync(
          playlist.map((it) => (it.sourceId === songId ? { ...it, cues: nextCues } : it))
        );
      }
      if (!liveState.isLiveLocked && !safeLiveGuardActive && liveState.item?.sourceId === songId) {
        void updateLive({
          item: { ...liveState.item, cues: nextCues },
        });
      }
    },
    [
      liveState.isLiveLocked,
      liveState.item,
      playlist,
      safeLiveGuardActive,
      setPlaylistAndSync,
      setPreviewState,
      updateLive,
    ]
  );

  const handleToggleSongSlideCue = async (
    song: Song,
    role: 'start' | 'reff' | 'ending',
    slide: SlideContent,
    slideIdx: number
  ) => {
    const anchor = slide.lines?.[0] || slide.text;
    const anchorNorm = normalizeCueAnchor(anchor);
    const current: SongCueMarkers = { ...(song.cues || {}) };

    if (role === 'start') {
      if (normalizeCueAnchor(current.startText) === anchorNorm) {
        delete current.startText;
        delete current.startSlideHint;
      } else {
        current.startText = anchor;
        current.startSlideHint = slideIdx;
      }
    } else if (role === 'reff') {
      if (normalizeCueAnchor(current.reffText) === anchorNorm) {
        delete current.reffText;
        delete current.reffSlideHint;
      } else {
        current.reffText = anchor;
        current.reffSlideHint = slideIdx;
      }
    } else {
      if (normalizeCueAnchor(current.endingText) === anchorNorm) {
        delete current.endingText;
        delete current.endingSlideHint;
      } else {
        current.endingText = anchor;
        current.endingSlideHint = slideIdx;
      }
    }

    const cleaned: SongCueMarkers | null =
      current.startText || current.reffText || current.endingText ? current : null;

    syncSongCuesAcrossWorkspace(song.id, cleaned);
    setSavingCueId(song.id);
    try {
      await api.updateSong(song.id, { cues: cleaned });
      const label = role === 'start' ? 'Awal' : role === 'reff' ? 'Reff' : 'Ending';
      notify(
        cleaned
          ? `Penanda ${label} pada slide #${slideIdx + 1} diperbarui.`
          : `Penanda cue pada "${song.title}" dihapus.`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan penanda lagu.');
    } finally {
      setSavingCueId(null);
    }
  };

  const handleAutoDetectSongCues = async (
    songId: string | undefined,
    rawLyrics: string,
    slides: SlideContent[]
  ) => {
    if (!rawLyrics.trim() && slides.length === 0) return;
    setAiCueBusy(true);
    try {
      const effectiveRaw = rawLyrics.trim() || slides.map((s) => s.text).join('\n');
      const res = await api.runAiLyricsAssist({
        mode: 'detect_cues',
        rawLyrics: effectiveRaw,
        slides,
      });
      const detected = res.cues || analyzeSongCuesHeuristic(effectiveRaw, slides);
      if (songId) {
        syncSongCuesAcrossWorkspace(songId, detected);
        await api.updateSong(songId, { cues: detected });
      } else {
        setPreviewState((prev) =>
          prev.item ? { ...prev, item: { ...prev.item, cues: detected } } : prev
        );
      }
      notify(
        detected.aiReason
          ? `Awal, Reff & Ending ditandai: ${detected.aiReason}`
          : 'Penanda Awal, Reff & Ending otomatis diterapkan!'
      );
    } catch {
      const fallback = analyzeSongCuesHeuristic(rawLyrics, slides);
      if (songId) {
        syncSongCuesAcrossWorkspace(songId, fallback);
        await api.updateSong(songId, { cues: fallback }).catch(() => {});
      }
      notify('Penanda Awal, Reff & Ending otomatis diterapkan.');
    } finally {
      setAiCueBusy(false);
    }
  };

  const handleResetSongCues = async (song: Song) => {
    syncSongCuesAcrossWorkspace(song.id, null);
    setSavingCueId(song.id);
    try {
      await api.updateSong(song.id, { cues: null });
      notify(`Penanda manual "${song.title}" direset ke deteksi otomatis.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mereset penanda lagu.');
    } finally {
      setSavingCueId(null);
    }
  };

  const handleJumpPreviewCue = (role: 'start' | 'reff' | 'ending') => {
    if (!previewState.item || !resolvedPreviewCues) return;
    const targetIdx =
      role === 'start'
        ? resolvedPreviewCues.startIndex
        : role === 'reff'
        ? resolvedPreviewCues.reffIndex
        : resolvedPreviewCues.endingIndex;

    setPreviewState((p) => ({ ...p, slideIndex: targetIdx }));
    setPreviewAnimNonce((n) => n + 1);
    if (!liveState.isLiveLocked) {
      void sendItemDirectlyToLive(previewState.item, targetIdx);
      setLiveAnimNonce((n) => n + 1);
    } else {
      const label = role === 'start' ? 'Awal' : role === 'reff' ? 'Reff' : 'Ending';
      notify(`Preview pindah ke ${label} (Slide #${targetIdx + 1}, Live terkunci).`);
    }
  };

  const handleApplyLyricsToolsToPreview = (
    nextTitle: string,
    nextRawLyrics: string,
    targetSongId?: string | null
  ) => {
    const nextSlides = generateSlidesFromLyrics(
      nextRawLyrics,
      previewState.typography.displayMode,
      previewState.typography.longTextPolicy
    );
    const mergedCues = mergeSongCuesOnSave(
      nextRawLyrics,
      nextSlides,
      previewState.item?.cues ?? null
    );
    const updatedItem: PlaylistItem =
      previewState.item && (!targetSongId || previewState.item.sourceId === targetSongId)
        ? {
            ...previewState.item,
            title: nextTitle || previewState.item.title,
            rawLyrics: nextRawLyrics,
            slides: nextSlides,
            cues: mergedCues,
          }
        : {
            id: `tools-preview-${Date.now()}`,
            type: 'song',
            sourceId: targetSongId ?? undefined,
            title: nextTitle || 'Lirik Ibadah',
            rawLyrics: nextRawLyrics,
            backgroundType: defaultTheme?.backgroundType || 'motion',
            backgroundUrl:
              defaultTheme?.backgroundType === 'image' || defaultTheme?.backgroundType === 'video'
                ? defaultTheme.backgroundUrl
                : undefined,
            motionPreset:
              defaultTheme?.backgroundType === 'motion'
                ? defaultTheme.motionPreset || 'fire_rays'
                : undefined,
            customMotionPalette:
              defaultTheme?.backgroundType === 'motion'
                ? defaultTheme.customMotionPalette
                : undefined,
            backgroundColor:
              defaultTheme?.backgroundType === 'color'
                ? defaultTheme.backgroundColor || '#090D1F'
                : undefined,
            slides: nextSlides,
            cues: mergedCues,
          };

    setPreviewState((prev) => ({
      ...prev,
      item: updatedItem,
      slideIndex: 0,
    }));
    setPreviewAnimNonce((n) => n + 1);

    if (playlist.some((pl) => pl.id === updatedItem.id)) {
      void setPlaylistAndSync(playlist.map((pl) => (pl.id === updatedItem.id ? updatedItem : pl)));
    }
    if (!liveState.isLiveLocked && liveState.item?.id === updatedItem.id) {
      if (safeLiveGuardActive) {
        markSafeLivePendingChange(`Perapian Lirik "${updatedItem.title}"`);
      } else {
        void updateLive({ item: updatedItem, slideIndex: 0 });
        setLiveAnimNonce((n) => n + 1);
      }
    }
    notify(`Teks "${updatedItem.title}" diterapkan ke Preview (${nextSlides.length} slide).`);
  };

  const handleSaveLyricsToolsToSong = async (
    song: Song,
    nextTitle: string,
    nextRawLyrics: string
  ) => {
    const updatedSlides = generateSlidesFromLyrics(
      nextRawLyrics,
      previewState.typography.displayMode,
      previewState.typography.longTextPolicy
    );
    const mergedCues = mergeSongCuesOnSave(nextRawLyrics, updatedSlides, song.cues ?? null);
    await api.updateSong(song.id, {
      title: nextTitle,
      rawLyrics: nextRawLyrics,
      slides: updatedSlides,
      cues: mergedCues,
    });
    await loadSongs();
    const updatedSong: Song = {
      ...song,
      title: nextTitle,
      rawLyrics: nextRawLyrics,
      slides: updatedSlides,
      cues: mergedCues,
    };
    setSelectedSong(updatedSong);
    if (previewState.item?.sourceId === song.id) {
      sendPlaylistItemToPreview(songToPlaylistItem(updatedSong), 0);
    }
    if (playlist.some((it) => it.sourceId === song.id)) {
      void setPlaylistAndSync(
        playlist.map((it) =>
          it.sourceId === song.id
            ? {
                ...it,
                title: nextTitle,
                rawLyrics: nextRawLyrics,
                slides: updatedSlides,
                cues: mergedCues,
              }
            : it
        )
      );
    }
    notify(`Lagu "${nextTitle}" diperbarui dari Alat Lirik.`);
  };

  const handleCreateSongFromLyricsTools = async (nextTitle: string, nextRawLyrics: string) => {
    const slides = generateSlidesFromLyrics(
      nextRawLyrics,
      previewState.typography.displayMode,
      previewState.typography.longTextPolicy
    );
    const cues = mergeSongCuesOnSave(nextRawLyrics, slides, null);
    const created = await api.createSong({
      title: nextTitle,
      category: 'Pujian & Penyembahan',
      rawLyrics: nextRawLyrics,
      slides,
      cues,
    });
    await loadSongs(true);
    const refreshed = await api.getSongs('', '');
    const createdSong = refreshed.find((s) => s.id === created.id) ?? null;
    if (createdSong) {
      setSelectedSong(createdSong);
      sendPlaylistItemToPreview(songToPlaylistItem(createdSong), 0);
    }
    notify(`Lagu baru "${nextTitle}" disimpan & dimuat ke Preview.`);
  };

  const previewSlide = previewState.item?.slides?.[previewState.slideIndex] ?? null;
  const nextPreviewSlideObj = previewState.item?.slides?.[previewState.slideIndex + 1] ?? null;
  const liveSlide = liveState.item?.slides?.[liveState.slideIndex] ?? null;
  const nextLiveSlideObj = liveState.item?.slides?.[liveState.slideIndex + 1] ?? null;
  const activePreviewMedia: PreviewMediaDescriptor | null = useMemo(() => {
    const it = previewState.item;
    if (!it || it.type !== 'media') return null;
    const url = it.backgroundUrl || it.slides?.[0]?.backgroundUrl || '';
    const ytId = extractYouTubeVideoId(url || it.sourceId || '');
    if (ytId) {
      return {
        kind: 'youtube',
        title: it.title,
        url: url || buildYouTubeWatchUrl(ytId),
        youtubeVideoId: ytId,
        playlistItemId: it.id,
        companionSongId: it.companionSongId ?? null,
        companionSongTitle: it.companionSongTitle,
        companionRawLyrics: it.companionRawLyrics,
        companionSlides: it.companionSlides,
        companionThemeId: it.companionThemeId,
        initialLoop: it.mediaLoop,
        initialVolume: it.mediaVolume,
        initialRate: it.mediaRate,
      };
    }
    if (!url) return null;
    const isAudio =
      it.operatorNotes === 'audio' ||
      /\.(mp3|wav|flac|aac|m4a|ogg|opus|wma)$/i.test(url);
    const isVideo =
      !isAudio &&
      (it.backgroundType === 'video' ||
        it.slides?.[0]?.backgroundType === 'video' ||
        it.operatorNotes === 'video' ||
        /\.(mp4|webm|mov|mkv|avi|m4v)$/i.test(url));
    if (!isAudio && !isVideo) {
      return null;
    }
    return {
      kind: isAudio ? 'audio' : 'video',
      title: it.title,
      url,
      playlistItemId: it.id,
      companionSongId: it.companionSongId ?? null,
      companionSongTitle: it.companionSongTitle,
      companionRawLyrics: it.companionRawLyrics,
      companionSlides: it.companionSlides,
      companionThemeId: it.companionThemeId,
      initialLoop: it.mediaLoop,
      initialVolume: it.mediaVolume,
      initialRate: it.mediaRate,
    };
  }, [previewState.item]);
  const activeLiveMediaKey = useMemo(() => {
    if (liveState.activeMediaType === 'youtube') {
      const ytId = liveState.youtubeVideoId || (liveState.activeMediaUrl ? extractYouTubeVideoId(liveState.activeMediaUrl) : null);
      return ytId ? buildMediaSyncKey('youtube', ytId) : '';
    }
    if ((liveState.activeMediaType === 'video' || liveState.activeMediaType === 'audio') && liveState.activeMediaUrl) {
      return buildMediaSyncKey(liveState.activeMediaType, liveState.activeMediaUrl);
    }
    return '';
  }, [liveState.activeMediaType, liveState.activeMediaUrl, liveState.youtubeVideoId]);

  const selectedSongIdSet = useMemo(() => new Set(selectedSongIds), [selectedSongIds]);

  useEffect(() => {
    setSongVisibleCount(80);
  }, [songQuery]);

  useEffect(() => {
    setThemeVisibleCount(20);
  }, [themeFilter, themeSearchQuery]);

  const currentBookMeta = BIBLE_BOOKS.find((b) => b.nameId === selectedBook) ?? BIBLE_BOOKS[42];
  const allSearchOrChapterVerses = bibleSearchResults ?? verses;
  const searchResultChapters = bibleSearchResults
    ? Array.from(new Set(bibleSearchResults.map((v) => v.chapter))).sort((a, b) => a - b)
    : [];
  const verseStartNum = Number(bibleVerseStart.replace(/\D/g, '')) || 0;
  const verseEndNum = Number(bibleVerseEnd.replace(/\D/g, '')) || 0;
  const hasVerseRangeFilter = !bibleSearchResults && (verseStartNum > 0 || verseEndNum > 0);
  const baseChapterOrFilteredVerses =
    bibleSearchResults && bibleSearchChapterFilter !== null
      ? bibleSearchResults.filter((v) => v.chapter === bibleSearchChapterFilter)
      : allSearchOrChapterVerses;
  const visibleVerses = useMemo(() => {
    if (!hasVerseRangeFilter) return baseChapterOrFilteredVerses;
    if (verseStartNum > 0 && verseEndNum > 0) {
      const minV = Math.min(verseStartNum, verseEndNum);
      const maxV = Math.max(verseStartNum, verseEndNum);
      return baseChapterOrFilteredVerses.filter((v) => v.verse >= minV && v.verse <= maxV);
    }
    if (verseStartNum > 0) {
      return baseChapterOrFilteredVerses.filter((v) => v.verse === verseStartNum);
    }
    return baseChapterOrFilteredVerses.filter((v) => v.verse <= verseEndNum);
  }, [baseChapterOrFilteredVerses, hasVerseRangeFilter, verseStartNum, verseEndNum]);
  const primaryStageLanUrl = `http://${stageLanInfo.lanIps[0] || '127.0.0.1'}:${stageLanInfo.port}/?view=stage`;
  const localStageBrowserUrl = `http://127.0.0.1:${stageLanInfo.port}/?view=stage`;
  const effectiveFontPx = previewState.typography.manualFontSize || previewState.typography.maxFontSize;
  const desktopMode = isTauriDesktop();

  const previewSlideCount = previewState.item?.slides.length ?? 0;
  const activePlaylistIdx = Math.max(
    0,
    playlist.findIndex((p) => p.id === previewState.item?.id || p.id === liveState.item?.id)
  );
  const playlistCategoryCounts = useMemo(() => getPlaylistCategoryCounts(playlist), [playlist]);

  const filteredPlaylistEntries = useMemo(() => {
    const q = playlistQuery.trim().toLowerCase();
    return playlist
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => {
        if (playlistCategoryFilter !== 'all' && item.type !== playlistCategoryFilter) {
          return false;
        }
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          (item.subtitle || '').toLowerCase().includes(q) ||
          (item.rawLyrics || '').toLowerCase().includes(q) ||
          (item.companionSongTitle || '').toLowerCase().includes(q)
        );
      });
  }, [playlist, playlistCategoryFilter, playlistQuery]);

  const activeMonitorLabel = useMemo(() => {
    if (projectorMonitorId === 'custom') {
      return `Custom (${outputPosDraft.width}x${outputPosDraft.height})`;
    }
    const found = availableMonitors.find((m) => m.id === projectorMonitorId);
    if (found) return `${found.name} (${found.width}x${found.height})`;
    return displayEnv?.isExtended ? 'Monitor 2 (HDMI Extend)' : 'Output HDMI / Display';
  }, [availableMonitors, displayEnv?.isExtended, outputPosDraft.height, outputPosDraft.width, projectorMonitorId]);

  const scrollToResourceDock = (tab: ResourceTab) => {
    setScheduleDrawerOpen(false);
    setActiveTab(tab);
    const el = document.getElementById('gw-resource-dock');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const pauseMonitorAnimations =
    themeEditorOpen ||
    aiThemeStudioOpen ||
    logoModalOpen ||
    lyricsToolsOpen ||
    docImportOpen ||
    quickItemModalOpen ||
    mediaEditorOpen ||
    songModalOpen ||
    bibleImportOpen ||
    playlistThemeStudioOpen ||
    projectorSetupOpen;

  const renderMainColumn = (colId: ConsoleColumnId) => {
    const isDropTarget = dragOverCol === colId && draggingCol !== colId;

    if (colId === 'playlist') {
      return (
        <div
          key="playlist"
          onDragOver={(e) => {
            if (draggingCol && draggingCol !== 'playlist') {
              e.preventDefault();
              setDragOverCol('playlist');
            }
          }}
          onDragLeave={() => {
            if (dragOverCol === 'playlist') setDragOverCol(null);
          }}
          onDrop={(e) => {
            if (draggingCol) {
              e.preventDefault();
              handleDropColumn('playlist');
            }
          }}
          className={`md:col-span-4 gw-glass-panel rounded-2xl flex flex-col min-h-[380px] md:min-h-[540px] md:h-[clamp(520px,64vh,640px)] overflow-hidden transition-all ${
            isDropTarget ? 'ring-2 ring-violet-400' : ''
          }`}
        >
          {/* Playlist Header */}
          <div className="px-3 pt-2.5 pb-2 border-b border-violet-400/15 space-y-2 shrink-0">
            <div className="flex items-center justify-between gap-1.5 flex-nowrap min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    setDraggingCol('playlist');
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragEnd={() => {
                    setDraggingCol(null);
                    setDragOverCol(null);
                  }}
                  title="Seret untuk memindahkan posisi panel Playlist"
                  className="p-1 -ml-1 rounded-lg text-violet-300/60 hover:text-white hover:bg-violet-500/20 cursor-grab active:cursor-grabbing shrink-0"
                >
                  <GripVertical className="h-3.5 w-3.5" />
                </button>
                <div className="h-6.5 w-6.5 rounded-lg bg-gradient-to-br from-violet-500/35 to-indigo-600/35 border border-violet-400/35 flex items-center justify-center shrink-0">
                  <LayoutGrid className="h-3.5 w-3.5 text-violet-200" />
                </div>
                <span className="font-display font-bold text-[13px] text-white whitespace-nowrap">
                  Playlist
                </span>
                <span className="px-1.5 py-0.5 rounded-full bg-[#1C153A] border border-violet-400/25 text-[10.5px] font-mono font-semibold text-violet-200 tabular-nums shrink-0">
                  {playlist.length > 0 ? `${activePlaylistIdx + 1}/${playlist.length}` : '0/0'}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {playlist.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleOpenPlaylistThemeStudio()}
                    className="h-7 px-1.5 rounded-lg border border-amber-400/45 bg-amber-500/15 text-amber-100 hover:bg-amber-500/30 hover:text-white inline-flex items-center gap-1 text-[10.5px] font-semibold transition-colors whitespace-nowrap shrink-0"
                    title="Atur tema berbeda untuk setiap lagu di Playlist tanpa drag jauh dan tanpa mengubah Tema Default"
                  >
                    <Palette className="h-3 w-3 shrink-0 text-amber-300" />
                    <span>Tema</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setScheduleDrawerOpen((v) => {
                      const next = !v;
                      if (next) {
                        void api.getServices().then((srvs) => setServices(srvs)).catch(() => {});
                      }
                      return next;
                    });
                  }}
                  className={`h-7 w-7 rounded-lg border inline-flex items-center justify-center transition-colors shrink-0 ${
                    scheduleDrawerOpen
                      ? 'bg-violet-600/40 border-violet-400/60 text-white'
                      : 'border-violet-400/20 bg-[#171132]/80 text-violet-200/80 hover:text-white hover:border-violet-400/45'
                  }`}
                  title="Muat Template / Jadwal Ibadah / Buat Manual / AI Liturgi"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void openSaveScheduleToServiceModal()}
                  className="h-7 w-7 rounded-lg border border-violet-400/20 bg-[#171132]/80 text-violet-200/80 hover:text-white hover:border-violet-400/45 inline-flex items-center justify-center transition-colors shrink-0"
                  title="Simpan Playlist ke Jadwal Ibadah"
                >
                  <Save className="h-3.5 w-3.5" />
                </button>
                {playlist.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      void setPlaylistAndSync([]);
                      notify('Playlist dibersihkan.');
                    }}
                    className="h-7 w-7 rounded-lg border border-violet-400/20 bg-[#171132]/80 text-violet-300/70 hover:text-rose-300 hover:border-rose-400/50 inline-flex items-center justify-center transition-colors shrink-0"
                    title="Kosongkan Playlist"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Collapsible Schedule / Service Loader & Quick Creator */}
            {scheduleDrawerOpen && (
              <div className="rounded-xl border border-violet-400/25 bg-[#120D2A]/90 p-2.5 space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  <select
                    value={selectedServiceId}
                    onChange={(e) => setSelectedServiceId(e.target.value)}
                    aria-label="Pilih Jadwal Ibadah Tersimpan"
                    className="flex-1 min-w-[140px] h-7 rounded-lg border border-violet-400/25 bg-[#0D0920] text-violet-100 px-2 text-xs"
                  >
                    {services.length === 0 ? (
                      <option value="">(Tidak ada jadwal tersimpan)</option>
                    ) : (
                      services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.isTemplate ? `[Template] ${s.title}` : s.title} ({s.items.length} item)
                        </option>
                      ))
                    )}
                  </select>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!selectedServiceId}
                    className="h-7 px-2.5 text-[11px] whitespace-nowrap shrink-0"
                    title="Muat jadwal terpilih (mengganti isi Playlist saat ini)"
                    onClick={() => void loadServiceIntoSchedule(selectedServiceId, 'replace')}
                  >
                    Muat
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!selectedServiceId}
                    className="h-7 px-2 text-[11px] whitespace-nowrap shrink-0"
                    title="Gabungkan semua item dari jadwal terpilih ke bagian bawah Playlist saat ini"
                    onClick={() => void loadServiceIntoSchedule(selectedServiceId, 'append')}
                  >
                    + Gabung
                  </Button>
                  {selectedServiceId && (
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      className="h-7 px-2 text-[11px] shrink-0"
                      title="Hapus jadwal ibadah terpilih"
                      onClick={() => {
                        const target = services.find((s) => s.id === selectedServiceId);
                        if (target) setDeleteConfirmService(target);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => void openSaveScheduleToServiceModal()}
                    className="col-span-2 inline-flex items-center justify-center gap-1.5 h-7 px-2 rounded-lg text-[11px] font-semibold bg-emerald-500/15 text-emerald-100 border border-emerald-400/35 hover:bg-emerald-500/25 whitespace-nowrap transition-colors"
                  >
                    <Save className="h-3 w-3 shrink-0 text-emerald-300" /> Simpan Playlist Saat Ini ke Jadwal Ibadah
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingScheduleItem(null);
                      setQuickItemModalOpen(true);
                    }}
                    className="inline-flex items-center justify-center gap-1 h-7 px-2 rounded-lg text-[11px] font-medium border border-violet-400/25 bg-[#181236] text-violet-100 hover:bg-violet-600/30 whitespace-nowrap transition-colors"
                  >
                    <Plus className="h-3 w-3 shrink-0" /> Buat Manual
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiLiturgyOpen(true)}
                    className="inline-flex items-center justify-center gap-1 h-7 px-2 rounded-lg text-[11px] font-medium bg-gradient-to-r from-violet-600/35 to-indigo-600/35 text-violet-100 border border-violet-400/35 hover:from-violet-600/50 hover:to-indigo-600/50 whitespace-nowrap transition-colors"
                  >
                    <Sparkles className="h-3 w-3 shrink-0 text-violet-300" /> AI Liturgi
                  </button>
                  <button
                    type="button"
                    onClick={() => setDocImportOpen(true)}
                    className="col-span-2 inline-flex items-center justify-center gap-1.5 h-7 px-2 rounded-lg text-[11px] font-semibold bg-gradient-to-r from-fuchsia-600/30 to-violet-600/35 text-white border border-violet-400/40 hover:from-fuchsia-600/45 hover:to-violet-600/50 whitespace-nowrap transition-colors"
                  >
                    <FileUp className="h-3 w-3 shrink-0 text-fuchsia-300" /> Import PDF / PPTX / DOCX / Gambar → Slide
                  </button>
                </div>
              </div>
            )}

            {/* Playlist Search Input + Import Dok Action */}
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Search className="h-3.5 w-3.5 text-violet-300/65 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  value={playlistQuery}
                  onChange={(e) => setPlaylistQuery(e.target.value)}
                  placeholder="Cari lagu atau slide..."
                  className="pl-8 pr-7 h-9 rounded-full text-xs bg-[#120D2A]/85 border-violet-400/20 text-violet-50 placeholder:text-violet-300/45"
                />
                {playlistQuery && (
                  <button
                    type="button"
                    onClick={() => setPlaylistQuery('')}
                    aria-label="Hapus pencarian playlist"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-violet-300/60 hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDocImportOpen(true)}
                className="h-9 px-2.5 rounded-full border border-violet-400/35 bg-gradient-to-r from-violet-600/35 to-fuchsia-600/30 text-violet-100 hover:text-white hover:border-violet-300/65 hover:from-violet-600/50 hover:to-fuchsia-600/45 inline-flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer"
                title="Import PDF, PowerPoint (PPTX), Word (DOCX/DOC), TXT/MD atau Gambar langsung menjadi Slide Proyektor"
              >
                <FileUp className="h-3.5 w-3.5 shrink-0" />
                <span className="sm:hidden xl:inline">Import Dok</span>
                <span className="hidden sm:inline xl:hidden">Import</span>
              </button>
            </div>

            {playlist.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                {PLAYLIST_CATEGORY_OPTIONS.filter(
                  (opt) => opt.id === 'all' || playlistCategoryCounts[opt.id] > 0 || playlistCategoryFilter === opt.id
                ).map((opt) => {
                  const active = playlistCategoryFilter === opt.id;
                  const count = playlistCategoryCounts[opt.id];
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPlaylistCategoryFilter(opt.id)}
                      className={`px-2 py-0.5 rounded-md text-[10.5px] font-medium whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-violet-600 text-white'
                          : 'bg-[#171033] text-violet-200/75 hover:text-white border border-violet-400/20'
                      }`}
                    >
                      {opt.shortLabel} ({count})
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Playlist Numbered Glass Cards */}
          <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
            {filteredPlaylistEntries.map(({ item, idx }) => {
              const isPreview = previewState.item?.id === item.id;
              const isLive = liveState.item?.id === item.id;
              const isItemDragTarget = dragOverPlaylistIdx === idx && draggingPlaylistIdx !== idx;
              const isThemeDropTarget =
                Boolean(draggingThemeId || draggingThemeIdRef.current) &&
                dragOverThemePlaylistId === item.id;
              const customThemeObj =
                item.playlistThemeOverride && item.themeId
                  ? themes.find((th) => th.id === item.themeId)
                  : undefined;

              return (
                <div
                  key={item.id}
                  data-playlist-item-id={item.id}
                  draggable
                  onDragStart={(e) => {
                    e.stopPropagation();
                    setDraggingPlaylistIdx(idx);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={(e) => {
                    const isThemeDrag =
                      Boolean(draggingThemeIdRef.current) ||
                      Boolean(draggingThemeId) ||
                      Array.from(e.dataTransfer.types || []).includes('application/x-gendev-theme-id');
                    if (isThemeDrag && draggingPlaylistIdx === null) {
                      e.preventDefault();
                      e.stopPropagation();
                      e.dataTransfer.dropEffect = 'copy';
                      if (dragOverThemePlaylistId !== item.id) {
                        setDragOverThemePlaylistId(item.id);
                      }
                      return;
                    }
                    if (draggingPlaylistIdx !== null && draggingPlaylistIdx !== idx) {
                      e.preventDefault();
                      e.stopPropagation();
                      setDragOverPlaylistIdx(idx);
                    }
                  }}
                  onDragLeave={(e) => {
                    const related = e.relatedTarget as Node | null;
                    if (related && e.currentTarget.contains(related)) return;
                    if (dragOverThemePlaylistId === item.id) setDragOverThemePlaylistId(null);
                    if (dragOverPlaylistIdx === idx) setDragOverPlaylistIdx(null);
                  }}
                  onDrop={(e) => {
                    const droppedThemeId =
                      e.dataTransfer.getData('application/x-gendev-theme-id') ||
                      draggingThemeIdRef.current ||
                      draggingThemeId;
                    if (droppedThemeId && draggingPlaylistIdx === null) {
                      e.preventDefault();
                      e.stopPropagation();
                      void handleDropThemeOnPlaylistItem(item.id, droppedThemeId);
                      return;
                    }
                    if (draggingPlaylistIdx !== null) {
                      e.preventDefault();
                      e.stopPropagation();
                      handleDropPlaylistItem(idx);
                    }
                  }}
                  onDragEnd={() => {
                    setDraggingPlaylistIdx(null);
                    setDragOverPlaylistIdx(null);
                  }}
                  onClick={() => sendPlaylistItemToPreview(item, 0)}
                  className={`gw-row-cv group rounded-2xl p-2.5 cursor-pointer transition-colors border flex flex-col gap-1.5 ${
                    isThemeDropTarget
                      ? 'border-amber-300 ring-2 ring-amber-400/80 bg-amber-500/20'
                      : isItemDragTarget
                      ? 'border-violet-300 ring-2 ring-violet-400/70 bg-violet-600/25'
                      : draggingThemeId
                      ? 'bg-[#171036]/80 border-dashed border-amber-400/35 hover:border-amber-300'
                      : isLive
                      ? 'bg-gradient-to-r from-violet-600/35 via-indigo-600/25 to-emerald-600/20 border-violet-400/65'
                      : isPreview
                      ? 'bg-gradient-to-r from-violet-600/40 to-indigo-600/25 border-violet-400/60'
                      : 'bg-[#140E2D]/70 border-violet-400/15 hover:border-violet-400/40 hover:bg-[#1A133A]/85'
                  }`}
                >
                  {/* Baris 1: Nomor + Thumbnail + Judul Penuh Tanpa Tertimpa Tombol */}
                  <div className="flex items-start gap-2 min-w-0">
                    <span
                      className={`h-6 w-6 mt-0.5 rounded-full text-[11px] font-bold font-mono tabular-nums inline-flex items-center justify-center shrink-0 ${
                        isLive
                          ? 'bg-emerald-500 text-white'
                          : isPreview
                          ? 'bg-violet-500 text-white'
                          : 'bg-[#211847] text-violet-200/80 border border-violet-400/20'
                      }`}
                    >
                      {idx + 1}
                    </span>

                    <div className="h-10 w-14 rounded-lg overflow-hidden border border-violet-300/20 bg-[#0B081A] shrink-0 relative">
                      <PlaylistThumbImg
                        item={item}
                        fallback="/src/assets/images/bg_worship_light_rays_1795844114752.jpg"
                        themes={themes}
                        defaultTheme={defaultTheme}
                        songThemeMap={settings.songThemeMap}
                        mediaThumbnailMap={mediaThumbnailMap}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent pointer-events-none" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p
                        className="text-xs font-semibold text-white leading-snug line-clamp-2 break-words"
                        title={item.title}
                      >
                        {item.title}
                      </p>
                      <div className="text-[10.5px] text-violet-200/75 tabular-nums mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <span>
                          {getScheduleKindBadge(item.type)} · {item.slides.length} slide
                        </span>
                        {isLive ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 border border-emerald-400/50 px-1.5 py-0 text-[9.5px] font-bold text-emerald-200">
                            Live
                          </span>
                        ) : isPreview ? (
                          <span className="inline-flex items-center rounded-full bg-violet-500/30 border border-violet-300/45 px-1.5 py-0 text-[9.5px] font-semibold text-violet-100">
                            Preview
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  {/* Baris 2: Badge Tema/Lirik + Tombol Aksi (Terpisah dari Judul agar Tidak Pernah Memotong Judul) */}
                  <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-violet-400/10 min-w-0">
                    <div className="min-w-0 flex-1 flex flex-wrap items-center gap-1">
                      {isPlayableMediaPlaylistItem(item) && (
                        <>
                          {item.companionSongId ? (
                            <div className="inline-flex items-center gap-0.5 min-w-0 max-w-full">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleEditPlaylistItem(item, { mediaFocus: 'lyrics' });
                                }}
                                title="Ubah lirik pendamping opsional video ini"
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 border border-emerald-400/35 px-1.5 py-0.5 text-[10px] font-medium text-emerald-200 hover:bg-emerald-500/25 min-w-0 max-w-full"
                              >
                                <Music2 className="h-2.5 w-2.5 shrink-0" />
                                <span className="truncate">{item.companionSongTitle || 'Lirik Terpasang'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const url = item.backgroundUrl || item.slides?.[0]?.backgroundUrl || '';
                                  const ytId = extractYouTubeVideoId(url || item.sourceId || '');
                                  const key = ytId
                                    ? buildMediaSyncKey('youtube', ytId)
                                    : url
                                    ? buildMediaSyncKey(item.operatorNotes === 'audio' ? 'audio' : 'video', url)
                                    : '';
                                  if (key) saveMediaSongBinding(key, null);
                                  handleSyncPlaylistCompanion(item.id, { companionSongId: null });
                                  notify(`Lirik pada video "${item.title}" dilepas (kembali putar video saja).`);
                                }}
                                title="Lepas lirik dari video ini (kembali video biasa)"
                                aria-label={`Lepas lirik ${item.title}`}
                                className="p-0.5 rounded text-emerald-200/75 hover:text-white hover:bg-rose-500/30 shrink-0"
                              >
                                <X className="h-2.5 w-2.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleEditPlaylistItem(item, { mediaFocus: 'lyrics' });
                              }}
                              title="Opsional: pasang lirik lagu langsung di item video ini sebelum atau saat diputar"
                              className="inline-flex items-center gap-1 rounded-md border border-violet-400/25 bg-[#1B133B] px-1.5 py-0.5 text-[10px] font-medium text-violet-200/85 hover:text-white hover:border-violet-400/55 whitespace-nowrap"
                            >
                              <Music2 className="h-2.5 w-2.5 shrink-0" /> + Lirik Video
                            </button>
                          )}
                        </>
                      )}
                      {isThemeDropTarget ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/30 border border-amber-300/70 px-1.5 py-0.5 text-[10px] font-semibold text-amber-100">
                          <Palette className="h-2.5 w-2.5" /> Lepas untuk terapkan tema
                        </span>
                      ) : (
                        item.playlistThemeOverride && (
                          <div className="inline-flex items-center gap-1 min-w-0 max-w-full">
                            <span
                              className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 border border-amber-400/35 px-1.5 py-0.5 text-[9.5px] font-medium text-amber-200 min-w-0 max-w-full"
                              title={`Tema khusus Playlist: ${customThemeObj?.name || 'Kustom'}`}
                            >
                              <Palette className="h-2.5 w-2.5 shrink-0 text-amber-300" />
                              <span className="truncate">{customThemeObj?.name || 'Tema Khusus'}</span>
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void resetPlaylistItemThemeToDefault(item.id);
                              }}
                              title="Kembalikan item ini ke Tema Default"
                              aria-label={`Kembalikan ${item.title} ke Tema Default`}
                              className="p-0.5 rounded text-amber-200/75 hover:text-white hover:bg-amber-500/30 shrink-0"
                            >
                              <RotateCcw className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        )
                      )}
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0 ml-auto">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenPlaylistThemeStudio(item.id);
                        }}
                        title={`Pilih tema khusus Playlist untuk "${item.title}" (1 klik tanpa drag)`}
                        aria-label={`Atur tema khusus ${item.title}`}
                        className={`h-6 w-6 rounded-full inline-flex items-center justify-center transition-colors border ${
                          item.playlistThemeOverride
                            ? 'bg-amber-500/25 border-amber-400/65 text-amber-200 hover:bg-amber-500/40 hover:text-white'
                            : 'bg-[#211847] border-violet-400/25 text-violet-200/85 hover:bg-amber-500/25 hover:border-amber-400/55 hover:text-amber-100'
                        }`}
                      >
                        <Palette className="h-3 w-3" />
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          sendPlaylistItemToPreview(item, 0);
                        }}
                        title="Kirim ke Preview"
                        className={`h-6 w-6 rounded-full inline-flex items-center justify-center transition-all ${
                          isPreview || isLive
                            ? 'bg-gradient-to-br from-violet-500 to-indigo-600 text-white'
                            : 'bg-[#211847] text-violet-200 hover:bg-violet-600 hover:text-white border border-violet-400/25'
                        }`}
                      >
                        <Play className="h-2.5 w-2.5 ml-0.5" />
                      </button>

                      <div
                        className={`flex items-center gap-0.5 transition-opacity ${
                          isPreview || isLive ? 'opacity-100' : 'opacity-65 group-hover:opacity-100'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleEditPlaylistItem(item);
                          }}
                          className="p-1 rounded-md text-violet-200/75 hover:text-white hover:bg-violet-500/25"
                          title={
                            item.type === 'song'
                              ? 'Buka Editor Lagu'
                              : item.type === 'media'
                              ? 'Buka Editor Media'
                              : item.type === 'bible'
                              ? 'Buka Pengaturan Alkitab'
                              : 'Buka Editor Item Schedule'
                          }
                        >
                          <Edit3 className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            movePlaylistItem(idx, -1);
                          }}
                          className="p-1 rounded-md text-violet-200/75 hover:text-white hover:bg-violet-500/25"
                          title="Naikkan urutan"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            movePlaylistItem(idx, 1);
                          }}
                          className="p-1 rounded-md text-violet-200/75 hover:text-white hover:bg-violet-500/25"
                          title="Turunkan urutan"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removePlaylistItem(idx);
                          }}
                          className="p-1 rounded-md text-violet-200/75 hover:text-rose-300 hover:bg-rose-500/20"
                          title="Hapus dari Playlist"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            {filteredPlaylistEntries.length === 0 && (
              <div className="text-center py-8 px-3 space-y-2.5">
                <p className="text-xs text-violet-200/65 leading-relaxed">
                  {playlist.length === 0
                    ? 'Playlist masih kosong. Pilih Lagu, Ayat Alkitab, atau klik Buat Manual.'
                    : `Tidak ada item cocok dengan "${playlistQuery}".`}
                </p>
                {playlistQuery.trim() ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-7 text-[11px]"
                    onClick={() => {
                      setSongQuery(playlistQuery.trim());
                      scrollToResourceDock('songs');
                    }}
                  >
                    <Search className="h-3 w-3" /> Cari di Pustaka Lagu
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-7 text-[11px]"
                    onClick={() => {
                      setEditingScheduleItem(null);
                      setQuickItemModalOpen(true);
                    }}
                  >
                    <Plus className="h-3 w-3" /> Buat Slide Manual
                  </Button>
                )}
              </div>
            )}
          </div>

          {/* Bottom 4-Tile Module Switcher matching reference UI */}
          <div className="p-2.5 border-t border-violet-400/15 bg-[#0F0A23]/70 grid grid-cols-4 gap-2 shrink-0">
            {[
              {
                id: 'songs',
                label: 'Musik',
                icon: Music2,
                active: !scheduleDrawerOpen && activeTab === 'songs',
                onClick: () => scrollToResourceDock('songs'),
              },
              {
                id: 'media',
                label: 'Media',
                icon: Film,
                active: !scheduleDrawerOpen && activeTab === 'media',
                onClick: () => scrollToResourceDock('media'),
              },
              {
                id: 'schedule',
                label: 'Jadwal',
                icon: CalendarDays,
                active: scheduleDrawerOpen,
                onClick: () =>
                  setScheduleDrawerOpen((v) => {
                    const next = !v;
                    if (next) {
                      void api.getServices().then((srvs) => setServices(srvs)).catch(() => {});
                    }
                    return next;
                  }),
              },
              {
                id: 'tools',
                label: 'Alat',
                icon: Wand2,
                active: lyricsToolsOpen,
                onClick: () => setLyricsToolsOpen(true),
              },
            ].map((tile) => {
              const Icon = tile.icon;
              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={tile.onClick}
                  className={`rounded-xl py-2 px-1 flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-all border ${
                    tile.active
                      ? 'bg-gradient-to-br from-violet-500 to-indigo-600 text-white border-violet-300/50'
                      : 'bg-[#171133]/80 text-violet-200/80 border-violet-400/15 hover:text-white hover:border-violet-400/40'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tile.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    if (colId === 'preview') {
      return (
        <div
          key="preview"
          onClick={() => setFocusedDeck('preview')}
          onDragOver={(e) => {
            if (draggingCol && draggingCol !== 'preview') {
              e.preventDefault();
              setDragOverCol('preview');
            }
          }}
          onDragLeave={() => {
            if (dragOverCol === 'preview') setDragOverCol(null);
          }}
          onDrop={(e) => {
            if (draggingCol) {
              e.preventDefault();
              handleDropColumn('preview');
            }
          }}
          className={`md:col-span-4 gw-glass-panel rounded-2xl flex flex-col min-h-[420px] md:min-h-[540px] md:h-[clamp(520px,64vh,640px)] overflow-hidden transition-all ${
            isDropTarget ? 'ring-2 ring-violet-400' : ''
          }`}
        >
          {/* Compact Preview Top Header Toolbar (holds Area 3 media buttons when media is open) */}
          <div
            className={`px-2 py-1.5 border-b border-violet-400/15 flex items-center justify-between gap-1 shrink-0 ${
              activePreviewMedia ? 'flex-wrap' : 'overflow-x-auto no-scrollbar'
            }`}
          >
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                draggable
                onDragStart={(e) => {
                  setDraggingCol('preview');
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragEnd={() => {
                  setDraggingCol(null);
                  setDragOverCol(null);
                }}
                title="Seret untuk memindahkan posisi panel Preview"
                aria-label="Pindahkan posisi panel Preview"
                className="h-7 w-6 rounded-lg text-violet-300/60 hover:text-white hover:bg-violet-500/20 cursor-grab active:cursor-grabbing inline-flex items-center justify-center shrink-0"
              >
                <GripVertical className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setFocusedDeck('preview')}
                title="Panel Preview"
                aria-label="Panel Preview"
                className={`h-7 w-7 rounded-full inline-flex items-center justify-center shrink-0 transition-all ${
                  focusedDeck === 'preview'
                    ? 'gw-pill-active text-white'
                    : 'bg-[#191237] text-violet-200 border border-violet-400/25 hover:text-white'
                }`}
              >
                <Tv2 className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setTypoToolbarOpen((v) => !v);
                }}
                title="Kontrol Gaya Teks & Font"
                aria-label="Kontrol Gaya Teks & Font"
                className={`h-7 w-7 rounded-full inline-flex items-center justify-center shrink-0 border transition-all ${
                  typoToolbarOpen
                    ? 'bg-violet-600/35 border-violet-400/60 text-white'
                    : 'bg-[#150F30]/90 border-violet-400/20 text-violet-200 hover:text-white hover:border-violet-400/45'
                }`}
              >
                <Sliders className="h-3.5 w-3.5" />
              </button>

              {/* < idx / total > Compact Slide Stepper */}
              {!activePreviewMedia && (
                <div className="inline-flex items-center h-7 rounded-full border border-violet-400/25 bg-[#130D2B]/90 px-0.5 gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!previewState.item) return;
                      const prevIdx = Math.max(0, previewState.slideIndex - 1);
                      setPreviewState((p) => ({ ...p, slideIndex: prevIdx }));
                      setPreviewAnimNonce((n) => n + 1);
                      if (!liveState.isLiveLocked) {
                        void sendItemDirectlyToLive(previewState.item, prevIdx);
                        setLiveAnimNonce((n) => n + 1);
                      } else {
                        notify('Preview berpindah (Live Output tetap terkunci).');
                      }
                    }}
                    title="Baris Sebelumnya & Tayangkan ke Live (← / ↑)"
                    aria-label="Slide Sebelumnya"
                    className="h-6 w-6 rounded-full inline-flex items-center justify-center text-violet-200 hover:bg-violet-500/25 hover:text-white"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="px-1 text-[10px] font-mono font-semibold tabular-nums text-violet-100">
                    {previewSlideCount > 0 ? `${previewState.slideIndex + 1}/${previewSlideCount}` : '0/0'}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!previewState.item) return;
                      const maxIdx = Math.max(0, (previewState.item.slides?.length ?? 1) - 1);
                      const nextIdx = Math.min(maxIdx, previewState.slideIndex + 1);
                      setPreviewState((p) => ({ ...p, slideIndex: nextIdx }));
                      setPreviewAnimNonce((n) => n + 1);
                      if (!liveState.isLiveLocked) {
                        void sendItemDirectlyToLive(previewState.item, nextIdx);
                        setLiveAnimNonce((n) => n + 1);
                      } else {
                        notify('Preview berpindah (Live Output tetap terkunci).');
                      }
                    }}
                    title="Baris Berikutnya & Tayangkan ke Live (→ / ↓ / Spasi)"
                    aria-label="Slide Berikutnya"
                    className="h-6 w-6 rounded-full inline-flex items-center justify-center text-violet-200 hover:bg-violet-500/25 hover:text-white"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {!activePreviewMedia && (
                <div className="inline-flex items-center rounded-full border border-violet-400/20 bg-[#130D2B]/90 p-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPreviewDisplayMode('text');
                    }}
                    title="Mode Teks (Aa)"
                    aria-label="Mode Teks"
                    className={`h-6 w-6 rounded-full inline-flex items-center justify-center transition-all ${
                      previewDisplayMode === 'text'
                        ? 'bg-violet-600 text-white'
                        : 'text-violet-200/80 hover:text-white'
                    }`}
                  >
                    <TypeIcon className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPreviewDisplayMode('image');
                    }}
                    title="Mode Gambar (Pratinjau Kanvas)"
                    aria-label="Mode Gambar"
                    className={`h-6 w-6 rounded-full inline-flex items-center justify-center transition-all ${
                      previewDisplayMode === 'image'
                        ? 'bg-violet-600 text-white'
                        : 'text-violet-200/80 hover:text-white'
                    }`}
                  >
                    <ImageIcon className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>

            {activePreviewMedia && (
              <div
                ref={setPreviewMediaHeaderSlot}
                className="flex-1 min-w-0 flex flex-wrap items-center justify-center gap-1 px-0.5"
              />
            )}

            <div className="flex items-center gap-1 shrink-0">
              <div className="inline-flex items-center h-7 rounded-full border border-violet-400/20 bg-[#130D2B]/90 px-0.5 gap-0.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void prevScheduleItemToLive();
                  }}
                  title="Item Playlist Sebelumnya (PageUp)"
                  aria-label="Item Playlist Sebelumnya"
                  className="h-6 w-6 rounded-full inline-flex items-center justify-center text-violet-200 hover:bg-violet-500/25 hover:text-white"
                >
                  <ChevronLeft className="h-3 w-3" />
                </button>
                <span
                  title="Pindah Item Playlist"
                  className="px-0.5 text-violet-300/85 inline-flex items-center justify-center"
                >
                  <Layers className="h-3 w-3" />
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void nextScheduleItemToLive();
                  }}
                  title="Item Playlist Berikutnya (PageDown)"
                  aria-label="Item Playlist Berikutnya"
                  className="h-6 w-6 rounded-full inline-flex items-center justify-center text-violet-200 hover:bg-violet-500/25 hover:text-white"
                >
                  <ChevronRight className="h-3 w-3" />
                </button>
              </div>

              {!activePreviewMedia && previewDisplayMode === 'image' && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPreviewAnimNonce((n) => n + 1);
                  }}
                  title="Putar Ulang Animasi Teks di Preview"
                  aria-label="Putar Ulang Animasi Preview"
                  className="h-7 w-7 rounded-full border border-violet-400/25 bg-[#150F30]/90 text-violet-200 hover:text-white hover:border-violet-400/50 inline-flex items-center justify-center transition-colors"
                >
                  <Play className="h-3 w-3" />
                </button>
              )}

              {!activePreviewMedia && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenInlineEdit();
                  }}
                  title="Edit Lirik / Teks Slide"
                  aria-label="Edit Lirik"
                  className={`h-7 w-7 rounded-full border inline-flex items-center justify-center transition-colors ${
                    inlineEditMode
                      ? 'bg-violet-600 border-violet-300 text-white'
                      : 'border-violet-400/20 bg-[#150F30]/90 text-violet-200 hover:text-white hover:border-violet-400/45'
                  }`}
                >
                  <Edit3 className="h-3 w-3" />
                </button>
              )}

              <Button
                size="sm"
                variant="live"
                className="h-7 w-8 px-0 rounded-full inline-flex items-center justify-center"
                onClick={(e) => {
                  e.stopPropagation();
                  void takePreviewToLive();
                  setLiveAnimNonce((n) => n + 1);
                }}
                title="Go Live — Tayangkan Preview ke Layar Live (F5 / Enter)"
                aria-label="Go Live (F5)"
              >
                <Send className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          {inlineEditMode ? (
            <div className="flex-1 p-3.5 flex flex-col gap-2.5 overflow-y-auto">
              <div className="flex items-center gap-1.5">
                <Input
                  value={editorState.title}
                  onChange={(e) => setEditorState((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Judul Lagu / Slide"
                  className="h-8 text-xs flex-1"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-8 text-[11px] shrink-0 whitespace-nowrap"
                  disabled={aiSongBusy}
                  onClick={() => void handleAiLyricsTransform('inline', 'format')}
                  title="Rapikan lirik & hapus kunci gitar otomatis"
                >
                  <Sparkles className="h-3 w-3 text-violet-300" /> AI Rapikan
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-[11px] shrink-0 whitespace-nowrap"
                  disabled={aiSongBusy}
                  onClick={() => void handleAiLyricsTransform('inline', 'translate')}
                  title="Terjemahkan lirik Indonesia ⇄ Inggris"
                >
                  <Languages className="h-3 w-3" /> ID/EN
                </Button>
              </div>
              {(!previewState.item || previewState.item.type === 'song') && (
                <SongCueEditorToolbar
                  compact
                  rawLyrics={editorState.rawLyrics}
                  cues={previewState.item?.cues ?? null}
                  textareaRef={previewInlineLyricsRef}
                  onChangeLyrics={(nextLyrics) =>
                    setEditorState((p) => ({ ...p, rawLyrics: nextLyrics }))
                  }
                  onChangeCues={(nextCues) =>
                    setPreviewState((prev) =>
                      prev.item ? { ...prev, item: { ...prev.item, cues: nextCues } } : prev
                    )
                  }
                  onNotify={notify}
                />
              )}
              <Textarea
                ref={previewInlineLyricsRef}
                value={editorState.rawLyrics}
                onChange={(e) => setEditorState((p) => ({ ...p, rawLyrics: e.target.value }))}
                className="flex-1 font-mono text-xs resize-none min-h-[210px]"
                placeholder="Ketik lirik bersih atau gunakan penanda [Awal] / [Reff] / [Ending]..."
              />
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                {previewState.item?.type !== 'roster' &&
                  previewState.item?.type !== 'prayer' &&
                  previewState.item?.type !== 'announcement' &&
                  previewState.item?.type !== 'sermon' &&
                  previewState.item?.type !== 'countdown' && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs"
                      onClick={() => {
                        const dedup = deduplicateSongLyrics(editorState.rawLyrics);
                        const removed = dedup.removedSections + dedup.removedLines;
                        setEditorState((p) => ({
                          ...p,
                          rawLyrics: dedup.cleanedLyrics || p.rawLyrics,
                        }));
                        notify(
                          removed > 0
                            ? `${dedup.removedSections} seksi & ${dedup.removedLines} baris berulang dihapus.`
                            : 'Lirik sudah bersih tanpa pengulangan.'
                        );
                      }}
                    >
                      Hapus Pengulangan
                    </Button>
                  )}
                <div className="flex items-center gap-1.5 ml-auto">
                  <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => setInlineEditMode(false)}>
                    Batal
                  </Button>
                  <Button size="sm" variant="secondary" className="h-8 text-xs" onClick={() => void handleApplyInlineEditToPreview(false)}>
                    Terapkan Preview
                  </Button>
                  {editorState.songId && (
                    <Button size="sm" className="h-8 text-xs" onClick={() => void handleApplyInlineEditToPreview(true)}>
                      <Save className="h-3 w-3" /> Simpan Lagu
                    </Button>
                  )}
                </div>
              </div>
            </div>
          ) : activePreviewMedia ? (
            <PreviewMediaStageControls
              media={activePreviewMedia}
              autoPlayOnLoad={false}
              songs={songs}
              headerSlotEl={previewMediaHeaderSlot}
              onExitMediaPreview={handleCloseMediaAndSyncLive}
              onSyncPlaylistCompanion={handleSyncPlaylistCompanion}
            />
          ) : (
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              {/* MODE GAMBAR: Prominent 16:9 Stage Preview Monitor with Slide Indicator Dots */}
              {previewDisplayMode === 'image' && (
                <div className="px-3.5 pt-3 pb-2 shrink-0 space-y-2">
                  <div className="w-full max-w-[460px] aspect-video mx-auto rounded-xl overflow-hidden border border-violet-300/30 bg-black shadow-[0_8px_32px_rgba(15,8,45,0.65)] pointer-events-none select-none relative">
                    <SlideCanvas
                      slide={previewSlide}
                      peerSlides={previewState.item?.slides}
                      nextSlideText={nextPreviewSlideObj?.text ?? null}
                      fallbackBackgroundUrl={previewState.item?.backgroundUrl}
                      fallbackBackgroundType={previewState.item?.backgroundType}
                      fallbackMotionPreset={previewState.item?.motionPreset}
                      fallbackMotionConfig={previewState.item?.motionConfig}
                      fallbackCustomMotionPalette={previewState.item?.customMotionPalette}
                      fallbackBackgroundColor={previewState.item?.backgroundColor}
                      typography={previewState.typography}
                      bibleTypography={settings.bibleTypography}
                      isBlackScreen={!previewState.item && liveState.isBlackScreen}
                      logoConfig={settings.logo}
                      churchName={settings.general.churchName}
                      animationNonce={previewAnimNonce}
                      animateBackdrop={!pauseMonitorAnimations && !settings.general?.lowSpecMode}
                      scale={0.28}
                      designResolution={settings.display.projectorResolution}
                    />
                  </div>
                  {previewSlideCount > 1 && (
                    <div className="flex items-center justify-center gap-1.5">
                      {(previewState.item?.slides ?? []).slice(0, 12).map((s, dotIdx) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewState((p) => ({ ...p, slideIndex: dotIdx }));
                            setPreviewAnimNonce((n) => n + 1);
                          }}
                          aria-label={`Slide ${dotIdx + 1}`}
                          className={`h-1.5 rounded-full transition-all ${
                            previewState.slideIndex === dotIdx
                              ? 'w-4 bg-violet-400'
                              : 'w-1.5 bg-violet-300/30 hover:bg-violet-300/60'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Quick-Jump Cue Bar: Awal · Reff · Ending (Song Items Only) */}
              {resolvedPreviewCues && (
                <div className="px-3 pb-1.5 pt-1 flex items-center justify-between gap-1.5 shrink-0 border-b border-violet-400/10">
                  <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleJumpPreviewCue('start');
                      }}
                      title={`Kembali ke Awal Lagu (Slide #${resolvedPreviewCues.startIndex + 1}${
                        resolvedPreviewCues.startSource === 'custom' ? ' · Ditandai' : ' · Otomatis'
                      })`}
                      className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border transition-colors ${
                        previewState.slideIndex === resolvedPreviewCues.startIndex
                          ? 'bg-emerald-600/35 border-emerald-400/70 text-emerald-100'
                          : 'bg-[#171133]/85 border-violet-400/20 text-violet-200 hover:text-white hover:border-emerald-400/50'
                      }`}
                    >
                      <SkipBack className="h-3 w-3 text-emerald-300" />
                      <span>Awal</span>
                      <span className="font-mono text-[10px] opacity-80">
                        #{resolvedPreviewCues.startIndex + 1}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleJumpPreviewCue('reff');
                      }}
                      title={`Lompat ke Reff / Chorus (Slide #${resolvedPreviewCues.reffIndex + 1}${
                        resolvedPreviewCues.reffSource === 'custom' ? ' · Ditandai' : ' · Otomatis'
                      })`}
                      className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border transition-colors ${
                        previewState.slideIndex === resolvedPreviewCues.reffIndex
                          ? 'bg-amber-600/35 border-amber-400/70 text-amber-100'
                          : 'bg-[#171133]/85 border-violet-400/20 text-violet-200 hover:text-white hover:border-amber-400/50'
                      }`}
                    >
                      <Repeat className="h-3 w-3 text-amber-300" />
                      <span>Reff</span>
                      <span className="font-mono text-[10px] opacity-80">
                        #{resolvedPreviewCues.reffIndex + 1}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleJumpPreviewCue('ending');
                      }}
                      title={`Lompat ke Ending Lagu (Slide #${resolvedPreviewCues.endingIndex + 1}${
                        resolvedPreviewCues.endingSource === 'custom' ? ' · Ditandai' : ' · Otomatis'
                      })`}
                      className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border transition-colors ${
                        previewState.slideIndex === resolvedPreviewCues.endingIndex
                          ? 'bg-rose-600/35 border-rose-400/70 text-rose-100'
                          : 'bg-[#171133]/85 border-violet-400/20 text-violet-200 hover:text-white hover:border-rose-400/50'
                      }`}
                    >
                      <SkipForward className="h-3 w-3 text-rose-300" />
                      <span>Ending</span>
                      <span className="font-mono text-[10px] opacity-80">
                        #{resolvedPreviewCues.endingIndex + 1}
                      </span>
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={aiCueBusy}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!previewState.item) return;
                      void handleAutoDetectSongCues(
                        previewState.item.sourceId,
                        previewState.item.rawLyrics || '',
                        previewState.item.slides
                      );
                    }}
                    title="Deteksi Ulang Awal, Reff & Ending dengan AI"
                    aria-label="AI Deteksi Cue Lagu"
                    className="h-7 px-2 rounded-lg border border-violet-400/25 bg-[#171133]/85 text-[10px] font-medium text-violet-200 hover:text-white hover:border-violet-400/50 inline-flex items-center gap-1 shrink-0 disabled:opacity-50"
                  >
                    <Sparkles className={`h-3 w-3 text-violet-300 ${aiCueBusy ? 'animate-spin' : ''}`} />
                    <span className="hidden sm:inline">AI Cue</span>
                  </button>
                </div>
              )}

              {/* Scrollable Numbered Lyric / Slide Cards (Auto-scroll preserves previewSlideRefs) */}
              <div className="relative flex-1 min-h-[150px] overflow-y-auto px-3 pb-3 pt-1.5 space-y-1.5">
                {(previewState.item?.slides ?? []).map((sl, idx) => {
                  const isActive = previewState.slideIndex === idx;
                  const isLiveMatch =
                    liveState.item?.id === previewState.item?.id && liveState.slideIndex === idx;
                  const isStartCue = resolvedPreviewCues?.startIndex === idx;
                  const isReffCue = resolvedPreviewCues?.reffIndex === idx;
                  const isEndingCue = resolvedPreviewCues?.endingIndex === idx;
                  const subTag =
                    previewState.item?.type === 'bible'
                      ? sl.reference || sl.label
                      : previewState.item?.type === 'song'
                      ? null
                      : sl.label;
                  const renderedText =
                    previewState.typography.uppercaseLyrics && previewState.item?.type === 'song'
                      ? sl.text.toUpperCase()
                      : sl.text;

                  return (
                    <button
                      key={sl.id}
                      ref={(el) => {
                        previewSlideRefs.current[idx] = el;
                      }}
                      data-deck-slide="preview"
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewState((p) => ({ ...p, slideIndex: idx }));
                        setPreviewAnimNonce((n) => n + 1);
                        if (previewState.item) {
                          if (!liveState.isLiveLocked) {
                            void sendItemDirectlyToLive(previewState.item, idx);
                            setLiveAnimNonce((n) => n + 1);
                          } else {
                            notify('Preview berpindah (Live Output tetap terkunci).');
                          }
                        }
                      }}
                      className={`group w-full text-left rounded-xl border px-3 py-2 flex items-center justify-between gap-2.5 transition-all ${
                        isLiveMatch
                          ? 'bg-gradient-to-r from-emerald-600/35 via-teal-600/25 to-emerald-500/25 border-emerald-400/70'
                          : isActive
                          ? 'bg-gradient-to-r from-violet-600/45 to-indigo-600/30 border-violet-400/70'
                          : 'bg-[#140E2C]/75 border-violet-400/15 hover:border-violet-400/45 hover:bg-[#1C143D]/85'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span
                          className={`h-6 w-6 rounded-full font-mono text-[11px] font-bold tabular-nums inline-flex items-center justify-center shrink-0 ${
                            isLiveMatch
                              ? 'bg-emerald-500 text-white'
                              : isActive
                              ? 'bg-violet-500 text-white'
                              : 'bg-[#211847] text-violet-200/80 border border-violet-400/20'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          {subTag && (
                            <p className="text-[10px] font-mono font-semibold text-violet-300 truncate">
                              {subTag}
                            </p>
                          )}
                          <p className="text-xs font-medium text-white leading-snug whitespace-pre-line break-words">
                            {renderedText}
                          </p>
                          {sl.isVisualSlide && (sl.backgroundUrl || previewState.item?.backgroundUrl) && (
                            <VisualSlideInlineThumb
                              url={sl.backgroundUrl || previewState.item?.backgroundUrl || ''}
                              title={sl.label || renderedText}
                            />
                          )}
                          {(previewState.typography.displayMode === 'progressive' ||
                            previewState.typography.displayMode === 'two_words_progressive') &&
                            sl.nextLinePreview && (
                              <p className="text-[10px] text-violet-200/65 line-clamp-1 mt-0.5">
                                Lanjut:{' '}
                                {previewState.typography.uppercaseLyrics
                                  ? sl.nextLinePreview.replace(/\n/g, ' ').toUpperCase()
                                  : sl.nextLinePreview.replace(/\n/g, ' ')}
                              </p>
                            )}
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center gap-1">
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
                        {isLiveMatch ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-white">
                            <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                            LIVE
                          </span>
                        ) : isActive ? (
                          <span className="inline-flex items-center rounded-full bg-violet-500/35 border border-violet-300/45 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                            Sedang Tayang
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-[#1C143C] border border-violet-400/20 px-2.5 py-0.5 text-[10px] font-medium text-violet-200/80 group-hover:border-violet-400/50 group-hover:text-white transition-colors">
                            Menunggu
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
                {(!previewState.item || previewState.item.slides.length === 0) && (
                  <p className="text-xs text-violet-200/60 text-center py-10 px-4">
                    Pilih lagu, ayat Alkitab, atau item Playlist untuk menampilkan daftar baris lirik di sini.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      );
    }

    // colId === 'live' -> Right Column with 3 Drag-and-Drop Glass Widgets
    return (
      <div
        key="live"
        onDragOver={(e) => {
          if (draggingCol && draggingCol !== 'live') {
            e.preventDefault();
            setDragOverCol('live');
          }
        }}
        onDragLeave={() => {
          if (dragOverCol === 'live') setDragOverCol(null);
        }}
        onDrop={(e) => {
          if (draggingCol) {
            e.preventDefault();
            handleDropColumn('live');
          }
        }}
        className={`md:col-span-4 flex flex-col gap-3 min-h-[380px] md:min-h-[540px] md:h-[clamp(520px,64vh,640px)] transition-all rounded-2xl ${
          isDropTarget ? 'ring-2 ring-violet-400' : ''
        }`}
      >
        {rightWidgetOrder.map((widgetId) => {
          const isWidgetDrop = dragOverRightWidget === widgetId && draggingRightWidget !== widgetId;

          if (widgetId === 'live_monitor') {
            const liveTotal = liveState.item?.slides.length ?? 0;
            const liveBadge = liveState.isBlackScreen
              ? 'Black'
              : liveState.activeMediaType === 'youtube'
              ? 'YouTube'
              : liveState.activeMediaType === 'video'
              ? 'Video'
              : liveState.isClearScreen
              ? 'Clear'
              : liveState.isLogoScreen
              ? 'Logo'
              : liveTotal > 0
              ? `${liveState.slideIndex + 1}/${liveTotal}`
              : 'Standby';

            return (
              <div
                key="live_monitor"
                onDragOver={(e) => {
                  if (draggingRightWidget && draggingRightWidget !== 'live_monitor') {
                    e.preventDefault();
                    e.stopPropagation();
                    setDragOverRightWidget('live_monitor');
                  }
                }}
                onDrop={(e) => {
                  if (draggingRightWidget) {
                    e.preventDefault();
                    e.stopPropagation();
                    handleDropRightWidget('live_monitor');
                  }
                }}
                className={`gw-glass-panel rounded-2xl overflow-hidden flex flex-col flex-1 min-h-[250px] transition-all ${
                  isWidgetDrop ? 'ring-2 ring-violet-400' : ''
                }`}
              >
                <div className="px-3.5 py-2.5 border-b border-violet-400/15 flex items-center justify-between gap-2 shrink-0">
                  <div className="min-w-0 flex items-center gap-2">
                    <button
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.stopPropagation();
                        setDraggingCol('live');
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggingCol(null);
                        setDragOverCol(null);
                      }}
                      title="Seret untuk memindahkan posisi kolom Live Output"
                      className="p-0.5 rounded text-violet-300/60 hover:text-white cursor-grab active:cursor-grabbing shrink-0"
                    >
                      <GripVertical className="h-3.5 w-3.5" />
                    </button>
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shrink-0" />
                    <span className="font-display text-xs font-bold text-white truncate">
                      Live Output (Proyektor)
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {(liveState.activeMediaType === 'video' ||
                      liveState.activeMediaType === 'youtube' ||
                      liveState.activeMediaType === 'audio') && (
                      <button
                        type="button"
                        onClick={() => void handleCloseMediaAndSyncLive()}
                        title="Tutup media di Live Output — lanjut ke playlist berikutnya atau Black Screen"
                        aria-label="Tutup Media Live"
                        className="h-7 px-2 rounded-lg border border-rose-400/45 bg-rose-500/20 text-rose-100 hover:bg-rose-500/35 hover:text-white text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                      >
                        <X className="h-3 w-3" /> Tutup
                      </button>
                    )}
                    <span className="px-2 py-0.5 rounded-full bg-[#1C143D] border border-violet-400/25 text-[11px] font-mono tabular-nums text-violet-100">
                      {liveBadge}
                    </span>
                    <button
                      type="button"
                      onClick={() => setLiveAnimNonce((n) => n + 1)}
                      title="Putar Ulang Animasi Teks Live"
                      aria-label="Putar Ulang Animasi Live"
                      className="h-7 w-7 rounded-lg border border-violet-400/20 bg-[#171133]/80 text-violet-200 hover:text-white hover:border-violet-400/50 inline-flex items-center justify-center transition-colors"
                    >
                      <Play className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setProjectorSetupOpen(true)}
                      title="Pengaturan Layar HDMI & Proyektor"
                      className="h-7 w-7 rounded-lg border border-violet-400/20 bg-[#171133]/80 text-violet-200 hover:text-white hover:border-violet-400/50 inline-flex items-center justify-center transition-colors"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="p-3 pb-2 shrink-0">
                  <div className="w-full aspect-video rounded-xl overflow-hidden border border-violet-300/30 bg-black shadow-[0_6px_26px_rgba(10,6,32,0.7)] pointer-events-none select-none">
                    <SlideCanvas
                      slide={liveSlide}
                      peerSlides={liveState.item?.slides}
                      nextSlideText={nextLiveSlideObj?.text ?? null}
                      fallbackBackgroundUrl={liveState.item ? liveState.item.backgroundUrl : defaultTheme?.backgroundUrl}
                      fallbackBackgroundType={liveState.item ? liveState.item.backgroundType : defaultTheme?.backgroundType}
                      fallbackMotionPreset={liveState.item ? liveState.item.motionPreset : defaultTheme?.motionPreset}
                      fallbackMotionConfig={liveState.item ? liveState.item.motionConfig : defaultTheme?.motionConfig}
                      fallbackCustomMotionPalette={
                        liveState.item ? liveState.item.customMotionPalette : defaultTheme?.customMotionPalette
                      }
                      fallbackBackgroundColor={liveState.item ? liveState.item.backgroundColor : defaultTheme?.backgroundColor}
                      typography={liveState.typography}
                      bibleTypography={liveState.bibleTypography ?? settings.bibleTypography}
                      isBlackScreen={liveState.isBlackScreen}
                      isClearScreen={liveState.isClearScreen}
                      isLogoScreen={liveState.isLogoScreen}
                      logoConfig={settings.logo}
                      churchName={settings.general.churchName}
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
                      mediaVolume={0}
                      consoleMonitorMode={true}
                      animationNonce={liveAnimNonce}
                      animateBackdrop={!pauseMonitorAnimations && !settings.general?.lowSpecMode}
                      scale={0.24}
                      designResolution={settings.display.projectorResolution}
                    />
                  </div>
                </div>

                <div className="px-3.5 pb-2.5 pt-0.5 flex-1 min-h-0 flex flex-col justify-between gap-1 overflow-y-auto">
                  <p className="text-[11px] font-medium text-white line-clamp-2 leading-relaxed">
                    {liveState.isBlackScreen
                      ? 'Layar Hitam Aktif (Black Screen)'
                      : liveState.activeMediaType === 'youtube'
                      ? `${!liveState.isClearScreen && liveSlide?.text ? 'YouTube + Lirik: ' : 'YouTube Video: '}${
                          !liveState.isClearScreen && liveSlide?.text
                            ? liveSlide.text
                            : liveState.activeMediaTitle || liveState.youtubeVideoId || 'YouTube'
                        }`
                      : liveState.activeMediaType === 'video'
                      ? `${!liveState.isClearScreen && liveSlide?.text ? 'Video + Lirik: ' : 'Video Proyektor: '}${
                          !liveState.isClearScreen && liveSlide?.text
                            ? liveSlide.text
                            : liveState.activeMediaTitle || 'Video Live'
                        }`
                      : liveState.activeMediaType === 'audio'
                      ? `${!liveState.isClearScreen && liveSlide?.text ? 'Audio + Lirik: ' : 'Audio Live: '}${
                          !liveState.isClearScreen && liveSlide?.text
                            ? liveSlide.text
                            : liveState.activeMediaTitle || 'Audio Ibadah'
                        }`
                      : liveState.isClearScreen
                      ? 'Teks Dibersihkan (Clear Screen)'
                      : liveState.isLogoScreen
                      ? settings.logo?.title || settings.general.churchName
                      : liveSlide?.text || 'Belum ada slide ditayangkan.'}
                  </p>
                  <p className="text-[10px] text-violet-200/60 line-clamp-1 tabular-nums">
                    Berikutnya:{' '}
                    {liveState.activeMediaType === 'youtube' ||
                    liveState.activeMediaType === 'video' ||
                    liveState.activeMediaType === 'audio' ? (
                      <LiveMediaClockLabel activeMediaKey={activeLiveMediaKey} />
                    ) : (
                      liveSlide?.nextLinePreview || nextLiveSlideObj?.text || 'Akhir bagian'
                    )}
                  </p>
                </div>
              </div>
            );
          }

          if (widgetId === 'display_info') {
            return (
              <div
                key="display_info"
                onDragOver={(e) => {
                  if (draggingRightWidget && draggingRightWidget !== 'display_info') {
                    e.preventDefault();
                    e.stopPropagation();
                    setDragOverRightWidget('display_info');
                  }
                }}
                onDrop={(e) => {
                  if (draggingRightWidget) {
                    e.preventDefault();
                    e.stopPropagation();
                    handleDropRightWidget('display_info');
                  }
                }}
                className={`gw-glass-panel rounded-2xl p-3.5 space-y-2.5 shrink-0 transition-all ${
                  isWidgetDrop ? 'ring-2 ring-violet-400' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.stopPropagation();
                        setDraggingRightWidget('display_info');
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggingRightWidget(null);
                        setDragOverRightWidget(null);
                      }}
                      title="Seret untuk mengubah urutan widget"
                      className="p-0.5 rounded text-violet-300/60 hover:text-white cursor-grab active:cursor-grabbing"
                    >
                      <GripVertical className="h-3.5 w-3.5" />
                    </button>
                    <span className="font-display text-xs font-bold text-white">Info Tampilan</span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {projectorWindowActive ? 'Aktif' : 'Siap'}
                  </span>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2 text-violet-200/80">
                    <span className="inline-flex items-center gap-1.5">
                      <Monitor className="h-3.5 w-3.5 text-violet-300" /> Resolusi
                    </span>
                    <span className="font-semibold text-white font-mono tabular-nums">
                      {settings.display.projectorResolution || '1920x1080'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-violet-200/80">
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-violet-300" /> Mode
                    </span>
                    <span className="font-semibold text-white">
                      {projectorFullscreenPref ? 'Fullscreen' : 'Windowed'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-violet-200/80">
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Tv2 className="h-3.5 w-3.5 text-violet-300 shrink-0" /> Output HDMI
                    </span>
                    <button
                      type="button"
                      onClick={() => setProjectorSetupOpen(true)}
                      className="font-medium text-violet-200 hover:text-white truncate max-w-[170px] underline-offset-2 hover:underline text-right"
                      title="Klik untuk atur layar HDMI"
                    >
                      {activeMonitorLabel}
                    </button>
                  </div>
                </div>
              </div>
            );
          }

          // widgetId === 'quick_tips'
          if (!showQuickTips) return null;
          return (
            <div
              key="quick_tips"
              onDragOver={(e) => {
                if (draggingRightWidget && draggingRightWidget !== 'quick_tips') {
                  e.preventDefault();
                  e.stopPropagation();
                  setDragOverRightWidget('quick_tips');
                }
              }}
              onDrop={(e) => {
                if (draggingRightWidget) {
                  e.preventDefault();
                  e.stopPropagation();
                  handleDropRightWidget('quick_tips');
                }
              }}
              className={`gw-glass-panel rounded-2xl px-3.5 py-3 flex items-start gap-2.5 shrink-0 transition-all ${
                isWidgetDrop ? 'ring-2 ring-violet-400' : ''
              }`}
            >
              <button
                type="button"
                draggable
                onDragStart={(e) => {
                  e.stopPropagation();
                  setDraggingRightWidget('quick_tips');
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragEnd={() => {
                  setDraggingRightWidget(null);
                  setDragOverRightWidget(null);
                }}
                title="Seret untuk mengubah urutan widget"
                className="h-8 w-8 rounded-xl bg-gradient-to-br from-violet-500/35 to-indigo-600/35 border border-violet-400/35 flex items-center justify-center text-violet-200 cursor-grab active:cursor-grabbing shrink-0"
              >
                <Zap className="h-4 w-4 text-violet-200" />
              </button>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-white">Tips Cepat</p>
                <p className="text-[11px] text-violet-200/75 leading-relaxed mt-0.5">
                  Gunakan tombol <strong className="text-violet-100">Go Live</strong> untuk menampilkan slide ke layar utama. Seret ikon <GripVertical className="inline h-3 w-3" /> pada header panel untuk mengatur tata letak.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowQuickTips(false)}
                aria-label="Sembunyikan Tips Cepat"
                className="p-1 rounded-lg text-violet-300/60 hover:text-white hover:bg-violet-500/20 shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    );
  };

  themeCardHandlersRef.current = {
    applyTheme,
    applyThemeToAllSongs,
    saveTheme,
    deleteTheme,
    resetBuiltInTheme,
    notify,
  };

  return (
    <div className="flex flex-col gap-3 w-full min-w-0 pb-2">
      {/* 0. ATMOSPHERIC SCRIPTURE HERO BANNER matching reference */}
      <div className="relative rounded-2xl overflow-hidden border border-violet-400/20 px-4 sm:px-6 py-3 sm:py-4 bg-[#120A2A]/92">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-cover bg-center opacity-35 pointer-events-none"
          style={{
            backgroundImage: 'url(/src/assets/images/bg_worship_light_rays_1795844114752.jpg)',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#120A2A]/90 via-[#1E1042]/55 to-[#120A2A]/90 pointer-events-none"
        />

        {heroCollapsed ? (
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <span className="font-script text-lg text-amber-50 truncate">
                {dailyBanner.verse.text}
              </span>
              <span className="text-[10px] tracking-[0.22em] uppercase text-violet-200/75 shrink-0">
                — {dailyBanner.verse.reference} —
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {isLayoutCustomized && (
                <button
                  type="button"
                  onClick={resetConsoleLayout}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full border border-violet-400/30 bg-[#1B133D]/80 text-[11px] font-medium text-violet-100 hover:bg-violet-600/35"
                >
                  <RotateCcw className="h-3 w-3" /> Reset Tata Letak
                </button>
              )}
              <button
                type="button"
                onClick={() => setHeroCollapsed(false)}
                className="h-7 px-2.5 rounded-full border border-violet-400/25 bg-[#1B133D]/70 text-[11px] text-violet-200 hover:text-white"
              >
                Tampilkan Banner
              </button>
            </div>
          </div>
        ) : (
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-left min-w-0">
              <p className="font-script text-2xl sm:text-3xl lg:text-4xl text-amber-50 drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)] leading-tight">
                {dailyBanner.verse.text}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <p className="text-[10px] sm:text-[11px] tracking-[0.28em] uppercase text-violet-200/85 font-medium">
                  — {dailyBanner.verse.reference} —
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
              <div className="sm:text-right">
                <p className="font-script text-xl sm:text-2xl text-white drop-shadow">
                  Gendev Worship Studio
                </p>
                <p className="text-xs text-violet-100/80">
                  Presentasi Ibadah yang Lebih Baik
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {isLayoutCustomized && (
                  <button
                    type="button"
                    onClick={resetConsoleLayout}
                    className="inline-flex items-center gap-1 h-6 px-2.5 rounded-full border border-violet-400/30 bg-[#1B133D]/80 text-[10px] font-medium text-violet-100 hover:bg-violet-600/35"
                  >
                    <RotateCcw className="h-2.5 w-2.5" /> Reset Tata Letak
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setHeroCollapsed(true)}
                  className="h-6 px-2 rounded-full border border-violet-400/20 bg-[#1B133D]/60 text-[10px] text-violet-200/75 hover:text-white"
                  title="Ringkas Banner"
                >
                  Ringkas
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 1. COLLAPSIBLE DRAWERS TRIGGERED FROM TOP HEADER SYMBOLS (YouTube Search, Gaya Teks, Live Alert) */}
      {(ytSearchBarOpen || ytDrawerOpen || typoToolbarOpen || alertBarOpen) && (
      <div className="shrink-0 gw-glass-panel rounded-2xl divide-y divide-violet-400/15 overflow-hidden">
        {ytSearchBarOpen && (
          <form
            onSubmit={(e) => void handleSearchYouTubeInMediaTab(e)}
            className="px-3 py-2 bg-[#0E0922]/85 flex flex-wrap items-center gap-2"
          >
            <div className="relative flex-1 min-w-[200px]">
              <Youtube className="h-3.5 w-3.5 text-rose-400 absolute left-3 top-2.5" />
              <Input
                ref={ytInputRef}
                value={ytSearchInput}
                onChange={(e) => {
                  const next = e.target.value;
                  setYtSearchInput(next);
                  if (!next.trim()) {
                    setYtSearchItems([]);
                    setYtSearchNote(null);
                    setYtDrawerOpen(false);
                  }
                }}
                placeholder="Cari YouTube / karaoke atau tempel link..."
                className={`pl-8 ${ytSearchInput ? 'pr-7' : ''} h-8 w-full rounded-full text-xs`}
              />
              {ytSearchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setYtSearchItems([]);
                    setYtSearchNote(null);
                    setYtDrawerOpen(false);
                    setYtSearchInput('');
                  }}
                  aria-label="Bersihkan teks pencarian YouTube"
                  title="Bersihkan teks pencarian YouTube"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-violet-300/70 hover:text-white hover:bg-violet-500/30"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <label className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full border border-violet-400/20 bg-[#120D2A]/85 text-[11px] font-medium text-violet-100 cursor-pointer select-none whitespace-nowrap shrink-0">
              <input
                type="checkbox"
                checked={ytKaraokeOpt}
                onChange={(e) => setYtKaraokeOpt(e.target.checked)}
                className="rounded border-violet-400 accent-violet-500"
              />
              + Karaoke
            </label>
            <Button
              type="submit"
              size="sm"
              disabled={ytSearchLoading}
              className="h-8 px-3 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Search className="h-3.5 w-3.5" /> {ytSearchLoading ? '...' : 'Cari'}
            </Button>
            <button
              type="button"
              onClick={closeAndClearYouTubeSearch}
              className="p-1.5 rounded-lg text-violet-300/70 hover:text-white hover:bg-violet-500/20"
              title="Tutup Pencarian YouTube"
              aria-label="Tutup Pencarian YouTube"
            >
              <X className="h-4 w-4" />
            </button>
          </form>
        )}

        {/* Collapsible Main-UI YouTube Search Results Drawer */}
        {ytDrawerOpen && (
          <div className="px-3 py-2.5 bg-[#0E0922]/85 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-violet-100">
                {ytSearchLoading
                  ? 'Mencari video YouTube...'
                  : `Hasil YouTube (${ytSearchItems.length}) — Klik Play Live, Preview, atau + Playlist`}
              </span>
              <button
                type="button"
                onClick={closeAndClearYouTubeSearch}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-violet-200/80 hover:text-white hover:bg-violet-500/20"
                aria-label="Tutup & bersihkan hasil YouTube"
              >
                <X className="h-3.5 w-3.5" /> Tutup
              </button>
            </div>
            {ytSearchNote && (
              <p className="text-xs text-amber-200 bg-amber-500/15 border border-amber-400/35 rounded-lg px-2.5 py-1.5">
                {ytSearchNote}
              </p>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[168px] overflow-y-auto pr-1">
              {ytSearchItems.map((yt) => {
                const isLiveMatch =
                  liveState.activeMediaType === 'youtube' && liveState.youtubeVideoId === yt.videoId;
                return (
                  <div
                    key={yt.videoId}
                    className={`rounded-xl border p-2 flex items-center gap-2.5 transition-colors ${
                      isLiveMatch
                        ? 'border-emerald-400/60 bg-emerald-500/15'
                        : 'border-violet-400/20 bg-[#150F32]/85'
                    }`}
                  >
                    <img
                      src={yt.thumbnailUrl}
                      alt={yt.title}
                      referrerPolicy="no-referrer"
                      className="w-16 h-10 rounded-lg object-cover shrink-0 bg-black"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-white line-clamp-1">{yt.title}</p>
                      <p className="text-[11px] text-violet-200/70 truncate tabular-nums">
                        {yt.channel} · {yt.durationText}
                      </p>
                      <div className="flex flex-wrap items-center gap-1 mt-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void openMediaInPreview(
                              {
                                kind: 'youtube',
                                title: yt.title,
                                url: yt.url || buildYouTubeWatchUrl(yt.videoId),
                                youtubeVideoId: yt.videoId,
                              },
                              true
                            )
                          }
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold text-white inline-flex items-center gap-1 ${
                            isLiveMatch ? 'bg-emerald-600' : 'bg-violet-600 hover:bg-violet-500'
                          }`}
                        >
                          <Play className="h-2.5 w-2.5" /> Play Live
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void openMediaInPreview(
                              {
                                kind: 'youtube',
                                title: yt.title,
                                url: yt.url || buildYouTubeWatchUrl(yt.videoId),
                                youtubeVideoId: yt.videoId,
                              },
                              false
                            )
                          }
                          className="rounded-full bg-[#211847] hover:bg-violet-600 text-violet-100 hover:text-white px-2 py-0.5 text-[11px] font-medium transition-colors"
                        >
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            addYouTubeToSchedule(yt);
                            notify(`"${yt.title}" ditambahkan ke Playlist.`);
                          }}
                          className="rounded-full border border-violet-400/25 px-2 py-0.5 text-[11px] text-violet-100 hover:border-violet-400"
                        >
                          + Playlist
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Secondary Hairline Bar: Category-Aware Quick Settings (Lagu / Alkitab / Schedule / Media) */}
        {typoToolbarOpen && (() => {
          const activeTypItem = previewState.item;
          const activeBarCategory: 'song' | 'bible' | 'schedule' | 'media' = !activeTypItem
            ? 'song'
            : activeTypItem.type === 'bible'
            ? 'bible'
            : activeTypItem.type === 'media'
            ? 'media'
            : isIndependentScheduleType(activeTypItem.type)
            ? 'schedule'
            : 'song';

          if (activeBarCategory === 'bible') {
            const bTyp = settings.bibleTypography;
            const isBibleAutoFit =
              bTyp?.sizingMode === 'autofit' || Boolean(bTyp?.autoFitFullScreen);
            const curBiblePx = bTyp?.fontSize || 96;
            return (
              <div className="px-3 py-2 bg-[#0E0922]/85 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-[11px] font-semibold text-sky-200 whitespace-nowrap pr-1">
                  Pengaturan Alkitab
                </span>

                <select
                  aria-label="Pilih Tema Alkitab Cepat"
                  value={bTyp?.themeId || bibleThemes[0]?.id || ''}
                  onChange={(e) => {
                    const chosen = bibleThemes.find((t) => t.id === e.target.value);
                    if (!chosen) return;
                    void updateBibleTypography({ ...chosen.config });
                    notify(`Tema Alkitab "${chosen.name}" diterapkan.`);
                  }}
                  className="h-7 rounded-lg border border-violet-400/25 bg-[#161034] text-violet-50 px-2 text-xs font-medium max-w-[165px] shrink-0"
                >
                  {bibleThemes.map((t) => (
                    <option key={t.id} value={t.id}>
                      Tema: {t.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Pilih Font Alkitab"
                  value={bTyp?.fontFamily || 'Plus Jakarta Sans'}
                  onChange={(e) => void updateBibleTypography({ fontFamily: e.target.value })}
                  className="h-7 rounded-lg border border-violet-400/25 bg-[#161034] text-violet-50 px-2 text-xs font-medium max-w-[145px] shrink-0"
                >
                  {WORSHIP_FONTS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>

                <div className="inline-flex items-center rounded-lg border border-violet-400/25 bg-[#161034] overflow-hidden shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.max(44, curBiblePx - 6);
                      void updateBibleTypography({
                        sizingMode: 'uniform',
                        autoFitFullScreen: false,
                        lockFontSize: true,
                        fontSize: next,
                        manualFontSize: next,
                      });
                    }}
                    className="h-7 px-2 text-violet-100 hover:bg-violet-500/25 font-bold"
                    title="Perkecil Ukuran Huruf Alkitab"
                  >
                    A-
                  </button>
                  <span className="px-1.5 text-[11px] font-mono tabular-nums text-white min-w-[44px] text-center">
                    {isBibleAutoFit ? 'Penuh' : `${curBiblePx}px`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.min(180, curBiblePx + 6);
                      void updateBibleTypography({
                        sizingMode: 'uniform',
                        autoFitFullScreen: false,
                        lockFontSize: true,
                        fontSize: next,
                        manualFontSize: next,
                      });
                    }}
                    className="h-7 px-2 text-violet-100 hover:bg-violet-500/25 font-bold"
                    title="Perbesar Ukuran Huruf Alkitab"
                  >
                    A+
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (isBibleAutoFit) {
                        void updateBibleTypography({
                          sizingMode: 'uniform',
                          autoFitFullScreen: false,
                          lockFontSize: true,
                          fontSize: curBiblePx,
                          manualFontSize: curBiblePx,
                        });
                      } else {
                        void updateBibleTypography({
                          sizingMode: 'autofit',
                          autoFitFullScreen: true,
                          lockFontSize: bTyp?.lockFontSize !== false,
                          manualFontSize: null,
                          safeAreaPaddingPct: Math.min(bTyp?.safeAreaPaddingPct ?? 5, 5),
                        });
                      }
                    }}
                    className={`h-7 px-2 text-[10px] border-l border-violet-400/25 whitespace-nowrap transition-colors ${
                      isBibleAutoFit
                        ? 'bg-emerald-600/35 text-emerald-100 font-semibold'
                        : 'text-violet-300 hover:bg-violet-500/25'
                    }`}
                  >
                    Paskan Layar
                  </button>
                </div>

                <div className="inline-flex items-center gap-1 px-1.5 h-7 rounded-lg border border-violet-400/25 bg-[#161034] shrink-0">
                  {TEXT_COLOR_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      onClick={() => void updateBibleTypography({ textColor: sw.hex })}
                      title={`Warna Ayat: ${sw.label}`}
                      className={`h-4 w-4 rounded-sm border transition-transform ${
                        (bTyp?.textColor || '#FFFFFF').toUpperCase() === sw.hex
                          ? 'border-violet-400 scale-110 ring-1 ring-violet-400'
                          : 'border-violet-300/40'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={bTyp?.textColor || '#FFFFFF'}
                    onChange={(e) => void updateBibleTypography({ textColor: e.target.value })}
                    aria-label="Warna Teks Ayat Kustom"
                    title="Warna Teks Ayat Kustom"
                    className="h-4 w-5 cursor-pointer bg-transparent border-0 p-0"
                  />
                </div>

                <div className="inline-flex items-center rounded-lg border border-violet-400/25 bg-[#161034] overflow-hidden shrink-0">
                  {(
                    [
                      ['left', AlignLeft, 'Rata Kiri'],
                      ['center', AlignCenter, 'Rata Tengah'],
                      ['right', AlignRight, 'Rata Kanan'],
                    ] as const
                  ).map(([al, Icon, label]) => (
                    <button
                      key={al}
                      type="button"
                      onClick={() => void updateBibleTypography({ textAlign: al })}
                      title={label}
                      className={`h-7 w-7 flex items-center justify-center transition-colors ${
                        (bTyp?.textAlign || 'center') === al
                          ? 'bg-violet-600 text-white'
                          : 'text-violet-200/75 hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  ))}
                </div>

                <div className="inline-flex items-center rounded-lg border border-violet-400/25 bg-[#161034] overflow-hidden text-[11px] shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void updateSettings({
                        ...settings,
                        bible: {
                          ...settings.bible,
                          showVerseNumbers: !settings.bible.showVerseNumbers,
                        },
                      })
                    }
                    className={`h-7 px-2 whitespace-nowrap ${
                      settings.bible.showVerseNumbers
                        ? 'bg-violet-500/30 text-white font-medium'
                        : 'text-violet-300/65'
                    }`}
                  >
                    No. Ayat
                  </button>
                  <button
                    type="button"
                    onClick={() => void updateBibleTypography({ textShadow: !bTyp?.textShadow })}
                    className={`h-7 px-2 border-l border-violet-400/20 whitespace-nowrap ${
                      bTyp?.textShadow ? 'bg-violet-500/30 text-white font-medium' : 'text-violet-300/65'
                    }`}
                  >
                    Shadow
                  </button>
                  <button
                    type="button"
                    onClick={() => void updateBibleTypography({ textOutline: !bTyp?.textOutline })}
                    className={`h-7 px-2 border-l border-violet-400/20 whitespace-nowrap ${
                      bTyp?.textOutline ? 'bg-violet-500/30 text-white font-medium' : 'text-violet-300/65'
                    }`}
                  >
                    Outline
                  </button>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2.5 text-[11px] whitespace-nowrap shrink-0"
                  onClick={() => openSettingsSection('bible_style')}
                >
                  <Pencil className="h-3 w-3" /> Edit Tema Alkitab
                </Button>
              </div>
            );
          }

          if (activeBarCategory === 'schedule' && activeTypItem) {
            const schedTyp: TypographyConfig = {
              ...loadDefaultScheduleTypography(),
              ...(activeTypItem.customTypography || {}),
            };
            const schedPx = schedTyp.manualFontSize || schedTyp.maxFontSize || 84;
            return (
              <div className="px-3 py-2 bg-[#0E0922]/85 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-[11px] font-semibold text-amber-200 whitespace-nowrap pr-1">
                  Pengaturan {getScheduleKindBadge(activeTypItem.type)}
                </span>

                <select
                  value={schedTyp.fontFamily}
                  onChange={(e) => updateSchedulePreviewTypography({ fontFamily: e.target.value })}
                  aria-label="Font Item Schedule"
                  className="h-7 rounded-lg border border-violet-400/25 bg-[#161034] text-violet-50 px-2 text-xs font-medium max-w-[145px] shrink-0"
                >
                  {WORSHIP_FONTS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>

                <div className="inline-flex items-center rounded-lg border border-violet-400/25 bg-[#161034] overflow-hidden shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.max(36, schedPx - 6);
                      updateSchedulePreviewTypography({
                        textScalingMode: 'fixed',
                        autoFitMode: 'fixed',
                        autoFitFullScreen: false,
                        manualFontSize: next,
                        maxFontSize: next,
                        lockFontSize: true,
                      });
                    }}
                    className="h-7 px-2 text-violet-100 hover:bg-violet-500/25 font-bold"
                  >
                    A-
                  </button>
                  <span className="px-1.5 text-[11px] font-mono tabular-nums text-white min-w-[44px] text-center">
                    {schedTyp.autoFitFullScreen ? 'Penuh' : `${schedPx}px`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.min(220, schedPx + 6);
                      updateSchedulePreviewTypography({
                        textScalingMode: 'fixed',
                        autoFitMode: 'fixed',
                        autoFitFullScreen: false,
                        manualFontSize: next,
                        maxFontSize: next,
                        lockFontSize: true,
                      });
                    }}
                    className="h-7 px-2 text-violet-100 hover:bg-violet-500/25 font-bold"
                  >
                    A+
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextFull = !schedTyp.autoFitFullScreen;
                      updateSchedulePreviewTypography({
                        textScalingMode: nextFull ? 'fill' : 'fixed',
                        autoFitMode: nextFull ? 'fit_screen' : 'fixed',
                        autoFitFullScreen: nextFull,
                        lockFontSize: !nextFull,
                        manualFontSize: nextFull ? null : schedPx,
                        maxFontSize: schedPx,
                      });
                    }}
                    className={`h-7 px-2 text-[10px] border-l border-violet-400/25 whitespace-nowrap transition-colors ${
                      schedTyp.autoFitFullScreen
                        ? 'bg-emerald-600/35 text-emerald-100 font-semibold'
                        : 'text-violet-300 hover:bg-violet-500/25'
                    }`}
                  >
                    Penuh
                  </button>
                </div>

                <div className="inline-flex items-center gap-1 px-1.5 h-7 rounded-lg border border-violet-400/25 bg-[#161034] shrink-0">
                  {TEXT_COLOR_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      onClick={() => updateSchedulePreviewTypography({ textColor: sw.hex })}
                      title={`Warna Isi Schedule: ${sw.label}`}
                      className={`h-4 w-4 rounded-sm border transition-transform ${
                        schedTyp.textColor.toUpperCase() === sw.hex
                          ? 'border-violet-400 scale-110 ring-1 ring-violet-400'
                          : 'border-violet-300/40'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={schedTyp.textColor}
                    onChange={(e) => updateSchedulePreviewTypography({ textColor: e.target.value })}
                    aria-label="Warna Teks Schedule Kustom"
                    className="h-4 w-5 cursor-pointer bg-transparent border-0 p-0"
                  />
                </div>

                <div className="inline-flex items-center rounded-lg border border-violet-400/25 bg-[#161034] overflow-hidden shrink-0">
                  {(
                    [
                      ['left', AlignLeft, 'Rata Kiri'],
                      ['center', AlignCenter, 'Rata Tengah'],
                      ['right', AlignRight, 'Rata Kanan'],
                    ] as const
                  ).map(([al, Icon, label]) => (
                    <button
                      key={al}
                      type="button"
                      onClick={() => updateSchedulePreviewTypography({ textAlign: al })}
                      title={label}
                      className={`h-7 w-7 flex items-center justify-center transition-colors ${
                        schedTyp.textAlign === al
                          ? 'bg-violet-600 text-white'
                          : 'text-violet-200/75 hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  ))}
                </div>

                <div className="inline-flex items-center rounded-lg border border-violet-400/25 bg-[#161034] overflow-hidden text-[11px] shrink-0">
                  <button
                    type="button"
                    onClick={() => updateSchedulePreviewTypography({ textShadow: !schedTyp.textShadow })}
                    className={`h-7 px-2 whitespace-nowrap ${
                      schedTyp.textShadow ? 'bg-violet-500/30 text-white font-medium' : 'text-violet-300/65'
                    }`}
                  >
                    Shadow
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSchedulePreviewTypography({ textOutline: !schedTyp.textOutline })}
                    className={`h-7 px-2 border-l border-violet-400/20 whitespace-nowrap ${
                      schedTyp.textOutline ? 'bg-violet-500/30 text-white font-medium' : 'text-violet-300/65'
                    }`}
                  >
                    Outline
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateSchedulePreviewTypography({
                        textBackgroundOpacity: schedTyp.textBackgroundOpacity > 0 ? 0 : 0.48,
                      })
                    }
                    className={`h-7 px-2 border-l border-violet-400/20 whitespace-nowrap ${
                      schedTyp.textBackgroundOpacity > 0
                        ? 'bg-violet-500/30 text-white font-medium'
                        : 'text-violet-300/65'
                    }`}
                  >
                    Kotak
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleEditPlaylistItem(activeTypItem)}
                  className="h-7 px-2.5 rounded-lg border border-violet-400/35 bg-[#161034] hover:bg-violet-600/30 text-violet-100 text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Edit3 className="h-3 w-3" /> Editor Schedule
                </button>

                <button
                  type="button"
                  onClick={() => {
                    saveDefaultScheduleTypography(schedTyp);
                    notify('Gaya ini disimpan sebagai Default Schedule (Tema Default Lagu tidak berubah).');
                  }}
                  className="h-7 px-2.5 rounded-lg border border-emerald-400/35 bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-100 text-[11px] font-medium whitespace-nowrap shrink-0"
                >
                  Simpan Default Schedule
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const reset = resetDefaultScheduleTypography();
                    updateSchedulePreviewTypography(reset);
                    notify('Gaya Schedule dikembalikan ke bawaan Schedule.');
                  }}
                  className="h-7 px-2 rounded-lg border border-amber-400/35 bg-amber-500/15 hover:bg-amber-500/25 text-amber-100 text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3 w-3" /> Reset Schedule
                </button>
              </div>
            );
          }

          if (activeBarCategory === 'media' && activeTypItem) {
            const isPlayable = isPlayableMediaPlaylistItem(activeTypItem);
            const curFit = activeTypItem.mediaFit || activeTypItem.slides?.[0]?.imageFit || 'contain';
            const curLoop = Boolean(activeTypItem.mediaLoop);
            const curRate = typeof activeTypItem.mediaRate === 'number' ? activeTypItem.mediaRate : 1;
            return (
              <div className="px-3 py-2 bg-[#0E0922]/85 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[11px] font-semibold text-emerald-200 whitespace-nowrap pr-1">
                  Pengaturan Media
                </span>

                {isPlayable ? (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        void handleSavePlaylistMedia(
                          { ...activeTypItem, mediaLoop: !curLoop },
                          { sendToPreview: false }
                        )
                      }
                      className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                        curLoop
                          ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-100'
                          : 'border-violet-400/25 bg-[#161034] text-violet-200 hover:text-white'
                      }`}
                    >
                      <Repeat className="h-3 w-3" /> Loop: {curLoop ? 'Aktif' : 'Mati'}
                    </button>

                    <div className="inline-flex items-center gap-1.5 h-7 px-2 rounded-lg border border-violet-400/25 bg-[#161034]">
                      <span className="text-[11px] text-violet-200/75">Kecepatan</span>
                      <select
                        aria-label="Kecepatan Putar Media Toolbar"
                        value={String(curRate)}
                        onChange={(e) =>
                          void handleSavePlaylistMedia(
                            { ...activeTypItem, mediaRate: Number(e.target.value) || 1 },
                            { sendToPreview: false }
                          )
                        }
                        className="bg-transparent text-xs text-white font-mono tabular-nums outline-none"
                      >
                        {[0.5, 0.75, 1, 1.25, 1.5].map((r) => (
                          <option key={r} value={r} className="bg-[#161034]">
                            {r}x
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleEditPlaylistItem(activeTypItem, { mediaFocus: 'lyrics' })}
                      className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                        activeTypItem.companionSongId
                          ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100'
                          : 'border-violet-400/35 bg-violet-600/25 text-violet-100 hover:bg-violet-600/40'
                      }`}
                    >
                      <Music2 className="h-3 w-3" />
                      {activeTypItem.companionSongId
                        ? `Lirik Video: ${activeTypItem.companionSongTitle || 'Terpasang'}`
                        : 'Pasang Lirik Video (Opsional)'}
                    </button>

                    {activeTypItem.companionSongId && (
                      <button
                        type="button"
                        onClick={() => {
                          const url =
                            activeTypItem.backgroundUrl ||
                            activeTypItem.slides?.[0]?.backgroundUrl ||
                            '';
                          const ytId = extractYouTubeVideoId(url || activeTypItem.sourceId || '');
                          const key = ytId
                            ? buildMediaSyncKey('youtube', ytId)
                            : url
                            ? buildMediaSyncKey(
                                activeTypItem.operatorNotes === 'audio' ? 'audio' : 'video',
                                url
                              )
                            : '';
                          if (key) saveMediaSongBinding(key, null);
                          handleSyncPlaylistCompanion(activeTypItem.id, { companionSongId: null });
                          notify('Lirik pendamping dilepas — video kembali ke mode bawaan.');
                        }}
                        className="h-7 px-2 rounded-lg border border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/30 text-rose-100 text-[11px] font-medium whitespace-nowrap"
                      >
                        Putar Video Saja
                      </button>
                    )}
                  </>
                ) : (
                  <div className="inline-flex rounded-lg border border-violet-400/25 bg-[#161034] p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() =>
                        void handleSavePlaylistMedia(
                          {
                            ...activeTypItem,
                            mediaFit: 'contain',
                            slides: activeTypItem.slides.map((sl) => ({ ...sl, imageFit: 'contain' })),
                          },
                          { sendToPreview: false }
                        )
                      }
                      className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap ${
                        curFit === 'contain' ? 'bg-violet-600 text-white' : 'text-violet-200/80'
                      }`}
                    >
                      Utuh (Contain)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleSavePlaylistMedia(
                          {
                            ...activeTypItem,
                            mediaFit: 'cover',
                            slides: activeTypItem.slides.map((sl) => ({ ...sl, imageFit: 'cover' })),
                          },
                          { sendToPreview: false }
                        )
                      }
                      className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap ${
                        curFit === 'cover' ? 'bg-violet-600 text-white' : 'text-violet-200/80'
                      }`}
                    >
                      Penuh Layar (Cover)
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => handleEditPlaylistItem(activeTypItem, { mediaFocus: 'general' })}
                  className="ml-auto h-7 px-2.5 rounded-lg border border-violet-400/35 bg-[#161034] hover:bg-violet-600/30 text-violet-100 text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Edit3 className="h-3 w-3" /> Editor Media
                </button>
              </div>
            );
          }

          return (
          <div className="px-3 py-2 bg-[#0E0922]/85 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[11px] font-semibold text-violet-200 whitespace-nowrap pr-1">
              Pengaturan Lagu
            </span>
            <select
              value={previewState.typography.fontFamily}
              onChange={(e) => updateTypography({ fontFamily: e.target.value })}
              aria-label="Pilih Jenis Font"
              className="h-7 rounded-lg border border-violet-400/25 bg-[#161034] text-violet-50 px-2 text-xs font-medium max-w-[150px] shrink-0"
            >
              {WORSHIP_FONTS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center rounded-lg border border-violet-400/25 bg-[#161034] overflow-hidden shrink-0">
              <button
                type="button"
                onClick={() => adjustFontSize(-6)}
                className="h-7 px-2 text-violet-100 hover:bg-violet-500/25 font-bold"
                title="Perkecil Ukuran Font"
              >
                A-
              </button>
              <span className="px-1.5 text-[11px] font-mono tabular-nums text-white min-w-[44px] text-center">
                {previewState.typography.autoFitFullScreen ? 'Penuh' : `${effectiveFontPx}px`}
              </span>
              <button
                type="button"
                onClick={() => adjustFontSize(6)}
                className="h-7 px-2 text-violet-100 hover:bg-violet-500/25 font-bold"
                title="Perbesar Ukuran Font"
              >
                A+
              </button>
              <button
                type="button"
                onClick={() => {
                  const isFill =
                    previewState.typography.textScalingMode === 'fill' ||
                    Boolean(previewState.typography.autoFitFullScreen);
                  const nextAutoFull = !isFill;
                  const px = previewState.typography.manualFontSize || previewState.typography.maxFontSize || 96;
                  updateTypography({
                    textScalingMode: nextAutoFull ? 'fill' : 'consistent',
                    autoFitFullScreen: nextAutoFull,
                    autoFitScope: nextAutoFull ? 'slide' : 'song',
                    lockFontSize: !nextAutoFull,
                    manualFontSize: nextAutoFull ? null : px,
                    maxFontSize: nextAutoFull ? Math.max(200, px) : px,
                  });
                }}
                className={`h-7 px-2 text-[10px] border-l border-violet-400/25 inline-flex items-center gap-1 transition-colors ${
                  previewState.typography.textScalingMode === 'fill' ||
                  previewState.typography.autoFitFullScreen
                    ? 'bg-emerald-600/35 text-emerald-100 font-semibold'
                    : 'text-violet-300 hover:bg-violet-500/25'
                }`}
                title="Mode Adaptif Pintar: lirik pendek besar optimal, panjang membungkus seimbang"
              >
                Adaptif
              </button>
              <button
                type="button"
                onClick={() => {
                  const isFixed = previewState.typography.textScalingMode === 'fixed';
                  const px = previewState.typography.manualFontSize || previewState.typography.maxFontSize || 96;
                  updateTypography({
                    textScalingMode: isFixed ? 'consistent' : 'fixed',
                    autoFitMode: isFixed ? 'fit_stanza' : 'manual',
                    autoFitFullScreen: false,
                    autoFitScope: isFixed ? 'song' : 'slide',
                    lockFontSize: true,
                    manualFontSize: px,
                    maxFontSize: px,
                  });
                }}
                className={`h-7 px-2 text-[10px] border-l border-violet-400/25 inline-flex items-center gap-1 transition-colors ${
                  previewState.typography.textScalingMode === 'fixed'
                    ? 'bg-fuchsia-600/35 text-fuchsia-100 font-semibold'
                    : 'text-violet-300 hover:bg-violet-500/25'
                }`}
                title="Tukar Mode Konsisten (stabil antar-slide) dan Manual (ukuran exact + pelindung batas layar)"
              >
                {previewState.typography.textScalingMode === 'fixed' ? 'Manual' : 'Konsisten'}
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                updateTypography({
                  fontWeight:
                    previewState.typography.fontWeight >= 800
                      ? 500
                      : previewState.typography.fontWeight >= 700
                      ? 800
                      : 700,
                })
              }
              className={`h-7 px-2 rounded-lg border text-xs font-bold shrink-0 transition-colors ${
                previewState.typography.fontWeight >= 700
                  ? 'border-violet-400/70 bg-violet-600/35 text-white'
                  : 'border-violet-400/25 bg-[#161034] text-violet-200'
              }`}
              title={`Ketebalan Huruf (${previewState.typography.fontWeight})`}
            >
              B
            </button>

            <div className="inline-flex items-center gap-1 px-1.5 h-7 rounded-lg border border-violet-400/25 bg-[#161034] shrink-0">
              {TEXT_COLOR_SWATCHES.map((sw) => (
                <button
                  key={sw.hex}
                  type="button"
                  onClick={() => updateTypography({ textColor: sw.hex })}
                  title={`Warna Teks: ${sw.label}`}
                  className={`h-4 w-4 rounded-sm border transition-transform ${
                    previewState.typography.textColor.toUpperCase() === sw.hex
                      ? 'border-violet-400 scale-110 ring-1 ring-violet-400'
                      : 'border-violet-300/40'
                  }`}
                  style={{ backgroundColor: sw.hex }}
                />
              ))}
              <input
                type="color"
                value={previewState.typography.textColor}
                onChange={(e) => updateTypography({ textColor: e.target.value })}
                aria-label="Pilih warna teks kustom"
                title="Warna Teks Kustom"
                className="h-4 w-5 cursor-pointer bg-transparent border-0 p-0"
              />
            </div>

            <div className="inline-flex items-center rounded-lg border border-violet-400/25 bg-[#161034] overflow-hidden shrink-0">
              {(
                [
                  ['left', AlignLeft, 'Rata Kiri'],
                  ['center', AlignCenter, 'Rata Tengah'],
                  ['right', AlignRight, 'Rata Kanan'],
                ] as const
              ).map(([al, Icon, label]) => (
                <button
                  key={al}
                  type="button"
                  onClick={() => updateTypography({ textAlign: al })}
                  title={label}
                  className={`h-7 w-7 flex items-center justify-center transition-colors ${
                    previewState.typography.textAlign === al
                      ? 'bg-violet-600 text-white'
                      : 'text-violet-200/75 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>

            <div className="inline-flex items-center rounded-lg border border-violet-400/25 bg-[#161034] overflow-hidden text-[11px] shrink-0">
              {(
                [
                  ['top', 'Atas'],
                  ['middle', 'Tengah'],
                  ['bottom', 'Bawah'],
                ] as const
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => updateTypography({ verticalAlign: val })}
                  className={`h-7 px-2 whitespace-nowrap transition-colors ${
                    previewState.typography.verticalAlign === val
                      ? 'bg-violet-600 text-white font-medium'
                      : 'text-violet-200/75 hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center rounded-lg border border-violet-400/25 bg-[#161034] overflow-hidden text-[11px] shrink-0">
              <button
                type="button"
                onClick={() => updateTypography({ textShadow: !previewState.typography.textShadow })}
                className={`h-7 px-2 whitespace-nowrap ${
                  previewState.typography.textShadow
                    ? 'bg-violet-500/30 text-white font-medium'
                    : 'text-violet-300/65'
                }`}
              >
                Shadow
              </button>
              <button
                type="button"
                onClick={() => updateTypography({ textOutline: !previewState.typography.textOutline })}
                className={`h-7 px-2 border-l border-violet-400/20 whitespace-nowrap ${
                  previewState.typography.textOutline
                    ? 'bg-violet-500/30 text-white font-medium'
                    : 'text-violet-300/65'
                }`}
              >
                Outline
              </button>
              <button
                type="button"
                onClick={() =>
                  updateTypography({ textBackgroundOpacity: previewState.typography.textBackgroundOpacity > 0 ? 0 : 0.48 })
                }
                className={`h-7 px-2 border-l border-violet-400/20 whitespace-nowrap ${
                  previewState.typography.textBackgroundOpacity > 0
                    ? 'bg-violet-500/30 text-white font-medium'
                    : 'text-violet-300/65'
                }`}
              >
                Kotak
              </button>
              <button
                type="button"
                onClick={() => updateTypography({ uppercaseLyrics: !previewState.typography.uppercaseLyrics })}
                className={`h-7 px-2 border-l border-violet-400/20 whitespace-nowrap ${
                  previewState.typography.uppercaseLyrics
                    ? 'bg-violet-600 text-white font-semibold'
                    : 'text-violet-200/80'
                }`}
              >
                AA
              </button>
            </div>

            <select
              value={previewState.typography.textEffect || 'none'}
              onChange={(e) => updateTypography({ textEffect: e.target.value as TextEffectStyle })}
              aria-label="Pilih Gaya Efek Teks"
              title="Gaya & Efek Teks Tema"
              className="h-7 rounded-lg border border-violet-400/25 bg-[#161034] text-violet-50 px-2 text-xs font-medium max-w-[145px] shrink-0"
            >
              {TEXT_EFFECT_OPTIONS.map((fx) => (
                <option key={fx.id} value={fx.id}>
                  {fx.label}
                </option>
              ))}
            </select>

            <select
              value={previewState.typography.motionLyricStyle || 'standard'}
              onChange={(e) => updateTypography({ motionLyricStyle: e.target.value as MotionLyricLayout })}
              aria-label="Pilih Gaya Susunan Baris"
              title="Gaya Susunan & Penekanan Teks"
              className="h-7 rounded-lg border border-violet-400/25 bg-[#161034] text-violet-50 px-2 text-xs font-medium max-w-[145px] shrink-0"
            >
              {MOTION_LYRIC_LAYOUT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              value={previewState.typography.textAnimation || 'motion_lyric'}
              onChange={(e) => updateTypography({ textAnimation: e.target.value as TextEntranceAnimation })}
              aria-label="Pilih Animasi Teks Saat Muncul"
              title="Animasi Lirik Saat Muncul"
              className="h-7 rounded-lg border border-violet-400/25 bg-[#161034] text-violet-50 px-2 text-xs font-medium max-w-[155px] shrink-0"
            >
              {TEXT_ANIMATION_OPTIONS.map((anim) => (
                <option key={anim.id} value={anim.id}>
                  {anim.label}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center rounded-lg border border-violet-400/25 bg-[#161034] overflow-hidden text-[11px] shrink-0">
              {(
                [
                  ['single_line', '1 Baris'],
                  ['double_line', '2 Baris'],
                  ['two_words_progressive', '2 Kata Progresif'],
                  ['progressive', 'Progresif'],
                  ['paragraph', 'Paragraf'],
                ] as Array<[LyricsDisplayMode, string]>
              ).map(([m, lbl]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => handleChangeDisplayMode(m)}
                  className={`h-7 px-2.5 whitespace-nowrap shrink-0 transition-colors ${
                    previewState.typography.displayMode === m
                      ? 'bg-violet-600 text-white font-medium'
                      : 'text-violet-200/75 hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={aiStyleBusy}
              onClick={() => void handleAiAutoStyle()}
              className="h-7 px-2.5 rounded-lg border border-violet-400/40 bg-violet-500/20 hover:bg-violet-500/35 text-violet-100 text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
              title="Gunakan Google AI untuk memilih font, ukuran, kontras & latar terbaik secara otomatis"
            >
              <Wand2 className="h-3 w-3" /> {aiStyleBusy ? 'Merapikan...' : 'AI Rapikan'}
            </button>

            {hasTemporaryTypographyOverride && (
              <button
                type="button"
                onClick={() => resetTemporaryTypography({ syncLive: syncFontToLive })}
                className="h-7 px-2 rounded-lg border border-amber-400/35 bg-amber-500/15 hover:bg-amber-500/25 text-amber-100 text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                title="Kembalikan Gaya Teks sementara di Preview & Live ke pengaturan default tema"
              >
                <RotateCcw className="h-3 w-3" /> Reset Tema
              </button>
            )}

            {safeLiveGuardActive ? (
              <div className="ml-auto inline-flex items-center gap-2 shrink-0 pl-2">
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-[10.5px] font-medium text-emerald-200 whitespace-nowrap"
                  title="Pengaturan di bar Gaya Teks hanya bersifat sementara untuk Preview & Live saat ini dan tidak mengubah tema tersimpan"
                >
                  Sementara · Mode Aman
                </span>
                <Button
                  size="sm"
                  variant="live"
                  className="h-7 px-2.5 text-[11px] whitespace-nowrap shrink-0"
                  onClick={() => void pushPreviewStyleToLive()}
                >
                  Kirim Gaya ke Live
                </Button>
              </div>
            ) : (
              <div className="ml-auto inline-flex items-center gap-2 shrink-0 pl-2">
                <span
                  className="hidden xl:inline-flex items-center px-2 py-0.5 rounded-md border border-violet-400/25 bg-violet-500/10 text-[10px] font-medium text-violet-200/85 whitespace-nowrap"
                  title="Pengaturan di bar Gaya Teks hanya berlaku sementara untuk Preview & Live saat ini dan tidak mengubah default tema"
                >
                  Sementara
                </span>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-violet-100 cursor-pointer whitespace-nowrap select-none shrink-0">
                  <input
                    type="checkbox"
                    checked={syncFontToLive}
                    onChange={(e) => setSyncFontToLive(e.target.checked)}
                    className="rounded border-violet-400 accent-violet-500"
                  />
                  Sync Live
                </label>
                {!syncFontToLive && (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-7 px-2.5 text-[11px] whitespace-nowrap shrink-0"
                    onClick={() => {
                      if (liveState.isLiveLocked) {
                        notify('Live Output sedang terkunci (Locked). Buka kunci dengan tombol Locked atau tekan L.');
                        return;
                      }
                      let nextLiveItem =
                        liveState.item && previewState.item?.id === liveState.item.id
                          ? previewState.item
                          : liveState.item;
                      if (
                        nextLiveItem &&
                        nextLiveItem.type === 'song' &&
                        nextLiveItem.rawLyrics?.trim() &&
                        (liveState.typography.displayMode !== previewState.typography.displayMode ||
                          liveState.typography.longTextPolicy !== previewState.typography.longTextPolicy)
                      ) {
                        const reflowed = generateSlidesFromLyrics(
                          nextLiveItem.rawLyrics,
                          previewState.typography.displayMode,
                          previewState.typography.longTextPolicy
                        ).map((sl) => ({
                          ...sl,
                          backgroundType: nextLiveItem!.backgroundType,
                          backgroundUrl: nextLiveItem!.backgroundUrl,
                          motionPreset: nextLiveItem!.motionPreset,
                          motionConfig: nextLiveItem!.motionConfig,
                          customMotionPalette: nextLiveItem!.customMotionPalette,
                          backgroundColor: nextLiveItem!.backgroundColor,
                        }));
                        nextLiveItem = { ...nextLiveItem, slides: reflowed };
                      }
                      void updateLive({
                        typography: previewState.typography,
                        item: nextLiveItem,
                        slideIndex: nextLiveItem
                          ? Math.min(liveState.slideIndex, Math.max(0, nextLiveItem.slides.length - 1))
                          : liveState.slideIndex,
                      });
                      notify('Gaya teks sementara diterapkan ke Live Proyektor (default tema tetap aman).');
                    }}
                  >
                    Terapkan Live
                  </Button>
                )}
              </div>
            )}
          </div>
          );
        })()}

        {/* Inline Lower-Third Live Alert Bar */}
        {alertBarOpen && (
          <div className="px-3 py-2 bg-[#0E0922]/85 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-amber-300 whitespace-nowrap">
              Live Alert Proyektor:
            </span>
            <Input
              value={alertDraft}
              onChange={(e) => setAlertDraft(e.target.value.toUpperCase())}
              placeholder='Contoh: "PEMILIK KENDARAAN B 1234 ABC MOHON MEMINDAHKAN MOBIL" atau "ORANG TUA ANANDA BUDI KE RUANG SEKOLAH MINGGU"'
              className="h-8 flex-1 min-w-[240px] text-xs uppercase"
            />
            <Button
              size="sm"
              variant="live"
              className="h-8 text-xs whitespace-nowrap"
              disabled={!alertDraft.trim()}
              onClick={() => {
                const upperAlert = alertDraft.trim().toUpperCase();
                setAlertDraft(upperAlert);
                void updateLive({ alertMessage: upperAlert, alertVisible: true });
                notify('Live Alert (huruf besar) ditampilkan di bagian bawah proyektor.');
              }}
            >
              Tampilkan Alert
            </Button>
            {liveState.alertVisible && (
              <Button
                size="sm"
                variant="destructive"
                className="h-8 text-xs whitespace-nowrap"
                onClick={() => {
                  void updateLive({ alertVisible: false });
                  notify('Live Alert dimatikan.');
                }}
              >
                Matikan Alert
              </Button>
            )}
            <button
              type="button"
              onClick={() => setAlertBarOpen(false)}
              className="p-1 text-violet-300/70 hover:text-white"
              aria-label="Tutup panel alert"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
      )}

      {/* 2. DRAG-AND-DROP 3-COLUMN LIVE DASHBOARD STUDIO */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-stretch">
        {colOrder.map((colId) => renderMainColumn(colId))}
      </div>

      {/* 3. UNIFIED STUDIO RESOURCE DOCK */}
      <div
        id="gw-resource-dock"
        className="shrink-0 min-h-[380px] md:h-[clamp(420px,50vh,540px)] gw-glass-panel rounded-2xl flex flex-col overflow-hidden"
      >
        <div className="shrink-0 px-3 py-2 border-b border-violet-400/15 bg-[#100A24]/80 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              ['songs', `Lagu (${totalSongCount})`, Music2],
              ['bible', 'Alkitab', BookOpen],
              ['media', 'Media & Tema', Film],
              ['stage_lan', 'Stage HP (LAN)', Tv2],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setScheduleDrawerOpen(false);
                setActiveTab(id);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 h-8 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                activeTab === id
                  ? 'gw-pill-active text-white'
                  : 'text-violet-200/75 hover:text-white hover:bg-violet-500/20'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* TAB 1: SONGS LIBRARY */}
        {activeTab === 'songs' && (
          <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-3 p-3 overflow-hidden">
            <div className="md:col-span-5 flex flex-col min-h-0 gap-2 overflow-hidden">
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="relative flex-1 min-w-[160px]">
                  <Search className="h-3.5 w-3.5 text-violet-300/65 absolute left-3 top-2.5" />
                  <Input
                    value={songQuery}
                    onChange={(e) => setSongQuery(e.target.value)}
                    placeholder="Cari judul atau lirik lagu lokal..."
                    className="pl-8 h-8 rounded-full text-xs"
                  />
                </div>
                <label
                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded-full border border-violet-400/25 bg-[#161034]/85 text-xs text-violet-100 hover:bg-violet-500/25 cursor-pointer shrink-0 whitespace-nowrap"
                  title="Impor 1 atau banyak lagu (.txt, .usr, .cho, .json)"
                >
                  <FileUp className="h-3.5 w-3.5 text-sky-400" /> Impor
                  <input
                    type="file"
                    accept=".txt,.usr,.cho,.json"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      void handleImportSongFiles(e.target.files);
                      e.currentTarget.value = '';
                    }}
                  />
                </label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-full px-2.5 text-xs shrink-0 whitespace-nowrap"
                  onClick={() => void handleExportSongsPack()}
                  title={
                    songSelectionStats.selectedCount > 0
                      ? `Ekspor ${songSelectionStats.selectedCount} lagu terpilih ke JSON`
                      : `Ekspor seluruh ${totalSongCount} lagu ke 1 file JSON`
                  }
                >
                  <Download className="h-3.5 w-3.5 text-emerald-300" />
                  {songSelectionStats.selectedCount > 0
                    ? `Ekspor (${songSelectionStats.selectedCount})`
                    : 'Ekspor Semua'}
                </Button>
                <Button
                  size="sm"
                  className="h-8 rounded-full text-xs shrink-0 whitespace-nowrap"
                  onClick={() => {
                    setSongForm({
                      id: '',
                      title: '',
                      artist: '',
                      category: 'Pujian & Penyembahan',
                      theme: '',
                      notes: '',
                      rawLyrics: '',
                      cues: null,
                    });
                    setSongModalOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> Lagu
                </Button>
              </div>

              {onlineLyricsResult && (
                <div className="rounded-xl border border-sky-400/35 bg-sky-950/35 p-2.5 space-y-2 text-xs">
                  {onlineLyricsResult.candidates && onlineLyricsResult.candidates.length > 0 && (
                    <div className="space-y-1 border-b border-sky-400/20 pb-2">
                      <p className="text-[10px] font-semibold text-sky-200">
                        Pilih Sumber ({onlineLyricsResult.candidates.length} tersedia):
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {(onlineLyricsResult.sourceStatuses && onlineLyricsResult.sourceStatuses.length > 0
                          ? onlineLyricsResult.sourceStatuses.map((st) => ({
                              st,
                              cand: onlineLyricsResult.candidates?.find((c) => c.sourceId === st.sourceId) ?? null,
                            }))
                          : onlineLyricsResult.candidates.map((c) => ({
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
                                key={`ew-src-${st.sourceId}`}
                                className="px-2 py-0.5 rounded-md border border-white/10 bg-black/25 text-[10px] text-violet-300/55"
                              >
                                {st.sourceName} · {st.status === 'skipped' ? 'Nonaktif' : 'Kosong'}
                              </span>
                            );
                          }
                          const active =
                            onlineLyricsResult.sources[0]?.title === cand.sources[0]?.title &&
                            onlineLyricsResult.title === cand.title;
                          return (
                            <button
                              key={`ew-src-${cand.sourceId}`}
                              type="button"
                              onClick={() =>
                                setOnlineLyricsResult((prev) =>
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
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-medium transition-colors cursor-pointer ${
                                active
                                  ? 'border-sky-300 bg-sky-500/30 text-white'
                                  : 'border-sky-400/25 bg-[#0E0922] text-sky-200 hover:border-sky-300/60'
                              }`}
                            >
                              {cand.sourceName}
                              {cand.isOffline ? ' (Offline)' : ''}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-white truncate">
                        {onlineLyricsResult.title}
                      </p>
                      <p className="text-[11px] text-sky-300 truncate">
                        {onlineLyricsResult.artist} · Bebas pengulangan ({onlineLyricsResult.removedDuplicates > 0 ? `${onlineLyricsResult.removedDuplicates} duplikat dibersihkan` : 'rapi'})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOnlineLyricsResult(null)}
                      className="text-violet-300/70 hover:text-white shrink-0"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <pre className="max-h-24 overflow-y-auto whitespace-pre-wrap font-sans text-[11px] leading-relaxed text-violet-100 bg-[#0E0922] rounded-lg p-2 border border-violet-400/20">
                    {onlineLyricsResult.rawLyrics}
                  </pre>
                  {onlineLyricsResult.sources.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 text-[10px] text-violet-300/70">
                      <span>Sumber:</span>
                      {onlineLyricsResult.sources.slice(0, 2).map((src, idx) =>
                        src.url ? (
                          <a
                            key={idx}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sky-300 hover:underline truncate max-w-[170px]"
                          >
                            {src.title}
                          </a>
                        ) : (
                          <span key={idx}>{src.title}</span>
                        )
                      )}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="live"
                      className="h-7 text-[11px] whitespace-nowrap"
                      onClick={() => void handleSaveOnlineLyrics(true)}
                    >
                      <Save className="h-3 w-3" /> Simpan &amp; Preview
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="h-7 text-[11px] whitespace-nowrap"
                      onClick={() => void handleSaveOnlineLyrics(false)}
                    >
                      Simpan ke Daftar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px] whitespace-nowrap"
                      onClick={() => {
                        setSongForm({
                          id: '',
                          title: onlineLyricsResult.title,
                          artist: onlineLyricsResult.artist,
                          category: onlineLyricsResult.category || 'Pujian & Penyembahan',
                          theme: onlineLyricsResult.theme,
                          notes: 'Diambil via AI Pencari Lirik Online',
                          rawLyrics: onlineLyricsResult.rawLyrics,
                          cues: null,
                        });
                        setSongModalOpen(true);
                        setOnlineLyricsResult(null);
                      }}
                    >
                      Edit Dulu
                    </Button>
                  </div>
                </div>
              )}

              {aiSongTip && (
                <div className="rounded-xl border border-violet-400/35 bg-violet-950/35 px-2.5 py-1.5 text-[11px] text-violet-100 flex items-center justify-between gap-2">
                  <span className="min-w-0 break-words">{aiSongTip}</span>
                  <button type="button" onClick={() => setAiSongTip(null)} className="text-violet-300 hover:text-white shrink-0">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Song Count + Multi-Select Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border border-violet-400/15 bg-[#120D2A]/85 text-[11px]">
                <div className="flex items-center gap-2.5">
                  <label className="inline-flex items-center gap-1.5 text-violet-100 cursor-pointer select-none">
                    <input
                      ref={selectAllSongsCheckboxRef}
                      type="checkbox"
                      checked={allVisibleSongsSelected}
                      onChange={toggleSelectAllSongs}
                      disabled={songs.length === 0}
                      className="rounded border-violet-400 accent-violet-500 cursor-pointer"
                    />
                    <span>
                      {songQuery.trim()
                        ? allVisibleSongsSelected
                          ? `Batal Hasil (${songs.length})`
                          : `Pilih Hasil (${songs.length})`
                        : allVisibleSongsSelected
                        ? 'Batal Semua'
                        : 'Pilih Semua'}
                    </span>
                  </label>
                  <span className="px-2 py-0.5 rounded-full bg-violet-500/20 border border-violet-400/30 font-mono text-[10px] font-semibold text-violet-100 tabular-nums">
                    {songQuery.trim()
                      ? `${songs.length} / ${totalSongCount} Lagu`
                      : `Total: ${totalSongCount} Lagu`}
                  </span>
                </div>

                {songSelectionStats.selectedCount > 0 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedSongIds([])}
                      className="text-[11px] text-violet-300/85 hover:text-white cursor-pointer"
                    >
                      Batal ({songSelectionStats.selectedCount})
                    </button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      className="h-6 px-2.5 text-[11px]"
                      onClick={() =>
                        setDeleteConfirmSongs({
                          ids: songSelectionStats.uniqueSelectedIds,
                          label: `${songSelectionStats.selectedCount} lagu terpilih`,
                        })
                      }
                    >
                      <Trash2 className="h-3 w-3" /> Hapus Terpilih ({songSelectionStats.selectedCount})
                    </Button>
                  </div>
                )}
              </div>

              <div
                className="flex-1 min-h-[160px] md:min-h-0 overflow-y-auto space-y-1.5 pr-1"
                onScroll={(e) => {
                  const el = e.currentTarget;
                  if (
                    songVisibleCount < songs.length &&
                    el.scrollHeight - el.scrollTop - el.clientHeight < 220
                  ) {
                    setSongVisibleCount((c) => Math.min(songs.length, c + 80));
                  }
                }}
              >
                {songs.length === 0 ? (
                  <div className="rounded-xl border border-violet-400/15 bg-[#130D2B]/65 p-4 text-center text-xs text-violet-200/70">
                    {songQuery.trim()
                      ? 'Tidak ada lagu yang cocok dengan pencarian.'
                      : 'Daftar lagu kosong. Klik "+ Lagu" atau impor file .txt untuk menambah lagu baru.'}
                  </div>
                ) : (
                  <>
                  {songs.slice(0, songVisibleCount).map((song) => {
                    const isChecked = selectedSongIdSet.has(song.id);
                    return (
                      <div
                        key={song.id}
                        onClick={() => {
                          setSelectedSong(song);
                          setEditingSongInline(false);
                        }}
                        onDoubleClick={() => sendPlaylistItemToPreview(songToPlaylistItem(song), 0)}
                        className={`gw-row-cv rounded-xl px-3 py-2 border cursor-pointer flex items-center justify-between gap-2 transition-colors ${
                          selectedSong?.id === song.id
                            ? 'bg-gradient-to-r from-violet-600/35 to-indigo-600/25 border-violet-400/60'
                            : 'border-violet-400/15 bg-[#130D2B]/75 hover:border-violet-400/40 hover:bg-[#1A133A]/85'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectSong(song.id)}
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Pilih lagu ${song.title}`}
                            className="rounded border-violet-400 accent-violet-500 shrink-0 cursor-pointer"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-white truncate">{song.title}</p>
                            <p className="text-[10px] text-violet-200/65 truncate">
                              {song.artist || 'Jemaat'} · {song.category}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startInlineSongEdit(song);
                            }}
                            className="p-1.5 rounded-lg hover:bg-amber-500/20 text-amber-300"
                            title="Edit Lirik Lagu"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void addToPlaylist(songToPlaylistItem(song));
                            }}
                            className="p-1.5 rounded-lg hover:bg-violet-500/25 text-violet-200 hover:text-white"
                            title="Tambah ke Playlist"
                          >
                            <ListPlus className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              downloadSongExportFile(song.title, exportSingleSongToJson(song), 'json');
                              notify(`Lagu "${song.title}" diekspor ke JSON.`);
                            }}
                            className="p-1.5 rounded-lg hover:bg-emerald-500/20 text-emerald-300/80 hover:text-emerald-200"
                            title={`Ekspor 1 Lagu "${song.title}" (.json)`}
                            aria-label={`Ekspor lagu ${song.title}`}
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteConfirmSongs({ ids: [song.id], label: song.title });
                            }}
                            className="p-1.5 rounded-lg hover:bg-rose-500/20 text-violet-300/75 hover:text-rose-300"
                            title={`Hapus Lagu "${song.title}"`}
                            aria-label={`Hapus lagu ${song.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {songVisibleCount < songs.length && (
                    <div className="pt-1 pb-2 text-center">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px]"
                        onClick={() => setSongVisibleCount((c) => Math.min(songs.length, c + 120))}
                      >
                        Muat Lebih Banyak ({songVisibleCount}/{songs.length} lagu)
                      </Button>
                    </div>
                  )}
                  </>
                )}
              </div>
            </div>

            {/* Selected Song Preview & Direct Inline Lyrics Editor */}
            <div className="md:col-span-7 rounded-xl border border-violet-400/15 bg-[#100A24]/70 p-3 flex flex-col min-h-0 gap-2 overflow-hidden">
              {selectedSong ? (
                editingSongInline ? (
                  <div className="flex-1 min-h-0 overflow-y-auto space-y-2 text-xs pr-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-violet-400/15 pb-2">
                      <p className="font-semibold text-white">
                        Edit Lirik Lagu: {selectedSong.title}
                      </p>
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 text-[11px]"
                          onClick={() => {
                            const extracted = extractManualCuesFromRawLyrics(inlineSongDraft.rawLyrics);
                            const dedup = deduplicateSongLyrics(inlineSongDraft.rawLyrics);
                            setInlineSongDraft((prev) => ({
                              ...prev,
                              rawLyrics: dedup.cleanedLyrics || prev.rawLyrics,
                              cues:
                                extracted.startText || extracted.reffText || extracted.endingText
                                  ? { ...(prev.cues || {}), ...extracted }
                                  : prev.cues,
                            }));
                            notify(
                              dedup.removedSections + dedup.removedLines > 0
                                ? `${dedup.removedSections} seksi & ${dedup.removedLines} baris berulang dihapus.`
                                : 'Lirik sudah bersih tanpa pengulangan.'
                            );
                          }}
                        >
                          Hapus Pengulangan
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 text-[11px]"
                          onClick={() => setEditingSongInline(false)}
                        >
                          Batal
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="live"
                          disabled={savingInlineSong}
                          className="h-7 text-[11px]"
                          onClick={() => void handleSaveInlineSong()}
                        >
                          <Save className="h-3.5 w-3.5" /> {savingInlineSong ? 'Menyimpan...' : 'Simpan Lirik'}
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <Input
                        value={inlineSongDraft.title}
                        onChange={(e) => setInlineSongDraft((p) => ({ ...p, title: e.target.value }))}
                        placeholder="Judul Lagu"
                        className="h-8 text-xs"
                      />
                      <Input
                        value={inlineSongDraft.artist}
                        onChange={(e) => setInlineSongDraft((p) => ({ ...p, artist: e.target.value }))}
                        placeholder="Penyanyi / Tim Pujian"
                        className="h-8 text-xs"
                      />
                      <Input
                        value={inlineSongDraft.category}
                        onChange={(e) => setInlineSongDraft((p) => ({ ...p, category: e.target.value }))}
                        placeholder="Label / Keterangan (Opsional)"
                        className="h-8 text-xs"
                      />
                    </div>

                    <SongCueEditorToolbar
                      rawLyrics={inlineSongDraft.rawLyrics}
                      cues={inlineSongDraft.cues}
                      textareaRef={songInlineLyricsRef}
                      onChangeLyrics={(nextLyrics) =>
                        setInlineSongDraft((p) => ({ ...p, rawLyrics: nextLyrics }))
                      }
                      onChangeCues={(nextCues) =>
                        setInlineSongDraft((p) => ({ ...p, cues: nextCues }))
                      }
                      onNotify={notify}
                    />

                    <Textarea
                      ref={songInlineLyricsRef}
                      rows={7}
                      value={inlineSongDraft.rawLyrics}
                      onChange={(e) => setInlineSongDraft((p) => ({ ...p, rawLyrics: e.target.value }))}
                      placeholder="Ketik lirik atau sisipkan penanda [Awal] / [Reff] / [Ending] (tidak akan tampil di Live)..."
                      className="text-xs font-sans leading-relaxed"
                    />
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-violet-400/15 pb-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">{selectedSong.title}</p>
                        <p className="text-[10px] text-violet-200/70 truncate">
                          {selectedSong.artist || 'Tim Pujian'} · {selectedSong.category}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          onClick={() => sendPlaylistItemToPreview(songToPlaylistItem(selectedSong), 0)}
                        >
                          Preview
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          className="h-7 text-xs"
                          onClick={() => void addToPlaylist(songToPlaylistItem(selectedSong))}
                        >
                          <ListPlus className="h-3.5 w-3.5" /> + Playlist
                        </Button>
                        {activePreviewMedia && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-xs border-emerald-400/50 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25"
                            onClick={() => dispatchAttachSongToPreviewMedia(selectedSong.id)}
                            title="Tambahkan lirik lagu ini tepat di bawah media Preview"
                          >
                            <Music2 className="h-3.5 w-3.5 text-emerald-300" /> + Lirik ke Media
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-xs"
                          disabled={aiCueBusy}
                          onClick={() =>
                            void handleAutoDetectSongCues(
                              selectedSong.id,
                              selectedSong.rawLyrics,
                              selectedSongSlides
                            )
                          }
                          title="Deteksi otomatis Awal (A), Reff (R), dan Ending (E) dengan AI"
                        >
                          <Sparkles className={`h-3.5 w-3.5 text-amber-300 ${aiCueBusy ? 'animate-spin' : ''}`} />
                          AI Cue
                        </Button>
                        {(selectedSong.cues?.startText ||
                          selectedSong.cues?.reffText ||
                          selectedSong.cues?.endingText) && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs text-violet-200 hover:text-white"
                            disabled={savingCueId === selectedSong.id}
                            onClick={() => void handleResetSongCues(selectedSong)}
                            title="Reset penanda manual Awal/Reff/Ending"
                          >
                            <RotateCcw className="h-3 w-3" />
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2.5 text-xs"
                          onClick={() => startInlineSongEdit(selectedSong)}
                          title="Edit Lirik Langsung di Sini"
                        >
                          <Edit3 className="h-3.5 w-3.5" /> Edit Lirik
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-xs"
                          onClick={() => {
                            downloadSongExportFile(selectedSong.title, exportSingleSongToJson(selectedSong), 'json');
                            notify(`Lagu "${selectedSong.title}" diekspor ke JSON.`);
                          }}
                          title="Ekspor 1 lagu ini ke file .json"
                        >
                          <Download className="h-3.5 w-3.5 text-emerald-300" /> .json
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-xs"
                          onClick={() => {
                            downloadSongExportFile(selectedSong.title, exportSingleSongToTxt(selectedSong), 'txt');
                            notify(`Lagu "${selectedSong.title}" diekspor ke TXT.`);
                          }}
                          title="Ekspor 1 lagu ini ke file .txt"
                        >
                          <Download className="h-3.5 w-3.5 text-sky-300" /> .txt
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs text-rose-400 hover:text-rose-300"
                          onClick={() =>
                            setDeleteConfirmSongs({ ids: [selectedSong.id], label: selectedSong.title })
                          }
                          title="Hapus Lagu"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                    <div className="flex-1 min-h-[120px] md:min-h-0 flex flex-col gap-1.5 overflow-y-auto pr-1 select-text">
                      {selectedSongSlides.map((sl, i) => {
                        const anchorNorm = normalizeCueAnchor(sl.lines?.[0] || sl.text);
                        const isManualStart =
                          Boolean(selectedSong.cues?.startText) &&
                          normalizeCueAnchor(selectedSong.cues?.startText) === anchorNorm;
                        const isManualReff =
                          Boolean(selectedSong.cues?.reffText) &&
                          normalizeCueAnchor(selectedSong.cues?.reffText) === anchorNorm;
                        const isManualEnding =
                          Boolean(selectedSong.cues?.endingText) &&
                          normalizeCueAnchor(selectedSong.cues?.endingText) === anchorNorm;
                        const isAutoStart =
                          !isManualStart && selectedSongResolvedCues?.startIndex === i;
                        const isAutoReff =
                          !isManualReff && selectedSongResolvedCues?.reffIndex === i;
                        const isAutoEnding =
                          !isManualEnding && selectedSongResolvedCues?.endingIndex === i;

                        return (
                          <div
                            key={sl.id}
                            className="group w-full text-left rounded-xl border border-violet-400/15 bg-[#150F31]/80 px-2.5 py-1.5 flex items-center gap-2"
                          >
                            <span className="h-4 min-w-[20px] px-1 rounded-full bg-[#22194A] font-mono text-[10px] font-semibold text-violet-200 inline-flex items-center justify-center shrink-0 tabular-nums">
                              {String(i + 1).padStart(2, '0')}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-[11px] font-medium text-violet-50 leading-snug whitespace-pre-line break-words">
                                {previewState.typography.uppercaseLyrics ? sl.text.toUpperCase() : sl.text}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={savingCueId === selectedSong.id}
                                onClick={() => void handleToggleSongSlideCue(selectedSong, 'start', sl, i)}
                                title={
                                  isManualStart
                                    ? 'Tandai Awal Lagu aktif (Klik untuk hapus)'
                                    : 'Tandai sebagai Awal Lagu (Opsional)'
                                }
                                className={`h-5 w-5 rounded-md text-[10px] font-bold border transition-colors ${
                                  isManualStart
                                    ? 'bg-emerald-600 border-emerald-300 text-white'
                                    : isAutoStart
                                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                                    : 'border-violet-400/15 bg-[#1D153F]/70 text-violet-300/45 opacity-70 group-hover:opacity-100 hover:border-emerald-400/50 hover:text-emerald-200'
                                }`}
                              >
                                A
                              </button>
                              <button
                                type="button"
                                disabled={savingCueId === selectedSong.id}
                                onClick={() => void handleToggleSongSlideCue(selectedSong, 'reff', sl, i)}
                                title={
                                  isManualReff
                                    ? 'Tandai Reff / Chorus aktif (Klik untuk hapus)'
                                    : 'Tandai sebagai Reff / Chorus (Opsional)'
                                }
                                className={`h-5 w-5 rounded-md text-[10px] font-bold border transition-colors ${
                                  isManualReff
                                    ? 'bg-amber-500 border-amber-200 text-slate-950'
                                    : isAutoReff
                                    ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                                    : 'border-violet-400/15 bg-[#1D153F]/70 text-violet-300/45 opacity-70 group-hover:opacity-100 hover:border-amber-400/50 hover:text-amber-200'
                                }`}
                              >
                                R
                              </button>
                              <button
                                type="button"
                                disabled={savingCueId === selectedSong.id}
                                onClick={() => void handleToggleSongSlideCue(selectedSong, 'ending', sl, i)}
                                title={
                                  isManualEnding
                                    ? 'Tandai Ending Lagu aktif (Klik untuk hapus)'
                                    : 'Tandai sebagai Ending Lagu (Opsional)'
                                }
                                className={`h-5 w-5 rounded-md text-[10px] font-bold border transition-colors ${
                                  isManualEnding
                                    ? 'bg-rose-600 border-rose-300 text-white'
                                    : isAutoEnding
                                    ? 'bg-rose-500/15 border-rose-400/40 text-rose-200'
                                    : 'border-violet-400/15 bg-[#1D153F]/70 text-violet-300/45 opacity-70 group-hover:opacity-100 hover:border-rose-400/50 hover:text-rose-200'
                                }`}
                              >
                                E
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )
              ) : (
                <p className="text-xs text-violet-200/60 m-auto">Pilih lagu di daftar kiri.</p>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: BIBLE & VOICE SEARCH */}
        {activeTab === 'bible' && (
          <div className="flex-1 min-h-0 flex flex-col p-3 gap-2.5 overflow-hidden">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedVersionId}
                onChange={(e) => {
                  setSelectedVersionId(e.target.value);
                }}
                className="h-8 rounded-lg border border-violet-400/25 bg-[#161034] text-violet-50 px-2.5 text-xs"
              >
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.code} — {v.name}
                  </option>
                ))}
              </select>
              <select
                value={selectedBook}
                onChange={(e) => {
                  setSelectedBook(e.target.value);
                  setSelectedChapter(1);
                  setBibleVerseStart('');
                  setBibleVerseEnd('');
                  setBibleSearchResults(null);
                  setAiBibleSummary(null);
                }}
                className="h-8 rounded-lg border border-violet-400/25 bg-[#161034] text-violet-50 px-2.5 text-xs"
              >
                {BIBLE_BOOKS.map((b) => (
                  <option key={b.number} value={b.nameId}>
                    {b.nameId}
                  </option>
                ))}
              </select>
              <select
                value={selectedChapter}
                onChange={(e) => {
                  setSelectedChapter(Number(e.target.value));
                  setBibleVerseStart('');
                  setBibleVerseEnd('');
                  setBibleSearchResults(null);
                  setAiBibleSummary(null);
                }}
                className="h-8 rounded-lg border border-violet-400/25 bg-[#161034] text-violet-50 px-2.5 text-xs w-24"
              >
                {Array.from({ length: currentBookMeta.chapters }, (_, i) => i + 1).map((ch) => (
                  <option key={ch} value={ch}>
                    Pasal {ch}
                  </option>
                ))}
              </select>
              <div
                className="flex items-center rounded-lg border border-violet-400/25 bg-[#161034] h-8 px-1.5 gap-1 shrink-0"
                title="Rentang Ayat (misal Ayat 1 s/d 10)"
              >
                <span className="text-[10px] font-medium text-violet-300/75 select-none">Ayat</span>
                <input
                  type="number"
                  min={1}
                  max={176}
                  inputMode="numeric"
                  aria-label="Ayat awal"
                  placeholder="1"
                  value={bibleVerseStart}
                  onChange={(e) => {
                    setBibleVerseStart(e.target.value);
                    setBibleSearchResults(null);
                    setAiBibleSummary(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && visibleVerses.length > 0) {
                      e.preventDefault();
                      const { item } = versesToPlaylistItem(visibleVerses);
                      sendPlaylistItemToPreview(item, 0);
                      const v0 = visibleVerses[0];
                      const vLast = visibleVerses[visibleVerses.length - 1];
                      void recordBibleSearchHistory({
                        versionId: selectedVersionId,
                        bookName: v0.bookName,
                        chapter: v0.chapter,
                        verse: v0.verse,
                        queryText:
                          vLast && vLast.verse !== v0.verse
                            ? `${v0.bookName} ${v0.chapter}:${v0.verse}-${vLast.verse}`
                            : `${v0.bookName} ${v0.chapter}:${v0.verse}`,
                        historyType: 'reference',
                        resultCount: visibleVerses.length,
                      });
                    }
                  }}
                  className="w-12 h-6 rounded bg-[#0D0920] border border-violet-400/20 text-center text-xs text-violet-50 font-mono tabular-nums outline-none focus:border-violet-400"
                />
                <span className="text-[11px] text-violet-300/60 select-none">–</span>
                <input
                  type="number"
                  min={1}
                  max={176}
                  inputMode="numeric"
                  aria-label="Ayat akhir"
                  placeholder="10"
                  value={bibleVerseEnd}
                  onChange={(e) => {
                    setBibleVerseEnd(e.target.value);
                    setBibleSearchResults(null);
                    setAiBibleSummary(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && visibleVerses.length > 0) {
                      e.preventDefault();
                      const { item } = versesToPlaylistItem(visibleVerses);
                      sendPlaylistItemToPreview(item, 0);
                      const v0 = visibleVerses[0];
                      const vLast = visibleVerses[visibleVerses.length - 1];
                      void recordBibleSearchHistory({
                        versionId: selectedVersionId,
                        bookName: v0.bookName,
                        chapter: v0.chapter,
                        verse: v0.verse,
                        queryText:
                          vLast && vLast.verse !== v0.verse
                            ? `${v0.bookName} ${v0.chapter}:${v0.verse}-${vLast.verse}`
                            : `${v0.bookName} ${v0.chapter}:${v0.verse}`,
                        historyType: 'reference',
                        resultCount: visibleVerses.length,
                      });
                    }
                  }}
                  className="w-12 h-6 rounded bg-[#0D0920] border border-violet-400/20 text-center text-xs text-violet-50 font-mono tabular-nums outline-none focus:border-violet-400"
                />
              </div>

              <form onSubmit={(e) => void handleSearchBible(e)} className="flex-1 min-w-[220px] flex gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <Search className="h-3.5 w-3.5 text-violet-300/65 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    value={bibleSearchQuery}
                    onChange={(e) => setBibleSearchQuery(e.target.value)}
                    placeholder='Ketik cepat: "yoh 1 1-10", "maz 23", atau kata ayat offline...'
                    className="h-8 pl-8 pr-7 text-xs"
                  />
                  {bibleSearchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setBibleSearchQuery('');
                        setBibleSearchResults(null);
                        setAiBibleSummary(null);
                        setBibleSearchChapterFilter(null);
                      }}
                      aria-label="Bersihkan pencarian ayat"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-violet-300/60 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <Button type="submit" size="sm" variant="secondary" className="h-8 text-xs whitespace-nowrap" disabled={bibleLoading}>
                  {bibleLoading ? 'Mencari...' : 'Cari'}
                </Button>
              </form>

              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs whitespace-nowrap"
                disabled={syncingBook}
                onClick={async () => {
                  setSyncingBook(true);
                  notify(`Menyimpan seluruh kitab ${selectedBook} ke cache offline SQLite...`);
                  try {
                    const res = await api.syncBibleBook(selectedVersionId, selectedBook);
                    notify(`Kitab ${res.bookName} (${res.chaptersSynced}/${res.chaptersTotal} pasal) siap offline!`);
                    const refreshed = await api.getBibleVerses(selectedVersionId, selectedBook, selectedChapter);
                    setVerses(refreshed);
                  } catch (err) {
                    notify(err instanceof Error ? err.message : 'Gagal menyinkronkan kitab');
                  } finally {
                    setSyncingBook(false);
                  }
                }}
                title="Unduh seluruh pasal kitab ini ke SQLite lokal"
              >
                <Download className="h-3.5 w-3.5 text-emerald-400" />
                {syncingBook ? 'Menyimpan...' : 'Simpan Kitab'}
              </Button>
              <Button size="sm" variant="outline" className="h-8 text-xs whitespace-nowrap" onClick={() => setBibleImportOpen(true)}>
                <FileUp className="h-3.5 w-3.5 text-sky-400" /> Impor
              </Button>
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex items-center gap-1.5 rounded-lg border border-violet-400/25 bg-[#161034] px-2 h-8">
                  <Palette className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                  <select
                    aria-label="Pilih Tema Alkitab"
                    value={settings.bibleTypography?.themeId || bibleThemes[0]?.id || ''}
                    onChange={(e) => {
                      const chosen = bibleThemes.find((t) => t.id === e.target.value);
                      if (!chosen) return;
                      void updateBibleTypography({ ...chosen.config });
                      notify(`Tema Alkitab "${chosen.name}" diterapkan.`);
                    }}
                    className="bg-transparent text-violet-50 text-xs outline-none cursor-pointer max-w-[175px]"
                  >
                    {bibleThemes.map((t) => (
                      <option key={t.id} value={t.id} className="bg-[#161034]">
                        Tema: {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 px-2.5 text-xs whitespace-nowrap"
                  onClick={() => openSettingsSection('bible_style')}
                  title="Edit atau buat tema Alkitab dan atur ukuran huruf penuh layar"
                >
                  <Pencil className="h-3 w-3 text-violet-300" /> Edit Tema
                </Button>

                <button
                  type="button"
                  onClick={() => {
                    const currentlyAutofit =
                      settings.bibleTypography?.sizingMode === 'autofit' ||
                      Boolean(settings.bibleTypography?.autoFitFullScreen);
                    if (currentlyAutofit) {
                      const sz = Math.max(88, settings.bibleTypography?.fontSize || 96);
                      void updateBibleTypography({
                        sizingMode: 'uniform',
                        autoFitFullScreen: false,
                        lockFontSize: true,
                        fontSize: sz,
                        manualFontSize: sz,
                      });
                      notify(`Ukuran Alkitab konsisten (${sz}px).`);
                    } else {
                      void updateBibleTypography({
                        sizingMode: 'autofit',
                        autoFitFullScreen: true,
                        lockFontSize: settings.bibleTypography?.lockFontSize !== false,
                        manualFontSize: null,
                        safeAreaPaddingPct: Math.min(settings.bibleTypography?.safeAreaPaddingPct ?? 5, 5),
                      });
                      notify('Huruf Alkitab diatur otomatis memenuhi layar penuh.');
                    }
                  }}
                  title="Paskan ukuran huruf ayat agar memenuhi layar secara konsisten"
                  className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    settings.bibleTypography?.sizingMode === 'autofit' ||
                    settings.bibleTypography?.autoFitFullScreen
                      ? 'border-violet-400 bg-violet-600/35 text-white'
                      : 'border-violet-400/25 bg-[#161034] text-violet-200 hover:text-white'
                  }`}
                >
                  <Maximize2 className="h-3 w-3" /> Paskan Layar
                </button>

                <div className="inline-flex items-center rounded-lg border border-violet-400/25 bg-[#161034] h-8 overflow-hidden">
                  <button
                    type="button"
                    aria-label="Perkecil font Alkitab"
                    onClick={() => {
                      const cur = settings.bibleTypography?.fontSize || 96;
                      const next = Math.max(44, cur - 8);
                      void updateBibleTypography({
                        sizingMode: 'uniform',
                        autoFitFullScreen: false,
                        lockFontSize: true,
                        fontSize: next,
                        manualFontSize: next,
                      });
                    }}
                    className="h-full px-2 text-xs font-semibold text-violet-200 hover:text-white hover:bg-violet-500/20 cursor-pointer"
                  >
                    A-
                  </button>
                  <span className="px-1.5 text-[11px] font-mono tabular-nums text-violet-200/80 border-x border-violet-400/15">
                    {settings.bibleTypography?.sizingMode === 'autofit' ||
                    settings.bibleTypography?.autoFitFullScreen
                      ? 'Full'
                      : `${settings.bibleTypography?.fontSize || 96}px`}
                  </span>
                  <button
                    type="button"
                    aria-label="Perbesar font Alkitab"
                    onClick={() => {
                      const cur = settings.bibleTypography?.fontSize || 96;
                      const next = Math.min(180, cur + 8);
                      void updateBibleTypography({
                        sizingMode: 'uniform',
                        autoFitFullScreen: false,
                        lockFontSize: true,
                        fontSize: next,
                        manualFontSize: next,
                      });
                    }}
                    className="h-full px-2 text-xs font-semibold text-violet-200 hover:text-white hover:bg-violet-500/20 cursor-pointer"
                  >
                    A+
                  </button>
                </div>
              </div>
            </div>

            {parsedBibleQuickRef && (
              <div className="rounded-xl border border-violet-400/35 bg-violet-950/35 px-3 py-1.5 text-xs text-violet-100 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Terbaca cepat:{' '}
                  <strong className="font-semibold text-violet-200">
                    {parsedBibleQuickRef.verbose}
                  </strong>
                  {bibleLoading ? ' · Memuat...' : ' · Tekan Enter untuk kirim ke Preview'}
                </span>
                {allSearchOrChapterVerses.length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-6 px-2 text-[10px] whitespace-nowrap"
                    onClick={() => {
                      const { item } = versesToPlaylistItem(allSearchOrChapterVerses);
                      sendPlaylistItemToPreview(item, 0);
                      const v0 = allSearchOrChapterVerses[0];
                      if (v0) {
                        void recordBibleSearchHistory({
                          versionId: selectedVersionId,
                          bookName: v0.bookName,
                          chapter: v0.chapter,
                          verse: v0.verse,
                          queryText: bibleSearchQuery.trim() || parsedBibleQuickRef.verbose,
                          historyType: 'reference',
                          resultCount: allSearchOrChapterVerses.length,
                        });
                      }
                    }}
                  >
                    Preview {parsedBibleQuickRef.verbose}
                  </Button>
                )}
              </div>
            )}

            {(aiBibleSummary || bibleSearchResults || hasVerseRangeFilter) && (
              <div className="rounded-xl border border-sky-400/35 bg-sky-950/30 px-3 py-2 text-xs text-sky-100 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">
                    {aiBibleSummary ||
                      (hasVerseRangeFilter
                        ? `${selectedBook} Pasal ${selectedChapter} Ayat ${
                            verseStartNum > 0 && verseEndNum > 0
                              ? `${Math.min(verseStartNum, verseEndNum)}-${Math.max(verseStartNum, verseEndNum)}`
                              : verseStartNum > 0
                              ? verseStartNum
                              : `1-${verseEndNum}`
                          } (${visibleVerses.length} ayat)`
                        : `Hasil pencarian (${visibleVerses.length} ayat)`)}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {visibleVerses.length > 0 && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-6 px-2 text-[10px] whitespace-nowrap"
                          onClick={() => {
                            const { item } = versesToPlaylistItem(visibleVerses);
                            sendPlaylistItemToPreview(item, 0);
                          }}
                        >
                          Preview Semua
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          className="h-6 px-2 text-[10px] whitespace-nowrap"
                          onClick={() => {
                            const { item } = versesToPlaylistItem(visibleVerses);
                            void addToPlaylist(item);
                          }}
                        >
                          + Playlist
                        </Button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setBibleVerseStart('');
                        setBibleVerseEnd('');
                        setBibleSearchResults(null);
                        setBibleSearchChapterFilter(null);
                        setAiBibleSummary(null);
                      }}
                      className="text-[11px] text-violet-200 hover:text-white px-1.5"
                    >
                      Reset
                    </button>
                  </div>
                </div>

                {searchResultChapters.length > 1 && (
                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pt-0.5">
                    <span className="text-[10px] text-violet-200/70 mr-1 shrink-0">Lompat Pasal:</span>
                    <button
                      type="button"
                      onClick={() => setBibleSearchChapterFilter(null)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-medium whitespace-nowrap ${
                        bibleSearchChapterFilter === null
                          ? 'bg-violet-600 text-white'
                          : 'bg-[#161034] text-violet-200 border border-violet-400/20'
                      }`}
                    >
                      Semua ({bibleSearchResults?.length || 0})
                    </button>
                    {searchResultChapters.map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => setBibleSearchChapterFilter(ch)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-medium whitespace-nowrap ${
                          bibleSearchChapterFilter === ch
                            ? 'bg-violet-600 text-white'
                            : 'bg-[#161034] text-violet-200 border border-violet-400/20'
                        }`}
                      >
                        Ps {ch}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-2.5 overflow-hidden">
              <div className="md:col-span-8 min-h-[140px] md:min-h-0 overflow-y-auto space-y-1.5 pr-1">
                {visibleVerses.map((v) => (
                  <div
                    key={`${v.versionId}-${v.id}`}
                    onClick={() => {
                      const { item, startIndex } = versesToPlaylistItem(visibleVerses, v.id);
                      sendPlaylistItemToPreview(item, startIndex);
                      if (bibleSearchQuery.trim()) {
                        void recordBibleSearchHistory({
                          versionId: selectedVersionId,
                          bookName: v.bookName,
                          chapter: v.chapter,
                          verse: v.verse,
                          queryText: bibleSearchQuery.trim(),
                          historyType: parsedBibleQuickRef ? 'reference' : 'search',
                          resultCount: visibleVerses.length,
                        });
                      }
                    }}
                    className="rounded-xl border border-violet-400/15 bg-[#130D2B]/75 hover:border-violet-400/50 cursor-pointer p-2.5 flex items-start justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0">
                      <span className="text-[11px] font-semibold text-violet-300 tabular-nums">
                        {v.bookName} {v.chapter}:{v.verse} ({v.versionCode || 'TB'})
                      </span>
                      <p className="text-xs text-violet-50 mt-0.5 leading-relaxed">{v.text}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-6 px-2 text-[10px]"
                        onClick={() => {
                          const { item, startIndex } = versesToPlaylistItem(visibleVerses, v.id);
                          sendPlaylistItemToPreview(item, startIndex);
                          if (bibleSearchQuery.trim()) {
                            void recordBibleSearchHistory({
                              versionId: selectedVersionId,
                              bookName: v.bookName,
                              chapter: v.chapter,
                              verse: v.verse,
                              queryText: bibleSearchQuery.trim(),
                              historyType: parsedBibleQuickRef ? 'reference' : 'search',
                              resultCount: visibleVerses.length,
                            });
                          }
                        }}
                      >
                        Preview
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-6 px-2 text-[10px]"
                        onClick={() => {
                          const { item } = versesToPlaylistItem([v]);
                          void addToPlaylist(item);
                        }}
                      >
                        + Playlist
                      </Button>
                      <button
                        type="button"
                        onClick={async () => {
                          const cmp = await api.compareBibleVerse(v.bookName, v.chapter, v.verse);
                          setCompareVerses(cmp);
                        }}
                        className="p-1 text-violet-300/70 hover:text-sky-400"
                        title="Bandingkan Terjemahan"
                      >
                        <Columns2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.addBibleBookmark({
                            versionId: v.versionId,
                            bookName: v.bookName,
                            chapter: v.chapter,
                            verse: v.verse,
                            highlightColor: '#8b5cf6',
                            note: 'Bookmark konsol',
                          });
                          setBookmarks(await api.getBibleBookmarks());
                          notify('Bookmark disimpan.');
                        }}
                        className="p-1 text-violet-300/70 hover:text-violet-200"
                        title="Bookmark Ayat"
                      >
                        <Bookmark className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                {bibleLoading && visibleVerses.length === 0 && (
                  <p className="text-xs text-violet-300 py-6 text-center">
                    Mengambil pasal {selectedBook} {selectedChapter} dari Alkitab API (TB) &amp; menyimpan ke cache offline...
                  </p>
                )}
                {!bibleLoading && visibleVerses.length === 0 && (
                  <p className="text-xs text-violet-200/60 py-6 text-center">
                    Belum ada ayat untuk pasal/pencarian ini. Gunakan pencarian cepat (mis. &quot;Mazmur 23:1-6&quot;) atau Impor Alkitab.
                  </p>
                )}
              </div>

              <div className="md:col-span-4 rounded-xl border border-violet-400/15 bg-[#100A24]/70 p-2.5 min-h-[120px] md:min-h-0 overflow-y-auto space-y-2">
                {compareVerses.length > 0 ? (
                  <>
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-semibold text-sky-300">Perbandingan Versi</p>
                      <button
                        type="button"
                        onClick={() => setCompareVerses([])}
                        className="text-[10px] text-violet-300 hover:text-white"
                      >
                        Tutup
                      </button>
                    </div>
                    {compareVerses.map((c) => (
                      <div key={c.id} className="text-xs border-b border-violet-400/15 pb-1.5">
                        <span className="font-semibold text-violet-300">{c.versionCode}: </span>
                        <span className="text-violet-100">{c.text}</span>
                      </div>
                    ))}
                  </>
                ) : (
                  <>
                    <p className="text-[11px] font-semibold text-violet-300">
                      Bookmark Ayat ({bookmarks.length})
                    </p>
                    {bookmarks.slice(0, 6).map((b) => (
                      <div
                        key={b.id}
                        className="text-xs border-b border-violet-400/15 pb-1.5 flex items-center justify-between gap-2"
                      >
                        <span className="text-violet-100 truncate">
                          {b.bookName} {b.chapter}:{b.verse}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBook(b.bookName);
                            setSelectedChapter(b.chapter);
                            setBibleSearchResults(null);
                          }}
                          className="text-[10px] text-violet-300 hover:text-white hover:underline"
                        >
                          Buka
                        </button>
                      </div>
                    ))}

                    <div className="pt-2 border-t border-violet-400/15 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-semibold text-violet-300 flex items-center gap-1.5">
                          <History className="h-3 w-3" /> Riwayat Pencarian ({bibleHistory.length})
                        </p>
                        {bibleHistory.length > 0 && (
                          <button
                            type="button"
                            onClick={async () => {
                              await api.clearBibleHistory();
                              setBibleHistory([]);
                              notify('Semua riwayat pencarian ayat dihapus.');
                            }}
                            className="text-[10px] text-rose-400 hover:text-rose-300 whitespace-nowrap"
                          >
                            Hapus Semua
                          </button>
                        )}
                      </div>
                      {bibleHistory.length === 0 ? (
                        <p className="text-[10px] text-violet-200/55">
                          Riwayat pencarian kata atau referensi ayat akan muncul di sini dan dapat dihapus kapan saja.
                        </p>
                      ) : (
                        <div className="space-y-1 max-h-40 overflow-y-auto pr-0.5">
                          {bibleHistory.slice(0, 15).map((h) => (
                            <div
                              key={h.id}
                              className="flex items-center justify-between gap-1.5 rounded-lg border border-violet-400/15 bg-[#150E2F]/70 hover:border-violet-400/40 px-2 py-1 text-[11px]"
                            >
                              <button
                                type="button"
                                onClick={async () => {
                                  setSelectedVersionId(h.versionId || 'tb-id');
                                  if (h.queryText) {
                                    setBibleSearchQuery(h.queryText);
                                    const res = await api.searchBible(h.queryText, h.versionId || selectedVersionId);
                                    setBibleSearchResults(res);
                                    setAiBibleSummary(
                                      res.length > 0
                                        ? `Riwayat "${h.queryText}" · ${res.length} ayat`
                                        : `Tidak ditemukan ayat untuk "${h.queryText}".`
                                    );
                                    if (res[0]) {
                                      setSelectedBook(res[0].bookName);
                                      setSelectedChapter(res[0].chapter);
                                      const { item } = versesToPlaylistItem(res);
                                      sendPlaylistItemToPreview(item, 0);
                                    }
                                  } else {
                                    setBibleSearchQuery('');
                                    setBibleSearchResults(null);
                                    setSelectedBook(h.bookName);
                                    setSelectedChapter(h.chapter);
                                  }
                                }}
                                className="flex-1 min-w-0 text-left flex items-center justify-between gap-2 cursor-pointer"
                              >
                                <span className="text-violet-100 truncate font-medium">
                                  {h.queryText || `${h.bookName} ${h.chapter}:${h.verse}`}
                                </span>
                                {typeof h.resultCount === 'number' && (
                                  <span className="text-[10px] text-violet-300/70 tabular-nums shrink-0">
                                    {h.resultCount} ayat
                                  </span>
                                )}
                              </button>
                              <button
                                type="button"
                                aria-label={`Hapus riwayat ${h.queryText || h.bookName}`}
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  await api.deleteBibleHistoryItem(h.id);
                                  setBibleHistory((prev) => prev.filter((item) => item.id !== h.id));
                                }}
                                className="p-0.5 text-violet-300/60 hover:text-rose-400 shrink-0 cursor-pointer"
                                title="Hapus riwayat ini"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: MEDIA, TEMA & MOTION LYRIC */}
        {activeTab === 'media' && (
          <div className="flex-1 min-h-0 flex flex-col p-3 gap-2.5 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="inline-flex items-center rounded-full border border-violet-400/20 bg-[#100A24]/90 p-0.5 gap-0.5">
                <button
                  type="button"
                  onClick={() => setMediaSubTab('themes')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                    mediaSubTab === 'themes'
                      ? 'bg-violet-600 text-white'
                      : 'text-violet-200/80 hover:text-white'
                  }`}
                >
                  <Palette className="h-3.5 w-3.5" />
                  Tema &amp; Motion Lyric ({themes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMediaSubTab('files')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                    mediaSubTab === 'files'
                      ? 'bg-violet-600 text-white'
                      : 'text-violet-200/80 hover:text-white'
                  }`}
                >
                  <Film className="h-3.5 w-3.5" />
                  Gambar, Video &amp; Audio ({combinedMediaTabItems.length})
                </button>
              </div>

              {mediaSubTab === 'themes' ? (
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <input
                    ref={themeImportInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      void file
                        .text()
                        .then(async (raw) => {
                          const imported = parseImportedThemesJson(raw);
                          await saveImportedThemes(imported);
                          notify(`${imported.length} tema & gaya Motion Lyric berhasil diimpor.`);
                        })
                        .catch((err) => {
                          notify(
                            err instanceof Error ? err.message : 'File JSON tema tidak valid.'
                          );
                        });
                    }}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 px-3 text-xs whitespace-nowrap border-violet-400/40 bg-violet-600/20 hover:bg-violet-600/35 text-violet-100"
                    onClick={() => setAiThemeStudioOpen(true)}
                    title="Buat tema Motion Lyric unik 100% offline & bebas efek glow"
                  >
                    <Wand2 className="h-3.5 w-3.5" /> Generator Tema Motion
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 px-2.5 text-xs whitespace-nowrap"
                    onClick={() => themeImportInputRef.current?.click()}
                    title="Impor tema atau paket tema (.json)"
                  >
                    <Upload className="h-3.5 w-3.5" /> Impor Tema
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 px-2.5 text-xs whitespace-nowrap"
                    onClick={() => {
                      downloadThemeJsonFile(
                        'gendev-worship-themes',
                        exportThemesPackToJson(themes)
                      );
                      notify(`${themes.length} tema & gaya Motion Lyric diekspor ke JSON.`);
                    }}
                    title="Ekspor seluruh tema & gaya Motion Lyric ke satu file JSON"
                  >
                    <Download className="h-3.5 w-3.5" /> Ekspor Semua
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="live"
                    className="h-8 px-3.5 text-xs whitespace-nowrap"
                    onClick={() => {
                      setEditingTheme(null);
                      setThemeEditorOpen(true);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" /> Buat Tema Sendiri
                  </Button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    value={mediaQuery}
                    onChange={(e) => setMediaQuery(e.target.value)}
                    placeholder="Cari latar / video / audio..."
                    className="h-8 w-44 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handlePickMediaFolderClick()}
                    className="h-8 px-2.5 text-xs whitespace-nowrap"
                  >
                    <FolderPlus className="h-3.5 w-3.5" /> Pilih Folder
                  </Button>
                  <input
                    ref={folderFallbackInputRef}
                    type="file"
                    multiple
                    {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
                    accept="image/*,video/*,audio/*,.mkv,.flac,.mov,.avi"
                    onChange={(e) => {
                      const files = e.target.files;
                      if (files && files.length > 0) {
                        pendingAutoSelectFolderRef.current = true;
                        void importFolderFileList(files);
                      } else {
                        pendingAutoSelectFolderRef.current = false;
                      }
                      e.currentTarget.value = '';
                    }}
                    className="hidden"
                  />
                  <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 text-white text-xs font-medium cursor-pointer hover:brightness-110 whitespace-nowrap transition-all">
                    <Upload className="h-3.5 w-3.5" /> {uploadingMedia ? 'Menyimpan...' : 'Impor Media'}
                    <input
                      type="file"
                      accept="image/*,video/*,audio/*,.mkv,.flac,.mov,.avi"
                      onChange={handleMediaUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              )}
            </div>

            {mediaSubTab === 'themes' ? (
              <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
                {/* Filter & Pencarian Tema Motion Lyric */}
                <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        ['all', `Semua (${themes.length})`],
                        ['motion', 'Motion Lyric'],
                        ['image', 'Gambar'],
                        ['video', 'Video'],
                        ['custom', 'Kustom / Offline'],
                      ] as const
                    ).map(([fid, label]) => (
                      <button
                        key={fid}
                        type="button"
                        onClick={() => setThemeFilter(fid)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                          themeFilter === fid
                            ? 'bg-violet-600 text-white'
                            : 'bg-[#171134] text-violet-200/80 hover:text-white border border-violet-400/15'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="relative w-full sm:w-56">
                    <Search className="h-3.5 w-3.5 text-violet-300/65 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      value={themeSearchQuery}
                      onChange={(e) => setThemeSearchQuery(e.target.value)}
                      placeholder="Cari nama tema, font, animasi..."
                      className="h-7 pl-8 pr-7 text-xs rounded-full"
                    />
                    {themeSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setThemeSearchQuery('')}
                        aria-label="Hapus pencarian tema"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-violet-300/60 hover:text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Scrollable Wrapper + Progressive Gallery Windowing */}
                <div
                  className="flex-1 min-h-0 overflow-y-auto pr-1"
                  onScroll={(e) => {
                    const el = e.currentTarget;
                    if (
                      themeVisibleCount < themes.length &&
                      el.scrollHeight - el.scrollTop - el.clientHeight < 300
                    ) {
                      setThemeVisibleCount((c) => Math.min(themes.length, c + 20));
                    }
                  }}
                >
                  {(() => {
                    const q = themeSearchQuery.trim().toLowerCase();
                    const visibleThemes = sortWorshipThemesForGallery(
                      themes.filter((t) => {
                        if (themeFilter === 'motion' && t.backgroundType !== 'motion') return false;
                        if (themeFilter === 'image' && t.backgroundType !== 'image') return false;
                        if (themeFilter === 'video' && t.backgroundType !== 'video') return false;
                        if (themeFilter === 'custom' && t.isBuiltIn && !t.createdByEmail) return false;
                        if (!q) return true;
                        const haystack = [
                          t.name,
                          t.description,
                          t.typography.fontFamily,
                          t.typography.textAnimation || '',
                          t.motionPreset || '',
                          t.createdByEmail || '',
                        ]
                          .join(' ')
                          .toLowerCase();
                        return haystack.includes(q);
                      }),
                      settings.defaultThemeId
                    );

                    if (visibleThemes.length === 0) {
                      return (
                        <div className="rounded-xl border border-violet-400/20 bg-[#140E2C]/60 py-10 text-center space-y-2">
                          <p className="text-xs text-violet-200/75">
                            Tidak ada tema yang cocok dengan filter ini.
                          </p>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setThemeFilter('all');
                              setThemeSearchQuery('');
                            }}
                          >
                            Tampilkan Semua Tema
                          </Button>
                        </div>
                      );
                    }

                    const renderedThemes = visibleThemes.slice(0, themeVisibleCount);

                    return (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 pb-2">
                          {renderedThemes.map((t) => {
                            const isDefault = defaultTheme?.id === t.id;
                            const isPreviewActive = previewState.item?.themeId === t.id;
                            const isOverriddenBuiltIn = Boolean(
                              t.isBuiltIn && settings.customThemes?.some((c) => c.id === t.id)
                            );

                            return (
                              <ThemeGalleryCard
                                key={t.id}
                                theme={t}
                                isDefault={isDefault}
                                isPreviewActive={isPreviewActive}
                                isOverriddenBuiltIn={isOverriddenBuiltIn}
                                lowSpecMode={Boolean(settings.general?.lowSpecMode)}
                                onApply={handleThemeCardApply}
                                onSetDefault={handleThemeCardSetDefault}
                                onPickPlaylist={handleOpenThemePlaylistPicker}
                                onDragThemeStart={handleThemeDragStart}
                                onDragThemeEnd={handleThemeDragEnd}
                                onEdit={handleThemeCardEdit}
                                onDuplicate={handleThemeCardDuplicate}
                                onExport={handleThemeCardExport}
                                onResetBuiltIn={handleThemeCardReset}
                                onDelete={handleThemeCardDelete}
                              />
                            );
                          })}
                        </div>
                        {renderedThemes.length < visibleThemes.length && (
                          <div className="py-2 text-center">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              onClick={() => setThemeVisibleCount((c) => Math.min(visibleThemes.length, c + 24))}
                            >
                              Tampilkan Tema Lainnya ({renderedThemes.length}/{visibleThemes.length})
                            </Button>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>
            ) : (
              <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {MEDIA_CATEGORIES.map((cat) => {
                    const isActiveCat = !selectedMediaFolderId && mediaCat === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setSelectedMediaFolderId(null);
                          setMediaCat(cat);
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                          isActiveCat
                            ? 'bg-violet-600 text-white'
                            : 'bg-[#171134] text-violet-200/80 hover:text-white'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}

                  {folderSources.length > 0 && (
                    <>
                      <span
                        aria-hidden="true"
                        className="h-4 w-px bg-violet-400/25 mx-0.5 shrink-0"
                      />
                      {folderSources.map((src) => {
                        const isSelectedFolder = selectedMediaFolderId === src.id;
                        const folderItemCount = folderMediaEntries.filter(
                          (e) => e.folderId === src.id || e.folderLabel === src.name
                        ).length;
                        const displayCount = folderItemCount > 0 ? folderItemCount : src.count;
                        return (
                          <div
                            key={src.id}
                            data-folder-filter-id={src.id}
                            className={`inline-flex items-center gap-1 pl-2.5 pr-1.5 py-0.5 rounded-full border text-[11px] transition-all ${
                              isSelectedFolder
                                ? 'bg-emerald-600 border-emerald-300/80 text-white'
                                : 'border-emerald-400/35 bg-emerald-500/10 text-emerald-100 hover:bg-emerald-500/20 hover:border-emerald-300/60'
                            }`}
                          >
                            <button
                              type="button"
                              aria-pressed={isSelectedFolder}
                              onClick={() =>
                                setSelectedMediaFolderId((prev) =>
                                  prev === src.id ? null : src.id
                                )
                              }
                              title={
                                isSelectedFolder
                                  ? `Filter folder "${src.name}" aktif — klik lagi untuk tampilkan semua media`
                                  : `Klik untuk menampilkan hanya isi folder "${src.name}"`
                              }
                              className="inline-flex items-center gap-1.5 py-0.5 cursor-pointer font-medium"
                            >
                              <FolderOpen
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  isSelectedFolder ? 'text-white' : 'text-emerald-300'
                                }`}
                              />
                              <span className="max-w-[160px] truncate">{src.name}</span>
                              <span
                                className={`tabular-nums text-[10px] ${
                                  isSelectedFolder ? 'text-emerald-100' : 'text-emerald-200/75'
                                }`}
                              >
                                ({displayCount})
                              </span>
                            </button>
                            {src.permissionState === 'prompt' && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void grantFolderPermission(src.id);
                                }}
                                className="px-1.5 py-0.5 rounded-full bg-amber-500/25 text-amber-100 hover:bg-amber-500/45 text-[10px] font-semibold cursor-pointer"
                                title="Berikan izin baca ulang folder"
                              >
                                Pulihkan
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (selectedMediaFolderId === src.id) {
                                  setSelectedMediaFolderId(null);
                                }
                                void removeFolderSource(src.id);
                              }}
                              className={`p-0.5 rounded-full transition-colors cursor-pointer ${
                                isSelectedFolder
                                  ? 'text-emerald-100/80 hover:text-white hover:bg-black/20'
                                  : 'text-emerald-200/70 hover:text-rose-300 hover:bg-black/20'
                              }`}
                              title={`Hapus folder "${src.name}"`}
                              aria-label={`Hapus folder ${src.name}`}
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        );
                      })}
                    </>
                  )}
                </div>

                {/* Scrollable Wrapper + Uncompressed Media Grid Cards */}
                <div className="flex-1 min-h-[180px] md:min-h-0 overflow-y-auto pr-1">
                  {combinedMediaTabItems.length === 0 ? (
                    <div className="rounded-xl border border-violet-400/20 bg-[#140E2C]/65 py-10 px-4 text-center space-y-2.5">
                      <p className="text-xs text-violet-200/80">
                        {selectedMediaFolderId
                          ? `Tidak ada media yang cocok di folder "${
                              folderSources.find((f) => f.id === selectedMediaFolderId)?.name || 'terpilih'
                            }".`
                          : 'Tidak ada media yang cocok dengan filter ini.'}
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelectedMediaFolderId(null);
                          setMediaCat('Semua');
                          setMediaQuery('');
                        }}
                      >
                        Tampilkan Semua Media
                      </Button>
                    </div>
                  ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 pb-2 items-start">
                    {combinedMediaTabItems.map((m) => {
                      const isFolderEntry = m.id.startsWith('folder-');
                      return (
                        <div
                          key={m.id}
                          className="shrink-0 rounded-xl border border-violet-400/20 bg-[#140E2C]/85 overflow-hidden flex flex-col hover:border-violet-400/45 transition-colors"
                        >
                          <div className="w-full aspect-video shrink-0 bg-black relative overflow-hidden">
                            <ResolvedMediaThumb item={m} />
                            <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                              {!m.id.startsWith('media-bg-') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMediaEditorTarget({ mediaItem: m, initialFocus: 'general' });
                                    setMediaEditorOpen(true);
                                  }}
                                  className="p-1 rounded-full bg-black/65 text-violet-100 hover:text-white hover:bg-black/85"
                                  title="Buka Editor Media"
                                >
                                  <Edit3 className="h-3 w-3" />
                                </button>
                              )}
                              {!isFolderEntry && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await api.updateMedia(m.id, { isFavorite: !m.isFavorite });
                                    await loadMedia();
                                  }}
                                  className="p-1 rounded-full bg-black/65 text-amber-300 hover:bg-black/85"
                                  title="Favoritkan"
                                >
                                  <Star className={`h-3 w-3 ${m.isFavorite ? 'fill-amber-300' : ''}`} />
                                </button>
                              )}
                              {!m.id.startsWith('media-bg-') && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (isFolderEntry) {
                                      await removeFolderMediaEntry(m.id);
                                    } else {
                                      await api.deleteMedia(m.id);
                                      await loadMedia();
                                      notify(`Media "${m.title}" dihapus.`);
                                    }
                                  }}
                                  className="p-1 rounded-full bg-black/65 text-violet-200 hover:text-rose-400 hover:bg-black/85"
                                  title="Hapus Media"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="p-2.5 space-y-1.5 shrink-0">
                            <p className="text-[11px] font-medium text-white truncate" title={m.title}>
                              {m.title}
                            </p>
                            <p className="text-[10px] text-violet-200/65 tabular-nums truncate">
                              {m.fileSize > 0 ? formatBytes(m.fileSize) : m.folder || m.mediaType.toUpperCase()}
                            </p>
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {m.mediaType !== 'audio' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      applyBackground(m.url, m.mediaType === 'video' ? 'video' : 'image', 'preview')
                                    }
                                    className="rounded-full border border-violet-400/25 px-2 py-0.5 text-[10px] text-violet-100 hover:border-violet-400"
                                  >
                                    BG Prev
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      applyBackground(m.url, m.mediaType === 'video' ? 'video' : 'image', 'live')
                                    }
                                    className="rounded-full border border-sky-400/40 bg-sky-500/15 px-2 py-0.5 text-[10px] text-sky-200"
                                  >
                                    BG Live
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      applyBackground(m.url, m.mediaType === 'video' ? 'video' : 'image', 'all')
                                    }
                                    className="rounded-full border border-violet-400/40 bg-violet-500/20 px-2 py-0.5 text-[10px] text-violet-200"
                                  >
                                    Semua
                                  </button>
                                  {m.mediaType === 'image' && (
                                    <button
                                      type="button"
                                      onClick={() => addMediaEntryToSchedule(m)}
                                      className="rounded-full border border-violet-400/25 px-2 py-0.5 text-[10px] text-violet-200 hover:border-violet-400"
                                      title="Tambahkan foto ini ke Playlist"
                                    >
                                      + Playlist
                                    </button>
                                  )}
                                </>
                              )}
                              {(m.mediaType === 'video' || m.mediaType === 'audio') && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void openMediaInPreview(
                                        {
                                          kind: m.mediaType === 'audio' ? 'audio' : 'video',
                                          title: m.title,
                                          url: m.url,
                                        },
                                        false
                                      )
                                    }
                                    className="rounded-full bg-[#211847] hover:bg-violet-600 text-violet-100 hover:text-white px-2 py-0.5 text-[10px] font-medium transition-colors"
                                  >
                                    Preview
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void openMediaInPreview(
                                        {
                                          kind: m.mediaType === 'audio' ? 'audio' : 'video',
                                          title: m.title,
                                          url: m.url,
                                        },
                                        true
                                      )
                                    }
                                    className="rounded-full bg-violet-600 hover:bg-violet-500 text-white px-2 py-0.5 text-[10px] font-medium transition-colors"
                                  >
                                    Live Video Saja
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => addMediaEntryToSchedule(m)}
                                    className="rounded-full border border-violet-400/25 px-2 py-0.5 text-[10px] text-violet-200 hover:border-violet-400"
                                    title="Tambahkan ke Playlist"
                                  >
                                    + Playlist
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: STAGE DISPLAY LAN HP */}
        {activeTab === 'stage_lan' && (
          <div className="flex-1 min-h-0 overflow-y-auto p-3 grid grid-cols-1 md:grid-cols-12 gap-3 text-xs content-start">
            <div className="md:col-span-6 rounded-xl border border-violet-400/20 bg-[#140E2C]/75 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">Kontrol Stage Display (WL &amp; Pemusik)</span>
                <span className="font-mono tabular-nums text-lg text-violet-300">
                  {String(Math.floor(stageState.countdownSeconds / 60)).padStart(2, '0')}:
                  {String(stageState.countdownSeconds % 60).padStart(2, '0')}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 text-xs"
                  onClick={() => void updateStage({ countdownRunning: !stageState.countdownRunning })}
                >
                  {stageState.countdownRunning ? 'Pause' : 'Start Countdown'}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => void updateStage({ countdownSeconds: 300, countdownRunning: false })}
                >
                  05:00
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => void updateStage({ countdownSeconds: 600, countdownRunning: false })}
                >
                  10:00
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => void updateStage({ serviceTimerRunning: !stageState.serviceTimerRunning })}
                >
                  {stageState.serviceTimerRunning ? 'Stop Timer Ibadah' : 'Start Timer Ibadah'}
                </Button>
              </div>
              <div className="flex gap-1.5">
                <Input
                  value={stageMsgDraft}
                  onChange={(e) => setStageMsgDraft(e.target.value)}
                  placeholder="Kirim pesan panggung ke WL / Pemusik..."
                  className="h-8 text-xs"
                />
                <Button size="sm" className="h-8 text-xs" onClick={() => void updateStage({ stageMessage: stageMsgDraft })}>
                  Kirim
                </Button>
                {stageState.stageMessage && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 text-xs"
                    onClick={() => {
                      setStageMsgDraft('');
                      void updateStage({ stageMessage: '' });
                    }}
                  >
                    Hapus
                  </Button>
                )}
              </div>
            </div>

            <div className="md:col-span-6 rounded-xl border border-cyan-400/20 bg-[#140E2C]/75 p-3 flex items-center gap-4">
              <div className="bg-white p-2 rounded-xl border border-cyan-300/40 shrink-0">
                <QRCodeSVG value={primaryStageLanUrl} size={92} />
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-white flex items-center gap-1">
                    <Smartphone className="h-3.5 w-3.5 text-cyan-300" /> Stage Display HP &amp; Browser PC (LAN)
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const info = await api.getRemoteInfo();
                      setStageLanInfo({ lanIps: info.lanIps, port: info.port });
                      notify('Alamat IP Wi-Fi / LAN diperbarui.');
                    }}
                    className="text-cyan-300 hover:text-white inline-flex items-center gap-1 text-[10px] cursor-pointer"
                    title="Segarkan IP Wi-Fi LAN"
                  >
                    <RefreshCw className="h-3 w-3" /> Cek IP
                  </button>
                </div>
                <p className="text-[10px] font-mono text-cyan-200 truncate" title={primaryStageLanUrl}>
                  HP (Wi-Fi): {primaryStageLanUrl}
                </p>
                <p className="text-[10px] text-violet-200/75 leading-relaxed">
                  Scan QR dengan HP di panggung (Wi-Fi sama) untuk melihat rundown judul playlist, lirik live &amp; lirik lengkap tanpa server terpisah.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await openStageInExternalBrowser(
                        desktopMode ? localStageBrowserUrl : `${window.location.origin}/?view=stage`
                      );
                      notify(res.message);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-600/30 border border-cyan-400/45 text-cyan-200 hover:bg-cyan-600/50 hover:text-white text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    <ExternalLink className="h-3 w-3" /> Buka Stage di Browser PC
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* MODALS */}
      <ScheduleItemEditorModal
        open={quickItemModalOpen}
        onOpenChange={(open) => {
          setQuickItemModalOpen(open);
          if (!open) setEditingScheduleItem(null);
        }}
        editingItem={editingScheduleItem}
        mediaItems={mediaItems}
        onMediaUploaded={loadMedia}
        onSave={handleSaveScheduleItemModal}
      />

      <MediaItemEditorModal
        open={mediaEditorOpen}
        onOpenChange={(open) => {
          setMediaEditorOpen(open);
          if (!open) setMediaEditorTarget(null);
        }}
        target={mediaEditorTarget}
        songs={songs}
        themes={themes}
        typography={settings.typography}
        onSavePlaylistMedia={handleSavePlaylistMedia}
        onSaveLibraryMedia={handleSaveLibraryMedia}
      />

      <DocumentImportModal
        open={docImportOpen}
        onClose={() => setDocImportOpen(false)}
        onImported={(_item, opts) => {
          if (opts?.savedAsSong) {
            void loadSongs();
          }
        }}
      />

      {/* AI Liturgy Builder Modal */}
      <Dialog open={aiLiturgyOpen} onOpenChange={setAiLiturgyOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>AI Penyusun Liturgi Ibadah (Gratis)</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleBuildAiLiturgy(e)} className="space-y-3 mt-2">
            <Input
              value={aiLiturgyTitle}
              onChange={(e) => setAiLiturgyTitle(e.target.value)}
              placeholder="Nama Ibadah (mis. Ibadah Raya Minggu)"
            />
            <Input
              value={aiLiturgyTopic}
              onChange={(e) => setAiLiturgyTopic(e.target.value)}
              placeholder="Tema Ibadah (mis. Pengharapan di Tengah Badai)"
            />
            <p className="text-xs text-violet-200/75">
              Google AI gratis akan memilih lagu dari koleksi lokal dan ayat terverifikasi SQLite untuk menyusun urutan ibadah langsung ke Playlist.
            </p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setAiLiturgyOpen(false)}>Batal</Button>
              <Button type="submit" disabled={aiLiturgyBusy}>
                <Sparkles className="h-4 w-4" /> {aiLiturgyBusy ? 'Menyusun...' : 'Buat & Muat Playlist'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Song Create/Edit Modal */}
      <Dialog
        open={songModalOpen}
        onOpenChange={(open) => {
          setSongModalOpen(open);
          if (!open) setEditingPlaylistSongItemId(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{songForm.id || editingPlaylistSongItemId ? 'Edit Lagu Ibadah' : 'Tambah Lagu Baru'}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const rawInput = songForm.rawLyrics;
              const cleanRaw = rawInput;
              const slides = generateSlidesFromLyrics(
                cleanRaw,
                previewState.typography.displayMode,
                previewState.typography.longTextPolicy
              );
              const cues = mergeSongCuesOnSave(rawInput, slides, songForm.cues);
              const targetSongId = songForm.id;
              if (targetSongId) {
                await api.updateSong(targetSongId, { ...songForm, rawLyrics: cleanRaw, slides, cues });
                syncSongCuesAcrossWorkspace(targetSongId, cues);
              } else if (!editingPlaylistSongItemId) {
                await api.createSong({ ...songForm, rawLyrics: cleanRaw, slides, cues });
              }

              // Sync updated title, artist, lyrics & slides back into matching Playlist / Preview / Live song items
              const isAffectedSongItem = (it: PlaylistItem) =>
                it.type === 'song' &&
                ((editingPlaylistSongItemId && it.id === editingPlaylistSongItemId) ||
                  (targetSongId && it.sourceId === targetSongId));

              if (playlist.some(isAffectedSongItem)) {
                const updatedPlaylist = playlist.map((it) => {
                  if (!isAffectedSongItem(it)) return it;
                  const itemSlides = slides.map((sl) => ({
                    ...sl,
                    backgroundType: it.backgroundType,
                    backgroundUrl: it.backgroundUrl,
                    motionPreset: it.motionPreset,
                    motionConfig: it.motionConfig,
                    customMotionPalette: it.customMotionPalette,
                    backgroundColor: it.backgroundColor,
                  }));
                  return {
                    ...it,
                    title: songForm.title,
                    subtitle: songForm.artist || it.subtitle,
                    rawLyrics: cleanRaw,
                    slides: itemSlides,
                    cues,
                  };
                });
                await setPlaylistAndSync(updatedPlaylist);
                if (previewState.item && isAffectedSongItem(previewState.item)) {
                  const syncedPreview = updatedPlaylist.find((it) => it.id === previewState.item?.id);
                  if (syncedPreview) {
                    setPreviewState((prev) => ({
                      ...prev,
                      item: syncedPreview,
                      slideIndex: Math.min(prev.slideIndex, Math.max(0, syncedPreview.slides.length - 1)),
                    }));
                  }
                }
                if (
                  liveState.item &&
                  !liveState.isLiveLocked &&
                  !safeLiveGuardActive &&
                  isAffectedSongItem(liveState.item)
                ) {
                  const syncedLive = updatedPlaylist.find((it) => it.id === liveState.item?.id);
                  if (syncedLive) {
                    await updateLive({
                      item: syncedLive,
                      slideIndex: Math.min(liveState.slideIndex, Math.max(0, syncedLive.slides.length - 1)),
                    });
                  }
                }
              }

              notify(
                targetSongId || editingPlaylistSongItemId
                  ? 'Lagu diperbarui (Playlist, Preview & penanda A/R/E disinkronkan).'
                  : 'Lagu ditambahkan (penanda A/R/E siap dikontrol di kolom Preview).'
              );
              setEditingPlaylistSongItemId(null);
              setSongModalOpen(false);
              await loadSongs();
            }}
            className="space-y-3 mt-2"
          >
            <div className="rounded-xl border border-sky-400/35 bg-sky-950/30 p-2.5 flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-sky-200 whitespace-nowrap">
                AI Cari Lirik Online:
              </span>
              <Input
                value={songForm.title}
                onChange={(e) => setSongForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Ketik judul lagu (mis. S'bab Kau Besar / Goodness of God)..."
                className="h-8 flex-1 min-w-[180px] text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="live"
                className="h-8 text-xs whitespace-nowrap"
                disabled={onlineLyricsBusy || !songForm.title.trim()}
                onClick={() => void handleSearchOnlineLyrics(songForm.title, songForm.artist, true)}
              >
                <Globe className="h-3.5 w-3.5" /> {onlineLyricsBusy ? 'Mencari...' : 'Ambil Lirik Online'}
              </Button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Input value={songForm.title} onChange={(e) => setSongForm((p) => ({ ...p, title: e.target.value }))} placeholder="Judul Lagu *" required />
              <Input value={songForm.artist} onChange={(e) => setSongForm((p) => ({ ...p, artist: e.target.value }))} placeholder="Artis / Pengarang" />
              <Input value={songForm.category} onChange={(e) => setSongForm((p) => ({ ...p, category: e.target.value }))} placeholder="Kategori" />
              <Input value={songForm.theme} onChange={(e) => setSongForm((p) => ({ ...p, theme: e.target.value }))} placeholder="Tema" />
            </div>
            <div className="flex flex-wrap justify-between items-center gap-2">
              <span className="text-xs text-violet-200/70">Satu baris satu kalimat · Penanda A/R/E hanya untuk Preview</span>
              <div className="flex flex-wrap gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs whitespace-nowrap"
                  onClick={() => {
                    const extracted = extractManualCuesFromRawLyrics(songForm.rawLyrics);
                    const dedup = deduplicateSongLyrics(songForm.rawLyrics);
                    setSongForm((p) => ({
                      ...p,
                      rawLyrics: dedup.cleanedLyrics || p.rawLyrics,
                      cues:
                        extracted.startText || extracted.reffText || extracted.endingText
                          ? { ...(p.cues || {}), ...extracted }
                          : p.cues,
                    }));
                    notify(
                      dedup.removedSections + dedup.removedLines > 0
                        ? `${dedup.removedSections} seksi & ${dedup.removedLines} baris duplikat/chord dihapus.`
                        : 'Lirik sudah bersih tanpa pengulangan.'
                    );
                  }}
                >
                  Hapus Pengulangan
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-7 text-xs whitespace-nowrap"
                  disabled={aiSongBusy}
                  onClick={() => void handleAiLyricsTransform('modal', 'format')}
                >
                  <Sparkles className="h-3.5 w-3.5 text-violet-300" /> AI Rapikan
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs whitespace-nowrap"
                  disabled={aiSongBusy}
                  onClick={() => void handleAiLyricsTransform('modal', 'translate')}
                >
                  <Languages className="h-3.5 w-3.5 text-sky-400" /> AI Bilingual ID/EN
                </Button>
              </div>
            </div>
            <SongCueEditorToolbar
              rawLyrics={songForm.rawLyrics}
              cues={songForm.cues}
              textareaRef={songModalLyricsRef}
              onChangeLyrics={(nextLyrics) => setSongForm((p) => ({ ...p, rawLyrics: nextLyrics }))}
              onChangeCues={(nextCues) => setSongForm((p) => ({ ...p, cues: nextCues }))}
              onNotify={notify}
            />
            <Textarea
              ref={songModalLyricsRef}
              rows={8}
              value={songForm.rawLyrics}
              onChange={(e) => setSongForm((p) => ({ ...p, rawLyrics: e.target.value }))}
              placeholder="Ketik lirik lagu di sini atau klik A Awal / R Reff / E Ending untuk menandai bagian kontrol Preview..."
              required
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setSongModalOpen(false)}>Batal</Button>
              <Button type="submit">Simpan Lagu</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Bible Import Wizard Modal */}
      <Dialog open={bibleImportOpen} onOpenChange={setBibleImportOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Impor Alkitab (USFM / OSIS / Zefania / JSON / CSV / TXT)</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 mt-2 text-xs">
            <input
              type="file"
              accept=".usfm,.sfm,.xml,.json,.csv,.txt"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setImportFilename(f.name);
                const r = new FileReader();
                r.onload = async () => {
                  const text = String(r.result || '');
                  setImportContent(text);
                  const rep = await api.validateBibleImport(f.name, text);
                  setImportReport(rep);
                  const baseName = f.name.replace(/\.[^.]+$/, '');
                  const suggestedCode =
                    baseName.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8) || 'CUSTOM';
                  setImportMeta({
                    code: suggestedCode,
                    name: baseName || 'Alkitab Impor',
                    language: 'Indonesia',
                    copyright: '',
                    sourceInfo: f.name,
                  });
                };
                r.readAsText(f);
              }}
            />
            {importReport && (
              <div className="rounded-xl border border-violet-400/20 bg-[#120C29] p-3 space-y-2">
                <p className="font-semibold text-sky-300">
                  Format: {importReport.detectedFormat.toUpperCase()} · {importReport.totalVerses} ayat terdeteksi
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    value={importMeta.code}
                    onChange={(e) => setImportMeta((p) => ({ ...p, code: e.target.value }))}
                    placeholder="Kode Versi (mis. TB2)"
                    className="h-8 text-xs"
                  />
                  <Input
                    value={importMeta.name}
                    onChange={(e) => setImportMeta((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Nama Terjemahan"
                    className="h-8 text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="outline" onClick={() => setBibleImportOpen(false)}>Batal</Button>
                  <Button
                    size="sm"
                    variant="live"
                    onClick={async () => {
                      await api.commitBibleImport({
                        filename: importFilename,
                        content: importContent,
                        code: importMeta.code || 'CUSTOM',
                        name: importMeta.name || 'Alkitab Impor',
                        language: importMeta.language,
                        copyright: importMeta.copyright,
                        sourceInfo: importMeta.sourceInfo,
                      });
                      setVersions(await api.getBibleVersions());
                      setBibleImportOpen(false);
                      notify('Terjemahan Alkitab berhasil diimpor.');
                    }}
                  >
                    Simpan Terjemahan
                  </Button>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Live Output (Proyektor) HDMI Settings Dialog */}
      <Dialog open={projectorSetupOpen} onOpenChange={setProjectorSetupOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Monitor className="h-4 w-4 text-sky-400" /> Live Output (Proyektor) — Output Monitor HDMI
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2 text-xs">
            <div className="rounded-xl border border-sky-400/35 bg-sky-950/30 px-3 py-2.5 text-sky-100 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">
                  {displayEnv?.isExtended
                    ? `Mode Extend Aktif (${displayEnv.detectedMonitorCount} Layar Terdeteksi)`
                    : 'Mode Layar Tunggal (Aktifkan Win + P → Extend)'}
                </span>
                {!desktopMode && displayEnv?.hasWindowManagementApi && (
                  <span className="text-[11px] font-mono opacity-85">
                    {displayEnv.permissionState === 'granted'
                      ? 'Izin Multi-Layar: Aktif'
                      : displayEnv.permissionState === 'denied'
                      ? 'Izin Multi-Layar: Diblokir'
                      : 'Izin Multi-Layar: Perlu Klik Deteksi'}
                  </span>
                )}
              </div>
              <p className="text-[11px] opacity-90">
                Layar Utama dikunci untuk kontrol operator, sedangkan Monitor 2 (HDMI) hanya menampilkan kolom <strong>Live Output</strong> secara penuh tanpa bingkai.
              </p>
              {!desktopMode && typeof window !== 'undefined' && window.self !== window.top && (
                <p className="text-[11px] text-amber-300">
                  Preview berjalan di dalam panel iframe browser sehingga bilah alamat atas jendela pop-up tetap tampil sampai Anda mengklik <strong>Layar Penuh HDMI (F11)</strong> (atau buka aplikasi di tab baru / mode Desktop untuk HDMI tanpa bingkai otomatis).
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="text-violet-200 font-medium">
                  Select Output Monitor (Kabel HDMI)
                </label>
                <button
                  type="button"
                  onClick={async () => {
                    await refreshProjectorStatus(true);
                    notify('Daftar monitor HDMI & izin multi-layar diperbarui.');
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-300 hover:text-white hover:underline"
                >
                  <RefreshCw className="h-3 w-3" /> Deteksi &amp; Izinkan HDMI
                </button>
              </div>
              <select
                value={projectorMonitorId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setProjectorMonitorId(nextId);
                  if (nextId === 'custom') {
                    setOutputPosDraft((prev) => ({ ...prev, useCustomPosition: true }));
                  } else {
                    const picked = availableMonitors.find((m) => m.id === nextId);
                    setOutputPosDraft((prev) => ({
                      useCustomPosition: false,
                      left: picked?.left ?? prev.left,
                      top: picked?.top ?? prev.top,
                      width: picked?.width ?? prev.width,
                      height: picked?.height ?? prev.height,
                    }));
                  }
                }}
                className="w-full h-9 rounded-lg border border-violet-400/25 bg-[#161034] text-violet-50 px-3 text-xs"
              >
                {availableMonitors.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.width}x{m.height}){m.isPrimary ? ' — Monitor Operator' : ' — Proyektor HDMI'}
                  </option>
                ))}
                <option value="custom">Custom Position (Manual Left / Top / Width / Height)</option>
              </select>
            </div>

            <div className="rounded-xl border border-violet-400/20 bg-[#120C29] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-medium text-violet-100">
                  Output Position (PC Extend)
                </span>
                <span className="text-[11px] font-mono text-violet-300">
                  {projectorMonitorId === 'custom' ? 'Custom' : 'Auto Monitor'}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="text-[11px] text-violet-200/70">Left</label>
                  <Input
                    type="number"
                    className="h-8 text-xs font-mono mt-0.5"
                    value={outputPosDraft.left}
                    onChange={(e) =>
                      setOutputPosDraft((prev) => ({
                        ...prev,
                        useCustomPosition: projectorMonitorId === 'custom',
                        left: Number(e.target.value) || 0,
                      }))
                    }
                  />
                </div>
                <div>
                  <label className="text-[11px] text-violet-200/70">Top</label>
                  <Input
                    type="number"
                    className="h-8 text-xs font-mono mt-0.5"
                    value={outputPosDraft.top}
                    onChange={(e) =>
                      setOutputPosDraft((prev) => ({
                        ...prev,
                        useCustomPosition: projectorMonitorId === 'custom',
                        top: Number(e.target.value) || 0,
                      }))
                    }
                  />
                </div>
                <div>
                  <label className="text-[11px] text-violet-200/70">Width</label>
                  <Input
                    type="number"
                    className="h-8 text-xs font-mono mt-0.5"
                    value={outputPosDraft.width}
                    onChange={(e) =>
                      setOutputPosDraft((prev) => ({
                        ...prev,
                        useCustomPosition: projectorMonitorId === 'custom',
                        width: Math.max(320, Number(e.target.value) || 1920),
                      }))
                    }
                  />
                </div>
                <div>
                  <label className="text-[11px] text-violet-200/70">Height</label>
                  <Input
                    type="number"
                    className="h-8 text-xs font-mono mt-0.5"
                    value={outputPosDraft.height}
                    onChange={(e) =>
                      setOutputPosDraft((prev) => ({
                        ...prev,
                        useCustomPosition: projectorMonitorId === 'custom',
                        height: Math.max(240, Number(e.target.value) || 1080),
                      }))
                    }
                  />
                </div>
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-violet-400/20 bg-[#120C29] px-3 py-2.5">
              <div>
                <p className="font-medium text-white">Layar Penuh Otomatis di Proyektor HDMI</p>
                <p className="text-[11px] text-violet-200/70">
                  Penuhi layar proyektor/monitor HDMI tanpa bingkai jendela &amp; tanpa mengganggu kontrol operator
                </p>
              </div>
              <Switch checked={projectorFullscreenPref} onCheckedChange={setProjectorFullscreenPref} />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="live"
                  onClick={async () => {
                    const nextPos = {
                      ...outputPosDraft,
                      useCustomPosition: projectorMonitorId === 'custom',
                    };
                    await updateSettings({
                      ...settings,
                      display: {
                        ...settings.display,
                        projectorMonitorId,
                        fullscreenOnLaunch: projectorFullscreenPref,
                        outputPosition: nextPos,
                      },
                    });
                    const res = await openOutputWindow('projector', {
                      monitorId: projectorMonitorId,
                      fullscreen: projectorFullscreenPref,
                      outputPosition: nextPos,
                    });
                    setProjectorWindowActive(res.isOpen);
                    notify(res.message);
                  }}
                >
                  <ExternalLink className="h-3.5 w-3.5" />{' '}
                  {projectorWindowActive ? 'Terapkan & Fokus' : 'Buka Live Output (Proyektor)'}
                </Button>
                {projectorWindowActive && (
                  <>
                    {desktopMode && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          const cur = await isTauriOutputFullscreen('projector');
                          await setTauriOutputFullscreen('projector', !cur);
                        }}
                      >
                        Toggle Fullscreen
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={async () => {
                        await closeOutputWindow('projector');
                        setProjectorWindowActive(false);
                        notify('Live Output (Proyektor) ditutup.');
                      }}
                    >
                      <MonitorOff className="h-3.5 w-3.5" /> Tutup
                    </Button>
                  </>
                )}
              </div>

              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={async () => {
                  await updateSettings({
                    ...settings,
                    display: {
                      ...settings.display,
                      projectorMonitorId,
                      fullscreenOnLaunch: projectorFullscreenPref,
                      outputPosition: {
                        ...outputPosDraft,
                        useCustomPosition: projectorMonitorId === 'custom',
                      },
                    },
                  });
                  setProjectorSetupOpen(false);
                }}
              >
                <Save className="h-3.5 w-3.5" /> Simpan Pengaturan
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Theme & Motion Lyric Builder Modal */}
      <ThemeEditorModal
        key={editingTheme?.id || (themeEditorOpen ? 'new-theme' : 'closed-theme')}
        open={themeEditorOpen}
        initialTheme={editingTheme}
        mediaItems={mediaItems}
        onClose={() => setThemeEditorOpen(false)}
        onOpenAiThemeStudio={() => setAiThemeStudioOpen(true)}
        onSave={async (theme, applyDefault) => {
          await saveTheme(theme, applyDefault);
        }}
        onDelete={async (themeId) => {
          await deleteTheme(themeId);
          setThemeEditorOpen(false);
        }}
        onResetBuiltIn={async (themeId) => {
          await resetBuiltInTheme(themeId);
        }}
      />

      {/* Offline Motion Theme Generator Modal */}
      <AiThemeStudioModal
        open={aiThemeStudioOpen}
        onClose={() => setAiThemeStudioOpen(false)}
        onSaveTheme={async (theme, applyDefault) => {
          await saveTheme(theme, applyDefault);
          notify(
            applyDefault
              ? `Tema Motion "${theme.name}" disimpan & dijadikan default semua lagu.`
              : `Tema Motion "${theme.name}" tersimpan ke Tema & Motion Lyric.`
          );
        }}
        onApplyPreview={(theme) => applyTheme(theme, 'preview')}
        onApplyLive={(theme) => applyTheme(theme, 'live')}
        onEditManual={(theme) => {
          setEditingTheme(theme);
          setThemeEditorOpen(true);
        }}
        onOpenChatbotAi={() => setActivePage('ai-studio')}
      />

      {/* Editable Logo (G) Screen Modal */}
      <LogoConfigModal
        key={logoModalOpen ? 'open-logo' : 'closed-logo'}
        open={logoModalOpen}
        logoConfig={{
          ...DEFAULT_LOGO_CONFIG,
          title: settings.general.churchName || DEFAULT_LOGO_CONFIG.title,
          ...(settings.logo || {}),
        }}
        typography={previewState.typography}
        onClose={() => setLogoModalOpen(false)}
        onSave={async (nextLogo) => {
          await updateLogoConfig(nextLogo);
        }}
      />

      {/* General-Purpose Lyrics Cleanup & Formatting Tools Modal (Alat) */}
      <LyricsToolsModal
        open={lyricsToolsOpen}
        onClose={() => setLyricsToolsOpen(false)}
        previewItem={previewState.item}
        selectedSong={selectedSong}
        onApplyToPreview={handleApplyLyricsToolsToPreview}
        onSaveToSong={handleSaveLyricsToolsToSong}
        onCreateNewSong={handleCreateSongFromLyricsTools}
        notify={notify}
      />

      {/* Song(s) Single / Multi-Select Delete Confirmation Modal */}
      <Dialog
        open={Boolean(deleteConfirmSongs)}
        onOpenChange={(o) => !o && !deletingSongs && setDeleteConfirmSongs(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {deleteConfirmSongs && deleteConfirmSongs.ids.length > 1
                ? `Hapus ${deleteConfirmSongs.ids.length} Lagu Terpilih?`
                : 'Hapus Lagu Ibadah?'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-violet-100/90 leading-relaxed">
              {deleteConfirmSongs && deleteConfirmSongs.ids.length > 1 ? (
                <>
                  Sebanyak{' '}
                  <span className="font-semibold text-white">
                    {deleteConfirmSongs.ids.length} lagu
                  </span>{' '}
                  yang Anda centang akan dihapus secara permanen dari koleksi lagu.
                </>
              ) : (
                <>
                  Lagu{' '}
                  <span className="font-semibold text-white">
                    &ldquo;{deleteConfirmSongs?.label}&rdquo;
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
                onClick={() => setDeleteConfirmSongs(null)}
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

      {/* Schedule Delete Confirmation Modal */}
      <Dialog
        open={Boolean(deleteConfirmService)}
        onOpenChange={(o) => !o && !deletingService && setDeleteConfirmService(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus Jadwal Ibadah?</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-violet-100/90 leading-relaxed">
              Jadwal{' '}
              <span className="font-semibold text-white">
                &ldquo;{deleteConfirmService?.title}&rdquo;
              </span>{' '}
              akan dihapus permanen dari daftar Jadwal &amp; Template.
            </p>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={deletingService}
                onClick={() => setDeleteConfirmService(null)}
              >
                Batal
              </Button>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={deletingService}
                onClick={() => void handleConfirmDeleteService()}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deletingService ? 'Menghapus...' : 'Ya, Hapus Jadwal'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Save Full Home Playlist to Jadwal Ibadah Modal */}
      <Dialog
        open={saveServiceOpen}
        onOpenChange={(o) => !o && !savingService && setSaveServiceOpen(false)}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Simpan Playlist ke Jadwal Ibadah</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleConfirmSaveScheduleToService(e)} className="space-y-4">
            {(() => {
              const summary = summarizePlaylistForService(playlist);
              const chips: Array<[string, number]> = [
                ['Lagu', summary.songs],
                ['Jadwal Pelayanan', summary.roster],
                ['Doa-Doa', summary.prayer],
                ['Alkitab', summary.bible],
                ['Foto / Slide Visual', summary.photosAndSlides],
                ['Video', summary.videos],
                ['YouTube', summary.youtube],
                ['Audio', summary.audio],
                ['Lainnya', summary.other],
              ].filter(([, count]) => Number(count) > 0) as Array<[string, number]>;
              return (
                <div className="rounded-xl border border-violet-400/25 bg-[#120C29] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">
                      Isi Playlist Lengkap Akan Disimpan ({summary.total} item)
                    </span>
                    <span className="text-[11px] text-emerald-300 font-medium">
                      Tema, Latar &amp; Slide Utuh
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {chips.map(([label, count]) => (
                      <span
                        key={label}
                        className="px-2 py-0.5 rounded-md border border-violet-400/25 bg-violet-500/15 text-[11px] text-violet-100 tabular-nums"
                      >
                        {count} {label}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })()}

            {services.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSaveServiceMode('new')}
                  className={`h-9 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    saveServiceMode === 'new'
                      ? 'border-violet-400 bg-violet-600/35 text-white'
                      : 'border-violet-400/20 bg-[#120C29] text-violet-200/80 hover:text-white'
                  }`}
                >
                  Simpan sebagai Jadwal Baru
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSaveServiceMode('update');
                    const target = services.find((s) => s.id === (saveServiceTargetId || selectedServiceId)) || services[0];
                    if (target) {
                      setSaveServiceTargetId(target.id);
                      setSaveServiceTitle(target.title);
                      setSaveServiceDate(target.serviceDate || new Date().toISOString().slice(0, 10));
                      setSaveServiceTheme(target.theme || '');
                      setSaveServiceNotes(target.notes || '');
                      setSaveServiceIsTemplate(Boolean(target.isTemplate));
                    }
                  }}
                  className={`h-9 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    saveServiceMode === 'update'
                      ? 'border-emerald-400/70 bg-emerald-600/25 text-white'
                      : 'border-violet-400/20 bg-[#120C29] text-violet-200/80 hover:text-white'
                  }`}
                >
                  Perbarui Jadwal Tersimpan
                </button>
              </div>
            )}

            {saveServiceMode === 'update' && services.length > 0 && (
              <div>
                <label className="text-xs font-medium text-violet-200">Pilih Jadwal yang Akan Diperbarui</label>
                <select
                  value={saveServiceTargetId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSaveServiceTargetId(nextId);
                    const target = services.find((s) => s.id === nextId);
                    if (target) {
                      setSaveServiceTitle(target.title);
                      setSaveServiceDate(target.serviceDate || new Date().toISOString().slice(0, 10));
                      setSaveServiceTheme(target.theme || '');
                      setSaveServiceNotes(target.notes || '');
                      setSaveServiceIsTemplate(Boolean(target.isTemplate));
                    }
                  }}
                  className="mt-1 w-full h-9 rounded-xl border border-violet-400/25 bg-[#0D0920] text-violet-100 px-3 text-xs"
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.isTemplate ? `[Template] ${s.title}` : s.title} ({s.items.length} item)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-violet-200">Nama Jadwal Ibadah</label>
                <Input
                  value={saveServiceTitle}
                  onChange={(e) => setSaveServiceTitle(e.target.value)}
                  placeholder="Contoh: Ibadah Raya Minggu Pagi"
                  className="mt-1"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-medium text-violet-200">Tanggal Ibadah</label>
                <Input
                  type="date"
                  value={saveServiceDate}
                  onChange={(e) => setSaveServiceDate(e.target.value)}
                  className="mt-1"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-violet-200">Tema / Keterangan (Opsional)</label>
              <Input
                value={saveServiceTheme}
                onChange={(e) => setSaveServiceTheme(e.target.value)}
                placeholder="Tema ibadah atau catatan singkat"
                className="mt-1"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-violet-100 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={saveServiceIsTemplate}
                onChange={(e) => setSaveServiceIsTemplate(e.target.checked)}
                className="rounded border-violet-400 accent-violet-500"
              />
              Simpan sebagai Template Liturgi (siap dipakai ulang kapan saja)
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={savingService}
                onClick={() => setSaveServiceOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" size="sm" variant="live" disabled={savingService}>
                <Save className="h-3.5 w-3.5" />
                {savingService
                  ? 'Menyimpan...'
                  : saveServiceMode === 'update'
                  ? 'Simpan Perubahan Jadwal'
                  : 'Simpan ke Jadwal Ibadah'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Pilih Item Playlist untuk Menerapkan Tema Khusus Playlist (Tema Default Tetap Aman) */}
      <Dialog
        open={Boolean(themePlaylistPickerTheme)}
        onOpenChange={(open) => {
          if (!open) {
            setThemePlaylistPickerTheme(null);
            setThemePickerSelectedIds([]);
          }
        }}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <ListChecks className="h-4 w-4 text-amber-300" />
              Pilih Lagu / Item Playlist untuk Tema Ini
            </DialogTitle>
          </DialogHeader>

          {themePlaylistPickerTheme && (
            <div className="space-y-3">
              {/* Theme summary preview */}
              <div className="rounded-xl border border-violet-400/25 bg-[#120C28] p-2.5 flex items-center gap-3">
                <div className="w-28 aspect-video rounded-lg overflow-hidden border border-violet-300/30 bg-black shrink-0 pointer-events-none">
                  <SlideCanvas
                    slide={THEME_PREVIEW_SLIDE}
                    fallbackBackgroundType={themePlaylistPickerTheme.backgroundType}
                    fallbackBackgroundUrl={themePlaylistPickerTheme.backgroundUrl}
                    fallbackMotionPreset={themePlaylistPickerTheme.motionPreset}
                    fallbackMotionConfig={themePlaylistPickerTheme.motionConfig}
                    fallbackCustomMotionPalette={themePlaylistPickerTheme.customMotionPalette}
                    fallbackBackgroundColor={themePlaylistPickerTheme.backgroundColor}
                    typography={themePlaylistPickerTheme.typography}
                    animateBackdrop={false}
                    thumbnailMode={true}
                    scale={0.09}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white truncate">
                    {themePlaylistPickerTheme.name}
                  </p>
                  <p className="text-[11px] text-violet-200/75 truncate mt-0.5">
                    {themePlaylistPickerTheme.typography.fontFamily} ·{' '}
                    {themePlaylistPickerTheme.typography.manualFontSize ||
                      themePlaylistPickerTheme.typography.maxFontSize}
                    px
                  </p>
                  <p className="text-[10.5px] text-amber-200/90 mt-1">
                    Khusus untuk item Playlist yang dipilih saja — Tema Default semua lagu ({defaultTheme?.name}) tidak berubah.
                  </p>
                </div>
              </div>

              {playlist.length === 0 ? (
                <div className="rounded-xl border border-violet-400/20 bg-[#140E2C]/70 py-8 px-4 text-center space-y-2">
                  <p className="text-xs text-violet-200/80">
                    Susunan Playlist masih kosong. Tambahkan lagu atau slide ke Playlist terlebih dahulu.
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="relative flex-1 min-w-[180px]">
                        <Search className="h-3.5 w-3.5 text-violet-300/65 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <Input
                          value={themePickerQuery}
                          onChange={(e) => setThemePickerQuery(e.target.value)}
                          placeholder="Cari lagu / item di Playlist..."
                          className="h-8 pl-8 text-xs"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const matching = filterPlaylistItemsByCategory(playlist, themePickerCategory);
                            setThemePickerSelectedIds(matching.map((it) => it.id));
                          }}
                          className="px-2 py-1 rounded-lg border border-violet-400/30 bg-[#171134] text-[10.5px] font-medium text-violet-100 hover:bg-violet-600/35 whitespace-nowrap"
                        >
                          {themePickerCategory === 'all'
                            ? `Semua (${playlist.length})`
                            : `Semua ${
                                PLAYLIST_CATEGORY_OPTIONS.find((c) => c.id === themePickerCategory)?.shortLabel || ''
                              } (${playlistCategoryCounts[themePickerCategory]})`}
                        </button>
                        <button
                          type="button"
                          onClick={() => setThemePickerSelectedIds([])}
                          className="px-2 py-1 rounded-lg border border-violet-400/20 bg-[#140E2C] text-[10.5px] font-medium text-violet-300 hover:text-white whitespace-nowrap"
                        >
                          Bersihkan
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      {PLAYLIST_CATEGORY_OPTIONS.map((cat) => {
                        const cnt = playlistCategoryCounts[cat.id];
                        if (cat.id !== 'all' && cnt === 0 && themePickerCategory !== cat.id) return null;
                        const active = themePickerCategory === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setThemePickerCategory(cat.id)}
                            className={`px-2 py-1 rounded-md text-[10.5px] font-medium border whitespace-nowrap transition-colors ${
                              active
                                ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                                : 'bg-[#171134] border-violet-400/20 text-violet-200/80 hover:text-white'
                            }`}
                          >
                            {cat.shortLabel} ({cnt})
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="max-h-[290px] overflow-y-auto space-y-1.5 pr-1">
                    {playlist
                      .map((it, i) => ({ it, i }))
                      .filter(({ it }) => {
                        if (themePickerCategory !== 'all' && it.type !== themePickerCategory) {
                          return false;
                        }
                        const q = themePickerQuery.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          it.title.toLowerCase().includes(q) ||
                          (it.subtitle || '').toLowerCase().includes(q)
                        );
                      })
                      .map(({ it, i }) => {
                        const checked = themePickerSelectedIds.includes(it.id);
                        const existingCustomTheme =
                          it.playlistThemeOverride && it.themeId
                            ? themes.find((th) => th.id === it.themeId)
                            : undefined;

                        return (
                          <label
                            key={it.id}
                            className={`flex items-center gap-2.5 rounded-xl border px-2.5 py-2 cursor-pointer transition-colors ${
                              checked
                                ? 'border-amber-400/70 bg-amber-500/15'
                                : 'border-violet-400/20 bg-[#140E2C]/75 hover:border-violet-400/45'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setThemePickerSelectedIds((prev) =>
                                  prev.includes(it.id)
                                    ? prev.filter((id) => id !== it.id)
                                    : [...prev, it.id]
                                )
                              }
                              className="h-4 w-4 rounded border-violet-400 accent-amber-500 shrink-0"
                            />
                            <span className="h-5 w-5 rounded-full bg-[#211847] border border-violet-400/25 text-[10px] font-mono font-bold text-violet-200 inline-flex items-center justify-center shrink-0">
                              {i + 1}
                            </span>
                            <div className="h-8 w-12 rounded-md overflow-hidden border border-violet-300/20 bg-black shrink-0">
                              <PlaylistThumbImg
                                item={it}
                                fallback="/src/assets/images/bg_worship_light_rays_1795844114752.jpg"
                                themes={themes}
                                defaultTheme={defaultTheme}
                                songThemeMap={settings.songThemeMap}
                                mediaThumbnailMap={mediaThumbnailMap}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-white truncate">{it.title}</p>
                              <p className="text-[10.5px] text-violet-200/70 truncate">
                                {getScheduleKindBadge(it.type)} • {it.slides.length} slide
                                {existingCustomTheme
                                  ? ` • Tema saat ini: ${existingCustomTheme.name}`
                                  : ' • Tema Default'}
                              </p>
                            </div>
                          </label>
                        );
                      })}
                  </div>
                </>
              )}

              <div className="flex items-center justify-between gap-2 pt-1 border-t border-violet-400/15">
                <span className="text-[11px] text-violet-200/75">
                  {themePickerSelectedIds.length} item Playlist dipilih
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setThemePlaylistPickerTheme(null);
                      setThemePickerSelectedIds([]);
                    }}
                  >
                    Batal
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="live"
                    disabled={themePickerSelectedIds.length === 0}
                    onClick={() => void handleConfirmThemePlaylistPicker()}
                  >
                    <Check className="h-3.5 w-3.5" />
                    Terapkan ke {themePickerSelectedIds.length} Item Playlist
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Side-by-Side Studio Modal: Atur Tema Berbeda per Lagu di Playlist dalam 1-Klik Tanpa Drag Jauh */}
      <Dialog
        open={playlistThemeStudioOpen}
        onOpenChange={(open) => {
          setPlaylistThemeStudioOpen(open);
        }}
      >
        <DialogContent className="max-w-5xl w-[min(96vw,1080px)] border-violet-400/35 bg-[#0F0B24] text-violet-50 p-4 sm:p-5">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center justify-between gap-2 text-base font-bold text-white pr-6">
              <span className="inline-flex items-center gap-2">
                <Palette className="h-4 w-4 text-amber-300 shrink-0" />
                Atur Tema Khusus Playlist (Klik 1x Tanpa Drag)
              </span>
              <span className="text-[11px] font-normal text-violet-200/80">
                Tema Default Global:{' '}
                <strong className="text-amber-200">{defaultTheme.name}</strong>
              </span>
            </DialogTitle>
            <p className="text-xs text-violet-200/75 mt-1">
              Klik lagu/item di panel kiri, lalu klik tema di panel kanan untuk langsung menerapkannya hanya di Playlist ini. Tema Default untuk semua lagu tetap aman.
            </p>
          </DialogHeader>

          {(() => {
            const selectedIdSet = new Set(playlistThemeStudioSelectedIds);
            const selectedItems = playlist.filter((it) => selectedIdSet.has(it.id));
            const selectedHasOverride = selectedItems.some((it) => it.playlistThemeOverride);
            const selectedSharedThemeId =
              selectedItems.length > 0 &&
              selectedItems.every((it) => it.playlistThemeOverride && it.themeId === selectedItems[0].themeId)
                ? selectedItems[0].themeId
                : null;

            const studioThemes = themes.filter((t) => {
              if (playlistThemeStudioFilter === 'natal') {
                const hay = `${t.id} ${t.name} ${t.description || ''}`.toLowerCase();
                if (!hay.includes('natal') && !hay.includes('christmas')) return false;
              } else if (playlistThemeStudioFilter === 'motion' && t.backgroundType !== 'motion') {
                return false;
              } else if (playlistThemeStudioFilter === 'image' && t.backgroundType !== 'image') {
                return false;
              } else if (playlistThemeStudioFilter === 'video' && t.backgroundType !== 'video') {
                return false;
              }
              const q = playlistThemeStudioQuery.trim().toLowerCase();
              if (!q) return true;
              return (
                t.name.toLowerCase().includes(q) ||
                (t.description || '').toLowerCase().includes(q) ||
                t.typography.fontFamily.toLowerCase().includes(q)
              );
            });

            return (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 mt-1">
                {/* Left Pane: Playlist Items with Category Filtering */}
                <div className="md:col-span-5 rounded-xl border border-violet-400/20 bg-[#140E2C]/85 p-3 flex flex-col gap-2.5 min-h-[340px] max-h-[65vh]">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-xs font-semibold text-white tabular-nums">
                      Susunan Playlist ({playlistThemeStudioSelectedIds.length}/{playlist.length} dipilih)
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setPlaylistThemeStudioSelectedIds(
                            filterPlaylistItemsByCategory(playlist, playlistThemeStudioCategory).map(
                              (it) => it.id
                            )
                          )
                        }
                        className="px-2 py-1 rounded-md border border-violet-400/30 bg-[#1B133D] text-[10.5px] font-medium text-violet-100 hover:bg-violet-600/35 whitespace-nowrap"
                      >
                        {playlistThemeStudioCategory === 'all'
                          ? 'Pilih Semua'
                          : `Pilih Semua ${
                              PLAYLIST_CATEGORY_OPTIONS.find((c) => c.id === playlistThemeStudioCategory)
                                ?.shortLabel || ''
                            }`}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPlaylistThemeStudioSelectedIds(
                            playlist.filter((it) => it.type === 'song').map((it) => it.id)
                          )
                        }
                        className="px-2 py-1 rounded-md border border-violet-400/30 bg-[#1B133D] text-[10.5px] font-medium text-violet-100 hover:bg-violet-600/35 whitespace-nowrap"
                      >
                        Lagu Saja
                      </button>
                      {selectedHasOverride && (
                        <button
                          type="button"
                          onClick={() => void resetPlaylistItemsThemeToDefault(playlistThemeStudioSelectedIds)}
                          className="px-2 py-1 rounded-md border border-amber-400/45 bg-amber-500/15 text-[10.5px] font-semibold text-amber-100 hover:bg-amber-500/30 inline-flex items-center gap-1 whitespace-nowrap"
                          title="Kembalikan item terpilih ke pengaturan default kategorinya"
                        >
                          <RotateCcw className="h-3 w-3" /> Default
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Category Filter Tabs for Playlist Theme Studio */}
                  <div className="flex flex-wrap items-center gap-1">
                    {PLAYLIST_CATEGORY_OPTIONS.map((cat) => {
                      const cnt = playlistCategoryCounts[cat.id];
                      if (cat.id !== 'all' && cnt === 0 && playlistThemeStudioCategory !== cat.id) return null;
                      const active = playlistThemeStudioCategory === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            setPlaylistThemeStudioCategory(cat.id);
                            if (cat.id !== 'all') {
                              const matching = filterPlaylistItemsByCategory(playlist, cat.id).map((it) => it.id);
                              if (matching.length > 0) {
                                setPlaylistThemeStudioSelectedIds(matching);
                              }
                            }
                          }}
                          className={`px-2 py-1 rounded-md text-[10.5px] font-medium border whitespace-nowrap transition-colors ${
                            active
                              ? 'bg-violet-600 border-violet-400 text-white'
                              : 'bg-[#191237] border-violet-400/20 text-violet-200/80 hover:text-white'
                          }`}
                        >
                          {cat.shortLabel} ({cnt})
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                    {playlist
                      .map((it, idx) => ({ it, idx }))
                      .filter(
                        ({ it }) =>
                          playlistThemeStudioCategory === 'all' || it.type === playlistThemeStudioCategory
                      )
                      .map(({ it, idx }) => {
                      const isSelected = selectedIdSet.has(it.id);
                      const customTh =
                        it.playlistThemeOverride && it.themeId
                          ? themes.find((th) => th.id === it.themeId)
                          : undefined;

                      return (
                        <div
                          key={it.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => setPlaylistThemeStudioSelectedIds([it.id])}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setPlaylistThemeStudioSelectedIds([it.id]);
                            }
                          }}
                          className={`rounded-xl border px-2.5 py-2 flex items-center gap-2 cursor-pointer transition-colors ${
                            isSelected
                              ? 'border-amber-400/80 bg-amber-500/15'
                              : 'border-violet-400/15 bg-[#110C26]/80 hover:border-violet-400/45'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            aria-label={`Centang ${it.title}`}
                            onClick={(e) => e.stopPropagation()}
                            onChange={() =>
                              setPlaylistThemeStudioSelectedIds((prev) =>
                                prev.includes(it.id)
                                  ? prev.filter((id) => id !== it.id)
                                  : [...prev, it.id]
                              )
                            }
                            className="h-3.5 w-3.5 rounded border-violet-400 accent-amber-500 shrink-0"
                          />
                          <span className="h-5 w-5 rounded-full bg-[#211847] border border-violet-400/25 text-[10px] font-mono font-bold tabular-nums text-violet-200 inline-flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <div className="h-8 w-11 rounded-md overflow-hidden border border-violet-300/20 bg-black shrink-0">
                            <PlaylistThumbImg
                              item={it}
                              fallback="/src/assets/images/bg_worship_light_rays_1795844114752.jpg"
                              themes={themes}
                              defaultTheme={defaultTheme}
                              songThemeMap={settings.songThemeMap}
                              mediaThumbnailMap={mediaThumbnailMap}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-white truncate">{it.title}</p>
                            <p className="text-[10.5px] truncate mt-0.5">
                              <span className="text-violet-300/75">{getScheduleKindBadge(it.type)}</span>
                              <span className="text-violet-400/60"> · </span>
                              {customTh ? (
                                <span className="text-amber-200 font-medium">{customTh.name}</span>
                              ) : (
                                <span className="text-violet-200/70">Tema Default</span>
                              )}
                            </p>
                          </div>
                          {it.playlistThemeOverride && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void resetPlaylistItemThemeToDefault(it.id);
                              }}
                              title={`Kembalikan ${it.title} ke Tema Default`}
                              className="p-1 rounded-md text-amber-200/80 hover:text-white hover:bg-amber-500/25 shrink-0"
                            >
                              <RotateCcw className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Right Pane: One-Click Theme Grid */}
                <div className="md:col-span-7 rounded-xl border border-violet-400/20 bg-[#140E2C]/85 p-3 flex flex-col gap-2.5 min-h-[340px] max-h-[65vh]">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[160px]">
                      <Search className="h-3.5 w-3.5 text-violet-300/65 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <Input
                        value={playlistThemeStudioQuery}
                        onChange={(e) => setPlaylistThemeStudioQuery(e.target.value)}
                        placeholder="Cari tema (mis. Natal, Emas, Motion)..."
                        className="pl-8 h-8 text-xs bg-[#0E0921] border-violet-400/25 text-white"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {(
                        [
                          { id: 'all', label: 'Semua' },
                          { id: 'natal', label: 'Natal' },
                          { id: 'motion', label: 'Motion' },
                          { id: 'image', label: 'Gambar' },
                          { id: 'video', label: 'Video' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setPlaylistThemeStudioFilter(tab.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                            playlistThemeStudioFilter === tab.id
                              ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                              : 'bg-[#191237] border-violet-400/20 text-violet-200/80 hover:text-white hover:border-violet-400/45'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto pr-1">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {studioThemes.map((t) => {
                      const isAssignedToSelection = selectedSharedThemeId === t.id;
                      const isVideoTheme = t.backgroundType === 'video';
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => void handleApplyStudioTheme(t.id)}
                          className={`gw-card-cv text-left rounded-xl border overflow-hidden flex flex-col bg-[#0D081F] transition-colors cursor-pointer ${
                            isAssignedToSelection
                              ? 'border-amber-400 ring-2 ring-amber-400/60'
                              : 'border-violet-400/20 hover:border-amber-300/75 hover:bg-[#171036]'
                          }`}
                        >
                          <div className="w-full aspect-video min-h-[104px] shrink-0 relative overflow-hidden bg-black pointer-events-none">
                            {isVideoTheme ? (
                              <div
                                className="w-full h-full flex flex-col items-center justify-center p-2 text-center"
                                style={{
                                  backgroundColor: t.backgroundColor || '#0D0920',
                                  backgroundImage:
                                    'radial-gradient(circle at 50% 35%, rgba(139,92,246,0.35), rgba(8,6,20,0.92))',
                                }}
                              >
                                <Film className="h-4 w-4 text-amber-300 mb-1" />
                                <span
                                  className="text-[10px] font-bold leading-tight line-clamp-2"
                                  style={{
                                    fontFamily: resolveFontStack(t.typography.fontFamily),
                                    color: t.typography.textColor,
                                  }}
                                >
                                  VIDEO TEMA
                                </span>
                              </div>
                            ) : (
                              <SlideCanvas
                                slide={THEME_PREVIEW_SLIDE}
                                fallbackBackgroundType={t.backgroundType}
                                fallbackBackgroundUrl={t.backgroundUrl}
                                fallbackMotionPreset={t.motionPreset}
                                fallbackMotionConfig={t.motionConfig}
                                fallbackCustomMotionPalette={t.customMotionPalette}
                                fallbackBackgroundColor={t.backgroundColor}
                                typography={t.typography}
                                animateBackdrop={false}
                                thumbnailMode={true}
                                lowSpecMode={true}
                                scale={0.11}
                              />
                            )}
                            {isAssignedToSelection && (
                              <span className="absolute top-1 left-1 inline-flex items-center gap-0.5 rounded bg-amber-500 px-1.5 py-0.5 text-[9px] font-bold text-slate-950">
                                <Check className="h-2.5 w-2.5" /> Aktif
                              </span>
                            )}
                          </div>
                          <div className="p-2 min-w-0 shrink-0 w-full">
                            <p className="text-[11px] font-semibold text-white truncate">{t.name}</p>
                            <p className="text-[9.5px] text-violet-200/70 truncate mt-0.5">
                              {t.typography.fontFamily} ·{' '}
                              {t.backgroundType === 'motion'
                                ? 'Motion'
                                : t.backgroundType === 'video'
                                ? 'Video'
                                : t.backgroundType === 'image'
                                ? 'Gambar'
                                : 'Warna'}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                    {studioThemes.length === 0 && (
                      <div className="col-span-full py-10 text-center text-xs text-violet-200/70">
                        Tidak ada tema yang cocok dengan filter pencarian ini.
                      </div>
                    )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-violet-400/15">
            <span className="text-[11px] text-violet-200/75">
              Tips: Klik lagu lain di kiri kapan saja untuk memberi tema berbeda pada setiap lagu.
            </span>
            <Button
              type="button"
              size="sm"
              variant="live"
              onClick={() => setPlaylistThemeStudioOpen(false)}
            >
              <Check className="h-3.5 w-3.5" />
              Selesai
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Floating Playlist Drop Dock saat menyeret kartu Tema dari tab Media & Tema */}
      {draggingThemeId && (
        <div
          data-floating-theme-drop-dock="true"
          className="fixed top-14 left-1/2 -translate-x-1/2 z-[70] w-[min(94vw,1120px)] rounded-2xl border border-amber-400/70 bg-[#120B2B]/95 backdrop-blur-xl shadow-[0_18px_50px_rgba(0,0,0,0.72)] p-3 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Palette className="h-4 w-4 text-amber-300 shrink-0" />
              <p className="text-xs font-semibold text-amber-100 truncate">
                Lepas tema{' '}
                <span className="text-white underline decoration-amber-400/70 underline-offset-2">
                  {themes.find((th) => th.id === draggingThemeId)?.name || 'Terpilih'}
                </span>{' '}
                ke item Playlist di bawah (Tema Default tetap aman)
              </p>
            </div>
            <button
              type="button"
              onClick={handleThemeDragEnd}
              className="p-1 rounded-full text-amber-200/80 hover:text-white hover:bg-amber-500/20 shrink-0"
              aria-label="Tutup bilah lepas tema"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {playlist.length === 0 ? (
            <p className="text-[11px] text-violet-200/80">
              Susunan Playlist masih kosong. Tambahkan lagu/slide ke Playlist terlebih dahulu.
            </p>
          ) : (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {playlist.map((item, idx) => {
                const isOver = dragOverThemePlaylistId === item.id;
                const customThemeObj =
                  item.playlistThemeOverride && item.themeId
                    ? themes.find((th) => th.id === item.themeId)
                    : undefined;
                return (
                  <div
                    key={item.id}
                    data-floating-drop-item-id={item.id}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      e.dataTransfer.dropEffect = 'copy';
                      if (dragOverThemePlaylistId !== item.id) {
                        setDragOverThemePlaylistId(item.id);
                      }
                    }}
                    onDragLeave={(e) => {
                      const related = e.relatedTarget as Node | null;
                      if (related && e.currentTarget.contains(related)) return;
                      if (dragOverThemePlaylistId === item.id) {
                        setDragOverThemePlaylistId(null);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const droppedThemeId =
                        e.dataTransfer.getData('application/x-gendev-theme-id') ||
                        draggingThemeIdRef.current ||
                        draggingThemeId;
                      if (droppedThemeId) {
                        void handleDropThemeOnPlaylistItem(item.id, droppedThemeId);
                      }
                    }}
                    className={`shrink-0 max-w-[220px] rounded-xl border px-3 py-2 transition-all flex items-center gap-2 select-none ${
                      isOver
                        ? 'border-amber-300 bg-amber-500/35 text-white ring-2 ring-amber-400/85 scale-[1.03]'
                        : 'border-dashed border-amber-400/45 bg-[#1B123C]/90 text-violet-100 hover:border-amber-300'
                    }`}
                  >
                    <span className="h-5 w-5 rounded-full bg-amber-500/25 border border-amber-300/50 text-[10px] font-bold font-mono text-amber-100 inline-flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold truncate">{item.title}</p>
                      <p className="text-[9.5px] text-amber-200/80 truncate">
                        {isOver
                          ? 'Lepas di sini!'
                          : customThemeObj
                          ? `🎨 ${customThemeObj.name}`
                          : 'Tema Default'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
