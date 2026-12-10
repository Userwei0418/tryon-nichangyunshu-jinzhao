import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_WARDROBE, DEFAULT_OUTFIT } from './wardrobeLogic';
import {
  applySeasonalArchiveBatch,
  applySeasonalRestoreBatch,
  buildSeasonalStoragePlan,
  recommendStorageContainer,
} from './seasonalStorage';

test('summer-hot band recommends archiving winter coats/knits into vacuum bags or storage boxes appropriately', () => {
  const plan = buildSeasonalStoragePlan({
    wardrobe: INITIAL_WARDROBE,
    tempBand: 'summer-hot',
    policy: 'offseason-low-freq',
    todayDate: '2026-12-09',
  });

  assert.ok(plan.archiveCandidates.length >= 2);
  const camelCoat = plan.archiveCandidates.find((c) => c.garment.id === 'camel-wool-coat');
  assert.ok(camelCoat, 'Expected camel wool coat to be suggested for summer archiving');
  assert.equal(camelCoat.recommendedContainer, '真空收纳袋');

  const leatherJacket = INITIAL_WARDROBE.find((g) => g.id === 'slate-cropped-jacket');
  assert.ok(leatherJacket);
  assert.equal(recommendStorageContainer(leatherJacket).container, '换季收纳箱');

  const huashangSkirt = INITIAL_WARDROBE.find((g) => g.id === 'hs-mamian-skirt');
  assert.ok(huashangSkirt);
  assert.equal(recommendStorageContainer(huashangSkirt).container, '换季收纳箱');
});

test('winter-cold band recommends archiving summer garments and restoring stored winter items', () => {
  const modifiedWardrobe = INITIAL_WARDROBE.map((g) => {
    if (g.id === 'camel-wool-coat') {
      return { ...g, status: 'stored' as const, storageLocation: '真空收纳袋' as const };
    }
    if (g.id === 'linen-summer-tee') {
      return { ...g, status: 'available' as const, storageLocation: '折叠抽屉' as const };
    }
    return g;
  });

  const plan = buildSeasonalStoragePlan({
    wardrobe: modifiedWardrobe,
    tempBand: 'winter-cold',
    policy: 'offseason-low-freq',
    todayDate: '2026-12-09',
  });

  const summerTee = plan.archiveCandidates.find((c) => c.garment.id === 'linen-summer-tee');
  assert.ok(summerTee, 'Expected summer linen tee to be suggested for winter archiving');
  assert.equal(summerTee.recommendedContainer, '真空收纳袋');

  const restoreCoat = plan.restoreCandidates.find((c) => c.garment.id === 'camel-wool-coat');
  assert.ok(restoreCoat, 'Expected stored camel coat to be suggested for winter restoration');
  assert.equal(restoreCoat.targetZone, '主卧挂衣区');
});

test('applySeasonalArchiveBatch archives selected garments, updates container zones, and clears worn slots', () => {
  const { wardrobe, outfit, archivedCount } = applySeasonalArchiveBatch({
    wardrobe: INITIAL_WARDROBE,
    outfit: DEFAULT_OUTFIT,
    assignments: [
      { garmentId: 'camel-wool-coat', container: '真空收纳袋' },
      { garmentId: 'ivory-merino-knit', container: '换季收纳箱' },
    ],
  });

  assert.equal(archivedCount, 2);
  const coat = wardrobe.find((g) => g.id === 'camel-wool-coat');
  const knit = wardrobe.find((g) => g.id === 'ivory-merino-knit');
  assert.equal(coat?.status, 'stored');
  assert.equal(coat?.storageLocation, '真空收纳袋');
  assert.equal(knit?.status, 'stored');
  assert.equal(knit?.storageLocation, '换季收纳箱');
  assert.equal(outfit.outerwearId, null);
  assert.equal(outfit.topId, null);

  const restored = applySeasonalRestoreBatch({
    wardrobe,
    garmentIds: ['camel-wool-coat'],
  });
  assert.equal(restored.restoredCount, 1);
  const restoredCoat = restored.wardrobe.find((g) => g.id === 'camel-wool-coat');
  assert.equal(restoredCoat?.status, 'available');
  assert.equal(restoredCoat?.storageLocation, '主卧挂衣区');
});
