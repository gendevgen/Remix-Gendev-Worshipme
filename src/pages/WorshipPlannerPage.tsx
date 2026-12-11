import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Copy,
  Edit3,
  FilePlus2,
  HandHeart,
  ListMusic,
  Play,
  Plus,
  Save,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { api } from '@/src/services/api';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import {
  buildCustomScheduleSlides,
  DEFAULT_PRAYER_TEXT,
  DEFAULT_PRAYER_TITLE,
  DEFAULT_ROSTER_TEXT,
  DEFAULT_ROSTER_TITLE,
  getDefaultBackgroundForScheduleKind,
} from '@/src/utils/scheduleSlides';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/src/components/ui/controls';
import { Input, Textarea } from '@/src/components/ui/input';
import type { PlaylistItem, ServiceItemType, ServiceOrderItem, Song, WorshipService } from '@/src/types';

const LITURGY_TYPES: Array<{ value: ServiceItemType; label: string }> = [
  { value: 'countdown', label: '1. Countdown' },
  { value: 'opening', label: '2. Opening' },
  { value: 'roster', label: '3. Jadwal Pelayanan' },
  { value: 'praise', label: '4. Praise' },
  { value: 'worship', label: '5. Worship' },
  { value: 'prayer', label: '6. Doa-Doa / Prayer' },
  { value: 'bible', label: '7. Bible Reading' },
  { value: 'sermon', label: '8. Sermon' },
  { value: 'offering', label: '9. Offering' },
  { value: 'announcement', label: '10. Announcement' },
  { value: 'closing', label: '11. Closing' },
];

const EMPTY_ITEM_FORM: Partial<ServiceOrderItem> = {
  orderType: 'roster',
  title: '',
  durationMin: 5,
  songId: '',
  bibleRef: '',
  contentText: '',
  notes: '',
};

export function WorshipPlannerPage() {
  const { setPlaylistAndSync, sendPlaylistItemToPreview, setActivePage, buildSongPlaylistItem, notify } = useWorshipStore();
  const [services, setServices] = useState<WorshipService[]>([]);
  const [songs, setSongs] = useState<Song[]>([]);
  const [selected, setSelected] = useState<WorshipService | null>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemForm, setItemForm] = useState<Partial<ServiceOrderItem>>(EMPTY_ITEM_FORM);
  const [deleteConfirmService, setDeleteConfirmService] = useState<WorshipService | null>(null);
  const [deletingService, setDeletingService] = useState(false);

  const loadData = useCallback(async () => {
    const [srvList, songList] = await Promise.all([api.getServices(), api.getSongs()]);
    setServices(srvList);
    setSongs(songList);
    setSelected((prev) => srvList.find((s) => s.id === prev?.id) ?? srvList[0] ?? null);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateService = async () => {
    const created = await api.createService({
      title: 'Ibadah Raya Baru',
      serviceDate: new Date().toISOString().slice(0, 10),
      theme: 'Kasih & Pengharapan',
      isTemplate: false,
      notes: '',
      items: [],
    });
    await loadData();
    const list = await api.getServices();
    setSelected(list.find((s) => s.id === created.id) ?? null);
    setEditingItemId(null);
    setItemForm(EMPTY_ITEM_FORM);
    notify('Susunan ibadah baru dibuat.');
  };

  const handleSaveSelected = async () => {
    if (!selected) return;
    await api.updateService(selected.id, selected);
    await loadData();
    notify(`Susunan "${selected.title}" tersimpan.`);
  };

  const handleConfirmDeleteService = async () => {
    if (!deleteConfirmService) return;
    setDeletingService(true);
    try {
      const target = deleteConfirmService;
      await api.deleteService(target.id);
      const nextList = await api.getServices();
      setServices(nextList);
      setSelected((prev) => {
        if (prev?.id !== target.id) return prev;
        return nextList[0] ?? null;
      });
      setDeleteConfirmService(null);
      notify(`Jadwal "${target.title}" berhasil dihapus.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menghapus jadwal ibadah.');
    } finally {
      setDeletingService(false);
    }
  };

  const handleStartEditItem = (item: ServiceOrderItem) => {
    setEditingItemId(item.id);
    setItemForm({
      orderType: item.orderType,
      title: item.title,
      durationMin: item.durationMin,
      songId: item.songId || '',
      bibleRef: item.bibleRef || '',
      contentText: item.contentText || '',
      notes: item.notes || '',
    });
  };

  const handleCancelEdit = () => {
    setEditingItemId(null);
    setItemForm(EMPTY_ITEM_FORM);
  };

  const handleSaveItemForm = () => {
    if (!selected || !itemForm.title?.trim()) {
      notify('Isi judul bagian terlebih dahulu.');
      return;
    }

    const nextItem: ServiceOrderItem = {
      id: editingItemId || `item-${Date.now()}`,
      orderType: itemForm.orderType || 'announcement',
      title: itemForm.title.trim(),
      durationMin: Number(itemForm.durationMin || 5),
      songId: itemForm.songId || undefined,
      bibleRef: itemForm.bibleRef?.trim() || undefined,
      contentText: itemForm.contentText?.trim() || undefined,
      notes: itemForm.notes?.trim() || undefined,
    };

    const nextItems = editingItemId
      ? selected.items.map((it) => (it.id === editingItemId ? nextItem : it))
      : [...selected.items, nextItem];

    setSelected({ ...selected, items: nextItems });
    setEditingItemId(null);
    setItemForm(EMPTY_ITEM_FORM);
    notify(editingItemId ? `Bagian "${nextItem.title}" diperbarui.` : `Bagian "${nextItem.title}" ditambahkan.`);
  };

  const moveServiceItem = (idx: number, dir: -1 | 1) => {
    if (!selected) return;
    const target = idx + dir;
    if (target < 0 || target >= selected.items.length) return;
    const copy = [...selected.items];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    setSelected({ ...selected, items: copy });
  };

  const handleFillRosterTemplate = () => {
    setItemForm((prev) => ({
      ...prev,
      orderType: 'roster',
      title: DEFAULT_ROSTER_TITLE,
      contentText: DEFAULT_ROSTER_TEXT,
      songId: '',
    }));
  };

  const handleFillPrayerTemplate = () => {
    setItemForm((prev) => ({
      ...prev,
      orderType: 'prayer',
      title: DEFAULT_PRAYER_TITLE,
      contentText: DEFAULT_PRAYER_TEXT,
      songId: '',
    }));
  };

  const handlePushToPlaylist = async () => {
    if (!selected) return;
    const playlistItems: PlaylistItem[] = [];

    for (const item of selected.items) {
      if (item.songId) {
        const song = songs.find((s) => s.id === item.songId);
        if (song) {
          const built = buildSongPlaylistItem(song, { idPrefix: `pl-${item.id}-` });
          playlistItems.push({
            ...built,
            subtitle: item.orderType || built.subtitle,
            operatorNotes: item.notes || built.operatorNotes,
          });
          continue;
        }
      }

      if (item.orderType === 'bible') {
        const textLines = (item.contentText || item.title)
          .split('\n\n')
          .map((l) => l.trim())
          .filter(Boolean);
        playlistItems.push({
          id: `pl-${item.id}`,
          type: 'bible',
          title: item.title,
          subtitle: item.bibleRef || 'Alkitab',
          rawLyrics: item.contentText || item.title,
          backgroundUrl: '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg',
          backgroundType: 'image',
          operatorNotes: item.notes,
          slides: textLines.map((block, idx) => ({
            id: `${item.id}-sl-${idx}`,
            label: item.bibleRef || item.title,
            sectionType: 'scripture',
            text: block,
            lines: block.split('\n').filter(Boolean),
            reference: item.bibleRef,
          })),
        });
        continue;
      }

      const customKind =
        item.orderType === 'roster'
          ? 'roster'
          : item.orderType === 'prayer'
          ? 'prayer'
          : item.orderType === 'sermon'
          ? 'sermon'
          : item.orderType === 'countdown'
          ? 'countdown'
          : 'announcement';

      const slides = buildCustomScheduleSlides(customKind, item.title, item.contentText || item.title, `pl-${item.id}`);

      playlistItems.push({
        id: `pl-${item.id}`,
        type: customKind,
        title: item.title,
        subtitle: item.bibleRef || item.orderType,
        rawLyrics: item.contentText || item.title,
        backgroundUrl: item.backgroundUrl || getDefaultBackgroundForScheduleKind(customKind),
        backgroundType: 'image',
        operatorNotes: item.notes,
        slides,
      });
    }

    await setPlaylistAndSync(playlistItems);
    if (playlistItems[0]) {
      sendPlaylistItemToPreview(playlistItems[0], 0);
    }
    setActivePage('easyworship');
    notify(`${playlistItems.length} item dari "${selected.title}" dimuat ke Konsol Live!`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 gw-glass-panel rounded-2xl px-5 py-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Jadwal Ibadah &amp; Editor Schedule
          </h1>
          <p className="text-xs text-violet-200/75 mt-0.5">
            Susun dan edit Jadwal Pelayanan, Doa-Doa, Lagu, Ayat Alkitab, dan Pengumuman secara manual lalu kirim ke Konsol Live
          </p>
        </div>

        <Button onClick={() => void handleCreateService()}>
          <Plus className="h-4 w-4" /> Buat Jadwal Ibadah
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Service List */}
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Jadwal &amp; Template ({services.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {services.length === 0 ? (
              <p className="text-xs text-violet-200/70 text-center py-6">
                Belum ada jadwal ibadah tersimpan. Klik &ldquo;Buat Jadwal Ibadah&rdquo; untuk membuat baru.
              </p>
            ) : (
              services.map((srv) => (
                <div
                  key={srv.id}
                  onClick={() => {
                    setSelected(srv);
                    setEditingItemId(null);
                    setItemForm(EMPTY_ITEM_FORM);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelected(srv);
                      setEditingItemId(null);
                      setItemForm(EMPTY_ITEM_FORM);
                    }
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                    selected?.id === srv.id
                      ? 'gw-pill-active text-white border-violet-400/60'
                      : 'border-violet-400/15 bg-[#0D0822]/80 hover:border-violet-400/40 text-violet-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold truncate flex-1">{srv.title}</p>
                    <div className="flex items-center gap-1 shrink-0">
                      <CalendarDays className="h-4 w-4 text-violet-300" />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteConfirmService(srv);
                        }}
                        title={`Hapus jadwal "${srv.title}"`}
                        aria-label={`Hapus jadwal ${srv.title}`}
                        className="p-1.5 rounded-lg text-violet-200/75 hover:text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-violet-200/70 mt-0.5 tabular-nums">
                    {srv.isTemplate ? 'Template Liturgi' : srv.serviceDate} · {srv.items.length} item
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Service Editor */}
        <Card className="lg:col-span-8">
          {selected ? (
            <>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle>{selected.title}</CardTitle>
                  <CardDescription>Tema: {selected.theme || '-'}</CardDescription>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => void handleSaveSelected()}>
                    <Save className="h-3.5 w-3.5" /> Simpan
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await api.duplicateService(selected.id, false);
                      await loadData();
                      notify('Jadwal ibadah diduplikasi.');
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" /> Duplicate
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await api.duplicateService(selected.id, true, `Template: ${selected.title}`);
                      await loadData();
                      notify('Disimpan sebagai Template.');
                    }}
                  >
                    <FilePlus2 className="h-3.5 w-3.5" /> Template
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => setDeleteConfirmService(selected)}
                    title="Hapus jadwal ibadah ini"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Hapus Jadwal
                  </Button>
                  <Button size="sm" variant="live" onClick={() => void handlePushToPlaylist()}>
                    <Play className="h-3.5 w-3.5" /> Kirim ke Konsol Live
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Input
                    value={selected.title}
                    onChange={(e) => setSelected({ ...selected, title: e.target.value })}
                    placeholder="Judul Ibadah"
                  />
                  <Input
                    type="date"
                    value={selected.serviceDate}
                    onChange={(e) => setSelected({ ...selected, serviceDate: e.target.value })}
                  />
                  <Input
                    value={selected.theme}
                    onChange={(e) => setSelected({ ...selected, theme: e.target.value })}
                    placeholder="Tema Ibadah"
                  />
                </div>

                {/* Liturgy Order Items with Edit + Reorder + Delete */}
                <div className="space-y-2">
                  {selected.items.map((item, idx) => (
                    <div
                      key={item.id}
                      className={`rounded-xl border p-3 flex items-center justify-between gap-3 transition-colors ${
                        editingItemId === item.id
                          ? 'border-violet-400/70 bg-violet-600/20'
                          : 'border-violet-400/15 bg-[#0D0822]/80 hover:border-violet-400/30'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-violet-300 tabular-nums">
                          {idx + 1}. {item.orderType === 'roster' ? 'JADWAL PELAYANAN' : item.orderType === 'prayer' ? 'DOA-DOA' : item.orderType.toUpperCase()} · {item.durationMin} menit
                        </p>
                        <p className="text-sm font-medium text-white truncate">{item.title}</p>
                        {(item.bibleRef || item.contentText || item.notes) && (
                          <p className="text-xs text-violet-200/70 truncate mt-0.5">
                            {item.bibleRef ? `Ayat: ${item.bibleRef} · ` : ''}
                            {item.contentText ? item.contentText.replace(/\n/g, ' | ') : item.notes}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEditItem(item)}
                          className="p-1.5 rounded-full text-violet-300/75 hover:text-white hover:bg-violet-500/20 cursor-pointer"
                          title="Edit bagian ini"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveServiceItem(idx, -1)}
                          className="p-1.5 rounded-full text-violet-300/75 hover:text-white hover:bg-violet-500/20 cursor-pointer"
                          title="Naikkan urutan"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveServiceItem(idx, 1)}
                          className="p-1.5 rounded-full text-violet-300/75 hover:text-white hover:bg-violet-500/20 cursor-pointer"
                          title="Turunkan urutan"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingItemId === item.id) handleCancelEdit();
                            setSelected({ ...selected, items: selected.items.filter((i) => i.id !== item.id) });
                          }}
                          className="p-1.5 rounded-full text-violet-300/75 hover:text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                          title="Hapus bagian"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {selected.items.length === 0 && (
                    <p className="text-xs text-violet-200/70 text-center py-6">
                      Belum ada item di susunan ibadah ini. Gunakan editor di bawah untuk menambah Jadwal Pelayanan, Doa-Doa, atau Lagu.
                    </p>
                  )}
                </div>

                {/* Add / Edit Order Item Form */}
                <div className="rounded-xl border border-violet-400/20 bg-[#0D0822]/85 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-white flex items-center gap-1.5">
                      <ListMusic className="h-3.5 w-3.5 text-violet-300" />
                      {editingItemId ? 'Edit Bagian Acara Ibadah' : 'Tambah Bagian Acara Manual (Jadwal Pelayanan, Doa, Lagu, dll)'}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleFillRosterTemplate}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-violet-400/35 bg-violet-500/15 text-[11px] font-medium text-violet-200 hover:bg-violet-500/25 cursor-pointer"
                      >
                        <Users className="h-3 w-3" /> Template Jadwal Pelayanan
                      </button>
                      <button
                        type="button"
                        onClick={handleFillPrayerTemplate}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-fuchsia-400/35 bg-fuchsia-500/15 text-[11px] font-medium text-fuchsia-200 hover:bg-fuchsia-500/25 cursor-pointer"
                      >
                        <HandHeart className="h-3 w-3" /> Template Doa-Doa
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={itemForm.orderType}
                      onChange={(e) => setItemForm({ ...itemForm, orderType: e.target.value as ServiceItemType })}
                      className="h-9 rounded-xl border border-violet-400/25 bg-[#0D0822]/90 text-white px-2.5 text-xs outline-none focus:border-violet-400"
                    >
                      {LITURGY_TYPES.map((lt) => (
                        <option key={lt.value} value={lt.value} className="bg-[#140E2C]">
                          {lt.label}
                        </option>
                      ))}
                    </select>
                    <Input
                      value={itemForm.title || ''}
                      onChange={(e) => setItemForm({ ...itemForm, title: e.target.value })}
                      placeholder="Judul Bagian (mis. IBADAH RABU 02-12-2026)"
                    />
                    <select
                      value={itemForm.songId || ''}
                      onChange={(e) => {
                        const song = songs.find((s) => s.id === e.target.value);
                        setItemForm({
                          ...itemForm,
                          songId: e.target.value,
                          title: itemForm.title || song?.title || '',
                        });
                      }}
                      className="h-9 rounded-xl border border-violet-400/25 bg-[#0D0822]/90 text-white px-2.5 text-xs outline-none focus:border-violet-400"
                    >
                      <option value="" className="bg-[#140E2C]">-- Pilih Lagu (Opsional) --</option>
                      {songs.map((s) => (
                        <option key={s.id} value={s.id} className="bg-[#140E2C]">
                          {s.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Input
                      value={itemForm.bibleRef || ''}
                      onChange={(e) => setItemForm({ ...itemForm, bibleRef: e.target.value })}
                      placeholder="Referensi Ayat (mis. Yohanes 3:16)"
                    />
                    <Input
                      value={itemForm.notes || ''}
                      onChange={(e) => setItemForm({ ...itemForm, notes: e.target.value })}
                      placeholder="Catatan operator"
                    />
                  </div>

                  <Textarea
                    rows={6}
                    value={itemForm.contentText || ''}
                    onChange={(e) => setItemForm({ ...itemForm, contentText: e.target.value })}
                    placeholder={
                      itemForm.orderType === 'roster'
                        ? 'IBADAH RABU 02-12-2026\nPDT: D.SIMAMORA\nWL: BUTAR-BUTAR\nMUSIK: MARE-MARE\nSINGER1: YOGI SILALAHI\nSINGER2: BR.TAMPU\nMULTIMEDIA: MORGAN MANALU\nDOA PEMBUKA: TINDAON\nDOA SYAFA\'AT: SILITONGA'
                        : 'Ketik isi Doa-Doa / Pengumuman / Poin Khotbah... (Enter 2x untuk slide baru)'
                    }
                    className="font-mono text-xs"
                  />

                  <div className="flex justify-end gap-2">
                    {editingItemId && (
                      <Button size="sm" variant="outline" onClick={handleCancelEdit}>
                        <X className="h-3.5 w-3.5" /> Batal Edit
                      </Button>
                    )}
                    <Button size="sm" onClick={handleSaveItemForm}>
                      {editingItemId ? <Save className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                      {editingItemId ? 'Simpan Perubahan Bagian' : 'Tambah ke Susunan'}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </>
          ) : (
            <CardContent className="py-12 text-center text-sm text-violet-200/70">
              Pilih atau buat jadwal ibadah baru.
            </CardContent>
          )}
        </Card>
      </div>

      <Dialog open={Boolean(deleteConfirmService)} onOpenChange={(o) => !o && !deletingService && setDeleteConfirmService(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus Jadwal Ibadah?</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-violet-100/90 leading-relaxed">
              Jadwal <span className="font-semibold text-white">&ldquo;{deleteConfirmService?.title}&rdquo;</span> akan dihapus secara permanen dari daftar Jadwal &amp; Template.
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
    </div>
  );
}
