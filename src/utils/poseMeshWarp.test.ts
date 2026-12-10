import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTurnStabilization,
  detectPoseKeypointsFromRgba,
  evaluateAdaptiveWarpUv,
  packPoseKeypointsToVec4s,
  smoothPoseKeypoints,
} from './poseMeshWarp';

function buildSyntheticCutout(
  width: number,
  height: number,
  centerXUv: number,
  widthScale: number,
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  const topRow = Math.floor(height * 0.08);
  const bottomRow = Math.floor(height * 0.94);

  for (let y = topRow; y <= bottomRow; y++) {
    const uvY = 1 - y / height; // 0 bottom .. 1 top
    // Realistic human silhouette half-width profile
    let halfW = 0.14;
    if (uvY > 0.81) halfW = 0.065; // head/neck
    else if (uvY > 0.68) halfW = 0.165; // shoulder
    else if (uvY > 0.58) halfW = 0.145; // chest
    else if (uvY > 0.49) halfW = 0.115; // waist
    else if (uvY > 0.38) halfW = 0.155; // hip
    else halfW = 0.17; // skirt/coat hem

    halfW *= widthScale;
    const xStart = Math.max(0, Math.floor((centerXUv - halfW) * width));
    const xEnd = Math.min(width - 1, Math.ceil((centerXUv + halfW) * width));

    for (let x = xStart; x <= xEnd; x++) {
      const idx = (y * width + x) * 4;
      data[idx] = 200;
      data[idx + 1] = 190;
      data[idx + 2] = 180;
      data[idx + 3] = 255;
    }
  }
  return data;
}

test('detectPoseKeypointsFromRgba accurately locates anatomical bands and tracks horizontal/width shifts across angles', () => {
  const frontBuf = buildSyntheticCutout(96, 128, 0.5, 1.0);
  const sideBuf = buildSyntheticCutout(96, 128, 0.545, 0.72);

  const frontKp = detectPoseKeypointsFromRgba(frontBuf, 96, 128);
  const sideKp = detectPoseKeypointsFromRgba(sideBuf, 96, 128);

  assert.ok(frontKp.confidence > 0.8);
  assert.ok(Math.abs(frontKp.shoulder.centerX - 0.5) < 0.02);
  assert.ok(frontKp.shoulder.halfWidth > frontKp.waist.halfWidth);
  assert.ok(frontKp.crownY > frontKp.shoulder.y && frontKp.shoulder.y > frontKp.waist.y && frontKp.waist.y > frontKp.hem.y);
  assert.ok(frontKp.hem.y > frontKp.foot.y && frontKp.foot.y > frontKp.soleY);
  assert.ok(Math.abs(frontKp.foot.centerX - 0.5) < 0.02);

  // Side-angle profile should detect shifted centerX and narrower silhouette width
  assert.ok(sideKp.waist.centerX > frontKp.waist.centerX + 0.03);
  assert.ok(sideKp.foot.centerX > frontKp.foot.centerX + 0.03);
  assert.ok(sideKp.shoulder.halfWidth < frontKp.shoulder.halfWidth * 0.82);

  const packed = packPoseKeypointsToVec4s(frontKp);
  assert.equal(packed.b0.length, 4);
  assert.equal(packed.b4[3], frontKp.confidence);
});

test('evaluateAdaptiveWarpUv aligns shifted wide-angle boundaries monotonically without UV inversion', () => {
  const frontKp = detectPoseKeypointsFromRgba(buildSyntheticCutout(96, 128, 0.5, 1.0), 96, 128);
  const sideKp = detectPoseKeypointsFromRgba(buildSyntheticCutout(96, 128, 0.55, 0.75), 96, 128);

  // Target waist center at sideKp.waist.centerX should map closely back to frontKp.waist.centerX
  const mappedCenter = evaluateAdaptiveWarpUv(
    sideKp.waist.centerX,
    sideKp.waist.y,
    frontKp,
    sideKp,
    1.0,
  );
  assert.ok(Math.abs(mappedCenter.u - frontKp.waist.centerX) < 0.015);

  // Monotonicity check across entire horizontal scanline (no fold-over / Jacobian inversion)
  let prevU = -1;
  for (let i = 0; i <= 40; i++) {
    const x = i / 40;
    const { u } = evaluateAdaptiveWarpUv(x, frontKp.shoulder.y, frontKp, sideKp, 0.85, {
      heightScale: 1.05,
      shoulderScale: 1.12,
      chestScale: 1.08,
      waistScale: 0.94,
      hipScale: 1.06,
      sleeveScale: 1.05,
    });
    assert.ok(u >= prevU - 1e-6, `Expected monotonic u at x=${x}: prev=${prevU}, curr=${u}`);
    prevU = u;
  }
});

test('computeTurnStabilization stays zero at rest and ramps smoothly during wide-angle turns', () => {
  const rest = computeTurnStabilization(0, 0, 0, 1);
  assert.equal(rest.edgeStabilizeStrength, 0);
  assert.equal(rest.warpAlignmentStrength, 0);
  assert.equal(rest.dampedLocalYaw, 0);

  const wideTurn = computeTurnStabilization(0.45, 1.4, 0.5, 1);
  assert.ok(wideTurn.edgeStabilizeStrength > 0.75);
  assert.ok(wideTurn.warpAlignmentStrength > 0.8);
  // Wide local yaw must be softly compressed below 0.24 rad to suppress harsh perspective jitter
  assert.ok(Math.abs(wideTurn.dampedLocalYaw) < 0.24);
  assert.ok(wideTurn.effectiveFocal > rest.effectiveFocal);
});

test('smoothPoseKeypoints converges smoothly without overshoot', () => {
  const a = detectPoseKeypointsFromRgba(buildSyntheticCutout(96, 128, 0.48, 1.0), 96, 128);
  const b = detectPoseKeypointsFromRgba(buildSyntheticCutout(96, 128, 0.56, 0.78), 96, 128);

  const step1 = smoothPoseKeypoints(a, b, 1 / 60);
  assert.ok(step1.waist.centerX > a.waist.centerX && step1.waist.centerX < b.waist.centerX);

  let cur = a;
  for (let i = 0; i < 60; i++) {
    cur = smoothPoseKeypoints(cur, b, 1 / 60);
  }
  assert.ok(Math.abs(cur.waist.centerX - b.waist.centerX) < 0.002);
});
