import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Bookmark,
  BookmarkCheck,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Droplets,
  Loader2,
  LocateFixed,
  MapPin,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Sun,
  Thermometer,
  TrendingDown,
  TrendingUp,
  Umbrella,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AccountDemoMode,
  Garment,
  GarmentCategory,
  OccasionId,
  OutfitSelection,
  WeatherPresetId,
  WearLog,
} from '../types/wardrobe';
import {
  buildDynamicOutfitTitle,
  describeStorageLocations,
  generateDailyRecommendations,
  getSlotReplacementCandidates,
  normalizeGarment,
  OCCASION_META,
  swapGarmentInOutfit,
  WEATHER_PRESETS,
} from '../utils/dailyEngine';
import {
  analyzeOutfitHarmony,
  CATEGORY_LABELS,
  FABRIC_LABELS,
  resolveWornGarments,
} from '../utils/wardrobeLogic';
import {
  classifyHumidityComfort,
  LIVE_WEATHER_CITIES,
  type LiveWeatherCity,
  type LiveWeatherSnapshot,
  type WeatherCareAdvisory,
} from '../utils/weatherCare';
import { GarmentVisual } from './GarmentVisual';

interface TodayViewProps {
  wardrobe: Garment[];
  wearLogs: WearLog[];
  todayDate: string;
  weather: WeatherPresetId;
  occasion: OccasionId;
  includeHuashang: boolean;
  lockedGarmentId: string | null;
  accountMode: AccountDemoMode;
  liveWeather: LiveWeatherSnapshot | null;
  weatherLoading: boolean;
  weatherError: string | null;
  selectedCityId: string;
  careAdvisories: WeatherCareAdvisory[];
  onSelectCity: (city: LiveWeatherCity) => void;
  onLocateLiveWeather: () => void;
  onRefreshLiveWeather: () => void;
  onWeatherChange: (w: WeatherPresetId) => void;
  onOccasionChange: (o: OccasionId) => void;
  onToggleHuashang: (next: boolean) => void;
  onClearLockedGarment: () => void;
  onSwitchAccountMode: (mode: AccountDemoMode) => void;
  onLoadTrialCapsule: () => void;
  onOpenQuickAdd: () => void;
  onOpenDecompose: () => void;
  onSaveLookFromToday: (params: {
    title: string;
    outfit: OutfitSelection;
    occasion: OccasionId;
    note: string;
  }) => void;
  onPreviewInFitting: (outfit: OutfitSelection) => void;
  onAdoptForToday: (
    outfit: OutfitSelection,
    weather: WeatherPresetId,
    occasion: OccasionId,
  ) => void;
  onGoToCalendar: () => void;
}

const WEATHER_ORDER: WeatherPresetId[] = ['chilly', 'temp-swing', 'mild', 'warm', 'rainy'];
const OCCASION_ORDER: OccasionId[] = ['commute', 'meeting', 'casual', 'date', 'neo-chinese'];

interface ForecastDayPoint {
  dayKey: string;
  shortLabel: string;
  axisLabel: string;
  dateLabel: string;
  weekdayLabel: string;
  highC: number;
  lowC: number;
  swingC: number;
  rainPct: number;
  presetId: WeatherPresetId;
  conditionLabel: string;
  trendNote: string;
  stylingDirective: string;
  keyPieceName: string | null;
  deltaHigh: number;
}

const FORECAST_BLUEPRINTS: Record<
  WeatherPresetId,
  Array<{
    highC: number;
    lowC: number;
    rainPct: number;
    presetId: WeatherPresetId;
    conditionLabel: string;
    stylingDirective: string;
  }>
> = {
  'temp-swing': [
    {
      highC: 22,
      lowC: 10,
      rainPct: 10,
      presetId: 'temp-swing',
      conditionLabel: '晴朗大温差',
      stylingDirective: '洋葱式可脱卸外套 + 质感内搭，兼顾早晚防风与午后轻盈',
    },
    {
      highC: 18,
      lowC: 9,
      rainPct: 25,
      presetId: 'chilly',
      conditionLabel: '多云转凉',
      stylingDirective: '冷空气前锋南下，建议提前备好精纺大衣与保暖羊绒针织',
    },
    {
      highC: 15,
      lowC: 8,
      rainPct: 68,
      presetId: 'rainy',
      conditionLabel: '阵雨湿冷',
      stylingDirective: '防风防泼水长风衣 + 小牛皮短靴，避开浅色拖地裙摆',
    },
    {
      highC: 21,
      lowC: 13,
      rainPct: 15,
      presetId: 'mild',
      conditionLabel: '雨后回暖',
      stylingDirective: '气温回升趋稳，收腰西装或重磅真丝单穿即可保持利落气场',
    },
  ],
  chilly: [
    {
      highC: 15,
      lowC: 8,
      rainPct: 18,
      presetId: 'chilly',
      conditionLabel: '晴冷微风',
      stylingDirective: '双排扣羊毛大衣叠穿高领针织，确保核心保暖（CLO ≥ 1.1）',
    },
    {
      highC: 13,
      lowC: 6,
      rainPct: 20,
      presetId: 'chilly',
      conditionLabel: '持续偏冷',
      stylingDirective: '早晚接近 6°C，建议锁定厚呢外套、长裤与包踝短靴',
    },
    {
      highC: 17,
      lowC: 8,
      rainPct: 12,
      presetId: 'temp-swing',
      conditionLabel: '午后缓升',
      stylingDirective: '温差扩大至 9°C，可换轻盈西装或短皮衣配针织灵活调节',
    },
    {
      highC: 20,
      lowC: 12,
      rainPct: 10,
      presetId: 'mild',
      conditionLabel: '晴暖回升',
      stylingDirective: '显著回暖，减掉厚大衣改为西装单层或新中式丝绒马甲叠搭',
    },
  ],
  mild: [
    {
      highC: 24,
      lowC: 18,
      rainPct: 12,
      presetId: 'mild',
      conditionLabel: '和煦微风',
      stylingDirective: '全年最友好体感，单穿真丝/精纺衬衫或轻薄西装即可出彩',
    },
    {
      highC: 26,
      lowC: 19,
      rainPct: 10,
      presetId: 'warm',
      conditionLabel: '晴暖升温',
      stylingDirective: '午后略燥，优先透气府绸、重磅桑蚕丝斜裁裙或垂坠阔腿裤',
    },
    {
      highC: 22,
      lowC: 12,
      rainPct: 22,
      presetId: 'temp-swing',
      conditionLabel: '晴转大温差',
      stylingDirective: '晚间降温明显，出门随手带一件轻薄风衣或西装应对归途微凉',
    },
    {
      highC: 17,
      lowC: 11,
      rainPct: 62,
      presetId: 'rainy',
      conditionLabel: '零星微雨',
      stylingDirective: '备好防泼水外搭与皮质乐福/短靴，深色下装更耐雨天通勤',
    },
  ],
  warm: [
    {
      highC: 31,
      lowC: 25,
      rainPct: 15,
      presetId: 'warm',
      conditionLabel: '晴热少风',
      stylingDirective: '零厚重外搭，优选高透气桑蚕丝、凉感府绸与露踝乐福鞋',
    },
    {
      highC: 32,
      lowC: 26,
      rainPct: 20,
      presetId: 'warm',
      conditionLabel: '高温延续',
      stylingDirective: '浅米/月白高明度减热配色，防晒轻薄长袖衬衫替代厚外套',
    },
    {
      highC: 27,
      lowC: 21,
      rainPct: 55,
      presetId: 'rainy',
      conditionLabel: '午后雷阵雨',
      stylingDirective: '备折叠伞与耐湿鞋履，推荐利落九分裤或中长裙避开积水',
    },
    {
      highC: 23,
      lowC: 17,
      rainPct: 14,
      presetId: 'mild',
      conditionLabel: '雨后转舒爽',
      stylingDirective: '暑气消退，可回归结构感西装或真丝百褶裙轻叠穿层次',
    },
  ],
  rainy: [
    {
      highC: 18,
      lowC: 12,
      rainPct: 75,
      presetId: 'rainy',
      conditionLabel: '绵密微雨',
      stylingDirective: '防泼水长风衣 + 小牛皮短靴为主力，避免浅色长裙摆沾湿',
    },
    {
      highC: 16,
      lowC: 10,
      rainPct: 58,
      presetId: 'rainy',
      conditionLabel: '阴有小雨',
      stylingDirective: '湿冷体感放大，建议内搭高领羊绒针织并提前烘干待洗衣物',
    },
    {
      highC: 20,
      lowC: 10,
      rainPct: 18,
      presetId: 'temp-swing',
      conditionLabel: '雨霁转晴',
      stylingDirective: '放晴但早晚温差拉大，适合大衣/皮衣配轻盈内搭随时脱卸',
    },
    {
      highC: 23,
      lowC: 15,
      rainPct: 8,
      presetId: 'mild',
      conditionLabel: '朗晴舒适',
      stylingDirective: '高光晴日回归，唤醒浅色针织与真丝裙装展现织物垂坠光泽',
    },
  ],
};

function buildThreeDayForecast(
  todayDate: string,
  activeWeather: WeatherPresetId,
  wardrobe: Garment[],
  liveWeather?: LiveWeatherSnapshot | null,
): ForecastDayPoint[] {
  const [y, m, d] = todayDate.split('-').map(Number);
  const baseDate = new Date(y || 2026, (m || 12) - 1, d || 9);
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const shortLabels = ['今日', '明日', '后日', '大后天'];

  const available = wardrobe.map(normalizeGarment).filter((g) => g.status === 'available');
  const pickKeyPiece = (presetId: WeatherPresetId): string | null => {
    if (available.length === 0) return null;
    if (presetId === 'rainy') {
      const wet =
        available.find((g) => g.waterResistant && g.category === 'outerwear') ??
        available.find((g) => g.waterResistant) ??
        available.find((g) => g.category === 'outerwear');
      return wet?.name ?? available[0].name;
    }
    if (presetId === 'chilly') {
      const warm = [...available]
        .filter((g) => g.category === 'outerwear')
        .sort((a, b) => (b.warmthLevel ?? 3) - (a.warmthLevel ?? 3))[0];
      return warm?.name ?? available[0].name;
    }
    if (presetId === 'temp-swing') {
      const layer =
        available.find((g) => g.silhouette === 'blazer' || g.silhouette === 'coat' || g.silhouette === 'jacket') ??
        available.find((g) => g.category === 'outerwear');
      return layer?.name ?? available[0].name;
    }
    if (presetId === 'warm') {
      const airy = available.find(
        (g) => g.fabric === 'silk' || g.fabric === 'cotton' || g.category === 'dress',
      );
      return airy?.name ?? available[0].name;
    }
    const balanced = available.find(
      (g) => g.silhouette === 'blazer' || g.fabric === 'silk' || g.category === 'top',
    );
    return balanced?.name ?? available[0].name;
  };

  if (
    liveWeather &&
    liveWeather.dailyForecast.length >= 2 &&
    activeWeather === liveWeather.mappedPreset
  ) {
    const liveDays = liveWeather.dailyForecast.slice(0, 4);
    const todayHigh = liveDays[0].highC;
    return liveDays.map((entry, idx) => {
      const [fy, fm, fd] = entry.dateIso.split('-').map(Number);
      const dt =
        fy && fm && fd
          ? new Date(fy, fm - 1, fd)
          : (() => {
              const fallback = new Date(baseDate);
              fallback.setDate(baseDate.getDate() + idx);
              return fallback;
            })();
      const dateLabel = `${dt.getMonth() + 1}/${dt.getDate()}`;
      const weekdayLabel = weekdays[dt.getDay()];
      const swingC = Math.max(0, entry.highC - entry.lowC);
      const deltaHigh = entry.highC - todayHigh;
      const trendNote =
        idx === 0
          ? `实时监测 · 湿度 ${liveWeather.relativeHumidity}%`
          : entry.rainPct >= 50
            ? `降雨概率 ${entry.rainPct}%`
            : deltaHigh <= -3
              ? `较今日降温 ${Math.abs(deltaHigh)}°C`
              : deltaHigh >= 3
                ? `较今日回暖 +${deltaHigh}°C`
                : swingC >= 9
                  ? `昼夜温差 ${swingC}°C`
                  : `相对湿度 ${entry.humidityPct}%`;
      const directive =
        FORECAST_BLUEPRINTS[entry.presetId]?.[0]?.stylingDirective ??
        '按实时温湿度与场合灵活增减外搭层次';

      return {
        dayKey: entry.dateIso || `${dt.getFullYear()}-${dt.getMonth() + 1}-${dt.getDate()}`,
        shortLabel: shortLabels[idx] ?? `+${idx}天`,
        axisLabel: `${shortLabels[idx] ?? ''} ${dateLabel}`,
        dateLabel,
        weekdayLabel,
        highC: entry.highC,
        lowC: entry.lowC,
        swingC,
        rainPct: entry.rainPct,
        presetId: entry.presetId,
        conditionLabel: entry.conditionText,
        trendNote,
        stylingDirective: directive,
        keyPieceName: pickKeyPiece(entry.presetId),
        deltaHigh,
      };
    });
  }

  const blueprint = FORECAST_BLUEPRINTS[activeWeather];
  const todayHigh = blueprint[0].highC;

  return blueprint.map((step, idx) => {
    const dt = new Date(baseDate);
    dt.setDate(baseDate.getDate() + idx);
    const dateLabel = `${dt.getMonth() + 1}/${dt.getDate()}`;
    const weekdayLabel = weekdays[dt.getDay()];
    const swingC = step.highC - step.lowC;
    const deltaHigh = step.highC - todayHigh;
    const trendNote =
      idx === 0
        ? `当前基准 · 温差 ${swingC}°C`
        : step.rainPct >= 50
          ? `降雨概率 ${step.rainPct}%`
          : deltaHigh <= -3
            ? `较今日降温 ${Math.abs(deltaHigh)}°C`
            : deltaHigh >= 3
              ? `较今日回暖 +${deltaHigh}°C`
              : swingC >= 9
                ? `昼夜温差 ${swingC}°C`
                : '气温平稳过渡';

    return {
      dayKey: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`,
      shortLabel: shortLabels[idx],
      axisLabel: `${shortLabels[idx]} ${dateLabel}`,
      dateLabel,
      weekdayLabel,
      highC: step.highC,
      lowC: step.lowC,
      swingC,
      rainPct: step.rainPct,
      presetId: step.presetId,
      conditionLabel: step.conditionLabel,
      trendNote,
      stylingDirective: step.stylingDirective,
      keyPieceName: pickKeyPiece(step.presetId),
      deltaHigh,
    };
  });
}

function WeatherIcon({ id }: { id: WeatherPresetId }) {
  switch (id) {
    case 'chilly':
      return <Wind className="w-3.5 h-3.5 shrink-0" />;
    case 'temp-swing':
      return <Thermometer className="w-3.5 h-3.5 shrink-0" />;
    case 'mild':
      return <Sun className="w-3.5 h-3.5 shrink-0" />;
    case 'warm':
      return <Sun className="w-3.5 h-3.5 shrink-0" />;
    case 'rainy':
      return <CloudRain className="w-3.5 h-3.5 shrink-0" />;
  }
}

function CareCategoryIcon({ category }: { category: WeatherCareAdvisory['category'] }) {
  switch (category) {
    case 'humidity':
      return <Droplets className="w-4 h-4 shrink-0" />;
    case 'rain':
      return <Umbrella className="w-4 h-4 shrink-0" />;
    case 'uv':
      return <Sun className="w-4 h-4 shrink-0" />;
    case 'dry-static':
      return <Zap className="w-4 h-4 shrink-0" />;
    case 'temp-swing':
      return <Thermometer className="w-4 h-4 shrink-0" />;
    default:
      return <ShieldAlert className="w-4 h-4 shrink-0" />;
  }
}

export function TodayView({
  wardrobe,
  wearLogs,
  todayDate,
  weather,
  occasion,
  includeHuashang,
  lockedGarmentId,
  accountMode,
  liveWeather,
  weatherLoading,
  weatherError,
  selectedCityId,
  careAdvisories,
  onSelectCity,
  onLocateLiveWeather,
  onRefreshLiveWeather,
  onWeatherChange,
  onOccasionChange,
  onToggleHuashang,
  onClearLockedGarment,
  onSwitchAccountMode,
  onLoadTrialCapsule,
  onOpenQuickAdd,
  onOpenDecompose,
  onSaveLookFromToday,
  onPreviewInFitting,
  onAdoptForToday,
  onGoToCalendar,
}: TodayViewProps) {
  const [expandedExplainId, setExpandedExplainId] = useState<string | null>(null);
  const [cardOutfitOverrides, setCardOutfitOverrides] = useState<
    Record<string, OutfitSelection>
  >({});
  const [savedCardKeys, setSavedCardKeys] = useState<Record<string, string>>({});
  const [activeSwapTarget, setActiveSwapTarget] = useState<{
    cardId: string;
    category: GarmentCategory;
    currentId: string;
  } | null>(null);
  const [editingTodayLog, setEditingTodayLog] = useState(false);
  const [showForecastPanel, setShowForecastPanel] = useState(true);

  const humiditySummary = useMemo(
    () => (liveWeather ? classifyHumidityComfort(liveWeather.relativeHumidity) : null),
    [liveWeather],
  );

  const forecastSeries = useMemo(
    () => buildThreeDayForecast(todayDate, weather, wardrobe, liveWeather),
    [todayDate, weather, wardrobe, liveWeather],
  );
  const upcomingThreeDays = useMemo(() => forecastSeries.slice(1), [forecastSeries]);
  const forecastTempBounds = useMemo(() => {
    const lows = forecastSeries.map((p) => p.lowC);
    const highs = forecastSeries.map((p) => p.highC);
    return [Math.max(0, Math.min(...lows) - 3), Math.max(...highs) + 3] as [number, number];
  }, [forecastSeries]);
  const forecastHeadline = useMemo(() => {
    const future = forecastSeries.slice(1);
    const rainDay = future.find((d) => d.rainPct >= 50);
    const minDelta = Math.min(...future.map((d) => d.deltaHigh));
    const maxDelta = Math.max(...future.map((d) => d.deltaHigh));
    if (rainDay) {
      return `${rainDay.shortLabel}（${rainDay.dateLabel}）降雨概率 ${rainDay.rainPct}%，建议提前预留防泼水外套与皮靴`;
    }
    if (minDelta <= -4) {
      return `未来 3 天最高降温 ${Math.abs(minDelta)}°C，建议提前检查大衣与保暖针织的洁净状态`;
    }
    if (maxDelta >= 4) {
      return `未来 3 天逐步回暖 +${maxDelta}°C，可准备轻盈西装与真丝/府绸过渡单品`;
    }
    return '未来 3 天昼夜温差起伏明显，优先可脱卸叠穿结构保持全天体面';
  }, [forecastSeries]);

  const engineResult = useMemo(
    () =>
      generateDailyRecommendations({
        wardrobe,
        wearLogs,
        weather,
        occasion,
        includeHuashang,
        lockedGarmentId,
        todayDate,
      }),
    [wardrobe, wearLogs, weather, occasion, includeHuashang, lockedGarmentId, todayDate],
  );

  const todayLog = useMemo(
    () => wearLogs.find((l) => l.date === todayDate) ?? null,
    [wearLogs, todayDate],
  );

  const todayLoggedGarments = useMemo(() => {
    if (!todayLog) return [];
    return resolveWornGarments(todayLog.outfit, wardrobe).list;
  }, [todayLog, wardrobe]);

  const lockedGarment = useMemo(
    () => (lockedGarmentId ? wardrobe.find((g) => g.id === lockedGarmentId) ?? null : null),
    [lockedGarmentId, wardrobe],
  );

  const formattedDate = useMemo(() => {
    const [y, m, d] = todayDate.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    return `${m} 月 ${d} 日 · ${weekdays[dt.getDay()]}`;
  }, [todayDate]);

  const effectiveIncludeHuashang = includeHuashang || occasion === 'neo-chinese';
  const { excludedCounts } = engineResult;
  const totalUnavailable =
    excludedCounts.laundry + excludedCounts.dryClean + excludedCounts.stored;

  const handleSwapInCard = (cardId: string, baseOutfit: OutfitSelection, garment: Garment) => {
    const current = cardOutfitOverrides[cardId] ?? baseOutfit;
    setCardOutfitOverrides((prev) => ({
      ...prev,
      [cardId]: swapGarmentInOutfit(current, garment),
    }));
    setActiveSwapTarget(null);
  };

  const handleSwapInTodayLog = (garment: Garment) => {
    if (!todayLog) return;
    const nextOutfit = swapGarmentInOutfit(todayLog.outfit, garment);
    onAdoptForToday(nextOutfit, todayLog.weather, todayLog.occasion);
  };

  return (
    <main className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-8 pb-24 md:pb-12 space-y-6">
      {/* Workspace Header + Account Roadshow Switch */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#E3E0D8]">
        <div>
          <p className="text-xs text-[#737069] tracking-wide">
            {formattedDate} · 个人衣橱默认私有 · 与华裳共享试衣工作台
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#161618] mt-1">
            今日怎么穿
          </h1>
        </div>

        {/* Roadshow Account Switcher (Clean Segmented Control inside workspace, not header) */}
        <div
          className="inline-flex items-center p-1 rounded-lg bg-[#EAE7DF] self-start md:self-auto"
          role="group"
          aria-label="路演账号状态切换"
        >
          <button
            type="button"
            onClick={() => onSwitchAccountMode('demo')}
            aria-pressed={accountMode === 'demo'}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              accountMode === 'demo'
                ? 'bg-white text-[#161618] shadow-xs'
                : 'text-[#62605A] hover:text-[#161618]'
            }`}
          >
            演示号衣橱
          </button>
          <button
            type="button"
            onClick={() => onSwitchAccountMode('fresh')}
            aria-pressed={accountMode === 'fresh'}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              accountMode === 'fresh'
                ? 'bg-white text-[#161618] shadow-xs'
                : 'text-[#62605A] hover:text-[#161618]'
            }`}
          >
            新账号冷启动（0件）
          </button>
        </div>
      </div>

      {/* Today Logged Confirmation Banner */}
      {todayLog && (
        <section
          aria-label="今日实际穿着记录"
          className="rounded-xl bg-white border border-[#D8D3C7] p-5 space-y-4"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-4 min-w-0">
              {todayLoggedGarments.length > 0 && (
                <div className="hidden sm:flex items-center -space-x-2 shrink-0 pt-0.5">
                  {todayLoggedGarments.slice(0, 4).map((g) => (
                    <div
                      key={g.id}
                      className="w-12 h-14 rounded-md overflow-hidden border-2 border-white shadow-xs bg-[#F1F0EC]"
                      title={g.name}
                    >
                      <GarmentVisual garment={g} className="w-full h-full" />
                    </div>
                  ))}
                </div>
              )}
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#6B5A3E] font-medium">
                  <span className="inline-flex items-center gap-1 text-[#161618]">
                    <Check className="w-3.5 h-3.5 text-[#8A6D3B]" />
                    <span>今日穿着已记录</span>
                  </span>
                  <span>·</span>
                  <span>{WEATHER_PRESETS[todayLog.weather].label}</span>
                  <span>·</span>
                  <span>{OCCASION_META[todayLog.occasion].label}</span>
                </div>
                <p className="font-display text-xl font-semibold text-[#161618]">
                  {todayLog.garmentNames.join(' · ')}
                </p>
                {todayLoggedGarments.length > 0 && (
                  <p className="inline-flex items-center gap-1.5 text-xs text-[#5E5C56]">
                    <MapPin className="w-3.5 h-3.5 text-[#8A6D3B] shrink-0" />
                    <span>
                      取衣位置：{describeStorageLocations(todayLoggedGarments)}
                    </span>
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setEditingTodayLog((v) => !v)}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[#D6D2C9] text-[#161618] hover:border-[#18181B] transition-colors whitespace-nowrap cursor-pointer"
              >
                {editingTodayLog ? '收起微调' : '临时换了一件'}
              </button>
              <button
                type="button"
                onClick={() => onPreviewInFitting(todayLog.outfit)}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[#D6D2C9] text-[#161618] hover:border-[#18181B] transition-colors whitespace-nowrap cursor-pointer"
              >
                去试衣间查看
              </button>
              <button
                type="button"
                onClick={onGoToCalendar}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#18181B] text-[#F4F4F2] hover:bg-[#2E2E33] transition-colors whitespace-nowrap cursor-pointer"
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>查看穿着日历</span>
              </button>
            </div>
          </div>

          {editingTodayLog && (
            <div className="pt-4 border-t border-[#ECEAE2] space-y-3">
              <p className="text-xs font-medium text-[#4A4945]">
                点选当前可穿单品，直接替换今天实际穿着中的对应品类（穿着次数会自动修正，不重复计数）：
              </p>
              <div className="flex flex-wrap gap-2">
                {wardrobe
                  .map(normalizeGarment)
                  .filter(
                    (g) =>
                      g.status === 'available' &&
                      !todayLog.garmentIds.includes(g.id),
                  )
                  .map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => handleSwapInTodayLog(g)}
                      className="inline-flex items-center gap-2 px-3 py-1.5 text-xs rounded-lg border border-[#E0DDD5] bg-[#FAF9F6] hover:border-[#18181B] text-[#161618] transition-colors cursor-pointer"
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                        style={{ backgroundColor: g.primaryColor }}
                      />
                      <span>
                        换{CATEGORY_LABELS[g.category].slice(0, 2)}：{g.name}
                      </span>
                    </button>
                  ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Locked Sleeper Awakening Banner */}
      {lockedGarment && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#F2ECE0] border border-[#DFD2B8]">
          <div className="flex items-center gap-2.5 min-w-0 text-xs text-[#3C3323]">
            <Sparkles className="w-4 h-4 text-[#8A6D3B] shrink-0" />
            <span className="truncate">
              已围绕沉睡单品 <strong>「{lockedGarment.name}」</strong> 生成今日唤醒方案
            </span>
          </div>
          <button
            type="button"
            onClick={onClearLockedGarment}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#5D4C2F] hover:text-[#161618] shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>取消锁定</span>
          </button>
        </div>
      )}

      {/* Condition Input Desk: Weather + Occasion + Huashang Toggle (hidden when closet is empty so cold-start stays above the mobile fold) */}
      {engineResult.coldStartState !== 'empty' && (
        <section
          aria-label="今日天气与场合条件"
          className="rounded-xl bg-[#FAF9F6] border border-[#E3E0D8] p-4 sm:p-5 space-y-4"
        >
          {/* Live Weather & Humidity Telemetry + Automatic Garment Care Strip */}
          <div
            data-testid="live-weather-care-panel"
            className="pb-4 border-b border-[#EAE7DF] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-[#161618] whitespace-nowrap">
                  实时气象与湿度监测
                </span>
                <select
                  aria-label="选择实时气象监测城市"
                  value={selectedCityId}
                  onChange={(e) => {
                    const found = LIVE_WEATHER_CITIES.find((c) => c.id === e.target.value);
                    if (found) onSelectCity(found);
                  }}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#DAD7CF] bg-white text-[#161618] focus:outline-none focus:border-[#18181B] cursor-pointer"
                >
                  {selectedCityId === 'custom' && (
                    <option value="custom">
                      {liveWeather?.cityLabel || '当前位置'}（GPS 定位）
                    </option>
                  )}
                  {LIVE_WEATHER_CITIES.map((city) => (
                    <option key={city.id} value={city.id}>
                      {city.name} · {city.region}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={onLocateLiveWeather}
                  disabled={weatherLoading}
                  data-testid="locate-live-weather-btn"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#DFDCD4] bg-white text-[#3F3D39] hover:border-[#18181B] hover:text-[#161618] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  <span>定位当前位置</span>
                </button>
                <button
                  type="button"
                  onClick={onRefreshLiveWeather}
                  disabled={weatherLoading}
                  aria-label="刷新实时气象"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#DFDCD4] bg-white text-[#3F3D39] hover:border-[#18181B] hover:text-[#161618] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${weatherLoading ? 'animate-spin' : ''}`} />
                  <span>刷新</span>
                </button>
              </div>

              {liveWeather && (
                <span className="text-[11px] text-[#737069] font-mono-num">
                  数据源：{liveWeather.attributionText}
                </span>
              )}
            </div>

            {weatherLoading && !liveWeather ? (
              <div className="rounded-lg bg-white border border-[#E6E3DB] px-4 py-3.5 flex items-center gap-2.5 text-xs text-[#6E6C66]">
                <Loader2 className="w-4 h-4 animate-spin text-[#8A6D3B] shrink-0" />
                <span>正在同步实时气温、相对湿度、降水概率与紫外线指数…</span>
              </div>
            ) : liveWeather ? (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div className="rounded-lg bg-white border border-[#E6E3DB] px-3 py-2.5">
                  <p className="text-[11px] text-[#737069]">实时气温 · {liveWeather.cityLabel}</p>
                  <p className="mt-1 font-mono-num text-lg font-semibold text-[#161618]">
                    {liveWeather.tempC}°C
                  </p>
                  <p className="text-[11px] text-[#5E5C56] truncate">
                    体感 {liveWeather.feelsLikeC}°C · {liveWeather.conditionText}
                  </p>
                </div>

                <div
                  className={`rounded-lg border px-3 py-2.5 ${
                    liveWeather.relativeHumidity >= 75
                      ? 'bg-[#FBF7EE] border-[#DEC99B]'
                      : 'bg-white border-[#E6E3DB]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-[11px] text-[#737069]">相对湿度</p>
                    <span className="text-[10px] font-semibold text-[#7A633C] whitespace-nowrap">
                      {humiditySummary?.riskTag}
                    </span>
                  </div>
                  <p className="mt-1 font-mono-num text-lg font-semibold text-[#161618]">
                    {liveWeather.relativeHumidity}%
                  </p>
                  <p className="text-[11px] text-[#5E5C56] truncate">
                    {humiditySummary?.levelLabel}
                  </p>
                </div>

                <div
                  className={`rounded-lg border px-3 py-2.5 ${
                    liveWeather.rainProbabilityPct >= 45
                      ? 'bg-[#F3F6F9] border-[#C5D3E0]'
                      : 'bg-white border-[#E6E3DB]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-[11px] text-[#737069]">降水概率</p>
                    {liveWeather.rainProbabilityPct >= 45 && (
                      <span className="text-[10px] font-semibold text-[#3B556E] whitespace-nowrap">
                        防雨提示
                      </span>
                    )}
                  </div>
                  <p className="mt-1 font-mono-num text-lg font-semibold text-[#161618]">
                    {liveWeather.rainProbabilityPct}%
                  </p>
                  <p className="text-[11px] text-[#5E5C56] truncate">
                    {liveWeather.precipitationMm > 0
                      ? `当前降水 ${liveWeather.precipitationMm} mm`
                      : liveWeather.rainProbabilityPct >= 45
                        ? '外出备伞与防泼水外搭'
                        : '降雨风险较低'}
                  </p>
                </div>

                <div
                  className={`rounded-lg border px-3 py-2.5 ${
                    liveWeather.uvIndex >= 6
                      ? 'bg-[#FCF6EE] border-[#E3C8A8]'
                      : 'bg-white border-[#E6E3DB]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-[11px] text-[#737069]">紫外线 UV</p>
                    {liveWeather.uvIndex >= 6 && (
                      <span className="text-[10px] font-semibold text-[#8A5A2B] whitespace-nowrap">
                        防晒护色
                      </span>
                    )}
                  </div>
                  <p className="mt-1 font-mono-num text-lg font-semibold text-[#161618]">
                    UV {liveWeather.uvIndex}
                  </p>
                  <p className="text-[11px] text-[#5E5C56] truncate">
                    {liveWeather.uvIndex >= 8
                      ? '极强紫外线 · 避强光直晒'
                      : liveWeather.uvIndex >= 6
                        ? '强紫外线 · 保护桑蚕丝/深色'
                        : liveWeather.uvIndex >= 3
                          ? '中等紫外线'
                          : '低紫外线 · 日照柔和'}
                  </p>
                </div>

                <div className="col-span-2 sm:col-span-1 rounded-lg bg-white border border-[#E6E3DB] px-3 py-2.5">
                  <p className="text-[11px] text-[#737069]">风速与匹配档位</p>
                  <p className="mt-1 font-mono-num text-lg font-semibold text-[#161618]">
                    {liveWeather.windKmh} <span className="text-xs font-normal text-[#737069]">km/h</span>
                  </p>
                  <p className="text-[11px] text-[#7A633C] truncate">
                    自动匹配：{WEATHER_PRESETS[liveWeather.mappedPreset].label}
                  </p>
                </div>
              </div>
            ) : weatherError ? (
              <div className="rounded-lg bg-white border border-[#E6D6D3] px-3.5 py-2.5 text-xs text-[#7D3A32] flex items-center justify-between gap-3">
                <span>{weatherError}</span>
                <button
                  type="button"
                  onClick={onRefreshLiveWeather}
                  className="text-xs font-medium underline underline-offset-2 text-[#161618] shrink-0 cursor-pointer"
                >
                  重新检测
                </button>
              </div>
            ) : null}

            {/* Automatic Garment Care Advisories (Anti-Humidity / Rain / UV / Anti-Static) */}
            {careAdvisories.length > 0 && (
              <div
                data-testid="weather-care-advisories"
                className="grid grid-cols-1 md:grid-cols-3 gap-2.5"
              >
                {careAdvisories.slice(0, 3).map((adv) => {
                  const toneClasses =
                    adv.severity === 'alert'
                      ? 'bg-white border-[#D9B98A] text-[#6B4E23]'
                      : adv.severity === 'caution'
                        ? 'bg-white border-[#CDD6DF] text-[#334A61]'
                        : 'bg-white border-[#E4E1D9] text-[#5B5852]';
                  return (
                    <div
                      key={adv.id}
                      className={`rounded-lg border p-3 space-y-1.5 ${toneClasses}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
                          <CareCategoryIcon category={adv.category} />
                          <span>{adv.tagLabel}</span>
                        </span>
                        <span className="text-[10px] font-medium text-[#7A7770] whitespace-nowrap">
                          {adv.severity === 'alert'
                            ? '重点防护'
                            : adv.severity === 'caution'
                              ? '建议关注'
                              : '日常养护'}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-[#161618] leading-snug">
                        {adv.title}
                      </p>
                      <p className="text-[11px] text-[#5E5C56] leading-relaxed">
                        {adv.detail}
                      </p>
                      {adv.matchedGarments.length > 0 && (
                        <p className="text-[11px] text-[#7A633C] truncate pt-0.5">
                          关联单品：{adv.matchedGarments.join('、')}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Weather Presets */}
            <div className="lg:col-span-7 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#161618] shrink-0">今日体感天气</span>
                <span className="text-[11px] text-[#737069] truncate">
                  {WEATHER_PRESETS[weather].summary}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {WEATHER_ORDER.map((id) => {
                  const preset = WEATHER_PRESETS[id];
                  const active = weather === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        onWeatherChange(id);
                        setCardOutfitOverrides({});
                      }}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer min-h-[36px] ${
                        active
                          ? 'bg-[#18181B] text-[#F4F4F2] border-[#18181B]'
                          : 'bg-white text-[#4A4945] border-[#DFDCD4] hover:border-[#18181B]'
                      }`}
                    >
                      <WeatherIcon id={id} />
                      <span>{preset.label}</span>
                      <span
                        className={`font-mono-num text-[11px] ${
                          active ? 'text-[#C8C6C0]' : 'text-[#827F78]'
                        }`}
                      >
                        {preset.tempRange}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Occasion Selector */}
            <div className="lg:col-span-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#161618] shrink-0">今日主要场合</span>
                <span className="text-[11px] text-[#737069] truncate">
                  {OCCASION_META[occasion].shortNote}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {OCCASION_ORDER.map((id) => {
                  const meta = OCCASION_META[id];
                  const active = occasion === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        onOccasionChange(id);
                        setCardOutfitOverrides({});
                      }}
                      aria-pressed={active}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer min-h-[36px] ${
                        active
                          ? 'bg-[#18181B] text-[#F4F4F2] border-[#18181B]'
                          : 'bg-white text-[#4A4945] border-[#DFDCD4] hover:border-[#18181B]'
                      }`}
                    >
                      {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3-Day Temperature Trend Line Chart (Recharts) & Styling Forecast */}
          <div
            className="pt-4 border-t border-[#EAE7DF] space-y-3"
            data-testid="three-day-forecast-panel"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
                <span className="text-xs font-semibold text-[#161618] whitespace-nowrap">
                  未来 3 天气温趋势与穿搭预测
                </span>
                <span className="text-[11px] text-[#7A633C] truncate">
                  {forecastHeadline}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowForecastPanel((v) => !v)}
                aria-expanded={showForecastPanel}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#5E5C56] hover:text-[#161618] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{showForecastPanel ? '收起趋势图' : '展开趋势图'}</span>
                {showForecastPanel ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {showForecastPanel && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch pt-1">
                {/* Left: Recharts Temperature Line Chart */}
                <div className="lg:col-span-7 rounded-lg bg-white border border-[#E6E3DB] p-4 flex flex-col justify-between gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6E6C66]">
                    <div className="flex items-center gap-4">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-0.5 bg-[#8A6D3B] inline-block" />
                        <span>日间最高温 (°C)</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-0.5 bg-[#3E4C59] inline-block border-t border-dashed border-[#3E4C59]" />
                        <span>早晚最低温 (°C)</span>
                      </span>
                    </div>
                    <span className="font-mono-num text-[#7A7770]">
                      基准：{WEATHER_PRESETS[weather].label} {WEATHER_PRESETS[weather].tempRange}
                    </span>
                  </div>

                  <div
                    className="w-full h-[188px] min-w-0"
                    data-testid="temperature-trend-chart"
                  >
                    <ResponsiveContainer width="100%" height={188}>
                      <ComposedChart
                        data={forecastSeries}
                        margin={{ top: 12, right: 16, left: -16, bottom: 2 }}
                      >
                        <defs>
                          <linearGradient id="yixuHighTempFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#8A6D3B" stopOpacity={0.22} />
                            <stop offset="95%" stopColor="#8A6D3B" stopOpacity={0.01} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          stroke="#ECE9E1"
                          strokeDasharray="3 3"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="axisLabel"
                          tick={{ fill: '#5E5C56', fontSize: 11 }}
                          axisLine={{ stroke: '#E3E0D8' }}
                          tickLine={false}
                        />
                        <YAxis
                          domain={forecastTempBounds}
                          tick={{ fill: '#7A7770', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v: number) => `${v}°`}
                        />
                        <Tooltip
                          cursor={{ stroke: '#C6B38E', strokeDasharray: '3 3' }}
                          content={({ active, payload }) => {
                            if (!active || !payload || payload.length === 0) return null;
                            const pt = payload[0]?.payload as ForecastDayPoint | undefined;
                            if (!pt) return null;
                            return (
                              <div className="rounded-lg bg-[#FAF9F6] border border-[#D8D3C6] shadow-md px-3.5 py-2.5 text-xs space-y-1 max-w-[230px]">
                                <div className="flex items-center justify-between gap-3">
                                  <span className="font-semibold text-[#161618]">
                                    {pt.shortLabel} · {pt.dateLabel} ({pt.weekdayLabel})
                                  </span>
                                  <span className="text-[#7A633C] font-medium">
                                    {pt.conditionLabel}
                                  </span>
                                </div>
                                <p className="font-mono-num text-[#161618]">
                                  最高 {pt.highC}°C / 最低 {pt.lowC}°C · 温差 {pt.swingC}°C
                                </p>
                                <p className="text-[11px] text-[#5E5C56] leading-relaxed">
                                  {pt.stylingDirective}
                                </p>
                              </div>
                            );
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="highC"
                          stroke="none"
                          fill="url(#yixuHighTempFill)"
                          isAnimationActive={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="highC"
                          name="最高温"
                          stroke="#8A6D3B"
                          strokeWidth={2.5}
                          dot={{ r: 4, fill: '#FAF9F6', stroke: '#8A6D3B', strokeWidth: 2 }}
                          activeDot={{ r: 5.5, fill: '#8A6D3B', stroke: '#FAF9F6', strokeWidth: 2 }}
                          isAnimationActive={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="lowC"
                          name="最低温"
                          stroke="#3E4C59"
                          strokeWidth={2}
                          strokeDasharray="5 4"
                          dot={{ r: 3.5, fill: '#FAF9F6', stroke: '#3E4C59', strokeWidth: 2 }}
                          activeDot={{ r: 5, fill: '#3E4C59', stroke: '#FAF9F6', strokeWidth: 2 }}
                          isAnimationActive={false}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Right: 3-Day Closet-Grounded Styling Forecast Rows */}
                <div className="lg:col-span-5 rounded-lg bg-white border border-[#E6E3DB] px-4 py-2 divide-y divide-[#EFECE4] flex flex-col justify-between">
                  {upcomingThreeDays.map((day) => {
                    const isCooling = day.deltaHigh <= -2;
                    const isWarming = day.deltaHigh >= 2;
                    return (
                      <div
                        key={day.dayKey}
                        data-testid={`forecast-day-${day.shortLabel}`}
                        className="py-2.5 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                            <span className="font-semibold text-[#161618]">
                              {day.shortLabel} {day.dateLabel}
                            </span>
                            <span className="text-[#7A7770]">{day.weekdayLabel}</span>
                            <span className="font-mono-num font-medium text-[#161618]">
                              {day.lowC}°–{day.highC}°C
                            </span>
                            <span
                              className={`inline-flex items-center gap-0.5 text-[11px] font-medium ${
                                day.rainPct >= 50
                                  ? 'text-[#3B556E]'
                                  : isCooling
                                    ? 'text-[#3E4C59]'
                                    : isWarming
                                      ? 'text-[#8A6D3B]'
                                      : 'text-[#6E6C66]'
                              }`}
                            >
                              {isCooling && <TrendingDown className="w-3 h-3" />}
                              {isWarming && <TrendingUp className="w-3 h-3" />}
                              <span>{day.trendNote}</span>
                            </span>
                          </div>
                          <p className="text-[11px] text-[#5E5C56] leading-relaxed">
                            {day.stylingDirective}
                          </p>
                          {day.keyPieceName && (
                            <p className="text-[11px] text-[#7A633C] truncate">
                              衣橱优先单品：{day.keyPieceName}
                            </p>
                          )}
                        </div>

                        {(() => {
                          const isMatched = day.presetId === weather;
                          return (
                            <button
                              type="button"
                              onClick={() => {
                                onWeatherChange(day.presetId);
                                setCardOutfitOverrides({});
                              }}
                              aria-pressed={isMatched}
                              className={`px-2.5 py-1.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer self-center ${
                                isMatched
                                  ? 'border-[#C6B38E] bg-[#FAF6EC] text-[#6B542E]'
                                  : 'border-[#DFDCD4] text-[#4A4945] hover:border-[#18181B] hover:text-[#161618]'
                              }`}
                            >
                              {isMatched ? '已同步' : '预演此日'}
                            </button>
                          );
                        })()}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Bottom Constraint & Huashang Status Strip */}
          <div className="pt-3 border-t border-[#EAE7DF] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <p className="text-[#5E5C56]">
              真实可穿单品 <strong className="font-mono-num text-[#161618]">{engineResult.availableCount}</strong> 件
              {totalUnavailable > 0 && (
                <>
                  {' · '}已自动排除待洗{' '}
                  <span className="font-mono-num text-[#161618]">{excludedCounts.laundry + excludedCounts.dryClean}</span>{' '}
                  件与封存 <span className="font-mono-num text-[#161618]">{excludedCounts.stored}</span> 件
                </>
              )}
              {excludedCounts.yesterday > 0 && (
                <>
                  {' · '}避重昨日穿着 <span className="font-mono-num text-[#161618]">{excludedCounts.yesterday}</span> 件
                </>
              )}
            </p>

            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none shrink-0">
              <span className="text-xs font-medium text-[#3C3A36]">
                混搭华裳收藏单品
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={effectiveIncludeHuashang}
                aria-label="混搭华裳收藏单品"
                onClick={() => onToggleHuashang(!includeHuashang)}
                className={`relative w-10 h-5.5 rounded-full transition-colors cursor-pointer ${
                  effectiveIncludeHuashang ? 'bg-[#18181B]' : 'bg-[#D2CFC6]'
                }`}
              >
                <span
                  className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                    effectiveIncludeHuashang ? 'translate-x-5' : 'translate-x-1'
                  }`}
                />
              </button>
            </label>
          </div>
        </section>
      )}

      {/* Cold-Start 0-Item Empty State */}
      {engineResult.coldStartState === 'empty' ? (
        <section
          aria-label="新账号冷启动引导"
          className="rounded-xl border border-dashed border-[#CEC9BD] bg-[#FAF9F6] px-6 py-12 sm:py-16 text-center max-w-2xl mx-auto space-y-5"
        >
          <p className="text-xs text-[#7A633C] font-medium tracking-wide">
            衣序 · 个人私密数字衣橱冷启动
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#161618] text-balance">
            拍一张全身照一键拆衣，或 30 秒录入 3 件单品
          </h2>
          <p className="text-sm text-[#5E5C56] leading-relaxed max-w-lg mx-auto">
            上传一张对镜穿搭全身照即可一键拆出外套、上装、下装与鞋履批量入柜；也可以免拍照极速填 3 个字段手工录入，立刻跑通今日决策与试衣闭环。
          </p>
          <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onOpenDecompose}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium rounded-lg bg-[#18181B] text-[#F4F4F2] hover:bg-[#2E2E33] transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>全身照一键智能拆衣</span>
            </button>
            <button
              type="button"
              onClick={onOpenQuickAdd}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium rounded-lg border border-[#18181B] text-[#18181B] hover:bg-black/5 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>极速手工录入 3 件单品</span>
            </button>
            <button
              type="button"
              onClick={onLoadTrialCapsule}
              className="w-full sm:w-auto px-4 py-3 text-sm font-medium rounded-lg border border-[#D4D0C6] text-[#4C4A46] hover:border-[#18181B] hover:text-[#161618] transition-colors cursor-pointer"
            >
              先载入 6 件基础胶囊试用
            </button>
          </div>
        </section>
      ) : (
        /* Recommendation Cards Grid */
        <section aria-label="今日推荐穿搭方案" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#161618]">
              为你从可穿衣橱求解出 {engineResult.recommendations.length} 套方案
            </h2>
            <p className="text-xs text-[#737069]">
              点击任意单品格可原地「换一件」
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
            {engineResult.recommendations.map((rec) => {
              const activeOutfit = cardOutfitOverrides[rec.id] ?? rec.outfit;
              const activeGarments = resolveWornGarments(activeOutfit, wardrobe).list;
              const isExplainOpen = expandedExplainId === rec.id;
              const isSwappingThisCard = activeSwapTarget?.cardId === rec.id;
              const swapCandidates = isSwappingThisCard
                ? getSlotReplacementCandidates(
                    wardrobe,
                    activeSwapTarget.category,
                    activeSwapTarget.currentId,
                    effectiveIncludeHuashang,
                  )
                : [];

              const hasSwapped = Boolean(cardOutfitOverrides[rec.id]);
              const liveHarmony = hasSwapped ? analyzeOutfitHarmony(activeGarments) : null;
              const cardTitle = hasSwapped
                ? buildDynamicOutfitTitle(activeGarments)
                : rec.title;
              const liveStorageZones = describeStorageLocations(activeGarments);
              const cardSignature = activeGarments.map((g) => g.id).join('|');
              const isSavedToLookbook = savedCardKeys[rec.id] === cardSignature;
              const activePalette = Array.from(
                new Set(activeGarments.map((g) => g.primaryColor)),
              );

              return (
                <article
                  key={rec.id}
                  className="h-full rounded-xl bg-white border border-[#E3E0D8] overflow-hidden flex flex-col transition-all hover:-translate-y-0.5 hover:shadow-sm"
                >
                  {/* Card Header */}
                  <div className="px-5 pt-5 pb-3 border-b border-[#EFECE4]">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#7A633C] font-medium">
                      <span className="truncate">
                        {hasSwapped ? `${rec.rankLabel} · 已微调` : rec.rankLabel}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        {hasSwapped && (
                          <button
                            type="button"
                            onClick={() =>
                              setCardOutfitOverrides((prev) => {
                                const next = { ...prev };
                                delete next[rec.id];
                                return next;
                              })
                            }
                            className="text-[11px] text-[#7A633C] underline underline-offset-2 hover:text-[#161618] cursor-pointer"
                          >
                            恢复推荐
                          </button>
                        )}
                        <span className="font-mono-num text-[#4A4945]">
                          综合 {rec.explanation.totalScore} 分
                        </span>
                      </div>
                    </div>
                    <h3 className="font-display text-xl font-semibold text-[#161618] mt-1 truncate">
                      {cardTitle}
                    </h3>
                    {rec.missingSlotHint && (
                      <p className="mt-1 text-xs text-[#8A6D3B]">{rec.missingSlotHint}</p>
                    )}
                  </div>

                  {/* Interactive Garment Grid (Tap any piece to swap inline) */}
                  <div className="p-4 grid grid-cols-2 gap-3 bg-[#FAF9F6]">
                    {activeGarments.map((item, idx) => {
                      const isTarget =
                        isSwappingThisCard && activeSwapTarget.currentId === item.id;
                      const isHs = item.sourceModule === 'huashang';
                      const spanWide = activeGarments.length === 3 && idx === 2;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            setActiveSwapTarget(
                              isTarget
                                ? null
                                : {
                                    cardId: rec.id,
                                    category: item.category,
                                    currentId: item.id,
                                  },
                            )
                          }
                          aria-expanded={isTarget}
                          aria-label={`替换 ${item.name}`}
                          className={`group text-left rounded-lg overflow-hidden bg-white border transition-all cursor-pointer hover:-translate-y-0.5 hover:shadow-xs ${
                            spanWide ? 'col-span-2 flex items-center gap-3 p-2' : ''
                          } ${
                            isTarget
                              ? 'border-[#18181B] ring-1 ring-[#18181B]'
                              : 'border-[#E6E3DB] hover:border-[#9E9A90]'
                          }`}
                        >
                          <div
                            className={`relative shrink-0 ${
                              spanWide ? 'w-16 h-16 rounded overflow-hidden' : 'aspect-[4/4]'
                            }`}
                          >
                            <GarmentVisual garment={item} className="w-full h-full" />
                            {!spanWide && (
                              <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium bg-[#FAF9F6]/95 text-[#161618] border border-[#DEDBD2] rounded">
                                <ArrowLeftRight className="w-2.5 h-2.5" />
                                <span>换</span>
                              </span>
                            )}
                            {isHs && (
                              <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 text-[10px] font-medium bg-[#2E4052] text-[#F4F2EE] rounded">
                                华裳
                              </span>
                            )}
                          </div>
                          <div className={spanWide ? 'flex-1 min-w-0 flex items-center justify-between gap-2 pr-1' : 'px-2.5 py-2'}>
                            <div className="min-w-0">
                              <p className="text-[10px] text-[#7A7770]">
                                {CATEGORY_LABELS[item.category].slice(0, 2)} ·{' '}
                                {normalizeGarment(item).storageLocation}
                              </p>
                              <p className="text-xs font-medium text-[#161618] truncate mt-0.5">
                                {item.name}
                              </p>
                            </div>
                            {spanWide && (
                              <span className="inline-flex items-center gap-0.5 px-2 py-1 text-[10px] font-medium bg-[#FAF9F6] text-[#161618] border border-[#DEDBD2] rounded shrink-0">
                                <ArrowLeftRight className="w-2.5 h-2.5" />
                                <span>换</span>
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Inline Single-Garment Swap Strip */}
                  {isSwappingThisCard && (
                    <div className="px-4 py-3 bg-[#F3EFE6] border-y border-[#E3DBC9] space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#161618]">
                          替换{CATEGORY_LABELS[activeSwapTarget.category]}（仅显示当前可穿）
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveSwapTarget(null)}
                          className="text-[#6E6C66] hover:text-[#161618] cursor-pointer"
                        >
                          关闭
                        </button>
                      </div>
                      {swapCandidates.length === 0 ? (
                        <p className="text-xs text-[#6E6C66]">
                          当前没有其他可穿的同品类单品可替换。
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {swapCandidates.map((cand) => (
                            <button
                              key={cand.id}
                              type="button"
                              onClick={() => handleSwapInCard(rec.id, rec.outfit, cand)}
                              className="inline-flex items-center gap-2 pr-2.5 pl-1.5 py-1.5 text-left bg-white rounded-md border border-[#D8D3C6] hover:border-[#18181B] text-[#161618] transition-colors cursor-pointer"
                            >
                              <div className="w-7 h-8 rounded overflow-hidden shrink-0 border border-[#E6E3DB]">
                                <GarmentVisual garment={cand} className="w-full h-full" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-[#161618] leading-tight">
                                  {cand.name}
                                </p>
                                <p className="text-[10px] text-[#7A7770] leading-tight mt-0.5">
                                  {cand.storageLocation}
                                </p>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Rationale + Collapsible Explainability */}
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <p className="text-xs text-[#4C4A46] leading-relaxed">
                        {hasSwapped
                          ? `已原地微调单品：${liveHarmony?.summary ?? rec.rationale}${
                              liveStorageZones ? ` 取衣路径：${liveStorageZones}。` : ''
                            }`
                          : rec.rationale}
                      </p>

                      {/* Palette strip & Explainability Disclosure */}
                      <div className="flex items-center justify-between gap-3 pt-1">
                        <div className="flex items-center gap-1.5">
                          {activePalette.map((hex) => (
                            <span
                              key={hex}
                              className="w-3.5 h-3.5 rounded-full border border-black/15"
                              style={{ backgroundColor: hex }}
                              title={hex}
                            />
                          ))}
                          <span className="text-[11px] text-[#75726B] ml-1">
                            {hasSwapped
                              ? `${liveHarmony?.label ?? '自选配色'} · 已微调`
                              : rec.explanation.harmonyLabel}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedExplainId(isExplainOpen ? null : rec.id)
                          }
                          aria-expanded={isExplainOpen}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#5A5750] hover:text-[#161618] cursor-pointer"
                        >
                          <span>决策依据</span>
                          {isExplainOpen ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>

                      {isExplainOpen && (
                        <div className="p-3.5 rounded-lg bg-[#FAF9F6] border border-[#E7E4DC] space-y-2.5 text-xs">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="text-[#5E5C56]">温差与保暖叠穿（CLO）</span>
                              <span className="font-mono-num font-medium text-[#161618]">
                                {rec.explanation.thermalScore} / 100
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-[#E5E2D9] overflow-hidden">
                              <div
                                className="h-full bg-[#18181B]"
                                style={{ width: `${rec.explanation.thermalScore}%` }}
                              />
                            </div>
                            <p className="text-[11px] text-[#737069]">
                              {rec.explanation.thermalNote}
                            </p>
                          </div>

                          <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                            <div>
                              <span className="text-[#75726B]">场合匹配：</span>
                              <span className="font-mono-num font-medium text-[#161618]">
                                {rec.explanation.occasionScore}
                              </span>
                            </div>
                            <div>
                              <span className="text-[#75726B]">色彩和谐（Lab）：</span>
                              <span className="font-mono-num font-medium text-[#161618]">
                                {rec.explanation.harmonyScore}
                              </span>
                            </div>
                          </div>

                          <p className="text-[11px] text-[#5E5C56] pt-1 border-t border-[#EAE7DF]">
                            {rec.explanation.freshnessNote}
                          </p>
                          <p className="text-[11px] text-[#7A7770]">
                            面料构成：
                            {activeGarments.map((g) => FABRIC_LABELS[g.fabric]).join(' · ')}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Action Footer: Save to Lookbook + Preview in Fitting + Adopt Today */}
                    <div className="flex items-center gap-2 pt-3 border-t border-[#EFECE4]">
                      <button
                        type="button"
                        onClick={() => {
                          if (isSavedToLookbook) return;
                          onSaveLookFromToday({
                            title: cardTitle,
                            outfit: activeOutfit,
                            occasion,
                            note: `${WEATHER_PRESETS[weather].label} · ${OCCASION_META[occasion].label}${
                              hasSwapped ? '（今日微调保存）' : '（今日推荐保存）'
                            }`,
                          });
                          setSavedCardKeys((prev) => ({
                            ...prev,
                            [rec.id]: cardSignature,
                          }));
                        }}
                        aria-label={`保存「${cardTitle}」到搭配库`}
                        className={`inline-flex items-center justify-center gap-1 px-2.5 py-2.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[42px] ${
                          isSavedToLookbook
                            ? 'border-[#C6B99B] bg-[#FAF6EC] text-[#6B542E]'
                            : 'border-[#D8D5CC] text-[#4C4A46] hover:border-[#18181B] hover:text-[#161618]'
                        }`}
                      >
                        {isSavedToLookbook ? (
                          <BookmarkCheck className="w-3.5 h-3.5" />
                        ) : (
                          <Bookmark className="w-3.5 h-3.5" />
                        )}
                        <span>{isSavedToLookbook ? '已存' : '存搭配'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onPreviewInFitting(activeOutfit)}
                        className="flex-1 px-3 py-2.5 text-xs font-medium rounded-lg border border-[#18181B] text-[#18181B] hover:bg-black/5 transition-colors whitespace-nowrap cursor-pointer min-h-[42px]"
                      >
                        去试衣间预览
                      </button>
                      <button
                        type="button"
                        onClick={() => onAdoptForToday(activeOutfit, weather, occasion)}
                        className="flex-1 px-3 py-2.5 text-xs font-medium rounded-lg bg-[#18181B] text-[#F4F4F2] hover:bg-[#2E2E33] transition-colors whitespace-nowrap cursor-pointer min-h-[42px]"
                      >
                        就穿这套
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}
