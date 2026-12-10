export type GarmentCategory = 'top' | 'outerwear' | 'bottom' | 'dress' | 'shoes';

export type GarmentSilhouette =
  | 'knit'
  | 'shirt'
  | 'tee'
  | 'coat'
  | 'blazer'
  | 'jacket'
  | 'trousers'
  | 'wide-pants'
  | 'skirt'
  | 'dress'
  | 'boots'
  | 'loafers';

export type FabricType = 'wool' | 'knit' | 'denim' | 'silk' | 'cotton' | 'leather';

export type SeasonTag = '四季' | '春秋' | '夏季' | '冬季';

export type GarmentSourceModule = 'yixu' | 'huashang';

export type GarmentStatus = 'available' | 'laundry' | 'dry-clean' | 'stored';

export type StorageZone =
  | '主卧挂衣区'
  | '折叠抽屉'
  | '玄关鞋柜'
  | '换季收纳箱'
  | '真空收纳袋'
  | '华裳专柜';

export type OccasionId = 'commute' | 'meeting' | 'casual' | 'date' | 'neo-chinese';

export type WeatherPresetId = 'chilly' | 'temp-swing' | 'mild' | 'warm' | 'rainy';

export type AccountDemoMode = 'demo' | 'fresh';

export interface Garment {
  id: string;
  name: string;
  brand: string;
  category: GarmentCategory;
  silhouette: GarmentSilhouette;
  fabric: FabricType;
  primaryColor: string;
  accentColor: string;
  season: SeasonTag;
  styleNote: string;
  /** Generated studio photography path or user-uploaded scanned cutout data URL */
  imageUrl?: string;
  /** Extracted seamless 256x256 fabric swatch data URL for live 3D mapping */
  swatchDataUrl?: string;
  /** Whether scanned/added by the user */
  isUserScanned?: boolean;
  scannedAt?: string;
  /** Origin module within 霓裳云枢 2.0 */
  sourceModule?: GarmentSourceModule;
  /** Thermal insulation level 1 (lightest) to 5 (heaviest coat) */
  warmthLevel?: 1 | 2 | 3 | 4 | 5;
  /** Whether suitable for rainy / damp days */
  waterResistant?: boolean;
  /** Suitable occasions */
  occasions?: OccasionId[];
  /** Physical closet status */
  status?: GarmentStatus;
  /** Physical storage location in home closet */
  storageLocation?: StorageZone;
  /** Optional purchase price (CNY) for CPW calculation */
  price?: number;
  /** Total logged wears */
  wearCount?: number;
  /** Wears since last wash/cleaning */
  wearsSinceWash?: number;
  /** Recommended wears before washing */
  washThreshold?: number;
  /** Last logged wear date YYYY-MM-DD */
  lastWornDate?: string;
}

export interface OutfitSelection {
  topId: string | null;
  outerwearId: string | null;
  bottomId: string | null;
  dressId: string | null;
  shoesId: string | null;
}

export type HairStyleId = 'sleek-bob' | 'long-straight' | 'updo-bun' | 'short-crop';

export type PoseId = 'natural' | 'editorial' | 'runway';

export type LightingMoodId = 'daylight' | 'golden' | 'runway-dark' | 'tokyo-night';

export type StudioSceneId =
  | 'atelier-gallery'
  | 'warm-closet'
  | 'oriental-courtyard'
  | 'paris-loft'
  | 'milan-showroom'
  | 'pure-cyclorama';

export type CameraViewId = 'full' | 'upper' | 'back' | 'detail';

export interface VirtualSelfProfile {
  displayName: string;
  heightCm: number;
  shoulderCm: number;
  chestCm: number;
  waistCm: number;
  hipCm: number;
  sleeveCm: number;
  skinToneHex: string;
  hairColorHex: string;
  hairStyle: HairStyleId;
  /** Optional user-uploaded portrait data URL for personal reference & avatar crest */
  portraitDataUrl: string | null;
}

export interface BodyRigScales {
  heightScale: number;
  shoulderScale: number;
  chestScale: number;
  waistScale: number;
  hipScale: number;
  sleeveScale: number;
  torsoHeightScale: number;
  legHeightScale: number;
}

export interface SavedLook {
  id: string;
  title: string;
  createdAt: string;
  lightingMood: LightingMoodId;
  outfit: OutfitSelection;
  garmentNames: string[];
  paletteHexes: string[];
  snapshotDataUrl?: string;
  note: string;
  occasion?: OccasionId;
  favorite?: boolean;
  includesHuashang?: boolean;
}

export interface WearLog {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  outfit: OutfitSelection;
  garmentIds: string[];
  garmentNames: string[];
  paletteHexes: string[];
  weather: WeatherPresetId;
  occasion: OccasionId;
  note?: string;
  source: 'today-pick' | 'fitting-adopt' | 'lookbook' | 'manual';
}

export interface DailyDecisionExplanation {
  totalScore: number;
  thermalScore: number;
  thermalNote: string;
  occasionScore: number;
  harmonyScore: number;
  harmonyLabel: string;
  freshnessScore: number;
  freshnessNote: string;
  excludedCounts: {
    laundry: number;
    dryClean: number;
    stored: number;
    yesterday: number;
  };
  includesHuashang: boolean;
  awakenedSleeperName?: string;
}

export interface DailyRecommendation {
  id: string;
  rankLabel: string;
  title: string;
  rationale: string;
  outfit: OutfitSelection;
  garments: Garment[];
  paletteHexes: string[];
  explanation: DailyDecisionExplanation;
  isPartial?: boolean;
  missingSlotHint?: string;
}

export interface StylistCritique {
  headline: string;
  critique: string;
  suggestion: string;
  occasion: string;
}

export type AppSection = 'today' | 'closet' | 'outfits' | 'fitting';
