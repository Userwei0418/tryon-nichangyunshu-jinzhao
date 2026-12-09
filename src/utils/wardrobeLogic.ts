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
  values: Pick<VirtualSelfProfile, 'heightCm' | 'shoulderCm' | 'waistCm' | 'hipCm'>;
}> = [
  {
    id: 'balanced',
    label: '标准 H 型',
    description: '肩臀均衡，适合利落西装与直筒廓形',
    values: { heightCm: 170, shoulderCm: 41, waistCm: 66, hipCm: 92 },
  },
  {
    id: 'slender',
    label: '纤细修长',
    description: '高挑窄肩，突出大衣与垂坠长裙纵深感',
    values: { heightCm: 177, shoulderCm: 39, waistCm: 61, hipCm: 88 },
  },
  {
    id: 'pear',
    label: '优雅梨形',
    description: '腰臀曲线鲜明，适合高腰阔腿与 A 字廓形',
    values: { heightCm: 165, shoulderCm: 38, waistCm: 64, hipCm: 99 },
  },
  {
    id: 'athletic',
    label: '宽肩挺拔',
    description: '肩线舒展有力，轻松驾驭 Oversize 夹克',
    values: { heightCm: 181, shoulderCm: 47, waistCm: 76, hipCm: 96 },
  },
];

export const DEFAULT_VIRTUAL_SELF: VirtualSelfProfile = {
  displayName: '我的虚拟分身',
  heightCm: 170,
  shoulderCm: 41,
  waistCm: 66,
  hipCm: 92,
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
    const isBlouseUnderLongCoat =
      garment.id === 'champagne-silk-blouse' && LONG_COVERING_OUTERWEAR.has(next.outerwearId);
    if (isHeroTop || isBlouseUnderLongCoat) {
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
  return {
    displayName: (profile.displayName || DEFAULT_VIRTUAL_SELF.displayName).trim().slice(0, 24),
    heightCm: Math.round(clampNumber(profile.heightCm ?? 170, 152, 192)),
    shoulderCm: Math.round(clampNumber(profile.shoulderCm ?? 41, 35, 52)),
    waistCm: Math.round(clampNumber(profile.waistCm ?? 66, 56, 94)),
    hipCm: Math.round(clampNumber(profile.hipCm ?? 92, 82, 116)),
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
 * Maps real anthropometric measurements (cm) into stable 3D avatar rig scales
 * so proportions deform anatomically without breaking garment fit.
 */
export function computeBodyRigScales(
  profile: Pick<VirtualSelfProfile, 'heightCm' | 'shoulderCm' | 'waistCm' | 'hipCm'>,
): BodyRigScales {
  const heightCm = clampNumber(profile.heightCm, 152, 192);
  const shoulderCm = clampNumber(profile.shoulderCm, 35, 52);
  const waistCm = clampNumber(profile.waistCm, 56, 94);
  const hipCm = clampNumber(profile.hipCm, 82, 116);

  const heightScale = heightCm / 170;
  const shoulderScale = clampNumber(shoulderCm / 41, 0.84, 1.24);
  const waistScale = clampNumber(waistCm / 66, 0.84, 1.32);
  const hipScale = clampNumber(hipCm / 92, 0.87, 1.24);

  // Taller heights subtly elongate legs more than torso for authentic human ratios
  const legHeightScale = 1 + (heightScale - 1) * 1.18;
  const torsoHeightScale = 1 + (heightScale - 1) * 0.85;

  return {
    heightScale: Number(heightScale.toFixed(4)),
    shoulderScale: Number(shoulderScale.toFixed(4)),
    waistScale: Number(waistScale.toFixed(4)),
    hipScale: Number(hipScale.toFixed(4)),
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

export interface MirrorLookAsset {
  id: string;
  imageUrl: string;
  leftImageUrl?: string;
  rightImageUrl?: string;
  /** Dense ordered 5-angle studio turntable portraits: [-45°, -22°, 0°, +32°, +60°] */
  turntableUrls?: string[];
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
];

export const CURATED_LOOK_PRESETS: Array<{
  id: string;
  title: string;
  subtitle: string;
  previewImageUrl: string;
  isHuashang?: boolean;
  outfit: OutfitSelection;
}> = [
  {
    id: 'preset-camel-denim',
    title: '暖驼大衣叠穿',
    subtitle: '5 视角转身 · 秋冬松弛',
    previewImageUrl: '/src/assets/images/mirror_camel_denim_1796672288628.jpg',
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
    subtitle: '5 视角转身 · 流动廓形',
    previewImageUrl: '/src/assets/images/mirror_camel_skirt_look_1796743522663.jpg',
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
    subtitle: '5 视角转身 · 通勤主力',
    previewImageUrl: '/src/assets/images/mirror_sage_trench_1796718058696.jpg',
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
    subtitle: '5 视角转身 · 高腰比例',
    previewImageUrl: '/src/assets/images/mirror_jacket_trousers_1796709284953.jpg',
    outfit: {
      outerwearId: 'slate-cropped-jacket',
      topId: 'ivory-merino-knit',
      bottomId: 'oat-tailored-trousers',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    },
  },
  {
    id: 'preset-huashang-full',
    title: '黛绿马甲 × 青黛马面裙',
    subtitle: '全套华裳 · 东方高定',
    previewImageUrl: '/src/assets/images/mirror_huashang_full_look_1796743522085.jpg',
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
    id: 'preset-blazer-mamian',
    title: '西装 × 青黛马面裙',
    subtitle: '5 视角转身 · 华裳新中式',
    previewImageUrl: '/src/assets/images/mirror_huashang_mix_1796704337260.jpg',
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
    subtitle: '5 视角转身 · 华裳轻商务',
    previewImageUrl: '/src/assets/images/mirror_velvet_vest_look_1796719083237.jpg',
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
    subtitle: '5 视角转身 · 华裳礼服',
    previewImageUrl: '/src/assets/images/mirror_hs_qipao_look_1796719085059.jpg',
    isHuashang: true,
    outfit: {
      outerwearId: null,
      topId: null,
      bottomId: null,
      dressId: 'hs-qipao-dress',
      shoesId: 'obsidian-penny-loafers',
    },
  },
  {
    id: 'preset-pankou-denim',
    title: '月白盘扣 × 原牛',
    subtitle: '华裳跨模块 · 东方极简',
    previewImageUrl: '/src/assets/images/mirror_huashang_pankou_1796709284683.jpg',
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
    outfit: {
      outerwearId: null,
      topId: 'champagne-silk-blouse',
      bottomId: 'sage-pleated-skirt',
      dressId: null,
      shoesId: 'ivory-minimal-sneakers',
    },
  },
];

export type GarmentTintZone = 'none' | 'outerwear' | 'top' | 'bottom' | 'dress';

export interface ResolvedMirrorVisual {
  asset: MirrorLookAsset;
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

/**
 * Deterministically selects the best matching high-resolution photographic look
 * for any combination of worn garments, plus computes up to two simultaneous live
 * WebGL chromatic-locked fabric/color transfers when wearing custom or mix-and-match pieces.
 */
export function resolveMirrorLook(
  outfit: OutfitSelection,
  wardrobe: Garment[],
  focusCategory?: GarmentCategory | null,
): ResolvedMirrorVisual {
  const worn = resolveWornGarments(outfit, wardrobe);

  // Score each editorial look asset by exact garment slot match & silhouette affinity.
  // Outer silhouette & dresses carry dominant visual weight so changing outerwear or dress
  // NEVER gets overruled by lingering old top/bottom/shoes slots.
  let bestAsset = MIRROR_LOOK_ASSETS[0];
  let bestScore = -1_000;

  for (const asset of MIRROR_LOOK_ASSETS) {
    let score = 0;

    // 1. Dress presence & exact dress match (strongest structural divider)
    if (Boolean(outfit.dressId) === Boolean(asset.dressId)) {
      score += 55;
      if (outfit.dressId && outfit.dressId === asset.dressId) {
        score += 115;
        if (focusCategory === 'dress') score += 110;
      }
    } else {
      score -= 80;
    }

    // 2. Outerwear presence & exact match (primary full-body visual hero)
    if (Boolean(outfit.outerwearId) === Boolean(asset.outerwearId)) {
      score += 42;
      if (outfit.outerwearId && outfit.outerwearId === asset.outerwearId) {
        score += 96;
        if (focusCategory === 'outerwear') score += 110;
      } else if (worn.outerwear) {
        if (
          worn.outerwear.silhouette === 'coat' &&
          (asset.outerwearId === 'camel-wool-coat' || asset.outerwearId === 'sage-storm-trench')
        ) {
          score += worn.outerwear.waterResistant && asset.outerwearId === 'sage-storm-trench' ? 30 : 24;
        }
        if (worn.outerwear.silhouette === 'jacket' && asset.outerwearId === 'slate-cropped-jacket') {
          score += 26;
        }
        if (worn.outerwear.silhouette === 'blazer' && asset.outerwearId === 'charcoal-arch-blazer') {
          score += 24;
        }
      }
    } else if (!outfit.outerwearId && asset.outerwearId) {
      score -= 48;
    } else if (outfit.outerwearId && !asset.outerwearId) {
      score -= 44;
    }

    // 3. Bottom match (skirt vs pants silhouette must stay honest)
    if (outfit.bottomId && outfit.bottomId === asset.bottomId) {
      score += 58;
      if (focusCategory === 'bottom') score += 110;
    } else if (worn.bottom && asset.bottomId) {
      const wantsSkirt = worn.bottom.silhouette === 'skirt';
      const assetIsSkirt =
        asset.bottomId === 'sage-pleated-skirt' || asset.bottomId === 'hs-mamian-skirt';
      if (wantsSkirt === assetIsSkirt) {
        score += 24;
      } else {
        score -= 48;
      }
    }

    // 4. Top match
    if (outfit.topId && outfit.topId === asset.topId) {
      score += 36;
      if (focusCategory === 'top') score += 110;
    } else if (worn.top) {
      if (
        worn.top.silhouette === 'shirt' &&
        (asset.topId === 'crisp-poplin-shirt' ||
          asset.topId === 'hs-pankou-top' ||
          asset.topId === 'champagne-silk-blouse')
      ) {
        score += 10;
      } else if (worn.top.silhouette === 'knit' && asset.topId === 'ivory-merino-knit') {
        score += 10;
      }
    }

    // 5. Shoes affinity tie-breaker (boosted when user explicitly clicks shoes)
    if (outfit.shoesId && asset.shoesId && outfit.shoesId === asset.shoesId) {
      score += focusCategory === 'shoes' ? 38 : 10;
    }

    if (score > bestScore) {
      bestScore = score;
      bestAsset = asset;
    }
  }

  // Collect up to two simultaneous unmatched garments for live WebGL fabric transfer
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
  if (worn.dress && worn.dress.id !== bestAsset.dressId && bestAsset.sourceColors.dress) {
    mismatches.push({
      zone: 'dress',
      garment: worn.dress,
      sourceColor: bestAsset.sourceColors.dress,
    });
  }
  if (worn.bottom && worn.bottom.id !== bestAsset.bottomId && bestAsset.sourceColors.bottom) {
    mismatches.push({
      zone: 'bottom',
      garment: worn.bottom,
      sourceColor: bestAsset.sourceColors.bottom,
    });
  }
  if (worn.top && worn.top.id !== bestAsset.topId && bestAsset.sourceColors.top) {
    mismatches.push({
      zone: 'top',
      garment: worn.top,
      sourceColor: bestAsset.sourceColors.top,
    });
  }

  const primary = mismatches[0] ?? null;
  const secondary = mismatches[1] ?? null;

  return {
    asset: bestAsset,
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

