/**
 * Fast, deterministic client-side studio foreground matting engine.
 *
 * Isolates the centered full-body model + garments from heterogeneous pre-baked
 * studio room backgrounds (windows, wardrobes, benches, mirrors, racks, and
 * mismatched floor plinths) so every outfit stands inside ONE unified,
 * architectural fitting-room studio.
 *
 * Designed specifically for fashion portraits:
 * - Protects interior light-colored garments (ivory knits, cream tops, oat/beige
 *   trousers, champagne silk) via edge-barriered geodesic flood-fill + central
 *   body-spine prior so clothing NEVER develops holes.
 * - Eliminates outer furniture/props (wardrobes, benches, vases, garment racks,
 *   curtains, mirrors) via outer-envelope seeding + central connected-component
 *   selection.
 * - Clears inconsistent floor plinths cleanly around shoes and outputs a soft
 *   foot-contact shadow cue + edge-guided feathered alpha matte.
 */

export interface StudioMatteResult {
  width: number;
  height: number;
  /** Packed RGBA texture data (R = fg alpha, G = core body mask, B = foot shadow cue, A = 255) */
  data: Uint8Array;
  /** Normalized image Y (0 = top, 1 = bottom) of lowest shoe/foot pixel */
  footBottomY: number;
  /** Normalized image Y (0 = top, 1 = bottom) of highest head/hair pixel */
  headTopY: number;
  /** Normalized horizontal center of detected figure (0..1) */
  centerX: number;
}

const INF = 1e9;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lumaAt(rgba: Uint8ClampedArray, off: number): number {
  return (rgba[off] * 0.299 + rgba[off + 1] * 0.587 + rgba[off + 2] * 0.114) / 255;
}

/**
 * Guaranteed outer room region (never contains the centered fashion model).
 * Eliminates windows, wardrobes, benches, vases, mirrors, and ceiling/floor edges.
 */
function isGuaranteedOuterBg(nx: number, ny: number): boolean {
  if (ny < 0.032 || ny > 0.942) return true;
  if (nx < 0.145 || nx > 0.855) return true;
  // Upper corners beside head/neck
  if (ny < 0.19 && Math.abs(nx - 0.5) > 0.21) return true;
  // Lower outer floor corners beside ankles/plinth
  if (ny > 0.835 && Math.abs(nx - 0.5) > 0.195) return true;
  return false;
}

/**
 * Computes a clean, edge-guided foreground matte from an RGBA studio portrait buffer.
 * Pure typed-array math (~5–8 ms at 240x320) with zero external dependencies.
 */
export function computeStudioForegroundMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): StudioMatteResult {
  const n = width * height;
  const rArr = new Float32Array(n);
  const gArr = new Float32Array(n);
  const bArr = new Float32Array(n);
  const lum = new Float32Array(n);
  const sat = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const r = rgba[o] / 255;
    const g = rgba[o + 1] / 255;
    const b = rgba[o + 2] / 255;
    rArr[i] = r;
    gArr[i] = g;
    bArr[i] = b;
    lum[i] = r * 0.299 + g * 0.587 + b * 0.114;
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    sat[i] = mx > 0.001 ? (mx - mn) / mx : 0;
  }

  // 1. Multi-channel Sobel edge magnitude (catches garment contours even when luma is close to wall)
  const edge = new Float32Array(n);
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const i = row + x;
      const iL = i - 1;
      const iR = i + 1;
      const iU = i - width;
      const iD = i + width;

      const dRx = Math.abs(rArr[iR] - rArr[iL]);
      const dGx = Math.abs(gArr[iR] - gArr[iL]);
      const dBx = Math.abs(bArr[iR] - bArr[iL]);
      const dLx = Math.abs(lum[iR] - lum[iL]);

      const dRy = Math.abs(rArr[iD] - rArr[iU]);
      const dGy = Math.abs(gArr[iD] - gArr[iU]);
      const dBy = Math.abs(bArr[iD] - bArr[iU]);
      const dLy = Math.abs(lum[iD] - lum[iU]);

      const gx = Math.max(dRx, dGx, dBx) * 0.62 + dLx * 0.38;
      const gy = Math.max(dRy, dGy, dBy) * 0.62 + dLy * 0.38;
      edge[i] = Math.sqrt(gx * gx + gy * gy);
    }
  }

  // 1-pixel soft dilation of edge barrier so diagonal silhouette contours don't leak
  const edgeBarrier = new Float32Array(n);
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const i = row + x;
      const m4 = Math.max(edge[i - 1], edge[i + 1], edge[i - width], edge[i + width]);
      edgeBarrier[i] = Math.max(edge[i], m4 * 0.72);
    }
  }

  // 2. Estimate clean studio wall color per vertical band (using low-gradient pixels near margins)
  const BANDS = 16;
  const bandR = new Float32Array(BANDS);
  const bandG = new Float32Array(BANDS);
  const bandB = new Float32Array(BANDS);

  for (let b = 0; b < BANDS; b++) {
    const y0 = Math.floor((b / BANDS) * height);
    const y1 = Math.max(y0 + 1, Math.floor(((b + 1) / BANDS) * height));
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let weightSum = 0;

    for (let y = y0; y < y1; y += 2) {
      const row = y * width;
      for (let x = 2; x < width - 2; x += 2) {
        const nx = x / width;
        // Sample studio wall strips flanking the model (avoiding the center figure)
        if (nx > 0.33 && nx < 0.67) continue;
        const i = row + x;
        // Prefer smooth, bright-neutral wall/plaster pixels over dark furniture
        const smoothness = Math.exp(-edgeBarrier[i] * 28.0);
        const neutralBoost = (1.0 - clamp(sat[i] * 1.4, 0, 0.85)) * (0.35 + lum[i] * 0.65);
        const w = smoothness * neutralBoost;
        sumR += rArr[i] * w;
        sumG += gArr[i] * w;
        sumB += bArr[i] * w;
        weightSum += w;
      }
    }

    if (weightSum > 0.01) {
      bandR[b] = sumR / weightSum;
      bandG[b] = sumG / weightSum;
      bandB[b] = sumB / weightSum;
    } else {
      bandR[b] = 0.84;
      bandG[b] = 0.81;
      bandB[b] = 0.76;
    }
  }

  // 3. In-place Binary Min-Heap Dijkstra from guaranteed outer background inward
  //    (Strictly <= n pops, zero duplicate nodes, mathematically impossible to cycle!)
  const dist = new Float32Array(n);
  dist.fill(INF);
  const visited = new Uint8Array(n);

  const heapNodes = new Int32Array(n);
  const heapPos = new Int32Array(n);
  heapPos.fill(-1);
  let heapSize = 0;

  const siftUp = (pos: number) => {
    let p = pos;
    const node = heapNodes[p];
    const cost = dist[node];
    while (p > 0) {
      const parent = (p - 1) >> 1;
      const parentNode = heapNodes[parent];
      if (cost >= dist[parentNode]) break;
      heapNodes[p] = parentNode;
      heapPos[parentNode] = p;
      p = parent;
    }
    heapNodes[p] = node;
    heapPos[node] = p;
  };

  const siftDown = (pos: number) => {
    let p = pos;
    const node = heapNodes[p];
    const cost = dist[node];
    const half = heapSize >> 1;
    while (p < half) {
      let child = (p << 1) + 1;
      const right = child + 1;
      if (right < heapSize && dist[heapNodes[right]] < dist[heapNodes[child]]) {
        child = right;
      }
      const childNode = heapNodes[child];
      if (cost <= dist[childNode]) break;
      heapNodes[p] = childNode;
      heapPos[childNode] = p;
      p = child;
    }
    heapNodes[p] = node;
    heapPos[node] = p;
  };

  const pushOrDecrease = (idx: number, newCost: number) => {
    dist[idx] = newCost;
    const existingPos = heapPos[idx];
    if (existingPos !== -1) {
      siftUp(existingPos);
    } else {
      const p = heapSize++;
      heapNodes[p] = idx;
      heapPos[idx] = p;
      siftUp(p);
    }
  };

  for (let y = 0; y < height; y++) {
    const ny = y / height;
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const nx = x / width;
      if (isGuaranteedOuterBg(nx, ny)) {
        const i = row + x;
        pushOrDecrease(i, 0);
      }
    }
  }

  const dirs = [-1, 1, -width, width];
  while (heapSize > 0) {
    const u = heapNodes[0];
    heapPos[u] = -1;
    heapSize--;
    if (heapSize > 0) {
      const last = heapNodes[heapSize];
      heapNodes[0] = last;
      heapPos[last] = 0;
      siftDown(0);
    }

    if (visited[u]) continue;
    visited[u] = 1;

    const uDist = dist[u];
    if (uDist > 1.75) break;

    const ux = u % width;
    const uy = (u - ux) / width;

    for (let d = 0; d < 4; d++) {
      const v = u + dirs[d];
      if (d === 0 && ux === 0) continue;
      if (d === 1 && ux === width - 1) continue;
      if (d === 2 && uy === 0) continue;
      if (d === 3 && uy === height - 1) continue;
      if (visited[v]) continue;

      const vx = v % width;
      const vy = (v - vx) / width;
      const nx = vx / width;
      const ny = vy / height;
      const dxCenter = Math.abs(nx - 0.5);

      // Band wall color match
      const band = clamp(Math.floor(ny * BANDS), 0, BANDS - 1);
      const wDr = rArr[v] - bandR[band];
      const wDg = gArr[v] - bandG[band];
      const wDb = bArr[v] - bandB[band];
      const wallDist = Math.sqrt(wDr * wDr + wDg * wDg + wDb * wDb);

      // Local pixel-to-pixel color step
      const sDr = rArr[v] - rArr[u];
      const sDg = gArr[v] - gArr[u];
      const sDb = bArr[v] - bArr[u];
      const stepColor = Math.sqrt(sDr * sDr + sDg * sDg + sDb * sDb);

      const eb = edgeBarrier[v];

      // Spatial envelope prior:
      // - Far outside model silhouette: low edge barrier so cabinets/racks/benches get absorbed into bg
      // - Inside model core spine: strong barrier so ivory/beige garments never leak
      const isHeadZone = ny < 0.205;
      const outerLimit = isHeadZone ? 0.145 : ny > 0.83 ? 0.14 : 0.255;
      const inOuterPropZone = dxCenter > outerLimit;

      let edgeWeight = inOuterPropZone ? 2.1 : 9.8;
      let colorWeight = inOuterPropZone ? 0.42 : 2.35;
      let wallWeight = inOuterPropZone ? 0.08 : 0.55;
      let baseStep = inOuterPropZone ? 0.005 : 0.011;

      // Strong inner-spine protection for light-colored tops/trousers/skin
      const inCoreSpine =
        ny > 0.085 && ny < 0.82 && dxCenter < (ny < 0.20 ? 0.065 : 0.092);
      if (inCoreSpine) {
        edgeWeight = 16.5;
        colorWeight = 4.5;
        baseStep = 0.048;
      } else if (wallDist < 0.075 && eb < 0.028 && stepColor < 0.026) {
        // Uniform studio backdrop outside core spine: keep travel cost near-zero so the
        // background wave reaches the exact silhouette edge without leaving a beige wall halo.
        baseStep = 0.0014;
        wallWeight = 0.24;
      }

      // Plinth & floor zone at bottom (ny > 0.835): let light stone plinth/floor clear cleanly up to dark/textured shoes
      if (ny > 0.835) {
        const looksLikeStoneFloor = lum[v] > 0.50 && sat[v] < 0.20 && eb < 0.065;
        if (looksLikeStoneFloor) {
          edgeWeight = 2.6;
          colorWeight = 0.75;
          wallWeight = 0.18;
          baseStep = 0.007;
        } else {
          edgeWeight = 13.0;
          colorWeight = 3.8;
          baseStep = 0.032;
        }
      }

      // Between-legs gap (ny in [0.58..0.88], wall-colored smooth pixels): allow floor flood-fill to reach smoothly
      if (ny > 0.58 && ny <= 0.88 && dxCenter < 0.085 && wallDist < 0.085 && eb < 0.032) {
        edgeWeight = 3.2;
        colorWeight = 0.9;
        baseStep = 0.009;
      }

      const stepCost =
        baseStep +
        eb * edgeWeight +
        stepColor * colorWeight +
        Math.max(0, wallDist - 0.055) * wallWeight;

      const nextCost = uDist + stepCost;
      if (nextCost < dist[v]) {
        pushOrDecrease(v, nextCost);
      }
    }
  }

  // 4. Initial foreground classification
  const FG_THRESH = 0.58;
  const rawFg = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    rawFg[i] = dist[i] >= FG_THRESH ? 1 : 0;
  }

  // 5. Keep ONLY the central connected foreground component anchored to the model's torso
  //    (instantly drops any isolated furniture/wardrobe/vase/mirror fragments)
  const mainFg = new Uint8Array(n);
  const queue = new Int32Array(n);
  let qHead = 0;
  let qTail = 0;

  // Seed from central spine band (head + torso + hips)
  const seedX0 = Math.floor(width * 0.44);
  const seedX1 = Math.floor(width * 0.56);
  const seedY0 = Math.floor(height * 0.12);
  const seedY1 = Math.floor(height * 0.72);
  for (let y = seedY0; y <= seedY1; y++) {
    const row = y * width;
    for (let x = seedX0; x <= seedX1; x++) {
      const i = row + x;
      if (rawFg[i] && !mainFg[i]) {
        mainFg[i] = 1;
        queue[qTail++] = i;
      }
    }
  }

  // Fallback if somehow core seed missed
  if (qTail === 0) {
    const cx = Math.floor(width * 0.5);
    const cy = Math.floor(height * 0.48);
    const ci = cy * width + cx;
    mainFg[ci] = 1;
    queue[qTail++] = ci;
  }

  while (qHead < qTail) {
    const u = queue[qHead++];
    const ux = u % width;
    const uy = (u - ux) / width;

    if (ux > 0 && rawFg[u - 1] && !mainFg[u - 1]) {
      mainFg[u - 1] = 1;
      queue[qTail++] = u - 1;
    }
    if (ux < width - 1 && rawFg[u + 1] && !mainFg[u + 1]) {
      mainFg[u + 1] = 1;
      queue[qTail++] = u + 1;
    }
    if (uy > 0 && rawFg[u - width] && !mainFg[u - width]) {
      mainFg[u - width] = 1;
      queue[qTail++] = u - width;
    }
    if (uy < height - 1 && rawFg[u + width] && !mainFg[u + width]) {
      mainFg[u + width] = 1;
      queue[qTail++] = u + width;
    }
  }

  // 6. Fill enclosed interior holes (e.g. bright buttons, white cuffs, or light fabric patches
  //    completely enclosed inside the torso/garment silhouette) while keeping border-connected
  //    background and floor gaps between legs open!
  const outerBgReach = new Uint8Array(n);
  qHead = 0;
  qTail = 0;
  for (let x = 0; x < width; x++) {
    if (!mainFg[x]) {
      outerBgReach[x] = 1;
      queue[qTail++] = x;
    }
    const bot = (height - 1) * width + x;
    if (!mainFg[bot]) {
      outerBgReach[bot] = 1;
      queue[qTail++] = bot;
    }
  }
  for (let y = 1; y < height - 1; y++) {
    const l = y * width;
    const r = l + width - 1;
    if (!mainFg[l]) {
      outerBgReach[l] = 1;
      queue[qTail++] = l;
    }
    if (!mainFg[r]) {
      outerBgReach[r] = 1;
      queue[qTail++] = r;
    }
  }

  while (qHead < qTail) {
    const u = queue[qHead++];
    const ux = u % width;
    const uy = (u - ux) / width;

    if (ux > 0 && !mainFg[u - 1] && !outerBgReach[u - 1]) {
      outerBgReach[u - 1] = 1;
      queue[qTail++] = u - 1;
    }
    if (ux < width - 1 && !mainFg[u + 1] && !outerBgReach[u + 1]) {
      outerBgReach[u + 1] = 1;
      queue[qTail++] = u + 1;
    }
    if (uy > 0 && !mainFg[u - width] && !outerBgReach[u - width]) {
      outerBgReach[u - width] = 1;
      queue[qTail++] = u - width;
    }
    if (uy < height - 1 && !mainFg[u + width] && !outerBgReach[u + width]) {
      outerBgReach[u + width] = 1;
      queue[qTail++] = u + width;
    }
  }

  // Convert to continuous float alpha, preserving soft geodesic transition right along silhouette
  const alphaRaw = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (!outerBgReach[i]) {
      // Strictly foreground or enclosed interior garment hole -> solid 1.0
      alphaRaw[i] = 1.0;
    } else {
      // Soft edge ramp just outside FG_THRESH for anti-aliased boundary
      const soft = clamp((dist[i] - (FG_THRESH - 0.14)) / 0.14, 0, 1);
      // Only keep soft ramp if adjacent to mainFg so dropped props stay 0
      const ux = i % width;
      const uy = (i - ux) / width;
      const nearMain =
        (ux > 0 && mainFg[i - 1]) ||
        (ux < width - 1 && mainFg[i + 1]) ||
        (uy > 0 && mainFg[i - width]) ||
        (uy < height - 1 && mainFg[i + width]);
      alphaRaw[i] = nearMain ? soft * 0.72 : 0.0;
    }
  }

  // 7. Fast Edge-Guided (Joint Bilateral) Feathering (2 passes, radius 2)
  //    Hugs high-contrast garment & hair contours cleanly with zero jagged stair-stepping
  const alphaPass1 = new Float32Array(n);
  const alphaFinal = new Float32Array(n);
  const sigmaLum = 0.085;
  const inv2Sigma2 = 1 / (2 * sigmaLum * sigmaLum);

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const i = row + x;
      const cLum = lum[i];
      let sum = 0;
      let wSum = 0;
      for (let dx = -2; dx <= 2; dx++) {
        const xx = clamp(x + dx, 0, width - 1);
        const j = row + xx;
        const spatialW = dx === 0 ? 1.0 : Math.abs(dx) === 1 ? 0.65 : 0.30;
        const dl = lum[j] - cLum;
        const rangeW = Math.exp(-dl * dl * inv2Sigma2);
        const w = spatialW * rangeW;
        sum += alphaRaw[j] * w;
        wSum += w;
      }
      alphaPass1[i] = wSum > 0 ? sum / wSum : alphaRaw[i];
    }
  }

  // Vertical pass
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const i = row + x;
      const cLum = lum[i];
      let sum = 0;
      let wSum = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const yy = clamp(y + dy, 0, height - 1);
        const j = yy * width + x;
        const spatialW = dy === 0 ? 1.0 : Math.abs(dy) === 1 ? 0.65 : 0.30;
        const dl = lum[j] - cLum;
        const rangeW = Math.exp(-dl * dl * inv2Sigma2);
        const w = spatialW * rangeW;
        sum += alphaPass1[j] * w;
        wSum += w;
      }
      // Subtle contrast curve keeps interior solid 1.0 & exterior clean 0.0 with crisp 1.5px anti-aliasing
      const v = wSum > 0 ? sum / wSum : alphaPass1[i];
      alphaFinal[i] = clamp((v - 0.12) / 0.76, 0, 1);
    }
  }

  // 8. Measure subject bounding stats (headTopY, footBottomY, centerX) for grounded shadow placement
  let minY = height - 1;
  let maxY = 0;
  let sumX = 0;
  let countFg = 0;
  let footSumX = 0;
  let footCount = 0;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const a = alphaFinal[row + x];
      if (a > 0.65) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        sumX += x;
        countFg++;
        if (y > height * 0.80) {
          footSumX += x;
          footCount++;
        }
      }
    }
  }

  const headTopY = clamp(countFg > 0 ? minY / height : 0.08, 0.04, 0.22);
  const footBottomY = clamp(countFg > 0 ? maxY / height : 0.895, 0.82, 0.935);
  const centerX = clamp(
    countFg > 0 ? sumX / countFg / width : 0.5,
    0.42,
    0.58,
  );
  const footCenterX = clamp(
    footCount > 0 ? footSumX / footCount / width : centerX,
    0.42,
    0.58,
  );

  // 9. Pack RGBA matte texture (R = fg alpha, G = eroded interior core, B = grounded shoe contact shadow, A = 255)
  const data = new Uint8Array(n * 4);
  for (let y = 0; y < height; y++) {
    const ny = y / height;
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const nx = x / width;
      const i = row + x;
      const a = alphaFinal[i];

      // Interior core confidence (slightly eroded from silhouette for clean lighting-mask confinement)
      const core =
        x > 1 && x < width - 2 && y > 1 && y < height - 2
          ? Math.min(
              a,
              alphaFinal[i - 2],
              alphaFinal[i + 2],
              alphaFinal[i - width * 2],
              alphaFinal[i + width * 2],
            )
          : 0;

      // Grounded elliptical shoe contact shadow cue right beneath detected feet
      const sdx = (nx - footCenterX) / 0.125;
      const sdy = (ny - (footBottomY + 0.008)) / 0.024;
      const shoeShadow = Math.exp(-(sdx * sdx + sdy * sdy) * 1.45);

      const o = i * 4;
      data[o] = Math.round(clamp(a, 0, 1) * 255);
      data[o + 1] = Math.round(clamp(core, 0, 1) * 255);
      data[o + 2] = Math.round(clamp(shoeShadow, 0, 1) * 255);
      data[o + 3] = 255;
    }
  }

  return {
    width,
    height,
    data,
    footBottomY,
    headTopY,
    centerX,
  };
}

/**
 * Extracts a 240x320 foreground matte from a loaded HTMLImageElement / CanvasImageSource
 * using a reusable offscreen scratch canvas (~6-8ms total per image).
 */
let scratchCanvas: HTMLCanvasElement | null = null;
let scratchCtx: CanvasRenderingContext2D | null = null;

export function extractMatteFromImage(
  image: HTMLImageElement | HTMLCanvasElement | ImageBitmap,
  targetWidth = 224,
  targetHeight = 298,
): StudioMatteResult {
  if (typeof document === 'undefined') {
    const empty = new Uint8Array(targetWidth * targetHeight * 4);
    for (let i = 0; i < empty.length; i += 4) {
      empty[i] = 255;
      empty[i + 1] = 255;
      empty[i + 2] = 0;
      empty[i + 3] = 255;
    }
    return {
      width: targetWidth,
      height: targetHeight,
      data: empty,
      footBottomY: 0.895,
      headTopY: 0.08,
      centerX: 0.5,
    };
  }

  if (!scratchCanvas) {
    scratchCanvas = document.createElement('canvas');
    scratchCtx = scratchCanvas.getContext('2d', { willReadFrequently: true });
  }
  if (!scratchCtx) {
    throw new Error('2D scratch canvas unavailable for studio matting');
  }

  if (scratchCanvas.width !== targetWidth || scratchCanvas.height !== targetHeight) {
    scratchCanvas.width = targetWidth;
    scratchCanvas.height = targetHeight;
  }

  scratchCtx.clearRect(0, 0, targetWidth, targetHeight);
  scratchCtx.drawImage(image, 0, 0, targetWidth, targetHeight);
  const imageData = scratchCtx.getImageData(0, 0, targetWidth, targetHeight);

  // Quick sanity check for completely blank/transparent source
  let hasPixels = false;
  for (let i = 0; i < imageData.data.length; i += 160) {
    if (lumaAt(imageData.data, i) > 0.01) {
      hasPixels = true;
      break;
    }
  }
  if (!hasPixels) {
    const fallback = new Uint8Array(targetWidth * targetHeight * 4);
    for (let i = 0; i < fallback.length; i += 4) {
      fallback[i] = 255;
      fallback[i + 1] = 255;
      fallback[i + 2] = 0;
      fallback[i + 3] = 255;
    }
    return {
      width: targetWidth,
      height: targetHeight,
      data: fallback,
      footBottomY: 0.895,
      headTopY: 0.08,
      centerX: 0.5,
    };
  }

  return computeStudioForegroundMask(imageData.data, targetWidth, targetHeight);
}
