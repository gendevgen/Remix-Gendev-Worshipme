import JSZip from 'jszip';
import { api } from '@/src/services/api';
import type { AppSettings, PlaylistItem } from '@/src/types';
import {
  clearAllPersistentMediaBlobs,
  listAllPersistentMediaRecords,
  savePersistentMediaBlob,
} from '@/src/utils/persistentMediaDb';

export const PORTABLE_BACKUP_FORMAT = 'gendev_worshipme_portable_archive';
export const PORTABLE_BACKUP_VERSION = 2;

export const PORTABLE_CLIENT_STORAGE_KEYS = [
  'gendev_full_settings_v2',
  'gendev_settings_sync',
  'gendev_saved_typography_v1',
  'gendev_schedule_default_typography_v1',
  'gendev_media_song_bindings_v1',
  'gendev_safe_live_mode_v1',
  'gendev_console_col_order_v1',
  'gendev_right_widget_order_v1',
  'gendev_typo_toolbar_open_v1',
  'gendev_preview_mode_v1',
  'gendev_hero_collapsed_v1',
  'gendev_quick_tips_hidden_v1',
  'gendev_persisted_folder_media_v1',
  'gendev_youtube_karaoke_queue_v1',
  'gendev_audio_sink_id_v1',
  'gw_stage_theme_mode',
  'gw_stage_lyric_align',
  'gw_stage_lyric_zoom',
] as const;

export interface PortableAssetEntry {
  kind: 'idb' | 'server';
  id?: string;
  originalUrl: string;
  zipPath: string;
  name: string;
  mimeType: string;
  size: number;
}

export interface PortableBackupSummary {
  format: 'gendev-v2' | 'gwbackup-v2' | 'json-backup';
  exportedAt: string;
  appVersion: string;
  sourceMode: 'server' | 'desktop' | 'unknown';
  songCount: number;
  mediaCount: number;
  serviceCount: number;
  playlistCount: number;
  customThemeCount: number;
  customBibleThemeCount: number;
  bookmarkCount: number;
  historyCount: number;
  assetFileCount: number;
  assetTotalBytes: number;
  skippedAssetCount?: number;
  hasLogoConfig: boolean;
  hasScheduleTypography: boolean;
  hasMediaLyricsBindings: boolean;
}

export interface PortableBackupManifest {
  format: typeof PORTABLE_BACKUP_FORMAT;
  version: typeof PORTABLE_BACKUP_VERSION;
  exportedAt: string;
  appVersion: string;
  sourceMode: 'server' | 'desktop' | 'unknown';
  summary: PortableBackupSummary;
  assets: PortableAssetEntry[];
  skippedAssets?: Array<{ name: string; reason: string }>;
}

export interface BackupProgressInfo {
  phase: 'collecting' | 'assets' | 'packaging' | 'unpacking' | 'restoring_assets' | 'restoring_db' | 'finalizing';
  percent: number;
  detail: string;
}

export type BackupRestoreMode = 'merge' | 'replace';

function sanitizeZipSegment(raw: string, fallback = 'asset'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '');
  return cleaned || fallback;
}

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return (raw as T) ?? fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function collectClientStorageState(): Record<string, string> {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return {};
  }
  const out: Record<string, string> = {};
  const allowedSet = new Set<string>(PORTABLE_CLIENT_STORAGE_KEYS);
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i);
    if (!key) continue;
    if (allowedSet.has(key) || key.startsWith('gendev_ai_chat_sessions_')) {
      const val = window.localStorage.getItem(key);
      if (typeof val === 'string') {
        out[key] = val;
      }
    }
  }
  return out;
}

export function extractSettingsFromDatabaseSnapshot(
  dbObj: Record<string, unknown>
): Partial<AppSettings> | null {
  if (dbObj.settings && typeof dbObj.settings === 'object' && !Array.isArray(dbObj.settings)) {
    return dbObj.settings as Partial<AppSettings>;
  }
  if (Array.isArray(dbObj.app_settings)) {
    const row = (dbObj.app_settings as Array<{ key?: string; value_json?: string }>).find(
      (r) => r?.key === 'app_config' && typeof r.value_json === 'string'
    );
    if (row?.value_json) {
      return parseJsonSafe<Partial<AppSettings> | null>(row.value_json, null);
    }
  }
  return null;
}

export function buildBackupSummary(
  dbObj: Record<string, unknown>,
  clientState: Record<string, string>,
  assets: PortableAssetEntry[],
  format: 'gendev-v2' | 'gwbackup-v2' | 'json-backup'
): PortableBackupSummary {
  const songs = Array.isArray(dbObj.songs) ? dbObj.songs : [];
  const media = Array.isArray(dbObj.media_items)
    ? dbObj.media_items
    : Array.isArray(dbObj.media)
    ? dbObj.media
    : [];
  const services = Array.isArray(dbObj.worship_services)
    ? dbObj.worship_services
    : Array.isArray(dbObj.services)
    ? dbObj.services
    : [];
  const bookmarks = Array.isArray(dbObj.bible_bookmarks)
    ? dbObj.bible_bookmarks
    : Array.isArray(dbObj.bookmarks)
    ? dbObj.bookmarks
    : [];
  const history = Array.isArray(dbObj.bible_history)
    ? dbObj.bible_history
    : Array.isArray(dbObj.history)
    ? dbObj.history
    : [];
  const pres =
    (dbObj.presentation_state && typeof dbObj.presentation_state === 'object'
      ? (dbObj.presentation_state as { playlist?: PlaylistItem[] })
      : null) ||
    (dbObj.presentation && typeof dbObj.presentation === 'object'
      ? (dbObj.presentation as { playlist?: PlaylistItem[] })
      : null);

  const dbSettings = extractSettingsFromDatabaseSnapshot(dbObj);
  const localSettings = clientState.gendev_full_settings_v2
    ? parseJsonSafe<Partial<AppSettings> | null>(clientState.gendev_full_settings_v2, null)
    : null;
  const effectiveSettings = localSettings || dbSettings;

  const sourceMode =
    dbObj.mode === 'server' || dbObj.mode === 'desktop'
      ? dbObj.mode
      : Array.isArray(dbObj.app_settings)
      ? 'server'
      : dbObj.settings
      ? 'desktop'
      : 'unknown';

  return {
    format,
    exportedAt: String(dbObj.exportedAt || new Date().toISOString()),
    appVersion: String(dbObj.appVersion || '1.0.0'),
    sourceMode,
    songCount: songs.length,
    mediaCount: media.length,
    serviceCount: services.length,
    playlistCount: Array.isArray(pres?.playlist) ? pres.playlist.length : 0,
    customThemeCount: Array.isArray(effectiveSettings?.customThemes)
      ? effectiveSettings.customThemes.length
      : 0,
    customBibleThemeCount: Array.isArray(effectiveSettings?.customBibleThemes)
      ? effectiveSettings.customBibleThemes.length
      : 0,
    bookmarkCount: bookmarks.length,
    historyCount: history.length,
    assetFileCount: assets.length,
    assetTotalBytes: assets.reduce((acc, a) => acc + (Number(a.size) || 0), 0),
    hasLogoConfig: Boolean(effectiveSettings?.logo),
    hasScheduleTypography: Boolean(clientState.gendev_schedule_default_typography_v1),
    hasMediaLyricsBindings: Boolean(clientState.gendev_media_song_bindings_v1),
  };
}

function collectReferencedServerAssetUrls(
  dbObj: Record<string, unknown>,
  clientState: Record<string, string>
): string[] {
  const urls = new Set<string>();
  const rawAssets = Array.isArray(dbObj.media_assets)
    ? (dbObj.media_assets as Array<{ url?: string }>)
    : [];
  for (const a of rawAssets) {
    if (typeof a?.url === 'string' && (a.url.startsWith('/uploads/') || a.url.startsWith('/generated/'))) {
      urls.add(a.url);
    }
  }

  const scan = (val: unknown, depth = 0) => {
    if (depth > 8 || val == null) return;
    if (typeof val === 'string') {
      const clean = val.split('?')[0].split('#')[0];
      if (clean.startsWith('/uploads/') || clean.startsWith('/generated/')) {
        urls.add(clean);
      }
      return;
    }
    if (Array.isArray(val)) {
      for (const item of val) scan(item, depth + 1);
      return;
    }
    if (typeof val === 'object') {
      for (const k of Object.keys(val as Record<string, unknown>)) {
        scan((val as Record<string, unknown>)[k], depth + 1);
      }
    }
  };

  scan(dbObj);
  for (const k of Object.keys(clientState)) {
    scan(parseJsonSafe(clientState[k], clientState[k]));
  }
  return Array.from(urls);
}

function rewriteAssetUrlsDeep(value: unknown, rewriteMap: Map<string, string>): unknown {
  if (rewriteMap.size === 0 || value == null) return value;
  if (typeof value === 'string') {
    const clean = value.split('?')[0].split('#')[0];
    if (rewriteMap.has(value)) return rewriteMap.get(value);
    if (rewriteMap.has(clean)) return rewriteMap.get(clean);
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => rewriteAssetUrlsDeep(item, rewriteMap));
  }
  if (typeof value === 'object') {
    const next: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      next[k] = rewriteAssetUrlsDeep(v, rewriteMap);
    }
    return next;
  }
  return value;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let j = 0; j < 8; j += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32Update(crc: number, bytes: Uint8Array): number {
  let c = crc ^ 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

async function computeBlobCrc32(blob: Blob): Promise<number> {
  const CHUNK_SIZE = 4 * 1024 * 1024;
  let crc = 0;
  for (let offset = 0; offset < blob.size; offset += CHUNK_SIZE) {
    const slice = blob.slice(offset, Math.min(blob.size, offset + CHUNK_SIZE));
    const buf = await slice.arrayBuffer();
    crc = crc32Update(crc, new Uint8Array(buf));
  }
  return crc >>> 0;
}

async function deflateRawBytes(rawBytes: Uint8Array): Promise<{ method: 0 | 8; payload: ArrayBuffer }> {
  if (typeof CompressionStream !== 'undefined' && rawBytes.byteLength > 256) {
    try {
      const cs = new CompressionStream('deflate-raw');
      const writer = cs.writable.getWriter();
      const copyBuf = new ArrayBuffer(rawBytes.byteLength);
      new Uint8Array(copyBuf).set(rawBytes);
      const writePromise = writer.write(new Uint8Array(copyBuf)).then(() => writer.close());
      const reader = cs.readable.getReader();
      const chunks: Uint8Array[] = [];
      let totalLen = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          chunks.push(value);
          totalLen += value.byteLength;
        }
      }
      await writePromise;
      if (totalLen > 0 && totalLen < rawBytes.byteLength) {
        const outBuf = new ArrayBuffer(totalLen);
        const outView = new Uint8Array(outBuf);
        let pos = 0;
        for (const ch of chunks) {
          outView.set(ch, pos);
          pos += ch.byteLength;
        }
        return { method: 8, payload: outBuf };
      }
    } catch {
      // Fallback cleanly to uncompressed STORE when CompressionStream is unsupported
    }
  }
  const storeBuf = new ArrayBuffer(rawBytes.byteLength);
  new Uint8Array(storeBuf).set(rawBytes);
  return { method: 0, payload: storeBuf };
}

interface ZipWriterRecord {
  nameBytes: Uint8Array;
  method: 0 | 8;
  dosTime: number;
  dosDate: number;
  crc32: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

const MAX_ZIP32_BYTES = 4_100_000_000;

function getDosTimestamp(date = new Date()): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const dosTime =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((date.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f);
  return { dosTime, dosDate };
}

export class StreamingZipBlobBuilder {
  private readonly encoder = new TextEncoder();
  private readonly parts: BlobPart[] = [];
  private readonly records: ZipWriterRecord[] = [];
  private readonly usedPaths = new Set<string>();
  private readonly dosStamp = getDosTimestamp();
  private currentOffset = 0;

  makeUniquePath(candidate: string): string {
    if (!this.usedPaths.has(candidate)) {
      this.usedPaths.add(candidate);
      return candidate;
    }
    const dot = candidate.lastIndexOf('.');
    const base = dot > 0 ? candidate.slice(0, dot) : candidate;
    const ext = dot > 0 ? candidate.slice(dot) : '';
    let counter = 2;
    while (this.usedPaths.has(`${base}_${counter}${ext}`)) {
      counter += 1;
    }
    const next = `${base}_${counter}${ext}`;
    this.usedPaths.add(next);
    return next;
  }

  getEstimatedSize(): number {
    return this.currentOffset;
  }

  private pushEntryHeaderAndData(
    zipPath: string,
    method: 0 | 8,
    crc32: number,
    compressedSize: number,
    uncompressedSize: number,
    dataPart: BlobPart
  ): void {
    const nameBytes = this.encoder.encode(zipPath);
    const localHeaderLen = 30 + nameBytes.byteLength;
    const projectedEnd = this.currentOffset + localHeaderLen + compressedSize;
    if (projectedEnd > MAX_ZIP32_BYTES) {
      throw new Error(
        'Ukuran total paket backup melebihi batas arsip 4 GB. Nonaktifkan opsi "Sertakan file media asli" untuk membuat backup ringkas.'
      );
    }

    const headerBuf = new ArrayBuffer(localHeaderLen);
    const dv = new DataView(headerBuf);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    dv.setUint16(8, method, true);
    dv.setUint16(10, this.dosStamp.dosTime, true);
    dv.setUint16(12, this.dosStamp.dosDate, true);
    dv.setUint32(14, crc32 >>> 0, true);
    dv.setUint32(18, compressedSize >>> 0, true);
    dv.setUint32(22, uncompressedSize >>> 0, true);
    dv.setUint16(26, nameBytes.byteLength, true);
    dv.setUint16(28, 0, true);
    new Uint8Array(headerBuf, 30).set(nameBytes);

    this.records.push({
      nameBytes,
      method,
      dosTime: this.dosStamp.dosTime,
      dosDate: this.dosStamp.dosDate,
      crc32: crc32 >>> 0,
      compressedSize: compressedSize >>> 0,
      uncompressedSize: uncompressedSize >>> 0,
      localHeaderOffset: this.currentOffset >>> 0,
    });

    this.parts.push(headerBuf, dataPart);
    this.currentOffset = projectedEnd;
  }

  async addTextDeflated(zipPath: string, text: string): Promise<void> {
    const rawBytes = this.encoder.encode(text);
    const crc = crc32Update(0, rawBytes);
    const { method, payload } = await deflateRawBytes(rawBytes);
    this.pushEntryHeaderAndData(
      zipPath,
      method,
      crc,
      payload.byteLength,
      rawBytes.byteLength,
      payload
    );
  }

  async addBlobStored(zipPath: string, blob: Blob): Promise<void> {
    const crc = await computeBlobCrc32(blob);
    this.pushEntryHeaderAndData(zipPath, 0, crc, blob.size, blob.size, blob);
  }

  finalize(): Blob {
    const centralDirOffset = this.currentOffset >>> 0;
    let centralDirSize = 0;

    for (const rec of this.records) {
      const cdLen = 46 + rec.nameBytes.byteLength;
      const cdBuf = new ArrayBuffer(cdLen);
      const dv = new DataView(cdBuf);
      dv.setUint32(0, 0x02014b50, true);
      dv.setUint16(4, 20, true);
      dv.setUint16(6, 20, true);
      dv.setUint16(8, 0x0800, true);
      dv.setUint16(10, rec.method, true);
      dv.setUint16(12, rec.dosTime, true);
      dv.setUint16(14, rec.dosDate, true);
      dv.setUint32(16, rec.crc32, true);
      dv.setUint32(20, rec.compressedSize, true);
      dv.setUint32(24, rec.uncompressedSize, true);
      dv.setUint16(28, rec.nameBytes.byteLength, true);
      dv.setUint16(30, 0, true);
      dv.setUint16(32, 0, true);
      dv.setUint16(34, 0, true);
      dv.setUint16(36, 0, true);
      dv.setUint32(38, 0, true);
      dv.setUint32(42, rec.localHeaderOffset, true);
      new Uint8Array(cdBuf, 46).set(rec.nameBytes);
      this.parts.push(cdBuf);
      centralDirSize += cdLen;
    }

    const eocdBuf = new ArrayBuffer(22);
    const eocdDv = new DataView(eocdBuf);
    eocdDv.setUint32(0, 0x06054b50, true);
    eocdDv.setUint16(4, 0, true);
    eocdDv.setUint16(6, 0, true);
    eocdDv.setUint16(8, this.records.length, true);
    eocdDv.setUint16(10, this.records.length, true);
    eocdDv.setUint32(12, centralDirSize >>> 0, true);
    eocdDv.setUint32(16, centralDirOffset >>> 0, true);
    eocdDv.setUint16(20, 0, true);
    this.parts.push(eocdBuf);

    return new Blob(this.parts, { type: 'application/zip' });
  }
}

export async function createPortableBackupArchive(options?: {
  includeMediaAssets?: boolean;
  onProgress?: (info: BackupProgressInfo) => void;
}): Promise<{ blob: Blob; filename: string; manifest: PortableBackupManifest }> {
  const includeMediaAssets = options?.includeMediaAssets !== false;
  const report = options?.onProgress;

  report?.({
    phase: 'collecting',
    percent: 10,
    detail: 'Mengumpulkan lagu, tema, pengaturan, jadwal, dan playlist...',
  });

  const database = await api.exportBackup({ compact: true });
  const clientState = collectClientStorageState();

  const zipWriter = new StreamingZipBlobBuilder();
  const assets: PortableAssetEntry[] = [];
  const skippedAssets: Array<{ name: string; reason: string }> = [];

  if (includeMediaAssets) {
    report?.({
      phase: 'assets',
      percent: 25,
      detail: 'Mengumpulkan file gambar, video, audio, dan logo...',
    });

    const idbRecords = await listAllPersistentMediaRecords();
    const serverUrls = collectReferencedServerAssetUrls(database, clientState);
    const totalAssets = idbRecords.length + serverUrls.length;
    let processed = 0;

    for (let i = 0; i < idbRecords.length; i += 1) {
      const rec = idbRecords[i];
      const safeName = sanitizeZipSegment(rec.name, rec.id);
      const zipPath = zipWriter.makeUniquePath(
        `assets/idb/${sanitizeZipSegment(rec.id)}__${safeName}`
      );
      try {
        await zipWriter.addBlobStored(zipPath, rec.blob);
        assets.push({
          kind: 'idb',
          id: rec.id,
          originalUrl: rec.ref,
          zipPath,
          name: rec.name,
          mimeType: rec.mimeType,
          size: rec.size,
        });
      } catch (err) {
        skippedAssets.push({
          name: rec.name || rec.id,
          reason: err instanceof Error ? err.message : 'File lokal tidak dapat dibaca',
        });
      }
      processed += 1;
      if (totalAssets > 0) {
        report?.({
          phase: 'assets',
          percent: 25 + Math.round((processed / totalAssets) * 40),
          detail: `Menyalin media (${processed}/${totalAssets}): ${rec.name}`,
        });
      }
    }

    for (const url of serverUrls) {
      try {
        const blob = await api.fetchBackupAssetBlob(url);
        if (blob && blob.size > 0) {
          const isGenerated = url.startsWith('/generated/');
          const rawFilename = url.split('/').pop() || `asset-${assets.length + 1}`;
          const safeFile = sanitizeZipSegment(rawFilename, `asset-${assets.length + 1}`);
          const zipPath = zipWriter.makeUniquePath(
            `assets/server/${isGenerated ? 'generated' : 'uploads'}/${safeFile}`
          );
          await zipWriter.addBlobStored(zipPath, blob);
          assets.push({
            kind: 'server',
            originalUrl: url,
            zipPath,
            name: rawFilename,
            mimeType: blob.type || 'application/octet-stream',
            size: blob.size,
          });
        }
      } catch (err) {
        skippedAssets.push({
          name: url,
          reason: err instanceof Error ? err.message : 'Gagal menyalin file server',
        });
      }
      processed += 1;
      if (totalAssets > 0) {
        report?.({
          phase: 'assets',
          percent: 25 + Math.round((processed / totalAssets) * 40),
          detail: `Menyalin file server (${processed}/${totalAssets}): ${url.split('/').pop() || url}`,
        });
      }
    }
  }

  report?.({
    phase: 'packaging',
    percent: 72,
    detail: 'Membuat paket arsip migrasi (.gendev)...',
  });

  const summary: PortableBackupSummary = {
    ...buildBackupSummary(database, clientState, assets, 'gendev-v2'),
    skippedAssetCount: skippedAssets.length,
  };
  const manifest: PortableBackupManifest = {
    format: PORTABLE_BACKUP_FORMAT,
    version: PORTABLE_BACKUP_VERSION,
    exportedAt: summary.exportedAt,
    appVersion: summary.appVersion,
    sourceMode: summary.sourceMode,
    summary,
    assets,
    ...(skippedAssets.length > 0 ? { skippedAssets } : {}),
  };

  await zipWriter.addTextDeflated('manifest.json', JSON.stringify(manifest, null, 2));
  await zipWriter.addTextDeflated('database.json', JSON.stringify(database));
  await zipWriter.addTextDeflated('client-state.json', JSON.stringify(clientState, null, 2));

  report?.({
    phase: 'packaging',
    percent: 94,
    detail: 'Menyelesaikan pengemasan file .gendev...',
  });

  const blob = zipWriter.finalize();

  const dateTag = new Date().toISOString().slice(0, 10);
  const filename = `gendev-worshipme-migrasi-${dateTag}.gendev`;

  report?.({
    phase: 'packaging',
    percent: 100,
    detail: 'Paket backup siap diunduh.',
  });

  return { blob, filename, manifest };
}

export async function isZipArchiveFile(file: Blob): Promise<boolean> {
  if (file.size >= 4) {
    const header = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    if (header[0] === 0x50 && header[1] === 0x4b && (header[2] === 0x03 || header[2] === 0x05)) {
      return true;
    }
  }
  return false;
}

export async function inspectPortableBackupFile(file: File): Promise<PortableBackupSummary> {
  const isZip = await isZipArchiveFile(file);
  if (isZip) {
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const manifestEntry = zip.file('manifest.json');
    const databaseEntry = zip.file('database.json');
    const clientEntry = zip.file('client-state.json');

    if (manifestEntry) {
      const parsedManifest = JSON.parse(await manifestEntry.async('string')) as Partial<PortableBackupManifest>;
      if (parsedManifest.summary) {
        return {
          ...parsedManifest.summary,
          format: 'gendev-v2',
        };
      }
    }
    if (!databaseEntry) {
      throw new Error('Arsip .gendev tidak lengkap (database.json tidak ditemukan).');
    }
    const dbObj = JSON.parse(await databaseEntry.async('string')) as Record<string, unknown>;
    const clientState = clientEntry
      ? (JSON.parse(await clientEntry.async('string')) as Record<string, string>)
      : {};
    return buildBackupSummary(dbObj, clientState, [], 'gendev-v2');
  }

  const text = await file.text();
  const parsed = JSON.parse(text) as Record<string, unknown>;
  if (!parsed || typeof parsed !== 'object' || !parsed.exportedAt) {
    throw new Error('File backup tidak valid. Pilih file .gendev atau .json dari GENDEV WORSHIPME.');
  }
  const embeddedClientState =
    parsed.clientState && typeof parsed.clientState === 'object'
      ? (parsed.clientState as Record<string, string>)
      : {};
  return buildBackupSummary(parsed, embeddedClientState, [], 'json-backup');
}

export async function restorePortableBackupFile(
  file: File,
  options?: {
    mode?: BackupRestoreMode;
    onProgress?: (info: BackupProgressInfo) => void;
  }
): Promise<{
  summary: PortableBackupSummary;
  restoredAssets: number;
  mode: BackupRestoreMode;
}> {
  const mode: BackupRestoreMode = options?.mode === 'replace' ? 'replace' : 'merge';
  const report = options?.onProgress;

  report?.({
    phase: 'unpacking',
    percent: 10,
    detail: 'Membaca file backup...',
  });

  const isZip = await isZipArchiveFile(file);
  let dbObj: Record<string, unknown> = {};
  let clientState: Record<string, string> = {};
  let manifestAssets: PortableAssetEntry[] = [];
  let zip: JSZip | null = null;

  if (isZip) {
    zip = await JSZip.loadAsync(await file.arrayBuffer());
    const dbFile = zip.file('database.json');
    if (!dbFile) {
      throw new Error('Arsip .gendev rusak atau tidak berisi database.json.');
    }
    dbObj = JSON.parse(await dbFile.async('string')) as Record<string, unknown>;
    const clientFile = zip.file('client-state.json');
    if (clientFile) {
      try {
        clientState = JSON.parse(await clientFile.async('string')) as Record<string, string>;
      } catch {
        clientState = {};
      }
    }
    const manifestFile = zip.file('manifest.json');
    if (manifestFile) {
      try {
        const mf = JSON.parse(await manifestFile.async('string')) as Partial<PortableBackupManifest>;
        if (Array.isArray(mf.assets)) {
          manifestAssets = mf.assets;
        }
      } catch {
        manifestAssets = [];
      }
    }
  } else {
    const parsed = JSON.parse(await file.text()) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || !parsed.exportedAt) {
      throw new Error('Format file backup JSON tidak valid.');
    }
    dbObj = parsed;
    if (parsed.clientState && typeof parsed.clientState === 'object') {
      clientState = parsed.clientState as Record<string, string>;
    }
  }

  if (mode === 'replace' && isZip && manifestAssets.length > 0) {
    await clearAllPersistentMediaBlobs();
  }

  let restoredAssets = 0;
  const urlRewriteMap = new Map<string, string>();

  if (zip && manifestAssets.length > 0) {
    report?.({
      phase: 'restoring_assets',
      percent: 25,
      detail: `Memulihkan ${manifestAssets.length} file media & logo...`,
    });

    for (let i = 0; i < manifestAssets.length; i += 1) {
      const asset = manifestAssets[i];
      const entry = zip.file(asset.zipPath);
      if (!entry) continue;
      const rawBuf = await entry.async('arraybuffer');
      const blob = new Blob([rawBuf], { type: asset.mimeType || 'application/octet-stream' });

      if (asset.kind === 'idb' && asset.id) {
        await savePersistentMediaBlob(asset.id, blob, asset.name || asset.id, asset.mimeType);
        restoredAssets += 1;
      } else if (asset.kind === 'server' && asset.originalUrl) {
        const uploaded = await api.uploadBackupAssetBlob(asset.originalUrl, blob);
        if (uploaded?.ok) {
          restoredAssets += 1;
        } else {
          // Laptop B is running in Standalone Desktop mode without a Node file server:
          // persist the server media into IndexedDB and remap references automatically.
          const fallbackId = `migrated-${sanitizeZipSegment(asset.name, String(i))}-${i}`;
          const saved = await savePersistentMediaBlob(
            fallbackId,
            blob,
            asset.name || fallbackId,
            asset.mimeType
          );
          urlRewriteMap.set(asset.originalUrl, saved.ref);
          restoredAssets += 1;
        }
      }

      report?.({
        phase: 'restoring_assets',
        percent: 25 + Math.round(((i + 1) / manifestAssets.length) * 40),
        detail: `Memulihkan file (${i + 1}/${manifestAssets.length}): ${asset.name}`,
      });
    }
  }

  // Rewrite any server URLs if Laptop B remapped them to IndexedDB
  if (urlRewriteMap.size > 0) {
    dbObj = rewriteAssetUrlsDeep(dbObj, urlRewriteMap) as Record<string, unknown>;
    const nextClientState: Record<string, string> = {};
    for (const [k, rawVal] of Object.entries(clientState)) {
      const parsedVal = parseJsonSafe<unknown>(rawVal, rawVal);
      if (typeof parsedVal === 'object' && parsedVal !== null) {
        nextClientState[k] = JSON.stringify(rewriteAssetUrlsDeep(parsedVal, urlRewriteMap));
      } else if (typeof parsedVal === 'string') {
        nextClientState[k] = String(rewriteAssetUrlsDeep(parsedVal, urlRewriteMap));
      } else {
        nextClientState[k] = rawVal;
      }
    }
    clientState = nextClientState;
  }

  report?.({
    phase: 'restoring_db',
    percent: 75,
    detail: 'Memulihkan lagu, tema, jadwal, playlist, dan pengaturan...',
  });

  await api.restoreBackup({ ...dbObj, mode });

  report?.({
    phase: 'finalizing',
    percent: 90,
    detail: 'Menyelaraskan konfigurasi lokal...',
  });

  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    if (mode === 'replace') {
      for (const key of PORTABLE_CLIENT_STORAGE_KEYS) {
        window.localStorage.removeItem(key);
      }
    }
    for (const [key, val] of Object.entries(clientState)) {
      if (typeof val === 'string') {
        try {
          window.localStorage.setItem(key, val);
        } catch {
          // Ignore quota errors on individual optional client keys
        }
      }
    }

    // Ensure gendev_full_settings_v2, gendev_settings_sync, and gendev_saved_typography_v1
    // reflect the authoritative restored settings even when restoring a JSON backup or server->client sync.
    try {
      const authoritativeSettings = await api.getSettings();
      if (authoritativeSettings && typeof authoritativeSettings === 'object') {
        const clientSettingsRaw = clientState.gendev_full_settings_v2
          ? parseJsonSafe<Partial<AppSettings> | null>(clientState.gendev_full_settings_v2, null)
          : null;
        const effectiveSettings: AppSettings = clientSettingsRaw
          ? {
              ...authoritativeSettings,
              ...clientSettingsRaw,
              general: { ...authoritativeSettings.general, ...(clientSettingsRaw.general || {}) },
              appearance: { ...authoritativeSettings.appearance, ...(clientSettingsRaw.appearance || {}) },
              display: { ...authoritativeSettings.display, ...(clientSettingsRaw.display || {}) },
              typography: { ...authoritativeSettings.typography, ...(clientSettingsRaw.typography || {}) },
              bibleTypography: {
                ...(authoritativeSettings.bibleTypography || {}),
                ...(clientSettingsRaw.bibleTypography || {}),
              } as AppSettings['bibleTypography'],
              logo: {
                ...(authoritativeSettings.logo || {}),
                ...(clientSettingsRaw.logo || {}),
              } as AppSettings['logo'],
            }
          : authoritativeSettings;

        if (clientSettingsRaw) {
          await api.saveSettings(effectiveSettings).catch(() => {});
        }
        window.localStorage.setItem('gendev_full_settings_v2', JSON.stringify(effectiveSettings));
        window.localStorage.setItem('gendev_settings_sync', JSON.stringify(effectiveSettings));
        window.localStorage.setItem(
          'gendev_saved_typography_v1',
          JSON.stringify(effectiveSettings.typography)
        );
      }
    } catch {
      // Ignore post-restore settings sync failure
    }
  }

  const summary = buildBackupSummary(
    dbObj,
    clientState,
    manifestAssets,
    isZip ? 'gendev-v2' : 'json-backup'
  );

  report?.({
    phase: 'finalizing',
    percent: 100,
    detail: 'Semua data berhasil dipulihkan!',
  });

  return { summary, restoredAssets, mode };
}

export function formatBackupBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
