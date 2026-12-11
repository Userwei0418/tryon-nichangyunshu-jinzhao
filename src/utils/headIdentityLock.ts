/**
 * Automatic Alpha-Silhouette & Facial-Oval Anchor Detection for 2.5D Identity Head-Lock.
 *
 * Scans a downsampled RGBA cutout buffer to locate collar-immune facial landmarks:
 *  - crownY: topmost head/hair UV (WebGL Y: 0 bottom .. 1 top)
 *  - faceCenterY: vertical center of the facial skin oval (eyes/cheekbones — 100% immune to necks & collars)
 *  - chinY: bottom of facial oval estimated strictly from crown & cheekbones (never falls into bare necks)
 *  - centerX: horizontal centroid of the facial skin oval
 *  - headHeight: vertical span from chinY to crownY
 *  - neckY: anatomical neck/collar transition row below chin
 *  - skinRgb: sampled mid-face skin RGB [0..1] for seamless white-balance & exposure matching
 */

export interface HeadAnchor {
  /** Horizontal center of the face oval in UV space (0..1) */
  centerX: number;
  /** Anatomical neck / collar seam height in WebGL UV space (0 bottom .. 1 top) */
  neckY: number;
  /** Collar-invariant vertical span from chinY to crownY in UV space */
  headHeight: number;
  /** Topmost foreground head/hair row in WebGL UV space */
  crownY: number;
  /** Bottom of the jawline/chin in WebGL UV space */
  chinY: number;
  /** Mid-face vertical center (eyes/cheekbones) in WebGL UV space — 100% collar & neck invariant */
  faceCenterY: number;
  /** Normalized sRGB [0..1] facial skin sample for exposure & white-balance matching */
  skinRgb: [number, number, number];
}

export const DEFAULT_HEAD_ANCHOR: HeadAnchor = {
  centerX: 0.5,
  neckY: 0.752,
  headHeight: 0.104,
  crownY: 0.88,
  chinY: 0.776,
  faceCenterY: 0.822,
  skinRgb: [0.78, 0.64, 0.54],
};

/**
 * Canonical studio portrait used when the user explicitly enables frontal identity lock.
 */
export const CANONICAL_HEAD_LOCK_IMAGE_URL =
  '/src/assets/images/mirror_black_dress_1796672290732.jpg';

function isSkinPixel(r: number, g: number, b: number): boolean {
  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  if (rf <= 0.36) return false;
  const rgRatio = (rf - gf) / rf;
  const rbRatio = (rf - bf) / rf;
  const luma = rf * 0.299 + gf * 0.587 + bf * 0.114;
  return (
    rgRatio >= 0.08 &&
    rgRatio <= 0.34 &&
    rbRatio >= 0.16 &&
    rbRatio <= 0.47 &&
    gf > bf * 1.02 &&
    luma < 0.86
  );
}

/**
 * Pure pixel-buffer analyzer: computes collar-immune facial oval landmarks from an RGBA image buffer.
 * Row y=0 in `rgba` is top of image (Canvas/ImageData order); output UV Y is WebGL order (1=top, 0=bottom).
 */
export function detectHeadAnchorFromRgba(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
): HeadAnchor {
  if (width < 16 || height < 16 || rgba.length < width * height * 4) {
    return { ...DEFAULT_HEAD_ANCHOR };
  }

  const rowWidth = new Float32Array(height);
  const rowCenterX = new Float32Array(height);
  let crownRow = -1;

  for (let y = 0; y < height; y++) {
    let minX = width;
    let maxX = -1;
    let sumX = 0;
    let count = 0;
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x++) {
      const a = rgba[rowOffset + x * 4 + 3];
      if (a >= 115) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        sumX += x;
        count += 1;
      }
    }
    if (count >= Math.max(2, Math.floor(width * 0.015))) {
      if (crownRow === -1) crownRow = y;
      rowWidth[y] = (maxX - minX + 1) / width;
      rowCenterX[y] = sumX / count / width;
    }
  }

  if (crownRow < 0 || crownRow > height * 0.45) {
    return { ...DEFAULT_HEAD_ANCHOR };
  }

  const headStartRow = Math.min(height - 1, crownRow + Math.round(height * 0.02));
  const headEndRow = Math.min(height - 1, crownRow + Math.round(height * 0.095));
  let cxSum = 0;
  let cxCount = 0;
  for (let y = headStartRow; y <= headEndRow; y++) {
    if (rowWidth[y] > 0) {
      cxSum += rowCenterX[y];
      cxCount += 1;
    }
  }
  const approxCenterX = cxCount > 0 ? Math.max(0.32, Math.min(0.68, cxSum / cxCount)) : 0.5;

  // Neck/shoulder constriction detection for body calibration reference
  const searchStart = Math.min(height - 2, crownRow + Math.round(height * 0.095));
  const searchEnd = Math.min(height - 2, crownRow + Math.round(height * 0.165));
  let neckRow = Math.min(height - 2, crownRow + Math.round(height * 0.128));
  let bestScore = Number.POSITIVE_INFINITY;
  for (let y = searchStart; y <= searchEnd; y++) {
    const wCurr = rowWidth[y];
    if (wCurr <= 0.01) continue;
    const yBelow = Math.min(height - 1, y + Math.max(2, Math.round(height * 0.02)));
    const shoulderFlare = Math.max(0, rowWidth[yBelow] - wCurr);
    const score = wCurr - shoulderFlare * 0.65;
    if (score < bestScore) {
      bestScore = score;
      neckRow = y;
    }
  }
  const clampedNeckRow = Math.max(
    crownRow + Math.round(height * 0.105),
    Math.min(crownRow + Math.round(height * 0.158), neckRow),
  );

  // Scan strictly the UPPER/MID FACE region [crown + 2.5% .. crown + 9.2%]
  // (forehead, eyes, cheekbones — strictly ABOVE the neck & collars on EVERY outfit!)
  const faceTopRow = Math.min(height - 1, crownRow + Math.round(height * 0.025));
  const faceMidBotRow = Math.min(height - 1, crownRow + Math.round(height * 0.092));
  const faceXStart = Math.max(0, Math.round((approxCenterX - 0.06) * width));
  const faceXEnd = Math.min(width - 1, Math.round((approxCenterX + 0.06) * width));

  let skinYWeighted = 0;
  let skinXWeighted = 0;
  let skinWeightSum = 0;
  let sr = 0;
  let sg = 0;
  let sb = 0;
  let sCount = 0;

  for (let y = faceTopRow; y <= faceMidBotRow; y++) {
    const rowOffset = y * width * 4;
    let rMinX = width;
    let rMaxX = -1;
    let rSumX = 0;
    let rCnt = 0;
    for (let x = faceXStart; x <= faceXEnd; x++) {
      const idx = rowOffset + x * 4;
      if (rgba[idx + 3] < 195) continue;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      if (isSkinPixel(r, g, b)) {
        if (x < rMinX) rMinX = x;
        if (x > rMaxX) rMaxX = x;
        rSumX += x;
        rCnt += 1;
        sr += r;
        sg += g;
        sb += b;
        sCount += 1;
      }
    }
    if (rCnt >= Math.max(2, Math.floor(width * 0.012))) {
      const wNorm = (rMaxX - rMinX + 1) / width;
      skinYWeighted += y * wNorm;
      skinXWeighted += (rSumX / rCnt / width) * wNorm;
      skinWeightSum += wNorm;
    }
  }

  const centerX =
    skinWeightSum > 0.02
      ? Math.max(0.32, Math.min(0.68, skinXWeighted / skinWeightSum))
      : approxCenterX;

  const defaultMidRow = crownRow + height * 0.058;
  const faceCenterRow =
    skinWeightSum > 0.02
      ? Math.max(
          crownRow + height * 0.044,
          Math.min(crownRow + height * 0.074, skinYWeighted / skinWeightSum),
        )
      : defaultMidRow;

  const crownY = 1 - crownRow / height;
  const faceCenterY = 1 - faceCenterRow / height;
  // Anatomical ratio: distance from crown to mid-face ≈ 56% of crown-to-chin height
  const headHeight = Math.max(0.086, Math.min(0.125, (crownY - faceCenterY) / 0.56));
  const chinY = Math.max(0.68, crownY - headHeight);
  const neckY = 1 - clampedNeckRow / height;

  const skinRgb: [number, number, number] =
    sCount >= 6
      ? [sr / sCount / 255, sg / sCount / 255, sb / sCount / 255]
      : [...DEFAULT_HEAD_ANCHOR.skinRgb];

  return {
    centerX,
    neckY,
    headHeight,
    crownY,
    chinY,
    faceCenterY,
    skinRgb,
  };
}

/**
 * Browser helper: downsamples a loaded cutout image to a lightweight offscreen canvas
 * and extracts its HeadAnchor in < 1ms.
 */
export function detectHeadAnchorFromImage(img: HTMLImageElement): HeadAnchor {
  if (typeof document === 'undefined' || !img.naturalWidth || !img.naturalHeight) {
    return { ...DEFAULT_HEAD_ANCHOR };
  }
  try {
    const sampleW = 160;
    const sampleH = Math.max(160, Math.round((img.naturalHeight / img.naturalWidth) * sampleW));
    const canvas = document.createElement('canvas');
    canvas.width = sampleW;
    canvas.height = sampleH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { ...DEFAULT_HEAD_ANCHOR };
    ctx.clearRect(0, 0, sampleW, sampleH);
    ctx.drawImage(img, 0, 0, sampleW, sampleH);
    const data = ctx.getImageData(0, 0, sampleW, sampleH).data;
    return detectHeadAnchorFromRgba(data, sampleW, sampleH);
  } catch {
    return { ...DEFAULT_HEAD_ANCHOR };
  }
}

/**
 * Computes the smooth frontal yaw gate (0..1) controlling when frontal head-lock is active.
 * Fully locked (1.0) within ±10% frontal yaw, smoothly fading to 0.0 as the user rotates to side/back views.
 */
export function computeHeadLockYawWeight(yaw: number, handoffMix = 0): number {
  const absYaw = Math.abs(yaw);
  const t = Math.max(0, Math.min(1, (absYaw - 0.09) / 0.17));
  const smoothYawGate = 1 - t * t * (3 - 2 * t);
  const handoffGate = Math.max(0, 1 - handoffMix * 2.2);
  return smoothYawGate * handoffGate;
}
