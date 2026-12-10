export type FilmPresetId =
  | 'clean'
  | 'kodak-portra'
  | 'fuji-pro400h'
  | 'cinestill-800t'
  | 'leica-mono'
  | 'vintage-1994';

export interface FilmLookConfig {
  presetId: FilmPresetId;
  /** Organic 35mm silver-halide grain strength (0..1) */
  grain: number;
  /** Lifted matte black / shadow fade amount (0..1) */
  fade: number;
  /** Fine white-balance temperature shift (-1 cool .. +1 warm) */
  warmth: number;
  /** Optical highlight halation bloom & classic lens vignette (0..1) */
  halation: number;
}

export interface FilmGradeCurve {
  contrast: number;
  saturation: number;
  monoAmount: number;
  splitStrength: number;
  shadowTint: [number, number, number];
  highlightTint: [number, number, number];
}

export interface FilmPresetSpec {
  id: FilmPresetId;
  label: string;
  shortLabel: string;
  subtitle: string;
  swatchPrimary: string;
  swatchSecondary: string;
  defaults: Omit<FilmLookConfig, 'presetId'>;
  grade: FilmGradeCurve;
}

export const FILM_PRESETS: Record<FilmPresetId, FilmPresetSpec> = {
  clean: {
    id: 'clean',
    label: '原片自然',
    shortLabel: '原片',
    subtitle: '中性影棚色彩 · 零颗粒无色偏',
    swatchPrimary: '#E8E5DE',
    swatchSecondary: '#8B877E',
    defaults: { grain: 0, fade: 0, warmth: 0, halation: 0 },
    grade: {
      contrast: 1.0,
      saturation: 1.0,
      monoAmount: 0,
      splitStrength: 0,
      shadowTint: [0, 0, 0],
      highlightTint: [0, 0, 0],
    },
  },
  'kodak-portra': {
    id: 'kodak-portra',
    label: 'Portra 400 暖胶片',
    shortLabel: 'Portra 400',
    subtitle: '柔润杏金肤色 · 温和暗部灰度与细腻 35mm 颗粒',
    swatchPrimary: '#E6C69C',
    swatchSecondary: '#6F5847',
    defaults: { grain: 0.28, fade: 0.22, warmth: 0.28, halation: 0.24 },
    grade: {
      contrast: 1.05,
      saturation: 1.03,
      monoAmount: 0,
      splitStrength: 0.58,
      shadowTint: [0.055, 0.032, 0.015],
      highlightTint: [0.065, 0.038, -0.015],
    },
  },
  'fuji-pro400h': {
    id: 'fuji-pro400h',
    label: 'Fuji 400H 清冷青胶',
    shortLabel: 'Fuji 400H',
    subtitle: '通透清雅青调暗部 · 奶油柔和高光画报质感',
    swatchPrimary: '#C4D7CE',
    swatchSecondary: '#4B6361',
    defaults: { grain: 0.24, fade: 0.18, warmth: -0.22, halation: 0.2 },
    grade: {
      contrast: 1.04,
      saturation: 0.94,
      monoAmount: 0,
      splitStrength: 0.62,
      shadowTint: [-0.028, 0.035, 0.042],
      highlightTint: [0.025, 0.03, 0.012],
    },
  },
  'cinestill-800t': {
    id: 'cinestill-800t',
    label: 'CineStill 800T 电影夜调',
    shortLabel: '800T 电影',
    subtitle: '钨丝冷青阴影 · 高光微红暖晕与影院宽容度',
    swatchPrimary: '#D98E6C',
    swatchSecondary: '#2C4D5E',
    defaults: { grain: 0.36, fade: 0.16, warmth: -0.14, halation: 0.48 },
    grade: {
      contrast: 1.11,
      saturation: 1.06,
      monoAmount: 0,
      splitStrength: 0.72,
      shadowTint: [-0.04, 0.022, 0.068],
      highlightTint: [0.085, 0.022, -0.02],
    },
  },
  'leica-mono': {
    id: 'leica-mono',
    label: 'Ilford HP5 黑白银盐',
    shortLabel: 'HP5 银盐',
    subtitle: '雕塑感高反差银盐黑白 · 绒面黑位与经典粗粒',
    swatchPrimary: '#D4D2CC',
    swatchSecondary: '#242426',
    defaults: { grain: 0.42, fade: 0.14, warmth: 0.05, halation: 0.26 },
    grade: {
      contrast: 1.18,
      saturation: 0.0,
      monoAmount: 1.0,
      splitStrength: 0.22,
      shadowTint: [0.012, 0.01, 0.005],
      highlightTint: [0.018, 0.015, 0.008],
    },
  },
  'vintage-1994': {
    id: 'vintage-1994',
    label: '1994 复古杂志感',
    shortLabel: '94 复古',
    subtitle: '怀旧橄榄棕褪色曲线 · 纸媒画报柔焦与边缘暗角',
    swatchPrimary: '#D5B88E',
    swatchSecondary: '#545340',
    defaults: { grain: 0.38, fade: 0.34, warmth: 0.34, halation: 0.36 },
    grade: {
      contrast: 1.06,
      saturation: 0.84,
      monoAmount: 0.14,
      splitStrength: 0.74,
      shadowTint: [0.032, 0.036, 0.008],
      highlightTint: [0.072, 0.044, -0.028],
    },
  },
};

export const FILM_PRESET_ORDER: FilmPresetId[] = [
  'clean',
  'kodak-portra',
  'fuji-pro400h',
  'cinestill-800t',
  'leica-mono',
  'vintage-1994',
];

export const DEFAULT_FILM_LOOK: FilmLookConfig = {
  presetId: 'clean',
  grain: 0,
  fade: 0,
  warmth: 0,
  halation: 0,
};

function clamp01(v: number): number {
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
}

function clampNeg1To1(v: number): number {
  return Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0;
}

export function sanitizeFilmLook(config?: Partial<FilmLookConfig> | null): FilmLookConfig {
  const presetId: FilmPresetId =
    config?.presetId && config.presetId in FILM_PRESETS ? config.presetId : 'clean';
  return {
    presetId,
    grain: clamp01(config?.grain ?? 0),
    fade: clamp01(config?.fade ?? 0),
    warmth: clampNeg1To1(config?.warmth ?? 0),
    halation: clamp01(config?.halation ?? 0),
  };
}

export function applyFilmPreset(presetId: FilmPresetId): FilmLookConfig {
  const spec = FILM_PRESETS[presetId] ?? FILM_PRESETS.clean;
  return {
    presetId: spec.id,
    ...spec.defaults,
  };
}

export function isFilmLookActive(config?: FilmLookConfig | null): boolean {
  if (!config) return false;
  return (
    config.presetId !== 'clean' ||
    config.grain > 0.005 ||
    config.fade > 0.005 ||
    Math.abs(config.warmth) > 0.005 ||
    config.halation > 0.005
  );
}

export function serializeFilmLookKey(config?: FilmLookConfig | null): string {
  const c = sanitizeFilmLook(config);
  return `${c.presetId}:${Math.round(c.grain * 100)}:${Math.round(c.fade * 100)}:${Math.round(c.warmth * 100)}:${Math.round(c.halation * 100)}`;
}

export interface ResolvedFilmUniformData {
  /** (grain, fade, warmth, halation) */
  params: [number, number, number, number];
  /** (contrast, saturation, monoAmount, splitStrength) */
  tone: [number, number, number, number];
  shadowTint: [number, number, number];
  highlightTint: [number, number, number];
}

export function resolveFilmUniformData(config?: FilmLookConfig | null): ResolvedFilmUniformData {
  const c = sanitizeFilmLook(config);
  const spec = FILM_PRESETS[c.presetId];
  return {
    params: [c.grain, c.fade, c.warmth, c.halation],
    tone: [
      spec.grade.contrast,
      spec.grade.saturation,
      spec.grade.monoAmount,
      spec.grade.splitStrength,
    ],
    shadowTint: [...spec.grade.shadowTint],
    highlightTint: [...spec.grade.highlightTint],
  };
}

/**
 * Applies the exact editorial Film Look curve (split toning, warmth, contrast, matte fade,
 * optical highlight halation/vignette, and luminance-weighted 35mm organic grain) directly
 * to a Canvas 2D ImageData buffer for high-resolution L2 Studio Plate darkroom rendering.
 */
export function applyFilmLookToImageData(
  imageData: ImageData,
  config?: FilmLookConfig | null,
): void {
  if (!isFilmLookActive(config)) return;

  const { params, tone, shadowTint, highlightTint } = resolveFilmUniformData(config);
  const [grainAmt, fadeAmt, warmthAmt, halationAmt] = params;
  const [contrast, saturation, monoAmount, splitStrength] = tone;

  const { data, width, height } = imageData;
  const invW = 1 / Math.max(1, width);
  const invH = 1 / Math.max(1, height);

  // Fast deterministic PRNG (Mulberry32-style integer hash) for authentic photographic grain
  for (let y = 0; y < height; y++) {
    const ny = y * invH - 0.5;
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      let r = data[idx] / 255;
      let g = data[idx + 1] / 255;
      let b = data[idx + 2] / 255;

      // 1. Filmic contrast curve around 0.5 mid-gray
      r = (r - 0.5) * contrast + 0.5;
      g = (g - 0.5) * contrast + 0.5;
      b = (b - 0.5) * contrast + 0.5;

      // 2. White-balance warmth shift (-1 cool cyan .. +1 warm gold)
      if (Math.abs(warmthAmt) > 0.001) {
        r += warmthAmt * 0.075;
        g += warmthAmt * 0.018;
        b -= warmthAmt * 0.082;
      }

      // 3. Saturation & Silver-Halide Monochrome blend
      const lum = Math.max(0, Math.min(1, r * 0.299 + g * 0.587 + b * 0.114));
      if (monoAmount > 0.001) {
        // Red-weighted portrait silver curve makes skin luminous and shadows sculpted
        const silverLum = Math.max(0, Math.min(1, r * 0.36 + g * 0.52 + b * 0.12));
        r = r + (silverLum - r) * monoAmount;
        g = g + (silverLum - g) * monoAmount;
        b = b + (silverLum - b) * monoAmount;
      } else if (Math.abs(saturation - 1) > 0.001) {
        r = lum + (r - lum) * saturation;
        g = lum + (g - lum) * saturation;
        b = lum + (b - lum) * saturation;
      }

      // 4. Split-toning (shadows vs highlights)
      if (splitStrength > 0.001) {
        const shadowW = (1 - lum) * (1 - lum) * splitStrength;
        const highW = lum * lum * splitStrength;
        r += shadowTint[0] * shadowW + highlightTint[0] * highW;
        g += shadowTint[1] * shadowW + highlightTint[1] * highW;
        b += shadowTint[2] * shadowW + highlightTint[2] * highW;
      }

      // 5. Matte black lift (film fade toe)
      if (fadeAmt > 0.001) {
        const lift = fadeAmt * 0.11;
        r = lift + r * (1 - lift * 0.72);
        g = lift * 0.98 + g * (1 - lift * 0.72);
        b = lift * 0.94 + b * (1 - lift * 0.72);
      }

      // 6. Optical highlight halation glow + subtle vintage lens vignette
      if (halationAmt > 0.001) {
        const hl = Math.max(0, (lum - 0.62) / 0.38);
        const bloom = hl * hl * halationAmt;
        r += bloom * 0.11;
        g += bloom * 0.052;
        b += bloom * 0.02;

        const nx = x * invW - 0.5;
        const dist = Math.hypot(nx * 1.18, ny * 1.18);
        const vig = 1 - Math.max(0, Math.min(1, (dist - 0.38) / 0.55)) * halationAmt * 0.24;
        r *= vig;
        g *= vig;
        b *= vig;
      }

      // 7. Organic luminance-weighted 35mm film grain (strongest in midtones)
      if (grainAmt > 0.001) {
        let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        const n1 = ((h ^ (h >>> 16)) >>> 0) / 4294967295;
        const n2 = (((h * 1664525 + 1013904223) >>> 0) / 4294967295);
        // Triangular distribution approximates real photographic silver grain clusters
        const triNoise = (n1 + n2 - 1.0);
        const midWeight = 1.0 - Math.abs(lum - 0.5) * 1.35;
        const delta = triNoise * grainAmt * (0.048 + Math.max(0.18, midWeight) * 0.068);
        r += delta;
        g += delta * 0.96;
        b += delta * 0.92;
      }

      data[idx] = Math.max(0, Math.min(255, Math.round(r * 255)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
    }
  }
}
