import type { Garment, WeatherPresetId } from '../types/wardrobe';
import { normalizeGarment } from './dailyEngine';

export interface LiveWeatherCity {
  id: string;
  name: string;
  region: string;
  lat: number;
  lng: number;
}

export const LIVE_WEATHER_CITIES: LiveWeatherCity[] = [
  { id: 'singapore', name: '新加坡', region: '热带高湿', lat: 1.3521, lng: 103.8198 },
  { id: 'hongkong', name: '香港', region: '海滨暖湿', lat: 22.3193, lng: 114.1694 },
  { id: 'tokyo', name: '东京', region: '东亚温带', lat: 35.6762, lng: 139.6503 },
  { id: 'taipei', name: '台北', region: '亚热带季风', lat: 25.033, lng: 121.5654 },
  { id: 'paris', name: '巴黎', region: '西欧温带', lat: 48.8566, lng: 2.3522 },
  { id: 'london', name: '伦敦', region: '海洋微雨', lat: 51.5072, lng: -0.1276 },
  { id: 'sanfrancisco', name: '旧金山', region: '海湾大温差', lat: 37.7749, lng: -122.4194 },
];

export interface LiveDailyForecastEntry {
  dateIso: string;
  highC: number;
  lowC: number;
  rainPct: number;
  humidityPct: number;
  uvIndex: number;
  conditionText: string;
  weatherType: string;
  presetId: WeatherPresetId;
}

export interface LiveWeatherSnapshot {
  cityLabel: string;
  lat: number;
  lng: number;
  observedAt: string;
  source: 'google-weather' | 'open-meteo';
  attributionText: string;
  tempC: number;
  feelsLikeC: number;
  relativeHumidity: number;
  rainProbabilityPct: number;
  precipitationMm: number;
  uvIndex: number;
  windKmh: number;
  conditionText: string;
  weatherType: string;
  mappedPreset: WeatherPresetId;
  dailyForecast: LiveDailyForecastEntry[];
}

export type CareAdvisoryCategory =
  | 'humidity'
  | 'rain'
  | 'uv'
  | 'dry-static'
  | 'temp-swing'
  | 'comfortable';

export type CareSeverity = 'alert' | 'caution' | 'info';

export interface WeatherCareAdvisory {
  id: string;
  category: CareAdvisoryCategory;
  severity: CareSeverity;
  tagLabel: string;
  title: string;
  detail: string;
  matchedGarments: string[];
}

export interface HumidityComfortSummary {
  levelLabel: string;
  riskTag: string;
  description: string;
}

const RAINY_WEATHER_TYPES = new Set([
  'RAIN',
  'LIGHT_RAIN',
  'MODERATE_RAIN',
  'HEAVY_RAIN',
  'RAIN_SHOWERS',
  'LIGHT_RAIN_SHOWERS',
  'SCATTERED_SHOWERS',
  'HEAVY_RAIN_SHOWERS',
  'DRIZZLE',
  'THUNDERSTORM',
  'THUNDERSHOWER',
  'LIGHT_TO_MODERATE_RAIN',
  'MODERATE_TO_HEAVY_RAIN',
  'RAIN_AND_SNOW',
  'SLEET',
  'FREEZING_RAIN',
  'SHOWERS',
]);

const CONDITION_ZH_MAP: Record<string, string> = {
  CLEAR: '晴朗',
  MOSTLY_CLEAR: '大部晴朗',
  PARTLY_CLOUDY: '局部多云',
  MOSTLY_CLOUDY: '大部多云',
  CLOUDY: '阴天多云',
  WINDY: '微风扬尘',
  WIND_AND_RAIN: '风雨交加',
  LIGHT_RAIN_SHOWERS: '零星阵雨',
  CHANCE_OF_SHOWERS: '局地阵雨',
  SCATTERED_SHOWERS: '分散阵雨',
  RAIN_SHOWERS: '阵雨',
  HEAVY_RAIN_SHOWERS: '强阵雨',
  LIGHT_TO_MODERATE_RAIN: '小到中雨',
  MODERATE_TO_HEAVY_RAIN: '中到大雨',
  RAIN: '降雨',
  LIGHT_RAIN: '小雨',
  MODERATE_RAIN: '中雨',
  HEAVY_RAIN: '大雨',
  RAIN_PERIODICALLY_HEAVY: '间歇性强降雨',
  DRIZZLE: '毛毛细雨',
  THUNDERSTORM: '雷阵雨',
  THUNDERSHOWER: '雷雨',
  SNOW: '降雪',
  LIGHT_SNOW: '小雪',
  HEAVY_SNOW: '大雪',
  FOG: '轻雾',
  HAZE: '轻霾',
};

export function localizeWeatherCondition(
  weatherType: string | undefined,
  fallbackText?: string,
): string {
  const key = (weatherType ?? '').toUpperCase().trim();
  if (key && CONDITION_ZH_MAP[key]) return CONDITION_ZH_MAP[key];
  if (fallbackText && fallbackText.trim()) return fallbackText.trim();
  return '实时气象';
}

export function mapTelemetryToWeatherPreset(params: {
  tempC: number;
  highC?: number;
  lowC?: number;
  rainProbabilityPct: number;
  precipitationMm?: number;
  weatherType?: string;
}): WeatherPresetId {
  const { tempC, highC, lowC, rainProbabilityPct, precipitationMm = 0, weatherType = '' } = params;
  const normalizedType = weatherType.toUpperCase().trim();

  if (
    RAINY_WEATHER_TYPES.has(normalizedType) ||
    precipitationMm >= 0.4 ||
    rainProbabilityPct >= 50
  ) {
    return 'rainy';
  }

  const swing =
    typeof highC === 'number' && typeof lowC === 'number' ? Math.max(0, highC - lowC) : 0;

  if (tempC <= 14 || (typeof highC === 'number' && highC <= 15)) {
    return 'chilly';
  }
  if (tempC >= 27 || (typeof highC === 'number' && highC >= 29)) {
    return 'warm';
  }
  if (swing >= 9) {
    return 'temp-swing';
  }
  return 'mild';
}

export function classifyHumidityComfort(relativeHumidity: number): HumidityComfortSummary {
  const rh = Math.max(0, Math.min(100, Math.round(relativeHumidity)));
  if (rh >= 75) {
    return {
      levelLabel: '高湿预警',
      riskTag: '需防潮通风',
      description: '空气含湿量高，羊毛、羊绒与真丝易吸湿发闷，归家后需通风散湿并防霉。',
    };
  }
  if (rh >= 60) {
    return {
      levelLabel: '偏湿体感',
      riskTag: '优选透气',
      description: '湿度略偏高，建议精简叠穿层数，优先选择透气的桑蚕丝、府绸或精纺单层。',
    };
  }
  if (rh <= 34) {
    return {
      levelLabel: '干燥偏低',
      riskTag: '注意防静电',
      description: '空气偏干燥，羊毛外套与真丝内搭摩擦易起静电，出门前建议轻喷柔顺防静电喷雾。',
    };
  }
  return {
    levelLabel: '舒爽适宜',
    riskTag: '织物友好',
    description: '温湿度平衡，天然纤维垂坠感与皮具光泽均处于理想穿着状态。',
  };
}

export function generateWeatherCareAdvisories(
  snapshot: LiveWeatherSnapshot,
  wardrobe: Garment[],
): WeatherCareAdvisory[] {
  const available = wardrobe.map(normalizeGarment).filter((g) => g.status === 'available');
  const pickNames = (predicate: (g: Garment) => boolean, limit = 3): string[] =>
    available
      .filter(predicate)
      .slice(0, limit)
      .map((g) => g.name);

  const advisories: WeatherCareAdvisory[] = [];

  // 1. Rain Protection Advisory
  const isRainRisk =
    snapshot.rainProbabilityPct >= 45 ||
    snapshot.precipitationMm >= 0.3 ||
    RAINY_WEATHER_TYPES.has(snapshot.weatherType.toUpperCase());

  if (isRainRisk) {
    const waterSafe = pickNames((g) => Boolean(g.waterResistant) || g.fabric === 'leather', 3);
    const delicate = pickNames(
      (g) => g.fabric === 'silk' || g.fabric === 'wool' || g.silhouette === 'skirt',
      2,
    );
    advisories.push({
      id: 'care-rain',
      category: 'rain',
      severity: snapshot.rainProbabilityPct >= 65 || snapshot.precipitationMm >= 1 ? 'alert' : 'caution',
      tagLabel: '防雨护衣',
      title: `降水概率 ${Math.round(snapshot.rainProbabilityPct)}% · 优先防泼水外搭与皮质鞋履`,
      detail:
        waterSafe.length > 0
          ? `建议启用「${waterSafe[0]}」等耐湿单品并随身备伞；避开浅色长裙摆拖地，归家后及时用软布拭干皮鞋水渍并在阴凉处风干。`
          : '建议随身备折叠伞与耐湿鞋履，避免真丝、绒面或浅色长下装淋雨留水痕，归家后及时悬吊通风。',
      matchedGarments: waterSafe.length > 0 ? waterSafe : delicate,
    });
  }

  // 2. High Humidity / Anti-Moisture Advisory
  if (snapshot.relativeHumidity >= 72) {
    const moistureSensitive = pickNames(
      (g) => g.fabric === 'wool' || g.fabric === 'silk' || g.fabric === 'leather' || g.fabric === 'knit',
      3,
    );
    advisories.push({
      id: 'care-humidity',
      category: 'humidity',
      severity: snapshot.relativeHumidity >= 82 ? 'alert' : 'caution',
      tagLabel: '防潮防霉',
      title: `相对湿度 ${Math.round(snapshot.relativeHumidity)}% · 启动衣橱防潮与透湿护理`,
      detail:
        '高湿环境下羊毛、羊绒与真丝易吸湿泛潮，脱下后切勿立刻密闭挂回衣柜；请先在通风处阴干 2 小时，并检查换季区除湿盒与雪松木防潮块是否饱和。',
      matchedGarments: moistureSensitive,
    });
  } else if (snapshot.relativeHumidity <= 34) {
    // Dry Air / Anti-Static Advisory
    const staticProne = pickNames(
      (g) => g.fabric === 'silk' || g.fabric === 'wool' || g.fabric === 'knit',
      3,
    );
    advisories.push({
      id: 'care-dry-static',
      category: 'dry-static',
      severity: 'info',
      tagLabel: '干燥防静电',
      title: `相对湿度 ${Math.round(snapshot.relativeHumidity)}% · 丝毛叠穿防静电提示`,
      detail:
        '空气偏干燥时，精纺羊毛外套叠搭真丝裙或羊绒针织易产生吸附静电，穿前可在内衬轻喷防静电顺滑喷雾，兼顾垂坠线条。',
      matchedGarments: staticProne,
    });
  }

  // 3. UV Sun Protection & Fabric Colorfast Care
  if (snapshot.uvIndex >= 5) {
    const uvBreathable = pickNames(
      (g) =>
        g.fabric === 'cotton' ||
        g.fabric === 'silk' ||
        g.silhouette === 'shirt' ||
        g.silhouette === 'tee',
      3,
    );
    const highUv = snapshot.uvIndex >= 8;
    advisories.push({
      id: 'care-uv',
      category: 'uv',
      severity: highUv ? 'alert' : 'caution',
      tagLabel: '防晒护色',
      title: `紫外线指数 UV ${Math.round(snapshot.uvIndex)} · ${highUv ? '强日照防晒与真丝护色' : '物理防晒轻叠穿'}`,
      detail: highUv
        ? '强紫外线易导致天然桑蚕丝泛黄与深色织物褪色，建议外搭轻薄长袖府绸/亚麻衬衫做物理防晒，佩戴墨镜并减少正午直晒。'
        : '中强紫外线时段建议选用透气长袖衬衫或轻薄遮阳外搭，既修饰肩线又能保护浅色丝棉织物色牢度。',
      matchedGarments: uvBreathable,
    });
  }

  // 4. Wide Temperature Swing Advisory
  const todayFc = snapshot.dailyForecast[0];
  const swingC = todayFc ? Math.max(0, Math.round(todayFc.highC - todayFc.lowC)) : 0;
  if (swingC >= 9 && advisories.length < 3) {
    const layers = pickNames(
      (g) => g.silhouette === 'blazer' || g.silhouette === 'coat' || g.silhouette === 'jacket',
      3,
    );
    advisories.push({
      id: 'care-swing',
      category: 'temp-swing',
      severity: 'info',
      tagLabel: '温差护型',
      title: `今日昼夜温差 ${swingC}°C · 建议洋葱式可脱卸叠穿`,
      detail:
        '午后脱下西装或风衣手持时易起皱，建议沿肩线对折搭于臂弯或挂于宽肩衣架，避免长时间折叠压痕。',
      matchedGarments: layers,
    });
  }

  // 5. Fallback Ideal Comfort Care Note
  if (advisories.length === 0) {
    const featured = pickNames(
      (g) => g.fabric === 'silk' || g.fabric === 'wool' || g.category === 'outerwear',
      3,
    );
    advisories.push({
      id: 'care-comfort',
      category: 'comfortable',
      severity: 'info',
      tagLabel: '织物舒爽',
      title: `湿度 ${Math.round(snapshot.relativeHumidity)}% · UV ${Math.round(snapshot.uvIndex)} · 全天候织物友好`,
      detail:
        '今日温湿度与日照均处舒适区间，可放心穿着真丝、精纺羊毛与浅色皮具；归家后轻刷肩领浮尘并静置通风即可保持版型挺括。',
      matchedGarments: featured,
    });
  }

  return advisories.slice(0, 3);
}

/**
 * Normalizes a Google Maps Platform Weather API pair (`currentConditions:lookup` + `forecast/days:lookup`)
 * into our typed LiveWeatherSnapshot structure.
 */
export function normalizeGoogleWeatherPayload(params: {
  cityLabel: string;
  lat: number;
  lng: number;
  current: Record<string, unknown>;
  forecast?: Record<string, unknown> | null;
}): LiveWeatherSnapshot {
  const { cityLabel, lat, lng, current, forecast } = params;

  const tempObj = current.temperature as { degrees?: number } | undefined;
  const feelsObj = current.feelsLikeTemperature as { degrees?: number } | undefined;
  const condObj = current.weatherCondition as
    | { type?: string; description?: { text?: string } }
    | undefined;
  const precipObj = current.precipitation as
    | { probability?: { percent?: number }; qpf?: { quantity?: number } }
    | undefined;
  const windObj = current.wind as { speed?: { value?: number } } | undefined;
  const historyObj = current.currentConditionsHistory as
    | { maxTemperature?: { degrees?: number }; minTemperature?: { degrees?: number } }
    | undefined;

  const tempC = Math.round(Number(tempObj?.degrees ?? 21));
  const feelsLikeC = Math.round(Number(feelsObj?.degrees ?? tempC));
  const relativeHumidity = Math.max(
    0,
    Math.min(100, Math.round(Number(current.relativeHumidity ?? 55))),
  );
  const rainProbabilityPct = Math.max(
    0,
    Math.min(100, Math.round(Number(precipObj?.probability?.percent ?? 10))),
  );
  const precipitationMm = Math.max(0, Number(precipObj?.qpf?.quantity ?? 0));
  const uvIndex = Math.max(0, Math.round(Number(current.uvIndex ?? 3)));
  const windKmh = Math.max(0, Math.round(Number(windObj?.speed?.value ?? 10)));
  const weatherType = String(condObj?.type ?? 'CLEAR');
  const conditionText = localizeWeatherCondition(weatherType, condObj?.description?.text);

  const rawDays = Array.isArray(forecast?.forecastDays)
    ? (forecast?.forecastDays as Array<Record<string, unknown>>)
    : [];

  const dailyForecast: LiveDailyForecastEntry[] = rawDays.slice(0, 4).map((day, idx) => {
    const displayDate = day.displayDate as { year?: number; month?: number; day?: number } | undefined;
    const maxT = Math.round(
      Number((day.maxTemperature as { degrees?: number } | undefined)?.degrees ?? tempC + 2),
    );
    const minT = Math.round(
      Number((day.minTemperature as { degrees?: number } | undefined)?.degrees ?? tempC - 5),
    );
    const daytime = day.daytimeForecast as
      | {
          relativeHumidity?: number;
          uvIndex?: number;
          weatherCondition?: { type?: string; description?: { text?: string } };
          precipitation?: { probability?: { percent?: number } };
        }
      | undefined;
    const dRain = Math.max(
      0,
      Math.min(100, Math.round(Number(daytime?.precipitation?.probability?.percent ?? rainProbabilityPct))),
    );
    const dHumidity = Math.max(
      0,
      Math.min(100, Math.round(Number(daytime?.relativeHumidity ?? relativeHumidity))),
    );
    const dUv = Math.max(0, Math.round(Number(daytime?.uvIndex ?? uvIndex)));
    const dType = String(daytime?.weatherCondition?.type ?? weatherType);
    const dText = localizeWeatherCondition(dType, daytime?.weatherCondition?.description?.text);

    const now = new Date();
    now.setDate(now.getDate() + idx);
    const dateIso =
      displayDate?.year && displayDate?.month && displayDate?.day
        ? `${displayDate.year}-${String(displayDate.month).padStart(2, '0')}-${String(displayDate.day).padStart(2, '0')}`
        : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    return {
      dateIso,
      highC: maxT,
      lowC: minT,
      rainPct: dRain,
      humidityPct: dHumidity,
      uvIndex: dUv,
      conditionText: dText,
      weatherType: dType,
      presetId: mapTelemetryToWeatherPreset({
        tempC: Math.round((maxT + minT) / 2),
        highC: maxT,
        lowC: minT,
        rainProbabilityPct: dRain,
        weatherType: dType,
      }),
    };
  });

  const todayHigh = dailyForecast[0]?.highC ?? historyObj?.maxTemperature?.degrees ?? tempC + 2;
  const todayLow = dailyForecast[0]?.lowC ?? historyObj?.minTemperature?.degrees ?? tempC - 4;

  const isJpOrKr =
    (lat >= 24 && lat <= 46 && lng >= 122 && lng <= 154) &&
    (cityLabel.includes('东京') || cityLabel.includes('大阪') || cityLabel.includes('首尔'));

  return {
    cityLabel,
    lat,
    lng,
    observedAt: String(current.currentTime ?? new Date().toISOString()),
    source: 'google-weather',
    attributionText: isJpOrKr ? 'Google Weather · Weathernews Inc.' : 'Google Maps Weather API',
    tempC,
    feelsLikeC,
    relativeHumidity,
    rainProbabilityPct,
    precipitationMm,
    uvIndex,
    windKmh,
    conditionText,
    weatherType,
    mappedPreset: mapTelemetryToWeatherPreset({
      tempC,
      highC: Number(todayHigh),
      lowC: Number(todayLow),
      rainProbabilityPct,
      precipitationMm,
      weatherType,
    }),
    dailyForecast,
  };
}
