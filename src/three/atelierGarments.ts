import * as THREE from 'three';
import type { Garment } from '../types/wardrobe';
import {
  resolveGarment3DSpec,
  sampleTorsoPoint,
  type Garment3DSpec,
} from './garment3DSpecs';
import {
  createAccentHardwareMaterial,
  createFabricMaterial,
} from './fabricLibrary';
import {
  ARM_CURVES,
  buildLoftedLimbGeometry,
  LEG_CURVES,
  snapshotBasePositions,
} from './atelierMannequin';

interface LoftShellOptions {
  yBottom: number;
  yTop: number;
  radialOffset: number;
  rings?: number;
  segments?: number;
  /** Extra outward flare at hem (0..1 v goes bottom->top) */
  flareAt?: (v: number, theta: number) => { fx: number; fz: number; rExtra?: number };
  /** Front opening angular half-gap in radians around theta = PI/2 (+Z front) */
  frontGapAt?: (v: number) => number;
  /** High slit cutout on sides (e.g. Qipao) */
  sideSlitHeight?: number;
}

/**
 * Builds a tailored 3D garment shell conforming to the mannequin's anatomical cross-section,
 * supporting open-front coats/blazers/cardigans, knife pleats, MaMian aprons, and flared hems.
 */
function buildTailoredShellGeometry(opts: LoftShellOptions): THREE.BufferGeometry {
  const rings = opts.rings ?? 32;
  const segments = opts.segments ?? 48;
  const isOpen = Boolean(opts.frontGapAt);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= rings; i += 1) {
    const v = i / rings; // 0 = bottom hem, 1 = top neckline/waistband
    const y = opts.yBottom + (opts.yTop - opts.yBottom) * v;
    const gap = opts.frontGapAt ? opts.frontGapAt(v) : 0;

    // If open front, sweep from (PI/2 + gap) around the back to (5*PI/2 - gap)
    const startTheta = isOpen ? Math.PI * 0.5 + gap : 0;
    const sweep = isOpen ? Math.PI * 2 - gap * 2 : Math.PI * 2;

    for (let j = 0; j <= segments; j += 1) {
      const u = j / segments;
      const theta = startTheta + u * sweep;

      // Below pelvis (y < 0.78), keep cross-section anchored to hip width plus flare
      const sampleY = Math.max(0.77, y);
      const flare = opts.flareAt ? opts.flareAt(v, theta) : { fx: 0, fz: 0, rExtra: 0 };
      const rOff = opts.radialOffset + (flare.rExtra ?? 0);
      const p = sampleTorsoPoint(sampleY, theta, rOff, flare.fx, flare.fz);

      positions.push(p.x, y, p.z);
      uvs.push(u * 2.2, v * 2.2);
    }
  }

  const stride = segments + 1;
  for (let i = 0; i < rings; i += 1) {
    for (let j = 0; j < segments; j += 1) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds sculpted left + right sleeves matching the mannequin arm posture with custom length & looseness.
 */
function addSleevesToGroup(
  group: THREE.Group,
  mat: THREE.Material,
  lengthFraction: number, // 0.3..1.0
  radialExtra: number,
  cuffFlare = 0.0,
): void {
  const baseArmRadii = [0.056, 0.047, 0.040, 0.033, 0.030];
  const radii = baseArmRadii.map((r, idx) => r + radialExtra + (idx === 4 ? cuffFlare : 0));

  (['left', 'right'] as const).forEach((side) => {
    const fullCurve = new THREE.CatmullRomCurve3(ARM_CURVES[side]);
    const sampled: THREE.Vector3[] = [];
    const steps = 6;
    for (let i = 0; i <= steps; i += 1) {
      const t = (i / steps) * Math.min(1, Math.max(0.24, lengthFraction));
      sampled.push(fullCurve.getPointAt(t));
    }
    const sleeveRadii = sampled.map((_, idx) => {
      const t = (idx / steps) * lengthFraction;
      const rIdx = Math.min(radii.length - 2, Math.floor(t * (radii.length - 1)));
      const frac = t * (radii.length - 1) - rIdx;
      return radii[rIdx] + (radii[rIdx + 1] - radii[rIdx]) * frac;
    });
    const sleeveGeo = buildLoftedLimbGeometry(sampled, sleeveRadii, 18, 20, 0.98);
    const sleeveMesh = new THREE.Mesh(sleeveGeo, mat);
    sleeveMesh.castShadow = true;
    sleeveMesh.receiveShadow = true;
    group.add(sleeveMesh);

    // Tailored shoulder cap seam
    const sign = side === 'left' ? -1 : 1;
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.056 + radialExtra, 16, 14),
      mat,
    );
    cap.position.set(sign * 0.168, 1.372, -0.008);
    cap.scale.set(1.08, 0.92, 0.95);
    cap.castShadow = true;
    group.add(cap);
  });
}

/**
 * Adds authentic sculpted Chinese frog clasps (盘扣) along center front or diagonal placket.
 */
function addPankouButtons(
  group: THREE.Group,
  goldMat: THREE.Material,
  ys: number[],
  radialOffset: number,
  diagonalOffset = false,
): void {
  ys.forEach((y, idx) => {
    const theta = diagonalOffset ? Math.PI * 0.5 - 0.18 - idx * 0.055 : Math.PI * 0.5;
    const p = sampleTorsoPoint(y, theta, radialOffset + 0.005);

    const clasp = new THREE.Group();
    clasp.position.set(p.x, p.y, p.z);
    clasp.rotation.y = Math.PI * 0.5 - theta;

    // Horizontal silk/gold cord bar
    const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.0032, 0.032, 4, 8), goldMat);
    bar.rotation.z = Math.PI / 2;
    clasp.add(bar);

    // Central knot bead
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 10, 10), goldMat);
    knot.position.set(0, 0, 0.003);
    clasp.add(knot);

    // Side decorative loops
    [-0.015, 0.015].forEach((ox) => {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.0055, 0.0018, 6, 12), goldMat);
      loop.position.set(ox, 0, 0.0015);
      clasp.add(loop);
    });

    group.add(clasp);
  });
}

/**
 * Adds tailored 3D notched lapels on open-front coats and architectural blazers.
 */
function addNotchedLapels(
  group: THREE.Group,
  mat: THREE.Material,
  yWaist: number,
  yShoulder: number,
  radialOffset: number,
  lapelWidth = 0.044,
): void {
  ([-1, 1] as const).forEach((sign) => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(sign * lapelWidth * 0.85, (yShoulder - yWaist) * 0.58);
    shape.lineTo(sign * lapelWidth * 0.55, (yShoulder - yWaist) * 0.68);
    shape.lineTo(sign * lapelWidth * 1.02, (yShoulder - yWaist) * 0.78);
    shape.lineTo(sign * lapelWidth * 0.35, yShoulder - yWaist);
    shape.lineTo(0, yShoulder - yWaist - 0.015);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.006,
      bevelEnabled: true,
      bevelThickness: 0.0025,
      bevelSize: 0.002,
      bevelSegments: 2,
    });

    const midY = (yWaist + yShoulder) * 0.5;
    // sign = -1 is left (-X, theta > PI/2); sign = +1 is right (+X, theta < PI/2)
    const theta = Math.PI * 0.5 - sign * 0.30;
    const anchor = sampleTorsoPoint(midY, theta, radialOffset + 0.001);
    geo.rotateY(-sign * 0.36);
    geo.translate(anchor.x, yWaist, anchor.z - 0.008);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  });

  // Back stand collar wrap around neck
  const collarGeo = buildTailoredShellGeometry({
    yBottom: 1.405,
    yTop: 1.465,
    radialOffset: radialOffset + 0.004,
    rings: 8,
    segments: 28,
    frontGapAt: () => 0.42,
    flareAt: (v) => ({ fx: v * 0.01, fz: v * 0.008 }),
  });
  const collarMesh = new THREE.Mesh(collarGeo, mat);
  collarMesh.castShadow = true;
  group.add(collarMesh);
}

/**
 * Adds sculpted trousers (wide-leg selvedge denim or single-pleat tailored wool trousers).
 */
function buildTrousersGroup(
  spec: Garment3DSpec,
  mat: THREE.Material,
  hardwareMat: THREE.Material,
  isWide: boolean,
): THREE.Group {
  const group = new THREE.Group();

  // High-waisted pelvic hip yoke (0.81..1.075m)
  const hipShell = buildTailoredShellGeometry({
    yBottom: 0.81,
    yTop: 1.075,
    radialOffset: spec.radialOffset,
    rings: 14,
    segments: 40,
    flareAt: (v) => {
      const lower = 1 - v;
      return {
        fx: isWide ? lower * 0.022 : lower * 0.012,
        fz: isWide ? lower * 0.016 : lower * 0.01,
      };
    },
  });
  const hipMesh = new THREE.Mesh(hipShell, mat);
  hipMesh.castShadow = true;
  hipMesh.receiveShadow = true;
  group.add(hipMesh);

  // Sculpted waistband trim
  const waistBand = buildTailoredShellGeometry({
    yBottom: 1.045,
    yTop: 1.08,
    radialOffset: spec.radialOffset + 0.0035,
    rings: 4,
    segments: 38,
  });
  group.add(new THREE.Mesh(waistBand, mat));

  // Front brass/horn top button
  const btnP = sampleTorsoPoint(1.062, Math.PI * 0.5, spec.radialOffset + 0.006);
  const topBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.004, 14), hardwareMat);
  topBtn.rotation.x = Math.PI / 2;
  topBtn.position.set(btnP.x, btnP.y, btnP.z);
  group.add(topBtn);

  // Tailored crotch saddle bridge ensuring zero pelvis peek-through between legs
  const crotchGeo = new THREE.SphereGeometry(0.112, 22, 16);
  crotchGeo.scale(1.12, 0.68, 0.88);
  crotchGeo.translate(0, 0.822, -0.004);
  const crotchMesh = new THREE.Mesh(crotchGeo, mat);
  crotchMesh.castShadow = true;
  crotchMesh.receiveShadow = true;
  group.add(crotchMesh);

  // Individual sculpted left & right trouser legs from upper crotch (0.855) to ankle hem (0.072)
  const wideRadii = [0.114, 0.106, 0.103, 0.105, 0.109];
  const tailoredRadii = [0.108, 0.094, 0.083, 0.076, 0.074];
  const legRadii = isWide ? wideRadii : tailoredRadii;

  (['left', 'right'] as const).forEach((side) => {
    const pts = LEG_CURVES[side].map((v, i) =>
      new THREE.Vector3(
        v.x * (isWide ? 1.06 : 1.02),
        i === 0 ? 0.855 : i === 4 ? 0.072 : v.y,
        v.z,
      ),
    );
    const legGeo = buildLoftedLimbGeometry(pts, legRadii, 24, 24, isWide ? 1.02 : 1.08);
    // Add crisp tailored vertical front crease on tailored wool trousers
    if (!isWide) {
      const pos = legGeo.attributes.position;
      for (let i = 0; i < pos.count; i += 1) {
        const px = pos.getX(i);
        const pz = pos.getZ(i);
        const legCenterX = side === 'left' ? -0.086 : 0.086;
        if (pz > 0.03) {
          const ridge = Math.exp(-Math.pow((px - legCenterX) / 0.016, 2));
          pos.setZ(i, pz + ridge * 0.009);
        }
      }
      legGeo.computeVertexNormals();
    }
    const legMesh = new THREE.Mesh(legGeo, mat);
    legMesh.castShadow = true;
    legMesh.receiveShadow = true;
    group.add(legMesh);
  });

  return group;
}

/**
 * Builds sculpted 3D footwear pairs planted flush at y = 0.
 */
function buildFootwearGroup(
  spec: Garment3DSpec,
  mat: THREE.Material,
  soleMat: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();

  ([-1, 1] as const).forEach((sign) => {
    const cx = sign * 0.078;
    const shoe = new THREE.Group();

    // Outsole planted flush on ground (y = 0 .. 0.018)
    const soleH = spec.archetype === 'shoes-sneakers' ? 0.024 : 0.016;
    const soleGeo = new THREE.CapsuleGeometry(0.038, 0.145, 8, 16);
    soleGeo.rotateX(Math.PI / 2);
    soleGeo.scale(1.0, 0.42, 1.0);
    soleGeo.translate(cx, soleH * 0.5, 0.052);
    const soleMesh = new THREE.Mesh(soleGeo, soleMat);
    soleMesh.castShadow = true;
    soleMesh.receiveShadow = true;
    shoe.add(soleMesh);

    // Architectural block heel on boots & loafers
    if (spec.archetype !== 'shoes-sneakers') {
      const heelH = spec.archetype === 'shoes-boots' ? 0.038 : 0.022;
      const heelGeo = new THREE.BoxGeometry(0.054, heelH, 0.056);
      heelGeo.translate(cx, heelH * 0.5, -0.008);
      const heelMesh = new THREE.Mesh(heelGeo, soleMat);
      heelMesh.castShadow = true;
      shoe.add(heelMesh);
    }

    // Sculpted upper vamp
    const vampGeo = new THREE.CapsuleGeometry(0.036, 0.132, 10, 16);
    vampGeo.rotateX(Math.PI / 2);
    vampGeo.scale(0.98, 0.78, 1.0);
    vampGeo.translate(cx, soleH + 0.018, 0.05);
    const vampMesh = new THREE.Mesh(vampGeo, mat);
    vampMesh.castShadow = true;
    vampMesh.receiveShadow = true;
    shoe.add(vampMesh);

    if (spec.archetype === 'shoes-boots') {
      // Chelsea ankle shaft wrapping ankle cleanly
      const shaftGeo = new THREE.CylinderGeometry(0.044, 0.041, 0.145, 18);
      shaftGeo.translate(cx, 0.105, 0.0);
      const shaftMesh = new THREE.Mesh(shaftGeo, mat);
      shaftMesh.castShadow = true;
      shoe.add(shaftMesh);
    } else if (spec.archetype === 'shoes-loafers') {
      // Penny loafer saddle keeper strap
      const strapGeo = new THREE.TorusGeometry(0.035, 0.005, 6, 16, Math.PI);
      strapGeo.translate(cx, soleH + 0.032, 0.068);
      shoe.add(new THREE.Mesh(strapGeo, soleMat));
    } else {
      // Minimalist sneaker collar padding + tongue
      const collarGeo = new THREE.TorusGeometry(0.038, 0.008, 8, 18);
      collarGeo.rotateX(Math.PI / 2);
      collarGeo.translate(cx, soleH + 0.044, 0.006);
      shoe.add(new THREE.Mesh(collarGeo, mat));
    }

    group.add(shoe);
  });

  return group;
}

/**
 * Builds a complete, multi-part, PBR-shaded 3D garment assembly for ANY wardrobe item.
 */
export function build3DGarmentAssembly(
  garment: Garment,
  maxAnisotropy: number,
): { group: THREE.Group; spec: Garment3DSpec; dispose: () => void } {
  const spec = resolveGarment3DSpec(garment);
  const group = new THREE.Group();
  group.name = `garment-${garment.id}`;
  group.userData.garmentId = garment.id;
  group.userData.category = garment.category;
  group.userData.layerOrder = spec.layerOrder;

  const mainMat = createFabricMaterial(spec.colorHex, spec.finish, maxAnisotropy, true);
  const accentMetallic =
    spec.hasPankou || spec.hasGoldHem || spec.archetype === 'jacket-moto' || spec.archetype === 'trousers-wide';
  const accentMat = createAccentHardwareMaterial(spec.accentHex, accentMetallic);
  const ownedMaterials: THREE.Material[] = [mainMat, accentMat];

  switch (spec.archetype) {
    // ── OUTERWEAR ─────────────────────────────────────────────────────────────
    case 'coat-long': {
      const coatShell = buildTailoredShellGeometry({
        yBottom: 0.36,
        yTop: 1.42,
        radialOffset: spec.radialOffset,
        rings: 36,
        segments: 50,
        frontGapAt: (v) => 0.14 + Math.max(0, v - 0.55) * 0.42,
        flareAt: (v) => {
          const lower = Math.max(0, 1 - v * 1.45);
          return { fx: lower * 0.085, fz: lower * 0.075 };
        },
      });
      const coatMesh = new THREE.Mesh(coatShell, mainMat);
      coatMesh.castShadow = true;
      coatMesh.receiveShadow = true;
      group.add(coatMesh);

      addSleevesToGroup(group, mainMat, 1.0, 0.022, 0.01);
      addNotchedLapels(group, mainMat, 1.02, 1.41, spec.radialOffset, 0.052);

      // 6 double-breasted horn buttons
      [1.16, 1.03, 0.90].forEach((by) => {
        ([-0.24, 0.24] as const).forEach((dt) => {
          const bp = sampleTorsoPoint(by, Math.PI * 0.5 + dt, spec.radialOffset + 0.008);
          const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.004, 14), accentMat);
          btn.rotation.x = Math.PI / 2;
          btn.position.set(bp.x, bp.y, bp.z);
          group.add(btn);
        });
      });
      break;
    }

    case 'trench-belted': {
      const trenchShell = buildTailoredShellGeometry({
        yBottom: 0.34,
        yTop: 1.425,
        radialOffset: spec.radialOffset,
        rings: 36,
        segments: 50,
        frontGapAt: (v) => (v > 0.72 ? (v - 0.72) * 1.05 : 0.04),
        flareAt: (v) => {
          const skirtPart = Math.max(0, 0.65 - v) / 0.65;
          const waistPinch = Math.exp(-Math.pow((v - 0.66) / 0.09, 2)) * -0.012;
          return { fx: skirtPart * 0.095 + waistPinch, fz: skirtPart * 0.085 + waistPinch };
        },
      });
      const trenchMesh = new THREE.Mesh(trenchShell, mainMat);
      trenchMesh.castShadow = true;
      trenchMesh.receiveShadow = true;
      group.add(trenchMesh);

      addSleevesToGroup(group, mainMat, 1.0, 0.022, 0.008);
      addNotchedLapels(group, mainMat, 1.14, 1.42, spec.radialOffset, 0.048);

      // Storm cape yoke flap across upper chest/shoulders
      const stormFlap = buildTailoredShellGeometry({
        yBottom: 1.24,
        yTop: 1.41,
        radialOffset: spec.radialOffset + 0.012,
        rings: 10,
        segments: 34,
        frontGapAt: () => 0.14,
      });
      const flapMesh = new THREE.Mesh(stormFlap, mainMat);
      flapMesh.castShadow = true;
      group.add(flapMesh);

      // Sculpted tied waist belt + metallic buckle + hanging belt ends
      const beltShell = buildTailoredShellGeometry({
        yBottom: 1.035,
        yTop: 1.08,
        radialOffset: spec.radialOffset + 0.009,
        rings: 4,
        segments: 40,
      });
      group.add(new THREE.Mesh(beltShell, mainMat));

      const buckleP = sampleTorsoPoint(1.058, Math.PI * 0.5, spec.radialOffset + 0.015);
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.048, 0.008), accentMat);
      buckle.position.set(buckleP.x, buckleP.y, buckleP.z);
      group.add(buckle);

      // Hanging sash tail on left hip
      const tailGeo = new THREE.BoxGeometry(0.036, 0.24, 0.006);
      tailGeo.rotateZ(0.12);
      tailGeo.translate(buckleP.x - 0.048, 0.93, buckleP.z + 0.01);
      group.add(new THREE.Mesh(tailGeo, mainMat));
      break;
    }

    case 'blazer-tailored': {
      const blazerShell = buildTailoredShellGeometry({
        yBottom: 0.78,
        yTop: 1.42,
        radialOffset: spec.radialOffset,
        rings: 28,
        segments: 46,
        frontGapAt: (v) => 0.10 + Math.max(0, v - 0.42) * 0.56,
        flareAt: (v) => {
          const shoulderStruct = Math.exp(-Math.pow((v - 0.94) / 0.12, 2)) * 0.018;
          const hipPeplum = Math.max(0, 0.35 - v) * 0.055;
          return { fx: shoulderStruct + hipPeplum, fz: hipPeplum * 0.7 };
        },
      });
      const blazerMesh = new THREE.Mesh(blazerShell, mainMat);
      blazerMesh.castShadow = true;
      blazerMesh.receiveShadow = true;
      group.add(blazerMesh);

      addSleevesToGroup(group, mainMat, 0.96, 0.018, 0.0);
      addNotchedLapels(group, mainMat, 1.04, 1.41, spec.radialOffset, 0.046);

      // Tailored jetted pocket flaps on both hips
      ([-0.42, 0.42] as const).forEach((dt) => {
        const pp = sampleTorsoPoint(0.92, Math.PI * 0.5 + dt, spec.radialOffset + 0.008);
        const flap = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.022, 0.006), mainMat);
        flap.position.set(pp.x, pp.y, pp.z);
        flap.rotation.y = -dt;
        group.add(flap);
      });
      break;
    }

    case 'jacket-moto': {
      const motoShell = buildTailoredShellGeometry({
        yBottom: 0.94,
        yTop: 1.415,
        radialOffset: spec.radialOffset,
        rings: 24,
        segments: 44,
        frontGapAt: (v) => (v > 0.76 ? (v - 0.76) * 0.85 : 0.02),
      });
      const motoMesh = new THREE.Mesh(motoShell, mainMat);
      motoMesh.castShadow = true;
      motoMesh.receiveShadow = true;
      group.add(motoMesh);

      addSleevesToGroup(group, mainMat, 0.98, 0.017, 0.0);

      // Stand moto collar + metallic center-front asymmetrical zip track
      const collar = buildTailoredShellGeometry({
        yBottom: 1.41,
        yTop: 1.465,
        radialOffset: spec.radialOffset + 0.003,
        rings: 6,
        segments: 30,
        frontGapAt: () => 0.22,
      });
      group.add(new THREE.Mesh(collar, mainMat));

      const zipPts: THREE.Vector3[] = [];
      for (let k = 0; k <= 8; k += 1) {
        const y = 0.95 + (k / 8) * 0.45;
        const p = sampleTorsoPoint(y, Math.PI * 0.5 - 0.06, spec.radialOffset + 0.005);
        zipPts.push(new THREE.Vector3(p.x, p.y, p.z));
      }
      const zipGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(zipPts), 16, 0.0035, 6, false);
      group.add(new THREE.Mesh(zipGeo, accentMat));
      break;
    }

    case 'cardigan-open': {
      const cardiShell = buildTailoredShellGeometry({
        yBottom: 0.85,
        yTop: 1.415,
        radialOffset: spec.radialOffset,
        rings: 26,
        segments: 44,
        frontGapAt: (v) => 0.14 + Math.max(0, v - 0.52) * 0.52,
        flareAt: (v) => ({ fx: (1 - v) * 0.015, fz: (1 - v) * 0.012 }),
      });
      const cardiMesh = new THREE.Mesh(cardiShell, mainMat);
      cardiMesh.castShadow = true;
      cardiMesh.receiveShadow = true;
      group.add(cardiMesh);
      addSleevesToGroup(group, mainMat, 0.96, 0.018, -0.004);
      break;
    }

    case 'vest-pankou': {
      // Sleeveless emerald velvet Neo-Chinese waistcoat with pointed front hem & 3 gold pankou clasps
      const vestShell = buildTailoredShellGeometry({
        yBottom: 0.955,
        yTop: 1.42,
        radialOffset: spec.radialOffset,
        rings: 26,
        segments: 44,
        flareAt: (v) => {
          // Gentle peplum flare over lower 40% so vest glides crisply over skirts & trousers
          const lower = Math.max(0, 0.42 - v) / 0.42;
          return { fx: lower * 0.018, fz: lower * 0.016 };
        },
      });
      const vestMesh = new THREE.Mesh(vestShell, mainMat);
      vestMesh.castShadow = true;
      vestMesh.receiveShadow = true;
      group.add(vestMesh);

      // Stand velvet mandarin collar
      const standCollar = buildTailoredShellGeometry({
        yBottom: 1.415,
        yTop: 1.472,
        radialOffset: spec.radialOffset + 0.002,
        rings: 6,
        segments: 30,
        frontGapAt: () => 0.16,
      });
      group.add(new THREE.Mesh(standCollar, mainMat));

      // Gold piping edge down center front + 3 ornate gold pankou clasps
      addPankouButtons(group, accentMat, [1.26, 1.15, 1.045], spec.radialOffset, false);
      break;
    }

    // ── TOPS / INNERWEAR ──────────────────────────────────────────────────────
    case 'knit-turtleneck': {
      const topShell = buildTailoredShellGeometry({
        yBottom: 0.96,
        yTop: 1.43,
        radialOffset: spec.radialOffset,
        rings: 24,
        segments: 40,
      });
      const topMesh = new THREE.Mesh(topShell, mainMat);
      topMesh.castShadow = true;
      topMesh.receiveShadow = true;
      group.add(topMesh);

      // Cozy ribbed turtleneck collar wrapping neck
      const neckShell = buildTailoredShellGeometry({
        yBottom: 1.425,
        yTop: 1.505,
        radialOffset: spec.radialOffset + 0.005,
        rings: 8,
        segments: 30,
      });
      group.add(new THREE.Mesh(neckShell, mainMat));
      addSleevesToGroup(group, mainMat, 0.96, 0.009, -0.002);
      break;
    }

    case 'shirt-poplin': {
      const shirtShell = buildTailoredShellGeometry({
        yBottom: 0.95,
        yTop: 1.43,
        radialOffset: spec.radialOffset,
        rings: 24,
        segments: 40,
      });
      const shirtMesh = new THREE.Mesh(shirtShell, mainMat);
      shirtMesh.castShadow = true;
      shirtMesh.receiveShadow = true;
      group.add(shirtMesh);

      // Pointed crisp poplin shirt collar
      const collar = buildTailoredShellGeometry({
        yBottom: 1.425,
        yTop: 1.475,
        radialOffset: spec.radialOffset + 0.005,
        rings: 6,
        segments: 30,
        frontGapAt: () => 0.24,
        flareAt: (v) => ({ fx: v * 0.008, fz: v * 0.008 }),
      });
      group.add(new THREE.Mesh(collar, mainMat));
      addSleevesToGroup(group, mainMat, 0.96, 0.011, 0.0);
      break;
    }

    case 'blouse-bow': {
      const blouseShell = buildTailoredShellGeometry({
        yBottom: 0.96,
        yTop: 1.43,
        radialOffset: spec.radialOffset,
        rings: 24,
        segments: 42,
      });
      const blouseMesh = new THREE.Mesh(blouseShell, mainMat);
      blouseMesh.castShadow = true;
      blouseMesh.receiveShadow = true;
      group.add(blouseMesh);
      addSleevesToGroup(group, mainMat, 0.96, 0.012, 0.006);

      // Sculpted silk pussy-bow scarf & cascading twin ribbons at collarbone
      const bowNeck = buildTailoredShellGeometry({
        yBottom: 1.425,
        yTop: 1.472,
        radialOffset: spec.radialOffset + 0.005,
        rings: 6,
        segments: 28,
      });
      group.add(new THREE.Mesh(bowNeck, mainMat));

      const knotP = sampleTorsoPoint(1.425, Math.PI * 0.5, spec.radialOffset + 0.012);
      const bowKnot = new THREE.Mesh(new THREE.SphereGeometry(0.017, 14, 12), mainMat);
      bowKnot.position.set(knotP.x, knotP.y, knotP.z);
      group.add(bowKnot);

      ([-1, 1] as const).forEach((sign) => {
        // Bow loop wing
        const wing = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 12), mainMat);
        wing.scale.set(1.55, 0.72, 0.48);
        wing.position.set(knotP.x + sign * 0.036, knotP.y - 0.006, knotP.z + 0.005);
        wing.rotation.z = -sign * 0.25;
        group.add(wing);

        // Flowing ribbon drape down chest
        const ribbonCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(knotP.x + sign * 0.01, knotP.y - 0.01, knotP.z + 0.006),
          new THREE.Vector3(knotP.x + sign * 0.024, knotP.y - 0.09, knotP.z + 0.044),
          new THREE.Vector3(knotP.x + sign * 0.032, knotP.y - 0.19, knotP.z + 0.056),
        ]);
        const ribbon = new THREE.Mesh(new THREE.TubeGeometry(ribbonCurve, 16, 0.011, 8, false), mainMat);
        ribbon.scale.set(1.2, 1.0, 0.35);
        group.add(ribbon);
      });
      break;
    }

    case 'tee-crew': {
      const teeShell = buildTailoredShellGeometry({
        yBottom: 0.96,
        yTop: 1.42,
        radialOffset: spec.radialOffset,
        rings: 20,
        segments: 38,
      });
      const teeMesh = new THREE.Mesh(teeShell, mainMat);
      teeMesh.castShadow = true;
      teeMesh.receiveShadow = true;
      group.add(teeMesh);
      addSleevesToGroup(group, mainMat, 0.35, 0.013, 0.006);
      break;
    }

    case 'top-pankou': {
      // Cropped architectural Mandarin-collar silk short jacket with 4 diagonal pankou frog buttons
      const pankouShell = buildTailoredShellGeometry({
        yBottom: 1.015,
        yTop: 1.43,
        radialOffset: spec.radialOffset,
        rings: 24,
        segments: 44,
        flareAt: (v) => ({ fx: (1 - v) * 0.016, fz: (1 - v) * 0.014 }),
      });
      const pankouMesh = new THREE.Mesh(pankouShell, mainMat);
      pankouMesh.castShadow = true;
      pankouMesh.receiveShadow = true;
      group.add(pankouMesh);

      const mandarinCollar = buildTailoredShellGeometry({
        yBottom: 1.425,
        yTop: 1.482,
        radialOffset: spec.radialOffset + 0.003,
        rings: 6,
        segments: 32,
      });
      group.add(new THREE.Mesh(mandarinCollar, mainMat));
      addSleevesToGroup(group, mainMat, 0.72, 0.016, 0.012);
      addPankouButtons(group, accentMat, [1.38, 1.29, 1.19, 1.09], spec.radialOffset, true);
      break;
    }

    // ── BOTTOMS ───────────────────────────────────────────────────────────────
    case 'trousers-wide':
      group.add(buildTrousersGroup(spec, mainMat, accentMat, true));
      break;

    case 'trousers-tailored':
      group.add(buildTrousersGroup(spec, mainMat, accentMat, false));
      break;

    case 'skirt-pleated': {
      // True 3D knife-pleated midi skirt with smooth upper waistband tuck under vests/blazers
      const pleatedShell = buildTailoredShellGeometry({
        yBottom: 0.30,
        yTop: 1.075,
        radialOffset: spec.radialOffset,
        rings: 30,
        segments: 96,
        flareAt: (v, theta) => {
          // Keep top 16% sleek at waistband so outerwear hems sit cleanly over it
          const pleatMask = Math.max(0, Math.min(1, (0.88 - v) / 0.24));
          const drop = Math.max(0, 0.90 - v) / 0.90;
          const flare = Math.pow(drop, 1.2) * 0.145;
          const pleatAmp = pleatMask * (0.005 + drop * 0.015);
          const pleat = Math.sin(theta * 36) * pleatAmp;
          return { fx: flare, fz: flare * 1.02, rExtra: pleat };
        },
      });
      const skirtMesh = new THREE.Mesh(pleatedShell, mainMat);
      skirtMesh.castShadow = true;
      skirtMesh.receiveShadow = true;
      group.add(skirtMesh);

      const band = buildTailoredShellGeometry({
        yBottom: 1.048,
        yTop: 1.078,
        radialOffset: spec.radialOffset + 0.002,
        rings: 4,
        segments: 40,
      });
      group.add(new THREE.Mesh(band, mainMat));
      break;
    }

    case 'skirt-mamian': {
      // Authentic Ming-dynasty MaMian Skirt: flat front/back aprons + deep side box pleats + luminous gold brocade hem
      const mamianFlare = (v: number, theta: number) => {
        const pleatMask = Math.max(0, Math.min(1, (0.86 - v) / 0.22));
        const drop = Math.max(0, 0.90 - v) / 0.90;
        const flare = Math.pow(drop, 1.15) * 0.185;
        const sideFactor = Math.max(0, Math.min(1, (Math.abs(Math.cos(theta)) - 0.38) / 0.28));
        const boxPleat = Math.sin(theta * 28) * sideFactor * pleatMask * (0.006 + drop * 0.02);
        return { fx: flare * 1.08, fz: flare * 0.96, rExtra: boxPleat };
      };

      const mainSkirt = buildTailoredShellGeometry({
        yBottom: 0.33,
        yTop: 1.075,
        radialOffset: spec.radialOffset,
        rings: 28,
        segments: 96,
        flareAt: mamianFlare,
      });
      const skirtMesh = new THREE.Mesh(mainSkirt, mainMat);
      skirtMesh.castShadow = true;
      skirtMesh.receiveShadow = true;
      group.add(skirtMesh);

      // Ornate gold woven jacquard hem band (织金底襕) at bottom of MaMian skirt
      const goldBand = buildTailoredShellGeometry({
        yBottom: 0.23,
        yTop: 0.355,
        radialOffset: spec.radialOffset + 0.0025,
        rings: 8,
        segments: 96,
        flareAt: (v, theta) => {
          const yHere = 0.23 + v * (0.355 - 0.23);
          const fullV = (yHere - 0.23) / (1.075 - 0.23);
          return mamianFlare(fullV, theta);
        },
      });
      const goldBandMat = createFabricMaterial('#DFB962', 'brocade', maxAnisotropy, true);
      goldBandMat.metalness = 0.52;
      goldBandMat.roughness = 0.30;
      ownedMaterials.push(goldBandMat);
      const goldMesh = new THREE.Mesh(goldBand, goldBandMat);
      goldMesh.castShadow = true;
      group.add(goldMesh);

      // Satin waist tie
      const waistTie = buildTailoredShellGeometry({
        yBottom: 1.048,
        yTop: 1.08,
        radialOffset: spec.radialOffset + 0.002,
        rings: 4,
        segments: 40,
      });
      group.add(new THREE.Mesh(waistTie, mainMat));
      break;
    }

    // ── DRESSES ───────────────────────────────────────────────────────────────
    case 'dress-column': {
      const colShell = buildTailoredShellGeometry({
        yBottom: 0.26,
        yTop: 1.385,
        radialOffset: spec.radialOffset,
        rings: 38,
        segments: 48,
        flareAt: (v) => {
          const lower = Math.max(0, 0.55 - v) / 0.55;
          return { fx: lower * 0.032, fz: lower * 0.028 };
        },
      });
      const colMesh = new THREE.Mesh(colShell, mainMat);
      colMesh.castShadow = true;
      colMesh.receiveShadow = true;
      group.add(colMesh);
      break;
    }

    case 'dress-slip': {
      // Liquid bias-cut champagne silk slip dress with softly flared midi hem & delicate shoulder straps
      const slipShell = buildTailoredShellGeometry({
        yBottom: 0.28,
        yTop: 1.335,
        radialOffset: spec.radialOffset,
        rings: 38,
        segments: 60,
        flareAt: (v, theta) => {
          const lower = Math.max(0, 0.62 - v) / 0.62;
          const biasWave = Math.sin(theta * 8 + v * 3.2) * lower * 0.014;
          return { fx: lower * 0.085, fz: lower * 0.08, rExtra: biasWave };
        },
      });
      const slipMesh = new THREE.Mesh(slipShell, mainMat);
      slipMesh.castShadow = true;
      slipMesh.receiveShadow = true;
      group.add(slipMesh);

      // Delicate satin straps curving over both shoulders
      ([-1, 1] as const).forEach((sign) => {
        const strapPts = [
          new THREE.Vector3(sign * 0.095, 1.325, 0.092),
          new THREE.Vector3(sign * 0.108, 1.408, 0.02),
          new THREE.Vector3(sign * 0.102, 1.402, -0.052),
          new THREE.Vector3(sign * 0.090, 1.32, -0.095),
        ];
        const strapGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strapPts), 16, 0.0055, 6, false);
        group.add(new THREE.Mesh(strapGeo, mainMat));
      });
      break;
    }

    case 'dress-qipao': {
      // Tailored Neo-Chinese Bamboo Jacquard Qipao with mandarin stand collar, cap sleeves & gold pankou
      const qipaoShell = buildTailoredShellGeometry({
        yBottom: 0.27,
        yTop: 1.43,
        radialOffset: spec.radialOffset,
        rings: 40,
        segments: 48,
        flareAt: (v) => {
          const lower = Math.max(0, 0.50 - v) / 0.50;
          return { fx: lower * 0.025, fz: lower * 0.025 };
        },
      });
      const qipaoMesh = new THREE.Mesh(qipaoShell, mainMat);
      qipaoMesh.castShadow = true;
      qipaoMesh.receiveShadow = true;
      group.add(qipaoMesh);

      const collar = buildTailoredShellGeometry({
        yBottom: 1.425,
        yTop: 1.486,
        radialOffset: spec.radialOffset + 0.003,
        rings: 6,
        segments: 32,
      });
      group.add(new THREE.Mesh(collar, mainMat));

      addSleevesToGroup(group, mainMat, 0.28, 0.011, 0.004);
      addPankouButtons(group, accentMat, [1.41, 1.33, 1.24, 1.15], spec.radialOffset, true);
      break;
    }

    // ── FOOTWEAR ──────────────────────────────────────────────────────────────
    case 'shoes-boots':
    case 'shoes-loafers':
    case 'shoes-sneakers':
      group.add(buildFootwearGroup(spec, mainMat, accentMat));
      break;
  }

  snapshotBasePositions(group);

  const dispose = () => {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
      }
    });
    for (const m of ownedMaterials) {
      m.dispose();
    }
  };

  return { group, spec, dispose };
}
