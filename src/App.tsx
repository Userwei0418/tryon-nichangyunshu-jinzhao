import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Check, Shirt, Sparkles, Sun, X } from 'lucide-react';
import type {
  AccountDemoMode,
  AppSection,
  Garment,
  GarmentCategory,
  GarmentStatus,
  LightingMoodId,
  OccasionId,
  OutfitSelection,
  SavedLook,
  StorageZone,
  VirtualSelfProfile,
  WeatherPresetId,
  WearLog,
} from './types/wardrobe';
import {
  applyFittingRoomGarmentClick,
  applyGarmentToggle,
  DEFAULT_OUTFIT,
  DEFAULT_VIRTUAL_SELF,
  INITIAL_WARDROBE,
  LIGHTING_META,
  resolveWornGarments,
  sanitizeVirtualSelfProfile,
  TRIAL_CAPSULE_WARDROBE,
} from './utils/wardrobeLogic';
import {
  buildInitialDemoSavedLooks,
  buildInitialDemoWearLogs,
  describeStorageLocations,
  getTodayIsoDate,
  normalizeGarment,
  recordDailyWear,
  resetAllCleaningGarments,
  updateGarmentStatus,
  updateGarmentStorage,
} from './utils/dailyEngine';
import {
  SpatialMirrorStage,
  type SpatialMirrorHandle,
} from './components/SpatialMirrorStage';
import { Atelier3DStage } from './components/Atelier3DStage';
import { StylingDrawer } from './components/StylingDrawer';
import { TodayView } from './components/TodayView';
import { ClosetArchiveView } from './components/ClosetArchiveView';
import { LookbookView, type OutfitsSubTab } from './components/LookbookView';
import { GarmentScannerModal, type ScannerModalMode } from './components/GarmentScannerModal';
import { L2StudioCompareModal } from './components/L2StudioCompareModal';
import { RoadshowCueDrawer, type RoadshowAct } from './components/RoadshowCueDrawer';
import type { L2StudioRenderRecord } from './utils/l2StudioCompositor';

const STORAGE_KEYS = {
  accountMode: 'yixu_account_mode_v2',
  demoWardrobe: 'yixu_demo_wardrobe_v2',
  freshWardrobe: 'yixu_fresh_wardrobe_v2',
  demoLooks: 'yixu_demo_looks_v2',
  freshLooks: 'yixu_fresh_looks_v2',
  demoWearLogs: 'yixu_demo_wear_logs_v2',
  freshWearLogs: 'yixu_fresh_wear_logs_v2',
  outfit: 'yixu_current_outfit_v2',
  profile: 'atelier_mirror_profile_v1',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore localStorage quota exceeded
  }
}

export default function App() {
  const todayDate = useMemo(() => getTodayIsoDate(), []);

  const [section, setSection] = useState<AppSection>('today');
  const [outfitsSubTab, setOutfitsSubTab] = useState<OutfitsSubTab>('looks');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerInitialMode, setScannerInitialMode] = useState<ScannerModalMode>('manual');
  const [l2ModalOpen, setL2ModalOpen] = useState(false);
  const [l2History, setL2History] = useState<L2StudioRenderRecord[]>([]);
  const [lightingMood, setLightingMood] = useState<LightingMoodId>('daylight');
  const [focusCategory, setFocusCategory] = useState<GarmentCategory | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Today decision inputs
  const [weather, setWeather] = useState<WeatherPresetId>('temp-swing');
  const [occasion, setOccasion] = useState<OccasionId>('commute');
  const [includeHuashang, setIncludeHuashang] = useState<boolean>(false);
  const [lockedGarmentId, setLockedGarmentId] = useState<string | null>(null);

  // Roadshow Account Mode: Account A (demo mature closet) vs Account B (0-item fresh cold-start)
  const [accountMode, setAccountMode] = useState<AccountDemoMode>(() =>
    loadJson<AccountDemoMode>(STORAGE_KEYS.accountMode, 'demo'),
  );

  const [demoWardrobe, setDemoWardrobe] = useState<Garment[]>(() => {
    const saved = loadJson<Garment[] | null>(STORAGE_KEYS.demoWardrobe, null);
    if (Array.isArray(saved) && saved.length > 0) {
      const seedImages = new Map(
        INITIAL_WARDROBE.filter((g) => Boolean(g.imageUrl)).map((g) => [g.id, g.imageUrl]),
      );
      const hydrated = saved.map((item) => {
        const ng = normalizeGarment(item);
        const latestImg = seedImages.get(ng.id);
        return !ng.imageUrl && latestImg ? { ...ng, imageUrl: latestImg } : ng;
      });
      const existingIds = new Set(hydrated.map((g) => g.id));
      const newSeedIds = new Set([
        'sage-storm-trench',
        'champagne-silk-blouse',
        'mist-blue-cardigan',
        'hs-velvet-vest',
        'champagne-slip-dress',
        'ivory-minimal-sneakers',
        'hs-qipao-dress',
      ]);
      const newSeedAdditions = INITIAL_WARDROBE.filter(
        (g) => newSeedIds.has(g.id) && !existingIds.has(g.id),
      ).map(normalizeGarment);
      return [...hydrated, ...newSeedAdditions];
    }
    return INITIAL_WARDROBE.map(normalizeGarment);
  });

  const [freshWardrobe, setFreshWardrobe] = useState<Garment[]>(() => {
    const saved = loadJson<Garment[] | null>(STORAGE_KEYS.freshWardrobe, null);
    if (Array.isArray(saved)) return saved.map(normalizeGarment);
    return [];
  });

  const [demoLooks, setDemoLooks] = useState<SavedLook[]>(() => {
    const saved = loadJson<SavedLook[] | null>(STORAGE_KEYS.demoLooks, null);
    const seedLooks = buildInitialDemoSavedLooks(INITIAL_WARDROBE);
    if (Array.isArray(saved)) {
      const huashangSeed = seedLooks.find((l) => l.id === 'seed-look-neo-chinese');
      const patched = saved.map((look) =>
        look.id === 'seed-look-neo-chinese' &&
        huashangSeed?.snapshotDataUrl &&
        look.snapshotDataUrl?.includes('mirror_blazer_skirt')
          ? { ...look, snapshotDataUrl: huashangSeed.snapshotDataUrl }
          : look,
      );
      const existingIds = new Set(patched.map((l) => l.id));
      const addedSeedLookIds = new Set([
        'seed-look-pankou-denim',
        'seed-look-jacket-trousers',
        'seed-look-rainy-trench',
        'seed-look-velvet-vest',
        'seed-look-cardigan-casual',
        'seed-look-hs-qipao',
      ]);
      const addedSeeds = seedLooks.filter(
        (l) => addedSeedLookIds.has(l.id) && !existingIds.has(l.id),
      );
      return [...patched, ...addedSeeds];
    }
    return seedLooks;
  });

  const [freshLooks, setFreshLooks] = useState<SavedLook[]>(() =>
    loadJson<SavedLook[]>(STORAGE_KEYS.freshLooks, []),
  );

  const [demoWearLogs, setDemoWearLogs] = useState<WearLog[]>(() => {
    const saved = loadJson<WearLog[] | null>(STORAGE_KEYS.demoWearLogs, null);
    if (Array.isArray(saved)) return saved;
    return buildInitialDemoWearLogs(INITIAL_WARDROBE, todayDate);
  });

  const [freshWearLogs, setFreshWearLogs] = useState<WearLog[]>(() =>
    loadJson<WearLog[]>(STORAGE_KEYS.freshWearLogs, []),
  );

  const [outfit, setOutfit] = useState<OutfitSelection>(() =>
    loadJson<OutfitSelection>(STORAGE_KEYS.outfit, DEFAULT_OUTFIT),
  );

  const [profile, setProfile] = useState<VirtualSelfProfile>(() =>
    sanitizeVirtualSelfProfile(
      loadJson<Partial<VirtualSelfProfile>>(STORAGE_KEYS.profile, DEFAULT_VIRTUAL_SELF),
    ),
  );

  const wardrobe = accountMode === 'demo' ? demoWardrobe : freshWardrobe;
  const setWardrobe = accountMode === 'demo' ? setDemoWardrobe : setFreshWardrobe;
  const looks = accountMode === 'demo' ? demoLooks : freshLooks;
  const setLooks = accountMode === 'demo' ? setDemoLooks : setFreshLooks;
  const wearLogs = accountMode === 'demo' ? demoWearLogs : freshWearLogs;
  const setWearLogs = accountMode === 'demo' ? setDemoWearLogs : setFreshWearLogs;

  const [stageEngine, setStageEngine] = useState<'2.5d' | '3d'>('2.5d');
  const stageRef = useRef<SpatialMirrorHandle | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 3600);
  };

  useEffect(() => saveJson(STORAGE_KEYS.accountMode, accountMode), [accountMode]);
  useEffect(() => saveJson(STORAGE_KEYS.demoWardrobe, demoWardrobe), [demoWardrobe]);
  useEffect(() => saveJson(STORAGE_KEYS.freshWardrobe, freshWardrobe), [freshWardrobe]);
  useEffect(() => saveJson(STORAGE_KEYS.demoLooks, demoLooks), [demoLooks]);
  useEffect(() => saveJson(STORAGE_KEYS.freshLooks, freshLooks), [freshLooks]);
  useEffect(() => saveJson(STORAGE_KEYS.demoWearLogs, demoWearLogs), [demoWearLogs]);
  useEffect(() => saveJson(STORAGE_KEYS.freshWearLogs, freshWearLogs), [freshWearLogs]);
  useEffect(() => saveJson(STORAGE_KEYS.outfit, outfit), [outfit]);
  useEffect(() => saveJson(STORAGE_KEYS.profile, profile), [profile]);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [section]);

  useEffect(() => {
    if (!scannerOpen && !l2ModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (l2ModalOpen) setL2ModalOpen(false);
        else if (scannerOpen) setScannerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [scannerOpen, l2ModalOpen]);

  const worn = useMemo(
    () => resolveWornGarments(outfit, wardrobe),
    [outfit, wardrobe],
  );

  const openAddModal = (mode: ScannerModalMode = 'manual') => {
    setScannerInitialMode(mode);
    setScannerOpen(true);
  };

  const handleSwitchAccountMode = (nextMode: AccountDemoMode) => {
    setAccountMode(nextMode);
    setLockedGarmentId(null);
    if (nextMode === 'fresh') {
      showNotice('已切换至新账号冷启动体验（0 件空衣橱）');
    } else {
      showNotice('已切回演示号成熟衣橱（含两周穿着记录）');
    }
  };

  const handleLoadTrialCapsule = () => {
    const capsule = TRIAL_CAPSULE_WARDROBE.map(normalizeGarment);
    setWardrobe(capsule);
    setOutfit({
      outerwearId: 'camel-wool-coat',
      topId: 'ivory-merino-knit',
      bottomId: 'indigo-wide-denim',
      dressId: null,
      shoesId: 'espresso-ankle-boots',
    });
    showNotice('已载入 6 件基础体验胶囊，今日穿搭方案已就绪');
  };

  const handleToggleGarment = (garment: Garment) => {
    setFocusCategory(garment.category);
    setOutfit((prev) => {
      const { outfit: next, autoUncoveredOuterwear } = applyFittingRoomGarmentClick(
        prev,
        garment,
      );
      if (autoUncoveredOuterwear) {
        showNotice(`已暂脱外套以完整展示「${garment.name}」`);
      }
      return next;
    });
  };

  const handleClearOutfit = () => {
    setFocusCategory(null);
    setOutfit({
      topId: null,
      outerwearId: null,
      bottomId: null,
      dressId: null,
      shoesId: null,
    });
  };

  const handleUpdateProfile = (patch: Partial<VirtualSelfProfile>) => {
    setProfile((prev) => sanitizeVirtualSelfProfile({ ...prev, ...patch }));
  };

  const handleSaveNewGarment = (garment: Garment, wearImmediately: boolean) => {
    const normalized = normalizeGarment(garment);
    setWardrobe((prev) => [normalized, ...prev]);
    if (wearImmediately) {
      setOutfit((prev) => applyGarmentToggle(prev, normalized));
      setSection('fitting');
      showNotice(`已入柜并上身试穿：${normalized.name}`);
    } else {
      showNotice(`已入柜「${normalized.name}」并同步至今日推荐`);
    }
  };

  const handleBatchSaveGarments = (garments: Garment[], wearImmediately: boolean) => {
    if (garments.length === 0) return;
    const normalizedBatch = garments.map(normalizeGarment);
    setWardrobe((prev) => [...normalizedBatch, ...prev]);
    if (wearImmediately) {
      setOutfit((prev) => {
        let next = { ...prev };
        for (const item of normalizedBatch) {
          next = applyGarmentToggle(next, item);
        }
        return next;
      });
      setSection('fitting');
      showNotice(`已一键拆衣入柜 ${normalizedBatch.length} 件并上身试穿`);
    } else {
      showNotice(`已一键拆衣入柜 ${normalizedBatch.length} 件，已同步至今日推荐`);
    }
  };

  const handleRecordL2Render = (record: L2StudioRenderRecord) => {
    setL2History((prev) => {
      const filtered = prev.filter((item) => item.cacheKey !== record.cacheKey);
      return [record, ...filtered].slice(0, 8);
    });
  };

  const handleSaveL2PlateToLookbook = (plateDataUrl: string, gradeLabel: string) => {
    const index = looks.length + 1;
    const newLook: SavedLook = {
      id: `look-l2-${Date.now()}`,
      title: `L2 影棚成片 ${String(index).padStart(2, '0')} · ${gradeLabel}`,
      createdAt: todayDate,
      lightingMood,
      outfit: { ...outfit },
      garmentNames: worn.list.length > 0 ? worn.list.map((g) => g.name) : ['极简素坯造型'],
      paletteHexes: Array.from(new Set(worn.list.map((g) => g.primaryColor))),
      snapshotDataUrl: plateDataUrl,
      note: `L2 高定影棚成片（${profile.heightCm}cm）`,
      occasion,
      favorite: true,
      includesHuashang: worn.list.some((g) => g.sourceModule === 'huashang'),
    };
    setLooks((prev) => [newLook, ...prev]);
    showNotice('已将 L2 影棚成片定格并收藏至「穿搭 → 我的搭配库」');
  };

  const handleRunRoadshowAct = (actId: RoadshowAct['id']) => {
    if (actId === 'act1') {
      setSection('closet');
      openAddModal('decompose');
      showNotice('第一幕：打开全身照智能拆衣，可直接点选路演样片演示批量入柜');
    } else if (actId === 'act2') {
      setAccountMode('demo');
      setWeather('temp-swing');
      setOccasion('commute');
      setIncludeHuashang(false);
      setSection('today');
      showNotice('第二幕：已切至「今日」理性决策视图，可展开依据或原地换一件');
    } else if (actId === 'act3') {
      setAccountMode('demo');
      setOutfit({
        outerwearId: 'charcoal-arch-blazer',
        topId: 'ivory-merino-knit',
        bottomId: 'hs-mamian-skirt',
        dressId: null,
        shoesId: 'obsidian-penny-loafers',
      });
      setLightingMood('daylight');
      setSection('fitting');
      showNotice('第三幕：已载入华裳「西装 × 青黛马面裙」，可体验 L1 转体并开启 L2 成片对比');
    } else if (actId === 'act4') {
      setAccountMode('demo');
      setOutfitsSubTab('calendar');
      setSection('outfits');
      showNotice('第四幕：已切至「穿着日历与复利分析」，展示 CPW 与 45 天沉睡唤醒');
    }
  };

  const handleDeleteGarment = (garmentId: string) => {
    setWardrobe((prev) => prev.filter((g) => g.id !== garmentId));
    setOutfit((prev) => ({
      topId: prev.topId === garmentId ? null : prev.topId,
      outerwearId: prev.outerwearId === garmentId ? null : prev.outerwearId,
      bottomId: prev.bottomId === garmentId ? null : prev.bottomId,
      dressId: prev.dressId === garmentId ? null : prev.dressId,
      shoesId: prev.shoesId === garmentId ? null : prev.shoesId,
    }));
    showNotice('已从个人衣橱移除该单品');
  };

  const handleUpdateStatus = (garmentId: string, nextStatus: GarmentStatus) => {
    setWardrobe((prev) => updateGarmentStatus(prev, garmentId, nextStatus));
    const target = wardrobe.find((g) => g.id === garmentId);
    if (target) {
      const msg =
        nextStatus === 'available'
          ? `「${target.name}」已洗净归位，重新参与今日推荐`
          : `「${target.name}」已移出今日推荐（状态：${
              nextStatus === 'laundry'
                ? '待洗'
                : nextStatus === 'dry-clean'
                  ? '干洗中'
                  : '换季封存'
            }）`;
      showNotice(msg);
    }
  };

  const handleResetAllCleaning = () => {
    const count = wardrobe.filter((g) => {
      const status = normalizeGarment(g).status;
      return status === 'laundry' || status === 'dry-clean';
    }).length;
    if (count === 0) return;
    setWardrobe((prev) => resetAllCleaningGarments(prev));
    showNotice(`已将 ${count} 件待洗 / 干洗单品全部洗净归位，重新参与今日推荐`);
  };

  const handleUpdateStorage = (garmentId: string, zone: StorageZone) => {
    setWardrobe((prev) => updateGarmentStorage(prev, garmentId, zone));
    showNotice(`已更新收纳位置：${zone}`);
  };

  const handleUpdateGarmentMeta = (
    garmentId: string,
    patch: Partial<Pick<Garment, 'price' | 'styleNote'>>,
  ) => {
    setWardrobe((prev) =>
      prev.map((raw) => (raw.id === garmentId ? { ...normalizeGarment(raw), ...patch } : raw)),
    );
    showNotice('已更新衣物档案与单次成本');
  };

  const handleTryOnFromArchive = (garment: Garment) => {
    const alreadyWorn =
      outfit.topId === garment.id ||
      outfit.outerwearId === garment.id ||
      outfit.bottomId === garment.id ||
      outfit.dressId === garment.id ||
      outfit.shoesId === garment.id;
    setFocusCategory(garment.category);
    if (!alreadyWorn) {
      setOutfit((prev) => applyFittingRoomGarmentClick(prev, garment).outfit);
    }
    setSection('fitting');
  };

  const handlePreviewOutfitInFitting = (targetOutfit: OutfitSelection) => {
    setFocusCategory(null);
    setOutfit({ ...targetOutfit });
    setSection('fitting');
  };

  const handleAdoptForDate = (params: {
    date: string;
    targetOutfit: OutfitSelection;
    targetWeather: WeatherPresetId;
    targetOccasion: OccasionId;
    source: WearLog['source'];
    note?: string;
    navigateToToday?: boolean;
  }) => {
    const result = recordDailyWear({
      wardrobe,
      wearLogs,
      date: params.date,
      outfit: params.targetOutfit,
      weather: params.targetWeather,
      occasion: params.targetOccasion,
      source: params.source,
      note: params.note,
    });
    setWardrobe(result.wardrobe);
    setWearLogs(result.wearLogs);
    setOutfit({ ...params.targetOutfit });
    if (params.navigateToToday) {
      setSection('today');
    }
    const wornItems = resolveWornGarments(params.targetOutfit, result.wardrobe).list;
    const zones = describeStorageLocations(wornItems);
    showNotice(
      params.date === todayDate
        ? `已记为今日穿着${zones ? ` · 取衣：${zones}` : ''}`
        : `已补记 ${params.date} 穿着档案`,
    );
  };

  const handleCaptureLook = () => {
    const snapshot = stageRef.current?.captureSnapshot();
    const index = looks.length + 1;
    const newLook: SavedLook = {
      id: `look-${Date.now()}`,
      title: `搭配方案 ${String(index).padStart(2, '0')} · ${LIGHTING_META[lightingMood].label}`,
      createdAt: todayDate,
      lightingMood,
      outfit: { ...outfit },
      garmentNames:
        worn.list.length > 0 ? worn.list.map((g) => g.name) : ['极简素坯造型'],
      paletteHexes: Array.from(new Set(worn.list.map((g) => g.primaryColor))),
      snapshotDataUrl: snapshot ?? undefined,
      note: `${profile.heightCm}cm 试衣间定格`,
      occasion,
      favorite: false,
      includesHuashang: worn.list.some((g) => g.sourceModule === 'huashang'),
    };

    setLooks((prev) => [newLook, ...prev]);
    showNotice('已存入「穿搭 → 我的搭配库」');
  };

  const handleSaveManualLook = (params: {
    title: string;
    outfit: OutfitSelection;
    occasion: OccasionId;
    note: string;
  }) => {
    const wornItems = resolveWornGarments(params.outfit, wardrobe).list;
    const newLook: SavedLook = {
      id: `look-${Date.now()}`,
      title: params.title,
      createdAt: todayDate,
      lightingMood: 'daylight',
      outfit: { ...params.outfit },
      garmentNames: wornItems.map((g) => g.name),
      paletteHexes: Array.from(new Set(wornItems.map((g) => g.primaryColor))),
      note: params.note,
      occasion: params.occasion,
      favorite: false,
      includesHuashang: wornItems.some((g) => g.sourceModule === 'huashang'),
    };
    setLooks((prev) => [newLook, ...prev]);
    showNotice(`已保存搭配方案「${params.title}」`);
  };

  const handleWearSavedLook = (look: SavedLook) => {
    setOutfit({ ...look.outfit });
    setLightingMood(look.lightingMood);
    setSection('fitting');
    showNotice(`已在试衣间还原：${look.title}`);
  };

  const handleToggleFavoriteLook = (lookId: string) => {
    setLooks((prev) =>
      prev.map((l) => (l.id === lookId ? { ...l, favorite: !l.favorite } : l)),
    );
  };

  const handleDeleteLook = (lookId: string) => {
    setLooks((prev) => prev.filter((l) => l.id !== lookId));
    showNotice('已删除该搭配方案');
  };

  const handleAwakenGarmentInToday = (garment: Garment) => {
    setLockedGarmentId(garment.id);
    if (garment.sourceModule === 'huashang') {
      setIncludeHuashang(true);
    }
    setSection('today');
    showNotice(`已围绕「${garment.name}」生成今日唤醒方案`);
  };

  const navItems: Array<{
    id: AppSection;
    label: string;
    Icon: typeof Sun;
  }> = [
    { id: 'today', label: '今日', Icon: Sun },
    { id: 'closet', label: '衣橱', Icon: Shirt },
    { id: 'outfits', label: '穿搭', Icon: CalendarDays },
    { id: 'fitting', label: '试衣间', Icon: Sparkles },
  ];

  return (
    <div
      className={`flex flex-col bg-[#F4F2EE] text-[#161618] ${
        section === 'fitting' ? 'lg:h-screen lg:overflow-hidden min-h-screen' : 'min-h-screen'
      }`}
    >
      {/* Strict 3-Zone Top Bar Contract (Desktop full 3-zone, Mobile compact 52px) */}
      <header className="sticky top-0 z-30 h-13 md:h-16 shrink-0 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6 bg-[#FAF9F6]/95 border-b border-[#E3E0D8]">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => setSection('today')}
          className="font-display text-2xl font-semibold tracking-tight text-[#161618] whitespace-nowrap shrink-0 cursor-pointer hover:opacity-80 transition-opacity"
        >
          衣序
        </button>

        {/* Zone 2: 4 Clean Single-Line Nav Links (Desktop & Tablet) */}
        <nav
          aria-label="主导航"
          className="hidden md:flex items-center gap-8"
        >
          {navItems.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'outfits') setOutfitsSubTab('looks');
                  setSection(item.id);
                }}
                aria-current={active ? 'page' : undefined}
                className={`py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors border-b-2 cursor-pointer ${
                  active
                    ? 'text-[#161618] border-[#18181B]'
                    : 'text-[#66645E] border-transparent hover:text-[#161618] hover:border-[#CFCBC2]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary CTA */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={() => openAddModal('manual')}
            className="px-4 py-2 text-xs font-medium text-[#F4F4F2] bg-[#18181B] hover:bg-[#2E2E33] active:scale-[0.98] rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            录入新衣
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      {section === 'today' && (
        <div key="view-today" className="atelier-view-enter">
          <TodayView
          wardrobe={wardrobe}
          wearLogs={wearLogs}
          todayDate={todayDate}
          weather={weather}
          occasion={occasion}
          includeHuashang={includeHuashang}
          lockedGarmentId={lockedGarmentId}
          accountMode={accountMode}
          onWeatherChange={setWeather}
          onOccasionChange={setOccasion}
          onToggleHuashang={setIncludeHuashang}
          onClearLockedGarment={() => setLockedGarmentId(null)}
          onSwitchAccountMode={handleSwitchAccountMode}
          onLoadTrialCapsule={handleLoadTrialCapsule}
          onOpenQuickAdd={() => openAddModal('manual')}
          onOpenDecompose={() => openAddModal('decompose')}
          onSaveLookFromToday={handleSaveManualLook}
          onPreviewInFitting={handlePreviewOutfitInFitting}
          onAdoptForToday={(targetOutfit, w, o) =>
            handleAdoptForDate({
              date: todayDate,
              targetOutfit,
              targetWeather: w,
              targetOccasion: o,
              source: 'today-pick',
            })
          }
          onGoToCalendar={() => {
            setOutfitsSubTab('calendar');
            setSection('outfits');
          }}
        />
        </div>
      )}

      {section === 'closet' && (
        <div key="view-closet" className="atelier-view-enter">
          <ClosetArchiveView
            wardrobe={wardrobe}
            outfit={outfit}
            accountMode={accountMode}
            onSwitchAccountMode={handleSwitchAccountMode}
            onLoadTrialCapsule={handleLoadTrialCapsule}
            onTryOnAndOpenStage={handleTryOnFromArchive}
            onGenerateTodayWithGarment={handleAwakenGarmentInToday}
            onUpdateStatus={handleUpdateStatus}
            onResetAllCleaning={handleResetAllCleaning}
            onUpdateStorage={handleUpdateStorage}
            onUpdateGarmentMeta={handleUpdateGarmentMeta}
            onDeleteGarment={handleDeleteGarment}
            onOpenScanner={(mode) => openAddModal(mode ?? 'manual')}
          />
        </div>
      )}

      {section === 'outfits' && (
        <div key={`view-outfits-${outfitsSubTab}`} className="atelier-view-enter">
          <LookbookView
            key={outfitsSubTab}
          wardrobe={wardrobe}
          looks={looks}
          wearLogs={wearLogs}
          todayDate={todayDate}
          initialSubTab={outfitsSubTab}
          onWearLook={handleWearSavedLook}
          onSetLookAsToday={(look) =>
            handleAdoptForDate({
              date: todayDate,
              targetOutfit: look.outfit,
              targetWeather: weather,
              targetOccasion: look.occasion ?? occasion,
              source: 'lookbook',
              note: `套用搭配库「${look.title}」`,
              navigateToToday: true,
            })
          }
          onToggleFavoriteLook={handleToggleFavoriteLook}
          onDeleteLook={handleDeleteLook}
          onSaveManualLook={handleSaveManualLook}
          onRecordDateWear={({ date, outfit: targetOutfit, weather: w, occasion: o, note }) =>
            handleAdoptForDate({
              date,
              targetOutfit,
              targetWeather: w,
              targetOccasion: o,
              source: 'manual',
              note,
            })
          }
          onPreviewOutfitInFitting={handlePreviewOutfitInFitting}
          onUpdateGarmentStatus={handleUpdateStatus}
          onAwakenSleeperInToday={handleAwakenGarmentInToday}
          onGoToStudio={() => setSection('fitting')}
        />
        </div>
      )}

      {section === 'fitting' && (
        <main className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden pb-16 md:pb-0">
          {/* Unobstructed Fitting Room Stage (3D Atelier Mannequin / 2.5D Studio Mirror) */}
          <section
            aria-label="衣序智能试衣间舞台"
            className="lg:col-span-8 h-[60vh] lg:h-full min-h-0 relative bg-[#E5E3DD] overflow-hidden"
          >
            {/* Clean Top-Center Engine Switcher (no backdrop-blur over WebGL) */}
            <div
              role="group"
              aria-label="试衣渲染引擎切换"
              className="absolute top-3.5 left-1/2 -translate-x-1/2 z-30 inline-flex items-center p-0.5 rounded-lg border border-[#1C1B19]/14 bg-[#FAF8F4]/95 shadow-xs"
            >
              <button
                type="button"
                aria-pressed={stageEngine === '2.5d'}
                onClick={() => setStageEngine('2.5d')}
                className={`px-3 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  stageEngine === '2.5d'
                    ? 'bg-[#1C1B19] text-[#F9F7F3]'
                    : 'text-[#524F49] hover:text-[#1C1B19]'
                }`}
              >
                2.5D 实拍
              </button>
              <button
                type="button"
                aria-pressed={stageEngine === '3d'}
                onClick={() => setStageEngine('3d')}
                className={`px-3 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  stageEngine === '3d'
                    ? 'bg-[#1C1B19] text-[#F9F7F3]'
                    : 'text-[#524F49] hover:text-[#1C1B19]'
                }`}
              >
                3D 真人台
              </button>
            </div>

            {stageEngine === '3d' ? (
              <Atelier3DStage
                ref={stageRef}
                profile={profile}
                wardrobe={wardrobe}
                outfit={outfit}
                wornList={worn.list}
                lightingMood={lightingMood}
                onLightingChange={setLightingMood}
                onCaptureLook={handleCaptureLook}
              />
            ) : (
              <SpatialMirrorStage
                ref={stageRef}
                profile={profile}
                wardrobe={wardrobe}
                outfit={outfit}
                wornList={worn.list}
                focusCategory={focusCategory}
                lightingMood={lightingMood}
                onLightingChange={setLightingMood}
                onCaptureLook={handleCaptureLook}
                onSwitchTo3D={() => setStageEngine('3d')}
              />
            )}
          </section>

          {/* Docked Right Styling Drawer */}
          <div className="lg:col-span-4 lg:h-full min-h-0 overflow-hidden">
            <StylingDrawer
              wardrobe={wardrobe}
              outfit={outfit}
              wornList={worn.list}
              profile={profile}
              lightingMood={lightingMood}
              onToggleGarment={handleToggleGarment}
              onApplyOutfit={(nextOutfit) => {
                setFocusCategory(null);
                setOutfit(nextOutfit);
              }}
              onClearOutfit={handleClearOutfit}
              onUpdateProfile={handleUpdateProfile}
              onOpenScanner={() => openAddModal('decompose')}
              onOpenL2Compare={() => setL2ModalOpen(true)}
              onCaptureLook={handleCaptureLook}
              onAdoptForToday={() =>
                handleAdoptForDate({
                  date: todayDate,
                  targetOutfit: outfit,
                  targetWeather: weather,
                  targetOccasion: occasion,
                  source: 'fitting-adopt',
                  note: '试衣间预览确认后采用',
                  navigateToToday: true,
                })
              }
            />
          </div>
        </main>
      )}

      {/* Mobile Fixed Bottom 4-Tab Thumb Navigation (<=15% sticky height, >=44px targets) */}
      <nav
        aria-label="移动端底部导航"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-[#FAF9F6] border-t border-[#E3E0D8] grid grid-cols-4"
      >
        {navItems.map(({ id, label, Icon }) => {
          const active = section === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (id === 'outfits') setOutfitsSubTab('looks');
                setSection(id);
              }}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 min-h-[48px] transition-colors cursor-pointer ${
                active ? 'text-[#161618] font-semibold' : 'text-[#75726B]'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-[#18181B]"
                />
              )}
              <Icon className="w-5 h-5" />
              <span className="text-[11px] leading-none">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* 3-Channel Add Garment Modal (Quick Manual + Single Photo Scan + Full-Body AI Decompose) */}
      <GarmentScannerModal
        open={scannerOpen}
        initialMode={scannerInitialMode}
        onClose={() => setScannerOpen(false)}
        onSaveGarment={handleSaveNewGarment}
        onBatchSaveGarments={handleBatchSaveGarments}
      />

      {/* L2 High-Definition Studio Comparator & Gemini Visual Tailoring Critique Modal */}
      <L2StudioCompareModal
        open={l2ModalOpen}
        wardrobe={wardrobe}
        outfit={outfit}
        wornList={worn.list}
        profile={profile}
        lightingMood={lightingMood}
        captureLiveL1Snapshot={() => stageRef.current?.captureSnapshot() ?? null}
        history={l2History}
        onRecordGenerated={handleRecordL2Render}
        onSaveToLookbook={handleSaveL2PlateToLookbook}
        onAdoptForToday={() =>
          handleAdoptForDate({
            date: todayDate,
            targetOutfit: outfit,
            targetWeather: weather,
            targetOccasion: occasion,
            source: 'fitting-adopt',
            note: 'L2 影棚成片对照确认后采用',
            navigateToToday: true,
          })
        }
        onClose={() => setL2ModalOpen(false)}
      />

      {/* Unobtrusive 3-Minute Roadshow Guide + Mobile Companion SVG QR Handoff */}
      <RoadshowCueDrawer onRunAct={handleRunRoadshowAct} />

      {/* Quiet Dismissible Feedback Toast */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          data-testid="app-notice-toast"
          className={`atelier-toast-enter fixed z-40 pl-3.5 pr-2 py-2.5 rounded-lg bg-[#18181B] text-[#F4F4F2] text-xs font-medium shadow-md border border-white/10 max-w-[calc(100vw-2rem)] inline-flex items-center gap-2.5 ${
            section === 'fitting'
              ? 'bottom-20 right-4 sm:right-6'
              : 'top-16 md:top-[74px] left-1/2 -translate-x-1/2'
          }`}
        >
          <span
            aria-hidden="true"
            className="w-4 h-4 rounded-full bg-[#8A6D3B]/25 text-[#DEC18B] inline-flex items-center justify-center shrink-0"
          >
            <Check className="w-3 h-3" />
          </span>
          <span className="leading-snug">{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="关闭提示"
            className="p-1 text-[#A8A59E] hover:text-white rounded transition-colors cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
