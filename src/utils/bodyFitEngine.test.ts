import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyBodyShape,
  deduceGarmentFit,
  deduceOutfitFitSummary,
  matchBaseBodySize,
  STANDARD_SIZE_CHART,
} from './bodyFitEngine';
import { DEFAULT_VIRTUAL_SELF, INITIAL_WARDROBE, sanitizeVirtualSelfProfile } from './wardrobeLogic';

test('STANDARD_SIZE_CHART provides complete monotonic XS-XXL anthropometric ranges', () => {
  assert.equal(STANDARD_SIZE_CHART.length, 6);
  for (let i = 1; i < STANDARD_SIZE_CHART.length; i++) {
    const prev = STANDARD_SIZE_CHART[i - 1];
    const curr = STANDARD_SIZE_CHART[i];
    assert.ok(curr.chest.max > prev.chest.max);
    assert.ok(curr.shoulder.max > prev.shoulder.max);
    assert.ok(curr.waist.max > prev.waist.max);
    assert.ok(curr.sleeve.max > prev.sleeve.max);
  }
});

test('classifyBodyShape and matchBaseBodySize respond accurately to distinct body archetypes', () => {
  const balanced = sanitizeVirtualSelfProfile(DEFAULT_VIRTUAL_SELF);
  const balancedMatch = matchBaseBodySize(balanced);
  assert.equal(balancedMatch.primarySize, 'M');
  assert.equal(balancedMatch.cnSpec, '165/88A');
  assert.equal(classifyBodyShape(balanced).shapeCode, 'H');

  const pear = sanitizeVirtualSelfProfile({
    heightCm: 164,
    shoulderCm: 38,
    chestCm: 83,
    waistCm: 64,
    hipCm: 100,
    sleeveCm: 56,
  });
  assert.equal(classifyBodyShape(pear).shapeCode, 'A');

  const athletic = sanitizeVirtualSelfProfile({
    heightCm: 182,
    shoulderCm: 47,
    chestCm: 97,
    waistCm: 77,
    hipCm: 96,
    sleeveCm: 63,
  });
  const athleticMatch = matchBaseBodySize(athletic);
  assert.equal(classifyBodyShape(athletic).shapeCode, 'V');
  assert.ok(athleticMatch.primarySize === 'XL' || athleticMatch.primarySize === 'L');
});

test('deduceGarmentFit computes per-zone ease, respects fabric stretch, and responds to manual size trial', () => {
  const profile = sanitizeVirtualSelfProfile({
    heightCm: 170,
    shoulderCm: 41,
    chestCm: 86,
    waistCm: 67,
    hipCm: 93,
    sleeveCm: 58,
  });

  const coat = INITIAL_WARDROBE.find((g) => g.id === 'camel-wool-coat')!;
  const coatFit = deduceGarmentFit(coat, profile);
  assert.equal(coatFit.isFootwear, false);
  assert.equal(coatFit.zones.length, 4);
  assert.ok(coatFit.fitScore >= 85);
  assert.equal(coatFit.recommendedSize, 'M');

  // Trying XS on an M-sized profile should detect tight shoulder/chest/sleeve zones
  const coatXs = deduceGarmentFit(coat, profile, 'XS');
  assert.equal(coatXs.selectedSize, 'XS');
  assert.ok(coatXs.fitScore < coatFit.fitScore);
  assert.ok(coatXs.zones.some((z) => z.status === 'tight' || z.status === 'fitted'));

  // Trying XXL should show looser/relaxed ease margins
  const coatXxl = deduceGarmentFit(coat, profile, 'XXL');
  const mChestEase = coatFit.zones.find((z) => z.key === 'chest')!.easeCm;
  const xxlChestEase = coatXxl.zones.find((z) => z.key === 'chest')!.easeCm;
  assert.ok(xxlChestEase > mChestEase + 8);

  // Sleeveless velvet vest omits sleeve zone
  const vest = INITIAL_WARDROBE.find((g) => g.id === 'hs-velvet-vest')!;
  const vestFit = deduceGarmentFit(vest, profile);
  assert.equal(vestFit.zones.some((z) => z.key === 'sleeve'), false);
  assert.equal(vestFit.zones.length, 3);

  // Footwear deduces EU shoe size cleanly
  const boots = INITIAL_WARDROBE.find((g) => g.id === 'espresso-ankle-boots')!;
  const bootsFit = deduceGarmentFit(boots, profile);
  assert.equal(bootsFit.isFootwear, true);
  assert.ok((bootsFit.euShoeSize ?? 0) >= 38 && (bootsFit.euShoeSize ?? 0) <= 40);
});

test('fitPreference shifts target ease and deduceOutfitFitSummary summarizes full look accurately', () => {
  const borderProfile = sanitizeVirtualSelfProfile({
    heightCm: 169,
    shoulderCm: 42,
    chestCm: 88,
    waistCm: 70,
    hipCm: 95,
    sleeveCm: 59,
  });

  const blazer = INITIAL_WARDROBE.find((g) => g.id === 'mocha-relaxed-blazer')!;
  const fittedRec = deduceGarmentFit(blazer, borderProfile, undefined, 'fitted');
  const relaxedRec = deduceGarmentFit(blazer, borderProfile, undefined, 'relaxed');
  const sizeOrder = STANDARD_SIZE_CHART.map((r) => r.size);
  assert.ok(
    sizeOrder.indexOf(relaxedRec.recommendedSize) >= sizeOrder.indexOf(fittedRec.recommendedSize),
    'Relaxed preference should recommend equal or larger size than fitted preference',
  );

  const outfitItems = [
    INITIAL_WARDROBE.find((g) => g.id === 'navy-double-trench')!,
    INITIAL_WARDROBE.find((g) => g.id === 'crisp-poplin-shirt')!,
    INITIAL_WARDROBE.find((g) => g.id === 'oat-tailored-trousers')!,
    INITIAL_WARDROBE.find((g) => g.id === 'obsidian-penny-loafers')!,
  ];
  const summary = deduceOutfitFitSummary(outfitItems, borderProfile, 'standard');
  assert.equal(summary.items.length, 4);
  assert.ok(summary.averageScore >= 80 && summary.averageScore <= 100);
  assert.ok(summary.headline.length > 0);
});
