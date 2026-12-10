import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Columns2,
  Download,
  Eye,
  Film,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import type {
  Garment,
  LightingMoodId,
  OutfitSelection,
  VirtualSelfProfile,
} from '../types/wardrobe';
import {
  buildL2CacheKey,
  composeL2StudioPlate,
  STUDIO_GRADES,
  type L2StudioRenderRecord,
  type StudioGradeId,
  type VisualTailoringCritique,
} from '../utils/l2StudioCompositor';
import {
  CATEGORY_LABELS,
  FABRIC_LABELS,
  LIGHTING_META,
  resolveMirrorLook,
} from '../utils/wardrobeLogic';
import {
  applyFilmPreset,
  DEFAULT_FILM_LOOK,
  FILM_PRESET_ORDER,
  FILM_PRESETS,
  isFilmLookActive,
  serializeFilmLookKey,
  type FilmLookConfig,
} from '../utils/filmLook';

interface L2StudioCompareModalProps {
  open: boolean;
  wardrobe: Garment[];
  outfit: OutfitSelection;
  wornList: Garment[];
  profile: VirtualSelfProfile;
  lightingMood: LightingMoodId;
  filmLook: FilmLookConfig;
  onFilmLookChange: (next: FilmLookConfig) => void;
  captureLiveL1Snapshot: () => string | null;
  history: L2StudioRenderRecord[];
  onRecordGenerated: (record: L2StudioRenderRecord) => void;
  onSaveToLookbook: (plateDataUrl: string, gradeLabel: string) => void;
  onApplyTo25DMirror?: (plateUrl: string, gradeLabel: string) => void;
  onApplyRecommendedLighting?: (mood: LightingMoodId) => void;
  onAdoptForToday: () => void;
  onClose: () => void;
}

export function L2StudioCompareModal({
  open,
  wardrobe,
  outfit,
  wornList,
  profile,
  lightingMood,
  filmLook,
  onFilmLookChange,
  captureLiveL1Snapshot,
  history,
  onRecordGenerated,
  onSaveToLookbook,
  onApplyTo25DMirror,
  onApplyRecommendedLighting,
  onAdoptForToday,
  onClose,
}: L2StudioCompareModalProps) {
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [gradeId, setGradeId] = useState<StudioGradeId>('atelier-natural');
  const [rendering, setRendering] = useState(false);
  const [regrading, setRegrading] = useState(false);
  const [critiqueLoading, setCritiqueLoading] = useState(false);
  const [renderPhase, setRenderPhase] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeRecord, setActiveRecord] = useState<L2StudioRenderRecord | null>(null);
  const [splitPct, setSplitPct] = useState(52);
  const compareBoxRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const filmKey = serializeFilmLookKey(filmLook);
  const filmActive = isFilmLookActive(filmLook);

  const cacheKey = buildL2CacheKey({
    outfit,
    gradeId,
    lightingMood,
    heightCm: profile.heightCm,
    hasCustomPortrait: Boolean(profile.portraitDataUrl),
    filmLook,
  });

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    const cached = history.find((item) => item.cacheKey === cacheKey);
    if (cached) {
      setActiveRecord(cached);
    } else if (history.length > 0 && !activeRecord) {
      setActiveRecord(null);
    }
  }, [open, cacheKey, history]);

  // Live darkroom re-composite when user switches Studio Grade or tweaks Film Look sliders on an existing L2 plate
  useEffect(() => {
    if (!open || !activeRecord || rendering) return;
    if (activeRecord.cacheKey === cacheKey) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setRegrading(true);
      try {
        const { l2PlateDataUrl, l2MirrorTextureUrl, durationMs } = await composeL2StudioPlate({
          sourceImageUrl: activeRecord.l1SnapshotUrl,
          gradeId,
          wornList,
          profile,
          lightingLabel: LIGHTING_META[lightingMood].label,
          filmLook,
        });
        if (cancelled) return;
        const updated: L2StudioRenderRecord = {
          ...activeRecord,
          cacheKey,
          gradeId,
          filmLook: { ...filmLook },
          l2PlateDataUrl,
          l2MirrorTextureUrl,
          durationMs,
        };
        setActiveRecord(updated);
        onRecordGenerated(updated);
      } catch {
        // Keep current plate visible if live regrade fails
      } finally {
        if (!cancelled) setRegrading(false);
      }
    }, 130);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, gradeId, filmKey, lightingMood]);

  if (!open) return null;

  const includesHuashang = wornList.some((g) => g.sourceModule === 'huashang');

  const updateSplitFromClientX = (clientX: number) => {
    const rect = compareBoxRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const raw = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.max(8, Math.min(92, Math.round(raw))));
  };

  const requestVisualCritique = async (record: L2StudioRenderRecord) => {
    setCritiqueLoading(true);
    try {
      const outfitSummary = wornList
        .map(
          (g) =>
            `${CATEGORY_LABELS[g.category]}：${g.name}（${FABRIC_LABELS[g.fabric]}，主色 ${g.primaryColor}）`,
        )
        .join('；');

      const resp = await fetch('/api/wardrobe/visual-critique', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: record.l2PlateDataUrl,
          mimeType: 'image/jpeg',
          outfitSummary,
          bodyProfile: {
            heightCm: profile.heightCm,
            shoulderCm: profile.shoulderCm,
            waistCm: profile.waistCm,
            hipCm: profile.hipCm,
          },
          lightingLabel: LIGHTING_META[lightingMood].label,
          includesHuashang: record.includesHuashang,
        }),
      });
      const payload = await resp.json();
      const updatedRecord: L2StudioRenderRecord =
        resp.ok && payload.critique
          ? {
              ...record,
              critique: payload.critique as VisualTailoringCritique,
              critiqueError: undefined,
              durationMs: record.durationMs + (Number(payload.durationMs) || 0),
            }
          : {
              ...record,
              critiqueError: payload.error || '当前未能获取实时视觉剪裁精评。',
            };
      setActiveRecord(updatedRecord);
      onRecordGenerated(updatedRecord);
    } catch {
      const updatedRecord: L2StudioRenderRecord = {
        ...record,
        critiqueError: '网络异常，未能连接 Gemini 视觉剪裁精评服务。',
      };
      setActiveRecord(updatedRecord);
      onRecordGenerated(updatedRecord);
    } finally {
      setCritiqueLoading(false);
    }
  };

  const handleGeneratePlate = async () => {
    if (wornList.length === 0) {
      setErrorMsg('请先在试衣间穿戴至少 1 件衣物后再生成 L2 影棚成片。');
      return;
    }

    const existing = history.find((item) => item.cacheKey === cacheKey);
    if (existing) {
      setActiveRecord(existing);
      if (!existing.critique) {
        await requestVisualCritique(existing);
      }
      return;
    }

    setRendering(true);
    setErrorMsg(null);
    setRenderPhase('正在采集当前 L1 试衣镜高精帧...');

    try {
      const liveSnapshot = captureLiveL1Snapshot();
      const resolved = resolveMirrorLook(outfit, wardrobe);
      const sourceUrl = liveSnapshot || resolved.asset.imageUrl;

      setRenderPhase(`正在暗房合成「${STUDIO_GRADES[gradeId].label}」影棚画报...`);
      const { l2PlateDataUrl, l2MirrorTextureUrl, durationMs } = await composeL2StudioPlate({
        sourceImageUrl: sourceUrl,
        gradeId,
        wornList,
        profile,
        lightingLabel: LIGHTING_META[lightingMood].label,
        filmLook,
      });

      const baseRecord: L2StudioRenderRecord = {
        id: `l2-${Date.now()}`,
        cacheKey,
        createdAt: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
        gradeId,
        lightingMood,
        filmLook: { ...filmLook },
        l1SnapshotUrl: sourceUrl,
        l2PlateDataUrl,
        l2MirrorTextureUrl,
        durationMs,
        garmentNames: wornList.map((g) => g.name),
        includesHuashang,
      };

      setActiveRecord(baseRecord);
      onRecordGenerated(baseRecord);
      setRendering(false);

      await requestVisualCritique(baseRecord);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'L2 影棚成片合成失败，请重试。');
      setRendering(false);
    }
  };

  const handleDownloadPlate = () => {
    if (!activeRecord) return;
    const link = document.createElement('a');
    link.href = activeRecord.l2PlateDataUrl;
    link.download = `yixu-l2-studio-${Date.now()}.jpg`;
    link.click();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="l2-studio-title"
    >
      <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto atelier-scroll bg-[#FAF9F6] border border-[#DDDAD2] rounded-xl shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-[#E5E3DC]">
          <div>
            <div className="flex items-center gap-2">
              <h2 id="l2-studio-title" className="font-display text-2xl font-semibold text-[#161618]">
                L2 影棚高定成片 · 分屏精评
              </h2>
              {includesHuashang && (
                <span className="px-2 py-0.5 text-[10px] font-medium rounded bg-[#2E4052] text-[#F4F2EE]">
                  华裳跨界
                </span>
              )}
            </div>
            <p className="text-xs text-[#686660] mt-0.5">
              L1 端侧零延迟选搭 → 按需进入 L2 影棚画报分屏对照与 Gemini 实景剪裁精评
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭 L2 成片对比"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#5A5955] hover:text-[#161618] hover:bg-black/5 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-5 sm:p-6">
          {/* Left: Interactive Draggable L1 vs L2 Split Comparator */}
          <div className="lg:col-span-6 flex flex-col gap-3">
            {activeRecord ? (
              <>
                <div
                  ref={compareBoxRef}
                  data-testid="l2-split-comparator"
                  onPointerDown={(e) => {
                    draggingRef.current = true;
                    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
                    updateSplitFromClientX(e.clientX);
                  }}
                  onPointerMove={(e) => {
                    if (!draggingRef.current) return;
                    updateSplitFromClientX(e.clientX);
                  }}
                  onPointerUp={() => {
                    draggingRef.current = false;
                  }}
                  onPointerCancel={() => {
                    draggingRef.current = false;
                  }}
                  className="relative aspect-[3/4] rounded-lg overflow-hidden border border-[#D8D4CA] bg-[#E8E5DE] select-none touch-none cursor-ew-resize"
                >
                  {/* Right Layer: L2 Studio Editorial Plate */}
                  <img
                    src={activeRecord.l2PlateDataUrl}
                    alt="L2 影棚精修成片"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover"
                  />

                  {/* Left Clipped Layer: L1 Real-time WebGL Mirror Snapshot */}
                  <div
                    className="absolute inset-0 overflow-hidden"
                    style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                  >
                    <img
                      src={activeRecord.l1SnapshotUrl}
                      alt="L1 实时试衣镜画面"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>

                  {/* Corner Labels */}
                  <span className="pointer-events-none absolute top-3 left-3 px-2 py-1 rounded bg-[#18181B]/85 text-[#F4F4F2] text-[11px] font-medium">
                    L1 实时镜面
                  </span>
                  <span className="pointer-events-none absolute top-3 right-3 px-2 py-1 rounded bg-[#8A6D3B]/92 text-[#FAF9F6] text-[11px] font-medium inline-flex items-center gap-1.5">
                    <span>
                      L2 {STUDIO_GRADES[activeRecord.gradeId].label}
                      {activeRecord.filmLook && isFilmLookActive(activeRecord.filmLook)
                        ? ` · ${FILM_PRESETS[activeRecord.filmLook.presetId].shortLabel}`
                        : ''}
                    </span>
                    {regrading && <Loader2 className="w-3 h-3 animate-spin" />}
                  </span>

                  {/* Vertical Hairline + Drag Handle */}
                  <div
                    style={{ left: `${splitPct}%` }}
                    className="pointer-events-none absolute top-0 bottom-0 -translate-x-1/2 w-0.5 bg-[#FAF9F6] shadow-sm"
                  >
                    <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-[#18181B] border-2 border-[#FAF9F6] text-[#FAF9F6] flex items-center justify-center shadow-md">
                      <Columns2 className="w-3.5 h-3.5" />
                    </div>
                  </div>
                </div>

                {/* Accessible Keyboard & Touch Range Scrubber */}
                <div className="flex items-center gap-3 px-1">
                  <span className="text-[11px] text-[#6E6C66] whitespace-nowrap">L1 实时</span>
                  <input
                    type="range"
                    min={8}
                    max={92}
                    value={splitPct}
                    onChange={(e) => setSplitPct(Number(e.target.value))}
                    aria-label="拖动对比 L1 实时镜面与 L2 影棚成片"
                    className="atelier-range flex-1"
                  />
                  <span className="text-[11px] text-[#8A6D3B] font-medium whitespace-nowrap">
                    L2 成片
                  </span>
                </div>
              </>
            ) : (
              <div className="aspect-[3/4] rounded-lg border border-dashed border-[#C9C4B8] bg-[#F2F0EB] flex flex-col items-center justify-center p-6 text-center gap-3">
                {rendering ? (
                  <>
                    <Loader2 className="w-7 h-7 animate-spin text-[#8A6D3B]" />
                    <p className="text-sm font-semibold text-[#161618]">
                      正在影棚显影 L2 成片...
                    </p>
                    <p className="text-xs text-[#686660]">{renderPhase}</p>
                  </>
                ) : (
                  <>
                    <div className="w-12 h-12 rounded-full bg-white border border-[#E0DDD5] flex items-center justify-center text-[#8A6D3B]">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <p className="font-display text-xl font-semibold text-[#161618]">
                      准备生成 L2 影棚精修对照
                    </p>
                    <p className="text-xs text-[#686660] max-w-xs leading-relaxed">
                      请在右侧选择影棚调色档位并确认隐私说明，即可生成 3:4 影棚精修画报并发起 Gemini 实景剪裁精评。
                    </p>
                  </>
                )}
              </div>
            )}

            {/* Session History Thumbnails */}
            {history.length > 1 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-[#6E6C66]">
                  本次会话已缓存成片（点击瞬切，零重复耗时）
                </p>
                <div className="flex items-center gap-2 overflow-x-auto atelier-scroll pb-1">
                  {history.slice(0, 5).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveRecord(item)}
                      className={`shrink-0 flex items-center gap-2 p-1.5 rounded-lg border transition-colors cursor-pointer ${
                        activeRecord?.id === item.id
                          ? 'border-[#18181B] bg-white'
                          : 'border-[#E5E2DA] bg-[#FAF9F6] hover:border-[#ABA79D]'
                      }`}
                    >
                      <img
                        src={item.l2PlateDataUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-8 h-10 rounded object-cover"
                      />
                      <div className="text-left pr-1">
                        <p className="text-[11px] font-medium text-[#161618]">
                          {STUDIO_GRADES[item.gradeId].label}
                        </p>
                        <p className="text-[10px] font-mono-num text-[#76746E]">
                          {item.createdAt}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Governance Disclosure + Grade Controls + Live Gemini Visual Tailoring Critique */}
          <div className="lg:col-span-6 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              {/* Transparent Architecture & Cost Governance Disclosure */}
              <div className="p-3.5 rounded-lg bg-[#F2EFE8] border border-[#E2DCD0] space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#161618]">
                  <ShieldCheck className="w-4 h-4 text-[#8A6D3B] shrink-0" />
                  <span>分层试衣与隐私透明声明</span>
                </div>
                <p className="text-[11px] text-[#5B5952] leading-relaxed">
                  当前采用「本地影棚高精暗房画报合成（0 生图费用）+ Gemini 视觉剪裁精评」模式。画面仅在内存用于本次评审，服务端不落盘保存任何个人人像。（如需云端自定义换脸重绘，后续可在 Settings &gt; Secrets 启用付费生图 Key 升级。）
                </p>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#161618] cursor-pointer pt-0.5">
                  <input
                    type="checkbox"
                    checked={consentAccepted}
                    onChange={(e) => setConsentAccepted(e.target.checked)}
                    className="accent-[#18181B]"
                  />
                  <span>我已知悉并同意本次 L2 成片对照与视觉评审</span>
                </label>
              </div>

              {/* Studio Grade Selector */}
              <div>
                <p className="text-xs font-semibold text-[#161618] mb-2">影棚成片调色档位</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(Object.keys(STUDIO_GRADES) as StudioGradeId[]).map((id) => {
                    const spec = STUDIO_GRADES[id];
                    const active = gradeId === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setGradeId(id)}
                        className={`p-2.5 text-left rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#18181B] text-[#F4F4F2] border-[#18181B]'
                            : 'bg-white text-[#161618] border-[#E3E0D8] hover:border-[#18181B]'
                        }`}
                      >
                        <p className="text-xs font-semibold">{spec.label}</p>
                        <p
                          className={`text-[10px] mt-0.5 leading-snug ${
                            active ? 'text-[#C8C6C0]' : 'text-[#72706A]'
                          }`}
                        >
                          {spec.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Analog Film Look Presets & Fine-Tuning Sliders */}
              <div className="p-3.5 rounded-lg bg-white border border-[#E5E2DA] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#161618]">
                    <Film className="w-3.5 h-3.5 text-[#8A6D3B]" />
                    <span>胶片颗粒与复古胶片色调（Film Look）</span>
                  </div>
                  {filmActive && (
                    <button
                      type="button"
                      onClick={() => onFilmLookChange(DEFAULT_FILM_LOOK)}
                      className="text-[11px] text-[#7A633C] hover:text-[#161618] underline underline-offset-2 cursor-pointer"
                    >
                      重置原片
                    </button>
                  )}
                </div>

                <div
                  className="grid grid-cols-3 sm:grid-cols-6 gap-1.5"
                  role="group"
                  aria-label="L2 一键胶片滤镜"
                >
                  {FILM_PRESET_ORDER.map((pid) => {
                    const spec = FILM_PRESETS[pid];
                    const active = filmLook.presetId === pid;
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => onFilmLookChange(applyFilmPreset(pid))}
                        aria-pressed={active}
                        title={spec.subtitle}
                        className={`flex items-center justify-center gap-1 px-2 py-1.5 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-[#18181B] text-[#F4F4F2] border-[#18181B]'
                            : 'bg-[#FAF9F6] text-[#3F3E3B] border-[#E0DDD5] hover:border-[#18181B]'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                          style={{
                            background: `linear-gradient(135deg, ${spec.swatchPrimary} 50%, ${spec.swatchSecondary} 50%)`,
                          }}
                        />
                        <span className="truncate">{spec.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-3 gap-y-2 pt-0.5">
                  <label className="space-y-1 text-[11px] text-[#4C4A46]">
                    <div className="flex items-center justify-between">
                      <span>胶片颗粒</span>
                      <span className="font-mono-num text-[#161618]">
                        {Math.round(filmLook.grain * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(filmLook.grain * 100)}
                      onChange={(e) =>
                        onFilmLookChange({ ...filmLook, grain: Number(e.target.value) / 100 })
                      }
                      aria-label="L2 胶片颗粒强度"
                      className="w-full accent-[#8A6D3B] h-1 cursor-ew-resize"
                    />
                  </label>

                  <label className="space-y-1 text-[11px] text-[#4C4A46]">
                    <div className="flex items-center justify-between">
                      <span>暗部褪色</span>
                      <span className="font-mono-num text-[#161618]">
                        {Math.round(filmLook.fade * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(filmLook.fade * 100)}
                      onChange={(e) =>
                        onFilmLookChange({ ...filmLook, fade: Number(e.target.value) / 100 })
                      }
                      aria-label="L2 暗部褪色灰度"
                      className="w-full accent-[#8A6D3B] h-1 cursor-ew-resize"
                    />
                  </label>

                  <label className="space-y-1 text-[11px] text-[#4C4A46]">
                    <div className="flex items-center justify-between">
                      <span>冷暖色温</span>
                      <span className="font-mono-num text-[#161618]">
                        {filmLook.warmth > 0 ? '+' : ''}
                        {Math.round(filmLook.warmth * 100)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-100}
                      max={100}
                      value={Math.round(filmLook.warmth * 100)}
                      onChange={(e) =>
                        onFilmLookChange({ ...filmLook, warmth: Number(e.target.value) / 100 })
                      }
                      aria-label="L2 复古色温偏移"
                      className="w-full accent-[#8A6D3B] h-1 cursor-ew-resize"
                    />
                  </label>

                  <label className="space-y-1 text-[11px] text-[#4C4A46]">
                    <div className="flex items-center justify-between">
                      <span>柔晕暗角</span>
                      <span className="font-mono-num text-[#161618]">
                        {Math.round(filmLook.halation * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(filmLook.halation * 100)}
                      onChange={(e) =>
                        onFilmLookChange({ ...filmLook, halation: Number(e.target.value) / 100 })
                      }
                      aria-label="L2 柔晕暗角强度"
                      className="w-full accent-[#8A6D3B] h-1 cursor-ew-resize"
                    />
                  </label>
                </div>
              </div>

              {/* Primary Trigger Button */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={rendering || !consentAccepted || wornList.length === 0}
                  onClick={handleGeneratePlate}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg bg-[#18181B] text-[#F4F4F2] hover:bg-[#2E2E33] transition-colors cursor-pointer disabled:opacity-45"
                >
                  {rendering ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>
                    {activeRecord?.cacheKey === cacheKey
                      ? '已命中当前搭配 L2 成片'
                      : '生成 L2 影棚成片并实景精评'}
                  </span>
                </button>
                {activeRecord && (
                  <button
                    type="button"
                    onClick={handleDownloadPlate}
                    aria-label="下载 L2 影棚画报"
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium rounded-lg border border-[#D8D4CA] bg-white text-[#161618] hover:border-[#18181B] transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>导出</span>
                  </button>
                )}
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-lg bg-[#FBECEB] border border-[#EBC7C4] text-xs text-[#8C2B23]"
                >
                  {errorMsg}
                </div>
              )}

              {/* Live Multimodal Gemini Visual Tailoring Critique */}
              <div className="p-4 rounded-lg bg-white border border-[#E5E2DA] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-[#161618]">
                    Gemini 实景视觉剪裁精评
                  </h3>
                  {activeRecord && (
                    <span className="text-[11px] font-mono-num text-[#72706A]">
                      用时 {(activeRecord.durationMs / 1000).toFixed(1)}s
                    </span>
                  )}
                </div>

                {critiqueLoading && (
                  <div className="flex items-center gap-2 text-xs text-[#686660] py-3">
                    <Loader2 className="w-4 h-4 animate-spin text-[#8A6D3B]" />
                    <span>正在审视成片轮廓、腰线分割与光影织物层次...</span>
                  </div>
                )}

                {!critiqueLoading && activeRecord?.critique && (
                  <div className="space-y-2.5">
                    <p className="font-display text-lg font-semibold text-[#161618]">
                      {activeRecord.critique.headline}
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="p-2.5 rounded-md bg-[#FAF9F6] border border-[#EAE7DF]">
                        <p className="text-[10px] text-[#72706A]">版型与比例评分</p>
                        <p className="text-lg font-mono-num font-semibold text-[#161618] mt-0.5">
                          {activeRecord.critique.proportionScore}
                          <span className="text-[11px] font-normal text-[#72706A]"> / 100</span>
                        </p>
                      </div>
                      <div className="p-2.5 rounded-md bg-[#FAF9F6] border border-[#EAE7DF]">
                        <p className="text-[10px] text-[#72706A]">色彩与织物和谐</p>
                        <p className="text-lg font-mono-num font-semibold text-[#8A6D3B] mt-0.5">
                          {activeRecord.critique.colorHarmonyScore}
                          <span className="text-[11px] font-normal text-[#72706A]"> / 100</span>
                        </p>
                      </div>
                    </div>
                    <p className="text-xs text-[#4C4A46] leading-relaxed">
                      {activeRecord.critique.tailoringNote}
                    </p>
                    <p className="text-xs text-[#5D5B55]">
                      光影表现：{activeRecord.critique.lightingFeedback}
                    </p>
                    <p className="text-xs font-medium text-[#7A633C]">
                      微调建议：{activeRecord.critique.stylingTip}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <p className="text-[11px] text-[#7A7770]">
                        推荐场合 · {activeRecord.critique.occasion}
                      </p>
                      {activeRecord.critique.suggestedLightingMood &&
                        LIGHTING_META[activeRecord.critique.suggestedLightingMood] &&
                        onApplyRecommendedLighting &&
                        (activeRecord.critique.suggestedLightingMood !== lightingMood ? (
                          <button
                            type="button"
                            onClick={() =>
                              onApplyRecommendedLighting(
                                activeRecord.critique!.suggestedLightingMood!,
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#D4C5A9] bg-[#FAF6EE] text-[11px] font-medium text-[#7A5E2B] hover:border-[#8A6D3B] hover:bg-[#F5EEDD] transition-colors cursor-pointer"
                          >
                            <Sun className="w-3 h-3" />
                            <span>
                              应用建议光影：
                              {LIGHTING_META[activeRecord.critique.suggestedLightingMood].label}
                            </span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#7A633C]">
                            <Sun className="w-3 h-3" />
                            已匹配建议光影：{LIGHTING_META[lightingMood].label}
                          </span>
                        ))}
                    </div>
                  </div>
                )}

                {!critiqueLoading && activeRecord?.critiqueError && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8C2B23] bg-[#FBECEB] px-3 py-2.5 rounded-md">
                    <span className="flex-1 min-w-[180px]">{activeRecord.critiqueError}</span>
                    <button
                      type="button"
                      onClick={() => requestVisualCritique(activeRecord)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-[#E2B5B0] text-[#8C2B23] font-medium hover:bg-[#FAF5F4] transition-colors cursor-pointer shrink-0"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>重试视觉精评</span>
                    </button>
                  </div>
                )}

                {!critiqueLoading && !activeRecord && (
                  <p className="text-xs text-[#75726B] leading-relaxed">
                    勾选上方确认并生成成片后，将自动基于实际试衣画面给出头身比例评分、面料层次评估与实穿微调建议。
                  </p>
                )}
              </div>
            </div>

            {/* Bottom Decision Bar */}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-4 border-t border-[#E5E3DC]">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-xs font-medium text-[#5A5955] hover:text-[#161618] rounded-lg cursor-pointer"
              >
                返回 L1 试衣间
              </button>
              {onApplyTo25DMirror && (
                <button
                  type="button"
                  disabled={!activeRecord}
                  onClick={() => {
                    if (!activeRecord) return;
                    onApplyTo25DMirror(
                      activeRecord.l2MirrorTextureUrl ?? activeRecord.l2PlateDataUrl,
                      STUDIO_GRADES[activeRecord.gradeId].label,
                    );
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-[#8A6D3B] bg-[#FAF6EE] text-[#6B5124] hover:bg-[#F3EBD8] transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>应用到 2.5D 试衣镜</span>
                </button>
              )}
              <button
                type="button"
                disabled={!activeRecord}
                onClick={() => {
                  if (!activeRecord) return;
                  onSaveToLookbook(
                    activeRecord.l2PlateDataUrl,
                    STUDIO_GRADES[activeRecord.gradeId].label,
                  );
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-[#18181B] text-[#18181B] hover:bg-black/5 transition-colors cursor-pointer disabled:opacity-40"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>定格存入搭配库</span>
              </button>
              <button
                type="button"
                disabled={!activeRecord}
                onClick={() => {
                  onAdoptForToday();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#18181B] text-[#F4F4F2] hover:bg-[#2E2E33] transition-colors cursor-pointer disabled:opacity-40"
              >
                <Check className="w-3.5 h-3.5" />
                <span>采用并记为今日穿着</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
