import { useEffect, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AccountDemoMode,
  Garment,
  GarmentCategory,
  GarmentStatus,
  OutfitSelection,
  StorageZone,
} from '../types/wardrobe';
import {
  CATEGORY_LABELS,
  FABRIC_LABELS,
  filterWardrobe,
  isGarmentWorn,
} from '../utils/wardrobeLogic';
import {
  computeCpw,
  getTodayIsoDate,
  isGarmentNeedsWash,
  normalizeGarment,
  STATUS_META,
  STORAGE_ZONES,
} from '../utils/dailyEngine';
import type { SeasonalContainerZone } from '../utils/seasonalStorage';
import { GarmentVisual } from './GarmentVisual';
import { SeasonalStorageModal } from './SeasonalStorageModal';

interface ClosetArchiveViewProps {
  wardrobe: Garment[];
  outfit: OutfitSelection;
  accountMode: AccountDemoMode;
  onSwitchAccountMode: (mode: AccountDemoMode) => void;
  onLoadTrialCapsule: () => void;
  onTryOnAndOpenStage: (garment: Garment) => void;
  onGenerateTodayWithGarment: (garment: Garment) => void;
  onUpdateStatus: (garmentId: string, nextStatus: GarmentStatus) => void;
  onResetAllCleaning: () => void;
  onBatchSeasonalArchive: (
    assignments: Array<{ garmentId: string; container: SeasonalContainerZone }>,
  ) => void;
  onBatchSeasonalRestore: (garmentIds: string[]) => void;
  onUpdateStorage: (garmentId: string, zone: StorageZone) => void;
  onUpdateGarmentMeta: (
    garmentId: string,
    patch: Partial<Pick<Garment, 'price' | 'styleNote'>>,
  ) => void;
  onDeleteGarment: (garmentId: string) => void;
  onOpenScanner: (mode?: 'scan' | 'manual' | 'decompose') => void;
}

type StatusFilter = 'all' | 'available' | 'cleaning' | 'stored';
type SourceScope = 'all' | 'yixu' | 'huashang';
type ClosetSortKey = 'default' | 'most-worn' | 'sleeper-first' | 'lowest-cpw';

const STATUS_BUTTONS: GarmentStatus[] = ['available', 'laundry', 'dry-clean', 'stored'];

export function ClosetArchiveView({
  wardrobe,
  outfit,
  accountMode,
  onSwitchAccountMode,
  onLoadTrialCapsule,
  onTryOnAndOpenStage,
  onGenerateTodayWithGarment,
  onUpdateStatus,
  onResetAllCleaning,
  onBatchSeasonalArchive,
  onBatchSeasonalRestore,
  onUpdateStorage,
  onUpdateGarmentMeta,
  onDeleteGarment,
  onOpenScanner,
}: ClosetArchiveViewProps) {
  const [category, setCategory] = useState<GarmentCategory | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sourceScope, setSourceScope] = useState<SourceScope>('all');
  const [sortBy, setSortBy] = useState<ClosetSortKey>('default');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(wardrobe[0]?.id ?? null);
  const [editingMetaId, setEditingMetaId] = useState<string | null>(null);
  const [draftPrice, setDraftPrice] = useState('');
  const [draftNote, setDraftNote] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [seasonalModalOpen, setSeasonalModalOpen] = useState(false);

  useEffect(() => {
    if (!confirmDeleteId) return;
    const timer = window.setTimeout(() => setConfirmDeleteId(null), 3200);
    return () => window.clearTimeout(timer);
  }, [confirmDeleteId]);

  const hasActiveFilters =
    query.trim().length > 0 ||
    category !== 'all' ||
    statusFilter !== 'all' ||
    sourceScope !== 'all';

  const resetAllFilters = () => {
    setQuery('');
    setCategory('all');
    setStatusFilter('all');
    setSourceScope('all');
  };

  const normalized = wardrobe.map(normalizeGarment);
  const availableCount = normalized.filter((g) => g.status === 'available').length;
  const cleaningCount = normalized.filter(
    (g) => g.status === 'laundry' || g.status === 'dry-clean',
  ).length;
  const storedCount = normalized.filter((g) => g.status === 'stored').length;

  const filteredUnsorted = filterWardrobe(normalized, category, query)
    .map(normalizeGarment)
    .filter((g) => {
      if (sourceScope !== 'all' && g.sourceModule !== sourceScope) return false;
      if (statusFilter === 'available') return g.status === 'available';
      if (statusFilter === 'cleaning') {
        return g.status === 'laundry' || g.status === 'dry-clean';
      }
      if (statusFilter === 'stored') return g.status === 'stored';
      return true;
    });

  const filtered = [...filteredUnsorted].sort((a, b) => {
    if (sortBy === 'most-worn') return b.wearCount - a.wearCount;
    if (sortBy === 'sleeper-first') {
      const aDate = a.lastWornDate ?? '0000-00-00';
      const bDate = b.lastWornDate ?? '0000-00-00';
      return aDate.localeCompare(bDate);
    }
    if (sortBy === 'lowest-cpw') {
      const aCpw = computeCpw(a) ?? Number.MAX_SAFE_INTEGER;
      const bCpw = computeCpw(b) ?? Number.MAX_SAFE_INTEGER;
      return aCpw - bCpw;
    }
    return 0;
  });

  const selectedRaw =
    normalized.find((g) => g.id === selectedId) ??
    (filtered[0] ? normalizeGarment(filtered[0]) : null);
  const selected = selectedRaw ? normalizeGarment(selectedRaw) : null;
  const selectedCpw = selected ? computeCpw(selected) : null;

  return (
    <main className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-8 pb-24 md:pb-12">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 border-b border-[#E3E0D8]">
        <div>
          <p className="text-xs text-[#737069] tracking-wide">
            共 {normalized.length} 件单品 · 当前可穿 {availableCount} 件 · 待洗/干洗{' '}
            {cleaningCount} 件 · 换季封存 {storedCount} 件
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#161618] mt-1">
            我的衣橱
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            className="inline-flex items-center p-1 rounded-lg bg-[#EAE7DF]"
            role="group"
            aria-label="路演衣橱切换"
          >
            <button
              type="button"
              onClick={() => onSwitchAccountMode('demo')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                accountMode === 'demo'
                  ? 'bg-white text-[#161618] shadow-xs'
                  : 'text-[#62605A] hover:text-[#161618]'
              }`}
            >
              演示号
            </button>
            <button
              type="button"
              onClick={() => onSwitchAccountMode('fresh')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                accountMode === 'fresh'
                  ? 'bg-white text-[#161618] shadow-xs'
                  : 'text-[#62605A] hover:text-[#161618]'
              }`}
            >
              空衣橱体验
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#7A7770] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索单品、面料或收纳区..."
              aria-label="搜索衣橱单品"
              className="pl-9 pr-8 py-2 text-sm rounded-lg border border-[#DAD7CF] bg-white text-[#161618] w-60 sm:w-64 focus:outline-none focus:border-[#18181B]"
            />
            {query.length > 0 && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="清空搜索词"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#7A7770] hover:text-[#161618] rounded cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {normalized.length > 0 && (
            <button
              type="button"
              onClick={() => setSeasonalModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#6B5124] border border-[#C6B99B] bg-[#FAF6EC] hover:bg-[#F3ECD9] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Archive className="w-4 h-4 text-[#8A6D3B]" />
              <span>换季收纳助手</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenScanner('decompose')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#18181B] border border-[#18181B] hover:bg-black/5 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-[#8A6D3B]" />
            <span>全身照拆衣</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenScanner('manual')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#F4F4F2] bg-[#18181B] hover:bg-[#2E2E33] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>极速录入</span>
          </button>
        </div>
      </div>

      {/* Empty Closet Cold-Start State */}
      {normalized.length === 0 ? (
        <div className="mt-10 p-12 rounded-xl border border-dashed border-[#D6D3CB] bg-[#FAF9F6] text-center max-w-xl mx-auto space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#161618]">
            你的个人数字衣橱还是空的
          </h2>
          <p className="text-sm text-[#66645E] leading-relaxed">
            上传一张全身穿搭照一键拆出多件入柜，或使用 3 字段极速手工建档；所有衣物与收纳状态默认仅自己可见。
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onOpenScanner('decompose')}
              className="w-full sm:w-auto px-5 py-2.5 text-sm font-medium rounded-lg bg-[#18181B] text-[#F4F4F2] hover:bg-[#2E2E33] transition-colors cursor-pointer"
            >
              全身照一键智能拆衣
            </button>
            <button
              type="button"
              onClick={() => onOpenScanner('manual')}
              className="w-full sm:w-auto px-5 py-2.5 text-sm font-medium rounded-lg border border-[#18181B] text-[#18181B] hover:bg-black/5 transition-colors cursor-pointer"
            >
              3 字段极速手工录入
            </button>
            <button
              type="button"
              onClick={onLoadTrialCapsule}
              className="w-full sm:w-auto px-4 py-2.5 text-sm font-medium rounded-lg border border-[#D4D1C8] text-[#4A4945] hover:border-[#18181B] transition-colors cursor-pointer"
            >
              载入 6 件胶囊试用
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Filter Rows: Category + Physical Status + Module Scope */}
          <div className="py-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 overflow-x-auto atelier-scroll">
                {(
                  ['all', 'outerwear', 'top', 'bottom', 'dress', 'shoes'] as Array<
                    GarmentCategory | 'all'
                  >
                ).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      category === cat
                        ? 'bg-[#18181B] text-[#F4F4F2]'
                        : 'text-[#5A5955] hover:text-[#161618] hover:bg-black/5'
                    }`}
                  >
                    {CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                {(
                  [
                    ['all', '全部来源'],
                    ['yixu', '衣序私橱'],
                    ['huashang', '华裳收藏'],
                  ] as Array<[SourceScope, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSourceScope(id)}
                    className={`px-2.5 py-1.5 rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      sourceScope === id
                        ? 'bg-[#E6E2D8] text-[#161618] font-medium'
                        : 'text-[#6A6862] hover:text-[#161618]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[#7A7770]">物理状态：</span>
                {(
                  [
                    ['all', '全部状态'],
                    ['available', `当前可穿 (${availableCount})`],
                    ['cleaning', `待洗 / 干洗 (${cleaningCount})`],
                    ['stored', `换季封存 (${storedCount})`],
                  ] as Array<[StatusFilter, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setStatusFilter(id)}
                    className={`px-3 py-1 rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                      statusFilter === id
                        ? 'border-[#18181B] bg-white text-[#161618] font-medium'
                        : 'border-transparent text-[#6A6862] hover:text-[#161618]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
                {cleaningCount > 0 && (
                  <button
                    type="button"
                    onClick={onResetAllCleaning}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#C6B99B] bg-[#FAF6EC] text-[#6B542E] hover:bg-[#F3ECD9] font-medium transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>全部洗净归位 ({cleaningCount})</span>
                  </button>
                )}
              </div>

              <label className="inline-flex items-center gap-1.5 text-[#6A6862]">
                <span className="whitespace-nowrap">排序：</span>
                <select
                  aria-label="衣橱排序方式"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as ClosetSortKey)}
                  className="px-2.5 py-1 rounded-md border border-[#DAD7CF] bg-white text-[#161618] text-xs focus:outline-none focus:border-[#18181B] cursor-pointer"
                >
                  <option value="default">默认档案</option>
                  <option value="most-worn">最常穿优先</option>
                  <option value="sleeper-first">最久未穿优先</option>
                  <option value="lowest-cpw">单次成本最低</option>
                </select>
              </label>
            </div>
          </div>

          {/* Main Split: Archive Grid + Selected Garment Digital Spec Sheet */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-8">
              {filtered.length === 0 ? (
                <div className="p-12 rounded-xl border border-dashed border-[#D6D3CB] bg-[#FAF9F6] text-center space-y-3">
                  <div>
                    <p className="text-sm font-medium text-[#161618]">没有找到匹配的衣物单品</p>
                    <p className="text-xs text-[#6E6C66] mt-1">
                      你可以切换状态筛选或清空搜索词，也可以立刻录入一件新单品。
                    </p>
                  </div>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg border border-[#18181B] text-[#18181B] hover:bg-black/5 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>重置全部筛选</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 sm:gap-5 items-stretch">
                  {filtered.map((raw) => {
                    const garment = normalizeGarment(raw);
                    const worn = isGarmentWorn(outfit, garment.id);
                    const isSelected = selected?.id === garment.id;
                    const needsWash = isGarmentNeedsWash(garment);
                    const cpw = computeCpw(garment);
                    const isUnavailable = garment.status !== 'available';
                    const isConfirmingDelete = confirmDeleteId === garment.id;

                    return (
                      <div
                        key={garment.id}
                        className={`group rounded-lg overflow-hidden bg-white border flex flex-col transition-all hover:-translate-y-0.5 hover:shadow-sm ${
                          isSelected
                            ? 'border-[#18181B] ring-1 ring-[#18181B]'
                            : 'border-[#E5E2DA] hover:border-[#A8A49B]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedId(garment.id)}
                          className="w-full flex-1 flex flex-col text-left cursor-pointer"
                        >
                          <div className="relative aspect-[3/4] overflow-hidden">
                            <GarmentVisual
                              garment={garment}
                              className={`w-full h-full transition-transform duration-500 group-hover:scale-[1.03] ${isUnavailable ? 'opacity-65' : ''}`}
                            />
                            {isUnavailable ? (
                              <span className="absolute top-2.5 left-2.5 px-2 py-0.5 text-[11px] font-medium bg-[#4A4640] text-[#FAF9F6] rounded">
                                {STATUS_META[garment.status].label}
                              </span>
                            ) : worn ? (
                              <span className="absolute top-2.5 left-2.5 px-2 py-0.5 text-[11px] font-medium bg-[#18181B] text-[#F4F4F2] rounded">
                                试衣间已穿
                              </span>
                            ) : null}
                            {garment.sourceModule === 'huashang' && (
                              <span className="absolute top-2.5 right-2.5 px-1.5 py-0.5 text-[10px] font-medium bg-[#2E4052] text-[#F4F2EE] rounded">
                                华裳
                              </span>
                            )}
                          </div>
                          <div className="p-3.5">
                            <p className="text-[11px] text-[#7A7770] truncate inline-flex items-center gap-1.5 max-w-full">
                              <span
                                className="w-2 h-2 rounded-full border border-black/15 shrink-0"
                                style={{ backgroundColor: garment.primaryColor }}
                                aria-hidden="true"
                              />
                              <span className="truncate">
                                {garment.storageLocation} · 保暖 {garment.warmthLevel}/5
                              </span>
                            </p>
                            <h2 className="mt-1 text-sm font-semibold text-[#161618] truncate">
                              {garment.name}
                            </h2>
                            <p className="mt-1 text-xs text-[#6E6C66] font-mono-num">
                              已穿 {garment.wearCount} 次
                              {cpw !== null ? ` · ¥${cpw}/次` : ''}
                            </p>
                            {needsWash && (
                              <p className="mt-1 text-[11px] font-medium text-[#9A5B13]">
                                建议清洗（已连穿 {garment.wearsSinceWash} 次）
                              </p>
                            )}
                          </div>
                        </button>

                        <div className="mt-auto px-3.5 pb-3.5 pt-1 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateStatus(
                                garment.id,
                                garment.status === 'available' ? 'laundry' : 'available',
                              )
                            }
                            className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                              garment.status === 'available'
                                ? 'border-[#D6D3CB] text-[#4A4945] hover:border-[#18181B] hover:text-[#161618]'
                                : 'border-[#18181B] bg-[#18181B] text-[#F4F4F2] hover:bg-[#2E2E33]'
                            }`}
                          >
                            {garment.status === 'available' ? '标为待洗' : '洗净归位'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onTryOnAndOpenStage(garment)}
                            className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#18181B] text-[#18181B] hover:bg-black/5 transition-colors whitespace-nowrap cursor-pointer"
                          >
                            试穿
                          </button>
                          {garment.isUserScanned && (
                            <button
                              type="button"
                              onClick={() => {
                                if (isConfirmingDelete) {
                                  onDeleteGarment(garment.id);
                                  setConfirmDeleteId(null);
                                } else {
                                  setConfirmDeleteId(garment.id);
                                }
                              }}
                              aria-label={
                                isConfirmingDelete
                                  ? `确认删除 ${garment.name}`
                                  : `删除 ${garment.name}`
                              }
                              className={`rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                isConfirmingDelete
                                  ? 'px-2 py-1 text-[11px] font-medium bg-[#8C2B23] text-white'
                                  : 'p-1.5 text-[#7A7770] hover:text-[#8C2B23]'
                              }`}
                            >
                              {isConfirmingDelete ? '确认删?' : <Trash2 className="w-4 h-4" />}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right: Digital Spec & Physical Status Control Sheet */}
            {selected && (
              <aside className="lg:col-span-4 lg:sticky lg:top-24 rounded-xl border border-[#E5E2DA] bg-white p-5 space-y-4">
                <div className="aspect-[3/4] max-h-[340px] mx-auto rounded-lg overflow-hidden bg-[#ECE9E2]">
                  <GarmentVisual garment={selected} className="w-full h-full" />
                </div>

                <div>
                  <p className="text-xs text-[#75726B]">
                    {selected.brand} · {selected.season}
                  </p>
                  <h2 className="font-display text-2xl font-semibold text-[#161618] mt-1">
                    {selected.name}
                  </h2>
                  <p className="mt-2 text-xs text-[#575550] leading-relaxed">
                    {selected.styleNote}
                  </p>
                </div>

                {/* Physical Status 1-Click Switcher */}
                <div className="pt-3 border-t border-[#ECEAE2] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#161618]">物理状态（联动今日推荐）</span>
                    <span className="text-[11px] text-[#7A7770]">
                      {selected.status === 'available' ? '参与今日求解' : '已自动排除'}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {STATUS_BUTTONS.map((st) => {
                      const active = selected.status === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => onUpdateStatus(selected.id, st)}
                          aria-pressed={active}
                          className={`py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#18181B] text-[#F4F4F2] border-[#18181B]'
                              : 'bg-[#FAF9F6] text-[#4A4945] border-[#E0DDD5] hover:border-[#18181B]'
                          }`}
                        >
                          {STATUS_META[st].shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Storage Location Selector */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="spec-storage-zone"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#161618]"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#8A6D3B]" />
                    <span>实体收纳位置</span>
                  </label>
                  <select
                    id="spec-storage-zone"
                    value={selected.storageLocation}
                    onChange={(e) =>
                      onUpdateStorage(selected.id, e.target.value as StorageZone)
                    }
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[#DAD7CF] bg-[#FAF9F6] text-[#161618] focus:outline-none focus:border-[#18181B]"
                  >
                    {STORAGE_ZONES.map((zone) => (
                      <option key={zone} value={zone}>
                        {zone}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Metrics Grid */}
                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#ECEAE2] text-xs">
                  <div>
                    <p className="text-[#7A7770]">品类与材质</p>
                    <p className="font-medium text-[#161618] mt-0.5">
                      {CATEGORY_LABELS[selected.category]} · {FABRIC_LABELS[selected.fabric]}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#7A7770]">保暖系数</p>
                    <p className="font-medium font-mono-num text-[#161618] mt-0.5">
                      {selected.warmthLevel} / 5 {selected.waterResistant ? '· 耐微雨' : ''}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#7A7770]">复穿与单次成本</p>
                    <p className="font-medium font-mono-num text-[#161618] mt-0.5">
                      {selected.wearCount} 次
                      {selectedCpw !== null ? ` · ¥${selectedCpw}/次` : ''}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#7A7770]">洗护周期</p>
                    <p
                      className={`font-medium font-mono-num mt-0.5 ${
                        isGarmentNeedsWash(selected) ? 'text-[#9A5B13]' : 'text-[#161618]'
                      }`}
                    >
                      已穿 {selected.wearsSinceWash} / {selected.washThreshold} 次
                    </p>
                    <div className="mt-1.5 h-1.5 rounded-full bg-[#EAE7DF] overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          isGarmentNeedsWash(selected) ? 'bg-[#9A5B13]' : 'bg-[#18181B]'
                        }`}
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round(
                              (selected.wearsSinceWash / Math.max(1, selected.washThreshold)) * 100,
                            ),
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Inline Price & Style Note Quick Editor */}
                <div className="pt-2 border-t border-[#ECEAE2]">
                  {editingMetaId === selected.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const parsed = draftPrice.trim() ? Number(draftPrice) : undefined;
                        onUpdateGarmentMeta(selected.id, {
                          price:
                            parsed && Number.isFinite(parsed) && parsed > 0
                              ? Math.round(parsed)
                              : undefined,
                          styleNote: draftNote.trim() || selected.styleNote,
                        });
                        setEditingMetaId(null);
                      }}
                      className="space-y-2.5 text-xs"
                    >
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label
                            htmlFor="edit-garment-price"
                            className="block text-[11px] text-[#7A7770] mb-1"
                          >
                            购入价（¥）
                          </label>
                          <input
                            id="edit-garment-price"
                            type="number"
                            min={1}
                            value={draftPrice}
                            onChange={(e) => setDraftPrice(e.target.value)}
                            placeholder="用于算 CPW"
                            className="w-full px-2.5 py-1.5 rounded-md border border-[#D6D3CB] bg-[#FAF9F6] text-[#161618] font-mono-num"
                          />
                        </div>
                        <div className="flex items-end justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingMetaId(null)}
                            className="px-2.5 py-1.5 text-[#6A6862] hover:text-[#161618] cursor-pointer"
                          >
                            取消
                          </button>
                          <button
                            type="submit"
                            className="px-3 py-1.5 rounded-md bg-[#18181B] text-[#F4F4F2] font-medium cursor-pointer"
                          >
                            保存
                          </button>
                        </div>
                      </div>
                      <div>
                        <label
                          htmlFor="edit-garment-note"
                          className="block text-[11px] text-[#7A7770] mb-1"
                        >
                          搭配备注
                        </label>
                        <input
                          id="edit-garment-note"
                          type="text"
                          value={draftNote}
                          onChange={(e) => setDraftNote(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-md border border-[#D6D3CB] bg-[#FAF9F6] text-[#161618]"
                        />
                      </div>
                    </form>
                  ) : (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#7A7770]">
                        购入价：
                        <span className="font-mono-num text-[#161618] font-medium">
                          {selected.price ? `¥${selected.price}` : '未填写'}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMetaId(selected.id);
                          setDraftPrice(selected.price ? String(selected.price) : '');
                          setDraftNote(selected.styleNote);
                        }}
                        className="text-[#7A633C] hover:text-[#161618] underline underline-offset-2 cursor-pointer"
                      >
                        编辑价格 / 备注
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-2 pt-1">
                  {selected.status === 'available' && (
                    <button
                      type="button"
                      onClick={() => onGenerateTodayWithGarment(selected)}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium rounded-lg border border-[#18181B] text-[#18181B] hover:bg-black/5 transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>围绕这件生成今日穿搭</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onTryOnAndOpenStage(selected)}
                    className="w-full py-2.5 text-sm font-medium text-[#F4F4F2] bg-[#18181B] hover:bg-[#2E2E33] rounded-lg transition-colors cursor-pointer"
                  >
                    在试衣间预览上身效果
                  </button>
                </div>
              </aside>
            )}
          </div>
        </>
      )}

      <SeasonalStorageModal
        open={seasonalModalOpen}
        wardrobe={wardrobe}
        todayDate={getTodayIsoDate()}
        onApplyArchive={onBatchSeasonalArchive}
        onApplyRestore={onBatchSeasonalRestore}
        onClose={() => setSeasonalModalOpen(false)}
      />
    </main>
  );
}
