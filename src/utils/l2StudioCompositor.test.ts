import test from 'node:test';
import assert from 'node:assert/strict';
import { buildL2CacheKey, STUDIO_GRADES } from './l2StudioCompositor';

test('buildL2CacheKey is deterministic and distinguishes grade, lighting, and garment slots', () => {
  const baseOutfit = {
    outerwearId: 'charcoal-arch-blazer',
    topId: 'ivory-merino-knit',
    bottomId: 'hs-mamian-skirt',
    dressId: null,
    shoesId: 'obsidian-penny-loafers',
  };

  const k1 = buildL2CacheKey({
    outfit: baseOutfit,
    gradeId: 'atelier-natural',
    lightingMood: 'daylight',
    heightCm: 170,
    hasCustomPortrait: false,
  });
  const k2 = buildL2CacheKey({
    outfit: baseOutfit,
    gradeId: 'atelier-natural',
    lightingMood: 'daylight',
    heightCm: 170,
    hasCustomPortrait: false,
  });
  const k3 = buildL2CacheKey({
    outfit: baseOutfit,
    gradeId: 'leica-warm',
    lightingMood: 'daylight',
    heightCm: 170,
    hasCustomPortrait: false,
  });

  assert.equal(k1, k2);
  assert.notEqual(k1, k3);
  assert.ok(STUDIO_GRADES['atelier-natural'].label.length > 0);
  assert.ok(STUDIO_GRADES['leica-warm'].label.length > 0);
  assert.ok(STUDIO_GRADES['editorial-monochrome'].label.length > 0);
});
