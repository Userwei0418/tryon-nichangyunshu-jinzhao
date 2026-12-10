import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Heart,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type {
  Garment,
  GarmentStatus,
  OccasionId,
  OutfitSelection,
  SavedLook,
  VirtualSelfProfile,
  WeatherPresetId,
  WearLog,
} from '../types/wardrobe';
import {
  buildMonthCalendarGrid,
  computeWardrobeInsights,
  normalizeGarment,
  OCCASION_META,
  WEATHER_PRESETS,
} from '../utils/dailyEngine';
import {
  applyGarmentToggle,
  CATEGORY_LABELS,
  FABRIC_LABELS,
  isGarmentWorn,
  LIGHTING_META,
  resolveWornGarments,
} from '../utils/wardrobeLogic';
import type { ExportTemplateId, OutfitExportSubject } from '../utils/outfitExportEngine';
import type { LiveWeatherSnapshot, WeatherCareAdvisory } from '../utils/weatherCare';
import { GarmentVisual } from './GarmentVisual';
import { OutfitExportStudioModal } from './OutfitExportStudioModal';

export type OutfitsSubTab = 'calendar' | 'looks' | 'insights';

interface LookbookViewProps {
  wardrobe: Garment[];
  looks: SavedLook[];
  wearLogs: WearLog[];
  todayDate: string;
  initialSubTab?: OutfitsSubTab;
  profile?: VirtualSelfProfile;
  liveWeather?: LiveWeatherSnapshot | null;
  careAdvisories?: WeatherCareAdvisory[];
  onExportNotice?: (msg: string) => void;
  onWearLook: (look: SavedLook) => void;
  onSetLookAsToday: (look: SavedLook) => void;
  onToggleFavoriteLook: (lookId: string) => void;
  onDeleteLook: (lookId: string) => void;
  onSaveManualLook: (params: {
    title: string;
    outfit: OutfitSelection;
    occasion: OccasionId;
    note: string;
  }) => void;
  onRecordDateWear: (params: {
    date: string;
    outfit: OutfitSelection;
    weather: WeatherPresetId;
    occasion: OccasionId;
    note?: string;
  }) => void;
  onPreviewOutfitInFitting: (outfit: OutfitSelection) => void;
  onUpdateGarmentStatus: (garmentId: string, status: GarmentStatus) => void;
  onAwakenSleeperInToday: (garment: Garment) => void;
  onGoToStudio: () => void;
}

const WEEKDAY_HEADERS = ['一', '二', '三', '四', '五', '六', '日'];
const OCCASION_KEYS: OccasionId[] = ['commute', 'meeting', 'casual', 'date', 'neo-chinese'];

export function LookbookView({
  wardrobe,
  looks,
  wearLogs,
  todayDate,
  initialSubTab = 'looks',
  profile,
  liveWeather = null,
  careAdvisories = [],
  onExportNotice,
  onWearLook,
  onSetLookAsToday,
  onToggleFavoriteLook,
  onDeleteLook,
  onSaveManualLook,
  onRecordDateWear,
  onPreviewOutfitInFitting,
  onUpdateGarmentStatus,
  onAwakenSleeperInToday,
  onGoToStudio,
}: LookbookViewProps) {
  const [subTab, setSubTab] = useState<OutfitsSubTab>(initialSubTab);

  // Calendar state
  const [todayY, todayM] = todayDate.split('-').map(Number);
  const [viewYear, setViewYear] = useState(todayY || 2026);
  const [viewMonth, setViewMonth] = useState((todayM || 12) - 1);
  const [selectedDate, setSelectedDate] = useState<string>(todayDate);

  // Saved looks filter & composer state
  const [lookFilter, setLookFilter] = useState<'all' | 'favorite' | 'huashang'>('all');
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerTitle, setComposerTitle] = useState('');
  const [composerOccasion, setComposerOccasion] = useState<OccasionId>('commute');
  const [composerIncludeHuashang, setComposerIncludeHuashang] = useState(true);
  const [composerNote, setComposerNote] = useState('');
  const [composerError, setComposerError] = useState<string | null>(null);
  const [draftOutfit, setDraftOutfit] = useState<OutfitSelection>({
    outerwearId: null,
    topId: null,
    bottomId: null,
    dressId: null,
    shoesId: null,
  });

  // Editorial Outfit Checklist PDF & Share Poster Studio state
  const [exportLookId, setExportLookId] = useState<string | null>(null);
  const [exportInitialTemplate, setExportInitialTemplate] =
    useState<ExportTemplateId>('checklist-pdf');
  const [confirmDeleteLookId, setConfirmDeleteLookId] = useState<string | null>(null);

  useEffect(() => {
    if (!confirmDeleteLookId) return;
    const timer = window.setTimeout(() => setConfirmDeleteLookId(null), 3200);
    return () => window.clearTimeout(timer);
  }, [confirmDeleteLookId]);

  const exportSubjects = useMemo<OutfitExportSubject[]>(
    () =>
      looks.map((look) => ({
        id: look.id,
        title: look.title,
        createdAt: look.createdAt,
        lightingMood: look.lightingMood,
        occasion: look.occasion,
        outfit: look.outfit,
        note: look.note,
        includesHuashang: look.includesHuashang,
        snapshotDataUrl: look.snapshotDataUrl,
        sourceLabel: '我的搭配库',
      })),
    [looks],
  );

  const activeExportSubject = useMemo(
    () =>
      exportLookId
        ? exportSubjects.find((item) => item.id === exportLookId) ?? null
        : null,
    [exportSubjects, exportLookId],
  );

  const openExportStudio = (
    look: SavedLook,
    template: ExportTemplateId = 'checklist-pdf',
  ) => {
    setExportInitialTemplate(template);
    setExportLookId(look.id);
  };

  const calendarCells = useMemo(
    () => buildMonthCalendarGrid(viewYear, viewMonth, wearLogs, todayDate),
    [viewYear, viewMonth, wearLogs, todayDate],
  );

  const selectedLog = useMemo(
    () => wearLogs.find((l) => l.date === selectedDate) ?? null,
    [wearLogs, selectedDate],
  );

  const insights = useMemo(
    () => computeWardrobeInsights(wardrobe, wearLogs, todayDate),
    [wardrobe, wearLogs, todayDate],
  );

  const filteredLooks = useMemo(() => {
    return looks.filter((l) => {
      if (lookFilter === 'favorite') return Boolean(l.favorite);
      if (lookFilter === 'huashang') return Boolean(l.includesHuashang);
      return true;
    });
  }, [looks, lookFilter]);

  const composerGarments = useMemo(() => {
    return wardrobe
      .map(normalizeGarment)
      .filter(
        (g) =>
          g.status === 'available' &&
          (g.sourceModule === 'yixu' || composerIncludeHuashang),
      );
  }, [wardrobe, composerIncludeHuashang]);

  const draftWorn = useMemo(
    () => resolveWornGarments(draftOutfit, wardrobe).list,
    [draftOutfit, wardrobe],
  );

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSaveComposer = (e: React.FormEvent) => {
    e.preventDefault();
    if (draftWorn.length === 0) {
      setComposerError('请至少点选 1 件衣橱单品组成搭配方案。');
      return;
    }
    const title = composerTitle.trim() || `${OCCASION_META[composerOccasion].label}搭配方案`;
    onSaveManualLook({
      title,
      outfit: draftOutfit,
      occasion: composerOccasion,
      note: composerNote.trim() || `${draftWorn.length} 件单品自由组合`,
    });
    setComposerTitle('');
    setComposerNote('');
    setComposerError(null);
    setDraftOutfit({
      outerwearId: null,
      topId: null,
      bottomId: null,
      dressId: null,
      shoesId: null,
    });
    setComposerOpen(false);
  };

  const handleDownload = (look: SavedLook) => {
    if (!look.snapshotDataUrl) return;
    const a = document.createElement('a');
    a.href = look.snapshotDataUrl;
    a.download = `${look.title.replace(/\s+/g, '-')}.png`;
    a.click();
  };

  return (
    <main className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-8 pb-24 md:pb-12 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#E3E0D8]">
        <div>
          <p className="text-xs text-[#737069] tracking-wide">
            共保存 {looks.length} 套搭配 · 累计记录 {wearLogs.length} 天穿着 · 本月已穿{' '}
            {insights.loggedDaysThisMonth} 天
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#161618] mt-1">
            穿搭与穿着日历
          </h1>
        </div>

        {/* Sub-Tab Switcher */}
        <div
          className="inline-grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#EAE7DF] self-start md:self-auto"
          role="tablist"
          aria-label="穿搭中心视图"
        >
          {(
            [
              ['looks', '我的搭配库', Layers],
              ['calendar', '穿着日历', CalendarDays],
              ['insights', '衣橱复利', TrendingUp],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={subTab === id}
              onClick={() => setSubTab(id)}
              className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                subTab === id
                  ? 'bg-white text-[#161618] shadow-xs'
                  : 'text-[#5E5C56] hover:text-[#161618]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* SUB-TAB 1: SAVED LOOKS & MANUAL COMPOSER */}
      {subTab === 'looks' && (
        <section aria-label="我的搭配库" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              {(
                [
                  ['all', `全部搭配 (${looks.length})`],
                  ['favorite', `已收藏 (${looks.filter((l) => l.favorite).length})`],
                  ['huashang', `含华裳混搭 (${looks.filter((l) => l.includesHuashang).length})`],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setLookFilter(id)}
                  className={`px-3 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                    lookFilter === id
                      ? 'bg-[#18181B] text-[#F4F4F2]'
                      : 'text-[#5E5C56] hover:text-[#161618] hover:bg-black/5'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {looks.length > 0 && (
                <button
                  type="button"
                  onClick={() => openExportStudio(filteredLooks[0] ?? looks[0], 'checklist-pdf')}
                  data-testid="open-poster-studio-toolbar-btn"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#C6B38E] bg-[#FAF6EC] text-[#5C4825] hover:border-[#8A6D3B] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>一键导出 PDF / 海报</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setComposerOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#18181B] text-[#F4F4F2] hover:bg-[#2E2E33] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{composerOpen ? '收起自由搭配' : '自由新建搭配'}</span>
              </button>
              <button
                type="button"
                onClick={onGoToStudio}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[#D4D0C7] text-[#161618] hover:border-[#18181B] transition-colors whitespace-nowrap cursor-pointer"
              >
                去试衣间定格
              </button>
            </div>
          </div>

          {/* Inline Manual Look Composer */}
          {composerOpen && (
            <form
              onSubmit={handleSaveComposer}
              className="rounded-xl bg-[#FAF9F6] border border-[#DDD8CC] p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-[#161618]">
                    自由组合一套新搭配（已选 {draftWorn.length} 件）
                  </h2>
                  <p className="text-xs text-[#6E6C66] mt-0.5">
                    点选当前可穿单品，支持跨模块混搭华裳单品；保存后可一键送去试衣间或设为今日穿着。
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#3C3A36] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={composerIncludeHuashang}
                    onChange={(e) => setComposerIncludeHuashang(e.target.checked)}
                    className="accent-[#18181B]"
                  />
                  <span>显示华裳收藏单品</span>
                </label>
              </div>

              {composerError && (
                <p role="alert" className="text-xs text-[#8C2B23] bg-[#FBECEB] px-3 py-2 rounded-lg">
                  {composerError}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="composer-title"
                    className="block text-xs font-medium text-[#4A4945] mb-1"
                  >
                    搭配名称
                  </label>
                  <input
                    id="composer-title"
                    type="text"
                    value={composerTitle}
                    onChange={(e) => setComposerTitle(e.target.value)}
                    placeholder="例如：周五看展新中式"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#DAD7CF] bg-white text-[#161618]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="composer-occasion"
                    className="block text-xs font-medium text-[#4A4945] mb-1"
                  >
                    适配场合
                  </label>
                  <select
                    id="composer-occasion"
                    value={composerOccasion}
                    onChange={(e) => setComposerOccasion(e.target.value as OccasionId)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#DAD7CF] bg-white text-[#161618]"
                  >
                    {OCCASION_KEYS.map((occ) => (
                      <option key={occ} value={occ}>
                        {OCCASION_META[occ].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="composer-note"
                    className="block text-xs font-medium text-[#4A4945] mb-1"
                  >
                    搭配备注
                  </label>
                  <input
                    id="composer-note"
                    type="text"
                    value={composerNote}
                    onChange={(e) => setComposerNote(e.target.value)}
                    placeholder="例如：室内脱外套也很利落"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#DAD7CF] bg-white text-[#161618]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 max-h-60 overflow-y-auto atelier-scroll pr-1">
                {composerGarments.map((g) => {
                  const selected = isGarmentWorn(draftOutfit, g.id);
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        setDraftOutfit((prev) => applyGarmentToggle(prev, g));
                        setComposerError(null);
                      }}
                      aria-pressed={selected}
                      className={`text-left rounded-lg overflow-hidden border bg-white transition-all cursor-pointer ${
                        selected
                          ? 'border-[#18181B] ring-1 ring-[#18181B]'
                          : 'border-[#E5E2DA] hover:border-[#9E9A90]'
                      }`}
                    >
                      <div className="relative aspect-[4/3]">
                        <GarmentVisual garment={g} className="w-full h-full" />
                        {selected && (
                          <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#18181B] text-white flex items-center justify-center">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                        {g.sourceModule === 'huashang' && (
                          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 text-[10px] bg-[#2E4052] text-[#F4F2EE] rounded">
                            华裳
                          </span>
                        )}
                      </div>
                      <div className="p-2">
                        <p className="text-[10px] text-[#7A7770]">
                          {CATEGORY_LABELS[g.category].slice(0, 2)}
                        </p>
                        <p className="text-xs font-medium text-[#161618] truncate">
                          {g.name}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E6E2D9]">
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="px-3.5 py-2 text-xs font-medium text-[#5E5C56] hover:text-[#161618] cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-[#18181B] text-[#F4F4F2] hover:bg-[#2E2E33] cursor-pointer"
                >
                  保存到我的搭配库
                </button>
              </div>
            </form>
          )}

          {/* Saved Looks Grid */}
          {filteredLooks.length === 0 ? (
            <div className="p-12 rounded-xl border border-dashed border-[#D6D3CB] bg-[#FAF9F6] text-center max-w-xl mx-auto space-y-3">
              <p className="font-display text-2xl font-semibold text-[#161618]">
                还没有符合条件的搭配方案
              </p>
              <p className="text-sm text-[#6A6862]">
                你可以点击上方「自由新建搭配」组合现有衣物，或在「试衣间」预览满意后定格存入。
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
              {filteredLooks.map((look) => {
                const resolvedGarments = resolveWornGarments(look.outfit, wardrobe).list;
                const isConfirmingDelete = confirmDeleteLookId === look.id;
                return (
                  <article
                    key={look.id}
                    className="h-full rounded-xl overflow-hidden bg-white border border-[#E5E2DA] flex flex-col transition-all hover:-translate-y-0.5 hover:shadow-sm"
                  >
                    <div className="relative aspect-square bg-[#ECEAE4] overflow-hidden">
                      {look.snapshotDataUrl ? (
                        <img
                          src={look.snapshotDataUrl}
                          alt={look.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-[50%_22%] transition-transform duration-500 hover:scale-[1.02]"
                        />
                      ) : (
                        <div className="w-full h-full grid grid-cols-2 gap-1 p-2 bg-[#F2F0EB]">
                          {resolvedGarments.slice(0, 4).map((g) => (
                            <GarmentVisual
                              key={g.id}
                              garment={g}
                              className="w-full h-full rounded"
                            />
                          ))}
                        </div>
                      )}
                      {look.includesHuashang && (
                        <span className="absolute top-3 left-3 px-2 py-0.5 text-[11px] font-medium bg-[#2E4052] text-[#F4F2EE] rounded">
                          含华裳混搭
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onToggleFavoriteLook(look.id)}
                        aria-label={look.favorite ? `取消收藏 ${look.title}` : `收藏 ${look.title}`}
                        aria-pressed={Boolean(look.favorite)}
                        className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 border border-[#DFDCD4] flex items-center justify-center text-[#161618] hover:bg-white transition-colors cursor-pointer"
                      >
                        <Heart
                          className={`w-4 h-4 ${
                            look.favorite ? 'fill-[#A64B3C] text-[#A64B3C]' : 'text-[#6A6862]'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                      <div>
                        <p className="text-[11px] text-[#7A7770]">
                          {look.createdAt}
                          {look.occasion ? ` · ${OCCASION_META[look.occasion].label}` : ''}
                          {' · '}
                          {LIGHTING_META[look.lightingMood].label}
                        </p>
                        <h2 className="font-display text-xl font-semibold text-[#161618] mt-0.5">
                          {look.title}
                        </h2>
                        <p className="mt-1.5 text-xs text-[#5E5C56] leading-relaxed">
                          {look.garmentNames.join(' · ')}
                        </p>
                        {look.note && (
                          <p className="mt-1 text-[11px] text-[#7A7770]">{look.note}</p>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#EFECE4]">
                        <button
                          type="button"
                          onClick={() => onWearLook(look)}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-medium rounded-lg border border-[#18181B] text-[#18181B] hover:bg-black/5 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>试衣间预览</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSetLookAsToday(look)}
                          className="flex-1 px-2.5 py-2 text-xs font-medium rounded-lg bg-[#18181B] text-[#F4F4F2] hover:bg-[#2E2E33] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          记为今日穿着
                        </button>
                        <button
                          type="button"
                          onClick={() => openExportStudio(look, 'checklist-pdf')}
                          aria-label={`导出 ${look.title} 穿搭清单 PDF 与分享海报`}
                          title="一键导出穿搭清单 PDF 或分享海报"
                          data-testid={`generate-poster-btn-${look.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium rounded-lg border border-[#CBB894] bg-[#FAF6EE] text-[#5E4A26] hover:border-[#8A6D3B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>PDF/海报</span>
                        </button>
                        {look.snapshotDataUrl && (
                          <button
                            type="button"
                            onClick={() => handleDownload(look)}
                            aria-label={`下载原图 ${look.title}`}
                            title="下载定格原图"
                            className="p-2 rounded-lg border border-[#E0DDD5] text-[#4A4945] hover:border-[#18181B] cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (isConfirmingDelete) {
                              onDeleteLook(look.id);
                              setConfirmDeleteLookId(null);
                            } else {
                              setConfirmDeleteLookId(look.id);
                            }
                          }}
                          aria-label={
                            isConfirmingDelete
                              ? `确认删除 ${look.title}`
                              : `删除 ${look.title}`
                          }
                          data-testid={`delete-look-btn-${look.id}`}
                          className={`rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            isConfirmingDelete
                              ? 'px-2.5 py-2 text-[11px] font-medium border-[#8C2B23] bg-[#8C2B23] text-white'
                              : 'p-2 border-[#E0DDD5] text-[#7A7770] hover:border-[#8C2B23] hover:text-[#8C2B23]'
                          }`}
                        >
                          {isConfirmingDelete ? '确认删?' : <Trash2 className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SUB-TAB 2: OOTD WEAR CALENDAR */}
      {subTab === 'calendar' && (
        <section aria-label="穿着日历" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Monthly Grid */}
          <div className="lg:col-span-7 rounded-xl bg-white border border-[#E5E2DA] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold text-[#161618]">
                {viewYear} 年 {viewMonth + 1} 月
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  aria-label="上一个月"
                  className="p-2 rounded-lg border border-[#E0DDD5] hover:border-[#18181B] text-[#161618] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  aria-label="下一个月"
                  className="p-2 rounded-lg border border-[#E0DDD5] hover:border-[#18181B] text-[#161618] cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium text-[#7A7770]">
              {WEEKDAY_HEADERS.map((w) => (
                <div key={w} className="py-1">
                  周{w}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {calendarCells.map((cell, idx) => {
                if (!cell.date || !cell.dayNumber) {
                  return <div key={`blank-${idx}`} className="aspect-square" />;
                }
                const isSelected = cell.date === selectedDate;
                return (
                  <button
                    key={cell.date}
                    type="button"
                    onClick={() => setSelectedDate(cell.date!)}
                    aria-pressed={isSelected}
                    aria-label={`${cell.date}${cell.log ? `，已记录 ${cell.log.garmentNames.join(' ')}` : '，未记录'}`}
                    className={`aspect-square rounded-lg p-1.5 flex flex-col items-center justify-between border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#18181B] text-[#F4F4F2] border-[#18181B]'
                        : cell.isToday
                          ? 'bg-[#F5EFE3] text-[#161618] border-[#C9B38C]'
                          : cell.log
                            ? 'bg-[#FAF9F6] text-[#161618] border-[#DFDCD4] hover:border-[#18181B]'
                            : 'bg-white text-[#6A6862] border-transparent hover:border-[#DFDCD4]'
                    }`}
                  >
                    <span className="text-xs font-mono-num font-medium">
                      {cell.dayNumber}
                    </span>
                    {cell.log ? (
                      <div className="flex items-center justify-center gap-0.5 flex-wrap">
                        {cell.log.paletteHexes.slice(0, 3).map((hex) => (
                          <span
                            key={hex}
                            className="w-2 h-2 rounded-full border border-black/20"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    ) : (
                      <span className="text-[9px] opacity-40">·</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Day Log Detail & Backfill */}
          <aside className="lg:col-span-5 rounded-xl bg-white border border-[#E5E2DA] p-5 space-y-4">
            <div>
              <p className="text-xs text-[#7A7770] font-mono-num">{selectedDate}</p>
              <h3 className="font-display text-2xl font-semibold text-[#161618] mt-0.5">
                {selectedLog ? '当日实际穿着档案' : '当日暂未记录穿着'}
              </h3>
            </div>

            {selectedLog ? (
              <div className="space-y-4">
                <p className="text-xs text-[#5E5C56]">
                  {WEATHER_PRESETS[selectedLog.weather].label} ·{' '}
                  {OCCASION_META[selectedLog.occasion].label}
                  {selectedLog.note ? ` · ${selectedLog.note}` : ''}
                </p>

                <div className="grid grid-cols-2 gap-3">
                  {resolveWornGarments(selectedLog.outfit, wardrobe).list.map((g) => {
                    const ng = normalizeGarment(g);
                    return (
                      <div
                        key={g.id}
                        className="rounded-lg border border-[#E6E3DB] bg-[#FAF9F6] overflow-hidden"
                      >
                        <div className="aspect-[4/3]">
                          <GarmentVisual garment={g} className="w-full h-full" />
                        </div>
                        <div className="p-2.5 space-y-1">
                          <p className="text-xs font-medium text-[#161618] truncate">
                            {g.name}
                          </p>
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-[#7A7770]">{ng.storageLocation}</span>
                            {ng.status === 'available' ? (
                              <button
                                type="button"
                                onClick={() => onUpdateGarmentStatus(g.id, 'laundry')}
                                className="text-[#7A633C] hover:text-[#161618] underline underline-offset-2 cursor-pointer"
                              >
                                标待洗
                              </button>
                            ) : (
                              <span className="text-[#8C2B23]">已待洗</span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => onPreviewOutfitInFitting(selectedLog.outfit)}
                  className="w-full py-2.5 text-xs font-medium rounded-lg bg-[#18181B] text-[#F4F4F2] hover:bg-[#2E2E33] transition-colors cursor-pointer"
                >
                  在试衣间重现这一天的穿搭
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-xs text-[#66645E] leading-relaxed">
                  可以从你保存的搭配库中一键补记这一天的实际穿着，系统将自动计入衣物复穿次数与 CPW 统计。
                </p>
                {looks.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[#161618]">快速套用搭配补记：</p>
                    {looks.slice(0, 3).map((look) => (
                      <button
                        key={look.id}
                        type="button"
                        onClick={() =>
                          onRecordDateWear({
                            date: selectedDate,
                            outfit: look.outfit,
                            weather: 'mild',
                            occasion: look.occasion ?? 'commute',
                            note: `从搭配库「${look.title}」补记`,
                          })
                        }
                        className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left rounded-lg border border-[#E3E0D8] hover:border-[#18181B] bg-[#FAF9F6] transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#161618] truncate">
                            {look.title}
                          </p>
                          <p className="text-[11px] text-[#75726B] truncate">
                            {look.garmentNames.join(' · ')}
                          </p>
                        </div>
                        <span className="text-xs font-medium text-[#7A633C] shrink-0">
                          补记
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#7A7770]">
                    先去「今日」或「我的搭配库」完成一套穿搭吧。
                  </p>
                )}
              </div>
            )}
          </aside>
        </section>
      )}

      {/* SUB-TAB 3: WARDROBE COMPOUNDING INSIGHTS (CPW & SLEEPER AWAKENING) */}
      {subTab === 'insights' && (
        <section aria-label="衣橱复利洞察" className="space-y-6">
          {/* Editorial Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-4 border-y border-[#E3E0D8]">
            <div>
              <p className="text-xs text-[#737069]">当前可穿 / 总单品</p>
              <p className="font-display text-3xl font-semibold text-[#161618] mt-1 font-mono-num">
                {insights.availableCount} / {insights.totalCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#737069]">待洗与干洗单品</p>
              <p className="font-display text-3xl font-semibold text-[#161618] mt-1 font-mono-num">
                {insights.laundryCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#737069]">本月实穿记录天数</p>
              <p className="font-display text-3xl font-semibold text-[#161618] mt-1 font-mono-num">
                {insights.loggedDaysThisMonth} 天
              </p>
            </div>
            <div>
              <p className="text-xs text-[#737069]">待唤醒沉睡单品</p>
              <p className="font-display text-3xl font-semibold text-[#8A6D3B] mt-1 font-mono-num">
                {insights.sleepers.length} 件
              </p>
            </div>
          </div>

          {/* Closet Category Composition Strip */}
          {wardrobe.length > 0 && (
            <div className="rounded-xl bg-white border border-[#E5E2DA] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#161618]">衣橱品类结构与华裳占比</span>
                <span className="text-[#737069] font-mono-num">
                  衣序私橱 {wardrobe.length - insights.huashangCount} 件 · 华裳专柜 {insights.huashangCount} 件
                </span>
              </div>
              <div className="h-2.5 rounded-full overflow-hidden flex bg-[#ECE9E1]">
                {(
                  [
                    ['outerwear', '#2B2B2F'],
                    ['top', '#C7B89B'],
                    ['bottom', '#4B5D70'],
                    ['dress', '#8A6D3B'],
                    ['shoes', '#9A958C'],
                  ] as const
                ).map(([cat, color]) => {
                  const count = wardrobe.filter((g) => g.category === cat).length;
                  if (count === 0) return null;
                  const pct = (count / wardrobe.length) * 100;
                  return (
                    <div
                      key={cat}
                      style={{ width: `${pct}%`, backgroundColor: color }}
                      title={`${CATEGORY_LABELS[cat]} ${count} 件`}
                    />
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] text-[#5E5C56]">
                {(
                  [
                    ['outerwear', '#2B2B2F'],
                    ['top', '#C7B89B'],
                    ['bottom', '#4B5D70'],
                    ['dress', '#8A6D3B'],
                    ['shoes', '#9A958C'],
                  ] as const
                ).map(([cat, color]) => {
                  const count = wardrobe.filter((g) => g.category === cat).length;
                  return (
                    <span key={cat} className="inline-flex items-center gap-1.5 font-mono-num">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: color }}
                      />
                      <span>
                        {CATEGORY_LABELS[cat]} {count}
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Top Worn + CPW & Wash Reminders */}
            <div className="lg:col-span-6 space-y-6">
              <div className="rounded-xl bg-white border border-[#E5E2DA] p-5 space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[#161618]">
                    最常穿 Top 3 · 单次穿着成本（CPW）
                  </h2>
                  <p className="text-xs text-[#6E6C66] mt-0.5">
                    越常穿的单品单次成本越低，让每笔购衣预算看得见回报
                  </p>
                </div>

                {insights.topWorn.length === 0 ? (
                  <p className="text-xs text-[#7A7770] py-4">
                    记录今日穿着后，这里将自动统计你的高频主力单品与单次成本。
                  </p>
                ) : (
                  <div className="divide-y divide-[#EFECE4]">
                    {insights.topWorn.map(({ garment, cpw }, idx) => (
                      <div
                        key={garment.id}
                        className="py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-mono-num text-sm font-semibold text-[#8A6D3B] w-5 shrink-0">
                            0{idx + 1}
                          </span>
                          <div className="w-11 h-11 rounded-md overflow-hidden border border-[#E5E2DA] shrink-0">
                            <GarmentVisual garment={garment} className="w-full h-full" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#161618] truncate">
                              {garment.name}
                            </p>
                            <p className="text-xs text-[#75726B]">
                              {garment.storageLocation} · 原价{' '}
                              {garment.price ? `¥${garment.price}` : '未填'}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-mono-num font-semibold text-[#161618]">
                            穿 {garment.wearCount} 次
                          </p>
                          <p className="text-xs font-mono-num text-[#7A633C]">
                            {cpw !== null ? `¥${cpw} / 次` : '—'}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Wash Cycle Reminders */}
              <div className="rounded-xl bg-white border border-[#E5E2DA] p-5 space-y-3">
                <h2 className="text-sm font-semibold text-[#161618]">
                  轻柔洗护提醒（达到建议清洗频次）
                </h2>
                {insights.needsWash.length === 0 ? (
                  <p className="text-xs text-[#6E6C66]">
                    当前所有可穿单品都在洁净周期内，无需额外送洗。
                  </p>
                ) : (
                  <div className="divide-y divide-[#EFECE4]">
                    {insights.needsWash.map((g) => (
                      <div
                        key={g.id}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#161618] truncate">
                            {g.name}
                          </p>
                          <p className="text-[11px] text-[#9A5B13]">
                            距上次清洗已穿 {g.wearsSinceWash} 次（建议每 {g.washThreshold} 次清洗）
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onUpdateGarmentStatus(g.id, 'laundry')}
                          className="px-3 py-1.5 text-xs font-medium rounded-md border border-[#18181B] text-[#18181B] hover:bg-[#18181B] hover:text-[#F4F4F2] transition-colors shrink-0 cursor-pointer"
                        >
                          一键标为待洗
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right: 45-Day Sleeper Awakening */}
            <div className="lg:col-span-6 rounded-xl bg-white border border-[#E5E2DA] p-5 space-y-4">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#161618]">
                  45 天沉睡单品唤醒区
                </h2>
                <p className="text-xs text-[#6E6C66] mt-0.5">
                  把挂在角落里很久没穿的好衣服重新带回日常，点击直接以它为核心生成今日穿搭
                </p>
              </div>

              {insights.sleepers.length === 0 ? (
                <p className="text-xs text-[#6E6C66] py-6">
                  你的可穿衣橱利用率很均衡，目前没有超过 45 天未穿的闲置单品。
                </p>
              ) : (
                <div className="space-y-3">
                  {insights.sleepers.map(({ garment, daysSinceWorn }) => (
                    <div
                      key={garment.id}
                      className="p-3.5 rounded-lg bg-[#FAF9F6] border border-[#E5E2DA] flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-14 h-16 rounded-md overflow-hidden border border-[#E3E0D8] shrink-0">
                          <GarmentVisual garment={garment} className="w-full h-full" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] text-[#8A6D3B] font-medium">
                            {daysSinceWorn !== null
                              ? `已沉睡 ${daysSinceWorn} 天`
                              : '入柜后尚未穿过'}
                            {' · '}
                            {garment.storageLocation}
                          </p>
                          <p className="text-sm font-semibold text-[#161618] truncate mt-0.5">
                            {garment.name}
                          </p>
                          <p className="text-xs text-[#6E6C66] mt-0.5 font-mono-num">
                            累计穿 {garment.wearCount} 次
                            {garment.price ? ` · 入手 ¥${garment.price}` : ''}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onAwakenSleeperInToday(garment)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#18181B] text-[#F4F4F2] hover:bg-[#2E2E33] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>用它生成今日穿搭</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}
      {/* Shared Editorial Outfit Checklist PDF & Share Poster Studio Modal */}
      <OutfitExportStudioModal
        open={Boolean(activeExportSubject)}
        subject={activeExportSubject}
        availableSubjects={exportSubjects}
        onSelectSubject={(next) => setExportLookId(next.id)}
        wardrobe={wardrobe}
        profile={profile}
        liveWeather={liveWeather}
        careAdvisories={careAdvisories}
        initialTemplate={exportInitialTemplate}
        onExported={onExportNotice}
        onClose={() => setExportLookId(null)}
      />
    </main>
  );
}
