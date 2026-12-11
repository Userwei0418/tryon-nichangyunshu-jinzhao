import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_WARDROBE } from './wardrobeLogic';
import {
  buildDressingTransition,
  predictGarmentClickAction,
  resolveCategoryZone,
} from './dressingTransition';
import type { OutfitSelection } from '../types/wardrobe';

const BASE_OUTFIT: OutfitSelection = {
  outerwearId: 'camel-wool-coat',
  topId: 'ivory-merino-knit',
  bottomId: 'indigo-wide-denim',
  dressId: null,
  shoesId: 'espresso-ankle-boots',
};

test('buildDressingTransition returns null when outfit has not changed', () => {
  const ev = buildDressingTransition(BASE_OUTFIT, { ...BASE_OUTFIT }, INITIAL_WARDROBE, 1);
  assert.equal(ev, null);
});

test('classifies wearing a single top with upper-body top-down drape', () => {
  const prev: OutfitSelection = {
    outerwearId: null,
    topId: null,
    bottomId: 'indigo-wide-denim',
    dressId: null,
    shoesId: 'espresso-ankle-boots',
  };
  const next: OutfitSelection = { ...prev, topId: 'ivory-merino-knit' };
  const ev = buildDressingTransition(prev, next, INITIAL_WARDROBE, 2);

  assert.ok(ev);
  assert.equal(ev.kind, 'wear');
  assert.equal(ev.zone, 'upper');
  assert.equal(ev.actionLabel, '上身');
  assert.equal(ev.shader.direction, -1);
  assert.ok(ev.shader.zoneMinY >= 0.4);
});

test('classifies removing outerwear with bottom-up lift-off direction', () => {
  const next: OutfitSelection = { ...BASE_OUTFIT, outerwearId: null };
  const ev = buildDressingTransition(BASE_OUTFIT, next, INITIAL_WARDROBE, 3);

  assert.ok(ev);
  assert.equal(ev.kind, 'remove');
  assert.equal(ev.zone, 'upper');
  assert.equal(ev.actionLabel, '脱下');
  assert.equal(ev.shader.direction, 1);
  assert.equal(ev.removed[0]?.id, 'camel-wool-coat');
});

test('classifies swapping bottoms strictly inside the lower silhouette zone', () => {
  const next: OutfitSelection = { ...BASE_OUTFIT, bottomId: 'oat-tailored-trousers' };
  const ev = buildDressingTransition(BASE_OUTFIT, next, INITIAL_WARDROBE, 4);

  assert.ok(ev);
  assert.equal(ev.kind, 'swap');
  assert.equal(ev.zone, 'lower');
  assert.equal(ev.actionLabel, '替换下装');
  assert.equal(ev.shader.direction, 0);
  assert.ok(ev.shader.zoneMaxY <= 0.6);
  assert.equal(ev.focusGarment?.id, 'oat-tailored-trousers');
  assert.equal(ev.replacedGarment?.id, 'indigo-wide-denim');
});

test('scopes shoe swaps tightly to the ankle/foot zone', () => {
  const next: OutfitSelection = { ...BASE_OUTFIT, shoesId: 'obsidian-penny-loafers' };
  const ev = buildDressingTransition(BASE_OUTFIT, next, INITIAL_WARDROBE, 5);

  assert.ok(ev);
  assert.equal(ev.kind, 'swap');
  assert.equal(ev.zone, 'shoes');
  assert.ok(ev.shader.zoneMaxY <= 0.25);
});

test('classifies multi-piece preset switches and clear-all accurately', () => {
  const presetNext: OutfitSelection = {
    outerwearId: 'charcoal-arch-blazer',
    topId: 'crisp-poplin-shirt',
    bottomId: 'oat-tailored-trousers',
    dressId: null,
    shoesId: 'obsidian-penny-loafers',
  };
  const presetEv = buildDressingTransition(BASE_OUTFIT, presetNext, INITIAL_WARDROBE, 6);
  assert.ok(presetEv);
  assert.equal(presetEv.kind, 'preset');
  assert.equal(presetEv.zone, 'full');
  assert.equal(presetEv.actionLabel, '整套换装');

  const clearEv = buildDressingTransition(
    BASE_OUTFIT,
    { outerwearId: null, topId: null, bottomId: null, dressId: null, shoesId: null },
    INITIAL_WARDROBE,
    7,
  );
  assert.ok(clearEv);
  assert.equal(clearEv.kind, 'clear');
  assert.equal(clearEv.shader.direction, 1);
});

test('predicts wear, swap, and remove hover affordance labels cleanly', () => {
  const wornCoat = INITIAL_WARDROBE.find((g) => g.id === 'camel-wool-coat')!;
  const otherBottom = INITIAL_WARDROBE.find((g) => g.id === 'oat-tailored-trousers')!;
  const dress = INITIAL_WARDROBE.find((g) => g.id === 'obsidian-column-dress')!;
  const emptyOutfit: OutfitSelection = {
    outerwearId: null,
    topId: null,
    bottomId: null,
    dressId: null,
    shoesId: null,
  };

  assert.equal(predictGarmentClickAction(BASE_OUTFIT, wornCoat).mode, 'remove');
  assert.deepEqual(predictGarmentClickAction(BASE_OUTFIT, otherBottom), {
    mode: 'swap',
    label: '替换下装',
  });
  assert.deepEqual(predictGarmentClickAction(BASE_OUTFIT, dress), {
    mode: 'swap',
    label: '换为连衣裙',
  });
  assert.deepEqual(predictGarmentClickAction(emptyOutfit, otherBottom), {
    mode: 'wear',
    label: '点击上身',
  });
  assert.equal(resolveCategoryZone('shoes').zone, 'shoes');
});
