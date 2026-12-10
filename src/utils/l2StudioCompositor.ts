import type { Garment, LightingMoodId, OutfitSelection, VirtualSelfProfile } from '../types/wardrobe';
import {
  applyFilmLookToImageData,
  DEFAULT_FILM_LOOK,
  FILM_PRESETS,
  isFilmLookActive,
  sanitizeFilmLook,
  serializeFilmLookKey,
  type FilmLookConfig,
} from './filmLook';

export type StudioGradeId = 'atelier-natural' | 'leica-warm' | 'editorial-monochrome';

export interface StudioGradeSpec {
  id: StudioGradeId;
  label: string;
  subtitle: string;
  cssFilter: string;
  vignetteAlpha: number;
  warmTint: string;
}

export const STUDIO_GRADES: Record<StudioGradeId, StudioGradeSpec> = {
  'atelier-natural': {
    id: 'atelier-natural',
    label: '自然画报精修',
    subtitle: '高宽容度棚拍色彩 · 织物肌理微锐化',
    cssFilter: 'contrast(1.06) saturate(1.05) brightness(1.01)',
    vignetteAlpha: 0.16,
    warmTint: 'rgba(246, 239, 226, 0.06)',
  },
  'leica-warm': {
    id: 'leica-warm',
    label: '暖调胶片影棚',
    subtitle: '3800K 柔和胶片层次 · 凸显羊毛与织金光泽',
    cssFilter: 'contrast(1.09) saturate(1.08) sepia(0.11) brightness(1.02)',
    vignetteAlpha: 0.22,
    warmTint: 'rgba(214, 174, 118, 0.09)',
  },
  'editorial-monochrome': {
    id: 'editorial-monochrome',
    label: '建筑冷调成片',
    subtitle: '高对比廓形雕刻 · 聚焦剪裁线条与比例',
    cssFilter: 'contrast(1.13) saturate(0.84) brightness(0.99)',
    vignetteAlpha: 0.24,
    warmTint: 'rgba(46, 64, 82, 0.08)',
  },
};

export interface VisualTailoringCritique {
  headline: string;
  proportionScore: number;
  colorHarmonyScore: number;
  tailoringNote: string;
  lightingFeedback: string;
  stylingTip: string;
  occasion: string;
  suggestedLightingMood?: LightingMoodId;
}

export interface L2StudioRenderRecord {
  id: string;
  cacheKey: string;
  createdAt: string;
  gradeId: StudioGradeId;
  lightingMood: LightingMoodId;
  filmLook?: FilmLookConfig;
  /** Live L1 frame captured before L2 studio plate compositing */
  l1SnapshotUrl: string;
  /** High-resolution studio editorial composited plate (3:4) */
  l2PlateDataUrl: string;
  /** Clean frameless studio-graded portrait texture (without editorial footer or baked grain) for 2.5D mirror stage inspection */
  l2MirrorTextureUrl?: string;
  /** Optional live Gemini visual critique */
  critique?: VisualTailoringCritique;
  critiqueError?: string;
  durationMs: number;
  garmentNames: string[];
  includesHuashang: boolean;
}

/**
 * Builds a deterministic session cache key for L2 studio renders so repeated demos
 * of the same outfit + grade + lighting + film look reuse the generated plate instantly.
 */
export function buildL2CacheKey(params: {
  outfit: OutfitSelection;
  gradeId: StudioGradeId;
  lightingMood: LightingMoodId;
  heightCm: number;
  hasCustomPortrait: boolean;
  filmLook?: FilmLookConfig;
}): string {
  const slots = [
    params.outfit.outerwearId ?? '-',
    params.outfit.topId ?? '-',
    params.outfit.dressId ?? '-',
    params.outfit.bottomId ?? '-',
    params.outfit.shoesId ?? '-',
  ].join('|');
  const filmKey = serializeFilmLookKey(params.filmLook ?? DEFAULT_FILM_LOOK);
  return `${slots}::${params.gradeId}::${params.lightingMood}::${params.heightCm}::${params.hasCustomPortrait ? 'self' : 'mannequin'}::${filmKey}`;
}

function loadBrowserImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('无法加载试衣间画面，请稍后重试。'));
    img.src = src;
  });
}

/**
 * Generates a high-resolution 3:4 Studio Editorial Plate on an offscreen Canvas
 * from the active L1 WebGL fitting snapshot (or fallback look asset), applying
 * subtle darkroom tonal grading, micro-vignette, palette swatches & tailoring header
 * so the user can compare L1 live preview vs. polished L2 editorial lookbook output.
 */
export async function composeL2StudioPlate(params: {
  sourceImageUrl: string;
  gradeId: StudioGradeId;
  wornList: Garment[];
  profile: VirtualSelfProfile;
  lightingLabel: string;
  filmLook?: FilmLookConfig;
}): Promise<{ l2PlateDataUrl: string; l2MirrorTextureUrl: string; durationMs: number }> {
  const startedAt = performance.now();
  const img = await loadBrowserImage(params.sourceImageUrl);
  const grade = STUDIO_GRADES[params.gradeId];
  const film = sanitizeFilmLook(params.filmLook);

  const outW = 900;
  const outH = 1200;
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('当前浏览器不支持影棚画报合成。');
  }

  // 1. Studio matte alabaster base
  ctx.fillStyle = '#ECEAE4';
  ctx.fillRect(0, 0, outW, outH);

  // 2. Center-cover draw with editorial tonal grade
  const srcRatio = img.width / Math.max(1, img.height);
  const dstRatio = outW / outH;
  let drawW = outW;
  let drawH = outH;
  let offsetX = 0;
  let offsetY = 0;

  if (srcRatio > dstRatio) {
    drawH = outH;
    drawW = outH * srcRatio;
    offsetX = (outW - drawW) / 2;
  } else {
    drawW = outW;
    drawH = outW / srcRatio;
    offsetY = (outH - drawH) / 2;
  }

  ctx.save();
  ctx.filter = grade.cssFilter;
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
  ctx.restore();

  // 3. Soft directional studio tint glaze
  ctx.fillStyle = grade.warmTint;
  ctx.fillRect(0, 0, outW, outH);

  // 4. Subtle Leica optical studio vignette
  const vig = ctx.createRadialGradient(
    outW * 0.5,
    outH * 0.46,
    outW * 0.28,
    outW * 0.5,
    outH * 0.5,
    outH * 0.72,
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, `rgba(18,17,15,${grade.vignetteAlpha})`);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, outW, outH);

  // Capture clean frameless darkroom-graded portrait before applying film grain & editorial footer
  // so 2.5D Mirror Stage can render live WebGL Film Look on top without double-baking grain
  const l2MirrorTextureUrl = canvas.toDataURL('image/jpeg', 0.92);

  // 4.5 Apply pixel-accurate Analog Film Look (grain, vintage split toning, fade, halation)
  if (isFilmLookActive(film)) {
    try {
      const frame = ctx.getImageData(0, 0, outW, outH);
      applyFilmLookToImageData(frame, film);
      ctx.putImageData(frame, 0, 0);
    } catch {
      // Ignore cross-origin canvas read errors if any external asset ever lacks CORS
    }
  }

  // 5. Crisp bottom gallery editorial footer band (non-obstructive, 8% height)
  const bandH = 92;
  const gradBottom = ctx.createLinearGradient(0, outH - bandH - 40, 0, outH);
  gradBottom.addColorStop(0, 'rgba(20, 20, 22, 0)');
  gradBottom.addColorStop(1, 'rgba(20, 20, 22, 0.78)');
  ctx.fillStyle = gradBottom;
  ctx.fillRect(0, outH - bandH - 40, outW, bandH + 40);

  // Hairline editorial border
  ctx.strokeStyle = 'rgba(244, 242, 238, 0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(20, 20, outW - 40, outH - 40);

  // Editorial imprint right-aligned so it remains unobstructed on the right half of L1/L2 split view
  ctx.save();
  ctx.textAlign = 'right';
  ctx.fillStyle = '#F4F2EE';
  ctx.font = '600 20px "Noto Serif SC", Georgia, serif';
  ctx.fillText('衣序 · L2 影棚精修画报', outW - 38, outH - 64);

  ctx.fillStyle = 'rgba(244, 242, 238, 0.76)';
  ctx.font = '400 13px "Noto Sans SC", system-ui, sans-serif';
  const filmTag = isFilmLookActive(film) ? ` · ${FILM_PRESETS[film.presetId].shortLabel}` : '';
  const subtitle = `${grade.label}${filmTag} · ${params.lightingLabel} · ${params.profile.heightCm}cm`;
  ctx.fillText(subtitle, outW - 38, outH - 42);
  ctx.restore();

  // Palette swatches bottom-right
  const uniqueColors = Array.from(new Set(params.wornList.map((g) => g.primaryColor))).slice(0, 5);
  const swatchSize = 16;
  const gap = 8;
  const totalSwatchW = uniqueColors.length * swatchSize + Math.max(0, uniqueColors.length - 1) * gap;
  let sx = outW - 38 - totalSwatchW;
  for (const hex of uniqueColors) {
    ctx.fillStyle = hex;
    ctx.beginPath();
    ctx.arc(sx + swatchSize / 2, outH - 22, swatchSize / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    sx += swatchSize + gap;
  }

  const l2PlateDataUrl = canvas.toDataURL('image/jpeg', 0.92);
  const durationMs = Math.max(120, Math.round(performance.now() - startedAt));
  return { l2PlateDataUrl, l2MirrorTextureUrl, durationMs };
}
