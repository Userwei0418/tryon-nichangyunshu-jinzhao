import type {
  Garment,
  GarmentCategory,
  GarmentStatus,
  OccasionId,
  OutfitSelection,
  SavedLook,
  StorageZone,
  WeatherPresetId,
  WearLog,
} from '../types/wardrobe';
import {
  analyzeOutfitHarmony,
  CATEGORY_LABELS,
  hexToRgb,
  resolveWornGarments,
} from './wardrobeLogic';

export const WEATHER_PRESETS: Record<
  WeatherPresetId,
  {
    id: WeatherPresetId;
    label: string;
    tempRange: string;
    summary: string;
    targetWarmth: number;
    requiresOuterwear: boolean;
    preferRemovableLayer: boolean;
    preferWaterResistant: boolean;
  }
> = {
  chilly: {
    id: 'chilly',
    label: '微冷',
    tempRange: '8–15°C',
    summary: '体感偏凉，优先毛呢大衣与保暖针织叠穿',
    targetWarmth: 8.5,
    requiresOuterwear: true,
    preferRemovableLayer: false,
    preferWaterResistant: false,
  },
  'temp-swing': {
    id: 'temp-swing',
    label: '大温差',
    tempRange: '10–22°C',
    summary: '早晚微凉午后回暖，推荐可脱卸外套配完整内搭',
    targetWarmth: 7.0,
    requiresOuterwear: true,
    preferRemovableLayer: true,
    preferWaterResistant: false,
  },
  mild: {
    id: 'mild',
    label: '舒适',
    tempRange: '18–24°C',
    summary: '轻盈通风，西装轻外搭或单穿质感上装皆宜',
    targetWarmth: 4.5,
    requiresOuterwear: false,
    preferRemovableLayer: false,
    preferWaterResistant: false,
  },
  warm: {
    id: 'warm',
    label: '偏热',
    tempRange: '25–32°C',
    summary: '避开厚重毛呢外套，优先透气府绸、真丝与轻薄裙装',
    targetWarmth: 2.6,
    requiresOuterwear: false,
    preferRemovableLayer: false,
    preferWaterResistant: false,
  },
  rainy: {
    id: 'rainy',
    label: '微雨',
    tempRange: '12–18°C',
    summary: '湿冷防泼优先，优先利落皮靴、防风外搭与深色耐脏下装',
    targetWarmth: 7.2,
    requiresOuterwear: true,
    preferRemovableLayer: true,
    preferWaterResistant: true,
  },
};

export const OCCASION_META: Record<
  OccasionId,
  { id: OccasionId; label: string; shortNote: string }
> = {
  commute: { id: 'commute', label: '通勤', shortNote: '利落耐穿 · 全天候体面' },
  meeting: { id: 'meeting', label: '重要会议', shortNote: '挺括剪裁 · 专业气场' },
  casual: { id: 'casual', label: '休闲逛街', shortNote: '松弛层次 · 久走舒适' },
  date: { id: 'date', label: '约会', shortNote: '质感柔和 · 氛围突出' },
  'neo-chinese': {
    id: 'neo-chinese',
    label: '新中式日常',
    shortNote: '现代利落 · 华裳古今混搭',
  },
};

export const STATUS_META: Record<
  GarmentStatus,
  { id: GarmentStatus; label: string; shortLabel: string; canRecommend: boolean }
> = {
  available: {
    id: 'available',
    label: '当前可穿',
    shortLabel: '可穿',
    canRecommend: true,
  },
  laundry: {
    id: 'laundry',
    label: '待洗',
    shortLabel: '待洗',
    canRecommend: false,
  },
  'dry-clean': {
    id: 'dry-clean',
    label: '干洗中',
    shortLabel: '干洗',
    canRecommend: false,
  },
  stored: {
    id: 'stored',
    label: '换季封存',
    shortLabel: '封存',
    canRecommend: false,
  },
};

export const STORAGE_ZONES: StorageZone[] = [
  '主卧挂衣区',
  '折叠抽屉',
  '玄关鞋柜',
  '换季收纳箱',
  '真空收纳袋',
  '华裳专柜',
];

export function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayIsoDate(): string {
  return formatIsoDate(new Date());
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return formatIsoDate(dt);
}

export function daysBetweenIso(earlierIso: string, laterIso: string): number {
  const [y1, m1, d1] = earlierIso.split('-').map(Number);
  const [y2, m2, d2] = laterIso.split('-').map(Number);
  const t1 = Date.UTC(y1, (m1 || 1) - 1, d1 || 1);
  const t2 = Date.UTC(y2, (m2 || 1) - 1, d2 || 1);
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
}

export function getDefaultWashThreshold(category: GarmentCategory): number {
  switch (category) {
    case 'top':
      return 2;
    case 'dress':
      return 2;
    case 'bottom':
      return 4;
    case 'outerwear':
      return 8;
    case 'shoes':
      return 15;
  }
}

export function getDefaultStorageZone(garment: Pick<Garment, 'category' | 'sourceModule'>): StorageZone {
  if (garment.sourceModule === 'huashang') return '华裳专柜';
  switch (garment.category) {
    case 'shoes':
      return '玄关鞋柜';
    case 'top':
      return '折叠抽屉';
    default:
      return '主卧挂衣区';
  }
}

export function getDefaultWarmth(
  garment: Pick<Garment, 'category' | 'fabric' | 'season'>,
): 1 | 2 | 3 | 4 | 5 {
  if (garment.category === 'outerwear') {
    if (garment.season === '冬季' || garment.fabric === 'wool') return 5;
    if (garment.fabric === 'leather') return 4;
    return 3;
  }
  if (garment.category === 'top') {
    if (garment.fabric === 'knit') return 4;
    if (garment.season === '夏季') return 1;
    return 2;
  }
  if (garment.category === 'dress') {
    return garment.fabric === 'silk' ? 2 : 3;
  }
  if (garment.category === 'bottom') {
    return garment.fabric === 'silk' ? 2 : 3;
  }
  return garment.season === '冬季' ? 4 : 2;
}

export interface NormalizedGarment extends Garment {
  sourceModule: 'yixu' | 'huashang';
  warmthLevel: 1 | 2 | 3 | 4 | 5;
  waterResistant: boolean;
  occasions: OccasionId[];
  status: GarmentStatus;
  storageLocation: StorageZone;
  wearCount: number;
  wearsSinceWash: number;
  washThreshold: number;
}

export function normalizeGarment(g: Garment): NormalizedGarment {
  const sourceModule = g.sourceModule ?? 'yixu';
  return {
    ...g,
    sourceModule,
    warmthLevel: g.warmthLevel ?? getDefaultWarmth(g),
    waterResistant:
      g.waterResistant ?? (g.fabric === 'leather' || g.category === 'shoes'),
    occasions:
      g.occasions && g.occasions.length > 0
        ? g.occasions
        : sourceModule === 'huashang'
          ? ['neo-chinese', 'date', 'casual']
          : ['commute', 'casual'],
    status: g.status ?? 'available',
    storageLocation: g.storageLocation ?? getDefaultStorageZone(g),
    wearCount: typeof g.wearCount === 'number' ? g.wearCount : 0,
    wearsSinceWash: typeof g.wearsSinceWash === 'number' ? g.wearsSinceWash : 0,
    washThreshold: g.washThreshold ?? getDefaultWashThreshold(g.category),
  };
}

export function isGarmentNeedsWash(g: Garment): boolean {
  const ng = normalizeGarment(g);
  return ng.status === 'available' && ng.wearsSinceWash >= ng.washThreshold;
}

export function computeCpw(garment: Pick<Garment, 'price' | 'wearCount'>): number | null {
  if (!garment.price || garment.price <= 0) return null;
  const wears = Math.max(1, garment.wearCount ?? 0);
  return Math.round(garment.price / wears);
}

/**
 * Perceptual color harmony score (0..100) using RGB-to-Lab lightness & chroma spread.
 */
function rgbToLab(hex: string): { l: number; a: number; b: number } {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const rl = toLinear(r);
  const gl = toLinear(g);
  const bl = toLinear(b);
  const x = (rl * 0.4124 + gl * 0.3576 + bl * 0.1805) / 0.95047;
  const y = (rl * 0.2126 + gl * 0.7152 + bl * 0.0722) / 1.0;
  const z = (rl * 0.0193 + gl * 0.1192 + bl * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return {
    l: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

export function scoreColorHarmony(garments: Garment[]): number {
  if (garments.length <= 1) return 82;
  const labs = garments.map((g) => rgbToLab(g.primaryColor));
  const lightnessValues = labs.map((p) => p.l);
  const chromas = labs.map((p) => Math.hypot(p.a, p.b));
  const lSpread = Math.max(...lightnessValues) - Math.min(...lightnessValues);
  const highChromaCount = chromas.filter((c) => c > 32).length;

  let score = 78;
  // Balanced luminance contrast (25..72 L*) looks architectural and composed
  if (lSpread >= 24 && lSpread <= 72) score += 16;
  else if (lSpread >= 12) score += 8;
  // Quiet editorial palette: at most 1 focal chromatic piece
  if (highChromaCount <= 1) score += 6;
  else if (highChromaCount >= 3) score -= 14;

  // Fabric texture diversity bonus
  const uniqueFabrics = new Set(garments.map((g) => g.fabric)).size;
  if (uniqueFabrics >= 2) score += 4;

  return Math.max(40, Math.min(100, Math.round(score)));
}

export function isSleeperGarment(garment: Garment, todayDate: string): boolean {
  const ng = normalizeGarment(garment);
  if (ng.status !== 'available') return false;
  if (!ng.lastWornDate) return ng.wearCount === 0;
  return daysBetweenIso(ng.lastWornDate, todayDate) >= 45;
}

export interface DailyEngineInput {
  wardrobe: Garment[];
  wearLogs: WearLog[];
  weather: WeatherPresetId;
  occasion: OccasionId;
  includeHuashang: boolean;
  lockedGarmentId?: string | null;
  todayDate?: string;
}

export interface DailyEngineResult {
  recommendations: import('../types/wardrobe').DailyRecommendation[];
  availableCount: number;
  excludedCounts: {
    laundry: number;
    dryClean: number;
    stored: number;
    yesterday: number;
  };
  coldStartState: 'empty' | 'partial' | 'ready';
}

interface CandidateScored {
  outfit: OutfitSelection;
  garments: NormalizedGarment[];
  totalScore: number;
  thermalScore: number;
  thermalNote: string;
  occasionScore: number;
  harmonyScore: number;
  harmonyLabel: string;
  freshnessScore: number;
  freshnessNote: string;
  includesHuashang: boolean;
  sleeperName?: string;
  key: string;
}

export function extractGarmentIds(outfit: OutfitSelection): string[] {
  return [
    outfit.outerwearId,
    outfit.topId,
    outfit.dressId,
    outfit.bottomId,
    outfit.shoesId,
  ].filter((id): id is string => Boolean(id));
}

export function generateDailyRecommendations(
  input: DailyEngineInput,
): DailyEngineResult {
  const todayDate = input.todayDate ?? getTodayIsoDate();
  const yesterdayDate = shiftIsoDate(todayDate, -1);
  const weatherMeta = WEATHER_PRESETS[input.weather];
  const normalizedAll = input.wardrobe.map(normalizeGarment);

  // Scope wardrobe by Huashang toggle (always include Huashang if occasion === 'neo-chinese' or locked item is Huashang)
  const lockedItem = input.lockedGarmentId
    ? normalizedAll.find((g) => g.id === input.lockedGarmentId) ?? null
    : null;
  const allowHuashang =
    input.includeHuashang ||
    input.occasion === 'neo-chinese' ||
    lockedItem?.sourceModule === 'huashang';

  const scoped = normalizedAll.filter(
    (g) => g.sourceModule === 'yixu' || allowHuashang,
  );

  // Physical status filter counts
  const laundryCount = scoped.filter((g) => g.status === 'laundry').length;
  const dryCleanCount = scoped.filter((g) => g.status === 'dry-clean').length;
  const storedCount = scoped.filter((g) => g.status === 'stored').length;

  const available = scoped.filter((g) => g.status === 'available');

  // Yesterday's worn garments (soft-excluded when alternatives exist)
  const yesterdayLog = input.wearLogs.find((l) => l.date === yesterdayDate);
  const yesterdayIds = new Set<string>(yesterdayLog?.garmentIds ?? []);
  const yesterdayCount = available.filter((g) => yesterdayIds.has(g.id)).length;

  const excludedCounts = {
    laundry: laundryCount,
    dryClean: dryCleanCount,
    stored: storedCount,
    yesterday: yesterdayCount,
  };

  if (available.length === 0) {
    return {
      recommendations: [],
      availableCount: 0,
      excludedCounts,
      coldStartState: 'empty',
    };
  }

  const tops = available.filter((g) => g.category === 'top');
  const bottoms = available.filter((g) => g.category === 'bottom');
  const dresses = available.filter((g) => g.category === 'dress');
  const outerwears = available.filter((g) => g.category === 'outerwear');
  const shoesList = available.filter((g) => g.category === 'shoes');

  const rawCombos: OutfitSelection[] = [];

  // Separates combos: top + bottom + optional outerwear + optional shoes
  const outerChoices: Array<NormalizedGarment | null> =
    weatherMeta.requiresOuterwear && outerwears.length > 0
      ? [...outerwears, null]
      : weatherMeta.id === 'warm'
        ? [null, ...outerwears.filter((o) => o.warmthLevel <= 3)]
        : [null, ...outerwears];

  const shoeChoices: Array<NormalizedGarment | null> =
    shoesList.length > 0 ? shoesList : [null];

  for (const top of tops) {
    for (const bottom of bottoms) {
      for (const outer of outerChoices) {
        // Pick best matching shoe deterministically to keep search space crisp
        const bestShoe =
          shoeChoices.find((s) => {
            if (!s) return true;
            if (weatherMeta.preferWaterResistant) return s.waterResistant;
            if (bottom.silhouette === 'skirt') return s.silhouette === 'loafers';
            return true;
          }) ?? shoeChoices[0];
        rawCombos.push({
          topId: top.id,
          bottomId: bottom.id,
          outerwearId: outer ? outer.id : null,
          dressId: null,
          shoesId: bestShoe ? bestShoe.id : null,
        });
      }
    }
  }

  // Dress combos
  for (const dress of dresses) {
    for (const outer of outerChoices) {
      const bestShoe =
        shoeChoices.find((s) =>
          weatherMeta.preferWaterResistant ? Boolean(s?.waterResistant) : true,
        ) ?? shoeChoices[0];
      rawCombos.push({
        topId: null,
        bottomId: null,
        dressId: dress.id,
        outerwearId: outer ? outer.id : null,
        shoesId: bestShoe ? bestShoe.id : null,
      });
    }
  }

  // Partial cold-start fallback when user only has 1–3 items and cannot form a full outfit
  if (rawCombos.length === 0) {
    const partialOutfit: OutfitSelection = {
      outerwearId: outerwears[0]?.id ?? null,
      topId: tops[0]?.id ?? null,
      bottomId: bottoms[0]?.id ?? null,
      dressId: tops.length === 0 && bottoms.length === 0 ? (dresses[0]?.id ?? null) : null,
      shoesId: shoesList[0]?.id ?? null,
    };
    const worn = resolveWornGarments(partialOutfit, available).list.map(normalizeGarment);
    const missingSlots: string[] = [];
    if (!partialOutfit.dressId && !partialOutfit.topId) missingSlots.push('内搭上装');
    if (!partialOutfit.dressId && !partialOutfit.bottomId) missingSlots.push('下装裤裙');
    if (weatherMeta.requiresOuterwear && !partialOutfit.outerwearId) missingSlots.push('外套大衣');

    const harmony = analyzeOutfitHarmony(worn);
    return {
      recommendations: [
        {
          id: 'rec-partial-1',
          rankLabel: '已有单品起手方案',
          title: `基于当前 ${worn.length} 件单品的初始组合`,
          rationale:
            missingSlots.length > 0
              ? `已用你柜里现有的 ${worn.map((g) => g.name).join(' + ')} 起手；补录一件「${missingSlots[0]}」即可解锁完整三套方案。`
              : '已用你柜里现有单品组合出今日穿着。',
          outfit: partialOutfit,
          garments: worn,
          paletteHexes: harmony.palette,
          isPartial: true,
          missingSlotHint:
            missingSlots.length > 0 ? `还缺：${missingSlots.join(' / ')}` : undefined,
          explanation: {
            totalScore: 76,
            thermalScore: 74,
            thermalNote: `${weatherMeta.label}（${weatherMeta.tempRange}）· 补齐缺失品类后可精算叠穿保暖分`,
            occasionScore: 78,
            harmonyScore: scoreColorHarmony(worn),
            harmonyLabel: harmony.label,
            freshnessScore: 85,
            freshnessNote: '新入柜单品，尚无重复穿着记录',
            excludedCounts,
            includesHuashang: worn.some((g) => g.sourceModule === 'huashang'),
          },
        },
      ],
      availableCount: available.length,
      excludedCounts,
      coldStartState: 'partial',
    };
  }

  // Filter by lockedGarmentId if requested (e.g. Sleeper Awakening CTA)
  const filteredCombos =
    lockedItem && lockedItem.status === 'available'
      ? rawCombos.filter((c) => extractGarmentIds(c).includes(lockedItem.id))
      : rawCombos;
  const activeCombos = filteredCombos.length > 0 ? filteredCombos : rawCombos;

  const byId = new Map(available.map((g) => [g.id, g]));

  const scored: CandidateScored[] = activeCombos.map((outfit) => {
    const garments = extractGarmentIds(outfit)
      .map((id) => byId.get(id))
      .filter((g): g is NormalizedGarment => Boolean(g));

    // 1) Thermal CLO layering score (35%)
    const coreGarments = garments.filter((g) => g.category !== 'shoes');
    const warmthSum = coreGarments.reduce((acc, g) => acc + g.warmthLevel, 0);
    const diff = Math.abs(warmthSum - weatherMeta.targetWarmth);
    let thermalScore = Math.max(30, 100 - diff * 15);
    const hasOuter = Boolean(outfit.outerwearId);
    const hasInner = Boolean(outfit.topId || outfit.dressId);

    if (weatherMeta.requiresOuterwear) {
      if (hasOuter) thermalScore += 10;
      else thermalScore -= 26;
    }
    if (weatherMeta.id === 'warm' && hasOuter) {
      thermalScore -= 24;
    }
    if (weatherMeta.preferRemovableLayer && hasOuter && hasInner) {
      thermalScore += 12;
    }
    if (weatherMeta.preferWaterResistant) {
      const rainReadyCount = garments.filter((g) => g.waterResistant).length;
      thermalScore += rainReadyCount * 7;
    }
    thermalScore = Math.max(25, Math.min(100, Math.round(thermalScore)));

    const thermalNote = weatherMeta.preferRemovableLayer && hasOuter
      ? `${weatherMeta.label} ${weatherMeta.tempRange} · 可脱卸外套叠穿，室内脱外套内搭依然完整`
      : weatherMeta.id === 'warm'
        ? `${weatherMeta.label} ${weatherMeta.tempRange} · 轻薄透气结构（保暖指数 ${warmthSum.toFixed(0)}）`
        : `${weatherMeta.label} ${weatherMeta.tempRange} · 叠穿保暖指数 ${warmthSum.toFixed(0)} / 目标 ${weatherMeta.targetWarmth}`;

    // 2) Occasion match (25%)
    const occasionMatches = garments.filter((g) =>
      g.occasions.includes(input.occasion),
    ).length;
    let occasionScore = Math.round(
      52 + (occasionMatches / Math.max(1, garments.length)) * 48,
    );
    const includesHuashang = garments.some((g) => g.sourceModule === 'huashang');
    if (input.occasion === 'neo-chinese' && includesHuashang) {
      occasionScore = Math.min(100, occasionScore + 14);
    }
    if (input.occasion === 'meeting') {
      const hasStructured = garments.some(
        (g) =>
          g.silhouette === 'blazer' ||
          g.silhouette === 'coat' ||
          g.silhouette === 'shirt' ||
          g.silhouette === 'trousers',
      );
      if (hasStructured) occasionScore = Math.min(100, occasionScore + 8);
    }

    // 3) Perceptual CIELAB color harmony (20%)
    const harmonyScore = scoreColorHarmony(garments);
    const harmony = analyzeOutfitHarmony(garments);

    // 4) Freshness / yesterday dedup / >45d sleeper tracking (20%)
    let freshnessScore = 84;
    const repeatedYesterday = garments.filter(
      (g) => g.category !== 'shoes' && yesterdayIds.has(g.id),
    );
    const sleepers = garments.filter((g) => isSleeperGarment(g, todayDate));
    const needsWashCount = garments.filter((g) => isGarmentNeedsWash(g)).length;

    if (repeatedYesterday.length > 0) {
      freshnessScore -= repeatedYesterday.length * 16;
    }
    if (needsWashCount > 0) {
      freshnessScore -= needsWashCount * 6;
    }
    // Slight preference for proven wardrobe staples on Main Pick; sleepers shine in Slot 3
    const avgWear =
      garments.reduce((acc, g) => acc + g.wearCount, 0) / Math.max(1, garments.length);
    if (avgWear >= 6) {
      freshnessScore += 6;
    }
    freshnessScore = Math.max(25, Math.min(100, Math.round(freshnessScore)));

    const freshnessNote =
      sleepers.length > 0
        ? `唤醒久未穿着单品「${sleepers[0].name}」，提升衣橱复利`
        : repeatedYesterday.length > 0
          ? `含昨日穿过外套（其余内搭/下装已换新）`
          : `避开了昨日重复与待洗单品，穿着节奏均衡`;

    const totalScore = Math.round(
      thermalScore * 0.35 +
        occasionScore * 0.25 +
        harmonyScore * 0.2 +
        freshnessScore * 0.2,
    );

    return {
      outfit,
      garments,
      totalScore,
      thermalScore,
      thermalNote,
      occasionScore,
      harmonyScore,
      harmonyLabel: harmony.label,
      freshnessScore,
      freshnessNote,
      includesHuashang,
      sleeperName: sleepers[0]?.name,
      key: `${outfit.outerwearId ?? 'none'}|${outfit.topId ?? 'none'}|${outfit.bottomId ?? 'none'}|${outfit.dressId ?? 'none'}`,
    };
  });

  scored.sort((a, b) => b.totalScore - a.totalScore);

  // Select up to 3 diverse recommendations:
  // Slot 1: Best overall reliable Main Pick (prefer non-sleeper staple unless lockedGarmentId is set)
  // Slot 2: Style alternative with different outerwear AND different bottom/dress silhouette
  // Slot 3: Huashang Neo-Chinese mix (when enabled) OR Sleeper Awakening with distinct outerwear
  const picked: Array<{ item: CandidateScored; rankLabel: string; title: string }> = [];
  const usedKeys = new Set<string>();

  const first = lockedItem
    ? scored[0]
    : (scored.find((c) => !c.sleeperName) ?? scored[0]);
  if (first) {
    usedKeys.add(first.key);
    picked.push({
      item: first,
      rankLabel: lockedItem
        ? `围绕「${lockedItem.name.slice(0, 8)}」首选`
        : `今日主力 · ${OCCASION_META[input.occasion].label}`,
      title: buildLookTitle(first.garments),
    });
  }

  // Slot 2: Distinct silhouette / bottom / dress AND different outerwear
  const second =
    scored.find(
      (c) =>
        !usedKeys.has(c.key) &&
        (c.outfit.bottomId !== first?.outfit.bottomId ||
          c.outfit.dressId !== first?.outfit.dressId) &&
        c.outfit.outerwearId !== first?.outfit.outerwearId,
    ) ??
    scored.find(
      (c) =>
        !usedKeys.has(c.key) &&
        (c.outfit.bottomId !== first?.outfit.bottomId ||
          c.outfit.dressId !== first?.outfit.dressId ||
          c.outfit.topId !== first?.outfit.topId),
    );

  if (second) {
    usedKeys.add(second.key);
    picked.push({
      item: second,
      rankLabel: '风格备选 · 不同廓形',
      title: buildLookTitle(second.garments),
    });
  }

  // Slot 3: Prefer Huashang mix when enabled (and not already in slot 1/2), else Sleeper awakening with distinct outerwear
  let third: CandidateScored | undefined;
  let thirdLabel = '旧衣唤醒 · 衣橱复利';

  if (allowHuashang && !picked.some((p) => p.item.includesHuashang)) {
    third = scored.find((c) => !usedKeys.has(c.key) && c.includesHuashang);
    if (third) {
      thirdLabel = '华裳混搭 · 新中式日常';
    }
  }
  if (!third) {
    third =
      scored.find(
        (c) =>
          !usedKeys.has(c.key) &&
          Boolean(c.sleeperName) &&
          c.outfit.outerwearId !== first?.outfit.outerwearId &&
          c.outfit.outerwearId !== second?.outfit.outerwearId,
      ) ?? scored.find((c) => !usedKeys.has(c.key) && Boolean(c.sleeperName));
    if (third) {
      thirdLabel = '旧衣唤醒 · 提高复穿率';
    }
  }
  if (!third) {
    third =
      scored.find(
        (c) =>
          !usedKeys.has(c.key) &&
          c.outfit.outerwearId !== first?.outfit.outerwearId,
      ) ?? scored.find((c) => !usedKeys.has(c.key));
    thirdLabel = '轻盈备选 · 第三方案';
  }

  if (third) {
    usedKeys.add(third.key);
    picked.push({
      item: third,
      rankLabel: thirdLabel,
      title: buildLookTitle(third.garments),
    });
  }

  const recommendations = picked.map(({ item, rankLabel, title }, idx) => ({
    id: `rec-${idx + 1}-${item.key}`,
    rankLabel,
    title,
    rationale: buildHumanRationale(item, weatherMeta.label, OCCASION_META[input.occasion].label),
    outfit: item.outfit,
    garments: item.garments,
    paletteHexes: Array.from(new Set(item.garments.map((g) => g.primaryColor))),
    explanation: {
      totalScore: item.totalScore,
      thermalScore: item.thermalScore,
      thermalNote: item.thermalNote,
      occasionScore: item.occasionScore,
      harmonyScore: item.harmonyScore,
      harmonyLabel: item.harmonyLabel,
      freshnessScore: item.freshnessScore,
      freshnessNote: item.freshnessNote,
      excludedCounts,
      includesHuashang: item.includesHuashang,
      awakenedSleeperName: item.sleeperName,
    },
  }));

  return {
    recommendations,
    availableCount: available.length,
    excludedCounts,
    coldStartState: available.length < 4 ? 'partial' : 'ready',
  };
}

function buildLookTitle(garments: NormalizedGarment[]): string {
  const core = garments.filter((g) => g.category !== 'shoes').slice(0, 2);
  if (core.length === 0) return '简约单品组合';
  return core.map((g) => g.name.slice(0, 9)).join(' × ');
}

function buildHumanRationale(
  item: CandidateScored,
  weatherLabel: string,
  occasionLabel: string,
): string {
  if (item.includesHuashang) {
    const hs = item.garments.find((g) => g.sourceModule === 'huashang');
    return `将华裳单品「${hs?.name ?? '东方织物'}」融入现代${occasionLabel}廓形，适配${weatherLabel}体感，古今混搭不浮夸。`;
  }
  if (item.sleeperName) {
    return `顺应${weatherLabel}与${occasionLabel}需求，顺手唤醒沉睡单品「${item.sleeperName}」，${item.harmonyLabel}配色稳妥出彩。`;
  }
  return `契合${weatherLabel}体感与${occasionLabel}气场，${item.harmonyLabel}（和谐度 ${item.harmonyScore}），已自动避开待洗与封存衣物。`;
}

export function swapGarmentInOutfit(
  outfit: OutfitSelection,
  garment: Pick<Garment, 'id' | 'category'>,
): OutfitSelection {
  const next = { ...outfit };
  switch (garment.category) {
    case 'outerwear':
      next.outerwearId = garment.id;
      break;
    case 'top':
      next.topId = garment.id;
      next.dressId = null;
      break;
    case 'bottom':
      next.bottomId = garment.id;
      next.dressId = null;
      break;
    case 'dress':
      next.dressId = garment.id;
      next.topId = null;
      next.bottomId = null;
      break;
    case 'shoes':
      next.shoesId = garment.id;
      break;
  }
  return next;
}

/**
 * Pure state update when recording or modifying a day's actual WearLog.
 * Handles same-day updates cleanly so garment wearCount is never double-counted.
 */
export function recordDailyWear(params: {
  wardrobe: Garment[];
  wearLogs: WearLog[];
  date: string;
  outfit: OutfitSelection;
  weather: WeatherPresetId;
  occasion: OccasionId;
  source: WearLog['source'];
  note?: string;
}): { wardrobe: Garment[]; wearLogs: WearLog[]; log: WearLog } {
  const { wardrobe, wearLogs, date, outfit, weather, occasion, source, note } = params;
  const worn = resolveWornGarments(outfit, wardrobe).list;
  const newIds = worn.map((g) => g.id);
  const newIdSet = new Set(newIds);

  const existingLog = wearLogs.find((l) => l.date === date);
  const prevIdSet = new Set<string>(existingLog?.garmentIds ?? []);

  const updatedWardrobe = wardrobe.map((raw) => {
    const g = normalizeGarment(raw);
    const wasInPrev = prevIdSet.has(g.id);
    const isInNew = newIdSet.has(g.id);

    if (!wasInPrev && isInNew) {
      return {
        ...g,
        wearCount: g.wearCount + 1,
        wearsSinceWash: g.wearsSinceWash + 1,
        lastWornDate: !g.lastWornDate || date >= g.lastWornDate ? date : g.lastWornDate,
      };
    }
    if (wasInPrev && !isInNew) {
      return {
        ...g,
        wearCount: Math.max(0, g.wearCount - 1),
        wearsSinceWash: Math.max(0, g.wearsSinceWash - 1),
      };
    }
    return g;
  });

  const log: WearLog = {
    id: existingLog?.id ?? `wear-${date}`,
    date,
    outfit: { ...outfit },
    garmentIds: newIds,
    garmentNames: worn.map((g) => g.name),
    paletteHexes: Array.from(new Set(worn.map((g) => g.primaryColor))),
    weather,
    occasion,
    note,
    source,
  };

  const nextLogs = [log, ...wearLogs.filter((l) => l.date !== date)].sort((a, b) =>
    b.date.localeCompare(a.date),
  );

  return { wardrobe: updatedWardrobe, wearLogs: nextLogs, log };
}

/**
 * Updates physical status of a garment. Returning from laundry/dry-clean resets wearsSinceWash to 0.
 */
export function updateGarmentStatus(
  wardrobe: Garment[],
  garmentId: string,
  nextStatus: GarmentStatus,
): Garment[] {
  return wardrobe.map((raw) => {
    if (raw.id !== garmentId) return raw;
    const g = normalizeGarment(raw);
    const cleaned =
      nextStatus === 'available' && (g.status === 'laundry' || g.status === 'dry-clean');
    return {
      ...g,
      status: nextStatus,
      wearsSinceWash: cleaned ? 0 : g.wearsSinceWash,
    };
  });
}

/**
 * Batch-resets all garments currently in laundry or dry-clean back to 'available'
 * with wearsSinceWash reset to 0. Stored and already-available garments are untouched.
 */
export function resetAllCleaningGarments(wardrobe: Garment[]): Garment[] {
  return wardrobe.map((raw) => {
    const g = normalizeGarment(raw);
    if (g.status === 'laundry' || g.status === 'dry-clean') {
      return {
        ...g,
        status: 'available',
        wearsSinceWash: 0,
      };
    }
    return raw;
  });
}

export function updateGarmentStorage(
  wardrobe: Garment[],
  garmentId: string,
  storageLocation: StorageZone,
): Garment[] {
  return wardrobe.map((raw) =>
    raw.id === garmentId ? { ...normalizeGarment(raw), storageLocation } : raw,
  );
}

export interface WardrobeInsights {
  totalCount: number;
  availableCount: number;
  laundryCount: number;
  storedCount: number;
  huashangCount: number;
  needsWash: NormalizedGarment[];
  topWorn: Array<{ garment: NormalizedGarment; cpw: number | null }>;
  sleepers: Array<{ garment: NormalizedGarment; daysSinceWorn: number | null }>;
  loggedDaysThisMonth: number;
}

export function computeWardrobeInsights(
  wardrobe: Garment[],
  wearLogs: WearLog[],
  todayDate: string = getTodayIsoDate(),
): WardrobeInsights {
  const all = wardrobe.map(normalizeGarment);
  const availableCount = all.filter((g) => g.status === 'available').length;
  const laundryCount = all.filter(
    (g) => g.status === 'laundry' || g.status === 'dry-clean',
  ).length;
  const storedCount = all.filter((g) => g.status === 'stored').length;
  const huashangCount = all.filter((g) => g.sourceModule === 'huashang').length;

  const needsWash = all.filter((g) => isGarmentNeedsWash(g));

  const topWorn = [...all]
    .filter((g) => g.wearCount > 0)
    .sort((a, b) => b.wearCount - a.wearCount)
    .slice(0, 3)
    .map((garment) => ({
      garment,
      cpw: computeCpw(garment),
    }));

  const sleepers = all
    .filter((g) => isSleeperGarment(g, todayDate))
    .map((garment) => ({
      garment,
      daysSinceWorn: garment.lastWornDate
        ? daysBetweenIso(garment.lastWornDate, todayDate)
        : null,
    }))
    .sort((a, b) => (b.daysSinceWorn ?? 999) - (a.daysSinceWorn ?? 999));

  const monthPrefix = todayDate.slice(0, 7);
  const loggedDaysThisMonth = wearLogs.filter((l) =>
    l.date.startsWith(monthPrefix),
  ).length;

  return {
    totalCount: all.length,
    availableCount,
    laundryCount,
    storedCount,
    huashangCount,
    needsWash,
    topWorn,
    sleepers,
    loggedDaysThisMonth,
  };
}

export interface CalendarCell {
  date: string | null;
  dayNumber: number | null;
  isToday: boolean;
  log: WearLog | null;
}

export function buildMonthCalendarGrid(
  year: number,
  monthZeroBased: number,
  wearLogs: WearLog[],
  todayDate: string = getTodayIsoDate(),
): CalendarCell[] {
  const firstDay = new Date(year, monthZeroBased, 1);
  // Monday-first grid (0 = Mon ... 6 = Sun)
  const leadingBlanks = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthZeroBased + 1, 0).getDate();
  const byDate = new Map(wearLogs.map((l) => [l.date, l]));

  const cells: CalendarCell[] = [];
  for (let i = 0; i < leadingBlanks; i++) {
    cells.push({ date: null, dayNumber: null, isToday: false, log: null });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const date = `${year}-${String(monthZeroBased + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    cells.push({
      date,
      dayNumber: day,
      isToday: date === todayDate,
      log: byDate.get(date) ?? null,
    });
  }
  return cells;
}

export function buildInitialDemoWearLogs(
  wardrobe: Garment[],
  todayDate: string = getTodayIsoDate(),
): WearLog[] {
  const byId = new Map(wardrobe.map((g) => [g.id, g]));
  const makeLog = (
    offsetDays: number,
    outfit: OutfitSelection,
    weather: WeatherPresetId,
    occasion: OccasionId,
    note: string,
  ): WearLog => {
    const date = shiftIsoDate(todayDate, offsetDays);
    const ids = extractGarmentIds(outfit);
    const items = ids.map((id) => byId.get(id)).filter((g): g is Garment => Boolean(g));
    return {
      id: `seed-wear-${date}`,
      date,
      outfit,
      garmentIds: items.map((g) => g.id),
      garmentNames: items.map((g) => g.name),
      paletteHexes: Array.from(new Set(items.map((g) => g.primaryColor))),
      weather,
      occasion,
      note,
      source: 'today-pick',
    };
  };

  return [
    makeLog(
      -1,
      {
        outerwearId: 'charcoal-arch-blazer',
        topId: 'crisp-poplin-shirt',
        bottomId: 'indigo-wide-denim',
        dressId: null,
        shoesId: 'obsidian-penny-loafers',
      },
      'temp-swing',
      'commute',
      '昨日通勤方案 · 衬衫下班后已放待洗篮',
    ),
    makeLog(
      -3,
      {
        outerwearId: 'camel-wool-coat',
        topId: 'ivory-merino-knit',
        bottomId: 'oat-tailored-trousers',
        dressId: null,
        shoesId: 'espresso-ankle-boots',
      },
      'chilly',
      'meeting',
      '客户汇报日 · 暖驼配燕麦灰很稳重',
    ),
    makeLog(
      -5,
      {
        outerwearId: 'charcoal-arch-blazer',
        topId: 'ivory-merino-knit',
        bottomId: 'hs-mamian-skirt',
        dressId: null,
        shoesId: 'obsidian-penny-loafers',
      },
      'mild',
      'neo-chinese',
      '周末看展 · 西装配华裳青黛马面裙',
    ),
    makeLog(
      -7,
      {
        outerwearId: 'camel-wool-coat',
        topId: null,
        bottomId: null,
        dressId: 'obsidian-column-dress',
        shoesId: 'espresso-ankle-boots',
      },
      'chilly',
      'date',
      '晚间聚餐 · 极简柱状长裙外披羊毛大衣',
    ),
    makeLog(
      -8,
      {
        outerwearId: 'sage-storm-trench',
        topId: 'ivory-merino-knit',
        bottomId: 'indigo-wide-denim',
        dressId: null,
        shoesId: 'espresso-ankle-boots',
      },
      'rainy',
      'commute',
      '微雨通勤 · 烟灰防泼水风衣配切尔西靴干爽利落',
    ),
    makeLog(
      -10,
      {
        outerwearId: 'slate-cropped-jacket',
        topId: 'ivory-merino-knit',
        bottomId: 'oat-tailored-trousers',
        dressId: null,
        shoesId: 'espresso-ankle-boots',
      },
      'temp-swing',
      'casual',
      '周末咖啡与看书 · 短款植鞣皮衣配燕麦垂坠西裤',
    ),
    makeLog(
      -12,
      {
        outerwearId: null,
        topId: 'hs-pankou-top',
        bottomId: 'indigo-wide-denim',
        dressId: null,
        shoesId: 'obsidian-penny-loafers',
      },
      'mild',
      'neo-chinese',
      '晴朗午后 · 华裳月白盘扣短褂混搭原牛丹宁',
    ),
  ];
}

export function buildInitialDemoSavedLooks(wardrobe: Garment[]): SavedLook[] {
  const byId = new Map(wardrobe.map((g) => [g.id, g]));
  const makeLook = (
    id: string,
    title: string,
    outfit: OutfitSelection,
    occasion: OccasionId,
    favorite: boolean,
    note: string,
    snapshotDataUrl?: string,
  ): SavedLook => {
    const items = extractGarmentIds(outfit)
      .map((gid) => byId.get(gid))
      .filter((g): g is Garment => Boolean(g));
    return {
      id,
      title,
      createdAt: '2026-12-01',
      lightingMood: 'daylight',
      outfit,
      garmentNames: items.map((g) => g.name),
      paletteHexes: Array.from(new Set(items.map((g) => g.primaryColor))),
      snapshotDataUrl,
      note,
      occasion,
      favorite,
      includesHuashang: items.some((g) => g.sourceModule === 'huashang'),
    };
  };

  return [
    makeLook(
      'seed-look-commute',
      '秋冬松弛主力通勤',
      {
        outerwearId: 'camel-wool-coat',
        topId: 'ivory-merino-knit',
        bottomId: 'indigo-wide-denim',
        dressId: null,
        shoesId: 'espresso-ankle-boots',
      },
      'commute',
      true,
      '微冷与大温差日零失误组合，内搭完整可脱卸',
      '/src/assets/images/mirror_camel_denim_1796672288628.jpg',
    ),
    makeLook(
      'seed-look-neo-chinese',
      '青黛马面 · 现代西装新中式',
      {
        outerwearId: 'charcoal-arch-blazer',
        topId: 'ivory-merino-knit',
        bottomId: 'hs-mamian-skirt',
        dressId: null,
        shoesId: 'obsidian-penny-loafers',
      },
      'neo-chinese',
      true,
      '衣序私橱 × 华裳专柜跨模块混搭，看展与重要约会首选',
      '/src/assets/images/mirror_huashang_mix_1796704337260.jpg',
    ),
    makeLook(
      'seed-look-pankou-denim',
      '月白盘扣 · 原牛新中式日常',
      {
        outerwearId: null,
        topId: 'hs-pankou-top',
        bottomId: 'indigo-wide-denim',
        dressId: null,
        shoesId: 'obsidian-penny-loafers',
      },
      'neo-chinese',
      true,
      '华裳真丝盘扣短褂配深靛蓝原牛，不费力的东方知识分子气质',
      '/src/assets/images/mirror_huashang_pankou_1796709284683.jpg',
    ),
    makeLook(
      'seed-look-jacket-trousers',
      '短款植鞣皮衣 · 燕麦西裤',
      {
        outerwearId: 'slate-cropped-jacket',
        topId: 'ivory-merino-knit',
        bottomId: 'oat-tailored-trousers',
        dressId: null,
        shoesId: 'espresso-ankle-boots',
      },
      'casual',
      false,
      '短裁防风皮衣抬高腰线，配单褶西裤兼顾干练与松弛',
      '/src/assets/images/mirror_jacket_trousers_1796709284953.jpg',
    ),
    makeLook(
      'seed-look-evening',
      '晚间柱状极简礼服',
      {
        outerwearId: 'camel-wool-coat',
        topId: null,
        bottomId: null,
        dressId: 'obsidian-column-dress',
        shoesId: 'espresso-ankle-boots',
      },
      'date',
      false,
      '脱下大衣即刻切换轻礼服氛围',
      '/src/assets/images/mirror_camel_dress_1796672292536.jpg',
    ),
    makeLook(
      'seed-look-rainy-trench',
      '微雨烟灰风衣 · 原牛通勤',
      {
        outerwearId: 'sage-storm-trench',
        topId: 'ivory-merino-knit',
        bottomId: 'indigo-wide-denim',
        dressId: null,
        shoesId: 'espresso-ankle-boots',
      },
      'commute',
      true,
      '防泼水烟灰长款风衣叠穿象牙针织与原牛，微雨大温差日干爽挺括',
      '/src/assets/images/mirror_sage_trench_1796718058696.jpg',
    ),
    makeLook(
      'seed-look-velvet-vest',
      '黛绿丝绒马甲 · 香槟真丝新中式',
      {
        outerwearId: 'hs-velvet-vest',
        topId: 'champagne-silk-blouse',
        bottomId: 'oat-tailored-trousers',
        dressId: null,
        shoesId: 'obsidian-penny-loafers',
      },
      'neo-chinese',
      true,
      '华裳松黛绿云纹马甲叠穿香槟系带真丝衬衫与燕麦西裤，兼具东方贵气与职场利落感',
      '/src/assets/images/mirror_velvet_vest_look_1796719083237.jpg',
    ),
    makeLook(
      'seed-look-cardigan-casual',
      '雾霾蓝羊绒开衫 · 德训松弛日常',
      {
        outerwearId: 'mist-blue-cardigan',
        topId: 'ivory-merino-knit',
        bottomId: 'indigo-wide-denim',
        dressId: null,
        shoesId: 'ivory-minimal-sneakers',
      },
      'casual',
      false,
      '低饱和冷调雾霾蓝羊绒配深靛蓝原牛与米白德训鞋，周末松弛提气色',
      '/src/assets/images/mirror_cardigan_look_1796719084811.jpg',
    ),
    makeLook(
      'seed-look-hs-qipao',
      '墨竹提花旗袍长裙 · 东方轻礼服',
      {
        outerwearId: null,
        topId: null,
        bottomId: null,
        dressId: 'hs-qipao-dress',
        shoesId: 'obsidian-penny-loafers',
      },
      'neo-chinese',
      true,
      '华裳松烟墨竹暗纹改良旗袍配哑光乐福鞋，极简建筑线条适配看展与晚间约会',
      '/src/assets/images/mirror_hs_qipao_look_1796719085059.jpg',
    ),
    makeLook(
      'seed-look-navy-trench',
      '午夜海军蓝风衣 · 冷静高阶通勤',
      {
        outerwearId: 'navy-double-trench',
        topId: 'crisp-poplin-shirt',
        bottomId: 'oat-tailored-trousers',
        dressId: null,
        shoesId: 'obsidian-penny-loafers',
      },
      'commute',
      true,
      '防泼水双排扣长风衣配云白衬衫与燕麦西裤，应对微雨通勤零负担',
      '/src/assets/images/mirror_navy_trench_1796843136611.jpg',
    ),
    makeLook(
      'seed-look-mocha-suit',
      '摩卡静奢羊毛西服 · 阔肩气场',
      {
        outerwearId: 'mocha-relaxed-blazer',
        topId: 'champagne-silk-blouse',
        bottomId: 'mocha-wide-trousers',
        dressId: null,
        shoesId: 'espresso-ankle-boots',
      },
      'meeting',
      true,
      '同色系摩卡精纺羊毛西装套装叠穿香槟真丝，重要提案与晚宴皆体面',
      '/src/assets/images/mirror_mocha_suit_1796843136874.jpg',
    ),
    makeLook(
      'seed-look-cream-shearling',
      '奶油羊羔毛短夹克 · 暖冬松弛原牛',
      {
        outerwearId: 'cream-shearling-jacket',
        topId: 'ivory-merino-knit',
        bottomId: 'indigo-wide-denim',
        dressId: null,
        shoesId: 'caramel-suede-loafers',
      },
      'casual',
      false,
      '皮毛一体暖绒翻领短外套配高腰原牛与焦糖麂皮乐福，兼顾保暖与比例',
      '/src/assets/images/mirror_cream_shearling_1796869268829.jpg',
    ),
    makeLook(
      'seed-look-hs-celadon',
      '天青竹影短褂 · 宋韵雅致新中式',
      {
        outerwearId: 'hs-celadon-jacket',
        topId: 'hs-pankou-top',
        bottomId: 'sage-pleated-skirt',
        dressId: null,
        shoesId: 'obsidian-penny-loafers',
      },
      'neo-chinese',
      true,
      '华裳雨过天青墨竹提花短褂配飘逸真丝百褶裙，温润清雅如宋瓷',
      '/src/assets/images/mirror_hs_celadon_jacket_1796869273408.jpg',
    ),
    makeLook(
      'seed-look-hs-xiangyunsha',
      '乌金香云纱长衫 · 非遗东方高定',
      {
        outerwearId: 'hs-xiangyunsha-coat',
        topId: 'ivory-merino-knit',
        bottomId: 'obsidian-crepe-trousers',
        dressId: null,
        shoesId: 'obsidian-penny-loafers',
      },
      'neo-chinese',
      true,
      '天然薯莨河泥染制乌金香云纱配曜石黑重绉阔腿裤，青铜丝光尽显现代东方气度',
      '/src/assets/images/mirror_hs_xiangyunsha_coat_1796869908243.jpg',
    ),
    makeLook(
      'seed-look-hs-lotus-beizi',
      '藕荷玉兰苏绣长褙子 · 宋韵雅集',
      {
        outerwearId: 'hs-lotus-beizi',
        topId: 'ivory-silk-camisole',
        bottomId: 'sage-pleated-skirt',
        dressId: null,
        shoesId: 'obsidian-penny-loafers',
      },
      'neo-chinese',
      true,
      '烟粉藕荷重磅桑蚕丝苏绣玉兰褙子叠穿月白真丝内搭与百褶裙，清雅温润',
      '/src/assets/images/mirror_hs_lotus_beizi_1796869910871.jpg',
    ),
    makeLook(
      'seed-look-couture-cape',
      '鸽灰双面羊绒斗篷 · 巴黎高定冬韵',
      {
        outerwearId: 'dove-cashmere-cape',
        topId: 'ivory-merino-knit',
        bottomId: 'obsidian-crepe-trousers',
        dressId: null,
        shoesId: 'obsidian-patent-boots',
      },
      'meeting',
      true,
      '手工双面羊绒围巾领建筑斗篷配曜石黑重绉西裤与漆皮方头短靴，气场锋利从容',
      '/src/assets/images/mirror_couture_cape_coat_1796869911982.jpg',
    ),
    makeLook(
      'seed-look-hs-cinnabar-mamian',
      '墨玉盘扣 · 朱砂织金祥云马面裙',
      {
        outerwearId: null,
        topId: 'hs-jade-pankou-top',
        bottomId: 'hs-cinnabar-mamian',
        dressId: null,
        shoesId: 'caramel-suede-loafers',
      },
      'neo-chinese',
      true,
      '墨玉真丝立领斜襟衫撞色正宫朱砂织金祥云马面裙，节庆盛典与晚宴回头率拉满',
      '/src/assets/images/mirror_hs_cloud_skirt_1796869913556.jpg',
    ),
  ];
}

export function getSlotReplacementCandidates(
  wardrobe: Garment[],
  slotCategory: GarmentCategory,
  currentGarmentId: string | null,
  includeHuashang: boolean,
): NormalizedGarment[] {
  return wardrobe
    .map(normalizeGarment)
    .filter(
      (g) =>
        g.category === slotCategory &&
        g.status === 'available' &&
        g.id !== currentGarmentId &&
        (g.sourceModule === 'yixu' || includeHuashang),
    );
}

export function describeStorageLocations(garments: Garment[]): string {
  const zones = Array.from(
    new Set(garments.map((g) => normalizeGarment(g).storageLocation)),
  );
  return zones.join(' · ');
}

export function describeSlotLabel(category: GarmentCategory): string {
  return CATEGORY_LABELS[category];
}

/**
 * Generates a concise editorial outfit title for a user-tweaked garment combination.
 */
export function buildDynamicOutfitTitle(garments: Garment[]): string {
  if (garments.length === 0) return '自选微调方案';
  if (garments.length === 1) return garments[0].name;
  return `${garments[0].name} × ${garments[1].name}`;
}
