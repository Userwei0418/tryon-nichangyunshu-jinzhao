import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeftRight,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Loader2,
  Plus,
  RotateCcw,
  Ruler,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  Garment,
  GarmentCategory,
  HairStyleId,
  LightingMoodId,
  OutfitSelection,
  StylistCritique,
  VirtualSelfProfile,
} from '../types/wardrobe';
import {
  analyzeOutfitHarmony,
  BODY_PRESETS,
  CATEGORY_LABELS,
  CURATED_LOOK_PRESETS,
  DEFAULT_VIRTUAL_SELF,
  FABRIC_LABELS,
  filterWardrobe,
  isGarmentWorn,
  LIGHTING_META,
  SKIN_TONE_PRESETS,
  type CuratedLookTheme,
} from '../utils/wardrobeLogic';
import { normalizeGarment, STATUS_META } from '../utils/dailyEngine';
import { detectPortraitSkinTone, fileToDataUrl } from '../utils/fabricScanner';
import {
  classifyBodyShape,
  deduceGarmentFit,
  deduceOutfitFitSummary,
  matchBaseBodySize,
  STANDARD_SIZE_CHART,
  type FitPreference,
  type SizeCode,
} from '../utils/bodyFitEngine';
import { resolveStudioCutoutUrl } from '../utils/cutoutResolver';
import {
  predictGarmentClickAction,
  type DressingTransitionEvent,
} from '../utils/dressingTransition';
import { ATELIER_SPRINGS, toMotionSpring } from '../utils/springPhysics';
import { GarmentVisual } from './GarmentVisual';

type DrawerTab = 'rack' | 'self' | 'outfit';

interface StylingDrawerProps {
  wardrobe: Garment[];
  outfit: OutfitSelection;
  wornList: Garment[];
  profile: VirtualSelfProfile;
  lightingMood: LightingMoodId;
  dressingEvent?: DressingTransitionEvent | null;
  onToggleGarment: (garment: Garment) => void;
  onApplyOutfit: (nextOutfit: OutfitSelection) => void;
  onClearOutfit: () => void;
  onUpdateProfile: (patch: Partial<VirtualSelfProfile>) => void;
  onOpenScanner: () => void;
  onOpenL2Compare: () => void;
  onOpenExportStudio: () => void;
  onCaptureLook: () => void;
  onAdoptForToday: () => void;
}

const HAIR_OPTIONS: Array<{ id: HairStyleId; label: string }> = [
  { id: 'sleek-bob', label: '齐肩波波' },
  { id: 'long-straight', label: '及腰长直' },
  { id: 'updo-bun', label: '盘发丸子' },
  { id: 'short-crop', label: '利落短发' },
];

export function StylingDrawer({
  wardrobe,
  outfit,
  wornList,
  profile,
  lightingMood,
  dressingEvent = null,
  onToggleGarment,
  onApplyOutfit,
  onClearOutfit,
  onUpdateProfile,
  onOpenScanner,
  onOpenL2Compare,
  onOpenExportStudio,
  onCaptureLook,
  onAdoptForToday,
}: StylingDrawerProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [activeTab, setActiveTab] = useState<DrawerTab>('rack');
  const [categoryFilter, setCategoryFilter] = useState<GarmentCategory | 'all'>('all');
  const [rackQuery, setRackQuery] = useState('');
  const [showHuashang, setShowHuashang] = useState(true);
  const [stylistLoading, setStylistLoading] = useState(false);
  const [stylistError, setStylistError] = useState<string | null>(null);
  const [stylistResult, setStylistResult] = useState<{
    outfitKey: string;
    critique: StylistCritique;
  } | null>(null);
  const [showSizeChart, setShowSizeChart] = useState(true);
  const [selectedFitGarmentId, setSelectedFitGarmentId] = useState<string | null>(null);
  const [trialSizeSelection, setTrialSizeSelection] = useState<{
    garmentId: string;
    size: SizeCode;
  } | null>(null);
  const [fitPreference, setFitPreference] = useState<FitPreference>('standard');
  const [presetTheme, setPresetTheme] = useState<'all' | 'multi-angle' | CuratedLookTheme>('all');
  const [showAllPresets, setShowAllPresets] = useState(false);
  const [recentFx, setRecentFx] = useState<{
    eventId: number;
    addedIds: Set<string>;
    removedIds: Set<string>;
  } | null>(null);
  const portraitInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!dressingEvent) return;
    setRecentFx({
      eventId: dressingEvent.id,
      addedIds: new Set(dressingEvent.added.map((g) => g.id)),
      removedIds: new Set(dressingEvent.removed.map((g) => g.id)),
    });
    const timer = window.setTimeout(() => {
      setRecentFx((curr) => (curr?.eventId === dressingEvent.id ? null : curr));
    }, 560);
    return () => window.clearTimeout(timer);
  }, [dressingEvent]);

  const outfitKey = `${outfit.outerwearId ?? '-'}|${outfit.topId ?? '-'}|${outfit.bottomId ?? '-'}|${outfit.dressId ?? '-'}|${outfit.shoesId ?? '-'}`;

  const visibleGarments = filterWardrobe(wardrobe, categoryFilter, rackQuery).filter((g) => {
    const ng = normalizeGarment(g);
    return ng.sourceModule === 'yixu' || showHuashang;
  });
  const harmony = analyzeOutfitHarmony(wornList);

  const bodyShape = useMemo(() => classifyBodyShape(profile), [profile]);
  const baseSizeMatch = useMemo(() => matchBaseBodySize(profile), [profile]);

  const fitCandidates = useMemo(() => {
    if (wornList.length > 0) return wornList;
    return wardrobe.slice(0, 4);
  }, [wornList, wardrobe]);

  const activeFitGarment = useMemo(() => {
    if (fitCandidates.length === 0) return null;
    return (
      fitCandidates.find((g) => g.id === selectedFitGarmentId) ??
      fitCandidates.find((g) => g.category !== 'shoes') ??
      fitCandidates[0]
    );
  }, [fitCandidates, selectedFitGarmentId]);

  const outfitFitSummary = useMemo(
    () => deduceOutfitFitSummary(fitCandidates, profile, fitPreference),
    [fitCandidates, profile, fitPreference],
  );

  const activeTrialSize =
    activeFitGarment && trialSizeSelection?.garmentId === activeFitGarment.id
      ? trialSizeSelection.size
      : undefined;

  const activeFitDeduction = useMemo(() => {
    if (!activeFitGarment) return null;
    return deduceGarmentFit(
      activeFitGarment,
      profile,
      activeTrialSize,
      fitPreference,
    );
  }, [activeFitGarment, profile, activeTrialSize, fitPreference]);

  const handlePortraitUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await fileToDataUrl(file);
      const detectedSkin = await detectPortraitSkinTone(dataUrl);
      onUpdateProfile({
        portraitDataUrl: dataUrl,
        skinToneHex: detectedSkin,
      });
    } catch {
      // Silently ignore unreadable file
    }
    e.target.value = '';
  };

  const handleAskStylist = async () => {
    if (wornList.length === 0) return;
    setStylistLoading(true);
    setStylistError(null);
    try {
      const outfitSummary = wornList
        .map(
          (g) =>
            `${CATEGORY_LABELS[g.category]}：${g.name}（${FABRIC_LABELS[g.fabric]}，主色 ${g.primaryColor}）`,
        )
        .join('；');

      const resp = await fetch('/api/wardrobe/stylist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          outfitSummary,
          bodyProfile: {
            heightCm: profile.heightCm,
            shoulderCm: profile.shoulderCm,
            waistCm: profile.waistCm,
            hipCm: profile.hipCm,
          },
          lightingLabel: LIGHTING_META[lightingMood].label,
        }),
      });
      const payload = await resp.json();
      if (!resp.ok || !payload.stylist) {
        setStylistError(payload.error || '暂时无法获取造型师建议。');
      } else {
        setStylistResult({
          outfitKey,
          critique: payload.stylist as StylistCritique,
        });
      }
    } catch {
      setStylistError('网络请求失败，请稍后重试。');
    } finally {
      setStylistLoading(false);
    }
  };

  return (
    <aside className="flex flex-col h-full bg-[#FAF9F6] border-l border-[#E4E1D9]">
      {/* Segmented Salon Tabs */}
      <div className="px-5 pt-4 pb-3 border-b border-[#E7E4DC]">
        <div
          className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#ECEAE3]"
          role="tablist"
          aria-label="试衣工作台面板"
        >
          {(
            [
              ['rack', '衣橱选穿'],
              ['self', '虚拟分身'],
              ['outfit', '当前穿搭'],
            ] as Array<[DrawerTab, string]>
          ).map(([id, label]) => {
            const isActive = activeTab === id;
            return (
              <motion.button
                key={id}
                type="button"
                role="tab"
                aria-selected={isActive}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                transition={toMotionSpring(ATELIER_SPRINGS.microTactile, prefersReducedMotion)}
                onClick={() => setActiveTab(id)}
                className={`relative px-2 py-2 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center justify-center gap-1 ${
                  isActive
                    ? 'text-[#161618]'
                    : 'text-[#5D5B55] hover:text-[#161618]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="drawer-active-tab"
                    aria-hidden="true"
                    transition={toMotionSpring(ATELIER_SPRINGS.microTactile, prefersReducedMotion)}
                    className="absolute inset-0 rounded-md bg-white shadow-xs"
                  />
                )}
                <span className="relative z-10">{label}</span>
                {id === 'outfit' && (
                  <span
                    key={`count-${wornList.length}`}
                    className="relative z-10 atelier-count-bump font-mono-num text-[11px] opacity-80"
                  >
                    ({wornList.length})
                  </span>
                )}
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: CLOSET RACK + HUASHANG MIX */}
      {activeTab === 'rack' && (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Category Filter Strip */}
          <div className="px-5 py-3 border-b border-[#ECEAE2] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 overflow-x-auto atelier-scroll pb-0.5">
                {(
                  ['all', 'outerwear', 'top', 'bottom', 'dress', 'shoes'] as Array<
                    GarmentCategory | 'all'
                  >
                ).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      categoryFilter === cat
                        ? 'bg-[#18181B] text-[#F4F4F2]'
                        : 'text-[#62605A] hover:text-[#161618] hover:bg-black/5'
                    }`}
                  >
                    {cat === 'all' ? '全部' : CATEGORY_LABELS[cat].slice(0, 2)}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onOpenScanner}
                aria-label="录入新衣"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#161618] border border-[#D4D1C8] rounded-md hover:border-[#18181B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>录新衣</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] text-[#6E6C66]">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-[#8A8780] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={rackQuery}
                  onChange={(e) => setRackQuery(e.target.value)}
                  placeholder="快搜单品或面料..."
                  aria-label="在试衣间衣橱中搜索"
                  className="w-full pl-8 pr-7 py-1 text-xs rounded-md border border-[#DFDCD4] bg-white text-[#161618] focus:outline-none focus:border-[#18181B]"
                />
                {rackQuery.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setRackQuery('')}
                    aria-label="清空试衣间搜索"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-[#7A7770] hover:text-[#161618] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#161618] font-medium shrink-0">
                <input
                  type="checkbox"
                  checked={showHuashang}
                  onChange={(e) => setShowHuashang(e.target.checked)}
                  className="accent-[#18181B]"
                />
                <span>含华裳</span>
              </label>
            </div>
          </div>

          {/* 2-Column Wardrobe Cards + Quick Editorial Look Presets */}
          <div className="flex-1 overflow-y-auto atelier-scroll p-5 space-y-5">
            {categoryFilter === 'all' && (
              <div>
                {(() => {
                  const queryNorm = rackQuery.trim().toLowerCase();
                  const modulePresets = CURATED_LOOK_PRESETS.filter(
                    (preset) => showHuashang || !preset.isHuashang,
                  );
                  const activeTheme =
                    !showHuashang && presetTheme === 'huashang' ? 'all' : presetTheme;
                  const visiblePresets = modulePresets.filter((preset) => {
                    if (queryNorm.length > 0) {
                      const hay = `${preset.title} ${preset.subtitle}`.toLowerCase();
                      if (!hay.includes(queryNorm)) return false;
                    }
                    if (activeTheme === 'all') return true;
                    if (activeTheme === 'multi-angle') return Boolean(preset.isMultiAngle);
                    return preset.theme === activeTheme;
                  });
                  if (queryNorm.length > 0 && visiblePresets.length === 0) {
                    return null;
                  }
                  const displayedPresets =
                    showAllPresets || queryNorm.length > 0
                      ? visiblePresets
                      : visiblePresets.slice(0, 8);
                  const themeTabs: Array<{
                    id: 'all' | 'multi-angle' | CuratedLookTheme;
                    label: string;
                  }> = [
                    { id: 'all', label: `全部 ${modulePresets.length}` },
                    { id: 'multi-angle', label: '多视角' },
                    { id: 'commute', label: '通勤' },
                    { id: 'date', label: '约会' },
                    { id: 'casual', label: '日常' },
                    ...(showHuashang ? [{ id: 'huashang' as const, label: '华裳' }] : []),
                  ];
                  const handleShuffleLook = () => {
                    if (visiblePresets.length === 0) return;
                    const candidates = visiblePresets.filter(
                      (p) =>
                        p.outfit.outerwearId !== outfit.outerwearId ||
                        p.outfit.topId !== outfit.topId ||
                        p.outfit.bottomId !== outfit.bottomId ||
                        p.outfit.dressId !== outfit.dressId ||
                        p.outfit.shoesId !== outfit.shoesId,
                    );
                    const pool = candidates.length > 0 ? candidates : visiblePresets;
                    const pick = pool[Math.floor(Math.random() * pool.length)];
                    if (pick) onApplyOutfit(pick.outfit);
                  };
                  return (
                    <>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <p className="text-[11px] font-medium text-[#737069] whitespace-nowrap">
                          {queryNorm.length > 0
                            ? `匹配成套灵感（${visiblePresets.length} 套）`
                            : `一键试穿灵感库（${visiblePresets.length} 套）`}
                        </p>
                        <div className="flex items-center gap-2.5 shrink-0">
                          {visiblePresets.length > 1 && (
                            <button
                              type="button"
                              onClick={handleShuffleLook}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#7A633C] hover:text-[#18181B] whitespace-nowrap cursor-pointer"
                            >
                              <Shuffle className="w-3 h-3" />
                              <span>随机换一身</span>
                            </button>
                          )}
                          {queryNorm.length === 0 && visiblePresets.length > 8 && (
                            <button
                              type="button"
                              onClick={() => setShowAllPresets((prev) => !prev)}
                              className="text-[11px] font-medium text-[#18181B] underline underline-offset-4 hover:text-[#7A633C] whitespace-nowrap cursor-pointer"
                            >
                              {showAllPresets ? '收起' : `查看全部 ${visiblePresets.length} 套`}
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 overflow-x-auto pb-2 atelier-scroll">
                        {themeTabs.map((tab) => {
                          const selected = activeTheme === tab.id;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => {
                                setPresetTheme(tab.id);
                                setShowAllPresets(false);
                              }}
                              className={`px-2 py-1 text-[10px] font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                selected
                                  ? 'bg-[#18181B] text-[#F4F4F2] border-[#18181B]'
                                  : 'bg-white text-[#5C5A55] border-[#E5E2DA] hover:border-[#18181B]'
                              }`}
                            >
                              {tab.label}
                            </button>
                          );
                        })}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {displayedPresets.map((preset) => {
                          const isActive =
                            outfit.outerwearId === preset.outfit.outerwearId &&
                            outfit.topId === preset.outfit.topId &&
                            outfit.bottomId === preset.outfit.bottomId &&
                            outfit.dressId === preset.outfit.dressId &&
                            outfit.shoesId === preset.outfit.shoesId;
                          const isHuashangFeatured = Boolean(preset.isHuashang);
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => onApplyOutfit(preset.outfit)}
                              className={`p-2 text-left rounded-lg border transition-all active:scale-[0.98] hover:-translate-y-0.5 cursor-pointer flex items-center gap-2 ${
                                isActive
                                  ? 'bg-[#18181B] text-[#F4F4F2] border-[#18181B] shadow-xs'
                                  : isHuashangFeatured
                                    ? 'bg-[#F5F2EB] text-[#161618] border-[#D7CEBC] hover:border-[#18181B]'
                                    : 'bg-white text-[#161618] border-[#E5E2DA] hover:border-[#18181B]'
                              }`}
                            >
                              {(() => {
                                const thumb = resolveStudioCutoutUrl(preset.previewImageUrl);
                                return (
                                  <div className="w-9 h-12 rounded overflow-hidden bg-gradient-to-b from-[#EDEAE2] via-[#EAE7DF] to-[#E1DDD3] border border-black/10 shrink-0 flex items-end justify-center">
                                    <img
                                      src={thumb.url}
                                      alt=""
                                      referrerPolicy="no-referrer"
                                      className={`w-full h-full ${
                                        thumb.hasNativeAlpha
                                          ? 'object-contain object-bottom pt-0.5'
                                          : 'object-cover object-top'
                                      }`}
                                    />
                                  </div>
                                );
                              })()}
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1">
                                  <p className="text-xs font-semibold truncate">{preset.title}</p>
                                </div>
                                <p
                                  className={`text-[10px] truncate mt-0.5 ${
                                    isActive ? 'text-[#C8C6C0]' : 'text-[#75726B]'
                                  }`}
                                >
                                  {preset.subtitle}
                                </p>
                                {isHuashangFeatured ? (
                                  <span
                                    className={`inline-block mt-1 px-1.5 py-0.5 text-[9px] font-medium rounded ${
                                      isActive
                                        ? 'bg-white/15 text-[#F4F2EE]'
                                        : 'bg-[#2E4052] text-[#F4F2EE]'
                                    }`}
                                  >
                                    华裳实拍
                                  </span>
                                ) : preset.isMultiAngle ? (
                                  <span
                                    className={`inline-block mt-1 px-1.5 py-0.5 text-[9px] font-medium rounded ${
                                      isActive
                                        ? 'bg-white/15 text-[#F4F2EE]'
                                        : 'bg-[#ECE8DF] text-[#5D4B2B]'
                                    }`}
                                  >
                                    多视角转台
                                  </span>
                                ) : null}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      {queryNorm.length === 0 && visiblePresets.length > 8 && (
                        <button
                          type="button"
                          onClick={() => setShowAllPresets((prev) => !prev)}
                          className="mt-2.5 w-full py-1.5 text-[11px] font-medium rounded-md border border-[#DEDBD2] bg-[#FAF9F6] text-[#3C3A36] hover:border-[#18181B] hover:text-[#161618] transition-colors flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <span>
                            {showAllPresets
                              ? '收起至精选 8 套'
                              : `展开全部 ${visiblePresets.length} 套搭配灵感`}
                          </span>
                          {showAllPresets ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </>
                  );
                })()}
              </div>
            )}

            {visibleGarments.length === 0 ? (
              <div className="p-8 rounded-lg border border-dashed border-[#D6D3CB] bg-white text-center space-y-2.5">
                <p className="text-xs font-medium text-[#161618]">没有匹配的单品</p>
                <p className="text-[11px] text-[#6E6C66]">
                  尝试更换关键词或切回「全部」品类。
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setRackQuery('');
                    setCategoryFilter('all');
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-[#18181B] text-[#18181B] hover:bg-black/5 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>重置筛选</span>
                </button>
              </div>
            ) : (
            <div className="grid grid-cols-2 gap-4">
              {visibleGarments.map((raw) => {
                const garment = normalizeGarment(raw);
                const worn = isGarmentWorn(outfit, garment.id);
                const unavailable = garment.status !== 'available';
                const justWorn = Boolean(recentFx?.addedIds.has(garment.id));
                const justRemoved = Boolean(recentFx?.removedIds.has(garment.id));
                const clickHint = predictGarmentClickAction(outfit, garment);
                return (
                  <button
                    key={garment.id}
                    type="button"
                    onClick={() => onToggleGarment(garment)}
                    aria-pressed={worn}
                    data-garment-id={garment.id}
                    data-click-mode={clickHint.mode}
                    className={`group text-left rounded-lg overflow-hidden border transition-[transform,border-color,box-shadow] duration-300 ease-[var(--ease-spring-tactile)] hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.965] cursor-pointer bg-white ${
                      justWorn ? 'atelier-slot-settle' : ''
                    } ${justRemoved ? 'atelier-card-remove-pulse' : ''} ${
                      worn
                        ? 'border-[#18181B] ring-1 ring-[#18181B]'
                        : 'border-[#E6E3DB] hover:border-[#ABA79D]'
                    }`}
                  >
                    <div className="relative aspect-[3/4] w-full overflow-hidden">
                      <GarmentVisual
                        garment={garment}
                        className={`w-full h-full transition-transform duration-500 ease-[var(--ease-spring-silk)] group-hover:scale-[1.035] ${
                          unavailable ? 'opacity-65' : ''
                        }`}
                      />
                      {/* Momentary champagne silk sweep when newly worn or swapped in */}
                      {justWorn && (
                        <span
                          key={`sheen-${recentFx?.eventId}`}
                          aria-hidden="true"
                          className="atelier-card-sheen-sweep pointer-events-none absolute inset-y-0 -left-1/3 w-2/3 bg-gradient-to-r from-transparent via-[#F6E9CE]/65 to-transparent"
                        />
                      )}
                      {worn && (
                        <motion.span
                          key={`worn-${garment.id}`}
                          initial={
                            prefersReducedMotion
                              ? { opacity: 1 }
                              : { opacity: 0, scale: 0.78, y: -4 }
                          }
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          transition={toMotionSpring(
                            ATELIER_SPRINGS.microTactile,
                            prefersReducedMotion,
                          )}
                          className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-[#18181B] text-[#F4F4F2] rounded"
                        >
                          <Check className="w-2.5 h-2.5 text-[#DEC18B]" />
                          <span>已上身</span>
                        </motion.span>
                      )}
                      {!worn && unavailable && (
                        <span className="absolute top-2 left-2 px-1.5 py-0.5 text-[10px] font-medium bg-[#4A4640] text-[#FAF9F6] rounded">
                          {STATUS_META[garment.status].shortLabel}
                        </span>
                      )}
                      {garment.sourceModule === 'huashang' && (
                        <span className="absolute top-2 right-2 px-1.5 py-0.5 text-[10px] font-medium bg-[#2E4052] text-[#F4F2EE] rounded">
                          华裳
                        </span>
                      )}
                      {/* Quiet bottom scrim hover affordance: wear / swap-slot / take-off */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 px-2.5 pt-5 pb-2 bg-gradient-to-t from-[#161618]/78 via-[#161618]/36 to-transparent opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 group-focus-visible:opacity-100 group-focus-visible:translate-y-0 transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] flex items-center gap-1 text-[11px] font-medium text-[#FAF9F6]"
                      >
                        {clickHint.mode === 'swap' && (
                          <ArrowLeftRight className="w-3 h-3 text-[#DEC18B] shrink-0" />
                        )}
                        <span className="truncate">{clickHint.label}</span>
                      </div>
                      {garment.swatchDataUrl && (
                        <img
                          src={garment.swatchDataUrl}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="absolute bottom-2 right-2 w-6 h-6 rounded-full object-cover border border-white shadow-xs transition-transform duration-200 group-hover:scale-110"
                        />
                      )}
                    </div>
                    <div className="p-2.5">
                      <p className="text-xs font-semibold text-[#161618] truncate">
                        {garment.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#72706A] truncate">
                        {FABRIC_LABELS[garment.fabric]} · {garment.storageLocation}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: VIRTUAL SELF CALIBRATION */}
      {activeTab === 'self' && (
        <div className="flex-1 overflow-y-auto atelier-scroll p-5 space-y-6">
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-semibold text-[#161618]">
                本人形象参考与肤色校准
              </h3>
              {profile.portraitDataUrl && (
                <button
                  type="button"
                  onClick={() => onUpdateProfile({ portraitDataUrl: null })}
                  className="text-[11px] text-[#6E6C66] hover:text-[#161618] cursor-pointer"
                >
                  移除照片
                </button>
              )}
            </div>
            <input
              ref={portraitInputRef}
              type="file"
              accept="image/*"
              onChange={handlePortraitUpload}
              className="sr-only"
              id="drawer-portrait-upload"
            />
            <div className="flex items-center gap-3.5 p-3 rounded-lg border border-[#E5E2DA] bg-white">
              {profile.portraitDataUrl ? (
                <img
                  src={profile.portraitDataUrl}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-lg object-cover border border-[#DDDAD2] shrink-0"
                />
              ) : (
                <div
                  className="w-14 h-14 rounded-lg border border-[#E2DFD7] flex items-center justify-center shrink-0"
                  style={{ backgroundColor: profile.skinToneHex }}
                >
                  <span className="font-display text-lg font-semibold text-[#161618]/60">
                    我
                  </span>
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-[#161618]">
                  {profile.portraitDataUrl ? '已同步本人肤色与形象档案' : '上传一张正面自拍或全身照'}
                </p>
                <p className="text-[11px] text-[#72706A] mt-0.5">
                  仅保存于本地浏览器，与华裳共享虚拟人台比例
                </p>
                <button
                  type="button"
                  onClick={() => portraitInputRef.current?.click()}
                  className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#18181B] underline underline-offset-4 hover:text-[#7A633C] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{profile.portraitDataUrl ? '更换本人照片' : '上传本人照片'}</span>
                </button>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-[#161618] mb-2.5">快速身材模板</h3>
            <div className="grid grid-cols-2 gap-2">
              {BODY_PRESETS.map((preset) => {
                const isActive =
                  profile.heightCm === preset.values.heightCm &&
                  profile.shoulderCm === preset.values.shoulderCm &&
                  profile.chestCm === preset.values.chestCm &&
                  profile.waistCm === preset.values.waistCm &&
                  profile.hipCm === preset.values.hipCm &&
                  profile.sleeveCm === preset.values.sleeveCm;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => {
                      onUpdateProfile(preset.values);
                      setTrialSizeSelection(null);
                    }}
                    className={`p-2.5 text-left rounded-lg border transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#18181B] text-[#F4F4F2] border-[#18181B]'
                        : 'border-[#E5E2DA] bg-white text-[#161618] hover:border-[#18181B]'
                    }`}
                  >
                    <p className="text-xs font-semibold">{preset.label}</p>
                    <p
                      className={`text-[11px] font-mono-num mt-0.5 ${
                        isActive ? 'text-[#C8C6C0]' : 'text-[#72706A]'
                      }`}
                    >
                      {preset.values.heightCm}cm · 胸{preset.values.chestCm} · 腰{preset.values.waistCm}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#161618] whitespace-nowrap">实时体型围度调节</h3>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-mono-num text-[#6E6C66] whitespace-nowrap">
                  {bodyShape.shapeLabel} · 基准 {baseSizeMatch.primarySize}
                </span>
                {(profile.heightCm !== DEFAULT_VIRTUAL_SELF.heightCm ||
                  profile.shoulderCm !== DEFAULT_VIRTUAL_SELF.shoulderCm ||
                  profile.chestCm !== DEFAULT_VIRTUAL_SELF.chestCm ||
                  profile.waistCm !== DEFAULT_VIRTUAL_SELF.waistCm ||
                  profile.hipCm !== DEFAULT_VIRTUAL_SELF.hipCm ||
                  profile.sleeveCm !== DEFAULT_VIRTUAL_SELF.sleeveCm) && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateProfile({
                        heightCm: DEFAULT_VIRTUAL_SELF.heightCm,
                        shoulderCm: DEFAULT_VIRTUAL_SELF.shoulderCm,
                        chestCm: DEFAULT_VIRTUAL_SELF.chestCm,
                        waistCm: DEFAULT_VIRTUAL_SELF.waistCm,
                        hipCm: DEFAULT_VIRTUAL_SELF.hipCm,
                        sleeveCm: DEFAULT_VIRTUAL_SELF.sleeveCm,
                      });
                      setTrialSizeSelection(null);
                    }}
                    className="text-[10px] font-medium text-[#7A633C] hover:text-[#18181B] underline underline-offset-2 whitespace-nowrap cursor-pointer"
                  >
                    还原标准
                  </button>
                )}
              </div>
            </div>
            {(
              [
                ['heightCm', '身高', 152, 192, 'cm'],
                ['shoulderCm', '肩宽', 35, 52, 'cm'],
                ['chestCm', '胸围', 74, 118, 'cm'],
                ['waistCm', '腰围', 56, 94, 'cm'],
                ['hipCm', '臀围', 82, 116, 'cm'],
                ['sleeveCm', '袖长', 50, 68, 'cm'],
              ] as const
            ).map(([key, label, min, max, unit]) => (
              <div key={key}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor={`slider-${key}`} className="text-[#4F4D48] font-medium">
                    {label}
                  </label>
                  <span className="font-mono-num font-medium text-[#161618]">
                    {profile[key]} {unit}
                  </span>
                </div>
                <input
                  id={`slider-${key}`}
                  type="range"
                  min={min}
                  max={max}
                  value={profile[key]}
                  onChange={(e) => {
                    onUpdateProfile({ [key]: Number(e.target.value) });
                    setTrialSizeSelection(null);
                  }}
                  className="atelier-range"
                />
              </div>
            ))}
          </div>

          {/* Standard Size Chart & Anthropometric Comparison Table */}
          <div className="pt-4 border-t border-[#E7E4DC] space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Ruler className="w-3.5 h-3.5 text-[#7A633C]" />
                <h3 className="text-xs font-semibold text-[#161618]">
                  标准尺码对照表（cm）
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSizeChart((prev) => !prev)}
                className="inline-flex items-center gap-1 text-[11px] text-[#6E6C66] hover:text-[#161618] cursor-pointer whitespace-nowrap"
              >
                <span>{showSizeChart ? '收起' : '展开'}</span>
                {showSizeChart ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div className="text-[11px] text-[#5C5A55] leading-relaxed">
              <span className="font-medium text-[#161618]">
                推荐基础码 {baseSizeMatch.primarySize}（{baseSizeMatch.cnSpec} / EU {baseSizeMatch.euSize}）
              </span>
              <span className="mx-1.5 text-[#B4B0A6]">·</span>
              <span className="font-mono-num">契合度 {baseSizeMatch.confidencePct}%</span>
              <p className="text-[11px] text-[#72706A] mt-0.5">{bodyShape.note}</p>
            </div>

            {showSizeChart && (
              <div className="rounded-lg border border-[#E5E2DA] bg-white overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#ECE9E1] bg-[#FAF9F6] text-[10px] text-[#6E6C66] font-medium">
                      <th className="py-2 pl-2.5 pr-1.5 whitespace-nowrap">尺码 / 号型</th>
                      <th className="py-2 px-1.5 whitespace-nowrap">肩宽</th>
                      <th className="py-2 px-1.5 whitespace-nowrap">胸围</th>
                      <th className="py-2 px-1.5 whitespace-nowrap">腰围</th>
                      <th className="py-2 px-1.5 whitespace-nowrap">臀围</th>
                      <th className="py-2 pl-1.5 pr-2.5 whitespace-nowrap">袖长</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0EDE6] text-[10px] font-mono-num">
                    <tr className="bg-[#18181B] text-[#F4F4F2] font-semibold">
                      <td className="py-1.5 pl-2.5 pr-1.5 whitespace-nowrap">
                        <span>我的围度</span>
                        <span className="text-[9px] text-[#C8C6C0] ml-1 font-normal">
                          {profile.heightCm}cm
                        </span>
                      </td>
                      <td className="py-1.5 px-1.5 whitespace-nowrap">{profile.shoulderCm}</td>
                      <td className="py-1.5 px-1.5 whitespace-nowrap">{profile.chestCm}</td>
                      <td className="py-1.5 px-1.5 whitespace-nowrap">{profile.waistCm}</td>
                      <td className="py-1.5 px-1.5 whitespace-nowrap">{profile.hipCm}</td>
                      <td className="py-1.5 pl-1.5 pr-2.5 whitespace-nowrap">{profile.sleeveCm}</td>
                    </tr>
                    {STANDARD_SIZE_CHART.map((row) => {
                      const isMatched = row.size === baseSizeMatch.primarySize;
                      const inRange = (val: number, r: { min: number; max: number }) =>
                        val >= r.min && val <= r.max;
                      return (
                        <tr
                          key={row.size}
                          className={
                            isMatched
                              ? 'bg-[#F4EFE4] text-[#161618] font-semibold'
                              : 'text-[#55534E] hover:bg-[#FAF9F6]'
                          }
                        >
                          <td className="py-1.5 pl-2.5 pr-1.5 whitespace-nowrap">
                            <span>{row.size}</span>
                            <span className="text-[9px] text-[#7A7770] ml-1 font-normal">
                              {row.cnSpec} · EU{row.euSize}
                            </span>
                            {isMatched && (
                              <span className="ml-1 text-[9px] text-[#7A633C] font-semibold">
                                推荐
                              </span>
                            )}
                          </td>
                          <td
                            className={`py-1.5 px-1.5 whitespace-nowrap ${
                              inRange(profile.shoulderCm, row.shoulder) ? 'text-[#161618] font-semibold' : ''
                            }`}
                          >
                            {row.shoulder.min}-{row.shoulder.max}
                          </td>
                          <td
                            className={`py-1.5 px-1.5 whitespace-nowrap ${
                              inRange(profile.chestCm, row.chest) ? 'text-[#161618] font-semibold' : ''
                            }`}
                          >
                            {row.chest.min}-{row.chest.max}
                          </td>
                          <td
                            className={`py-1.5 px-1.5 whitespace-nowrap ${
                              inRange(profile.waistCm, row.waist) ? 'text-[#161618] font-semibold' : ''
                            }`}
                          >
                            {row.waist.min}-{row.waist.max}
                          </td>
                          <td
                            className={`py-1.5 px-1.5 whitespace-nowrap ${
                              inRange(profile.hipCm, row.hip) ? 'text-[#161618] font-semibold' : ''
                            }`}
                          >
                            {row.hip.min}-{row.hip.max}
                          </td>
                          <td
                            className={`py-1.5 pl-1.5 pr-2.5 whitespace-nowrap ${
                              inRange(profile.sleeveCm, row.sleeve) ? 'text-[#161618] font-semibold' : ''
                            }`}
                          >
                            {row.sleeve.min}-{row.sleeve.max}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Intelligent Garment Fit Deduction */}
          {activeFitGarment && activeFitDeduction && (
            <div className="pt-4 border-t border-[#E7E4DC] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-[#161618] whitespace-nowrap">
                  单品合身度智能推导
                </h3>
                <span className="text-[11px] font-mono-num text-[#7A633C] font-medium whitespace-nowrap">
                  {activeFitDeduction.overallLabel} · {activeFitDeduction.fitScore}分
                </span>
              </div>

              {/* Fit Preference Switcher */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#6E6C66] whitespace-nowrap">穿着版型偏好</span>
                <div className="grid grid-cols-3 gap-1 flex-1 max-w-[230px]">
                  {(
                    [
                      ['fitted', '修身贴合'],
                      ['standard', '标准版型'],
                      ['relaxed', '松弛廓形'],
                    ] as const
                  ).map(([prefId, prefLabel]) => {
                    const active = fitPreference === prefId;
                    return (
                      <button
                        key={prefId}
                        type="button"
                        onClick={() => {
                          setFitPreference(prefId);
                          setTrialSizeSelection(null);
                        }}
                        className={`py-1 px-1.5 text-[10px] font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-[#18181B] text-[#F4F4F2] border-[#18181B]'
                            : 'bg-white text-[#55534E] border-[#E5E2DA] hover:border-[#18181B]'
                        }`}
                      >
                        {prefLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Full-Outfit Fit Overview Matrix */}
              {outfitFitSummary.items.length > 0 && (
                <div className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] overflow-hidden">
                  <div className="px-3 py-2 border-b border-[#ECE9E1] flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#161618] truncate">
                      {outfitFitSummary.headline}
                    </span>
                    <span className="text-[10px] font-mono-num text-[#7A633C] font-semibold whitespace-nowrap">
                      均分 {outfitFitSummary.averageScore}
                    </span>
                  </div>
                  <div className="divide-y divide-[#ECE9E1]">
                    {outfitFitSummary.items.map(({ garment, deduction }) => {
                      const isSelected = garment.id === activeFitGarment.id;
                      const scoreTone =
                        deduction.overallStatus === 'tailor'
                          ? 'text-[#9F2D2D]'
                          : deduction.overallStatus === 'ideal'
                            ? 'text-[#246644]'
                            : 'text-[#5D4B2B]';
                      return (
                        <button
                          key={garment.id}
                          type="button"
                          onClick={() => {
                            setSelectedFitGarmentId(garment.id);
                            setTrialSizeSelection(null);
                          }}
                          className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            isSelected ? 'bg-[#F4EFE4]' : 'bg-white hover:bg-[#FAF9F6]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-semibold text-[#161618] truncate">
                              {garment.name}
                            </p>
                            <p className="text-[10px] text-[#72706A] truncate">
                              {CATEGORY_LABELS[garment.category]} · {deduction.overallLabel}
                            </p>
                          </div>
                          <div className="text-right shrink-0 font-mono-num">
                            <p className="text-[11px] font-semibold text-[#161618] whitespace-nowrap">
                              {deduction.isFootwear
                                ? deduction.euSize
                                : `${deduction.recommendedSize} · ${deduction.cnSpec}`}
                            </p>
                            <p className={`text-[10px] font-medium ${scoreTone}`}>
                              {deduction.fitScore}分
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="p-3.5 rounded-lg border border-[#E5E2DA] bg-white space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#161618] truncate">
                      {activeFitGarment.name}
                    </p>
                    <p className="text-[11px] text-[#72706A] mt-0.5">
                      {activeFitDeduction.fabricStretchLabel}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-mono-num font-semibold text-[#161618]">
                      {activeFitDeduction.isFootwear
                        ? activeFitDeduction.euSize
                        : `${activeFitDeduction.selectedSize} 码`}
                    </p>
                    <p className="text-[10px] font-mono-num text-[#72706A]">
                      {activeFitDeduction.isFootwear
                        ? '鞋楦推导'
                        : activeFitDeduction.cnSpec}
                    </p>
                  </div>
                </div>

                {/* Interactive Size Comparison Switcher (non-footwear) */}
                {!activeFitDeduction.isFootwear && (
                  <div className="flex items-center gap-1">
                    {STANDARD_SIZE_CHART.map((row) => {
                      const isSelected = row.size === activeFitDeduction.selectedSize;
                      const isRec = row.size === activeFitDeduction.recommendedSize;
                      return (
                        <button
                          key={row.size}
                          type="button"
                          onClick={() =>
                            setTrialSizeSelection(
                              row.size === activeFitDeduction.recommendedSize
                                ? null
                                : { garmentId: activeFitGarment.id, size: row.size },
                            )
                          }
                          className={`flex-1 py-1 text-[10px] font-mono-num rounded border transition-colors whitespace-nowrap cursor-pointer ${
                            isSelected
                              ? 'bg-[#18181B] text-[#F4F4F2] border-[#18181B] font-semibold'
                              : isRec
                                ? 'bg-[#F4EFE4] text-[#5D4B2B] border-[#D8CBAF] hover:border-[#18181B]'
                                : 'bg-[#FAF9F6] text-[#55534E] border-[#E8E5DD] hover:border-[#18181B]'
                          }`}
                        >
                          {row.size}
                          {isRec ? '·荐' : ''}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Per-zone Ease Breakdown */}
                {activeFitDeduction.zones.length > 0 && (
                  <div className="space-y-2.5 pt-1">
                    {activeFitDeduction.zones.map((zone) => {
                      const statusTone =
                        zone.status === 'tight'
                          ? 'text-[#9F2D2D]'
                          : zone.status === 'loose'
                            ? 'text-[#8A5A19]'
                            : zone.status === 'ideal'
                              ? 'text-[#246644]'
                              : 'text-[#5D4B2B]';
                      return (
                        <div key={zone.key} className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] gap-2">
                            <span className="font-medium text-[#161618] whitespace-nowrap">
                              {zone.label}
                            </span>
                            <span className="font-mono-num text-[10px] text-[#6E6C66] truncate">
                              本人 {zone.bodyCm} · 成衣 {zone.garmentCm} · 余量{' '}
                              {zone.easeCm >= 0 ? `+${zone.easeCm}` : zone.easeCm}cm
                            </span>
                            <span className={`font-medium whitespace-nowrap ${statusTone}`}>
                              {zone.statusLabel}
                            </span>
                          </div>
                          {/* Ease position rail: 30%..70% is ideal breathing zone */}
                          <div className="relative h-1.5 rounded-full bg-[#EFECE5] overflow-hidden">
                            <div
                              className="absolute inset-y-0 bg-[#DDD4C1]"
                              style={{ left: '30%', width: '40%' }}
                            />
                            <div
                              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#18181B] border border-white"
                              style={{ left: `${zone.gaugePos}%` }}
                            />
                          </div>
                          <p className="text-[10px] text-[#72706A]">{zone.verdict}</p>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="pt-2 border-t border-[#F0EDE6] space-y-1">
                  <p className="text-[11px] text-[#353431] leading-relaxed">
                    {activeFitDeduction.summary}
                  </p>
                  <p className="text-[11px] text-[#7A633C] leading-relaxed">
                    版型建议：{activeFitDeduction.tailoringTip}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-4 pt-2 border-t border-[#E7E4DC]">
            <div>
              <p className="text-xs font-semibold text-[#161618] mb-2">肤色调校</p>
              <div className="flex items-center gap-2.5">
                {SKIN_TONE_PRESETS.map((tone) => {
                  const active = profile.skinToneHex.toUpperCase() === tone.hex.toUpperCase();
                  return (
                    <button
                      key={tone.hex}
                      type="button"
                      title={tone.name}
                      aria-label={`选择肤色：${tone.name}`}
                      aria-pressed={active}
                      onClick={() => onUpdateProfile({ skinToneHex: tone.hex })}
                      className={`w-7 h-7 rounded-full border transition-transform cursor-pointer ${
                        active
                          ? 'ring-2 ring-[#18181B] ring-offset-2 scale-105'
                          : 'border-black/15 hover:scale-105'
                      }`}
                      style={{ backgroundColor: tone.hex }}
                    />
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#161618] mb-2">发型轮廓</p>
              <div className="grid grid-cols-2 gap-2">
                {HAIR_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateProfile({ hairStyle: opt.id })}
                    className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                      profile.hairStyle === opt.id
                        ? 'bg-[#18181B] text-[#F4F4F2] border-[#18181B]'
                        : 'bg-white text-[#4A4945] border-[#E5E2DA] hover:border-[#18181B]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CURRENT OUTFIT BREAKDOWN & STYLIST */}
      {activeTab === 'outfit' && (
        <div className="flex-1 overflow-y-auto atelier-scroll p-5 space-y-5">
          {/* Palette Harmony Card */}
          <div className="p-4 rounded-lg bg-white border border-[#E5E2DA]">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[#161618]">{harmony.label}</p>
              <span className="text-[11px] font-mono-num text-[#72706A]">
                {wornList.length} 件叠穿
              </span>
            </div>
            <p className="mt-1 text-xs text-[#64625C] leading-relaxed">{harmony.summary}</p>
            {harmony.palette.length > 0 && (
              <div className="mt-3 flex items-center gap-1.5 h-3 rounded overflow-hidden">
                {harmony.palette.map((hex) => (
                  <div
                    key={hex}
                    className="flex-1 h-full"
                    style={{ backgroundColor: hex }}
                    title={hex}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Worn Layers List */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-semibold text-[#161618]">当前上身清单</h3>
              {wornList.length > 0 && (
                <button
                  type="button"
                  onClick={onClearOutfit}
                  className="inline-flex items-center gap-1 text-[11px] text-[#6E6C66] hover:text-[#161618] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>清空换装</span>
                </button>
              )}
            </div>

            {wornList.length === 0 ? (
              <div className="p-5 rounded-lg border border-dashed border-[#D6D3CB] text-center">
                <p className="text-xs text-[#686660]">
                  切回「衣橱选穿」点选任意单品，或从「今日」带入推荐方案。
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#ECEAE2] border border-[#E5E2DA] rounded-lg bg-white overflow-hidden">
                {wornList.map((raw) => {
                  const item = normalizeGarment(raw);
                  const matchedFit = outfitFitSummary.items.find(
                    (entry) => entry.garment.id === item.id,
                  )?.deduction;
                  const justWorn = Boolean(recentFx?.addedIds.has(item.id));
                  return (
                    <div
                      key={item.id}
                      className={`atelier-layer-enter flex items-center justify-between gap-3 px-3 py-2.5 transition-colors duration-200 ${
                        justWorn ? 'bg-[#FAF6EC]' : 'hover:bg-[#FAF9F6]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-4 h-4 rounded-full border border-black/15 shrink-0"
                          style={{ backgroundColor: item.primaryColor }}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#161618] truncate">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-[#76746E] truncate">
                            <span>
                              {CATEGORY_LABELS[item.category]} · {item.storageLocation}
                            </span>
                            {matchedFit && (
                              <>
                                <span> · </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedFitGarmentId(item.id);
                                    setTrialSizeSelection(null);
                                    setActiveTab('self');
                                  }}
                                  className="font-mono-num text-[#7A633C] hover:text-[#161618] underline underline-offset-2 cursor-pointer"
                                >
                                  建议{' '}
                                  {matchedFit.isFootwear
                                    ? matchedFit.euSize
                                    : `${matchedFit.recommendedSize}（${matchedFit.cnSpec}）`}
                                </button>
                              </>
                            )}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleGarment(item)}
                        aria-label={`脱下 ${item.name}`}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-[#7A7770] hover:text-[#7A352E] hover:bg-[#F7ECEA] active:scale-95 rounded transition-all cursor-pointer shrink-0"
                      >
                        <span>脱下</span>
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Tiered L1 / L2 Rendering Architecture Card */}
          <div className="p-3.5 rounded-lg bg-[#F2EFE8] border border-[#E3DDD0] space-y-2.5">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#161618]">
                L1 端侧实时试衣 → L2 按需影棚成片
              </p>
              <p className="text-[11px] text-[#5E5C56] leading-relaxed">
                当前默认走 L1 端侧 5 视角转台与实时织物贴合（0 延迟）；敲定造型后可按需进入 L2 影棚成片分屏对照与 Gemini 实景剪裁精评。
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={wornList.length === 0}
                onClick={onOpenL2Compare}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-[#18181B] text-[#F4F4F2] hover:bg-[#2E2E33] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#D9BC84]" />
                <span>L2 影棚成片</span>
              </button>
              <button
                type="button"
                disabled={wornList.length === 0}
                onClick={onOpenExportStudio}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[#C6B38E] bg-white text-[#5C4825] hover:border-[#8A6D3B] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>导出 PDF / 海报</span>
              </button>
            </div>
          </div>

          {/* AI Stylist Critique */}
          <div className="pt-2 border-t border-[#E7E4DC] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#161618]">AI 私人造型师点评</h3>
              <button
                type="button"
                disabled={wornList.length === 0 || stylistLoading}
                onClick={handleAskStylist}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#18181B] text-[#18181B] hover:bg-[#18181B] hover:text-[#F4F4F2] transition-colors cursor-pointer disabled:opacity-40"
              >
                {stylistLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>点评这套穿搭</span>
              </button>
            </div>

            {stylistError && (
              <p className="text-xs text-[#8C2B23] bg-[#FBECEB] px-3 py-2 rounded-lg">
                {stylistError}
              </p>
            )}

            {stylistResult && (
              <div className="p-4 rounded-lg bg-white border border-[#E5E2DA] space-y-2">
                {stylistResult.outfitKey !== outfitKey && (
                  <p className="text-[10px] font-medium text-[#8A5A19] bg-[#FAF4E8] px-2 py-1 rounded">
                    当前穿搭已变更，以上为上一套方案点评，可点击右上角重新点评。
                  </p>
                )}
                <p className="font-display text-lg font-semibold text-[#161618]">
                  {stylistResult.critique.headline}
                </p>
                <p className="text-xs text-[#4C4A46] leading-relaxed">
                  {stylistResult.critique.critique}
                </p>
                <p className="text-xs text-[#7A633C] font-medium pt-1">
                  微调建议：{stylistResult.critique.suggestion}
                </p>
                <p className="text-[11px] text-[#7A7770]">
                  适配场合 · {stylistResult.critique.occasion}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Persistent Decision Footer: Adopt as Today's Wear + Save to Outfits */}
      <div className="px-5 py-3.5 border-t border-[#E4E1D9] bg-white space-y-2.5 shrink-0">
        {wornList.length > 0 && (
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#6E6C66]">
            <span className="truncate">
              已穿戴 {wornList.length} 件：{wornList.map((g) => g.name).join(' / ')}
            </span>
            <button
              type="button"
              onClick={onClearOutfit}
              aria-label="清空当前所有衣物"
              className="p-1 text-[#72706A] hover:text-[#161618] rounded cursor-pointer shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              disabled={wornList.length === 0}
              onClick={onOpenL2Compare}
              className="inline-flex items-center justify-center gap-1 px-2 py-2 text-xs font-medium rounded-lg border border-[#8A6D3B] text-[#7A5E30] bg-[#FAF6EE] hover:bg-[#F3ECE0] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>L2 成片</span>
            </button>
            <button
              type="button"
              disabled={wornList.length === 0}
              onClick={onOpenExportStudio}
              data-testid="fitting-export-studio-btn"
              className="inline-flex items-center justify-center gap-1 px-2 py-2 text-xs font-medium rounded-lg border border-[#C6B38E] text-[#5C4825] bg-white hover:border-[#8A6D3B] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40"
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>PDF/海报</span>
            </button>
            <button
              type="button"
              disabled={wornList.length === 0}
              onClick={onCaptureLook}
              className="inline-flex items-center justify-center gap-1 px-2 py-2 text-xs font-medium rounded-lg border border-[#18181B] text-[#18181B] hover:bg-black/5 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40"
            >
              <Camera className="w-3.5 h-3.5 shrink-0" />
              <span>存搭配</span>
            </button>
          </div>
          <button
            type="button"
            disabled={wornList.length === 0}
            onClick={onAdoptForToday}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium rounded-lg bg-[#18181B] text-[#F4F4F2] hover:bg-[#2E2E33] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40"
          >
            <Check className="w-3.5 h-3.5" />
            <span>记为今日穿着</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
