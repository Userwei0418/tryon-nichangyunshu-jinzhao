import type { Garment, GarmentCategory, OutfitSelection } from '../types/wardrobe';

export type DressingActionKind = 'wear' | 'remove' | 'swap' | 'preset' | 'clear';

export type DressingZoneId = 'upper' | 'lower' | 'full' | 'shoes';

export interface DressingShaderParams {
  /** Normalized vertical UV lower bound (0 = floor/feet, 1 = top/head) */
  zoneMinY: number;
  /** Normalized vertical UV upper bound (0 = floor/feet, 1 = top/head) */
  zoneMaxY: number;
  /** -1 = top-down drape, +1 = bottom-up lift off, 0 = lateral tailored swap */
  direction: number;
  /** Subtle fabric settle UV displacement amplitude (clamped <= 0.012) */
  settleAmp: number;
  /** Transition duration in seconds */
  durationSec: number;
  /** Soft veil RGB tint (0..1), harmonized with warm studio champagne gold */
  accentRgb: [number, number, number];
}

export interface DressingTransitionEvent {
  id: number;
  kind: DressingActionKind;
  zone: DressingZoneId;
  category: GarmentCategory | null;
  added: Garment[];
  removed: Garment[];
  focusGarment: Garment | null;
  replacedGarment: Garment | null;
  actionLabel: string;
  shader: DressingShaderParams;
}

const SLOT_KEYS: Array<{ key: keyof OutfitSelection; category: GarmentCategory }> = [
  { key: 'outerwearId', category: 'outerwear' },
  { key: 'topId', category: 'top' },
  { key: 'dressId', category: 'dress' },
  { key: 'bottomId', category: 'bottom' },
  { key: 'shoesId', category: 'shoes' },
];

const SWAP_LABELS: Record<GarmentCategory, string> = {
  outerwear: '替换外套',
  top: '替换上装',
  bottom: '替换下装',
  dress: '替换连衣裙',
  shoes: '替换鞋履',
};

export function hexToNormalizedRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return [0.86, 0.78, 0.62];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return [0.86, 0.78, 0.62];
  }
  // Blend 40% fabric hue with 60% warm editorial champagne-gold for refined studio sheen
  return [
    Math.min(1, (r / 255) * 0.4 + 0.88 * 0.6),
    Math.min(1, (g / 255) * 0.4 + 0.80 * 0.6),
    Math.min(1, (b / 255) * 0.4 + 0.64 * 0.6),
  ];
}

export function resolveCategoryZone(category: GarmentCategory | null): {
  zone: DressingZoneId;
  zoneMinY: number;
  zoneMaxY: number;
} {
  if (category === 'outerwear') {
    return { zone: 'upper', zoneMinY: 0.34, zoneMaxY: 0.87 };
  }
  if (category === 'top') {
    return { zone: 'upper', zoneMinY: 0.46, zoneMaxY: 0.86 };
  }
  if (category === 'bottom') {
    return { zone: 'lower', zoneMinY: 0.08, zoneMaxY: 0.58 };
  }
  if (category === 'shoes') {
    return { zone: 'shoes', zoneMinY: 0.0, zoneMaxY: 0.22 };
  }
  return { zone: 'full', zoneMinY: 0.04, zoneMaxY: 0.92 };
}

/**
 * Diffs previous vs next OutfitSelection to determine the exact garment choreography
 * (wear / remove / same-slot swap / full preset swap / clear) and anatomical shader bounds.
 */
export function buildDressingTransition(
  prevOutfit: OutfitSelection,
  nextOutfit: OutfitSelection,
  wardrobe: Garment[],
  eventId: number,
): DressingTransitionEvent | null {
  const byId = new Map<string, Garment>();
  for (const item of wardrobe) {
    byId.set(item.id, item);
  }

  const added: Garment[] = [];
  const removed: Garment[] = [];
  const changedCategories: GarmentCategory[] = [];

  for (const { key, category } of SLOT_KEYS) {
    const prevId = prevOutfit[key];
    const nextId = nextOutfit[key];
    if (prevId === nextId) continue;
    changedCategories.push(category);
    if (prevId) {
      const g = byId.get(prevId);
      if (g) removed.push(g);
    }
    if (nextId) {
      const g = byId.get(nextId);
      if (g) added.push(g);
    }
  }

  if (added.length === 0 && removed.length === 0) {
    return null;
  }

  const nextHasAny = SLOT_KEYS.some(({ key }) => Boolean(nextOutfit[key]));

  // 1. Cleared all worn garments
  if (!nextHasAny && removed.length > 1) {
    return {
      id: eventId,
      kind: 'clear',
      zone: 'full',
      category: null,
      added: [],
      removed,
      focusGarment: null,
      replacedGarment: removed[0] ?? null,
      actionLabel: '已清空穿搭',
      shader: {
        zoneMinY: 0.04,
        zoneMaxY: 0.94,
        direction: 1,
        settleAmp: 0.008,
        durationSec: 0.38,
        accentRgb: [0.85, 0.79, 0.68],
      },
    };
  }

  // 2. Single garment added (wear)
  if (added.length === 1 && removed.length === 0) {
    const focus = added[0];
    const z = resolveCategoryZone(focus.category);
    return {
      id: eventId,
      kind: 'wear',
      zone: z.zone,
      category: focus.category,
      added,
      removed: [],
      focusGarment: focus,
      replacedGarment: null,
      actionLabel: '上身',
      shader: {
        zoneMinY: z.zoneMinY,
        zoneMaxY: z.zoneMaxY,
        direction: focus.category === 'shoes' ? 1 : -1,
        settleAmp: focus.category === 'shoes' ? 0.005 : 0.009,
        durationSec: focus.category === 'shoes' ? 0.32 : 0.4,
        accentRgb: hexToNormalizedRgb(focus.primaryColor),
      },
    };
  }

  // 3. Single garment removed (undress)
  if (added.length === 0 && removed.length === 1) {
    const gone = removed[0];
    const z = resolveCategoryZone(gone.category);
    return {
      id: eventId,
      kind: 'remove',
      zone: z.zone,
      category: gone.category,
      added: [],
      removed,
      focusGarment: gone,
      replacedGarment: gone,
      actionLabel: '脱下',
      shader: {
        zoneMinY: z.zoneMinY,
        zoneMaxY: z.zoneMaxY,
        direction: 1,
        settleAmp: 0.007,
        durationSec: 0.34,
        accentRgb: hexToNormalizedRgb(gone.primaryColor),
      },
    };
  }

  // 4. Same-category single swap (e.g. top -> top, bottom -> bottom, outerwear -> outerwear, shoes -> shoes)
  // Also handles dress <-> separates or auto-uncovering outerwear when trying on a top/dress
  if (added.length === 1) {
    const focus = added[0];
    const sameCatReplaced = removed.find((g) => g.category === focus.category) ?? removed[0] ?? null;
    const coversMultipleZones =
      focus.category === 'dress' ||
      removed.some((g) => g.category === 'dress') ||
      (focus.category === 'top' && removed.some((g) => g.category === 'outerwear'));
    const z = coversMultipleZones
      ? resolveCategoryZone(focus.category === 'dress' || removed.some((g) => g.category === 'dress') ? 'dress' : 'outerwear')
      : resolveCategoryZone(focus.category);

    return {
      id: eventId,
      kind: 'swap',
      zone: z.zone,
      category: focus.category,
      added,
      removed,
      focusGarment: focus,
      replacedGarment: sameCatReplaced,
      actionLabel: SWAP_LABELS[focus.category],
      shader: {
        zoneMinY: z.zoneMinY,
        zoneMaxY: z.zoneMaxY,
        direction: 0, // Smooth tailored lateral+drape cross-wipe
        settleAmp: focus.category === 'shoes' ? 0.005 : 0.01,
        durationSec: focus.category === 'shoes' ? 0.34 : 0.42,
        accentRgb: hexToNormalizedRgb(focus.primaryColor),
      },
    };
  }

  // 5. Full preset or multi-piece look switch
  const primaryAdded =
    added.find((g) => g.category === 'outerwear') ??
    added.find((g) => g.category === 'dress') ??
    added[0] ??
    null;

  return {
    id: eventId,
    kind: 'preset',
    zone: 'full',
    category: changedCategories.length === 1 ? changedCategories[0] : null,
    added,
    removed,
    focusGarment: primaryAdded,
    replacedGarment: removed[0] ?? null,
    actionLabel: '整套换装',
    shader: {
      zoneMinY: 0.04,
      zoneMaxY: 0.94,
      direction: -1,
      settleAmp: 0.01,
      durationSec: 0.46,
      accentRgb: primaryAdded ? hexToNormalizedRgb(primaryAdded.primaryColor) : [0.88, 0.80, 0.64],
    },
  };
}

/**
 * Predicts what action clicking a wardrobe garment card will perform given the current outfit,
 * powering clear, zero-clutter hover micro-interaction affordances.
 */
export function predictGarmentClickAction(
  outfit: OutfitSelection,
  garment: Garment,
): { mode: 'remove' | 'swap' | 'wear'; label: string } {
  const slotMap: Record<GarmentCategory, keyof OutfitSelection> = {
    outerwear: 'outerwearId',
    top: 'topId',
    bottom: 'bottomId',
    dress: 'dressId',
    shoes: 'shoesId',
  };
  const slotKey = slotMap[garment.category];
  const currentInSlot = outfit[slotKey];

  if (currentInSlot === garment.id) {
    return { mode: 'remove', label: '点击脱下' };
  }
  if (currentInSlot !== null) {
    return { mode: 'swap', label: SWAP_LABELS[garment.category] };
  }
  if (garment.category === 'dress' && (outfit.topId || outfit.bottomId)) {
    return { mode: 'swap', label: '换为连衣裙' };
  }
  if ((garment.category === 'top' || garment.category === 'bottom') && outfit.dressId) {
    return { mode: 'swap', label: garment.category === 'top' ? '替换上装' : '替换下装' };
  }
  return { mode: 'wear', label: '点击上身' };
}
