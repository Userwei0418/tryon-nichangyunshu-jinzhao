import type {
  FabricType,
  Garment,
  GarmentSilhouette,
  VirtualSelfProfile,
} from '../types/wardrobe';

export type SizeCode = 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL';

export interface SizeRange {
  min: number;
  max: number;
}

export interface SizeChartRow {
  size: SizeCode;
  cnSpec: string;
  euSize: string;
  usSize: string;
  height: SizeRange;
  shoulder: SizeRange;
  chest: SizeRange;
  waist: SizeRange;
  hip: SizeRange;
  sleeve: SizeRange;
}

/**
 * Standard GB/T 1335 & international ready-to-wear body measurement reference chart (cm).
 */
export const STANDARD_SIZE_CHART: SizeChartRow[] = [
  {
    size: 'XS',
    cnSpec: '155/80A',
    euSize: '34',
    usSize: '2',
    height: { min: 152, max: 159 },
    shoulder: { min: 36, max: 38.5 },
    chest: { min: 76, max: 81 },
    waist: { min: 58, max: 63 },
    hip: { min: 83, max: 88 },
    sleeve: { min: 53, max: 55.5 },
  },
  {
    size: 'S',
    cnSpec: '160/84A',
    euSize: '36',
    usSize: '4',
    height: { min: 158, max: 165 },
    shoulder: { min: 38, max: 40.5 },
    chest: { min: 80, max: 85 },
    waist: { min: 62, max: 67 },
    hip: { min: 87, max: 92 },
    sleeve: { min: 55, max: 57.5 },
  },
  {
    size: 'M',
    cnSpec: '165/88A',
    euSize: '38',
    usSize: '6',
    height: { min: 164, max: 171 },
    shoulder: { min: 40, max: 42.5 },
    chest: { min: 84, max: 89 },
    waist: { min: 66, max: 71 },
    hip: { min: 91, max: 96 },
    sleeve: { min: 57, max: 59.5 },
  },
  {
    size: 'L',
    cnSpec: '170/92A',
    euSize: '40',
    usSize: '8',
    height: { min: 169, max: 176 },
    shoulder: { min: 42, max: 44.5 },
    chest: { min: 88, max: 94 },
    waist: { min: 70, max: 76 },
    hip: { min: 95, max: 101 },
    sleeve: { min: 59, max: 61.5 },
  },
  {
    size: 'XL',
    cnSpec: '175/96A',
    euSize: '42',
    usSize: '10',
    height: { min: 174, max: 182 },
    shoulder: { min: 44, max: 47 },
    chest: { min: 93, max: 100 },
    waist: { min: 75, max: 82 },
    hip: { min: 100, max: 106 },
    sleeve: { min: 61, max: 64 },
  },
  {
    size: 'XXL',
    cnSpec: '180/100A',
    euSize: '44',
    usSize: '12',
    height: { min: 180, max: 192 },
    shoulder: { min: 46.5, max: 51 },
    chest: { min: 99, max: 112 },
    waist: { min: 81, max: 92 },
    hip: { min: 105, max: 115 },
    sleeve: { min: 63.5, max: 67.5 },
  },
];

export type BodyMeasurementKey = 'shoulder' | 'chest' | 'waist' | 'hip' | 'sleeve';

export type FitPreference = 'fitted' | 'standard' | 'relaxed';

export type ZoneFitStatus = 'tight' | 'fitted' | 'ideal' | 'relaxed' | 'loose';

export interface BodyShapeAssessment {
  shapeCode: 'H' | 'A' | 'X' | 'V' | 'I';
  shapeLabel: string;
  note: string;
}

export interface BaseSizeMatch {
  primarySize: SizeCode;
  alternateSize: SizeCode;
  cnSpec: string;
  euSize: string;
  matchedRowIndex: number;
  confidencePct: number;
  sizeScores: Record<SizeCode, number>;
}

export interface GarmentFitZoneAssessment {
  key: BodyMeasurementKey;
  label: string;
  bodyCm: number;
  garmentCm: number;
  easeCm: number;
  idealEaseRange: [number, number];
  status: ZoneFitStatus;
  statusLabel: string;
  /** 0..100 visual position along tight -> ideal -> loose ease bar */
  gaugePos: number;
  verdict: string;
}

export interface GarmentFitDeduction {
  garmentId: string;
  garmentName: string;
  recommendedSize: SizeCode;
  selectedSize: SizeCode;
  cnSpec: string;
  euSize: string;
  isFootwear: boolean;
  euShoeSize?: number;
  overallStatus: 'ideal' | 'snug' | 'relaxed' | 'tailor';
  overallLabel: string;
  fitScore: number;
  fabricStretchLabel: string;
  zones: GarmentFitZoneAssessment[];
  summary: string;
  tailoringTip: string;
}

/**
 * Effective stretch/give allowance (cm) contributed by fabric weave when worn close to the body.
 */
const FABRIC_STRETCH_BONUS_CM: Record<FabricType, number> = {
  knit: 4.5,
  cotton: 1.5,
  wool: 1.2,
  denim: 1.0,
  silk: 0.4,
  leather: 0.3,
};

const FABRIC_STRETCH_LABEL: Record<FabricType, string> = {
  knit: '高弹针织（包容余量 +4.5cm）',
  cotton: '微弹织物（舒展余量 +1.5cm）',
  wool: '天然毛呢（挺括微弹 +1.2cm）',
  denim: '原牛丹宁（结构定型 +1.0cm）',
  silk: '无弹真丝（建议保留顺滑垂坠余量）',
  leather: '立体皮革（低延展 · 重点看肩胸余量）',
};

interface SilhouettePatternSpec {
  zones: BodyMeasurementKey[];
  /** Pattern ease added on top of row body midpoint to form finished garment measurement */
  patternEase: Partial<Record<BodyMeasurementKey, number>>;
  /** Ideal comfortable finished ease range [min, max] relative to user's net body cm */
  idealEase: Partial<Record<BodyMeasurementKey, [number, number]>>;
  silhouetteIntent: string;
}

const SILHOUETTE_PATTERNS: Record<GarmentSilhouette, SilhouettePatternSpec> = {
  coat: {
    zones: ['shoulder', 'chest', 'waist', 'sleeve'],
    patternEase: { shoulder: 3.4, chest: 14, waist: 16, sleeve: 1.8 },
    idealEase: { shoulder: [1.5, 5.5], chest: [9, 19], waist: [10, 22], sleeve: [0.5, 3.2] },
    silhouetteIntent: '廓形大衣版型（预留内搭叠加空间）',
  },
  blazer: {
    zones: ['shoulder', 'chest', 'waist', 'sleeve'],
    patternEase: { shoulder: 1.8, chest: 8.5, waist: 10, sleeve: 0.8 },
    idealEase: { shoulder: [0.6, 3.0], chest: [5, 12], waist: [6, 15], sleeve: [-0.5, 2.0] },
    silhouetteIntent: '建筑感收腰西装（强调清晰肩线）',
  },
  jacket: {
    zones: ['shoulder', 'chest', 'waist', 'sleeve'],
    patternEase: { shoulder: 2.2, chest: 10.5, waist: 11.5, sleeve: 1.1 },
    idealEase: { shoulder: [0.8, 3.8], chest: [6, 14.5], waist: [7, 16], sleeve: [-0.5, 2.4] },
    silhouetteIntent: '利落短夹克版型（活动舒展且不压身高）',
  },
  knit: {
    zones: ['shoulder', 'chest', 'waist', 'sleeve'],
    patternEase: { shoulder: 1.0, chest: 6.0, waist: 7.0, sleeve: 0.6 },
    idealEase: { shoulder: [-0.5, 2.8], chest: [2, 10], waist: [3, 12], sleeve: [-0.8, 2.2] },
    silhouetteIntent: '亲肤针织版型（兼具弹力包裹与叠穿适配）',
  },
  shirt: {
    zones: ['shoulder', 'chest', 'waist', 'sleeve'],
    patternEase: { shoulder: 1.6, chest: 8.5, waist: 10.5, sleeve: 0.7 },
    idealEase: { shoulder: [0.5, 3.0], chest: [5, 12.5], waist: [6, 15], sleeve: [-0.5, 2.0] },
    silhouetteIntent: '直筒衬衣/真丝上衣（强调流畅悬垂）',
  },
  tee: {
    zones: ['shoulder', 'chest', 'waist'],
    patternEase: { shoulder: 1.8, chest: 8.0, waist: 9.5 },
    idealEase: { shoulder: [0.4, 3.2], chest: [4, 12], waist: [5, 14] },
    silhouetteIntent: '日常合体基础版型',
  },
  trousers: {
    zones: ['waist', 'hip'],
    patternEase: { waist: 2.5, hip: 6.5 },
    idealEase: { waist: [1.0, 4.5], hip: [3.5, 9.5] },
    silhouetteIntent: '高腰西装直筒裤（腰头贴合、胯部利落）',
  },
  'wide-pants': {
    zones: ['waist', 'hip'],
    patternEase: { waist: 2.5, hip: 11.0 },
    idealEase: { waist: [1.0, 4.5], hip: [7.0, 15.5] },
    silhouetteIntent: '垂感阔腿版型（突出腰细腿长纵深感）',
  },
  skirt: {
    zones: ['waist', 'hip'],
    patternEase: { waist: 2.2, hip: 13.0 },
    idealEase: { waist: [0.8, 4.2], hip: [7.5, 20.0] },
    silhouetteIntent: '高腰百褶/伞摆裙型（包容胯部线条）',
  },
  dress: {
    zones: ['shoulder', 'chest', 'waist', 'hip'],
    patternEase: { shoulder: 0.8, chest: 5.0, waist: 6.0, hip: 8.0 },
    idealEase: { shoulder: [-0.4, 2.2], chest: [2.0, 8.5], waist: [2.5, 10.0], hip: [4.0, 12.5] },
    silhouetteIntent: '直身修长连衣裙（注重胸腰臀连贯过渡）',
  },
  boots: {
    zones: [],
    patternEase: {},
    idealEase: {},
    silhouetteIntent: '建筑感踝靴版型',
  },
  loafers: {
    zones: [],
    patternEase: {},
    idealEase: {},
    silhouetteIntent: '经典乐福/休闲鞋楦',
  },
};

const ZONE_LABELS: Record<BodyMeasurementKey, string> = {
  shoulder: '肩宽',
  chest: '胸围',
  waist: '腰围',
  hip: '臀围',
  sleeve: '袖长',
};

function mid(range: SizeRange): number {
  return (range.min + range.max) / 2;
}

function halfSpan(range: SizeRange): number {
  return Math.max(1, (range.max - range.min) / 2);
}

function getProfileMeasurement(
  profile: VirtualSelfProfile,
  key: BodyMeasurementKey,
): number {
  switch (key) {
    case 'shoulder':
      return profile.shoulderCm;
    case 'chest':
      return profile.chestCm;
    case 'waist':
      return profile.waistCm;
    case 'hip':
      return profile.hipCm;
    case 'sleeve':
      return profile.sleeveCm;
  }
}

function getRowRange(row: SizeChartRow, key: BodyMeasurementKey): SizeRange {
  return row[key];
}

/**
 * Classifies body silhouette from anthropometric ratios to personalize styling & fit notes.
 */
export function classifyBodyShape(profile: VirtualSelfProfile): BodyShapeAssessment {
  const { heightCm, shoulderCm, chestCm, waistCm, hipCm } = profile;

  if (hipCm - chestCm >= 9 || hipCm / Math.max(35, shoulderCm) >= 2.48) {
    return {
      shapeCode: 'A',
      shapeLabel: '优雅梨形',
      note: '下装优先按臀围选码，上装可突出肩线与高腰比例',
    };
  }
  if (shoulderCm >= 44 && shoulderCm * 2.12 > hipCm + 3) {
    return {
      shapeCode: 'V',
      shapeLabel: '宽肩挺拔型',
      note: '外套重点核对肩宽与袖长，落肩或微垫肩剪裁更利落',
    };
  }
  if (chestCm - waistCm >= 20 && hipCm - waistCm >= 24 && Math.abs(chestCm - hipCm) <= 10) {
    return {
      shapeCode: 'X',
      shapeLabel: '匀称沙漏型',
      note: '收腰西装、旗袍及系带大衣能最大化展现腰臀曲线',
    };
  }
  if (heightCm >= 174 && waistCm <= 64 && hipCm <= 91) {
    return {
      shapeCode: 'I',
      shapeLabel: '纤细修长型',
      note: '袖长与衣长优先看身高段，微廓形剪裁更具纵深层次',
    };
  }
  return {
    shapeCode: 'H',
    shapeLabel: '标准 H 型',
    note: '肩胸腰臀均衡，多数标准码直筒与建筑感廓形均可直接驾驭',
  };
}

/**
 * Matches the user's anthropometric measurements against STANDARD_SIZE_CHART.
 */
export function matchBaseBodySize(profile: VirtualSelfProfile): BaseSizeMatch {
  const weights: Record<BodyMeasurementKey, number> = {
    shoulder: 0.22,
    chest: 0.28,
    waist: 0.24,
    hip: 0.16,
    sleeve: 0.1,
  };

  const scored = STANDARD_SIZE_CHART.map((row, index) => {
    let weightedDist = 0;
    (Object.keys(weights) as BodyMeasurementKey[]).forEach((key) => {
      const value = getProfileMeasurement(profile, key);
      const range = getRowRange(row, key);
      const dist = Math.abs(value - mid(range)) / halfSpan(range);
      // Slight penalty for exceeding upper bound (too tight) vs lower bound
      const tightPenalty = value > range.max ? 0.35 * ((value - range.max) / halfSpan(range)) : 0;
      weightedDist += (dist + tightPenalty) * weights[key];
    });
    const score = Math.round(Math.max(40, Math.min(99, 100 - weightedDist * 19)));
    return { row, index, weightedDist, score };
  });

  const sorted = [...scored].sort((a, b) => a.weightedDist - b.weightedDist);
  const best = sorted[0];
  const second = sorted[1] ?? sorted[0];

  const sizeScores = scored.reduce(
    (acc, item) => {
      acc[item.row.size] = item.score;
      return acc;
    },
    {} as Record<SizeCode, number>,
  );

  return {
    primarySize: best.row.size,
    alternateSize: second.row.size,
    cnSpec: best.row.cnSpec,
    euSize: best.row.euSize,
    matchedRowIndex: best.index,
    confidencePct: best.score,
    sizeScores,
  };
}

/**
 * Adjusts silhouette pattern specs for specialized pieces (e.g., sleeveless velvet vest,
 * slim-cut qipao dress, wrap-waist MaMian skirt) so fit deductions match real tailoring.
 */
function resolveGarmentPatternSpec(garment: Garment): SilhouettePatternSpec {
  const base = SILHOUETTE_PATTERNS[garment.silhouette];
  const name = garment.name;

  if (name.includes('马甲') || name.includes('背心')) {
    return {
      ...base,
      zones: ['shoulder', 'chest', 'waist'],
      patternEase: { shoulder: 0.4, chest: 7.5, waist: 8.5 },
      idealEase: { shoulder: [-0.8, 2.2], chest: [4.5, 11.5], waist: [5.0, 13.0] },
      silhouetteIntent: '无袖马甲版型（重点核对肩领与叠穿胸围）',
    };
  }

  if (name.includes('旗袍')) {
    return {
      ...base,
      zones: ['shoulder', 'chest', 'waist', 'hip'],
      patternEase: { shoulder: 0.4, chest: 3.5, waist: 4.0, hip: 5.5 },
      idealEase: { shoulder: [-0.5, 1.5], chest: [1.5, 5.5], waist: [1.8, 6.0], hip: [2.5, 8.0] },
      silhouetteIntent: '修身改良旗袍（精准勾勒肩胸腰臀曲线）',
    };
  }

  if (name.includes('马面')) {
    return {
      ...base,
      zones: ['waist', 'hip'],
      patternEase: { waist: 3.0, hip: 22.0 },
      idealEase: { waist: [0.5, 5.5], hip: [10.0, 30.0] },
      silhouetteIntent: '一片式褶裥马面裙（腰围系带可调、臀围宽裕）',
    };
  }

  if (name.includes('风衣') || name.includes('开衫')) {
    return {
      ...base,
      patternEase: {
        shoulder: (base.patternEase.shoulder ?? 2.4) + 0.8,
        chest: (base.patternEase.chest ?? 11) + 2.0,
        waist: (base.patternEase.waist ?? 12) + 2.5,
        sleeve: (base.patternEase.sleeve ?? 1.2) + 0.5,
      },
      idealEase: {
        shoulder: [1.0, 5.8],
        chest: [8.0, 20.0],
        waist: [9.0, 22.0],
        sleeve: [0.0, 3.5],
      },
      silhouetteIntent: name.includes('风衣')
        ? '插肩/落肩风衣版型（兼容多层次叠穿）'
        : '松弛开衫版型（柔润垂坠、肩袖包容度高）',
    };
  }

  return base;
}

function evaluateGarmentAtSize(
  garment: Garment,
  profile: VirtualSelfProfile,
  row: SizeChartRow,
  spec: SilhouettePatternSpec,
  preference: FitPreference = 'standard',
): {
  fitScore: number;
  zones: GarmentFitZoneAssessment[];
  tightCount: number;
  looseCount: number;
} {
  const stretchBonus = FABRIC_STRETCH_BONUS_CM[garment.fabric];
  const prefShift = preference === 'fitted' ? -1.4 : preference === 'relaxed' ? 2.2 : 0;
  const zones: GarmentFitZoneAssessment[] = [];
  let penaltySum = 0;
  let tightCount = 0;
  let looseCount = 0;

  for (const key of spec.zones) {
    const bodyCm = getProfileMeasurement(profile, key);
    const patternEase = spec.patternEase[key] ?? 4;
    const baseIdeal = spec.idealEase[key] ?? [1, 8];
    const zoneShift = key === 'sleeve' ? prefShift * 0.35 : key === 'shoulder' ? prefShift * 0.5 : prefShift;
    const ideal: [number, number] = [
      Number((baseIdeal[0] + zoneShift).toFixed(1)),
      Number((baseIdeal[1] + zoneShift).toFixed(1)),
    ];
    const garmentCm = Number((mid(getRowRange(row, key)) + patternEase).toFixed(1));
    const easeCm = Number((garmentCm - bodyCm).toFixed(1));
    // Sleeve length does not stretch circumferentially like chest/waist/hip
    const effectiveStretch = key === 'sleeve' ? 0.3 : key === 'shoulder' ? stretchBonus * 0.35 : stretchBonus;

    const [minIdeal, maxIdeal] = ideal;
    const span = Math.max(1.5, maxIdeal - minIdeal);
    const centerIdeal = (minIdeal + maxIdeal) / 2;

    let status: ZoneFitStatus;
    let statusLabel: string;
    let verdict: string;

    if (easeCm + effectiveStretch < minIdeal - 1.2) {
      status = 'tight';
      statusLabel = key === 'sleeve' ? '偏短' : '偏紧';
      verdict =
        key === 'sleeve'
          ? `袖长略短约 ${Math.abs(easeCm - minIdeal).toFixed(1)}cm，抬臂易露腕`
          : `余量偏紧，建议选大一码以保证活动舒适度`;
      tightCount += 1;
      penaltySum += (minIdeal - (easeCm + effectiveStretch)) * (key === 'sleeve' ? 4.2 : 6.2);
    } else if (easeCm < minIdeal) {
      status = 'fitted';
      statusLabel = key === 'sleeve' ? '利落齐腕' : '修身贴合';
      verdict =
        key === 'sleeve'
          ? '利落齐腕线，叠穿手表或手链比例清爽'
          : `呈贴合线条${effectiveStretch >= 2 ? '，针织弹力可舒适贴身' : '，内搭宜选薄款'}`;
      penaltySum += (minIdeal - easeCm) * 1.9;
    } else if (easeCm <= maxIdeal) {
      status = 'ideal';
      statusLabel = '标准合体';
      verdict =
        key === 'sleeve'
          ? '袖口恰落虎口上方，垂坠自然'
          : `余量 ${easeCm >= 0 ? `+${easeCm}` : easeCm}cm，契合版型理想呼吸感`;
      penaltySum += (Math.abs(easeCm - centerIdeal) / span) * 2.4;
    } else if (easeCm <= maxIdeal + span * 0.65) {
      status = 'relaxed';
      statusLabel = key === 'sleeve' ? '微长覆盖' : '松弛廓形';
      verdict =
        key === 'sleeve'
          ? '袖口微盖手背，可轻挽袖口呈现随性感'
          : '廓形偏松弛，适合内叠针织或打造慵懒气场';
      penaltySum += (easeCm - maxIdeal) * 2.1;
    } else {
      status = 'loose';
      statusLabel = key === 'sleeve' ? '偏长' : '偏宽大';
      verdict =
        key === 'sleeve'
          ? `袖长偏余约 ${(easeCm - maxIdeal).toFixed(1)}cm，建议小一码或微改袖口`
          : '余量明显偏宽，建议尝试小一码以收束轮廓';
      looseCount += 1;
      penaltySum += (easeCm - maxIdeal) * 4.4;
    }

    // Map easeCm into 0..100 gauge where [30..70] corresponds to [minIdeal..maxIdeal]
    const normalized = 30 + ((easeCm - minIdeal) / span) * 40;
    const gaugePos = Math.round(Math.max(4, Math.min(96, normalized)));

    zones.push({
      key,
      label: ZONE_LABELS[key],
      bodyCm,
      garmentCm,
      easeCm,
      idealEaseRange: ideal,
      status,
      statusLabel,
      gaugePos,
      verdict,
    });
  }

  const fitScore = Math.round(Math.max(42, Math.min(99, 98 - penaltySum)));
  return { fitScore, zones, tightCount, looseCount };
}

/**
 * Deduces the optimal garment size and per-zone ease breakdown for a specific garment
 * against the user's anthropometric profile (with optional manual size comparison).
 */
export function deduceGarmentFit(
  garment: Garment,
  profile: VirtualSelfProfile,
  overrideSize?: SizeCode,
  preference: FitPreference = 'standard',
): GarmentFitDeduction {
  const baseMatch = matchBaseBodySize(profile);

  if (garment.category === 'shoes') {
    const euShoeSize = Math.round(
      Math.max(35, Math.min(44, 35.2 + (profile.heightCm - 155) * 0.24)),
    );
    return {
      garmentId: garment.id,
      garmentName: garment.name,
      recommendedSize: baseMatch.primarySize,
      selectedSize: overrideSize ?? baseMatch.primarySize,
      cnSpec: baseMatch.cnSpec,
      euSize: `EU ${euShoeSize}`,
      isFootwear: true,
      euShoeSize,
      overallStatus: 'ideal',
      overallLabel: `推荐 EU ${euShoeSize} 码`,
      fitScore: 94,
      fabricStretchLabel: FABRIC_STRETCH_LABEL[garment.fabric],
      zones: [],
      summary: `结合身高 ${profile.heightCm}cm 脚型比例推导，建议首选 EU ${euShoeSize} 码。`,
      tailoringTip:
        garment.silhouette === 'boots'
          ? '秋冬搭配厚羊毛袜时，可考虑大半码以保持前掌舒展。'
          : '皮革鞋楦穿着 2–3 次后会微幅贴合脚背，按标准码入手即可。',
    };
  }

  const spec = resolveGarmentPatternSpec(garment);
  const evaluations = STANDARD_SIZE_CHART.map((row) => ({
    row,
    evalResult: evaluateGarmentAtSize(garment, profile, row, spec, preference),
  }));

  const best = [...evaluations].sort((a, b) => {
    // Prefer zero tight zones first, then highest fitScore
    if (a.evalResult.tightCount !== b.evalResult.tightCount) {
      return a.evalResult.tightCount - b.evalResult.tightCount;
    }
    return b.evalResult.fitScore - a.evalResult.fitScore;
  })[0];

  const activeEntry =
    (overrideSize ? evaluations.find((e) => e.row.size === overrideSize) : undefined) ?? best;
  const { row, evalResult } = activeEntry;

  let overallStatus: GarmentFitDeduction['overallStatus'] = 'ideal';
  let overallLabel = '精准合身';
  if (evalResult.tightCount > 0) {
    overallStatus = 'tailor';
    overallLabel = '局部偏紧 · 建议升码';
  } else if (evalResult.looseCount > 0) {
    overallStatus = 'relaxed';
    overallLabel = '廓形偏宽 · 可考虑降码';
  } else if (evalResult.zones.some((z) => z.status === 'fitted')) {
    overallStatus = 'snug';
    overallLabel = '修身贴合';
  } else if (evalResult.zones.some((z) => z.status === 'relaxed')) {
    overallStatus = 'relaxed';
    overallLabel = '松弛适中';
  }

  const tightZone = evalResult.zones.find((z) => z.status === 'tight');
  const looseZone = evalResult.zones.find((z) => z.status === 'loose');
  const sleeveZone = evalResult.zones.find((z) => z.key === 'sleeve');

  let summary = `${spec.silhouetteIntent}，${row.size}（${row.cnSpec}）与当前身材契合度 ${evalResult.fitScore}%。`;
  if (overrideSize && overrideSize !== best.row.size) {
    summary = `当前试看 ${row.size} 码（契合度 ${evalResult.fitScore}%）；系统推导最优码为 ${best.row.size}（${best.row.cnSpec}）。`;
  }

  let tailoringTip = '各关键围度余量均衡，按此尺码可直接上身呈现标准廓形。';
  if (tightZone) {
    tailoringTip = `${tightZone.label}为主要制约部位（余量 ${tightZone.easeCm >= 0 ? `+${tightZone.easeCm}` : tightZone.easeCm}cm），优先改选 ${best.row.size} 码更舒展。`;
  } else if (looseZone) {
    tailoringTip = `${looseZone.label}余量较大，若偏好利落剪裁可下调至 ${best.row.size} 码，或借腰带/挽袖收束比例。`;
  } else if (sleeveZone && sleeveZone.status === 'relaxed') {
    tailoringTip = '肩胸合体且袖长微余，轻挽半折袖口能进一步拉升腕部精致度。';
  } else if (garment.fabric === 'silk' || garment.fabric === 'leather') {
    tailoringTip = `${FABRIC_STRETCH_LABEL[garment.fabric]}，此码在保证挺括线条的同时避免拉扯。`;
  }

  return {
    garmentId: garment.id,
    garmentName: garment.name,
    recommendedSize: best.row.size,
    selectedSize: row.size,
    cnSpec: row.cnSpec,
    euSize: `EU ${row.euSize}`,
    isFootwear: false,
    overallStatus,
    overallLabel,
    fitScore: evalResult.fitScore,
    fabricStretchLabel: FABRIC_STRETCH_LABEL[garment.fabric],
    zones: evalResult.zones,
    summary,
    tailoringTip,
  };
}

export interface OutfitFitSummary {
  items: Array<{ garment: Garment; deduction: GarmentFitDeduction }>;
  averageScore: number;
  headline: string;
}

/**
 * Evaluates all currently worn garments at once to produce a scannable full-outfit fit overview.
 */
export function deduceOutfitFitSummary(
  garments: Garment[],
  profile: VirtualSelfProfile,
  preference: FitPreference = 'standard',
): OutfitFitSummary {
  const items = garments.map((garment) => ({
    garment,
    deduction: deduceGarmentFit(garment, profile, undefined, preference),
  }));

  if (items.length === 0) {
    return {
      items: [],
      averageScore: 0,
      headline: '点选任意单品即可自动推导推荐尺码与围度余量',
    };
  }

  const averageScore = Math.round(
    items.reduce((acc, item) => acc + item.deduction.fitScore, 0) / items.length,
  );
  const needsAttention = items.filter((item) => item.deduction.overallStatus === 'tailor');
  const headline =
    needsAttention.length > 0
      ? `整套合身度 ${averageScore} 分 · 建议重点留意 ${needsAttention[0].garment.name} 尺码余量`
      : `整套 ${items.length} 件均已匹配最优尺码 · 平均合身度 ${averageScore} 分`;

  return { items, averageScore, headline };
}
