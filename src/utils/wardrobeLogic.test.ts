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

  // Dual mix-and-match: espresso leather jacket + champagne silk blouse + denim
  // Resolves to jacket-trousers (exact jacket) + blouse-skirt (exact champagne silk bow blouse!) +
  // ivory-denim (exact raw indigo denim lower layer!), all 3 layers real studio photography.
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
  assert.equal(dualMix.topAsset?.id, 'blouse-skirt');
  assert.equal(dualMix.lowerAsset?.id, 'ivory-denim');
  assert.equal(dualMix.tintZone, 'none');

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
  assert.equal(huashangMix.lowerAsset, null);
  assert.equal(huashangMix.tintZone, 'none');
  assert.equal(huashangMix.asset.turntableUrls?.length, 5);

  // Regression: "雾霾蓝开衫 × 鼠尾草百褶" keeps exact mist-blue cardigan on top + exact sage pleated skirt on bottom
  // and NEVER resolves to a Chinese frog-clasp Huashang photo
  const modernCardiganSkirt = resolveMirrorLook(
    {
      outerwearId: 'mist-blue-cardigan',
      topId: 'champagne-silk-blouse',
      bottomId: 'sage-pleated-skirt',
      dressId: null,
      shoesId: 'ivory-minimal-sneakers',
    },
    INITIAL_WARDROBE,
  );
  assert.equal(modernCardiganSkirt.asset.id, 'cardigan-denim');
  assert.equal(modernCardiganSkirt.lowerAsset?.id, 'blouse-skirt');
  assert.ok(!modernCardiganSkirt.asset.outerwearId?.startsWith('hs-'));
  assert.ok(!modernCardiganSkirt.lowerAsset?.bottomId?.startsWith('hs-'));

  // Regression: NO purely modern (non-Huashang) curated preset may resolve to a Huashang base photo
  for (const preset of CURATED_LOOK_PRESETS) {
    const presetWorn = resolveWornGarments(preset.outfit, INITIAL_WARDROBE);
    if (presetWorn.list.some((g) => g.sourceModule === 'huashang')) continue;
    const res = resolveMirrorLook(preset.outfit, INITIAL_WARDROBE);
    assert.ok(
      !res.asset.outerwearId?.startsWith('hs-') &&
        !res.asset.dressId?.startsWith('hs-') &&
        !res.lowerAsset?.bottomId?.startsWith('hs-'),
      `Modern preset "${preset.title}" should not resolve to Huashang asset "${res.asset.id}"`,
    );
  }
});

test('single-garment clicks in Fitting Room ALWAYS preserve untouched garments while updating the clicked slot', () => {
  // Bug regression 1: Wearing velvet vest + champagne blouse + oat trousers + loafers,
  // clicking smoke-sage trench switches upper to sage-trench-denim AND keeps oat trousers via lowerAsset!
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
  assert.equal(trenchResolved.lowerAsset?.bottomId, 'oat-tailored-trousers');

  // Bug regression 2: Wearing trench, clicking champagne slip dress uncovers trench & shows champagne-dress
  const afterChampagneDress = applyFittingRoomGarmentClick(afterTrenchClick.outfit, {
    id: 'champagne-slip-dress',
    category: 'dress',
  });
  assert.equal(afterChampagneDress.autoUncoveredOuterwear, true);
  assert.equal(afterChampagneDress.outfit.outerwearId, null);
  const dressResolved = resolveMirrorLook(afterChampagneDress.outfit, INITIAL_WARDROBE, 'dress');
  assert.equal(dressResolved.asset.id, 'champagne-dress');
  assert.equal(dressResolved.lowerAsset, null);
  assert.equal(dressResolved.tintZone, 'none');

  // Bug regression 3: Wearing trench, clicking Huashang pankou top uncovers trench & shows pankou-denim
  // while STILL keeping the user's worn oat trousers via lowerAsset!
  const afterPankou = applyFittingRoomGarmentClick(afterTrenchClick.outfit, {
    id: 'hs-pankou-top',
    category: 'top',
  });
  assert.equal(afterPankou.autoUncoveredOuterwear, true);
  const pankouResolved = resolveMirrorLook(afterPankou.outfit, INITIAL_WARDROBE, 'top');
  assert.equal(pankouResolved.asset.id, 'pankou-denim');
  assert.equal(pankouResolved.lowerAsset?.bottomId, 'oat-tailored-trousers');

  // Bug regression 4 (Independent upper/lower guarantee):
  // Wearing camel coat + indigo denim, clicking Huashang MaMian skirt MUST keep the camel coat
  // on top and independently composite the real Qingdai MaMian skirt below (never turning coat into blazer!).
  const afterMamian = applyFittingRoomGarmentClick(DEFAULT_OUTFIT, {
    id: 'hs-mamian-skirt',
    category: 'bottom',
  });
  const mamianResolved = resolveMirrorLook(afterMamian.outfit, INITIAL_WARDROBE, 'bottom');
  assert.equal(mamianResolved.asset.outerwearId, 'camel-wool-coat');
  assert.equal(mamianResolved.lowerAsset?.bottomId, 'hs-mamian-skirt');

  // Bug regression 5: Switching ONLY the top on top-only separates keeps the worn bottom unchanged
  const topSwap = resolveMirrorLook(
    {
      outerwearId: null,
      topId: 'cocoa-merino-polo',
      bottomId: 'sage-pleated-skirt',
      dressId: null,
      shoesId: 'ivory-minimal-sneakers',
    },
    INITIAL_WARDROBE,
    'top',
  );
  assert.equal(topSwap.asset.topId, 'cocoa-merino-polo');
  assert.equal(topSwap.lowerAsset?.bottomId, 'sage-pleated-skirt');

  // Bug regression 6: Clicking a regular inner blouse under camel coat keeps the camel coat ON
  const blouseUnderCoat = applyFittingRoomGarmentClick(DEFAULT_OUTFIT, {
    id: 'champagne-silk-blouse',
    category: 'top',
  });
  assert.equal(blouseUnderCoat.autoUncoveredOuterwear, false);
  assert.equal(blouseUnderCoat.outfit.outerwearId, 'camel-wool-coat');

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
    assert.equal(asset.turntableAngles?.length, 5, `${asset.id} must declare 5 true turntableAngles`);
  }
  const loopingAssets = multiAngleAssets.filter((a) => a.is360Loop);
  const legacyArcAssets = multiAngleAssets.filter((a) => !a.is360Loop);
  assert.equal(loopingAssets.length, 6);
  assert.equal(legacyArcAssets.length, 4);
  for (const asset of loopingAssets) {
    assert.deepEqual(
      asset.turntableAngles?.map((a) => a.deg),
      [-135, -45, 0, 45, 135],
    );
  }
  for (const asset of legacyArcAssets) {
    assert.deepEqual(
      asset.turntableAngles?.map((a) => a.deg),
      [-45, -22, 0, 32, 60],
    );
  }
  for (const preset of CURATED_LOOK_PRESETS) {
    assert.ok(!preset.subtitle.includes('3 视角'), `${preset.id} should not say 3 视角`);
  }

  // Newly expanded editorial studio looks resolve accurately with zero unintended tint fallback
  const burgundyLook = resolveMirrorLook(
    {
      outerwearId: 'burgundy-belted-coat',
      topId: 'ivory-merino-knit',
      bottomId: 'oat-tailored-trousers',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
    INITIAL_WARDROBE,
    'outerwear',
  );
  assert.equal(burgundyLook.asset.id, 'burgundy-trousers');
  assert.equal(burgundyLook.tintZone, 'none');

  const tweedLook = resolveMirrorLook(
    {
      outerwearId: 'ivory-tweed-jacket',
      topId: 'ivory-merino-knit',
      bottomId: 'indigo-wide-denim',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
    INITIAL_WARDROBE,
    'outerwear',
  );
  assert.equal(tweedLook.asset.id, 'tweed-denim');
  assert.equal(tweedLook.tintZone, 'none');

  const songBrocadeLook = resolveMirrorLook(
    {
      outerwearId: 'hs-songbrocade-coat',
      topId: 'hs-pankou-top',
      bottomId: 'hs-mamian-skirt',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
    INITIAL_WARDROBE,
    'outerwear',
  );
  assert.equal(songBrocadeLook.asset.id, 'hs-songbrocade-mamian');
  assert.equal(songBrocadeLook.tintZone, 'none');
  assert.equal(INITIAL_WARDROBE.length, 50);
  assert.equal(MIRROR_LOOK_ASSETS.length, 38);
});

test('50 digital garment assets and 72 curated look presets are complete, unique, and all Oriental + couture studio looks resolve directly', () => {
  assert.equal(INITIAL_WARDROBE.length, 50);
  const garmentIdSet = new Set(INITIAL_WARDROBE.map((g) => g.id));
  assert.equal(garmentIdSet.size, 50, 'All 50 initial garments must have unique IDs');
  const huashangCount = INITIAL_WARDROBE.filter((g) => g.sourceModule === 'huashang').length;
  assert.ok(huashangCount >= 13, `Expected >= 13 Oriental heritage garments, got ${huashangCount}`);

  assert.equal(CURATED_LOOK_PRESETS.length, 72);

  const wardrobeIds = new Set(INITIAL_WARDROBE.map((g) => g.id));
  const presetIds = new Set<string>();
  const outfitTuples = new Set<string>();

  for (const preset of CURATED_LOOK_PRESETS) {
    assert.ok(!presetIds.has(preset.id), `Duplicate preset id: ${preset.id}`);
    presetIds.add(preset.id);

    const { outerwearId, topId, bottomId, dressId, shoesId } = preset.outfit;
    for (const id of [outerwearId, topId, bottomId, dressId, shoesId]) {
      if (id) {
        assert.ok(wardrobeIds.has(id), `Preset ${preset.id} references unknown garment ${id}`);
      }
    }

    const tupleKey = `${outerwearId ?? '-'}|${topId ?? '-'}|${bottomId ?? '-'}|${dressId ?? '-'}|${shoesId ?? '-'}`;
    assert.ok(!outfitTuples.has(tupleKey), `Duplicate outfit combination in preset ${preset.id}: ${tupleKey}`);
    outfitTuples.add(tupleKey);
  }

  const newStudioCases: Array<{ expectedAssetId: string; outfit: Parameters<typeof resolveMirrorLook>[0] }> = [
    {
      expectedAssetId: 'navy-trench-trousers',
      outfit: {
        outerwearId: 'navy-double-trench',
        topId: 'crisp-poplin-shirt',
        bottomId: 'oat-tailored-trousers',
        dressId: null,
        shoesId: 'obsidian-penny-loafers',
      },
    },
    {
      expectedAssetId: 'mocha-suit-set',
      outfit: {
        outerwearId: 'mocha-relaxed-blazer',
        topId: 'champagne-silk-blouse',
        bottomId: 'mocha-wide-trousers',
        dressId: null,
        shoesId: 'espresso-ankle-boots',
      },
    },
    {
      expectedAssetId: 'emerald-silk-look',
      outfit: {
        outerwearId: null,
        topId: null,
        bottomId: null,
        dressId: 'emerald-silk-gown',
        shoesId: 'obsidian-penny-loafers',
      },
    },
    {
      expectedAssetId: 'oat-cable-skirt',
      outfit: {
        outerwearId: null,
        topId: 'oat-cable-sweater',
        bottomId: 'sage-pleated-skirt',
        dressId: null,
        shoesId: 'espresso-ankle-boots',
      },
    },
    {
      expectedAssetId: 'hs-ink-cape-dress',
      outfit: {
        outerwearId: 'hs-ink-cape',
        topId: null,
        bottomId: null,
        dressId: 'obsidian-column-dress',
        shoesId: 'obsidian-penny-loafers',
      },
    },
    {
      expectedAssetId: 'hs-gold-aoqun-look',
      outfit: {
        outerwearId: 'hs-gold-ao',
        topId: 'hs-pankou-top',
        bottomId: 'hs-mamian-skirt',
        dressId: null,
        shoesId: 'obsidian-penny-loafers',
      },
    },
    {
      expectedAssetId: 'cream-shearling-denim',
      outfit: {
        outerwearId: 'cream-shearling-jacket',
        topId: 'ivory-merino-knit',
        bottomId: 'indigo-wide-denim',
        dressId: null,
        shoesId: 'caramel-suede-loafers',
      },
    },
    {
      expectedAssetId: 'olive-safari-trousers',
      outfit: {
        outerwearId: 'olive-belted-safari',
        topId: 'ivory-merino-knit',
        bottomId: 'oat-tailored-trousers',
        dressId: null,
        shoesId: 'caramel-suede-loafers',
      },
    },
    {
      expectedAssetId: 'cocoa-caramel-skirt',
      outfit: {
        outerwearId: null,
        topId: 'cocoa-merino-polo',
        bottomId: 'caramel-satin-midi',
        dressId: null,
        shoesId: 'espresso-ankle-boots',
      },
    },
    {
      expectedAssetId: 'ivory-linen-suit',
      outfit: {
        outerwearId: 'ivory-linen-blazer',
        topId: 'crisp-poplin-shirt',
        bottomId: 'linen-wide-trousers',
        dressId: null,
        shoesId: 'ivory-minimal-sneakers',
      },
    },
    {
      expectedAssetId: 'crimson-knit-dress',
      outfit: {
        outerwearId: null,
        topId: null,
        bottomId: null,
        dressId: 'crimson-rib-dress',
        shoesId: 'espresso-ankle-boots',
      },
    },
    {
      expectedAssetId: 'hs-celadon-skirt',
      outfit: {
        outerwearId: 'hs-celadon-jacket',
        topId: 'hs-pankou-top',
        bottomId: 'sage-pleated-skirt',
        dressId: null,
        shoesId: 'obsidian-penny-loafers',
      },
    },
    {
      expectedAssetId: 'hs-xiangyunsha-trousers',
      outfit: {
        outerwearId: 'hs-xiangyunsha-coat',
        topId: 'ivory-merino-knit',
        bottomId: 'obsidian-crepe-trousers',
        dressId: null,
        shoesId: 'obsidian-penny-loafers',
      },
    },
    {
      expectedAssetId: 'hs-lotus-beizi-look',
      outfit: {
        outerwearId: 'hs-lotus-beizi',
        topId: 'ivory-silk-camisole',
        bottomId: 'sage-pleated-skirt',
        dressId: null,
        shoesId: 'obsidian-penny-loafers',
      },
    },
    {
      expectedAssetId: 'hs-indigo-qizhuang-look',
      outfit: {
        outerwearId: null,
        topId: null,
        bottomId: null,
        dressId: 'hs-indigo-qizhuang',
        shoesId: 'obsidian-penny-loafers',
      },
    },
    {
      expectedAssetId: 'dove-cape-couture',
      outfit: {
        outerwearId: 'dove-cashmere-cape',
        topId: 'ivory-merino-knit',
        bottomId: 'obsidian-crepe-trousers',
        dressId: null,
        shoesId: 'obsidian-patent-boots',
      },
    },
    {
      expectedAssetId: 'plum-velvet-couture',
      outfit: {
        outerwearId: 'plum-velvet-blazer',
        topId: 'champagne-silk-blouse',
        bottomId: 'obsidian-crepe-trousers',
        dressId: null,
        shoesId: 'obsidian-patent-boots',
      },
    },
    {
      expectedAssetId: 'hs-jade-cinnabar-mamian',
      outfit: {
        outerwearId: null,
        topId: 'hs-jade-pankou-top',
        bottomId: 'hs-cinnabar-mamian',
        dressId: null,
        shoesId: 'caramel-suede-loafers',
      },
    },
  ];

  for (const item of newStudioCases) {
    const resolved = resolveMirrorLook(item.outfit, INITIAL_WARDROBE);
    assert.equal(resolved.asset.id, item.expectedAssetId);
    assert.equal(resolved.tintZone, 'none');
  }
});

test('fitting room audit regressions: 50/50 garments visibly update, 72/72 presets cover every worn slot, outerwear+dress & shoes splice cleanly', () => {
  // 1. Clicking ANY of the 50 non-worn garments from DEFAULT_OUTFIT produces a distinct visual state (including all shoes!)
  const base = resolveMirrorLook(DEFAULT_OUTFIT, INITIAL_WARDROBE);
  for (const g of INITIAL_WARDROBE) {
    if (Object.values(DEFAULT_OUTFIT).includes(g.id)) continue;
    const { outfit: next } = applyFittingRoomGarmentClick(DEFAULT_OUTFIT, g);
    const res = resolveMirrorLook(next, INITIAL_WARDROBE, g.category);
    const changed =
      res.asset.id !== base.asset.id ||
      (res.topAsset?.id ?? null) !== (base.topAsset?.id ?? null) ||
      (res.lowerAsset?.id ?? null) !== (base.lowerAsset?.id ?? null) ||
      (res.shoesAsset?.id ?? null) !== (base.shoesAsset?.id ?? null) ||
      res.tintZone !== base.tintZone ||
      res.tintColor !== base.tintColor ||
      res.secondaryTintZone !== base.secondaryTintZone;
    assert.ok(changed, `Clicking garment ${g.category}:${g.id} from DEFAULT_OUTFIT must produce a visible change`);
  }

  // 2. Clicking hs-mamian-skirt NEVER replaces a mocha blazer or adds a blazer onto a standalone knit
  const mochaMamian = resolveMirrorLook(
    {
      outerwearId: 'mocha-relaxed-blazer',
      topId: 'ivory-merino-knit',
      bottomId: 'hs-mamian-skirt',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
    INITIAL_WARDROBE,
    'bottom',
  );
  assert.equal(mochaMamian.asset.id, 'mocha-suit-set');
  assert.equal(mochaMamian.lowerAsset?.bottomId, 'hs-mamian-skirt');

  const knitMamian = resolveMirrorLook(
    {
      outerwearId: null,
      topId: 'ivory-merino-knit',
      bottomId: 'hs-mamian-skirt',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
    INITIAL_WARDROBE,
    'bottom',
  );
  assert.equal(knitMamian.asset.outerwearId, null);
  assert.equal(knitMamian.asset.topId, 'ivory-merino-knit');
  assert.equal(knitMamian.lowerAsset?.bottomId, 'hs-mamian-skirt');

  // 3. Outerwear + Dress layering composites real coat/blazer/cape on top + real dress below
  const capeCrimson = resolveMirrorLook(
    {
      outerwearId: 'dove-cashmere-cape',
      topId: null,
      bottomId: null,
      dressId: 'crimson-rib-dress',
      shoesId: 'obsidian-patent-boots',
    },
    INITIAL_WARDROBE,
  );
  assert.equal(capeCrimson.asset.outerwearId, 'dove-cashmere-cape');
  assert.equal(capeCrimson.lowerAsset?.dressId, 'crimson-rib-dress');

  // 4. All 72 curated presets cover every worn outerwear, dress, bottom, standalone top, AND shoes
  for (const preset of CURATED_LOOK_PRESETS) {
    const res = resolveMirrorLook(preset.outfit, INITIAL_WARDROBE);
    const effBottom = res.lowerAsset ?? res.asset;
    const effShoes = res.shoesAsset ?? effBottom;
    if (preset.outfit.outerwearId) {
      assert.ok(
        res.asset.outerwearId === preset.outfit.outerwearId ||
          res.tintZone === 'outerwear' ||
          res.secondaryTintZone === 'outerwear',
        `Preset ${preset.id} lost outerwear ${preset.outfit.outerwearId}`,
      );
    }
    if (preset.outfit.dressId) {
      assert.ok(
        res.asset.dressId === preset.outfit.dressId ||
          res.lowerAsset?.dressId === preset.outfit.dressId ||
          res.tintZone === 'dress' ||
          res.secondaryTintZone === 'dress',
        `Preset ${preset.id} lost dress ${preset.outfit.dressId}`,
      );
    }
    if (preset.outfit.bottomId) {
      assert.ok(
        effBottom.bottomId === preset.outfit.bottomId ||
          res.tintZone === 'bottom' ||
          res.secondaryTintZone === 'bottom',
        `Preset ${preset.id} lost bottom ${preset.outfit.bottomId}`,
      );
    }
    if (preset.outfit.shoesId) {
      assert.equal(
        effShoes.shoesId,
        preset.outfit.shoesId,
        `Preset ${preset.id} lost shoes ${preset.outfit.shoesId}`,
      );
    }
    // All 10 multi-angle curated presets preserve native 5-angle turntables (zero splice override)
    if (preset.isMultiAngle) {
      assert.equal(res.topAsset, null, `Multi-angle preset ${preset.id} should stay native`);
      assert.equal(res.lowerAsset, null, `Multi-angle preset ${preset.id} should stay native`);
      assert.equal(res.shoesAsset, null, `Multi-angle preset ${preset.id} should stay native`);
    }
  }
});

test('open-front long coats enable front corridor lower splicing and sneaker/cuffed looks splice shoes cleanly above vamp', () => {
  // Burgundy belted coat + indigo raw denim MUST enable open-front center corridor so waist-to-hem trousers switch cleanly
  const burgundyDenim = resolveMirrorLook(
    {
      outerwearId: 'burgundy-belted-coat',
      topId: 'ivory-merino-knit',
      bottomId: 'indigo-wide-denim',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
    INITIAL_WARDROBE,
  );
  assert.equal(burgundyDenim.asset.id, 'burgundy-trousers');
  assert.equal(burgundyDenim.lowerAsset?.bottomId, 'indigo-wide-denim');
  assert.ok(
    burgundyDenim.lowerCenterOpenWidth >= 0.06,
    `Expected open-front corridor >= 0.06 for burgundy coat, got ${burgundyDenim.lowerCenterOpenWidth}`,
  );

  // Navy & sage open trenches also enable front corridor splicing
  for (const coatId of ['navy-double-trench', 'sage-storm-trench', 'camel-wool-coat', 'hs-lotus-beizi']) {
    const res = resolveMirrorLook(
      {
        outerwearId: coatId,
        topId: 'ivory-merino-knit',
        bottomId: 'indigo-wide-denim',
        dressId: null,
        shoesId: 'espresso-ankle-boots',
      },
      INITIAL_WARDROBE,
    );
    assert.ok(
      res.lowerCenterOpenWidth > 0.04,
      `Expected open-front corridor for ${coatId}, got ${res.lowerCenterOpenWidth}`,
    );
  }

  // Closed mid jackets / frog-button ao keep centerOpenWidth = 0
  for (const closedId of ['ivory-linen-blazer', 'plum-velvet-blazer', 'hs-songbrocade-coat', 'hs-gold-ao']) {
    const res = resolveMirrorLook(
      {
        outerwearId: closedId,
        topId: 'ivory-merino-knit',
        bottomId: 'indigo-wide-denim',
        dressId: null,
        shoesId: 'obsidian-penny-loafers',
      },
      INITIAL_WARDROBE,
    );
    assert.equal(res.lowerCenterOpenWidth, 0, `${closedId} must stay closed-front`);
  }

  // Mist-blue cardigan + cuffed denim + penny loafers MUST splice strictly above sneaker tongue (>= 0.165)
  // and select a bare-ankle shoe donor so zero donor pant cuffs or half-sneaker tongues remain
  const cardiganLoafers = resolveMirrorLook(
    {
      outerwearId: 'mist-blue-cardigan',
      topId: 'ivory-merino-knit',
      bottomId: 'indigo-wide-denim',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
    INITIAL_WARDROBE,
  );
  assert.equal(cardiganLoafers.asset.id, 'cardigan-denim');
  assert.equal(cardiganLoafers.shoesAsset?.shoesId, 'obsidian-penny-loafers');
  assert.ok(
    cardiganLoafers.shoesSpliceY >= 0.165,
    `Expected shoesSpliceY >= 0.165 to clear sneaker tongue, got ${cardiganLoafers.shoesSpliceY}`,
  );
  assert.ok(
    Boolean(
      cardiganLoafers.shoesAsset?.dressId ||
        cardiganLoafers.shoesAsset?.bottomId === 'sage-pleated-skirt' ||
        cardiganLoafers.shoesAsset?.bottomId === 'hs-mamian-skirt' ||
        cardiganLoafers.shoesAsset?.bottomId === 'caramel-satin-midi' ||
        cardiganLoafers.shoesAsset?.bottomId === 'hs-cinnabar-mamian',
    ),
    `Expected bare-ankle shoe donor for cuffed cardigan-denim, got ${cardiganLoafers.shoesAsset?.id}`,
  );

  // Qipao dress + ivory minimal sneakers MUST prefer straight-on symmetrical bare-ankle blouse-skirt
  // over wide-stride cuffed cardigan-denim, with shoesSpliceY >= 0.170 to clear original loafer collars
  const qipaoSneakers = resolveMirrorLook(
    {
      outerwearId: null,
      topId: null,
      bottomId: null,
      dressId: 'hs-qipao-dress',
      shoesId: 'ivory-minimal-sneakers',
    },
    INITIAL_WARDROBE,
  );
  assert.equal(qipaoSneakers.asset.id, 'hs-qipao-column');
  assert.equal(qipaoSneakers.shoesAsset?.id, 'blouse-skirt');
  assert.ok(
    qipaoSneakers.shoesSpliceY >= 0.170,
    `Expected shoesSpliceY >= 0.170 for skirt/dress shoe splice, got ${qipaoSneakers.shoesSpliceY}`,
  );

  // Open-front long coats MUST NEVER splice coat-covered or blazer-covered lower donors into their waist opening
  for (const bottomId of ['obsidian-crepe-trousers', 'linen-wide-trousers', 'mocha-wide-trousers']) {
    const res = resolveMirrorLook(
      {
        outerwearId: 'burgundy-belted-coat',
        topId: 'ivory-merino-knit',
        bottomId,
        dressId: null,
        shoesId: 'espresso-ankle-boots',
      },
      INITIAL_WARDROBE,
      'bottom',
    );
    assert.equal(res.asset.id, 'burgundy-trousers');
    assert.equal(
      res.lowerAsset,
      null,
      `Expected no coat/blazer-covered lower donor for burgundy-belted-coat + ${bottomId}, got ${res.lowerAsset?.id}`,
    );
    assert.equal(res.tintZone, 'bottom');
  }

  // Requesting sage-pleated-skirt MUST select an actual sage-green pleated skirt donor (blouse-skirt or oat-cable-skirt),
  // NEVER hs-celadon-skirt whose photographed skirt is ivory cream (#EFEBE1)
  for (const upperOutfit of [
    { outerwearId: null, topId: 'ivory-merino-knit', shoesId: 'obsidian-penny-loafers' },
    { outerwearId: 'burgundy-belted-coat', topId: 'ivory-merino-knit', shoesId: 'obsidian-penny-loafers' },
    { outerwearId: 'hs-songbrocade-coat', topId: 'hs-pankou-top', shoesId: 'obsidian-penny-loafers' },
  ]) {
    const res = resolveMirrorLook(
      { ...upperOutfit, bottomId: 'sage-pleated-skirt', dressId: null },
      INITIAL_WARDROBE,
      'bottom',
    );
    assert.ok(
      res.lowerAsset?.id === 'blouse-skirt' || res.lowerAsset?.id === 'oat-cable-skirt',
      `Expected real sage-green skirt donor, got ${res.lowerAsset?.id}`,
    );
  }

  // Burgundy coat + indigo denim carries exact trapezoid & waist-to-sole anchor parameters
  assert.ok(burgundyDenim.lowerSpliceY >= 0.295, `Expected burgundy hemY >= 0.295, got ${burgundyDenim.lowerSpliceY}`);
  assert.ok(burgundyDenim.lowerOpenTopWidth >= 0.04, `Expected burgundy openTopW >= 0.04, got ${burgundyDenim.lowerOpenTopWidth}`);
  assert.ok(burgundyDenim.lowerCenterOpenWidth >= 0.085, `Expected burgundy openBotW >= 0.085, got ${burgundyDenim.lowerCenterOpenWidth}`);
  assert.ok(burgundyDenim.lowerDonorClearY >= 0.58, `Expected denim donor clearY >= 0.58, got ${burgundyDenim.lowerDonorClearY}`);
});

test('real-photo 4-layer inner-top compositing, inner-top removal under outerwear, mocha trouser splice & denim-to-tailored donor upgrade', () => {
  // Regression 1: Charcoal blazer + champagne silk bow blouse + mocha wide trousers + loafers
  // MUST composite 3 independent real studio layers (blazer-denim + blouse-skirt + mocha-suit-set) with ZERO tint fallback
  const blazerBlouseMocha = resolveMirrorLook(
    {
      outerwearId: 'charcoal-arch-blazer',
      topId: 'champagne-silk-blouse',
      bottomId: 'mocha-wide-trousers',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
    INITIAL_WARDROBE,
  );
  assert.equal(blazerBlouseMocha.asset.id, 'blazer-denim');
  assert.equal(blazerBlouseMocha.topAsset?.id, 'blouse-skirt');
  assert.equal(blazerBlouseMocha.isTopRemovedUnderOuterwear, false);
  assert.equal(blazerBlouseMocha.lowerAsset?.id, 'mocha-suit-set');
  assert.equal(blazerBlouseMocha.tintZone, 'none');
  assert.ok(
    blazerBlouseMocha.lowerDonorClearY >= 0.59,
    `Expected mocha-suit-set lowerDonorClearY >= 0.59 under blazer, got ${blazerBlouseMocha.lowerDonorClearY}`,
  );

  // Regression 2: Removing inner top (topId: null) under charcoal blazer MUST NOT leave the white poplin shirt visible;
  // it resolves to the collarless obsidian base layer (black-dress) with isTopRemovedUnderOuterwear = true
  const blazerNoTop = resolveMirrorLook(
    {
      outerwearId: 'charcoal-arch-blazer',
      topId: null,
      bottomId: 'mocha-wide-trousers',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
    INITIAL_WARDROBE,
  );
  assert.equal(blazerNoTop.asset.id, 'blazer-denim');
  assert.equal(blazerNoTop.topAsset?.id, 'black-dress');
  assert.equal(blazerNoTop.isTopRemovedUnderOuterwear, true);
  assert.equal(blazerNoTop.lowerAsset?.id, 'mocha-suit-set');
  assert.equal(blazerNoTop.tintZone, 'none');

  // Regression 3: Switching from indigo wide denim under camel long coat to tailored wool/linen trousers
  // MUST substitute a neutral tailored wool trouser donor (velvet-vest-trousers) instead of tinting dark indigo jeans
  for (const bottomId of ['mocha-wide-trousers', 'linen-wide-trousers', 'obsidian-crepe-trousers']) {
    const res = resolveMirrorLook(
      {
        outerwearId: 'camel-wool-coat',
        topId: 'ivory-merino-knit',
        bottomId,
        dressId: null,
        shoesId: 'espresso-ankle-boots',
      },
      INITIAL_WARDROBE,
      'bottom',
    );
    assert.equal(res.asset.id, 'camel-denim');
    assert.equal(
      res.lowerAsset?.id,
      'velvet-vest-trousers',
      `Expected neutral tailored wool trouser donor for camel-wool-coat + ${bottomId}, got ${res.lowerAsset?.id}`,
    );
    assert.equal(res.tintZone, 'bottom');
  }

  // Regression 4: Swapping all 8 photographed inner tops under charcoal-arch-blazer resolves exact studio photography
  // (either native on blazer-denim / blazer-skirt, or spliced via real-photo topAsset donor) with ZERO tint fallback
  const expectedTopResolutions: Array<[string, string | null]> = [
    ['crisp-poplin-shirt', null], // native on blazer-denim
    ['champagne-silk-blouse', 'blouse-skirt'],
    ['ivory-merino-knit', null], // native on blazer-skirt (+ ivory-denim lowerAsset)
    ['oat-cable-sweater', 'oat-cable-skirt'],
    ['cocoa-merino-polo', 'cocoa-caramel-skirt'],
    ['hs-pankou-top', 'pankou-denim'],
    ['hs-jade-pankou-top', 'hs-jade-cinnabar-mamian'],
    ['ivory-silk-camisole', 'hs-lotus-beizi-look'],
  ];
  for (const [topId, expectedDonor] of expectedTopResolutions) {
    const res = resolveMirrorLook(
      {
        outerwearId: 'charcoal-arch-blazer',
        topId,
        bottomId: 'indigo-wide-denim',
        dressId: null,
        shoesId: 'obsidian-penny-loafers',
      },
      INITIAL_WARDROBE,
      'top',
    );
    assert.equal(res.asset.outerwearId, 'charcoal-arch-blazer');
    assert.equal((res.lowerAsset ?? res.asset).bottomId, 'indigo-wide-denim');
    assert.equal(
      res.topAsset?.id ?? null,
      expectedDonor,
      `Expected topAsset ${expectedDonor} for ${topId} under charcoal blazer, got ${res.topAsset?.id ?? null}`,
    );
    assert.equal((res.topAsset ?? res.asset).topId, topId);
    assert.equal(res.tintZone, 'none');
  }
});


