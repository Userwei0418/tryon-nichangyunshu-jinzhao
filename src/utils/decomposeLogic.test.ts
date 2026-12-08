import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePixelCropRect,
  convertDraftsToGarments,
  sanitizeBox2D,
  sanitizeDecomposedItems,
  validateUploadedImagePayload,
} from './decomposeLogic';

test('validateUploadedImagePayload rejects non-allowlisted MIME and empty data', () => {
  const badMime = validateUploadedImagePayload('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=', 'image/svg+xml');
  assert.equal(badMime.ok, false);

  const empty = validateUploadedImagePayload('', 'image/jpeg');
  assert.equal(empty.ok, false);

  const valid = validateUploadedImagePayload(
    'data:image/jpeg;base64,' + 'A'.repeat(64),
    'image/jpeg',
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.mimeType, 'image/jpeg');
    assert.equal(valid.cleanBase64.length, 64);
  }
});

test('sanitizeBox2D clamps out-of-range coordinates and rejects tiny boxes', () => {
  assert.equal(sanitizeBox2D([100, 100, 120, 120]), null);
  assert.deepEqual(sanitizeBox2D([-50, 200, 1200, 750]), {
    ymin: 0,
    xmin: 200,
    ymax: 1000,
    xmax: 750,
  });
  // Swapped coordinates are normalized cleanly
  assert.deepEqual(sanitizeBox2D([800, 600, 300, 250]), {
    ymin: 300,
    xmin: 250,
    ymax: 800,
    xmax: 600,
  });
});

test('sanitizeDecomposedItems normalizes invalid enums, orders outerwear -> shoes, and caps at 6', () => {
  const result = sanitizeDecomposedItems([
    {
      name: '深咖短靴',
      category: 'shoes',
      silhouette: 'invalid-sil',
      fabric: 'leather',
      primaryColor: '#2c211d',
      accentColor: 'not-a-hex',
      season: '冬季',
      warmthLevel: 99,
      occasions: ['commute', 'unknown-occ'],
      box_2d: [820, 400, 950, 600],
    },
    {
      name: '暖驼羊毛大衣',
      category: 'outerwear',
      silhouette: 'coat',
      fabric: 'wool',
      primaryColor: '#B88F63',
      accentColor: '#5B4028',
      season: '冬季',
      warmthLevel: 5,
      occasions: ['commute', 'meeting'],
      box_2d: [220, 320, 760, 680],
    },
    {
      name: '噪声过小框',
      category: 'top',
      box_2d: [10, 10, 20, 20],
    },
  ]);

  assert.equal(result.length, 2);
  assert.equal(result[0].category, 'outerwear');
  assert.equal(result[1].category, 'shoes');
  assert.equal(result[1].silhouette, 'boots'); // fallback valid silhouette for shoes
  assert.equal(result[1].warmthLevel, 5); // clamped
  assert.equal(result[1].primaryColor, '#2C211D');
  assert.equal(result[1].accentColor, '#262628');
  assert.deepEqual(result[1].occasions, ['commute']);
});

test('computePixelCropRect converts normalized box with padding safely within bounds', () => {
  const rect = computePixelCropRect(
    { ymin: 0, xmin: 0, ymax: 500, xmax: 500 },
    800,
    1000,
    0.1,
  );
  assert.equal(rect.sx, 0);
  assert.equal(rect.sy, 0);
  assert.equal(rect.sw, 440);
  assert.equal(rect.sh, 550);
});

test('convertDraftsToGarments only converts selected items and tags Huashang pieces', () => {
  const items = sanitizeDecomposedItems([
    {
      name: '青黛织金马面裙',
      category: 'bottom',
      silhouette: 'skirt',
      fabric: 'silk',
      primaryColor: '#2E4052',
      accentColor: '#B5965C',
      season: '四季',
      warmthLevel: 3,
      occasions: ['neo-chinese', 'commute'],
      box_2d: [480, 350, 860, 650],
    },
    {
      name: '未勾选配饰',
      category: 'top',
      silhouette: 'knit',
      fabric: 'knit',
      primaryColor: '#EFEAE0',
      accentColor: '#D6CEBF',
      season: '春秋',
      warmthLevel: 3,
      occasions: ['commute'],
      box_2d: [240, 420, 480, 580],
    },
  ]);
  const unselected = items.find((i) => i.name === '未勾选配饰');
  assert.ok(unselected);
  unselected.selected = false;

  const garments = convertDraftsToGarments(items, 123456, '2026-12-07');
  assert.equal(garments.length, 1);
  assert.equal(garments[0].sourceModule, 'huashang');
  assert.equal(garments[0].storageLocation, '华裳专柜');
  assert.equal(garments[0].status, 'available');
});
