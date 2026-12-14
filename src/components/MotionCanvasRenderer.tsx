import React, { useEffect, useMemo, useRef } from 'react';
import type {
  ImageMotionStyle,
  MotionBackdropPreset,
  MotionDirection,
  MotionEngineConfig,
  MotionEnginePresetId,
} from '@/src/types';
import { useResolvedMediaUrl } from '@/src/utils/persistentMediaDb';

export const DEFAULT_IMAGE_MOTION_URL = '/src/assets/images/bg_worship_light_rays_1795844114752.jpg';

export const IMAGE_MOTION_STYLE_OPTIONS: Array<{
  id: ImageMotionStyle;
  label: string;
  desc: string;
}> = [
  { id: 'ken_burns', label: 'Ken Burns', desc: 'Zoom lembut & geser sinematik alami' },
  { id: 'zoom_in', label: 'Zoom In Halus', desc: 'Mendekat perlahan secara berkelanjutan' },
  { id: 'zoom_out', label: 'Zoom Out Sinematik', desc: 'Menjauh lembut memperluas pandangan' },
  { id: 'pan_drift', label: 'Pan & Drift', desc: 'Mengalir halus mengikuti arah gerakan' },
  { id: 'float_parallax', label: 'Float Parallax', desc: 'Melayang ringan dengan perspektif 3D halus' },
  { id: 'breathe', label: 'Breathe & Glow', desc: 'Napas zoom tenang dengan ritme penyembahan' },
];

const VALID_IMAGE_MOTION_STYLES = new Set<ImageMotionStyle>([
  'ken_burns',
  'zoom_in',
  'zoom_out',
  'pan_drift',
  'float_parallax',
  'breathe',
]);

export interface MotionEnginePresetMeta {
  id: MotionEnginePresetId;
  label: string;
  category: string;
  desc: string;
  previewGradient: string;
  defaults: MotionEngineConfig;
}

export const MOTION_ENGINE_PRESETS: MotionEnginePresetMeta[] = [
  {
    id: 'prism_immersive',
    label: 'Prism Immersive',
    category: '3D Glass & Chrome',
    desc: 'Objek prisma kaca 3D transparan, refleksi liquid chrome & spektrum holografik melayang',
    previewGradient: 'linear-gradient(135deg, #0b061e 0%, #311068 48%, #0ea5e9 100%)',
    defaults: {
      speed: 1.0,
      intensity: 1.0,
      brightness: 1.0,
      opacity: 1.0,
      primaryColor: '#1e1046',
      secondaryColor: '#7c3aed',
      accentColor: '#38bdf8',
      direction: 'normal',
      particleDensity: 1.0,
      lighting: 1.15,
      quality: 'high',
    },
  },
  {
    id: 'fluid_dimension',
    label: 'Fluid Dimension',
    category: 'Organic Waves',
    desc: 'Gelombang fluida organik berlapis dengan deformasi lembut dan gerakan abstrak kontinu',
    previewGradient: 'linear-gradient(135deg, #041c2c 0%, #0f4c75 48%, #10b981 100%)',
    defaults: {
      speed: 0.9,
      intensity: 1.0,
      brightness: 1.0,
      opacity: 1.0,
      primaryColor: '#04182a',
      secondaryColor: '#0284c7',
      accentColor: '#34d399',
      direction: 'normal',
      particleDensity: 0.9,
      lighting: 1.05,
      quality: 'high',
    },
  },
  {
    id: 'kinetic_editorial',
    label: 'Kinetic Editorial',
    category: 'Modern Graphic',
    desc: 'Grid editorial arsitektural, panel geometris meluncur & garis kinetik modern',
    previewGradient: 'linear-gradient(135deg, #0c0a1d 0%, #24194a 52%, #a855f7 100%)',
    defaults: {
      speed: 1.0,
      intensity: 1.0,
      brightness: 1.0,
      opacity: 1.0,
      primaryColor: '#0b0918',
      secondaryColor: '#3b2478',
      accentColor: '#c084fc',
      direction: 'normal',
      particleDensity: 1.0,
      lighting: 1.0,
      quality: 'high',
    },
  },
  {
    id: 'monolith_architecture',
    label: 'Monolith Architecture',
    category: '3D Perspective',
    desc: 'Struktur pilar 3D monumental dengan bayangan dinamis & pergerakan kamera perlahan',
    previewGradient: 'linear-gradient(135deg, #09090d 0%, #1f2433 52%, #6366f1 100%)',
    defaults: {
      speed: 0.85,
      intensity: 1.0,
      brightness: 1.0,
      opacity: 1.0,
      primaryColor: '#08090e',
      secondaryColor: '#1e263d',
      accentColor: '#818cf8',
      direction: 'normal',
      particleDensity: 0.8,
      lighting: 1.1,
      quality: 'high',
    },
  },
  {
    id: 'heavenly_atmosphere',
    label: 'Heavenly Atmosphere',
    category: 'Volumetric Light',
    desc: 'Sinar cahaya volumetrik dari surga, kabut lembut & partikel atmosferik hangat',
    previewGradient: 'linear-gradient(155deg, #120c05 0%, #4d3311 48%, #f59e0b 100%)',
    defaults: {
      speed: 0.8,
      intensity: 1.0,
      brightness: 1.05,
      opacity: 1.0,
      primaryColor: '#120b04',
      secondaryColor: '#784812',
      accentColor: '#fde68a',
      direction: 'up',
      particleDensity: 1.2,
      lighting: 1.25,
      quality: 'high',
    },
  },
  {
    id: 'aurora_flow',
    label: 'Aurora Flow',
    category: 'Luminous Ribbons',
    desc: 'Tirai gelombang cahaya aurora organik dengan gradasi spektral dinamis',
    previewGradient: 'linear-gradient(150deg, #030b1c 0%, #104e5e 45%, #8b5cf6 100%)',
    defaults: {
      speed: 0.9,
      intensity: 1.05,
      brightness: 1.0,
      opacity: 1.0,
      primaryColor: '#030816',
      secondaryColor: '#14b8a6',
      accentColor: '#a855f7',
      direction: 'right',
      particleDensity: 1.0,
      lighting: 1.15,
      quality: 'high',
    },
  },
  {
    id: 'abstract_luxury',
    label: 'Abstract Luxury',
    category: 'Champagne Gold',
    desc: 'Material metalik mewah, refleksi champagne gold & cincin geometris presisi',
    previewGradient: 'linear-gradient(135deg, #100c08 0%, #3d2c15 52%, #e5c07b 100%)',
    defaults: {
      speed: 0.8,
      intensity: 1.0,
      brightness: 1.0,
      opacity: 1.0,
      primaryColor: '#0d0a07',
      secondaryColor: '#5c421c',
      accentColor: '#f3d28c',
      direction: 'normal',
      particleDensity: 0.9,
      lighting: 1.2,
      quality: 'high',
    },
  },
  {
    id: 'image_motion',
    label: 'Motion Gambar / Media',
    category: 'Image & Video Motion',
    desc: 'Animasi gambar Ken Burns, zoom, pan & parallax atau video lokal sebagai motion & dasar',
    previewGradient: 'linear-gradient(135deg, #1b1038 0%, #432371 50%, #f59e0b 100%)',
    defaults: {
      speed: 0.9,
      intensity: 1.0,
      brightness: 1.0,
      opacity: 1.0,
      primaryColor: '#120a29',
      secondaryColor: '#6d28d9',
      accentColor: '#fde68a',
      direction: 'normal',
      particleDensity: 0.45,
      lighting: 1.0,
      quality: 'high',
      baseMediaType: 'image',
      baseMediaUrl: DEFAULT_IMAGE_MOTION_URL,
      imageMotionStyle: 'ken_burns',
      canvasOverlayOpacity: 0.25,
    },
  },
];

const ENGINE_2_PRESET_SET = new Set<string>(MOTION_ENGINE_PRESETS.map((p) => p.id));

export function isMotionEngine2Preset(preset?: MotionBackdropPreset | string | null): preset is MotionEnginePresetId {
  return Boolean(preset && ENGINE_2_PRESET_SET.has(preset));
}

export function getMotionPresetDefaults(preset: MotionEnginePresetId): MotionEngineConfig {
  const found = MOTION_ENGINE_PRESETS.find((p) => p.id === preset);
  return found ? { ...found.defaults } : { ...MOTION_ENGINE_PRESETS[0].defaults };
}

export function resolveMotionEngineConfig(
  preset: MotionEnginePresetId,
  partial?: Partial<MotionEngineConfig> | null
): MotionEngineConfig {
  const base = getMotionPresetDefaults(preset);
  if (!partial) return base;
  const resolvedBaseMediaType: MotionEngineConfig['baseMediaType'] =
    partial.baseMediaType === 'image' || partial.baseMediaType === 'video' || partial.baseMediaType === 'none'
      ? partial.baseMediaType
      : base.baseMediaType ?? 'none';
  const rawBaseUrl =
    typeof partial.baseMediaUrl === 'string' && partial.baseMediaUrl.trim()
      ? partial.baseMediaUrl.trim()
      : base.baseMediaUrl;
  const resolvedImageMotionStyle: ImageMotionStyle =
    partial.imageMotionStyle && VALID_IMAGE_MOTION_STYLES.has(partial.imageMotionStyle)
      ? partial.imageMotionStyle
      : base.imageMotionStyle ?? 'ken_burns';
  const defaultOverlay =
    preset === 'image_motion'
      ? base.canvasOverlayOpacity ?? 0.25
      : resolvedBaseMediaType !== 'none' && rawBaseUrl
      ? 0.72
      : 1.0;

  return {
    speed: clampNum(partial.speed, 0.1, 3.0, base.speed),
    intensity: clampNum(partial.intensity, 0.1, 2.0, base.intensity),
    brightness: clampNum(partial.brightness, 0.3, 1.8, base.brightness),
    opacity: clampNum(partial.opacity, 0.1, 1.0, base.opacity),
    primaryColor: isValidHex(partial.primaryColor) ? partial.primaryColor! : base.primaryColor,
    secondaryColor: isValidHex(partial.secondaryColor) ? partial.secondaryColor! : base.secondaryColor,
    accentColor: isValidHex(partial.accentColor) ? partial.accentColor! : base.accentColor,
    direction: partial.direction ?? base.direction,
    particleDensity: clampNum(partial.particleDensity, 0, 2.0, base.particleDensity),
    lighting: clampNum(partial.lighting, 0.2, 2.0, base.lighting),
    quality: partial.quality === 'low' || partial.quality === 'medium' || partial.quality === 'high' ? partial.quality : base.quality,
    gradientAngle: typeof partial.gradientAngle === 'number' ? partial.gradientAngle : base.gradientAngle,
    baseMediaType: resolvedBaseMediaType,
    baseMediaUrl: rawBaseUrl,
    imageMotionStyle: resolvedImageMotionStyle,
    canvasOverlayOpacity: clampNum(partial.canvasOverlayOpacity, 0, 1.0, defaultOverlay),
  };
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function isValidHex(v?: string): boolean {
  return Boolean(v && /^#[0-9a-fA-F]{6}$/.test(v.trim()));
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return { r: 124, g: 58, b: 237 };
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function getDirectionVector(dir: MotionEngineConfig['direction']): { dx: number; dy: number; sign: number } {
  switch (dir) {
    case 'reverse':
      return { dx: -1, dy: -1, sign: -1 };
    case 'up':
      return { dx: 0.25, dy: -1, sign: 1 };
    case 'down':
      return { dx: -0.25, dy: 1, sign: 1 };
    case 'left':
      return { dx: -1, dy: 0.2, sign: -1 };
    case 'right':
      return { dx: 1, dy: -0.2, sign: 1 };
    default:
      return { dx: 1, dy: 1, sign: 1 };
  }
}

/* ============================================================================
 * 1. PRISM IMMERSIVE — 3D glass octahedrons, liquid chrome edges & holographic refraction
 * ========================================================================== */
function renderPrismImmersive(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  cfg: MotionEngineConfig
) {
  const dir = getDirectionVector(cfg.direction);
  const time = t * dir.sign;

  // Deep radial space base
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.05, w * 0.5, h * 0.5, w * 0.85);
  bg.addColorStop(0, cfg.secondaryColor);
  bg.addColorStop(0.45, cfg.primaryColor);
  bg.addColorStop(1, '#04020d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Holographic spectral light beams
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 4; i++) {
    const phase = time * 0.35 + i * 1.57;
    const bx = w * (0.2 + 0.6 * (0.5 + 0.5 * Math.sin(phase + i)));
    const by = h * (0.15 + 0.7 * (0.5 + 0.5 * Math.cos(phase * 0.8)));
    const grad = ctx.createLinearGradient(bx - w * 0.35, by - h * 0.3, bx + w * 0.35, by + h * 0.3);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.45, rgba(i % 2 === 0 ? cfg.accentColor : cfg.secondaryColor, 0.22 * cfg.lighting));
    grad.addColorStop(0.55, `rgba(255,255,255,${(0.14 * cfg.lighting).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();

  // 3D Octahedron Prisms with real 3D rotation & perspective projection
  const prismCount = Math.max(3, Math.round(6 * cfg.intensity));
  const verts: Array<[number, number, number]> = [
    [0, 1.35, 0],
    [1, 0, 0],
    [0, 0, 1],
    [-1, 0, 0],
    [0, 0, -1],
    [0, -1.35, 0],
  ];
  const faces: Array<[number, number, number]> = [
    [0, 1, 2],
    [0, 2, 3],
    [0, 3, 4],
    [0, 4, 1],
    [5, 2, 1],
    [5, 3, 2],
    [5, 4, 3],
    [5, 1, 4],
  ];

  for (let p = 0; p < prismCount; p++) {
    const depth = 0.45 + seededRand(p + 11) * 0.75;
    const baseX = (0.12 + seededRand(p + 23) * 0.76) * w;
    const baseY = (0.14 + seededRand(p + 37) * 0.72) * h;
    const floatX = Math.sin(time * (0.4 + p * 0.08) + p * 2.1) * w * 0.05 * cfg.intensity * dir.dx;
    const floatY = Math.cos(time * (0.35 + p * 0.07) + p * 1.4) * h * 0.06 * cfg.intensity * dir.dy;
    const cx = baseX + floatX;
    const cy = baseY + floatY;
    const size = Math.min(w, h) * (0.09 + depth * 0.12);

    const rotY = time * (0.38 + p * 0.06) + p;
    const rotX = Math.sin(time * 0.25 + p) * 0.6 + 0.3;
    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const cosX = Math.cos(rotX);
    const sinX = Math.sin(rotX);

    const projected = verts.map(([vx, vy, vz]) => {
      const x1 = vx * cosY - vz * sinY;
      const z1 = vx * sinY + vz * cosY;
      const y2 = vy * cosX - z1 * sinX;
      const z2 = vy * sinX + z1 * cosX;
      const persp = 3.6 / (3.6 - z2);
      return {
        x: cx + x1 * size * persp,
        y: cy + y2 * size * persp,
        z: z2,
      };
    });

    const sortedFaces = faces
      .map((f, fi) => ({
        f,
        fi,
        avgZ: (projected[f[0]].z + projected[f[1]].z + projected[f[2]].z) / 3,
      }))
      .sort((a, b) => a.avgZ - b.avgZ);

    for (const { f, fi } of sortedFaces) {
      const a = projected[f[0]];
      const b = projected[f[1]];
      const c = projected[f[2]];
      const grad = ctx.createLinearGradient(a.x, a.y, c.x, c.y);
      const isHighlight = fi % 3 === 0;
      grad.addColorStop(0, rgba(isHighlight ? cfg.accentColor : cfg.secondaryColor, 0.22 * depth));
      grad.addColorStop(0.55, `rgba(255,255,255,${(0.18 * depth * cfg.lighting).toFixed(3)})`);
      grad.addColorStop(1, rgba(cfg.primaryColor, 0.28 * depth));

      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = `rgba(255,255,255,${(0.32 * depth * cfg.lighting).toFixed(3)})`;
      ctx.lineWidth = Math.max(0.8, 1.6 * depth);
      ctx.stroke();
    }
  }

  // Subtle holographic floating chrome glints
  const sparkCount = Math.round(22 * cfg.particleDensity);
  for (let i = 0; i < sparkCount; i++) {
    const sx = ((seededRand(i + 91) * w + time * 26 * dir.dx * (0.4 + seededRand(i + 5))) % w + w) % w;
    const sy = ((seededRand(i + 141) * h + Math.sin(time + i) * 28 * dir.dy) % h + h) % h;
    const r = (1.5 + seededRand(i + 7) * 3.2) * (w / 1280);
    const alpha = 0.25 + 0.55 * Math.abs(Math.sin(time * 1.4 + i));
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(1, r), 0, Math.PI * 2);
    ctx.fillStyle = rgba(i % 2 === 0 ? cfg.accentColor : '#ffffff', alpha * cfg.lighting);
    ctx.fill();
  }
}

/* ============================================================================
 * 2. FLUID DIMENSION — Multi-layered organic fluid waves & continuous deformation
 * ========================================================================== */
function renderFluidDimension(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  cfg: MotionEngineConfig
) {
  const dir = getDirectionVector(cfg.direction);
  const time = t * dir.sign;

  const baseGrad = ctx.createLinearGradient(0, 0, w, h);
  baseGrad.addColorStop(0, cfg.primaryColor);
  baseGrad.addColorStop(0.55, '#071426');
  baseGrad.addColorStop(1, cfg.primaryColor);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Soft morphing liquid orbs underneath
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let b = 0; b < 4; b++) {
    const ox = w * (0.2 + b * 0.22 + 0.12 * Math.sin(time * 0.38 + b * 1.9) * dir.dx);
    const oy = h * (0.3 + 0.28 * Math.cos(time * 0.31 + b * 1.4) * dir.dy);
    const rad = Math.min(w, h) * (0.34 + 0.08 * Math.sin(time * 0.5 + b)) * cfg.intensity;
    const g = ctx.createRadialGradient(ox, oy, 0, ox, oy, rad);
    g.addColorStop(0, rgba(b % 2 === 0 ? cfg.accentColor : cfg.secondaryColor, 0.36 * cfg.lighting));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();

  // Layered harmonic silk fluid waves
  const waveLayers = 6;
  const steps = cfg.quality === 'low' ? 18 : 34;
  for (let l = 0; l < waveLayers; l++) {
    const ratio = l / (waveLayers - 1);
    const baseY = h * (0.22 + ratio * 0.62);
    const amp = h * (0.06 + 0.035 * Math.sin(l + 1)) * cfg.intensity;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const x = u * w;
      const wave1 = Math.sin(u * Math.PI * (2.2 + l * 0.35) + time * (0.7 + l * 0.14) * dir.dx) * amp;
      const wave2 = Math.cos(u * Math.PI * 4.1 - time * (0.45 + l * 0.09) + l * 1.7) * amp * 0.48;
      const y = baseY + wave1 + wave2;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();

    const waveGrad = ctx.createLinearGradient(0, baseY - amp, w, baseY + h * 0.35);
    waveGrad.addColorStop(0, rgba(l % 2 === 0 ? cfg.accentColor : cfg.secondaryColor, (0.2 + ratio * 0.14) * cfg.lighting));
    waveGrad.addColorStop(1, rgba(cfg.primaryColor, 0.12));
    ctx.fillStyle = waveGrad;
    ctx.fill();

    // Specular fluid crest line
    ctx.strokeStyle = rgba(l % 2 === 0 ? '#ffffff' : cfg.accentColor, 0.24 * cfg.lighting);
    ctx.lineWidth = Math.max(1, 2.2 * (w / 1280));
    ctx.stroke();
  }
}

/* ============================================================================
 * 3. KINETIC EDITORIAL — Precision architectural grid, sliding geometric panels & kinetic lines
 * ========================================================================== */
function renderKineticEditorial(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  cfg: MotionEngineConfig
) {
  const dir = getDirectionVector(cfg.direction);
  const time = t * dir.sign;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, cfg.primaryColor);
  grad.addColorStop(0.55, rgba(cfg.secondaryColor, 0.42));
  grad.addColorStop(1, '#060512');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural grid moving smoothly
  const cell = Math.max(48, Math.round(w / 14));
  const offsetX = ((time * 18 * dir.dx) % cell + cell) % cell;
  const offsetY = ((time * 12 * dir.dy) % cell + cell) % cell;
  ctx.strokeStyle = rgba(cfg.accentColor, 0.14 * cfg.lighting);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = offsetX; x < w; x += cell) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = offsetY; y < h; y += cell) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  // Sliding geometric editorial panels
  const panelCount = 5;
  for (let i = 0; i < panelCount; i++) {
    const pw = w * (0.14 + seededRand(i + 3) * 0.18);
    const ph = h * (0.28 + seededRand(i + 8) * 0.42);
    const travel = Math.sin(time * (0.36 + i * 0.09) + i * 1.6) * w * 0.08 * cfg.intensity * dir.dx;
    const travelY = Math.cos(time * (0.28 + i * 0.07) + i * 1.1) * h * 0.06 * cfg.intensity * dir.dy;
    const px = seededRand(i + 17) * (w - pw) + travel;
    const py = seededRand(i + 29) * (h - ph) + travelY;

    const pGrad = ctx.createLinearGradient(px, py, px + pw, py + ph);
    pGrad.addColorStop(0, rgba(cfg.secondaryColor, 0.34 * cfg.lighting));
    pGrad.addColorStop(1, rgba(cfg.primaryColor, 0.14));
    ctx.fillStyle = pGrad;
    ctx.fillRect(px, py, pw, ph);

    ctx.strokeStyle = rgba(cfg.accentColor, 0.35 * cfg.lighting);
    ctx.lineWidth = Math.max(1, 1.5 * (w / 1280));
    ctx.strokeRect(px, py, pw, ph);

    // Top editorial accent bar on panel
    ctx.fillStyle = rgba(cfg.accentColor, 0.65 * cfg.lighting);
    ctx.fillRect(px, py, pw * 0.38, Math.max(2, 4 * (w / 1280)));
  }

  // Sweeping kinetic guide beams
  for (let k = 0; k < 3; k++) {
    const scanY = (((time * (65 + k * 25) * dir.dy + k * h * 0.33) % h) + h) % h;
    const lineGrad = ctx.createLinearGradient(0, scanY, w, scanY);
    lineGrad.addColorStop(0, 'rgba(0,0,0,0)');
    lineGrad.addColorStop(0.5, rgba(cfg.accentColor, 0.45 * cfg.lighting));
    lineGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lineGrad;
    ctx.fillRect(0, scanY, w, Math.max(1.5, 2.5 * (w / 1280)));
  }
}

/* ============================================================================
 * 4. MONOLITH ARCHITECTURE — 3D perspective monumental slabs, cast shadows & camera pan
 * ========================================================================== */
function renderMonolithArchitecture(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  cfg: MotionEngineConfig
) {
  const dir = getDirectionVector(cfg.direction);
  const time = t * dir.sign;

  // Cinematic sky-to-floor architectural gradient
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#05060b');
  sky.addColorStop(0.55, cfg.primaryColor);
  sky.addColorStop(1, cfg.secondaryColor);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Slow camera drift
  const camX = Math.sin(time * 0.28) * w * 0.08 * cfg.intensity * dir.dx;
  const camY = Math.cos(time * 0.22) * h * 0.03 * cfg.intensity * dir.dy;
  const vpX = w * 0.5 + camX;
  const vpY = h * 0.46 + camY;

  // Backlight horizon glow behind monoliths
  const glow = ctx.createRadialGradient(vpX, vpY, w * 0.02, vpX, vpY, w * 0.52);
  glow.addColorStop(0, rgba(cfg.accentColor, 0.42 * cfg.lighting));
  glow.addColorStop(0.5, rgba(cfg.secondaryColor, 0.22 * cfg.lighting));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Perspective floor plane lines
  ctx.strokeStyle = rgba(cfg.accentColor, 0.16 * cfg.lighting);
  ctx.lineWidth = 1;
  for (let i = -6; i <= 6; i++) {
    ctx.beginPath();
    ctx.moveTo(vpX + i * w * 0.04, vpY + h * 0.08);
    ctx.lineTo(vpX + i * w * 0.28, h);
    ctx.stroke();
  }

  // Monumental 3D slabs receding into depth
  const columns = 7;
  for (let i = 0; i < columns; i++) {
    const slot = i - Math.floor(columns / 2);
    const zPhase = ((time * 0.16 + i * 0.19) % 1 + 1) % 1;
    const scale = 0.35 + zPhase * 0.95;
    const slabW = w * 0.085 * scale;
    const slabH = h * (0.48 + (i % 3) * 0.12) * scale;
    const x = vpX + slot * w * 0.15 * scale - slabW * 0.5;
    const y = h * 0.94 - slabH + (1 - scale) * h * 0.08;
    const sideW = slabW * 0.32 * (slot >= 0 ? -1 : 1);

    // Dynamic floor cast shadow
    ctx.fillStyle = `rgba(0,0,0,${(0.4 * scale).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(x, y + slabH);
    ctx.lineTo(x + slabW, y + slabH);
    ctx.lineTo(x + slabW + (x - vpX) * 0.3, h);
    ctx.lineTo(x + (x - vpX) * 0.3, h);
    ctx.closePath();
    ctx.fill();

    // Front monumental face
    const faceGrad = ctx.createLinearGradient(x, y, x, y + slabH);
    faceGrad.addColorStop(0, rgba(cfg.secondaryColor, 0.92));
    faceGrad.addColorStop(1, '#07080e');
    ctx.fillStyle = faceGrad;
    ctx.fillRect(x, y, slabW, slabH);

    // 3D side perspective face catching rim light
    ctx.beginPath();
    const edgeX = slot >= 0 ? x : x + slabW;
    ctx.moveTo(edgeX, y);
    ctx.lineTo(edgeX + sideW, y + slabH * 0.06);
    ctx.lineTo(edgeX + sideW, y + slabH);
    ctx.lineTo(edgeX, y + slabH);
    ctx.closePath();
    ctx.fillStyle = rgba(cfg.accentColor, 0.28 * scale * cfg.lighting);
    ctx.fill();

    // Crisp rim highlight
    ctx.strokeStyle = rgba(cfg.accentColor, 0.52 * scale * cfg.lighting);
    ctx.lineWidth = Math.max(1, 1.8 * scale);
    ctx.beginPath();
    ctx.moveTo(edgeX, y);
    ctx.lineTo(edgeX, y + slabH);
    ctx.stroke();
  }
}

/* ============================================================================
 * 5. HEAVENLY ATMOSPHERE — Volumetric god rays, atmospheric dust & soft mist clouds
 * ========================================================================== */
function renderHeavenlyAtmosphere(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  cfg: MotionEngineConfig
) {
  const dir = getDirectionVector(cfg.direction);
  const time = t * dir.sign;

  const sky = ctx.createRadialGradient(w * 0.5, h * 0.12, w * 0.04, w * 0.5, h * 0.55, w * 0.85);
  sky.addColorStop(0, rgba(cfg.accentColor, 0.5 * cfg.lighting));
  sky.addColorStop(0.38, cfg.secondaryColor);
  sky.addColorStop(1, cfg.primaryColor);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Volumetric slanted god-ray light shafts
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const rayCount = 7;
  for (let i = 0; i < rayCount; i++) {
    const spread = (i / (rayCount - 1) - 0.5) * 1.15;
    const sway = Math.sin(time * 0.35 + i * 1.1) * 0.08 * cfg.intensity;
    const topX = w * (0.5 + spread * 0.35 + sway);
    const botX = w * (0.5 + spread * 1.25 + sway * 1.4);
    const rayW = w * (0.07 + 0.04 * Math.sin(time * 0.4 + i));

    const rGrad = ctx.createLinearGradient(topX, 0, botX, h);
    rGrad.addColorStop(0, rgba(cfg.accentColor, 0.32 * cfg.lighting));
    rGrad.addColorStop(0.65, rgba(cfg.accentColor, 0.09 * cfg.lighting));
    rGrad.addColorStop(1, 'rgba(0,0,0,0)');

    ctx.fillStyle = rGrad;
    ctx.beginPath();
    ctx.moveTo(topX - rayW * 0.35, -20);
    ctx.lineTo(topX + rayW * 0.35, -20);
    ctx.lineTo(botX + rayW * 1.35, h + 20);
    ctx.lineTo(botX - rayW * 1.35, h + 20);
    ctx.closePath();
    ctx.fill();
  }

  // Soft layered atmospheric mist clouds
  for (let c = 0; c < 5; c++) {
    const cx = (((seededRand(c + 41) * w + time * (16 + c * 5) * dir.dx) % (w * 1.4)) + w * 1.4) % (w * 1.4) - w * 0.2;
    const cy = h * (0.28 + c * 0.14 + 0.04 * Math.sin(time * 0.3 + c));
    const rad = w * (0.26 + c * 0.05);
    const mGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    mGrad.addColorStop(0, rgba(cfg.accentColor, 0.14 * cfg.lighting));
    mGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mGrad;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();

  // Floating luminous atmospheric motes
  const dustCount = Math.round(46 * cfg.particleDensity);
  for (let i = 0; i < dustCount; i++) {
    const px = (((seededRand(i + 5) * w + Math.sin(time * 0.6 + i) * 35) % w) + w) % w;
    const py = (((seededRand(i + 77) * h + time * (18 + seededRand(i + 12) * 28) * (dir.dy || -1)) % h) + h) % h;
    const size = (1.2 + seededRand(i + 19) * 3.4) * (w / 1280);
    const twinkle = 0.25 + 0.75 * Math.pow(Math.sin(time * 1.5 + i * 2.3), 2);
    ctx.beginPath();
    ctx.arc(px, py, Math.max(0.9, size), 0, Math.PI * 2);
    ctx.fillStyle = rgba(cfg.accentColor, twinkle * 0.72 * cfg.lighting);
    ctx.fill();
  }
}

/* ============================================================================
 * 6. AURORA FLOW — Organic luminous aurora borealis curtains & spectral gradients
 * ========================================================================== */
function renderAuroraFlow(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  cfg: MotionEngineConfig
) {
  const dir = getDirectionVector(cfg.direction);
  const time = t * dir.sign;

  const night = ctx.createLinearGradient(0, 0, 0, h);
  night.addColorStop(0, '#020612');
  night.addColorStop(0.55, cfg.primaryColor);
  night.addColorStop(1, '#040917');
  ctx.fillStyle = night;
  ctx.fillRect(0, 0, w, h);

  // Faint twilight stars
  const stars = Math.round(28 * cfg.particleDensity);
  for (let s = 0; s < stars; s++) {
    const sx = seededRand(s + 3) * w;
    const sy = seededRand(s + 31) * h * 0.68;
    const alpha = 0.2 + 0.55 * Math.abs(Math.sin(time * 0.9 + s));
    ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
    ctx.fillRect(sx, sy, 2, 2);
  }

  // Vertical glowing aurora ribbon curtains
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const ribbons = 4;
  const cols = cfg.quality === 'low' ? 24 : 44;
  for (let r = 0; r < ribbons; r++) {
    const ribbonColor = r % 2 === 0 ? cfg.secondaryColor : cfg.accentColor;
    const baseY = h * (0.34 + r * 0.13);
    const curtainH = h * (0.28 + 0.08 * Math.sin(time * 0.4 + r)) * cfg.intensity;
    const colW = w / cols + 1.5;

    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const x = u * w;
      const wave =
        Math.sin(u * Math.PI * 2.6 + time * (0.55 + r * 0.12) * dir.dx + r * 1.8) * h * 0.1 +
        Math.cos(u * Math.PI * 5.2 - time * 0.35 + r) * h * 0.04;
      const y = baseY + wave;
      const shimmer = 0.45 + 0.55 * Math.sin(u * Math.PI * 3.5 + time * 1.1 + r * 2.1);

      const g = ctx.createLinearGradient(x, y - curtainH, x, y + curtainH * 0.45);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.42, rgba(ribbonColor, 0.28 * shimmer * cfg.lighting));
      g.addColorStop(0.75, rgba(r % 2 === 0 ? cfg.accentColor : '#ffffff', 0.14 * shimmer * cfg.lighting));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y - curtainH, colW, curtainH * 1.45);
    }
  }
  ctx.restore();
}

/* ============================================================================
 * 7. ABSTRACT LUXURY — Champagne gold metallic sheen, rotating rings & faceted geometry
 * ========================================================================== */
function renderAbstractLuxury(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  cfg: MotionEngineConfig
) {
  const dir = getDirectionVector(cfg.direction);
  const time = t * dir.sign;

  const base = ctx.createRadialGradient(w * 0.5, h * 0.48, w * 0.04, w * 0.5, h * 0.5, w * 0.8);
  base.addColorStop(0, cfg.secondaryColor);
  base.addColorStop(0.5, cfg.primaryColor);
  base.addColorStop(1, '#050403');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  // Diagonal champagne metallic specular light sweep
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const sweepPos = ((time * 0.18 * dir.dx) % 1.6 + 1.6) % 1.6 - 0.3;
  const sx = w * sweepPos;
  const sheen = ctx.createLinearGradient(sx - w * 0.25, 0, sx + w * 0.25, h);
  sheen.addColorStop(0, 'rgba(0,0,0,0)');
  sheen.addColorStop(0.45, rgba(cfg.accentColor, 0.2 * cfg.lighting));
  sheen.addColorStop(0.5, `rgba(255,248,230,${(0.24 * cfg.lighting).toFixed(3)})`);
  sheen.addColorStop(0.55, rgba(cfg.accentColor, 0.18 * cfg.lighting));
  sheen.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // Concentric rotating metallic perspective rings
  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.min(w, h) * 0.46;
  for (let i = 0; i < 4; i++) {
    const r = maxR * (0.42 + i * 0.19);
    const tilt = 0.42 + 0.14 * Math.sin(time * 0.32 + i * 1.1) * cfg.intensity;
    const rot = time * (0.18 - i * 0.03) * (i % 2 === 0 ? 1 : -1) + i * 0.5;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.scale(1, tilt);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(cfg.accentColor, (0.42 - i * 0.07) * cfg.lighting);
    ctx.lineWidth = Math.max(1.2, (3.2 - i * 0.45) * (w / 1280));
    ctx.stroke();
    ctx.restore();
  }

  // Faceted luxury gold diamonds drifting smoothly
  const gemCount = Math.max(3, Math.round(5 * cfg.intensity));
  for (let g = 0; g < gemCount; g++) {
    const angle = time * 0.24 + (g / gemCount) * Math.PI * 2;
    const orbitX = cx + Math.cos(angle) * w * (0.28 + (g % 2) * 0.12);
    const orbitY = cy + Math.sin(angle * 0.85) * h * (0.22 + (g % 2) * 0.1);
    const size = Math.min(w, h) * (0.045 + (g % 3) * 0.018);

    ctx.save();
    ctx.translate(orbitX, orbitY);
    ctx.rotate(time * 0.35 + g);
    const gGrad = ctx.createLinearGradient(-size, -size, size, size);
    gGrad.addColorStop(0, rgba('#fff7e0', 0.45 * cfg.lighting));
    gGrad.addColorStop(0.5, rgba(cfg.accentColor, 0.28 * cfg.lighting));
    gGrad.addColorStop(1, rgba(cfg.secondaryColor, 0.4));

    ctx.beginPath();
    ctx.moveTo(0, -size * 1.3);
    ctx.lineTo(size, 0);
    ctx.lineTo(0, size * 1.3);
    ctx.lineTo(-size, 0);
    ctx.closePath();
    ctx.fillStyle = gGrad;
    ctx.fill();
    ctx.strokeStyle = rgba('#fffbeb', 0.5 * cfg.lighting);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }
}

// ============================================================================
// 8. IMAGE MOTION ATMOSPHERE (Transparent ambient light & floating dust over Image/Video)
// ============================================================================
function renderImageMotionAtmosphere(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  cfg: MotionEngineConfig
) {
  const { dx, dy, sign } = getDirectionVector(cfg.direction);
  const intensity = cfg.intensity;
  const light = cfg.lighting;
  const ts = t * 0.45 * sign;

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const beamX = w * (0.5 + Math.sin(ts * 0.55) * 0.25 * dx);
  const beamY = h * (0.28 + Math.cos(ts * 0.4) * 0.14);
  const glow = ctx.createRadialGradient(beamX, beamY, 0, beamX, beamY, Math.max(w, h) * 0.65);
  glow.addColorStop(0, rgba(cfg.accentColor, 0.26 * light));
  glow.addColorStop(0.5, rgba(cfg.secondaryColor, 0.12 * light));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  const count = Math.round(28 * cfg.particleDensity);
  for (let i = 0; i < count; i++) {
    const sx = seededRand(i * 19.3 + 1.1);
    const sy = seededRand(i * 31.7 + 4.9);
    const sp = 0.014 + seededRand(i * 7.1 + 9.2) * 0.025;
    const rad = (1.5 + seededRand(i * 13.4 + 2.6) * 4.5) * (w / 960);
    const px = (((sx + t * sp * dx * 0.8 * intensity) % 1) + 1) % 1 * w;
    const py = (((sy + t * sp * dy * 0.65 * intensity) % 1) + 1) % 1 * h;
    const twinkle = 0.35 + 0.65 * Math.sin(t * (1.2 + (i % 4) * 0.3) + i * 2.1);
    const pGrad = ctx.createRadialGradient(px, py, 0, px, py, rad * 3);
    pGrad.addColorStop(0, rgba(cfg.accentColor, 0.55 * twinkle * light));
    pGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(px, py, rad * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function computeImageMotionTransform(
  t: number,
  style: ImageMotionStyle,
  intensity: number,
  direction: MotionDirection
): string {
  const amp = Math.max(0.1, Math.min(2.0, intensity));
  const dirVec = getDirectionVector(direction);
  const phase = t * 0.28 * dirVec.sign;

  switch (style) {
    case 'zoom_in': {
      const wave = (1 - Math.cos(phase)) * 0.5;
      const scale = 1.03 + wave * 0.14 * amp;
      const tx = Math.sin(phase * 0.6) * 1.4 * amp * dirVec.dx;
      const ty = Math.cos(phase * 0.5) * 0.9 * amp * dirVec.dy;
      return `translate3d(${tx.toFixed(2)}%, ${ty.toFixed(2)}%, 0) scale(${scale.toFixed(4)})`;
    }
    case 'zoom_out': {
      const wave = (1 + Math.cos(phase)) * 0.5;
      const scale = 1.03 + wave * 0.14 * amp;
      const tx = -Math.sin(phase * 0.55) * 1.3 * amp * dirVec.dx;
      const ty = -Math.cos(phase * 0.45) * 0.8 * amp * dirVec.dy;
      return `translate3d(${tx.toFixed(2)}%, ${ty.toFixed(2)}%, 0) scale(${scale.toFixed(4)})`;
    }
    case 'pan_drift': {
      const scale = 1.12 + 0.04 * amp;
      const tx = Math.sin(phase * 0.85) * 4.5 * amp * (dirVec.dx || 1);
      const ty = Math.cos(phase * 0.65) * 2.4 * amp * (dirVec.dy || 0.4);
      return `translate3d(${tx.toFixed(2)}%, ${ty.toFixed(2)}%, 0) scale(${scale.toFixed(4)})`;
    }
    case 'float_parallax': {
      const scale = 1.1 + 0.045 * amp;
      const tx = Math.sin(phase * 0.9) * 3.1 * amp * dirVec.dx;
      const ty = Math.cos(phase * 0.72) * 2.2 * amp;
      const rot = Math.sin(phase * 0.52) * 1.15 * amp;
      return `translate3d(${tx.toFixed(2)}%, ${ty.toFixed(2)}%, 0) scale(${scale.toFixed(4)}) rotate(${rot.toFixed(3)}deg)`;
    }
    case 'breathe': {
      const wave = Math.sin(phase * 1.1);
      const scale = 1.06 + wave * 0.045 * amp;
      const ty = Math.sin(phase * 0.7) * 0.9 * amp;
      return `translate3d(0%, ${ty.toFixed(2)}%, 0) scale(${scale.toFixed(4)})`;
    }
    case 'ken_burns':
    default: {
      const zoomWave = (Math.sin(phase * 0.7) + 1) * 0.5;
      const scale = 1.05 + zoomWave * 0.13 * amp;
      const tx = Math.sin(phase * 0.58) * 3.4 * amp * dirVec.dx;
      const ty = Math.cos(phase * 0.46) * 2.1 * amp * dirVec.dy;
      return `translate3d(${tx.toFixed(2)}%, ${ty.toFixed(2)}%, 0) scale(${scale.toFixed(4)})`;
    }
  }
}

function drawMotionPresetFrame(
  ctx: CanvasRenderingContext2D,
  preset: MotionEnginePresetId,
  w: number,
  h: number,
  t: number,
  cfg: MotionEngineConfig
) {
  ctx.clearRect(0, 0, w, h);
  switch (preset) {
    case 'prism_immersive':
      renderPrismImmersive(ctx, w, h, t, cfg);
      break;
    case 'fluid_dimension':
      renderFluidDimension(ctx, w, h, t, cfg);
      break;
    case 'kinetic_editorial':
      renderKineticEditorial(ctx, w, h, t, cfg);
      break;
    case 'monolith_architecture':
      renderMonolithArchitecture(ctx, w, h, t, cfg);
      break;
    case 'heavenly_atmosphere':
      renderHeavenlyAtmosphere(ctx, w, h, t, cfg);
      break;
    case 'aurora_flow':
      renderAuroraFlow(ctx, w, h, t, cfg);
      break;
    case 'abstract_luxury':
      renderAbstractLuxury(ctx, w, h, t, cfg);
      break;
    case 'image_motion':
      renderImageMotionAtmosphere(ctx, w, h, t, cfg);
      break;
  }
}

export interface MotionCanvasRendererProps {
  preset: MotionEnginePresetId;
  config?: Partial<MotionEngineConfig> | null;
  paused?: boolean;
  lowSpecMode?: boolean;
  thumbnailMode?: boolean;
  monitorMode?: boolean;
  className?: string;
}

export const MotionCanvasRenderer = React.memo(function MotionCanvasRenderer({
  preset,
  config,
  paused = false,
  lowSpecMode = false,
  thumbnailMode = false,
  monitorMode = false,
  className = '',
}: MotionCanvasRendererProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaLayerRef = useRef<HTMLImageElement | null>(null);
  const videoLayerRef = useRef<HTMLVideoElement | null>(null);
  const configSignature = useMemo(() => (config ? JSON.stringify(config) : ''), [config]);
  const resolved = useMemo(
    () => resolveMotionEngineConfig(preset, config),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [preset, configSignature]
  );

  const effectiveBaseMediaType: 'none' | 'image' | 'video' =
    preset === 'image_motion'
      ? resolved.baseMediaType === 'video'
        ? 'video'
        : 'image'
      : resolved.baseMediaType === 'image' || resolved.baseMediaType === 'video'
      ? resolved.baseMediaType
      : 'none';

  const rawBaseUrl =
    effectiveBaseMediaType !== 'none'
      ? resolved.baseMediaUrl || (preset === 'image_motion' ? DEFAULT_IMAGE_MOTION_URL : '')
      : '';
  const resolvedBaseUrl = useResolvedMediaUrl(rawBaseUrl || undefined) || rawBaseUrl;
  const hasBaseMedia = effectiveBaseMediaType !== 'none' && Boolean(resolvedBaseUrl);
  const overlayOpacity = hasBaseMedia
    ? Math.max(0, Math.min(1, resolved.canvasOverlayOpacity ?? (preset === 'image_motion' ? 0.25 : 0.72)))
    : 1;

  useEffect(() => {
    const vid = videoLayerRef.current;
    if (!vid || effectiveBaseMediaType !== 'video') return;
    try {
      vid.playbackRate = Math.max(0.25, Math.min(3.0, resolved.speed || 1));
    } catch {
      // ignore unsupported playbackRate on some codecs
    }
    if (paused || thumbnailMode) {
      vid.pause();
    } else {
      void vid.play().catch(() => {
        // autoplay muted fallback
      });
    }
  }, [effectiveBaseMediaType, resolvedBaseUrl, resolved.speed, paused, thumbnailMode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const effectiveQuality = lowSpecMode ? 'low' : resolved.quality;
    const scaleRatio = thumbnailMode
      ? 0.45
      : monitorMode
      ? 0.6
      : effectiveQuality === 'low'
      ? 0.55
      : effectiveQuality === 'medium'
      ? 0.78
      : Math.min(1.25, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    const targetFrameIntervalMs =
      thumbnailMode || paused
        ? 1000
        : monitorMode
        ? lowSpecMode
          ? 1000 / 15
          : 1000 / 24
        : effectiveQuality === 'low'
        ? 1000 / 24
        : 1000 / 60;

    let width = thumbnailMode ? 240 : 640;
    let height = thumbnailMode ? 135 : 360;
    let elapsedSec = 2.4;

    const applyMediaTransform = (sec: number) => {
      if (effectiveBaseMediaType === 'image' && mediaLayerRef.current) {
        mediaLayerRef.current.style.transform = computeImageMotionTransform(
          sec,
          resolved.imageMotionStyle || 'ken_burns',
          resolved.intensity,
          resolved.direction
        );
      }
    };

    const drawFrame = () => {
      applyMediaTransform(elapsedSec);
      if (overlayOpacity > 0.005) {
        drawMotionPresetFrame(ctx, preset, width, height, elapsedSec, resolved);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    // Fast path for static gallery thumbnails: fixed lightweight 240x135 canvas,
    // ZERO synchronous getBoundingClientRect() layout reflows & ZERO ResizeObservers!
    if (thumbnailMode) {
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      drawFrame();
      return;
    }

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(120, Math.round(rect.width || 640));
      const cssH = Math.max(68, Math.round(rect.height || 360));
      width = Math.max(120, Math.round(cssW * scaleRatio));
      height = Math.max(68, Math.round(cssH * scaleRatio));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      drawFrame();
    };

    let lastTs = performance.now();
    let lastDrawTs = 0;
    let rafId = 0;
    let disposed = false;

    resize();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(() => {
        if (!disposed) resize();
      });
      ro.observe(canvas);
    }

    if (paused) {
      drawFrame();
      return () => {
        disposed = true;
        ro?.disconnect();
      };
    }

    const tick = (now: number) => {
      if (disposed) return;
      if (typeof document !== 'undefined' && document.hidden) {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(tick);
      if (now - lastDrawTs < targetFrameIntervalMs - 2) return;
      const dt = Math.min(0.1, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      lastDrawTs = now;
      elapsedSec += dt * resolved.speed;
      drawFrame();
    };

    const handleVisibility = () => {
      if (disposed) return;
      if (!document.hidden && rafId === 0) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }
    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
      ro?.disconnect();
    };
  }, [preset, resolved, paused, lowSpecMode, thumbnailMode, monitorMode, effectiveBaseMediaType, overlayOpacity]);

  const filterStyle = resolved.brightness !== 1 ? `brightness(${resolved.brightness})` : undefined;

  return (
    <div
      aria-hidden="true"
      className={`absolute inset-0 w-full h-full overflow-hidden pointer-events-none ${className}`}
      style={{ backgroundColor: resolved.primaryColor }}
    >
      {hasBaseMedia && effectiveBaseMediaType === 'video' ? (
        <video
          ref={videoLayerRef}
          key={resolvedBaseUrl}
          src={resolvedBaseUrl}
          autoPlay={!paused && !thumbnailMode}
          preload={thumbnailMode ? 'none' : 'auto'}
          loop
          muted
          playsInline
          className="absolute inset-0 w-full h-full object-cover will-change-transform"
          style={{
            opacity: resolved.opacity,
            filter: filterStyle,
          }}
        />
      ) : hasBaseMedia && effectiveBaseMediaType === 'image' ? (
        <img
          ref={mediaLayerRef}
          src={resolvedBaseUrl}
          alt=""
          loading={thumbnailMode ? 'lazy' : 'eager'}
          decoding="async"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover will-change-transform"
          style={{
            opacity: resolved.opacity,
            filter: filterStyle,
            transformOrigin: 'center center',
          }}
        />
      ) : null}

      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none block"
        style={{
          opacity: hasBaseMedia ? overlayOpacity * resolved.opacity : resolved.opacity,
          filter: filterStyle,
          mixBlendMode: hasBaseMedia && preset !== 'image_motion' ? 'screen' : undefined,
        }}
      />
    </div>
  );
});
