import type {
  AIProviderConfig,
  AppSettings,
  BibleBookmark,
  BibleHistoryItem,
  BibleVerse,
  BibleVersion,
  LiveState,
  LyricsSourceCandidate,
  LyricsSourceId,
  LyricsSourceStatus,
  MediaItem,
  PlaylistItem,
  RemoteDevice,
  ServiceOrderItem,
  SlideContent,
  Song,
  StageState,
  VoiceModelInfo,
  VoiceSearchResult,
  WorshipService,
  YouTubeVideoItem,
} from '@/src/types';
import { DEPMUS_EMBEDDED_SONGS } from '@/src/data/depmusSongs';
import {
  parseAlkitabAppSearchHtml,
  parseAlkitabAppSongHtml,
  parseKidungWpJsonPosts,
  parseUnlimitedWorshipSearchHtml,
  parseUnlimitedWorshipSongHtml,
  scoreSongCandidate,
  stripChordsFromLyrics,
} from '@/src/utils/onlineLyricsParsers';
import {
  buildYouTubeWatchUrl,
  extractYouTubeVideoId,
  fetchYouTubeOEmbedClient,
  getYouTubeThumbnailUrl,
  resolveYouTubeDirectStream,
  searchYouTubeMirrors,
} from '@/src/utils/youtube';
import {
  BIBLE_BOOKS,
  findBibleBook,
  formatIndonesianBibleRefVerbose,
  formatParsedBibleRef,
  parseAndValidateBibleImport,
  parseIndonesianBibleVoiceQuery,
} from '@/src/utils/bibleEngine';
import {
  DEFAULT_TYPOGRAPHY,
  formatLyricsPerLineClean,
  generateSlidesFromLyrics,
} from '@/src/utils/dynamicLyrics';
import {
  analyzeSongCuesHeuristic,
  formatLyricsEnterPerBaris,
  runGeneralLyricsCleanup,
} from '@/src/utils/lyricsTools';
import {
  DEPMUS_AS_EMBEDDED_SONGS,
  EMBEDDED_BIBLE_VERSES,
  EMBEDDED_SONGS,
} from '@/src/data/embeddedCatalog';
import {
  callTauriPersonalGeminiChat,
  clearTauriStorageCache,
  ensureTauriStorageDirs,
  fetchInternetText,
  getTauriDefaultStoragePaths,
  getTauriLanStageServerInfo,
  getTauriPersonalGeminiStatus,
  httpPostJsonDesktop,
  inspectTauriStorageDirs,
  isTauriDesktop,
  openTauriStorageFolder,
  pickTauriStorageFolder,
  readTauriStorageFileBase64,
  saveFileToTauriStorage,
  scanTauriStorageMediaFiles,
  type StorageFolderStat,
  type StoragePathsInfo,
  type TauriPersonalGeminiStatus,
} from '@/src/services/platform';
import {
  base64ToBlob,
  deletePersistentMediaBlob,
  IDB_MEDIA_PREFIX,
  savePersistentMediaBlob,
} from '@/src/utils/persistentMediaDb';
import {
  DEFAULT_BIBLE_TYPOGRAPHY,
  DEFAULT_LOGO_CONFIG,
} from '@/src/utils/worshipThemes';

const STORAGE_PREFIX = 'gendev_desktop_v1_';

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
  } catch {
    // Ignore quota errors
  }
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const DEFAULT_DESKTOP_SETTINGS: AppSettings = {
  general: {
    churchName: 'Gereja Kristen Modern',
    autoSaveEnabled: true,
    autoSaveIntervalSec: 15,
    crashRecoveryEnabled: true,
    installationProfile: 'standard',
    lowSpecMode: false,
  },
  appearance: {
    theme: 'dark',
    accentColor: 'violet',
    language: 'id',
    compactSidebar: false,
  },
  display: {
    projectorMonitorId: 'display-2',
    stageMonitorId: 'display-3',
    projectorResolution: '1920x1080',
    fullscreenOnLaunch: true,
    outputPosition: {
      useCustomPosition: false,
      left: 1920,
      top: 0,
      width: 1920,
      height: 1080,
    },
  },
  typography: { ...DEFAULT_TYPOGRAPHY },
  bibleTypography: { ...DEFAULT_BIBLE_TYPOGRAPHY },
  logo: { ...DEFAULT_LOGO_CONFIG },
  defaultThemeId: 'theme-motion-fire-rays',
  customThemes: [],
  customBibleThemes: [],
  songThemeMap: {},
  bible: {
    defaultVersionId: 'tb-id',
    showVerseNumbers: true,
    showVersionOnProjector: true,
    versesPerSlide: 1,
  },
  voice: {
    activeModelId: 'vosk-model-small-id',
    microphoneDeviceId: 'default',
    speechLanguage: 'id-ID',
    autoLoadModelOnStartup: false,
    offlineOnlyMode: true,
  },
  media: {
    fadeDurationSec: 3,
    autoFadeNearEndSec: 4,
    hardwareAcceleration: true,
    thumbnailCaching: true,
  },
  storage: {
    mediaLibraryLocation: 'data/media',
    importFolder: 'data/imports',
    cacheLocation: 'data/cache',
    aiOutputLocation: 'data/ai-outputs',
    backupLocation: 'data/backups',
  },
  network: {
    remoteServerEnabled: true,
    remotePort: 3000,
    bindLocalOnly: true,
    requirePairingCode: true,
  },
  shortcuts: {
    nextSlide: 'ArrowRight',
    prevSlide: 'ArrowLeft',
    takeLive: 'Enter',
    blackScreen: 'b',
    clearScreen: 'c',
    toggleLock: 'l',
  },
  updates: {
    channel: 'stable',
    autoCheckUpdates: false,
    currentVersion: '1.0.0',
  },
};

const SEED_SONGS_RAW: Array<{
  id: string;
  title: string;
  artist: string;
  author: string;
  category: string;
  theme: string;
  rawLyrics: string;
}> = [
  {
    id: 'song-1',
    title: 'Bapa Engkau Sungguh Baik',
    artist: 'Tim Pujian Jemaat',
    author: 'Kasih Bapa',
    category: 'Pujian & Penyembahan',
    theme: 'Syukur & Kasih Tuhan',
    rawLyrics: `[Bait 1]
Bapa Engkau sungguh baik
Kasih-Mu melimpah di hidupku
Bapa kubert'rima kasih
Berkat-Mu hari ini yang Kau sediakan bagiku

[Chorus]
Kunaikkan syukurku buat hari yang Kau b'ri
Tak habis-habisnya kasih dan rahmat-Mu
Slalu baru dan tak pernah terlambat pertolongan-Mu
Besar setia-Mu di sp'anjang hidupku`,
  },
  {
    id: 'song-2',
    title: 'Kasih Pasti Lemah Lembut',
    artist: 'Pujian Klasik',
    author: 'Pujian Rohani',
    category: 'Penyembahan',
    theme: 'Kasih & Pengampunan',
    rawLyrics: `[Bait 1]
Kasih pasti lemah lembut
Kasih pasti memaafkan
Kasih pasti murah hati
Kasih-Mu, kasih-Mu Tuhan

[Chorus]
Ajarilah kami ini saling mengasihi
Ajarilah kami ini saling mengampuni
Ajarilah kami ini kasih-Mu ya Tuhan
Kasih-Mu kudus tiada batasnya`,
  },
  {
    id: 'song-3',
    title: 'Betapa Hatiku',
    artist: 'Tim Pujian',
    author: 'Pujian Syukur',
    category: 'Ucapan Syukur',
    theme: 'Syukur',
    rawLyrics: `[Bait 1]
Betapa hatiku berterima kasih Yesus
Kau mengasihiku, Kau memilikiku

[Chorus]
Hanya ini Tuhan persembahanku
Segenap hidupku jiwa dan ragaku
Sbab tak kumiliki harta kekayaan
Yang cukup berarti tuk kupersembahkan
Hanya ini Tuhan permohonanku
Terimalah Tuhan persembahanku
Pakailah hidupku sebagai alat-Mu
Seumur hidupku`,
  },
  {
    id: 'song-4',
    title: 'Allah Peduli',
    artist: 'Jonathan Prawira',
    author: 'Jonathan Prawira',
    category: 'Penguatan & Iman',
    theme: 'Pengharapan',
    rawLyrics: `[Bait 1]
Banyak perkara yang tak dapat kumengerti
Mengapakah harus terjadi di dalam kehidupan ini
Satu perkara yang kusimpan dalam hati
Tiada sesuatu kan terjadi tanpa Allah peduli

[Chorus]
Allah mengerti, Allah peduli
Segala persoalan yang kita hadapi
Tak akan pernah dibiarkan-Nya kubergumul sendiri
Sbab Allah mengerti`,
  },
  {
    id: 'song-5',
    title: 'Seperti Yang Kau Ingini',
    artist: 'Nikita / Pujian Gereja',
    author: 'Jonathan Prawira',
    category: 'Penyembahan',
    theme: 'Penyerahan Diri',
    rawLyrics: `[Bait 1]
Bukan dengan barang fana Kau membayar dosaku
Dengan darah yang mahal tiada noda dan cela
Bukan dengan emas perak Kau menebus diriku
Oleh segenap kasih dan pengorbanan-Mu

[Chorus]
Ku telah mati dan tinggalkan cara hidupku yang lama
Semuanya sia-sia dan tak berarti lagi
Hidup ini kuletakkan pada mezbah-Mu ya Tuhan
Jadilah padaku seperti yang Kau ingini`,
  },
];

const SEED_MEDIA: MediaItem[] = [
  {
    id: 'media-bg-1',
    title: 'Worship Light Rays (16:9 HD)',
    category: 'Worship Backgrounds',
    mediaType: 'image',
    filePath: '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
    url: '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
    mimeType: 'image/jpeg',
    fileSize: 600436,
    durationSec: 0,
    thumbnailUrl: '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
    isFavorite: true,
    folder: 'Latar Ibadah',
    metadata: { width: 1920, height: 1080 },
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'media-bg-2',
    title: 'Calm Worship Ocean (16:9 HD)',
    category: 'Worship Backgrounds',
    mediaType: 'image',
    filePath: '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg',
    url: '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg',
    mimeType: 'image/jpeg',
    fileSize: 670493,
    durationSec: 0,
    thumbnailUrl: '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg',
    isFavorite: true,
    folder: 'Latar Ibadah',
    metadata: { width: 1920, height: 1080 },
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'media-bg-3',
    title: 'Golden Sky Glory (16:9 HD)',
    category: 'Worship Backgrounds',
    mediaType: 'image',
    filePath: '/src/assets/images/bg_worship_golden_sky_1795844115592.jpg',
    url: '/src/assets/images/bg_worship_golden_sky_1795844115592.jpg',
    mimeType: 'image/jpeg',
    fileSize: 619989,
    durationSec: 0,
    thumbnailUrl: '/src/assets/images/bg_worship_golden_sky_1795844115592.jpg',
    isFavorite: false,
    folder: 'Latar Ibadah',
    metadata: { width: 1920, height: 1080 },
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'media-bg-4',
    title: 'Abstract Worship Waves (16:9 HD)',
    category: 'Worship Backgrounds',
    mediaType: 'image',
    filePath: '/src/assets/images/bg_worship_abstract_waves_1795844117461.jpg',
    url: '/src/assets/images/bg_worship_abstract_waves_1795844117461.jpg',
    mimeType: 'image/jpeg',
    fileSize: 667343,
    durationSec: 0,
    thumbnailUrl: '/src/assets/images/bg_worship_abstract_waves_1795844117461.jpg',
    isFavorite: false,
    folder: 'Latar Ibadah',
    metadata: { width: 1920, height: 1080 },
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

const CHRISTMAS_SEED_MEDIA: MediaItem[] = [
  {
    id: 'media-bg-natal-1',
    title: 'Natal 1 — Bintang Betlehem & Palungan (16:9 HD)',
    category: 'Worship Backgrounds',
    mediaType: 'image',
    filePath: '/src/assets/images/natal_betlehem_star_1797236499471.jpg',
    url: '/src/assets/images/natal_betlehem_star_1797236499471.jpg',
    mimeType: 'image/jpeg',
    fileSize: 520000,
    durationSec: 0,
    thumbnailUrl: '/src/assets/images/natal_betlehem_star_1797236499471.jpg',
    isFavorite: true,
    folder: 'Natal',
    metadata: { width: 1920, height: 1080 },
    createdAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'media-bg-natal-2',
    title: 'Natal 2 — Gereja Crimson & Lilin Adven (16:9 HD)',
    category: 'Worship Backgrounds',
    mediaType: 'image',
    filePath: '/src/assets/images/natal_crimson_candle_1797236502480.jpg',
    url: '/src/assets/images/natal_crimson_candle_1797236502480.jpg',
    mimeType: 'image/jpeg',
    fileSize: 520000,
    durationSec: 0,
    thumbnailUrl: '/src/assets/images/natal_crimson_candle_1797236502480.jpg',
    isFavorite: true,
    folder: 'Natal',
    metadata: { width: 1920, height: 1080 },
    createdAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'media-bg-natal-3',
    title: 'Natal 3 — Malam Kudus Salju & Aurora (16:9 HD)',
    category: 'Worship Backgrounds',
    mediaType: 'image',
    filePath: '/src/assets/images/natal_salju_perak_1797236503053.jpg',
    url: '/src/assets/images/natal_salju_perak_1797236503053.jpg',
    mimeType: 'image/jpeg',
    fileSize: 520000,
    durationSec: 0,
    thumbnailUrl: '/src/assets/images/natal_salju_perak_1797236503053.jpg',
    isFavorite: true,
    folder: 'Natal',
    metadata: { width: 1920, height: 1080 },
    createdAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'media-bg-natal-4',
    title: 'Natal 4 — Panggung Zamrud & Cahaya Emas (16:9 HD)',
    category: 'Worship Backgrounds',
    mediaType: 'image',
    filePath: '/src/assets/images/natal_zamrud_cahaya_1797236499805.jpg',
    url: '/src/assets/images/natal_zamrud_cahaya_1797236499805.jpg',
    mimeType: 'image/jpeg',
    fileSize: 520000,
    durationSec: 0,
    thumbnailUrl: '/src/assets/images/natal_zamrud_cahaya_1797236499805.jpg',
    isFavorite: true,
    folder: 'Natal',
    metadata: { width: 1920, height: 1080 },
    createdAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'media-bg-natal-5',
    title: 'Natal 5 — Altar Hangat & Lentera Natal (16:9 HD)',
    category: 'Worship Backgrounds',
    mediaType: 'image',
    filePath: '/src/assets/images/natal_kasih_hangat_1797236506196.jpg',
    url: '/src/assets/images/natal_kasih_hangat_1797236506196.jpg',
    mimeType: 'image/jpeg',
    fileSize: 520000,
    durationSec: 0,
    thumbnailUrl: '/src/assets/images/natal_kasih_hangat_1797236506196.jpg',
    isFavorite: true,
    folder: 'Natal',
    metadata: { width: 1920, height: 1080 },
    createdAt: '2026-12-01T00:00:00.000Z',
  },
];

const SEED_BIBLE_VERSIONS: BibleVersion[] = [
  {
    id: 'tb-id',
    code: 'TB',
    name: 'Terjemahan Baru (Indonesia)',
    language: 'Indonesia',
    copyright: 'LAI / Publik',
    sourceInfo: 'Offline + Sinkronisasi Online 66 Kitab',
    isDefault: true,
    verseCount: 31102,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'kjv-en',
    code: 'KJV',
    name: 'King James Version (English)',
    language: 'English',
    copyright: 'Public Domain',
    sourceInfo: 'Offline + Online 66 Books',
    isDefault: false,
    verseCount: 31102,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

const SEED_BIBLE_VERSES: BibleVerse[] = [
  // Kejadian 1:1-5
  { id: 1, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 1, bookName: 'Kejadian', chapter: 1, verse: 1, text: 'Pada mulanya Allah menciptakan langit dan bumi.' },
  { id: 2, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 1, bookName: 'Kejadian', chapter: 1, verse: 2, text: 'Bumi belum berbentuk dan kosong; gelap gulita menutupi samudera raya, dan Roh Allah melayang-layang di atas permukaan air.' },
  { id: 3, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 1, bookName: 'Kejadian', chapter: 1, verse: 3, text: 'Berfirmanlah Allah: "Jadilah terang." Lalu terang itu jadi.' },
  // Mazmur 1:1-6
  { id: 10, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 1, verse: 1, text: 'Berbahagialah orang yang tidak berjalan menurut nasihat orang fasik, yang tidak berdiri di jalan orang berdosa, dan yang tidak duduk dalam kumpulan pencemooh,' },
  { id: 11, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 1, verse: 2, text: 'tetapi yang kesukaannya ialah Taurat TUHAN, dan yang merenungkan Taurat itu siang dan malam.' },
  { id: 12, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 1, verse: 3, text: 'Ia seperti pohon, yang ditanam di tepi aliran air, yang menghasilkan buahnya pada musimnya, dan yang tidak layu daunnya; apa saja yang diperbuatnya berhasil.' },
  { id: 13, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 1, verse: 4, text: 'Bukan demikian orang fasik: mereka seperti sekam yang ditiupkan angin.' },
  { id: 14, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 1, verse: 5, text: 'Sebab itu orang fasik tidak akan tahan dalam penghakiman, begitu pula orang berdosa dalam perkumpulan orang benar;' },
  { id: 15, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 1, verse: 6, text: 'sebab TUHAN mengenal jalan orang benar, tetapi jalan orang fasik menuju kebinasaan.' },
  // Mazmur 23:1-6
  { id: 20, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 23, verse: 1, text: 'TUHAN adalah gembalaku, takkan kekurangan aku.' },
  { id: 21, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 23, verse: 2, text: 'Ia membaringkan aku di padang yang berumput hijau, Ia membimbing aku ke air yang tenang;' },
  { id: 22, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 23, verse: 3, text: 'Ia menyegarkan jiwaku. Ia menuntun aku di jalan yang benar oleh karena nama-Nya.' },
  { id: 23, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 23, verse: 4, text: 'Sekalipun aku berjalan dalam lembah kekelaman, aku tidak takut bahaya, sebab Engkau besertaku; gada-Mu dan tongkat-Mu, itulah yang menghibur aku.' },
  { id: 24, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 23, verse: 5, text: 'Engkau menyediakan hidangan bagiku, di hadapan lawanku; Engkau mengurapi kepalaku dengan minyak; pialaku penuh melimpah.' },
  { id: 25, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 23, verse: 6, text: 'Kebajikan dan kemurahan belaka akan mengikuti aku, seumur hidupku; dan aku akan diam dalam rumah TUHAN sepanjang masa.' },
  // Yohanes 3:16-17
  { id: 30, versionId: 'tb-id', versionCode: 'TB', testament: 'NT', bookNumber: 43, bookName: 'Yohanes', chapter: 3, verse: 16, text: 'Karena begitu besar kasih Allah akan dunia ini, sehingga Ia telah mengaruniakan Anak-Nya yang tunggal, supaya setiap orang yang percaya kepada-Nya tidak binasa, melainkan beroleh hidup yang kekal.' },
  { id: 31, versionId: 'tb-id', versionCode: 'TB', testament: 'NT', bookNumber: 43, bookName: 'Yohanes', chapter: 3, verse: 17, text: 'Sebab Allah mengutus Anak-Nya ke dalam dunia bukan untuk menghakimi dunia, melainkan untuk menyelamatkannya oleh Dia.' },
  // Roma 8:28
  { id: 40, versionId: 'tb-id', versionCode: 'TB', testament: 'NT', bookNumber: 45, bookName: 'Roma', chapter: 8, verse: 28, text: 'Kita tahu sekarang, bahwa Allah turut bekerja dalam segala sesuatu untuk mendatangkan kebaikan bagi mereka yang mengasihi Dia, yaitu bagi mereka yang terpanggil sesuai dengan rencana Allah.' },
  // Filipi 4:6-7, 13
  { id: 50, versionId: 'tb-id', versionCode: 'TB', testament: 'NT', bookNumber: 50, bookName: 'Filipi', chapter: 4, verse: 6, text: 'Janganlah hendaknya kamu kuatir tentang apapun juga, tetapi nyatakanlah dalam segala hal keinginanmu kepada Allah dalam doa dan permohonan dengan ucapan syukur.' },
  { id: 51, versionId: 'tb-id', versionCode: 'TB', testament: 'NT', bookNumber: 50, bookName: 'Filipi', chapter: 4, verse: 7, text: 'Damai sejahtera Allah, yang melampaui segala akal, akan memelihara hati dan pikiranmu dalam Kristus Yesus.' },
  { id: 52, versionId: 'tb-id', versionCode: 'TB', testament: 'NT', bookNumber: 50, bookName: 'Filipi', chapter: 4, verse: 13, text: 'Segala perkara dapat kutanggung di dalam Dia yang memberi kekuatan kepadaku.' },
  // Yeremia 29:11
  { id: 60, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 24, bookName: 'Yeremia', chapter: 29, verse: 11, text: 'Sebab Aku ini mengetahui rancangan-rancangan apa yang ada pada-Ku mengenai kamu, demikianlah firman TUHAN, yaitu rancangan damai sejahtera dan bukan rancangan kecelakaan, untuk memberikan kepadamu hari depan yang penuh harapan.' },
  // KJV sample
  { id: 101, versionId: 'kjv-en', versionCode: 'KJV', testament: 'NT', bookNumber: 43, bookName: 'Yohanes', chapter: 3, verse: 16, text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.' },
];

const FREE_GEMINI_MODELS_CATALOG = [
  {
    id: 'gemini-4-hydrogen',
    name: 'models/gemini-4-hydrogen',
    displayName: 'Gemini 4 Flash (Hydrogen) — Rekomendasi Utama',
    description:
      'Model Google Gemini utama yang cerdas dan cepat untuk chat ibadah, pencarian lirik, ayat Alkitab, khotbah, dan warta jemaat.',
    supportedActions: ['generateContent'],
    inputTokenLimit: 1048576,
    outputTokenLimit: 65536,
    supportsGenerateContent: true,
    isFreeTier: true,
  },
  {
    id: 'gemini-3.5-flash-lite',
    name: 'models/gemini-3.5-flash-lite',
    displayName: 'Gemini 3.5 Flash Lite — Ultra Cepat (Minimal Latency)',
    description:
      'Model Google Gemini tercepat dengan thinking minimal untuk balasan chatbot instan dan respons super responsif.',
    supportedActions: ['generateContent'],
    inputTokenLimit: 1048576,
    outputTokenLimit: 65536,
    supportsGenerateContent: true,
    isFreeTier: true,
  },
  {
    id: 'gemini-3-flash-preview',
    name: 'models/gemini-3-flash-preview',
    displayName: 'Gemini 3 Flash Preview — Penalaran & Chat Ibadah',
    description:
      'Model Google Gemini serbaguna untuk menyusun liturgi, kerangka khotbah, renungan, dan doa syafaat.',
    supportedActions: ['generateContent'],
    inputTokenLimit: 1048576,
    outputTokenLimit: 65536,
    supportsGenerateContent: true,
    isFreeTier: true,
  },
  {
    id: 'gemini-2.5-flash',
    name: 'models/gemini-2.5-flash',
    displayName: 'Gemini 2.5 Flash — Stabil & Andal',
    description:
      'Model Google Gemini stabil untuk diskusi teologi, tafsir ayat Alkitab, penyusunan acara gereja, dan tanya jawab umum.',
    supportedActions: ['generateContent'],
    inputTokenLimit: 1048576,
    outputTokenLimit: 65536,
    supportsGenerateContent: true,
    isFreeTier: true,
  },
  {
    id: 'gemini-2.5-flash-lite',
    name: 'models/gemini-2.5-flash-lite',
    displayName: 'Gemini 2.5 Flash Lite — Ringan & Hemat Kuota',
    description:
      'Model Google Gemini ringan berkapasitas request harian besar untuk operasional ibadah berdurasi panjang.',
    supportedActions: ['generateContent'],
    inputTokenLimit: 1048576,
    outputTokenLimit: 65536,
    supportsGenerateContent: true,
    isFreeTier: true,
  },
];

const DEFAULT_VOICE_MODELS: VoiceModelInfo[] = [
  {
    id: 'vosk-model-small-id',
    name: 'Vosk Small Indonesia (Offline Ringan)',
    engine: 'vosk',
    language: 'id-ID',
    sizeMb: 45,
    status: 'installed',
    description: 'Model pengenalan suara Bahasa Indonesia ringan untuk PC spesifikasi rendah.',
    localPath: 'data/models/vosk-model-small-id',
    installedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'whisper-tiny-id',
    name: 'Whisper.cpp Tiny Multilingual',
    engine: 'whisper.cpp',
    language: 'id-ID',
    sizeMb: 75,
    status: 'not_installed',
    description: 'Model Whisper Tiny cepat untuk pencarian ayat suara.',
    localPath: 'data/models/whisper-tiny-id',
    installedAt: null,
  },
];

function normalizeSongTitleForDesktop(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function getInitialSongs(): Song[] {
  const existing = loadJson<Song[] | null>('songs', null);
  const alreadySeeded = loadJson<boolean>('songs_seeded_v1', false);
  const depmusSeeded = loadJson<boolean>('depmus_songs_seeded_v1', false);
  const now = new Date().toISOString();

  if (existing && Array.isArray(existing)) {
    if (!alreadySeeded) {
      saveJson('songs_seeded_v1', true);
    }
    if (!depmusSeeded) {
      const existingIds = new Set(existing.map((s) => s.id));
      const existingTitles = new Set(existing.map((s) => normalizeSongTitleForDesktop(s.title)));
      const additions: Song[] = [];
      for (const s of DEPMUS_AS_EMBEDDED_SONGS) {
        const key = normalizeSongTitleForDesktop(s.title);
        if (existingIds.has(s.id) || (key && existingTitles.has(key))) continue;
        existingIds.add(s.id);
        if (key) existingTitles.add(key);
        additions.push({
          id: s.id,
          title: s.title,
          artist: s.artist,
          author: s.author,
          year: s.year || 2025,
          language: s.language || 'Indonesia',
          category: s.category,
          theme: s.theme,
          notes: s.notes || '',
          rawLyrics: s.rawLyrics,
          slides: generateSlidesFromLyrics(
            s.rawLyrics,
            'single_line',
            'shrink_then_split',
            '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
            'image'
          ),
          createdAt: now,
          updatedAt: now,
        });
      }
      const merged = additions.length > 0 ? [...existing, ...additions] : existing;
      if (additions.length > 0) {
        saveJson('songs', merged);
      }
      saveJson('depmus_songs_seeded_v1', true);
      return merged;
    }
    return existing;
  }

  const seeded: Song[] = EMBEDDED_SONGS.map((s) => ({
    id: s.id,
    title: s.title,
    artist: s.artist,
    author: s.author,
    year: s.year || 2024,
    language: s.language || 'Indonesia',
    category: s.category,
    theme: s.theme,
    notes: s.notes || '',
    rawLyrics: s.rawLyrics,
    slides: generateSlidesFromLyrics(
      s.rawLyrics,
      'single_line',
      'shrink_then_split',
      '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
      'image'
    ),
    createdAt: now,
    updatedAt: now,
  }));

  saveJson('songs', seeded);
  saveJson('songs_seeded_v1', true);
  saveJson('depmus_songs_seeded_v1', true);
  return seeded;
}

function getInitialMedia(): MediaItem[] {
  const existing = loadJson<MediaItem[] | null>('media', null);
  if (existing && Array.isArray(existing)) {
    const christmasSeeded = loadJson<boolean>('christmas_media_seeded_v1', false);
    if (!christmasSeeded) {
      const existingIds = new Set(existing.map((m) => m.id));
      const toAdd = CHRISTMAS_SEED_MEDIA.filter((m) => !existingIds.has(m.id));
      const merged = toAdd.length > 0 ? [...toAdd, ...existing] : existing;
      saveJson('media', merged);
      saveJson('christmas_media_seeded_v1', true);
      return merged;
    }
    return existing;
  }
  const combined = [...CHRISTMAS_SEED_MEDIA, ...SEED_MEDIA];
  saveJson('media', combined);
  saveJson('christmas_media_seeded_v1', true);
  return combined;
}

function getInitialBibleVersions(): BibleVersion[] {
  const existing = loadJson<BibleVersion[] | null>('bible_versions', null);
  if (existing && Array.isArray(existing) && existing.length > 0) return existing;
  saveJson('bible_versions', SEED_BIBLE_VERSIONS);
  return SEED_BIBLE_VERSIONS;
}

function getInitialBibleVerses(): BibleVerse[] {
  const existing = loadJson<BibleVerse[] | null>('bible_verses', null);
  if (existing && Array.isArray(existing) && existing.length > 0) {
    if (existing.length >= EMBEDDED_BIBLE_VERSES.length) {
      return existing;
    }
    const seenKeys = new Set(
      existing.map((v) => `${v.versionId}:${v.bookNumber}:${v.chapter}:${v.verse}`)
    );
    const merged = [...existing];
    let nextId = merged.reduce((m, v) => Math.max(m, v.id), 1000) + 1;
    let added = false;
    for (const v of EMBEDDED_BIBLE_VERSES) {
      const key = `${v.versionId}:${v.bookNumber}:${v.chapter}:${v.verse}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        merged.push({ ...v, id: nextId++ });
        added = true;
      }
    }
    if (added) {
      saveJson('bible_verses', merged);
    }
    return merged;
  }
  saveJson('bible_verses', EMBEDDED_BIBLE_VERSES);
  return [...EMBEDDED_BIBLE_VERSES];
}

function getInitialSettings(): AppSettings {
  const saved = loadJson<Partial<AppSettings> | null>('settings', null);
  if (!saved || typeof saved !== 'object') return DEFAULT_DESKTOP_SETTINGS;
  return {
    general: { ...DEFAULT_DESKTOP_SETTINGS.general, ...(saved.general || {}) },
    appearance: { ...DEFAULT_DESKTOP_SETTINGS.appearance, ...(saved.appearance || {}) },
    display: {
      ...DEFAULT_DESKTOP_SETTINGS.display,
      ...(saved.display || {}),
      outputPosition: {
        ...DEFAULT_DESKTOP_SETTINGS.display.outputPosition!,
        ...(saved.display?.outputPosition || {}),
      },
    },
    typography: { ...DEFAULT_DESKTOP_SETTINGS.typography, ...(saved.typography || {}) },
    bibleTypography: {
      ...DEFAULT_BIBLE_TYPOGRAPHY,
      ...(saved.bibleTypography || {}),
    },
    logo: {
      ...DEFAULT_LOGO_CONFIG,
      ...(saved.logo || {}),
    },
    defaultThemeId: saved.defaultThemeId || DEFAULT_DESKTOP_SETTINGS.defaultThemeId,
    customThemes: Array.isArray(saved.customThemes) ? saved.customThemes : [],
    customBibleThemes: Array.isArray(saved.customBibleThemes) ? saved.customBibleThemes : [],
    songThemeMap:
      saved.songThemeMap && typeof saved.songThemeMap === 'object' ? saved.songThemeMap : {},
    bible: { ...DEFAULT_DESKTOP_SETTINGS.bible, ...(saved.bible || {}) },
    voice: { ...DEFAULT_DESKTOP_SETTINGS.voice, ...(saved.voice || {}) },
    media: { ...DEFAULT_DESKTOP_SETTINGS.media, ...(saved.media || {}) },
    storage: { ...DEFAULT_DESKTOP_SETTINGS.storage, ...(saved.storage || {}) },
    network: { ...DEFAULT_DESKTOP_SETTINGS.network, ...(saved.network || {}) },
    shortcuts: { ...DEFAULT_DESKTOP_SETTINGS.shortcuts, ...(saved.shortcuts || {}) },
    updates: { ...DEFAULT_DESKTOP_SETTINGS.updates, ...(saved.updates || {}) },
  };
}

function getDefaultLiveState(): LiveState {
  return {
    item: null,
    slideIndex: 0,
    progressiveStep: 0,
    typography: { ...DEFAULT_TYPOGRAPHY },
    isBlackScreen: false,
    isClearScreen: false,
    isLogoScreen: false,
    isLiveLocked: false,
    isEmergencyScreen: false,
    emergencyMessage: 'Selamat Datang — Ibadah Segera Dimulai',
    alertMessage: '',
    alertVisible: false,
    activeMediaUrl: null,
    activeMediaType: null,
    activeMediaTitle: null,
    youtubeVideoId: null,
    activeMediaSeekSec: null,
    activeMediaSeekNonce: 0,
    activeMediaRate: 1,
    activeMediaLoop: false,
    mediaIsPlaying: false,
    mediaVolume: 1,
    updatedAt: new Date().toISOString(),
  };
}

function getDefaultStageState(): StageState {
  return {
    countdownSeconds: 300,
    countdownRunning: false,
    countdownLabel: 'Ibadah Segera Dimulai',
    serviceTimerSeconds: 0,
    serviceTimerRunning: false,
    stageMessage: '',
    showClock: true,
    showNextSlide: true,
    showNotes: true,
  };
}

const ALKITAB_MOBI_SLUGS: Record<number, string> = {
  1: 'Kej', 2: 'Kel', 3: 'Ima', 4: 'Bil', 5: 'Ula', 6: 'Yos', 7: 'Hak', 8: 'Rut',
  9: '1Sa', 10: '2Sa', 11: '1Ra', 12: '2Ra', 13: '1Ta', 14: '2Ta', 15: 'Ezr', 16: 'Neh',
  17: 'Est', 18: 'Ayb', 19: 'Mzm', 20: 'Ams', 21: 'Pkh', 22: 'Kid', 23: 'Yes', 24: 'Yer',
  25: 'Rat', 26: 'Yeh', 27: 'Dan', 28: 'Hos', 29: 'Yoe', 30: 'Amo', 31: 'Oba', 32: 'Yun',
  33: 'Mik', 34: 'Nah', 35: 'Hab', 36: 'Zef', 37: 'Hag', 38: 'Zak', 39: 'Mal', 40: 'Mat',
  41: 'Mrk', 42: 'Luk', 43: 'Yoh', 44: 'Kis', 45: 'Rom', 46: '1Ko', 47: '2Ko', 48: 'Gal',
  49: 'Efe', 50: 'Flp', 51: 'Kol', 52: '1Te', 53: '2Te', 54: '1Ti', 55: '2Ti', 56: 'Tit',
  57: 'Flm', 58: 'Ibr', 59: 'Yak', 60: '1Pt', 61: '2Pt', 62: '1Yo', 63: '2Yo', 64: '3Yo',
  65: 'Yud', 66: 'Why',
};

let cachedFullTbBooks: string[][][] | null = null;
let fullTbLoadPromise: Promise<string[][][] | null> | null = null;

async function loadFullTbBibleDesktop(): Promise<string[][][] | null> {
  if (cachedFullTbBooks) return cachedFullTbBooks;
  if (fullTbLoadPromise) return fullTbLoadPromise;

  fullTbLoadPromise = (async () => {
    try {
      const resp = await fetch('/data/alkitab-tb-full.json');
      if (resp.ok) {
        const json = (await resp.json()) as unknown;
        if (Array.isArray(json) && json.length >= 66) {
          cachedFullTbBooks = json as string[][][];
          return cachedFullTbBooks;
        }
        if (
          json &&
          typeof json === 'object' &&
          Array.isArray((json as { books?: string[][][] }).books) &&
          (json as { books: string[][][] }).books.length >= 66
        ) {
          cachedFullTbBooks = (json as { books: string[][][] }).books;
          return cachedFullTbBooks;
        }
      }
    } catch {
      // Fall back to embedded starter verses + online fetch
    }
    fullTbLoadPromise = null;
    return null;
  })();

  return fullTbLoadPromise;
}

function decodeHtmlEntitiesDesktop(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function parseAlkitabMobiChapterHtmlDesktop(html: string): Array<{ verse: number; text: string }> {
  const versesMap = new Map<number, string>();
  const pRegex = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
  let match: RegExpExecArray | null;

  while ((match = pRegex.exec(html)) !== null) {
    const attrs = match[1] || '';
    const inner = match[2] || '';
    if (
      /hidden\s*=\s*["']?hidden/i.test(attrs) ||
      /class\s*=\s*["'][^"']*(loading|error)/i.test(attrs) ||
      /class\s*=\s*["']paragraphtitle["']/i.test(inner)
    ) {
      continue;
    }
    const refMatch = inner.match(/<span[^>]*class=["']reftext["'][^>]*>([\s\S]*?)<\/span>/i);
    if (!refMatch) continue;
    const verseNumMatch = refMatch[1].replace(/<[^>]+>/g, '').match(/\d+/);
    if (!verseNumMatch) continue;
    const verseNum = Number(verseNumMatch[0]);
    if (!Number.isInteger(verseNum) || verseNum <= 0) continue;

    let rawText = '';
    const dataBeginMatch = inner.match(/<span[^>]*\bdata-begin=["'][^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
    if (dataBeginMatch) {
      rawText = dataBeginMatch[1];
    } else {
      rawText = inner.replace(/<span[^>]*class=["']reftext["'][^>]*>[\s\S]*?<\/span>/i, '');
    }
    const cleanText = decodeHtmlEntitiesDesktop(rawText.replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim();
    if (cleanText && !versesMap.has(verseNum)) {
      versesMap.set(verseNum, cleanText);
    }
  }

  return Array.from(versesMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([verse, text]) => ({ verse, text }));
}

async function fetchOnlineChapterDesktop(
  versionId: string,
  bookName: string,
  chapter: number
): Promise<BibleVerse[]> {
  const book = findBibleBook(bookName);
  if (!book) return [];
  const versions = getInitialBibleVersions();
  const ver = versions.find((v) => v.id === versionId) || versions[0];
  const isEnglish = ver.code.toUpperCase() === 'KJV' || ver.language.toLowerCase().includes('eng');

  let fetched: Array<{ verse: number; text: string }> = [];

  // 1. Check embedded full 31,102-verse TB Bible first when requesting TB
  if (!isEnglish && (ver.id === 'tb-id' || ver.code.toUpperCase() === 'TB')) {
    const books = await loadFullTbBibleDesktop();
    const chList = books?.[book.number - 1]?.[chapter - 1];
    if (Array.isArray(chList) && chList.length > 0) {
      return chList.map((txt, idx) => ({
        id: book.number * 100000 + chapter * 1000 + (idx + 1),
        versionId: ver.id,
        versionCode: ver.code,
        testament: book.testament,
        bookNumber: book.number,
        bookName: book.nameId,
        chapter,
        verse: idx + 1,
        text: String(txt || '').trim(),
      }));
    }
  }

  // 2. Online fallback using sonnylazuardi/alkitab-api (http://alkitab.mobi/{version}/{book}/{chapter}/)
  try {
    const bookSlug = ALKITAB_MOBI_SLUGS[book.number];
    const verSlug = isEnglish ? 'av' : ver.code.toLowerCase() === 'bis' ? 'bis' : 'tb';
    if (bookSlug) {
      const html =
        (await fetchInternetText(`http://alkitab.mobi/${verSlug}/${bookSlug}/${chapter}/`, 5500)) ||
        (await fetchInternetText(`https://alkitab.mobi/${verSlug}/${bookSlug}/${chapter}/`, 5500));
      if (html) {
        fetched = parseAlkitabMobiChapterHtmlDesktop(html);
      }
    }

    if (fetched.length === 0 && isEnglish) {
      const raw = await fetchInternetText(
        `https://bible-api.com/${encodeURIComponent(`${book.nameEn} ${chapter}`)}?translation=kjv`,
        6500
      );
      if (raw) {
        const json = JSON.parse(raw) as { verses?: Array<{ verse: number; text: string }> };
        fetched = (json.verses || [])
          .map((v) => ({ verse: Number(v.verse), text: String(v.text || '').replace(/\s+/g, ' ').trim() }))
          .filter((v) => v.verse > 0 && v.text.length > 0);
      }
    }
  } catch {
    return [];
  }

  if (fetched.length === 0) return [];
  const all = getInitialBibleVerses();
  let nextId = all.reduce((m, v) => Math.max(m, v.id), 1000) + 1;
  for (const fv of fetched) {
    const exists = all.some(
      (v) =>
        v.versionId === ver.id &&
        v.bookName.toLowerCase() === book.nameId.toLowerCase() &&
        v.chapter === chapter &&
        v.verse === fv.verse
    );
    if (!exists) {
      all.push({
        id: nextId++,
        versionId: ver.id,
        versionCode: ver.code,
        testament: book.testament,
        bookNumber: book.number,
        bookName: book.nameId,
        chapter,
        verse: fv.verse,
        text: fv.text,
      });
    }
  }
  saveJson('bible_verses', all);
  return all
    .filter(
      (v) =>
        v.versionId === ver.id &&
        v.bookName.toLowerCase() === book.nameId.toLowerCase() &&
        v.chapter === chapter
    )
    .sort((a, b) => a.verse - b.verse);
}

async function resolveSingleChapterDesktop(
  versionId: string,
  bookName: string,
  chapter: number
): Promise<BibleVerse[]> {
  const book = findBibleBook(bookName);
  const canonicalName = book ? book.nameId : bookName;

  // Always prefer full 31,102-verse embedded TB dataset for TB so every verse (e.g. Mazmur 2:9-10) is present
  if (book && (!versionId || versionId === 'tb-id' || versionId.toLowerCase() === 'tb')) {
    const books = await loadFullTbBibleDesktop();
    const chList = books?.[book.number - 1]?.[chapter - 1];
    if (Array.isArray(chList) && chList.length > 0) {
      return chList.map((txt, idx) => ({
        id: book.number * 100000 + chapter * 1000 + (idx + 1),
        versionId: 'tb-id',
        versionCode: 'TB',
        testament: book.testament,
        bookNumber: book.number,
        bookName: book.nameId,
        chapter,
        verse: idx + 1,
        text: String(txt || '').trim(),
      }));
    }
  }

  const all = getInitialBibleVerses();
  let matches = all
    .filter(
      (v) =>
        (!versionId || v.versionId === versionId) &&
        v.bookName.toLowerCase() === canonicalName.toLowerCase() &&
        v.chapter === chapter
    )
    .sort((a, b) => a.verse - b.verse);

  if (matches.length === 0) {
    matches = await fetchOnlineChapterDesktop(versionId || 'tb-id', canonicalName, chapter);
  }
  return matches;
}

async function resolveVersesDesktop(
  versionId: string,
  bookName: string,
  chapter: number,
  verseStart?: number,
  verseEnd?: number,
  chapterEnd?: number
): Promise<BibleVerse[]> {
  const book = findBibleBook(bookName);
  const canonicalName = book ? book.nameId : bookName;
  const chStart = Math.max(1, book ? Math.min(book.chapters, chapter) : chapter);
  const chEnd = chapterEnd
    ? Math.max(chStart, book ? Math.min(book.chapters, chapterEnd, chStart + 24) : chapterEnd)
    : chStart;

  if (chEnd > chStart) {
    const combined: BibleVerse[] = [];
    for (let ch = chStart; ch <= chEnd; ch++) {
      const chVerses = await resolveSingleChapterDesktop(versionId, canonicalName, ch);
      if (ch === chStart && verseStart) {
        combined.push(...chVerses.filter((v) => v.verse >= verseStart));
      } else if (ch === chEnd && verseEnd) {
        combined.push(...chVerses.filter((v) => v.verse <= verseEnd));
      } else {
        combined.push(...chVerses);
      }
    }
    return combined;
  }

  const matches = await resolveSingleChapterDesktop(versionId, canonicalName, chStart);
  if (verseStart) {
    const end = verseEnd && verseEnd >= verseStart ? verseEnd : verseStart;
    return matches.filter((v) => v.verse >= verseStart && v.verse <= end);
  }
  return matches;
}

function escapeXmlDesktop(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function createDesktopSvgBackdrop(
  prompt: string,
  mood = 'worship',
  title?: string
): { url: string; title: string; palette: string[]; designNote: string; motif: string } {
  const palettes: Record<string, string[]> = {
    worship: ['#090D1F', '#312E81', '#0EA5E9'],
    praise: ['#1E1B4B', '#7C3AED', '#F59E0B'],
    scripture: ['#081C24', '#0F766E', '#38BDF8'],
    sermon: ['#0F172A', '#1E293B', '#6366F1'],
    communion: ['#1F0D18', '#6B21A8', '#F43F5E'],
  };
  const pal = palettes[mood] || palettes.worship;
  const cleanTitle = (title || prompt.slice(0, 40) || 'Latar Ibadah 16:9').trim();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${pal[0]}"/><stop offset="55%" stop-color="${pal[1]}"/><stop offset="100%" stop-color="${pal[2]}" stop-opacity="0.72"/></linearGradient><radialGradient id="r" cx="50%" cy="22%" r="68%"><stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.22"/><stop offset="100%" stop-color="${pal[0]}" stop-opacity="0"/></radialGradient></defs><rect width="1920" height="1080" fill="url(#g)"/><rect width="1920" height="1080" fill="url(#r)"/><ellipse cx="960" cy="180" rx="760" ry="260" fill="${pal[2]}" opacity="0.16"/><ellipse cx="960" cy="960" rx="900" ry="220" fill="#000000" opacity="0.35"/><title>${escapeXmlDesktop(cleanTitle)}</title></svg>`;
  return {
    url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    title: cleanTitle,
    palette: pal,
    designNote: `Latar gradasi kontras tinggi (${mood}) optimal untuk keterbacaan proyektor`,
    motif: mood,
  };
}

async function searchBibleByKeywordsDesktop(query: string, versionId: string, limit = 50): Promise<BibleVerse[]> {
  const cleaned = query
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const filteredTokens = cleaned
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !['ayat', 'tentang', 'alkitab', 'cari', 'carikan', 'yang', 'dari', 'dalam'].includes(t));
  const tokens = filteredTokens.length > 0 ? filteredTokens : cleaned.split(/\s+/).filter(Boolean);

  // Search full 31,102-verse embedded TB dataset first
  if (!versionId || versionId === 'tb-id' || versionId.toLowerCase() === 'tb') {
    const books = await loadFullTbBibleDesktop();
    if (books && tokens.length > 0) {
      const scored: Array<{ v: BibleVerse; score: number }> = [];
      for (let bIdx = 0; bIdx < books.length; bIdx++) {
        const meta = BIBLE_BOOKS[bIdx];
        if (!meta) continue;
        const chapters = books[bIdx];
        if (!Array.isArray(chapters)) continue;
        for (let cIdx = 0; cIdx < chapters.length; cIdx++) {
          const verses = chapters[cIdx];
          if (!Array.isArray(verses)) continue;
          for (let vIdx = 0; vIdx < verses.length; vIdx++) {
            const text = String(verses[vIdx] || '').trim();
            if (!text) continue;
            const hay = `${meta.nameId} ${text}`.toLowerCase();
            let matchedCount = 0;
            for (const tok of tokens) {
              if (hay.includes(tok)) matchedCount += 1;
            }
            if (matchedCount === 0) continue;
            let score = matchedCount * 2;
            if (matchedCount === tokens.length) score += 10;
            if (cleaned.length >= 3 && hay.includes(cleaned)) score += 15;
            scored.push({
              score,
              v: {
                id: meta.number * 100000 + (cIdx + 1) * 1000 + (vIdx + 1),
                versionId: 'tb-id',
                versionCode: 'TB',
                testament: meta.testament,
                bookNumber: meta.number,
                bookName: meta.nameId,
                chapter: cIdx + 1,
                verse: vIdx + 1,
                text,
              },
            });
          }
        }
      }
      if (scored.length > 0) {
        scored.sort((a, b) => b.score - a.score);
        return scored.slice(0, limit).map((r) => r.v);
      }
    }
  }

  const all = getInitialBibleVerses().filter((v) => !versionId || v.versionId === versionId);
  if (tokens.length === 0) return all.slice(0, Math.min(8, limit));
  return all
    .map((v) => {
      const hay = `${v.bookName} ${v.text}`.toLowerCase();
      const score = tokens.reduce((acc, tok) => acc + (hay.includes(tok) ? 1 : 0), 0);
      return { v, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((r) => r.v);
}

const TYPO_REPLACEMENTS_ID: Array<[RegExp, string]> = [
  [/\bsrukan\b/gi, 'serukan'],
  [/\bsrukkan\b/gi, 'serukan'],
  [/\byessus\b/gi, 'yesus'],
  [/\btuhann\b/gi, 'tuhan'],
  [/\bhaleluyah\b/gi, 'haleluya'],
  [/\bslalu\b|\bs['’]lalu\b/gi, 'selalu'],
  [/\bsgala\b|\bs['’]gala\b/gi, 'segala'],
  [/\bsperti\b|\bs['’]perti\b/gi, 'seperti'],
  [/\bspanjang\b|\bsp['’]anjang\b/gi, 'sepanjang'],
  [/\bbertrimakasih\b|\bbertrima\s*kasih\b/gi, 'berterima kasih'],
  [/\bterimakasih\b/gi, 'terima kasih'],
  [/\bkuduss\b/gi, 'kudus'],
  [/\bsbab\b|\bs['’]bab\b/gi, 'sebab'],
];

function cleanLyricsSearchQueryDesktop(raw: string): string {
  let q = raw.trim();
  // Repeatedly strip conversational prefixes such as "tolong cari lirik lagu ..."
  for (let i = 0; i < 3; i++) {
    const next = q
      .replace(
        /^(?:tolong|coba|bisa|minta|mohon)?\s*(?:cari(?:kan|lah)?|tampilkan|tunjukkan|tunjukan|berikan|kasih|carilah|putarkan)?\s*(?:saya|aku|kami)?\s*(?:lirik\s+lagu|lirik|lyrics|lagu\s+rohani|lagu\s+pujian|lagu\s+penyembahan|lagu\s+kristen|lagu|nyanyian|kidung)\s*[:\-]?\s*/i,
        ''
      )
      .replace(/^["'“”]+|["'“”]+$/g, '')
      .trim();
    if (next === q) break;
    q = next;
  }
  for (const [pattern, replacement] of TYPO_REPLACEMENTS_ID) {
    q = q.replace(pattern, replacement);
  }
  return q.replace(/\s+/g, ' ').trim();
}

interface OnlineChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

function isValidGeminiModelChoice(modelId: string): boolean {
  const clean = modelId.trim().replace(/^models\//, '').toLowerCase();
  return (
    clean.startsWith('gemini-') &&
    /^[a-z0-9._-]{3,80}$/.test(clean) &&
    !clean.includes('1.0') &&
    !clean.includes('1.5') &&
    !clean.includes('2.0')
  );
}

async function resolveDesktopAiSummary(): Promise<{
  activeModel: string;
  personalGemini: TauriPersonalGeminiStatus | null;
}> {
  const pgStatus = await getTauriPersonalGeminiStatus();
  const savedGeminiModel = loadJson<string>('active_gemini_model', 'gemini-4-hydrogen');
  const cleanGeminiModel = isValidGeminiModelChoice(savedGeminiModel)
    ? savedGeminiModel.replace(/^models\//, '')
    : 'gemini-4-hydrogen';

  return {
    activeModel: cleanGeminiModel,
    personalGemini: pgStatus,
  };
}

async function callOnlineAiChatDesktop(
  messages: OnlineChatMessage[],
  _timeoutMs = 15000
): Promise<{ content: string; modelLabel: string } | null> {
  // Strictly Google Gemini only (zero Ollama, zero Pollinations, zero third-party models)
  try {
    const pgStatus = await getTauriPersonalGeminiStatus();
    if (pgStatus?.configured) {
      const systemMsg = messages
        .filter((m) => m.role === 'system')
        .map((m) => m.content)
        .join('\n')
        .trim();
      const contents = messages
        .filter((m) => m.role !== 'system')
        .map((m) => ({
          role: (m.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
          parts: [{ text: m.content }],
        }));
      if (contents.length > 0) {
        const savedModel = loadJson<string>('active_gemini_model', 'gemini-4-hydrogen');
        const primaryModel = isValidGeminiModelChoice(savedModel)
          ? savedModel.replace(/^models\//, '')
          : 'gemini-4-hydrogen';
        const candidates = Array.from(
          new Set([primaryModel, 'gemini-3.5-flash-lite', 'gemini-2.5-flash'])
        );
        for (const modelCandidate of candidates) {
          const res = await callTauriPersonalGeminiChat(modelCandidate, contents, systemMsg || undefined);
          if (res?.ok && res.text.trim().length > 1) {
            return {
              content: res.text.trim(),
              modelLabel: res.model,
            };
          }
        }
      }
    }
  } catch {
    // Fall through cleanly if Gemini personal key is unavailable or offline
  }

  return null;
}

async function queryLrclibOnce(term: string): Promise<{
  title: string;
  artist: string;
  plain: string;
} | null> {
  try {
    const raw = await fetchInternetText(
      `https://lrclib.net/api/search?q=${encodeURIComponent(term)}`,
      6500
    );
    if (!raw) return null;
    const rows = JSON.parse(raw) as Array<{
      trackName?: string;
      name?: string;
      artistName?: string;
      instrumental?: boolean;
      plainLyrics?: string | null;
      syncedLyrics?: string | null;
    }>;
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const valid = rows.find(
      (r) => !r.instrumental && (Boolean(r.plainLyrics?.trim()) || Boolean(r.syncedLyrics?.trim()))
    );
    if (!valid) return null;
    const plain =
      String(valid.plainLyrics || '').trim() ||
      String(valid.syncedLyrics || '')
        .replace(/^\s*\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]\s*/gm, '')
        .trim();
    if (plain.length < 20) return null;
    return {
      title: String(valid.trackName || valid.name || term),
      artist: String(valid.artistName || 'Tim Pujian'),
      plain,
    };
  } catch {
    return null;
  }
}

async function searchLrclibDesktop(query: string, artist = ''): Promise<{
  offlineFallback: boolean;
  title: string;
  artist: string;
  category: string;
  theme: string;
  rawLyrics: string;
  removedDuplicates: number;
  sources: Array<{ title: string; url: string }>;
  existingSongId?: string | null;
  recommendedSourceId?: LyricsSourceId;
  candidates?: LyricsSourceCandidate[];
  sourceStatuses?: LyricsSourceStatus[];
}> {
  const cleaned = cleanLyricsSearchQueryDesktop(query) || query.trim();
  const qLower = cleaned.toLowerCase();
  const qTokens = qLower.split(/\s+/).filter((t) => t.length >= 2);
  const songs = getInitialSongs();

  const findSavedId = (title: string): string | null => {
    const match = songs.find((s) => s.title.trim().toLowerCase() === title.trim().toLowerCase());
    return match?.id ?? null;
  };

  const makeCandidate = (
    input: Omit<LyricsSourceCandidate, 'removedDuplicates' | 'existingSongId'>
  ): LyricsSourceCandidate | null => {
    const noChords = stripChordsFromLyrics(input.rawLyrics, { deduplicate: false });
    const clean = formatLyricsPerLineClean(noChords || input.rawLyrics, { deduplicate: false });
    const finalRaw = clean.cleanedLyrics.trim();
    if (!finalRaw || finalRaw.length < 15) return null;
    return {
      ...input,
      rawLyrics: finalRaw,
      removedDuplicates: 0,
      existingSongId: findSavedId(input.title),
    };
  };

  // 1. Offline Depmus GBI Menorah (always searchable even if lyrics already saved)
  let depmusCandidate: LyricsSourceCandidate | null = null;
  let bestDepmusScore = 0;
  let bestDepmus: (typeof DEPMUS_EMBEDDED_SONGS)[number] | null = null;
  for (const entry of DEPMUS_EMBEDDED_SONGS) {
    const score = scoreSongCandidate(`${cleaned} ${artist}`.trim(), {
      title: entry.title,
      artist: 'Depmus GBI Menorah',
      rawLyrics: entry.rawLyrics,
    });
    const hay = `${entry.title} ${entry.theme} ${entry.rawLyrics}`.toLowerCase();
    const hits = qTokens.filter((t) => hay.includes(t)).length;
    if ((score >= 60 || (qTokens.length > 0 && hits / qTokens.length >= 0.7)) && score > bestDepmusScore) {
      bestDepmusScore = score;
      bestDepmus = entry;
    }
  }
  if (bestDepmus) {
    depmusCandidate = makeCandidate({
      sourceId: 'depmus',
      sourceName: 'Depmus GBI Menorah (Offline)',
      sourceUrl: bestDepmus.sourceUrl,
      title: bestDepmus.title,
      artist: bestDepmus.originalKey ? `Depmus GBI Menorah (Nada ${bestDepmus.originalKey})` : 'Depmus GBI Menorah',
      category: bestDepmus.category,
      theme: bestDepmus.theme,
      rawLyrics: bestDepmus.rawLyrics,
      score: bestDepmusScore + 15,
      isOffline: true,
      sources: [{ title: 'Depmus GBI Menorah (Offline)', url: bestDepmus.sourceUrl }],
    });
  }

  // 2. Concurrent web sources (Kidung, LRCLIB, Alkitab.app, UnlimitedWorship, Online AI)
  const [kidungCandidate, lrclibCandidate, alkitabCandidate, uwCandidate, aiCandidate] = await Promise.all([
    (async (): Promise<LyricsSourceCandidate | null> => {
      try {
        const raw = await fetchInternetText(
          `https://www.kidung.com/wp-json/wp/v2/posts?search=${encodeURIComponent(cleaned)}&per_page=5`,
          6500
        );
        if (!raw) return null;
        const parsed = parseKidungWpJsonPosts(JSON.parse(raw) as unknown[]);
        const best = parsed
          .map((p) => ({ p, score: scoreSongCandidate(`${cleaned} ${artist}`.trim(), p) }))
          .filter((x) => x.score >= 30)
          .sort((a, b) => b.score - a.score)[0];
        if (!best) return null;
        return makeCandidate({
          sourceId: 'kidung',
          sourceName: 'Kidung.com',
          sourceUrl: best.p.sourceUrl,
          title: best.p.title,
          artist: best.p.artist,
          category: best.p.category,
          theme: best.p.theme,
          rawLyrics: best.p.rawLyrics,
          score: best.score,
          isOffline: false,
          sources: [{ title: `Kidung.com (${best.p.artist})`, url: best.p.sourceUrl }],
        });
      } catch {
        return null;
      }
    })(),
    (async (): Promise<LyricsSourceCandidate | null> => {
      const terms = [
        artist ? `${cleaned} ${artist}`.trim() : cleaned,
        ...(qTokens.length > 3 ? [qTokens.slice(0, 3).join(' ')] : []),
      ];
      for (const term of terms) {
        const lrc = await queryLrclibOnce(term);
        if (lrc) {
          return makeCandidate({
            sourceId: 'lrclib',
            sourceName: 'LRCLIB',
            sourceUrl: 'https://lrclib.net',
            title: lrc.title,
            artist: lrc.artist || artist || 'Tim Pujian',
            category: 'Pujian & Penyembahan',
            theme: 'Pujian & Penyembahan',
            rawLyrics: lrc.plain,
            score: scoreSongCandidate(`${cleaned} ${artist}`.trim(), {
              title: lrc.title,
              artist: lrc.artist,
              rawLyrics: lrc.plain,
            }),
            isOffline: false,
            sources: [{ title: `LRCLIB (${lrc.artist || 'Online'})`, url: 'https://lrclib.net' }],
          });
        }
      }
      return null;
    })(),
    (async (): Promise<LyricsSourceCandidate | null> => {
      try {
        const hits: Array<{ url: string; title: string; snippet: string }> = [];
        const hymnM = cleaned.match(/\b(KJ|PKJ|NKB|KC|GB|GBL|BN|BE|KPJ|KLIK|KK|NR|NP|JB|LS)\s*[-.#]?\s*(\d+)\b/i);
        if (hymnM) {
          hits.push({
            url: `https://alkitab.app/${hymnM[1].toUpperCase()}/${hymnM[2]}`,
            title: `${hymnM[1].toUpperCase()} ${hymnM[2]}`,
            snippet: '',
          });
        }
        const sHtml = await fetchInternetText(
          `https://alkitab.app/songs/search?q=${encodeURIComponent(cleaned)}`,
          6500
        );
        if (sHtml) {
          for (const h of parseAlkitabAppSearchHtml(sHtml)) {
            if (!hits.some((x) => x.url === h.url)) hits.push(h);
          }
        }
        const top = hits
          .map((h) => ({
            h,
            score: scoreSongCandidate(`${cleaned} ${artist}`.trim(), {
              title: h.title.replace(/^[A-Z0-9]+\s+\d+\s+/, ''),
              rawLyrics: h.snippet || h.title,
            }) + (hymnM && h.url.endsWith(`/${hymnM[1].toUpperCase()}/${hymnM[2]}`) ? 200 : 0),
          }))
          .sort((a, b) => b.score - a.score)[0]?.h;
        if (!top) return null;
        const dHtml = await fetchInternetText(top.url, 6500);
        if (!dHtml) return null;
        const parsed = parseAlkitabAppSongHtml(dHtml, top.url);
        if (!parsed) return null;
        const score = scoreSongCandidate(`${cleaned} ${artist}`.trim(), parsed);
        if (!hymnM && score < 30) return null;
        return makeCandidate({
          sourceId: 'alkitab_app',
          sourceName: 'Alkitab.app Songs',
          sourceUrl: parsed.sourceUrl,
          title: parsed.title,
          artist: parsed.artist,
          category: parsed.category,
          theme: parsed.theme,
          rawLyrics: parsed.rawLyrics,
          score: Math.max(score, hymnM ? 140 : score),
          isOffline: false,
          sources: [{ title: `Alkitab.app (${parsed.title})`, url: parsed.sourceUrl }],
        });
      } catch {
        return null;
      }
    })(),
    (async (): Promise<LyricsSourceCandidate | null> => {
      try {
        const stripped = cleaned.replace(/^(?:KJ|PKJ|NKB|KC|GB|GBL|BN|BE|KPJ|KLIK)\s*\d+\s*[-.:]?\s*/i, '').trim();
        const tryTerms = Array.from(new Set([cleaned, ...(stripped && stripped !== cleaned ? [stripped] : [])]));
        let hits: ReturnType<typeof parseUnlimitedWorshipSearchHtml> = [];
        for (const t of tryTerms) {
          const sHtml = await fetchInternetText(
            `https://unlimitedworship.org/search?type=1&key=${encodeURIComponent(t)}`,
            6500
          );
          if (sHtml) {
            hits = parseUnlimitedWorshipSearchHtml(sHtml);
            if (hits.length > 0) break;
          }
        }
        const best = hits
          .map((h) => ({
            h,
            score: scoreSongCandidate(`${cleaned} ${artist}`.trim(), {
              title: h.url.split('/').pop()?.replace(/-/g, ' ') || '',
              rawLyrics: h.previewText,
            }),
          }))
          .filter((x) => x.score >= 30)
          .sort((a, b) => b.score - a.score)[0];
        if (!best) return null;
        const dHtml = await fetchInternetText(best.h.url, 6500);
        if (!dHtml) return null;
        const parsed = parseUnlimitedWorshipSongHtml(dHtml, best.h.url);
        if (!parsed) return null;
        return makeCandidate({
          sourceId: 'unlimited_worship',
          sourceName: 'UnlimitedWorship',
          sourceUrl: parsed.sourceUrl,
          title: parsed.title,
          artist: parsed.artist,
          category: parsed.category,
          theme: parsed.theme,
          rawLyrics: parsed.rawLyrics,
          score: scoreSongCandidate(`${cleaned} ${artist}`.trim(), parsed),
          isOffline: false,
          sources: [{ title: `UnlimitedWorship (${parsed.title})`, url: parsed.sourceUrl }],
        });
      } catch {
        return null;
      }
    })(),
    (async (): Promise<LyricsSourceCandidate | null> => {
      const aiLyricsPrompt = `Carikan dan tuliskan lirik lagu rohani Kristen / pujian penyembahan yang tepat untuk judul: "${cleaned}"${
        artist ? ` oleh ${artist}` : ''
      }.

FORMAT OUTPUT WAJIB (tulis persis tanpa markdown code block):
TITLE: <Judul Lagu Resmi>
ARTIST: <Nama Penyanyi / Tim Pujian>
THEME: <Tema singkat>
LYRICS:
<baris 1>
<baris 2>
<baris 3>

ATURAN KETAT:
- Tuliskan HANYA lirik asli per BARIS kalimat singkat (1 frasa/kalimat per baris, siap tayang di layar proyektor EasyWorship).
- JANGAN tulis label Chorus, Reff, Bait, Verse, Bridge, Intro, Outro, atau chord gitar.
- JANGAN ulangi bagian yang sama berulang kali (tulis cukup 1 kali saja).`;
      const aiReplyObj = await callOnlineAiChatDesktop(
        [
          {
            role: 'system',
            content:
              'Kamu adalah pustakawan lirik lagu rohani Kristen Indonesia & internasional yang akurat untuk layar proyektor gereja EasyWorship.',
          },
          { role: 'user', content: aiLyricsPrompt },
        ],
        10000
      );
      const aiReply = aiReplyObj?.content || null;
      if (!aiReply) return null;
      const titleM = aiReply.match(/^TITLE\s*:\s*(.+)$/im);
      const artistM = aiReply.match(/^ARTIST\s*:\s*(.+)$/im);
      const themeM = aiReply.match(/^THEME\s*:\s*(.+)$/im);
      const lyricsM = aiReply.match(/^LYRICS\s*:\s*([\s\S]+)$/im);
      const extracted = (lyricsM?.[1] || aiReply)
        .replace(/^```(?:[a-z]+)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const title = titleM?.[1]?.trim() || cleaned;
      const art = artistM?.[1]?.trim() || artist || 'Tim Pujian';
      return makeCandidate({
        sourceId: 'google_ai',
        sourceName: aiReplyObj?.modelLabel || 'Google AI Search',
        sourceUrl: 'https://www.google.com/search',
        title,
        artist: art,
        category: 'Pujian & Penyembahan',
        theme: themeM?.[1]?.trim() || 'Pujian & Penyembahan',
        rawLyrics: extracted,
        score: scoreSongCandidate(`${cleaned} ${artist}`.trim(), { title, artist: art, rawLyrics: extracted }),
        isOffline: false,
        sources: [{ title: aiReplyObj?.modelLabel || 'Pencarian AI Online', url: '' }],
      });
    })(),
  ]);

  const sourceStatuses: LyricsSourceStatus[] = [
    {
      sourceId: 'depmus',
      sourceName: 'Depmus GBI Menorah (Offline)',
      sourceUrl: depmusCandidate?.sourceUrl || 'https://depmus.gbimenorah.org/index.php/lagu',
      status: depmusCandidate ? 'found' : 'not_found',
      count: depmusCandidate ? 1 : 0,
    },
    {
      sourceId: 'kidung',
      sourceName: 'Kidung.com',
      sourceUrl: kidungCandidate?.sourceUrl || 'https://www.kidung.com/',
      status: kidungCandidate ? 'found' : 'not_found',
      count: kidungCandidate ? 1 : 0,
    },
    {
      sourceId: 'lrclib',
      sourceName: 'LRCLIB',
      sourceUrl: 'https://lrclib.net',
      status: lrclibCandidate ? 'found' : 'not_found',
      count: lrclibCandidate ? 1 : 0,
    },
    {
      sourceId: 'google_ai',
      sourceName: 'Google AI Search',
      sourceUrl: 'https://www.google.com/search',
      status: aiCandidate ? 'found' : 'not_found',
      count: aiCandidate ? 1 : 0,
    },
    {
      sourceId: 'alkitab_app',
      sourceName: 'Alkitab.app Songs',
      sourceUrl: alkitabCandidate?.sourceUrl || 'https://alkitab.app/songs',
      status: alkitabCandidate ? 'found' : 'not_found',
      count: alkitabCandidate ? 1 : 0,
    },
    {
      sourceId: 'unlimited_worship',
      sourceName: 'UnlimitedWorship',
      sourceUrl: uwCandidate?.sourceUrl || 'https://unlimitedworship.org/worship-resources',
      status: uwCandidate ? 'found' : 'not_found',
      count: uwCandidate ? 1 : 0,
    },
  ];

  const allCandidates = [
    depmusCandidate,
    kidungCandidate,
    lrclibCandidate,
    aiCandidate,
    alkitabCandidate,
    uwCandidate,
  ].filter((c): c is LyricsSourceCandidate => Boolean(c));

  if (allCandidates.length === 0) {
    const localBest = songs
      .map((s) => ({
        s,
        score: scoreSongCandidate(`${cleaned} ${artist}`.trim(), s),
      }))
      .filter((x) => x.score >= 45)
      .sort((a, b) => b.score - a.score)[0]?.s;

    if (localBest) {
      const lc = makeCandidate({
        sourceId: 'local',
        sourceName: 'Pustaka Lagu Lokal',
        sourceUrl: '',
        title: localBest.title,
        artist: localBest.artist,
        category: localBest.category,
        theme: localBest.theme,
        rawLyrics: localBest.rawLyrics,
        score: 80,
        isOffline: true,
        sources: [{ title: 'Pustaka Lagu Lokal', url: '' }],
      });
      if (lc) allCandidates.push(lc);
    }
  }

  if (allCandidates.length === 0) {
    throw new Error(
      `Lirik "${cleaned}" belum ditemukan saat ini. Pastikan koneksi internet aktif atau coba ketik judul lengkap beserta penyanyinya.`
    );
  }

  const sorted = [...allCandidates].sort((a, b) => b.score - a.score);
  const primary = sorted[0];

  return {
    offlineFallback: sorted.every((c) => c.isOffline),
    title: primary.title,
    artist: primary.artist,
    category: primary.category,
    theme: primary.theme,
    rawLyrics: primary.rawLyrics,
    removedDuplicates: primary.removedDuplicates,
    sources: primary.sources,
    existingSongId: primary.existingSongId ?? null,
    recommendedSourceId: primary.sourceId,
    candidates: sorted,
    sourceStatuses,
  };
}

export async function handleDesktopLocalRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const method = (init?.method || 'GET').toUpperCase();
  const parsedUrl = new URL(url, 'http://desktop.local');
  const pathname = parsedUrl.pathname;
  const sp = parsedUrl.searchParams;
  let body: Record<string, unknown> = {};
  if (typeof init?.body === 'string' && init.body.trim()) {
    try {
      body = JSON.parse(init.body) as Record<string, unknown>;
    } catch {
      body = {};
    }
  }

  // Health
  if (pathname === '/api/health') {
    const songs = getInitialSongs();
    const verses = getInitialBibleVerses();
    const media = getInitialMedia();
    const services = loadJson<WorshipService[]>('services', []);
    return {
      status: 'ok',
      offlineReady: true,
      counts: {
        songCount: songs.length,
        verseCount: verses.length,
        mediaCount: media.length,
        serviceCount: services.length,
      },
      geminiConfigured: false,
    } as T;
  }

  // Settings
  if (pathname === '/api/settings') {
    if (method === 'PUT') {
      const current = getInitialSettings();
      const patch = body as Partial<AppSettings>;
      const merged: AppSettings = {
        ...current,
        ...patch,
        general: { ...current.general, ...(patch.general || {}) },
        appearance: { ...current.appearance, ...(patch.appearance || {}) },
        display: {
          ...current.display,
          ...(patch.display || {}),
          outputPosition: {
            ...(current.display.outputPosition || {
              useCustomPosition: false,
              left: 1920,
              top: 0,
              width: 1920,
              height: 1080,
            }),
            ...(patch.display?.outputPosition || {}),
          },
        },
        typography: { ...current.typography, ...(patch.typography || {}) },
        bibleTypography: {
          ...DEFAULT_BIBLE_TYPOGRAPHY,
          ...(current.bibleTypography || {}),
          ...(patch.bibleTypography || {}),
        },
        logo: { ...DEFAULT_LOGO_CONFIG, ...(current.logo || {}), ...(patch.logo || {}) },
        customThemes: Array.isArray(patch.customThemes) ? patch.customThemes : current.customThemes || [],
        customBibleThemes: Array.isArray(patch.customBibleThemes)
          ? patch.customBibleThemes
          : current.customBibleThemes || [],
        songThemeMap:
          patch.songThemeMap && typeof patch.songThemeMap === 'object'
            ? { ...(current.songThemeMap || {}), ...patch.songThemeMap }
            : current.songThemeMap || {},
        bible: { ...current.bible, ...(patch.bible || {}) },
        voice: { ...current.voice, ...(patch.voice || {}) },
        media: { ...current.media, ...(patch.media || {}) },
        storage: { ...current.storage, ...(patch.storage || {}) },
        network: { ...current.network, ...(patch.network || {}) },
        shortcuts: { ...current.shortcuts, ...(patch.shortcuts || {}) },
        updates: { ...current.updates, ...(patch.updates || {}) },
      };
      saveJson('settings', merged);
      return { ok: true } as T;
    }
    return getInitialSettings() as T;
  }

  // Presentation state
  if (pathname === '/api/presentation/state') {
    const liveState = loadJson<LiveState>('live_state', getDefaultLiveState());
    const stageState = loadJson<StageState>('stage_state', getDefaultStageState());
    const playlist = loadJson<PlaylistItem[]>('playlist', []);
    return { liveState, stageState, playlist } as T;
  }
  if (pathname === '/api/presentation/live' && method === 'POST') {
    const current = loadJson<LiveState>('live_state', getDefaultLiveState());
    if (current.isLiveLocked && (body as Partial<LiveState>).isLiveLocked !== false) {
      throw new Error('Live Output sedang terkunci (Locked). Buka kunci terlebih dahulu.');
    }
    const next: LiveState = { ...current, ...(body as Partial<LiveState>), updatedAt: new Date().toISOString() };
    saveJson('live_state', next);
    return next as T;
  }
  if (pathname === '/api/presentation/stage' && method === 'POST') {
    const current = loadJson<StageState>('stage_state', getDefaultStageState());
    const next: StageState = { ...current, ...(body as Partial<StageState>) };
    saveJson('stage_state', next);
    return next as T;
  }
  if (pathname === '/api/presentation/playlist' && method === 'POST') {
    const items = Array.isArray(body.items) ? (body.items as PlaylistItem[]) : [];
    saveJson('playlist', items);
    return items as T;
  }

  // Songs
  if (pathname === '/api/songs') {
    const songs = getInitialSongs();
    if (method === 'GET') {
      const q = (sp.get('q') || '').trim().toLowerCase();
      const cat = (sp.get('category') || '').trim().toLowerCase();
      return songs.filter((s) => {
        if (cat && cat !== 'semua' && cat !== 'all' && s.category.toLowerCase() !== cat) return false;
        if (!q) return true;
        return (
          s.title.toLowerCase().includes(q) ||
          s.artist.toLowerCase().includes(q) ||
          s.rawLyrics.toLowerCase().includes(q) ||
          s.theme.toLowerCase().includes(q)
        );
      }) as T;
    }
    if (method === 'POST') {
      const rawLyrics = String(body.rawLyrics || '');
      const displayMode = (body.displayMode as AppSettings['typography']['displayMode']) || 'single_line';
      const slides =
        Array.isArray(body.slides) && body.slides.length > 0
          ? (body.slides as SlideContent[])
          : generateSlidesFromLyrics(rawLyrics, displayMode, 'shrink_then_split');
      const now = new Date().toISOString();
      const created: Song = {
        id: uid('song'),
        title: String(body.title || 'Lagu Tanpa Judul'),
        artist: String(body.artist || ''),
        author: String(body.author || ''),
        year: typeof body.year === 'number' ? body.year : null,
        language: String(body.language || 'Indonesia'),
        category: String(body.category || 'Pujian & Penyembahan'),
        theme: String(body.theme || ''),
        notes: String(body.notes || ''),
        rawLyrics,
        slides,
        cues: (body.cues as Song['cues']) ?? null,
        createdAt: now,
        updatedAt: now,
      };
      songs.unshift(created);
      saveJson('songs', songs);
      return { id: created.id, slides, cues: created.cues ?? null } as T;
    }
  }
  if (pathname === '/api/songs/import' && method === 'POST') {
    const rawSongs = Array.isArray(body.songs) ? body.songs : [];
    const skipDuplicates = body.skipDuplicates !== false;
    const displayMode = (body.displayMode as AppSettings['typography']['displayMode']) || 'single_line';
    const songs = getInitialSongs();
    const existingTitles = new Set(songs.map((s) => normalizeSongTitleForDesktop(s.title)));
    const now = new Date().toISOString();
    const additions: Song[] = [];
    const importedIds: string[] = [];
    let skippedCount = 0;

    for (const entry of rawSongs) {
      if (!entry || typeof entry !== 'object') {
        skippedCount += 1;
        continue;
      }
      const item = entry as Record<string, unknown>;
      const title = String(item.title || '').trim();
      const rawLyrics = String(item.rawLyrics || item.raw_lyrics || '').trim();
      if (!title || !rawLyrics) {
        skippedCount += 1;
        continue;
      }
      const titleKey = normalizeSongTitleForDesktop(title);
      if (skipDuplicates && titleKey && existingTitles.has(titleKey)) {
        skippedCount += 1;
        continue;
      }
      if (titleKey) existingTitles.add(titleKey);
      const id = uid('song');
      const slides =
        Array.isArray(item.slides) && item.slides.length > 0
          ? (item.slides as SlideContent[])
          : generateSlidesFromLyrics(rawLyrics, displayMode, 'shrink_then_split');
      additions.push({
        id,
        title,
        artist: String(item.artist || ''),
        author: String(item.author || ''),
        year: typeof item.year === 'number' && Number.isFinite(item.year) ? item.year : null,
        language: String(item.language || 'Indonesia'),
        category: String(item.category || 'Pujian & Penyembahan'),
        theme: String(item.theme || ''),
        notes: String(item.notes || ''),
        rawLyrics,
        slides,
        cues: item.cues && typeof item.cues === 'object' ? (item.cues as Song['cues']) : null,
        createdAt: now,
        updatedAt: now,
      });
      importedIds.push(id);
    }

    if (additions.length > 0) {
      saveJson('songs', [...additions, ...songs]);
    }
    return {
      ok: true,
      importedCount: additions.length,
      skippedCount,
      importedIds,
    } as T;
  }
  if (pathname === '/api/songs/bulk-delete' && method === 'POST') {
    const ids = new Set(
      Array.isArray(body.ids) ? body.ids.map((v) => String(v || '').trim()).filter(Boolean) : []
    );
    const songs = getInitialSongs();
    const next = songs.filter((s) => !ids.has(s.id));
    saveJson('songs', next);
    saveJson('songs_seeded_v1', true);
    saveJson('depmus_songs_seeded_v1', true);
    return { ok: true, deletedCount: songs.length - next.length } as T;
  }
  if (pathname.startsWith('/api/songs/')) {
    const id = decodeURIComponent(pathname.slice('/api/songs/'.length));
    const songs = getInitialSongs();
    if (method === 'PUT') {
      const idx = songs.findIndex((s) => s.id === id);
      if (idx >= 0) {
        const existing = songs[idx];
        const rawLyrics = body.rawLyrics !== undefined ? String(body.rawLyrics) : existing.rawLyrics;
        const displayMode = (body.displayMode as AppSettings['typography']['displayMode']) || 'single_line';
        const slides =
          Array.isArray(body.slides) && body.slides.length > 0
            ? (body.slides as SlideContent[])
            : body.rawLyrics !== undefined || body.displayMode !== undefined
            ? generateSlidesFromLyrics(rawLyrics, displayMode, 'shrink_then_split')
            : existing.slides;
        const nextCues =
          body.cues === undefined ? (existing.cues ?? null) : (body.cues as Song['cues']);
        songs[idx] = {
          ...existing,
          ...(body as Partial<Song>),
          rawLyrics,
          slides,
          cues: nextCues,
          updatedAt: new Date().toISOString(),
        };
        saveJson('songs', songs);
        return { id, slides, cues: nextCues } as T;
      }
      throw new Error('Lagu tidak ditemukan.');
    }
    if (method === 'DELETE') {
      saveJson(
        'songs',
        songs.filter((s) => s.id !== id)
      );
      saveJson('songs_seeded_v1', true);
      saveJson('depmus_songs_seeded_v1', true);
      return { ok: true } as T;
    }
  }

  // Bible
  if (pathname === '/api/bible/versions') {
    return getInitialBibleVersions() as T;
  }
  if (pathname === '/api/bible/versions/default' && method === 'POST') {
    const versionId = String(body.versionId || 'tb-id');
    const versions = getInitialBibleVersions().map((v) => ({ ...v, isDefault: v.id === versionId }));
    saveJson('bible_versions', versions);
    return { ok: true } as T;
  }
  if (pathname.startsWith('/api/bible/versions/') && method === 'DELETE') {
    const id = decodeURIComponent(pathname.slice('/api/bible/versions/'.length));
    saveJson(
      'bible_versions',
      getInitialBibleVersions().filter((v) => v.id !== id)
    );
    return { ok: true } as T;
  }
  if (pathname === '/api/bible/verses') {
    const versionId = sp.get('versionId') || 'tb-id';
    const bookName = sp.get('bookName') || '';
    const chapter = Number(sp.get('chapter') || 0);
    if (bookName && chapter > 0) {
      return (await resolveVersesDesktop(versionId, bookName, chapter)) as T;
    }
    const all = getInitialBibleVerses();
    return all.filter((v) => (!versionId || v.versionId === versionId) && (!bookName || v.bookName === bookName)) as T;
  }
  if (pathname === '/api/bible/search') {
    const q = (sp.get('q') || '').trim();
    const versionId = sp.get('versionId') || 'tb-id';
    if (!q) return [] as T;
    const parsed = parseIndonesianBibleVoiceQuery(q);
    if (parsed.bookName && parsed.chapter) {
      return (await resolveVersesDesktop(
        versionId,
        parsed.bookName,
        parsed.chapter,
        parsed.verse,
        parsed.verseEnd,
        parsed.chapterEnd
      )) as T;
    }
    return (await searchBibleByKeywordsDesktop(q, versionId, 60)) as T;
  }
  if (pathname === '/api/bible/compare') {
    const bookName = sp.get('bookName') || 'Yohanes';
    const chapter = Number(sp.get('chapter') || 3);
    const verse = Number(sp.get('verse') || 16);
    const versions = getInitialBibleVersions();
    const results: Array<BibleVerse & { versionName: string }> = [];
    for (const ver of versions) {
      const found = await resolveVersesDesktop(ver.id, bookName, chapter, verse, verse);
      if (found[0]) results.push({ ...found[0], versionName: ver.name });
    }
    return results as T;
  }
  if (pathname === '/api/bible/sync-book' && method === 'POST') {
    const versionId = String(body.versionId || 'tb-id');
    const bookName = String(body.bookName || 'Mazmur');
    const book = findBibleBook(bookName);
    if (!book) throw new Error('Kitab tidak dikenali.');
    let synced = 0;
    const limit = Math.min(book.chapters, 5);
    for (let ch = 1; ch <= limit; ch++) {
      const res = await fetchOnlineChapterDesktop(versionId, book.nameId, ch);
      if (res.length > 0) synced++;
    }
    return {
      ok: true,
      versionId,
      bookName: book.nameId,
      chaptersTotal: book.chapters,
      chaptersSynced: synced,
      source: 'alkitab-online-desktop',
    } as T;
  }
  if (pathname === '/api/bible/import/validate' && method === 'POST') {
    const { report } = parseAndValidateBibleImport(String(body.filename || 'bible.txt'), String(body.content || ''));
    return report as T;
  }
  if (pathname === '/api/bible/import/commit' && method === 'POST') {
    const filename = String(body.filename || 'bible.txt');
    const content = String(body.content || '');
    const { report, verses: parsed } = parseAndValidateBibleImport(filename, content);
    const versionId = uid('ver');
    const versions = getInitialBibleVersions();
    versions.push({
      id: versionId,
      code: String(body.code || 'CUSTOM'),
      name: String(body.name || filename),
      language: String(body.language || 'Indonesia'),
      copyright: String(body.copyright || ''),
      sourceInfo: String(body.sourceInfo || 'Import Lokal Desktop'),
      isDefault: false,
      verseCount: parsed.length,
      createdAt: new Date().toISOString(),
    });
    saveJson('bible_versions', versions);
    const all = getInitialBibleVerses();
    let nextId = all.reduce((m, v) => Math.max(m, v.id), 1000) + 1;
    for (const p of parsed) {
      const meta = BIBLE_BOOKS.find((b) => b.nameId.toLowerCase() === p.bookName.toLowerCase());
      all.push({
        id: nextId++,
        versionId,
        versionCode: String(body.code || 'CUSTOM'),
        testament: meta?.testament || p.testament,
        bookNumber: meta?.number || p.bookNumber,
        bookName: meta?.nameId || p.bookName,
        chapter: p.chapter,
        verse: p.verse,
        text: p.text,
      });
    }
    saveJson('bible_verses', all);
    return { versionId, importedVerses: parsed.length, report } as T;
  }
  if (pathname === '/api/bible/bookmarks') {
    const list = loadJson<BibleBookmark[]>('bible_bookmarks', []);
    if (method === 'POST') {
      const item: BibleBookmark = {
        id: uid('bm'),
        versionId: String(body.versionId || 'tb-id'),
        bookName: String(body.bookName || 'Mazmur'),
        chapter: Number(body.chapter || 1),
        verse: Number(body.verse || 1),
        highlightColor: String(body.highlightColor || 'amber'),
        note: String(body.note || ''),
        createdAt: new Date().toISOString(),
      };
      list.unshift(item);
      saveJson('bible_bookmarks', list);
      return { id: item.id } as T;
    }
    return list as T;
  }
  if (pathname.startsWith('/api/bible/bookmarks/') && method === 'DELETE') {
    const id = decodeURIComponent(pathname.slice('/api/bible/bookmarks/'.length));
    saveJson(
      'bible_bookmarks',
      loadJson<BibleBookmark[]>('bible_bookmarks', []).filter((b) => b.id !== id)
    );
    return { ok: true } as T;
  }
  if (pathname === '/api/bible/history') {
    const list = loadJson<BibleHistoryItem[]>('bible_history', []);
    if (method === 'DELETE') {
      saveJson('bible_history', []);
      return { ok: true } as T;
    }
    if (method === 'POST') {
      const cleanQuery = typeof body.queryText === 'string' ? body.queryText.trim() : '';
      const historyType =
        body.historyType === 'search' || body.historyType === 'reference'
          ? body.historyType
          : 'read';
      const versionId = String(body.versionId || 'tb-id');
      const bookName = String(body.bookName || 'Mazmur');
      const chapter = Number(body.chapter || 1);
      const verse = typeof body.verse === 'number' ? body.verse : 1;
      const resultCount =
        typeof body.resultCount === 'number' && Number.isFinite(body.resultCount)
          ? Math.max(0, body.resultCount)
          : undefined;
      const filtered = list.filter((existing) => {
        if (cleanQuery) {
          return !(
            (existing.queryText || '').trim().toLowerCase() === cleanQuery.toLowerCase() &&
            existing.versionId === versionId
          );
        }
        return !(
          existing.bookName === bookName &&
          existing.chapter === chapter &&
          existing.verse === verse &&
          existing.versionId === versionId &&
          (existing.historyType || 'read') === 'read'
        );
      });
      const item: BibleHistoryItem = {
        id: uid('hist'),
        versionId,
        bookName,
        chapter,
        verse,
        viewedAt: new Date().toISOString(),
        queryText: cleanQuery || undefined,
        historyType,
        resultCount,
      };
      const next = [item, ...filtered].slice(0, 40);
      saveJson('bible_history', next);
      return { id: item.id } as T;
    }
    return list as T;
  }
  if (pathname.startsWith('/api/bible/history/') && method === 'DELETE') {
    const id = decodeURIComponent(pathname.slice('/api/bible/history/'.length));
    saveJson(
      'bible_history',
      loadJson<BibleHistoryItem[]>('bible_history', []).filter((h) => h.id !== id)
    );
    return { ok: true } as T;
  }

  // Voice
  if (pathname === '/api/voice/models') {
    return loadJson<VoiceModelInfo[]>('voice_models', DEFAULT_VOICE_MODELS) as T;
  }
  if (pathname.startsWith('/api/voice/models/')) {
    const parts = pathname.split('/');
    const id = decodeURIComponent(parts[4] || '');
    const list = loadJson<VoiceModelInfo[]>('voice_models', DEFAULT_VOICE_MODELS);
    const updated = list.map((m) =>
      m.id === id ? { ...m, status: (method === 'DELETE' ? 'not_installed' : 'installed') as VoiceModelInfo['status'] } : m
    );
    saveJson('voice_models', updated);
    return { ok: true, status: method === 'DELETE' ? 'not_installed' : 'installed' } as T;
  }
  if (pathname === '/api/voice/search' && method === 'POST') {
    const transcript = String(body.transcript || '');
    const versionId = String(body.versionId || 'tb-id');
    const parsed = parseIndonesianBibleVoiceQuery(transcript);
    let verses: BibleVerse[] = [];
    if (parsed.bookName && parsed.chapter) {
      verses = await resolveVersesDesktop(
        versionId,
        parsed.bookName,
        parsed.chapter,
        parsed.verse,
        parsed.verseEnd,
        parsed.chapterEnd
      );
    } else {
      verses = await searchBibleByKeywordsDesktop(transcript, versionId, 12);
    }
    const label =
      parsed.bookName && parsed.chapter
        ? formatParsedBibleRef(parsed) || `${parsed.bookName} ${parsed.chapter}`
        : undefined;
    const result: VoiceSearchResult = {
      transcript,
      intent: parsed.bookName && parsed.chapter ? 'reference' : parsed.intent === 'thematic' ? 'thematic' : 'keyword',
      parsedReference:
        parsed.bookName && parsed.chapter
          ? {
              bookName: parsed.bookName,
              chapter: parsed.chapter,
              chapterEnd: parsed.chapterEnd,
              verse: parsed.verse,
              verseEnd: parsed.verseEnd,
              label,
            }
          : undefined,
      verses,
      engineUsed: String(body.engineUsed || 'desktop-local'),
      offline: true,
    };
    return result as T;
  }
  if (pathname === '/api/voice/transcribe' && method === 'POST') {
    throw new Error('Transkripsi audio cloud memerlukan server aktif; gunakan pencarian mikrofon browser atau ketik referensi ayat.');
  }

  // Media
  if (pathname === '/api/media') {
    const cat = (sp.get('category') || '').trim().toLowerCase();
    const q = (sp.get('q') || '').trim().toLowerCase();
    const list = getInitialMedia();
    return list.filter((m) => {
      if (cat && m.category.toLowerCase() !== cat) return false;
      if (!q) return true;
      return m.title.toLowerCase().includes(q) || m.folder.toLowerCase().includes(q);
    }) as T;
  }
  if (pathname === '/api/media/upload' && method === 'POST') {
    const mimeType = String(body.mimeType || 'image/png');
    const dataBase64 = String(body.dataBase64 || '');
    const existingUrl = typeof body.existingUrl === 'string' && body.existingUrl.trim() ? body.existingUrl.trim() : '';
    const id = existingUrl.startsWith(IDB_MEDIA_PREFIX)
      ? existingUrl.slice(IDB_MEDIA_PREFIX.length)
      : uid('media');
    const approxSize = Number(body.fileSize || 0) || Math.round((dataBase64.length * 3) / 4);
    let storedUrl = existingUrl || (dataBase64.startsWith('data:') ? dataBase64 : `data:${mimeType};base64,${dataBase64}`);

    // Persist media binary in IndexedDB so large images/videos/audio ALWAYS survive app close & reopen
    if (!existingUrl && dataBase64) {
      try {
        const blob = base64ToBlob(dataBase64, mimeType);
        await savePersistentMediaBlob(id, blob);
        storedUrl = `${IDB_MEDIA_PREFIX}${id}`;
      } catch {
        // Fallback to inline data URL for small files if IndexedDB is unavailable
      }
    }

    const savedDiskPath =
      isTauriDesktop() && dataBase64
        ? await saveFileToTauriStorage(
            getInitialSettings().storage.mediaLibraryLocation || 'C:\\Users\\Public\\Documents\\GENDEV WORSHIPME\\Media',
            String(body.filename || `${id}.bin`),
            dataBase64
          )
        : null;

    const item: MediaItem = {
      id,
      title: String(body.title || body.filename || 'Media Baru'),
      category: (body.category as MediaItem['category']) || 'Imported Media',
      mediaType: (body.mediaType as MediaItem['mediaType']) || 'image',
      filePath: savedDiskPath || storedUrl,
      url: storedUrl,
      mimeType,
      fileSize: approxSize,
      durationSec: Number(body.durationSec || 0),
      thumbnailUrl: typeof body.thumbnailUrl === 'string' && body.thumbnailUrl ? body.thumbnailUrl : (body.mediaType === 'image' ? storedUrl : ''),
      isFavorite: false,
      folder: String(body.folder || 'Upload Lokal'),
      metadata: savedDiskPath ? { pcFilePath: savedDiskPath } : {},
      createdAt: new Date().toISOString(),
    };
    const list = getInitialMedia();
    const filtered = list.filter((m) => m.id !== item.id);
    filtered.unshift(item);
    saveJson('media', filtered);
    return { id: item.id, url: item.url } as T;
  }
  if (pathname.startsWith('/api/media/')) {
    const id = decodeURIComponent(pathname.slice('/api/media/'.length));
    const list = getInitialMedia();
    if (method === 'PATCH') {
      saveJson(
        'media',
        list.map((m) => (m.id === id ? { ...m, ...(body as Partial<MediaItem>) } : m))
      );
      return { ok: true } as T;
    }
    if (method === 'DELETE') {
      const target = list.find((m) => m.id === id);
      if (target?.url?.startsWith(IDB_MEDIA_PREFIX)) {
        void deletePersistentMediaBlob(target.url.slice(IDB_MEDIA_PREFIX.length));
      } else {
        void deletePersistentMediaBlob(id);
      }
      saveJson(
        'media',
        list.filter((m) => m.id !== id)
      );
      return { ok: true } as T;
    }
  }

  // Services
  if (pathname === '/api/services') {
    const list = loadJson<WorshipService[]>('services', []);
    if (method === 'POST') {
      const now = new Date().toISOString();
      const item: WorshipService = {
        id: uid('srv'),
        title: String(body.title || 'Ibadah Minggu'),
        serviceDate: String(body.serviceDate || now.slice(0, 10)),
        theme: String(body.theme || ''),
        isTemplate: Boolean(body.isTemplate),
        notes: String(body.notes || ''),
        items: Array.isArray(body.items) ? (body.items as ServiceOrderItem[]) : [],
        createdAt: now,
        updatedAt: now,
      };
      list.unshift(item);
      saveJson('services', list);
      return { id: item.id } as T;
    }
    return list as T;
  }
  if (pathname.startsWith('/api/services/')) {
    const rest = pathname.slice('/api/services/'.length);
    const list = loadJson<WorshipService[]>('services', []);
    if (rest.endsWith('/duplicate') && method === 'POST') {
      const id = decodeURIComponent(rest.replace(/\/duplicate$/, ''));
      const src = list.find((s) => s.id === id);
      if (!src) throw new Error('Ibadah tidak ditemukan.');
      const now = new Date().toISOString();
      const copy: WorshipService = {
        ...src,
        id: uid('srv'),
        title: String(body.title || `${src.title} (Salinan)`),
        isTemplate: Boolean(body.asTemplate),
        createdAt: now,
        updatedAt: now,
      };
      list.unshift(copy);
      saveJson('services', list);
      return { id: copy.id, title: copy.title } as T;
    }
    const id = decodeURIComponent(rest);
    if (method === 'PUT') {
      saveJson(
        'services',
        list.map((s) =>
          s.id === id ? { ...s, ...(body as Partial<WorshipService>), updatedAt: new Date().toISOString() } : s
        )
      );
      return { id } as T;
    }
    if (method === 'DELETE') {
      saveJson(
        'services',
        list.filter((s) => s.id !== id)
      );
      return { ok: true } as T;
    }
  }

  // Stage Display LAN info (powered by embedded Rust HTTP server)
  if (pathname === '/api/remote/info') {
    const code = loadJson<string>('pairing_code', '248910');
    const srv = await getTauriLanStageServerInfo();
    return {
      pairingCode: code,
      lanIps: srv && srv.lanIps.length > 0 ? srv.lanIps : ['127.0.0.1'],
      port: srv?.port || 3000,
      bindLocalOnly: true,
      enabled: srv ? srv.enabled : true,
    } as T;
  }
  if (pathname === '/api/remote/pairing/regenerate') {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    saveJson('pairing_code', code);
    return { pairingCode: code } as T;
  }
  if (pathname === '/api/remote/devices') {
    return loadJson<RemoteDevice[]>('remote_devices', []) as T;
  }
  if (pathname === '/api/remote/pair' && method === 'POST') {
    const code = loadJson<string>('pairing_code', '248910');
    if (String(body.pairingCode || '').trim() !== code) {
      throw new Error('Kode pairing salah.');
    }
    const devices = loadJson<RemoteDevice[]>('remote_devices', []);
    const dev: RemoteDevice = {
      id: uid('dev'),
      deviceName: String(body.deviceName || 'Perangkat Remote'),
      lastSeen: new Date().toISOString(),
      isAuthorized: true,
      createdAt: new Date().toISOString(),
    };
    devices.unshift(dev);
    saveJson('remote_devices', devices);
    return { token: dev.id, device: dev } as T;
  }
  if (pathname.startsWith('/api/remote/devices/') && method === 'DELETE') {
    const id = decodeURIComponent(pathname.slice('/api/remote/devices/'.length));
    saveJson(
      'remote_devices',
      loadJson<RemoteDevice[]>('remote_devices', []).filter((d) => d.id !== id)
    );
    return { ok: true } as T;
  }

  // AI endpoints (Strictly Google Gemini Only)
  if (pathname === '/api/ai/models') {
    const { activeModel, personalGemini } = await resolveDesktopAiSummary();
    return {
      configured: Boolean(personalGemini?.configured),
      freeOnly: true,
      source: personalGemini?.configured ? 'live' : 'catalog',
      activeModel,
      total: FREE_GEMINI_MODELS_CATALOG.length,
      models: FREE_GEMINI_MODELS_CATALOG,
      personalGemini: personalGemini ?? undefined,
      message: personalGemini?.configured
        ? `Google Gemini aktif (${activeModel} · ${personalGemini.source === 'os_keyring' ? 'OS Keyring' : 'gemini-personal.key'}).`
        : `Daftar ${FREE_GEMINI_MODELS_CATALOG.length} model Google Gemini siap digunakan. Semua model non-Gemini telah dinonaktifkan.`,
    } as T;
  }
  if (pathname === '/api/ai/active-model' && method === 'POST') {
    const model = String(body.model || 'gemini-4-hydrogen').trim().replace(/^models\//, '');
    if (!isValidGeminiModelChoice(model)) {
      throw new Error('Hanya model Google Gemini resmi yang didukung.');
    }
    saveJson('active_gemini_model', model);
    return { ok: true, activeModel: model } as T;
  }
  if (pathname === '/api/ai/test-connection' && method === 'POST') {
    const startedAt = Date.now();
    const { activeModel, personalGemini } = await resolveDesktopAiSummary();
    const probe = await callOnlineAiChatDesktop(
      [{ role: 'user', content: 'Balas tepat satu kata: OK' }],
      8500
    );
    const latencyMs = Date.now() - startedAt;
    if (probe) {
      return {
        ok: true,
        configured: Boolean(personalGemini?.configured),
        activeModel: probe.modelLabel || activeModel,
        latencyMs,
        replyPreview: probe.content.slice(0, 80),
        personalGemini: personalGemini ?? undefined,
        message: `Koneksi Google Gemini aktif (${probe.modelLabel} · ${latencyMs} ms).`,
      } as T;
    }
    return {
      ok: false,
      configured: Boolean(personalGemini?.configured),
      activeModel,
      latencyMs,
      personalGemini: personalGemini ?? undefined,
      message:
        'Google Gemini belum terhubung pada mode lokal ini. Pastikan koneksi internet aktif atau konfigurasi gemini-personal.key sudah siap.',
    } as T;
  }
  if (pathname === '/api/ai/providers') {
    const defaultGeminiProvider: AIProviderConfig = {
      id: 'prov-gemini',
      name: 'Google Gemini AI',
      providerType: 'gemini',
      endpoint: '/api/ai',
      model: 'gemini-4-hydrogen',
      parameters: {},
      isDefault: true,
      requiresInternet: true,
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const rawList = loadJson<AIProviderConfig[]>('ai_providers', [defaultGeminiProvider]);
    const list = rawList.filter((p) => p.providerType === 'gemini');
    if (list.length === 0) {
      list.push(defaultGeminiProvider);
      saveJson('ai_providers', list);
    } else if (list.length !== rawList.length) {
      saveJson('ai_providers', list);
    }
    if (method === 'POST') {
      const requestedType = String((body as { providerType?: string }).providerType || '').toLowerCase();
      if (requestedType !== 'gemini') {
        throw new Error('Hanya Google Gemini yang didukung. Model non-Gemini termasuk Ollama telah dihapus.');
      }
      const created: AIProviderConfig = {
        ...(body as Omit<AIProviderConfig, 'id' | 'createdAt'>),
        providerType: 'gemini',
        id: uid('prov'),
        createdAt: new Date().toISOString(),
      };
      list.push(created);
      saveJson('ai_providers', list);
      return { id: created.id } as T;
    }
    return list as T;
  }
  if (pathname.startsWith('/api/ai/providers/')) {
    const rest = pathname.slice('/api/ai/providers/'.length);
    const list = loadJson<AIProviderConfig[]>('ai_providers', []).filter(
      (p) => p.providerType === 'gemini'
    );
    if (rest.endsWith('/default') && method === 'POST') {
      const id = decodeURIComponent(rest.replace(/\/default$/, ''));
      saveJson(
        'ai_providers',
        list.map((p) => ({ ...p, isDefault: p.id === id }))
      );
      return { ok: true } as T;
    }
    if (method === 'DELETE') {
      const id = decodeURIComponent(rest);
      saveJson(
        'ai_providers',
        list.filter((p) => p.id !== id)
      );
      return { ok: true } as T;
    }
  }
  if (pathname === '/api/ai/lyrics-online-search' && method === 'POST') {
    return (await searchLrclibDesktop(String(body.query || ''), String(body.artist || ''))) as T;
  }
  if (pathname === '/api/ai/lyrics-assist' && method === 'POST') {
    const mode = String(body.mode || 'format');
    const rawLyrics = String(body.rawLyrics || '');
    const query = String(body.query || '').trim();
    const options = (body.options as Record<string, unknown>) || {};
    if (mode === 'semantic_search') {
      const songs = getInitialSongs();
      const tokens = query
        .toLowerCase()
        .split(/\s+/)
        .filter((t) => t.length >= 2);
      const scored = songs
        .map((s) => {
          const hay = `${s.title} ${s.artist} ${s.theme} ${s.category} ${s.rawLyrics}`.toLowerCase();
          const score = tokens.reduce((acc, tok) => acc + (hay.includes(tok) ? 1 : 0), 0);
          return { s, score };
        })
        .filter((r) => (tokens.length === 0 ? true : r.score > 0))
        .sort((a, b) => b.score - a.score)
        .slice(0, 5);
      return {
        offlineFallback: true,
        matches: scored.map(({ s }) => ({
          songId: s.id,
          title: s.title,
          reason: `${s.category || 'Pujian'} · ${s.theme || s.artist || 'Lokal'}`,
        })),
      } as T;
    }
    if (mode === 'per_line') {
      const stats = formatLyricsEnterPerBaris(rawLyrics, options);
      return {
        offlineFallback: true,
        formattedLyrics: stats.cleanedLyrics || rawLyrics,
        lineCount: stats.lineCount,
        wordCount: stats.wordCount,
        removedDuplicates: stats.removedDuplicates,
        splitCount: stats.splitCount,
        suggestedNotes: 'Dipecah otomatis menjadi baris pendek per kalimat.',
      } as T;
    }
    if (mode === 'detect_cues') {
      const slides = Array.isArray(body.slides) ? (body.slides as SlideContent[]) : undefined;
      return {
        offlineFallback: true,
        cues: analyzeSongCuesHeuristic(rawLyrics, slides),
      } as T;
    }
    const clean =
      mode === 'format'
        ? runGeneralLyricsCleanup(rawLyrics, options)
        : formatLyricsPerLineClean(rawLyrics);
    const firstLine = clean.lines[0] || 'Lagu Ibadah';
    return {
      offlineFallback: true,
      suggestedTitle: firstLine.slice(0, 48),
      suggestedTheme: 'Pujian & Penyembahan',
      suggestedCategory: 'Pujian & Penyembahan',
      suggestedNotes:
        mode === 'translate'
          ? 'Dirapikan lokal (mode offline). Untuk terjemahan otomatis penuh gunakan versi server terhubung.'
          : 'Dirapikan & duplikat dibersihkan otomatis.',
      formattedLyrics: clean.cleanedLyrics || rawLyrics,
      removedDuplicates: clean.removedDuplicates,
      lineCount: 'lineCount' in clean ? clean.lineCount : clean.lines.length,
      wordCount: 'wordCount' in clean ? clean.wordCount : undefined,
      splitCount: 'splitCount' in clean ? clean.splitCount : undefined,
    } as T;
  }
  if (pathname === '/api/ai/auto-style' && method === 'POST') {
    const itemType = String(body.itemType || 'song');
    const pick =
      itemType === 'bible'
        ? SEED_MEDIA[1]
        : itemType === 'sermon'
        ? SEED_MEDIA[3]
        : itemType === 'announcement'
        ? SEED_MEDIA[2]
        : SEED_MEDIA[0];
    return {
      offlineFallback: true,
      backgroundUrl: pick.url,
      designNote: `Gaya kontras proyektor terkunci seragam (${pick.title})`,
      typography: {
        fontFamily: 'Montserrat',
        fontWeight: 800,
        maxFontSize: 84,
        manualFontSize: 84,
        lockFontSize: true,
        textColor: '#FFFFFF',
        accentColor: '#FDE68A',
        textEffect: 'none',
        textAlign: 'center',
        verticalAlign: 'middle',
        textShadow: true,
        textOutline: false,
        backgroundOverlayOpacity: 0.42,
      },
    } as T;
  }
  if (pathname === '/api/ai/refine-theme-typography' && method === 'POST') {
    const preset = String(body.motionPreset || '');
    const map: Record<string, { fontFamily: string; fontWeight: number; px: number; textColor: string; accentColor: string; outlineColor?: string; textEffect: string; textOutline?: boolean }> = {
      paint_crimson: { fontFamily: 'Permanent Marker', fontWeight: 700, px: 86, textColor: '#FFFFFF', accentColor: '#F43F5E', textEffect: 'brush_dual' },
      neon_midnight: { fontFamily: 'Anton', fontWeight: 800, px: 88, textColor: '#091E54', accentColor: '#38BDF8', outlineColor: '#FFFFFF', textEffect: 'neon_blue_outline', textOutline: true },
      bokeh_violet: { fontFamily: 'Montserrat', fontWeight: 700, px: 80, textColor: '#FFFFFF', accentColor: '#F5D0FE', textEffect: 'double_rule' },
      bokeh_teal: { fontFamily: 'Montserrat', fontWeight: 800, px: 78, textColor: '#FFFFFF', accentColor: '#99F6E4', textEffect: 'square_frame' },
      bokeh_amber: { fontFamily: 'Poppins', fontWeight: 700, px: 76, textColor: '#FFFFFF', accentColor: '#FDE68A', textEffect: 'strip_bars' },
      ruby_shards: { fontFamily: 'Cinzel', fontWeight: 800, px: 82, textColor: '#FFFFFF', accentColor: '#FDA4AF', textEffect: 'editorial_serif' },
    };
    const picked = map[preset] || {
      fontFamily: 'Montserrat',
      fontWeight: 800,
      px: 84,
      textColor: '#FFFFFF',
      accentColor: '#FDE68A',
      textEffect: 'none',
    };
    return {
      offlineFallback: true,
      designNote: `Font ${picked.fontFamily} (${picked.px}px terkunci seragam) diterapkan secara lokal.`,
      typography: {
        fontFamily: picked.fontFamily,
        fontWeight: picked.fontWeight,
        maxFontSize: picked.px,
        manualFontSize: picked.px,
        lockFontSize: true,
        textColor: picked.textColor,
        accentColor: picked.accentColor,
        outlineColor: picked.outlineColor || '#000000',
        textEffect: picked.textEffect,
        textShadow: true,
        textOutline: Boolean(picked.textOutline),
        motionLyricStyle: 'standard',
      },
    } as T;
  }
  if (pathname === '/api/ai/theme-from-image' && method === 'POST') {
    throw new Error(
      'Pembuatan Tema AI dari gambar membutuhkan koneksi ke server Gemini Google AI Studio yang aktif.'
    );
  }
  if (pathname === '/api/ai/sermon-slides' && method === 'POST') {
    const rawNotes = String(body.rawNotes || '').trim();
    const title = String(body.sermonTitle || '').trim() || 'Ringkasan Khotbah';
    const blocks = rawNotes
      .split(/\n{2,}|\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    const slides: SlideContent[] = (blocks.length > 0 ? blocks : [title]).map((blk, idx) => ({
      id: uid(`sermon-sl-${idx}`),
      label: `Poin ${idx + 1}`,
      sectionType: 'sermon',
      text: blk,
      lines: blk.split('\n').filter(Boolean),
    }));
    const verifiedVerses: Array<{
      bookName: string;
      chapter: number;
      verse: number;
      text: string;
      versionCode: string;
    }> = [];
    const parsed = parseIndonesianBibleVoiceQuery(rawNotes);
    if (parsed.bookName && parsed.chapter) {
      const found = await resolveVersesDesktop('tb-id', parsed.bookName, parsed.chapter, parsed.verse, parsed.verseEnd);
      for (const v of found.slice(0, 4)) {
        verifiedVerses.push({
          bookName: v.bookName,
          chapter: v.chapter,
          verse: v.verse,
          text: v.text,
          versionCode: v.versionCode || 'TB',
        });
      }
    }
    return {
      offlineFallback: true,
      title,
      summary: `${slides.length} slide khotbah disusun lokal`,
      slides,
      verifiedVerses,
    } as T;
  }
  if (pathname === '/api/ai/announcement-slides' && method === 'POST') {
    const rawText = String(body.rawText || '').trim();
    const blocks = rawText
      .split(/\n+/)
      .map((s) => s.trim())
      .filter((s) => s && !/^warta\s*jemaat:?$/i.test(s));
    const slides: SlideContent[] = (blocks.length > 0 ? blocks : [rawText || 'Warta Jemaat']).map((blk, idx) => ({
      id: uid(`ann-sl-${idx}`),
      label: `Warta ${idx + 1}`,
      sectionType: 'announcement',
      text: blk,
      lines: [blk],
    }));
    return {
      offlineFallback: true,
      title: 'Warta Jemaat',
      slides,
      shortAlert: (blocks[0] || rawText || 'Warta Jemaat').slice(0, 120),
    } as T;
  }
  if (pathname === '/api/ai/bible-assist' && method === 'POST') {
    const query = String(body.query || '').trim();
    const versionId = String(body.versionId || 'tb-id');
    const parsed = parseIndonesianBibleVoiceQuery(query);
    let verses: BibleVerse[] = [];
    if (parsed.bookName && parsed.chapter) {
      verses = await resolveVersesDesktop(
        versionId,
        parsed.bookName,
        parsed.chapter,
        parsed.verse,
        parsed.verseEnd,
        parsed.chapterEnd
      );
    } else {
      verses = await searchBibleByKeywordsDesktop(query, versionId, 15);
    }
    const label = parsed.bookName && parsed.chapter ? formatParsedBibleRef(parsed) : query;
    return {
      offlineFallback: true,
      pastoralSummary:
        verses.length > 0
          ? `Ditemukan ${verses.length} ayat untuk "${label}" dari Alkitab Terjemahan Baru (TB) 66 Kitab.`
          : `Belum ada ayat untuk "${label}". Coba ketik referensi seperti "Mazmur 2:9-10" atau "Yohanes 3:16".`,
      verses,
    } as T;
  }
  if (pathname === '/api/ai/free-backdrop' && method === 'POST') {
    const prompt = String(body.prompt || 'Cahaya Ibadah Tenang').trim();
    const mood = String(body.mood || 'worship');
    const gen = createDesktopSvgBackdrop(prompt, mood, body.title ? String(body.title) : undefined);
    const id = uid('ai-bg');
    const mediaList = getInitialMedia();
    mediaList.unshift({
      id,
      title: gen.title,
      category: 'Generated AI Media',
      mediaType: 'image',
      filePath: gen.url,
      url: gen.url,
      mimeType: 'image/svg+xml',
      fileSize: gen.url.length,
      durationSec: 0,
      thumbnailUrl: gen.url,
      isFavorite: false,
      folder: 'AI Backdrop Desktop',
      metadata: { width: 1920, height: 1080 },
      createdAt: new Date().toISOString(),
    });
    saveJson('media', mediaList);
    return {
      id,
      url: gen.url,
      title: gen.title,
      mimeType: 'image/svg+xml',
      offlineFallback: true,
      designNote: gen.designNote,
      palette: gen.palette,
      motif: gen.motif,
    } as T;
  }
  if (pathname === '/api/ai/generate-image' && method === 'POST') {
    const prompt = String(body.prompt || 'Latar Ibadah 16:9').trim();
    const gen = createDesktopSvgBackdrop(prompt, 'worship', body.title ? String(body.title) : undefined);
    const id = uid('ai-img');
    const mediaList = getInitialMedia();
    mediaList.unshift({
      id,
      title: gen.title,
      category: 'Generated AI Media',
      mediaType: 'image',
      filePath: gen.url,
      url: gen.url,
      mimeType: 'image/svg+xml',
      fileSize: gen.url.length,
      durationSec: 0,
      thumbnailUrl: gen.url,
      isFavorite: false,
      folder: 'AI Backdrop Desktop',
      metadata: { width: 1920, height: 1080 },
      createdAt: new Date().toISOString(),
    });
    saveJson('media', mediaList);
    return {
      id,
      url: gen.url,
      title: gen.title,
      mimeType: 'image/svg+xml',
      format: 'webp',
      refinedPrompt: prompt,
    } as T;
  }
  if (pathname === '/api/ai/generate-video' && method === 'POST') {
    throw new Error('Pembuatan video AI memerlukan server cloud aktif.');
  }
  if (pathname === '/api/ai/liturgy-build' && method === 'POST') {
    const theme = String(body.theme || 'Kasih & Pengharapan').trim();
    const serviceTitle = String(body.serviceTitle || 'Ibadah Raya Minggu').trim();
    const songs = getInitialSongs();
    const items: ServiceOrderItem[] = [
      { id: uid('lit'), orderType: 'countdown', title: 'Persiapan Ibadah', durationMin: 5, contentText: 'Selamat Datang di Ibadah Hari Ini\nMari persiapkan hati untuk menyembah Tuhan.' },
      { id: uid('lit'), orderType: 'opening', title: 'Saat Teduh & Panggilan Beribadah', durationMin: 3, contentText: 'Mazmur 100:1-2\nBersorak-soraklah bagi TUHAN, hai seluruh bumi!' },
      { id: uid('lit'), orderType: 'praise', title: songs[0]?.title || 'Pujian Pembuka', durationMin: 5, songId: songs[0]?.id },
      { id: uid('lit'), orderType: 'worship', title: songs[1]?.title || 'Lagu Penyembahan', durationMin: 6, songId: songs[1]?.id },
      { id: uid('lit'), orderType: 'prayer', title: 'Doa Syafaat Jemaat', durationMin: 5, contentText: 'Pokok Doa Jemaat:\n1. Bangsa dan Gereja Tuhan\n2. Jemaat yang sakit dan bergumul\n3. Firman Tuhan hari ini' },
      { id: uid('lit'), orderType: 'bible', title: 'Pembacaan Firman Tuhan', durationMin: 5, bibleRef: 'Yohanes 3:16', contentText: 'Karena begitu besar kasih Allah akan dunia ini, sehingga Ia telah mengaruniakan Anak-Nya yang tunggal.' },
      { id: uid('lit'), orderType: 'sermon', title: `Khotbah: ${theme}`, durationMin: 30, contentText: `${theme}\n\n1. Kasih Tuhan menyertai setiap langkah.\n2. Iman bertumbuh melalui ketaatan.` },
      { id: uid('lit'), orderType: 'offering', title: 'Persembahan Syukur', durationMin: 5, songId: songs[2]?.id },
      { id: uid('lit'), orderType: 'announcement', title: 'Warta Jemaat', durationMin: 4, contentText: 'Warta Jemaat Minggu Ini\nTerima kasih atas kesetiaan jemaat melayani dan bersekutu.' },
      { id: uid('lit'), orderType: 'closing', title: 'Doa Berkat & Penutup', durationMin: 3, contentText: 'Tuhan memberkati engkau dan melindungi engkau. Amin.' },
    ];
    return {
      offlineFallback: true,
      serviceTitle,
      theme,
      items,
    } as T;
  }
  if (pathname === '/api/ai/quick-command' && method === 'POST') {
    const prompt = String(body.prompt || '').trim();
    const parsed = parseIndonesianBibleVoiceQuery(prompt);
    if (parsed.bookName && parsed.chapter) {
      const verses = await resolveVersesDesktop(
        'tb-id',
        parsed.bookName,
        parsed.chapter,
        parsed.verse,
        parsed.verseEnd,
        parsed.chapterEnd
      );
      const refTitle = formatParsedBibleRef(parsed) || `${parsed.bookName} ${parsed.chapter}`;
      const slides: SlideContent[] = (
        verses.length > 0
          ? verses.map((v, idx) => ({
              id: uid(`qc-b-${idx}`),
              label: `${v.bookName} ${v.chapter}:${v.verse}`,
              sectionType: 'scripture' as const,
              text: `${v.verse}. ${v.text}`,
              lines: [`${v.verse}. ${v.text}`],
              reference: `${v.bookName} ${v.chapter}:${v.verse}`,
              bibleVersion: v.versionCode || 'TB',
            }))
          : [
              {
                id: uid('qc-b-empty'),
                label: refTitle,
                sectionType: 'scripture' as const,
                text: `${refTitle}`,
                lines: [refTitle],
                reference: refTitle,
              },
            ]
      );
      return {
        offlineFallback: true,
        actionType: 'slides',
        itemType: 'bible',
        title: refTitle,
        summary: `${slides.length} slide ayat siap tayang`,
        backgroundUrl: SEED_MEDIA[1].url,
        slides,
      } as T;
    }
    const isAnn = /warta|pengumuman|parkir|alert|pemberitahuan|ibadah/i.test(prompt);
    const lines = prompt
      .split(/\n+|[.;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const slides: SlideContent[] = (lines.length > 0 ? lines : [prompt]).map((ln, idx) => ({
      id: uid(`qc-${idx}`),
      label: isAnn ? `Warta ${idx + 1}` : `Poin ${idx + 1}`,
      sectionType: isAnn ? 'announcement' : 'sermon',
      text: ln,
      lines: [ln],
    }));
    return {
      offlineFallback: true,
      actionType: 'slides',
      itemType: isAnn ? 'announcement' : 'sermon',
      title: lines[0]?.slice(0, 45) || (isAnn ? 'Warta Jemaat' : 'Slide Cepat'),
      summary: `${slides.length} slide siap ditampilkan ke Preview / Live`,
      ...(isAnn ? { shortAlert: (lines[0] || prompt).slice(0, 110) } : {}),
      backgroundUrl: isAnn ? SEED_MEDIA[2].url : SEED_MEDIA[3].url,
      slides,
    } as T;
  }
  if (pathname === '/api/ai/worship-assistant' && method === 'POST') {
    const prompt = String(body.prompt || 'Ibadah Raya Minggu').trim();
    const songs = getInitialSongs().slice(0, 4);
    const verses = await searchBibleByKeywordsDesktop(prompt, 'tb-id', 4);
    return {
      offlineFallback: true,
      verifiedDatabaseVerses: verses.map((v) => ({
        book_name: v.bookName,
        chapter: v.chapter,
        verse: v.verse,
        text: v.text,
        version_code: v.versionCode || 'TB',
      })),
      verifiedLocalSongs: songs.map((s) => ({
        id: s.id,
        title: s.title,
        artist: s.artist,
        theme: s.theme,
      })),
      generativePlan: {
        serviceTitle: `Rancangan Ibadah: ${prompt.slice(0, 48)}`,
        liturgySummary: [
          '1. Saat Teduh & Panggilan Beribadah',
          '2. Pujian Sukacita & Penyembahan',
          '3. Pembacaan Firman & Khotbah',
          '4. Persembahan, Warta & Doa Berkat',
        ],
        backgroundIdeas: ['Cahaya keemasan hangat untuk penyembahan', 'Langit biru tenang untuk pembacaan ayat'],
        announcementDraft: 'Selamat beribadah. Mohon jemaat menyiapkan hati dan menonaktifkan nada dering ponsel.',
        sermonOutline: [`Tema: ${prompt}`, 'Poin 1: Anugerah & Kesetiaan Tuhan', 'Poin 2: Langkah Iman Sehari-hari'],
        note: 'Disusun dari pustaka lokal desktop.',
      },
    } as T;
  }
  if (pathname === '/api/ai/design-assistant' && method === 'POST') {
    const topic = String(body.topic || 'Tema Ibadah').trim();
    return {
      provider: 'Desktop Offline Designer',
      offline: true,
      result: {
        themeTitle: topic,
        imagePrompt: `Latar belakang ibadah modern 16:9, cahaya lembut keemasan dan biru malam untuk tema ${topic}`,
        paletteHex: ['#090D1F', '#312E81', '#0EA5E9', '#F59E0B', '#FFFFFF'],
        recommendedFont: 'Plus Jakarta Sans',
        typographyAdvice: 'Gunakan font Bold rata tengah ukuran besar dengan bayangan lembut dan kontras tinggi.',
        announcementDraft: `Tema Ibadah: ${topic}. Tuhan memberkati seluruh jemaat yang hadir.`,
        scriptureVisualIdea: 'Latar langit tenang dengan overlay gelap 42% agar teks ayat jelas di proyektor.',
      },
    } as T;
  }
  if (pathname === '/api/ai/chat' && method === 'POST') {
    const userEmail = String(body.userEmail || 'lokal@gendev-worship.local').trim();
    const message = String(body.message || '').trim();
    const mode = String(body.mode || 'auto');
    const versionId = String(body.versionId || 'tb-id');
    const { activeModel } = await resolveDesktopAiSummary();
    const rawHistory = Array.isArray(body.history) ? body.history : [];
    const safeHistory: Array<{ role: 'user' | 'assistant'; text: string }> = rawHistory
      .slice(-12)
      .map((item: unknown): { role: 'user' | 'assistant'; text: string } => {
        const obj = (item && typeof item === 'object' ? item : {}) as { role?: unknown; text?: unknown };
        const role: 'user' | 'assistant' = obj.role === 'assistant' ? 'assistant' : 'user';
        const text = String(obj.text || '').trim().slice(0, 1400);
        return { role, text };
      })
      .filter((h) => h.text.length > 0);

    const parsedRef = parseIndonesianBibleVoiceQuery(message);
    const explicitLyricsIntent =
      /\b(?:cari(?:kan)?\s+lirik|lirik\s+lagu|cari(?:kan)?\s+lagu|lyrics\s+of|tampilkan\s+lirik)\b/i.test(message) ||
      /^(?:lirik|lyrics)\s+\S+/i.test(message);
    const explicitBibleRef = Boolean(parsedRef.bookName && parsedRef.chapter);
    const explicitBibleTopic =
      mode === 'auto' &&
      /\b(?:cari(?:kan)?\s+ayat|ayat\s+alkitab|ayat\s+tentang|firman\s+tentang)\b/i.test(message);

    // 1. BIBLE SEARCH (works in 'bible', 'auto', AND when user types an explicit Bible reference in 'general')
    if (mode === 'bible' || explicitBibleRef || explicitBibleTopic) {
      let verses: BibleVerse[] = [];
      let refTitle = message;
      let summaryText = message;
      if (parsedRef.bookName && parsedRef.chapter) {
        verses = await resolveVersesDesktop(
          versionId,
          parsedRef.bookName,
          parsedRef.chapter,
          parsedRef.verse,
          parsedRef.verseEnd,
          parsedRef.chapterEnd
        );
        refTitle = formatParsedBibleRef(parsedRef) || `${parsedRef.bookName} ${parsedRef.chapter}`;
        summaryText = formatIndonesianBibleRefVerbose(parsedRef) || refTitle;
      } else {
        verses = await searchBibleByKeywordsDesktop(message, versionId, 12);
      }
      return {
        reply:
          verses.length > 0
            ? `Berikut ${verses.length} ayat untuk **${summaryText}** dari Alkitab Terjemahan Baru (TB). Klik "Tampilkan di Preview" atau "+ Schedule" untuk menayangkan ke proyektor.`
            : `Ayat "${refTitle}" belum ditemukan. Contoh format pencarian: "Mazmur 23:1-6" atau "Yohanes 3:16".`,
        intent: 'bible',
        activeModel,
        offlineFallback: false,
        bibleResult: {
          referenceLabel: refTitle,
          pastoralSummary: summaryText,
          verses,
        },
      } as T;
    }

    // 2. SONG LYRICS SEARCH (works in 'lyrics', 'auto', AND when user explicitly asks "cari lirik..." in 'general')
    if (mode === 'lyrics' || explicitLyricsIntent) {
      const cleanedQuery = cleanLyricsSearchQueryDesktop(message) || message;
      const songResult = await searchLrclibDesktop(cleanedQuery);
      const countFound = songResult.candidates?.length ?? 1;
      return {
        reply: `Lirik "${songResult.title}" (${songResult.artist}) ditemukan dari ${countFound} sumber. Anda bebas memilih sumber yang diinginkan di bawah untuk Preview atau Simpan.`,
        intent: 'lyrics',
        activeModel,
        offlineFallback: songResult.offlineFallback,
        songResult: {
          title: songResult.title,
          artist: songResult.artist,
          category: songResult.category,
          theme: songResult.theme,
          rawLyrics: songResult.rawLyrics,
          removedDuplicates: songResult.removedDuplicates,
          sources: songResult.sources,
          existingSongId: songResult.existingSongId,
        },
        songCandidates: songResult.candidates,
        sourceStatuses: songResult.sourceStatuses,
      } as T;
    }

    // 3. SERMON & ANNOUNCEMENT SLIDES (Online AI first, clean local fallback)
    if (mode === 'sermon' || mode === 'announcement') {
      const onlineSlidesPrompt =
        mode === 'sermon'
          ? `Ubah topik/catatan khotbah berikut menjadi 5-7 slide presentasi gereja yang padat dan inspiratif (tiap slide dipisahkan baris kosong, maksimal 2-3 baris singkat per slide):\n\n${message}`
          : `Rapikan warta/pengumuman gereja berikut menjadi slide pengumuman proyektor yang rapi (tiap slide dipisahkan baris kosong, singkat & jelas):\n\n${message}`;
      const onlineSlidesResp = await callOnlineAiChatDesktop(
        [
          {
            role: 'system',
            content: 'Kamu adalah asisten operator multimedia gereja EasyWorship. Tulis langsung isi slide tanpa kata pengantar panjang.',
          },
          { role: 'user', content: onlineSlidesPrompt },
        ],
        10000
      );
      const sourceText = onlineSlidesResp?.content || message;
      const blocks = sourceText
        .split(/\n{2,}/)
        .map((l) => l.replace(/^#+\s*/gm, '').trim())
        .filter(Boolean);
      const slides: SlideContent[] = (blocks.length > 0 ? blocks : [message]).map((blk, i) => ({
        id: uid(`sl-${i}`),
        label: mode === 'sermon' ? (i === 0 ? 'Judul Khotbah' : `Poin ${i}`) : `Warta ${i + 1}`,
        sectionType: mode === 'sermon' ? 'sermon' : 'announcement',
        text: blk,
        lines: blk.split('\n').filter(Boolean),
      }));
      return {
        reply: `Berhasil menyusun ${slides.length} slide ${mode === 'sermon' ? 'khotbah' : 'warta'} siap tayang.`,
        intent: mode,
        activeModel: onlineSlidesResp?.modelLabel || 'Lokal Offline (Format Slide)',
        offlineFallback: !onlineSlidesResp,
        ...(mode === 'sermon'
          ? { sermonResult: { title: slides[0]?.lines[0]?.slice(0, 56) || 'Slide Khotbah', summary: 'Disusun oleh AI', slides } }
          : { announcementResult: { title: 'Warta Jemaat', shortAlert: slides[0]?.lines[0]?.slice(0, 100) || message, slides } }),
      } as T;
    }

    // 4. 16:9 BACKDROP
    if (mode === 'backdrop') {
      const gen = createDesktopSvgBackdrop(message || 'Latar Ibadah 16:9', 'worship');
      const id = uid('ai-chat-bg');
      return {
        reply: `Latar ibadah 16:9 "${gen.title}" siap dipakai di Preview dan Live.`,
        intent: 'backdrop',
        activeModel,
        offlineFallback: false,
        backdropResult: {
          id,
          url: gen.url,
          title: gen.title,
          designNote: gen.designNote,
          palette: gen.palette,
        },
      } as T;
    }

    // 5. FULL INTERACTIVE ONLINE GENERAL AI CHAT (with multi-turn history!)
    const systemPrompt =
      'Kamu adalah Chatbot AI cerdas dan ramah di dalam aplikasi presentasi ibadah gereja GENDEV WORSHIPME (seperti EasyWorship). ' +
      'Jawablah dengan Bahasa Indonesia yang natural, hangat, cerdas, terstruktur, dan benar-benar menjawab pertanyaan pengguna secara menyeluruh — baik pertanyaan umum apa saja, sains, teknologi, teologi, renungan, khotbah, liturgi, doa, terjemahan, maupun tips multimedia gereja. ' +
      'Ingat konteks percakapan sebelumnya. Jangan pernah mengatakan bahwa kamu adalah mode offline terbatas.';

    const chatMessages: OnlineChatMessage[] = [
      { role: 'system', content: systemPrompt },
      ...safeHistory.map((h) => ({
        role: h.role,
        content: h.text,
      })),
      { role: 'user', content: message },
    ];

    const onlineResp = await callOnlineAiChatDesktop(chatMessages, 15000);
    if (onlineResp) {
      return {
        reply: onlineResp.content,
        intent: 'general',
        activeModel: onlineResp.modelLabel,
        offlineFallback: false,
      } as T;
    }

    // Offline graceful fallback only when internet is genuinely unreachable
    const lowerMsg = message.toLowerCase();
    const songs = getInitialSongs();

    if (/^(tes|test|testing|halo|hai|hello|hi|pagi|siang|sore|malam|shalom|syalom|permisi|cek|ping)\b/i.test(lowerMsg)) {
      return {
        reply:
          `Halo! Shalom — Chatbot AI (${activeModel}) aktif.\n\n` +
          `Saat ini koneksi internet ke server AI sedang tidak terjangkau, namun Anda tetap bisa:\n` +
          `• Mencari **31.102 ayat Alkitab Terjemahan Baru (TB)** 66 kitab secara offline (contoh: \`Yohanes 3:16\` atau \`Mazmur 23:1-6\`).\n` +
          `• Mengakses **${songs.length} lagu pujian** lokal atau menyusun slide khotbah & warta.\n\n` +
          `Begitu koneksi internet aktif, Anda bisa berdiskusi bebas tentang topik apa saja serta mencari lirik lagu online.`,
        intent: 'general',
        activeModel,
        offlineFallback: true,
      } as T;
    }

    const matchedVerses = await searchBibleByKeywordsDesktop(message, 'tb-id', 3);
    const verseBlock =
      matchedVerses.length > 0
        ? `\n\n**Ayat Alkitab Terkait (TB):**\n` +
          matchedVerses.map((v) => `• **${v.bookName} ${v.chapter}:${v.verse}** — "${v.text}"`).join('\n')
        : '';

    return {
      reply:
        `Koneksi internet ke layanan AI online sedang tidak stabil untuk menjawab **"${message}"** secara langsung. Periksa koneksi internet Anda lalu kirim ulang pertanyaan.` +
        verseBlock,
      intent: 'general',
      activeModel,
      offlineFallback: true,
    } as T;
  }

  if (pathname === '/api/ai/media-lyrics-sync' && method === 'POST') {
    const mode = String(body.mode || 'sync_frame');
    const mediaTitle = String(body.mediaTitle || '').trim();
    if (!mediaTitle) {
      throw new Error('Judul media wajib diisi.');
    }
    const candidates = Array.isArray(body.candidateSongs) ? body.candidateSongs : [];
    const slides = Array.isArray(body.slides) ? body.slides : [];
    const prompt =
      mode === 'match_song'
        ? `Judul media: "${mediaTitle}". Pilih 1 id lagu terbaik JSON {matchedSongId,matchedTitle,confidence,reason} dari: ${JSON.stringify(
            candidates.slice(0, 20)
          )}`
        : mode === 'build_timeline'
        ? `Judul: "${mediaTitle}", durasi ${Number(body.durationSec) || 210}s. Buat JSON {cues:[{slideIndex,startSec,note}],summary} untuk slide: ${JSON.stringify(
            slides.slice(0, 40)
          )}`
        : `Media: "${mediaTitle}", waktu ${Number(body.currentTimeSec) || 0}s. Kembalikan JSON {matchedSlideIndex,phase,detectedScreenText,confidence,reason} dari slide: ${JSON.stringify(
            slides.slice(0, 40)
          )}`;
    const onlineResp = await callOnlineAiChatDesktop(
      [
        {
          role: 'system',
          content: 'Kembalikan HANYA JSON valid tanpa teks pembuka atau markdown.',
        },
        { role: 'user', content: prompt },
      ],
      12000
    );
    if (!onlineResp?.content) {
      throw new Error(
        'Google Gemini API belum terhubung di Desktop. Tambahkan gemini-personal.key atau hubungkan server untuk AI Sync.'
      );
    }
    const cleaned = onlineResp.content
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    return {
      mode,
      activeModel: onlineResp.modelLabel,
      ...JSON.parse(cleaned),
    } as T;
  }

  // Backup / Restore
  if (pathname === '/api/backup/export') {
    const compact = sp.get('compact') === '1' || sp.get('compact') === 'true';
    const builtinBibleIds = new Set(['tb-id', 'bis-id', 'kjv-en']);
    const allVerses = getInitialBibleVerses();
    const exportedVerses = compact
      ? allVerses.filter((v) => !builtinBibleIds.has(v.versionId))
      : allVerses;
    return {
      format: 'gendev_worshipme_backup',
      schemaVersion: 2,
      mode: 'desktop',
      exportedAt: new Date().toISOString(),
      appVersion: '1.0.0',
      settings: getInitialSettings(),
      songs: getInitialSongs(),
      media: getInitialMedia(),
      services: loadJson<WorshipService[]>('services', []),
      bookmarks: loadJson<BibleBookmark[]>('bible_bookmarks', []),
      history: loadJson<BibleHistoryItem[]>('bible_history', []),
      presentation: {
        liveState: loadJson<LiveState>('live_state', getDefaultLiveState()),
        stageState: loadJson<StageState>('stage_state', getDefaultStageState()),
        playlist: loadJson<PlaylistItem[]>('playlist', []),
      },
      bible_versions: getInitialBibleVersions(),
      custom_bible_verses: exportedVerses,
      ai_providers: loadJson<AIProviderConfig[]>('ai_providers', []),
      media_assets: [],
    } as T;
  }
  if (pathname === '/api/backup/snapshot') {
    return {
      filename: `worshipme-desktop-${new Date().toISOString().slice(0, 10)}.json`,
      path: 'localStorage',
      exportedAt: new Date().toISOString(),
    } as T;
  }
  if (pathname === '/api/backup/restore' && method === 'POST') {
    if (!body || typeof body !== 'object' || !body.exportedAt) {
      throw new Error('Format file backup tidak valid.');
    }
    const restoreMode: 'merge' | 'replace' = body.mode === 'replace' ? 'replace' : 'merge';
    const now = new Date().toISOString();

    const mergeById = <Item extends { id: string }>(existing: Item[], incoming: Item[]): Item[] => {
      if (restoreMode === 'replace') return incoming;
      const map = new Map<string, Item>();
      for (const it of existing) map.set(it.id, it);
      for (const it of incoming) map.set(it.id, it);
      return Array.from(map.values());
    };

    const parseJsonSafe = <R,>(val: unknown, fallback: R): R => {
      if (typeof val === 'string') {
        try {
          return JSON.parse(val) as R;
        } catch {
          return fallback;
        }
      }
      return (val as R) ?? fallback;
    };

    // 1. Settings (accept Desktop `settings` or Server `app_settings` app_config row)
    let restoredSettingsObj: AppSettings | null = null;
    if (body.settings && typeof body.settings === 'object' && !Array.isArray(body.settings)) {
      restoredSettingsObj = body.settings as AppSettings;
    } else if (Array.isArray(body.app_settings)) {
      const cfgRow = (body.app_settings as Array<{ key?: string; value_json?: string }>).find(
        (r) => r?.key === 'app_config' && typeof r.value_json === 'string'
      );
      if (cfgRow?.value_json) {
        restoredSettingsObj = parseJsonSafe<AppSettings | null>(cfgRow.value_json, null);
      }
    }
    let settingsCount = 0;
    if (restoredSettingsObj) {
      const base = restoreMode === 'replace' ? DEFAULT_DESKTOP_SETTINGS : getInitialSettings();
      const mergedSettings: AppSettings = {
        ...base,
        ...restoredSettingsObj,
        general: { ...base.general, ...(restoredSettingsObj.general || {}) },
        appearance: { ...base.appearance, ...(restoredSettingsObj.appearance || {}) },
        display: {
          ...base.display,
          ...(restoredSettingsObj.display || {}),
          outputPosition: {
            ...(base.display.outputPosition || {
              useCustomPosition: false,
              left: 1920,
              top: 0,
              width: 1920,
              height: 1080,
            }),
            ...(restoredSettingsObj.display?.outputPosition || {}),
          },
        },
        typography: { ...base.typography, ...(restoredSettingsObj.typography || {}) },
        bibleTypography: {
          ...DEFAULT_BIBLE_TYPOGRAPHY,
          ...(base.bibleTypography || {}),
          ...(restoredSettingsObj.bibleTypography || {}),
        },
        logo: { ...DEFAULT_LOGO_CONFIG, ...(base.logo || {}), ...(restoredSettingsObj.logo || {}) },
        bible: { ...base.bible, ...(restoredSettingsObj.bible || {}) },
        voice: { ...base.voice, ...(restoredSettingsObj.voice || {}) },
        media: { ...base.media, ...(restoredSettingsObj.media || {}) },
        storage: { ...base.storage, ...(restoredSettingsObj.storage || {}) },
        network: { ...base.network, ...(restoredSettingsObj.network || {}) },
        shortcuts: { ...base.shortcuts, ...(restoredSettingsObj.shortcuts || {}) },
        updates: { ...base.updates, ...(restoredSettingsObj.updates || {}) },
      };
      saveJson('settings', mergedSettings);
      settingsCount = 1;
    }

    // 2. Songs
    let songsCount = 0;
    if (Array.isArray(body.songs)) {
      const normalizedSongs: Song[] = [];
      for (const raw of body.songs as Array<Record<string, unknown>>) {
        if (!raw || typeof raw.id !== 'string' || typeof raw.title !== 'string') continue;
        const slides = Array.isArray(raw.slides)
          ? (raw.slides as SlideContent[])
          : parseJsonSafe<SlideContent[]>(raw.slides_json, []);
        const cues =
          raw.cues && typeof raw.cues === 'object'
            ? (raw.cues as Song['cues'])
            : parseJsonSafe<Song['cues']>(raw.cues_json, null);
        normalizedSongs.push({
          id: raw.id,
          title: raw.title,
          artist: String(raw.artist || ''),
          author: String(raw.author || ''),
          year: typeof raw.year === 'number' ? raw.year : null,
          language: String(raw.language || 'Indonesia'),
          category: String(raw.category || 'Pujian & Penyembahan'),
          theme: String(raw.theme || ''),
          notes: String(raw.notes || ''),
          rawLyrics: String(raw.rawLyrics ?? raw.raw_lyrics ?? ''),
          slides,
          cues,
          createdAt: String(raw.createdAt || raw.created_at || now),
          updatedAt: String(raw.updatedAt || raw.updated_at || now),
        });
      }
      saveJson('songs', mergeById(getInitialSongs(), normalizedSongs));
      saveJson('songs_seeded_v1', true);
      saveJson('depmus_songs_seeded_v1', true);
      songsCount = normalizedSongs.length;
    }

    // 3. Media
    const rawMedia = Array.isArray(body.media)
      ? (body.media as Array<Record<string, unknown>>)
      : Array.isArray(body.media_items)
      ? (body.media_items as Array<Record<string, unknown>>)
      : [];
    let mediaCount = 0;
    if (rawMedia.length > 0 || restoreMode === 'replace') {
      const normalizedMedia: MediaItem[] = [];
      for (const m of rawMedia) {
        if (!m || typeof m.id !== 'string' || typeof m.url !== 'string') continue;
        normalizedMedia.push({
          id: m.id,
          title: String(m.title || 'Media'),
          category: (m.category as MediaItem['category']) || 'Imported Media',
          mediaType: ((m.mediaType ?? m.media_type) as MediaItem['mediaType']) || 'image',
          filePath: String(m.filePath ?? m.file_path ?? m.url),
          url: m.url,
          mimeType: String(m.mimeType ?? m.mime_type ?? 'application/octet-stream'),
          fileSize: Number(m.fileSize ?? m.file_size ?? 0),
          durationSec: Number(m.durationSec ?? m.duration_sec ?? 0),
          thumbnailUrl: String(m.thumbnailUrl ?? m.thumbnail_url ?? ''),
          isFavorite: Boolean(m.isFavorite ?? m.is_favorite),
          folder: String(m.folder || 'Utama'),
          metadata:
            m.metadata && typeof m.metadata === 'object'
              ? (m.metadata as Record<string, string | number>)
              : parseJsonSafe<Record<string, string | number>>(m.metadata_json, {}),
          createdAt: String(m.createdAt || m.created_at || now),
        });
      }
      saveJson('media', mergeById(getInitialMedia(), normalizedMedia));
      saveJson('christmas_media_seeded_v1', true);
      mediaCount = normalizedMedia.length;
    }

    // 4. Worship Services
    const rawServices = Array.isArray(body.services)
      ? (body.services as Array<Record<string, unknown>>)
      : Array.isArray(body.worship_services)
      ? (body.worship_services as Array<Record<string, unknown>>)
      : [];
    let servicesCount = 0;
    if (rawServices.length > 0 || restoreMode === 'replace') {
      const normalizedServices: WorshipService[] = [];
      for (const srv of rawServices) {
        if (!srv || typeof srv.id !== 'string' || typeof srv.title !== 'string') continue;
        normalizedServices.push({
          id: srv.id,
          title: srv.title,
          serviceDate: String(srv.serviceDate || srv.service_date || now.slice(0, 10)),
          theme: String(srv.theme || ''),
          isTemplate: Boolean(srv.isTemplate ?? srv.is_template),
          notes: String(srv.notes || ''),
          items: Array.isArray(srv.items)
            ? (srv.items as ServiceOrderItem[])
            : parseJsonSafe<ServiceOrderItem[]>(srv.items_json, []),
          createdAt: String(srv.createdAt || srv.created_at || now),
          updatedAt: String(srv.updatedAt || srv.updated_at || now),
        });
      }
      saveJson('services', mergeById(loadJson<WorshipService[]>('services', []), normalizedServices));
      servicesCount = normalizedServices.length;
    }

    // 5. Bible Bookmarks & History
    const rawBookmarks = Array.isArray(body.bookmarks)
      ? (body.bookmarks as Array<Record<string, unknown>>)
      : Array.isArray(body.bible_bookmarks)
      ? (body.bible_bookmarks as Array<Record<string, unknown>>)
      : [];
    let bookmarksCount = 0;
    if (rawBookmarks.length > 0 || restoreMode === 'replace') {
      const normalizedBm: BibleBookmark[] = [];
      for (const bm of rawBookmarks) {
        if (!bm || typeof bm.id !== 'string') continue;
        const bookName = String(bm.bookName || bm.book_name || '');
        if (!bookName) continue;
        normalizedBm.push({
          id: bm.id,
          versionId: String(bm.versionId || bm.version_id || 'tb-id'),
          bookName,
          chapter: Number(bm.chapter || 1),
          verse: Number(bm.verse || 1),
          highlightColor: String(bm.highlightColor || bm.highlight_color || '#7c3aed'),
          note: String(bm.note || ''),
          createdAt: String(bm.createdAt || bm.created_at || now),
        });
      }
      saveJson('bible_bookmarks', mergeById(loadJson<BibleBookmark[]>('bible_bookmarks', []), normalizedBm));
      bookmarksCount = normalizedBm.length;
    }

    const rawHistory = Array.isArray(body.history)
      ? (body.history as Array<Record<string, unknown>>)
      : Array.isArray(body.bible_history)
      ? (body.bible_history as Array<Record<string, unknown>>)
      : [];
    let historyCount = 0;
    if (rawHistory.length > 0 || restoreMode === 'replace') {
      const normalizedHist: BibleHistoryItem[] = [];
      for (const h of rawHistory) {
        if (!h || typeof h.id !== 'string') continue;
        normalizedHist.push({
          id: h.id,
          versionId: String(h.versionId || h.version_id || 'tb-id'),
          bookName: String(h.bookName || h.book_name || 'Kejadian'),
          chapter: Number(h.chapter || 1),
          verse: Number(h.verse || 1),
          viewedAt: String(h.viewedAt || h.viewed_at || now),
          queryText: (h.queryText ?? h.query_text ?? undefined) as string | undefined,
          historyType: ((h.historyType ?? h.history_type ?? 'read') as 'search' | 'reference' | 'read'),
          resultCount: typeof (h.resultCount ?? h.result_count) === 'number' ? Number(h.resultCount ?? h.result_count) : undefined,
        });
      }
      saveJson('bible_history', mergeById(loadJson<BibleHistoryItem[]>('bible_history', []), normalizedHist));
      historyCount = normalizedHist.length;
    }

    // 6. Presentation State (Active Playlist + Live/Stage)
    const pres =
      (body.presentation && typeof body.presentation === 'object' ? body.presentation : null) ||
      (body.presentation_state && typeof body.presentation_state === 'object' ? body.presentation_state : null);
    if (pres) {
      const p = pres as { liveState?: LiveState; stageState?: StageState; playlist?: PlaylistItem[] };
      if (p.liveState && typeof p.liveState === 'object') saveJson('live_state', p.liveState);
      if (p.stageState && typeof p.stageState === 'object') saveJson('stage_state', p.stageState);
      if (Array.isArray(p.playlist)) saveJson('playlist', p.playlist);
    }

    return {
      ok: true,
      mode: restoreMode,
      restoredBookmarks: bookmarksCount,
      counts: {
        songs: songsCount,
        media: mediaCount,
        services: servicesCount,
        bookmarks: bookmarksCount,
        history: historyCount,
        settings: settingsCount,
      },
      restoredAt: now,
    } as T;
  }

  // YouTube search & direct URL/ID resolve in standalone desktop mode
  if (pathname === '/api/youtube/search') {
    const q = (sp.get('q') || '').trim();
    if (!q) return { items: [] as YouTubeVideoItem[] } as T;
    const directId = extractYouTubeVideoId(q);
    if (directId) {
      const oe = await fetchYouTubeOEmbedClient(directId);
      const item: YouTubeVideoItem = oe ?? {
        videoId: directId,
        title: `YouTube (${directId})`,
        channel: 'YouTube',
        durationText: 'YouTube',
        thumbnailUrl: getYouTubeThumbnailUrl(directId),
        url: buildYouTubeWatchUrl(directId),
      };
      return { items: [item] } as T;
    }

    const items = await searchYouTubeMirrors(q);
    if (items.length > 0) {
      return { items } as T;
    }

    return { items: [] as YouTubeVideoItem[], offlineOrBlocked: true } as T;
  }

  if (pathname === '/api/youtube/stream') {
    const vid = (sp.get('v') || '').trim();
    const streamUrl = vid ? await resolveYouTubeDirectStream(vid) : null;
    return { streamUrl } as T;
  }

  // Storage management (PC Public Documents + browser fallback)
  const resolveDefaultPathsDesktop = async (): Promise<StoragePathsInfo> => {
    const native = await getTauriDefaultStoragePaths();
    if (native) return native;
    const fallbackRoot = 'C:\\Users\\Public\\Documents\\GENDEV WORSHIPME';
    return {
      rootDir: fallbackRoot,
      mediaLibraryLocation: `${fallbackRoot}\\Media`,
      importFolder: `${fallbackRoot}\\Imports`,
      cacheLocation: `${fallbackRoot}\\Cache`,
      aiOutputLocation: `${fallbackRoot}\\AI-Outputs`,
      backupLocation: `${fallbackRoot}\\Backups`,
      isWindowsPublicDocs: true,
    };
  };

  const buildDesktopStorageStatus = async (overrideStorage?: AppSettings['storage']) => {
    const defaults = await resolveDefaultPathsDesktop();
    let activeSettings = getInitialSettings();
    let active = overrideStorage || activeSettings.storage;

    if (
      !overrideStorage &&
      isTauriDesktop() &&
      (!active.mediaLibraryLocation || active.mediaLibraryLocation === 'data/media')
    ) {
      active = {
        mediaLibraryLocation: defaults.mediaLibraryLocation,
        importFolder: defaults.importFolder,
        cacheLocation: defaults.cacheLocation,
        aiOutputLocation: defaults.aiOutputLocation,
        backupLocation: defaults.backupLocation,
      };
      activeSettings = { ...activeSettings, storage: active };
      saveJson('settings', activeSettings);
    }

    const payloadPaths: StoragePathsInfo = {
      rootDir: defaults.rootDir,
      mediaLibraryLocation: active.mediaLibraryLocation || defaults.mediaLibraryLocation,
      importFolder: active.importFolder || defaults.importFolder,
      cacheLocation: active.cacheLocation || defaults.cacheLocation,
      aiOutputLocation: active.aiOutputLocation || defaults.aiOutputLocation,
      backupLocation: active.backupLocation || defaults.backupLocation,
      isWindowsPublicDocs: defaults.isWindowsPublicDocs,
    };

    const inspected = await inspectTauriStorageDirs(payloadPaths);
    const folders: StorageFolderStat[] = inspected || [
      { key: 'mediaLibraryLocation', label: 'Media Library (Video, Gambar & Audio)', path: payloadPaths.mediaLibraryLocation, exists: isTauriDesktop(), fileCount: getInitialMedia().length, totalBytes: 0 },
      { key: 'importFolder', label: 'Folder Impor Lagu & Alkitab', path: payloadPaths.importFolder, exists: isTauriDesktop(), fileCount: 0, totalBytes: 0 },
      { key: 'aiOutputLocation', label: 'Hasil AI Studio & Latar', path: payloadPaths.aiOutputLocation, exists: isTauriDesktop(), fileCount: 0, totalBytes: 0 },
      { key: 'backupLocation', label: 'Backup & Jadwal Ibadah', path: payloadPaths.backupLocation, exists: isTauriDesktop(), fileCount: 0, totalBytes: 0 },
      { key: 'cacheLocation', label: 'Cache Sementara & Thumbnail', path: payloadPaths.cacheLocation, exists: isTauriDesktop(), fileCount: 0, totalBytes: 0 },
    ];

    return {
      defaults,
      active,
      folders,
      totalFiles: folders.reduce((s, f) => s + f.fileCount, 0),
      totalBytes: folders.reduce((s, f) => s + f.totalBytes, 0),
      platform: isTauriDesktop() ? ('windows-public-docs' as const) : ('local-server' as const),
    };
  };

  if (pathname === '/api/storage/status') {
    return (await buildDesktopStorageStatus()) as T;
  }

  if (pathname === '/api/storage/ensure' && method === 'POST') {
    const defaults = await resolveDefaultPathsDesktop();
    const s = (body.storage as AppSettings['storage'] | undefined) || getInitialSettings().storage;
    await ensureTauriStorageDirs({
      rootDir: defaults.rootDir,
      mediaLibraryLocation: s.mediaLibraryLocation || defaults.mediaLibraryLocation,
      importFolder: s.importFolder || defaults.importFolder,
      cacheLocation: s.cacheLocation || defaults.cacheLocation,
      aiOutputLocation: s.aiOutputLocation || defaults.aiOutputLocation,
      backupLocation: s.backupLocation || defaults.backupLocation,
      isWindowsPublicDocs: defaults.isWindowsPublicDocs,
    });
    return (await buildDesktopStorageStatus(s)) as T;
  }

  if (pathname === '/api/storage/apply-public-docs' && method === 'POST') {
    const defaults = await resolveDefaultPathsDesktop();
    const nextStorage: AppSettings['storage'] = {
      mediaLibraryLocation: defaults.mediaLibraryLocation,
      importFolder: defaults.importFolder,
      cacheLocation: defaults.cacheLocation,
      aiOutputLocation: defaults.aiOutputLocation,
      backupLocation: defaults.backupLocation,
    };
    await ensureTauriStorageDirs(defaults);
    const currentSettings = getInitialSettings();
    const nextSettings: AppSettings = { ...currentSettings, storage: nextStorage };
    saveJson('settings', nextSettings);
    const status = await buildDesktopStorageStatus(nextStorage);
    return { settings: nextSettings, status } as T;
  }

  if (pathname === '/api/storage/open' && method === 'POST') {
    const folderPath = String(body.folderPath || '').trim();
    const opened = folderPath ? await openTauriStorageFolder(folderPath) : false;
    return { ok: opened, resolvedPath: folderPath, openedExternally: opened } as T;
  }

  if (pathname === '/api/storage/pick-folder' && method === 'POST') {
    const picked = await pickTauriStorageFolder(
      typeof body.initialPath === 'string' ? body.initialPath : undefined,
      typeof body.title === 'string' ? body.title : undefined
    );
    return { supported: isTauriDesktop(), path: picked } as T;
  }

  if (pathname === '/api/storage/sync-media' && method === 'POST') {
    const targetFolder =
      String(body.folderPath || '').trim() ||
      getInitialSettings().storage.mediaLibraryLocation ||
      (await resolveDefaultPathsDesktop()).mediaLibraryLocation;
    const scanned = await scanTauriStorageMediaFiles(targetFolder);
    const existingList = getInitialMedia();
    const existingKeys = new Set(
      existingList.map((m) => `${m.filePath}|${m.title}`.toLowerCase())
    );
    let importedCount = 0;
    let skippedCount = 0;

    for (const entry of scanned) {
      const title = entry.fileName.replace(/\.[^.]+$/, '');
      const key = `${entry.path}|${title}`.toLowerCase();
      if (existingKeys.has(key)) {
        skippedCount += 1;
        continue;
      }
      const readRes = await readTauriStorageFileBase64(entry.path);
      if (!readRes) {
        skippedCount += 1;
        continue;
      }
      const mediaId = uid('media');
      let storedUrl = `data:${readRes.mimeType};base64,${readRes.dataBase64}`;
      try {
        const blob = base64ToBlob(readRes.dataBase64, readRes.mimeType);
        await savePersistentMediaBlob(mediaId, blob);
        storedUrl = `${IDB_MEDIA_PREFIX}${mediaId}`;
      } catch {
        // Fallback inline data URL if IndexedDB quota exceeded
      }
      const cat: MediaItem['category'] =
        entry.mediaType === 'video'
          ? 'Videos'
          : entry.mediaType === 'audio'
          ? 'Audio'
          : 'Imported Media';
      existingList.unshift({
        id: mediaId,
        title,
        category: cat,
        mediaType: entry.mediaType,
        filePath: entry.path,
        url: storedUrl,
        mimeType: entry.mimeType,
        fileSize: entry.fileSize,
        durationSec: 0,
        thumbnailUrl: storedUrl,
        isFavorite: false,
        folder: 'Public Documents',
        metadata: { syncedFrom: entry.path },
        createdAt: new Date().toISOString(),
      });
      existingKeys.add(key);
      importedCount += 1;
    }

    if (importedCount > 0) {
      saveJson('media', existingList);
    }

    const status = await buildDesktopStorageStatus();
    return {
      importedCount,
      skippedCount,
      totalScanned: scanned.length,
      status,
    } as T;
  }

  if (pathname === '/api/storage/clear-cache' && method === 'POST') {
    const cacheDir =
      getInitialSettings().storage.cacheLocation ||
      (await resolveDefaultPathsDesktop()).cacheLocation;
    const cleared = (await clearTauriStorageCache(cacheDir)) || {
      deletedFiles: 0,
      freedBytes: 0,
    };
    const status = await buildDesktopStorageStatus();
    return { ...cleared, status } as T;
  }

  return {} as T;
}
