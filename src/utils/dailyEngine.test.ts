import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_WARDROBE, TRIAL_CAPSULE_WARDROBE } from './wardrobeLogic';
import {
  buildDynamicOutfitTitle,
  buildInitialDemoWearLogs,
  buildMonthCalendarGrid,
  computeCpw,
  computeWardrobeInsights,
  generateDailyRecommendations,
  recordDailyWear,
  resetAllCleaningGarments,
  swapGarmentInOutfit,
  updateGarmentStatus,
} from './dailyEngine';

const TODAY = '2026-12-07';

test('excludes laundry and stored garments from Today recommendations', () => {
  const logs = buildInitialDemoWearLogs(INITIAL_WARDROBE, TODAY);
  const result = generateDailyRecommendations({
    wardrobe: INITIAL_WARDROBE,
    wearLogs: logs,
    weather: 'temp-swing',
    occasion: 'commute',
    includeHuashang: false,
    todayDate: TODAY,
  });

  assert.equal(result.coldStartState, 'ready');
  assert.equal(result.recommendations.length, 3);
  assert.equal(result.excludedCounts.laundry, 1); // crisp-poplin-shirt
  assert.equal(result.excludedCounts.stored, 1); // linen-summer-tee

  for (const rec of result.recommendations) {
    const ids = rec.garments.map((g) => g.id);
    assert.ok(!ids.includes('crisp-poplin-shirt'), 'laundry item must never be recommended');
    assert.ok(!ids.includes('linen-summer-tee'), 'stored item must never be recommended');
    assert.ok(
      !rec.garments.some((g) => g.sourceModule === 'huashang'),
      'huashang should be excluded when toggle is off and occasion is commute',
    );
  }
});

test('weather change adapts outerwear layering (chilly adds outerwear, warm drops heavy coat)', () => {
  const logs = buildInitialDemoWearLogs(INITIAL_WARDROBE, TODAY);
  const chilly = generateDailyRecommendations({
    wardrobe: INITIAL_WARDROBE,
    wearLogs: logs,
    weather: 'chilly',
    occasion: 'commute',
    includeHuashang: false,
    todayDate: TODAY,
  });
  const warm = generateDailyRecommendations({
    wardrobe: INITIAL_WARDROBE,
    wearLogs: logs,
    weather: 'warm',
    occasion: 'casual',
    includeHuashang: false,
    todayDate: TODAY,
  });

  assert.ok(chilly.recommendations[0].outfit.outerwearId !== null);
  assert.equal(warm.recommendations[0].outfit.outerwearId, null);
});

test('Huashang toggle or neo-chinese occasion unlocks cross-module mix-and-match', () => {
  const logs = buildInitialDemoWearLogs(INITIAL_WARDROBE, TODAY);
  const result = generateDailyRecommendations({
    wardrobe: INITIAL_WARDROBE,
    wearLogs: logs,
    weather: 'mild',
    occasion: 'neo-chinese',
    includeHuashang: true,
    todayDate: TODAY,
  });

  assert.ok(
    result.recommendations.some((r) => r.explanation.includesHuashang),
    'expected at least one recommendation with a Huashang garment',
  );
});

test('lockedGarmentId forces sleeper garment into Today recommendation', () => {
  const logs = buildInitialDemoWearLogs(INITIAL_WARDROBE, TODAY);
  const result = generateDailyRecommendations({
    wardrobe: INITIAL_WARDROBE,
    wearLogs: logs,
    weather: 'temp-swing',
    occasion: 'casual',
    includeHuashang: false,
    lockedGarmentId: 'slate-cropped-jacket',
    todayDate: TODAY,
  });

  assert.ok(result.recommendations.length >= 1);
  assert.equal(result.recommendations[0].outfit.outerwearId, 'slate-cropped-jacket');
});

test('cold-start handles 0-item empty closet and 2-item partial closet gracefully', () => {
  const empty = generateDailyRecommendations({
    wardrobe: [],
    wearLogs: [],
    weather: 'mild',
    occasion: 'commute',
    includeHuashang: false,
    todayDate: TODAY,
  });
  assert.equal(empty.coldStartState, 'empty');
  assert.equal(empty.recommendations.length, 0);

  const partial = generateDailyRecommendations({
    wardrobe: TRIAL_CAPSULE_WARDROBE.slice(0, 2), // coat + blazer only
    wearLogs: [],
    weather: 'chilly',
    occasion: 'commute',
    includeHuashang: false,
    todayDate: TODAY,
  });
  assert.equal(partial.coldStartState, 'partial');
  assert.equal(partial.recommendations.length, 1);
  assert.equal(partial.recommendations[0].isPartial, true);
  assert.ok(partial.recommendations[0].missingSlotHint);
});

test('recordDailyWear increments wear counts once per day and updates cleanly on same-day edit', () => {
  const initialLogs = buildInitialDemoWearLogs(INITIAL_WARDROBE, TODAY);
  const coatBefore = INITIAL_WARDROBE.find((g) => g.id === 'camel-wool-coat')!.wearCount!;

  const firstSave = recordDailyWear({
    wardrobe: INITIAL_WARDROBE,
    wearLogs: initialLogs,
    date: TODAY,
    outfit: {
      outerwearId: 'camel-wool-coat',
      topId: 'ivory-merino-knit',
      bottomId: 'indigo-wide-denim',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
    weather: 'chilly',
    occasion: 'commute',
    source: 'today-pick',
  });

  const coatAfterFirst = firstSave.wardrobe.find((g) => g.id === 'camel-wool-coat')!;
  assert.equal(coatAfterFirst.wearCount, coatBefore + 1);
  assert.equal(coatAfterFirst.lastWornDate, TODAY);

  // Modify today's outfit: swap camel coat -> charcoal blazer (camel coat count reverts)
  const secondSave = recordDailyWear({
    wardrobe: firstSave.wardrobe,
    wearLogs: firstSave.wearLogs,
    date: TODAY,
    outfit: swapGarmentInOutfit(firstSave.log.outfit, {
      id: 'charcoal-arch-blazer',
      category: 'outerwear',
    }),
    weather: 'chilly',
    occasion: 'commute',
    source: 'today-pick',
  });

  const coatAfterEdit = secondSave.wardrobe.find((g) => g.id === 'camel-wool-coat')!;
  assert.equal(coatAfterEdit.wearCount, coatBefore);
});

test('marking a laundry garment clean resets wearsSinceWash to 0 and computes insights/CPW accurately', () => {
  const cleaned = updateGarmentStatus(INITIAL_WARDROBE, 'crisp-poplin-shirt', 'available');
  const shirt = cleaned.find((g) => g.id === 'crisp-poplin-shirt')!;
  assert.equal(shirt.status, 'available');
  assert.equal(shirt.wearsSinceWash, 0);

  assert.equal(computeCpw({ price: 1000, wearCount: 4 }), 250);
  assert.equal(computeCpw({ price: undefined, wearCount: 4 }), null);

  const logs = buildInitialDemoWearLogs(INITIAL_WARDROBE, TODAY);
  const insights = computeWardrobeInsights(INITIAL_WARDROBE, logs, TODAY);
  assert.equal(insights.topWorn.length, 3);
  assert.ok(insights.sleepers.length >= 2);
  assert.ok(insights.needsWash.some((g) => g.id === 'ivory-merino-knit'));

  const grid = buildMonthCalendarGrid(2026, 11, logs, TODAY); // Dec 2026
  const todayCell = grid.find((c) => c.date === TODAY);
  assert.ok(todayCell?.isToday);
});

test('resetAllCleaningGarments resets laundry and dry-clean items without touching stored items', () => {
  const mixed = updateGarmentStatus(INITIAL_WARDROBE, 'camel-wool-coat', 'dry-clean');
  const reset = resetAllCleaningGarments(mixed);

  const shirt = reset.find((g) => g.id === 'crisp-poplin-shirt')!;
  const coat = reset.find((g) => g.id === 'camel-wool-coat')!;
  const linen = reset.find((g) => g.id === 'linen-summer-tee')!;

  assert.equal(shirt.status, 'available');
  assert.equal(shirt.wearsSinceWash, 0);
  assert.equal(coat.status, 'available');
  assert.equal(coat.wearsSinceWash, 0);
  assert.equal(linen.status, 'stored');
});

test('buildDynamicOutfitTitle produces concise editorial titles from swapped garments', () => {
  const blazer = INITIAL_WARDROBE.find((g) => g.id === 'charcoal-arch-blazer')!;
  const mamian = INITIAL_WARDROBE.find((g) => g.id === 'hs-mamian-skirt')!;
  const loafers = INITIAL_WARDROBE.find((g) => g.id === 'obsidian-penny-loafers')!;

  assert.equal(
    buildDynamicOutfitTitle([blazer, mamian, loafers]),
    `${blazer.name} × ${mamian.name}`,
  );
  assert.equal(buildDynamicOutfitTitle([blazer]), blazer.name);
  assert.equal(buildDynamicOutfitTitle([]), '自选微调方案');
});

