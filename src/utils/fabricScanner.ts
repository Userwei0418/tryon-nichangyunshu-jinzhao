import { rgbToHex, SKIN_TONE_PRESETS, hexToRgb } from './wardrobeLogic';
import type { FabricType, GarmentCategory, GarmentSilhouette, SeasonTag } from '../types/wardrobe';

export interface LocalScanExtraction {
  studioPreviewUrl: string;
  swatchDataUrl: string;
  primaryColor: string;
  accentColor: string;
  rawBase64: string;
  mimeType: string;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('无法读取该图片，请更换 JPG / PNG / WebP 格式照片。'));
    img.src = src;
  });
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('文件读取失败，请重试。'));
    reader.readAsDataURL(file);
  });
}

/**
 * Digitizes a user-uploaded garment photograph right in the browser:
 * 1. Samples edge pixels to estimate background tone and softly normalizes it to studio #F4F4F2.
 * 2. Extracts dominant primary & secondary fabric colors from foreground garment pixels.
 * 3. Extracts a seamless mirrored 256x256 fabric texture swatch from the central textile region
 *    so the user's real clothing fabric drapes directly onto the 3D virtual avatar.
 */
export async function processGarmentPhoto(dataUrl: string): Promise<LocalScanExtraction> {
  const img = await loadImage(dataUrl);

  const targetW = 480;
  const targetH = 640;
  const workCanvas = document.createElement('canvas');
  workCanvas.width = targetW;
  workCanvas.height = targetH;
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('当前浏览器不支持画布扫描处理。');
  }

  // Fit image centered with generous studio margin
  ctx.fillStyle = '#F4F4F2';
  ctx.fillRect(0, 0, targetW, targetH);

  const scale = Math.min((targetW * 0.86) / img.width, (targetH * 0.88) / img.height);
  const drawW = Math.round(img.width * scale);
  const drawH = Math.round(img.height * scale);
  const drawX = Math.round((targetW - drawW) / 2);
  const drawY = Math.round((targetH - drawH) / 2);
  ctx.drawImage(img, drawX, drawY, drawW, drawH);

  const imgData = ctx.getImageData(0, 0, targetW, targetH);
  const data = imgData.data;

  // Estimate background color from outer border pixels of the drawn image
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  let bgCount = 0;
  const samplePoints: Array<[number, number]> = [
    [drawX + 4, drawY + 4],
    [drawX + drawW - 5, drawY + 4],
    [drawX + 4, drawY + drawH - 5],
    [drawX + drawW - 5, drawY + drawH - 5],
    [Math.round(targetW / 2), drawY + 4],
    [drawX + 4, Math.round(targetH / 2)],
    [drawX + drawW - 5, Math.round(targetH / 2)],
  ];
  for (const [sx, sy] of samplePoints) {
    const cx = Math.max(0, Math.min(targetW - 1, sx));
    const cy = Math.max(0, Math.min(targetH - 1, sy));
    const idx = (cy * targetW + cx) * 4;
    bgR += data[idx];
    bgG += data[idx + 1];
    bgB += data[idx + 2];
    bgCount++;
  }
  bgR /= Math.max(1, bgCount);
  bgG /= Math.max(1, bgCount);
  bgB /= Math.max(1, bgCount);

  // Softly unify near-background pixels to clean atelier paper (#F4F4F2) and collect garment color histogram
  const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();

  for (let y = drawY; y < drawY + drawH; y++) {
    for (let x = drawX; x < drawX + drawW; x++) {
      const idx = (y * targetW + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
      const isEdgeZone =
        x < drawX + drawW * 0.14 ||
        x > drawX + drawW * 0.86 ||
        y < drawY + drawH * 0.1 ||
        y > drawY + drawH * 0.9;

      if (dist < 28 || (isEdgeZone && dist < 44)) {
        const blend = dist < 20 ? 1 : 0.65;
        data[idx] = Math.round(r * (1 - blend) + 244 * blend);
        data[idx + 1] = Math.round(g * (1 - blend) + 244 * blend);
        data[idx + 2] = Math.round(b * (1 - blend) + 242 * blend);
      } else if (
        x > drawX + drawW * 0.2 &&
        x < drawX + drawW * 0.8 &&
        y > drawY + drawH * 0.18 &&
        y < drawY + drawH * 0.82
      ) {
        // Quantize to 24-step buckets for dominant fabric tone extraction
        const qr = Math.floor(r / 24);
        const qg = Math.floor(g / 24);
        const qb = Math.floor(b / 24);
        const key = `${qr}-${qg}-${qb}`;
        const existing = buckets.get(key);
        if (existing) {
          existing.r += r;
          existing.g += g;
          existing.b += b;
          existing.count++;
        } else {
          buckets.set(key, { r, g, b, count: 1 });
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const studioPreviewUrl = workCanvas.toDataURL('image/jpeg', 0.9);

  // Pick dominant primary & distinct accent hex
  const sortedBuckets = Array.from(buckets.values()).sort((a, b) => b.count - a.count);
  let primaryColor = '#4A4D52';
  let accentColor = '#282A2E';

  if (sortedBuckets.length > 0) {
    const p = sortedBuckets[0];
    const pr = p.r / p.count;
    const pg = p.g / p.count;
    const pb = p.b / p.count;
    primaryColor = rgbToHex(pr, pg, pb);

    const accentCandidate = sortedBuckets.find((b) => {
      const dr = b.r / b.count - pr;
      const dg = b.g / b.count - pg;
      const db = b.b / b.count - pb;
      return Math.hypot(dr, dg, db) > 42;
    });
    if (accentCandidate) {
      accentColor = rgbToHex(
        accentCandidate.r / accentCandidate.count,
        accentCandidate.g / accentCandidate.count,
        accentCandidate.b / accentCandidate.count,
      );
    } else {
      accentColor = rgbToHex(pr * 0.72, pg * 0.72, pb * 0.72);
    }
  }

  // Extract a seamless 2x2 mirrored fabric swatch (256x256) from the garment core
  const swatchCanvas = document.createElement('canvas');
  swatchCanvas.width = 256;
  swatchCanvas.height = 256;
  const sCtx = swatchCanvas.getContext('2d');
  if (sCtx) {
    const cropSize = Math.max(48, Math.round(Math.min(img.width, img.height) * 0.34));
    const sx = Math.round((img.width - cropSize) / 2);
    const sy = Math.round((img.height - cropSize) / 2);

    // Top-left
    sCtx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, 128, 128);
    // Top-right mirrored X
    sCtx.save();
    sCtx.translate(256, 0);
    sCtx.scale(-1, 1);
    sCtx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, 128, 128);
    sCtx.restore();
    // Bottom-left mirrored Y
    sCtx.save();
    sCtx.translate(0, 256);
    sCtx.scale(1, -1);
    sCtx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, 128, 128);
    sCtx.restore();
    // Bottom-right mirrored X & Y
    sCtx.save();
    sCtx.translate(256, 256);
    sCtx.scale(-1, -1);
    sCtx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, 128, 128);
    sCtx.restore();
  }
  const swatchDataUrl = swatchCanvas.toDataURL('image/jpeg', 0.88);

  const mimeMatch = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';

  return {
    studioPreviewUrl,
    swatchDataUrl,
    primaryColor,
    accentColor,
    rawBase64: studioPreviewUrl,
    mimeType,
  };
}

/**
 * Samples the center portrait region of a user's photo and snaps to the closest calibrated skin tone.
 */
export async function detectPortraitSkinTone(dataUrl: string): Promise<string> {
  const img = await loadImage(dataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return SKIN_TONE_PRESETS[1].hex;

  ctx.drawImage(img, 0, 0, 96, 96);
  const pixels = ctx.getImageData(32, 24, 32, 36).data;
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let count = 0;

  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    // Filter roughly warm/human skin-like pixels
    if (r > 70 && g > 40 && b > 25 && r >= g && g >= b - 15) {
      rSum += r;
      gSum += g;
      bSum += b;
      count++;
    }
  }

  if (count < 20) return SKIN_TONE_PRESETS[1].hex;

  const avgR = rSum / count;
  const avgG = gSum / count;
  const avgB = bSum / count;

  let bestHex = SKIN_TONE_PRESETS[1].hex;
  let bestDist = Infinity;
  for (const preset of SKIN_TONE_PRESETS) {
    const p = hexToRgb(preset.hex);
    const d = Math.hypot(avgR - p.r, avgG - p.g, avgB - p.b);
    if (d < bestDist) {
      bestDist = d;
      bestHex = preset.hex;
    }
  }
  return bestHex;
}

export interface SampleScanPreset {
  id: string;
  label: string;
  name: string;
  category: GarmentCategory;
  silhouette: GarmentSilhouette;
  fabric: FabricType;
  primaryColor: string;
  accentColor: string;
  season: SeasonTag;
  styleNote: string;
  pattern: 'plaid' | 'corduroy' | 'stripe';
}

export const SAMPLE_SCAN_PRESETS: SampleScanPreset[] = [
  {
    id: 'sample-burgundy-jacket',
    label: '示例：酒红灯芯绒短夹克',
    name: '复古酒红宽坑灯芯绒夹克',
    category: 'outerwear',
    silhouette: 'jacket',
    fabric: 'cotton',
    primaryColor: '#5B252C',
    accentColor: '#2E1115',
    season: '春秋',
    styleNote: '纵向宽坑灯芯绒带柔和绒光，为冷色调穿搭注入复古暖意',
    pattern: 'corduroy',
  },
  {
    id: 'sample-check-blazer',
    label: '示例：雾蓝千鸟格羊毛西装',
    name: '雾霾蓝精纺格纹建筑西装',
    category: 'outerwear',
    silhouette: 'blazer',
    fabric: 'wool',
    primaryColor: '#586A7D',
    accentColor: '#293542',
    season: '春秋',
    styleNote: '低饱和冷蓝细格纹，兼顾英伦复古与现代利落剪裁',
    pattern: 'plaid',
  },
  {
    id: 'sample-stripe-shirt',
    label: '示例：海盐蓝细条纹衬衫',
    name: '海盐蓝竖条纹府绸长袖衬衫',
    category: 'top',
    silhouette: 'shirt',
    fabric: 'cotton',
    primaryColor: '#C9D8E5',
    accentColor: '#4D6A85',
    season: '四季',
    styleNote: '细密竖条纹纵向延伸比例，单穿或露出袖口领口都显清爽',
    pattern: 'stripe',
  },
];

/**
 * Generates a realistic studio garment flat-lay + textile pattern canvas image
 * so users can immediately experience the full scan-to-3D-drape flow without uploading a local file.
 */
export function buildSampleGarmentDataUrl(preset: SampleScanPreset): string {
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#F4F4F2';
  ctx.fillRect(0, 0, 480, 640);

  // Soft studio drop shadow
  ctx.save();
  ctx.fillStyle = 'rgba(20, 20, 22, 0.08)';
  ctx.beginPath();
  ctx.ellipse(240, 565, 130, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Create patterned fill canvas
  const patCanvas = document.createElement('canvas');
  patCanvas.width = 64;
  patCanvas.height = 64;
  const pCtx = patCanvas.getContext('2d');
  if (pCtx) {
    pCtx.fillStyle = preset.primaryColor;
    pCtx.fillRect(0, 0, 64, 64);

    if (preset.pattern === 'corduroy') {
      for (let x = 0; x < 64; x += 6) {
        pCtx.fillStyle = 'rgba(255,255,255,0.09)';
        pCtx.fillRect(x, 0, 2, 64);
        pCtx.fillStyle = 'rgba(0,0,0,0.18)';
        pCtx.fillRect(x + 3, 0, 2, 64);
      }
    } else if (preset.pattern === 'plaid') {
      pCtx.strokeStyle = 'rgba(255,255,255,0.16)';
      pCtx.lineWidth = 2;
      for (let i = 0; i < 64; i += 16) {
        pCtx.beginPath();
        pCtx.moveTo(i, 0);
        pCtx.lineTo(i, 64);
        pCtx.moveTo(0, i);
        pCtx.lineTo(64, i);
        pCtx.stroke();
      }
      pCtx.strokeStyle = preset.accentColor;
      pCtx.lineWidth = 1;
      for (let i = 8; i < 64; i += 16) {
        pCtx.beginPath();
        pCtx.moveTo(i, 0);
        pCtx.lineTo(i, 64);
        pCtx.moveTo(0, i);
        pCtx.lineTo(64, i);
        pCtx.stroke();
      }
    } else {
      pCtx.fillStyle = preset.accentColor;
      for (let x = 0; x < 64; x += 8) {
        pCtx.fillRect(x, 0, 2, 64);
      }
    }
  }

  const pattern = ctx.createPattern(patCanvas, 'repeat');
  ctx.fillStyle = pattern || preset.primaryColor;

  // Sculpted garment silhouette path
  ctx.save();
  ctx.beginPath();
  if (preset.silhouette === 'blazer') {
    ctx.moveTo(175, 95);
    ctx.lineTo(105, 130);
    ctx.lineTo(70, 445);
    ctx.lineTo(125, 452);
    ctx.lineTo(155, 225);
    ctx.lineTo(148, 530);
    ctx.lineTo(332, 530);
    ctx.lineTo(325, 225);
    ctx.lineTo(355, 452);
    ctx.lineTo(410, 445);
    ctx.lineTo(375, 130);
    ctx.lineTo(305, 95);
    ctx.lineTo(240, 250);
    ctx.closePath();
  } else if (preset.silhouette === 'jacket') {
    ctx.moveTo(175, 105);
    ctx.lineTo(105, 140);
    ctx.lineTo(74, 420);
    ctx.lineTo(128, 426);
    ctx.lineTo(156, 228);
    ctx.lineTo(152, 462);
    ctx.lineTo(328, 462);
    ctx.lineTo(324, 228);
    ctx.lineTo(352, 426);
    ctx.lineTo(406, 420);
    ctx.lineTo(375, 140);
    ctx.lineTo(305, 105);
    ctx.lineTo(240, 145);
    ctx.closePath();
  } else {
    ctx.moveTo(185, 102);
    ctx.lineTo(110, 140);
    ctx.lineTo(75, 445);
    ctx.lineTo(125, 450);
    ctx.lineTo(155, 225);
    ctx.lineTo(152, 515);
    ctx.lineTo(328, 515);
    ctx.lineTo(325, 225);
    ctx.lineTo(355, 450);
    ctx.lineTo(405, 445);
    ctx.lineTo(370, 140);
    ctx.lineTo(295, 102);
    ctx.lineTo(240, 138);
    ctx.closePath();
  }
  ctx.fill();

  // Subtle shading fold gradient across torso
  const shade = ctx.createLinearGradient(120, 120, 360, 520);
  shade.addColorStop(0, 'rgba(255,255,255,0.12)');
  shade.addColorStop(0.5, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = shade;
  ctx.fill();

  // Center seam & buttons
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(240, preset.silhouette === 'blazer' ? 250 : 140);
  ctx.lineTo(240, preset.silhouette === 'jacket' ? 462 : 520);
  ctx.stroke();

  ctx.fillStyle = preset.accentColor;
  const btnYs = preset.silhouette === 'blazer' ? [305, 365] : [185, 245, 305, 365];
  for (const by of btnYs) {
    ctx.beginPath();
    ctx.arc(240, by, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  return canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * Resizes an uploaded image or sample asset URL to a crisp <=1024px JPEG data URL
 * so multimodal decomposition runs rapidly and stays well within server upload limits.
 */
export async function prepareImageForDecompose(src: string): Promise<{
  dataUrl: string;
  mimeType: string;
  width: number;
  height: number;
}> {
  const img = await loadImage(src);
  const maxDim = 1024;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const width = Math.max(240, Math.round(img.width * scale));
  const height = Math.max(240, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('当前浏览器不支持画布缩放处理。');
  }
  ctx.fillStyle = '#F4F2EE';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.88),
    mimeType: 'image/jpeg',
    width,
    height,
  };
}

/**
 * Crops each detected bounding box from the source full-body photo into:
 * 1. A studio-framed 3:4 card preview (#F4F2EE matte backdrop)
 * 2. A seamless mirrored 256x256 fabric swatch sampled from the interior core of that garment
 */
export async function cropDecomposedGarments<
  T extends { box: { ymin: number; xmin: number; ymax: number; xmax: number } },
>(
  sourceDataUrl: string,
  items: T[],
  computeRect: (
    box: { ymin: number; xmin: number; ymax: number; xmax: number },
    w: number,
    h: number,
  ) => { sx: number; sy: number; sw: number; sh: number },
): Promise<Array<T & { croppedPreviewUrl: string; swatchDataUrl: string }>> {
  const img = await loadImage(sourceDataUrl);

  const cardCanvas = document.createElement('canvas');
  cardCanvas.width = 360;
  cardCanvas.height = 480;
  const cCtx = cardCanvas.getContext('2d');

  const swatchCanvas = document.createElement('canvas');
  swatchCanvas.width = 256;
  swatchCanvas.height = 256;
  const sCtx = swatchCanvas.getContext('2d');

  return items.map((item) => {
    const { sx, sy, sw, sh } = computeRect(item.box, img.width, img.height);
    let croppedPreviewUrl = sourceDataUrl;
    let swatchDataUrl = '';

    if (cCtx) {
      cCtx.fillStyle = '#F2F0EB';
      cCtx.fillRect(0, 0, 360, 480);

      const fitScale = Math.min((360 * 0.88) / sw, (480 * 0.88) / sh);
      const dw = Math.round(sw * fitScale);
      const dh = Math.round(sh * fitScale);
      const dx = Math.round((360 - dw) / 2);
      const dy = Math.round((480 - dh) / 2);

      // Subtle studio lift shadow under cropped garment card
      cCtx.save();
      cCtx.shadowColor = 'rgba(20, 20, 22, 0.10)';
      cCtx.shadowBlur = 18;
      cCtx.shadowOffsetY = 8;
      cCtx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
      cCtx.restore();

      croppedPreviewUrl = cardCanvas.toDataURL('image/jpeg', 0.88);
    }

    if (sCtx) {
      // Sample core 38% of garment bounding box for seamless 2x2 mirrored 3D fabric swatch
      const coreSize = Math.max(24, Math.round(Math.min(sw, sh) * 0.38));
      const cx = Math.max(0, Math.min(img.width - coreSize, Math.round(sx + (sw - coreSize) / 2)));
      const cy = Math.max(0, Math.min(img.height - coreSize, Math.round(sy + (sh - coreSize) / 2)));

      sCtx.drawImage(img, cx, cy, coreSize, coreSize, 0, 0, 128, 128);
      sCtx.save();
      sCtx.translate(256, 0);
      sCtx.scale(-1, 1);
      sCtx.drawImage(img, cx, cy, coreSize, coreSize, 0, 0, 128, 128);
      sCtx.restore();
      sCtx.save();
      sCtx.translate(0, 256);
      sCtx.scale(1, -1);
      sCtx.drawImage(img, cx, cy, coreSize, coreSize, 0, 0, 128, 128);
      sCtx.restore();
      sCtx.save();
      sCtx.translate(256, 256);
      sCtx.scale(-1, -1);
      sCtx.drawImage(img, cx, cy, coreSize, coreSize, 0, 0, 128, 128);
      sCtx.restore();

      swatchDataUrl = swatchCanvas.toDataURL('image/jpeg', 0.86);
    }

    return {
      ...item,
      croppedPreviewUrl,
      swatchDataUrl,
    };
  });
}

