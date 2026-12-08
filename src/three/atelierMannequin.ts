import * as THREE from 'three';
import type { VirtualSelfProfile } from '../types/wardrobe';
import {
  applyBodyMorphToPoint,
  compute3DMorphScales,
  MANNEQUIN_Y,
  sampleTorsoPoint,
} from './garment3DSpecs';
import { createFabricMaterial } from './fabricLibrary';

export type MannequinFinishId = 'atelier-stone' | 'paris-linen' | 'warm-skin';

export const ARM_CURVES = {
  left: [
    new THREE.Vector3(-0.172, 1.375, -0.008),
    new THREE.Vector3(-0.214, 1.24, -0.012),
    new THREE.Vector3(-0.236, 1.075, 0.002),
    new THREE.Vector3(-0.244, 0.905, 0.022),
    new THREE.Vector3(-0.246, 0.81, 0.032),
  ],
  right: [
    new THREE.Vector3(0.172, 1.375, -0.008),
    new THREE.Vector3(0.214, 1.24, -0.012),
    new THREE.Vector3(0.236, 1.075, 0.002),
    new THREE.Vector3(0.244, 0.905, 0.022),
    new THREE.Vector3(0.246, 0.81, 0.032),
  ],
};

export const LEG_CURVES = {
  left: [
    new THREE.Vector3(-0.088, 0.82, -0.004),
    new THREE.Vector3(-0.086, 0.64, 0.002),
    new THREE.Vector3(-0.082, 0.47, 0.006),
    new THREE.Vector3(-0.080, 0.28, -0.006),
    new THREE.Vector3(-0.078, 0.09, 0.0),
  ],
  right: [
    new THREE.Vector3(0.088, 0.82, -0.004),
    new THREE.Vector3(0.086, 0.64, 0.002),
    new THREE.Vector3(0.082, 0.47, 0.006),
    new THREE.Vector3(0.080, 0.28, -0.006),
    new THREE.Vector3(0.078, 0.09, 0.0),
  ],
};

/**
 * Builds a smooth lofted organic tube along a 3D spine curve with custom per-station radius profile.
 */
export function buildLoftedLimbGeometry(
  points: THREE.Vector3[],
  radii: number[],
  radialSegments = 20,
  tubularSegments = 28,
  ellipticalZRatio = 1.0,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const sampleRadius = (t: number) => {
    const scaled = t * (radii.length - 1);
    const i = Math.min(radii.length - 2, Math.floor(scaled));
    const f = scaled - i;
    const smooth = f * f * (3 - 2 * f);
    return radii[i] + (radii[i + 1] - radii[i]) * smooth;
  };

  for (let i = 0; i <= tubularSegments; i += 1) {
    const t = i / tubularSegments;
    const center = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const r = sampleRadius(t);

    for (let j = 0; j <= radialSegments; j += 1) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta) * ellipticalZRatio;

      const px = center.x + r * (cosT * N.x + sinT * B.x);
      const py = center.y + r * (cosT * N.y + sinT * B.y);
      const pz = center.z + r * (cosT * N.z + sinT * B.z);
      positions.push(px, py, pz);
      uvs.push(u, t);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i += 1) {
    for (let j = 0; j < radialSegments; j += 1) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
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
 * Builds the smooth anatomical mannequin torso loft from pelvis (0.76m) to upper neck (1.535m).
 */
function buildTorsoLoftGeometry(rings = 38, segments = 40): THREE.BufferGeometry {
  const yStart = 0.77;
  const yEnd = 1.53;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= rings; i += 1) {
    const v = i / rings;
    const y = yStart + (yEnd - yStart) * v;
    for (let j = 0; j <= segments; j += 1) {
      const u = j / segments;
      const theta = u * Math.PI * 2;
      const p = sampleTorsoPoint(y, theta, 0);
      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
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
 * Builds a graceful stylized fashion-atelier head (smooth ovoid with subtle jawline & nose bridge).
 */
function buildSculptedHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.089, 32, 28);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Elongate head slightly vertically and taper jawline gently
    y *= 1.24;
    if (y < 0) {
      const jawT = Math.min(1, Math.abs(y) / 0.11);
      x *= 1 - jawT * 0.24;
      z *= 1 - jawT * 0.14;
      if (z > 0) z += jawT * 0.006; // delicate chin
    } else {
      // Soft cranial fullness
      x *= 0.96;
      z *= 1.05;
    }

    pos.setXYZ(i, x, y + MANNEQUIN_Y.headCenter, z + 0.008);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sleek architectural French-bob hairstyle crown matching the 衣序 model aesthetic.
 */
function buildBobHairGeometry(): THREE.BufferGeometry {
  const rings = 18;
  const segs = 32;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= rings; i += 1) {
    const v = i / rings; // 0 = bottom bob hem around jaw, 1 = crown top
    const y = 1.545 + v * 0.185;

    // Crown closes smoothly at top; jawline tapers softly inward like a sleek French bob
    let radX: number;
    let radZ: number;
    if (v > 0.70) {
      const capT = (v - 0.70) / 0.30;
      const arc = Math.cos(capT * Math.PI * 0.5);
      radX = 0.094 * arc;
      radZ = 0.102 * arc;
    } else {
      const t = v / 0.70;
      const jawTaper = (1 - t) * (1 - t) * 0.012;
      radX = 0.095 - jawTaper;
      radZ = 0.102 - jawTaper * 0.85;
    }

    for (let j = 0; j <= segs; j += 1) {
      const u = j / segs;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      let x = cosT * radX;
      let z = sinT * radZ + 0.004;
      let py = y;

      if (sinT > 0.22 && v < 0.78) {
        // Frame face gracefully along cheekbones and forehead
        const openAmt = Math.min(1, (sinT - 0.22) / 0.56) * (1 - Math.max(0, (v - 0.54) / 0.24));
        z -= openAmt * 0.072;
        x *= 1 + openAmt * 0.03;
        if (v < 0.50) {
          py += openAmt * 0.016;
        }
      }

      positions.push(x, py, z);
      uvs.push(u, v);
    }
  }

  const stride = segs + 1;
  for (let i = 0; i < rings; i += 1) {
    for (let j = 0; j < segs; j += 1) {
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
 * Saves immutable base vertex positions on every Mesh inside a group so
 * live body calibration sliders morph cleanly without rebuilding meshes.
 */
export function snapshotBasePositions(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.BufferGeometry) {
      const pos = obj.geometry.attributes.position;
      if (pos && !obj.geometry.userData.basePositions) {
        obj.geometry.userData.basePositions = new Float32Array(pos.array as Float32Array);
      }
    }
  });
}

/**
 * Applies smooth parametric height/shoulder/waist/hip morphing to every mesh in a group.
 */
export function applyBodyMorphToGroup(
  root: THREE.Object3D,
  profile: VirtualSelfProfile,
): void {
  const scales = compute3DMorphScales(profile);
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !(obj.geometry instanceof THREE.BufferGeometry)) return;
    const base = obj.geometry.userData.basePositions as Float32Array | undefined;
    const pos = obj.geometry.attributes.position as THREE.BufferAttribute | undefined;
    if (!base || !pos) return;

    const arr = pos.array as Float32Array;
    for (let i = 0; i < base.length; i += 3) {
      const m = applyBodyMorphToPoint(base[i], base[i + 1], base[i + 2], scales);
      arr[i] = m.x;
      arr[i + 1] = m.y;
      arr[i + 2] = m.z;
    }
    pos.needsUpdate = true;
    obj.geometry.computeVertexNormals();
  });
}

export interface MannequinHandles {
  group: THREE.Group;
  bodyMaterial: THREE.MeshPhysicalMaterial;
  hairMaterial: THREE.MeshPhysicalMaterial;
  seamMaterial: THREE.MeshStandardMaterial;
  updateFinish: (finish: MannequinFinishId, profile: VirtualSelfProfile) => void;
  dispose: () => void;
}

export function buildCoutureMannequin(
  profile: VirtualSelfProfile,
  finish: MannequinFinishId,
  maxAnisotropy: number,
): MannequinHandles {
  const group = new THREE.Group();
  group.name = 'couture-mannequin';

  const bodyMaterial = createFabricMaterial('#DDD2C2', 'cotton', maxAnisotropy, false);
  bodyMaterial.roughness = 0.72;
  bodyMaterial.bumpScale = 0.0012;
  bodyMaterial.sheen = 0.08;
  bodyMaterial.clearcoat = 0.04;
  bodyMaterial.clearcoatRoughness = 0.62;
  bodyMaterial.envMapIntensity = 0.32;

  const hairMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(profile.hairColorHex),
    roughness: 0.46,
    metalness: 0.02,
    sheen: 0.34,
    sheenColor: new THREE.Color('#4a423d'),
    sheenRoughness: 0.42,
    clearcoat: 0.18,
    clearcoatRoughness: 0.48,
    envMapIntensity: 0.45,
    side: THREE.DoubleSide,
  });

  const seamMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#B89A68'),
    metalness: 0.72,
    roughness: 0.32,
  });

  // 1. Torso & Neck
  const torsoMesh = new THREE.Mesh(buildTorsoLoftGeometry(), bodyMaterial);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  group.add(torsoMesh);

  // 2. Sculpted Atelier Head + Sleek Bob Hair
  const headMesh = new THREE.Mesh(buildSculptedHeadGeometry(), bodyMaterial);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  group.add(headMesh);

  const hairMesh = new THREE.Mesh(buildBobHairGeometry(), hairMaterial);
  hairMesh.castShadow = true;
  hairMesh.receiveShadow = true;
  group.add(hairMesh);

  // 3. Articulated Sculpted Arms & Delicate Hands
  const armRadii = [0.052, 0.043, 0.036, 0.028, 0.024];
  (['left', 'right'] as const).forEach((side) => {
    const sign = side === 'left' ? -1 : 1;
    const armGeo = buildLoftedLimbGeometry(ARM_CURVES[side], armRadii, 18, 24, 0.94);
    const armMesh = new THREE.Mesh(armGeo, bodyMaterial);
    armMesh.castShadow = true;
    armMesh.receiveShadow = true;
    group.add(armMesh);

    // Shoulder joint cap smoothing
    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.052, 18, 16), bodyMaterial);
    shoulderCap.position.set(sign * 0.168, 1.368, -0.008);
    shoulderCap.scale.set(1.05, 0.94, 0.94);
    shoulderCap.castShadow = true;
    group.add(shoulderCap);

    // Sculpted elongated atelier hand
    const handGeo = new THREE.SphereGeometry(0.026, 16, 14);
    handGeo.scale(0.65, 2.05, 0.95);
    handGeo.translate(sign * 0.246, 0.775, 0.036);
    const handMesh = new THREE.Mesh(handGeo, bodyMaterial);
    handMesh.castShadow = true;
    group.add(handMesh);
  });

  // 4. Anatomically Tapered Legs + Sculpted Feet planted flush at y=0
  const legRadii = [0.088, 0.072, 0.054, 0.048, 0.034];
  (['left', 'right'] as const).forEach((side) => {
    const sign = side === 'left' ? -1 : 1;
    const legGeo = buildLoftedLimbGeometry(LEG_CURVES[side], legRadii, 20, 26, 1.04);
    const legMesh = new THREE.Mesh(legGeo, bodyMaterial);
    legMesh.castShadow = true;
    legMesh.receiveShadow = true;
    group.add(legMesh);

    // Sculpted bare foot planted flat on floor (y=0.004..0.06)
    const footGeo = new THREE.CapsuleGeometry(0.031, 0.125, 8, 14);
    footGeo.rotateX(Math.PI / 2);
    footGeo.scale(0.95, 0.72, 1.0);
    footGeo.translate(sign * 0.078, 0.024, 0.048);
    const footMesh = new THREE.Mesh(footGeo, bodyMaterial);
    footMesh.castShadow = true;
    footMesh.receiveShadow = true;
    group.add(footMesh);
  });

  // 5. Pelvis cap kept strictly within hip contour so trouser crotches never clip
  const pelvisGeo = new THREE.SphereGeometry(0.125, 24, 18);
  pelvisGeo.scale(0.84, 0.48, 0.52);
  pelvisGeo.translate(0, 0.845, -0.004);
  const pelvisMesh = new THREE.Mesh(pelvisGeo, bodyMaterial);
  pelvisMesh.castShadow = true;
  group.add(pelvisMesh);

  // 6. Subtle Couture Brass Collarbone/Neckline Atelier Ring (visible in linen/stone finishes)
  const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.0022, 8, 32), seamMaterial);
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.set(0, 1.448, -0.002);
  group.add(collarRing);

  const updateFinish = (nextFinish: MannequinFinishId, nextProfile: VirtualSelfProfile) => {
    if (nextFinish === 'atelier-stone') {
      bodyMaterial.color.set('#DDD2C2');
      bodyMaterial.roughness = 0.72;
      bodyMaterial.bumpScale = 0.0012;
      bodyMaterial.clearcoat = 0.05;
      hairMaterial.color.set('#221D1A');
      collarRing.visible = true;
    } else if (nextFinish === 'paris-linen') {
      bodyMaterial.color.set('#D2C5B0');
      bodyMaterial.roughness = 0.9;
      bodyMaterial.bumpScale = 0.0048;
      bodyMaterial.clearcoat = 0.0;
      hairMaterial.color.set('#27211E');
      collarRing.visible = true;
    } else {
      bodyMaterial.color.set(nextProfile.skinToneHex);
      bodyMaterial.roughness = 0.6;
      bodyMaterial.bumpScale = 0.0006;
      bodyMaterial.clearcoat = 0.1;
      hairMaterial.color.set(nextProfile.hairColorHex);
      collarRing.visible = false;
    }
    bodyMaterial.needsUpdate = true;
    hairMaterial.needsUpdate = true;
  };

  updateFinish(finish, profile);
  snapshotBasePositions(group);
  applyBodyMorphToGroup(group, profile);

  const dispose = () => {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
      }
    });
    bodyMaterial.dispose();
    hairMaterial.dispose();
    seamMaterial.dispose();
  };

  return {
    group,
    bodyMaterial,
    hairMaterial,
    seamMaterial,
    updateFinish,
    dispose,
  };
}
