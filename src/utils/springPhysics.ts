import type { Transition } from 'motion/react';
import type { GarmentCategory } from '../types/wardrobe';
import type { DressingActionKind } from './dressingTransition';

export interface SpringConfig {
  /** Hooke's law spring tension (N/m) */
  stiffness: number;
  /** Viscous damping coefficient */
  damping: number;
  /** Simulated inertia mass (kg) */
  mass: number;
  /** Position tolerance for considering the spring settled */
  restDelta?: number;
  /** Velocity tolerance for considering the spring settled */
  restSpeed?: number;
}

export interface SpringState {
  value: number;
  velocity: number;
}

/**
 * Curated luxury-atelier spring physics curves.
 * Tuned for silk/wool garment weight and architectural poise — smooth momentum
 * with subtle ~1.5%-3% organic settle and zero cartoonish bounce.
 */
export const ATELIER_SPRINGS = {
  /** Switching between 2.5D photographic mirror and 3D mannequin stage */
  stageSwitch: {
    stiffness: 245,
    damping: 27,
    mass: 1.0,
    restDelta: 0.001,
    restSpeed: 0.002,
  },
  /** Wearing a new upper/dress garment: gentle fabric drape onto shoulders */
  garmentWear: {
    stiffness: 195,
    damping: 21.5,
    mass: 1.08,
    restDelta: 0.0012,
    restSpeed: 0.004,
  },
  /** Removing a garment: airy, crisp lift-off without heavy bounce */
  garmentRemove: {
    stiffness: 265,
    damping: 28,
    mass: 0.9,
    restDelta: 0.0015,
    restSpeed: 0.005,
  },
  /** Same-slot top/bottom/outerwear swap: tailored rail glide with subtle settle */
  garmentSwap: {
    stiffness: 220,
    damping: 22.5,
    mass: 1.0,
    restDelta: 0.0012,
    restSpeed: 0.004,
  },
  /** Low-mass footwear step-in / swap */
  shoesDrape: {
    stiffness: 275,
    damping: 25,
    mass: 0.84,
    restDelta: 0.0015,
    restSpeed: 0.005,
  },
  /** Full-look preset switch: composed, slightly weighted couture reveal */
  presetSweep: {
    stiffness: 175,
    damping: 21,
    mass: 1.12,
    restDelta: 0.0012,
    restSpeed: 0.004,
  },
  /** 3D studio camera preset & exploded layer inspection glide */
  cameraGlide: {
    stiffness: 155,
    damping: 23,
    mass: 1.0,
    restDelta: 0.0015,
    restSpeed: 0.004,
  },
  /** Tactile UI controls: segmented tabs, whisper HUD, callout popovers, worn tags */
  microTactile: {
    stiffness: 380,
    damping: 29,
    mass: 0.85,
    restDelta: 0.001,
    restSpeed: 0.003,
  },
} as const satisfies Record<string, SpringConfig>;

export function createSpringState(initialValue = 0, initialVelocity = 0): SpringState {
  return { value: initialValue, velocity: initialVelocity };
}

/**
 * Frame-rate-independent second-order damped harmonic oscillator integrator.
 * Mutates `state` in-place (zero GC pressure inside Three.js / WebGL loops)
 * using sub-steps <= 8ms so 60Hz, 120Hz, and frame spikes stay numerically stable.
 * Returns `true` when the spring has reached equilibrium at `target`.
 */
export function stepSpringInPlace(
  state: SpringState,
  target: number,
  config: SpringConfig,
  dt: number,
): boolean {
  const restDelta = config.restDelta ?? 0.001;
  const restSpeed = config.restSpeed ?? 0.003;
  const mass = Math.max(0.1, config.mass);
  const clampedDt = Math.max(0, Math.min(0.064, dt));

  if (clampedDt === 0) {
    return (
      Math.abs(target - state.value) <= restDelta &&
      Math.abs(state.velocity) <= restSpeed
    );
  }

  const maxStep = 0.008;
  let remaining = clampedDt;

  while (remaining > 0) {
    const h = remaining > maxStep ? maxStep : remaining;
    const displacement = state.value - target;
    const springForce = -config.stiffness * displacement;
    const dampingForce = -config.damping * state.velocity;
    const accel = (springForce + dampingForce) / mass;

    // Semi-implicit (symplectic) Euler preserves energy accurately at h <= 8ms
    state.velocity += accel * h;
    state.value += state.velocity * h;
    remaining -= h;
  }

  const settled =
    Math.abs(target - state.value) <= restDelta &&
    Math.abs(state.velocity) <= restSpeed;

  if (settled) {
    state.value = target;
    state.velocity = 0;
  }

  return settled;
}

/**
 * Selects the physically matched spring curve for a garment dressing event.
 */
export function resolveDressingSpringConfig(
  kind?: DressingActionKind | null,
  category?: GarmentCategory | null,
): SpringConfig {
  if (category === 'shoes') {
    return ATELIER_SPRINGS.shoesDrape;
  }
  switch (kind) {
    case 'remove':
    case 'clear':
      return ATELIER_SPRINGS.garmentRemove;
    case 'swap':
      return ATELIER_SPRINGS.garmentSwap;
    case 'preset':
      return ATELIER_SPRINGS.presetSweep;
    case 'wear':
    default:
      return ATELIER_SPRINGS.garmentWear;
  }
}

/**
 * Converts an atelier spring preset into a `motion/react` Transition object.
 */
export function toMotionSpring(config: SpringConfig, reducedMotion = false): Transition {
  if (reducedMotion) {
    return { duration: 0.01 };
  }
  return {
    type: 'spring',
    stiffness: config.stiffness,
    damping: config.damping,
    mass: config.mass,
  };
}
