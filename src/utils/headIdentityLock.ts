/**
 * Automatic Alpha-Silhouette Head & Neck Anchor Detection for 2.5D Identity Head-Lock.
 *
 * Scans a downsampled RGBA cutout buffer to locate:
 *  - crownY: topmost head/hair UV (WebGL Y: 0 bottom .. 1 top)
 *  - centerX: horizontal centroid of the head mass (0 left .. 1 right)
 *  - neckY: anatomical neck constriction between jaw/hair bottom and shoulders
 *  - headHeight: crownY - neckY (used to match head scale across different studio looks)
 *  - skinRgb: sampled lower-face / neck skin color [0..1] for seamless exposure harmonization
 */

export interface HeadAnchor {
  /** Horizontal center of the head in UV space (0..1) */
  centerX: number;
  /** Anatomical neck / collar seam height in WebGL UV space (0 bottom .. 1 top) */
  neckY: number;
  /** Vertical span from neckY to crownY in UV space */
  headHeight: number;
  /** Topmost foreground head/hair row in WebGL UV space */
  crownY: number;
  /** Normalized sRGB [0..1] skin sample near neck/jaw for subtle exposure matching */
  skinRgb: [number, number, number];
}

export const DEFAULT_HEAD_ANCHOR: HeadAnchor = {
  centerX: 0.5,
  neckY: 0.752,
  headHeight: 0.128,
  crownY: 0.88,
  skinRgb: [0.78, 0.64, 0.54],
};

/**
 * Canonical studio portrait used as the locked frontal identity (clean exposed neck with
 * zero turtleneck bleed, matching the warm Atelier face and sleek chin-length bob).
 */
export const CANONICAL_HEAD_LOCK_IMAGE_URL =
  '/src/assets/images/mirror_black_dress_1796672290732.jpg';

function isSkinPixel(r: number, g: number, b: number): boolean {
  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  return (
    rf > 0.38 &&
    rf - bf > 0.05 &&
    rf - gf > 0.02 &&
    rf - gf < 0.28 &&
    gf > bf * 0.96
  );
}

/**
 * Pure pixel-buffer analyzer: computes sub-pixel HeadAnchor from an RGBA image buffer.
 * Row y=0 in `rgba` is top of image (standard Canvas/ImageData order); output UV Y is WebGL order (1=top, 0=bottom).
 */
export function detectHeadAnchorFromRgba(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
): HeadAnchor {
  if (width < 16 || height < 16 || rgba.length < width * height * 4) {
    return { ...DEFAULT_HEAD_ANCHOR };
  }

  // Per-row horizontal foreground bounds & centroid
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

  // Compute robust head horizontal centroid across the cranial/face region (2%..10% below crown)
  const headStartRow = Math.min(height - 1, crownRow + Math.round(height * 0.02));
  const headEndRow = Math.min(height - 1, crownRow + Math.round(height * 0.1));
  let cxSum = 0;
  let cxCount = 0;
  let maxHeadW = 0;

  for (let y = headStartRow; y <= headEndRow; y++) {
    if (rowWidth[y] > 0) {
      cxSum += rowCenterX[y];
      cxCount += 1;
      if (rowWidth[y] > maxHeadW) maxHeadW = rowWidth[y];
    }
  }

  const centerX = cxCount > 0 ? Math.max(0.32, Math.min(0.68, cxSum / cxCount)) : 0.5;

  // Locate the anatomical neck/collar transition:
  // Scan between 9.5% and 16.5% of image height below crownRow for the row right before the shoulders flare out.
  const searchStart = Math.min(height - 2, crownRow + Math.round(height * 0.095));
  const searchEnd = Math.min(height - 2, crownRow + Math.round(height * 0.165));

  let neckRow = Math.min(height - 2, crownRow + Math.round(height * 0.128));
  let bestScore = Number.POSITIVE_INFINITY;

  for (let y = searchStart; y <= searchEnd; y++) {
    const wCurr = rowWidth[y];
    if (wCurr <= 0.01) continue;
    // Detect rapid shoulder expansion just below row y
    const yBelow = Math.min(height - 1, y + Math.max(2, Math.round(height * 0.02)));
    const shoulderFlare = Math.max(0, rowWidth[yBelow] - wCurr);
    // Prefer narrow silhouette rows right above where shoulders flare outward
    const score = wCurr - shoulderFlare * 0.65;
    if (score < bestScore) {
      bestScore = score;
      neckRow = y;
    }
  }

  // Guard against overly short or overly tall head spans (standard full-body studio portrait is 10.5%..15.8%)
  const minHeadRows = Math.round(height * 0.105);
  const maxHeadRows = Math.round(height * 0.158);
  const clampedNeckRow = Math.max(
    crownRow + minHeadRows,
    Math.min(crownRow + maxHeadRows, neckRow),
  );

  // Sample average skin RGB inside the lower face / upper neck strip for seamless exposure matching
  const skinYStart = Math.max(crownRow, clampedNeckRow - Math.round(height * 0.065));
  const skinYEnd = Math.min(height - 1, clampedNeckRow + Math.round(height * 0.015));
  const skinXStart = Math.max(0, Math.round((centerX - 0.045) * width));
  const skinXEnd = Math.min(width - 1, Math.round((centerX + 0.045) * width));

  let sr = 0;
  let sg = 0;
  let sb = 0;
  let sCount = 0;

  for (let y = skinYStart; y <= skinYEnd; y++) {
    const rowOffset = y * width * 4;
    for (let x = skinXStart; x <= skinXEnd; x++) {
      const idx = rowOffset + x * 4;
      if (rgba[idx + 3] < 180) continue;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      if (isSkinPixel(r, g, b)) {
        sr += r;
        sg += g;
        sb += b;
        sCount += 1;
      }
    }
  }

  const skinRgb: [number, number, number] =
    sCount >= 6
      ? [sr / sCount / 255, sg / sCount / 255, sb / sCount / 255]
      : [...DEFAULT_HEAD_ANCHOR.skinRgb];

  const crownY = 1 - crownRow / height;
  const neckY = 1 - clampedNeckRow / height;
  const headHeight = Math.max(0.09, Math.min(0.18, crownY - neckY));

  return {
    centerX,
    neckY,
    headHeight,
    crownY,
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
    const sampleW = 128;
    const sampleH = Math.max(128, Math.round((img.naturalHeight / img.naturalWidth) * sampleW));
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
