import type { Garment, OutfitSelection, StorageZone } from '../types/wardrobe';
import {
  daysBetweenIso,
  getDefaultStorageZone,
  getTodayIsoDate,
  normalizeGarment,
  type NormalizedGarment,
} from './dailyEngine';

export type SeasonalTempBandId = 'winter-cold' | 'spring-autumn' | 'summer-hot';

export type SeasonalFrequencyPolicyId = 'offseason-low-freq' | 'all-offseason' | 'deep-sleeper';

export type SeasonalContainerZone = '真空收纳袋' | '换季收纳箱';

export interface SeasonalTempBandMeta {
  id: SeasonalTempBandId;
  label: string;
  tempRange: string;
  archiveTargetLabel: string;
  description: string;
}

export const SEASONAL_TEMP_BANDS: Record<SeasonalTempBandId, SeasonalTempBandMeta> = {
  'winter-cold': {
    id: 'winter-cold',
    label: '入冬 / 寒冬',
    tempRange: '< 12°C',
    archiveTargetLabel: '归档夏季与轻薄低频单品',
    description: '气温转冷，收起夏季轻薄与低频单品，释放挂衣区空间给厚大衣与针织',
  },
  'spring-autumn': {
    id: 'spring-autumn',
    label: '春秋过渡',
    tempRange: '12–22°C',
    archiveTargetLabel: '归档极寒厚冬与盛夏闲置',
    description: '温度适中，将极厚重冬装与低频盛夏单品收纳归档，保留四季与春秋主力',
  },
  'summer-hot': {
    id: 'summer-hot',
    label: '入夏 / 盛夏',
    tempRange: '> 24°C',
    archiveTargetLabel: '归档冬季与厚重保暖单品',
    description: '进入高温季，将毛呢大衣、厚针织等冬季保暖单品压缩或装箱封存',
  },
};

export interface SeasonalFrequencyPolicyMeta {
  id: SeasonalFrequencyPolicyId;
  label: string;
  subtitle: string;
}

export const SEASONAL_FREQUENCY_POLICIES: Record<
  SeasonalFrequencyPolicyId,
  SeasonalFrequencyPolicyMeta
> = {
  'offseason-low-freq': {
    id: 'offseason-low-freq',
    label: '反季 + 低频优先',
    subtitle: '反季衣物全部建议，并纳入近 30 天未穿的同温区低频单品',
  },
  'all-offseason': {
    id: 'all-offseason',
    label: '全部反季衣物',
    subtitle: '仅按气温与保暖度筛出不合时宜的反季衣物，不受穿着频次限制',
  },
  'deep-sleeper': {
    id: 'deep-sleeper',
    label: '仅沉睡低频件',
    subtitle: '仅归档反季且近 45 天未穿（或总穿着 ≤ 2 次）的闲置单品',
  },
};

export interface SeasonalArchiveRecommendation {
  garment: NormalizedGarment;
  recommendedContainer: SeasonalContainerZone;
  containerReason: string;
  archiveReason: string;
  daysSinceWorn: number | null;
  priority: 'high' | 'medium';
}

export interface SeasonalRestoreRecommendation {
  garment: NormalizedGarment;
  targetZone: StorageZone;
  restoreReason: string;
}

export interface SeasonalStoragePlan {
  tempBand: SeasonalTempBandId;
  policy: SeasonalFrequencyPolicyId;
  archiveCandidates: SeasonalArchiveRecommendation[];
  restoreCandidates: SeasonalRestoreRecommendation[];
  vacuumCount: number;
  boxCount: number;
}

/**
 * Recommends whether a garment should go into a vacuum compression bag or a rigid storage box
 * based on fabric delicacy, structural tailoring, and category.
 */
export function recommendStorageContainer(
  raw: Garment,
): { container: SeasonalContainerZone; reason: string } {
  const g = normalizeGarment(raw);

  if (g.category === 'shoes') {
    return {
      container: '换季收纳箱',
      reason: '鞋履需防压保型，建议放透气收纳箱',
    };
  }
  if (g.sourceModule === 'huashang') {
    return {
      container: '换季收纳箱',
      reason: '华裳织金/提花工艺怕折痕，建议平放换季箱',
    };
  }
  if (g.fabric === 'leather') {
    return {
      container: '换季收纳箱',
      reason: '皮革需透气防折皱，避免真空挤压',
    };
  }
  if (g.fabric === 'silk') {
    return {
      container: '换季收纳箱',
      reason: '真丝纤维娇嫩，建议使用防潮防尘收纳箱',
    };
  }
  if (g.silhouette === 'blazer') {
    return {
      container: '换季收纳箱',
      reason: '西装含垫肩与驳领结构，装箱收纳更保版型',
    };
  }
  if (g.fabric === 'knit' || g.fabric === 'wool') {
    return {
      container: '真空收纳袋',
      reason: '蓬松针织/羊毛体积大，轻度抽气可省约 60% 空间',
    };
  }
  if (g.fabric === 'cotton' || g.fabric === 'denim') {
    return {
      container: '真空收纳袋',
      reason: '耐压棉质/丹宁适合真空袋防潮防尘压缩',
    };
  }
  return {
    container: '换季收纳箱',
    reason: '常规折叠装入换季收纳箱防尘防潮',
  };
}

function getDaysSinceWorn(g: NormalizedGarment, todayDate: string): number | null {
  if (!g.lastWornDate) return null;
  return Math.max(0, daysBetweenIso(g.lastWornDate, todayDate));
}

function isLowFrequency(g: NormalizedGarment, daysSinceWorn: number | null, thresholdDays: number): boolean {
  if (g.wearCount <= 2) return true;
  if (daysSinceWorn === null) return g.wearCount <= 3;
  return daysSinceWorn >= thresholdDays;
}

/**
 * Generates an actionable seasonal storage plan based on target temperature band and wear frequency.
 */
export function buildSeasonalStoragePlan(params: {
  wardrobe: Garment[];
  tempBand: SeasonalTempBandId;
  policy?: SeasonalFrequencyPolicyId;
  todayDate?: string;
}): SeasonalStoragePlan {
  const todayDate = params.todayDate ?? getTodayIsoDate();
  const policy: SeasonalFrequencyPolicyId = params.policy ?? 'offseason-low-freq';
  const normalized = params.wardrobe.map(normalizeGarment);

  const archiveCandidates: SeasonalArchiveRecommendation[] = [];
  const restoreCandidates: SeasonalRestoreRecommendation[] = [];

  for (const g of normalized) {
    const daysSinceWorn = getDaysSinceWorn(g, todayDate);

    // 1. Check already-stored items that match the current temperature band for 1-click restoration
    if (g.status === 'stored') {
      let shouldRestore = false;
      let restoreReason = '';
      if (params.tempBand === 'winter-cold') {
        if (g.season === '冬季' || g.warmthLevel >= 4) {
          shouldRestore = true;
          restoreReason = `保暖 ${g.warmthLevel}/5 · 契合 ${SEASONAL_TEMP_BANDS[params.tempBand].tempRange} 低温季`;
        }
      } else if (params.tempBand === 'summer-hot') {
        if (g.season === '夏季' || g.warmthLevel <= 2) {
          shouldRestore = true;
          restoreReason = `轻薄保暖 ${g.warmthLevel}/5 · 契合 ${SEASONAL_TEMP_BANDS[params.tempBand].tempRange} 高温季`;
        }
      } else {
        if (g.season === '春秋' || g.season === '四季' || (g.warmthLevel >= 2 && g.warmthLevel <= 4)) {
          shouldRestore = true;
          restoreReason = `${g.season}主力单品 · 适合春秋过渡温区`;
        }
      }

      if (shouldRestore) {
        restoreCandidates.push({
          garment: g,
          targetZone: getDefaultStorageZone(g),
          restoreReason,
        });
      }
      continue;
    }

    // Only suggest archiving garments that are not already stored
    let isStrongOffSeason = false;
    let isMildOffSeason = false;
    let seasonReason = '';

    if (params.tempBand === 'winter-cold') {
      if (g.season === '夏季') {
        isStrongOffSeason = true;
        seasonReason = '夏季单品 · 当前低于 12°C';
      } else if (g.warmthLevel <= 2 && g.season !== '冬季' && g.category !== 'shoes') {
        isMildOffSeason = true;
        seasonReason = `轻薄单品（保暖 ${g.warmthLevel}/5）`;
      }
    } else if (params.tempBand === 'summer-hot') {
      if (g.season === '冬季') {
        isStrongOffSeason = true;
        seasonReason = '冬季单品 · 当前高于 24°C';
      } else if (g.warmthLevel >= 4 && g.category !== 'shoes') {
        isStrongOffSeason = g.warmthLevel >= 5;
        isMildOffSeason = g.warmthLevel === 4;
        seasonReason = `高保暖厚度（${g.warmthLevel}/5）`;
      } else if (g.season === '春秋' && g.category === 'outerwear' && g.warmthLevel >= 3) {
        isMildOffSeason = true;
        seasonReason = '春秋外套 · 盛夏低频穿用';
      }
    } else {
      // spring-autumn (12-22°C): archive extreme heavy winter (warmth 5) or ultra-thin summer (warmth 1)
      if (g.season === '冬季' && g.warmthLevel >= 5) {
        isStrongOffSeason = true;
        seasonReason = '极寒厚冬装（保暖 5/5）';
      } else if (g.season === '夏季' && g.warmthLevel <= 1) {
        isStrongOffSeason = true;
        seasonReason = '盛夏极轻薄件（保暖 1/5）';
      } else if (g.season === '冬季' || g.season === '夏季') {
        isMildOffSeason = true;
        seasonReason = `${g.season}偏季单品`;
      }
    }

    if (!isStrongOffSeason && !isMildOffSeason) continue;

    let include = false;
    let freqNote = '';

    if (policy === 'all-offseason') {
      include = isStrongOffSeason || (params.tempBand !== 'spring-autumn' && isMildOffSeason);
      freqNote = `累计穿着 ${g.wearCount} 次`;
    } else if (policy === 'deep-sleeper') {
      const sleeper = isLowFrequency(g, daysSinceWorn, 45);
      include = (isStrongOffSeason || isMildOffSeason) && sleeper;
      freqNote =
        daysSinceWorn !== null && daysSinceWorn >= 45
          ? `已 ${daysSinceWorn} 天未穿`
          : `低频穿着（${g.wearCount} 次）`;
    } else {
      // 'offseason-low-freq': always include strong off-season; include mild off-season when low freq (30d or <=2 wears)
      const lowFreq30 = isLowFrequency(g, daysSinceWorn, 30);
      if (isStrongOffSeason) {
        include = true;
        freqNote =
          daysSinceWorn !== null && daysSinceWorn >= 30
            ? `近 ${daysSinceWorn} 天未穿`
            : `累计 ${g.wearCount} 次`;
      } else if (isMildOffSeason && lowFreq30) {
        include = true;
        freqNote =
          daysSinceWorn !== null && daysSinceWorn >= 30
            ? `近 ${daysSinceWorn} 天未穿`
            : `低频（仅穿 ${g.wearCount} 次）`;
      }
    }

    if (!include) continue;

    const { container, reason: containerReason } = recommendStorageContainer(g);
    archiveCandidates.push({
      garment: g,
      recommendedContainer: container,
      containerReason,
      archiveReason: `${seasonReason} · ${freqNote}`,
      daysSinceWorn,
      priority: isStrongOffSeason ? 'high' : 'medium',
    });
  }

  // Sort high-priority off-season first, then lowest wear frequency / oldest lastWornDate
  archiveCandidates.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority === 'high' ? -1 : 1;
    const aDays = a.daysSinceWorn ?? 999;
    const bDays = b.daysSinceWorn ?? 999;
    if (aDays !== bDays) return bDays - aDays;
    return a.garment.wearCount - b.garment.wearCount;
  });

  const vacuumCount = archiveCandidates.filter(
    (c) => c.recommendedContainer === '真空收纳袋',
  ).length;
  const boxCount = archiveCandidates.length - vacuumCount;

  return {
    tempBand: params.tempBand,
    policy,
    archiveCandidates,
    restoreCandidates,
    vacuumCount,
    boxCount,
  };
}

/**
 * Batch-archives selected garments to 'stored' with their chosen seasonal container zone
 * (真空收纳袋 or 换季收纳箱) and clears any archived item from the active fitting-room outfit.
 */
export function applySeasonalArchiveBatch(params: {
  wardrobe: Garment[];
  outfit: OutfitSelection;
  assignments: Array<{ garmentId: string; container: SeasonalContainerZone }>;
}): { wardrobe: Garment[]; outfit: OutfitSelection; archivedCount: number } {
  const map = new Map(params.assignments.map((a) => [a.garmentId, a.container]));
  if (map.size === 0) {
    return { wardrobe: params.wardrobe, outfit: params.outfit, archivedCount: 0 };
  }

  let archivedCount = 0;
  const nextWardrobe = params.wardrobe.map((raw) => {
    const container = map.get(raw.id);
    if (!container) return raw;
    archivedCount += 1;
    return {
      ...normalizeGarment(raw),
      status: 'stored' as const,
      storageLocation: container,
    };
  });

  const nextOutfit: OutfitSelection = {
    topId: params.outfit.topId && map.has(params.outfit.topId) ? null : params.outfit.topId,
    outerwearId:
      params.outfit.outerwearId && map.has(params.outfit.outerwearId)
        ? null
        : params.outfit.outerwearId,
    bottomId:
      params.outfit.bottomId && map.has(params.outfit.bottomId) ? null : params.outfit.bottomId,
    dressId:
      params.outfit.dressId && map.has(params.outfit.dressId) ? null : params.outfit.dressId,
    shoesId:
      params.outfit.shoesId && map.has(params.outfit.shoesId) ? null : params.outfit.shoesId,
  };

  return { wardrobe: nextWardrobe, outfit: nextOutfit, archivedCount };
}

/**
 * Batch-restores selected stored garments back to 'available' and returns them to their default daily storage zone.
 */
export function applySeasonalRestoreBatch(params: {
  wardrobe: Garment[];
  garmentIds: string[];
}): { wardrobe: Garment[]; restoredCount: number } {
  const idSet = new Set(params.garmentIds);
  if (idSet.size === 0) {
    return { wardrobe: params.wardrobe, restoredCount: 0 };
  }

  let restoredCount = 0;
  const nextWardrobe = params.wardrobe.map((raw) => {
    if (!idSet.has(raw.id)) return raw;
    const g = normalizeGarment(raw);
    restoredCount += 1;
    return {
      ...g,
      status: 'available' as const,
      storageLocation: getDefaultStorageZone(g),
    };
  });

  return { wardrobe: nextWardrobe, restoredCount };
}
