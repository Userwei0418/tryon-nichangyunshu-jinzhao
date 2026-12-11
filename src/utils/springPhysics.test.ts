import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ATELIER_SPRINGS,
  createSpringState,
  resolveDressingSpringConfig,
  stepSpringInPlace,
  toMotionSpring,
} from './springPhysics';

test('stepSpringInPlace converges cleanly to target with refined organic settle', () => {
  const spring = createSpringState(0, 0);
  let maxVal = 0;
  let settledAtStep = -1;

  for (let i = 0; i < 120; i++) {
    const settled = stepSpringInPlace(spring, 1, ATELIER_SPRINGS.garmentWear, 1 / 60);
    if (spring.value > maxVal) maxVal = spring.value;
    if (settled && settledAtStep === -1) {
      settledAtStep = i;
      break;
    }
  }

  assert.ok(settledAtStep > 10 && settledAtStep < 95, `Expected natural settle within ~0.2-1.5s, got step ${settledAtStep}`);
  assert.equal(spring.value, 1);
  assert.equal(spring.velocity, 0);
  // Subtle luxury overshoot (1% - 6%), never cartoonish (>12%)
  assert.ok(maxVal >= 1.005 && maxVal <= 1.08, `Expected refined subtle overshoot, got ${maxVal}`);
});

test('stepSpringInPlace is frame-rate independent between 60Hz and 120Hz', () => {
  const s60 = createSpringState(0, 0);
  const s120 = createSpringState(0, 0);

  // Advance both for exactly 0.25 seconds
  for (let i = 0; i < 15; i++) {
    stepSpringInPlace(s60, 1, ATELIER_SPRINGS.stageSwitch, 1 / 60);
  }
  for (let i = 0; i < 30; i++) {
    stepSpringInPlace(s120, 1, ATELIER_SPRINGS.stageSwitch, 1 / 120);
  }

  assert.ok(
    Math.abs(s60.value - s120.value) < 0.01,
    `Expected 60Hz (${s60.value}) and 120Hz (${s120.value}) to agree closely`,
  );
});

test('resolveDressingSpringConfig returns distinct physical curves for shoes, remove, swap, and preset', () => {
  assert.equal(resolveDressingSpringConfig('wear', 'shoes'), ATELIER_SPRINGS.shoesDrape);
  assert.equal(resolveDressingSpringConfig('remove', 'outerwear'), ATELIER_SPRINGS.garmentRemove);
  assert.equal(resolveDressingSpringConfig('swap', 'bottom'), ATELIER_SPRINGS.garmentSwap);
  assert.equal(resolveDressingSpringConfig('preset', null), ATELIER_SPRINGS.presetSweep);
  assert.equal(resolveDressingSpringConfig('wear', 'top'), ATELIER_SPRINGS.garmentWear);
});

test('toMotionSpring honors reduced motion cleanly', () => {
  const normal = toMotionSpring(ATELIER_SPRINGS.stageSwitch, false);
  assert.equal((normal as { type?: string }).type, 'spring');
  const reduced = toMotionSpring(ATELIER_SPRINGS.stageSwitch, true);
  assert.equal((reduced as { duration?: number }).duration, 0.01);
});
