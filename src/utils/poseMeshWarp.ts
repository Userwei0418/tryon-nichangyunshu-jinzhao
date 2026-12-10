import type { BodyRigScales } from '../types/wardrobe';

export interface PoseBand {
  /** Horizontal center of foreground silhouette at this anatomical band (UV 0..1) */
  centerX: number;
  /** Half-width of foreground silhouette at this band (UV 0..0.42) */
  halfWidth: number;
  /** Vertical UV coordinate (0 = bottom, 1 = top, matching WebGL vUv.y) */
  y: number;
}

export interface PoseKeypoints {
  /** Top of head crown in WebGL UV (0..1, 1 = top) */
  crownY: number;
  /** Bottom of footwear sole in WebGL UV (0..1, 0 = bottom) */
  soleY: number;
  neck: PoseBand;
  shoulder: PoseBand;
  chest: PoseBand;
  waist: PoseBand;
  hip: PoseBand;
  hem: PoseBand;
  /** Footwear / ankle band directly above soleY for exact shoe splice alignment */
  foot: PoseBand;
  /** Average torso centerline across shoulder/chest/waist/hip */
  symmetryAxisX: number;
  /** Waist-to-shoulder silhouette ratio (detects profile narrowing at wide angles) */
  silhouetteWidthRatio: number;
  /** 0..1 extraction confidence based on valid foreground pixel coverage */
  confidence: number;
}

export const DEFAULT_POSE_KEYPOINTS: PoseKeypoints = {
  crownY: 0.92,
  soleY: 0.06,
  neck: { centerX: 0.5, halfWidth: 0.062, y: 0.785 },
  shoulder: { centerX: 0.5, halfWidth: 0.148, y: 0.715 },
  chest: { centerX: 0.5, halfWidth: 0.136, y: 0.625 },
  waist: { centerX: 0.5, halfWidth: 0.118, y: 0.525 },
  hip: { centerX: 0.5, halfWidth: 0.142, y: 0.425 },
  hem: { centerX: 0.5, halfWidth: 0.155, y: 0.24 },
  foot: { centerX: 0.5, halfWidth: 0.088, y: 0.125 },
  symmetryAxisX: 0.5,
  silhouetteWidthRatio: 0.8,
  confidence: 0,
};

export interface PackedPoseKeypoints {
  /** vec4(shoulder.centerX, shoulder.halfWidth, shoulder.y, neck.centerX) */
  b0: [number, number, number, number];
  /** vec4(chest.centerX, chest.halfWidth, chest.y, neck.y) */
  b1: [number, number, number, number];
  /** vec4(waist.centerX, waist.halfWidth, waist.y, crownY) */
  b2: [number, number, number, number];
  /** vec4(hip.centerX, hip.halfWidth, hip.y, soleY) */
  b3: [number, number, number, number];
  /** vec4(hem.centerX, hem.halfWidth, hem.y, confidence) */
  b4: [number, number, number, number];
}

export interface TurnStabilizationParams {
  /** 0..1 strength of edge-only anti-jitter alpha stabilization filter */
  edgeStabilizeStrength: number;
  /** 0..1 strength of cross-angle keypoint correspondence mesh warp */
  warpAlignmentStrength: number;
  /** Softly damped local yaw to suppress extreme foreshortening & edge shimmer at wide angles */
  dampedLocalYaw: number;
  /** Slightly lengthened focal depth during wide turns for calmer perspective projection */
  effectiveFocal: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Extracts anatomical pose keypoints (neck, shoulder, chest, waist, hip, hem)
 * directly from an RGBA foreground cutout buffer in WebGL UV space (y=0 bottom, y=1 top).
 * Uses trimmed horizontal span percentiles per band so stray hair pixels or soft shadows
 * never corrupt shoulder/waist/hem anchors.
 */
export function detectPoseKeypointsFromRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): PoseKeypoints {
  if (width < 8 || height < 8 || data.length < width * height * 4) {
    return { ...DEFAULT_POSE_KEYPOINTS };
  }

  const ALPHA_THRESHOLD = 36;
  const rowLeft = new Float32Array(height);
  const rowRight = new Float32Array(height);
  const rowValid = new Uint8Array(height);

  let topImgY = height;
  let bottomImgY = -1;
  let validRows = 0;

  for (let y = 0; y < height; y++) {
    let minX = width;
    let maxX = -1;
    let count = 0;
    const rowOffset = y * width * 4;

    for (let x = 0; x < width; x++) {
      const a = data[rowOffset + x * 4 + 3];
      if (a >= ALPHA_THRESHOLD) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        count += 1;
      }
    }

    if (count >= Math.max(2, Math.floor(width * 0.025)) && maxX > minX) {
      // Trim 1px outer fringe when span is wide enough to avoid anti-aliased edge flicker
      const trim = maxX - minX > 8 ? 0.5 : 0;
      rowLeft[y] = (minX + trim) / width;
      rowRight[y] = (maxX + 1 - trim) / width;
      rowValid[y] = 1;
      if (y < topImgY) topImgY = y;
      if (y > bottomImgY) bottomImgY = y;
      validRows += 1;
    }
  }

  if (validRows < Math.max(10, Math.floor(height * 0.25)) || bottomImgY <= topImgY + 8) {
    return { ...DEFAULT_POSE_KEYPOINTS };
  }

  // Convert image Y (0 top .. height-1 bottom) to WebGL UV Y (1 top .. 0 bottom)
  const crownY = clamp(1 - topImgY / height, 0.72, 0.99);
  const soleY = clamp(1 - (bottomImgY + 1) / height, 0.01, 0.28);
  const bodyH = Math.max(0.45, crownY - soleY);

  const sampleBand = (
    relFromSole: number,
    fallback: PoseBand,
    minHalfW: number,
    maxHalfW: number,
  ): PoseBand => {
    const targetUvY = clamp(soleY + relFromSole * bodyH, soleY + 0.04, crownY - 0.04);
    const centerImgY = (1 - targetUvY) * height;
    const halfStrip = Math.max(1, Math.round(height * 0.022));
    const yStart = Math.max(topImgY, Math.floor(centerImgY - halfStrip));
    const yEnd = Math.min(bottomImgY, Math.ceil(centerImgY + halfStrip));

    const centers: number[] = [];
    const halfWidths: number[] = [];

    for (let y = yStart; y <= yEnd; y++) {
      if (rowValid[y]) {
        const l = rowLeft[y];
        const r = rowRight[y];
        centers.push((l + r) * 0.5);
        halfWidths.push((r - l) * 0.5);
      }
    }

    if (centers.length === 0) {
      return { ...fallback, y: targetUvY };
    }

    centers.sort((a, b) => a - b);
    halfWidths.sort((a, b) => a - b);
    const medianIdx = Math.floor(centers.length / 2);
    // Use 60th percentile width to represent true garment contour without extreme outlier flare
    const widthIdx = Math.min(halfWidths.length - 1, Math.floor(halfWidths.length * 0.6));

    return {
      centerX: clamp(centers[medianIdx], 0.28, 0.72),
      halfWidth: clamp(halfWidths[widthIdx], minHalfW, maxHalfW),
      y: targetUvY,
    };
  };

  const neck = sampleBand(0.84, DEFAULT_POSE_KEYPOINTS.neck, 0.035, 0.14);
  const shoulder = sampleBand(0.755, DEFAULT_POSE_KEYPOINTS.shoulder, 0.065, 0.34);
  const chest = sampleBand(0.655, DEFAULT_POSE_KEYPOINTS.chest, 0.06, 0.34);
  const waist = sampleBand(0.545, DEFAULT_POSE_KEYPOINTS.waist, 0.055, 0.34);
  const hip = sampleBand(0.435, DEFAULT_POSE_KEYPOINTS.hip, 0.065, 0.36);
  const hem = sampleBand(0.22, DEFAULT_POSE_KEYPOINTS.hem, 0.06, 0.38);

  // Measure actual footwear/ankle silhouette directly above soleY (0.008..0.058 UV above sole)
  const footMinUvY = clamp(soleY + 0.008, soleY, crownY - 0.05);
  const footMaxUvY = clamp(soleY + 0.058, footMinUvY + 0.012, crownY - 0.04);
  const footImgStart = Math.max(topImgY, Math.floor((1 - footMaxUvY) * height));
  const footImgEnd = Math.min(bottomImgY, Math.ceil((1 - footMinUvY) * height));
  const footCenters: number[] = [];
  const footHalfWidths: number[] = [];
  for (let y = footImgStart; y <= footImgEnd; y++) {
    if (rowValid[y]) {
      footCenters.push((rowLeft[y] + rowRight[y]) * 0.5);
      footHalfWidths.push((rowRight[y] - rowLeft[y]) * 0.5);
    }
  }
  let foot: PoseBand;
  if (footCenters.length > 0) {
    footCenters.sort((a, b) => a - b);
    footHalfWidths.sort((a, b) => a - b);
    const midIdx = Math.floor(footCenters.length / 2);
    const wIdx = Math.min(footHalfWidths.length - 1, Math.floor(footHalfWidths.length * 0.65));
    foot = {
      centerX: Number(clamp(footCenters[midIdx], 0.28, 0.72).toFixed(4)),
      halfWidth: Number(clamp(footHalfWidths[wIdx], 0.045, 0.22).toFixed(4)),
      y: Number(((footMinUvY + footMaxUvY) * 0.5).toFixed(4)),
    };
  } else {
    foot = {
      ...DEFAULT_POSE_KEYPOINTS.foot,
      centerX: hem.centerX,
      y: Number((soleY + 0.032).toFixed(4)),
    };
  }

  // Smooth horizontal centers slightly across vertical neighbors to suppress sudden step kinks
  const smoothCenter = (prev: number, curr: number, next: number) =>
    prev * 0.18 + curr * 0.64 + next * 0.18;

  const shoulderCx = smoothCenter(neck.centerX, shoulder.centerX, chest.centerX);
  const chestCx = smoothCenter(shoulder.centerX, chest.centerX, waist.centerX);
  const waistCx = smoothCenter(chest.centerX, waist.centerX, hip.centerX);
  const hipCx = smoothCenter(waist.centerX, hip.centerX, hem.centerX);

  shoulder.centerX = Number(shoulderCx.toFixed(4));
  chest.centerX = Number(chestCx.toFixed(4));
  waist.centerX = Number(waistCx.toFixed(4));
  hip.centerX = Number(hipCx.toFixed(4));

  const symmetryAxisX = Number(
    ((shoulder.centerX + chest.centerX + waist.centerX + hip.centerX) / 4).toFixed(4),
  );
  const silhouetteWidthRatio = Number(
    clamp(waist.halfWidth / Math.max(0.05, shoulder.halfWidth), 0.45, 1.5).toFixed(4),
  );
  const confidence = Number(clamp(validRows / Math.max(1, height * 0.72), 0.35, 1).toFixed(3));

  return {
    crownY: Number(crownY.toFixed(4)),
    soleY: Number(soleY.toFixed(4)),
    neck,
    shoulder,
    chest,
    waist,
    hip,
    hem,
    foot,
    symmetryAxisX,
    silhouetteWidthRatio,
    confidence,
  };
}

/**
 * Browser helper: downscales a loaded studio cutout image to 96×128 on an offscreen canvas
 * and extracts normalized pose keypoints in ~0.4ms with zero network overhead.
 */
export function detectPoseKeypointsFromImage(img: HTMLImageElement): PoseKeypoints {
  try {
    const w = 96;
    const h = 128;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { ...DEFAULT_POSE_KEYPOINTS };
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);
    return detectPoseKeypointsFromRgba(data, w, h);
  } catch {
    return { ...DEFAULT_POSE_KEYPOINTS };
  }
}

export function packPoseKeypointsToVec4s(kp: PoseKeypoints): PackedPoseKeypoints {
  return {
    b0: [kp.shoulder.centerX, kp.shoulder.halfWidth, kp.shoulder.y, kp.neck.centerX],
    b1: [kp.chest.centerX, kp.chest.halfWidth, kp.chest.y, kp.neck.y],
    b2: [kp.waist.centerX, kp.waist.halfWidth, kp.waist.y, kp.crownY],
    b3: [kp.hip.centerX, kp.hip.halfWidth, kp.hip.y, kp.soleY],
    b4: [kp.hem.centerX, kp.hem.halfWidth, kp.hem.y, kp.confidence],
  };
}

function lerpBand(a: PoseBand, b: PoseBand, t: number): PoseBand {
  return {
    centerX: lerp(a.centerX, b.centerX, t),
    halfWidth: lerp(a.halfWidth, b.halfWidth, t),
    y: lerp(a.y, b.y, t),
  };
}

/**
 * Critically-damped exponential temporal filter for pose keypoints so switching frames
 * or dragging fast across wide angles never causes sudden anchor pops.
 */
export function smoothPoseKeypoints(
  current: PoseKeypoints,
  target: PoseKeypoints,
  dt: number,
  instant = false,
): PoseKeypoints {
  if (instant || dt <= 0) {
    return {
      ...target,
      neck: { ...target.neck },
      shoulder: { ...target.shoulder },
      chest: { ...target.chest },
      waist: { ...target.waist },
      hip: { ...target.hip },
      hem: { ...target.hem },
      foot: { ...target.foot },
    };
  }
  const alpha = 1 - Math.exp(-Math.min(0.08, dt) * 14);
  return {
    crownY: lerp(current.crownY, target.crownY, alpha),
    soleY: lerp(current.soleY, target.soleY, alpha),
    neck: lerpBand(current.neck, target.neck, alpha),
    shoulder: lerpBand(current.shoulder, target.shoulder, alpha),
    chest: lerpBand(current.chest, target.chest, alpha),
    waist: lerpBand(current.waist, target.waist, alpha),
    hip: lerpBand(current.hip, target.hip, alpha),
    hem: lerpBand(current.hem, target.hem, alpha),
    foot: lerpBand(current.foot, target.foot, alpha),
    symmetryAxisX: lerp(current.symmetryAxisX, target.symmetryAxisX, alpha),
    silhouetteWidthRatio: lerp(current.silhouetteWidthRatio, target.silhouetteWidthRatio, alpha),
    confidence: lerp(current.confidence, target.confidence, alpha),
  };
}

/**
 * Computes wide-angle turn boundary stabilization parameters:
 * - At rest (front or snapped angle), edgeStabilizeStrength = 0 for maximum crispness.
 * - During wide-angle turns or frame handoffs, softly damps local projective yaw and
 *   activates targeted silhouette-edge anti-jitter stabilization.
 */
export function computeTurnStabilization(
  localYaw: number,
  angularSpeed: number,
  handoffMix: number,
  angleFade: number,
  baseFocal = 3.25,
): TurnStabilizationParams {
  const absLocal = Math.abs(localYaw);
  const absSpeed = Math.abs(angularSpeed);
  const fadeActivity = 1 - clamp(angleFade, 0, 1);
  const handoffActivity = Math.sin(clamp(handoffMix, 0, 1) * Math.PI);

  // Soft hyperbolic saturation prevents harsh foreshortening spikes at wide angles
  const maxYaw = 0.24;
  const dampedLocalYaw = maxYaw * Math.tanh(localYaw / maxYaw);

  const yawTerm = clamp((absLocal - 0.03) / 0.22, 0, 1);
  const speedTerm = clamp((absSpeed - 0.12) / 1.8, 0, 1);
  const transitionTerm = Math.max(handoffActivity, fadeActivity);

  const edgeStabilizeStrength = Number(
    clamp(transitionTerm * 0.72 + yawTerm * 0.35 + speedTerm * 0.32, 0, 1).toFixed(4),
  );

  // Correspondence warp stays active throughout handoff and angle fade transitions
  const warpAlignmentStrength = Number(
    clamp(Math.max(handoffActivity, fadeActivity) * 0.92 + yawTerm * 0.18, 0, 1).toFixed(4),
  );

  const effectiveFocal = Number((baseFocal + yawTerm * 0.42 + transitionTerm * 0.28).toFixed(4));

  return {
    edgeStabilizeStrength,
    warpAlignmentStrength,
    dampedLocalYaw: Number(dampedLocalYaw.toFixed(5)),
    effectiveFocal,
  };
}

/**
 * Evaluates smooth piecewise-interpolated silhouette centerX & halfWidth at any UV.y
 * across the 5 garment-bearing keypoints (hem -> hip -> waist -> chest -> shoulder -> neck).
 */
export function evaluatePoseProfileAtY(
  kp: PoseKeypoints,
  y: number,
): { centerX: number; halfWidth: number } {
  const bands: PoseBand[] = [kp.hem, kp.hip, kp.waist, kp.chest, kp.shoulder, kp.neck];

  if (y <= bands[0].y) {
    return { centerX: bands[0].centerX, halfWidth: bands[0].halfWidth };
  }
  if (y >= bands[bands.length - 1].y) {
    return {
      centerX: bands[bands.length - 1].centerX,
      halfWidth: bands[bands.length - 1].halfWidth,
    };
  }

  for (let i = 0; i < bands.length - 1; i++) {
    const lo = bands[i];
    const hi = bands[i + 1];
    if (y >= lo.y && y <= hi.y) {
      const rawT = (y - lo.y) / Math.max(0.001, hi.y - lo.y);
      // Hermite smoothstep eliminates slope kinks across band boundaries
      const s = rawT * rawT * (3 - 2 * rawT);
      return {
        centerX: lerp(lo.centerX, hi.centerX, s),
        halfWidth: lerp(lo.halfWidth, hi.halfWidth, s),
      };
    }
  }

  return { centerX: kp.symmetryAxisX, halfWidth: kp.waist.halfWidth };
}

/**
 * Pure-TS mathematical mirror of the GLSL pose-keypoint adaptive mesh warp:
 * 1) Maps current canvas pixel (uvX, uvY) into source frame UV space so source keypoints
 *    align smoothly with the interpolated target skeleton (eliminating double-edge ghosting
 *    and horizontal jitter during wide-angle turns).
 * 2) Applies Jacobian-clamped anatomical body calibration anchored to real pose keypoints
 *    (shoulder, chest, waist, hip, sleeve, height).
 */
export function evaluateAdaptiveWarpUv(
  uvX: number,
  uvY: number,
  sourceKp: PoseKeypoints,
  targetKp: PoseKeypoints,
  warpWeight: number,
  bodyScales?: Partial<BodyRigScales>,
): { u: number; v: number } {
  let u = uvX;
  let v = uvY;

  // 1. Cross-angle pose-keypoint correspondence alignment (with head & foot pinning)
  const w = clamp(warpWeight, 0, 1);
  if (w > 0.001) {
    const src = evaluatePoseProfileAtY(sourceKp, v);
    const dst = evaluatePoseProfileAtY(targetKp, v);

    // Taper smoothly toward crown (head/face stability) and sole (plinth foot lock)
    const footPin = clamp((v - sourceKp.soleY) / 0.09, 0, 1);
    const headPin = clamp((sourceKp.crownY - v) / 0.12, 0, 1);
    const effectiveW = w * (0.25 + 0.75 * footPin * headPin);

    // Clamp width ratio to preserve fabric weave integrity (no extreme squashing or fold-over)
    const rawRatio = src.halfWidth / Math.max(0.045, dst.halfWidth);
    const clampedRatio = clamp(rawRatio, 0.78, 1.28);
    const ratio = lerp(1, clampedRatio, effectiveW);
    const targetCenter = lerp(src.centerX, dst.centerX, effectiveW);
    const alignedU = src.centerX + (u - targetCenter) * ratio;

    // Gentle vertical alignment between shoulder/hem levels across angles
    const srcSpan = Math.max(0.25, sourceKp.shoulder.y - sourceKp.hem.y);
    const dstSpan = Math.max(0.25, targetKp.shoulder.y - targetKp.hem.y);
    const yScale = clamp(srcSpan / dstSpan, 0.94, 1.06);
    const alignedV =
      sourceKp.waist.y + (v - lerp(sourceKp.waist.y, targetKp.waist.y, effectiveW)) * lerp(1, yScale, effectiveW * 0.55);

    u = alignedU;
    v = alignedV;
  }

  // 2. Keypoint-anchored anatomical body calibration
  if (bodyScales) {
    const heightScale = bodyScales.heightScale ?? 1;
    const shoulderScale = bodyScales.shoulderScale ?? 1;
    const chestScale = bodyScales.chestScale ?? 1;
    const waistScale = bodyScales.waistScale ?? 1;
    const hipScale = bodyScales.hipScale ?? 1;
    const sleeveScale = bodyScales.sleeveScale ?? 1;

    const hScale = clamp(1 + (heightScale - 1) * 0.48, 0.9, 1.12);
    v = sourceKp.soleY + (v - sourceKp.soleY) / hScale;

    const gaussian = (val: number, center: number, sigma: number) => {
      const d = (val - center) / sigma;
      return Math.exp(-d * d);
    };

    const sBand = gaussian(v, sourceKp.shoulder.y, 0.085);
    const cBand = gaussian(v, sourceKp.chest.y, 0.085);
    const wBand = gaussian(v, sourceKp.waist.y, 0.085);
    const hipBand = gaussian(v, sourceKp.hip.y, 0.095);

    // Protect head/face region above neck from width deformation
    const headProtect = 1 - clamp((v - sourceKp.neck.y) / 0.06, 0, 1);

    const widthScale = clamp(
      1 +
        headProtect *
          ((shoulderScale - 1) * 0.44 * sBand +
            (chestScale - 1) * 0.36 * cBand +
            (waistScale - 1) * 0.42 * wBand +
            (hipScale - 1) * 0.4 * hipBand),
      0.82,
      1.22,
    );

    const profileAtV = evaluatePoseProfileAtY(sourceKp, v);
    u = profileAtV.centerX + (u - profileAtV.centerX) / widthScale;

    // Subtle outer-arm sleeve length calibration (only outside torso core between elbow & shoulder)
    const armMask =
      clamp((Math.abs(u - profileAtV.centerX) - profileAtV.halfWidth * 0.55) / 0.08, 0, 1) *
      gaussian(v, (sourceKp.shoulder.y + sourceKp.waist.y) * 0.5, 0.13) *
      headProtect;
    v = v - (sleeveScale - 1) * 0.032 * armMask;
  }

  return {
    u: clamp(u, 0, 1),
    v: clamp(v, 0, 1),
  };
}
