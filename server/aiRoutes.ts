import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import type { DatabaseSync } from 'node:sqlite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { convertImageBufferToWebp, convertVideoBufferToWebm } from './mediaTranscoder.js';
import { resolveBibleReferenceFromDbOrApi, searchEmbeddedTbByKeywords } from './alkitabApi.js';
import { searchLyricsAcrossAllSources } from './lyricsSearchService.js';
import {
  formatIndonesianBibleRefVerbose,
  formatParsedBibleRef,
  parseIndonesianBibleVoiceQuery,
} from '../src/utils/bibleEngine.js';
import { deduplicateSongLyrics, formatLyricsPerLineClean } from '../src/utils/dynamicLyrics.js';
import {
  analyzeSongCuesHeuristic,
  formatLyricsEnterPerBaris,
  runGeneralLyricsCleanup,
} from '../src/utils/lyricsTools.js';

// Free-tier Google AI models (zero paid key required)
const FREE_TEXT_MODEL = 'gemini-4-hydrogen';
const FREE_TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';

const MODEL_ID_REGEX = /^[a-zA-Z0-9._-]{3,80}$/;

const PAID_ONLY_GEMINI_MODELS = new Set([
  'gemini-4-carbon',
  'gemini-4-neon',
  'gemini-4-argon',
  'gemini-3-pro-image',
  'gemini-nano-banana-2.1',
  'gemini-3.1-flash-lite-image',
  'gemini-omni-1.2-flash',
  'genie-4',
  'lyria-3-clip-preview',
  'lyria-3-pro-preview',
]);

interface FreeGeminiModelCatalogItem {
  id: string;
  name: string;
  displayName: string;
  description: string;
  supportedActions: string[];
  inputTokenLimit: number | null;
  outputTokenLimit: number | null;
  supportsGenerateContent: boolean;
  isFreeTier: boolean;
}

const BUILT_IN_FREE_GEMINI_MODELS: FreeGeminiModelCatalogItem[] = [
  {
    id: 'gemini-4-hydrogen',
    name: 'models/gemini-4-hydrogen',
    displayName: 'Gemini 4 Flash (Hydrogen) — Rekomendasi Utama',
    description:
      'Model Google Gemini utama yang cerdas dan cepat untuk chat ibadah, pencarian lirik, ayat Alkitab, slide khotbah, dan warta jemaat.',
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
      'Model Google Gemini tercepat dengan thinking minimal untuk respons chatbot instan dan koneksi super ringan.',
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

function isDeprecatedGeminiModel(modelId: string): boolean {
  const norm = modelId.trim().toLowerCase().replace(/^models\//, '');
  return (
    norm === 'gemini-pro' ||
    norm === 'gemini-pro-vision' ||
    norm.startsWith('gemini-1.0') ||
    norm.startsWith('gemini-1.5') ||
    norm.startsWith('gemini-2.0')
  );
}

function isPaidOnlyGeminiModel(modelId: string): boolean {
  const norm = modelId.trim().toLowerCase().replace(/^models\//, '');
  if (PAID_ONLY_GEMINI_MODELS.has(norm)) return true;
  if (
    norm.includes('nano-banana') ||
    norm.includes('-image') ||
    norm.startsWith('imagen-') ||
    norm.startsWith('veo-') ||
    norm.startsWith('lyria-') ||
    norm.startsWith('genie-') ||
    norm.includes('omni') ||
    norm.includes('gemini-4-neon') ||
    norm.includes('gemini-4-carbon') ||
    norm.includes('gemini-4-argon') ||
    norm.includes('-ultra') ||
    norm.includes('-pro')
  ) {
    return true;
  }
  return false;
}

function isAllowedGeminiModel(modelId: string): boolean {
  const norm = modelId.trim().toLowerCase().replace(/^models\//, '');
  return (
    norm.startsWith('gemini-') &&
    MODEL_ID_REGEX.test(norm) &&
    !isDeprecatedGeminiModel(norm) &&
    !isPaidOnlyGeminiModel(norm)
  );
}

function getActiveGeminiModel(db: DatabaseSync): string {
  try {
    const row = db
      .prepare("SELECT model FROM ai_providers WHERE id = 'prov-gemini'")
      .get() as { model?: string } | undefined;
    const saved = String(row?.model || '').trim().replace(/^models\//, '');
    if (saved && isAllowedGeminiModel(saved)) {
      return saved;
    }
  } catch {
    // Fall back to default Gemini model
  }
  return FREE_TEXT_MODEL;
}

function buildLowThinkingConfig(modelId: string): { thinkingConfig?: { thinkingLevel: ThinkingLevel } } {
  const norm = modelId.trim().toLowerCase();
  // Minimal thinking is supported on gemini-3.5-flash-lite for ultra-fast TTFT; Gemini 4/3 Flash use LOW
  if (norm === 'gemini-3.5-flash-lite') {
    return { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } };
  }
  if (/^gemini-(?:3|4)/i.test(norm)) {
    return { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } };
  }
  return {};
}

let cachedKeyFileSignature = '';
let cachedKeyFileValue: string | null = null;
let cachedGeminiClientKey: string | null = null;
let cachedGeminiClient: GoogleGenAI | null = null;

function parsePersonalGeminiKeyFile(raw: string): string | null {
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//') || trimmed.startsWith(';')) {
      continue;
    }
    const stripped = trimmed
      .replace(/^(?:WORSHIPME_GEMINI_KEY|GEMINI_API_KEY|GOOGLE_API_KEY|API_KEY)\s*=\s*/i, '')
      .trim()
      .replace(/^["']|["']$/g, '')
      .trim();
    if (stripped.length >= 18 && stripped !== 'MY_GEMINI_API_KEY' && !/\s/.test(stripped)) {
      return stripped;
    }
  }
  return null;
}

function getPcDirectoryKeyFileCandidates(): string[] {
  const candidates: string[] = [];
  const cwd = process.cwd();
  const homeDir = os.homedir();
  const publicEnv = process.env.PUBLIC || (process.platform === 'win32' ? 'C:\\Users\\Public' : '');

  if (publicEnv) {
    const publicRoot = path.join(publicEnv, 'Documents', 'GENDEV WORSHIPME');
    candidates.push(
      path.join(publicRoot, 'gemini-personal.key'),
      path.join(publicRoot, 'gemini-api-key.txt')
    );
  }
  if (homeDir) {
    const userDocsRoot = path.join(homeDir, 'Documents', 'GENDEV WORSHIPME');
    candidates.push(
      path.join(userDocsRoot, 'gemini-personal.key'),
      path.join(userDocsRoot, 'gemini-api-key.txt')
    );
  }
  candidates.push(
    path.resolve(cwd, 'data', 'gemini-personal.key'),
    path.resolve(cwd, 'data', 'gemini-api-key.txt'),
    path.resolve(cwd, 'gemini-personal.key'),
    path.resolve(cwd, 'gemini-api-key.txt')
  );
  return candidates;
}

export function resolveGeminiApiKey(): string | null {
  const envKey = (
    process.env.WORSHIPME_GEMINI_KEY ||
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.API_KEY ||
    ''
  ).trim();
  if (envKey && envKey !== 'MY_GEMINI_API_KEY') {
    return envKey;
  }

  // 1. Check PC directory key files (e.g. C:\Users\Public\Documents\GENDEV WORSHIPME\gemini-personal.key)
  for (const keyPath of getPcDirectoryKeyFileCandidates()) {
    try {
      if (!fs.existsSync(keyPath)) continue;
      const mtimeMs = fs.statSync(keyPath).mtimeMs;
      const sig = `${keyPath}:${mtimeMs}`;
      if (cachedKeyFileValue && cachedKeyFileSignature === sig) {
        return cachedKeyFileValue;
      }
      const parsedKey = parsePersonalGeminiKeyFile(fs.readFileSync(keyPath, 'utf-8'));
      if (parsedKey) {
        cachedKeyFileValue = parsedKey;
        cachedKeyFileSignature = sig;
        return parsedKey;
      }
    } catch {
      // Ignore unreadable key file candidates
    }
  }

  // 2. Fallback to local .env.local / .env files
  const candidateEnvFiles = ['.env.local', '.env'];
  for (const filename of candidateEnvFiles) {
    try {
      const envPath = path.resolve(process.cwd(), filename);
      if (fs.existsSync(envPath)) {
        const mtimeMs = fs.statSync(envPath).mtimeMs;
        const sig = `${envPath}:${mtimeMs}`;
        if (cachedKeyFileValue && cachedKeyFileSignature === sig) {
          return cachedKeyFileValue;
        }
        const parsed = dotenv.parse(fs.readFileSync(envPath, 'utf-8'));
        const fileKey = (
          parsed.WORSHIPME_GEMINI_KEY ||
          parsed.GEMINI_API_KEY ||
          parsed.GOOGLE_API_KEY ||
          parsed.API_KEY ||
          ''
        ).trim();
        if (fileKey && fileKey !== 'MY_GEMINI_API_KEY') {
          cachedKeyFileValue = fileKey;
          cachedKeyFileSignature = sig;
          return fileKey;
        }
      }
    } catch {
      // Ignore local env file read failures
    }
  }
  cachedKeyFileValue = null;
  cachedKeyFileSignature = '';
  return null;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = resolveGeminiApiKey();
  if (!apiKey) {
    cachedGeminiClient = null;
    cachedGeminiClientKey = null;
    return null;
  }
  // Reuse singleton client to keep HTTP/2 + TLS keep-alive pool warm across chats
  if (cachedGeminiClient && cachedGeminiClientKey === apiKey) {
    return cachedGeminiClient;
  }
  cachedGeminiClientKey = apiKey;
  cachedGeminiClient = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  return cachedGeminiClient;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(label)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function safeJsonParse<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

function formatAiError(err: unknown): { status: number; message: string; requiresPaidKey?: boolean } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return {
      status: 403,
      message:
        'API key Gemini tidak valid atau belum aktif. Periksa pengaturan GEMINI_API_KEY di AI Studio Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      requiresPaidKey: true,
      message:
        'Batas kuota API Gemini sementara tercapai. Tunggu beberapa saat atau gunakan fitur AI Gratis (gemini-4-hydrogen).',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 404,
      message: 'Model AI yang diminta tidak tersedia pada kunci API saat ini. Gunakan fitur Google AI Gratis (gemini-4-hydrogen).',
    };
  }
  return { status: 500, message: raw };
}

function sanitizeHexColor(hex: string | undefined, fallback: string): string {
  if (hex && /^#[0-9a-fA-F]{6}$/.test(hex.trim())) {
    return hex.trim();
  }
  return fallback;
}

/**
 * Generates a crisp 1920x1080 SVG worship sanctuary backdrop from AI-designed palette, lighting, and motif.
 * Always keeps the center/lower reading zone calm and dark enough for high-contrast white lyrics.
 */
function buildSanctuarySvg(spec: {
  bgTop: string;
  bgMid: string;
  bgBottom: string;
  glowPrimary: string;
  glowSecondary: string;
  motif: 'light_rays' | 'aurora_waves' | 'starlight_sanctuary' | 'golden_horizon' | 'cross_glow';
}): string {
  const bgTop = sanitizeHexColor(spec.bgTop, '#081024');
  const bgMid = sanitizeHexColor(spec.bgMid, '#121b3a');
  const bgBottom = sanitizeHexColor(spec.bgBottom, '#060812');
  const glowPrimary = sanitizeHexColor(spec.glowPrimary, '#f59e0b');
  const glowSecondary = sanitizeHexColor(spec.glowSecondary, '#38bdf8');

  let motifSvg = '';
  if (spec.motif === 'light_rays') {
    motifSvg = `
      <g opacity="0.28" filter="url(#blurLg)">
        <polygon points="960,-80 420,1080 680,1080" fill="url(#rayGrad)" />
        <polygon points="960,-80 840,1080 1120,1080" fill="url(#rayGrad)" />
        <polygon points="960,-80 1240,1080 1560,1080" fill="url(#rayGrad)" />
      </g>`;
  } else if (spec.motif === 'aurora_waves') {
    motifSvg = `
      <g opacity="0.32" filter="url(#blurLg)">
        <path d="M-100,420 C380,180 780,620 1320,340 C1620,190 1840,320 2020,260 L2020,680 C1620,540 1220,760 720,620 C320,510 100,660 -100,580 Z" fill="url(#waveGrad1)" />
        <path d="M-100,680 C440,520 960,820 1480,580 C1720,470 1900,560 2020,520 L2020,960 L-100,960 Z" fill="url(#waveGrad2)" />
      </g>`;
  } else if (spec.motif === 'cross_glow') {
    motifSvg = `
      <g opacity="0.22" filter="url(#blurMd)">
        <rect x="938" y="130" width="44" height="680" rx="22" fill="${glowPrimary}" />
        <rect x="740" y="310" width="440" height="40" rx="20" fill="${glowPrimary}" />
      </g>
      <circle cx="960" cy="330" r="320" fill="url(#orb1)" opacity="0.32" />`;
  } else if (spec.motif === 'golden_horizon') {
    motifSvg = `
      <ellipse cx="960" cy="960" rx="1100" ry="380" fill="url(#orb1)" opacity="0.38" filter="url(#blurLg)" />
      <path d="M0,780 Q480,680 960,760 T1920,730 L1920,1080 L0,1080 Z" fill="${bgBottom}" opacity="0.65" />`;
  } else {
    // starlight_sanctuary
    const stars = [
      [180, 140, 2.5], [420, 210, 1.8], [680, 110, 2.2], [1180, 160, 2.6],
      [1480, 220, 2.0], [1740, 130, 2.4], [290, 340, 1.6], [1610, 380, 1.8],
      [880, 180, 2.1], [1050, 260, 1.5], [1340, 95, 2.3], [540, 95, 1.7],
    ];
    motifSvg = `
      <g fill="#ffffff" opacity="0.55">
        ${stars.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" />`).join('\n        ')}
      </g>
      <circle cx="1520" cy="240" r="360" fill="url(#orb2)" opacity="0.3" />`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="1920" height="1080">
  <defs>
    <linearGradient id="sky" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${bgTop}" />
      <stop offset="52%" stop-color="${bgMid}" />
      <stop offset="100%" stop-color="${bgBottom}" />
    </linearGradient>
    <radialGradient id="orb1" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${glowPrimary}" stop-opacity="0.85" />
      <stop offset="100%" stop-color="${glowPrimary}" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="orb2" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${glowSecondary}" stop-opacity="0.7" />
      <stop offset="100%" stop-color="${glowSecondary}" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="rayGrad" x1="50%" y1="0%" x2="50%" y2="100%">
      <stop offset="0%" stop-color="${glowPrimary}" stop-opacity="0.9" />
      <stop offset="100%" stop-color="${glowSecondary}" stop-opacity="0" />
    </linearGradient>
    <linearGradient id="waveGrad1" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${glowSecondary}" stop-opacity="0.65" />
      <stop offset="50%" stop-color="${glowPrimary}" stop-opacity="0.55" />
      <stop offset="100%" stop-color="${glowSecondary}" stop-opacity="0.45" />
    </linearGradient>
    <linearGradient id="waveGrad2" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${glowPrimary}" stop-opacity="0.4" />
      <stop offset="100%" stop-color="${glowSecondary}" stop-opacity="0.2" />
    </linearGradient>
    <radialGradient id="safeCenterScrim" cx="50%" cy="50%" r="58%">
      <stop offset="0%" stop-color="#050711" stop-opacity="0.45" />
      <stop offset="100%" stop-color="#050711" stop-opacity="0.18" />
    </radialGradient>
    <filter id="blurLg" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="42" />
    </filter>
    <filter id="blurMd" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="18" />
    </filter>
  </defs>
  <rect width="1920" height="1080" fill="url(#sky)" />
  <circle cx="380" cy="220" r="520" fill="url(#orb2)" opacity="0.34" />
  <circle cx="1480" cy="780" r="580" fill="url(#orb1)" opacity="0.26" />
  ${motifSvg}
  <rect width="1920" height="1080" fill="url(#safeCenterScrim)" />
</svg>`;
}

export function createAiRouter(db: DatabaseSync): express.Router {
  const router = express.Router();
  const generatedDir = path.resolve(process.cwd(), 'public/generated');
  fs.mkdirSync(generatedDir, { recursive: true });

  // Enforce Gemini-only providers on startup (auto-prune any legacy Ollama / SD / OpenAI-compatible rows)
  try {
    db.prepare(`DELETE FROM ai_providers WHERE provider_type != 'gemini'`).run();
    const geminiRow = db
      .prepare(`SELECT id FROM ai_providers WHERE provider_type = 'gemini' LIMIT 1`)
      .get() as { id?: string } | undefined;
    if (!geminiRow) {
      db.prepare(
        `INSERT INTO ai_providers (id, name, provider_type, endpoint, model, parameters_json, is_default, requires_internet, created_at)
         VALUES ('prov-gemini', 'Google Gemini AI', 'gemini', '/api/ai', ?, '{}', 1, 1, ?)`
      ).run(FREE_TEXT_MODEL, new Date().toISOString());
    }
  } catch {
    // Non-fatal if table not initialized yet
  }

  // ==================== GOOGLE GEMINI MODELS DISCOVERY & SELECTION (GEMINI-ONLY) ====================
  router.get('/models', async (_req, res) => {
    const activeModel = getActiveGeminiModel(db);
    const ai = getGeminiClient();
    const sortFreeModels = (list: FreeGeminiModelCatalogItem[]) => {
      list.sort((a, b) => {
        if (a.id === activeModel) return -1;
        if (b.id === activeModel) return 1;
        if (a.supportsGenerateContent !== b.supportsGenerateContent) {
          return a.supportsGenerateContent ? -1 : 1;
        }
        const rank = (id: string) => {
          if (id === 'gemini-4-hydrogen') return 0;
          if (id === 'gemini-3.5-flash-lite') return 1;
          if (id.startsWith('gemini-4')) return 2;
          if (id.startsWith('gemini-3')) return 3;
          if (id.startsWith('gemini-2.5')) return 4;
          return 5;
        };
        const ra = rank(a.id);
        const rb = rank(b.id);
        if (ra !== rb) return ra - rb;
        return a.id.localeCompare(b.id);
      });
      return list;
    };

    if (!ai) {
      const fallbackModels = sortFreeModels([...BUILT_IN_FREE_GEMINI_MODELS]);
      res.json({
        configured: false,
        freeOnly: true,
        activeModel,
        total: fallbackModels.length,
        models: fallbackModels,
        source: 'catalog',
        message: 'Menampilkan daftar model Google Gemini yang didukung. Semua model non-Gemini termasuk Ollama telah dihapus.',
      });
      return;
    }

    try {
      const pager = await ai.models.list({ config: { pageSize: 100 } });
      const byId = new Map<string, FreeGeminiModelCatalogItem>();

      for await (const m of pager) {
        const rawName = String(m.name || '');
        const id = rawName.replace(/^models\//, '').trim();
        // Strictly Google Gemini models only (exclude Gemma, PaLM, deprecated, paid-only)
        if (!id || !isAllowedGeminiModel(id)) continue;

        const supportedActions = Array.isArray(m.supportedActions)
          ? m.supportedActions.map((a) => String(a))
          : [];
        const isSpecializedNonChat =
          id.includes('transcribe') || id.includes('-tts') || id.includes('embedding') || id.includes('aqa');
        if (isSpecializedNonChat) continue;
        const supportsGenerateContent = supportedActions.some(
          (a) => a.toLowerCase() === 'generatecontent'
        );
        if (!supportsGenerateContent) continue;

        byId.set(id, {
          id,
          name: rawName || `models/${id}`,
          displayName: String(m.displayName || id),
          description: String(m.description || ''),
          supportedActions,
          inputTokenLimit: typeof m.inputTokenLimit === 'number' ? m.inputTokenLimit : null,
          outputTokenLimit: typeof m.outputTokenLimit === 'number' ? m.outputTokenLimit : null,
          supportsGenerateContent,
          isFreeTier: true,
        });
        if (byId.size >= 40) break;
      }

      // Ensure core Gemini models are always present
      for (const baseModel of BUILT_IN_FREE_GEMINI_MODELS) {
        if (!byId.has(baseModel.id)) {
          byId.set(baseModel.id, baseModel);
        }
      }

      const models = sortFreeModels(Array.from(byId.values()));

      res.json({
        configured: true,
        freeOnly: true,
        activeModel,
        total: models.length,
        models,
        source: 'live',
      });
    } catch (err) {
      const { message } = formatAiError(err);
      const fallbackModels = sortFreeModels([...BUILT_IN_FREE_GEMINI_MODELS]);
      res.json({
        configured: true,
        freeOnly: true,
        activeModel,
        total: fallbackModels.length,
        models: fallbackModels,
        source: 'catalog',
        message: `Daftar live belum dapat dimuat (${message}). Menampilkan katalog model Google Gemini bawaan.`,
      });
    }
  });

  router.post('/active-model', (req, res) => {
    const rawModel = String(req.body?.model ?? '').trim().replace(/^models\//, '');
    if (!rawModel || !MODEL_ID_REGEX.test(rawModel)) {
      res.status(400).json({ error: 'Nama model Gemini tidak valid.' });
      return;
    }
    if (!rawModel.toLowerCase().startsWith('gemini-')) {
      res.status(400).json({
        error: `Model "${rawModel}" ditolak. Chatbot AI hanya mendukung model Google Gemini resmi (mis. gemini-4-hydrogen atau gemini-3.5-flash-lite).`,
      });
      return;
    }
    if (isDeprecatedGeminiModel(rawModel)) {
      res.status(400).json({
        error: `Model "${rawModel}" sudah tidak didukung (deprecated). Pilih model Gemini terbaru seperti gemini-4-hydrogen atau gemini-3.5-flash-lite.`,
      });
      return;
    }
    if (isPaidOnlyGeminiModel(rawModel)) {
      res.status(400).json({
        error: `Model "${rawModel}" memerlukan paket berbayar. Pilih model Gemini cepat seperti gemini-4-hydrogen atau gemini-3.5-flash-lite.`,
      });
      return;
    }

    const updated = db
      .prepare("UPDATE ai_providers SET model = ? WHERE id = 'prov-gemini'")
      .run(rawModel);
    if (updated.changes === 0) {
      db.prepare(
        `INSERT INTO ai_providers (id, name, provider_type, endpoint, model, parameters_json, is_default, requires_internet, created_at)
         VALUES ('prov-gemini', 'Google Gemini AI', 'gemini', '/api/ai', ?, '{}', 1, 1, ?)`
      ).run(rawModel, new Date().toISOString());
    }
    res.json({ ok: true, activeModel: rawModel });
  });

  // Live server-side Gemini connection test (strictly Google Gemini, zero Ollama/Pollinations fallback)
  router.post('/test-connection', async (req, res) => {
    const requestedModel = String(req.body?.model ?? '').trim().replace(/^models\//, '');
    const activeModel =
      requestedModel && isAllowedGeminiModel(requestedModel)
        ? requestedModel
        : getActiveGeminiModel(db);

    const startedAt = Date.now();
    const ai = getGeminiClient();
    if (!ai) {
      res.json({
        ok: false,
        configured: false,
        activeModel,
        latencyMs: Date.now() - startedAt,
        message: `Google Gemini belum terkonfigurasi di server (model target: ${activeModel}). Tambahkan secret WORSHIPME_GEMINI_KEY di Settings → Secrets.`,
      });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: activeModel,
        contents: 'Balas tepat satu kata: OK',
        config: {
          ...buildLowThinkingConfig(activeModel),
        },
      });
      const replyPreview = (response.text ?? '').trim().slice(0, 80) || 'OK';
      res.json({
        ok: true,
        configured: true,
        activeModel,
        latencyMs: Date.now() - startedAt,
        replyPreview,
        message: `Koneksi Google Gemini (${activeModel}) berhasil dalam ${Date.now() - startedAt} ms.`,
      });
    } catch (err) {
      const { status, message } = formatAiError(err);
      res.status(status).json({
        ok: false,
        configured: true,
        activeModel,
        latencyMs: Date.now() - startedAt,
        message,
      });
    }
  });

  // List & manage AI providers (strictly Google Gemini only)
  router.get('/providers', (_req, res) => {
    const rows = db
      .prepare("SELECT * FROM ai_providers WHERE provider_type = 'gemini' ORDER BY is_default DESC, created_at ASC")
      .all() as Array<Record<string, unknown>>;
    res.json(
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        providerType: r.provider_type,
        endpoint: r.endpoint,
        model: r.model,
        parameters: JSON.parse(String(r.parameters_json || '{}')),
        isDefault: Boolean(r.is_default),
        requiresInternet: Boolean(r.requires_internet),
        createdAt: r.created_at,
      }))
    );
  });

  router.post('/providers', (req, res) => {
    const { name, providerType, endpoint, model, parameters, isDefault } = req.body ?? {};
    if (!name || !providerType || !endpoint || !model) {
      res.status(400).json({ error: 'Nama, tipe provider, endpoint, dan model wajib diisi.' });
      return;
    }
    if (String(providerType).toLowerCase() !== 'gemini') {
      res.status(400).json({
        error: 'Hanya Google Gemini yang didukung. Semua model non-Gemini termasuk Ollama telah dihapus.',
      });
      return;
    }
    const cleanModel = String(model).trim().replace(/^models\//, '');
    if (!isAllowedGeminiModel(cleanModel)) {
      res.status(400).json({
        error: `Model "${cleanModel}" tidak valid. Gunakan model Google Gemini resmi seperti gemini-4-hydrogen atau gemini-3.5-flash-lite.`,
      });
      return;
    }
    const id = `prov-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    if (isDefault) {
      db.prepare('UPDATE ai_providers SET is_default = 0').run();
    }
    db.prepare(
      `INSERT INTO ai_providers (id, name, provider_type, endpoint, model, parameters_json, is_default, requires_internet, created_at)
       VALUES (?, ?, 'gemini', ?, ?, ?, ?, 1, ?)`
    ).run(
      id,
      String(name),
      String(endpoint),
      cleanModel,
      JSON.stringify(parameters ?? {}),
      isDefault ? 1 : 0,
      now
    );
    res.status(201).json({ id, ok: true });
  });

  router.post('/providers/:id/default', (req, res) => {
    const { id } = req.params;
    const existing = db
      .prepare("SELECT id FROM ai_providers WHERE id = ? AND provider_type = 'gemini'")
      .get(id) as { id: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Provider Gemini tidak ditemukan.' });
      return;
    }
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE ai_providers SET is_default = 0').run();
      db.prepare('UPDATE ai_providers SET is_default = 1 WHERE id = ?').run(id);
      db.exec('COMMIT');
      res.json({ ok: true });
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal mengatur provider default.' });
    }
  });

  router.delete('/providers/:id', (req, res) => {
    const { id } = req.params;
    if (id === 'prov-gemini') {
      res.status(400).json({ error: 'Provider bawaan Google Gemini tidak dapat dihapus.' });
      return;
    }
    db.prepare('DELETE FROM ai_providers WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  // ==================== FREE GOOGLE AI: SANCTUARY BACKDROP DESIGNER (100% Free Tier!) ====================
  router.post('/free-backdrop', async (req, res) => {
    const { prompt, title, mood = 'worship' } = req.body ?? {};
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Deskripsi suasana latar ibadah wajib diisi.' });
      return;
    }

    const ai = getGeminiClient();
    let spec: {
      title: string;
      bgTop: string;
      bgMid: string;
      bgBottom: string;
      glowPrimary: string;
      glowSecondary: string;
      motif: 'light_rays' | 'aurora_waves' | 'starlight_sanctuary' | 'golden_horizon' | 'cross_glow';
      recommendedTextColor: string;
      designNote: string;
    } = {
      title: title || prompt.trim().slice(0, 46),
      bgTop: '#081024',
      bgMid: '#132043',
      bgBottom: '#060913',
      glowPrimary: '#f59e0b',
      glowSecondary: '#38bdf8',
      motif: 'light_rays',
      recommendedTextColor: '#FFFFFF',
      designNote: 'Latar ibadah 16:9 dengan kontras tinggi untuk lirik putih.',
    };

    let offlineFallback = false;

    const applyOfflineBackdropPreset = () => {
      offlineFallback = true;
      const lower = `${prompt} ${mood}`.toLowerCase();
      if (lower.includes('salib') || lower.includes('paskah') || lower.includes('jumat agung') || lower.includes('communion')) {
        spec = { ...spec, bgTop: '#160a1e', bgMid: '#2a1236', bgBottom: '#090611', glowPrimary: '#fbbf24', glowSecondary: '#a855f7', motif: 'cross_glow' };
      } else if (lower.includes('laut') || lower.includes('tenang') || lower.includes('damai') || lower.includes('biru') || lower.includes('scripture')) {
        spec = { ...spec, bgTop: '#071526', bgMid: '#0f2942', bgBottom: '#050b14', glowPrimary: '#38bdf8', glowSecondary: '#2dd4bf', motif: 'aurora_waves' };
      } else if (lower.includes('fajar') || lower.includes('emas') || lower.includes('harapan') || lower.includes('sukacita') || lower.includes('praise')) {
        spec = { ...spec, bgTop: '#141024', bgMid: '#2c1f3a', bgBottom: '#0c0914', glowPrimary: '#f59e0b', glowSecondary: '#fb7185', motif: 'golden_horizon' };
      } else if (lower.includes('malam') || lower.includes('doa') || lower.includes('bintang') || lower.includes('sermon')) {
        spec = { ...spec, bgTop: '#040814', bgMid: '#0d1630', bgBottom: '#03050c', glowPrimary: '#818cf8', glowSecondary: '#38bdf8', motif: 'starlight_sanctuary' };
      }
    };

    if (!ai) {
      applyOfflineBackdropPreset();
    } else {
      try {
        const activeModel = getActiveGeminiModel(db);
        const response = await withTimeout(
          ai.models.generateContent({
            model: activeModel,
            contents: `Anda adalah Art Director visual multimedia gereja (EasyWorship).
Rancang parameter palet warna dan motif latar ibadah 16:9 untuk permintaan: "${prompt.trim()}" (suasana: ${String(mood)}).
Pastikan warna dasar (bgTop, bgMid, bgBottom) cukup gelap dan teduh agar teks lirik putih terbaca sangat jelas di proyektor LED gereja.
Pilih motif terbaik dari: "light_rays", "aurora_waves", "starlight_sanctuary", "golden_horizon", atau "cross_glow".`,
            config: {
              ...buildLowThinkingConfig(activeModel),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  bgTop: { type: Type.STRING, description: 'Hex color 6 digit gelap mis. #0a1428' },
                  bgMid: { type: Type.STRING, description: 'Hex color 6 digit gelap mis. #172554' },
                  bgBottom: { type: Type.STRING, description: 'Hex color 6 digit sangat gelap mis. #050814' },
                  glowPrimary: { type: Type.STRING, description: 'Hex warna cahaya aksen utama mis. #f59e0b' },
                  glowSecondary: { type: Type.STRING, description: 'Hex warna cahaya aksen kedua mis. #38bdf8' },
                  motif: {
                    type: Type.STRING,
                    description: 'Salah satu dari: light_rays, aurora_waves, starlight_sanctuary, golden_horizon, cross_glow',
                  },
                  recommendedTextColor: { type: Type.STRING },
                  designNote: { type: Type.STRING },
                },
              },
            },
          }),
          8000,
          'Gemini free-backdrop timeout'
        );
        const parsed = safeJsonParse<Partial<typeof spec>>(response.text, {});
        const validMotifs = ['light_rays', 'aurora_waves', 'starlight_sanctuary', 'golden_horizon', 'cross_glow'] as const;
        const chosenMotif = validMotifs.includes(parsed.motif as (typeof validMotifs)[number])
          ? (parsed.motif as (typeof validMotifs)[number])
          : 'light_rays';

        spec = {
          title: title || parsed.title || prompt.trim().slice(0, 46),
          bgTop: sanitizeHexColor(parsed.bgTop, spec.bgTop),
          bgMid: sanitizeHexColor(parsed.bgMid, spec.bgMid),
          bgBottom: sanitizeHexColor(parsed.bgBottom, spec.bgBottom),
          glowPrimary: sanitizeHexColor(parsed.glowPrimary, spec.glowPrimary),
          glowSecondary: sanitizeHexColor(parsed.glowSecondary, spec.glowSecondary),
          motif: chosenMotif,
          recommendedTextColor: sanitizeHexColor(parsed.recommendedTextColor, '#FFFFFF'),
          designNote: parsed.designNote || 'Dirancang otomatis oleh Google AI (gemini-4-hydrogen).',
        };
      } catch {
        applyOfflineBackdropPreset();
      }
    }

    const svgContent = buildSanctuarySvg(spec);
    const filename = `ai_backdrop_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.svg`;
    const savedPath = path.join(generatedDir, filename);
    fs.writeFileSync(savedPath, svgContent, 'utf-8');
    const savedUrl = `/generated/${filename}`;

    const id = `media-ai-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO media_items (id, title, category, media_type, file_path, url, mime_type, file_size, duration_sec, thumbnail_url, is_favorite, folder, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      spec.title,
      'Generated AI Media',
      'image',
      savedPath,
      savedUrl,
      'image/svg+xml',
      Buffer.byteLength(svgContent, 'utf-8'),
      0,
      savedUrl,
      0,
      'AI Backdrop',
      JSON.stringify({ prompt, ...spec, model: offlineFallback ? 'offline-preset' : getActiveGeminiModel(db) }),
      now
    );

    res.status(201).json({
      id,
      url: savedUrl,
      title: spec.title,
      mimeType: 'image/svg+xml',
      offlineFallback,
      designNote: spec.designNote,
      palette: [spec.bgTop, spec.bgMid, spec.glowPrimary, spec.glowSecondary],
      motif: spec.motif,
    });
  });

  // ==================== FREE GOOGLE AI: SERMON NOTES TO EASYWORSHIP SLIDES ====================
  router.post('/sermon-slides', async (req, res) => {
    const { rawNotes = '', sermonTitle = '', preacher = '' } = req.body ?? {};
    const notes = String(rawNotes || '').trim();
    if (!notes) {
      res.status(400).json({ error: 'Catatan atau garis besar khotbah wajib diisi.' });
      return;
    }

    const resolveRefFromDbOrApi = async (refStr: string) => {
      const parsedRef = parseIndonesianBibleVoiceQuery(refStr);
      if (parsedRef.intent !== 'reference' || !parsedRef.bookName || !parsedRef.chapter) return [];
      const { rows } = await resolveBibleReferenceFromDbOrApi(db, parsedRef, 'tb-id');
      return rows;
    };

    const extractInlineRefs = (text: string): string[] => {
      const m = text.match(/(?:[1-3]\s*)?[A-Za-zÀ-ÿ-]+\s+\d+:\d+(?:-\d+)?/g);
      return m ? Array.from(new Set(m)) : [];
    };

    const buildOfflineSlides = async () => {
      const lines = notes
        .replace(/\r\n/g, '\n')
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean);
      const title = sermonTitle.trim() || lines[0]?.slice(0, 60) || 'Khotbah Ibadah';
      const verifiedVerses: Array<{ bookName: string; chapter: number; verse: number; text: string; versionCode: string }> = [];
      for (const ref of extractInlineRefs(notes).slice(0, 4)) {
        const rows = await resolveRefFromDbOrApi(ref);
        for (const r of rows) {
          verifiedVerses.push({
            bookName: r.book_name,
            chapter: r.chapter,
            verse: r.verse,
            text: r.text,
            versionCode: r.version_code || 'TB',
          });
        }
      }
      const slides = [
        {
          id: `sermon-sl-0-${Date.now()}`,
          label: 'Judul Khotbah',
          sectionType: 'sermon' as const,
          text: preacher ? `${title}\n${preacher}` : title,
          lines: preacher ? [title, preacher] : [title],
        },
        ...lines.slice(0, 12).map((ln, idx) => ({
          id: `sermon-sl-${idx + 1}-${Date.now()}`,
          label: `Poin ${idx + 1}`,
          sectionType: 'sermon' as const,
          text: ln,
          lines: [ln],
        })),
      ];
      return { title, summary: 'Disusun dari catatan khotbah operator.', slides, verifiedVerses };
    };

    const ai = getGeminiClient();
    if (!ai) {
      res.json({ offlineFallback: true, ...(await buildOfflineSlides()) });
      return;
    }

    try {
      const activeModel = getActiveGeminiModel(db);
      const response = await withTimeout(
        ai.models.generateContent({
          model: activeModel,
          contents: `Anda adalah operator multimedia EasyWorship gereja profesional.
Ubah catatan khotbah berikut menjadi rangkaian slide proyektor yang singkat, tajam, dan mudah dibaca jemaat (maksimal 2-3 baris pendek per slide, mulai dengan slide Judul Khotbah, lalu poin-poin utama, hingga Kesimpulan/Aplikasi).
JANGAN mengarang isi teks ayat Alkitab sendiri; jika khotbah menyebut referensi ayat, cantumkan referensinya di field "bibleRef" (format mis. "Yohanes 3:16" atau "Mazmur 23:1-3").

Judul (opsional): ${sermonTitle || '-'}
Pengkhotbah (opsional): ${preacher || '-'}
Catatan Khotbah:
${notes}`,
          config: {
            ...buildLowThinkingConfig(activeModel),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                summary: { type: Type.STRING },
                slides: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING },
                      text: { type: Type.STRING },
                      bibleRef: { type: Type.STRING },
                      notes: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        }),
        9000,
        'Gemini sermon-slides timeout'
      );

      const parsed = safeJsonParse<{
        title?: string;
        summary?: string;
        slides?: Array<{ label?: string; text?: string; bibleRef?: string; notes?: string }>;
      }>(response.text, {});

      const verifiedVerses: Array<{ bookName: string; chapter: number; verse: number; text: string; versionCode: string }> = [];
      const rawSlides = parsed.slides && parsed.slides.length > 0 ? parsed.slides : [];
      if (rawSlides.length === 0) {
        res.json({ offlineFallback: false, ...(await buildOfflineSlides()) });
        return;
      }

      const slides = [];
      for (let idx = 0; idx < rawSlides.length; idx++) {
        const sl = rawSlides[idx];
        let finalText = String(sl.text || '').trim();
        const ref = sl.bibleRef?.trim();
        if (ref) {
          const rows = await resolveRefFromDbOrApi(ref);
          for (const r of rows) {
            if (!verifiedVerses.some((v) => v.bookName === r.book_name && v.chapter === r.chapter && v.verse === r.verse)) {
              verifiedVerses.push({
                bookName: r.book_name,
                chapter: r.chapter,
                verse: r.verse,
                text: r.text,
                versionCode: r.version_code || 'TB',
              });
            }
          }
          if (!finalText && rows.length > 0) {
            finalText = rows.map((r) => `${r.verse}. ${r.text}`).join(' ');
          }
        }
        const safeText = finalText || `Poin ${idx + 1}`;
        slides.push({
          id: `sermon-ai-${idx}-${Date.now()}`,
          label: String(sl.label || `Slide ${idx + 1}`),
          sectionType: ref ? ('scripture' as const) : ('sermon' as const),
          text: safeText,
          lines: safeText.split('\n').filter(Boolean),
          reference: ref || undefined,
          bibleVersion: ref ? 'TB' : undefined,
        });
      }

      res.json({
        offlineFallback: false,
        title: parsed.title || sermonTitle || 'Slide Khotbah',
        summary: parsed.summary || 'Slide khotbah berhasil disusun oleh Google AI.',
        slides,
        verifiedVerses,
      });
    } catch {
      res.json({ offlineFallback: true, ...(await buildOfflineSlides()) });
    }
  });

  // ==================== FREE GOOGLE AI: ANNOUNCEMENT & ALERT WRITER ====================
  router.post('/announcement-slides', async (req, res) => {
    const { rawText = '' } = req.body ?? {};
    const input = String(rawText || '').trim();
    if (!input) {
      res.status(400).json({ error: 'Isi warta atau pengumuman mentah wajib diisi.' });
      return;
    }

    const buildOfflineAnnouncement = () => {
      const lines = input.split(/\n+/).map((l) => l.trim()).filter(Boolean);
      return {
        title: 'Warta Jemaat',
        slides: lines.map((ln, idx) => ({
          id: `ann-sl-${idx}-${Date.now()}`,
          label: `Warta ${idx + 1}`,
          sectionType: 'announcement' as const,
          text: ln,
          lines: [ln],
        })),
        shortAlert: lines[0]?.slice(0, 90) || input.slice(0, 90),
      };
    };

    const ai = getGeminiClient();
    if (!ai) {
      res.json({
        offlineFallback: true,
        ...buildOfflineAnnouncement(),
      });
      return;
    }

    try {
      const activeModel = getActiveGeminiModel(db);
      const response = await withTimeout(
        ai.models.generateContent({
          model: activeModel,
          contents: `Rapikan info warta jemaat berikut menjadi slide pengumuman layar proyektor gereja yang singkat, ramah, jelas (maksimal 3 baris per slide), serta buat 1 kalimat singkat (maks 85 karakter) untuk Live Alert bar bawah proyektor.

Warta mentah:
${input}`,
          config: {
            ...buildLowThinkingConfig(activeModel),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                slides: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING },
                      text: { type: Type.STRING },
                    },
                  },
                },
                shortAlert: { type: Type.STRING },
              },
            },
          },
        }),
        9000,
        'Gemini announcement-slides timeout'
      );
      const parsed = safeJsonParse<{
        title?: string;
        slides?: Array<{ label: string; text: string }>;
        shortAlert?: string;
      }>(response.text, {});
      const rawSlides =
        parsed.slides && parsed.slides.length > 0 ? parsed.slides : [{ label: 'Warta Jemaat', text: input }];
      res.json({
        offlineFallback: false,
        title: parsed.title || 'Warta Jemaat',
        slides: rawSlides.map((sl, idx) => {
          const text = String(sl.text || '').trim();
          return {
            id: `ann-ai-${idx}-${Date.now()}`,
            label: String(sl.label || `Warta ${idx + 1}`),
            sectionType: 'announcement' as const,
            text,
            lines: text.split('\n').filter(Boolean),
          };
        }),
        shortAlert: parsed.shortAlert || input.slice(0, 85),
      });
    } catch {
      res.json({
        offlineFallback: true,
        ...buildOfflineAnnouncement(),
      });
    }
  });

  // ==================== AI DESIGN ASSISTANT (GOOGLE GEMINI ONLY) ====================
  router.post('/design-assistant', async (req, res) => {
    const { topic, mode = 'worship_theme' } = req.body ?? {};
    if (!topic || typeof topic !== 'string') {
      res.status(400).json({ error: 'Topik atau tema khotbah wajib diisi.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY belum aktif pada server Google Gemini.',
      });
      return;
    }

    try {
      const activeModel = getActiveGeminiModel(db);
      const response = await ai.models.generateContent({
        model: activeModel,
        contents: `Anda adalah AI Design Assistant untuk multimedia ibadah gereja modern GENDEV WORSHIPME.
Mode permintaan: ${mode}.
Tema / Input operator: "${topic}".
Berikan saran kreatif dalam bahasa Indonesia yang rapi, aplikatif untuk proyektor LED gereja 16:9.`,
        config: {
          ...buildLowThinkingConfig(activeModel),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              themeTitle: { type: Type.STRING },
              imagePrompt: { type: Type.STRING, description: 'Deskripsi latar ibadah 16:9 tanpa tulisan' },
              paletteHex: { type: Type.ARRAY, items: { type: Type.STRING } },
              recommendedFont: { type: Type.STRING },
              typographyAdvice: { type: Type.STRING },
              announcementDraft: { type: Type.STRING },
              scriptureVisualIdea: { type: Type.STRING },
            },
          },
        },
      });
      const parsed = safeJsonParse(response.text, {});
      res.json({ provider: `Google AI (${activeModel})`, offline: false, result: parsed });
    } catch (err) {
      const { status, message, requiresPaidKey } = formatAiError(err);
      res.status(status).json({ error: message, requiresPaidKey });
    }
  });

  // Sanctuary Backdrop Image Endpoint (strictly Google Gemini AI pipeline)
  router.post('/generate-image', async (req, res) => {
    const { prompt, aspectRatio = '16:9', title } = req.body ?? {};
    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: 'Prompt gambar wajib diisi.' });
      return;
    }

    const safeAspectRatio = ['16:9', '4:3', '1:1', '9:16', '3:4'].includes(String(aspectRatio))
      ? String(aspectRatio)
      : '16:9';

    // Use Free Google AI Sanctuary Backdrop pipeline so free tier keys never crash with 429/403
    const ai = getGeminiClient();
    let spec = {
      title: title || prompt.slice(0, 48),
      bgTop: '#091229',
      bgMid: '#152246',
      bgBottom: '#060913',
      glowPrimary: '#f59e0b',
      glowSecondary: '#38bdf8',
      motif: 'light_rays' as 'light_rays' | 'aurora_waves' | 'starlight_sanctuary' | 'golden_horizon' | 'cross_glow',
    };

    if (ai) {
      try {
        const activeModel = getActiveGeminiModel(db);
        const resp = await ai.models.generateContent({
          model: activeModel,
          contents: `Pilih palet warna gelap elegan & motif latar proyektor gereja 16:9 untuk prompt: "${prompt}". Motif: light_rays | aurora_waves | starlight_sanctuary | golden_horizon | cross_glow.`,
          config: {
            ...buildLowThinkingConfig(activeModel),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                bgTop: { type: Type.STRING },
                bgMid: { type: Type.STRING },
                bgBottom: { type: Type.STRING },
                glowPrimary: { type: Type.STRING },
                glowSecondary: { type: Type.STRING },
                motif: { type: Type.STRING },
              },
            },
          },
        });
        const p = safeJsonParse<Partial<typeof spec>>(resp.text, {});
        const valid = ['light_rays', 'aurora_waves', 'starlight_sanctuary', 'golden_horizon', 'cross_glow'] as const;
        spec = {
          ...spec,
          bgTop: sanitizeHexColor(p.bgTop, spec.bgTop),
          bgMid: sanitizeHexColor(p.bgMid, spec.bgMid),
          bgBottom: sanitizeHexColor(p.bgBottom, spec.bgBottom),
          glowPrimary: sanitizeHexColor(p.glowPrimary, spec.glowPrimary),
          glowSecondary: sanitizeHexColor(p.glowSecondary, spec.glowSecondary),
          motif: valid.includes(p.motif as (typeof valid)[number]) ? (p.motif as (typeof valid)[number]) : 'light_rays',
        };
      } catch (err) {
        const { status, message, requiresPaidKey } = formatAiError(err);
        res.status(status).json({ error: message, requiresPaidKey });
        return;
      }
    }

    const svg = buildSanctuarySvg(spec);
    const filename = `ai_bg_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.svg`;
    const savedPath = path.join(generatedDir, filename);
    fs.writeFileSync(savedPath, svg, 'utf-8');
    const savedUrl = `/generated/${filename}`;

    const id = `media-ai-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO media_items (id, title, category, media_type, file_path, url, mime_type, file_size, duration_sec, thumbnail_url, is_favorite, folder, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      spec.title,
      'Generated AI Media',
      'image',
      savedPath,
      savedUrl,
      'image/svg+xml',
      Buffer.byteLength(svg, 'utf-8'),
      0,
      savedUrl,
      0,
      'AI Studio',
      JSON.stringify({ prompt, aspectRatio: safeAspectRatio, model: getActiveGeminiModel(db), format: 'svg' }),
      now
    );

    res.status(201).json({
      id,
      url: savedUrl,
      title: spec.title,
      mimeType: 'image/svg+xml',
      format: 'webp',
      refinedPrompt: prompt,
      workflowSteps: [
        {
          id: 'free-ai-backdrop',
          name: 'Google AI — Desain Latar 16:9',
          model: getActiveGeminiModel(db),
          status: 'completed',
          detail: `Motif ${spec.motif} tersimpan ke Media Library.`,
        },
      ],
    });
  });

  // Video endpoint: validates request & clearly reports if paid video model isn't enabled
  router.post('/generate-video', async (req, res) => {
    const { prompt } = req.body ?? {};
    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: 'Prompt video wajib diisi.' });
      return;
    }
    // Keep convertVideoBufferToWebm referenced cleanly for transcoder parity
    void convertVideoBufferToWebm;
    res.status(400).json({
      error:
        'Pembuatan video AI memerlukan model berbayar (Veo/Omni). Untuk mode Google AI Gratis tanpa biaya, gunakan "Desain Latar AI 16:9 Gratis" atau unggah video MP4/WebM lokal di tab Media.',
    });
  });

  // ==================== AI WORSHIP ASSISTANT (GROUNDED IN SQLITE) ====================
  router.post('/worship-assistant', async (req, res) => {
    const { prompt } = req.body ?? {};
    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: 'Permintaan asisten ibadah wajib diisi.' });
      return;
    }

    const keywords = prompt
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !['buat', 'siapkan', 'persiapkan', 'presentasi', 'ibadah', 'dengan', 'tema', 'tentang', 'untuk', 'yang'].includes(w));

    const matchedSongs: Array<{ id: string; title: string; artist: string; theme: string }> = [];
    const matchedVerses: Array<{
      book_name: string;
      chapter: number;
      verse: number;
      text: string;
      version_code: string;
    }> = [];

    for (const kw of keywords.slice(0, 4)) {
      const safeToken = kw.replace(/[^a-z0-9]/gi, '');
      if (!safeToken) continue;
      try {
        const songsFound = db
          .prepare(
            `SELECT s.id, s.title, s.artist, s.theme FROM songs s
             JOIN songs_fts f ON s.rowid = f.rowid
             WHERE songs_fts MATCH ? LIMIT 4`
          )
          .all(`${safeToken}*`) as Array<{ id: string; title: string; artist: string; theme: string }>;
        for (const sf of songsFound) {
          if (!matchedSongs.some((m) => m.id === sf.id)) matchedSongs.push(sf);
        }
      } catch {
        // ignore FTS syntax edge cases
      }

      try {
        const versesFound = db
          .prepare(
            `SELECT bv.book_name, bv.chapter, bv.verse, bv.text, ver.code as version_code
             FROM bible_verses bv
             JOIN bible_verses_fts f ON bv.id = f.rowid
             JOIN bible_versions ver ON bv.version_id = ver.id
             WHERE bible_verses_fts MATCH ? LIMIT 5`
          )
          .all(`${safeToken}*`) as Array<{
          book_name: string;
          chapter: number;
          verse: number;
          text: string;
          version_code: string;
        }>;
        for (const vf of versesFound) {
          if (!matchedVerses.some((m) => m.book_name === vf.book_name && m.chapter === vf.chapter && m.verse === vf.verse)) {
            matchedVerses.push(vf);
          }
        }
      } catch {
        // ignore FTS syntax edge cases
      }
    }

    if (matchedSongs.length === 0) {
      matchedSongs.push(
        ...(db.prepare('SELECT id, title, artist, theme FROM songs LIMIT 3').all() as Array<{
          id: string;
          title: string;
          artist: string;
          theme: string;
        }>)
      );
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.json({
        offlineFallback: true,
        verifiedDatabaseVerses: matchedVerses,
        verifiedLocalSongs: matchedSongs,
        generativePlan: {
          serviceTitle: `Ibadah Bertema: ${prompt}`,
          backgroundIdeas: [
            'Gunakan latar gelap Sanctuary Light Rays dengan overlay 40% agar lirik putih terbaca tajam.',
          ],
          announcementDraft: 'Selamat beribadah. Mari kita siapkan hati untuk memuji dan menyembah Tuhan.',
          sermonOutline: [
            'Pendahuluan: Relevansi tema dalam kehidupan jemaat',
            'Pendalaman Firman dari ayat database lokal terpilih',
            'Aplikasi praktis dan doa penutup',
          ],
          note: 'Mode offline aktif: seluruh ayat berasal langsung dari database SQLite lokal.',
        },
      });
      return;
    }

    try {
      const dbVerseContext = matchedVerses
        .map((v) => `${v.book_name} ${v.chapter}:${v.verse} (${v.version_code}): "${v.text}"`)
        .join('\n');
      const dbSongContext = matchedSongs.map((s) => `- ${s.title} (${s.theme})`).join('\n');

      const activeModel = getActiveGeminiModel(db);
      const response = await ai.models.generateContent({
        model: activeModel,
        contents: `Anda adalah AI Worship Assistant di GENDEV WORSHIPME (mirip EasyWorship).
Permintaan operator: "${prompt}".

ATURAN KETAT:
1. JANGAN mengarang kutipan teks ayat Alkitab sendiri. Berikan susunan liturgi, ide background, draf warta, dan poin slide khotbah.
2. Ayat terverifikasi di database lokal saat ini:
${dbVerseContext || '(Operator dapat mencari ayat lewat tab Alkitab.)'}
3. Lagu terverifikasi di koleksi lokal:
${dbSongContext || '(Koleksi lagu lokal tersedia di tab Lagu.)'}`,
        config: {
          ...buildLowThinkingConfig(activeModel),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              serviceTitle: { type: Type.STRING },
              liturgySummary: { type: Type.ARRAY, items: { type: Type.STRING } },
              backgroundIdeas: { type: Type.ARRAY, items: { type: Type.STRING } },
              announcementDraft: { type: Type.STRING },
              sermonOutline: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
          },
        },
      });

      const generativePlan = safeJsonParse(response.text, {
        serviceTitle: `Ibadah: ${prompt}`,
        liturgySummary: [],
        backgroundIdeas: [],
        announcementDraft: '',
        sermonOutline: [],
      });
      res.json({
        offlineFallback: false,
        verifiedDatabaseVerses: matchedVerses,
        verifiedLocalSongs: matchedSongs,
        generativePlan,
      });
    } catch (err) {
      const { status, message, requiresPaidKey } = formatAiError(err);
      res.status(status).json({ error: message, requiresPaidKey });
    }
  });

  // ==================== FREE CLOUD SPEECH TRANSCRIPTION ====================
  router.post('/transcribe', async (req, res) => {
    const { audioBase64, mimeType = 'audio/webm' } = req.body ?? {};
    if (!audioBase64) {
      res.status(400).json({ error: 'Data audio wajib disertakan.' });
      return;
    }
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY belum tersedia untuk transkripsi suara.' });
      return;
    }
    try {
      const response = await ai.models.generateContent({
        model: FREE_TRANSCRIBE_MODEL,
        contents: {
          parts: [
            { inlineData: { mimeType, data: String(audioBase64) } },
            { text: 'Transkripsikan perintah pencarian Alkitab Bahasa Indonesia ini secara tepat (misal: "Yohanes 3 ayat 16"). Balas hanya teks transkrip.' },
          ],
        },
      });
      res.json({ transcript: (response.text ?? '').trim() });
    } catch (err) {
      const { status, message } = formatAiError(err);
      res.status(status).json({ error: message });
    }
  });

  // ==================== FREE GOOGLE AI: LYRICS FORMATTER, PER-LINE, BILINGUAL, CUE DETECTION & SEMANTIC SEARCH ====================
  router.post('/lyrics-assist', async (req, res) => {
    const {
      mode = 'format',
      rawLyrics = '',
      query = '',
      targetLang = 'Bilingual Indonesia - English',
      slides = undefined,
      options = undefined,
    } = req.body ?? {};
    const ai = getGeminiClient();

    if (mode === 'semantic_search') {
      const q = String(query || '').trim();
      if (!q) {
        res.status(400).json({ error: 'Kata kunci atau tema pencarian wajib diisi.' });
        return;
      }
      const allSongs = db
        .prepare('SELECT id, title, artist, category, theme, raw_lyrics, slides_json, notes FROM songs')
        .all() as Array<Record<string, unknown>>;

      const offlineMatches = allSongs
        .filter((s) => {
          const hay = `${s.title} ${s.theme} ${s.category} ${s.raw_lyrics}`.toLowerCase();
          return q
            .toLowerCase()
            .split(/\s+/)
            .filter((t) => t.length >= 3)
            .some((t) => hay.includes(t));
        })
        .slice(0, 6);

      if (!ai) {
        res.json({
          offlineFallback: true,
          matches: (offlineMatches.length > 0 ? offlineMatches : allSongs.slice(0, 4)).map((s) => ({
            songId: String(s.id),
            title: String(s.title),
            reason: `Cocok secara offline dengan tema/kata kunci "${q}"`,
          })),
        });
        return;
      }

      try {
        const catalog = allSongs
          .map((s) => `ID=${s.id} | Judul="${s.title}" | Tema="${s.theme}" | Potongan="${String(s.raw_lyrics).slice(0, 140).replace(/\n/g, ' ')}"`)
          .join('\n');
        const activeModel = getActiveGeminiModel(db);
        const response = await withTimeout(
          ai.models.generateContent({
            model: activeModel,
            contents: `Anda adalah pustakawan lagu ibadah gereja. Pilih maksimal 5 lagu yang PALING cocok dari daftar katalog SQLite di bawah untuk tema: "${q}".
JANGAN mengarang lagu di luar katalog. Gunakan songId persis seperti di katalog.

KATALOG LAGU:
${catalog}`,
            config: {
              ...buildLowThinkingConfig(activeModel),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  matches: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        songId: { type: Type.STRING },
                        title: { type: Type.STRING },
                        reason: { type: Type.STRING },
                      },
                    },
                  },
                },
              },
            },
          }),
          8000,
          'Gemini semantic_search timeout'
        );
        const parsed = safeJsonParse<{ matches?: Array<{ songId: string; title: string; reason: string }> }>(
          response.text,
          { matches: [] }
        );
        res.json({ offlineFallback: false, matches: parsed.matches ?? [] });
        return;
      } catch {
        res.json({
          offlineFallback: true,
          matches: (offlineMatches.length > 0 ? offlineMatches : allSongs.slice(0, 4)).map((s) => ({
            songId: String(s.id),
            title: String(s.title),
            reason: `Cocok secara lokal dengan tema/kata kunci "${q}"`,
          })),
        });
        return;
      }
    }

    const raw = String(rawLyrics || '').trim();
    if (!raw) {
      res.status(400).json({ error: 'Teks lirik mentah wajib diisi.' });
      return;
    }

    if (mode === 'per_line') {
      const stats = formatLyricsEnterPerBaris(raw, options || {});
      res.json({
        offlineFallback: true,
        formattedLyrics: stats.cleanedLyrics || raw,
        lineCount: stats.lineCount,
        wordCount: stats.wordCount,
        removedDuplicates: stats.removedDuplicates,
        splitCount: stats.splitCount,
        suggestedNotes: 'Dipecah otomatis menjadi baris pendek per kalimat.',
      });
      return;
    }

    if (mode === 'detect_cues') {
      const slideList = Array.isArray(slides) ? slides : undefined;
      const heuristicCues = analyzeSongCuesHeuristic(raw, slideList);
      const rawLines = raw
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      if (!ai || rawLines.length === 0) {
        res.json({
          offlineFallback: true,
          cues: heuristicCues,
        });
        return;
      }

      try {
        const activeModel = getActiveGeminiModel(db);
        const numberedLines = rawLines
          .slice(0, 120)
          .map((line, idx) => `${idx + 1}: ${line}`)
          .join('\n');

        const response = await withTimeout(
          ai.models.generateContent({
            model: activeModel,
            contents: `Analisa struktur lirik lagu ibadah berikut untuk menentukan titik navigasi operator gereja (Awal Lagu, Reff/Chorus Utama, dan Ending/Penutup).
Pilih nomor baris (1-based) yang PALING tepat memulai bagian:
- startLineNumber: baris pertama awal lagu/bait 1 (biasanya baris 1, hindari label seperti [Bait 1])
- reffLineNumber: baris pertama Reff/Chorus utama yang dinyanyikan sebagai puncak lagu
- endingLineNumber: baris awal penutup / ending lagu atau klimaks akhir

Balas JSON valid saja.

Daftar Baris Lirik:
${numberedLines}`,
            config: {
              ...buildLowThinkingConfig(activeModel),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  startLineNumber: { type: Type.INTEGER },
                  reffLineNumber: { type: Type.INTEGER },
                  endingLineNumber: { type: Type.INTEGER },
                  reason: { type: Type.STRING },
                },
              },
            },
          }),
          8000,
          'Gemini detect_cues timeout'
        );

        const parsed = safeJsonParse<{
          startLineNumber?: number;
          reffLineNumber?: number;
          endingLineNumber?: number;
          reason?: string;
        }>(response.text, {});

        const pickLine = (num: unknown, fallbackText?: string) => {
          if (typeof num === 'number' && Number.isFinite(num)) {
            const idx = Math.max(0, Math.min(rawLines.length - 1, Math.round(num) - 1));
            const candidate = rawLines[idx];
            if (candidate && !/^\[[^\]]+\]$/.test(candidate)) return candidate;
          }
          return fallbackText;
        };

        res.json({
          offlineFallback: false,
          cues: {
            startText: pickLine(parsed.startLineNumber, heuristicCues.startText),
            reffText: pickLine(parsed.reffLineNumber, heuristicCues.reffText),
            endingText: pickLine(parsed.endingLineNumber, heuristicCues.endingText),
            startSlideHint: heuristicCues.startSlideHint,
            reffSlideHint: heuristicCues.reffSlideHint,
            endingSlideHint: heuristicCues.endingSlideHint,
            aiReason: parsed.reason?.trim() || heuristicCues.aiReason,
          },
        });
        return;
      } catch {
        res.json({
          offlineFallback: true,
          cues: heuristicCues,
        });
        return;
      }
    }

    if (mode === 'translate') {
      if (!ai) {
        res.status(503).json({ error: 'Terjemahan bilingual memerlukan koneksi Google AI (GEMINI_API_KEY).' });
        return;
      }
      try {
        const activeModel = getActiveGeminiModel(db);
        const response = await ai.models.generateContent({
          model: activeModel,
          contents: `Ubah lirik lagu pujian berikut menjadi format Dwibahasa (${targetLang}) untuk proyektor gereja EasyWorship.
DILARANG menuliskan label seksi seperti [Bait 1], [Chorus], [Reff], atau [Bridge] di output.
Untuk setiap baris asli, tuliskan baris aslinya lalu terjemahannya di baris tepat di bawahnya (pasangan 2 baris per kalimat agar cocok di proyektor). Jangan tambahkan komentar lain.

Lirik:
${raw}`,
          config: {
            ...buildLowThinkingConfig(activeModel),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                formattedLyrics: { type: Type.STRING },
                suggestedNotes: { type: Type.STRING },
              },
            },
          },
        });
        const parsed = safeJsonParse<{ formattedLyrics?: string; suggestedNotes?: string }>(response.text, {});
        const cleanedBilingual = formatLyricsPerLineClean(parsed.formattedLyrics || raw);
        res.json({
          offlineFallback: false,
          formattedLyrics: cleanedBilingual.cleanedLyrics || parsed.formattedLyrics || raw,
          suggestedNotes: parsed.suggestedNotes || 'Format dwibahasa siap untuk layar proyektor.',
        });
        return;
      } catch (err) {
        const { status, message } = formatAiError(err);
        res.status(status).json({ error: message });
        return;
      }
    }

    // Mode: 'format' (always returns clean per-line lyrics, zero Chorus/Bait tags, zero chords, zero repeats!)
    const offlineFormat = () => {
      const clean = runGeneralLyricsCleanup(raw, options || {});
      const lines = clean.lines;
      const firstLine = lines[0] || 'Lagu Ibadah Baru';
      return {
        suggestedTitle: firstLine.slice(0, 42),
        suggestedTheme: 'Pujian & Penyembahan',
        suggestedCategory: 'Pujian & Penyembahan',
        suggestedNotes: 'Dirapikan per baris tanpa label bagian & tanpa pengulangan.',
        formattedLyrics: clean.cleanedLyrics || raw,
        removedDuplicates: clean.removedDuplicates,
        lineCount: clean.lineCount,
        wordCount: clean.wordCount,
        splitCount: clean.splitCount,
      };
    };

    if (!ai) {
      res.json({ offlineFallback: true, ...offlineFormat() });
      return;
    }

    try {
      const activeModel = getActiveGeminiModel(db);
      const response = await withTimeout(
        ai.models.generateContent({
          model: activeModel,
          contents: `Rapikan lirik lagu rohani berikut agar siap diproyeksikan PER BARIS di layar gereja EasyWorship.
Aturan WAJIB:
- Tuliskan HANYA lirik lagu murni, satu kalimat/frasa singkat per baris (bukan paragraf panjang).
- DILARANG menuliskan label atau kata selain lirik seperti [Bait 1], [Verse], [Chorus], [Reff], [Bridge], [Pre-Chorus], [Intro], [Outro].
- Hapus chord gitar (seperti C, G, Am, F/C) dan tanda pengulangan seperti (2x) atau "Ulangi Reff".
- JANGAN ADA PENGULANGAN bait/bagian yang sama.
- Jangan ubah makna lirik.

Lirik mentah:
${raw}`,
          config: {
            ...buildLowThinkingConfig(activeModel),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                suggestedTitle: { type: Type.STRING },
                suggestedTheme: { type: Type.STRING },
                suggestedCategory: { type: Type.STRING },
                suggestedNotes: { type: Type.STRING },
                formattedLyrics: { type: Type.STRING },
              },
            },
          },
        }),
        8000,
        'Gemini lyrics-assist format timeout'
      );
      const parsed = safeJsonParse(response.text, offlineFormat());
      const clean = formatLyricsEnterPerBaris(parsed.formattedLyrics || raw, options || {});
      res.json({
        offlineFallback: false,
        ...parsed,
        formattedLyrics: clean.cleanedLyrics || parsed.formattedLyrics || raw,
        removedDuplicates: clean.removedDuplicates,
        lineCount: clean.lineCount,
        wordCount: clean.wordCount,
        splitCount: clean.splitCount,
      });
    } catch {
      res.json({ offlineFallback: true, ...offlineFormat() });
    }
  });

  // ==================== MULTI-SOURCE WORSHIP LYRICS FINDER (DEPMUS OFFLINE + KIDUNG + LRCLIB + GOOGLE AI SEARCH + ALKITAB.APP + UNLIMITEDWORSHIP) ====================
  router.post('/lyrics-online-search', async (req, res) => {
    const { query = '', artist = '' } = req.body ?? {};
    const q = String(query || '').trim();
    const artistHint = String(artist || '').trim();
    if (!q) {
      res.status(400).json({ error: 'Judul atau potongan lirik lagu wajib diisi.' });
      return;
    }

    const ai = getGeminiClient();
    const activeModel = getActiveGeminiModel(db);

    const searchResult = await searchLyricsAcrossAllSources({
      db,
      query: q,
      artistHint,
      ai,
      activeModel,
      includeGoogleAi: true,
    });

    if (searchResult && searchResult.candidates.length > 0) {
      res.json({
        offlineFallback: searchResult.offlineFallback,
        title: searchResult.title,
        artist: searchResult.artist,
        category: searchResult.category,
        theme: searchResult.theme,
        rawLyrics: searchResult.rawLyrics,
        removedDuplicates: searchResult.removedDuplicates,
        sources: searchResult.sources,
        existingSongId: searchResult.existingSongId,
        recommendedSourceId: searchResult.recommendedSourceId,
        candidates: searchResult.candidates,
        sourceStatuses: searchResult.sourceStatuses,
      });
      return;
    }

    res.status(404).json({
      error: ai
        ? `Lirik untuk "${q}" tidak ditemukan di 6 sumber (Depmus Offline, Kidung.com, LRCLIB, Google AI Search, Alkitab.app, UnlimitedWorship). Coba tambahkan nama penyanyi/tim pujian.`
        : `Lirik "${q}" belum ditemukan di Depmus Offline maupun katalog web gratis. Coba judul lebih spesifik atau aktifkan GEMINI_API_KEY untuk Google AI Search.`,
      sourceStatuses: searchResult?.sourceStatuses ?? [],
    });
  });

  // ==================== FREE GOOGLE AI: GROUNDED BIBLE FINDER (SUPPORTS CHAPTER RANGES + FULL 66-BOOK HYDRATION) ====================
  router.post('/bible-assist', async (req, res) => {
    const { query = '', versionId = 'tb-id' } = req.body ?? {};
    const q = String(query || '').trim();
    const safeVersionId = String(versionId || 'tb-id');
    if (!q) {
      res.status(400).json({ error: 'Topik atau referensi Alkitab wajib diisi.' });
      return;
    }

    const formatVerse = (r: Record<string, unknown>) => ({
      id: r.id,
      versionId: r.version_id,
      versionCode: r.version_code,
      testament: r.testament,
      bookNumber: r.book_number,
      bookName: r.book_name,
      chapter: r.chapter,
      verse: r.verse,
      text: r.text,
    });

    // 1. Direct structured reference match (e.g. "Yohanes pasal 1-10", "Tampilkan Yohanes 1-10", "Mazmur 23:1-6", "Yohanes tiga ayat enam belas")
    const parsedDirect = parseIndonesianBibleVoiceQuery(q);
    if (parsedDirect.intent === 'reference' && parsedDirect.bookName && parsedDirect.chapter) {
      const { rows } = await resolveBibleReferenceFromDbOrApi(db, parsedDirect, safeVersionId);
      const refLabel = formatParsedBibleRef(parsedDirect);
      if (rows.length > 0) {
        const verCode = rows[0].version_code || 'TB';
        res.json({
          offlineFallback: false,
          pastoralSummary: `Menampilkan ${refLabel} (${verCode}) — ${rows.length} ayat terverifikasi siap diproyeksikan.`,
          verses: rows.map((r) => formatVerse(r as unknown as Record<string, unknown>)),
        });
        return;
      }
    }

    // 2. Gather local candidates for offline fallback & grounding
    const candidates = db
      .prepare(
        `SELECT bv.id, bv.version_id, ver.code as version_code, bv.testament, bv.book_number, bv.book_name, bv.chapter, bv.verse, bv.text
         FROM bible_verses bv
         JOIN bible_versions ver ON bv.version_id = ver.id
         WHERE bv.version_id = ?
         LIMIT 160`
      )
      .all(safeVersionId) as Array<Record<string, unknown>>;

    const keywords = q
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3);

    const scoredOffline = candidates
      .map((c) => {
        const txt = `${c.book_name} ${c.text}`.toLowerCase();
        const score = keywords.reduce((acc, kw) => (txt.includes(kw) ? acc + 1 : acc), 0);
        return { row: c, score };
      })
      .sort((a, b) => b.score - a.score)
      .filter((x) => x.score > 0)
      .slice(0, 8)
      .map((x) => x.row);

    const ai = getGeminiClient();
    if (!ai) {
      const list = scoredOffline.length > 0 ? scoredOffline : candidates.slice(0, 4);
      res.json({
        offlineFallback: true,
        pastoralSummary:
          scoredOffline.length > 0
            ? `Ditemukan ${scoredOffline.length} ayat terverifikasi dari database lokal untuk "${q}".`
            : `Menampilkan ayat pilihan dari database lokal untuk "${q}".`,
        verses: list.map(formatVerse),
      });
      return;
    }

    try {
      const activeModel = getActiveGeminiModel(db);
      const response = await withTimeout(
        ai.models.generateContent({
          model: activeModel,
          contents: `Anda adalah asisten Alkitab gereja Indonesia yang sangat akurat.
Permintaan operator: "${q}".
Tentukan referensi ayat/pasal Alkitab Bahasa Indonesia (TB) yang PALING tepat untuk permintaan ini.
ATURAN KERAS:
- JANGAN mengarang teks ayat sendiri! Cukup kembalikan daftar referensi Alkitab standar di field "bibleRefs".
- Gunakan nama kitab bahasa Indonesia (contoh: "Yohanes 3:16", "Yohanes pasal 1-10", "Mazmur 23:1-6", "Matius 6:9-13", "1 Korintus 13:4-8").
- Jika permintaan meminta rentang pasal (mis. Yohanes pasal 1-10), kembalikan langsung rentang tersebut di "bibleRefs".
- Jika permintaan berupa tema/topik/kisah Alkitab, kembalikan 2 sampai 5 referensi paling relevan.`,
          config: {
            ...buildLowThinkingConfig(activeModel),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                pastoralSummary: { type: Type.STRING },
                bibleRefs: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
            },
          },
        }),
        8000,
        'Gemini bible-assist timeout'
      );

      const parsed = safeJsonParse<{ pastoralSummary?: string; bibleRefs?: string[] }>(response.text, {});
      const hydratedRows: Array<Record<string, unknown>> = [];
      const seenKeys = new Set<string>();

      for (const refStr of (parsed.bibleRefs ?? []).slice(0, 6)) {
        const refParsed = parseIndonesianBibleVoiceQuery(String(refStr));
        if (refParsed.intent === 'reference' && refParsed.bookName && refParsed.chapter) {
          const { rows } = await resolveBibleReferenceFromDbOrApi(db, refParsed, safeVersionId);
          for (const r of rows) {
            const key = `${r.version_id}:${r.book_number}:${r.chapter}:${r.verse}`;
            if (!seenKeys.has(key)) {
              seenKeys.add(key);
              hydratedRows.push(r as unknown as Record<string, unknown>);
            }
          }
        }
      }

      const finalRows = hydratedRows.length > 0 ? hydratedRows : scoredOffline.slice(0, 6);
      res.json({
        offlineFallback: false,
        pastoralSummary:
          parsed.pastoralSummary ||
          `Ditemukan ${finalRows.length} ayat terverifikasi untuk "${q}".`,
        verses: finalRows.map(formatVerse),
      });
    } catch {
      const list = scoredOffline.length > 0 ? scoredOffline : candidates.slice(0, 4);
      res.json({
        offlineFallback: true,
        pastoralSummary:
          scoredOffline.length > 0
            ? `Ditemukan ${scoredOffline.length} ayat terverifikasi dari database lokal untuk "${q}".`
            : `Menampilkan ayat pilihan dari database lokal untuk "${q}".`,
        verses: list.map(formatVerse),
      });
    }
  });

  // ==================== FREE GOOGLE AI: SMART LITURGY BUILDER (VALIDATED & HYDRATED) ====================
  router.post('/liturgy-build', async (req, res) => {
    const { theme = 'Pengharapan dan Kasih Tuhan', serviceTitle = 'Ibadah Raya Minggu' } = req.body ?? {};
    const songs = db.prepare('SELECT id, title, artist, theme FROM songs LIMIT 30').all() as Array<{
      id: string;
      title: string;
      artist: string;
      theme: string;
    }>;
    const verses = db
      .prepare("SELECT book_name, chapter, verse, text FROM bible_verses WHERE version_id = 'tb-id' LIMIT 40")
      .all() as Array<{ book_name: string; chapter: number; verse: number; text: string }>;

    const validSongIds = new Set(songs.map((s) => s.id));
    const verseByRef = new Map(
      verses.map((v) => [`${v.book_name} ${v.chapter}:${v.verse}`.toLowerCase(), v])
    );

    const fallbackItems: Array<Record<string, unknown>> = [
      { id: 'ai-1', orderType: 'countdown', title: 'Countdown Ibadah Dimulai', durationMin: 5, contentText: `${serviceTitle} akan segera dimulai.` },
      { id: 'ai-2', orderType: 'opening', title: 'Saat Teduh & Panggilan Beribadah', durationMin: 3, bibleRef: verses[0] ? `${verses[0].book_name} ${verses[0].chapter}:${verses[0].verse}` : 'Mazmur 23:1', contentText: verses[0]?.text || 'TUHAN adalah gembalaku.' },
      { id: 'ai-3', orderType: 'praise', title: songs[1]?.title || songs[0]?.title || 'Pujian Pembuka', durationMin: 6, songId: songs[1]?.id || songs[0]?.id },
      { id: 'ai-4', orderType: 'worship', title: songs[0]?.title || 'Penyembahan Inti', durationMin: 8, songId: songs[0]?.id },
      { id: 'ai-5', orderType: 'prayer', title: 'Doa Syafaat Jemaat', durationMin: 5, contentText: `Doa syafaat untuk tema: ${theme}` },
      { id: 'ai-6', orderType: 'bible', title: `Pembacaan Firman: ${verses[2] ? `${verses[2].book_name} ${verses[2].chapter}:${verses[2].verse}` : 'Yohanes 3:16'}`, durationMin: 4, bibleRef: verses[2] ? `${verses[2].book_name} ${verses[2].chapter}:${verses[2].verse}` : 'Yohanes 3:16', contentText: verses[2]?.text || '' },
      { id: 'ai-7', orderType: 'sermon', title: `Khotbah: ${theme}`, durationMin: 35, contentText: `1. Pengantar Tema ${theme}\n2. Makna Firman Tuhan\n3. Penerapan dalam Hidup Jemaat` },
      { id: 'ai-8', orderType: 'offering', title: songs[2]?.title || 'Persembahan Syukur', durationMin: 5, songId: songs[2]?.id || songs[0]?.id },
      { id: 'ai-9', orderType: 'announcement', title: 'Warta Jemaat', durationMin: 4, contentText: 'Informasi kegiatan doa dan persekutuan minggu ini.' },
      { id: 'ai-10', orderType: 'closing', title: songs[3]?.title || 'Lagu Penutup & Berkat', durationMin: 4, songId: songs[3]?.id || songs[0]?.id },
    ];

    const ai = getGeminiClient();
    if (!ai) {
      res.json({ offlineFallback: true, serviceTitle, theme, items: fallbackItems });
      return;
    }

    try {
      const songList = songs.map((s) => `${s.id}: ${s.title} (${s.theme})`).join('\n');
      const verseList = verses.slice(0, 20).map((v) => `${v.book_name} ${v.chapter}:${v.verse} - ${v.text}`).join('\n');

      const activeModel = getActiveGeminiModel(db);
      const response = await withTimeout(
        ai.models.generateContent({
          model: activeModel,
          contents: `Susun urutan liturgi ibadah lengkap (7-10 bagian) untuk "${serviceTitle}" bertema "${theme}".
Gunakan songId HANYA dari daftar lagu berikut dan bibleRef HANYA dari daftar ayat berikut:
LAGU:
${songList}

AYAT:
${verseList}`,
          config: {
            ...buildLowThinkingConfig(activeModel),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                items: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      orderType: { type: Type.STRING },
                      title: { type: Type.STRING },
                      durationMin: { type: Type.NUMBER },
                      songId: { type: Type.STRING },
                      bibleRef: { type: Type.STRING },
                      contentText: { type: Type.STRING },
                      notes: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        }),
        8000,
        'Gemini liturgy-build timeout'
      );
      const parsed = safeJsonParse<{ items?: Array<Record<string, unknown>> }>(response.text, {});
      const rawItems = parsed.items && parsed.items.length > 0 ? parsed.items : fallbackItems;
      const items = rawItems.map((it, idx) => {
        const rawSongId = it.songId ? String(it.songId).trim() : '';
        const verifiedSongId = rawSongId && validSongIds.has(rawSongId) ? rawSongId : undefined;
        const rawBibleRef = it.bibleRef ? String(it.bibleRef).trim() : '';
        const matchedVerse = rawBibleRef ? verseByRef.get(rawBibleRef.toLowerCase()) : undefined;
        const contentText = matchedVerse
          ? `${matchedVerse.verse}. ${matchedVerse.text}`
          : it.contentText
          ? String(it.contentText)
          : undefined;

        return {
          id: `ai-srv-${idx + 1}`,
          orderType: String(it.orderType || 'worship'),
          title: String(it.title || `Bagian ${idx + 1}`),
          durationMin: Number(it.durationMin || 5),
          songId: verifiedSongId,
          bibleRef: rawBibleRef || undefined,
          contentText,
          notes: it.notes ? String(it.notes) : undefined,
        };
      });
      res.json({ offlineFallback: false, serviceTitle, theme, items });
    } catch {
      res.json({ offlineFallback: true, serviceTitle, theme, items: fallbackItems });
    }
  });

  // ==================== FREE GOOGLE AI: AUTO-STYLE & MATCHING BACKDROP ====================
  router.post('/auto-style', async (req, res) => {
    const { title = '', text = '', itemType = 'song' } = req.body ?? {};
    const sample = String(text || title || '').trim();
    if (!sample) {
      res.status(400).json({ error: 'Judul atau teks slide wajib diisi untuk AI Auto-Style.' });
      return;
    }

    const ALLOWED_FONTS = [
      'Plus Jakarta Sans',
      'Montserrat',
      'Bebas Neue',
      'Anton',
      'Permanent Marker',
      'Cinzel',
      'Playfair Display',
      'Cormorant Garamond',
      'Oswald',
      'Poppins',
      'DM Sans',
      'Outfit',
      'Merriweather',
      'Lato',
      'Dancing Script',
      'Georgia',
      'Arial',
    ];

    const ALLOWED_EFFECTS = [
      'none',
      'brush_dual',
      'outline_crisp_ink',
      'double_rule',
      'square_frame',
      'mixed_serif_italic',
      'strip_bars',
      'editorial_serif',
    ] as const;

    type StyleResult = {
      fontFamily: string;
      fontWeight: number;
      maxFontSize: number;
      textColor: string;
      accentColor: string;
      textEffect: (typeof ALLOWED_EFFECTS)[number];
      textAlign: 'left' | 'center' | 'right';
      verticalAlign: 'top' | 'middle' | 'bottom';
      textShadow: boolean;
      textOutline: boolean;
      backgroundOverlayOpacity: number;
      bgTop: string;
      bgMid: string;
      bgBottom: string;
      glowPrimary: string;
      glowSecondary: string;
      motif: 'light_rays' | 'aurora_waves' | 'starlight_sanctuary' | 'golden_horizon' | 'cross_glow';
      designNote: string;
    };

    const lower = `${title} ${sample} ${itemType}`.toLowerCase();
    let style: StyleResult =
      itemType === 'bible'
        ? {
            fontFamily: 'Merriweather',
            fontWeight: 700,
            maxFontSize: 78,
            textColor: '#FEF3C7',
            accentColor: '#FDE68A',
            textEffect: 'none',
            textAlign: 'center',
            verticalAlign: 'middle',
            textShadow: true,
            textOutline: false,
            backgroundOverlayOpacity: 0.48,
            bgTop: '#071526',
            bgMid: '#0f2942',
            bgBottom: '#050b14',
            glowPrimary: '#38bdf8',
            glowSecondary: '#f59e0b',
            motif: 'aurora_waves',
            designNote: 'Serif hangat keemasan terkunci seragam 78px untuk pembacaan Alkitab yang teduh.',
          }
        : itemType === 'sermon' || itemType === 'announcement'
        ? {
            fontFamily: 'Montserrat',
            fontWeight: 700,
            maxFontSize: 80,
            textColor: '#FFFFFF',
            accentColor: '#BAE6FD',
            textEffect: 'none',
            textAlign: 'center',
            verticalAlign: 'middle',
            textShadow: true,
            textOutline: false,
            backgroundOverlayOpacity: 0.5,
            bgTop: '#090d1c',
            bgMid: '#161e38',
            bgBottom: '#060812',
            glowPrimary: '#6366f1',
            glowSecondary: '#38bdf8',
            motif: 'starlight_sanctuary',
            designNote: 'Tipografi bersih kontras tinggi terkunci seragam 80px untuk poin khotbah/warta.',
          }
        : lower.includes('salib') || lower.includes('darah') || lower.includes('korban')
        ? {
            fontFamily: 'Cinzel',
            fontWeight: 800,
            maxFontSize: 82,
            textColor: '#FEF3C7',
            accentColor: '#FDA4AF',
            textEffect: 'editorial_serif',
            textAlign: 'center',
            verticalAlign: 'middle',
            textShadow: true,
            textOutline: false,
            backgroundOverlayOpacity: 0.45,
            bgTop: '#160a1e',
            bgMid: '#2a1236',
            bgBottom: '#090611',
            glowPrimary: '#f59e0b',
            glowSecondary: '#a855f7',
            motif: 'cross_glow',
            designNote: 'Nuansa penyembahan khidmat ukuran tetap 82px dengan kilau salib keemasan.',
          }
        : {
            fontFamily: 'Montserrat',
            fontWeight: 800,
            maxFontSize: 84,
            textColor: '#FFFFFF',
            accentColor: '#FDE68A',
            textEffect: 'none',
            textAlign: 'center',
            verticalAlign: 'middle',
            textShadow: true,
            textOutline: true,
            backgroundOverlayOpacity: 0.42,
            bgTop: '#0a1428',
            bgMid: '#16254a',
            bgBottom: '#060913',
            glowPrimary: '#f59e0b',
            glowSecondary: '#38bdf8',
            motif: 'light_rays',
            designNote: 'Lirik pujian kontras tinggi terkunci seragam 84px agar tidak berubah-ubah antar slide.',
          };

    let offlineFallback = false;
    const ai = getGeminiClient();

    if (!ai) {
      offlineFallback = true;
    } else {
      try {
        const activeModel = getActiveGeminiModel(db);
        const response = await withTimeout(
          ai.models.generateContent({
            model: activeModel,
            contents: `Anda adalah Art Director EasyWorship gereja.
Analisis judul dan teks berikut, lalu tentukan gaya tipografi dengan ukuran font TETAP & SERAGAM di semua slide (antara 74px sampai 92px agar baris pendek dan baris panjang tampil konsisten, tidak tiba-tiba mengecil/membesar) serta palet latar 16:9 gelap yang serasi.
fontFamily HARUS salah satu dari: ${ALLOWED_FONTS.join(', ')}.
textEffect HARUS salah satu dari: ${ALLOWED_EFFECTS.join(', ')}.
motif HARUS salah satu dari: light_rays, aurora_waves, starlight_sanctuary, golden_horizon, cross_glow.
Tipe item: ${String(itemType)}
Judul: ${String(title)}
Isi: ${sample.slice(0, 600)}`,
            config: {
              ...buildLowThinkingConfig(activeModel),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  fontFamily: { type: Type.STRING },
                  fontWeight: { type: Type.NUMBER },
                  maxFontSize: { type: Type.NUMBER },
                  textColor: { type: Type.STRING },
                  accentColor: { type: Type.STRING },
                  textEffect: { type: Type.STRING },
                  textAlign: { type: Type.STRING },
                  verticalAlign: { type: Type.STRING },
                  textShadow: { type: Type.BOOLEAN },
                  textOutline: { type: Type.BOOLEAN },
                  backgroundOverlayOpacity: { type: Type.NUMBER },
                  bgTop: { type: Type.STRING },
                  bgMid: { type: Type.STRING },
                  bgBottom: { type: Type.STRING },
                  glowPrimary: { type: Type.STRING },
                  glowSecondary: { type: Type.STRING },
                  motif: { type: Type.STRING },
                  designNote: { type: Type.STRING },
                },
              },
            },
          }),
          8000,
          'Gemini auto-style timeout'
        );
        const p = safeJsonParse<Partial<StyleResult>>(response.text, {});
        const validMotifs = ['light_rays', 'aurora_waves', 'starlight_sanctuary', 'golden_horizon', 'cross_glow'] as const;
        style = {
          fontFamily: p.fontFamily && ALLOWED_FONTS.includes(p.fontFamily) ? p.fontFamily : style.fontFamily,
          fontWeight: [500, 600, 700, 800, 900].includes(Number(p.fontWeight)) ? Number(p.fontWeight) : style.fontWeight,
          maxFontSize: Math.min(94, Math.max(72, Number(p.maxFontSize) || style.maxFontSize)),
          textColor: sanitizeHexColor(p.textColor, style.textColor),
          accentColor: sanitizeHexColor(p.accentColor, style.accentColor),
          textEffect: ALLOWED_EFFECTS.includes(p.textEffect as (typeof ALLOWED_EFFECTS)[number])
            ? (p.textEffect as (typeof ALLOWED_EFFECTS)[number])
            : style.textEffect,
          textAlign: p.textAlign === 'left' || p.textAlign === 'right' ? p.textAlign : 'center',
          verticalAlign: p.verticalAlign === 'top' || p.verticalAlign === 'bottom' ? p.verticalAlign : 'middle',
          textShadow: p.textShadow !== undefined ? Boolean(p.textShadow) : true,
          textOutline: p.textOutline !== undefined ? Boolean(p.textOutline) : style.textOutline,
          backgroundOverlayOpacity: Math.min(0.7, Math.max(0.2, Number(p.backgroundOverlayOpacity) || style.backgroundOverlayOpacity)),
          bgTop: sanitizeHexColor(p.bgTop, style.bgTop),
          bgMid: sanitizeHexColor(p.bgMid, style.bgMid),
          bgBottom: sanitizeHexColor(p.bgBottom, style.bgBottom),
          glowPrimary: sanitizeHexColor(p.glowPrimary, style.glowPrimary),
          glowSecondary: sanitizeHexColor(p.glowSecondary, style.glowSecondary),
          motif: validMotifs.includes(p.motif as (typeof validMotifs)[number])
            ? (p.motif as (typeof validMotifs)[number])
            : style.motif,
          designNote:
            p.designNote ||
            `Font "${p.fontFamily || style.fontFamily}" ukuran tetap ${Math.min(94, Math.max(72, Number(p.maxFontSize) || style.maxFontSize))}px dikunci otomatis oleh Google AI.`,
        };
      } catch {
        offlineFallback = true;
      }
    }

    const svgContent = buildSanctuarySvg(style);
    const filename = `ai_style_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.svg`;
    const savedPath = path.join(generatedDir, filename);
    fs.writeFileSync(savedPath, svgContent, 'utf-8');
    const savedUrl = `/generated/${filename}`;

    const id = `media-ai-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO media_items (id, title, category, media_type, file_path, url, mime_type, file_size, duration_sec, thumbnail_url, is_favorite, folder, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      `AI Tema: ${String(title || 'Ibadah').slice(0, 42)}`,
      'Generated AI Media',
      'image',
      savedPath,
      savedUrl,
      'image/svg+xml',
      Buffer.byteLength(svgContent, 'utf-8'),
      0,
      savedUrl,
      0,
      'AI Auto-Style',
      JSON.stringify({ title, itemType, ...style }),
      now
    );

    res.json({
      offlineFallback,
      backgroundUrl: savedUrl,
      designNote: style.designNote,
      typography: {
        fontFamily: style.fontFamily,
        fontWeight: style.fontWeight,
        maxFontSize: style.maxFontSize,
        manualFontSize: style.maxFontSize,
        lockFontSize: true,
        textColor: style.textColor,
        accentColor: style.accentColor,
        textEffect: style.textEffect,
        textAlign: style.textAlign,
        verticalAlign: style.verticalAlign,
        textShadow: style.textShadow,
        textOutline: style.textOutline,
        textGlow: false,
        textGlowIntensity: 0,
        backgroundOverlayOpacity: style.backgroundOverlayOpacity,
      },
    });
  });

  // ==================== FREE GOOGLE AI: REFINE THEME TYPOGRAPHY & UNIFORM FONT LOCK ====================
  router.post('/refine-theme-typography', async (req, res) => {
    const {
      name = 'Tema Ibadah',
      description = '',
      sampleText = '',
      backgroundType = 'motion',
      motionPreset = 'fire_rays',
      currentTypography = {},
    } = req.body ?? {};

    const ALLOWED_FONTS = [
      'Plus Jakarta Sans',
      'Montserrat',
      'Bebas Neue',
      'Anton',
      'Permanent Marker',
      'Cinzel',
      'Playfair Display',
      'Cormorant Garamond',
      'Oswald',
      'Poppins',
      'DM Sans',
      'Outfit',
      'Merriweather',
      'Lato',
      'Dancing Script',
      'Georgia',
      'Arial',
    ];

    const ALLOWED_EFFECTS = [
      'none',
      'brush_dual',
      'outline_crisp_ink',
      'double_rule',
      'square_frame',
      'mixed_serif_italic',
      'strip_bars',
      'editorial_serif',
    ] as const;

    const presetKey = String(motionPreset || '');
    let fallbackResult = {
      fontFamily: String(currentTypography?.fontFamily || 'Montserrat'),
      fontWeight: 800,
      fixedFontSize: 84,
      textColor: '#FFFFFF',
      accentColor: '#FDE68A',
      outlineColor: '#000000',
      textEffect: (currentTypography?.textEffect || 'none') as (typeof ALLOWED_EFFECTS)[number],
      textShadow: true,
      textOutline: false,
      backgroundOverlayOpacity: 0.2,
      letterSpacingEm: 0.03,
      designNote: 'Ukuran font seragam 84px terkunci di semua slide agar ibadah tidak terganggu perubahan ukuran mendadak.',
    };

    if (presetKey === 'paint_crimson') {
      fallbackResult = {
        ...fallbackResult,
        fontFamily: 'Permanent Marker',
        fontWeight: 700,
        fixedFontSize: 86,
        textColor: '#FFFFFF',
        accentColor: '#F43F5E',
        textEffect: 'brush_dual',
        backgroundOverlayOpacity: 0.16,
        designNote: 'Tema 1 disempurnakan: font Permanent Marker 86px terkunci dengan aksen kuas dwi-warna.',
      };
    } else if (presetKey === 'neon_midnight') {
      fallbackResult = {
        ...fallbackResult,
        fontFamily: 'Anton',
        fontWeight: 800,
        fixedFontSize: 88,
        textColor: '#FFFFFF',
        accentColor: '#38BDF8',
        outlineColor: '#091E54',
        textEffect: 'outline_crisp_ink',
        textOutline: true,
        backgroundOverlayOpacity: 0.14,
        letterSpacingEm: 0.05,
        designNote: 'Tema 2 disempurnakan: font Anton 88px terkunci dengan garis tepi biru-navy bersih tanpa glow.',
      };
    } else if (presetKey === 'bokeh_teal') {
      fallbackResult = {
        ...fallbackResult,
        fontFamily: 'Montserrat',
        fontWeight: 800,
        fixedFontSize: 78,
        textColor: '#FFFFFF',
        accentColor: '#99F6E4',
        textEffect: 'square_frame',
        backgroundOverlayOpacity: 0.18,
        letterSpacingEm: 0.07,
        designNote: 'Tema 3B disempurnakan: Montserrat 78px terkunci rapi di dalam bingkai kotak.',
      };
    } else if (presetKey === 'bokeh_amber') {
      fallbackResult = {
        ...fallbackResult,
        fontFamily: 'Poppins',
        fontWeight: 700,
        fixedFontSize: 76,
        textColor: '#FFFFFF',
        accentColor: '#FDE68A',
        textEffect: 'strip_bars',
        backgroundOverlayOpacity: 0.16,
        letterSpacingEm: 0.06,
        designNote: 'Tema 3D disempurnakan: Poppins 76px terkunci seragam dengan pita gelap per baris.',
      };
    } else if (presetKey === 'bokeh_violet') {
      fallbackResult = {
        ...fallbackResult,
        fontFamily: 'Montserrat',
        fontWeight: 700,
        fixedFontSize: 80,
        textColor: '#FFFFFF',
        accentColor: '#F5D0FE',
        textEffect: 'double_rule',
        backgroundOverlayOpacity: 0.18,
        letterSpacingEm: 0.07,
        designNote: 'Tema 3A disempurnakan: Montserrat 80px terkunci seragam dengan garis atas-bawah.',
      };
    } else if (presetKey === 'ruby_shards') {
      fallbackResult = {
        ...fallbackResult,
        fontFamily: 'Cinzel',
        fontWeight: 800,
        fixedFontSize: 82,
        textColor: '#FFFFFF',
        accentColor: '#FDA4AF',
        textEffect: 'editorial_serif',
        backgroundOverlayOpacity: 0.14,
        letterSpacingEm: 0.04,
        designNote: 'Tema 4 disempurnakan: Cinzel editorial 82px terkunci seragam di atas kristal rubi.',
      };
    }

    const buildOfflineRefinePayload = () => ({
      offlineFallback: true,
      designNote: fallbackResult.designNote,
      typography: {
        fontFamily: fallbackResult.fontFamily,
        fontWeight: fallbackResult.fontWeight,
        maxFontSize: fallbackResult.fixedFontSize,
        manualFontSize: fallbackResult.fixedFontSize,
        lockFontSize: true,
        textColor: fallbackResult.textColor,
        accentColor: fallbackResult.accentColor,
        outlineColor: fallbackResult.outlineColor,
        textEffect: fallbackResult.textEffect,
        textShadow: fallbackResult.textShadow,
        textOutline: fallbackResult.textOutline,
        textGlow: false,
        textGlowIntensity: 0,
        backgroundOverlayOpacity: fallbackResult.backgroundOverlayOpacity,
        letterSpacingEm: fallbackResult.letterSpacingEm,
        motionLyricStyle: 'standard',
      },
    });

    const ai = getGeminiClient();
    if (!ai) {
      res.json(buildOfflineRefinePayload());
      return;
    }

    try {
      const activeModel = getActiveGeminiModel(db);
      const response = await withTimeout(
        ai.models.generateContent({
          model: activeModel,
          contents: `Anda adalah spesialis tipografi proyektor gereja EasyWorship.
Sempurnakan pengaturan tipografi tema berikut agar ukuran font KONSISTEN & TETAP (74–90px) di seluruh slide (baris pendek maupun baris panjang tetap berukuran sama dan terbungkus rapi, tidak mendadak mengecil atau membesar) serta pilih font dan efek teks yang serasi dengan latarnya.
fontFamily HARUS salah satu dari: ${ALLOWED_FONTS.join(', ')}.
textEffect HARUS salah satu dari: ${ALLOWED_EFFECTS.join(', ')}.
Nama tema: ${String(name)}
Deskripsi: ${String(description)}
Tipe latar: ${String(backgroundType)} (${String(motionPreset)})
Contoh lirik: ${String(sampleText).slice(0, 400)}`,
          config: {
            ...buildLowThinkingConfig(activeModel),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                fontFamily: { type: Type.STRING },
                fontWeight: { type: Type.NUMBER },
                fixedFontSize: { type: Type.NUMBER },
                textColor: { type: Type.STRING },
                accentColor: { type: Type.STRING },
                outlineColor: { type: Type.STRING },
                textEffect: { type: Type.STRING },
                textShadow: { type: Type.BOOLEAN },
                textOutline: { type: Type.BOOLEAN },
                backgroundOverlayOpacity: { type: Type.NUMBER },
                letterSpacingEm: { type: Type.NUMBER },
                designNote: { type: Type.STRING },
              },
            },
          },
        }),
        8000,
        'Gemini refine-theme-typography timeout'
      );

      const parsed = safeJsonParse<Partial<typeof fallbackResult>>(response.text, {});
      const desiredBaseSize = Number(currentTypography?.manualFontSize || currentTypography?.maxFontSize) || fallbackResult.fixedFontSize;
      const chosenFont =
        parsed.fontFamily && ALLOWED_FONTS.includes(parsed.fontFamily)
          ? parsed.fontFamily
          : fallbackResult.fontFamily;
      const parsedSize = Number(parsed.fixedFontSize);
      const chosenSize = Math.min(200, Math.max(36, Math.round(parsedSize && parsedSize >= 36 ? parsedSize : desiredBaseSize)));
      const chosenEffect = ALLOWED_EFFECTS.includes(parsed.textEffect as (typeof ALLOWED_EFFECTS)[number])
        ? (parsed.textEffect as (typeof ALLOWED_EFFECTS)[number])
        : fallbackResult.textEffect;

      res.json({
        offlineFallback: false,
        designNote:
          parsed.designNote ||
          `Google AI mengunci font ${chosenFont} (${chosenSize}px seragam) dengan gaya ${chosenEffect}.`,
        typography: {
          fontFamily: chosenFont,
          fontWeight: [500, 600, 700, 800, 900].includes(Number(parsed.fontWeight))
            ? Number(parsed.fontWeight)
            : fallbackResult.fontWeight,
          maxFontSize: chosenSize,
          manualFontSize: chosenSize,
          lockFontSize: true,
          textColor: sanitizeHexColor(parsed.textColor, fallbackResult.textColor),
          accentColor: sanitizeHexColor(parsed.accentColor, fallbackResult.accentColor),
          outlineColor: sanitizeHexColor(parsed.outlineColor, fallbackResult.outlineColor),
          textEffect: chosenEffect,
          textShadow: parsed.textShadow !== undefined ? Boolean(parsed.textShadow) : true,
          textOutline: parsed.textOutline !== undefined ? Boolean(parsed.textOutline) : fallbackResult.textOutline,
          textGlow: false,
          textGlowIntensity: 0,
          backgroundOverlayOpacity: Math.min(
            0.7,
            Math.max(0.1, Number(parsed.backgroundOverlayOpacity) || fallbackResult.backgroundOverlayOpacity)
          ),
          letterSpacingEm: Math.min(0.15, Math.max(0, Number(parsed.letterSpacingEm ?? fallbackResult.letterSpacingEm))),
          motionLyricStyle: 'standard',
        },
      });
    } catch {
      res.json(buildOfflineRefinePayload());
    }
  });

  // ==================== GOOGLE AI STUDIO: CREATE WORSHIP THEME FROM REFERENCE IMAGE ====================
  router.post('/theme-from-image', async (req, res) => {
    const {
      imageBase64 = '',
      mimeType = 'image/png',
      prompt = '',
      mood = 'auto',
      backdropMode = 'motion_ai',
      userEmail = '',
      userName = '',
    } = req.body ?? {};

    const cleanEmail = String(userEmail || 'lokal@gendev-worship.local').trim();
    const verifiedUserName = String(userName || 'Operator').trim();

    const rawInputStr = String(imageBase64 || '').trim();
    const dataUrlMatch = rawInputStr.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    const cleanMimeRaw = (dataUrlMatch?.[1] || String(mimeType || 'image/png')).trim().toLowerCase();
    const normalizedMime = cleanMimeRaw === 'image/jpg' ? 'image/jpeg' : cleanMimeRaw;
    const rawB64 = (dataUrlMatch?.[2] || rawInputStr).replace(/\s+/g, '');

    if (!rawB64) {
      res.status(400).json({ error: 'Gambar referensi wajib dilampirkan terlebih dahulu.' });
      return;
    }

    const ALLOWED_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
    if (!ALLOWED_MIMES.has(normalizedMime)) {
      res.status(400).json({ error: 'Format gambar harus PNG, JPG/JPEG, WEBP, atau GIF.' });
      return;
    }

    const imgBuffer = Buffer.from(rawB64, 'base64');
    if (imgBuffer.length === 0 || imgBuffer.length > 10 * 1024 * 1024) {
      res.status(400).json({ error: 'Ukuran gambar referensi tidak valid atau melebihi batas 10 MB.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Layanan Google AI Studio belum aktif di server (GEMINI_API_KEY belum terkonfigurasi). Hubungi admin atau pasang GEMINI_API_KEY.',
      });
      return;
    }

    const hexToRgba = (hex: string, alpha: number): string => {
      const clean = sanitizeHexColor(hex, '#090D1F').slice(1);
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    };

    const ALLOWED_FONTS = [
      'Plus Jakarta Sans',
      'Montserrat',
      'Sora',
      'Space Grotesk',
      'Syne',
      'Barlow Condensed',
      'Bebas Neue',
      'Anton',
      'Permanent Marker',
      'Cinzel',
      'Playfair Display',
      'Cormorant Garamond',
      'Oswald',
      'Poppins',
      'DM Sans',
      'Outfit',
      'Merriweather',
      'Lato',
      'Dancing Script',
      'Georgia',
      'Arial',
    ];
    const ALLOWED_EFFECTS = [
      'none',
      'duotone_clean',
      'outline_crisp_ink',
      'outline_echo',
      'gradient_aurora',
      'accent_left_bar',
      'cinematic_tracking',
      'brush_dual',
      'double_rule',
      'square_frame',
      'mixed_serif_italic',
      'strip_bars',
      'editorial_serif',
    ];
    const ALLOWED_ANIMATIONS = [
      'motion_lyric',
      'typewriter_wipe',
      'rise_rotate',
      'letter_expand',
      'elastic_pop',
      'drop_curtain',
      'split_converge',
      'zoom_punch',
      'fade_up',
      'slide_stagger',
      'fade',
      'none',
    ];
    const ALLOWED_MOTION_LAYOUTS = [
      'standard',
      'kinetic_hero',
      'editorial_stack',
      'spotlight_emphasis',
      'stanza_contrast',
    ];
    const ALLOWED_DISPLAY_MODES = [
      'single_line',
      'double_line',
      'two_words_progressive',
      'progressive',
      'paragraph',
    ];
    const ALLOWED_MOTION_PRESETS = [
      'paint_crimson',
      'neon_midnight',
      'bokeh_violet',
      'bokeh_teal',
      'bokeh_amber',
      'ruby_shards',
      'fire_rays',
      'golden_glory',
      'ocean_beams',
      'royal_aurora',
      'crimson_dawn',
      'emerald_mist',
      'midnight_gold_dust',
      'celestial_cyan',
      'velvet_wine',
      'arctic_silver',
      'amber_sunset',
      'obsidian_prism',
    ];
    const VALID_MOTIFS = [
      'light_rays',
      'aurora_waves',
      'starlight_sanctuary',
      'golden_horizon',
      'cross_glow',
    ] as const;

    const moodHintMap: Record<string, string> = {
      auto: 'Sesuaikan otomatis secara kreatif dengan suasana, warna, dan gaya visual pada gambar referensi.',
      praise_energetic:
        'Suasana pujian energik / youth praise: huruf tebal modern, kontras tinggi, animasi dinamis (mis. elastic_pop, zoom_punch, motion_lyric, atau split_converge).',
      worship_calm:
        'Suasana penyembahan tenang / doa: atmosfer teduh, cahaya lembut, animasi halus (mis. letter_expand, fade_up, atau drop_curtain).',
      minimalist_modern:
        'Suasana minimalis modern LED panggung: tipografi bersih elegan, efek double_rule / square_frame / accent_left_bar, animasi typewriter_wipe atau rise_rotate.',
      classic_serif:
        'Suasana katedral / klasik serif berwibawa: gunakan font serif (Cinzel / Playfair Display / Cormorant Garamond), efek editorial_serif atau double_rule.',
    };
    const moodInstruction = moodHintMap[String(mood)] || moodHintMap.auto;
    const chosenBackdropMode =
      backdropMode === 'svg_ai' || backdropMode === 'reference_image' ? backdropMode : 'motion_ai';

    const visionModel = getActiveGeminiModel(db);

    try {
      const response = await ai.models.generateContent({
        model: visionModel,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: normalizedMime,
                data: rawB64,
              },
            },
            {
              text: `Anda adalah Art Director & Motion Lyric Designer ahli untuk perangkat lunak presentasi gereja (seperti EasyWorship).
Pengguna (${verifiedUserName ? `${verifiedUserName} - ${cleanEmail}` : cleanEmail}) mengirimkan GAMBAR REFERENSI di atas untuk dibuatkan menjadi Tema & Gaya Motion Lyric proyektor gereja 16:9 yang siap pakai.

Instruksi pengguna tambahan: ${String(prompt || '').trim() || 'Buat tema Motion Lyric yang selaras, kontras tinggi, dan estetis sesuai gambar referensi.'}
Arah suasana: ${moodInstruction}
Mode latar target: ${chosenBackdropMode}

Analisalah gambar referensi (warna dominan gelap & terang, cahaya aksen, nuansa tipografi bila ada teks/mood visual, komposisi), lalu rancang spesifikasi tema lengkap dalam JSON dengan aturan KETAT:
1. Palet warna HEX 6-digit (#RRGGBB):
   - baseColorHex & midColorHex & darkCornerHex: warna latar bernuansa gambar referensi namun cukup teduh/gelap agar lirik proyektor terbaca sempurna.
   - glowPrimaryHex & glowSecondaryHex: warna cahaya/aksen cerah yang diambil langsung dari gambar referensi.
2. PilihclosestMotionPreset dari: ${ALLOWED_MOTION_PRESETS.join(', ')}.
3. Pilih motif dari: light_rays, aurora_waves, starlight_sanctuary, golden_horizon, cross_glow.
4. Tipografi & gaya Motion Lyric:
   - fontFamily HARUS persis salah satu dari: ${ALLOWED_FONTS.join(', ')}.
   - textEffect HARUS persis salah satu dari: ${ALLOWED_EFFECTS.join(', ')}.
   - motionLyricStyle HARUS persis salah satu dari: ${ALLOWED_MOTION_LAYOUTS.join(', ')}.
   - textAnimation HARUS persis salah satu dari: ${ALLOWED_ANIMATIONS.join(', ')}.
   - displayMode HARUS persis salah satu dari: ${ALLOWED_DISPLAY_MODES.join(', ')}.
   - fontSizePx antara 70 dan 98 (integer). fontWeight salah satu dari 500, 600, 700, 800, 900.
   - suggestedSampleText: 2 baris lirik rohani berbahasa Indonesia yang cocok dengan mood tema (dipisah dengan \\n).
   - themeName & description & designNote dalam Bahasa Indonesia yang jelas dan singkat.`,
            },
          ],
        },
        config: {
          ...buildLowThinkingConfig(visionModel),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              themeName: { type: Type.STRING },
              description: { type: Type.STRING },
              designNote: { type: Type.STRING },
              baseColorHex: { type: Type.STRING },
              midColorHex: { type: Type.STRING },
              darkCornerHex: { type: Type.STRING },
              glowPrimaryHex: { type: Type.STRING },
              glowSecondaryHex: { type: Type.STRING },
              closestMotionPreset: { type: Type.STRING },
              motif: { type: Type.STRING },
              fontFamily: { type: Type.STRING },
              fontWeight: { type: Type.NUMBER },
              fontSizePx: { type: Type.NUMBER },
              textColor: { type: Type.STRING },
              accentColor: { type: Type.STRING },
              outlineColor: { type: Type.STRING },
              uppercaseLyrics: { type: Type.BOOLEAN },
              textShadow: { type: Type.BOOLEAN },
              textOutline: { type: Type.BOOLEAN },
              displayMode: { type: Type.STRING },
              textEffect: { type: Type.STRING },
              motionLyricStyle: { type: Type.STRING },
              textAnimation: { type: Type.STRING },
              textAnimationSpeedMs: { type: Type.NUMBER },
              backgroundOverlayOpacity: { type: Type.NUMBER },
              textBackgroundOpacity: { type: Type.NUMBER },
              letterSpacingEm: { type: Type.NUMBER },
              suggestedSampleText: { type: Type.STRING },
            },
          },
        },
      });

      const parsed = safeJsonParse<Record<string, unknown>>(response.text, {});
      const baseColorHex = sanitizeHexColor(String(parsed.baseColorHex || ''), '#160B2E');
      const midColorHex = sanitizeHexColor(String(parsed.midColorHex || ''), '#0B112B');
      const darkCornerHex = sanitizeHexColor(String(parsed.darkCornerHex || ''), '#040610');
      const glowPrimaryHex = sanitizeHexColor(String(parsed.glowPrimaryHex || ''), '#F59E0B');
      const glowSecondaryHex = sanitizeHexColor(String(parsed.glowSecondaryHex || ''), '#38BDF8');

      const closestMotionPreset = ALLOWED_MOTION_PRESETS.includes(String(parsed.closestMotionPreset || ''))
        ? String(parsed.closestMotionPreset)
        : 'royal_aurora';

      const motif = VALID_MOTIFS.includes(parsed.motif as (typeof VALID_MOTIFS)[number])
        ? (parsed.motif as (typeof VALID_MOTIFS)[number])
        : 'light_rays';

      const fontFamily = ALLOWED_FONTS.includes(String(parsed.fontFamily || ''))
        ? String(parsed.fontFamily)
        : 'Montserrat';
      const fontWeight = [500, 600, 700, 800, 900].includes(Number(parsed.fontWeight))
        ? Number(parsed.fontWeight)
        : 800;
      const fontSizePx = Math.min(120, Math.max(60, Math.round(Number(parsed.fontSizePx) || 84)));
      const textEffect = ALLOWED_EFFECTS.includes(String(parsed.textEffect || ''))
        ? String(parsed.textEffect)
        : 'none';
      const motionLyricStyle = ALLOWED_MOTION_LAYOUTS.includes(String(parsed.motionLyricStyle || ''))
        ? String(parsed.motionLyricStyle)
        : 'kinetic_hero';
      const textAnimation = ALLOWED_ANIMATIONS.includes(String(parsed.textAnimation || ''))
        ? String(parsed.textAnimation)
        : 'motion_lyric';
      const displayMode = ALLOWED_DISPLAY_MODES.includes(String(parsed.displayMode || ''))
        ? String(parsed.displayMode)
        : 'double_line';

      const speedRaw = Number(parsed.textAnimationSpeedMs);
      const textAnimationSpeedMs = Number.isFinite(speedRaw)
        ? Math.min(1100, Math.max(300, Math.round(speedRaw)))
        : 520;
      const overlayRaw = Number(parsed.backgroundOverlayOpacity);
      const backgroundOverlayOpacity = Number.isFinite(overlayRaw)
        ? Math.min(0.65, Math.max(0.08, overlayRaw))
        : chosenBackdropMode === 'reference_image'
        ? 0.34
        : 0.18;
      const textBgRaw = Number(parsed.textBackgroundOpacity);
      const textBackgroundOpacity = Number.isFinite(textBgRaw) ? Math.min(0.6, Math.max(0, textBgRaw)) : 0;
      const letterRaw = Number(parsed.letterSpacingEm);
      const letterSpacingEm = Number.isFinite(letterRaw) ? Math.min(0.16, Math.max(0, letterRaw)) : 0.03;

      const themeTitle = String(parsed.themeName || '').trim().slice(0, 68) || 'Tema Motion AI';
      const themeDesc =
        String(parsed.description || '').trim().slice(0, 160) ||
        'Tema Motion Lyric dirancang otomatis oleh Google AI Studio dari gambar referensi.';
      const designNote =
        String(parsed.designNote || '').trim() ||
        `Google AI Studio merancang tema "${themeTitle}" (${fontFamily}, animasi ${textAnimation}) sesuai gambar referensi.`;
      const suggestedSampleText =
        String(parsed.suggestedSampleText || '').trim() || 'YESUS KAU\nTERANG DUNIA\nDI HIDUPKU';

      const customMotionPalette = {
        base: `radial-gradient(ellipse at 50% 44%, ${baseColorHex} 0%, ${midColorHex} 54%, ${darkCornerHex} 100%)`,
        glow1: `radial-gradient(circle at 22% 32%, ${hexToRgba(glowPrimaryHex, 0.62)}, transparent 56%)`,
        glow2: `radial-gradient(circle at 78% 72%, ${hexToRgba(glowSecondaryHex, 0.56)}, transparent 58%)`,
        ray: `repeating-linear-gradient(124deg, ${hexToRgba(glowPrimaryHex, 0.22)} 0%, transparent 8%, ${hexToRgba(glowSecondaryHex, 0.22)} 16%, transparent 24%)`,
        accent: `linear-gradient(118deg, transparent 24%, ${hexToRgba(glowPrimaryHex, 0.26)} 50%, transparent 76%)`,
      };

      let backgroundType: 'motion' | 'image' = 'motion';
      let backgroundUrl: string | undefined;

      if (chosenBackdropMode === 'svg_ai') {
        const svgContent = buildSanctuarySvg({
          bgTop: baseColorHex,
          bgMid: midColorHex,
          bgBottom: darkCornerHex,
          glowPrimary: glowPrimaryHex,
          glowSecondary: glowSecondaryHex,
          motif,
        });
        const filename = `ai_theme_svg_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.svg`;
        const savedPath = path.join(generatedDir, filename);
        fs.writeFileSync(savedPath, svgContent, 'utf-8');
        backgroundUrl = `/generated/${filename}`;
        backgroundType = 'image';

        const mediaId = `media-theme-${crypto.randomUUID().slice(0, 8)}`;
        db.prepare(
          `INSERT INTO media_items (id, title, category, media_type, file_path, url, mime_type, file_size, duration_sec, thumbnail_url, is_favorite, folder, metadata_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          mediaId,
          themeTitle,
          'Generated AI Media',
          'image',
          savedPath,
          backgroundUrl,
          'image/svg+xml',
          Buffer.byteLength(svgContent, 'utf-8'),
          0,
          backgroundUrl,
          0,
          'AI Theme',
          JSON.stringify({ themeTitle, motif, userEmail: cleanEmail, model: visionModel }),
          new Date().toISOString()
        );
      } else if (chosenBackdropMode === 'reference_image') {
        const srcExt =
          normalizedMime === 'image/jpeg'
            ? 'jpg'
            : normalizedMime === 'image/webp'
            ? 'webp'
            : normalizedMime === 'image/gif'
            ? 'gif'
            : 'png';
        let finalBuf: Buffer = imgBuffer;
        let finalExt = srcExt;
        let finalMime = normalizedMime;
        try {
          finalBuf = await convertImageBufferToWebp(imgBuffer, srcExt);
          finalExt = 'webp';
          finalMime = 'image/webp';
        } catch {
          // Keep original encoded buffer if ffmpeg transcoding is not available
        }
        const filename = `ai_theme_ref_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.${finalExt}`;
        const savedPath = path.join(generatedDir, filename);
        fs.writeFileSync(savedPath, finalBuf);
        backgroundUrl = `/generated/${filename}`;
        backgroundType = 'image';

        const mediaId = `media-theme-ref-${crypto.randomUUID().slice(0, 8)}`;
        db.prepare(
          `INSERT INTO media_items (id, title, category, media_type, file_path, url, mime_type, file_size, duration_sec, thumbnail_url, is_favorite, folder, metadata_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          mediaId,
          `${themeTitle} (Referensi)`,
          'Generated AI Media',
          'image',
          savedPath,
          backgroundUrl,
          finalMime,
          finalBuf.length,
          0,
          backgroundUrl,
          0,
          'AI Theme',
          JSON.stringify({ themeTitle, userEmail: cleanEmail, model: visionModel }),
          new Date().toISOString()
        );
      }

      const now = new Date().toISOString();
      const themePayload = {
        id: `theme-ai-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        name: themeTitle,
        description: themeDesc,
        isBuiltIn: false,
        backgroundType,
        motionPreset: backgroundType === 'motion' ? closestMotionPreset : 'none',
        customMotionPalette: backgroundType === 'motion' ? customMotionPalette : undefined,
        backgroundUrl,
        backgroundColor: darkCornerHex,
        createdByEmail: cleanEmail,
        createdAt: now,
        updatedAt: now,
        typography: {
          fontFamily,
          fontWeight,
          maxFontSize: fontSizePx,
          minFontSize: Math.max(40, Math.round(fontSizePx * 0.56)),
          manualFontSize: fontSizePx,
          lockFontSize: true,
          autoFitFullScreen: false,
          autoFitScope: 'stanza',
          textColor: sanitizeHexColor(String(parsed.textColor || ''), '#FFFFFF'),
          accentColor: sanitizeHexColor(String(parsed.accentColor || ''), glowPrimaryHex),
          outlineColor: sanitizeHexColor(String(parsed.outlineColor || ''), '#000000'),
          textAlign: 'center',
          verticalAlign: 'middle',
          textShadow: parsed.textShadow !== undefined ? Boolean(parsed.textShadow) : true,
          textOutline: Boolean(parsed.textOutline),
          textGlow: false,
          textGlowIntensity: 0,
          textBackgroundOpacity,
          backgroundOverlayOpacity,
          safeAreaPaddingPct: 6,
          displayMode,
          longTextPolicy: 'shrink_then_split',
          uppercaseLyrics: parsed.uppercaseLyrics !== undefined ? Boolean(parsed.uppercaseLyrics) : true,
          transition: 'fade',
          transitionDurationMs: 320,
          textAnimation,
          textAnimationSpeedMs,
          motionLyricStyle,
          textEffect,
          letterSpacingEm,
        },
      };

      res.status(201).json({
        theme: themePayload,
        designNote,
        extractedPalette: [baseColorHex, midColorHex, darkCornerHex, glowPrimaryHex, glowSecondaryHex],
        suggestedSampleText,
        activeModel: visionModel,
        accountEmail: cleanEmail,
      });
    } catch (err) {
      const { status, message, requiresPaidKey } = formatAiError(err);
      res.status(status).json({ error: message, requiresPaidKey });
    }
  });

  // ==================== FREE GOOGLE AI: UNIFIED EASYWORSHIP QUICK COMMAND ====================
  router.post('/quick-command', async (req, res) => {
    const { prompt = '' } = req.body ?? {};
    const query = String(prompt || '').trim();
    if (!query) {
      res.status(400).json({ error: 'Ketik perintah untuk Google AI terlebih dahulu.' });
      return;
    }

    // 1. Check if the operator directly mentioned a Bible reference (single verse, range, chapter, or multi-chapter like "Yohanes pasal 1-10")
    const parsedRef = parseIndonesianBibleVoiceQuery(query);
    if (parsedRef.intent === 'reference' && parsedRef.bookName && parsedRef.chapter) {
      const { rows: refRows } = await resolveBibleReferenceFromDbOrApi(db, parsedRef, 'tb-id');

      if (refRows.length > 0) {
        const refLabel = formatParsedBibleRef(parsedRef);
        const verCode = refRows[0].version_code || 'TB';
        res.json({
          offlineFallback: false,
          actionType: 'slides',
          itemType: 'bible',
          title: `${refLabel} (${verCode})`,
          summary: `${refLabel} (${verCode}) terverifikasi — ${refRows.length} slide ayat siap tayang.`,
          backgroundUrl: '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg',
          slides: refRows.map((r, i) => ({
            id: `qc-bible-${r.chapter}-${r.verse}-${i}-${Date.now()}`,
            label: `${r.book_name} ${r.chapter}:${r.verse}`,
            sectionType: 'scripture',
            text: `${r.verse}. ${r.text}`,
            lines: [r.text],
            reference: `${r.book_name} ${r.chapter}:${r.verse}`,
            bibleVersion: r.version_code || 'TB',
          })),
        });
        return;
      }
    }

    const buildOfflineQuickCommandPayload = () => {
      const lines = query
        .split(/[\n;.]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      return {
        offlineFallback: true,
        actionType: 'slides',
        itemType: 'announcement',
        title: lines[0]?.slice(0, 48) || 'Slide Cepat',
        summary: 'Mode offline aktif: perintah diubah langsung menjadi slide siap tayang.',
        backgroundUrl: '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
        slides: lines.map((ln, idx) => ({
          id: `qc-off-${idx}-${Date.now()}`,
          label: `Slide ${idx + 1}`,
          sectionType: 'announcement',
          text: ln,
          lines: [ln],
        })),
      };
    };

    const ai = getGeminiClient();
    if (!ai) {
      res.json(buildOfflineQuickCommandPayload());
      return;
    }

    try {
      const activeModel = getActiveGeminiModel(db);
      const response = await withTimeout(
        ai.models.generateContent({
          model: activeModel,
          contents: `Anda adalah asisten operator multimedia gereja EasyWorship (GENDEV WORSHIPME).
Operator mengetik perintah cepat: "${query}".
Hasilkan rangkaian slide siap tayang proyektor gereja dalam Bahasa Indonesia yang rapi, singkat, dan penuh hormat (maksimal 2-3 baris per slide).
Jika perintah menyebut atau cocok dengan referensi ayat Alkitab, cantumkan referensinya di field "bibleRef" (mis. "Yohanes 3:16" atau "Mazmur 23:1-3") agar sistem mengambil teks Alkitab Terjemahan Baru resmi dari database.
Jika perintah meminta pengumuman/alert singkat, isi juga "shortAlert" (maks 85 karakter).`,
          config: {
            ...buildLowThinkingConfig(activeModel),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                itemType: {
                  type: Type.STRING,
                  description: 'Salah satu dari: sermon, announcement, bible, song',
                },
                title: { type: Type.STRING },
                summary: { type: Type.STRING },
                shortAlert: { type: Type.STRING },
                slides: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING },
                      text: { type: Type.STRING },
                      bibleRef: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        }),
        8000,
        'Gemini quick-command timeout'
      );

      const parsed = safeJsonParse<{
        itemType?: 'sermon' | 'announcement' | 'bible' | 'song';
        title?: string;
        summary?: string;
        shortAlert?: string;
        slides?: Array<{ label?: string; text?: string; bibleRef?: string }>;
      }>(response.text, {});

      const builtSlides = [];
      for (let i = 0; i < (parsed.slides?.length || 0); i++) {
        const sl = parsed.slides![i];
        const ref = sl.bibleRef?.trim();
        let text = String(sl.text || '').trim();
        if (ref) {
          const rParsed = parseIndonesianBibleVoiceQuery(ref);
          if (rParsed.intent === 'reference' && rParsed.bookName && rParsed.chapter) {
            const { rows: vRows } = await resolveBibleReferenceFromDbOrApi(db, rParsed, 'tb-id');
            if (vRows.length > 0) {
              if (parsed.itemType === 'bible' && vRows.length > 1) {
                for (let j = 0; j < vRows.length; j++) {
                  const vr = vRows[j];
                  builtSlides.push({
                    id: `qc-ai-${i}-${j}-${Date.now()}`,
                    label: `${vr.book_name} ${vr.chapter}:${vr.verse}`,
                    sectionType: 'scripture',
                    text: `${vr.verse}. ${vr.text}`,
                    lines: [vr.text],
                    reference: `${vr.book_name} ${vr.chapter}:${vr.verse}`,
                    bibleVersion: vr.version_code || 'TB',
                  });
                }
                continue;
              }
              text = vRows.map((v) => `${v.verse}. ${v.text}`).join(' ');
            }
          }
        }
        if (text) {
          builtSlides.push({
            id: `qc-ai-${i}-${Date.now()}`,
            label: String(sl.label || `Slide ${i + 1}`),
            sectionType: ref ? 'scripture' : parsed.itemType === 'sermon' ? 'sermon' : 'announcement',
            text,
            lines: text.split('\n').filter(Boolean),
            reference: ref || undefined,
            bibleVersion: ref ? 'TB' : undefined,
          });
        }
      }

      const finalSlides =
        builtSlides.length > 0
          ? builtSlides
          : [
              {
                id: `qc-fallback-${Date.now()}`,
                label: 'Slide 1',
                sectionType: 'announcement',
                text: query,
                lines: [query],
              },
            ];

      res.json({
        offlineFallback: false,
        actionType: 'slides',
        itemType: parsed.itemType || 'sermon',
        title: parsed.title || query.slice(0, 48),
        summary: parsed.summary || 'Slide berhasil disiapkan oleh Google AI.',
        shortAlert: parsed.shortAlert?.trim() || undefined,
        backgroundUrl:
          parsed.itemType === 'bible'
            ? '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg'
            : '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
        slides: finalSlides,
      });
    } catch {
      res.json(buildOfflineQuickCommandPayload());
    }
  });

  // ==================== UNIFIED CHATBOT AI (ALL-IN-ONE WORSHIP & GENERAL ASSISTANT) ====================
  type ChatIntent = 'lyrics' | 'bible' | 'sermon' | 'announcement' | 'backdrop' | 'general';

  interface ParsedChatContext {
    rawMessage: string;
    lower: string;
    versionId: string;
    userEmail: string;
    userName: string;
    safeHistory: Array<{ role: 'user' | 'assistant'; text: string }>;
    activeModel: string;
    ai: GoogleGenAI | null;
    parsedBible: ReturnType<typeof parseIndonesianBibleVoiceQuery>;
    intent: ChatIntent;
  }

  function buildChatContext(
    req: express.Request
  ): { error?: string; ctx?: ParsedChatContext } {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawMessage = String(body.message || '').trim().slice(0, 4000);
    if (!rawMessage) {
      return { error: 'Pesan tidak boleh kosong.' };
    }

    const allowedModes = new Set(['auto', 'lyrics', 'bible', 'sermon', 'announcement', 'backdrop', 'general']);
    const requestedMode = allowedModes.has(String(body.mode || 'auto'))
      ? (String(body.mode || 'auto') as 'auto' | ChatIntent)
      : 'auto';

    const versionId = String(body.versionId || 'tb-id').trim() || 'tb-id';
    const rawHistory = Array.isArray(body.history) ? body.history : [];
    const safeHistory: Array<{ role: 'user' | 'assistant'; text: string }> = rawHistory
      .slice(-10)
      .map((item: unknown): { role: 'user' | 'assistant'; text: string } => {
        const obj = (item && typeof item === 'object' ? item : {}) as { role?: unknown; text?: unknown };
        const role: 'user' | 'assistant' = obj.role === 'assistant' ? 'assistant' : 'user';
        const text = String(obj.text || '').trim().slice(0, 1200);
        return { role, text };
      })
      .filter((h) => h.text.length > 0);

    const requestedModel = String(body.model || '').trim().replace(/^models\//, '');
    const activeModel =
      requestedModel && isAllowedGeminiModel(requestedModel)
        ? requestedModel
        : getActiveGeminiModel(db);
    const ai = getGeminiClient();
    const lower = rawMessage.toLowerCase();

    const parsedBible = parseIndonesianBibleVoiceQuery(rawMessage);
    let intent: ChatIntent = requestedMode === 'auto' ? 'general' : requestedMode;

    const hasExplicitLyricsAsk =
      /\b(?:cari(?:kan)?\s+lirik|lirik\s+lagu|cari(?:kan)?\s+lagu|tampilkan\s+lirik)\b/i.test(lower) ||
      /^(?:lirik|lyrics)\s+\S+/i.test(lower);
    const hasExplicitBibleRef = Boolean(
      parsedBible.intent === 'reference' && parsedBible.bookName && parsedBible.chapter
    );

    if (requestedMode === 'auto') {
      if (
        hasExplicitLyricsAsk ||
        /\b(lirik|lyrics|cari\s+lagu|carikan\s+lagu|lagu\s+rohani|lagu\s+pujian|lagu\s+penyembahan|kidung|nyanyian)\b/i.test(
          lower
        )
      ) {
        intent = 'lyrics';
      } else if (
        hasExplicitBibleRef ||
        /\b(ayat|alkitab|firman|kitab|pasal|bible|scripture)\b/i.test(lower)
      ) {
        intent = 'bible';
      } else if (/\b(latar\s+belakang|desain\s+latar|background|backdrop|wallpaper\s+ibadah)\b/i.test(lower)) {
        intent = 'backdrop';
      } else if (/\b(warta\s+jemaat|pengumuman\s+gereja|live\s+alert|alert\s+proyektor)\b/i.test(lower)) {
        intent = 'announcement';
      } else if (/\b(slide\s+khotbah|buat(?:kan)?\s+slide|poin\s+khotbah|catatan\s+khotbah)\b/i.test(lower)) {
        intent = 'sermon';
      } else {
        intent = 'general';
      }
    } else if (requestedMode === 'general') {
      if (hasExplicitLyricsAsk) intent = 'lyrics';
      else if (hasExplicitBibleRef) intent = 'bible';
    }

    return {
      ctx: {
        rawMessage,
        lower,
        versionId,
        userEmail: String(body.userEmail || 'lokal@gendev-worship.local').trim(),
        userName: String(body.userName || 'Operator').trim(),
        safeHistory,
        activeModel,
        ai,
        parsedBible,
        intent,
      },
    };
  }

  function buildGeneralChatRequest(ctx: ParsedChatContext) {
    const contents = [
      ...ctx.safeHistory.map((h) => ({
        role: (h.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
        parts: [{ text: h.text }],
      })),
      { role: 'user' as const, parts: [{ text: ctx.rawMessage }] },
    ];
    const systemInstruction =
      `Anda adalah Chatbot AI Google Gemini di dalam aplikasi presentasi gereja GENDEV WORSHIPME (seperti EasyWorship). ` +
      `Jawablah dalam Bahasa Indonesia yang hangat, cepat, ringkas, akurat, dan langsung ke inti pertanyaan. ` +
      `Anda dapat membantu tanya-jawab umum, menyusun liturgi ibadah, renungan, ide pujian, tips multimedia proyektor, terjemahan, dan pertanyaan Alkitab. ` +
      `Jika pengguna ingin menayangkan lirik atau ayat, ingatkan bahwa mereka bisa mengetik "lirik <judul>" atau referensi seperti "maz 1 1-10".`;
    return { contents, systemInstruction };
  }

  async function resolveStructuredIntent(ctx: ParsedChatContext): Promise<Record<string, unknown> | null> {
    const { rawMessage, lower, versionId, userEmail, activeModel, ai, parsedBible, intent } = ctx;

    // ---------- INTENT 1: MULTI-SOURCE SONG LYRICS SEARCH ----------
    if (intent === 'lyrics') {
      const searchResult = await searchLyricsAcrossAllSources({
        db,
        query: rawMessage,
        ai,
        activeModel,
        includeGoogleAi: true,
      });

      if (searchResult && searchResult.candidates.length > 0) {
        const sourceSummary = searchResult.candidates.map((c) => c.sourceName).join(', ');
        return {
          reply: `Lirik "${searchResult.title}" ditemukan dari ${searchResult.candidates.length} sumber (${sourceSummary}). Anda bebas memilih sumber mana yang ingin dipakai di bawah untuk Preview, Go Live, Schedule, atau Simpan.`,
          intent: 'lyrics',
          offlineFallback: searchResult.offlineFallback,
          activeModel,
          accountEmail: userEmail,
          songResult: {
            title: searchResult.title,
            artist: searchResult.artist,
            category: searchResult.category,
            theme: searchResult.theme,
            rawLyrics: searchResult.rawLyrics,
            removedDuplicates: searchResult.removedDuplicates,
            sources: searchResult.sources,
            existingSongId: searchResult.existingSongId,
          },
          songCandidates: searchResult.candidates,
          sourceStatuses: searchResult.sourceStatuses,
        };
      }

      return {
        reply: `Maaf, lirik untuk "${rawMessage}" belum ditemukan di 6 sumber (Depmus Offline, Kidung.com, LRCLIB, Google AI Search, Alkitab.app, UnlimitedWorship) maupun database lokal.${
          !ai
            ? ' Google Gemini belum aktif di server untuk pencarian tambahan.'
            : ' Coba sebutkan judul lebih spesifik atau nama penyanyi/tim pujiannya.'
        }`,
        intent: 'lyrics',
        offlineFallback: !ai,
        activeModel,
        accountEmail: userEmail,
        songCandidates: [],
        sourceStatuses: searchResult?.sourceStatuses ?? [],
      };
    }

    // ---------- INTENT 2: BIBLE SEARCH ----------
    if (intent === 'bible') {
      if (parsedBible.intent === 'reference' && parsedBible.bookName && parsedBible.chapter) {
        const { rows: exactRows, chaptersHydrated } = await resolveBibleReferenceFromDbOrApi(
          db,
          parsedBible,
          versionId
        );
        const verboseRef =
          formatIndonesianBibleRefVerbose(parsedBible) || formatParsedBibleRef(parsedBible) || rawMessage;
        const verses = exactRows.map((r) => ({
          id: String(r.id),
          versionId: r.version_id,
          versionCode: r.version_code,
          bookNumber: r.book_number,
          bookName: r.book_name,
          chapter: r.chapter,
          verse: r.verse,
          text: r.text,
        }));

        if (verses.length > 0) {
          return {
            reply: `Menampilkan ${verses.length} ayat untuk ${verboseRef}${
              chaptersHydrated > 0 ? ' (tersinkron otomatis dari alkitab.mobi)' : ''
            }. Klik "Tampilkan di Preview" atau klik ayat mana saja untuk menayangkannya.`,
            intent: 'bible',
            offlineFallback: !ai,
            activeModel,
            accountEmail: userEmail,
            bibleResult: {
              referenceLabel: verboseRef,
              pastoralSummary: `${verboseRef} · ${verses.length} ayat siap ditayangkan ke Preview atau Live Proyektor.`,
              verses,
            },
          };
        }
      }

      const cleanTheme = rawMessage
        .replace(
          /^(?:tolong\s+)?(?:cari(?:kan)?|tampilkan|berikan)\s+(?:saya\s+)?(?:ayat\s+alkitab|ayat|firman)\s*(?:tentang|mengenai|soal)?\s*/i,
          ''
        )
        .trim();
      const keywords = (cleanTheme || rawMessage)
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3)
        .slice(0, 6);

      const likeTerms = keywords.length > 0 ? keywords : ['kasih'];
      const whereClause = likeTerms.map(() => 'LOWER(v.text) LIKE ?').join(' OR ');
      const likeParams = likeTerms.map((w) => `%${w}%`);
      const localRows = db
        .prepare(
          `SELECT v.id, v.version_id, bv.code as version_code, v.book_number, v.book_name, v.chapter, v.verse, v.text
           FROM bible_verses v JOIN bible_versions bv ON bv.id = v.version_id
           WHERE v.version_id = ? AND (${whereClause})
           ORDER BY v.book_number, v.chapter, v.verse
           LIMIT 12`
        )
        .all(versionId, ...likeParams) as Array<{
        id: string;
        version_id: string;
        version_code: string;
        book_number: number;
        book_name: string;
        chapter: number;
        verse: number;
        text: string;
      }>;

      let pastoralSummary =
        localRows.length > 0
          ? `Ditemukan ${localRows.length} ayat relevan di database Alkitab lokal untuk tema "${cleanTheme || rawMessage}".`
          : `Belum ditemukan ayat dengan kata kunci "${cleanTheme || rawMessage}". Coba ketik referensi langsung seperti "maz 1 1-10" atau "Yohanes 3:16".`;
      let finalVerses = localRows.map((r) => ({
        id: r.id,
        versionId: r.version_id,
        versionCode: r.version_code,
        bookNumber: r.book_number,
        bookName: r.book_name,
        chapter: r.chapter,
        verse: r.verse,
        text: r.text,
      }));

      if (ai) {
        try {
          const resp = await withTimeout(
            ai.models.generateContent({
              model: activeModel,
              contents: `Anda asisten Alkitab untuk operator proyektor gereja Indonesia.
Pertanyaan jemaat/operator: "${rawMessage}".
Berikan ringkasan pastoral singkat (1-2 kalimat) dan daftar 3-5 referensi ayat Alkitab Indonesia yang paling relevan (format mis. "Mazmur 23:1-3", "Yohanes 3:16", "Filipi 4:13").`,
              config: {
                ...buildLowThinkingConfig(activeModel),
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    pastoralSummary: { type: Type.STRING },
                    references: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                },
              },
            }),
            8000,
            'Gemini chat bible timeout'
          );
          const aiBible = safeJsonParse<{ pastoralSummary?: string; references?: string[] }>(resp.text, {});
          if (aiBible.pastoralSummary) pastoralSummary = aiBible.pastoralSummary;
          const aiCollected: typeof finalVerses = [];
          for (const ref of (aiBible.references || []).slice(0, 5)) {
            const p = parseIndonesianBibleVoiceQuery(ref);
            if (p.intent === 'reference' && p.bookName && p.chapter) {
              const { rows } = await resolveBibleReferenceFromDbOrApi(db, p, versionId);
              for (const r of rows) {
                if (!aiCollected.some((x) => x.bookName === r.book_name && x.chapter === r.chapter && x.verse === r.verse)) {
                  aiCollected.push({
                    id: String(r.id),
                    versionId: r.version_id,
                    versionCode: r.version_code,
                    bookNumber: r.book_number,
                    bookName: r.book_name,
                    chapter: r.chapter,
                    verse: r.verse,
                    text: r.text,
                  });
                }
              }
            }
          }
          if (aiCollected.length > 0) finalVerses = aiCollected;
        } catch {
          // Keep local matches
        }
      }

      return {
        reply: pastoralSummary,
        intent: 'bible',
        offlineFallback: !ai,
        activeModel,
        accountEmail: userEmail,
        bibleResult: {
          referenceLabel: cleanTheme || rawMessage,
          pastoralSummary,
          verses: finalVerses,
        },
      };
    }

    // ---------- INTENT 3: 16:9 WORSHIP BACKDROP DESIGN ----------
    if (intent === 'backdrop') {
      let spec: {
        title: string;
        bgTop: string;
        bgMid: string;
        bgBottom: string;
        glowPrimary: string;
        glowSecondary: string;
        motif: 'light_rays' | 'aurora_waves' | 'starlight_sanctuary' | 'golden_horizon' | 'cross_glow';
        recommendedTextColor: string;
        designNote: string;
      } = {
        title: rawMessage.slice(0, 46),
        bgTop: '#081024',
        bgMid: '#132043',
        bgBottom: '#060913',
        glowPrimary: '#f59e0b',
        glowSecondary: '#38bdf8',
        motif: 'light_rays',
        recommendedTextColor: '#FFFFFF',
        designNote: 'Latar ibadah 16:9 dengan kontras gelap ideal untuk lirik proyektor.',
      };

      let offlineFallback = !ai;
      if (ai) {
        try {
          const resp = await withTimeout(
            ai.models.generateContent({
              model: activeModel,
              contents: `Rancang parameter warna dan motif latar ibadah 16:9 untuk: "${rawMessage}". Pastikan dasar gelap agar teks putih sangat jelas. Motif: light_rays, aurora_waves, starlight_sanctuary, golden_horizon, atau cross_glow.`,
              config: {
                ...buildLowThinkingConfig(activeModel),
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    bgTop: { type: Type.STRING },
                    bgMid: { type: Type.STRING },
                    bgBottom: { type: Type.STRING },
                    glowPrimary: { type: Type.STRING },
                    glowSecondary: { type: Type.STRING },
                    motif: { type: Type.STRING },
                    recommendedTextColor: { type: Type.STRING },
                    designNote: { type: Type.STRING },
                  },
                },
              },
            }),
            8000,
            'Gemini chat backdrop timeout'
          );
          const p = safeJsonParse<Partial<typeof spec>>(resp.text, {});
          const validMotifs = ['light_rays', 'aurora_waves', 'starlight_sanctuary', 'golden_horizon', 'cross_glow'] as const;
          spec = {
            title: p.title?.trim() || spec.title,
            bgTop: sanitizeHexColor(p.bgTop, spec.bgTop),
            bgMid: sanitizeHexColor(p.bgMid, spec.bgMid),
            bgBottom: sanitizeHexColor(p.bgBottom, spec.bgBottom),
            glowPrimary: sanitizeHexColor(p.glowPrimary, spec.glowPrimary),
            glowSecondary: sanitizeHexColor(p.glowSecondary, spec.glowSecondary),
            motif: validMotifs.includes(p.motif as (typeof validMotifs)[number])
              ? (p.motif as (typeof validMotifs)[number])
              : 'light_rays',
            recommendedTextColor: sanitizeHexColor(p.recommendedTextColor, '#FFFFFF'),
            designNote: p.designNote?.trim() || spec.designNote,
          };
        } catch {
          offlineFallback = true;
        }
      } else {
        if (lower.includes('salib') || lower.includes('paskah') || lower.includes('perjamuan')) {
          spec = { ...spec, bgTop: '#160a1e', bgMid: '#2a1236', bgBottom: '#090611', glowPrimary: '#fbbf24', glowSecondary: '#a855f7', motif: 'cross_glow' };
        } else if (lower.includes('laut') || lower.includes('biru') || lower.includes('damai')) {
          spec = { ...spec, bgTop: '#071526', bgMid: '#0f2942', bgBottom: '#050b14', glowPrimary: '#38bdf8', glowSecondary: '#2dd4bf', motif: 'aurora_waves' };
        } else if (lower.includes('emas') || lower.includes('fajar') || lower.includes('sukacita')) {
          spec = { ...spec, bgTop: '#141024', bgMid: '#2c1f3a', bgBottom: '#0c0914', glowPrimary: '#f59e0b', glowSecondary: '#fb7185', motif: 'golden_horizon' };
        }
      }

      const svgContent = buildSanctuarySvg(spec);
      const filename = `ai_backdrop_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.svg`;
      const savedPath = path.join(generatedDir, filename);
      fs.writeFileSync(savedPath, svgContent, 'utf-8');
      const savedUrl = `/generated/${filename}`;
      const id = `media-ai-${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO media_items (id, title, category, media_type, file_path, url, mime_type, file_size, duration_sec, thumbnail_url, is_favorite, folder, metadata_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        spec.title,
        'Generated AI Media',
        'image',
        savedPath,
        savedUrl,
        'image/svg+xml',
        Buffer.byteLength(svgContent, 'utf-8'),
        0,
        savedUrl,
        0,
        'AI Backdrop',
        JSON.stringify({ prompt: rawMessage, ...spec, model: offlineFallback ? 'offline-preset' : activeModel }),
        now
      );

      return {
        reply: `Latar ibadah 16:9 "${spec.title}" berhasil dibuat & disimpan ke Media Library. Anda bisa langsung memasangnya ke Preview, Live Proyektor, atau seluruh Schedule.`,
        intent: 'backdrop',
        offlineFallback,
        activeModel,
        accountEmail: userEmail,
        backdropResult: {
          id,
          url: savedUrl,
          title: spec.title,
          designNote: spec.designNote,
          palette: [spec.bgTop, spec.bgMid, spec.glowPrimary, spec.glowSecondary],
        },
      };
    }

    // ---------- INTENT 4: ANNOUNCEMENT & LIVE ALERT ----------
    if (intent === 'announcement') {
      const lines = rawMessage
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean);
      let title = 'Warta Jemaat';
      let slides = lines.map((ln, idx) => ({
        id: `chat-ann-${idx}-${Date.now()}`,
        label: `Warta ${idx + 1}`,
        sectionType: 'announcement' as const,
        text: ln,
        lines: [ln],
      }));
      let shortAlert = lines[0]?.slice(0, 85) || rawMessage.slice(0, 85);
      let offlineFallback = !ai;

      if (ai) {
        try {
          const resp = await withTimeout(
            ai.models.generateContent({
              model: activeModel,
              contents: `Rapikan warta/pengumuman berikut menjadi slide proyektor gereja singkat (maks 3 baris/slide) dan 1 kalimat Live Alert (maks 85 karakter):\n\n${rawMessage}`,
              config: {
                ...buildLowThinkingConfig(activeModel),
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    shortAlert: { type: Type.STRING },
                    slides: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: { label: { type: Type.STRING }, text: { type: Type.STRING } },
                      },
                    },
                  },
                },
              },
            }),
            8000,
            'Gemini chat announcement timeout'
          );
          const p = safeJsonParse<{
            title?: string;
            shortAlert?: string;
            slides?: Array<{ label?: string; text?: string }>;
          }>(resp.text, {});
          if (p.slides && p.slides.length > 0) {
            title = p.title?.trim() || title;
            shortAlert = p.shortAlert?.trim() || shortAlert;
            slides = p.slides.map((sl, idx) => {
              const t = String(sl.text || '').trim();
              return {
                id: `chat-ann-ai-${idx}-${Date.now()}`,
                label: String(sl.label || `Warta ${idx + 1}`),
                sectionType: 'announcement' as const,
                text: t,
                lines: t.split('\n').filter(Boolean),
              };
            });
          }
        } catch {
          offlineFallback = true;
        }
      }

      return {
        reply: `Warta "${title}" (${slides.length} slide) + saran teks Live Alert sudah siap. Klik "Tampilkan di Preview" atau langsung tayangkan Live Alert.`,
        intent: 'announcement',
        offlineFallback,
        activeModel,
        accountEmail: userEmail,
        announcementResult: { title, slides, shortAlert },
      };
    }

    // ---------- INTENT 5: SERMON SLIDES ----------
    if (intent === 'sermon') {
      const lines = rawMessage
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean);
      let title = lines[0]?.slice(0, 56) || 'Slide Khotbah';
      let summary = 'Slide khotbah siap ditayangkan ke Preview atau Schedule.';
      let slides: Array<{
        id: string;
        label: string;
        sectionType: 'sermon' | 'scripture';
        text: string;
        lines: string[];
        reference?: string;
      }> = lines.slice(0, 12).map((ln, idx) => ({
        id: `chat-sermon-${idx}-${Date.now()}`,
        label: idx === 0 ? 'Judul Khotbah' : `Poin ${idx}`,
        sectionType: 'sermon',
        text: ln,
        lines: [ln],
      }));
      let offlineFallback = !ai;

      if (ai) {
        try {
          const resp = await withTimeout(
            ai.models.generateContent({
              model: activeModel,
              contents: `Ubah permintaan/catatan khotbah berikut menjadi rangkaian slide proyektor gereja EasyWorship yang ringkas (maks 2-3 baris per slide, mulai dari Judul hingga Aplikasi):\n\n${rawMessage}`,
              config: {
                ...buildLowThinkingConfig(activeModel),
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    summary: { type: Type.STRING },
                    slides: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          label: { type: Type.STRING },
                          text: { type: Type.STRING },
                          bibleRef: { type: Type.STRING },
                        },
                      },
                    },
                  },
                },
              },
            }),
            8000,
            'Gemini chat sermon timeout'
          );
          const p = safeJsonParse<{
            title?: string;
            summary?: string;
            slides?: Array<{ label?: string; text?: string; bibleRef?: string }>;
          }>(resp.text, {});
          if (p.slides && p.slides.length > 0) {
            title = p.title?.trim() || title;
            summary = p.summary?.trim() || summary;
            slides = p.slides.map((sl, idx) => {
              const t = String(sl.text || '').trim();
              return {
                id: `chat-sermon-ai-${idx}-${Date.now()}`,
                label: String(sl.label || `Slide ${idx + 1}`),
                sectionType: sl.bibleRef ? ('scripture' as const) : ('sermon' as const),
                text: t,
                lines: t.split('\n').filter(Boolean),
                reference: sl.bibleRef?.trim() || undefined,
              };
            });
          }
        } catch {
          offlineFallback = true;
        }
      }

      return {
        reply: `Slide khotbah "${title}" (${slides.length} slide) berhasil disusun. Klik "Tampilkan di Preview" untuk mengeceknya langsung.`,
        intent: 'sermon',
        offlineFallback,
        activeModel,
        accountEmail: userEmail,
        sermonResult: { title, summary, slides },
      };
    }

    return null;
  }

  // ==================== FAST SSE STREAMING GEMINI CHATBOT (LOCAL PC KEY / SERVER KEY) ====================
  router.post('/chat/stream', async (req, res) => {
    const startedAt = Date.now();
    const built = buildChatContext(req);
    if (built.error || !built.ctx) {
      res.status(400).json({ error: built.error || 'Pesan tidak valid.' });
      return;
    }
    const ctx = built.ctx;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    const sendEvent = (payload: Record<string, unknown>) => {
      if (clientClosed || res.writableEnded) return;
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    sendEvent({
      type: 'meta',
      intent: ctx.intent,
      activeModel: ctx.activeModel,
      accountEmail: ctx.userEmail,
    });

    try {
      const structured = await resolveStructuredIntent(ctx);
      if (structured) {
        const latencyMs = Date.now() - startedAt;
        sendEvent({ type: 'result', data: { ...structured, latencyMs } });
        sendEvent({ type: 'done', latencyMs });
        if (!res.writableEnded) res.end();
        return;
      }

      if (!ctx.ai) {
        const fallbackReply =
          `Kunci API Google Gemini belum ditemukan di direktori PC atau server saat ini.\n\n` +
          `**Cara mengaktifkan (manual lewat direktori PC):**\n` +
          `1. Simpan kunci API Gemini gratis Anda di file \`gemini-personal.key\` pada folder \`C:\\Users\\Public\\Documents\\GENDEV WORSHIPME\\\` (atau \`Documents\\GENDEV WORSHIPME\\\`).\n` +
          `2. Atau isi \`WORSHIPME_GEMINI_KEY\` / \`GEMINI_API_KEY\` pada file \`.env\` di folder aplikasi.\n\n` +
          `*(Pencarian ayat Alkitab TB & lirik lagu lokal tetap berjalan langsung tanpa kunci API.)*`;
        const latencyMs = Date.now() - startedAt;
        sendEvent({
          type: 'result',
          data: {
            reply: fallbackReply,
            intent: 'general',
            offlineFallback: true,
            activeModel: ctx.activeModel,
            accountEmail: ctx.userEmail,
            latencyMs,
          },
        });
        sendEvent({ type: 'done', latencyMs });
        if (!res.writableEnded) res.end();
        return;
      }

      const { contents, systemInstruction } = buildGeneralChatRequest(ctx);
      const stream = await ctx.ai.models.generateContentStream({
        model: ctx.activeModel,
        contents,
        config: {
          ...buildLowThinkingConfig(ctx.activeModel),
          systemInstruction,
        },
      });

      let fullText = '';
      for await (const chunk of stream) {
        if (clientClosed) break;
        const delta = chunk.text || '';
        if (delta) {
          fullText += delta;
          sendEvent({ type: 'delta', text: delta });
        }
      }

      const latencyMs = Date.now() - startedAt;
      const finalReply =
        fullText.trim() ||
        'Maaf, Google Gemini belum mengembalikan jawaban. Silakan ulangi pertanyaan Anda.';
      sendEvent({
        type: 'done',
        reply: finalReply,
        intent: 'general',
        offlineFallback: false,
        activeModel: ctx.activeModel,
        accountEmail: ctx.userEmail,
        latencyMs,
      });
      if (!res.writableEnded) res.end();
    } catch (err) {
      const latencyMs = Date.now() - startedAt;
      const { message } = formatAiError(err);
      sendEvent({
        type: 'error',
        error: message || 'Gagal menerima respons dari Google Gemini.',
        latencyMs,
      });
      if (!res.writableEnded) res.end();
    }
  });

  // ==================== STANDARD GEMINI CHATBOT ENDPOINT (LOCAL PC KEY / SERVER KEY) ====================
  router.post('/chat', async (req, res) => {
    const startedAt = Date.now();
    const built = buildChatContext(req);
    if (built.error || !built.ctx) {
      res.status(400).json({ error: built.error || 'Pesan tidak valid.' });
      return;
    }
    const ctx = built.ctx;

    const structured = await resolveStructuredIntent(ctx);
    if (structured) {
      res.json({ ...structured, latencyMs: Date.now() - startedAt });
      return;
    }

    if (!ctx.ai) {
      res.json({
        reply:
          `Kunci API Google Gemini belum ditemukan di direktori PC atau server saat ini.\n\n` +
          `**Cara mengaktifkan (manual lewat direktori PC):**\n` +
          `1. Simpan kunci API Gemini gratis Anda di file \`gemini-personal.key\` pada folder \`C:\\Users\\Public\\Documents\\GENDEV WORSHIPME\\\` (atau \`Documents\\GENDEV WORSHIPME\\\`).\n` +
          `2. Atau isi \`WORSHIPME_GEMINI_KEY\` / \`GEMINI_API_KEY\` pada file \`.env\` di folder aplikasi.\n\n` +
          `*(Pencarian ayat Alkitab TB & lirik lagu lokal tetap berjalan langsung tanpa kunci API.)*`,
        intent: 'general',
        offlineFallback: true,
        activeModel: ctx.activeModel,
        accountEmail: ctx.userEmail,
        latencyMs: Date.now() - startedAt,
      });
      return;
    }

    try {
      const { contents, systemInstruction } = buildGeneralChatRequest(ctx);
      const resp = await withTimeout(
        ctx.ai.models.generateContent({
          model: ctx.activeModel,
          contents,
          config: {
            ...buildLowThinkingConfig(ctx.activeModel),
            systemInstruction,
          },
        }),
        10000,
        'Gemini chat timeout'
      );

      const replyText =
        resp.text?.trim() ||
        'Maaf, saya belum mendapat jawaban. Coba ulangi pertanyaan Anda dengan lebih spesifik.';
      res.json({
        reply: replyText,
        intent: 'general',
        offlineFallback: false,
        activeModel: ctx.activeModel,
        accountEmail: ctx.userEmail,
        latencyMs: Date.now() - startedAt,
      });
    } catch {
      const relatedVerses = searchEmbeddedTbByKeywords(ctx.rawMessage, 3);
      const verseBlock =
        relatedVerses.length > 0
          ? `\n\n**Referensi Ayat Alkitab Terkait (TB):**\n` +
            relatedVerses.map((v) => `• **${v.book_name} ${v.chapter}:${v.verse}** — "${v.text}"`).join('\n')
          : '';

      res.json({
        reply:
          `Shalom! Koneksi ke Google Gemini sedang sibuk saat memproses "${ctx.rawMessage}". Anda tetap dapat langsung mencari lirik lagu atau mengetik referensi Alkitab seperti "Yohanes 3:16" maupun "maz 1 1-10".` +
          verseBlock,
        intent: 'general',
        offlineFallback: true,
        activeModel: ctx.activeModel,
        accountEmail: ctx.userEmail,
        latencyMs: Date.now() - startedAt,
      });
    }
  });

  // ==================== GOOGLE GEMINI INTERACTIONS API: LIVE MEDIA & LYRICS SYNC ====================
  router.post('/media-lyrics-sync', async (req, res) => {
    const {
      mode = 'sync_frame',
      mediaTitle = '',
      currentTimeSec = 0,
      durationSec = 0,
      frameBase64 = '',
      frameMimeType = 'image/jpeg',
      slides = [],
      candidateSongs = [],
    } = req.body ?? {};

    const cleanTitle = String(mediaTitle || '').trim();
    if (!cleanTitle) {
      res.status(400).json({ error: 'Judul media wajib diisi.' });
      return;
    }

    const candidates = Array.isArray(candidateSongs)
      ? candidateSongs.slice(0, 24).map((c: { id?: string; title?: string; snippet?: string }) => ({
          id: String(c?.id || ''),
          title: String(c?.title || ''),
          snippet: String(c?.snippet || '').slice(0, 140),
        }))
      : [];

    const normalizedSlides = Array.isArray(slides)
      ? slides.slice(0, 60).map((s: { index?: number; label?: string; text?: string }, i: number) => ({
          index: Number.isFinite(Number(s?.index)) ? Number(s.index) : i,
          label: String(s?.label || `Slide ${i + 1}`),
          text: String(s?.text || '').replace(/\s+/g, ' ').trim(),
        }))
      : [];

    if (mode === 'match_song' && candidates.length === 0) {
      res.status(400).json({ error: 'Daftar kandidat lagu dari Songs kosong.' });
      return;
    }

    if (mode !== 'match_song' && normalizedSlides.length === 0) {
      res.status(400).json({ error: 'Slide lirik lagu wajib disertakan terlebih dahulu.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Google Gemini API belum dikonfigurasi. Aktifkan GEMINI_API_KEY di pengaturan server atau gemini-personal.key pada PC Anda.',
      });
      return;
    }

    const activeModel = getActiveGeminiModel(db);
    const thinkingLevel = activeModel.toLowerCase() === 'gemini-3.5-flash-lite' ? 'minimal' : 'low';

    let imageBlock: { type: 'image'; mime_type: string; data: string } | null = null;
    const rawFrame = String(frameBase64 || '').trim();
    if (rawFrame) {
      const m = rawFrame.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      const mime = ((m?.[1] || String(frameMimeType || 'image/jpeg')).trim().toLowerCase()).replace('image/jpg', 'image/jpeg');
      const b64 = (m?.[2] || rawFrame).replace(/\s+/g, '');
      if (['image/jpeg', 'image/png', 'image/webp'].includes(mime) && b64.length > 0 && b64.length <= 4 * 1024 * 1024) {
        imageBlock = { type: 'image', mime_type: mime, data: b64 };
      }
    }

    try {
      if (mode === 'match_song') {
        const promptText =
          `Judul media/video ibadah: "${cleanTitle}"\n` +
          (imageBlock ? 'Gambar terlampir adalah cuplikan layar video saat ini.\n' : '') +
          `Daftar lagu tersedia di database Songs:\n` +
          candidates.map((c, idx) => `${idx + 1}. [id=${c.id}] "${c.title}" — ${c.snippet}`).join('\n') +
          `\n\nPilih SATU lagu dari daftar di atas yang paling cocok dengan media/video ini (abaikan nomor urut file, kata karaoke, nada pria/wanita, resolusi 720p/1080p). Jika tidak ada yang cocok, kosongkan matchedSongId.`;

        const interaction = await withTimeout(
          ai.interactions.create({
            model: activeModel,
            input: imageBlock ? [imageBlock, { type: 'text', text: promptText }] : promptText,
            system_instruction:
              'Anda adalah asisten operator proyektor gereja GENDEV WORSHIPME. Jawab HANYA dalam format JSON valid sesuai schema.',
            generation_config: { thinking_level: thinkingLevel },
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  matchedSongId: { type: 'string' },
                  matchedTitle: { type: 'string' },
                  confidence: { type: 'number' },
                  reason: { type: 'string' },
                },
                required: ['matchedSongId', 'matchedTitle', 'confidence', 'reason'],
              },
            },
          }),
          12000,
          'Google Gemini match-song timeout'
        );

        const parsed = safeJsonParse<{
          matchedSongId?: string;
          matchedTitle?: string;
          confidence?: number;
          reason?: string;
        }>(interaction.output_text, {});

        res.json({
          mode: 'match_song',
          activeModel,
          matchedSongId: String(parsed.matchedSongId || '').trim() || null,
          matchedTitle: String(parsed.matchedTitle || '').trim() || '',
          confidence: Number.isFinite(Number(parsed.confidence)) ? Number(parsed.confidence) : 0.7,
          reason: String(parsed.reason || '').trim() || 'Dicocokkan oleh Google Gemini.',
        });
        return;
      }

      const slideListText = normalizedSlides
        .map((s) => `Slide #${s.index} (${s.label}): ${s.text}`)
        .join('\n');

      if (mode === 'build_timeline') {
        const safeDur = Math.max(30, Number(durationSec) || 210);
        const promptText =
          `Judul lagu/video: "${cleanTitle}"\n` +
          `Total durasi video: ${Math.round(safeDur)} detik.\n` +
          `Daftar slide lirik:\n${slideListText}\n\n` +
          `Susun perkiraan timestamp mulai (startSec, dalam detik antara 0 sampai ${Math.round(safeDur - 4)}) yang natural untuk video pujian/karaoke gereja ini. Perhitungkan intro musik awal sekitar 8-18 detik sebelum Slide #0 masuk, jeda antar bait/reff, dan pastikan startSec terurut naik.`;

        const interaction = await withTimeout(
          ai.interactions.create({
            model: activeModel,
            input: promptText,
            system_instruction:
              'Anda adalah pengarah lirik ibadah gereja profesional. Kembalikan JSON valid berisi daftar cue timestamp untuk setiap slide secara urut.',
            generation_config: { thinking_level: thinkingLevel },
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  cues: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        slideIndex: { type: 'integer' },
                        startSec: { type: 'number' },
                        note: { type: 'string' },
                      },
                      required: ['slideIndex', 'startSec', 'note'],
                    },
                  },
                  summary: { type: 'string' },
                },
                required: ['cues', 'summary'],
              },
            },
          }),
          14000,
          'Google Gemini timeline timeout'
        );

        const parsed = safeJsonParse<{
          cues?: Array<{ slideIndex?: number; startSec?: number; note?: string }>;
          summary?: string;
        }>(interaction.output_text, {});

        const maxIdx = normalizedSlides.length - 1;
        const rawCues = Array.isArray(parsed.cues) ? parsed.cues : [];
        let lastSec = 0;
        const cleanCues = rawCues
          .map((c) => {
            const idx = Math.min(maxIdx, Math.max(0, Math.round(Number(c?.slideIndex) || 0)));
            const sec = Math.min(safeDur - 1, Math.max(lastSec, Number(c?.startSec) || 0));
            lastSec = sec;
            return {
              slideIndex: idx,
              startSec: Number(sec.toFixed(1)),
              note: String(c?.note || '').trim(),
            };
          })
          .filter((c, i, arr) => i === 0 || c.slideIndex !== arr[i - 1].slideIndex || c.startSec > arr[i - 1].startSec);

        res.json({
          mode: 'build_timeline',
          activeModel,
          cues: cleanCues,
          summary:
            String(parsed.summary || '').trim() ||
            `Google Gemini menyusun ${cleanCues.length} penanda waktu lirik.`,
        });
        return;
      }

      const safeTime = Math.max(0, Number(currentTimeSec) || 0);
      const safeDur = Math.max(0, Number(durationSec) || 0);
      const promptText =
        `Media sedang diputar: "${cleanTitle}"\n` +
        `Posisi waktu saat ini: ${safeTime.toFixed(1)} detik` +
        (safeDur > 0 ? ` dari total ${safeDur.toFixed(1)} detik.\n` : '.\n') +
        (imageBlock
          ? 'Lihat gambar frame video terlampir. Baca teks judul/lirik/karaoke yang tampil di layar video (jika ada) dan cocokkan dengan daftar slide lagu di bawah.\n'
          : 'Tidak ada gambar frame; gunakan posisi waktu dan alur lagu untuk memperkirakan slide yang sedang dinyanyikan.\n') +
        `\nDaftar Slide Lirik:\n${slideListText}\n\n` +
        `Instruksi:\n` +
        `- Jika gambar menampilkan teks lirik karaoke yang sedang dinyanyikan, pilih matchedSlideIndex (0..${normalizedSlides.length - 1}) yang paling sesuai dengan lirik di video.\n` +
        `- Jika masih layar judul awal / intro musik tanpa lirik bait, isi matchedSlideIndex = 0 dan phase = "intro" agar operator siap di bait pertama.\n` +
        `- Tulis detectedScreenText (teks yang terbaca pada layar video) dan reason singkat berbahasa Indonesia.`;

      const interaction = await withTimeout(
        ai.interactions.create({
          model: activeModel,
          input: imageBlock ? [imageBlock, { type: 'text', text: promptText }] : promptText,
          system_instruction:
            'Anda adalah asisten sinkronisasi lirik live GENDEV WORSHIPME. Kembalikan JSON valid sesuai schema untuk mencocokkan frame video dan waktu putar ke slide lirik.',
          generation_config: { thinking_level: thinkingLevel },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                matchedSlideIndex: { type: 'integer' },
                phase: { type: 'string' },
                detectedScreenText: { type: 'string' },
                confidence: { type: 'number' },
                reason: { type: 'string' },
              },
              required: ['matchedSlideIndex', 'phase', 'detectedScreenText', 'confidence', 'reason'],
            },
          },
        }),
        12000,
        'Google Gemini sync-frame timeout'
      );

      const parsed = safeJsonParse<{
        matchedSlideIndex?: number;
        phase?: string;
        detectedScreenText?: string;
        confidence?: number;
        reason?: string;
      }>(interaction.output_text, {});

      const clampedIndex = Math.min(
        normalizedSlides.length - 1,
        Math.max(0, Math.round(Number(parsed.matchedSlideIndex) || 0))
      );

      res.json({
        mode: 'sync_frame',
        activeModel,
        matchedSlideIndex: clampedIndex,
        phase: String(parsed.phase || 'lyric').trim(),
        detectedScreenText: String(parsed.detectedScreenText || '').trim(),
        confidence: Number.isFinite(Number(parsed.confidence)) ? Number(parsed.confidence) : 0.78,
        reason: String(parsed.reason || '').trim() || `Slide #${clampedIndex + 1} disinkronkan oleh Google Gemini.`,
      });
    } catch (err) {
      const { status, message, requiresPaidKey } = formatAiError(err);
      res.status(status).json({ error: message, requiresPaidKey });
    }
  });

  return router;
}
