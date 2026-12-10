import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDragGesture,
  applyWheelZoom,
  computeAutoTurnYaw,
  computePerspectiveHomography3x3,
  computeTurntableWeights,
  INITIAL_MIRROR_VIEW,
  isMirrorViewModified,
  moodIndexFromId,
  resolveTurntableSample,
  settleTurntableYaw,
  stepLightingMoodWeights,
  stepMomentum,
} from './mirrorInteraction';

test('dragging in turn mode rotates yaw across 5 dense studio angles with zero stationary ghosting', () => {
  const turnedLeft = applyDragGesture(INITIAL_MIRROR_VIEW, -0.45, 0.1, 'turn');
  assert.ok(turnedLeft.yaw < -0.9 && turnedLeft.yaw >= -1.0);
  const leftBlend = computeTurntableWeights(turnedLeft.yaw, true);
  assert.equal(leftBlend.leftWeight, 1);
  assert.equal(leftBlend.frontWeight, 0);
  assert.equal(leftBlend.rightWeight, 0);
  assert.match(leftBlend.angleLabel, /左侧廓形/);

  // Stationary at +34° (yaw = 0.56) -> maps crisply to frame 3 (+32° right 3/4) with 0% handoff ghosting
  const still34 = resolveTurntableSample(0.56, 5, 0);
  assert.equal(still34.primaryIndex, 3);
  assert.equal(still34.handoffMix, 0);

  // Even parked directly on a frame midpoint (yaw = 0.25) when stationary -> 0% ghosting!
  const stillSeam = resolveTurntableSample(0.25, 5, 0);
  assert.equal(stillSeam.handoffMix, 0);

  // While actively moving across the seam (angularSpeed = 0.9) -> activates brief smooth motion-compensated handoff
  const movingSeam = resolveTurntableSample(0.24, 5, 0.9);
  assert.ok(movingSeam.handoffMix > 0.15 && movingSeam.handoffMix <= 0.48);
  assert.notEqual(movingSeam.primaryIndex, movingSeam.adjacentIndex);

  // Subtle front micro-turn (+12°, yaw = 0.20) keeps crisp front frame 2
  const frontMicro = computeTurntableWeights(0.2, true);
  assert.equal(frontMicro.frontWeight, 1);
  assert.match(frontMicro.angleLabel, /正面微侧/);

  // Boundary settling nudges yaw off exact 5-angle seam (±0.25, ±0.75)
  assert.notEqual(settleTurntableYaw(0.25, true, 5), 0.25);
  assert.notEqual(settleTurntableYaw(-0.75, true, 5), -0.75);

  const turnedRight = applyDragGesture(INITIAL_MIRROR_VIEW, 0.5, 0, 'turn');
  assert.equal(turnedRight.yaw, 1.0);
  const rightBlend = computeTurntableWeights(turnedRight.yaw, true);
  assert.equal(rightBlend.rightWeight, 1);
  assert.equal(rightBlend.frontWeight, 0);
  assert.equal(rightBlend.angleDeg, 60);
});

test('dragging in move mode pans figure freely even at 1.0x zoom and respects clamped bounds', () => {
  const moved = applyDragGesture(INITIAL_MIRROR_VIEW, 0.2, -0.15, 'move');
  assert.ok(moved.panX > 0.15);
  assert.ok(moved.panY > 0.1);
  assert.equal(isMirrorViewModified(moved), true);

  const clamped = applyDragGesture(INITIAL_MIRROR_VIEW, 5.0, -5.0, 'move');
  assert.equal(clamped.panX, 0.34);
  assert.equal(clamped.panY, 0.24);
});

test('dragging in light mode updates studio key light coordinates within safe bounds', () => {
  const lit = applyDragGesture(INITIAL_MIRROR_VIEW, 0.4, -0.2, 'light');
  assert.ok(lit.lightX > INITIAL_MIRROR_VIEW.lightX);
  assert.ok(lit.lightY > INITIAL_MIRROR_VIEW.lightY);
  assert.ok(lit.lightX <= 0.92 && lit.lightY <= 0.92);
});

test('wheel zoom smoothly scales within 0.88x..3.2x and expands pan range when zoomed in', () => {
  let state = { ...INITIAL_MIRROR_VIEW };
  for (let i = 0; i < 6; i++) {
    state = applyWheelZoom(state, -120);
  }
  assert.ok(state.zoom > 1.7 && state.zoom <= 3.2);

  const zoomedPan = applyDragGesture(state, 1.5, 0, 'move');
  assert.ok(zoomedPan.panX > 0.34);
});

test('stepMomentum glides smoothly with exponential decay and computeAutoTurnYaw sweeps symmetrically', () => {
  const step1 = stepMomentum(INITIAL_MIRROR_VIEW, { yaw: 1.5, panX: 0, panY: 0 }, 0.05);
  assert.ok(step1.state.yaw > 0.05);
  assert.ok(step1.vel.yaw < 1.5 && step1.active);

  const settled = stepMomentum(step1.state, { yaw: 0.005, panX: 0, panY: 0 }, 0.05);
  assert.equal(settled.active, false);
  assert.equal(settled.vel.yaw, 0);

  const peakPos = computeAutoTurnYaw(Math.PI / (2 * 0.62));
  const peakNeg = computeAutoTurnYaw((3 * Math.PI) / (2 * 0.62));
  assert.ok(peakPos > 0.9);
  assert.ok(peakNeg < -0.9);
});

test('computePerspectiveHomography3x3 is exact identity at rest and preserves collinearity with safe foreshortening', () => {
  const id = computePerspectiveHomography3x3(0, 0, 3.8, 0, 0);
  assert.deepEqual(id, [1, 0, 0, 0, 1, 0, 0, 0, 1]);

  // Apply non-zero yaw + pitch and verify a straight vertical line (x = 0.25, y in [-0.4, 0, 0.4])
  // maps to 3 collinear points (cross product ≈ 0) with strictly positive safe denominator w > 0.7
  const m = computePerspectiveHomography3x3(0.12, -0.05, 3.8, 0.02, -0.01);
  const project = (x: number, y: number) => {
    const ox = m[0] * x + m[3] * y + m[6];
    const oy = m[1] * x + m[4] * y + m[7];
    const ow = m[2] * x + m[5] * y + m[8];
    assert.ok(ow > 0.7, `perspective w must stay safely bounded, got ${ow}`);
    return { x: ox / ow, y: oy / ow };
  };
  const p1 = project(0.25, -0.4);
  const p2 = project(0.25, 0.0);
  const p3 = project(0.25, 0.4);
  const cross = (p2.x - p1.x) * (p3.y - p1.y) - (p2.y - p1.y) * (p3.x - p1.x);
  assert.ok(Math.abs(cross) < 1e-6, `projected line must remain strictly straight, cross=${cross}`);
});

test('stepLightingMoodWeights glides smoothly between moods while staying normalized to 1.0', () => {
  assert.equal(moodIndexFromId('daylight'), 0);
  assert.equal(moodIndexFromId('golden'), 1);
  assert.equal(moodIndexFromId('runway-dark'), 2);
  assert.equal(moodIndexFromId('tokyo-night'), 3);

  let weights: [number, number, number, number] = [1, 0, 0, 0];
  let settled = false;
  for (let i = 0; i < 6; i++) {
    const res = stepLightingMoodWeights(weights, 2, 0.05, false);
    weights = res.weights;
    settled = res.settled;
    const sum = weights[0] + weights[1] + weights[2] + weights[3];
    assert.ok(Math.abs(sum - 1) < 1e-5, `mood weights must sum to 1, got ${sum}`);
  }
  assert.equal(settled, false);
  assert.ok(weights[2] > 0.75 && weights[0] < 0.25);

  const instant = stepLightingMoodWeights(weights, 3, 0.016, true);
  assert.equal(instant.settled, true);
  assert.deepEqual(instant.weights, [0, 0, 0, 1]);
});

test('360° continuous loop wraps drag, momentum, rear seam handoff, and dynamic angle labels cleanly', async () => {
  const { FULL_360_LOOP_ANGLES } = await import('./wardrobeLogic');
  const {
    applyPinchGesture,
    shortestYawDelta,
    wrapYaw360,
  } = await import('./mirrorInteraction');

  assert.equal(wrapYaw360(1.05), -0.95);
  assert.equal(wrapYaw360(-1.05), 0.95);
  assert.ok(Math.abs(shortestYawDelta(0.95, -0.95, true) - 0.1) < 1e-5);
  assert.ok(Math.abs(shortestYawDelta(-0.95, 0.95, true) + 0.1) < 1e-5);

  // Dragging past +1 in 360° loop wraps seamlessly to negative rear yaw instead of clamping at 1
  const startRearRight = { ...INITIAL_MIRROR_VIEW, yaw: 0.9 };
  const crossedRear = applyDragGesture(startRearRight, 0.12, 0, 'turn', false, true);
  assert.ok(crossedRear.yaw < -0.7 && crossedRear.yaw > -1.0);

  // Near rear seam (+0.96) while turning rightward -> primary is frame 4 (+135°), adjacent wraps to frame 0 (-135°)
  const rearCrossing = resolveTurntableSample(0.96, 5, 0.9, true);
  assert.equal(rearCrossing.primaryIndex, 4);
  assert.equal(rearCrossing.adjacentIndex, 0);
  assert.ok(rearCrossing.handoffMix > 0.15);

  // Momentum continues seamlessly across ±1 seam when is360Loop = true
  const glide = stepMomentum({ ...INITIAL_MIRROR_VIEW, yaw: 0.96 }, { yaw: 2.0, panX: 0, panY: 0 }, 0.05, true);
  assert.ok(glide.state.yaw < -0.9);
  assert.ok(glide.vel.yaw > 1.0 && glide.active);

  // Dynamic HUD labels match true 360° capture metadata
  const leftRear = computeTurntableWeights(-0.8, true, 5, FULL_360_LOOP_ANGLES, true);
  assert.equal(leftRear.angleDeg, -135);
  assert.match(leftRear.angleLabel, /左后背型 -135°/);

  const leftSide = computeTurntableWeights(-0.4, true, 5, FULL_360_LOOP_ANGLES, true);
  assert.equal(leftSide.angleDeg, -45);
  assert.match(leftSide.angleLabel, /左侧廓形 -45°/);

  const rightRear = computeTurntableWeights(0.8, true, 5, FULL_360_LOOP_ANGLES, true);
  assert.equal(rightRear.angleDeg, 135);
  assert.match(rightRear.angleLabel, /右后背型 \+135°/);

  // Continuous 360° auto-turn wraps around the circle
  const autoWrapped = computeAutoTurnYaw(5.0, true);
  assert.ok(autoWrapped < 0 && autoWrapped > -1);

  // Mobile two-finger pinch-to-zoom + midpoint pan
  const pinched = applyPinchGesture(INITIAL_MIRROR_VIEW, 1.3, 0.12, -0.08);
  assert.equal(pinched.zoom, 1.3);
  assert.ok(pinched.panX > 0.08);
  assert.ok(pinched.panY > 0.05);
});


