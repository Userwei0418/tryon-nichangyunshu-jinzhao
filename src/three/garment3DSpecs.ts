import type { Garment, GarmentCategory, VirtualSelfProfile } from '../types/wardrobe';
import { computeBodyRigScales } from '../utils/wardrobeLogic';

export type Garment3DArchetype =
  | 'coat-long'
  | 'trench-belted'
  | 'blazer-tailored'
  | 'jacket-moto'
  | 'cardigan-open'
  | 'vest-pankou'
  | 'knit-turtleneck'
  | 'shirt-poplin'
  | 'blouse-bow'
  | 'tee-crew'
  | 'top-pankou'
  | 'trousers-wide'
  | 'trousers-tailored'
  | 'skirt-pleated'
  | 'skirt-mamian'
  | 'dress-column'
  | 'dress-slip'
  | 'dress-qipao'
  | 'shoes-boots'
  | 'shoes-loafers'
  | 'shoes-sneakers';

export type FabricFinishId =
  | 'wool'
  | 'knit'
  | 'denim'
  | 'silk'
  | 'cotton'
  | 'leather'
  | 'velvet'
  | 'brocade';

export interface Garment3DSpec {
  archetype: Garment3DArchetype;
  category: GarmentCategory;
  layerOrder: number;
  radialOffset: number;
  finish: FabricFinishId;
  colorHex: string;
  accentHex: string;
  hasSleeves: boolean;
  sleeveLength: number; // 0..1 (0.35 short, 0.72 three-quarter, 1.0 full)
  isOpenFront: boolean;
  hasBelt: boolean;
  hasPankou: boolean;
  hasGoldHem: boolean;
}

/**
 * Strict monotonic radial clearances (in meters) around the sculpted mannequin
 * so tops, bottoms/dresses, and outerwear stack cleanly with zero Z-fighting.
 */
export const LAYER_RADIAL_OFFSETS: Record<GarmentCategory, number> = {
  top: 0.011,
  bottom: 0.019,
  dress: 0.019,
  outerwear: 0.036,
  shoes: 0.006,
};

export const LAYER_ORDER: Record<GarmentCategory, number> = {
  top: 1,
  bottom: 2,
  dress: 2,
  outerwear: 3,
  shoes: 1,
};

/**
 * Canonical 1.70m sculpted fashion-atelier mannequin vertical landmarks (meters, y=0 at floor).
 */
export const MANNEQUIN_Y = {
  floor: 0.0,
  ankle: 0.095,
  calf: 0.30,
  knee: 0.47,
  midThigh: 0.65,
  crotch: 0.81,
  hip: 0.90,
  waist: 1.055,
  underBust: 1.175,
  bust: 1.245,
  armpit: 1.31,
  shoulder: 1.405,
  neckBase: 1.445,
  neckTop: 1.525,
  chin: 1.545,
  headCenter: 1.625,
  headTop: 1.715,
} as const;

export interface TorsoSlice {
  rx: number; // half-width (left-right)
  rzFront: number; // front half-depth (+Z)
  rzBack: number; // back half-depth (-Z)
  zOffset: number; // subtle S-curve anatomical spine posture offset
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Anatomical cross-section profile of the couture mannequin from upper thigh (y=0.76)
 * through hip, nipped waist, softly sculpted bust, clavicle/shoulders, to upper neck (y=1.53).
 * Both the mannequin mesh AND every 3D garment loft sample this exact curve so
 * garments hug the body naturally with guaranteed clearance.
 */
export function sampleTorsoCrossSection(y: number): TorsoSlice {
  // Ordered anatomical control stations: [y, rx, rzFront, rzBack, zOffset]
  const stations: Array<[number, number, number, number, number]> = [
    [0.76, 0.146, 0.096, 0.106, -0.004],
    [0.82, 0.160, 0.102, 0.118, -0.006],
    [0.90, 0.174, 0.106, 0.124, -0.008], // full hip
    [0.97, 0.150, 0.096, 0.104, -0.002],
    [1.055, 0.118, 0.084, 0.084, 0.006], // nipped waist
    [1.14, 0.130, 0.092, 0.090, 0.003],
    [1.21, 0.148, 0.116, 0.096, 0.002], // lower bust
    [1.255, 0.156, 0.126, 0.100, 0.000], // bust apex
    [1.315, 0.166, 0.102, 0.096, -0.004], // upper chest
    [1.385, 0.184, 0.078, 0.080, -0.008], // shoulder breadth
    [1.425, 0.132, 0.064, 0.066, -0.007], // trapezius taper
    [1.455, 0.056, 0.052, 0.054, -0.003], // neck base
    [1.535, 0.049, 0.049, 0.050, 0.002], // upper neck
  ];

  if (y <= stations[0][0]) {
    const [, rx, rzFront, rzBack, zOffset] = stations[0];
    return { rx, rzFront, rzBack, zOffset };
  }
  const last = stations[stations.length - 1];
  if (y >= last[0]) {
    const [, rx, rzFront, rzBack, zOffset] = last;
    return { rx, rzFront, rzBack, zOffset };
  }

  for (let i = 0; i < stations.length - 1; i += 1) {
    const a = stations[i];
    const b = stations[i + 1];
    if (y >= a[0] && y <= b[0]) {
      const t = smoothstep(a[0], b[0], y);
      return {
        rx: lerp(a[1], b[1], t),
        rzFront: lerp(a[2], b[2], t),
        rzBack: lerp(a[3], b[3], t),
        zOffset: lerp(a[4], b[4], t),
      };
    }
  }

  return { rx: 0.12, rzFront: 0.085, rzBack: 0.085, zOffset: 0 };
}

/**
 * Evaluates a point on an anatomical torso/garment ring at height `y` and angle `theta`
 * (theta = 0 is +X right, PI/2 is +Z front, PI is -X left, 3PI/2 is -Z back).
 */
export function sampleTorsoPoint(
  y: number,
  theta: number,
  radialOffset = 0,
  extraFlareX = 0,
  extraFlareZ = 0,
): { x: number; y: number; z: number } {
  const s = sampleTorsoCrossSection(y);
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  const rzBase = sinT >= 0 ? s.rzFront : s.rzBack;

  // Subtle squircle softening across shoulders and hips for natural sculptural form
  const rx = s.rx + radialOffset + extraFlareX;
  const rz = rzBase + radialOffset + extraFlareZ;

  // Slight front bust contour shaping around bust level (1.18..1.31)
  const bustBand = Math.exp(-Math.pow((y - 1.245) / 0.058, 2));
  const bustDip =
    sinT > 0.25 && bustBand > 0.05
      ? -0.008 * bustBand * Math.exp(-Math.pow(cosT / 0.26, 2))
      : 0;

  return {
    x: cosT * rx,
    y,
    z: s.zOffset + sinT * rz + bustDip,
  };
}

/**
 * Parametric body calibration deformation applied uniformly to both mannequin
 * and every 3D garment vertex so height/shoulder/waist/hip adjustments stay aligned.
 */
export function applyBodyMorphToPoint(
  x: number,
  y: number,
  z: number,
  scales: ReturnType<typeof computeBodyRigScales>,
): { x: number; y: number; z: number } {
  const shoulderBand = Math.exp(-Math.pow((y - 1.38) / 0.14, 2));
  const waistBand = Math.exp(-Math.pow((y - 1.055) / 0.11, 2));
  const hipBand = Math.exp(-Math.pow((y - 0.89) / 0.14, 2));

  const scaleX =
    1 +
    (scales.shoulderScale - 1) * 0.85 * shoulderBand +
    (scales.waistScale - 1) * 0.9 * waistBand +
    (scales.hipScale - 1) * 0.88 * hipBand;

  const scaleZ =
    1 +
    (scales.shoulderScale - 1) * 0.45 * shoulderBand +
    (scales.waistScale - 1) * 0.72 * waistBand +
    (scales.hipScale - 1) * 0.78 * hipBand;

  // Keep feet planted at y = 0 while scaling stature proportionally
  const yScaled = y * scales.heightScale;

  return {
    x: x * scaleX,
    y: yScaled,
    z: z * scaleZ,
  };
}

export function compute3DMorphScales(profile: VirtualSelfProfile) {
  return computeBodyRigScales(profile);
}

/**
 * Resolves any Garment (built-in 21 items or user-scanned/AI-unpacked custom pieces)
 * to a rich 3D garment archetype, radial layer offset, and PBR finish.
 */
export function resolveGarment3DSpec(garment: Garment): Garment3DSpec {
  const baseOffset = LAYER_RADIAL_OFFSETS[garment.category];
  const layerOrder = LAYER_ORDER[garment.category];
  const name = garment.name;

  // Explicit hero mappings for our 21 studio wardrobe pieces
  switch (garment.id) {
    case 'camel-wool-coat':
      return {
        archetype: 'coat-long',
        category: 'outerwear',
        layerOrder,
        radialOffset: baseOffset,
        finish: 'wool',
        colorHex: garment.primaryColor,
        accentHex: '#4A3321',
        hasSleeves: true,
        sleeveLength: 1.0,
        isOpenFront: true,
        hasBelt: false,
        hasPankou: false,
        hasGoldHem: false,
      };
    case 'charcoal-arch-blazer':
      return {
        archetype: 'blazer-tailored',
        category: 'outerwear',
        layerOrder,
        radialOffset: baseOffset,
        finish: 'wool',
        colorHex: garment.primaryColor,
        accentHex: '#181A1E',
        hasSleeves: true,
        sleeveLength: 0.96,
        isOpenFront: true,
        hasBelt: false,
        hasPankou: false,
        hasGoldHem: false,
      };
    case 'sage-storm-trench':
      return {
        archetype: 'trench-belted',
        category: 'outerwear',
        layerOrder,
        radialOffset: baseOffset,
        finish: 'cotton',
        colorHex: garment.primaryColor,
        accentHex: '#403E35',
        hasSleeves: true,
        sleeveLength: 1.0,
        isOpenFront: false,
        hasBelt: true,
        hasPankou: false,
        hasGoldHem: false,
      };
    case 'obsidian-moto-jacket':
      return {
        archetype: 'jacket-moto',
        category: 'outerwear',
        layerOrder,
        radialOffset: baseOffset,
        finish: 'leather',
        colorHex: garment.primaryColor,
        accentHex: '#C8CDD3',
        hasSleeves: true,
        sleeveLength: 0.98,
        isOpenFront: false,
        hasBelt: false,
        hasPankou: false,
        hasGoldHem: false,
      };
    case 'cream-cashmere-cardigan':
      return {
        archetype: 'cardigan-open',
        category: 'outerwear',
        layerOrder,
        radialOffset: baseOffset - 0.004,
        finish: 'knit',
        colorHex: garment.primaryColor,
        accentHex: '#596978',
        hasSleeves: true,
        sleeveLength: 0.96,
        isOpenFront: true,
        hasBelt: false,
        hasPankou: false,
        hasGoldHem: false,
      };
    case 'hs-velvet-vest':
      return {
        archetype: 'vest-pankou',
        category: 'outerwear',
        layerOrder,
        radialOffset: baseOffset,
        finish: 'velvet',
        colorHex: garment.primaryColor,
        accentHex: '#D8B36A',
        hasSleeves: false,
        sleeveLength: 0,
        isOpenFront: false,
        hasBelt: false,
        hasPankou: true,
        hasGoldHem: false,
      };
    case 'ivory-merino-knit':
      return {
        archetype: 'knit-turtleneck',
        category: 'top',
        layerOrder,
        radialOffset: baseOffset,
        finish: 'knit',
        colorHex: garment.primaryColor,
        accentHex: '#DED6C6',
        hasSleeves: true,
        sleeveLength: 0.96,
        isOpenFront: false,
        hasBelt: false,
        hasPankou: false,
        hasGoldHem: false,
      };
    case 'slate-ribbed-turtleneck':
      return {
        archetype: 'knit-turtleneck',
        category: 'top',
        layerOrder,
        radialOffset: baseOffset,
        finish: 'knit',
        colorHex: garment.primaryColor,
        accentHex: '#25282E',
        hasSleeves: true,
        sleeveLength: 0.96,
        isOpenFront: false,
        hasBelt: false,
        hasPankou: false,
        hasGoldHem: false,
      };
    case 'crisp-poplin-shirt':
      return {
        archetype: 'shirt-poplin',
        category: 'top',
        layerOrder,
        radialOffset: baseOffset,
        finish: 'cotton',
        colorHex: garment.primaryColor,
        accentHex: '#E5E1D8',
        hasSleeves: true,
        sleeveLength: 0.96,
        isOpenFront: false,
        hasBelt: false,
        hasPankou: false,
        hasGoldHem: false,
      };
    case 'champagne-silk-blouse':
      return {
        archetype: 'blouse-bow',
        category: 'top',
        layerOrder,
        radialOffset: baseOffset + 0.002,
        finish: 'silk',
        colorHex: garment.primaryColor,
        accentHex: '#F3ECE0',
        hasSleeves: true,
        sleeveLength: 0.96,
        isOpenFront: false,
        hasBelt: false,
        hasPankou: false,
        hasGoldHem: false,
      };
    case 'linen-summer-tee':
      return {
        archetype: 'tee-crew',
        category: 'top',
        layerOrder,
        radialOffset: baseOffset,
        finish: 'cotton',
        colorHex: garment.primaryColor,
        accentHex: '#E3DFD7',
        hasSleeves: true,
        sleeveLength: 0.34,
        isOpenFront: false,
        hasBelt: false,
        hasPankou: false,
        hasGoldHem: false,
      };
    case 'hs-pankou-top':
      return {
        archetype: 'top-pankou',
        category: 'top',
        layerOrder,
        radialOffset: baseOffset + 0.003,
        finish: 'brocade',
        colorHex: garment.primaryColor,
        accentHex: '#C9A86A',
        hasSleeves: true,
        sleeveLength: 0.72,
        isOpenFront: false,
        hasBelt: false,
        hasPankou: true,
        hasGoldHem: false,
      };
    case 'indigo-wide-denim':
      return {
        archetype: 'trousers-wide',
        category: 'bottom',
        layerOrder,
        radialOffset: baseOffset,
        finish: 'denim',
        colorHex: garment.primaryColor,
        accentHex: '#C49A52',
        hasSleeves: false,
        sleeveLength: 0,
        isOpenFront: false,
        hasBelt: false,
        hasPankou: false,
        hasGoldHem: false,
      };
    case 'oatmeal-tailored-trousers':
      return {
        archetype: 'trousers-tailored',
        category: 'bottom',
        layerOrder,
        radialOffset: baseOffset,
        finish: 'wool',
        colorHex: garment.primaryColor,
        accentHex: '#9C907A',
        hasSleeves: false,
        sleeveLength: 0,
        isOpenFront: false,
        hasBelt: false,
        hasPankou: false,
        hasGoldHem: false,
      };
    case 'sage-pleated-skirt':
      return {
        archetype: 'skirt-pleated',
        category: 'bottom',
        layerOrder,
        radialOffset: baseOffset + 0.002,
        finish: 'silk',
        colorHex: garment.primaryColor,
        accentHex: '#6E7763',
        hasSleeves: false,
        sleeveLength: 0,
        isOpenFront: false,
        hasBelt: false,
        hasPankou: false,
        hasGoldHem: false,
      };
    case 'hs-mamian-skirt':
      return {
        archetype: 'skirt-mamian',
        category: 'bottom',
        layerOrder,
        radialOffset: baseOffset + 0.003,
        finish: 'brocade',
        colorHex: garment.primaryColor,
        accentHex: '#D4AF5A',
        hasSleeves: false,
        sleeveLength: 0,
        isOpenFront: false,
        hasBelt: false,
        hasPankou: false,
        hasGoldHem: true,
      };
    case 'obsidian-column-dress':
      return {
        archetype: 'dress-column',
        category: 'dress',
        layerOrder,
        radialOffset: baseOffset,
        finish: 'silk',
        colorHex: garment.primaryColor,
        accentHex: '#2C2E33',
        hasSleeves: false,
        sleeveLength: 0,
        isOpenFront: false,
        hasBelt: false,
        hasPankou: false,
        hasGoldHem: false,
      };
    case 'champagne-slip-dress':
      return {
        archetype: 'dress-slip',
        category: 'dress',
        layerOrder,
        radialOffset: baseOffset,
        finish: 'silk',
        colorHex: garment.primaryColor,
        accentHex: '#E8CDA8',
        hasSleeves: false,
        sleeveLength: 0,
        isOpenFront: false,
        hasBelt: false,
        hasPankou: false,
        hasGoldHem: false,
      };
    case 'hs-qipao-dress':
      return {
        archetype: 'dress-qipao',
        category: 'dress',
        layerOrder,
        radialOffset: baseOffset,
        finish: 'brocade',
        colorHex: garment.primaryColor,
        accentHex: '#D8B36A',
        hasSleeves: true,
        sleeveLength: 0.28,
        isOpenFront: false,
        hasBelt: false,
        hasPankou: true,
        hasGoldHem: true,
      };
    case 'espresso-ankle-boots':
      return {
        archetype: 'shoes-boots',
        category: 'shoes',
        layerOrder,
        radialOffset: baseOffset,
        finish: 'leather',
        colorHex: garment.primaryColor,
        accentHex: '#181311',
        hasSleeves: false,
        sleeveLength: 0,
        isOpenFront: false,
        hasBelt: false,
        hasPankou: false,
        hasGoldHem: false,
      };
    case 'obsidian-penny-loafers':
      return {
        archetype: 'shoes-loafers',
        category: 'shoes',
        layerOrder,
        radialOffset: baseOffset,
        finish: 'leather',
        colorHex: garment.primaryColor,
        accentHex: '#111214',
        hasSleeves: false,
        sleeveLength: 0,
        isOpenFront: false,
        hasBelt: false,
        hasPankou: false,
        hasGoldHem: false,
      };
    case 'ivory-minimal-sneakers':
      return {
        archetype: 'shoes-sneakers',
        category: 'shoes',
        layerOrder,
        radialOffset: baseOffset,
        finish: 'leather',
        colorHex: garment.primaryColor,
        accentHex: '#CFC5B3',
        hasSleeves: false,
        sleeveLength: 0,
        isOpenFront: false,
        hasBelt: false,
        hasPankou: false,
        hasGoldHem: false,
      };
    default:
      break;
  }

  // Intelligent fallback for user-uploaded & AI-unpacked custom garments
  const isHuashang = garment.sourceModule === 'huashang' || /盘扣|马面|旗袍|云锦|提花|汉|中式/.test(name);
  const finish: FabricFinishId =
    /丝绒|天鹅绒/.test(name)
      ? 'velvet'
      : isHuashang && garment.fabric === 'silk'
        ? 'brocade'
        : garment.fabric;

  if (garment.category === 'outerwear') {
    const archetype: Garment3DArchetype = /风衣/.test(name)
      ? 'trench-belted'
      : /西装|西服/.test(name)
        ? 'blazer-tailored'
        : /马甲|背心/.test(name)
          ? 'vest-pankou'
          : /皮|机车|夹克/.test(name)
            ? 'jacket-moto'
            : /开衫|针织/.test(name)
              ? 'cardigan-open'
              : 'coat-long';
    return {
      archetype,
      category: 'outerwear',
      layerOrder,
      radialOffset: baseOffset,
      finish,
      colorHex: garment.primaryColor,
      accentHex: isHuashang ? '#D8B36A' : '#3A3834',
      hasSleeves: archetype !== 'vest-pankou',
      sleeveLength: archetype === 'vest-pankou' ? 0 : 0.98,
      isOpenFront: archetype === 'coat-long' || archetype === 'blazer-tailored' || archetype === 'cardigan-open',
      hasBelt: archetype === 'trench-belted',
      hasPankou: archetype === 'vest-pankou' || isHuashang,
      hasGoldHem: false,
    };
  }

  if (garment.category === 'top') {
    const archetype: Garment3DArchetype = isHuashang
      ? 'top-pankou'
      : /系带|飘带|真丝/.test(name)
        ? 'blouse-bow'
        : /衬衫|衬衣/.test(name)
          ? 'shirt-poplin'
          : /T恤|短袖/.test(name)
            ? 'tee-crew'
            : 'knit-turtleneck';
    return {
      archetype,
      category: 'top',
      layerOrder,
      radialOffset: baseOffset,
      finish,
      colorHex: garment.primaryColor,
      accentHex: isHuashang ? '#D8B36A' : '#E5E1D8',
      hasSleeves: true,
      sleeveLength: archetype === 'tee-crew' ? 0.34 : archetype === 'top-pankou' ? 0.72 : 0.96,
      isOpenFront: false,
      hasBelt: false,
      hasPankou: isHuashang,
      hasGoldHem: false,
    };
  }

  if (garment.category === 'bottom') {
    const archetype: Garment3DArchetype = /马面/.test(name)
      ? 'skirt-mamian'
      : /裙|百褶/.test(name)
        ? 'skirt-pleated'
        : /牛仔|丹宁|阔腿/.test(name)
          ? 'trousers-wide'
          : 'trousers-tailored';
    return {
      archetype,
      category: 'bottom',
      layerOrder,
      radialOffset: baseOffset,
      finish,
      colorHex: garment.primaryColor,
      accentHex: archetype === 'skirt-mamian' ? '#D4AF5A' : '#7A756A',
      hasSleeves: false,
      sleeveLength: 0,
      isOpenFront: false,
      hasBelt: false,
      hasPankou: false,
      hasGoldHem: archetype === 'skirt-mamian',
    };
  }

  if (garment.category === 'dress') {
    const archetype: Garment3DArchetype =
      /旗袍/.test(name) || isHuashang
        ? 'dress-qipao'
        : /吊带|斜裁|丝|缎/.test(name)
          ? 'dress-slip'
          : 'dress-column';
    return {
      archetype,
      category: 'dress',
      layerOrder,
      radialOffset: baseOffset,
      finish,
      colorHex: garment.primaryColor,
      accentHex: isHuashang ? '#D8B36A' : '#CFC7B8',
      hasSleeves: archetype === 'dress-qipao',
      sleeveLength: archetype === 'dress-qipao' ? 0.28 : 0,
      isOpenFront: false,
      hasBelt: false,
      hasPankou: archetype === 'dress-qipao',
      hasGoldHem: archetype === 'dress-qipao',
    };
  }

  // Shoes
  const shoeArchetype: Garment3DArchetype = /靴/.test(name)
    ? 'shoes-boots'
    : /运动|德训|板鞋|球鞋/.test(name)
      ? 'shoes-sneakers'
      : 'shoes-loafers';
  return {
    archetype: shoeArchetype,
    category: 'shoes',
    layerOrder,
    radialOffset: baseOffset,
    finish: 'leather',
    colorHex: garment.primaryColor,
    accentHex: shoeArchetype === 'shoes-sneakers' ? '#CFC5B3' : '#181512',
    hasSleeves: false,
    sleeveLength: 0,
    isOpenFront: false,
    hasBelt: false,
    hasPankou: false,
    hasGoldHem: false,
  };
}
