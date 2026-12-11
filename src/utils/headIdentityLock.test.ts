import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeHeadLockYawWeight,
  DEFAULT_HEAD_ANCHOR,
  detectHeadAnchorFromRgba,
} from './headIdentityLock';

test('detectHeadAnchorFromRgba produces identical faceCenterY, chinY, and headHeight across bare-neck dress, shirt collar, and high turtleneck', () => {
  const w = 100;
  const h = 160;

  const renderSyntheticPortrait = (collarType: 'bare' | 'shirt' | 'turtleneck') => {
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

    // Crown dark hair y=20..24
    for (let y = 20; y <= 24; y++) fillRow(y, 45, 59, 36, 30, 26);
    // Face oval skin y=25..36 framed by dark hair
    for (let y = 25; y <= 36; y++) {
      fillRow(y, 44, 60, 36, 30, 26);
      const halfFace = y <= 33 ? 5 : 3;
      fillRow(y, 52 - halfFace, 52 + halfFace, 212, 174, 148);
    }
    // Neck y=37..42 varies completely by garment neckline
    for (let y = 37; y <= 42; y++) {
      if (collarType === 'turtleneck') {
        fillRow(y, 48, 56, 236, 232, 224);
      } else if (collarType === 'shirt') {
        fillRow(y, 49, 55, 206, 168, 142);
        if (y >= 40) fillRow(y, 46, 58, 245, 245, 245);
      } else {
        // Bare neck skin down to black dress neckline
        fillRow(y, 49, 55, 206, 168, 142);
      }
    }
    // Shoulders & torso y=43..140
    for (let y = 43; y <= 140; y++) {
      fillRow(y, 30, 74, 30, 32, 36);
    }
    return detectHeadAnchorFromRgba(rgba, w, h);
  };

  const bare = renderSyntheticPortrait('bare');
  const shirt = renderSyntheticPortrait('shirt');
  const turtleneck = renderSyntheticPortrait('turtleneck');

  assert.ok(Math.abs(bare.centerX - 0.52) < 0.02);
  assert.ok(Math.abs(bare.faceCenterY - shirt.faceCenterY) < 0.004);
  assert.ok(Math.abs(bare.faceCenterY - turtleneck.faceCenterY) < 0.004);
  assert.ok(Math.abs(bare.chinY - turtleneck.chinY) < 0.005);
  assert.ok(Math.abs(bare.headHeight - turtleneck.headHeight) < 0.005);
  assert.ok(bare.skinRgb[0] > 0.72 && bare.skinRgb[2] < 0.65);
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
