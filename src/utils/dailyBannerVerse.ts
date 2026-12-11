export interface DailyBannerVerseItem {
  text: string;
  reference: string;
}

export interface DailyBannerState {
  verse: DailyBannerVerseItem;
  index: number;
  assignedAt: number;
  expiresAt: number;
  remainingMs: number;
}

export const DAILY_BANNER_STORAGE_KEY = 'gendev_daily_banner_verse_v1';
export const DAILY_BANNER_DURATION_MS = 24 * 60 * 60 * 1000; // 24 jam penuh

export const DAILY_BANNER_VERSES: DailyBannerVerseItem[] = [
  {
    text: 'Sebab Engkau besar dan melakukan keajaiban-keajaiban; Engkau sendiri saja Allah',
    reference: 'MAZMUR 86:10',
  },
  {
    text: 'Besar dan ajaib segala pekerjaan-Mu, ya Tuhan, Allah, Yang Mahakuasa',
    reference: 'WAHYU 15:3',
  },
  {
    text: 'TUHAN adalah gembalaku, takkan kekurangan aku',
    reference: 'MAZMUR 23:1',
  },
  {
    text: 'Segala perkara dapat kutanggung di dalam Dia yang memberi kekuatan kepadaku',
    reference: 'FILIPI 4:13',
  },
  {
    text: 'Biarlah segala yang bernafas memuji TUHAN! Haleluya',
    reference: 'MAZMUR 150:6',
  },
  {
    text: 'Sebab TUHAN itu baik, kasih setia-Nya untuk selama-lamanya',
    reference: 'MAZMUR 100:5',
  },
  {
    text: 'Orang-orang yang menanti-nantikan TUHAN mendapat kekuatan baru',
    reference: 'YESAYA 40:31',
  },
  {
    text: 'Inilah hari yang dijadikan TUHAN, marilah kita bersorak-sorak dan bersukacita karenanya',
    reference: 'MAZMUR 118:24',
  },
  {
    text: 'Pujilah TUHAN, hai jiwaku! Pujilah nama-Nya yang kudus, hai segenap batinku',
    reference: 'MAZMUR 103:1',
  },
  {
    text: 'Besarlah TUHAN dan sangat terpuji, dan kebesaran-Nya tidak terduga',
    reference: 'MAZMUR 145:3',
  },
  {
    text: 'TUHAN adalah terangku dan keselamatanku, kepada siapakah aku harus takut',
    reference: 'MAZMUR 27:1',
  },
  {
    text: 'Bersyukurlah kepada TUHAN, sebab Ia baik! Bahwasanya untuk selama-lamanya kasih setia-Nya',
    reference: '1 TAWARIKH 16:34',
  },
  {
    text: 'Allah itu bagi kita tempat perlindungan dan kekuatan, sebagai penolong dalam kesesakan',
    reference: 'MAZMUR 46:2',
  },
  {
    text: 'Tak berkesudahan kasih setia TUHAN, tak habis-habisnya rahmat-Nya, selalu baru tiap pagi',
    reference: 'RATAPAN 3:22-23',
  },
  {
    text: 'Percayalah kepada TUHAN dengan segenap hatimu, dan janganlah bersandar kepada pengertianmu sendiri',
    reference: 'AMSAL 3:5',
  },
  {
    text: 'Kuatkan dan teguhkanlah hatimu, sebab TUHAN, Allahmu, menyertai engkau ke mana pun engkau pergi',
    reference: 'YOSUA 1:9',
  },
  {
    text: 'Pertolonganku ialah dari TUHAN, yang menjadikan langit dan bumi',
    reference: 'MAZMUR 121:2',
  },
  {
    text: 'Bagi Dialah, yang dapat melakukan jauh lebih banyak dari pada yang kita doakan atau pikirkan',
    reference: 'EFESUS 3:20',
  },
  {
    text: 'Sukacita karena TUHAN itulah perlindunganmu',
    reference: 'NEHEMIA 8:11',
  },
  {
    text: 'Kecaplah dan lihatlah, betapa baiknya TUHAN itu! Berbahagialah orang yang berlindung pada-Nya',
    reference: 'MAZMUR 34:9',
  },
  {
    text: 'Karena kasih setia-Mu lebih baik dari pada hidup; bibirku akan memegahkan Engkau',
    reference: 'MAZMUR 63:4',
  },
  {
    text: 'Yesus Kristus tetap sama, baik kemarin maupun hari ini dan sampai selama-lamanya',
    reference: 'IBRANI 13:8',
  },
  {
    text: 'Allah turut bekerja dalam segala sesuatu untuk mendatangkan kebaikan bagi mereka yang mengasihi Dia',
    reference: 'ROMA 8:28',
  },
  {
    text: 'Sebab Aku ini mengetahui rancangan-rancangan apa yang ada pada-Ku mengenai kamu, demikianlah firman TUHAN',
    reference: 'YEREMIA 29:11',
  },
  {
    text: 'Karena begitu besar kasih Allah akan dunia ini, sehingga Ia telah mengaruniakan Anak-Nya yang tunggal',
    reference: 'YOHANES 3:16',
  },
  {
    text: 'Langit menceritakan kemuliaan Allah, dan cakrawala memberitakan pekerjaan tangan-Nya',
    reference: 'MAZMUR 19:2',
  },
  {
    text: 'TUHAN Allahmu ada di antaramu sebagai pahlawan yang memberi kemenangan',
    reference: 'ZEFANYA 3:17',
  },
  {
    text: 'Cukuplah kasih karunia-Ku bagimu, sebab justru dalam kelemahanlah kuasa-Ku menjadi sempurna',
    reference: '2 KORINTUS 12:9',
  },
  {
    text: 'Apapun juga yang kamu perbuat, perbuatlah dengan segenap hatimu seperti untuk Tuhan',
    reference: 'KOLOSE 3:23',
  },
  {
    text: 'Masuklah melalui pintu gerbang-Nya dengan nyanyian syukur, ke dalam pelataran-Nya dengan pujian',
    reference: 'MAZMUR 100:4',
  },
];

interface StoredDailyBannerRecord {
  index: number;
  recentIndices?: number[];
  assignedAt: number;
  expiresAt: number;
}

function readStoredBanner(storage?: Storage): StoredDailyBannerRecord | null {
  try {
    const store = storage || (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return null;
    const raw = store.getItem(DAILY_BANNER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDailyBannerRecord>;
    if (
      typeof parsed.index === 'number' &&
      Number.isFinite(parsed.index)
    ) {
      const normalizedIndex =
        ((Math.floor(parsed.index) % DAILY_BANNER_VERSES.length) + DAILY_BANNER_VERSES.length) %
        DAILY_BANNER_VERSES.length;
      const recentIndices = Array.isArray(parsed.recentIndices)
        ? parsed.recentIndices
            .filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
            .map((n) => Math.floor(n))
            .filter((n) => n >= 0 && n < DAILY_BANNER_VERSES.length)
        : [normalizedIndex];
      return {
        index: normalizedIndex,
        recentIndices: recentIndices.length > 0 ? recentIndices : [normalizedIndex],
        assignedAt: typeof parsed.assignedAt === 'number' ? parsed.assignedAt : Date.now(),
        expiresAt:
          typeof parsed.expiresAt === 'number'
            ? parsed.expiresAt
            : Date.now() + DAILY_BANNER_DURATION_MS,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function writeStoredBanner(record: StoredDailyBannerRecord, storage?: Storage): void {
  try {
    const store = storage || (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return;
    store.setItem(DAILY_BANNER_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage write errors
  }
}

/**
 * Picks a fresh random Bible verse every time the app opens,
 * tracking recently shown verses in localStorage so the same verse
 * does not repeat consecutively or recycle until the pool is exhausted.
 */
export function getOrRotateDailyBannerVerse(
  now: number = Date.now(),
  storage?: Storage,
  randomFn: () => number = Math.random
): DailyBannerState {
  const total = DAILY_BANNER_VERSES.length;
  const existing = readStoredBanner(storage);
  const lastIndex = existing ? existing.index : -1;
  const seenSet = new Set<number>(existing?.recentIndices ?? (lastIndex >= 0 ? [lastIndex] : []));

  let candidates: number[] = [];
  for (let i = 0; i < total; i++) {
    if (!seenSet.has(i) && i !== lastIndex) {
      candidates.push(i);
    }
  }

  let resetCycle = false;
  if (candidates.length === 0) {
    resetCycle = true;
    for (let i = 0; i < total; i++) {
      if (i !== lastIndex) {
        candidates.push(i);
      }
    }
  }
  if (candidates.length === 0) {
    candidates = [0];
  }

  const randVal = Math.min(0.999999999, Math.max(0, Number(randomFn()) || 0));
  const nextIndex = candidates[Math.floor(randVal * candidates.length)];
  const nextRecent = resetCycle
    ? [nextIndex]
    : Array.from(new Set([...(existing?.recentIndices ?? []), nextIndex]));

  const nextRecord: StoredDailyBannerRecord = {
    index: nextIndex,
    recentIndices: nextRecent,
    assignedAt: now,
    expiresAt: now + DAILY_BANNER_DURATION_MS,
  };
  writeStoredBanner(nextRecord, storage);

  return {
    verse: DAILY_BANNER_VERSES[nextIndex],
    index: nextIndex,
    assignedAt: nextRecord.assignedAt,
    expiresAt: nextRecord.expiresAt,
    remainingMs: DAILY_BANNER_DURATION_MS,
  };
}

export function formatDailyBannerRemaining(remainingMs: number): string {
  const safeMs = Math.max(0, remainingMs);
  const totalMinutes = Math.ceil(safeMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) {
    return `${Math.max(1, minutes)}m`;
  }
  return `${hours}j ${String(minutes).padStart(2, '0')}m`;
}
