import test from 'node:test';
import assert from 'node:assert/strict';
import { computeStudioForegroundMask } from './studioMatting';

function makeSyntheticStudioPortrait(width: number, height: number): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(width * height * 4);

  const setPx = (x: number, y: number, r: number, g: number, b: number) => {
    const o = (y * width + x) * 4;
    rgba[o] = r;
    rgba[o + 1] = g;
    rgba[o + 2] = b;
    rgba[o + 3] = 255;
  };

  for (let y = 0; y < height; y++) {
    const ny = y / height;
    for (let x = 0; x < width; x++) {
      const nx = x / width;
      // Default warm limewash studio wall
      let r = 216;
      let g = 210;
      let b = 198;

      // Left dark oak wardrobe prop (should be completely removed!)
      if (nx >= 0.06 && nx <= 0.20 && ny >= 0.12 && ny <= 0.88) {
        r = 122;
        g = 90;
        b = 62;
      }

      // Right wooden bench + mirror prop (should be completely removed!)
      if (nx >= 0.78 && nx <= 0.94 && ny >= 0.45 && ny <= 0.86) {
        r = 138;
        g = 104;
        b = 76;
      }

      // Stone plinth at bottom (should be cleared cleanly around shoes!)
      if (ny >= 0.87 && ny <= 0.95 && nx >= 0.26 && nx <= 0.74) {
        r = 210;
        g = 204;
        b = 194;
      }

      // Centered model silhouette:
      // Head
      const hx = (nx - 0.5) / 0.06;
      const hy = (ny - 0.14) / 0.065;
      if (hx * hx + hy * hy <= 1.0) {
        r = 52;
        g = 46;
        b = 44;
      }

      // Dark coat / jacket shoulders & torso (with beige/ivory inner top!)
      if (ny >= 0.21 && ny <= 0.56 && Math.abs(nx - 0.5) <= 0.145) {
        if (Math.abs(nx - 0.5) <= 0.06 && ny >= 0.26 && ny <= 0.48) {
          // Ivory/beige knit inner top (matches wall color closely — MUST stay foreground!)
          r = 219;
          g = 213;
          b = 201;
        } else {
          // Dark camel/charcoal outerwear framing the ivory inner top
          r = 88;
          g = 72;
          b = 58;
        }
      }

      // Lower trousers (oat/beige with subtle darker seam outlines)
      if (ny > 0.56 && ny <= 0.87 && Math.abs(nx - 0.5) <= 0.11) {
        const edgeStroke = Math.abs(Math.abs(nx - 0.5) - 0.105) < 0.015;
        if (edgeStroke) {
          r = 152;
          g = 142;
          b = 128;
        } else {
          r = 204;
          g = 196;
          b = 182;
        }
      }

      // Dark leather shoes at feet
      if (ny > 0.87 && ny <= 0.905 && Math.abs(nx - 0.5) <= 0.09) {
        r = 36;
        g = 32;
        b = 30;
      }

      setPx(x, y, r, g, b);
    }
  }

  return rgba;
}

test('computeStudioForegroundMask isolates centered model, removes side furniture, and preserves ivory/beige clothing', () => {
  const w = 120;
  const h = 160;
  const rgba = makeSyntheticStudioPortrait(w, h);
  const matte = computeStudioForegroundMask(rgba, w, h);

  const alphaAt = (nx: number, ny: number) => {
    const x = Math.round(nx * (w - 1));
    const y = Math.round(ny * (h - 1));
    return matte.data[(y * w + x) * 4] / 255;
  };

  // Left oak wardrobe and right bench/mirror MUST be fully removed (alpha ≈ 0)
  assert.ok(alphaAt(0.12, 0.50) < 0.05, 'Left wardrobe should be removed');
  assert.ok(alphaAt(0.86, 0.65) < 0.05, 'Right bench/mirror should be removed');

  // Empty flanking wall MUST be removed
  assert.ok(alphaAt(0.28, 0.35) < 0.05, 'Left wall beside torso should be removed');
  assert.ok(alphaAt(0.72, 0.35) < 0.05, 'Right wall beside torso should be removed');

  // Outer stone plinth beside shoes MUST be removed
  assert.ok(alphaAt(0.30, 0.91) < 0.15, 'Outer stone plinth should be cleared');

  // Head, coat, ivory inner knit, beige trousers, and shoes MUST all stay solid foreground!
  assert.ok(alphaAt(0.50, 0.14) > 0.9, 'Model head must stay solid');
  assert.ok(alphaAt(0.42, 0.36) > 0.9, 'Outerwear sleeve/shoulder must stay solid');
  assert.ok(alphaAt(0.50, 0.36) > 0.9, 'Wall-colored ivory inner top must stay 100% solid');
  assert.ok(alphaAt(0.50, 0.72) > 0.9, 'Beige oat trousers must stay 100% solid');
  assert.ok(alphaAt(0.50, 0.89) > 0.85, 'Shoes must stay solid');

  // Detected foot bottom should align near 0.90
  assert.ok(matte.footBottomY >= 0.85 && matte.footBottomY <= 0.935);
});
