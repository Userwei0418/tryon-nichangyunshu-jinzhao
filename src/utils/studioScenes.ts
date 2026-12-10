import type { LightingMoodId, StudioSceneId } from '../types/wardrobe';

export interface StudioSceneSpec {
  id: StudioSceneId;
  label: string;
  shortLabel: string;
  subtitle: string;
  /** Architectural 3:4 backdrop photograph URL, or null for pure seamless procedural cyclorama */
  imageUrl: string | null;
  /** CSS gradient fallback for thumbnails & graceful load states */
  fallbackGradient: string;
  /** Preview swatch dot color */
  swatchHex: string;
  /** Whether the scene architecture itself is dark (keeps HUD & subject exposure harmonized) */
  isDarkScene: boolean;
  /** Subtle ambient fill color bounced from room walls onto foreground garments (sRGB 0..1) */
  ambientRgb: [number, number, number];
  /** Floor bounce color reflected upward onto hems & shoes (sRGB 0..1) */
  floorBounceRgb: [number, number, number];
  /** Natural darkness attenuation factor for foreground integration (0 = bright room, 0.32 = moody showroom) */
  sceneDarkness: number;
  /** Floor shadow strength multiplier tuned to floor albedo (light travertine vs dark slate/basalt) */
  shadowStrength: number;
  /** Vertical floor pivot anchor (0 = bottom, 1 = top) keeping shoes grounded on the room floor */
  floorPivotY: number;
  /** Recommended lighting mood when user wants matching ambiance (lighting remains independently switchable) */
  recommendedMood: LightingMoodId;
  /** Matching 3D showroom wall & floor hexes when user switches to 3D Mannequin mode */
  stage3dBgHex: string;
  stage3dFloorHex: string;
}

export const DEFAULT_STUDIO_SCENE: StudioSceneId = 'atelier-gallery';

export const STUDIO_SCENE_ORDER: StudioSceneId[] = [
  'atelier-gallery',
  'warm-closet',
  'oriental-courtyard',
  'paris-loft',
  'milan-showroom',
  'pure-cyclorama',
];

export const STUDIO_SCENES: Record<StudioSceneId, StudioSceneSpec> = {
  'atelier-gallery': {
    id: 'atelier-gallery',
    label: '巴黎极简画廊',
    shortLabel: '极简画廊',
    subtitle: '拱窗自然天光 · 洞石地面',
    imageUrl: '/src/assets/images/scene_atelier_gallery_1796881928937.jpg',
    fallbackGradient: 'linear-gradient(180deg, #D5C8B6 0%, #E3D9CB 74%, #CFC3B1 100%)',
    swatchHex: '#D8CCBC',
    isDarkScene: false,
    ambientRgb: [0.95, 0.91, 0.85],
    floorBounceRgb: [0.92, 0.88, 0.81],
    sceneDarkness: 0.0,
    shadowStrength: 0.92,
    floorPivotY: 0.145,
    recommendedMood: 'daylight',
    stage3dBgHex: '#DDD5C8',
    stage3dFloorHex: '#CFC5B6',
  },
  'warm-closet': {
    id: 'warm-closet',
    label: '暖木私享衣帽间',
    shortLabel: '衣帽间',
    subtitle: '原木高定柜体 · 鱼骨拼地板',
    imageUrl: '/src/assets/images/scene_warm_closet_1796881928103.jpg',
    fallbackGradient: 'linear-gradient(180deg, #C7A683 0%, #E7DDD0 72%, #D2C0AA 100%)',
    swatchHex: '#C9AE90',
    isDarkScene: false,
    ambientRgb: [0.98, 0.90, 0.80],
    floorBounceRgb: [0.93, 0.85, 0.75],
    sceneDarkness: 0.02,
    shadowStrength: 0.90,
    floorPivotY: 0.145,
    recommendedMood: 'daylight',
    stage3dBgHex: '#DFD2C3',
    stage3dFloorHex: '#CEBCA6',
  },
  'oriental-courtyard': {
    id: 'oriental-courtyard',
    label: '东方宋韵雅苑',
    shortLabel: '宋韵雅苑',
    subtitle: '竹影白墙 · 青石板地（宜搭华裳）',
    imageUrl: '/src/assets/images/scene_oriental_courtyard_1796881928583.jpg',
    fallbackGradient: 'linear-gradient(180deg, #DFDBD1 0%, #ECE8DF 74%, #52575A 100%)',
    swatchHex: '#CFCBC0',
    isDarkScene: false,
    ambientRgb: [0.94, 0.93, 0.89],
    floorBounceRgb: [0.58, 0.61, 0.63],
    sceneDarkness: 0.03,
    shadowStrength: 1.05,
    floorPivotY: 0.145,
    recommendedMood: 'daylight',
    stage3dBgHex: '#DCD8CE',
    stage3dFloorHex: '#7A7F80',
  },
  'paris-loft': {
    id: 'paris-loft',
    label: '法式午后洋房',
    shortLabel: '法式洋房',
    subtitle: '雕花石膏墙 · 蜂蜜人字拼木地',
    imageUrl: '/src/assets/images/scene_paris_loft_1796881932348.jpg',
    fallbackGradient: 'linear-gradient(180deg, #E8DCC7 0%, #EFE2C9 68%, #B58756 100%)',
    swatchHex: '#DEC7A2',
    isDarkScene: false,
    ambientRgb: [1.0, 0.92, 0.78],
    floorBounceRgb: [0.88, 0.70, 0.48],
    sceneDarkness: 0.01,
    shadowStrength: 0.96,
    floorPivotY: 0.155,
    recommendedMood: 'golden',
    stage3dBgHex: '#E0D2BE',
    stage3dFloorHex: '#B68C5F',
  },
  'milan-showroom': {
    id: 'milan-showroom',
    label: '米兰高定秀场',
    shortLabel: '高定秀场',
    subtitle: '微水泥展墙 · 顶光玄武岩秀道',
    imageUrl: '/src/assets/images/scene_milan_showroom_1796881929781.jpg',
    fallbackGradient: 'linear-gradient(180deg, #1E2024 0%, #3E3A36 62%, #232428 100%)',
    swatchHex: '#353437',
    isDarkScene: true,
    ambientRgb: [0.76, 0.74, 0.72],
    floorBounceRgb: [0.46, 0.44, 0.42],
    sceneDarkness: 0.24,
    shadowStrength: 1.15,
    floorPivotY: 0.145,
    recommendedMood: 'runway-dark',
    stage3dBgHex: '#1D1E22',
    stage3dFloorHex: '#25272C',
  },
  'pure-cyclorama': {
    id: 'pure-cyclorama',
    label: '极简无影棚',
    shortLabel: '无影棚',
    subtitle: '纯色无缝背景 · 洞石圆台',
    imageUrl: null,
    fallbackGradient: 'linear-gradient(180deg, #E5E1D8 0%, #EEEBE4 75%, #DDD8CE 100%)',
    swatchHex: '#E8E5DD',
    isDarkScene: false,
    ambientRgb: [0.95, 0.94, 0.91],
    floorBounceRgb: [0.90, 0.88, 0.84],
    sceneDarkness: 0.0,
    shadowStrength: 0.88,
    floorPivotY: 0.14,
    recommendedMood: 'daylight',
    stage3dBgHex: '#DDD7CC',
    stage3dFloorHex: '#CFC8BC',
  },
};

export function isValidStudioSceneId(value: unknown): value is StudioSceneId {
  return typeof value === 'string' && value in STUDIO_SCENES;
}

export function resolveStudioScene(sceneId?: StudioSceneId | null): StudioSceneSpec {
  if (sceneId && isValidStudioSceneId(sceneId)) {
    return STUDIO_SCENES[sceneId];
  }
  return STUDIO_SCENES[DEFAULT_STUDIO_SCENE];
}
