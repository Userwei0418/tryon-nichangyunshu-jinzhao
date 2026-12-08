import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_WARDROBE, DEFAULT_VIRTUAL_SELF } from '../utils/wardrobeLogic';
import {
  applyBodyMorphToPoint,
  compute3DMorphScales,
  LAYER_RADIAL_OFFSETS,
  resolveGarment3DSpec,
  sampleTorsoCrossSection,
} from './garment3DSpecs';
import type { Garment } from '../types/wardrobe';

test('every built-in garment resolves to a valid 3D archetype with strict layer clearance', () => {
  assert.ok(INITIAL_WARDROBE.length >= 21);
  const archetypes = new Set<string>();

  for (const item of INITIAL_WARDROBE) {
    const spec = resolveGarment3DSpec(item);
    archetypes.add(spec.archetype);
    assert.equal(spec.category, item.category);
    assert.ok(spec.radialOffset > 0);
  }

  // Verify strict monotonic radial clearance prevents inter-layer Z-fighting
  assert.ok(LAYER_RADIAL_OFFSETS.top < LAYER_RADIAL_OFFSETS.bottom);
  assert.ok(LAYER_RADIAL_OFFSETS.bottom < LAYER_RADIAL_OFFSETS.outerwear);
  // Ensure broad silhouette diversity across our 21 studio items
  assert.ok(archetypes.size >= 18, `Expected >= 18 distinct 3D archetypes, got ${archetypes.size}`);
});

test('Huashang garments receive authentic pankou / gold brocade / velvet 3D specs', () => {
  const velvet = INITIAL_WARDROBE.find((g) => g.id === 'hs-velvet-vest')!;
  const mamian = INITIAL_WARDROBE.find((g) => g.id === 'hs-mamian-skirt')!;
  const pankou = INITIAL_WARDROBE.find((g) => g.id === 'hs-pankou-top')!;
  const qipao = INITIAL_WARDROBE.find((g) => g.id === 'hs-qipao-dress')!;

  const velvetSpec = resolveGarment3DSpec(velvet);
  assert.equal(velvetSpec.archetype, 'vest-pankou');
  assert.equal(velvetSpec.finish, 'velvet');
  assert.equal(velvetSpec.hasSleeves, false);
  assert.equal(velvetSpec.hasPankou, true);

  const mamianSpec = resolveGarment3DSpec(mamian);
  assert.equal(mamianSpec.archetype, 'skirt-mamian');
  assert.equal(mamianSpec.hasGoldHem, true);

  const pankouSpec = resolveGarment3DSpec(pankou);
  assert.equal(pankouSpec.archetype, 'top-pankou');
  assert.equal(pankouSpec.hasPankou, true);

  const qipaoSpec = resolveGarment3DSpec(qipao);
  assert.equal(qipaoSpec.archetype, 'dress-qipao');
  assert.equal(qipaoSpec.hasPankou, true);
});

test('custom AI-unpacked garments infer appropriate 3D silhouettes cleanly', () => {
  const customSkirt: Garment = {
    id: 'custom-1',
    name: '酒红真丝百褶半身裙',
    brand: '定制衣橱',
    category: 'bottom',
    silhouette: 'skirt',
    fabric: 'silk',
    primaryColor: '#6E2630',
    accentColor: '#521A22',
    season: '春秋',
    styleNote: 'AI 拆衣入柜',
    occasions: ['date'],
    sourceModule: 'yixu',
    status: 'available',
    wearCount: 0,
    wearsSinceWash: 0,
    washThreshold: 4,
    price: 599,
    storageLocation: '主卧挂衣区',
    imageUrl: '',
  };
  const spec = resolveGarment3DSpec(customSkirt);
  assert.equal(spec.archetype, 'skirt-pleated');
  assert.equal(spec.finish, 'silk');
});

test('body morph scales feet flush at y=0 and responds monotonically to height and waist sliders', () => {
  const sliceWaist = sampleTorsoCrossSection(1.055);
  const sliceHip = sampleTorsoCrossSection(0.9);
  assert.ok(sliceHip.rx > sliceWaist.rx, 'Hip width should exceed waist width');

  const tallScales = compute3DMorphScales({
    ...DEFAULT_VIRTUAL_SELF,
    heightCm: 178,
    waistCm: 74,
  });
  const petiteScales = compute3DMorphScales({
    ...DEFAULT_VIRTUAL_SELF,
    heightCm: 158,
    waistCm: 60,
  });

  const floorPt = applyBodyMorphToPoint(0.08, 0, 0.04, tallScales);
  assert.equal(floorPt.y, 0, 'Feet at y=0 must remain grounded on plinth');

  const tallWaist = applyBodyMorphToPoint(0.12, 1.055, 0.08, tallScales);
  const petiteWaist = applyBodyMorphToPoint(0.12, 1.055, 0.08, petiteScales);
  assert.ok(tallWaist.y > petiteWaist.y);
  assert.ok(tallWaist.x > petiteWaist.x);
});
