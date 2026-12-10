import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyFilmLookToImageData,
  applyFilmPreset,
  DEFAULT_FILM_LOOK,
  FILM_PRESETS,
  isFilmLookActive,
  resolveFilmUniformData,
  sanitizeFilmLook,
  serializeFilmLookKey,
} from './filmLook';

test('applyFilmPreset populates curated grain, fade, warmth, and halation defaults', () => {
  assert.equal(isFilmLookActive(DEFAULT_FILM_LOOK), false);

  const portra = applyFilmPreset('kodak-portra');
  assert.equal(portra.presetId, 'kodak-portra');
  assert.equal(isFilmLookActive(portra), true);
  assert.ok(portra.grain > 0 && portra.warmth > 0 && portra.fade > 0);

  const mono = applyFilmPreset('leica-mono');
  const uniforms = resolveFilmUniformData(mono);
  assert.equal(uniforms.tone[2], 1.0, 'Ilford HP5 preset should have full monochrome blend');
});

test('sanitizeFilmLook clamps out-of-range parameters and serializeFilmLookKey differentiates settings', () => {
  const sanitized = sanitizeFilmLook({
    presetId: 'vintage-1994',
    grain: 2.5,
    fade: -0.4,
    warmth: -3,
    halation: 0.8,
  });

  assert.equal(sanitized.grain, 1);
  assert.equal(sanitized.fade, 0);
  assert.equal(sanitized.warmth, -1);
  assert.equal(sanitized.halation, 0.8);

  const k1 = serializeFilmLookKey(applyFilmPreset('kodak-portra'));
  const k2 = serializeFilmLookKey({ ...applyFilmPreset('kodak-portra'), grain: 0.7 });
  assert.notEqual(k1, k2);
  assert.equal(Object.keys(FILM_PRESETS).length, 6);
});

test('applyFilmLookToImageData transforms pixels cleanly for monochrome and grain without NaN/overflow', () => {
  const width = 4;
  const height = 4;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = 190;
    data[i * 4 + 1] = 120;
    data[i * 4 + 2] = 70;
    data[i * 4 + 3] = 255;
  }
  const fakeImageData = { data, width, height } as ImageData;

  applyFilmLookToImageData(fakeImageData, {
    presetId: 'leica-mono',
    grain: 0.4,
    fade: 0.2,
    warmth: 0,
    halation: 0.2,
  });

  // Alpha channel preserved, RGB values converted to near-monochrome within valid 0..255 bounds
  for (let i = 0; i < width * height; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const a = data[i * 4 + 3];
    assert.equal(a, 255);
    assert.ok(Math.abs(r - b) <= 18, `Expected near-monochrome pixel, got (${r}, ${g}, ${b})`);
  }
});
