import type {
  FabricType,
  Garment,
  GarmentCategory,
  GarmentSilhouette,
  OccasionId,
  SeasonTag,
} from '../types/wardrobe';
import { getDefaultStorageZone, getDefaultWashThreshold } from './dailyEngine';

export interface NormalizedBox2D {
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
}

export interface DecomposedGarmentItem {
  tempId: string;
  name: string;
  category: GarmentCategory;
  silhouette: GarmentSilhouette;
  fabric: FabricType;
  primaryColor: string;
  accentColor: string;
  season: SeasonTag;
  warmthLevel: 1 | 2 | 3 | 4 | 5;
  occasions: OccasionId[];
  styleNote: string;
  box: NormalizedBox2D;
  selected: boolean;
  /** Client-cropped studio card preview */
  croppedPreviewUrl?: string;
  /** Client-extracted seamless 256x256 fabric swatch */
  swatchDataUrl?: string;
}

export interface SampleFullBodyPreset {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  tag: string;
  /** Pre-verified studio coordinates used ONLY if live cloud vision is unavailable/offline */
  offlineReferenceItems: Array<Omit<DecomposedGarmentItem, 'tempId' | 'selected'>>;
}

const VALID_CATEGORIES = new Set<GarmentCategory>([
  'top',
  'outerwear',
  'bottom',
  'dress',
  'shoes',
]);

const VALID_SILHOUETTES_BY_CATEGORY: Record<GarmentCategory, GarmentSilhouette[]> = {
  top: ['knit', 'shirt', 'tee'],
  outerwear: ['coat', 'blazer', 'jacket'],
  bottom: ['trousers', 'wide-pants', 'skirt'],
  dress: ['dress'],
  shoes: ['boots', 'loafers'],
};

const VALID_FABRICS = new Set<FabricType>([
  'wool',
  'knit',
  'denim',
  'silk',
  'cotton',
  'leather',
]);

const VALID_SEASONS = new Set<SeasonTag>(['四季', '春秋', '夏季', '冬季']);

const VALID_OCCASIONS = new Set<OccasionId>([
  'commute',
  'meeting',
  'casual',
  'date',
  'neo-chinese',
]);

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export const MAX_IMAGE_BASE64_CHARS = 8_500_000; // ~6.2MB raw binary

export function validateUploadedImagePayload(
  imageBase64: unknown,
  mimeType: unknown,
): { ok: true; cleanBase64: string; mimeType: string } | { ok: false; error: string } {
  if (typeof imageBase64 !== 'string' || imageBase64.trim().length < 32) {
    return { ok: false, error: '请先上传一张清晰的 JPG / PNG / WebP 照片。' };
  }

  let detectedMime = typeof mimeType === 'string' ? mimeType.trim().toLowerCase() : '';
  let cleanBase64 = imageBase64.trim();

  const dataUrlMatch = cleanBase64.match(/^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,(.+)$/i);
  if (dataUrlMatch) {
    detectedMime = dataUrlMatch[1].toLowerCase();
    cleanBase64 = dataUrlMatch[2];
  }

  if (!detectedMime) {
    detectedMime = 'image/jpeg';
  }
  if (!ALLOWED_IMAGE_MIMES.has(detectedMime)) {
    return {
      ok: false,
      error: '仅支持 JPG、PNG 或 WebP 格式图片，请更换图片后重试。',
    };
  }
  if (cleanBase64.length > MAX_IMAGE_BASE64_CHARS) {
    return {
      ok: false,
      error: '图片体积过大，请上传 6MB 以内的全身穿搭照。',
    };
  }
  if (!/^[A-Za-z0-9+/=\s]+$/.test(cleanBase64)) {
    return { ok: false, error: '图片编码格式无效，请重新选择照片。' };
  }

  return { ok: true, cleanBase64: cleanBase64.replace(/\s+/g, ''), mimeType: detectedMime };
}

function clampCoord(v: unknown, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1000, Math.round(n)));
}

export function sanitizeBox2D(raw: unknown): NormalizedBox2D | null {
  let ymin: number;
  let xmin: number;
  let ymax: number;
  let xmax: number;

  if (Array.isArray(raw) && raw.length >= 4) {
    ymin = clampCoord(raw[0], 0);
    xmin = clampCoord(raw[1], 0);
    ymax = clampCoord(raw[2], 0);
    xmax = clampCoord(raw[3], 0);
  } else if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    ymin = clampCoord(obj.ymin, 0);
    xmin = clampCoord(obj.xmin, 0);
    ymax = clampCoord(obj.ymax, 0);
    xmax = clampCoord(obj.xmax, 0);
  } else {
    return null;
  }

  // Normalize inverted bounds gracefully and enforce minimum usable box size (4% x 4%)
  const top = Math.min(ymin, ymax);
  const bottom = Math.max(ymin, ymax);
  const left = Math.min(xmin, xmax);
  const right = Math.max(xmin, xmax);

  if (bottom - top < 40 || right - left < 40) {
    return null;
  }

  return { ymin: top, xmin: left, ymax: bottom, xmax: right };
}

function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.trim())) {
    return raw.trim().toUpperCase();
  }
  return fallback;
}

export function sanitizeDecomposedItems(rawItems: unknown): DecomposedGarmentItem[] {
  if (!Array.isArray(rawItems)) return [];

  const sanitized: DecomposedGarmentItem[] = [];
  const usedCategories = new Map<GarmentCategory, number>();

  for (let i = 0; i < rawItems.length && sanitized.length < 6; i++) {
    const entry = rawItems[i];
    if (!entry || typeof entry !== 'object') continue;
    const raw = entry as Record<string, unknown>;

    const box = sanitizeBox2D(raw.box_2d ?? raw.box);
    if (!box) continue;

    const rawCat = String(raw.category ?? '').toLowerCase() as GarmentCategory;
    const category: GarmentCategory = VALID_CATEGORIES.has(rawCat) ? rawCat : 'top';

    const allowedSilhouettes = VALID_SILHOUETTES_BY_CATEGORY[category];
    const rawSil = String(raw.silhouette ?? '').toLowerCase() as GarmentSilhouette;
    const silhouette: GarmentSilhouette = allowedSilhouettes.includes(rawSil)
      ? rawSil
      : allowedSilhouettes[0];

    const rawFab = String(raw.fabric ?? '').toLowerCase() as FabricType;
    const fabric: FabricType = VALID_FABRICS.has(rawFab) ? rawFab : 'cotton';

    const rawSeason = String(raw.season ?? '') as SeasonTag;
    const season: SeasonTag = VALID_SEASONS.has(rawSeason) ? rawSeason : '春秋';

    const warmthRaw = Math.round(Number(raw.warmthLevel));
    const warmthLevel = (
      Number.isFinite(warmthRaw)
        ? Math.max(1, Math.min(5, warmthRaw))
        : category === 'outerwear'
          ? 4
          : 3
    ) as 1 | 2 | 3 | 4 | 5;

    const occasionsRaw = Array.isArray(raw.occasions) ? raw.occasions : [];
    const occasions = occasionsRaw
      .map((o) => String(o).toLowerCase() as OccasionId)
      .filter((o) => VALID_OCCASIONS.has(o));
    const finalOccasions: OccasionId[] =
      occasions.length > 0 ? Array.from(new Set(occasions)) : ['commute', 'casual'];

    const rawName = typeof raw.name === 'string' ? raw.name.trim().slice(0, 28) : '';
    const catCount = (usedCategories.get(category) ?? 0) + 1;
    usedCategories.set(category, catCount);

    const fallbackName =
      category === 'outerwear'
        ? '识别外套单品'
        : category === 'bottom'
          ? '识别下装单品'
          : category === 'dress'
            ? '识别连衣裙'
            : category === 'shoes'
              ? '识别鞋履'
              : '识别上装单品';

    const primaryColor = sanitizeHexColor(raw.primaryColor, '#4A4945');
    const accentColor = sanitizeHexColor(raw.accentColor, '#262628');
    const styleNote =
      typeof raw.styleNote === 'string' && raw.styleNote.trim()
        ? raw.styleNote.trim().slice(0, 48)
        : '由全身穿搭照智能拆解入柜，可直接用于今日推荐与试衣间混搭。';

    sanitized.push({
      tempId: `decomp-${i + 1}-${category}`,
      name: rawName || fallbackName,
      category,
      silhouette,
      fabric,
      primaryColor,
      accentColor,
      season,
      warmthLevel,
      occasions: finalOccasions,
      styleNote,
      box,
      selected: true,
    });
  }

  // Order cleanly top-to-bottom for visual clarity (outerwear -> top -> dress -> bottom -> shoes)
  const order: Record<GarmentCategory, number> = {
    outerwear: 0,
    top: 1,
    dress: 2,
    bottom: 3,
    shoes: 4,
  };
  return sanitized.sort((a, b) => order[a.category] - order[b.category] || a.box.ymin - b.box.ymin);
}

/**
 * Converts checked DecomposedGarmentItem drafts into full normalized Garment records ready for the closet.
 */
export function convertDraftsToGarments(
  drafts: DecomposedGarmentItem[],
  nowTimestamp = Date.now(),
  todayIso = new Date().toISOString().slice(0, 10),
): Garment[] {
  return drafts
    .filter((d) => d.selected && d.name.trim().length > 0)
    .map((draft, idx) => {
      const isHuashang = draft.occasions.includes('neo-chinese') && /马面|盘扣|汉|织金|中式/.test(draft.name);
      const sourceModule = isHuashang ? 'huashang' : 'yixu';
      return {
        id: `decomp-${nowTimestamp}-${idx}`,
        name: draft.name.trim(),
        brand: isHuashang ? '华裳收藏 · 拆衣入柜' : '衣序私橱 · 全身照拆衣',
        category: draft.category,
        silhouette: draft.silhouette,
        fabric: draft.fabric,
        primaryColor: draft.primaryColor,
        accentColor: draft.accentColor,
        season: draft.season,
        styleNote: draft.styleNote,
        imageUrl: draft.croppedPreviewUrl,
        swatchDataUrl: draft.swatchDataUrl,
        isUserScanned: true,
        scannedAt: todayIso,
        sourceModule,
        warmthLevel: draft.warmthLevel,
        waterResistant: draft.fabric === 'leather' || draft.category === 'shoes',
        occasions: draft.occasions,
        status: 'available',
        storageLocation: getDefaultStorageZone({ category: draft.category, sourceModule }),
        wearCount: 0,
        wearsSinceWash: 0,
        washThreshold: getDefaultWashThreshold(draft.category),
      };
    });
}

/**
 * Converts a normalized [0..1000] box into pixel crop rect with soft padding clamped to source image bounds.
 */
export function computePixelCropRect(
  box: NormalizedBox2D,
  imgWidth: number,
  imgHeight: number,
  padRatio = 0.05,
): { sx: number; sy: number; sw: number; sh: number } {
  const rawX = (box.xmin / 1000) * imgWidth;
  const rawY = (box.ymin / 1000) * imgHeight;
  const rawW = ((box.xmax - box.xmin) / 1000) * imgWidth;
  const rawH = ((box.ymax - box.ymin) / 1000) * imgHeight;

  const padX = rawW * padRatio;
  const padY = rawH * padRatio;

  const sx = Math.max(0, Math.floor(rawX - padX));
  const sy = Math.max(0, Math.floor(rawY - padY));
  const ex = Math.min(imgWidth, Math.ceil(rawX + rawW + padX));
  const ey = Math.min(imgHeight, Math.ceil(rawY + rawH + padY));

  return {
    sx,
    sy,
    sw: Math.max(16, ex - sx),
    sh: Math.max(16, ey - sy),
  };
}

/**
 * Built-in full-body studio OOTD sample photos for 1-click roadshow demonstration.
 * Note: Clicking a sample always attempts live `/api/wardrobe/decompose` first;
 * offlineReferenceItems are ONLY offered as a clearly-labelled local reference when cloud vision is unavailable.
 */
export const SAMPLE_FULLBODY_PRESETS: SampleFullBodyPreset[] = [
  {
    id: 'sample-ootd-huashang',
    title: '新中式华裳混搭全身照',
    subtitle: '炭灰西装 · 象牙针织 · 青黛马面裙 · 乐福鞋',
    imageUrl: '/src/assets/images/mirror_huashang_mix_1796704337260.jpg',
    tag: '路演主打',
    offlineReferenceItems: [
      {
        name: '炭灰微垫肩收腰西装',
        category: 'outerwear',
        silhouette: 'blazer',
        fabric: 'wool',
        primaryColor: '#3B3D42',
        accentColor: '#1E1F22',
        season: '春秋',
        warmthLevel: 3,
        occasions: ['commute', 'meeting', 'neo-chinese'],
        styleNote: '利落建筑肩线平衡传统裙摆量感，通勤与雅集皆宜',
        box: { ymin: 225, xmin: 350, ymax: 545, xmax: 650 },
      },
      {
        name: '象牙白坑条高领打底',
        category: 'top',
        silhouette: 'knit',
        fabric: 'knit',
        primaryColor: '#EFEAE0',
        accentColor: '#D6CEBF',
        season: '春秋',
        warmthLevel: 3,
        occasions: ['commute', 'neo-chinese', 'casual'],
        styleNote: '温润柔和领口提亮面色，衔接深色外套与裙装',
        box: { ymin: 240, xmin: 430, ymax: 470, xmax: 575 },
      },
      {
        name: '青黛织金暗纹马面裙',
        category: 'bottom',
        silhouette: 'skirt',
        fabric: 'silk',
        primaryColor: '#2E4052',
        accentColor: '#B5965C',
        season: '四季',
        warmthLevel: 3,
        occasions: ['neo-chinese', 'date', 'commute'],
        styleNote: '华裳东方提花褶裥配极细织金裙襕，现代叠穿克制雅致',
        box: { ymin: 485, xmin: 345, ymax: 855, xmax: 655 },
      },
      {
        name: '哑光黑低帮皮质乐福鞋',
        category: 'shoes',
        silhouette: 'loafers',
        fabric: 'leather',
        primaryColor: '#1C1C1F',
        accentColor: '#A68B5B',
        season: '四季',
        warmthLevel: 2,
        occasions: ['commute', 'neo-chinese', 'casual'],
        styleNote: '收束长裙下摆视觉重心，步行轻盈耐穿',
        box: { ymin: 845, xmin: 410, ymax: 935, xmax: 590 },
      },
    ],
  },
  {
    id: 'sample-ootd-commute',
    title: '秋冬松弛通勤全身照',
    subtitle: '暖驼长款大衣 · 高领羊绒 · 阔腿原牛丹宁 · 短靴',
    imageUrl: '/src/assets/images/mirror_camel_denim_1796672288628.jpg',
    tag: '日常高频',
    offlineReferenceItems: [
      {
        name: '暖驼双排扣长款羊毛大衣',
        category: 'outerwear',
        silhouette: 'coat',
        fabric: 'wool',
        primaryColor: '#B88F63',
        accentColor: '#5B4028',
        season: '冬季',
        warmthLevel: 5,
        occasions: ['commute', 'meeting', 'date'],
        styleNote: '垂坠羊毛大翻领，兼顾防风保暖与纵深比例',
        box: { ymin: 225, xmin: 335, ymax: 750, xmax: 665 },
      },
      {
        name: '米白细坑条高领针织衫',
        category: 'top',
        silhouette: 'knit',
        fabric: 'knit',
        primaryColor: '#EFEAE0',
        accentColor: '#CFC8BA',
        season: '冬季',
        warmthLevel: 4,
        occasions: ['commute', 'casual', 'meeting'],
        styleNote: '温暖亮白内搭，拉开驼色大衣与深蓝牛仔的明暗层次',
        box: { ymin: 245, xmin: 425, ymax: 485, xmax: 575 },
      },
      {
        name: '深靛蓝高腰直落阔腿丹宁',
        category: 'bottom',
        silhouette: 'wide-pants',
        fabric: 'denim',
        primaryColor: '#212D44',
        accentColor: '#8B6842',
        season: '四季',
        warmthLevel: 3,
        occasions: ['commute', 'casual'],
        styleNote: '硬挺原牛丹宁拉长下肢线条，耐穿易打理',
        box: { ymin: 480, xmin: 375, ymax: 880, xmax: 625 },
      },
      {
        name: '深咖方头小牛皮切尔西靴',
        category: 'shoes',
        silhouette: 'boots',
        fabric: 'leather',
        primaryColor: '#2C211D',
        accentColor: '#140F0D',
        season: '冬季',
        warmthLevel: 4,
        occasions: ['commute', 'casual', 'date'],
        styleNote: '厚实微方鞋头稳住长款大衣廓形重心',
        box: { ymin: 855, xmin: 410, ymax: 938, xmax: 590 },
      },
    ],
  },
  {
    id: 'sample-ootd-jacket',
    title: '短皮衣燕麦西裤全身照',
    subtitle: '植鞣皮夹克 · 高领羊绒 · 单褶西裤 · 切尔西靴',
    imageUrl: '/src/assets/images/mirror_jacket_trousers_1796709284953.jpg',
    tag: '利落防风',
    offlineReferenceItems: [
      {
        name: '深咖植鞣皮短款机车夹克',
        category: 'outerwear',
        silhouette: 'jacket',
        fabric: 'leather',
        primaryColor: '#3D2B24',
        accentColor: '#1E1410',
        season: '春秋',
        warmthLevel: 4,
        occasions: ['casual', 'date', 'commute'],
        styleNote: '哑光皮纹配高腰短裁，利落防风且拉高腰线',
        box: { ymin: 225, xmin: 360, ymax: 515, xmax: 658 },
      },
      {
        name: '象牙白坑条高领针织衫',
        category: 'top',
        silhouette: 'knit',
        fabric: 'knit',
        primaryColor: '#EFEAE0',
        accentColor: '#D6CEBF',
        season: '春秋',
        warmthLevel: 4,
        occasions: ['commute', 'casual', 'meeting'],
        styleNote: '纵向坑条打底柔化皮衣硬朗轮廓',
        box: { ymin: 220, xmin: 458, ymax: 430, xmax: 555 },
      },
      {
        name: '燕麦灰单褶垂坠西装长裤',
        category: 'bottom',
        silhouette: 'trousers',
        fabric: 'wool',
        primaryColor: '#B8B2A6',
        accentColor: '#7C766C',
        season: '春秋',
        warmthLevel: 3,
        occasions: ['commute', 'meeting', 'casual'],
        styleNote: '高腰单褶垂坠西裤修饰腿型，刚柔并济',
        box: { ymin: 415, xmin: 398, ymax: 855, xmax: 615 },
      },
      {
        name: '深咖方头小牛皮切尔西靴',
        category: 'shoes',
        silhouette: 'boots',
        fabric: 'leather',
        primaryColor: '#2C211D',
        accentColor: '#140F0D',
        season: '冬季',
        warmthLevel: 4,
        occasions: ['commute', 'casual', 'date'],
        styleNote: '与短皮衣同色系呼应，拉长整体纵向比例',
        box: { ymin: 840, xmin: 412, ymax: 905, xmax: 610 },
      },
    ],
  },
  {
    id: 'sample-ootd-pankou',
    title: '月白盘扣原牛新中式照',
    subtitle: '华裳立领盘扣短褂 · 阔腿原牛丹宁 · 乐福鞋',
    imageUrl: '/src/assets/images/mirror_huashang_pankou_1796709284683.jpg',
    tag: '华裳东方',
    offlineReferenceItems: [
      {
        name: '月白真丝立领盘扣短褂',
        category: 'top',
        silhouette: 'shirt',
        fabric: 'silk',
        primaryColor: '#EAE6DC',
        accentColor: '#8E7852',
        season: '春秋',
        warmthLevel: 2,
        occasions: ['neo-chinese', 'date', 'commute'],
        styleNote: '华裳手工艺斜襟盘扣短裁，东方素雅融入都市日常',
        box: { ymin: 225, xmin: 368, ymax: 510, xmax: 648 },
      },
      {
        name: '深靛蓝高腰阔腿原牛丹宁',
        category: 'bottom',
        silhouette: 'wide-pants',
        fabric: 'denim',
        primaryColor: '#212D44',
        accentColor: '#8B6842',
        season: '四季',
        warmthLevel: 3,
        occasions: ['commute', 'casual', 'neo-chinese'],
        styleNote: '原牛丹宁中和真丝盘扣的温婉感，日常极易驾驭',
        box: { ymin: 425, xmin: 404, ymax: 842, xmax: 612 },
      },
      {
        name: '哑光黑手工缝线乐福鞋',
        category: 'shoes',
        silhouette: 'loafers',
        fabric: 'leather',
        primaryColor: '#1C1C1F',
        accentColor: '#A68B5B',
        season: '四季',
        warmthLevel: 2,
        occasions: ['commute', 'neo-chinese', 'casual'],
        styleNote: '低帮哑光黑皮鞋利落收束原牛裤脚',
        box: { ymin: 830, xmin: 424, ymax: 880, xmax: 590 },
      },
    ],
  },
  {
    id: 'sample-ootd-trench',
    title: '微雨烟灰风衣通勤照',
    subtitle: '防泼水风衣 · 高领针织 · 原牛丹宁 · 切尔西靴',
    imageUrl: '/src/assets/images/mirror_sage_trench_1796718058696.jpg',
    tag: '防雨挡风',
    offlineReferenceItems: [
      {
        name: '烟灰防泼水长款风衣',
        category: 'outerwear',
        silhouette: 'coat',
        fabric: 'cotton',
        primaryColor: '#6E6D63',
        accentColor: '#45443C',
        season: '春秋',
        warmthLevel: 3,
        occasions: ['commute', 'meeting', 'casual'],
        styleNote: '防泼水华达呢面料配插肩袖与可系腰带，微雨通勤挺括干爽',
        box: { ymin: 245, xmin: 348, ymax: 745, xmax: 658 },
      },
      {
        name: '象牙白坑条高领针织打底',
        category: 'top',
        silhouette: 'knit',
        fabric: 'knit',
        primaryColor: '#EFEAE0',
        accentColor: '#D6CEBF',
        season: '春秋',
        warmthLevel: 4,
        occasions: ['commute', 'casual', 'meeting'],
        styleNote: '提亮烟灰风衣领口层次，室内脱外套同样完整',
        box: { ymin: 235, xmin: 465, ymax: 430, xmax: 545 },
      },
      {
        name: '深靛蓝高腰直筒原牛丹宁',
        category: 'bottom',
        silhouette: 'wide-pants',
        fabric: 'denim',
        primaryColor: '#212D44',
        accentColor: '#8B6842',
        season: '四季',
        warmthLevel: 3,
        occasions: ['commute', 'casual'],
        styleNote: '深色耐脏原牛直筒拉长下半身比例，雨天友好',
        box: { ymin: 425, xmin: 405, ymax: 845, xmax: 605 },
      },
      {
        name: '深咖方头小牛皮切尔西靴',
        category: 'shoes',
        silhouette: 'boots',
        fabric: 'leather',
        primaryColor: '#2C211D',
        accentColor: '#140F0D',
        season: '冬季',
        warmthLevel: 4,
        occasions: ['commute', 'casual', 'date'],
        styleNote: '防泼水小牛皮厚底短靴，微雨街头步伐利落',
        box: { ymin: 838, xmin: 425, ymax: 902, xmax: 582 },
      },
    ],
  },
  {
    id: 'sample-ootd-velvet-vest',
    title: '黛绿丝绒马甲新中式照',
    subtitle: '华裳丝绒盘扣马甲 · 香槟真丝衬衫 · 燕麦西裤 · 乐福鞋',
    imageUrl: '/src/assets/images/mirror_velvet_vest_look_1796719083237.jpg',
    tag: '华裳轻商务',
    offlineReferenceItems: [
      {
        name: '黛绿云纹丝绒盘扣马甲',
        category: 'outerwear',
        silhouette: 'blazer',
        fabric: 'silk',
        primaryColor: '#1E3D34',
        accentColor: '#9B7E4F',
        season: '春秋',
        warmthLevel: 3,
        occasions: ['neo-chinese', 'meeting', 'date'],
        styleNote: '华裳深松黛绿真丝绒配古金盘扣，修身马甲叠穿衬衫气质极佳',
        box: { ymin: 215, xmin: 392, ymax: 465, xmax: 615 },
      },
      {
        name: '香槟金真丝垂坠系带衬衫',
        category: 'top',
        silhouette: 'shirt',
        fabric: 'silk',
        primaryColor: '#EBE2D2',
        accentColor: '#C7B69B',
        season: '春秋',
        warmthLevel: 2,
        occasions: ['meeting', 'date', 'commute'],
        styleNote: '领口真丝飘带结与马甲立领呼应，柔化职场严肃感',
        box: { ymin: 218, xmin: 355, ymax: 528, xmax: 650 },
      },
      {
        name: '燕麦灰单褶垂坠西装长裤',
        category: 'bottom',
        silhouette: 'trousers',
        fabric: 'wool',
        primaryColor: '#B8B2A6',
        accentColor: '#7C766C',
        season: '春秋',
        warmthLevel: 3,
        occasions: ['commute', 'meeting', 'neo-chinese'],
        styleNote: '高腰直筒垂感燕麦西裤拉长下半身线条，适配新中式叠穿',
        box: { ymin: 430, xmin: 390, ymax: 905, xmax: 618 },
      },
      {
        name: '哑光黑手工缝线乐福鞋',
        category: 'shoes',
        silhouette: 'loafers',
        fabric: 'leather',
        primaryColor: '#1C1C1F',
        accentColor: '#A68B5B',
        season: '四季',
        warmthLevel: 2,
        occasions: ['commute', 'meeting', 'neo-chinese'],
        styleNote: '沉稳黑色乐福鞋压住浅燕麦裤脚视觉重心',
        box: { ymin: 888, xmin: 412, ymax: 952, xmax: 590 },
      },
    ],
  },
  {
    id: 'sample-ootd-cardigan',
    title: '雾霾蓝羊绒开衫休闲照',
    subtitle: '羊绒针织开衫 · 象牙高领 · 阔腿原牛 · 德训板鞋',
    imageUrl: '/src/assets/images/mirror_cardigan_look_1796719084811.jpg',
    tag: '松弛日常',
    offlineReferenceItems: [
      {
        name: '雾霾蓝精纺羊绒针织开衫',
        category: 'outerwear',
        silhouette: 'jacket',
        fabric: 'knit',
        primaryColor: '#A7B4BE',
        accentColor: '#5E6B75',
        season: '春秋',
        warmthLevel: 3,
        occasions: ['casual', 'commute', 'date'],
        styleNote: '低饱和冷调雾霾蓝羊绒开衫配牛角扣，轻盈温柔不挑肤色',
        box: { ymin: 205, xmin: 348, ymax: 495, xmax: 655 },
      },
      {
        name: '象牙白坑条针织打底衫',
        category: 'top',
        silhouette: 'knit',
        fabric: 'knit',
        primaryColor: '#EFEAE0',
        accentColor: '#D6CEBF',
        season: '春秋',
        warmthLevel: 3,
        occasions: ['casual', 'commute'],
        styleNote: '干净象牙白坑条内搭与冷蓝开衫形成通透提亮层次',
        box: { ymin: 215, xmin: 448, ymax: 415, xmax: 550 },
      },
      {
        name: '深靛蓝高腰阔腿原牛丹宁',
        category: 'bottom',
        silhouette: 'wide-pants',
        fabric: 'denim',
        primaryColor: '#212D44',
        accentColor: '#8B6842',
        season: '四季',
        warmthLevel: 3,
        occasions: ['casual', 'commute'],
        styleNote: '高腰翻边原牛直筒裤平衡开衫的柔软垂感',
        box: { ymin: 405, xmin: 374, ymax: 872, xmax: 632 },
      },
      {
        name: '米白头层牛皮德训板鞋',
        category: 'shoes',
        silhouette: 'loafers',
        fabric: 'leather',
        primaryColor: '#EBE6DC',
        accentColor: '#C5B398',
        season: '四季',
        warmthLevel: 2,
        occasions: ['casual', 'commute'],
        styleNote: '奶白麂皮拼接德训鞋为整套蓝白牛仔收尾提亮',
        box: { ymin: 860, xmin: 408, ymax: 955, xmax: 695 },
      },
    ],
  },
];
