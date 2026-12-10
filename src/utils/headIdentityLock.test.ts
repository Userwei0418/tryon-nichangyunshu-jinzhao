import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeHeadLockYawWeight,
  DEFAULT_HEAD_ANCHOR,
  detectHeadAnchorFromRgba,
} from './headIdentityLock';

test('detectHeadAnchorFromRgba accurately locates crown, neck constriction, centerX, and skin color', () => {
  const w = 100;
  const h = 160;
  const rgba = new Uint8ClampedArray(w * h * 4);

  const fillRow = (y: number, x0: number, x1: number, r: number, g: number, b: number) => {
    for (let x = x0; x <= x1; x++) {
      const idx = (y * w + x) * 4;
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = 255;
    }
  };

  // Crown at y=20 (UV 0.875), oval head down to y=38, narrow neck at y=39..41 (UV ~0.75), wide shoulders y=42..140
  for (let y = 20; y <= 38; y++) {
    // Hair & face around x=52 (slightly off-center to verify centroid detection)
    fillRow(y, 44, 60, 210, 172, 146);
  }
  for (let y = 39; y <= 41; y++) {
    // Narrow neck
    fillRow(y, 49, 55, 206, 168, 142);
  }
  for (let y = 42; y <= 140; y++) {
    // Wide coat shoulders & torso
    fillRow(y, 30, 74, 62, 64, 68);
  }

  const anchor = detectHeadAnchorFromRgba(rgba, w, h);

  assert.ok(Math.abs(anchor.centerX - 0.52) < 0.02, `Expected centerX ~0.52, got ${anchor.centerX}`);
  assert.ok(Math.abs(anchor.crownY - 0.875) < 0.015, `Expected crownY ~0.875, got ${anchor.crownY}`);
  assert.ok(
    anchor.neckY >= 0.72 && anchor.neckY <= 0.77,
    `Expected neckY near 0.745..0.756, got ${anchor.neckY}`,
  );
  assert.ok(anchor.skinRgb[0] > 0.72 && anchor.skinRgb[2] < 0.65);
});

test('detectHeadAnchorFromRgba falls back safely on empty transparent buffers', () => {
  const empty = new Uint8ClampedArray(64 * 64 * 4);
  const anchor = detectHeadAnchorFromRgba(empty, 64, 64);
  assert.deepEqual(anchor, DEFAULT_HEAD_ANCHOR);
});

test('computeHeadLockYawWeight stays 1.0 near front view and smoothly fades to 0 on side/rear turns', () => {
  assert.equal(computeHeadLockYawWeight(0, 0), 1);
  assert.equal(computeHeadLockYawWeight(0.05, 0), 1);
  const mid = computeHeadLockYawWeight(0.17, 0);
  assert.ok(mid > 0.2 && mid < 0.85, `Expected smooth mid transition, got ${mid}`);
  assert.equal(computeHeadLockYawWeight(0.35, 0), 0);
  assert.equal(computeHeadLockYawWeight(-0.8, 0), 0);
});
