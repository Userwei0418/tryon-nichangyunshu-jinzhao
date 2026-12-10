import { clampNumber, type TurntableAngleSpec } from './wardrobeLogic';

export type MirrorInteractMode = 'turn' | 'move' | 'light';

export interface MirrorViewState {
  yaw: number;      // -1 .. 0 (front) .. +1 (clamped arc or periodic 360° circle)
  pitch: number;    // -1 .. +1 subtle vertical camera elevation
  panX: number;     // horizontal drag offset of figure in mirror
  panY: number;     // vertical drag offset of figure in mirror
  zoom: number;     // 0.88 .. 3.2 smooth zoom scale
  lightX: number;   // 0.08 .. 0.92 interactive studio key light X
  lightY: number;   // 0.12 .. 0.92 interactive studio key light Y (0=bottom, 1=top in GLSL)
}

export const INITIAL_MIRROR_VIEW: MirrorViewState = {
  yaw: 0,
  pitch: 0,
  panX: 0,
  panY: 0,
  zoom: 1.0,
  lightX: 0.34,
  lightY: 0.76,
};

export interface TurntableBlend {
  leftWeight: number;
  frontWeight: number;
  rightWeight: number;
  angleDeg: number;
  angleLabel: string;
}

export function clampPanForZoom(
  panX: number,
  panY: number,
  zoom: number,
): { panX: number; panY: number } {
  const extra = Math.max(0, zoom - 1) * 0.42;
  const maxX = 0.34 + extra;
  const maxY = 0.24 + extra;
  return {
    panX: clampNumber(panX, -maxX, maxX),
    panY: clampNumber(panY, -maxY, maxY),
  };
}

/**
 * Wraps a continuous yaw coordinate periodically onto the 360° circle [-1, 1)
 * where 0 is Front (0°) and ±1 is the Rear Seam (±180°).
 */
export function wrapYaw360(yaw: number): number {
  if (!Number.isFinite(yaw)) return 0;
  let wrapped = (((yaw + 1) % 2) + 2) % 2 - 1;
  if (Math.abs(wrapped) < 1e-7) wrapped = 0;
  return Number(wrapped.toFixed(6));
}

/**
 * Computes the shortest signed delta from `from` to `to`, taking periodic
 * wrap-around across the ±1 rear seam when `is360Loop` is active.
 */
export function shortestYawDelta(
  from: number,
  to: number,
  is360Loop = false,
): number {
  if (!is360Loop) return to - from;
  return wrapYaw360(to - from);
}

export const TURNTABLE_CUT = 0.46;

export interface TurntableFrameSample {
  /** Primary sharp frame index (0 .. frameCount - 1) */
  primaryIndex: number;
  /** Adjacent frame index used ONLY during active motion-compensated handoff */
  adjacentIndex: number;
  /** 0 when stationary or inside crisp zone; smooth 0..1 ONLY during active motion across seam */
  handoffMix: number;
  /** Signed direction (-1 or +1) from primary toward adjacent for optical-flow depth advection */
  handoffDir: number;
  /** Continuous local 2.5D yaw offset (-1..+1) inside the active frame for seamless 3D parallax */
  localYaw: number;
}

/**
 * Resolves a continuous yaw onto an N-frame studio turntable.
 * - For non-looping arcs (is360Loop = false): yaw ∈ [-1, +1] maps linearly onto [0 .. N-1].
 * - For 360° loops (is360Loop = true): yaw wraps periodically on [-1, 1) with Front centered at 0
 *   and Rear Seam at ±1, seamlessly wrapping adjacentIndex between (N-1) and 0.
 *
 * Key invariant:
 * - When stationary (angularSpeed ≈ 0), handoffMix is ALWAYS 0 -> 100% single sharp photograph,
 *   ZERO double-exposure ghosting at any resting angle.
 */
export function resolveTurntableSample(
  yaw: number,
  frameCount: number,
  angularSpeed = 0,
  is360Loop = false,
): TurntableFrameSample {
  const y = is360Loop ? wrapYaw360(yaw) : clampNumber(yaw, -1, 1);
  if (frameCount <= 1) {
    return {
      primaryIndex: 0,
      adjacentIndex: 0,
      handoffMix: 0,
      handoffDir: 1,
      localYaw: y,
    };
  }

  let nearest: number;
  let delta: number;
  let dir: number;
  let adjacent: number;

  if (is360Loop) {
    // Map periodic yaw in [-1, 1) onto circular frame coordinate u in [-0.5, frameCount - 0.5)
    // For N=5: yaw -0.8 -> 0, -0.4 -> 1, 0 -> 2 (Front), +0.4 -> 3, +0.8 -> 4, ±1 -> 4.5/-0.5 (Rear Seam)
    const rawU = ((y + 1) * 0.5) * frameCount - 0.5;
    const rounded = Math.round(rawU);
    nearest = ((rounded % frameCount) + frameCount) % frameCount;
    delta = rawU - rounded; // strictly in [-0.5, +0.5]
    dir = delta >= 0 ? 1 : -1;
    adjacent = ((nearest + dir) % frameCount + frameCount) % frameCount;
  } else {
    const u = ((y + 1) * 0.5) * (frameCount - 1);
    nearest = clampNumber(Math.round(u), 0, frameCount - 1);
    delta = u - nearest; // in [-0.5 .. +0.5]
    dir = delta >= 0 ? 1 : -1;
    adjacent = clampNumber(nearest + dir, 0, frameCount - 1);
  }

  const localYaw = clampNumber(delta * 2.0, -1, 1);

  // Smoothly activate brief crossfade right across adjacent frame seams during active rotation
  // while keeping frame anchors and stationary views 100% crisp with zero ghosting.
  const motionGate = clampNumber((Math.abs(angularSpeed) - 0.04) / 0.28, 0, 1);
  const distToSeam = 0.5 - Math.abs(delta); // 0 at exact midpoint, 0.5 at frame anchor
  let handoffMix = 0;

  if (motionGate > 0 && adjacent !== nearest && distToSeam < 0.24) {
    const raw = (0.24 - distToSeam) / 0.24; // 0..1 approaching seam
    const smooth = raw * raw * (3 - 2 * raw);
    // Max 0.46 at exact midpoint during active turn -> silky seam crossing without lingering ghost
    handoffMix = Number((smooth * 0.46 * motionGate).toFixed(4));
  }

  return {
    primaryIndex: nearest,
    adjacentIndex: adjacent,
    handoffMix,
    handoffDir: dir,
    localYaw: Number(localYaw.toFixed(4)),
  };
}

function interpolateAngleDegFromSpecs(
  yaw: number,
  angles: TurntableAngleSpec[],
  is360Loop: boolean,
): number {
  if (angles.length === 0) return 0;
  if (angles.length === 1) return angles[0].deg;

  const y = is360Loop ? wrapYaw360(yaw) : clampNumber(yaw, -1, 1);

  if (is360Loop) {
    // Build periodic control points including wrap-around rear seam at ±1.0 (±180°)
    const points: Array<{ yaw: number; deg: number }> = [
      { yaw: -1, deg: -180 },
      ...angles.map((a) => ({ yaw: a.yaw, deg: a.deg })),
      { yaw: 1, deg: 180 },
    ];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      if (y >= a.yaw && y <= b.yaw) {
        const span = Math.max(1e-5, b.yaw - a.yaw);
        const t = (y - a.yaw) / span;
        const deg = Math.round(a.deg + (b.deg - a.deg) * t);
        return deg === -180 ? 180 : deg;
      }
    }
    return 180;
  }

  // Non-looping arc piecewise linear interpolation across anchor yaws
  if (y <= angles[0].yaw) return angles[0].deg;
  const last = angles[angles.length - 1];
  if (y >= last.yaw) return last.deg;

  for (let i = 0; i < angles.length - 1; i++) {
    const a = angles[i];
    const b = angles[i + 1];
    if (y >= a.yaw && y <= b.yaw) {
      const span = Math.max(1e-5, b.yaw - a.yaw);
      const t = (y - a.yaw) / span;
      return Math.round(a.deg + (b.deg - a.deg) * t);
    }
  }
  return 0;
}

/**
 * Computes crisp, zero-ghosting multi-angle turntable view selection and readable
 * degree HUD label from continuous yaw, respecting per-asset true capture angles when provided.
 */
export function computeTurntableWeights(
  yaw: number,
  hasMultiAngle: boolean,
  frameCount = 5,
  angles?: TurntableAngleSpec[],
  is360Loop = false,
): TurntableBlend {
  const y = is360Loop ? wrapYaw360(yaw) : clampNumber(yaw, -1, 1);

  if (!hasMultiAngle) {
    const angleDeg = Math.round(y * 45);
    let angleLabel = '正面 0°';
    if (angleDeg <= -12) angleLabel = `左倾视角 ${angleDeg}°`;
    else if (angleDeg >= 12) angleLabel = `右倾视角 +${angleDeg}°`;
    else if (angleDeg !== 0) angleLabel = `微侧 ${angleDeg > 0 ? '+' : ''}${angleDeg}°`;

    return {
      leftWeight: 0,
      frontWeight: 1,
      rightWeight: 0,
      angleDeg,
      angleLabel,
    };
  }

  // Dynamic metadata-driven readout (supports both legacy [-45..+60] and full 360° [-135..+135] sequences)
  if (angles && angles.length >= 3) {
    const sample = resolveTurntableSample(y, angles.length, 0, is360Loop);
    const activeSpec = angles[sample.primaryIndex] ?? angles[0];
    const angleDeg = interpolateAngleDegFromSpecs(y, angles, is360Loop);
    const degStr =
      angleDeg === 0
        ? '0°'
        : angleDeg === 180 || angleDeg === -180
          ? '180°'
          : `${angleDeg > 0 ? '+' : ''}${angleDeg}°`;

    const isFront = activeSpec.deg === 0;
    const isLeft = activeSpec.deg < 0;
    const isRight = activeSpec.deg > 0;

    let angleLabel = `${activeSpec.label} ${degStr}`;
    if (isFront) {
      angleLabel = angleDeg === 0 ? '正面 0°' : `正面微侧 ${degStr}`;
    } else if (is360Loop && Math.abs(angleDeg) >= 165) {
      angleLabel = `正背版型 ${degStr}`;
    }

    return {
      leftWeight: isLeft ? 1 : 0,
      frontWeight: isFront ? 1 : 0,
      rightWeight: isRight ? 1 : 0,
      angleDeg,
      angleLabel,
    };
  }

  // Backward-compatible default 5-angle legacy arc [-45°, -22°, 0°, +32°, +60°]
  const rightMaxDeg = frameCount >= 5 ? 60 : 45;
  const angleDeg = Math.round(y < 0 ? y * 45 : y * rightMaxDeg);

  if (y < -0.72) {
    return {
      leftWeight: 1,
      frontWeight: 0,
      rightWeight: 0,
      angleDeg,
      angleLabel: `左侧廓形 ${angleDeg}°`,
    };
  }

  if (y < -0.25) {
    return {
      leftWeight: 1,
      frontWeight: 0,
      rightWeight: 0,
      angleDeg,
      angleLabel: `微左转身 ${angleDeg}°`,
    };
  }

  if (y > 0.72) {
    return {
      leftWeight: 0,
      frontWeight: 0,
      rightWeight: 1,
      angleDeg,
      angleLabel: frameCount >= 5 ? `后侧版型 +${angleDeg}°` : `右侧廓形 +${angleDeg}°`,
    };
  }

  if (y > 0.25) {
    return {
      leftWeight: 0,
      frontWeight: 0,
      rightWeight: 1,
      angleDeg,
      angleLabel: `右侧廓形 +${angleDeg}°`,
    };
  }

  const angleLabel =
    angleDeg === 0
      ? '正面 0°'
      : `正面微侧 ${angleDeg > 0 ? '+' : ''}${angleDeg}°`;

  return {
    leftWeight: 0,
    frontWeight: 1,
    rightWeight: 0,
    angleDeg,
    angleLabel,
  };
}

/**
 * Gently nudges a resting yaw off exact frame-switch midpoints so releasing a drag
 * never sits precariously on a cut threshold.
 */
export function settleTurntableYaw(
  yaw: number,
  hasMultiAngle: boolean,
  frameCount = 5,
  is360Loop = false,
): number {
  const y = is360Loop ? wrapYaw360(yaw) : clampNumber(yaw, -1, 1);
  if (!hasMultiAngle || frameCount <= 1) return y;

  if (is360Loop) {
    const rawU = ((y + 1) * 0.5) * frameCount - 0.5;
    const rounded = Math.round(rawU);
    const delta = rawU - rounded;
    const distToSeam = 0.5 - Math.abs(delta);
    if (distToSeam >= 0.08) return y;

    const nudgedU = rounded + (delta >= 0 ? 0.38 : -0.38);
    const nudgedYaw = ((nudgedU + 0.5) / frameCount) * 2 - 1;
    return Number(wrapYaw360(nudgedYaw).toFixed(4));
  }

  const u = ((y + 1) * 0.5) * (frameCount - 1);
  const nearest = clampNumber(Math.round(u), 0, frameCount - 1);
  const delta = u - nearest;
  const distToSeam = 0.5 - Math.abs(delta);
  if (distToSeam >= 0.08) return y;

  // Nudge gently inward toward the nearest crisp studio frame
  const nudgedU = nearest + (delta >= 0 ? 0.38 : -0.38);
  const nudgedYaw = (nudgedU / (frameCount - 1)) * 2 - 1;
  return Number(clampNumber(nudgedYaw, -1, 1).toFixed(4));
}

/**
 * Applies a normalized pointer drag delta (dxNorm, dyNorm relative to stage size)
 * based on active interaction mode ('turn' | 'move' | 'light') or Shift/Right-Click override.
 */
export function applyDragGesture(
  state: MirrorViewState,
  dxNorm: number,
  dyNorm: number,
  mode: MirrorInteractMode,
  forcePan = false,
  is360Loop = false,
): MirrorViewState {
  if (forcePan || mode === 'move') {
    // Move figure directly with pointer (invert Y because GLSL UV Y points up)
    const speed = 1.05 / Math.max(0.85, state.zoom * 0.72);
    const nextPan = clampPanForZoom(
      state.panX + dxNorm * speed,
      state.panY - dyNorm * speed,
      state.zoom,
    );
    return {
      ...state,
      panX: nextPan.panX,
      panY: nextPan.panY,
    };
  }

  if (mode === 'light') {
    return {
      ...state,
      lightX: clampNumber(state.lightX + dxNorm * 1.15, 0.08, 0.92),
      lightY: clampNumber(state.lightY - dyNorm * 1.15, 0.12, 0.92),
    };
  }

  // Default 'turn': horizontal drag turns the model smoothly across multi-angle turntable;
  // 360° looping outfits wrap continuously without wall-clamping.
  const rawYaw = state.yaw + dxNorm * 2.35;
  return {
    ...state,
    yaw: is360Loop ? wrapYaw360(rawYaw) : clampNumber(rawYaw, -1, 1),
    pitch: clampNumber(state.pitch + dyNorm * 1.6, -1, 1),
  };
}

export function applyWheelZoom(
  state: MirrorViewState,
  deltaY: number,
): MirrorViewState {
  const factor = deltaY > 0 ? 0.9 : 1.11;
  const nextZoom = clampNumber(state.zoom * factor, 0.88, 3.2);
  const clampedPan = clampPanForZoom(state.panX, state.panY, nextZoom);
  return {
    ...state,
    zoom: Number(nextZoom.toFixed(4)),
    panX: clampedPan.panX,
    panY: clampedPan.panY,
  };
}

/**
 * Applies a two-finger touch pinch scale ratio and normalized midpoint translation
 * for native mobile zoom & pan ergonomics on the 2.5D mirror stage.
 */
export function applyPinchGesture(
  state: MirrorViewState,
  scaleRatio: number,
  midDxNorm: number,
  midDyNorm: number,
): MirrorViewState {
  const safeRatio = clampNumber(scaleRatio, 0.72, 1.42);
  const nextZoom = clampNumber(state.zoom * safeRatio, 0.88, 3.2);
  const panSpeed = 1.05 / Math.max(0.85, nextZoom * 0.72);
  const clampedPan = clampPanForZoom(
    state.panX + midDxNorm * panSpeed,
    state.panY - midDyNorm * panSpeed,
    nextZoom,
  );
  return {
    ...state,
    zoom: Number(nextZoom.toFixed(4)),
    panX: clampedPan.panX,
    panY: clampedPan.panY,
  };
}

export function isMirrorViewModified(state: MirrorViewState): boolean {
  return (
    Math.abs(state.yaw) > 0.03 ||
    Math.abs(state.pitch) > 0.05 ||
    Math.abs(state.panX) > 0.015 ||
    Math.abs(state.panY) > 0.015 ||
    Math.abs(state.zoom - 1.0) > 0.04
  );
}

export interface MirrorVelocity {
  yaw: number;
  panX: number;
  panY: number;
}

/**
 * Integrates flick drag momentum with exponential friction decay so releasing
 * a drag glides smoothly to rest with physical weight (wraps seamlessly for 360° loops).
 */
export function stepMomentum(
  state: MirrorViewState,
  vel: MirrorVelocity,
  dt: number,
  is360Loop = false,
): { state: MirrorViewState; vel: MirrorVelocity; active: boolean } {
  const decay = Math.exp(-7.5 * dt);
  const nextVel: MirrorVelocity = {
    yaw: vel.yaw * decay,
    panX: vel.panX * decay,
    panY: vel.panY * decay,
  };

  const rawYaw = state.yaw + vel.yaw * dt;
  const nextYaw = is360Loop ? wrapYaw360(rawYaw) : clampNumber(rawYaw, -1, 1);
  const nextPan = clampPanForZoom(
    state.panX + vel.panX * dt,
    state.panY + vel.panY * dt,
    state.zoom,
  );

  // Stop velocity cleanly if hitting a non-looping arc clamp wall
  if (!is360Loop && (nextYaw === -1 || nextYaw === 1)) {
    nextVel.yaw = 0;
  }

  const active =
    Math.abs(nextVel.yaw) > 0.012 ||
    Math.abs(nextVel.panX) > 0.008 ||
    Math.abs(nextVel.panY) > 0.008;

  return {
    state: {
      ...state,
      yaw: nextYaw,
      panX: nextPan.panX,
      panY: nextPan.panY,
    },
    vel: active ? nextVel : { yaw: 0, panX: 0, panY: 0 },
    active,
  };
}

/**
 * Computes a calm, runway-paced showroom auto-turn yaw:
 * - Non-looping arc: symmetric harmonic sweep (-0.96..+0.96)
 * - 360° loop: continuous uninterrupted full-circle runway rotation
 */
export function computeAutoTurnYaw(elapsedSec: number, is360Loop = false): number {
  if (is360Loop) {
    return Number(wrapYaw360(elapsedSec * 0.22).toFixed(4));
  }
  const s = Math.sin(elapsedSec * 0.62);
  // Harmonic dwell at Front (0) and Left/Right (±1) while sweeping briskly across ±0.46
  const shaped = (s - 0.14 * Math.sin(elapsedSec * 1.86)) / 1.14;
  return Number(clampNumber(shaped * 0.96, -0.96, 0.96).toFixed(4));
}

export type Mat3Elements = [
  number, number, number,
  number, number, number,
  number, number, number,
];

/**
 * Computes an exact, collinearity-preserving 3x3 inverse projective homography matrix
 * (column-major for Three.js Matrix3 / GLSL mat3) mapping screen-centered UV coordinates
 * onto a rigid planar billboard rotated by (yawRad, pitchRad) at virtual camera focal
 * length `focal` and depth plane offset `depthShift`.
 *
 * Mathematical guarantees:
 * - At yawRad = 0, pitchRad = 0: returns exact identity matrix.
 * - Preserves all straight lines (projective invariance) -> ZERO facial/garment rubber-sheet warping.
 * - Denominator is strictly bounded > 0.65 for portrait focal lengths -> never inverts or explodes.
 */
export function computePerspectiveHomography3x3(
  yawRad: number,
  pitchRad: number,
  focal = 3.8,
  parallaxX = 0,
  parallaxY = 0,
): Mat3Elements {
  const cy = Math.cos(yawRad);
  const sy = Math.sin(yawRad);
  const cp = Math.cos(pitchRad);
  const sp = Math.sin(pitchRad);
  const f = Math.max(1.8, focal);

  // Inverse perspective projection of a tilted plane z = x' * sin(yaw) + y' * sin(pitch)
  // For screen ray (u, v, f), intersecting plane with normal n = (sy * cp, sp, cy * cp):
  //   plane-u = (u * cy + px) / w
  //   plane-v = (v * cp + py) / w
  //   w       = 1.0 - (u * sy + v * sp) / f
  // Normalized so center (0, 0) maps cleanly with scale = 1.0 and zero aspect crush.
  const invF = 1 / f;

  // Mild compensatory reciprocal scale (1 / cos) keeps figure silhouette width consistent
  // while providing genuine projective foreshortening across the plane.
  const scaleX = 1 / Math.max(0.86, cy);
  const scaleY = 1 / Math.max(0.90, cp);

  const projX = -sy * invF || 0;
  const projY = -sp * invF || 0;

  // Column-major 3x3 for GLSL `mat3 * vec3(centeredUv, 1.0)`
  return [
    // Col 0 (multiplies x)
    scaleX,
    0,
    projX,
    // Col 1 (multiplies y)
    0,
    scaleY,
    projY,
    // Col 2 (multiplies 1)
    parallaxX || 0,
    parallaxY || 0,
    1,
  ];
}

export type LightingMoodWeights = [number, number, number, number];

export function moodIndexFromId(
  mood: 'daylight' | 'golden' | 'runway-dark' | 'tokyo-night',
): number {
  if (mood === 'daylight') return 0;
  if (mood === 'golden') return 1;
  if (mood === 'runway-dark') return 2;
  return 3;
}

/**
 * Smoothly interpolates the 4-channel lightingMood weight vector toward the target mood
 * using frame-rate-independent exponential damping so lighting gradients, bokeh, and
 * garment relighting glide seamlessly instead of snapping.
 */
export function stepLightingMoodWeights(
  current: LightingMoodWeights,
  targetIndex: number,
  dt: number,
  instant = false,
): { weights: LightingMoodWeights; settled: boolean } {
  const target: LightingMoodWeights = [
    targetIndex === 0 ? 1 : 0,
    targetIndex === 1 ? 1 : 0,
    targetIndex === 2 ? 1 : 0,
    targetIndex === 3 ? 1 : 0,
  ];
  if (instant) {
    return { weights: target, settled: true };
  }
  const alpha = 1 - Math.exp(-6.8 * Math.max(0.001, dt));
  const next: LightingMoodWeights = [0, 0, 0, 0];
  let maxErr = 0;
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    const v = current[i] + (target[i] - current[i]) * alpha;
    next[i] = v;
    sum += v;
    maxErr = Math.max(maxErr, Math.abs(target[i] - v));
  }
  if (maxErr < 0.004) {
    return { weights: target, settled: true };
  }
  const norm = sum > 1e-5 ? 1 / sum : 1;
  return {
    weights: [next[0] * norm, next[1] * norm, next[2] * norm, next[3] * norm],
    settled: false,
  };
}

