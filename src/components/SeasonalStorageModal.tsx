import { useEffect, useMemo, useState } from 'react';
import { Archive, Package, RotateCcw, Thermometer, X } from 'lucide-react';
import type { Garment } from '../types/wardrobe';
import {
  buildSeasonalStoragePlan,
  SEASONAL_FREQUENCY_POLICIES,
  SEASONAL_TEMP_BANDS,
  type SeasonalContainerZone,
  type SeasonalFrequencyPolicyId,
  type SeasonalTempBandId,
} from '../utils/seasonalStorage';
import { GarmentVisual } from './GarmentVisual';

interface SeasonalStorageModalProps {
  open: boolean;
  wardrobe: Garment[];
  todayDate: string;
  onApplyArchive: (
    assignments: Array<{ garmentId: string; container: SeasonalContainerZone }>,
  ) => void;
  onApplyRestore: (garmentIds: string[]) => void;
  onClose: () => void;
}

type AssistantTab = 'archive' | 'restore';

export function SeasonalStorageModal({
  open,
  wardrobe,
  todayDate,
  onApplyArchive,
  onApplyRestore,
  onClose,
}: SeasonalStorageModalProps) {
  const [tempBand, setTempBand] = useState<SeasonalTempBandId>('winter-cold');
  const [policy, setPolicy] = useState<SeasonalFrequencyPolicyId>('offseason-low-freq');
  const [tab, setTab] = useState<AssistantTab>('archive');
  const [selectedArchiveIds, setSelectedArchiveIds] = useState<Set<string>>(new Set());
  const [containerOverrides, setContainerOverrides] = useState<
    Record<string, SeasonalContainerZone>
  >({});
  const [selectedRestoreIds, setSelectedRestoreIds] = useState<Set<string>>(new Set());

  const plan = useMemo(
    () =>
      buildSeasonalStoragePlan({
        wardrobe,
        tempBand,
        policy,
        todayDate,
      }),
    [wardrobe, tempBand, policy, todayDate],
  );

  useEffect(() => {
    if (!open) return;
    setSelectedArchiveIds(new Set(plan.archiveCandidates.map((c) => c.garment.id)));
    const nextContainers: Record<string, SeasonalContainerZone> = {};
    for (const c of plan.archiveCandidates) {
      nextContainers[c.garment.id] = c.recommendedContainer;
    }
    setContainerOverrides(nextContainers);
    setSelectedRestoreIds(new Set(plan.restoreCandidates.map((c) => c.garment.id)));
  }, [open, tempBand, policy, plan.archiveCandidates.length, plan.restoreCandidates.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeArchiveAssignments = plan.archiveCandidates
    .filter((c) => selectedArchiveIds.has(c.garment.id))
    .map((c) => ({
      garmentId: c.garment.id,
      container: containerOverrides[c.garment.id] ?? c.recommendedContainer,
    }));

  const selectedVacuumCount = activeArchiveAssignments.filter(
    (a) => a.container === '真空收纳袋',
  ).length;
  const selectedBoxCount = activeArchiveAssignments.length - selectedVacuumCount;

  const toggleArchiveItem = (id: string) => {
    setSelectedArchiveIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleRestoreItem = (id: string) => {
    setSelectedRestoreIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const setAllContainers = (container: SeasonalContainerZone) => {
    const next: Record<string, SeasonalContainerZone> = {};
    for (const c of plan.archiveCandidates) {
      next[c.garment.id] = container;
    }
    setContainerOverrides(next);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="seasonal-storage-title"
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-[#FAF9F6] border border-[#DDDAD2] rounded-xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-[#E5E3DC] shrink-0">
          <div>
            <p className="text-xs text-[#7A7770]">
              智能换季 · 气温区间与穿着频率联合筛选
            </p>
            <h2
              id="seasonal-storage-title"
              className="font-display text-2xl font-semibold text-[#161618] mt-0.5"
            >
              一键换季收纳助手
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭换季收纳助手"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#5A5955] hover:text-[#161618] hover:bg-black/5 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto atelier-scroll p-5 sm:p-6 space-y-5">
          {/* Step 1: Temperature Band Selection */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#161618]">
              <Thermometer className="w-3.5 h-3.5 text-[#8A6D3B]" />
              <span>选择当前所在气温区间</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(Object.keys(SEASONAL_TEMP_BANDS) as SeasonalTempBandId[]).map((id) => {
                const meta = SEASONAL_TEMP_BANDS[id];
                const active = tempBand === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTempBand(id)}
                    aria-pressed={active}
                    className={`p-3 text-left rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#18181B] text-[#F4F4F2] border-[#18181B]'
                        : 'bg-white text-[#161618] border-[#E3E0D8] hover:border-[#18181B]'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-semibold">{meta.label}</span>
                      <span
                        className={`text-xs font-mono-num ${
                          active ? 'text-[#DEC18B]' : 'text-[#8A6D3B]'
                        }`}
                      >
                        {meta.tempRange}
                      </span>
                    </div>
                    <p
                      className={`text-[11px] mt-1 leading-snug ${
                        active ? 'text-[#C8C6C0]' : 'text-[#6A6862]'
                      }`}
                    >
                      {meta.archiveTargetLabel}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Wear Frequency Policy & Mode Tabs */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#EAE7DF] w-fit">
              <button
                type="button"
                onClick={() => setTab('archive')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'archive'
                    ? 'bg-white text-[#161618] shadow-xs'
                    : 'text-[#62605A] hover:text-[#161618]'
                }`}
              >
                建议归档 ({plan.archiveCandidates.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('restore')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'restore'
                    ? 'bg-white text-[#161618] shadow-xs'
                    : 'text-[#62605A] hover:text-[#161618]'
                }`}
              >
                唤回当季封存 ({plan.restoreCandidates.length})
              </button>
            </div>

            {tab === 'archive' && (
              <div
                className="flex flex-wrap items-center gap-1.5 text-xs"
                role="group"
                aria-label="穿着频率筛选策略"
              >
                <span className="text-[#7A7770]">频次策略：</span>
                {(Object.keys(SEASONAL_FREQUENCY_POLICIES) as SeasonalFrequencyPolicyId[]).map(
                  (pid) => {
                    const pMeta = SEASONAL_FREQUENCY_POLICIES[pid];
                    const active = policy === pid;
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => setPolicy(pid)}
                        title={pMeta.subtitle}
                        aria-pressed={active}
                        className={`px-2.5 py-1 rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'border-[#18181B] bg-white text-[#161618] font-medium'
                            : 'border-transparent text-[#6A6862] hover:text-[#161618]'
                        }`}
                      >
                        {pMeta.label}
                      </button>
                    );
                  },
                )}
              </div>
            )}
          </div>

          {/* Archive Tab */}
          {tab === 'archive' ? (
            plan.archiveCandidates.length === 0 ? (
              <div className="p-10 rounded-xl border border-dashed border-[#D6D3CB] bg-white text-center space-y-2">
                <p className="text-sm font-medium text-[#161618]">
                  当前温区与频次策略下没有需要归档的反季衣物
                </p>
                <p className="text-xs text-[#6E6C66]">
                  可切换上方气温区间（如「入夏 / 盛夏」归档冬装，或「入冬 / 寒冬」归档夏装）或放宽频次策略。
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Summary & Batch Container Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-[#F2EFE8] border border-[#E4DED1] text-xs">
                  <p className="text-[#4A4842] font-mono-num">
                    已选 <strong className="text-[#161618]">{activeArchiveAssignments.length}</strong> /{' '}
                    {plan.archiveCandidates.length} 件 · 真空收纳袋 {selectedVacuumCount} 件 ·
                    换季收纳箱 {selectedBoxCount} 件
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedArchiveIds(
                          selectedArchiveIds.size === plan.archiveCandidates.length
                            ? new Set()
                            : new Set(plan.archiveCandidates.map((c) => c.garment.id)),
                        )
                      }
                      className="text-[#161618] underline underline-offset-2 hover:opacity-75 cursor-pointer"
                    >
                      {selectedArchiveIds.size === plan.archiveCandidates.length
                        ? '取消全选'
                        : '全选建议'}
                    </button>
                    <span aria-hidden="true" className="text-[#C7C1B5]">
                      |
                    </span>
                    <button
                      type="button"
                      onClick={() => setAllContainers('真空收纳袋')}
                      className="text-[#7A6136] hover:text-[#161618] cursor-pointer"
                    >
                      全部用真空袋
                    </button>
                    <span aria-hidden="true" className="text-[#C7C1B5]">
                      ·
                    </span>
                    <button
                      type="button"
                      onClick={() => setAllContainers('换季收纳箱')}
                      className="text-[#7A6136] hover:text-[#161618] cursor-pointer"
                    >
                      全部用换季箱
                    </button>
                  </div>
                </div>

                {/* Candidate Rows */}
                <div className="divide-y divide-[#ECEAE2] rounded-xl border border-[#E5E2DA] bg-white overflow-hidden">
                  {plan.archiveCandidates.map((item) => {
                    const checked = selectedArchiveIds.has(item.garment.id);
                    const assignedContainer =
                      containerOverrides[item.garment.id] ?? item.recommendedContainer;

                    return (
                      <div
                        key={item.garment.id}
                        className={`p-3.5 flex flex-col sm:flex-row sm:items-center gap-3 transition-colors ${
                          checked ? 'bg-white' : 'bg-[#FAF9F6] opacity-65'
                        }`}
                      >
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          <label className="inline-flex items-center justify-center min-w-[28px] min-h-[28px] cursor-pointer shrink-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleArchiveItem(item.garment.id)}
                              aria-label={`选择归档 ${item.garment.name}`}
                              className="w-4 h-4 accent-[#18181B] cursor-pointer"
                            />
                          </label>
                          <div className="w-11 h-14 rounded overflow-hidden bg-[#ECE9E2] shrink-0">
                            <GarmentVisual garment={item.garment} className="w-full h-full" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 min-w-0">
                              <p className="text-sm font-semibold text-[#161618] truncate">
                                {item.garment.name}
                              </p>
                              <span className="text-[11px] text-[#7A7770] whitespace-nowrap shrink-0">
                                {item.garment.season} · 保暖 {item.garment.warmthLevel}/5
                              </span>
                            </div>
                            <p className="text-xs text-[#5B5952] mt-0.5">{item.archiveReason}</p>
                            <p className="text-[11px] text-[#8A6D3B] mt-0.5">
                              {item.containerReason}
                            </p>
                          </div>
                        </div>

                        {/* Container Toggle: Vacuum Bag vs Storage Box */}
                        <div
                          className="inline-flex items-center p-0.5 rounded-lg bg-[#EFECE5] border border-[#E2DDD2] shrink-0 self-end sm:self-center"
                          role="group"
                          aria-label={`${item.garment.name} 收纳方式`}
                        >
                          {(['真空收纳袋', '换季收纳箱'] as SeasonalContainerZone[]).map(
                            (zone) => {
                              const active = assignedContainer === zone;
                              return (
                                <button
                                  key={zone}
                                  type="button"
                                  onClick={() =>
                                    setContainerOverrides((prev) => ({
                                      ...prev,
                                      [item.garment.id]: zone,
                                    }))
                                  }
                                  aria-pressed={active}
                                  className={`px-2.5 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                                    active
                                      ? 'bg-[#18181B] text-[#F4F4F2]'
                                      : 'text-[#5E5C56] hover:text-[#161618]'
                                  }`}
                                >
                                  {zone}
                                </button>
                              );
                            },
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )
          ) : /* Restore Tab */
          plan.restoreCandidates.length === 0 ? (
            <div className="p-10 rounded-xl border border-dashed border-[#D6D3CB] bg-white text-center space-y-2">
              <p className="text-sm font-medium text-[#161618]">
                当前没有与「{SEASONAL_TEMP_BANDS[tempBand].label}」匹配的已封存衣物
              </p>
              <p className="text-xs text-[#6E6C66]">
                当你将反季单品归档封存后，下一次换季时可在这里一键唤回主卧挂衣区或抽屉。
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-[#F2EFE8] border border-[#E4DED1] text-xs">
                <p className="text-[#4A4842]">
                  检测到 <strong className="text-[#161618]">{plan.restoreCandidates.length}</strong>{' '}
                  件适合当前气温的已封存单品，可一键取出归位并恢复参与今日推荐。
                </p>
              </div>
              <div className="divide-y divide-[#ECEAE2] rounded-xl border border-[#E5E2DA] bg-white overflow-hidden">
                {plan.restoreCandidates.map((item) => {
                  const checked = selectedRestoreIds.has(item.garment.id);
                  return (
                    <div
                      key={item.garment.id}
                      className={`p-3.5 flex items-center justify-between gap-3 ${
                        checked ? 'bg-white' : 'bg-[#FAF9F6] opacity-65'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <label className="inline-flex items-center justify-center min-w-[28px] min-h-[28px] cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleRestoreItem(item.garment.id)}
                            aria-label={`选择唤回 ${item.garment.name}`}
                            className="w-4 h-4 accent-[#18181B] cursor-pointer"
                          />
                        </label>
                        <div className="w-11 h-14 rounded overflow-hidden bg-[#ECE9E2] shrink-0">
                          <GarmentVisual garment={item.garment} className="w-full h-full" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#161618] truncate">
                            {item.garment.name}
                          </p>
                          <p className="text-xs text-[#5B5952] mt-0.5">{item.restoreReason}</p>
                          <p className="text-[11px] text-[#7A7770] mt-0.5">
                            当前存放：{item.garment.storageLocation} → 归位至 {item.targetZone}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-4 border-t border-[#E5E3DC] bg-[#FAF9F6] shrink-0">
          <p className="text-xs text-[#6E6C66] flex items-center gap-1.5">
            <Package className="w-3.5 h-3.5 text-[#8A6D3B] shrink-0" />
            <span>
              归档衣物将自动标记为「换季封存」并移出今日推荐，随时可在衣橱筛选或此处一键唤回。
            </span>
          </p>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#5A5955] hover:text-[#161618] rounded-lg cursor-pointer"
            >
              暂不调整
            </button>
            {tab === 'archive' ? (
              <button
                type="button"
                disabled={activeArchiveAssignments.length === 0}
                onClick={() => {
                  onApplyArchive(activeArchiveAssignments);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#18181B] text-[#F4F4F2] hover:bg-[#2E2E33] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>一键归档所选 ({activeArchiveAssignments.length} 件)</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={selectedRestoreIds.size === 0}
                onClick={() => {
                  onApplyRestore(Array.from(selectedRestoreIds));
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#18181B] text-[#F4F4F2] hover:bg-[#2E2E33] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>一键唤回当季 ({selectedRestoreIds.size} 件)</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
