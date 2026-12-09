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

