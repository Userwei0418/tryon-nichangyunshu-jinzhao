import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeOutfitHarmony,
  applyFittingRoomGarmentClick,
  applyGarmentToggle,
  computeBodyRigScales,
  CURATED_LOOK_PRESETS,
  DEFAULT_OUTFIT,
  filterWardrobe,
  INITIAL_WARDROBE,
  isGarmentWorn,
  MIRROR_LOOK_ASSETS,
  resolveMirrorLook,
  resolveWornGarments,
  rgbToHex,
  sanitizeVirtualSelfProfile,
} from './wardrobeLogic';

test('wearing a dress clears conflicting top and bottom while keeping outerwear and shoes', () => {
  const next = applyGarmentToggle(DEFAULT_OUTFIT, {
    id: 'obsidian-column-dress',
    category: 'dress',
  });
  assert.equal(next.dressId, 'obsidian-column-dress');
  assert.equal(next.topId, null);
  assert.equal(next.bottomId, null);
  assert.equal(next.outerwearId, DEFAULT_OUTFIT.outerwearId);
  assert.equal(next.shoesId, DEFAULT_OUTFIT.shoesId);
});

test('wearing a top after a dress clears the dress cleanly', () => {
  const wearingDress = applyGarmentToggle(DEFAULT_OUTFIT, {
    id: 'obsidian-column-dress',
    category: 'dress',
  });
  const backToTop = applyGarmentToggle(wearingDress, {
    id: 'ivory-merino-knit',
    category: 'top',
  });
  assert.equal(backToTop.dressId, null);
  assert.equal(backToTop.topId, 'ivory-merino-knit');
});

test('toggling an already-worn outerwear removes it', () => {
  assert.equal(isGarmentWorn(DEFAULT_OUTFIT, 'camel-wool-coat'), true);
  const removed = applyGarmentToggle(DEFAULT_OUTFIT, {
    id: 'camel-wool-coat',
    category: 'outerwear',
  });
  assert.equal(removed.outerwearId, null);
  assert.equal(isGarmentWorn(removed, 'camel-wool-coat'), false);
});

test('computeBodyRigScales clamps extreme values and preserves realistic leg/torso ratios', () => {
  const base = computeBodyRigScales({
    heightCm: 170,
    shoulderCm: 41,
    waistCm: 66,
    hipCm: 92,
  });
  assert.equal(base.heightScale, 1);
  assert.equal(base.shoulderScale, 1);

  const tall = computeBodyRigScales({
    heightCm: 187,
    shoulderCm: 48,
    waistCm: 74,
    hipCm: 96,
  });
  assert.ok(tall.legHeightScale > tall.torsoHeightScale);
  assert.ok(tall.shoulderScale > 1.1 && tall.shoulderScale <= 1.24);

  const clamped = computeBodyRigScales({
    heightCm: 999,
    shoulderCm: 5,
    waistCm: 999,
    hipCm: 10,
  });
  assert.ok(clamped.heightScale <= 192 / 170 + 0.001);
  assert.ok(clamped.shoulderScale >= 0.84);
});

test('filterWardrobe filters accurately by category and Chinese fabric/name query', () => {
  const outerwear = filterWardrobe(INITIAL_WARDROBE, 'outerwear', '');
  assert.ok(outerwear.length >= 3);
  assert.ok(outerwear.every((g) => g.category === 'outerwear'));

  const silkItems = filterWardrobe(INITIAL_WARDROBE, 'all', '真丝');
  assert.ok(silkItems.length >= 2);
});

test('resolveWornGarments and analyzeOutfitHarmony produce meaningful harmony insight', () => {
  const resolved = resolveWornGarments(DEFAULT_OUTFIT, INITIAL_WARDROBE);
  assert.equal(resolved.list.length, 4);

  const harmony = analyzeOutfitHarmony(resolved.list);
  assert.ok(harmony.palette.length >= 3);
  assert.equal(harmony.label, '明暗建筑对比');
});

test('sanitizeVirtualSelfProfile and rgbToHex enforce valid bounds', () => {
  const profile = sanitizeVirtualSelfProfile({
    heightCm: 240,
    skinToneHex: 'invalid-color',
  });
  assert.equal(profile.heightCm, 192);
  assert.equal(profile.skinToneHex, '#E5C7B2');
  assert.equal(rgbToHex(255, 16, 0), '#FF1000');
});

test('resolveMirrorLook matches exact editorial studio looks and activates tint transfer for user-scanned outerwear', () => {
  const blazerSkirt = resolveMirrorLook(
    {
      outerwearId: 'charcoal-arch-blazer',
      topId: 'ivory-merino-knit',
      bottomId: 'sage-pleated-skirt',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
    INITIAL_WARDROBE,
  );
  assert.equal(blazerSkirt.asset.id, 'blazer-skirt');
  assert.equal(blazerSkirt.tintZone, 'none');

  const coatDress = resolveMirrorLook(
    {
      outerwearId: 'camel-wool-coat',
      topId: null,
      bottomId: null,
      dressId: 'obsidian-column-dress',
      shoesId: 'espresso-ankle-boots',
    },
    INITIAL_WARDROBE,
  );
  assert.equal(coatDress.asset.id, 'camel-dress');

  const customJacket = {
    ...INITIAL_WARDROBE[2],
    id: 'scan-burgundy-1',
    name: '复古酒红灯芯绒夹克',
    silhouette: 'jacket' as const,
    primaryColor: '#5B252C',
    isUserScanned: true,
  };
  const withCustom = resolveMirrorLook(
    {
      outerwearId: customJacket.id,
      topId: 'ivory-merino-knit',
      bottomId: 'indigo-wide-denim',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
    [customJacket, ...INITIAL_WARDROBE],
  );
  assert.equal(withCustom.tintZone, 'outerwear');
  assert.equal(withCustom.tintColor, '#5B252C');

  // Dedicated studio look: leather jacket + oat tailored trousers
  const jacketTrousers = resolveMirrorLook(
    {
      outerwearId: 'slate-cropped-jacket',
      topId: 'ivory-merino-knit',
      bottomId: 'oat-tailored-trousers',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
    INITIAL_WARDROBE,
  );
  assert.equal(jacketTrousers.asset.id, 'jacket-trousers');
  assert.equal(jacketTrousers.tintZone, 'none');

  // Dedicated studio look: smoke-sage storm trench + raw denim
  const trenchLook = resolveMirrorLook(
    {
      outerwearId: 'sage-storm-trench',
      topId: 'ivory-merino-knit',
      bottomId: 'indigo-wide-denim',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
    INITIAL_WARDROBE,
  );
  assert.equal(trenchLook.asset.id, 'sage-trench-denim');
  assert.equal(trenchLook.tintZone, 'none');

  // Dedicated studio look: mist-blue cashmere cardigan + ivory knit + raw denim + ivory sneakers
  const cardiganLook = resolveMirrorLook(
    {
      outerwearId: 'mist-blue-cardigan',
      topId: 'ivory-merino-knit',
      bottomId: 'indigo-wide-denim',
      dressId: null,
      shoesId: 'ivory-minimal-sneakers',
    },
    INITIAL_WARDROBE,
  );
  assert.equal(cardiganLook.asset.id, 'cardigan-denim');
  assert.equal(cardiganLook.tintZone, 'none');

  // Dedicated studio look: Huashang emerald velvet vest + champagne silk blouse + oat trousers
  const velvetVestLook = resolveMirrorLook(
    {
      outerwearId: 'hs-velvet-vest',
      topId: 'champagne-silk-blouse',
      bottomId: 'oat-tailored-trousers',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
    INITIAL_WARDROBE,
  );
  assert.equal(velvetVestLook.asset.id, 'velvet-vest-trousers');
  assert.equal(velvetVestLook.tintZone, 'none');

  // Dedicated studio look: Huashang bamboo jacquard qipao dress
  const qipaoLook = resolveMirrorLook(
    {
      outerwearId: null,
      topId: null,
      bottomId: null,
      dressId: 'hs-qipao-dress',
      shoesId: 'obsidian-penny-loafers',
    },
    INITIAL_WARDROBE,
  );
  assert.equal(qipaoLook.asset.id, 'hs-qipao-column');
  assert.equal(qipaoLook.tintZone, 'none');

  // Simultaneous dual-zone mix-and-match: espresso leather jacket + champagne silk blouse + denim
  const dualMix = resolveMirrorLook(
    {
      outerwearId: 'slate-cropped-jacket',
      topId: 'champagne-silk-blouse',
      bottomId: 'indigo-wide-denim',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
    INITIAL_WARDROBE,
  );
  assert.equal(dualMix.asset.id, 'jacket-trousers');
  assert.equal(dualMix.tintZone, 'bottom');
  assert.equal(dualMix.tintColor, '#212D44');
  assert.equal(dualMix.secondaryTintZone, 'top');
  assert.equal(dualMix.secondaryTintColor, '#EBE2D2');

  // Huashang cross-module MaMian skirt resolves to dedicated 5-angle studio portrait
  const huashangMix = resolveMirrorLook(
    {
      outerwearId: 'charcoal-arch-blazer',
      topId: 'ivory-merino-knit',
      bottomId: 'hs-mamian-skirt',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
    INITIAL_WARDROBE,
  );
  assert.equal(huashangMix.asset.id, 'blazer-mamian');
  assert.equal(huashangMix.tintZone, 'none');
  assert.equal(huashangMix.asset.turntableUrls?.length, 5);
});

test('single-garment clicks in Fitting Room ALWAYS switch to the matching studio look immediately', () => {
  // Bug regression 1: Wearing velvet vest + champagne blouse + oat trousers + loafers,
  // clicking smoke-sage trench MUST switch to sage-trench-denim (NOT stay stuck on velvet-vest!)
  const velvetOutfit = {
    outerwearId: 'hs-velvet-vest',
    topId: 'champagne-silk-blouse',
    bottomId: 'oat-tailored-trousers',
    dressId: null,
    shoesId: 'obsidian-penny-loafers',
  };
  const afterTrenchClick = applyFittingRoomGarmentClick(velvetOutfit, {
    id: 'sage-storm-trench',
    category: 'outerwear',
  });
  const trenchResolved = resolveMirrorLook(afterTrenchClick.outfit, INITIAL_WARDROBE, 'outerwear');
  assert.equal(trenchResolved.asset.id, 'sage-trench-denim');

  // Bug regression 2: Wearing trench, clicking champagne slip dress uncovers trench & shows champagne-dress
  const afterChampagneDress = applyFittingRoomGarmentClick(afterTrenchClick.outfit, {
    id: 'champagne-slip-dress',
    category: 'dress',
  });
  assert.equal(afterChampagneDress.autoUncoveredOuterwear, true);
  assert.equal(afterChampagneDress.outfit.outerwearId, null);
  const dressResolved = resolveMirrorLook(afterChampagneDress.outfit, INITIAL_WARDROBE, 'dress');
  assert.equal(dressResolved.asset.id, 'champagne-dress');
  assert.equal(dressResolved.tintZone, 'none');

  // Bug regression 3: Wearing trench, clicking Huashang pankou top uncovers trench & shows pankou-denim
  const afterPankou = applyFittingRoomGarmentClick(afterTrenchClick.outfit, {
    id: 'hs-pankou-top',
    category: 'top',
  });
  assert.equal(afterPankou.autoUncoveredOuterwear, true);
  const pankouResolved = resolveMirrorLook(afterPankou.outfit, INITIAL_WARDROBE, 'top');
  assert.equal(pankouResolved.asset.id, 'pankou-denim');

  // Bug regression 4: Wearing camel coat + denim, clicking Huashang MaMian skirt switches to blazer-mamian
  const afterMamian = applyFittingRoomGarmentClick(DEFAULT_OUTFIT, {
    id: 'hs-mamian-skirt',
    category: 'bottom',
  });
  const mamianResolved = resolveMirrorLook(afterMamian.outfit, INITIAL_WARDROBE, 'bottom');
  assert.equal(mamianResolved.asset.id, 'blazer-mamian');

  // Dedicated blouse + pleated skirt studio look
  const blouseSkirt = resolveMirrorLook(
    {
      outerwearId: null,
      topId: 'champagne-silk-blouse',
      bottomId: 'sage-pleated-skirt',
      dressId: null,
      shoesId: 'ivory-minimal-sneakers',
    },
    INITIAL_WARDROBE,
  );
  assert.equal(blouseSkirt.asset.id, 'blouse-skirt');
  assert.equal(blouseSkirt.tintZone, 'none');

  // Dedicated camel coat + sage pleated silk skirt look
  const camelSkirt = resolveMirrorLook(
    {
      outerwearId: 'camel-wool-coat',
      topId: 'ivory-merino-knit',
      bottomId: 'sage-pleated-skirt',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
    INITIAL_WARDROBE,
  );
  assert.equal(camelSkirt.asset.id, 'camel-skirt');
  assert.equal(camelSkirt.tintZone, 'none');

  // Dedicated full Huashang ensemble: velvet pankou vest + moon-white pankou top + MaMian skirt
  const huashangFull = resolveMirrorLook(
    {
      outerwearId: 'hs-velvet-vest',
      topId: 'hs-pankou-top',
      bottomId: 'hs-mamian-skirt',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
    INITIAL_WARDROBE,
  );
  assert.equal(huashangFull.asset.id, 'huashang-full');
  assert.equal(huashangFull.tintZone, 'none');

  // Upgraded 5-angle turntables for velvet vest, bamboo qipao, and all multi-angle looks
  const velvetMulti = resolveMirrorLook(
    {
      outerwearId: 'hs-velvet-vest',
      topId: 'champagne-silk-blouse',
      bottomId: 'oat-tailored-trousers',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
    INITIAL_WARDROBE,
  );
  assert.equal(velvetMulti.asset.turntableUrls?.length, 5);

  const qipaoMulti = resolveMirrorLook(
    {
      outerwearId: null,
      topId: null,
      bottomId: null,
      dressId: 'hs-qipao-dress',
      shoesId: 'obsidian-penny-loafers',
    },
    INITIAL_WARDROBE,
  );
  assert.equal(qipaoMulti.asset.turntableUrls?.length, 5);

  const multiAngleAssets = MIRROR_LOOK_ASSETS.filter((a) => (a.turntableUrls?.length ?? 0) > 1);
  assert.equal(multiAngleAssets.length, 10);
  for (const asset of multiAngleAssets) {
    assert.equal(asset.turntableUrls?.length, 5, `${asset.id} should support full 5-angle turnaround`);
  }
  for (const preset of CURATED_LOOK_PRESETS) {
    assert.ok(!preset.subtitle.includes('3 视角'), `${preset.id} should not say 3 视角`);
  }
});

