import type {
  BodyRigScales,
  Garment,
  GarmentCategory,
  LightingMoodId,
  OutfitSelection,
  VirtualSelfProfile,
} from '../types/wardrobe';

export const CATEGORY_LABELS: Record<GarmentCategory | 'all', string> = {
  all: '全部单品',
  top: '内搭上装',
  outerwear: '外套大衣',
  bottom: '下装裤裙',
  dress: '连衣裙',
  shoes: '鞋履',
};

export const FABRIC_LABELS: Record<Garment['fabric'], string> = {
  wool: '精纺羊毛',
  knit: '美利奴针织',
  denim: '赤耳原牛丹宁',
  silk: '重磅真丝缎',
  cotton: '高支府绸棉',
  leather: '植鞣小牛皮',
};

export const LIGHTING_META: Record<
  LightingMoodId,
  { label: string; subtitle: string; swatch: string; isDarkStage: boolean }
> = {
  daylight: {
    label: '日光试衣间',
    subtitle: '5600K 柔和漫射自然窗光',
    swatch: '#EAE8E2',
    isDarkStage: false,
  },
  golden: {
    label: '午后暖阳',
    subtitle: '3800K 黄金时刻斜射暖光',
    swatch: '#D9B88F',
    isDarkStage: false,
  },
  'runway-dark': {
    label: '夜色秀场',
    subtitle: '高对比顶光与轮廓逆光',
    swatch: '#23242A',
    isDarkStage: true,
  },
  'tokyo-night': {
    label: '雨夜霓虹',
    subtitle: '冷蓝天光与琥珀侧逆光',
    swatch: '#1E2A3A',
    isDarkStage: true,
  },
};

export const SKIN_TONE_PRESETS = [
  { name: '瓷白冷调', hex: '#F0DDD0' },
  { name: '象牙自然', hex: '#E5C7B2' },
  { name: '暖调蜜桃', hex: '#D8B194' },
  { name: '健康小麦', hex: '#C29372' },
  { name: '焦糖琥珀', hex: '#9E6E4E' },
  { name: '深棕可可', hex: '#6F4933' },
];

export const BODY_PRESETS: Array<{
  id: string;
  label: string;
  description: string;
  values: Pick<
    VirtualSelfProfile,
    'heightCm' | 'shoulderCm' | 'chestCm' | 'waistCm' | 'hipCm' | 'sleeveCm'
  >;
}> = [
  {
    id: 'balanced',
    label: '标准 H 型',
    description: '肩臀均衡，适合利落西装与直筒廓形',
    values: { heightCm: 170, shoulderCm: 41, chestCm: 85, waistCm: 66, hipCm: 92, sleeveCm: 58 },
  },
  {
    id: 'slender',
    label: '纤细修长',
    description: '高挑窄肩，突出大衣与垂坠长裙纵深感',
    values: { heightCm: 177, shoulderCm: 39, chestCm: 81, waistCm: 61, hipCm: 88, sleeveCm: 61 },
  },
  {
    id: 'pear',
    label: '优雅梨形',
    description: '腰臀曲线鲜明，适合高腰阔腿与 A 字廓形',
    values: { heightCm: 165, shoulderCm: 38, chestCm: 83, waistCm: 64, hipCm: 99, sleeveCm: 56 },
  },
  {
    id: 'athletic',
    label: '宽肩挺拔',
    description: '肩线舒展有力，轻松驾驭 Oversize 夹克',
    values: { heightCm: 181, shoulderCm: 47, chestCm: 96, waistCm: 76, hipCm: 96, sleeveCm: 63 },
  },
];

export const DEFAULT_VIRTUAL_SELF: VirtualSelfProfile = {
  displayName: '我的虚拟分身',
  heightCm: 170,
  shoulderCm: 41,
  chestCm: 85,
  waistCm: 66,
  hipCm: 92,
  sleeveCm: 58,
  skinToneHex: '#E5C7B2',
  hairColorHex: '#231F20',
  hairStyle: 'sleek-bob',
  portraitDataUrl: null,
};

export const INITIAL_WARDROBE: Garment[] = [
  {
    id: 'camel-wool-coat',
    name: '暖驼双排扣羊毛大衣',
    brand: '衣序私橱 · 秋冬季',
    category: 'outerwear',
    silhouette: 'coat',
    fabric: 'wool',
    primaryColor: '#B88F63',
    accentColor: '#5B4028',
    season: '冬季',
    styleNote: '立体驳领与牛角扣，打造松弛且有骨感的秋冬廓形',
    imageUrl: '/src/assets/images/garment_camel_coat_1796671351201.jpg',
    scannedAt: '2026-11-18',
    sourceModule: 'yixu',
    warmthLevel: 5,
    waterResistant: false,
    occasions: ['commute', 'meeting', 'date', 'casual'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 1680,
    wearCount: 14,
    wearsSinceWash: 3,
    washThreshold: 8,
    lastWornDate: '2026-12-04',
  },
  {
    id: 'ivory-merino-knit',
    name: '象牙白坑条高领羊绒针织',
    brand: '衣序私橱 · 基础内搭',
    category: 'top',
    silhouette: 'knit',
    fabric: 'knit',
    primaryColor: '#EFEAE0',
    accentColor: '#D6CEBF',
    season: '冬季',
    styleNote: '细腻纵向坑条织纹，贴合身形且提亮面部肤色',
    imageUrl: '/src/assets/images/garment_ivory_knit_1796671351974.jpg',
    scannedAt: '2026-11-18',
    sourceModule: 'yixu',
    warmthLevel: 4,
    waterResistant: false,
    occasions: ['commute', 'meeting', 'casual', 'date', 'neo-chinese'],
    status: 'available',
    storageLocation: '折叠抽屉',
    price: 590,
    wearCount: 18,
    wearsSinceWash: 2,
    washThreshold: 2,
    lastWornDate: '2026-12-04',
  },
  {
    id: 'charcoal-arch-blazer',
    name: '炭灰建筑感收腰西装外套',
    brand: '衣序私橱 · 通勤精选',
    category: 'outerwear',
    silhouette: 'blazer',
    fabric: 'wool',
    primaryColor: '#3B3D42',
    accentColor: '#1E1F22',
    season: '春秋',
    styleNote: '利落垫肩与微收腰剪裁，叠穿针织或连衣裙都极具气场',
    imageUrl: '/src/assets/images/garment_charcoal_blazer_1796671352505.jpg',
    scannedAt: '2026-11-20',
    sourceModule: 'yixu',
    warmthLevel: 3,
    waterResistant: false,
    occasions: ['commute', 'meeting', 'neo-chinese'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 1290,
    wearCount: 16,
    wearsSinceWash: 2,
    washThreshold: 8,
    lastWornDate: '2026-12-06',
  },
  {
    id: 'indigo-wide-denim',
    name: '深靛蓝高腰阔腿原牛丹宁',
    brand: '衣序私橱 · 日常主力',
    category: 'bottom',
    silhouette: 'wide-pants',
    fabric: 'denim',
    primaryColor: '#212D44',
    accentColor: '#8B6842',
    season: '四季',
    styleNote: '直落拖地裤型拉长腿部比例，原牛斜纹质感挺括',
    imageUrl: '/src/assets/images/garment_indigo_denim_1796671353511.jpg',
    scannedAt: '2026-11-22',
    sourceModule: 'yixu',
    warmthLevel: 3,
    waterResistant: true,
    occasions: ['commute', 'casual', 'date'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 499,
    wearCount: 22,
    wearsSinceWash: 2,
    washThreshold: 5,
    lastWornDate: '2026-12-06',
  },
  {
    id: 'sage-pleated-skirt',
    name: '鼠尾草绿真丝百褶中长裙',
    brand: '衣序私橱 · 轻礼服',
    category: 'bottom',
    silhouette: 'skirt',
    fabric: 'silk',
    primaryColor: '#8A927E',
    accentColor: '#5F6755',
    season: '春秋',
    styleNote: '细密风琴褶配缎面微光，走动与微风下极具流动感',
    imageUrl: '/src/assets/images/garment_olive_skirt_1796671353909.jpg',
    scannedAt: '2026-10-12',
    sourceModule: 'yixu',
    warmthLevel: 2,
    waterResistant: false,
    occasions: ['date', 'casual', 'commute'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 780,
    wearCount: 3,
    wearsSinceWash: 0,
    washThreshold: 3,
    lastWornDate: '2026-10-14',
  },
  {
    id: 'obsidian-column-dress',
    name: '曜石黑重磅绉丝直筒长裙',
    brand: '衣序私橱 · 晚间胶囊',
    category: 'dress',
    silhouette: 'dress',
    fabric: 'silk',
    primaryColor: '#1B1C1F',
    accentColor: '#3A3B40',
    season: '四季',
    styleNote: '极简无袖柱状剪裁，单穿克制优雅、外搭风衣西装皆宜',
    imageUrl: '/src/assets/images/garment_black_dress_1796671354438.jpg',
    scannedAt: '2026-11-26',
    sourceModule: 'yixu',
    warmthLevel: 2,
    waterResistant: false,
    occasions: ['date', 'meeting', 'commute'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 960,
    wearCount: 6,
    wearsSinceWash: 1,
    washThreshold: 2,
    lastWornDate: '2026-11-30',
  },
  {
    id: 'crisp-poplin-shirt',
    name: '云白高支府绸挺括衬衫',
    brand: '衣序私橱 · 基础款',
    category: 'top',
    silhouette: 'shirt',
    fabric: 'cotton',
    primaryColor: '#F5F5F3',
    accentColor: '#C9C7C0',
    season: '四季',
    styleNote: '微廓落肩与尖领结构，叠穿西装的万能提亮内搭',
    imageUrl: '/src/assets/images/garment_poplin_shirt_1796709277431.jpg',
    scannedAt: '2026-11-27',
    sourceModule: 'yixu',
    warmthLevel: 2,
    waterResistant: false,
    occasions: ['commute', 'meeting', 'casual'],
    status: 'laundry',
    storageLocation: '主卧挂衣区',
    price: 360,
    wearCount: 15,
    wearsSinceWash: 2,
    washThreshold: 2,
    lastWornDate: '2026-12-06',
  },
  {
    id: 'sage-storm-trench',
    name: '烟灰防泼水长款风衣',
    brand: '衣序私橱 · 全天候防雨',
    category: 'outerwear',
    silhouette: 'coat',
    fabric: 'cotton',
    primaryColor: '#6E6D63',
    accentColor: '#45443C',
    season: '春秋',
    styleNote: '高密防泼水华达呢面料配插肩袖与可系腰带，微雨与大温差日挡风挺括',
    imageUrl: '/src/assets/images/garment_sage_trench_1796709282306.jpg',
    scannedAt: '2026-11-10',
    sourceModule: 'yixu',
    warmthLevel: 3,
    waterResistant: true,
    occasions: ['commute', 'meeting', 'casual'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 1490,
    wearCount: 8,
    wearsSinceWash: 1,
    washThreshold: 8,
    lastWornDate: '2026-12-01',
  },
  {
    id: 'slate-cropped-jacket',
    name: '深咖植鞣皮短款机车夹克',
    brand: '衣序私橱 · 档案单品',
    category: 'outerwear',
    silhouette: 'jacket',
    fabric: 'leather',
    primaryColor: '#3D2B24',
    accentColor: '#1E1410',
    season: '春秋',
    styleNote: '哑光细腻皮纹与高腰短裁，防风耐微雨且拉高腰线',
    imageUrl: '/src/assets/images/garment_espresso_jacket_1796704334687.jpg',
    scannedAt: '2026-09-20',
    sourceModule: 'yixu',
    warmthLevel: 4,
    waterResistant: true,
    occasions: ['casual', 'date', 'commute'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 1580,
    wearCount: 2,
    wearsSinceWash: 0,
    washThreshold: 10,
    lastWornDate: '2026-10-08',
  },
  {
    id: 'oat-tailored-trousers',
    name: '燕麦灰单褶垂坠西装长裤',
    brand: '衣序私橱 · 通勤裤装',
    category: 'bottom',
    silhouette: 'trousers',
    fabric: 'wool',
    primaryColor: '#B8B2A6',
    accentColor: '#7C766C',
    season: '春秋',
    styleNote: '高腰直筒版型修饰腿型，与深色或象牙色上装皆和谐',
    imageUrl: '/src/assets/images/garment_oat_trousers_1796704336730.jpg',
    scannedAt: '2026-11-29',
    sourceModule: 'yixu',
    warmthLevel: 3,
    waterResistant: false,
    occasions: ['commute', 'meeting'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 540,
    wearCount: 9,
    wearsSinceWash: 1,
    washThreshold: 4,
    lastWornDate: '2026-12-04',
  },
  {
    id: 'espresso-ankle-boots',
    name: '深咖方头小牛皮切尔西靴',
    brand: '衣序鞋履 · 秋冬主力',
    category: 'shoes',
    silhouette: 'boots',
    fabric: 'leather',
    primaryColor: '#2C211D',
    accentColor: '#140F0D',
    season: '冬季',
    styleNote: '利落微方鞋头与厚实木纹底，稳住整套长款廓形重心',
    imageUrl: '/src/assets/images/garment_chelsea_boots_1796704335591.jpg',
    scannedAt: '2026-11-30',
    sourceModule: 'yixu',
    warmthLevel: 4,
    waterResistant: true,
    occasions: ['commute', 'meeting', 'casual', 'date'],
    status: 'available',
    storageLocation: '玄关鞋柜',
    price: 1180,
    wearCount: 19,
    wearsSinceWash: 4,
    washThreshold: 15,
    lastWornDate: '2026-12-04',
  },
  {
    id: 'obsidian-penny-loafers',
    name: '哑光黑手工缝线乐福鞋',
    brand: '衣序鞋履 · 四季常穿',
    category: 'shoes',
    silhouette: 'loafers',
    fabric: 'leather',
    primaryColor: '#1C1C1F',
    accentColor: '#A68B5B',
    season: '四季',
    styleNote: '低帮露踝设计，配百褶裙、马面裙与阔腿西裤皆显轻盈',
    imageUrl: '/src/assets/images/garment_penny_loafers_1796709282865.jpg',
    scannedAt: '2026-11-30',
    sourceModule: 'yixu',
    warmthLevel: 2,
    waterResistant: true,
    occasions: ['commute', 'meeting', 'casual', 'date', 'neo-chinese'],
    status: 'available',
    storageLocation: '玄关鞋柜',
    price: 890,
    wearCount: 12,
    wearsSinceWash: 2,
    washThreshold: 15,
    lastWornDate: '2026-12-06',
  },
  {
    id: 'linen-summer-tee',
    name: '海盐白重磅亚麻短袖 T 恤',
    brand: '衣序私橱 · 夏季换季',
    category: 'top',
    silhouette: 'tee',
    fabric: 'cotton',
    primaryColor: '#F3F1EC',
    accentColor: '#D4CFC3',
    season: '夏季',
    styleNote: '天然亚麻微透呼吸感，现已收纳封存待入夏启封',
    imageUrl: '/src/assets/images/garment_linen_tee_1796709281217.jpg',
    scannedAt: '2026-08-12',
    sourceModule: 'yixu',
    warmthLevel: 1,
    waterResistant: false,
    occasions: ['casual', 'commute'],
    status: 'stored',
    storageLocation: '换季收纳箱',
    price: 260,
    wearCount: 11,
    wearsSinceWash: 0,
    washThreshold: 1,
    lastWornDate: '2026-09-15',
  },
  {
    id: 'hs-mamian-skirt',
    name: '青黛织金暗纹马面裙',
    brand: '华裳收藏 · 东方织物',
    category: 'bottom',
    silhouette: 'skirt',
    fabric: 'silk',
    primaryColor: '#2E4052',
    accentColor: '#B5965C',
    season: '四季',
    styleNote: '源自华裳模块收藏：青黛提花配极细织金裙襕，搭现代西装与高领针织即成日常新中式',
    imageUrl: '/src/assets/images/garment_hs_mamian_skirt_1796704329043.jpg',
    scannedAt: '2026-11-12',
    sourceModule: 'huashang',
    warmthLevel: 3,
    waterResistant: false,
    occasions: ['neo-chinese', 'date', 'casual', 'commute'],
    status: 'available',
    storageLocation: '华裳专柜',
    price: 1280,
    wearCount: 4,
    wearsSinceWash: 1,
    washThreshold: 4,
    lastWornDate: '2026-12-02',
  },
  {
    id: 'hs-pankou-top',
    name: '月白真丝立领盘扣短褂',
    brand: '华裳收藏 · 东方织物',
    category: 'top',
    silhouette: 'shirt',
    fabric: 'silk',
    primaryColor: '#EAE6DC',
    accentColor: '#8E7852',
    season: '春秋',
    styleNote: '源自华裳模块收藏：斜襟手工艺盘扣配利落短裁，外搭炭灰西装或配阔腿丹宁都克制雅致',
    imageUrl: '/src/assets/images/garment_hs_pankou_top_1796704330962.jpg',
    scannedAt: '2026-10-05',
    sourceModule: 'huashang',
    warmthLevel: 2,
    waterResistant: false,
    occasions: ['neo-chinese', 'date', 'commute'],
    status: 'available',
    storageLocation: '华裳专柜',
    price: 860,
    wearCount: 1,
    wearsSinceWash: 0,
    washThreshold: 2,
    lastWornDate: '2026-10-05',
  },
  {
    id: 'champagne-silk-blouse',
    name: '香槟金真丝垂坠系带衬衫',
    brand: '衣序私橱 · 轻礼服内搭',
    category: 'top',
    silhouette: 'shirt',
    fabric: 'silk',
    primaryColor: '#EBE2D2',
    accentColor: '#C7B69B',
    season: '春秋',
    styleNote: '重磅桑蚕丝配流畅飘带领结，单穿温柔高级、配西装提亮气色',
    imageUrl: '/src/assets/images/garment_silk_blouse_1796718059981.jpg',
    scannedAt: '2026-11-24',
    sourceModule: 'yixu',
    warmthLevel: 2,
    waterResistant: false,
    occasions: ['date', 'meeting', 'commute'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 820,
    wearCount: 7,
    wearsSinceWash: 1,
    washThreshold: 2,
    lastWornDate: '2026-11-28',
  },
  {
    id: 'mist-blue-cardigan',
    name: '雾霾蓝精纺羊绒针织开衫',
    brand: '衣序私橱 · 柔和外搭',
    category: 'outerwear',
    silhouette: 'jacket',
    fabric: 'knit',
    primaryColor: '#A7B4BE',
    accentColor: '#5E6B75',
    season: '春秋',
    styleNote: '低饱和冷调雾霾蓝与深色牛角扣，打破秋冬沉闷、适合舒适与大温差日',
    imageUrl: '/src/assets/images/garment_cashmere_cardigan_1796718061443.jpg',
    scannedAt: '2026-11-15',
    sourceModule: 'yixu',
    warmthLevel: 3,
    waterResistant: false,
    occasions: ['casual', 'commute', 'date'],
    status: 'available',
    storageLocation: '折叠抽屉',
    price: 980,
    wearCount: 5,
    wearsSinceWash: 1,
    washThreshold: 6,
    lastWornDate: '2026-11-20',
  },
  {
    id: 'hs-velvet-vest',
    name: '黛绿云纹丝绒盘扣马甲',
    brand: '华裳收藏 · 东方织物',
    category: 'outerwear',
    silhouette: 'blazer',
    fabric: 'silk',
    primaryColor: '#1E3D34',
    accentColor: '#9B7E4F',
    season: '春秋',
    styleNote: '源自华裳模块收藏：深松黛绿真丝绒配暗花云纹与手工铜金盘扣，叠穿白衬衫或黑长裙极出彩',
    imageUrl: '/src/assets/images/garment_hs_velvet_vest_1796718061244.jpg',
    scannedAt: '2026-10-12',
    sourceModule: 'huashang',
    warmthLevel: 3,
    waterResistant: false,
    occasions: ['neo-chinese', 'date', 'meeting'],
    status: 'available',
    storageLocation: '华裳专柜',
    price: 1180,
    wearCount: 2,
    wearsSinceWash: 0,
    washThreshold: 6,
    lastWornDate: '2026-10-12',
  },
  {
    id: 'champagne-slip-dress',
    name: '月杏重磅桑蚕丝斜裁长裙',
    brand: '衣序私橱 · 轻礼服胶囊',
    category: 'dress',
    silhouette: 'dress',
    fabric: 'silk',
    primaryColor: '#D7B48E',
    accentColor: '#A9845E',
    season: '四季',
    styleNote: '45° 斜裁贴合腰臀流动线条，单穿温柔光泽、外搭驼色大衣或炭灰西装皆高级',
    imageUrl: '/src/assets/images/garment_champagne_dress_1796719079077.jpg',
    scannedAt: '2026-11-28',
    sourceModule: 'yixu',
    warmthLevel: 2,
    waterResistant: false,
    occasions: ['date', 'meeting', 'casual', 'commute'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 1080,
    wearCount: 4,
    wearsSinceWash: 0,
    washThreshold: 2,
    lastWornDate: '2026-11-25',
  },
  {
    id: 'ivory-minimal-sneakers',
    name: '米白头层牛皮德训板鞋',
    brand: '衣序鞋履 · 轻盈日常',
    category: 'shoes',
    silhouette: 'loafers',
    fabric: 'leather',
    primaryColor: '#EBE6DC',
    accentColor: '#C5B398',
    season: '四季',
    styleNote: '头层奶白牛皮拼燕麦麂皮鞋头配复古生胶底，提亮原牛与针织开衫造型',
    imageUrl: '/src/assets/images/garment_ivory_sneakers_1796719081887.jpg',
    scannedAt: '2026-12-01',
    sourceModule: 'yixu',
    warmthLevel: 2,
    waterResistant: true,
    occasions: ['casual', 'commute', 'date'],
    status: 'available',
    storageLocation: '玄关鞋柜',
    price: 790,
    wearCount: 10,
    wearsSinceWash: 3,
    washThreshold: 12,
    lastWornDate: '2026-12-03',
  },
  {
    id: 'hs-qipao-dress',
    name: '墨竹提花改良新中式旗袍长裙',
    brand: '华裳收藏 · 东方织物',
    category: 'dress',
    silhouette: 'dress',
    fabric: 'silk',
    primaryColor: '#354844',
    accentColor: '#A98E59',
    season: '春秋',
    styleNote: '源自华裳模块收藏：松烟墨竹暗纹提花真丝配极简低立领与手工古金盘扣，兼顾看展与晚宴气场',
    imageUrl: '/src/assets/images/garment_hs_qipao_dress_1796719085306.jpg',
    scannedAt: '2026-11-18',
    sourceModule: 'huashang',
    warmthLevel: 2,
    waterResistant: false,
    occasions: ['neo-chinese', 'date', 'meeting'],
    status: 'available',
    storageLocation: '华裳专柜',
    price: 1580,
    wearCount: 2,
    wearsSinceWash: 0,
    washThreshold: 3,
    lastWornDate: '2026-11-19',
  },
  {
    id: 'burgundy-belted-coat',
    name: '酒红双面羊绒系带大衣',
    brand: '衣序私橱 · 冬日高定',
    category: 'outerwear',
    silhouette: 'coat',
    fabric: 'wool',
    primaryColor: '#5B1F27',
    accentColor: '#361015',
    season: '冬季',
    styleNote: '浓郁勃艮第酒红配手工双面呢与同色腰带，显白提气场且轻松压住秋冬大场合',
    imageUrl: '/src/assets/images/garment_burgundy_coat_1796841135432.jpg',
    scannedAt: '2026-12-08',
    sourceModule: 'yixu',
    warmthLevel: 5,
    waterResistant: false,
    occasions: ['date', 'meeting', 'commute'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 2180,
    wearCount: 3,
    wearsSinceWash: 1,
    washThreshold: 8,
    lastWornDate: '2026-12-05',
  },
  {
    id: 'ivory-tweed-jacket',
    name: '海盐白粗花呢金扣短外套',
    brand: '衣序私橱 · 法式静奢',
    category: 'outerwear',
    silhouette: 'jacket',
    fabric: 'wool',
    primaryColor: '#EFECE4',
    accentColor: '#6D6252',
    season: '春秋',
    styleNote: '立体编织海盐白粗花呢配炭金滚边与做旧哑金纽扣，拉高腰线且极具精致肌理',
    imageUrl: '/src/assets/images/garment_ivory_tweed_1796841138951.jpg',
    scannedAt: '2026-12-08',
    sourceModule: 'yixu',
    warmthLevel: 3,
    waterResistant: false,
    occasions: ['meeting', 'date', 'commute', 'casual'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 1680,
    wearCount: 4,
    wearsSinceWash: 1,
    washThreshold: 8,
    lastWornDate: '2026-12-03',
  },
  {
    id: 'hs-songbrocade-coat',
    name: '绯霞宋锦织金立领短褂',
    brand: '华裳收藏 · 东方织物',
    category: 'outerwear',
    silhouette: 'blazer',
    fabric: 'silk',
    primaryColor: '#9A3D32',
    accentColor: '#C9A465',
    season: '春秋',
    styleNote: '源自华裳模块收藏：绯霞赭红宋锦织金暗花配挺括小立领与手艺盘扣，配青黛马面裙尽显东方华彩',
    imageUrl: '/src/assets/images/garment_hs_songbrocade_1796841140872.jpg',
    scannedAt: '2026-12-08',
    sourceModule: 'huashang',
    warmthLevel: 3,
    waterResistant: false,
    occasions: ['neo-chinese', 'date', 'meeting'],
    status: 'available',
    storageLocation: '华裳专柜',
    price: 1880,
    wearCount: 2,
    wearsSinceWash: 0,
    washThreshold: 6,
    lastWornDate: '2026-12-01',
  },
  {
    id: 'navy-double-trench',
    name: '午夜海军蓝双排扣长款风衣',
    brand: '衣序私橱 · 全天候防雨',
    category: 'outerwear',
    silhouette: 'coat',
    fabric: 'cotton',
    primaryColor: '#1E293B',
    accentColor: '#0F172A',
    season: '春秋',
    styleNote: '高支防泼水华达呢配双排扣与经典肩章，比卡其更显冷静利落',
    imageUrl: '/src/assets/images/mirror_navy_trench_1796843136611.jpg',
    scannedAt: '2026-12-09',
    sourceModule: 'yixu',
    warmthLevel: 3,
    waterResistant: true,
    occasions: ['commute', 'meeting', 'casual'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 1780,
    wearCount: 5,
    wearsSinceWash: 1,
    washThreshold: 8,
    lastWornDate: '2026-12-04',
  },
  {
    id: 'mocha-relaxed-blazer',
    name: '摩卡深棕松弛感羊毛西装',
    brand: '衣序私橱 · 静奢通勤',
    category: 'outerwear',
    silhouette: 'blazer',
    fabric: 'wool',
    primaryColor: '#4A372D',
    accentColor: '#2B1F19',
    season: '春秋',
    styleNote: '暖调深棕精纺羊毛配微阔肩剪裁，与同色西裤成套尽显老钱静奢质感',
    imageUrl: '/src/assets/images/mirror_mocha_suit_1796843136874.jpg',
    scannedAt: '2026-12-09',
    sourceModule: 'yixu',
    warmthLevel: 3,
    waterResistant: false,
    occasions: ['meeting', 'commute', 'date'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 1560,
    wearCount: 4,
    wearsSinceWash: 1,
    washThreshold: 8,
    lastWornDate: '2026-12-02',
  },
  {
    id: 'mocha-wide-trousers',
    name: '摩卡深棕高腰垂坠阔腿西裤',
    brand: '衣序私橱 · 静奢通勤',
    category: 'bottom',
    silhouette: 'wide-pants',
    fabric: 'wool',
    primaryColor: '#46352B',
    accentColor: '#291D17',
    season: '春秋',
    styleNote: '前褶直落垂坠精纺羊毛阔腿裤，拉长下身比例且与浅色针织绝配',
    scannedAt: '2026-12-09',
    sourceModule: 'yixu',
    warmthLevel: 3,
    waterResistant: false,
    occasions: ['meeting', 'commute', 'casual'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 780,
    wearCount: 5,
    wearsSinceWash: 1,
    washThreshold: 5,
    lastWornDate: '2026-12-02',
  },
  {
    id: 'emerald-silk-gown',
    name: '祖母绿重磅桑蚕丝斜裁长裙',
    brand: '衣序私橱 · 晚宴胶囊',
    category: 'dress',
    silhouette: 'dress',
    fabric: 'silk',
    primaryColor: '#1C4A3B',
    accentColor: '#0E2920',
    season: '四季',
    styleNote: '30 姆米重磅桑蚕丝配流光松石绿调，单穿高级惊艳、外搭大衣亦出彩',
    imageUrl: '/src/assets/images/mirror_emerald_gown_1796843133583.jpg',
    scannedAt: '2026-12-09',
    sourceModule: 'yixu',
    warmthLevel: 2,
    waterResistant: false,
    occasions: ['date', 'meeting'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 1480,
    wearCount: 2,
    wearsSinceWash: 0,
    washThreshold: 2,
    lastWornDate: '2026-11-28',
  },
  {
    id: 'oat-cable-sweater',
    name: '燕麦奶白绞花粗棒羊绒毛衣',
    brand: '衣序私橱 · 冬日暖织',
    category: 'top',
    silhouette: 'knit',
    fabric: 'knit',
    primaryColor: '#E2D8C8',
    accentColor: '#B8AA95',
    season: '冬季',
    styleNote: '立体绞花粗棒针织肌理配微宽落肩，与真丝百褶裙碰撞出刚柔对比',
    imageUrl: '/src/assets/images/mirror_oat_cableknit_1796843135634.jpg',
    scannedAt: '2026-12-09',
    sourceModule: 'yixu',
    warmthLevel: 5,
    waterResistant: false,
    occasions: ['casual', 'date', 'commute'],
    status: 'available',
    storageLocation: '折叠抽屉',
    price: 1120,
    wearCount: 6,
    wearsSinceWash: 1,
    washThreshold: 4,
    lastWornDate: '2026-12-05',
  },
  {
    id: 'hs-ink-cape',
    name: '水墨山水暗纹织锦斗篷披风',
    brand: '华裳收藏 · 东方织物',
    category: 'outerwear',
    silhouette: 'coat',
    fabric: 'silk',
    primaryColor: '#3E4142',
    accentColor: '#1E2021',
    season: '春秋',
    styleNote: '源自华裳模块收藏：烟灰水墨山水提花配立领开袖斗篷轮廓，叠穿黑裙极具诗意雕塑感',
    imageUrl: '/src/assets/images/mirror_hs_ink_cape_1796843155059.jpg',
    scannedAt: '2026-12-09',
    sourceModule: 'huashang',
    warmthLevel: 3,
    waterResistant: false,
    occasions: ['neo-chinese', 'date', 'meeting'],
    status: 'available',
    storageLocation: '华裳专柜',
    price: 1960,
    wearCount: 2,
    wearsSinceWash: 0,
    washThreshold: 6,
    lastWornDate: '2026-11-29',
  },
  {
    id: 'hs-gold-ao',
    name: '鎏金杏色提花立领短袄',
    brand: '华裳收藏 · 东方织物',
    category: 'outerwear',
    silhouette: 'blazer',
    fabric: 'silk',
    primaryColor: '#D6B889',
    accentColor: '#9E7D4A',
    season: '春秋',
    styleNote: '源自华裳模块收藏：香槟鎏金缠枝暗花真丝短袄配手工一字盘扣，配青黛马面裙温润典雅',
    imageUrl: '/src/assets/images/mirror_hs_gold_aoqun_1796843139217.jpg',
    scannedAt: '2026-12-09',
    sourceModule: 'huashang',
    warmthLevel: 3,
    waterResistant: false,
    occasions: ['neo-chinese', 'date', 'meeting'],
    status: 'available',
    storageLocation: '华裳专柜',
    price: 1760,
    wearCount: 2,
    wearsSinceWash: 0,
    washThreshold: 6,
    lastWornDate: '2026-11-27',
  },
  {
    id: 'cream-shearling-jacket',
    name: '奶油白羊羔毛翻领短外套',
    brand: '衣序私橱 · 暖冬胶囊',
    category: 'outerwear',
    silhouette: 'jacket',
    fabric: 'wool',
    primaryColor: '#F1ECE2',
    accentColor: '#7A5438',
    season: '冬季',
    styleNote: '皮毛一体暖绒翻领配玳瑁纽扣，短款剪裁抬高腰线且极具冬日治愈氛围',
    imageUrl: '/src/assets/images/mirror_cream_shearling_1796869268829.jpg',
    scannedAt: '2026-12-09',
    sourceModule: 'yixu',
    warmthLevel: 5,
    waterResistant: false,
    occasions: ['casual', 'date', 'commute'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 2680,
    wearCount: 3,
    wearsSinceWash: 0,
    washThreshold: 10,
    lastWornDate: '2026-12-06',
  },
  {
    id: 'olive-belted-safari',
    name: '橄榄绿束腰工装猎装夹克',
    brand: '衣序私橱 · 都市机能',
    category: 'outerwear',
    silhouette: 'jacket',
    fabric: 'cotton',
    primaryColor: '#676B53',
    accentColor: '#414533',
    season: '春秋',
    styleNote: '立体风琴袋配同色系腰带，勾勒利落沙漏腰线，通勤与周末切换自如',
    imageUrl: '/src/assets/images/mirror_olive_safari_1796869269330.jpg',
    scannedAt: '2026-12-09',
    sourceModule: 'yixu',
    warmthLevel: 3,
    waterResistant: true,
    occasions: ['commute', 'casual'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 1320,
    wearCount: 5,
    wearsSinceWash: 1,
    washThreshold: 6,
    lastWornDate: '2026-12-03',
  },
  {
    id: 'cocoa-merino-polo',
    name: '可可棕精纺美利奴针织 Polo',
    brand: '衣序私橱 · 复古针织',
    category: 'top',
    silhouette: 'knit',
    fabric: 'knit',
    primaryColor: '#563F34',
    accentColor: '#36261E',
    season: '春秋',
    styleNote: '细针精纺翻领贴身不臃肿，与焦糖真丝伞裙呈现浓郁美拉德暖调层次',
    imageUrl: '/src/assets/images/mirror_cocoa_pleated_1796869269430.jpg',
    scannedAt: '2026-12-09',
    sourceModule: 'yixu',
    warmthLevel: 3,
    waterResistant: false,
    occasions: ['commute', 'date', 'casual'],
    status: 'available',
    storageLocation: '折叠抽屉',
    price: 760,
    wearCount: 6,
    wearsSinceWash: 1,
    washThreshold: 3,
    lastWornDate: '2026-12-04',
  },
  {
    id: 'caramel-satin-midi',
    name: '焦糖琥珀重磅斜裁真丝伞裙',
    brand: '衣序私橱 · 流光裙装',
    category: 'bottom',
    silhouette: 'skirt',
    fabric: 'silk',
    primaryColor: '#A5652E',
    accentColor: '#73421B',
    season: '四季',
    styleNote: '45° 斜裁重磅缎面自带液态光泽，走动间波光流动，配深棕针织尤为显贵',
    imageUrl: '/src/assets/images/mirror_cocoa_pleated_1796869269430.jpg',
    scannedAt: '2026-12-09',
    sourceModule: 'yixu',
    warmthLevel: 2,
    waterResistant: false,
    occasions: ['date', 'commute', 'meeting'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 980,
    wearCount: 4,
    wearsSinceWash: 1,
    washThreshold: 4,
    lastWornDate: '2026-12-04',
  },
  {
    id: 'ivory-linen-blazer',
    name: '象牙比利时亚麻双排扣西装',
    brand: '衣序私橱 · 轻盈春夏',
    category: 'outerwear',
    silhouette: 'blazer',
    fabric: 'cotton',
    primaryColor: '#EFECE2',
    accentColor: '#725B42',
    season: '夏季',
    styleNote: '透气天然亚麻竹节肌理配牛角双排扣，高温季空调房与度假通勤清凉体面',
    imageUrl: '/src/assets/images/mirror_linen_summer_1796869270328.jpg',
    scannedAt: '2026-12-09',
    sourceModule: 'yixu',
    warmthLevel: 2,
    waterResistant: false,
    occasions: ['commute', 'meeting', 'casual'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 1380,
    wearCount: 7,
    wearsSinceWash: 1,
    washThreshold: 6,
    lastWornDate: '2026-11-18',
  },
  {
    id: 'linen-wide-trousers',
    name: '象牙亚麻垂坠阔腿西裤',
    brand: '衣序私橱 · 轻盈春夏',
    category: 'bottom',
    silhouette: 'wide-pants',
    fabric: 'cotton',
    primaryColor: '#EDEADF',
    accentColor: '#CFC8B6',
    season: '夏季',
    styleNote: '高腰直筒微阔腿天然亚麻长裤，上身轻盈不贴肤，与象牙亚麻西装成套极简高级',
    scannedAt: '2026-12-09',
    sourceModule: 'yixu',
    warmthLevel: 1,
    waterResistant: false,
    occasions: ['commute', 'casual', 'date'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 680,
    wearCount: 8,
    wearsSinceWash: 1,
    washThreshold: 4,
    lastWornDate: '2026-11-18',
  },
  {
    id: 'crimson-rib-dress',
    name: '绯酒红罗纹收腰针织长裙',
    brand: '衣序私橱 · 雕塑针织',
    category: 'dress',
    silhouette: 'dress',
    fabric: 'knit',
    primaryColor: '#591B24',
    accentColor: '#360F15',
    season: '冬季',
    styleNote: '立体细罗纹半高领配合体收腰与微摆裙脚，单穿或叠穿驼色大衣皆具建筑美感',
    imageUrl: '/src/assets/images/mirror_crimson_knitdress_1796869272012.jpg',
    scannedAt: '2026-12-09',
    sourceModule: 'yixu',
    warmthLevel: 4,
    waterResistant: false,
    occasions: ['date', 'commute', 'meeting'],
    status: 'available',
    storageLocation: '折叠抽屉',
    price: 1180,
    wearCount: 3,
    wearsSinceWash: 1,
    washThreshold: 3,
    lastWornDate: '2026-12-05',
  },
  {
    id: 'hs-celadon-jacket',
    name: '天青竹影宋韵提花立领短褂',
    brand: '华裳收藏 · 东方织物',
    category: 'outerwear',
    silhouette: 'jacket',
    fabric: 'silk',
    primaryColor: '#A5B4A4',
    accentColor: '#6F806E',
    season: '春秋',
    styleNote: '源自华裳模块收藏：雨过天青暗纹墨竹真丝配珍珠斜襟盘扣，清雅温润如宋瓷',
    imageUrl: '/src/assets/images/mirror_hs_celadon_jacket_1796869273408.jpg',
    scannedAt: '2026-12-09',
    sourceModule: 'huashang',
    warmthLevel: 2,
    waterResistant: false,
    occasions: ['neo-chinese', 'date', 'commute'],
    status: 'available',
    storageLocation: '华裳专柜',
    price: 1520,
    wearCount: 3,
    wearsSinceWash: 0,
    washThreshold: 5,
    lastWornDate: '2026-11-30',
  },
  {
    id: 'caramel-suede-loafers',
    name: '焦糖植鞣麂皮软底乐福鞋',
    brand: '衣序私橱 · 轻复古鞋履',
    category: 'shoes',
    silhouette: 'loafers',
    fabric: 'leather',
    primaryColor: '#9A6334',
    accentColor: '#69401E',
    season: '春秋',
    styleNote: '暖调焦糖绒面小牛皮配轻盈手工车线鞋底，点亮丹宁与燕麦色系秋冬穿搭',
    scannedAt: '2026-12-09',
    sourceModule: 'yixu',
    warmthLevel: 2,
    waterResistant: false,
    occasions: ['commute', 'casual', 'date'],
    status: 'available',
    storageLocation: '玄关鞋柜',
    price: 1240,
    wearCount: 9,
    wearsSinceWash: 2,
    washThreshold: 14,
    lastWornDate: '2026-12-06',
  },
  // === 41–50: Oriental Heritage & Modern Haute Couture Collection ===
  {
    id: 'hs-xiangyunsha-coat',
    name: '乌金香云纱立领长衫大衣',
    brand: '华裳高定 · 非遗染织',
    category: 'outerwear',
    silhouette: 'coat',
    fabric: 'silk',
    primaryColor: '#362D27',
    accentColor: '#1E1814',
    season: '春秋',
    styleNote: '源自华裳高定收藏：天然薯莨河泥染制乌金香云纱，呈现哑光青铜金属微光，手工立领一字盘扣大气挺括',
    imageUrl: '/src/assets/images/mirror_hs_xiangyunsha_coat_1796869908243.jpg',
    scannedAt: '2026-12-09',
    sourceModule: 'huashang',
    warmthLevel: 3,
    waterResistant: true,
    occasions: ['neo-chinese', 'meeting', 'commute'],
    status: 'available',
    storageLocation: '华裳专柜',
    price: 3280,
    wearCount: 2,
    wearsSinceWash: 0,
    washThreshold: 8,
    lastWornDate: '2026-12-03',
  },
  {
    id: 'obsidian-crepe-trousers',
    name: '曜石黑重绉精纺阔腿西裤',
    brand: '衣序高定 · 建筑剪裁',
    category: 'bottom',
    silhouette: 'wide-pants',
    fabric: 'wool',
    primaryColor: '#1A1B1E',
    accentColor: '#0E0F12',
    season: '四季',
    styleNote: '高捻重绉精纺羊毛垂坠如流水，隐形腰头配利落烫迹线，轻松承托香云纱与高定西装',
    imageUrl: '/src/assets/images/mirror_hs_xiangyunsha_coat_1796869908243.jpg',
    scannedAt: '2026-12-09',
    sourceModule: 'yixu',
    warmthLevel: 3,
    waterResistant: false,
    occasions: ['meeting', 'commute', 'date'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 1180,
    wearCount: 8,
    wearsSinceWash: 1,
    washThreshold: 6,
    lastWornDate: '2026-12-05',
  },
  {
    id: 'hs-lotus-beizi',
    name: '藕荷玉兰苏绣真丝长褙子',
    brand: '华裳高定 · 宋韵刺绣',
    category: 'outerwear',
    silhouette: 'coat',
    fabric: 'silk',
    primaryColor: '#C9B5B3',
    accentColor: '#9C827F',
    season: '春秋',
    styleNote: '源自华裳高定收藏：低饱和烟粉藕荷重磅桑蚕丝，门襟与袖口饰同色系苏绣玉兰暗纹，清雅飘逸',
    imageUrl: '/src/assets/images/mirror_hs_lotus_beizi_1796869910871.jpg',
    scannedAt: '2026-12-09',
    sourceModule: 'huashang',
    warmthLevel: 2,
    waterResistant: false,
    occasions: ['neo-chinese', 'date', 'casual'],
    status: 'available',
    storageLocation: '华裳专柜',
    price: 2480,
    wearCount: 2,
    wearsSinceWash: 0,
    washThreshold: 6,
    lastWornDate: '2026-11-26',
  },
  {
    id: 'ivory-silk-camisole',
    name: '月白重磅桑蚕丝方领内搭',
    brand: '衣序高定 · 真丝基底',
    category: 'top',
    silhouette: 'shirt',
    fabric: 'silk',
    primaryColor: '#F4F0E8',
    accentColor: '#DDD4C4',
    season: '四季',
    styleNote: '30 姆米双面素绉缎极简方领，既可作为宋制长褙子与西装的洁净内搭，亦可单穿显锁骨线条',
    imageUrl: '/src/assets/images/mirror_hs_lotus_beizi_1796869910871.jpg',
    scannedAt: '2026-12-09',
    sourceModule: 'yixu',
    warmthLevel: 1,
    waterResistant: false,
    occasions: ['commute', 'date', 'neo-chinese'],
    status: 'available',
    storageLocation: '折叠抽屉',
    price: 690,
    wearCount: 7,
    wearsSinceWash: 1,
    washThreshold: 2,
    lastWornDate: '2026-12-02',
  },
  {
    id: 'hs-indigo-qizhuang',
    name: '青花靛蓝织金祥云旗装长裙',
    brand: '华裳高定 · 宋锦礼服',
    category: 'dress',
    silhouette: 'dress',
    fabric: 'silk',
    primaryColor: '#243854',
    accentColor: '#9C8356',
    season: '春秋',
    styleNote: '源自华裳高定收藏：古法青花靛蓝织金云纹宋锦配丝绒滚边与手工琵琶扣，晚宴看展尽显东方雕塑气韵',
    imageUrl: '/src/assets/images/mirror_hs_indigo_qizhuang_1796869910694.jpg',
    scannedAt: '2026-12-09',
    sourceModule: 'huashang',
    warmthLevel: 3,
    waterResistant: false,
    occasions: ['neo-chinese', 'date', 'meeting'],
    status: 'available',
    storageLocation: '华裳专柜',
    price: 2980,
    wearCount: 1,
    wearsSinceWash: 0,
    washThreshold: 4,
    lastWornDate: '2026-11-24',
  },
  {
    id: 'dove-cashmere-cape',
    name: '鸽灰双面羊绒建筑斗篷大衣',
    brand: '衣序高定 · 巴黎廓形',
    category: 'outerwear',
    silhouette: 'coat',
    fabric: 'wool',
    primaryColor: '#9A9893',
    accentColor: '#6F6D68',
    season: '冬季',
    styleNote: '100% 阿尔巴斯双面手工缝制羊绒，围巾领自然垂坠成雕塑披肩廓形，高定冬日辨识度极高',
    imageUrl: '/src/assets/images/mirror_couture_cape_coat_1796869911982.jpg',
    scannedAt: '2026-12-09',
    sourceModule: 'yixu',
    warmthLevel: 5,
    waterResistant: false,
    occasions: ['meeting', 'date', 'commute'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 3860,
    wearCount: 3,
    wearsSinceWash: 0,
    washThreshold: 10,
    lastWornDate: '2026-12-06',
  },
  {
    id: 'obsidian-patent-boots',
    name: '烟墨漆皮建筑方头高定短靴',
    brand: '衣序高定 · 晚装鞋履',
    category: 'shoes',
    silhouette: 'boots',
    fabric: 'leather',
    primaryColor: '#18181B',
    accentColor: '#45454B',
    season: '冬季',
    styleNote: '镜面小牛漆皮配建筑感几何方头与 4.5cm 梯形跟，为阔腿西裤与高定丝绒西装注入锋利光感',
    scannedAt: '2026-12-09',
    sourceModule: 'yixu',
    warmthLevel: 4,
    waterResistant: true,
    occasions: ['meeting', 'date', 'commute'],
    status: 'available',
    storageLocation: '玄关鞋柜',
    price: 1890,
    wearCount: 5,
    wearsSinceWash: 1,
    washThreshold: 15,
    lastWornDate: '2026-12-06',
  },
  {
    id: 'plum-velvet-blazer',
    name: '午夜墨紫天鹅绒收腰高定西装',
    brand: '衣序高定 · 沙龙礼服',
    category: 'outerwear',
    silhouette: 'blazer',
    fabric: 'silk',
    primaryColor: '#382334',
    accentColor: '#21131E',
    season: '冬季',
    styleNote: '桑蚕丝混纺深绒天鹅绒配真丝缎面枪驳领与沙漏收腰剪裁，暗光下流转浓郁酒紫丝光',
    imageUrl: '/src/assets/images/mirror_couture_velvet_blazer_1796869913255.jpg',
    scannedAt: '2026-12-09',
    sourceModule: 'yixu',
    warmthLevel: 4,
    waterResistant: false,
    occasions: ['date', 'meeting'],
    status: 'available',
    storageLocation: '主卧挂衣区',
    price: 2760,
    wearCount: 2,
    wearsSinceWash: 0,
    washThreshold: 8,
    lastWornDate: '2026-12-01',
  },
  {
    id: 'hs-jade-pankou-top',
    name: '墨玉真丝立领斜襟长袖衫',
    brand: '华裳高定 · 东方丝绸',
    category: 'top',
    silhouette: 'shirt',
    fabric: 'silk',
    primaryColor: '#273A36',
    accentColor: '#162421',
    season: '春秋',
    styleNote: '源自华裳高定收藏：幽邃墨玉重磅真丝缎配斜襟手工盘扣，单穿冷艳温润，配朱砂马面裙撞色绝美',
    imageUrl: '/src/assets/images/mirror_hs_cloud_skirt_1796869913556.jpg',
    scannedAt: '2026-12-09',
    sourceModule: 'huashang',
    warmthLevel: 2,
    waterResistant: false,
    occasions: ['neo-chinese', 'date', 'commute'],
    status: 'available',
    storageLocation: '华裳专柜',
    price: 1180,
    wearCount: 4,
    wearsSinceWash: 1,
    washThreshold: 3,
    lastWornDate: '2026-12-04',
  },
  {
    id: 'hs-cinnabar-mamian',
    name: '朱砂织金祥云重工马面裙',
    brand: '华裳高定 · 宫廷织锦',
    category: 'bottom',
    silhouette: 'skirt',
    fabric: 'silk',
    primaryColor: '#8D2E2A',
    accentColor: '#C5A059',
    season: '四季',
    styleNote: '源自华裳高定收藏：正宫朱砂红真丝提花织金龙云襕纹，褶裥笔挺如折扇，节庆盛典与现代混搭皆惊艳',
    imageUrl: '/src/assets/images/mirror_hs_cloud_skirt_1796869913556.jpg',
    scannedAt: '2026-12-09',
    sourceModule: 'huashang',
    warmthLevel: 3,
    waterResistant: false,
    occasions: ['neo-chinese', 'date', 'meeting'],
    status: 'available',
    storageLocation: '华裳专柜',
    price: 2180,
    wearCount: 2,
    wearsSinceWash: 0,
    washThreshold: 6,
    lastWornDate: '2026-12-04',
  },
];

/** 6-item starter trial capsule for new-account cold-start users */
export const TRIAL_CAPSULE_WARDROBE: Garment[] = INITIAL_WARDROBE.filter((g) =>
  [
    'camel-wool-coat',
    'charcoal-arch-blazer',
    'ivory-merino-knit',
    'indigo-wide-denim',
    'sage-pleated-skirt',
    'espresso-ankle-boots',
  ].includes(g.id),
).map((g) => ({
  ...g,
  status: 'available',
  wearCount: 0,
  wearsSinceWash: 0,
  lastWornDate: undefined,
}));

export const DEFAULT_OUTFIT: OutfitSelection = {
  topId: 'ivory-merino-knit',
  outerwearId: 'camel-wool-coat',
  bottomId: 'indigo-wide-denim',
  dressId: null,
  shoesId: 'espresso-ankle-boots',
};

/**
 * Pure layering rule engine:
 * - Toggling an already-worn garment takes it off.
 * - Wearing a dress automatically clears top & bottom so layers never clip.
 * - Wearing a top or bottom automatically clears dress.
 * - Outerwear and shoes layer cleanly over either separates or a dress.
 */
export function applyGarmentToggle(
  current: OutfitSelection,
  garment: Pick<Garment, 'id' | 'category'>,
): OutfitSelection {
  const next: OutfitSelection = { ...current };

  switch (garment.category) {
    case 'top':
      if (next.topId === garment.id) {
        next.topId = null;
      } else {
        next.topId = garment.id;
        next.dressId = null;
      }
      break;
    case 'bottom':
      if (next.bottomId === garment.id) {
        next.bottomId = null;
      } else {
        next.bottomId = garment.id;
        next.dressId = null;
      }
      break;
    case 'dress':
      if (next.dressId === garment.id) {
        next.dressId = null;
      } else {
        next.dressId = garment.id;
        next.topId = null;
        next.bottomId = null;
      }
      break;
    case 'outerwear':
      next.outerwearId = next.outerwearId === garment.id ? null : garment.id;
      break;
    case 'shoes':
      next.shoesId = next.shoesId === garment.id ? null : garment.id;
      break;
  }

  return next;
}

const STANDALONE_HERO_TOPS = new Set(['hs-pankou-top', 'linen-summer-tee']);
const LONG_COVERING_OUTERWEAR = new Set(['camel-wool-coat', 'sage-storm-trench']);

/**
 * Smart fitting-room click handler:
 * Wraps `applyGarmentToggle` and automatically removes an obscuring outer layer
 * when the user clicks a standalone dress or hero top, so the newly clicked
 * garment is immediately visible in the mirror instead of hidden under a coat.
 */
export function applyFittingRoomGarmentClick(
  current: OutfitSelection,
  garment: Pick<Garment, 'id' | 'category'>,
): { outfit: OutfitSelection; autoUncoveredOuterwear: boolean } {
  const next = applyGarmentToggle(current, garment);
  let autoUncoveredOuterwear = false;

  if (garment.category === 'dress' && next.dressId === garment.id && next.outerwearId) {
    const hasCoatDressStudioLook =
      garment.id === 'obsidian-column-dress' && next.outerwearId === 'camel-wool-coat';
    if (!hasCoatDressStudioLook) {
      next.outerwearId = null;
      autoUncoveredOuterwear = true;
    }
  }

  if (garment.category === 'top' && next.topId === garment.id && next.outerwearId) {
    const isHeroTop = STANDALONE_HERO_TOPS.has(garment.id);
    if (isHeroTop && LONG_COVERING_OUTERWEAR.has(next.outerwearId)) {
      next.outerwearId = null;
      autoUncoveredOuterwear = true;
    }
  }

  return { outfit: next, autoUncoveredOuterwear };
}

export function isGarmentWorn(outfit: OutfitSelection, garmentId: string): boolean {
  return (
    outfit.topId === garmentId ||
    outfit.outerwearId === garmentId ||
    outfit.bottomId === garmentId ||
    outfit.dressId === garmentId ||
    outfit.shoesId === garmentId
  );
}

export function resolveWornGarments(
  outfit: OutfitSelection,
  wardrobe: Garment[],
): {
  top: Garment | null;
  outerwear: Garment | null;
  bottom: Garment | null;
  dress: Garment | null;
  shoes: Garment | null;
  list: Garment[];
} {
  const byId = new Map(wardrobe.map((g) => [g.id, g]));
  const top = outfit.topId ? byId.get(outfit.topId) ?? null : null;
  const outerwear = outfit.outerwearId ? byId.get(outfit.outerwearId) ?? null : null;
  const bottom = outfit.bottomId ? byId.get(outfit.bottomId) ?? null : null;
  const dress = outfit.dressId ? byId.get(outfit.dressId) ?? null : null;
  const shoes = outfit.shoesId ? byId.get(outfit.shoesId) ?? null : null;

  const list = [outerwear, top, dress, bottom, shoes].filter(
    (item): item is Garment => item !== null,
  );

  return { top, outerwear, bottom, dress, shoes, list };
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function sanitizeVirtualSelfProfile(
  profile: Partial<VirtualSelfProfile>,
): VirtualSelfProfile {
  const heightCm = Math.round(clampNumber(profile.heightCm ?? 170, 152, 192));
  const shoulderCm = Math.round(clampNumber(profile.shoulderCm ?? 41, 35, 52));
  const waistCm = Math.round(clampNumber(profile.waistCm ?? 66, 56, 94));
  const hipCm = Math.round(clampNumber(profile.hipCm ?? 92, 82, 116));
  // Backward-compatible anatomical fallbacks for saved profiles created before chestCm / sleeveCm existed
  const inferredChest = clampNumber(waistCm + 19 + (shoulderCm - 41) * 1.15, 74, 118);
  const inferredSleeve = clampNumber(heightCm * 0.341, 50, 68);
  const chestCm = Math.round(clampNumber(profile.chestCm ?? inferredChest, 74, 118));
  const sleeveCm = Math.round(clampNumber(profile.sleeveCm ?? inferredSleeve, 50, 68));

  return {
    displayName: (profile.displayName || DEFAULT_VIRTUAL_SELF.displayName).trim().slice(0, 24),
    heightCm,
    shoulderCm,
    chestCm,
    waistCm,
    hipCm,
    sleeveCm,
    skinToneHex: /^#[0-9a-fA-F]{6}$/.test(profile.skinToneHex ?? '')
      ? (profile.skinToneHex as string)
      : DEFAULT_VIRTUAL_SELF.skinToneHex,
    hairColorHex: /^#[0-9a-fA-F]{6}$/.test(profile.hairColorHex ?? '')
      ? (profile.hairColorHex as string)
      : DEFAULT_VIRTUAL_SELF.hairColorHex,
    hairStyle: profile.hairStyle ?? DEFAULT_VIRTUAL_SELF.hairStyle,
    portraitDataUrl: profile.portraitDataUrl ?? null,
  };
}

/**
 * Maps real anthropometric measurements (cm) into stable 2.5D/3D avatar rig scales
 * so proportions deform anatomically without breaking garment fit.
 */
export function computeBodyRigScales(
  profile: Pick<VirtualSelfProfile, 'heightCm' | 'shoulderCm' | 'waistCm' | 'hipCm'> &
    Partial<Pick<VirtualSelfProfile, 'chestCm' | 'sleeveCm'>>,
): BodyRigScales {
  const heightCm = clampNumber(profile.heightCm, 152, 192);
  const shoulderCm = clampNumber(profile.shoulderCm, 35, 52);
  const waistCm = clampNumber(profile.waistCm, 56, 94);
  const hipCm = clampNumber(profile.hipCm, 82, 116);
  const chestCm = clampNumber(
    profile.chestCm ?? waistCm + 19 + (shoulderCm - 41) * 1.15,
    74,
    118,
  );
  const sleeveCm = clampNumber(profile.sleeveCm ?? heightCm * 0.341, 50, 68);

  const heightScale = heightCm / 170;
  const shoulderScale = clampNumber(shoulderCm / 41, 0.84, 1.24);
  const chestScale = clampNumber(chestCm / 85, 0.85, 1.28);
  const waistScale = clampNumber(waistCm / 66, 0.84, 1.32);
  const hipScale = clampNumber(hipCm / 92, 0.87, 1.24);
  const sleeveScale = clampNumber(sleeveCm / 58, 0.86, 1.18);

  // Taller heights subtly elongate legs more than torso for authentic human ratios
  const legHeightScale = 1 + (heightScale - 1) * 1.18;
  const torsoHeightScale = 1 + (heightScale - 1) * 0.85;

  return {
    heightScale: Number(heightScale.toFixed(4)),
    shoulderScale: Number(shoulderScale.toFixed(4)),
    chestScale: Number(chestScale.toFixed(4)),
    waistScale: Number(waistScale.toFixed(4)),
    hipScale: Number(hipScale.toFixed(4)),
    sleeveScale: Number(sleeveScale.toFixed(4)),
    torsoHeightScale: Number(torsoHeightScale.toFixed(4)),
    legHeightScale: Number(legHeightScale.toFixed(4)),
  };
}

export function filterWardrobe(
  wardrobe: Garment[],
  category: GarmentCategory | 'all',
  query: string,
): Garment[] {
  const q = query.trim().toLowerCase();
  return wardrobe.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (!q) return true;
    const haystack = [
      item.name,
      item.brand,
      item.season,
      FABRIC_LABELS[item.fabric],
      item.styleNote,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toByte = (n: number) =>
    Math.round(clampNumber(n, 0, 255))
      .toString(16)
      .padStart(2, '0');
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`.toUpperCase();
}

export function analyzeOutfitHarmony(worn: Garment[]): {
  label: string;
  summary: string;
  palette: string[];
} {
  if (worn.length === 0) {
    return {
      label: '素坯人台状态',
      summary: '从衣橱点选上装、外套或连衣裙，即可实时试穿叠搭。',
      palette: [],
    };
  }

  const palette = Array.from(new Set(worn.map((g) => g.primaryColor.toUpperCase())));
  const luminances = palette.map((hex) => {
    const { r, g, b } = hexToRgb(hex);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  });
  const saturations = palette.map((hex) => {
    const { r, g, b } = hexToRgb(hex);
    const max = Math.max(r, g, b) / 255;
    const min = Math.min(r, g, b) / 255;
    return max === 0 ? 0 : (max - min) / max;
  });

  const maxLum = Math.max(...luminances);
  const minLum = Math.min(...luminances);
  const lumSpread = maxLum - minLum;
  const avgSat = saturations.reduce((a, b) => a + b, 0) / saturations.length;

  const uniqueFabrics = new Set(worn.map((g) => g.fabric)).size;

  if (avgSat < 0.16 && lumSpread < 0.35) {
    return {
      label: '极简同色系',
      summary: `低饱和度静奢基调，靠 ${uniqueFabrics} 种面料肌理拉开层次。`,
      palette,
    };
  }
  if (lumSpread >= 0.45) {
    return {
      label: '明暗建筑对比',
      summary: `深浅明度差显著，视觉重心利落清晰，含 ${uniqueFabrics} 种材质碰撞。`,
      palette,
    };
  }
  return {
    label: '温润中性叠搭',
    summary: `色调过渡柔和自然，适合全天候通勤与城市漫步场景。`,
    palette,
  };
}

export interface TurntableAngleSpec {
  /** True studio capture angle in degrees */
  deg: number;
  /** Compact control bar button label */
  shortLabel: string;
  /** Descriptive HUD angle label */
  label: string;
  /** Canonical yaw coordinate in [-1, 1] for this frame */
  yaw: number;
}

export const LEGACY_ARC_ANGLES: TurntableAngleSpec[] = [
  { deg: -45, shortLabel: '左侧 -45°', label: '左侧廓形', yaw: -1 },
  { deg: -22, shortLabel: '-22°', label: '微左转身', yaw: -0.5 },
  { deg: 0, shortLabel: '正面', label: '正面', yaw: 0 },
  { deg: 32, shortLabel: '+32°', label: '右侧廓形', yaw: 0.5 },
  { deg: 60, shortLabel: '后侧 +60°', label: '后侧版型', yaw: 1 },
];

export const FULL_360_LOOP_ANGLES: TurntableAngleSpec[] = [
  { deg: -135, shortLabel: '左后', label: '左后背型', yaw: -0.8 },
  { deg: -45, shortLabel: '左侧', label: '左侧廓形', yaw: -0.4 },
  { deg: 0, shortLabel: '正面', label: '正面', yaw: 0 },
  { deg: 45, shortLabel: '右侧', label: '右侧廓形', yaw: 0.4 },
  { deg: 135, shortLabel: '右后', label: '右后背型', yaw: 0.8 },
];

export interface MirrorLookAsset {
  id: string;
  imageUrl: string;
  leftImageUrl?: string;
  rightImageUrl?: string;
  /** Ordered studio turntable portraits matching turntableAngles */
  turntableUrls?: string[];
  /** True per-frame capture angles and Chinese labels for this asset */
  turntableAngles?: TurntableAngleSpec[];
  /** True when the 5-angle capture includes rear views and supports continuous 360° wrap-around */
  is360Loop?: boolean;
  label: string;
  outerwearId: string | null;
  topId: string | null;
  bottomId: string | null;
  dressId: string | null;
  shoesId: string | null;
  /** Chromatic RGB anchors in the base photo for edge-sharp WebGL fabric replacement */
  sourceColors: {
    outerwear?: string;
    top?: string;
    bottom?: string;
    dress?: string;
  };
}

export const MIRROR_LOOK_ASSETS: MirrorLookAsset[] = [
  {
    id: 'camel-denim',
    imageUrl: '/src/assets/images/mirror_camel_denim_1796672288628.jpg',
    leftImageUrl: '/src/assets/images/mirror_camel_denim_left_1796696293474.jpg',
    rightImageUrl: '/src/assets/images/mirror_camel_denim_back_right_1796696368703.jpg',
    turntableUrls: [
      '/src/assets/images/mirror_camel_denim_left_1796696293474.jpg',
      '/src/assets/images/mirror_camel_denim_mid_left_1796699250586.jpg',
      '/src/assets/images/mirror_camel_denim_1796672288628.jpg',
      '/src/assets/images/mirror_camel_denim_turn_r_1796699284333.jpg',
      '/src/assets/images/mirror_camel_denim_back_right_1796696368703.jpg',
    ],
    turntableAngles: LEGACY_ARC_ANGLES,
    is360Loop: false,
    label: '暖驼大衣 · 象牙针织 · 原牛丹宁',
    outerwearId: 'camel-wool-coat',
    topId: 'ivory-merino-knit',
    bottomId: 'indigo-wide-denim',
    dressId: null,
    shoesId: 'espresso-ankle-boots',
    sourceColors: {
      outerwear: '#A47D54',
      top: '#E7E1D4',
      bottom: '#243146',
    },
  },
  {
    id: 'blazer-skirt',
    imageUrl: '/src/assets/images/mirror_blazer_skirt_1796672289926.jpg',
    leftImageUrl: '/src/assets/images/mirror_blazer_skirt_left_1796696297142.jpg',
    rightImageUrl: '/src/assets/images/mirror_blazer_skirt_right_1796696296042.jpg',
    turntableUrls: [
      '/src/assets/images/mirror_blazer_skirt_left_1796696297142.jpg',
      '/src/assets/images/mirror_blazer_skirt_mid_l_1796699289765.jpg',
      '/src/assets/images/mirror_blazer_skirt_1796672289926.jpg',
      '/src/assets/images/mirror_blazer_skirt_r35_ok_1796699353857.jpg',
      '/src/assets/images/mirror_blazer_skirt_right_1796696296042.jpg',
    ],
    turntableAngles: LEGACY_ARC_ANGLES,
    is360Loop: false,
    label: '炭灰建筑西装 · 鼠尾草百褶裙',
    outerwearId: 'charcoal-arch-blazer',
    topId: 'ivory-merino-knit',
    bottomId: 'sage-pleated-skirt',
    dressId: null,
    shoesId: 'obsidian-penny-loafers',
    sourceColors: {
      outerwear: '#36383B',
      top: '#EAE3D4',
      bottom: '#8B8E76',
    },
  },
  {
    id: 'black-dress',
    imageUrl: '/src/assets/images/mirror_black_dress_1796672290732.jpg',
    label: '曜石黑重磅绉丝直筒长裙',
    outerwearId: null,
    topId: null,
    bottomId: null,
    dressId: 'obsidian-column-dress',
    shoesId: 'obsidian-penny-loafers',
    sourceColors: {
      dress: '#1F2024',
    },
  },
  {
    id: 'camel-dress',
    imageUrl: '/src/assets/images/mirror_camel_dress_1796672292536.jpg',
    leftImageUrl: '/src/assets/images/mirror_camel_dress_left_1796696904222.jpg',
    rightImageUrl: '/src/assets/images/mirror_camel_dress_back_right_1796696903416.jpg',
    turntableUrls: [
      '/src/assets/images/mirror_camel_dress_left_1796696904222.jpg',
      '/src/assets/images/mirror_camel_dress_l22_1796699318736.jpg',
      '/src/assets/images/mirror_camel_dress_1796672292536.jpg',
      '/src/assets/images/mirror_camel_dress_r35_ok_1796699354524.jpg',
      '/src/assets/images/mirror_camel_dress_back_right_1796696903416.jpg',
    ],
    turntableAngles: LEGACY_ARC_ANGLES,
    is360Loop: false,
    label: '暖驼大衣 · 曜石黑极简长裙',
    outerwearId: 'camel-wool-coat',
    topId: null,
    bottomId: null,
    dressId: 'obsidian-column-dress',
    shoesId: 'espresso-ankle-boots',
    sourceColors: {
      outerwear: '#A47D54',
      dress: '#1F2024',
    },
  },
  {
    id: 'ivory-denim',
    imageUrl: '/src/assets/images/mirror_ivory_denim_1796672293912.jpg',
    label: '象牙坑条高领 · 原牛阔腿丹宁',
    outerwearId: null,
    topId: 'ivory-merino-knit',
    bottomId: 'indigo-wide-denim',
    dressId: null,
    shoesId: 'espresso-ankle-boots',
    sourceColors: {
      top: '#E7E1D4',
      bottom: '#243146',
    },
  },
  {
    id: 'blazer-denim',
    imageUrl: '/src/assets/images/mirror_blazer_denim_1796672294816.jpg',
    leftImageUrl: '/src/assets/images/mirror_blazer_denim_left_1796696906882.jpg',
    rightImageUrl: '/src/assets/images/mirror_blazer_denim_back_right_1796696908460.jpg',
    turntableUrls: [
      '/src/assets/images/mirror_blazer_denim_left_1796696906882.jpg',
      '/src/assets/images/mirror_blazer_denim_mid_left_1796699259427.jpg',
      '/src/assets/images/mirror_blazer_denim_1796672294816.jpg',
      '/src/assets/images/mirror_blazer_denim_r35_ok_1796699351639.jpg',
      '/src/assets/images/mirror_blazer_denim_back_right_1796696908460.jpg',
    ],
    turntableAngles: LEGACY_ARC_ANGLES,
    is360Loop: false,
    label: '炭灰西装 · 云白衬衫 · 原牛丹宁',
    outerwearId: 'charcoal-arch-blazer',
    topId: 'crisp-poplin-shirt',
    bottomId: 'indigo-wide-denim',
    dressId: null,
    shoesId: 'obsidian-penny-loafers',
    sourceColors: {
      outerwear: '#36383B',
      top: '#EEECE7',
      bottom: '#243146',
    },
  },
  {
    id: 'blazer-mamian',
    imageUrl: '/src/assets/images/mirror_huashang_mix_1796704337260.jpg',
    leftImageUrl: '/src/assets/images/mirror_huashang_left_1796718056589.jpg',
    rightImageUrl: '/src/assets/images/mirror_huashang_right_1796718059190.jpg',
    turntableUrls: [
      '/src/assets/images/mirror_blazer_mamian_back_left_1796828578435.jpg',
      '/src/assets/images/mirror_huashang_left_1796718056589.jpg',
      '/src/assets/images/mirror_huashang_mix_1796704337260.jpg',
      '/src/assets/images/mirror_huashang_right_1796718059190.jpg',
      '/src/assets/images/mirror_blazer_mamian_back_1796828578435.jpg',
    ],
    turntableAngles: FULL_360_LOOP_ANGLES,
    is360Loop: true,
    label: '炭灰西装 · 象牙针织 · 华裳青黛马面裙',
    outerwearId: 'charcoal-arch-blazer',
    topId: 'ivory-merino-knit',
    bottomId: 'hs-mamian-skirt',
    dressId: null,
    shoesId: 'obsidian-penny-loafers',
    sourceColors: {
      outerwear: '#36383B',
      top: '#EAE3D4',
      bottom: '#2E4052',
    },
  },
  {
    id: 'sage-trench-denim',
    imageUrl: '/src/assets/images/mirror_sage_trench_1796718058696.jpg',
    leftImageUrl: '/src/assets/images/mirror_sage_trench_left_1796827702507.jpg',
    rightImageUrl: '/src/assets/images/mirror_sage_trench_right_1796827703348.jpg',
    turntableUrls: [
      '/src/assets/images/mirror_sage_trench_back_left_1796828576854.jpg',
      '/src/assets/images/mirror_sage_trench_left_1796827702507.jpg',
      '/src/assets/images/mirror_sage_trench_1796718058696.jpg',
      '/src/assets/images/mirror_sage_trench_right_1796827703348.jpg',
      '/src/assets/images/mirror_sage_trench_back_1796828576854.jpg',
    ],
    turntableAngles: FULL_360_LOOP_ANGLES,
    is360Loop: true,
    label: '烟灰防泼水风衣 · 象牙高领 · 原牛丹宁',
    outerwearId: 'sage-storm-trench',
    topId: 'ivory-merino-knit',
    bottomId: 'indigo-wide-denim',
    dressId: null,
    shoesId: 'espresso-ankle-boots',
    sourceColors: {
      outerwear: '#75786E',
      top: '#EAE4D8',
      bottom: '#1F2B42',
    },
  },
  {
    id: 'jacket-trousers',
    imageUrl: '/src/assets/images/mirror_jacket_trousers_1796709284953.jpg',
    leftImageUrl: '/src/assets/images/mirror_jacket_trousers_left_1796827719682.jpg',
    rightImageUrl: '/src/assets/images/mirror_jacket_trousers_right_1796827696629.jpg',
    turntableUrls: [
      '/src/assets/images/mirror_jacket_trousers_back_left_1796828574307.jpg',
      '/src/assets/images/mirror_jacket_trousers_left_1796827719682.jpg',
      '/src/assets/images/mirror_jacket_trousers_1796709284953.jpg',
      '/src/assets/images/mirror_jacket_trousers_right_1796827696629.jpg',
      '/src/assets/images/mirror_jacket_trousers_back_1796828574307.jpg',
    ],
    turntableAngles: FULL_360_LOOP_ANGLES,
    is360Loop: true,
    label: '深咖短款皮衣 · 象牙高领 · 燕麦西装长裤',
    outerwearId: 'slate-cropped-jacket',
    topId: 'ivory-merino-knit',
    bottomId: 'oat-tailored-trousers',
    dressId: null,
    shoesId: 'espresso-ankle-boots',
    sourceColors: {
      outerwear: '#3D2B24',
      top: '#EAE5D8',
      bottom: '#B8B2A6',
    },
  },
  {
    id: 'pankou-denim',
    imageUrl: '/src/assets/images/mirror_huashang_pankou_1796709284683.jpg',
    label: '华裳月白盘扣短褂 · 深靛蓝阔腿原牛',
    outerwearId: null,
    topId: 'hs-pankou-top',
    bottomId: 'indigo-wide-denim',
    dressId: null,
    shoesId: 'obsidian-penny-loafers',
    sourceColors: {
      top: '#ECE7DC',
      bottom: '#1E2A40',
    },
  },
  {
    id: 'velvet-vest-trousers',
    imageUrl: '/src/assets/images/mirror_velvet_vest_look_1796719083237.jpg',
    leftImageUrl: '/src/assets/images/mirror_velvet_vest_left_1796743517930.jpg',
    rightImageUrl: '/src/assets/images/mirror_velvet_vest_right_1796743518805.jpg',
    turntableUrls: [
      '/src/assets/images/mirror_velvet_vest_back_left_1796828594512.jpg',
      '/src/assets/images/mirror_velvet_vest_left_1796743517930.jpg',
      '/src/assets/images/mirror_velvet_vest_look_1796719083237.jpg',
      '/src/assets/images/mirror_velvet_vest_right_1796743518805.jpg',
      '/src/assets/images/mirror_velvet_vest_back_1796828594512.jpg',
    ],
    turntableAngles: FULL_360_LOOP_ANGLES,
    is360Loop: true,
    label: '华裳黛绿丝绒马甲 · 香槟真丝 · 燕麦西裤',
    outerwearId: 'hs-velvet-vest',
    topId: 'champagne-silk-blouse',
    bottomId: 'oat-tailored-trousers',
    dressId: null,
    shoesId: 'obsidian-penny-loafers',
    sourceColors: {
      outerwear: '#14382B',
      top: '#E8DEC8',
      bottom: '#D1C4AD',
    },
  },
  {
    id: 'cardigan-denim',
    imageUrl: '/src/assets/images/mirror_cardigan_look_1796719084811.jpg',
    label: '雾霾蓝羊绒开衫 · 象牙针织 · 原牛丹宁',
    outerwearId: 'mist-blue-cardigan',
    topId: 'ivory-merino-knit',
    bottomId: 'indigo-wide-denim',
    dressId: null,
    shoesId: 'ivory-minimal-sneakers',
    sourceColors: {
      outerwear: '#8CA3AE',
      top: '#EBE5D8',
      bottom: '#1D2940',
    },
  },
  {
    id: 'hs-qipao-column',
    imageUrl: '/src/assets/images/mirror_hs_qipao_look_1796719085059.jpg',
    leftImageUrl: '/src/assets/images/mirror_hs_qipao_left_1796743536921.jpg',
    rightImageUrl: '/src/assets/images/mirror_hs_qipao_right_1796743525393.jpg',
    turntableUrls: [
      '/src/assets/images/mirror_hs_qipao_back_left_1796828579368.jpg',
      '/src/assets/images/mirror_hs_qipao_left_1796743536921.jpg',
      '/src/assets/images/mirror_hs_qipao_look_1796719085059.jpg',
      '/src/assets/images/mirror_hs_qipao_right_1796743525393.jpg',
      '/src/assets/images/mirror_hs_qipao_back_1796828579368.jpg',
    ],
    turntableAngles: FULL_360_LOOP_ANGLES,
    is360Loop: true,
    label: '华裳墨竹提花改良旗袍长裙',
    outerwearId: null,
    topId: null,
    bottomId: null,
    dressId: 'hs-qipao-dress',
    shoesId: 'obsidian-penny-loafers',
    sourceColors: {
      dress: '#354844',
    },
  },
  {
    id: 'champagne-dress',
    imageUrl: '/src/assets/images/mirror_champagne_dress_look_1796720563246.jpg',
    label: '月杏重磅桑蚕丝斜裁长裙',
    outerwearId: null,
    topId: null,
    bottomId: null,
    dressId: 'champagne-slip-dress',
    shoesId: 'obsidian-penny-loafers',
    sourceColors: {
      dress: '#D7B48E',
    },
  },
  {
    id: 'blouse-skirt',
    imageUrl: '/src/assets/images/mirror_silk_blouse_look_1796720564150.jpg',
    label: '香槟金真丝系带衬衫 · 鼠尾草百褶裙',
    outerwearId: null,
    topId: 'champagne-silk-blouse',
    bottomId: 'sage-pleated-skirt',
    dressId: null,
    shoesId: 'ivory-minimal-sneakers',
    sourceColors: {
      top: '#EAE1D2',
      bottom: '#889079',
    },
  },
  {
    id: 'camel-skirt',
    imageUrl: '/src/assets/images/mirror_camel_skirt_look_1796743522663.jpg',
    leftImageUrl: '/src/assets/images/mirror_camel_skirt_left_1796827700581.jpg',
    rightImageUrl: '/src/assets/images/mirror_camel_skirt_right_1796827699618.jpg',
    turntableUrls: [
      '/src/assets/images/mirror_camel_skirt_back_left_1796828576493.jpg',
      '/src/assets/images/mirror_camel_skirt_left_1796827700581.jpg',
      '/src/assets/images/mirror_camel_skirt_look_1796743522663.jpg',
      '/src/assets/images/mirror_camel_skirt_right_1796827699618.jpg',
      '/src/assets/images/mirror_camel_skirt_back_1796828576493.jpg',
    ],
    turntableAngles: FULL_360_LOOP_ANGLES,
    is360Loop: true,
    label: '暖驼大衣 · 象牙针织 · 鼠尾草真丝百褶裙',
    outerwearId: 'camel-wool-coat',
    topId: 'ivory-merino-knit',
    bottomId: 'sage-pleated-skirt',
    dressId: null,
    shoesId: 'espresso-ankle-boots',
    sourceColors: {
      outerwear: '#A88258',
      top: '#EAE4D8',
      bottom: '#7B856E',
    },
  },
  {
    id: 'huashang-full',
    imageUrl: '/src/assets/images/mirror_huashang_full_look_1796743522085.jpg',
    label: '华裳黛绿丝绒马甲 · 月白盘扣短褂 · 青黛马面裙',
    outerwearId: 'hs-velvet-vest',
    topId: 'hs-pankou-top',
    bottomId: 'hs-mamian-skirt',
    dressId: null,
    shoesId: 'obsidian-penny-loafers',
    sourceColors: {
      outerwear: '#163B2F',
      top: '#ECE8DF',
      bottom: '#263B59',
    },
  },
  {
    id: 'burgundy-trousers',
    imageUrl: '/src/assets/images/mirror_burgundy_coat_1796841137375.jpg',
    label: '酒红羊绒大衣 · 象牙针织 · 燕麦西裤',
    outerwearId: 'burgundy-belted-coat',
    topId: 'ivory-merino-knit',
    bottomId: 'oat-tailored-trousers',
    dressId: null,
    shoesId: 'espresso-ankle-boots',
    sourceColors: {
      outerwear: '#5B1F27',
      top: '#EAE4D8',
      bottom: '#BDB7AC',
    },
  },
  {
    id: 'tweed-denim',
    imageUrl: '/src/assets/images/mirror_ivory_tweed_1796841138072.jpg',
    label: '海盐白粗花呢短外套 · 象牙针织 · 原牛丹宁',
    outerwearId: 'ivory-tweed-jacket',
    topId: 'ivory-merino-knit',
    bottomId: 'indigo-wide-denim',
    dressId: null,
    shoesId: 'obsidian-penny-loafers',
    sourceColors: {
      outerwear: '#EFECE4',
      top: '#EFEAE0',
      bottom: '#212D44',
    },
  },
  {
    id: 'hs-songbrocade-mamian',
    imageUrl: '/src/assets/images/mirror_hs_songbrocade_1796841140355.jpg',
    label: '华裳绯霞宋锦立领短褂 · 青黛织金马面裙',
    outerwearId: 'hs-songbrocade-coat',
    topId: 'hs-pankou-top',
    bottomId: 'hs-mamian-skirt',
    dressId: null,
    shoesId: 'obsidian-penny-loafers',
    sourceColors: {
      outerwear: '#9A3D32',
      bottom: '#2E4052',
    },
  },
  {
    id: 'navy-trench-trousers',
    imageUrl: '/src/assets/images/mirror_navy_trench_1796843136611.jpg',
    label: '午夜海军蓝风衣 · 云白衬衫 · 燕麦西裤',
    outerwearId: 'navy-double-trench',
    topId: 'crisp-poplin-shirt',
    bottomId: 'oat-tailored-trousers',
    dressId: null,
    shoesId: 'obsidian-penny-loafers',
    sourceColors: {
      outerwear: '#1E293B',
      top: '#F5F5F3',
      bottom: '#B8B2A6',
    },
  },
  {
    id: 'mocha-suit-set',
    imageUrl: '/src/assets/images/mirror_mocha_suit_1796843136874.jpg',
    label: '摩卡羊毛西装 · 香槟真丝 · 摩卡阔腿裤',
    outerwearId: 'mocha-relaxed-blazer',
    topId: 'champagne-silk-blouse',
    bottomId: 'mocha-wide-trousers',
    dressId: null,
    shoesId: 'espresso-ankle-boots',
    sourceColors: {
      outerwear: '#4A372D',
      top: '#EBE2D2',
      bottom: '#46352B',
    },
  },
  {
    id: 'emerald-silk-look',
    imageUrl: '/src/assets/images/mirror_emerald_gown_1796843133583.jpg',
    label: '祖母绿重磅桑蚕丝斜裁长裙',
    outerwearId: null,
    topId: null,
    bottomId: null,
    dressId: 'emerald-silk-gown',
    shoesId: 'obsidian-penny-loafers',
    sourceColors: {
      dress: '#1C4A3B',
    },
  },
  {
    id: 'oat-cable-skirt',
    imageUrl: '/src/assets/images/mirror_oat_cableknit_1796843135634.jpg',
    label: '燕麦绞花羊绒毛衣 · 鼠尾草真丝百褶裙',
    outerwearId: null,
    topId: 'oat-cable-sweater',
    bottomId: 'sage-pleated-skirt',
    dressId: null,
    shoesId: 'espresso-ankle-boots',
    sourceColors: {
      top: '#E2D8C8',
      bottom: '#8A927E',
    },
  },
  {
    id: 'hs-ink-cape-dress',
    imageUrl: '/src/assets/images/mirror_hs_ink_cape_1796843155059.jpg',
    label: '华裳水墨山水斗篷披风 · 曜石黑长裙',
    outerwearId: 'hs-ink-cape',
    topId: null,
    bottomId: null,
    dressId: 'obsidian-column-dress',
    shoesId: 'obsidian-penny-loafers',
    sourceColors: {
      outerwear: '#3E4142',
      dress: '#1B1C1F',
    },
  },
  {
    id: 'hs-gold-aoqun-look',
    imageUrl: '/src/assets/images/mirror_hs_gold_aoqun_1796843139217.jpg',
    label: '华裳鎏金杏色提花短袄 · 青黛织金马面裙',
    outerwearId: 'hs-gold-ao',
    topId: 'hs-pankou-top',
    bottomId: 'hs-mamian-skirt',
    dressId: null,
    shoesId: 'obsidian-penny-loafers',
    sourceColors: {
      outerwear: '#D6B889',
      bottom: '#2E4052',
    },
  },
  {
    id: 'cream-shearling-denim',
    imageUrl: '/src/assets/images/mirror_cream_shearling_1796869268829.jpg',
    label: '奶油羊羔毛翻领短外套 · 象牙针织 · 深靛原牛',
    outerwearId: 'cream-shearling-jacket',
    topId: 'ivory-merino-knit',
    bottomId: 'indigo-wide-denim',
    dressId: null,
    shoesId: 'caramel-suede-loafers',
    sourceColors: {
      outerwear: '#F1ECE2',
      top: '#EAE4D8',
      bottom: '#212D44',
    },
  },
  {
    id: 'olive-safari-trousers',
    imageUrl: '/src/assets/images/mirror_olive_safari_1796869269330.jpg',
    label: '橄榄绿束腰猎装夹克 · 燕麦西裤 · 焦糖麂皮乐福',
    outerwearId: 'olive-belted-safari',
    topId: 'ivory-merino-knit',
    bottomId: 'oat-tailored-trousers',
    dressId: null,
    shoesId: 'caramel-suede-loafers',
    sourceColors: {
      outerwear: '#676B53',
      top: '#EAE4D8',
      bottom: '#BDB7AC',
    },
  },
  {
    id: 'cocoa-caramel-skirt',
    imageUrl: '/src/assets/images/mirror_cocoa_pleated_1796869269430.jpg',
    label: '可可棕针织 Polo · 焦糖琥珀真丝伞裙',
    outerwearId: null,
    topId: 'cocoa-merino-polo',
    bottomId: 'caramel-satin-midi',
    dressId: null,
    shoesId: 'espresso-ankle-boots',
    sourceColors: {
      top: '#563F34',
      bottom: '#A5652E',
    },
  },
  {
    id: 'ivory-linen-suit',
    imageUrl: '/src/assets/images/mirror_linen_summer_1796869270328.jpg',
    label: '象牙亚麻双排扣西装 · 云白衬衫 · 亚麻阔腿裤',
    outerwearId: 'ivory-linen-blazer',
    topId: 'crisp-poplin-shirt',
    bottomId: 'linen-wide-trousers',
    dressId: null,
    shoesId: 'ivory-minimal-sneakers',
    sourceColors: {
      outerwear: '#EFECE2',
      top: '#F5F5F3',
      bottom: '#EDEADF',
    },
  },
  {
    id: 'crimson-knit-dress',
    imageUrl: '/src/assets/images/mirror_crimson_knitdress_1796869272012.jpg',
    label: '绯酒红罗纹收腰针织长裙 · 焦糖切尔西短靴',
    outerwearId: null,
    topId: null,
    bottomId: null,
    dressId: 'crimson-rib-dress',
    shoesId: 'espresso-ankle-boots',
    sourceColors: {
      dress: '#591B24',
    },
  },
  {
    id: 'hs-celadon-skirt',
    imageUrl: '/src/assets/images/mirror_hs_celadon_jacket_1796869273408.jpg',
    label: '华裳天青竹影短褂 · 鼠尾草真丝百褶裙',
    outerwearId: 'hs-celadon-jacket',
    topId: 'hs-pankou-top',
    bottomId: 'sage-pleated-skirt',
    dressId: null,
    shoesId: 'obsidian-penny-loafers',
    sourceColors: {
      outerwear: '#A5B4A4',
      bottom: '#EFEBE1',
    },
  },
  {
    id: 'hs-xiangyunsha-trousers',
    imageUrl: '/src/assets/images/mirror_hs_xiangyunsha_coat_1796869908243.jpg',
    label: '华裳乌金香云纱长衫 · 象牙针织 · 曜石黑重绉西裤',
    outerwearId: 'hs-xiangyunsha-coat',
    topId: 'ivory-merino-knit',
    bottomId: 'obsidian-crepe-trousers',
    dressId: null,
    shoesId: 'obsidian-penny-loafers',
    sourceColors: {
      outerwear: '#362D27',
      top: '#EAE4D8',
      bottom: '#1A1B1E',
    },
  },
  {
    id: 'hs-lotus-beizi-look',
    imageUrl: '/src/assets/images/mirror_hs_lotus_beizi_1796869910871.jpg',
    label: '华裳藕荷玉兰苏绣长褙子 · 月白真丝 · 真丝百褶裙',
    outerwearId: 'hs-lotus-beizi',
    topId: 'ivory-silk-camisole',
    bottomId: 'sage-pleated-skirt',
    dressId: null,
    shoesId: 'obsidian-penny-loafers',
    sourceColors: {
      outerwear: '#C9B5B3',
      top: '#F4F0E8',
      bottom: '#EFEBE1',
    },
  },
  {
    id: 'hs-indigo-qizhuang-look',
    imageUrl: '/src/assets/images/mirror_hs_indigo_qizhuang_1796869910694.jpg',
    label: '华裳青花靛蓝织金祥云旗装长裙',
    outerwearId: null,
    topId: null,
    bottomId: null,
    dressId: 'hs-indigo-qizhuang',
    shoesId: 'obsidian-penny-loafers',
    sourceColors: {
      dress: '#243854',
    },
  },
  {
    id: 'dove-cape-couture',
    imageUrl: '/src/assets/images/mirror_couture_cape_coat_1796869911982.jpg',
    label: '鸽灰双面羊绒斗篷大衣 · 曜石黑重绉西裤 · 漆皮短靴',
    outerwearId: 'dove-cashmere-cape',
    topId: 'ivory-merino-knit',
    bottomId: 'obsidian-crepe-trousers',
    dressId: null,
    shoesId: 'obsidian-patent-boots',
    sourceColors: {
      outerwear: '#9A9893',
      bottom: '#1A1B1E',
    },
  },
  {
    id: 'plum-velvet-couture',
    imageUrl: '/src/assets/images/mirror_couture_velvet_blazer_1796869913255.jpg',
    label: '午夜墨紫天鹅绒高定西装 · 香槟真丝 · 曜石黑西裤',
    outerwearId: 'plum-velvet-blazer',
    topId: 'champagne-silk-blouse',
    bottomId: 'obsidian-crepe-trousers',
    dressId: null,
    shoesId: 'obsidian-patent-boots',
    sourceColors: {
      outerwear: '#382334',
      top: '#EBE2D2',
      bottom: '#1A1B1E',
    },
  },
  {
    id: 'hs-jade-cinnabar-mamian',
    imageUrl: '/src/assets/images/mirror_hs_cloud_skirt_1796869913556.jpg',
    label: '华裳墨玉真丝盘扣衫 · 朱砂织金祥云马面裙',
    outerwearId: null,
    topId: 'hs-jade-pankou-top',
    bottomId: 'hs-cinnabar-mamian',
    dressId: null,
    shoesId: 'caramel-suede-loafers',
    sourceColors: {
      top: '#273A36',
      bottom: '#8D2E2A',
    },
  },
];

export type CuratedLookTheme = 'commute' | 'date' | 'casual' | 'huashang';

export interface CuratedLookPreset {
  id: string;
  title: string;
  subtitle: string;
  previewImageUrl: string;
  theme: CuratedLookTheme;
  isMultiAngle?: boolean;
  isHuashang?: boolean;
  outfit: OutfitSelection;
}

export const CURATED_LOOK_PRESETS: CuratedLookPreset[] = [
  // === 1–10: Multi-Angle & 360° Turntable Hero Looks ===
  {
    id: 'preset-camel-denim',
    title: '暖驼大衣叠穿',
    subtitle: '5 视角转身 · 秋冬松弛',
    previewImageUrl: '/src/assets/images/mirror_camel_denim_1796672288628.jpg',
    theme: 'commute',
    isMultiAngle: true,
    outfit: {
      outerwearId: 'camel-wool-coat',
      topId: 'ivory-merino-knit',
      bottomId: 'indigo-wide-denim',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-camel-skirt',
    title: '暖驼大衣 × 真丝百褶',
    subtitle: '360° 环绕 · 流动廓形',
    previewImageUrl: '/src/assets/images/mirror_camel_skirt_look_1796743522663.jpg',
    theme: 'date',
    isMultiAngle: true,
    outfit: {
      outerwearId: 'camel-wool-coat',
      topId: 'ivory-merino-knit',
      bottomId: 'sage-pleated-skirt',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-blazer-skirt',
    title: '西装与真丝百褶',
    subtitle: '5 视角转身 · 轻礼服',
    previewImageUrl: '/src/assets/images/mirror_blazer_skirt_1796672289926.jpg',
    theme: 'commute',
    isMultiAngle: true,
    outfit: {
      outerwearId: 'charcoal-arch-blazer',
      topId: 'ivory-merino-knit',
      bottomId: 'sage-pleated-skirt',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-camel-dress',
    title: '大衣配黑裙',
    subtitle: '5 视角转身 · 晚间极简',
    previewImageUrl: '/src/assets/images/mirror_camel_dress_1796672292536.jpg',
    theme: 'date',
    isMultiAngle: true,
    outfit: {
      outerwearId: 'camel-wool-coat',
      topId: null,
      bottomId: null,
      dressId: 'obsidian-column-dress',
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-blazer-denim',
    title: '西装衬衫原牛',
    subtitle: '5 视角转身 · 知识分子',
    previewImageUrl: '/src/assets/images/mirror_blazer_denim_1796672294816.jpg',
    theme: 'commute',
    isMultiAngle: true,
    outfit: {
      outerwearId: 'charcoal-arch-blazer',
      topId: 'crisp-poplin-shirt',
      bottomId: 'indigo-wide-denim',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-sage-trench',
    title: '烟灰风衣 × 原牛',
    subtitle: '360° 环绕 · 通勤主力',
    previewImageUrl: '/src/assets/images/mirror_sage_trench_1796718058696.jpg',
    theme: 'commute',
    isMultiAngle: true,
    outfit: {
      outerwearId: 'sage-storm-trench',
      topId: 'ivory-merino-knit',
      bottomId: 'indigo-wide-denim',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-jacket-trousers',
    title: '短皮衣 × 燕麦裤',
    subtitle: '360° 环绕 · 高腰比例',
    previewImageUrl: '/src/assets/images/mirror_jacket_trousers_1796709284953.jpg',
    theme: 'casual',
    isMultiAngle: true,
    outfit: {
      outerwearId: 'slate-cropped-jacket',
      topId: 'ivory-merino-knit',
      bottomId: 'oat-tailored-trousers',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-blazer-mamian',
    title: '西装 × 青黛马面裙',
    subtitle: '360° 环绕 · 华裳新中式',
    previewImageUrl: '/src/assets/images/mirror_huashang_mix_1796704337260.jpg',
    theme: 'huashang',
    isMultiAngle: true,
    isHuashang: true,
    outfit: {
      outerwearId: 'charcoal-arch-blazer',
      topId: 'ivory-merino-knit',
      bottomId: 'hs-mamian-skirt',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-velvet-vest',
    title: '黛绿丝绒马甲 × 西裤',
    subtitle: '360° 环绕 · 华裳轻商务',
    previewImageUrl: '/src/assets/images/mirror_velvet_vest_look_1796719083237.jpg',
    theme: 'huashang',
    isMultiAngle: true,
    isHuashang: true,
    outfit: {
      outerwearId: 'hs-velvet-vest',
      topId: 'champagne-silk-blouse',
      bottomId: 'oat-tailored-trousers',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-hs-qipao',
    title: '墨竹提花旗袍长裙',
    subtitle: '360° 环绕 · 华裳礼服',
    previewImageUrl: '/src/assets/images/mirror_hs_qipao_look_1796719085059.jpg',
    theme: 'huashang',
    isMultiAngle: true,
    isHuashang: true,
    outfit: {
      outerwearId: null,
      topId: null,
      bottomId: null,
      dressId: 'hs-qipao-dress',
      shoesId: 'obsidian-penny-loafers',
    },
  },
  // === 11–26: Dedicated Direct Studio Editorial Looks ===
  {
    id: 'preset-navy-trench',
    title: '午夜蓝风衣 × 燕麦西裤',
    subtitle: '新品实拍 · 冷静通勤',
    previewImageUrl: '/src/assets/images/mirror_navy_trench_1796843136611.jpg',
    theme: 'commute',
    outfit: {
      outerwearId: 'navy-double-trench',
      topId: 'crisp-poplin-shirt',
      bottomId: 'oat-tailored-trousers',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-mocha-suit',
    title: '摩卡静奢羊毛西服套',
    subtitle: '新品实拍 · 阔肩气场',
    previewImageUrl: '/src/assets/images/mirror_mocha_suit_1796843136874.jpg',
    theme: 'commute',
    outfit: {
      outerwearId: 'mocha-relaxed-blazer',
      topId: 'champagne-silk-blouse',
      bottomId: 'mocha-wide-trousers',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-emerald-gown',
    title: '祖母绿重磅桑蚕丝长裙',
    subtitle: '新品实拍 · 晚宴华光',
    previewImageUrl: '/src/assets/images/mirror_emerald_gown_1796843133583.jpg',
    theme: 'date',
    outfit: {
      outerwearId: null,
      topId: null,
      bottomId: null,
      dressId: 'emerald-silk-gown',
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-oat-cableknit',
    title: '燕麦绞花毛衣 × 真丝百褶',
    subtitle: '新品实拍 · 刚柔暖织',
    previewImageUrl: '/src/assets/images/mirror_oat_cableknit_1796843135634.jpg',
    theme: 'casual',
    outfit: {
      outerwearId: null,
      topId: 'oat-cable-sweater',
      bottomId: 'sage-pleated-skirt',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-hs-ink-cape',
    title: '水墨山水斗篷 × 黑长裙',
    subtitle: '华裳新品 · 东方雕塑',
    previewImageUrl: '/src/assets/images/mirror_hs_ink_cape_1796843155059.jpg',
    theme: 'huashang',
    isHuashang: true,
    outfit: {
      outerwearId: 'hs-ink-cape',
      topId: null,
      bottomId: null,
      dressId: 'obsidian-column-dress',
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-hs-gold-aoqun',
    title: '鎏金杏色短袄 × 马面裙',
    subtitle: '华裳新品 · 宫廷雅韵',
    previewImageUrl: '/src/assets/images/mirror_hs_gold_aoqun_1796843139217.jpg',
    theme: 'huashang',
    isHuashang: true,
    outfit: {
      outerwearId: 'hs-gold-ao',
      topId: 'hs-pankou-top',
      bottomId: 'hs-mamian-skirt',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-burgundy-coat',
    title: '酒红大衣 × 燕麦西裤',
    subtitle: '冬日高定 · 显白气场',
    previewImageUrl: '/src/assets/images/mirror_burgundy_coat_1796841137375.jpg',
    theme: 'date',
    outfit: {
      outerwearId: 'burgundy-belted-coat',
      topId: 'ivory-merino-knit',
      bottomId: 'oat-tailored-trousers',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-ivory-tweed',
    title: '粗花呢短外套 × 原牛',
    subtitle: '法式静奢 · 利落高腰',
    previewImageUrl: '/src/assets/images/mirror_ivory_tweed_1796841138072.jpg',
    theme: 'commute',
    outfit: {
      outerwearId: 'ivory-tweed-jacket',
      topId: 'ivory-merino-knit',
      bottomId: 'indigo-wide-denim',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-hs-songbrocade',
    title: '绯霞宋锦 × 青黛马面裙',
    subtitle: '华裳上新 · 织金礼韵',
    previewImageUrl: '/src/assets/images/mirror_hs_songbrocade_1796841140355.jpg',
    theme: 'huashang',
    isHuashang: true,
    outfit: {
      outerwearId: 'hs-songbrocade-coat',
      topId: 'hs-pankou-top',
      bottomId: 'hs-mamian-skirt',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-huashang-full',
    title: '黛绿马甲 × 青黛马面裙',
    subtitle: '全套华裳 · 东方高定',
    previewImageUrl: '/src/assets/images/mirror_huashang_full_look_1796743522085.jpg',
    theme: 'huashang',
    isHuashang: true,
    outfit: {
      outerwearId: 'hs-velvet-vest',
      topId: 'hs-pankou-top',
      bottomId: 'hs-mamian-skirt',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-pankou-denim',
    title: '月白盘扣 × 原牛',
    subtitle: '华裳跨模块 · 东方极简',
    previewImageUrl: '/src/assets/images/mirror_huashang_pankou_1796709284683.jpg',
    theme: 'huashang',
    isHuashang: true,
    outfit: {
      outerwearId: null,
      topId: 'hs-pankou-top',
      bottomId: 'indigo-wide-denim',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-cardigan-denim',
    title: '雾霾蓝开衫 × 德训鞋',
    subtitle: '低饱和冷调 · 松弛日常',
    previewImageUrl: '/src/assets/images/mirror_cardigan_look_1796719084811.jpg',
    theme: 'casual',
    outfit: {
      outerwearId: 'mist-blue-cardigan',
      topId: 'ivory-merino-knit',
      bottomId: 'indigo-wide-denim',
      dressId: null,
      shoesId: 'ivory-minimal-sneakers',
    },
  },
  {
    id: 'preset-champagne-dress',
    title: '月杏真丝斜裁长裙',
    subtitle: '轻礼服胶囊 · 光泽垂坠',
    previewImageUrl: '/src/assets/images/mirror_champagne_dress_look_1796720563246.jpg',
    theme: 'date',
    outfit: {
      outerwearId: null,
      topId: null,
      bottomId: null,
      dressId: 'champagne-slip-dress',
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-blouse-skirt',
    title: '香槟真丝 × 鼠尾草百褶',
    subtitle: '轻盈无外套 · 温柔通勤',
    previewImageUrl: '/src/assets/images/mirror_silk_blouse_look_1796720564150.jpg',
    theme: 'commute',
    outfit: {
      outerwearId: null,
      topId: 'champagne-silk-blouse',
      bottomId: 'sage-pleated-skirt',
      dressId: null,
      shoesId: 'ivory-minimal-sneakers',
    },
  },
  {
    id: 'preset-black-dress',
    title: '曜石黑绉丝直筒长裙',
    subtitle: '极简晚间 · 雕塑垂感',
    previewImageUrl: '/src/assets/images/mirror_black_dress_1796672290732.jpg',
    theme: 'date',
    outfit: {
      outerwearId: null,
      topId: null,
      bottomId: null,
      dressId: 'obsidian-column-dress',
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-ivory-denim',
    title: '象牙高领 × 阔腿原牛',
    subtitle: '极简日常 · 黄金高腰',
    previewImageUrl: '/src/assets/images/mirror_ivory_denim_1796672293912.jpg',
    theme: 'casual',
    outfit: {
      outerwearId: null,
      topId: 'ivory-merino-knit',
      bottomId: 'indigo-wide-denim',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
  },
  // === 27–50: Curated Mix-and-Match & Real-Time Fabric Transfer Looks ===
  {
    id: 'preset-burgundy-denim',
    title: '酒红大衣 × 深靛原牛',
    subtitle: '撞色秋冬 · 复古摩登',
    previewImageUrl: '/src/assets/images/mirror_burgundy_coat_1796841137375.jpg',
    theme: 'casual',
    outfit: {
      outerwearId: 'burgundy-belted-coat',
      topId: 'ivory-merino-knit',
      bottomId: 'indigo-wide-denim',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-burgundy-blackdress',
    title: '酒红大衣 × 曜石黑裙',
    subtitle: '晚宴叠穿 · 浓郁层次',
    previewImageUrl: '/src/assets/images/mirror_camel_dress_1796672292536.jpg',
    theme: 'date',
    outfit: {
      outerwearId: 'burgundy-belted-coat',
      topId: null,
      bottomId: null,
      dressId: 'obsidian-column-dress',
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-burgundy-skirt',
    title: '酒红大衣 × 鼠尾草百褶',
    subtitle: '红绿高级撞色 · 画廊约会',
    previewImageUrl: '/src/assets/images/mirror_camel_skirt_look_1796743522663.jpg',
    theme: 'date',
    outfit: {
      outerwearId: 'burgundy-belted-coat',
      topId: 'champagne-silk-blouse',
      bottomId: 'sage-pleated-skirt',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-navy-denim',
    title: '午夜蓝风衣 × 象牙原牛',
    subtitle: '同色系丹宁 · 都市防雨',
    previewImageUrl: '/src/assets/images/mirror_navy_trench_1796843136611.jpg',
    theme: 'casual',
    outfit: {
      outerwearId: 'navy-double-trench',
      topId: 'ivory-merino-knit',
      bottomId: 'indigo-wide-denim',
      dressId: null,
      shoesId: 'ivory-minimal-sneakers',
    },
  },
  {
    id: 'preset-navy-emerald',
    title: '午夜蓝风衣 × 祖母绿裙',
    subtitle: '冷调珠宝色 · 剧场晚装',
    previewImageUrl: '/src/assets/images/mirror_emerald_gown_1796843133583.jpg',
    theme: 'date',
    outfit: {
      outerwearId: 'navy-double-trench',
      topId: null,
      bottomId: null,
      dressId: 'emerald-silk-gown',
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-navy-mocha',
    title: '午夜蓝风衣 × 摩卡西裤',
    subtitle: '蓝棕静奢 · 资深职场',
    previewImageUrl: '/src/assets/images/mirror_navy_trench_1796843136611.jpg',
    theme: 'commute',
    outfit: {
      outerwearId: 'navy-double-trench',
      topId: 'champagne-silk-blouse',
      bottomId: 'mocha-wide-trousers',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-tweed-oat',
    title: '粗花呢外套 × 燕麦西裤',
    subtitle: '奶白同色系 · 法式会议',
    previewImageUrl: '/src/assets/images/mirror_ivory_tweed_1796841138072.jpg',
    theme: 'commute',
    outfit: {
      outerwearId: 'ivory-tweed-jacket',
      topId: 'champagne-silk-blouse',
      bottomId: 'oat-tailored-trousers',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-tweed-skirt',
    title: '粗花呢外套 × 鼠尾草百褶',
    subtitle: '名媛松弛感 · 午后茶叙',
    previewImageUrl: '/src/assets/images/mirror_blazer_skirt_1796672289926.jpg',
    theme: 'date',
    outfit: {
      outerwearId: 'ivory-tweed-jacket',
      topId: 'ivory-merino-knit',
      bottomId: 'sage-pleated-skirt',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-tweed-blackdress',
    title: '粗花呢外套 × 曜石黑裙',
    subtitle: '经典黑白 · 极简法式',
    previewImageUrl: '/src/assets/images/mirror_ivory_tweed_1796841138072.jpg',
    theme: 'date',
    outfit: {
      outerwearId: 'ivory-tweed-jacket',
      topId: null,
      bottomId: null,
      dressId: 'obsidian-column-dress',
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-mocha-denim',
    title: '摩卡西装 × 深靛阔腿牛',
    subtitle: '美拉德复古 · 周五通勤',
    previewImageUrl: '/src/assets/images/mirror_mocha_suit_1796843136874.jpg',
    theme: 'casual',
    outfit: {
      outerwearId: 'mocha-relaxed-blazer',
      topId: 'ivory-merino-knit',
      bottomId: 'indigo-wide-denim',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-mocha-champagne',
    title: '摩卡西装 × 月杏斜裁裙',
    subtitle: '可可香槟调 · 烛光晚餐',
    previewImageUrl: '/src/assets/images/mirror_champagne_dress_look_1796720563246.jpg',
    theme: 'date',
    outfit: {
      outerwearId: 'mocha-relaxed-blazer',
      topId: null,
      bottomId: null,
      dressId: 'champagne-slip-dress',
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-mocha-emerald',
    title: '摩卡西装 × 祖母绿丝裙',
    subtitle: '复古森林色 · 晚间酒会',
    previewImageUrl: '/src/assets/images/mirror_emerald_gown_1796843133583.jpg',
    theme: 'date',
    outfit: {
      outerwearId: 'mocha-relaxed-blazer',
      topId: null,
      bottomId: null,
      dressId: 'emerald-silk-gown',
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-cable-denim',
    title: '燕麦绞花毛衣 × 原牛',
    subtitle: '北欧暖冬 · 慵懒周末',
    previewImageUrl: '/src/assets/images/mirror_oat_cableknit_1796843135634.jpg',
    theme: 'casual',
    outfit: {
      outerwearId: null,
      topId: 'oat-cable-sweater',
      bottomId: 'indigo-wide-denim',
      dressId: null,
      shoesId: 'ivory-minimal-sneakers',
    },
  },
  {
    id: 'preset-cable-mocha',
    title: '燕麦绞花 × 摩卡西裤',
    subtitle: '燕麦可可 · 暖意日常',
    previewImageUrl: '/src/assets/images/mirror_oat_cableknit_1796843135634.jpg',
    theme: 'casual',
    outfit: {
      outerwearId: null,
      topId: 'oat-cable-sweater',
      bottomId: 'mocha-wide-trousers',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-camel-mocha',
    title: '暖驼大衣 × 摩卡西裤',
    subtitle: '大地渐层 · 高级老钱',
    previewImageUrl: '/src/assets/images/mirror_camel_denim_1796672288628.jpg',
    theme: 'commute',
    outfit: {
      outerwearId: 'camel-wool-coat',
      topId: 'oat-cable-sweater',
      bottomId: 'mocha-wide-trousers',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-camel-emerald',
    title: '暖驼大衣 × 祖母绿丝裙',
    subtitle: '暖驼衬翠 · 节日盛装',
    previewImageUrl: '/src/assets/images/mirror_camel_dress_1796672292536.jpg',
    theme: 'date',
    outfit: {
      outerwearId: 'camel-wool-coat',
      topId: null,
      bottomId: null,
      dressId: 'emerald-silk-gown',
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-camel-champagne',
    title: '暖驼大衣 × 月杏斜裁裙',
    subtitle: '琥珀同色系 · 柔光气场',
    previewImageUrl: '/src/assets/images/mirror_camel_dress_1796672292536.jpg',
    theme: 'date',
    outfit: {
      outerwearId: 'camel-wool-coat',
      topId: null,
      bottomId: null,
      dressId: 'champagne-slip-dress',
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-blazer-oat',
    title: '炭灰西装 × 燕麦西裤',
    subtitle: '建筑极简 · 董事会议',
    previewImageUrl: '/src/assets/images/mirror_blazer_denim_1796672294816.jpg',
    theme: 'commute',
    outfit: {
      outerwearId: 'charcoal-arch-blazer',
      topId: 'champagne-silk-blouse',
      bottomId: 'oat-tailored-trousers',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-trench-oat',
    title: '烟灰风衣 × 燕麦西裤',
    subtitle: '微雨格调 · 轻熟通勤',
    previewImageUrl: '/src/assets/images/mirror_sage_trench_1796718058696.jpg',
    theme: 'commute',
    outfit: {
      outerwearId: 'sage-storm-trench',
      topId: 'crisp-poplin-shirt',
      bottomId: 'oat-tailored-trousers',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-leather-denim',
    title: '深咖短皮衣 × 原牛丹宁',
    subtitle: '复古酷感 · 城市漫游',
    previewImageUrl: '/src/assets/images/mirror_jacket_trousers_1796709284953.jpg',
    theme: 'casual',
    outfit: {
      outerwearId: 'slate-cropped-jacket',
      topId: 'champagne-silk-blouse',
      bottomId: 'indigo-wide-denim',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-cardigan-skirt',
    title: '雾霾蓝开衫 × 鼠尾草百褶',
    subtitle: '莫兰迪冷调 · 温柔初春',
    previewImageUrl: '/src/assets/images/mirror_cardigan_look_1796719084811.jpg',
    theme: 'casual',
    outfit: {
      outerwearId: 'mist-blue-cardigan',
      topId: 'champagne-silk-blouse',
      bottomId: 'sage-pleated-skirt',
      dressId: null,
      shoesId: 'ivory-minimal-sneakers',
    },
  },
  {
    id: 'preset-hs-songbrocade-oat',
    title: '绯霞宋锦 × 燕麦西裤',
    subtitle: '华裳轻通勤 · 现代东方',
    previewImageUrl: '/src/assets/images/mirror_hs_songbrocade_1796841140355.jpg',
    theme: 'huashang',
    isHuashang: true,
    outfit: {
      outerwearId: 'hs-songbrocade-coat',
      topId: 'ivory-merino-knit',
      bottomId: 'oat-tailored-trousers',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-hs-cape-qipao',
    title: '水墨斗篷 × 墨竹旗袍',
    subtitle: '华裳雅集 · 江南烟雨',
    previewImageUrl: '/src/assets/images/mirror_hs_ink_cape_1796843155059.jpg',
    theme: 'huashang',
    isHuashang: true,
    outfit: {
      outerwearId: 'hs-ink-cape',
      topId: null,
      bottomId: null,
      dressId: 'hs-qipao-dress',
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-hs-gold-mocha',
    title: '鎏金短袄 × 摩卡阔腿裤',
    subtitle: '华裳混搭 · 金棕贵气',
    previewImageUrl: '/src/assets/images/mirror_hs_gold_aoqun_1796843139217.jpg',
    theme: 'huashang',
    isHuashang: true,
    outfit: {
      outerwearId: 'hs-gold-ao',
      topId: 'champagne-silk-blouse',
      bottomId: 'mocha-wide-trousers',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
  },
  // === 51–60: New Seasonal Couture, Resort Linen, Knit Dress & Song Celadon Collection ===
  {
    id: 'preset-cream-shearling',
    title: '奶油羊羔毛 × 深靛原牛',
    subtitle: '新品实拍 · 暖冬松弛',
    previewImageUrl: '/src/assets/images/mirror_cream_shearling_1796869268829.jpg',
    theme: 'casual',
    outfit: {
      outerwearId: 'cream-shearling-jacket',
      topId: 'ivory-merino-knit',
      bottomId: 'indigo-wide-denim',
      dressId: null,
      shoesId: 'caramel-suede-loafers',
    },
  },
  {
    id: 'preset-olive-safari',
    title: '橄榄猎装夹克 × 燕麦西裤',
    subtitle: '新品实拍 · 都市机能',
    previewImageUrl: '/src/assets/images/mirror_olive_safari_1796869269330.jpg',
    theme: 'commute',
    outfit: {
      outerwearId: 'olive-belted-safari',
      topId: 'ivory-merino-knit',
      bottomId: 'oat-tailored-trousers',
      dressId: null,
      shoesId: 'caramel-suede-loafers',
    },
  },
  {
    id: 'preset-cocoa-caramel',
    title: '可可针织 × 焦糖真丝伞裙',
    subtitle: '新品实拍 · 美拉德流光',
    previewImageUrl: '/src/assets/images/mirror_cocoa_pleated_1796869269430.jpg',
    theme: 'date',
    outfit: {
      outerwearId: null,
      topId: 'cocoa-merino-polo',
      bottomId: 'caramel-satin-midi',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-linen-summer',
    title: '象牙亚麻双排扣西服套',
    subtitle: '新品实拍 · 轻盈春夏',
    previewImageUrl: '/src/assets/images/mirror_linen_summer_1796869270328.jpg',
    theme: 'commute',
    outfit: {
      outerwearId: 'ivory-linen-blazer',
      topId: 'crisp-poplin-shirt',
      bottomId: 'linen-wide-trousers',
      dressId: null,
      shoesId: 'ivory-minimal-sneakers',
    },
  },
  {
    id: 'preset-crimson-knitdress',
    title: '绯酒红罗纹收腰针织长裙',
    subtitle: '新品实拍 · 雕塑廓形',
    previewImageUrl: '/src/assets/images/mirror_crimson_knitdress_1796869272012.jpg',
    theme: 'date',
    outfit: {
      outerwearId: null,
      topId: null,
      bottomId: null,
      dressId: 'crimson-rib-dress',
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-hs-celadon',
    title: '天青竹影短褂 × 真丝百褶',
    subtitle: '华裳新品 · 宋瓷清韵',
    previewImageUrl: '/src/assets/images/mirror_hs_celadon_jacket_1796869273408.jpg',
    theme: 'huashang',
    isHuashang: true,
    outfit: {
      outerwearId: 'hs-celadon-jacket',
      topId: 'hs-pankou-top',
      bottomId: 'sage-pleated-skirt',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-shearling-caramel',
    title: '奶油羊羔毛 × 焦糖真丝裙',
    subtitle: '暖绒流光 · 冬日约会',
    previewImageUrl: '/src/assets/images/mirror_cream_shearling_1796869268829.jpg',
    theme: 'date',
    outfit: {
      outerwearId: 'cream-shearling-jacket',
      topId: 'cocoa-merino-polo',
      bottomId: 'caramel-satin-midi',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-camel-crimson',
    title: '暖驼大衣 × 绯酒红针织裙',
    subtitle: '冬日层次 · 显白高级',
    previewImageUrl: '/src/assets/images/mirror_crimson_knitdress_1796869272012.jpg',
    theme: 'date',
    outfit: {
      outerwearId: 'camel-wool-coat',
      topId: null,
      bottomId: null,
      dressId: 'crimson-rib-dress',
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-safari-denim',
    title: '橄榄猎装 × 焦糖乐福原牛',
    subtitle: '周末松弛 · 复古户外',
    previewImageUrl: '/src/assets/images/mirror_olive_safari_1796869269330.jpg',
    theme: 'casual',
    outfit: {
      outerwearId: 'olive-belted-safari',
      topId: 'cocoa-merino-polo',
      bottomId: 'indigo-wide-denim',
      dressId: null,
      shoesId: 'caramel-suede-loafers',
    },
  },
  {
    id: 'preset-hs-celadon-linen',
    title: '天青竹影短褂 × 象牙亚麻裤',
    subtitle: '华裳春夏 · 东方极简',
    previewImageUrl: '/src/assets/images/mirror_hs_celadon_jacket_1796869273408.jpg',
    theme: 'huashang',
    isHuashang: true,
    outfit: {
      outerwearId: 'hs-celadon-jacket',
      topId: 'hs-pankou-top',
      bottomId: 'linen-wide-trousers',
      dressId: null,
      shoesId: 'ivory-minimal-sneakers',
    },
  },
  // === 61–72: Oriental Heritage & Modern Haute Couture Showcase ===
  {
    id: 'preset-hs-xiangyunsha',
    title: '乌金香云纱长衫 × 黑西裤',
    subtitle: '非遗高定 · 青铜丝光',
    previewImageUrl: '/src/assets/images/mirror_hs_xiangyunsha_coat_1796869908243.jpg',
    theme: 'huashang',
    isHuashang: true,
    outfit: {
      outerwearId: 'hs-xiangyunsha-coat',
      topId: 'ivory-merino-knit',
      bottomId: 'obsidian-crepe-trousers',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-hs-lotus-beizi',
    title: '藕荷苏绣长褙子 × 百褶裙',
    subtitle: '宋韵高定 · 玉兰雅韵',
    previewImageUrl: '/src/assets/images/mirror_hs_lotus_beizi_1796869910871.jpg',
    theme: 'huashang',
    isHuashang: true,
    outfit: {
      outerwearId: 'hs-lotus-beizi',
      topId: 'ivory-silk-camisole',
      bottomId: 'sage-pleated-skirt',
      dressId: null,
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-hs-indigo-qizhuang',
    title: '青花靛蓝织金旗装长裙',
    subtitle: '宋锦礼服 · 东方雕塑',
    previewImageUrl: '/src/assets/images/mirror_hs_indigo_qizhuang_1796869910694.jpg',
    theme: 'huashang',
    isHuashang: true,
    outfit: {
      outerwearId: null,
      topId: null,
      bottomId: null,
      dressId: 'hs-indigo-qizhuang',
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-dove-cape-couture',
    title: '鸽灰羊绒斗篷 × 曜石西裤',
    subtitle: '巴黎高定 · 建筑披肩',
    previewImageUrl: '/src/assets/images/mirror_couture_cape_coat_1796869911982.jpg',
    theme: 'commute',
    outfit: {
      outerwearId: 'dove-cashmere-cape',
      topId: 'ivory-merino-knit',
      bottomId: 'obsidian-crepe-trousers',
      dressId: null,
      shoesId: 'obsidian-patent-boots',
    },
  },
  {
    id: 'preset-plum-velvet-couture',
    title: '墨紫天鹅绒西装 × 黑西裤',
    subtitle: '沙龙晚装 · 丝绒收腰',
    previewImageUrl: '/src/assets/images/mirror_couture_velvet_blazer_1796869913255.jpg',
    theme: 'date',
    outfit: {
      outerwearId: 'plum-velvet-blazer',
      topId: 'champagne-silk-blouse',
      bottomId: 'obsidian-crepe-trousers',
      dressId: null,
      shoesId: 'obsidian-patent-boots',
    },
  },
  {
    id: 'preset-hs-jade-cinnabar',
    title: '墨玉盘扣衫 × 朱砂马面裙',
    subtitle: '宫廷织金 · 绝美红绿',
    previewImageUrl: '/src/assets/images/mirror_hs_cloud_skirt_1796869913556.jpg',
    theme: 'huashang',
    isHuashang: true,
    outfit: {
      outerwearId: null,
      topId: 'hs-jade-pankou-top',
      bottomId: 'hs-cinnabar-mamian',
      dressId: null,
      shoesId: 'caramel-suede-loafers',
    },
  },
  {
    id: 'preset-hs-xiangyunsha-silk',
    title: '乌金香云纱 × 祖母绿长裙',
    subtitle: '古今高定 · 暗光流彩',
    previewImageUrl: '/src/assets/images/mirror_hs_xiangyunsha_coat_1796869908243.jpg',
    theme: 'date',
    isHuashang: true,
    outfit: {
      outerwearId: 'hs-xiangyunsha-coat',
      topId: null,
      bottomId: null,
      dressId: 'emerald-silk-gown',
      shoesId: 'obsidian-patent-boots',
    },
  },
  {
    id: 'preset-dove-cape-qipao',
    title: '鸽灰羊绒斗篷 × 青花旗装',
    subtitle: '东西融合 · 冬日画廊',
    previewImageUrl: '/src/assets/images/mirror_couture_cape_coat_1796869911982.jpg',
    theme: 'huashang',
    isHuashang: true,
    outfit: {
      outerwearId: 'dove-cashmere-cape',
      topId: null,
      bottomId: null,
      dressId: 'hs-indigo-qizhuang',
      shoesId: 'obsidian-patent-boots',
    },
  },
  {
    id: 'preset-plum-velvet-cinnabar',
    title: '墨紫丝绒西装 × 朱砂马面',
    subtitle: '现代高定 × 华裳礼韵',
    previewImageUrl: '/src/assets/images/mirror_couture_velvet_blazer_1796869913255.jpg',
    theme: 'huashang',
    isHuashang: true,
    outfit: {
      outerwearId: 'plum-velvet-blazer',
      topId: 'ivory-silk-camisole',
      bottomId: 'hs-cinnabar-mamian',
      dressId: null,
      shoesId: 'obsidian-patent-boots',
    },
  },
  {
    id: 'preset-lotus-beizi-linen',
    title: '藕荷苏绣褙子 × 象牙亚麻',
    subtitle: '清雅宋韵 · 春夏漫游',
    previewImageUrl: '/src/assets/images/mirror_hs_lotus_beizi_1796869910871.jpg',
    theme: 'casual',
    isHuashang: true,
    outfit: {
      outerwearId: 'hs-lotus-beizi',
      topId: 'ivory-silk-camisole',
      bottomId: 'linen-wide-trousers',
      dressId: null,
      shoesId: 'ivory-minimal-sneakers',
    },
  },
  {
    id: 'preset-jade-top-obsidian',
    title: '墨玉真丝盘扣 × 曜石西裤',
    subtitle: '新中式职场 · 冷艳干练',
    previewImageUrl: '/src/assets/images/mirror_hs_cloud_skirt_1796869913556.jpg',
    theme: 'commute',
    isHuashang: true,
    outfit: {
      outerwearId: null,
      topId: 'hs-jade-pankou-top',
      bottomId: 'obsidian-crepe-trousers',
      dressId: null,
      shoesId: 'obsidian-patent-boots',
    },
  },
  {
    id: 'preset-dove-cape-crimson',
    title: '鸽灰羊绒斗篷 × 绯红针织裙',
    subtitle: '灰红高级撞色 · 巴黎冬韵',
    previewImageUrl: '/src/assets/images/mirror_couture_cape_coat_1796869911982.jpg',
    theme: 'date',
    outfit: {
      outerwearId: 'dove-cashmere-cape',
      topId: null,
      bottomId: null,
      dressId: 'crimson-rib-dress',
      shoesId: 'obsidian-patent-boots',
    },
  },
];

export type GarmentTintZone = 'none' | 'outerwear' | 'top' | 'bottom' | 'dress';

export interface ResolvedMirrorVisual {
  asset: MirrorLookAsset;
  /** Optional independent real-photo inner-top cutout composited cleanly inside outerwear V-openings */
  topAsset: MirrorLookAsset | null;
  /** True when user explicitly removed inner top while wearing outerwear (renders sleek collarless base) */
  isTopRemovedUnderOuterwear: boolean;
  /** WebGL UV Y lower boundary (waist/button point) for inner-top V-opening compositing */
  topSpliceBottomY: number;
  /** Max horizontal corridor half-width near collar for inner-top compositing */
  topSpliceTopHalfW: number;
  /** Max horizontal corridor half-width near waist/button for inner-top compositing */
  topSpliceBotHalfW: number;
  /** Base photo's photographed inner-top RGB hex for sub-pixel lapel/top separation */
  topBaseColor: string | null;
  /** Base photo's photographed outerwear lapel RGB hex for sub-pixel lapel/top separation */
  topBaseOuterColor: string | null;
  /** Optional independent lower-body studio photo (bottom or dress skirt) composited cleanly below the upper hem */
  lowerAsset: MirrorLookAsset | null;
  /** WebGL UV Y-height (0=bottom, 1=top) where the upper garment hem meets the lower garment */
  lowerSpliceY: number;
  /** Downward curve drop on outer arms/wrists so sleeves & hands drape over the lower garment */
  lowerSleeveDrop: number;
  /** Open-front center vertical slit half-width at the coat hem (>0 for open blazers/coats revealing lower garment) */
  lowerCenterOpenWidth: number;
  /** Open-front center vertical slit half-width at the waist (>0 for open blazers/coats) */
  lowerOpenTopWidth: number;
  /** Slight horizontal center bias for asymmetric open coat lapels */
  lowerOpenBiasX: number;
  /** Exact upper waist UV Y where the lower garment begins inside open-front outerwear or under a standalone top */
  lowerUpperWaistY: number;
  /** Highest UV Y on `lowerAsset` where its photographed bottom is 100% uncovered by its own top/vest/jacket */
  lowerDonorClearY: number;
  /** Optional independent 3rd-layer studio photo for shoes composited strictly below ankle/shoe line */
  shoesAsset: MirrorLookAsset | null;
  /** WebGL UV Y-height (0=bottom, 1=top) below which the independent shoes photo is composited */
  shoesSpliceY: number;
  tintZone: GarmentTintZone;
  tintColor: string | null;
  sourceColor: string | null;
  swatchDataUrl: string | null;
  tintGarmentName: string | null;
  tintFabric: Garment['fabric'] | null;
  /** Optional second simultaneous live recolor zone for multi-piece mix-and-match */
  secondaryTintZone: GarmentTintZone;
  secondaryTintColor: string | null;
  secondarySourceColor: string | null;
  secondarySwatchDataUrl: string | null;
  secondaryGarmentName: string | null;
}

const CROPPED_OUTERWEAR_IDS = new Set([
  'slate-cropped-jacket',
  'ivory-tweed-jacket',
  'cream-shearling-jacket',
  'mist-blue-cardigan',
  'hs-celadon-jacket',
  'hs-velvet-vest',
]);

const SHORT_CLOSED_JACKET_IDS = new Set([
  'hs-songbrocade-coat',
  'hs-gold-ao',
]);

const OPEN_BLAZER_OUTERWEAR_IDS = new Set([
  'charcoal-arch-blazer',
  'mocha-relaxed-blazer',
]);

const CLOSED_MID_OUTERWEAR_IDS = new Set([
  'ivory-linen-blazer',
  'plum-velvet-blazer',
  'olive-belted-safari',
  'dove-cashmere-cape',
  'hs-ink-cape',
]);

const OPEN_LONG_COAT_IDS = new Set([
  'camel-wool-coat',
  'burgundy-belted-coat',
  'navy-double-trench',
  'sage-storm-trench',
  'hs-xiangyunsha-coat',
  'hs-lotus-beizi',
]);

const CLOSED_LONG_COAT_IDS = new Set<string>([]);

export interface LookSpliceGeometry {
  hemY: number;
  waistY: number;
  sleeveDrop: number;
  openTopW: number;
  openBotW: number;
  openBiasX: number;
  clearY: number;
}

/**
 * Pixel-verified anatomical splice geometry for every studio look cutout (measured directly from the
 * 768x1024 studio cutouts in bottom-up WebGL UV space). Guarantees razor-clean geometric open-front
 * trapezoids, zero leftover waistbands, and zero donor sleeve/jacket bleed across all combinations.
 */
const PER_LOOK_SPLICE_GEOMETRY: Record<string, LookSpliceGeometry> = {
  // Open-front long coats
  'burgundy-trousers':       { hemY: 0.305, waistY: 0.592, sleeveDrop: 0.0,   openTopW: 0.046, openBotW: 0.090, openBiasX:  0.008, clearY: 0.305 },
  'navy-trench-trousers':    { hemY: 0.285, waistY: 0.592, sleeveDrop: 0.0,   openTopW: 0.040, openBotW: 0.088, openBiasX:  0.010, clearY: 0.285 },
  'camel-denim':             { hemY: 0.285, waistY: 0.585, sleeveDrop: 0.0,   openTopW: 0.044, openBotW: 0.098, openBiasX:  0.018, clearY: 0.285 },
  'camel-dress':             { hemY: 0.275, waistY: 0.585, sleeveDrop: 0.0,   openTopW: 0.022, openBotW: 0.044, openBiasX: -0.004, clearY: 0.275 },
  'camel-skirt':             { hemY: 0.288, waistY: 0.585, sleeveDrop: 0.0,   openTopW: 0.024, openBotW: 0.046, openBiasX: -0.004, clearY: 0.288 },
  'sage-trench-denim':       { hemY: 0.262, waistY: 0.585, sleeveDrop: 0.0,   openTopW: 0.024, openBotW: 0.044, openBiasX:  0.000, clearY: 0.262 },
  'hs-xiangyunsha-trousers': { hemY: 0.285, waistY: 0.602, sleeveDrop: 0.0,   openTopW: 0.036, openBotW: 0.048, openBiasX:  0.000, clearY: 0.285 },
  'hs-lotus-beizi-look':     { hemY: 0.242, waistY: 0.562, sleeveDrop: 0.0,   openTopW: 0.056, openBotW: 0.092, openBiasX:  0.008, clearY: 0.242 },

  // Open-front blazers & cardigan
  'blazer-skirt':            { hemY: 0.452, waistY: 0.578, sleeveDrop: 0.045, openTopW: 0.034, openBotW: 0.056, openBiasX:  0.002, clearY: 0.452 },
  'blazer-denim':            { hemY: 0.452, waistY: 0.578, sleeveDrop: 0.045, openTopW: 0.034, openBotW: 0.056, openBiasX:  0.002, clearY: 0.452 },
  'blazer-mamian':           { hemY: 0.452, waistY: 0.578, sleeveDrop: 0.045, openTopW: 0.034, openBotW: 0.056, openBiasX:  0.002, clearY: 0.452 },
  'mocha-suit-set':          { hemY: 0.478, waistY: 0.594, sleeveDrop: 0.055, openTopW: 0.044, openBotW: 0.054, openBiasX: -0.004, clearY: 0.478 },
  'cardigan-denim':          { hemY: 0.508, waistY: 0.576, sleeveDrop: 0.095, openTopW: 0.018, openBotW: 0.046, openBiasX: -0.004, clearY: 0.508 },

  // Closed mid outerwear & capes
  'ivory-linen-suit':        { hemY: 0.464, waistY: 0.464, sleeveDrop: 0.048, openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.464 },
  'plum-velvet-couture':     { hemY: 0.478, waistY: 0.478, sleeveDrop: 0.060, openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.478 },
  'olive-safari-trousers':   { hemY: 0.490, waistY: 0.490, sleeveDrop: 0.075, openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.490 },
  'dove-cape-couture':       { hemY: 0.462, waistY: 0.462, sleeveDrop: 0.025, openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.462 },
  'hs-ink-cape-dress':       { hemY: 0.472, waistY: 0.472, sleeveDrop: 0.035, openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.472 },

  // Cropped & short closed jackets / vests
  'jacket-trousers':         { hemY: 0.548, waistY: 0.548, sleeveDrop: 0.130, openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.545 },
  'velvet-vest-trousers':    { hemY: 0.548, waistY: 0.548, sleeveDrop: 0.130, openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.538 },
  'huashang-full':           { hemY: 0.548, waistY: 0.548, sleeveDrop: 0.130, openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.535 },
  'tweed-denim':             { hemY: 0.542, waistY: 0.542, sleeveDrop: 0.125, openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.540 },
  'cream-shearling-denim':   { hemY: 0.548, waistY: 0.548, sleeveDrop: 0.130, openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.544 },
  'hs-celadon-skirt':        { hemY: 0.552, waistY: 0.552, sleeveDrop: 0.138, openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.550 },
  'hs-songbrocade-mamian':   { hemY: 0.555, waistY: 0.555, sleeveDrop: 0.145, openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.552 },
  'hs-gold-aoqun-look':      { hemY: 0.556, waistY: 0.556, sleeveDrop: 0.145, openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.552 },

  // Standalone tops + bottoms
  'ivory-denim':             { hemY: 0.592, waistY: 0.592, sleeveDrop: 0.185, openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.590 },
  'pankou-denim':            { hemY: 0.558, waistY: 0.558, sleeveDrop: 0.148, openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.555 },
  'blouse-skirt':            { hemY: 0.562, waistY: 0.562, sleeveDrop: 0.150, openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.526 },
  'oat-cable-skirt':         { hemY: 0.530, waistY: 0.530, sleeveDrop: 0.125, openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.525 },
  'cocoa-caramel-skirt':     { hemY: 0.606, waistY: 0.606, sleeveDrop: 0.195, openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.596 },
  'hs-jade-cinnabar-mamian': { hemY: 0.606, waistY: 0.606, sleeveDrop: 0.195, openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.592 },

  // Standalone dresses (clear all the way up to neckline for outerwear+dress layering)
  'black-dress':             { hemY: 0.560, waistY: 0.560, sleeveDrop: 0.0,   openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.720 },
  'hs-qipao-column':         { hemY: 0.560, waistY: 0.560, sleeveDrop: 0.0,   openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.720 },
  'champagne-dress':         { hemY: 0.560, waistY: 0.560, sleeveDrop: 0.0,   openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.720 },
  'emerald-silk-look':       { hemY: 0.560, waistY: 0.560, sleeveDrop: 0.0,   openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.720 },
  'crimson-knit-dress':      { hemY: 0.560, waistY: 0.560, sleeveDrop: 0.0,   openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.720 },
  'hs-indigo-qizhuang-look': { hemY: 0.560, waistY: 0.560, sleeveDrop: 0.0,   openTopW: 0.0,   openBotW: 0.0,   openBiasX:  0.0,   clearY: 0.720 },
};

/** Exact real-photo studio donor look for each inner top when layered under open outerwear */
const INNER_TOP_DONOR_BY_ID: Record<string, string> = {
  'champagne-silk-blouse': 'blouse-skirt',
  'ivory-merino-knit': 'ivory-denim',
  'crisp-poplin-shirt': 'blazer-denim',
  'oat-cable-sweater': 'oat-cable-skirt',
  'cocoa-merino-polo': 'cocoa-caramel-skirt',
  'hs-pankou-top': 'pankou-denim',
  'hs-jade-pankou-top': 'hs-jade-cinnabar-mamian',
  'ivory-silk-camisole': 'hs-lotus-beizi-look',
};

/** Outerwear IDs that button up tightly to the collar with no visible chest V-opening */
const NO_INNER_OPENING_OUTERWEAR = new Set([
  'hs-songbrocade-coat',
  'hs-gold-ao',
  'hs-celadon-jacket',
  'hs-ink-cape',
  'dove-cashmere-cape',
]);

/** Per-outerwear chest V-opening bounds (bottomY, topHalfW, botHalfW) for real-photo inner-top compositing */
const PER_LOOK_INNER_TOP_BOUNDS: Record<
  string,
  { bottomY: number; topHalfW: number; botHalfW: number }
> = {
  'blazer-denim':            { bottomY: 0.576, topHalfW: 0.056, botHalfW: 0.044 },
  'blazer-skirt':            { bottomY: 0.576, topHalfW: 0.056, botHalfW: 0.044 },
  'blazer-mamian':           { bottomY: 0.576, topHalfW: 0.056, botHalfW: 0.044 },
  'mocha-suit-set':          { bottomY: 0.592, topHalfW: 0.062, botHalfW: 0.052 },
  'camel-denim':             { bottomY: 0.584, topHalfW: 0.060, botHalfW: 0.048 },
  'camel-skirt':             { bottomY: 0.584, topHalfW: 0.060, botHalfW: 0.048 },
  'burgundy-trousers':       { bottomY: 0.590, topHalfW: 0.060, botHalfW: 0.048 },
  'navy-trench-trousers':    { bottomY: 0.590, topHalfW: 0.056, botHalfW: 0.046 },
  'sage-trench-denim':       { bottomY: 0.584, topHalfW: 0.054, botHalfW: 0.044 },
  'jacket-trousers':         { bottomY: 0.552, topHalfW: 0.052, botHalfW: 0.040 },
  'tweed-denim':             { bottomY: 0.544, topHalfW: 0.050, botHalfW: 0.038 },
  'cream-shearling-denim':   { bottomY: 0.548, topHalfW: 0.050, botHalfW: 0.038 },
  'cardigan-denim':          { bottomY: 0.574, topHalfW: 0.054, botHalfW: 0.040 },
  'ivory-linen-suit':        { bottomY: 0.608, topHalfW: 0.052, botHalfW: 0.032 },
  'plum-velvet-couture':     { bottomY: 0.635, topHalfW: 0.048, botHalfW: 0.026 },
  'olive-safari-trousers':   { bottomY: 0.630, topHalfW: 0.048, botHalfW: 0.030 },
  'hs-xiangyunsha-trousers': { bottomY: 0.600, topHalfW: 0.044, botHalfW: 0.036 },
  'hs-lotus-beizi-look':     { bottomY: 0.562, topHalfW: 0.060, botHalfW: 0.054 },
};

export function getOuterwearSpliceProfile(outerwearId: string | null): {
  hemY: number;
  sleeveDrop: number;
  centerOpenWidth: number;
  clearY: number;
} {
  if (!outerwearId) {
    return { hemY: 0.562, sleeveDrop: 0.145, centerOpenWidth: 0.0, clearY: 0.57 };
  }
  if (CROPPED_OUTERWEAR_IDS.has(outerwearId)) {
    return { hemY: 0.545, sleeveDrop: 0.128, centerOpenWidth: 0.0, clearY: 0.545 };
  }
  if (SHORT_CLOSED_JACKET_IDS.has(outerwearId)) {
    return { hemY: 0.555, sleeveDrop: 0.145, centerOpenWidth: 0.0, clearY: 0.552 };
  }
  if (OPEN_BLAZER_OUTERWEAR_IDS.has(outerwearId)) {
    return { hemY: 0.456, sleeveDrop: 0.048, centerOpenWidth: 0.056, clearY: 0.458 };
  }
  if (CLOSED_MID_OUTERWEAR_IDS.has(outerwearId)) {
    return { hemY: 0.472, sleeveDrop: 0.045, centerOpenWidth: 0.0, clearY: 0.472 };
  }
  if (OPEN_LONG_COAT_IDS.has(outerwearId)) {
    if (outerwearId === 'sage-storm-trench') {
      return { hemY: 0.262, sleeveDrop: 0.0, centerOpenWidth: 0.044, clearY: 0.262 };
    }
    return { hemY: 0.285, sleeveDrop: 0.0, centerOpenWidth: 0.088, clearY: 0.285 };
  }
  if (CLOSED_LONG_COAT_IDS.has(outerwearId)) {
    return { hemY: 0.265, sleeveDrop: 0.0, centerOpenWidth: 0.0, clearY: 0.265 };
  }
  return { hemY: 0.468, sleeveDrop: 0.048, centerOpenWidth: 0.0, clearY: 0.468 };
}

export function getLookSpliceGeometry(asset: MirrorLookAsset): LookSpliceGeometry {
  const exact = PER_LOOK_SPLICE_GEOMETRY[asset.id];
  if (exact) return exact;
  const fallback = getOuterwearSpliceProfile(asset.outerwearId);
  return {
    hemY: fallback.hemY,
    waistY: fallback.centerOpenWidth > 0 ? 0.585 : fallback.hemY,
    sleeveDrop: fallback.sleeveDrop,
    openTopW: fallback.centerOpenWidth * 0.55,
    openBotW: fallback.centerOpenWidth,
    openBiasX: 0,
    clearY: asset.dressId ? 0.72 : fallback.clearY,
  };
}

function hexSrgbDistance(aHex?: string | null, bHex?: string | null): number {
  if (!aHex || !bHex) return 1.0;
  const parse = (h: string): [number, number, number] | null => {
    const clean = h.replace('#', '').trim();
    if (clean.length !== 6) return null;
    const n = Number.parseInt(clean, 16);
    if (Number.isNaN(n)) return null;
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  };
  const a = parse(aHex);
  const b = parse(bHex);
  if (!a || !b) return 1.0;
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function isSkirtGarmentId(bottomId: string | null): boolean {
  return (
    bottomId === 'sage-pleated-skirt' ||
    bottomId === 'hs-mamian-skirt' ||
    bottomId === 'caramel-satin-midi' ||
    bottomId === 'hs-cinnabar-mamian'
  );
}

/**
 * Deterministically selects an independent Upper-Body photographic look (`asset`),
 * pairs it with an independent real-photo Inner-Top layer (`topAsset`) inside outerwear V-openings,
 * an independent Lower-Body photographic look (`lowerAsset`) whenever the chosen bottom or layered
 * dress differs from `asset`, AND an independent 4th-layer `shoesAsset` whenever footwear differs.
 * Switching or removing any single slot therefore updates that exact garment photographically.
 */
export function resolveMirrorLook(
  outfit: OutfitSelection,
  wardrobe: Garment[],
  focusCategory?: GarmentCategory | null,
): ResolvedMirrorVisual {
  const worn = resolveWornGarments(outfit, wardrobe);

  let bestAsset = MIRROR_LOOK_ASSETS[0];
  let bestScore = -1_000;

  const wantsHuashangOuter = worn.outerwear?.sourceModule === 'huashang';
  const wantsHuashangDress = worn.dress?.sourceModule === 'huashang';
  const wantsHuashangTop = worn.top?.sourceModule === 'huashang';
  const wantsAnyHuashang = worn.list.some((g) => g.sourceModule === 'huashang');

  // Check if user is wearing outerwear layered over a dress AND whether a native coat+dress studio shot exists
  const isOuterPlusDress = Boolean(outfit.outerwearId && outfit.dressId);
  const nativeOuterDressMatch = isOuterPlusDress
    ? MIRROR_LOOK_ASSETS.find(
        (a) => a.outerwearId === outfit.outerwearId && a.dressId === outfit.dressId,
      ) ?? null
    : null;

  // Step 1: Resolve primary (Upper-Body / Dress) studio look.
  // Upper silhouette (dress, outerwear, or standalone top) carries decisive weight so
  // switching a bottom or shoes NEVER replaces the user's coat/blazer/top!
  if (nativeOuterDressMatch) {
    bestAsset = nativeOuterDressMatch;
  } else {
    for (const asset of MIRROR_LOOK_ASSETS) {
      let score = 0;

      const assetHasHuashangOuter = Boolean(asset.outerwearId?.startsWith('hs-'));
      const assetHasHuashangDress = Boolean(asset.dressId?.startsWith('hs-'));
      const assetHasHuashangTop = Boolean(asset.topId?.startsWith('hs-'));

      // Cultural & structural module discipline for upper/dress slots
      if (worn.outerwear && asset.outerwearId && wantsHuashangOuter !== assetHasHuashangOuter) {
        score -= 105;
      }
      if (worn.dress && !isOuterPlusDress && asset.dressId && wantsHuashangDress !== assetHasHuashangDress) {
        score -= 105;
      }
      if (!worn.outerwear && worn.top && asset.topId && wantsHuashangTop !== assetHasHuashangTop) {
        score -= 85;
      }
      if (!wantsAnyHuashang && assetHasHuashangTop) {
        score -= 42;
      }

      // 1. Dress presence & exact dress match
      // When layering outerwear over a dress without a native combo shot, anchor the primary
      // photo on the outerwear so the dress can be cleanly spliced underneath via `lowerAsset`!
      if (isOuterPlusDress) {
        if (asset.dressId === outfit.dressId) score += 36;
        else if (asset.dressId) score -= 24;
      } else if (Boolean(outfit.dressId) === Boolean(asset.dressId)) {
        score += 60;
        if (outfit.dressId && outfit.dressId === asset.dressId) {
          score += 155;
          if (focusCategory === 'dress') score += 60;
        }
      } else {
        score -= 95;
      }

      // 2. Outerwear presence & exact match (primary upper-body anchor)
      if (Boolean(outfit.outerwearId) === Boolean(asset.outerwearId)) {
        score += 56;
        if (outfit.outerwearId && outfit.outerwearId === asset.outerwearId) {
          score += 175;
          if (focusCategory === 'outerwear') score += 45;
        } else if (worn.outerwear) {
          if (
            worn.outerwear.silhouette === 'coat' &&
            (OPEN_LONG_COAT_IDS.has(asset.outerwearId ?? '') ||
              CLOSED_LONG_COAT_IDS.has(asset.outerwearId ?? '') ||
              asset.outerwearId === 'hs-ink-cape' ||
              asset.outerwearId === 'dove-cashmere-cape')
          ) {
            score +=
              worn.outerwear.waterResistant &&
              (asset.outerwearId === 'sage-storm-trench' ||
                asset.outerwearId === 'navy-double-trench' ||
                asset.outerwearId === 'hs-xiangyunsha-coat')
                ? 30
                : 24;
          }
          if (
            worn.outerwear.silhouette === 'jacket' &&
            (CROPPED_OUTERWEAR_IDS.has(asset.outerwearId ?? '') ||
              SHORT_CLOSED_JACKET_IDS.has(asset.outerwearId ?? '') ||
              asset.outerwearId === 'olive-belted-safari')
          ) {
            score += 26;
          } else if (
            worn.outerwear.silhouette === 'jacket' &&
            !wantsHuashangOuter &&
            asset.outerwearId === 'charcoal-arch-blazer'
          ) {
            score += 14;
          }
          if (
            worn.outerwear.silhouette === 'blazer' &&
            (OPEN_BLAZER_OUTERWEAR_IDS.has(asset.outerwearId ?? '') ||
              asset.outerwearId === 'ivory-linen-blazer' ||
              asset.outerwearId === 'plum-velvet-blazer')
          ) {
            score += 24;
          }
        }
      } else if (!outfit.outerwearId && asset.outerwearId) {
        // Strong guard: NEVER add an unwanted blazer/coat when user is wearing a standalone top
        score -= 135;
      } else if (outfit.outerwearId && !asset.outerwearId) {
        score -= 95;
      }

      // 3. Top match (decisive anchor when wearing a standalone top without outerwear)
      if (outfit.topId && outfit.topId === asset.topId) {
        score += outfit.outerwearId ? 38 : 155;
        if (focusCategory === 'top') score += 36;
      } else if (worn.top) {
        if (
          worn.top.silhouette === 'shirt' &&
          (asset.topId === 'crisp-poplin-shirt' ||
            asset.topId === 'hs-pankou-top' ||
            asset.topId === 'champagne-silk-blouse' ||
            asset.topId === 'ivory-silk-camisole' ||
            asset.topId === 'hs-jade-pankou-top')
        ) {
          score += 12;
        } else if (
          worn.top.silhouette === 'knit' &&
          (asset.topId === 'ivory-merino-knit' ||
            asset.topId === 'oat-cable-sweater' ||
            asset.topId === 'cocoa-merino-polo')
        ) {
          score += 12;
        }
      }

      // 4. Bottom match (selects native whole-body shot when the exact upper+bottom combo exists,
      //    without EVER overruling an exact outerwear or standalone-top anchor!)
      if (outfit.bottomId && outfit.bottomId === asset.bottomId) {
        score += 44;
      } else if (worn.bottom && asset.bottomId) {
        const wantsSkirt = worn.bottom.silhouette === 'skirt';
        const assetIsSkirt = isSkirtGarmentId(asset.bottomId);
        if (wantsSkirt === assetIsSkirt) {
          score += 14;
        } else {
          score -= 14;
        }
      }

      // 5. Shoes gentle tie-breaker (never overrides upper or bottom silhouettes)
      if (outfit.shoesId && asset.shoesId && outfit.shoesId === asset.shoesId) {
        score += 8;
      }

      if (score > bestScore) {
        bestScore = score;
        bestAsset = asset;
      }
    }
  }

  // Step 1.5: Independently resolve a real-photo Inner-Top layer (`topAsset`) inside outerwear V-openings
  // whenever the user wears a different inner top than `bestAsset.topId` (e.g. silk pussy-bow blouse,
  // cable-knit sweater, cocoa polo, pankou top) OR explicitly removes the inner top (`worn.top === null`).
  let topAsset: MirrorLookAsset | null = null;
  let isTopRemovedUnderOuterwear = false;
  const innerBounds = PER_LOOK_INNER_TOP_BOUNDS[bestAsset.id] ?? {
    bottomY: getLookSpliceGeometry(bestAsset).waistY,
    topHalfW: 0.054,
    botHalfW: 0.042,
  };
  const canSpliceInnerTop =
    Boolean(outfit.outerwearId) &&
    !outfit.dressId &&
    Boolean(bestAsset.outerwearId) &&
    !NO_INNER_OPENING_OUTERWEAR.has(bestAsset.outerwearId ?? '') &&
    Boolean(bestAsset.sourceColors.top) &&
    Boolean(bestAsset.sourceColors.outerwear) &&
    bestAsset.outerwearId !== 'hs-velvet-vest'; // sleeveless vest exposes full top sleeves

  if (canSpliceInnerTop) {
    if (worn.top && worn.top.id !== bestAsset.topId) {
      const donorId = INNER_TOP_DONOR_BY_ID[worn.top.id];
      const donor = donorId ? MIRROR_LOOK_ASSETS.find((a) => a.id === donorId) ?? null : null;
      if (donor && donor.id !== bestAsset.id) {
        topAsset = donor;
      }
    } else if (!worn.top && bestAsset.topId !== null) {
      // User clicked 脱下 on the inner top while keeping blazer/coat ON:
      // composite clean collarless obsidian slip neckline so the white shirt/turtleneck visibly disappears!
      const minimalBase = MIRROR_LOOK_ASSETS.find((a) => a.id === 'black-dress') ?? null;
      if (minimalBase && minimalBase.id !== bestAsset.id) {
        topAsset = minimalBase;
        isTopRemovedUnderOuterwear = true;
      }
    }
  }

  // Step 2: Independently resolve a Lower-Body photographic layer whenever:
  // (a) the user wears separates and their chosen bottom differs from `bestAsset.bottomId`, OR
  // (b) the user layers outerwear over a dress and `bestAsset.dressId !== outfit.dressId`.
  const upperGeom = getLookSpliceGeometry(bestAsset);
  let lowerAsset: MirrorLookAsset | null = null;
  let lowerUsedOpenCorridor = false;
  let effectiveSpliceY = upperGeom.hemY;
  let effectiveCenterOpenWidth = upperGeom.openBotW;
  let effectiveOpenTopWidth = upperGeom.openTopW;
  const effectiveOpenBiasX = upperGeom.openBiasX;
  const effectiveUpperWaistY = upperGeom.waistY;

  if (isOuterPlusDress && worn.dress && bestAsset.dressId !== worn.dress.id) {
    // Composite the real standalone dress studio photo cleanly below & inside the outerwear!
    const dressDonor =
      MIRROR_LOOK_ASSETS.find((a) => a.dressId === worn.dress!.id && !a.outerwearId) ??
      MIRROR_LOOK_ASSETS.find((a) => a.dressId === worn.dress!.id) ??
      null;
    if (dressDonor && dressDonor.id !== bestAsset.id) {
      lowerAsset = dressDonor;
      // For open coats/blazers over a dress, ensure open trapezoid reveals the dress cleanly
      if (effectiveCenterOpenWidth > 0) {
        effectiveCenterOpenWidth = Math.max(effectiveCenterOpenWidth, 0.056);
        effectiveOpenTopWidth = Math.max(effectiveOpenTopWidth, 0.036);
      }
    }
  } else if (!outfit.dressId && worn.bottom && worn.bottom.id !== bestAsset.bottomId) {
    const wantsHuashangBottom = worn.bottom.sourceModule === 'huashang';
    // Geometric clearance predicate:
    // A lower donor is safe iff ZERO of its own jacket/coat pokes out below `upperGeom.hemY`
    // AND (if `bestAsset` has an open front corridor) the donor is either waist-clear (>= 0.520)
    // OR has its own matching open front corridor covering `upperGeom`'s opening (e.g. mocha-suit-set under charcoal blazer!).
    let bestLower: MirrorLookAsset | null = null;
    let bestLowerScore = -1_000;
    let bestLowerUsedCorridor = false;

    for (const candidate of MIRROR_LOOK_ASSETS) {
      if (candidate.dressId || !candidate.bottomId) continue;

      const candGeom = getLookSpliceGeometry(candidate);
      const isWaistClear = candGeom.clearY >= 0.520;
      const donorHemCoversUpper = candGeom.hemY >= upperGeom.hemY - 0.012;
      const donorCorridorMatches =
        donorHemCoversUpper &&
        candGeom.openBotW >= upperGeom.openBotW - 0.006 &&
        candGeom.openTopW >= upperGeom.openTopW - 0.008 &&
        candGeom.waistY >= upperGeom.waistY - 0.012;

      const passesClearance =
        upperGeom.openBotW > 0.005
          ? isWaistClear || donorCorridorMatches
          : candGeom.clearY >= Math.min(0.520, upperGeom.hemY - 0.015);

      if (!passesClearance) continue;

      let lScore = 0;
      const candIsHuashangBottom = candidate.bottomId.startsWith('hs-');
      if (wantsHuashangBottom !== candIsHuashangBottom) {
        lScore -= 90;
      }

      if (candidate.bottomId === worn.bottom.id) {
        lScore += 140;
      } else {
        const wantsSkirt = worn.bottom.silhouette === 'skirt';
        const candIsSkirt = isSkirtGarmentId(candidate.bottomId);
        if (wantsSkirt === candIsSkirt) {
          lScore += 42;
          if (!wantsSkirt) {
            const wantsDenim = worn.bottom.fabric === 'denim';
            const candIsDenim = candidate.bottomId === 'indigo-wide-denim';
            lScore += wantsDenim === candIsDenim ? 26 : -32;
          }
        } else {
          lScore -= 120;
        }
      }

      // Strongly verify the donor's ACTUAL photographed bottom color matches the requested garment
      // (prevents e.g. hs-celadon-skirt's cream skirt #EFEBE1 from overriding sage-pleated-skirt #8A9480!)
      const photoColorDist = hexSrgbDistance(
        candidate.sourceColors.bottom,
        worn.bottom.primaryColor,
      );
      if (photoColorDist < 0.16) {
        lScore += 48;
      } else if (photoColorDist > 0.32 && candidate.bottomId === worn.bottom.id) {
        lScore -= 65;
      }

      // Strongly prefer completely uncovered waist-down donors (standalone top + bottom) and higher clearY
      if (!candidate.outerwearId) lScore += 28;
      else if (CROPPED_OUTERWEAR_IDS.has(candidate.outerwearId)) lScore += 14;

      // Prefer higher waist clearance & sleeveless clean-hip donors (velvet-vest-trousers over dark leather jacket-trousers)
      if (candGeom.clearY >= 0.585) lScore += 14;
      else if (candGeom.clearY >= 0.538) lScore += 8;
      if (candidate.id === 'velvet-vest-trousers') lScore += 16;
      if (candidate.id === 'jacket-trousers') lScore -= 24;

      // Tie-break by matching shoes so even the footwear aligns whenever possible
      if (outfit.shoesId && candidate.shoesId === outfit.shoesId) {
        lScore += 16;
      }

      if (lScore > bestLowerScore) {
        bestLowerScore = lScore;
        bestLower = candidate;
        bestLowerUsedCorridor = !isWaistClear && donorCorridorMatches;
      }
    }

    // Activate lower photo splice when we found:
    // (1) a clean exact bottom match (including mocha-suit-set under blazers, linen/obsidian under closed blazers),
    // (2) a silhouette-matched donor (switching trousers <-> skirt), OR
    // (3) replacing dark indigo jeans with neutral tailored wool trousers (`velvet-vest-trousers`) when wearing
    //     non-denim tailored trousers so wool/linen trousers NEVER inherit denim texture or dark-denim recolor artifacts!
    if (bestLower && bestLowerScore >= 50) {
      const exactBottomMatch = bestLower.bottomId === worn.bottom.id;
      const fixesSilhouetteMismatch =
        isSkirtGarmentId(bestAsset.bottomId) !== (worn.bottom.silhouette === 'skirt');
      const replacesDenimWithTailoredTrousers =
        bestAsset.bottomId === 'indigo-wide-denim' &&
        worn.bottom.fabric !== 'denim' &&
        worn.bottom.silhouette !== 'skirt' &&
        bestLower.bottomId === 'oat-tailored-trousers';
      if (exactBottomMatch || fixesSilhouetteMismatch || replacesDenimWithTailoredTrousers) {
        lowerAsset = bestLower;
        lowerUsedOpenCorridor = bestLowerUsedCorridor;
      }
    }
  }

  // Step 2.5: Independently resolve a 3rd-layer Real-Photo Shoes splice whenever the user
  // selects footwear that differs from the active lower/primary look's photographed shoes.
  const effectiveLowerLook = lowerAsset ?? bestAsset;
  const activeLowerIsSkirtOrDress = Boolean(
    effectiveLowerLook.dressId || isSkirtGarmentId(effectiveLowerLook.bottomId),
  );
  const baseHasSneakersOrCuffed =
    effectiveLowerLook.shoesId === 'ivory-minimal-sneakers' ||
    effectiveLowerLook.id === 'cardigan-denim';
  const activeLowerHasBareAnkle =
    activeLowerIsSkirtOrDress || effectiveLowerLook.id === 'cardigan-denim';
  let shoesAsset: MirrorLookAsset | null = null;
  // Sit strictly above sneaker tongues/laces (0.170) & skirt/dress loafer collars (0.172) so shoes never split mid-vamp!
  const shoesSpliceY = baseHasSneakersOrCuffed
    ? 0.170
    : activeLowerIsSkirtOrDress
      ? 0.172
      : 0.148;

  if (worn.shoes && effectiveLowerLook.shoesId !== worn.shoes.id) {
    let bestShoeDonor: MirrorLookAsset | null = null;
    let bestShoeScore = -1_000;

    for (const candidate of MIRROR_LOOK_ASSETS) {
      if (candidate.shoesId !== worn.shoes.id) continue;
      let sScore = 100;
      const candIsSkirtOrDress = Boolean(
        candidate.dressId || isSkirtGarmentId(candidate.bottomId),
      );
      const candHasBareAnkle = candIsSkirtOrDress || candidate.id === 'cardigan-denim';
      // Strongly prefer matching ankle/hem geometry:
      // - For skirts/dresses, strongly prefer true straight-on bare-ankle skirt/dress donors (e.g. blouse-skirt for sneakers)
      //   over wide-stride cuffed jeans (cardigan-denim) so ankles align 1:1 symmetrically!
      if (activeLowerIsSkirtOrDress) {
        if (candIsSkirtOrDress) {
          sScore += 64;
        } else if (candHasBareAnkle) {
          sScore += 22;
        } else {
          sScore -= 24;
        }
      } else if (candHasBareAnkle === activeLowerHasBareAnkle) {
        sScore += 48;
      } else {
        sScore -= 20;
      }
      if (baseHasSneakersOrCuffed && candIsSkirtOrDress) {
        sScore += 24;
      }
      if (worn.bottom && candidate.bottomId === worn.bottom.id) {
        sScore += 24;
      }
      if (worn.dress && candidate.dressId === worn.dress.id) {
        sScore += 24;
      }
      // Prefer clean studio frontal cutouts without long coat hems overlapping the ankle
      if (!candidate.outerwearId || CROPPED_OUTERWEAR_IDS.has(candidate.outerwearId)) {
        sScore += 10;
      }

      if (sScore > bestShoeScore) {
        bestShoeScore = sScore;
        bestShoeDonor = candidate;
      }
    }

    if (bestShoeDonor && bestShoeDonor.id !== effectiveLowerLook.id) {
      shoesAsset = bestShoeDonor;
    }
  }

  // Step 3: Collect up to two simultaneous unmatched garments for live WebGL fabric transfer.
  // When `topAsset` or `lowerAsset` already supplies the exact photographed top, bottom, or dress,
  // zero recoloring is needed!
  const mismatches: Array<{
    zone: GarmentTintZone;
    garment: Garment;
    sourceColor: string;
  }> = [];

  if (worn.outerwear && worn.outerwear.id !== bestAsset.outerwearId && bestAsset.sourceColors.outerwear) {
    mismatches.push({
      zone: 'outerwear',
      garment: worn.outerwear,
      sourceColor: bestAsset.sourceColors.outerwear,
    });
  }
  const effectiveDressAsset = lowerAsset?.dressId ? lowerAsset : bestAsset;
  if (
    worn.dress &&
    worn.dress.id !== effectiveDressAsset.dressId &&
    effectiveDressAsset.sourceColors.dress
  ) {
    mismatches.push({
      zone: 'dress',
      garment: worn.dress,
      sourceColor: effectiveDressAsset.sourceColors.dress,
    });
  }

  const effectiveBottomAsset = lowerAsset ?? bestAsset;
  if (
    worn.bottom &&
    worn.bottom.id !== effectiveBottomAsset.bottomId &&
    effectiveBottomAsset.sourceColors.bottom
  ) {
    mismatches.push({
      zone: 'bottom',
      garment: worn.bottom,
      sourceColor: effectiveBottomAsset.sourceColors.bottom,
    });
  }

  if (
    !topAsset &&
    worn.top &&
    worn.top.id !== bestAsset.topId &&
    bestAsset.sourceColors.top
  ) {
    mismatches.push({
      zone: 'top',
      garment: worn.top,
      sourceColor: bestAsset.sourceColors.top,
    });
  }

  const primary = mismatches[0] ?? null;
  const secondary = mismatches[1] ?? null;

  const lowerGeom = lowerAsset ? getLookSpliceGeometry(lowerAsset) : null;
  const lowerDonorClearY = lowerGeom
    ? lowerUsedOpenCorridor
      ? Math.max(lowerGeom.clearY, lowerGeom.waistY)
      : lowerGeom.clearY
    : 0.56;

  return {
    asset: bestAsset,
    topAsset,
    isTopRemovedUnderOuterwear,
    topSpliceBottomY: innerBounds.bottomY,
    topSpliceTopHalfW: innerBounds.topHalfW,
    topSpliceBotHalfW: innerBounds.botHalfW,
    topBaseColor: bestAsset.sourceColors.top ?? null,
    topBaseOuterColor: bestAsset.sourceColors.outerwear ?? null,
    lowerAsset,
    lowerSpliceY: effectiveSpliceY,
    lowerSleeveDrop: upperGeom.sleeveDrop,
    lowerCenterOpenWidth: effectiveCenterOpenWidth,
    lowerOpenTopWidth: effectiveOpenTopWidth,
    lowerOpenBiasX: effectiveOpenBiasX,
    lowerUpperWaistY: effectiveUpperWaistY,
    lowerDonorClearY,
    shoesAsset,
    shoesSpliceY,
    tintZone: primary ? primary.zone : 'none',
    tintColor: primary ? primary.garment.primaryColor : null,
    sourceColor: primary ? primary.sourceColor : null,
    swatchDataUrl: primary ? (primary.garment.swatchDataUrl ?? null) : null,
    tintGarmentName: primary ? primary.garment.name : null,
    tintFabric: primary ? primary.garment.fabric : null,
    secondaryTintZone: secondary ? secondary.zone : 'none',
    secondaryTintColor: secondary ? secondary.garment.primaryColor : null,
    secondarySourceColor: secondary ? secondary.sourceColor : null,
    secondarySwatchDataUrl: secondary ? (secondary.garment.swatchDataUrl ?? null) : null,
    secondaryGarmentName: secondary ? secondary.garment.name : null,
  };
}

