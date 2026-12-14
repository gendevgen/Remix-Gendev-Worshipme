import React, { useCallback, useEffect, useState } from 'react';
import {
  FileAudio,
  FileUp,
  Film,
  FolderOpen,
  Heart,
  Image as ImageIcon,
  Pencil,
  Play,
  Plus,
  Search,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '@/src/services/api';
import { isTauriDesktop } from '@/src/services/platform';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { DocumentImportModal } from '@/src/components/DocumentImportModal';
import {
  isPersistentMediaRef,
  savePersistentMediaFromFile,
  useResolvedMediaUrl,
} from '@/src/utils/persistentMediaDb';
import { formatBytes, formatDuration } from '@/src/lib/utils';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent } from '@/src/components/ui/card';
import { Input } from '@/src/components/ui/input';
import type { MediaCategory, MediaItem } from '@/src/types';

function ResolvedLibraryCardThumb({ item }: { item: MediaItem }) {
  const resolvedUrl = useResolvedMediaUrl(item.url);
  const resolvedThumb = useResolvedMediaUrl(item.thumbnailUrl);
  const safeUrl = isPersistentMediaRef(item.url) ? resolvedUrl : resolvedUrl || item.url;
  const safeThumb = isPersistentMediaRef(item.thumbnailUrl)
    ? resolvedThumb
    : resolvedThumb || item.thumbnailUrl;

  if (item.mediaType === 'image') {
    return safeUrl ? (
      <img
        src={safeUrl}
        alt={item.title}
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover"
      />
    ) : (
      <div className="w-full h-full bg-slate-950" />
    );
  }
  if (item.mediaType === 'video') {
    if (safeThumb && safeThumb !== safeUrl) {
      return (
        <img
          src={safeThumb}
          alt={item.title}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      );
    }
    return safeUrl ? (
      <video src={safeUrl} muted preload="metadata" className="w-full h-full object-cover" />
    ) : (
      <div className="w-full h-full flex items-center justify-center bg-slate-950 text-violet-300/70">
        <Film className="h-7 w-7" />
      </div>
    );
  }
  return (
    <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0D0822] to-violet-950/70">
      <FileAudio className="h-8 w-8 text-violet-300" />
      <span className="text-xs text-violet-200/80 mt-1">{item.mimeType}</span>
    </div>
  );
}

const MEDIA_CATEGORIES: Array<'Semua' | MediaCategory> = [
  'Semua',
  'Worship Backgrounds',
  'Images',
  'Videos',
  'Audio',
  'Announcements',
  'Presentations',
  'Imported Media',
  'Generated AI Media',
];

export function MediaLibraryPage() {
  const { setEditorState, setPreviewState, sendItemDirectlyToLive, addToPlaylist, settings, setActivePage, notify } = useWorshipStore();
  const [items, setItems] = useState<MediaItem[]>([]);
  const [category, setCategory] = useState<string>('Semua');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'newest' | 'name'>('newest');
  const [favOnly, setFavOnly] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState('');
  const [docImportOpen, setDocImportOpen] = useState(false);

  const loadMedia = useCallback(async () => {
    const list = await api.getMedia(category === 'Semua' ? '' : category, query, sort);
    setItems(favOnly ? list.filter((i) => i.isFavorite) : list);
  }, [category, favOnly, query, sort]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadMedia(), 150);
    return () => window.clearTimeout(t);
  }, [loadMedia]);

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    const isVideo =
      file.type.startsWith('video') || /\.(mp4|webm|mov|mkv|m4v|avi|ogv|mpeg|mpg)$/i.test(file.name);
    const isAudio =
      file.type.startsWith('audio') || /\.(mp3|wav|flac|aac|m4a|ogg|opus|wma)$/i.test(file.name);
    const mediaType: 'image' | 'video' | 'audio' = isVideo ? 'video' : isAudio ? 'audio' : 'image';
    const cat: MediaCategory =
      mediaType === 'video' ? 'Videos' : mediaType === 'audio' ? 'Audio' : 'Imported Media';
    const cleanTitle = file.name.replace(/\.[^.]+$/, '');

    // For Tauri desktop / local mode OR large files (>35MB), stream File directly into IndexedDB (zero base64 RAM spike)
    if (isTauriDesktop() || file.size > 35 * 1024 * 1024) {
      try {
        const saved = await savePersistentMediaFromFile(file);
        await api.uploadMedia({
          filename: file.name,
          title: cleanTitle,
          category: cat,
          mediaType,
          mimeType: file.type || (isVideo ? 'video/mp4' : isAudio ? 'audio/mpeg' : 'image/png'),
          dataBase64: '',
          existingUrl: saved.ref,
          fileSize: file.size,
          folder: 'Impor Lokal',
        });
        notify(`Media "${file.name}" disimpan permanen & tetap ada saat aplikasi dibuka lagi.`);
        await loadMedia();
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Gagal mengimpor media');
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await api.uploadMedia({
          filename: file.name,
          title: cleanTitle,
          category: cat,
          mediaType,
          mimeType: file.type || 'application/octet-stream',
          dataBase64: String(reader.result || ''),
          folder: 'Impor Lokal',
        });
        notify(`Media "${file.name}" berhasil diimpor permanen.`);
        await loadMedia();
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Gagal mengimpor media');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUseAsBackground = (item: MediaItem) => {
    if (item.mediaType === 'audio') {
      setActivePage('media-player');
      return;
    }
    const nextBgType: 'video' | 'image' = item.mediaType === 'video' ? 'video' : 'image';
    setEditorState((prev) => ({
      ...prev,
      backgroundUrl: item.url,
      backgroundType: nextBgType,
      slides: prev.slides.map((sl) => ({
        ...sl,
        backgroundUrl: item.url,
        backgroundType: nextBgType,
      })),
    }));
    setPreviewState((prev) => {
      if (!prev.item) {
        return {
          ...prev,
          slideIndex: 0,
          item: {
            id: `preview-media-${item.id}`,
            type: 'media',
            title: item.title,
            backgroundUrl: item.url,
            backgroundType: nextBgType,
            slides: [
              {
                id: `preview-sl-${item.id}`,
                label: item.title,
                text: '',
                lines: [],
                backgroundUrl: item.url,
                backgroundType: nextBgType,
              },
            ],
          },
        };
      }
      return {
        ...prev,
        item: {
          ...prev.item,
          backgroundUrl: item.url,
          backgroundType: nextBgType,
          motionPreset: undefined,
          backgroundColor: undefined,
          slides: prev.item.slides.map((sl) => ({
            ...sl,
            backgroundUrl: item.url,
            backgroundType: nextBgType,
            motionPreset: undefined,
            backgroundColor: undefined,
          })),
        },
      };
    });
    setActivePage('easyworship');
    notify(`Latar "${item.title}" diterapkan ke Preview di Konsol Utama.`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 gw-glass-panel rounded-2xl px-5 py-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Media Library</h1>
          <p className="text-xs text-violet-200/75 mt-0.5">
            Lokasi penyimpanan: <span className="font-mono text-violet-200">{settings.storage.mediaLibraryLocation}</span> · AI Output:{' '}
            <span className="font-mono text-violet-200">{settings.storage.aiOutputLocation}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setDocImportOpen(true)}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-full border border-violet-400/40 bg-violet-600/25 hover:bg-violet-600/40 text-white text-sm font-medium cursor-pointer transition-all"
          >
            <FileUp className="h-4 w-4 text-fuchsia-300" /> Import PDF / PPT / Doc → Slide
          </button>
          <label className="inline-flex items-center gap-2 h-9 px-4 rounded-full gw-btn-live text-white text-sm font-medium cursor-pointer transition-all">
            <Upload className="h-4 w-4" /> Impor Media Lokal
            <input type="file" accept="image/*,video/*,audio/*" onChange={handleUploadFile} className="hidden" />
          </label>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-violet-300/70 absolute left-3.5 top-2.5" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama media atau folder..."
            className="pl-9"
          />
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant={favOnly ? 'default' : 'outline'}
            onClick={() => setFavOnly(!favOnly)}
          >
            <Heart className="h-3.5 w-3.5" /> Favorit
          </Button>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as 'newest' | 'name')}
            className="h-9 rounded-full border border-violet-400/25 bg-[#0D0822]/90 text-white px-3.5 text-xs outline-none focus:border-violet-400"
          >
            <option value="newest" className="bg-[#140E2C]">Terbaru</option>
            <option value="name" className="bg-[#140E2C]">Urut Nama (A-Z)</option>
          </select>
        </div>
      </div>

      {/* Category Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {MEDIA_CATEGORIES.map((cat) => (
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

      {/* Media Grid */}
      {items.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-violet-200/70">
            Belum ada file media pada kategori ini.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {items.map((item) => (
            <Card key={item.id} className="overflow-hidden flex flex-col">
              <div className="aspect-video w-full shrink-0 bg-black relative overflow-hidden border-b border-violet-400/15">
                <ResolvedLibraryCardThumb item={item} />

                <button
                  onClick={async () => {
                    await api.updateMedia(item.id, { isFavorite: !item.isFavorite });
                    await loadMedia();
                  }}
                  title="Tandai Favorit"
                  className="absolute top-2 right-2 p-1.5 rounded-full bg-[#090617]/75 border border-violet-400/25 text-white hover:bg-violet-600/80 transition-colors cursor-pointer"
                >
                  <Heart className={`h-3.5 w-3.5 ${item.isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
                </button>
              </div>

              <CardContent className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                <div>
                  {renamingId === item.id ? (
                    <div className="flex gap-1">
                      <Input
                        value={renameVal}
                        onChange={(e) => setRenameVal(e.target.value)}
                        className="h-7 text-xs"
                      />
                      <Button
                        size="sm"
                        onClick={async () => {
                          await api.updateMedia(item.id, { title: renameVal });
                          setRenamingId(null);
                          await loadMedia();
                        }}
                      >
                        OK
                      </Button>
                    </div>
                  ) : (
                    <p className="text-sm font-semibold text-white truncate">{item.title}</p>
                  )}
                  <p className="text-[11px] text-violet-200/70 mt-0.5 flex items-center gap-1.5">
                    {item.mediaType === 'image' ? (
                      <ImageIcon className="h-3 w-3 text-violet-300" />
                    ) : item.mediaType === 'video' ? (
                      <Film className="h-3 w-3 text-violet-300" />
                    ) : (
                      <FileAudio className="h-3 w-3 text-violet-300" />
                    )}
                    <span>{item.category}</span>
                    <span>·</span>
                    <span className="font-mono">{formatBytes(item.fileSize)}</span>
                    {item.durationSec > 0 && <span>· {formatDuration(item.durationSec)}</span>}
                  </p>
                  <p className="text-[11px] text-violet-300/65 flex items-center gap-1 mt-0.5">
                    <FolderOpen className="h-3 w-3" /> {item.folder}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-1 pt-2 border-t border-violet-400/15">
                  <div className="flex flex-wrap gap-1">
                    <Button size="sm" variant="secondary" onClick={() => handleUseAsBackground(item)}>
                      <Play className="h-3 w-3" /> Pakai
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const isAudio = item.mediaType === 'audio';
                        const isVideo = item.mediaType === 'video';
                        addToPlaylist({
                          id: `pl-media-${item.id}-${Date.now().toString(36)}`,
                          type: 'media',
                          sourceId: item.id,
                          title: item.title,
                          subtitle: isAudio ? 'Audio' : isVideo ? 'Video' : 'Foto / Gambar',
                          backgroundUrl: item.url,
                          backgroundType: isAudio ? 'color' : isVideo ? 'video' : 'image',
                          operatorNotes: isAudio ? 'audio' : isVideo ? 'video' : 'image',
                          slides: [
                            {
                              id: `med-pl-sl-${item.id}-${Date.now().toString(36)}`,
                              label: item.title,
                              text: '',
                              lines: [],
                              backgroundUrl: isAudio ? undefined : item.url,
                              backgroundType: isAudio ? undefined : isVideo ? 'video' : 'image',
                              isVisualSlide: !isAudio && !isVideo,
                              imageFit: !isAudio && !isVideo ? 'contain' : undefined,
                            },
                          ],
                        });
                        notify(`"${item.title}" ditambahkan ke Playlist.`);
                      }}
                    >
                      <Plus className="h-3 w-3" /> Playlist
                    </Button>
                    {item.mediaType !== 'audio' && (
                      <Button
                        size="sm"
                        variant="live"
                        onClick={() =>
                          void sendItemDirectlyToLive({
                            id: `pl-media-${item.id}`,
                            type: 'media',
                            title: item.title,
                            backgroundUrl: item.url,
                            backgroundType: item.mediaType === 'video' ? 'video' : 'image',
                            operatorNotes: item.mediaType === 'video' ? 'video' : 'image',
                            slides: [
                              {
                                id: `med-sl-${item.id}`,
                                label: item.title,
                                text: '',
                                lines: [],
                                backgroundUrl: item.url,
                                backgroundType: item.mediaType === 'video' ? 'video' : 'image',
                                isVisualSlide: item.mediaType === 'image',
                                imageFit: item.mediaType === 'image' ? 'contain' : undefined,
                              },
                            ],
                          })
                        }
                      >
                        <Send className="h-3 w-3" /> Live
                      </Button>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => {
                        setRenamingId(item.id);
                        setRenameVal(item.title);
                      }}
                      className="p-1.5 text-violet-300/75 hover:text-white rounded-full hover:bg-violet-500/20 transition-colors cursor-pointer"
                      title="Ubah Nama"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={async () => {
                        await api.deleteMedia(item.id);
                        await loadMedia();
                        notify('Media dihapus.');
                      }}
                      className="p-1.5 text-violet-300/75 hover:text-rose-400 rounded-full hover:bg-rose-500/15 transition-colors cursor-pointer"
                      title="Hapus"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <DocumentImportModal
        open={docImportOpen}
        onClose={() => setDocImportOpen(false)}
        onImported={() => {
          setActivePage('easyworship');
        }}
      />
    </div>
  );
}
