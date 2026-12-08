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
  MapPin,
  Plus,
  Sparkles,
  Sun,
  Thermometer,
  Wind,
  X,
} from 'lucide-react';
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

export function TodayView({
  wardrobe,
  wearLogs,
  todayDate,
  weather,
  occasion,
  includeHuashang,
  lockedGarmentId,
  accountMode,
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

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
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
                  className="rounded-xl bg-white border border-[#E3E0D8] overflow-hidden flex flex-col transition-shadow hover:shadow-sm"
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
                          className={`group text-left rounded-lg overflow-hidden bg-white border transition-all cursor-pointer ${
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
