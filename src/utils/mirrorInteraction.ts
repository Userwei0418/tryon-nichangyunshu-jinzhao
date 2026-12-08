import { clampNumber } from './wardrobeLogic';

export type MirrorInteractMode = 'turn' | 'move' | 'light';

export interface MirrorViewState {
  yaw: number;      // -1 (left 3/4) .. 0 (front) .. +1 (right/rear 3/4)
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
 * Resolves a continuous yaw (-1..+1) onto an N-frame studio turntable (e.g. 5 real angles:
 * -45°, -22°, 0°, +32°, +60°).
 *
 * Key invariant:
 * - When stationary (angularSpeed ≈ 0), handoffMix is ALWAYS 0 -> 100% single sharp photograph,
 *   ZERO double-exposure ghosting at any resting angle.
 * - While actively turning (drag / flick / showroom cruise), a tight motion-compensated
 *   depth-advected handoff bridges adjacent ~22° frames seamlessly.
 */
export function resolveTurntableSample(
  yaw: number,
  frameCount: number,
  angularSpeed = 0,
): TurntableFrameSample {
  const y = clampNumber(yaw, -1, 1);
  if (frameCount <= 1) {
    return {
      primaryIndex: 0,
      adjacentIndex: 0,
      handoffMix: 0,
      handoffDir: 1,
      localYaw: y,
    };
  }

  // Map yaw (-1..+1) linearly onto continuous frame coordinate u in [0 .. frameCount - 1]
  const u = ((y + 1) * 0.5) * (frameCount - 1);
  const nearest = clampNumber(Math.round(u), 0, frameCount - 1);
  const delta = u - nearest; // in [-0.5 .. +0.5]
  const localYaw = clampNumber(delta * 2.0, -1, 1);

  const dir = delta >= 0 ? 1 : -1;
  const adjacent = clampNumber(nearest + dir, 0, frameCount - 1);

  // Only allow brief depth-advected handoff when actively turning AND right near the 0.5 midpoint
  const motionGate = clampNumber((Math.abs(angularSpeed) - 0.08) / 0.45, 0, 1);
  const distToSeam = 0.5 - Math.abs(delta); // 0 at exact midpoint, 0.5 at frame anchor
  let handoffMix = 0;

  if (motionGate > 0 && adjacent !== nearest && distToSeam < 0.22) {
    const raw = (0.22 - distToSeam) / 0.22; // 0..1 approaching seam
    const smooth = raw * raw * (3 - 2 * raw);
    // Max 0.48 at the exact midpoint during motion -> flips seamlessly across nearest without lingering ghost
    handoffMix = Number((smooth * 0.48 * motionGate).toFixed(4));
  }

  return {
    primaryIndex: nearest,
    adjacentIndex: adjacent,
    handoffMix,
    handoffDir: dir,
    localYaw: Number(localYaw.toFixed(4)),
  };
}

/**
 * Computes crisp, zero-ghosting multi-angle turntable view selection and readable
 * degree HUD label from continuous yaw (-1..+1).
 */
export function computeTurntableWeights(
  yaw: number,
  hasMultiAngle: boolean,
  frameCount = 5,
): TurntableBlend {
  const y = clampNumber(yaw, -1, 1);
  // Map -1 -> -45 deg (left 3/4), 0 -> 0 deg (front), +1 -> +60 deg (5-angle rear) or +45 deg (3-angle right)
  const rightMaxDeg = hasMultiAngle && frameCount >= 5 ? 60 : 45;
  const angleDeg = Math.round(y < 0 ? y * 45 : y * rightMaxDeg);

  if (!hasMultiAngle) {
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
): number {
  const y = clampNumber(yaw, -1, 1);
  if (!hasMultiAngle || frameCount <= 1) return y;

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
  // vertical drag subtly tilts vertical viewing elevation.
  return {
    ...state,
    yaw: clampNumber(state.yaw + dxNorm * 2.35, -1, 1),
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
 * a drag glides smoothly to rest with physical weight.
 */
export function stepMomentum(
  state: MirrorViewState,
  vel: MirrorVelocity,
  dt: number,
): { state: MirrorViewState; vel: MirrorVelocity; active: boolean } {
  const decay = Math.exp(-7.5 * dt);
  const nextVel: MirrorVelocity = {
    yaw: vel.yaw * decay,
    panX: vel.panX * decay,
    panY: vel.panY * decay,
  };

  const nextYaw = clampNumber(state.yaw + vel.yaw * dt, -1, 1);
  const nextPan = clampPanForZoom(
    state.panX + vel.panX * dt,
    state.panY + vel.panY * dt,
    state.zoom,
  );

  // Stop velocity cleanly if hitting a clamp wall
  if (nextYaw === -1 || nextYaw === 1) nextVel.yaw = 0;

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
 * Computes a calm, runway-paced showroom auto-turn yaw (-0.94..+0.94) that dwells
 * smoothly inside each crisp angle showcase and glides cleanly through view cuts.
 */
export function computeAutoTurnYaw(elapsedSec: number): number {
  const s = Math.sin(elapsedSec * 0.62);
  // Harmonic dwell at Front (0) and Left/Right (±1) while sweeping briskly across ±0.46
  const shaped = (s - 0.14 * Math.sin(elapsedSec * 1.86)) / 1.14;
  return Number(clampNumber(shaped * 0.96, -0.96, 0.96).toFixed(4));
}
