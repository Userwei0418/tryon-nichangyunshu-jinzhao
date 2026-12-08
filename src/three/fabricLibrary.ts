import * as THREE from 'three';
import type { FabricFinishId } from './garment3DSpecs';

interface FabricTextureBundle {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  detailMap?: THREE.CanvasTexture;
}

const bundleCache = new Map<string, FabricTextureBundle>();

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

function getFabricTextures(
  finish: FabricFinishId,
  maxAnisotropy: number,
): FabricTextureBundle {
  const key = `${finish}-${maxAnisotropy}`;
  const cached = bundleCache.get(key);
  if (cached) return cached;

  const size = 256;
  const [bumpCanvas, bCtx] = makeCanvas(size);
  const [roughCanvas, rCtx] = makeCanvas(size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, size, size);

  if (finish === 'wool') {
    // Diagonal worsted wool twill weave
    for (let y = 0; y < size; y += 2) {
      for (let x = 0; x < size; x += 2) {
        const diag = ((x + y) % 8) / 8;
        const grain = Math.sin(x * 0.45) * Math.cos(y * 0.37) * 14;
        const v = Math.max(40, Math.min(220, Math.round(118 + (diag > 0.5 ? 24 : -18) + grain)));
        bCtx.fillStyle = `rgb(${v},${v},${v})`;
        bCtx.fillRect(x, y, 2, 2);
      }
    }
    rCtx.fillStyle = '#d6d6d6';
    rCtx.fillRect(0, 0, size, size);
  } else if (finish === 'knit') {
    // Fine vertical merino rib knit
    for (let x = 0; x < size; x += 1) {
      const rib = Math.sin((x / size) * Math.PI * 36);
      const base = Math.round(128 + rib * 54);
      bCtx.fillStyle = `rgb(${base},${base},${base})`;
      bCtx.fillRect(x, 0, 1, size);
    }
    for (let y = 0; y < size; y += 6) {
      bCtx.fillStyle = 'rgba(0,0,0,0.12)';
      bCtx.fillRect(0, y, size, 2);
    }
    rCtx.fillStyle = '#e0e0e0';
    rCtx.fillRect(0, 0, size, size);
  } else if (finish === 'denim') {
    // Crisp 45-degree selvedge indigo denim twill
    for (let y = 0; y < size; y += 2) {
      for (let x = 0; x < size; x += 2) {
        const twill = ((x * 2 - y + size * 2) % 10) < 4 ? 26 : -18;
        const slub = Math.sin(y * 0.29 + x * 0.04) * 10;
        const v = Math.max(40, Math.min(230, Math.round(126 + twill + slub)));
        bCtx.fillStyle = `rgb(${v},${v},${v})`;
        bCtx.fillRect(x, y, 2, 2);
      }
    }
    rCtx.fillStyle = '#c4c4c4';
    rCtx.fillRect(0, 0, size, size);
  } else if (finish === 'silk' || finish === 'brocade') {
    // Ultra-fine satin silk weft + subtle woven cloud/bamboo damask for brocade
    for (let y = 0; y < size; y += 2) {
      const weft = Math.round(128 + Math.sin(y * 1.1) * 10);
      bCtx.fillStyle = `rgb(${weft},${weft},${weft})`;
      bCtx.fillRect(0, y, size, 2);
    }
    if (finish === 'brocade') {
      bCtx.strokeStyle = 'rgba(230,230,230,0.45)';
      bCtx.lineWidth = 2.5;
      rCtx.fillStyle = '#5c5c5c';
      rCtx.fillRect(0, 0, size, size);
      rCtx.strokeStyle = '#a0a0a0';
      rCtx.lineWidth = 3;
      for (let row = 0; row < 4; row += 1) {
        for (let col = 0; col < 4; col += 1) {
          const cx = col * 64 + (row % 2 ? 32 : 0) + 16;
          const cy = row * 64 + 32;
          bCtx.beginPath();
          bCtx.arc(cx, cy, 18, Math.PI * 0.15, Math.PI * 1.35);
          bCtx.stroke();
          bCtx.beginPath();
          bCtx.arc(cx + 14, cy - 6, 12, Math.PI * 0.9, Math.PI * 2.1);
          bCtx.stroke();

          rCtx.beginPath();
          rCtx.arc(cx, cy, 18, Math.PI * 0.15, Math.PI * 1.35);
          rCtx.stroke();
        }
      }
    } else {
      rCtx.fillStyle = '#525252';
      rCtx.fillRect(0, 0, size, size);
    }
  } else if (finish === 'velvet') {
    // Subtle organic velvet pile variation
    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        const pile = Math.sin(x * 0.21 + Math.cos(y * 0.19) * 2.4) * 20;
        const v = Math.round(128 + pile);
        bCtx.fillStyle = `rgb(${v},${v},${v})`;
        bCtx.fillRect(x, y, 4, 4);
      }
    }
    rCtx.fillStyle = '#d4d4d4';
    rCtx.fillRect(0, 0, size, size);
  } else if (finish === 'leather') {
    // Supple calfskin micro-pebble grain
    for (let i = 0; i < 650; i += 1) {
      const px = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      const py = (Math.sin(i * 78.233) * 43758.5453) % 1;
      const x = Math.abs(px) * size;
      const y = Math.abs(py) * size;
      const rad = 2 + (i % 3);
      bCtx.fillStyle = i % 2 === 0 ? 'rgba(175,175,175,0.35)' : 'rgba(90,90,90,0.35)';
      bCtx.beginPath();
      bCtx.arc(x, y, rad, 0, Math.PI * 2);
      bCtx.fill();
    }
    rCtx.fillStyle = '#686868';
    rCtx.fillRect(0, 0, size, size);
  } else {
    // Crisp poplin cotton cross-weave
    for (let y = 0; y < size; y += 4) {
      bCtx.fillStyle = 'rgba(160,160,160,0.35)';
      bCtx.fillRect(0, y, size, 1);
    }
    for (let x = 0; x < size; x += 4) {
      bCtx.fillStyle = 'rgba(105,105,105,0.35)';
      bCtx.fillRect(x, 0, 1, size);
    }
    rCtx.fillStyle = '#bebebe';
    rCtx.fillRect(0, 0, size, size);
  }

  const repeat = finish === 'brocade' ? 4 : finish === 'knit' ? 5 : 6;
  const bundle: FabricTextureBundle = {
    bumpMap: configureTexture(bumpCanvas, repeat, repeat, false, maxAnisotropy),
    roughnessMap: configureTexture(roughCanvas, repeat, repeat, false, maxAnisotropy),
  };
  bundleCache.set(key, bundle);
  return bundle;
}

export function createFabricMaterial(
  colorHex: string,
  finish: FabricFinishId,
  maxAnisotropy: number,
  doubleSided = true,
): THREE.MeshPhysicalMaterial {
  const { bumpMap, roughnessMap } = getFabricTextures(finish, maxAnisotropy);
  const baseColor = new THREE.Color(colorHex);
  const sheenTint = baseColor.clone().lerp(new THREE.Color('#ffffff'), finish === 'velvet' ? 0.28 : 0.14);

  const params: THREE.MeshPhysicalMaterialParameters = {
    color: baseColor,
    bumpMap,
    roughnessMap,
    side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    metalness: 0.0,
    roughness: 0.86,
    bumpScale: 0.0045,
    sheen: 0.18,
    sheenColor: sheenTint,
    sheenRoughness: 0.72,
    clearcoat: 0.01,
    clearcoatRoughness: 0.85,
    envMapIntensity: 0.34,
  };

  switch (finish) {
    case 'wool':
      params.roughness = 0.90;
      params.bumpScale = 0.006;
      params.sheen = 0.22;
      params.sheenRoughness = 0.78;
      params.clearcoat = 0.01;
      params.clearcoatRoughness = 0.9;
      params.envMapIntensity = 0.30;
      break;
    case 'knit':
      params.roughness = 0.94;
      params.bumpScale = 0.0085;
      params.sheen = 0.25;
      params.sheenRoughness = 0.82;
      params.clearcoat = 0.01;
      params.clearcoatRoughness = 0.92;
      params.envMapIntensity = 0.26;
      break;
    case 'denim':
      params.roughness = 0.84;
      params.bumpScale = 0.007;
      params.sheen = 0.14;
      params.sheenRoughness = 0.78;
      params.clearcoat = 0.01;
      params.clearcoatRoughness = 0.88;
      params.envMapIntensity = 0.36;
      break;
    case 'silk':
      params.roughness = 0.38;
      params.bumpScale = 0.0018;
      params.sheen = 0.62;
      params.sheenRoughness = 0.38;
      params.clearcoat = 0.16;
      params.clearcoatRoughness = 0.42;
      params.envMapIntensity = 0.62;
      break;
    case 'brocade':
      params.roughness = 0.46;
      params.bumpScale = 0.005;
      params.sheen = 0.68;
      params.sheenRoughness = 0.42;
      params.clearcoat = 0.14;
      params.clearcoatRoughness = 0.44;
      params.envMapIntensity = 0.56;
      break;
    case 'velvet':
      params.roughness = 0.86;
      params.bumpScale = 0.0032;
      params.sheen = 0.85;
      params.sheenRoughness = 0.38;
      params.clearcoat = 0.01;
      params.clearcoatRoughness = 0.85;
      params.envMapIntensity = 0.46;
      break;
    case 'leather':
      params.roughness = 0.38;
      params.bumpScale = 0.0034;
      params.clearcoat = 0.32;
      params.clearcoatRoughness = 0.34;
      params.sheen = 0.08;
      params.envMapIntensity = 0.68;
      break;
    case 'cotton':
    default:
      params.roughness = 0.82;
      params.bumpScale = 0.0038;
      params.sheen = 0.15;
      params.clearcoat = 0.01;
      params.clearcoatRoughness = 0.9;
      params.envMapIntensity = 0.32;
      break;
  }

  return new THREE.MeshPhysicalMaterial(params);
}

export function createAccentHardwareMaterial(
  colorHex: string,
  metallic = true,
): THREE.MeshPhysicalMaterial {
  if (metallic) {
    return new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(colorHex),
      metalness: 0.86,
      roughness: 0.22,
      clearcoat: 0.3,
      envMapIntensity: 1.15,
    });
  }
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    metalness: 0.08,
    roughness: 0.38,
    clearcoat: 0.35,
    envMapIntensity: 0.85,
  });
}

export function createTravertineTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const [cCanvas, cCtx] = makeCanvas(size);
  const [bCanvas, bCtx] = makeCanvas(size);

  cCtx.fillStyle = '#E5DFD5';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    const wave = Math.sin(y * 0.08) * 6 + Math.sin(y * 0.23) * 3;
    const tone = Math.round(224 + wave);
    cCtx.fillStyle = `rgb(${tone}, ${tone - 5}, ${tone - 14})`;
    cCtx.fillRect(0, y, size, 2);

    const bv = Math.round(128 + wave * 3);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(0, y, size, 2);
  }
  for (let i = 0; i < 180; i += 1) {
    const x = (i * 53) % size;
    const y = (i * 29) % size;
    const w = 10 + (i % 24);
    cCtx.fillStyle = i % 2 === 0 ? 'rgba(182,172,158,0.22)' : 'rgba(246,242,235,0.25)';
    cCtx.fillRect(x, y, w, 2);
    bCtx.fillStyle = 'rgba(95,95,95,0.28)';
    bCtx.fillRect(x, y, w, 2);
  }

  return {
    map: configureTexture(cCanvas, 2, 2, true, maxAnisotropy),
    bumpMap: configureTexture(bCanvas, 2, 2, false, maxAnisotropy),
  };
}

export function createSoftContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(20, 18, 16, 0.42)');
  grad.addColorStop(0.5, 'rgba(20, 18, 16, 0.16)');
  grad.addColorStop(1, 'rgba(20, 18, 16, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
