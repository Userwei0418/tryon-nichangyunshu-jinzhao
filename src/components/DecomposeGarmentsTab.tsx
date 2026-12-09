import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  Layers,
  Loader2,
  RefreshCw,
  ScanLine,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { Garment, GarmentCategory } from '../types/wardrobe';
import {
  computePixelCropRect,
  convertDraftsToGarments,
  SAMPLE_FULLBODY_PRESETS,
  type DecomposedGarmentItem,
  type SampleFullBodyPreset,
} from '../utils/decomposeLogic';
import {
  cropDecomposedGarments,
  fileToDataUrl,
  prepareImageForDecompose,
} from '../utils/fabricScanner';
import { getDefaultStorageZone } from '../utils/dailyEngine';
import { CATEGORY_LABELS, FABRIC_LABELS } from '../utils/wardrobeLogic';

interface DecomposeGarmentsTabProps {
  onBatchSave: (garments: Garment[], tryOnImmediately: boolean) => void;
  onCancel: () => void;
}

type DecomposeReviewStep = 'edit' | 'confirm';

interface ScanStageMeta {
  id: number;
  title: string;
  detail: string;
}

const CATEGORY_OPTIONS: GarmentCategory[] = ['outerwear', 'top', 'bottom', 'dress', 'shoes'];

const DECOMPOSE_SCAN_STAGES: ScanStageMeta[] = [
  { id: 0, title: '整身姿态与轮廓解析', detail: '归一化构图并定位人物站姿边界' },
  { id: 1, title: 'AI 逐件识别全身单品', detail: '依次检测外套、内搭、下装与鞋履区域' },
  { id: 2, title: '端侧高精度裁切缩略图', detail: '按单品坐标生成 3:4 棚拍预览图' },
  { id: 3, title: '主色卡与 3D 织物采样', detail: '提取主副色值与 256×256 无缝纹理贴图' },
];

const SCAN_SLOT_CUES = [
  { key: 'outerwear', label: '外套廓形', topPct: '24%' },
  { key: 'top', label: '内搭上装', topPct: '37%' },
  { key: 'bottom', label: '下装裙裤', topPct: '62%' },
  { key: 'shoes', label: '鞋履配饰', topPct: '86%' },
] as const;

export function DecomposeGarmentsTab({ onBatchSave, onCancel }: DecomposeGarmentsTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const progressTimerRef = useRef<number | null>(null);
  const [sourcePhotoUrl, setSourcePhotoUrl] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [scanStageIdx, setScanStageIdx] = useState(0);
  const [scanningSlotIdx, setScanningSlotIdx] = useState(0);
  const [detectedCountHint, setDetectedCountHint] = useState<number | null>(null);
  const [reviewStep, setReviewStep] = useState<DecomposeReviewStep>('edit');
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resultMeta, setResultMeta] = useState<{
    source: 'live-ai' | 'offline-sample';
    durationMs?: number;
  } | null>(null);
  const [drafts, setDrafts] = useState<DecomposedGarmentItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeSampleId, setActiveSampleId] = useState<string | null>(null);

  const selectedDrafts = drafts.filter((d) => d.selected && d.name.trim().length > 0);
  const selectedCount = selectedDrafts.length;

  useEffect(() => {
    return () => {
      if (progressTimerRef.current) {
        window.clearInterval(progressTimerRef.current);
      }
    };
  }, []);

  const stopProgressTicker = () => {
    if (progressTimerRef.current) {
      window.clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
  };

  const runDecompose = async (rawUrl: string, samplePreset?: SampleFullBodyPreset) => {
    stopProgressTicker();
    setActiveSampleId(samplePreset?.id ?? null);
    setProcessing(true);
    setReviewStep('edit');
    setScanProgress(8);
    setScanStageIdx(0);
    setScanningSlotIdx(0);
    setDetectedCountHint(null);
    setErrorMsg(null);
    setDrafts([]);
    setActiveId(null);
    setResultMeta(null);
    setStatusNote('正在解析整身画面并准备调用视觉识别模型...');

    const startedAt = performance.now();

    // Smooth live progress ticker while waiting for vision detection
    progressTimerRef.current = window.setInterval(() => {
      setScanProgress((prev) => {
        if (prev >= 68) return prev;
        const step = prev < 26 ? 5 : prev < 52 ? 3 : 1.5;
        const next = Math.min(68, Number((prev + step).toFixed(1)));
        if (next >= 22) setScanStageIdx((s) => Math.max(s, 1));
        if (next >= 22 && next < 36) setScanningSlotIdx(0);
        else if (next >= 36 && next < 48) setScanningSlotIdx(1);
        else if (next >= 48 && next < 60) setScanningSlotIdx(2);
        else if (next >= 60) setScanningSlotIdx(3);
        return next;
      });
    }, 160);

    try {
      const prepared = await prepareImageForDecompose(rawUrl);
      setSourcePhotoUrl(prepared.dataUrl);
      setScanProgress((prev) => Math.max(prev, 26));
      setScanStageIdx(1);
      setStatusNote('AI 正在逐件定位全身照中的外套、内搭、下装与鞋履...');

      let detected: DecomposedGarmentItem[] | null = null;
      let usedOfflineSample = false;
      let durationMs: number | undefined;
      let serverErrorText: string | null = null;

      try {
        const controller = new AbortController();
        const timeoutMs = samplePreset ? 10000 : 24000;
        const abortTimer = window.setTimeout(() => controller.abort(), timeoutMs);
        try {
          const resp = await fetch('/api/wardrobe/decompose', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              imageBase64: prepared.dataUrl,
              mimeType: prepared.mimeType,
            }),
          });
          const payload = await resp.json();
          if (resp.ok && Array.isArray(payload.items) && payload.items.length > 0) {
            detected = payload.items as DecomposedGarmentItem[];
            durationMs = typeof payload.durationMs === 'number' ? payload.durationMs : undefined;
          } else {
            serverErrorText = payload.error || '未能从画面识别到有效单品，请更换照片重试。';
          }
        } finally {
          window.clearTimeout(abortTimer);
        }
      } catch (fetchErr) {
        serverErrorText =
          fetchErr instanceof DOMException && fetchErr.name === 'AbortError'
            ? '云端视觉识别响应超时，请稍后重试或更换较小尺寸照片。'
            : '网络连接失败，未能请求云端全身照拆衣接口。';
      }

      // Honest handling: never fake AI results on user-uploaded photos.
      // Only built-in roadshow sample photos offer clearly-labelled offline coordinates if cloud vision is unavailable.
      if (!detected && samplePreset) {
        usedOfflineSample = true;
        detected = samplePreset.offlineReferenceItems.map((item, idx) => ({
          ...item,
          tempId: `sample-${samplePreset.id}-${idx}`,
          selected: true,
        }));
      }

      stopProgressTicker();

      if (!detected) {
        setErrorMsg(serverErrorText || '未能识别出全身衣物，请换一张站姿完整、光线清晰的照片重试。');
        setStatusNote(null);
        setScanProgress(0);
        setProcessing(false);
        return;
      }

      // Stage 3: Client-side studio thumbnail cropping
      setDetectedCountHint(detected.length);
      setScanStageIdx(2);
      setScanProgress(76);
      setStatusNote(`已识别 ${detected.length} 件单品，正在端侧裁切 3:4 影棚缩略图...`);

      const cropped = await cropDecomposedGarments(prepared.dataUrl, detected, computePixelCropRect);

      // Stage 4: Final swatch polish & brief smooth completion beat so users observe progress finishing cleanly
      setScanStageIdx(3);
      setScanProgress(94);
      setStatusNote(`正在生成 ${cropped.length} 件单品主色卡与 256×256 织物贴图...`);

      const elapsed = performance.now() - startedAt;
      if (elapsed < 720) {
        await new Promise((resolve) => window.setTimeout(resolve, Math.round(720 - elapsed)));
      }

      setScanProgress(100);
      setDrafts(cropped);
      setActiveId(cropped[0]?.tempId ?? null);
      setResultMeta({
        source: usedOfflineSample ? 'offline-sample' : 'live-ai',
        durationMs,
      });
      setStatusNote(
        usedOfflineSample
          ? `当前未连接云端视觉服务，已载入该路演样片的本地标定坐标与端侧裁切（共 ${cropped.length} 件），核对后请进入缩略图确认步骤。`
          : `视觉拆衣完成（实测 ${((durationMs ?? 0) / 1000).toFixed(1)}s），已拆出 ${cropped.length} 件单品并提取 3D 织物贴图。`,
      );
    } catch (err) {
      stopProgressTicker();
      setErrorMsg(err instanceof Error ? err.message : '全身照拆衣处理失败，请重试。');
      setStatusNote(null);
      setScanProgress(0);
    } finally {
      stopProgressTicker();
      setProcessing(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await fileToDataUrl(file);
      await runDecompose(dataUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '读取图片失败，请重试。');
    }
    e.target.value = '';
  };

  const toggleDraftSelected = (tempId: string) => {
    setDrafts((prev) =>
      prev.map((item) => (item.tempId === tempId ? { ...item, selected: !item.selected } : item)),
    );
  };

  const updateDraftField = <K extends keyof DecomposedGarmentItem>(
    tempId: string,
    key: K,
    value: DecomposedGarmentItem[K],
  ) => {
    setDrafts((prev) =>
      prev.map((item) => (item.tempId === tempId ? { ...item, [key]: value } : item)),
    );
  };

  const handleProceedToConfirm = () => {
    if (selectedCount === 0) {
      setErrorMsg('请至少勾选 1 件名称完整的单品后再进入缩略图预览确认。');
      return;
    }
    setErrorMsg(null);
    setReviewStep('confirm');
  };

  const handleConfirmBatch = (tryOnImmediately: boolean) => {
    const garments = convertDraftsToGarments(drafts);
    if (garments.length === 0) {
      setErrorMsg('请至少勾选 1 件名称完整的单品后再入柜。');
      return;
    }
    onBatchSave(garments, tryOnImmediately);
  };

  const activeScanCue = SCAN_SLOT_CUES[scanningSlotIdx];

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-6 p-5 sm:p-6">
      {/* Left Column: Full-Body OOTD Photo + Live Scan Beam / Interactive Precision Bounding Boxes */}
      <div className="md:col-span-5 flex flex-col gap-4">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
          className="sr-only"
          id="fullbody-decompose-upload"
        />

        {sourcePhotoUrl ? (
          <div className="relative aspect-[3/4] rounded-lg overflow-hidden border border-[#DDDAD2] bg-[#ECEAE4]">
            <img
              src={sourcePhotoUrl}
              alt="待拆解全身穿搭照"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain bg-[#ECEAE4]"
            />

            {/* Precision Architectural Bounding Box Overlay */}
            {drafts.length > 0 && !processing && (
              <div className="absolute inset-0 pointer-events-none" aria-label="识别出的单品区域框">
                {drafts.map((item, idx) => {
                  const isFocused = activeId === item.tempId;
                  const topPct = item.box.ymin / 10;
                  const leftPct = item.box.xmin / 10;
                  const heightPct = (item.box.ymax - item.box.ymin) / 10;
                  const widthPct = (item.box.xmax - item.box.xmin) / 10;

                  return (
                    <button
                      key={item.tempId}
                      type="button"
                      onClick={() => setActiveId(item.tempId)}
                      onMouseEnter={() => setActiveId(item.tempId)}
                      aria-label={`查看拆出单品 ${idx + 1}：${item.name}`}
                      style={{
                        top: `${topPct}%`,
                        left: `${leftPct}%`,
                        width: `${widthPct}%`,
                        height: `${heightPct}%`,
                      }}
                      className={`pointer-events-auto absolute transition-all duration-200 cursor-pointer rounded-sm ${
                        !item.selected
                          ? 'border border-dashed border-white/50 bg-black/25 opacity-45'
                          : isFocused
                            ? 'border-2 border-[#8A6D3B] bg-[#8A6D3B]/10 shadow-sm z-20'
                            : 'border border-[#FAF9F6]/85 bg-transparent hover:border-[#8A6D3B] z-10'
                      }`}
                    >
                      <span
                        className={`absolute px-1.5 py-0.5 text-[10px] font-mono-num font-semibold rounded-xs whitespace-nowrap ${
                          item.category === 'top'
                            ? '-top-2.5 right-1'
                            : item.category === 'shoes'
                              ? '-bottom-2.5 left-1'
                              : '-top-2.5 left-1'
                        } ${
                          isFocused
                            ? 'bg-[#8A6D3B] text-[#FAF9F6]'
                            : 'bg-[#18181B]/90 text-[#F4F4F2]'
                        }`}
                      >
                        0{idx + 1} · {CATEGORY_LABELS[item.category].slice(0, 2)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Animated Optical Scan Line + Live Zone Reticle while AI unpacks each garment */}
            {processing && (
              <div
                className="absolute inset-0 bg-[#141417]/38 overflow-hidden"
                data-testid="decompose-photo-scanner"
              >
                {/* Sweeping Champagne-Gold Optical Scan Beam */}
                <div className="atelier-scan-beam absolute inset-x-0 top-0 h-16 pointer-events-none">
                  <div className="w-full h-full bg-gradient-to-b from-transparent via-[#DFC28C]/32 to-transparent" />
                  <div className="absolute inset-x-3 top-1/2 h-[2px] bg-[#E8C98F] shadow-[0_0_12px_rgba(232,201,143,0.85)]" />
                </div>

                {/* Live Active Garment Slot Reticle */}
                <div
                  style={{ top: activeScanCue.topPct }}
                  className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 transition-all duration-300 pointer-events-none"
                >
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#18181B]/92 border border-[#DFC28C]/60 text-[#FAF7F0] text-[11px] font-medium shadow-md whitespace-nowrap">
                    <ScanLine className="w-3.5 h-3.5 text-[#DFC28C]" />
                    <span>正在扫描：{activeScanCue.label}</span>
                  </div>
                </div>

                {/* Bottom Compact Live Progress Readout on Photo */}
                <div className="absolute inset-x-3 bottom-3 px-3 py-2 rounded-md bg-[#18181B]/90 border border-white/15 text-[#FAF9F6]">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#DFC28C]" />
                      <span>{DECOMPOSE_SCAN_STAGES[scanStageIdx]?.title}</span>
                    </span>
                    <span className="font-mono-num text-[#DFC28C]">
                      {Math.round(scanProgress)}%
                    </span>
                  </div>
                </div>
              </div>
            )}

            {!processing && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute bottom-3 right-3 z-30 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#FAF9F6]/95 border border-[#D8D5CD] text-[#161618] hover:bg-white transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>更换全身照</span>
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            disabled={processing}
            onClick={() => fileInputRef.current?.click()}
            className="aspect-[3/4] rounded-lg border border-dashed border-[#C7C3B8] bg-[#F2F1EC] hover:bg-[#EAE8E1] transition-colors flex flex-col items-center justify-center p-6 text-center cursor-pointer disabled:opacity-50"
          >
            <div className="w-11 h-11 rounded-full bg-white border border-[#E0DDD5] flex items-center justify-center text-[#18181B]">
              <Upload className="w-5 h-5" />
            </div>
            <p className="mt-4 text-sm font-semibold text-[#161618]">
              上传一张全身穿搭照（OOTD）
            </p>
            <p className="mt-1.5 text-xs text-[#686660] leading-relaxed max-w-[230px]">
              一次自动拆出外套、内搭、下装与鞋履，支持缩略图逐件确认后批量入柜
            </p>
          </button>
        )}

        {/* Built-in Roadshow Full-Body Sample Presets */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-medium text-[#5A5955]">
              或一键载入路演全身实拍样片（{SAMPLE_FULLBODY_PRESETS.length} 套）
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2 max-h-[212px] overflow-y-auto atelier-scroll pr-1">
            {SAMPLE_FULLBODY_PRESETS.map((preset) => {
              const isSelected = activeSampleId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={processing}
                  onClick={() => runDecompose(preset.imageUrl, preset)}
                  className={`flex items-center gap-3 p-2 text-left rounded-lg border transition-colors cursor-pointer disabled:opacity-50 ${
                    isSelected
                      ? 'border-[#18181B] bg-[#F5F2EB] ring-1 ring-[#18181B]/20'
                      : 'border-[#E3E0D8] bg-white hover:border-[#18181B]'
                  }`}
                >
                  <img
                    src={preset.imageUrl}
                    alt={preset.title}
                    referrerPolicy="no-referrer"
                    className="w-10 h-13 rounded object-cover object-top border border-[#E5E2DA] shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#161618] truncate">{preset.title}</p>
                      <span className="text-[10px] font-medium text-[#8A6D3B] shrink-0">
                        {preset.tag}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#6E6C66] truncate mt-0.5">{preset.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right Column: Live AI Progress Panel -> Step 1 Edit Checklist -> Step 2 Thumbnail Preview Confirmation */}
      <div className="md:col-span-7 flex flex-col justify-between gap-4">
        <div className="space-y-3.5">
          {/* Dynamic Multi-Stage Progress Bar Panel during AI Recognition */}
          {processing && (
            <div
              data-testid="decompose-progress-panel"
              className="p-4 rounded-xl border border-[#DFDCD2] bg-white space-y-3.5 shadow-xs"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Loader2 className="w-4 h-4 animate-spin text-[#8A6D3B] shrink-0" />
                  <p className="text-xs font-semibold text-[#161618] truncate">
                    {statusNote || 'AI 正在逐件识别全身穿搭单品...'}
                  </p>
                </div>
                <span className="text-xs font-mono-num font-semibold text-[#8A6D3B] shrink-0">
                  {Math.round(scanProgress)}%
                </span>
              </div>

              {/* Animated Progress Track */}
              <div
                role="progressbar"
                aria-label="全身照拆衣识别进度"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(scanProgress)}
                className="relative h-2 w-full rounded-full bg-[#ECEAE2] overflow-hidden"
              >
                <div
                  style={{ width: `${Math.max(6, Math.min(100, scanProgress))}%` }}
                  className="relative h-full rounded-full bg-gradient-to-r from-[#18181B] via-[#594930] to-[#9E7D47] transition-[width] duration-200 ease-out overflow-hidden"
                >
                  <span className="atelier-progress-sheen absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/40 to-transparent" />
                </div>
              </div>

              {/* Per-Garment Layer Live Detection Strip */}
              <div className="grid grid-cols-4 gap-1.5">
                {SCAN_SLOT_CUES.map((slot, idx) => {
                  const isDone = scanStageIdx >= 2 || (scanStageIdx === 1 && idx < scanningSlotIdx);
                  const isActive = scanStageIdx === 1 && idx === scanningSlotIdx;
                  return (
                    <div
                      key={slot.key}
                      className={`px-2 py-1.5 rounded-md border text-[11px] flex items-center justify-between transition-colors ${
                        isDone
                          ? 'border-[#D7CCB6] bg-[#FAF6EE] text-[#5E4A28]'
                          : isActive
                            ? 'border-[#18181B] bg-[#18181B] text-[#FAF9F6]'
                            : 'border-[#EAE7DF] bg-[#FAF9F6] text-[#84817A]'
                      }`}
                    >
                      <span className="truncate font-medium">{slot.label}</span>
                      {isDone ? (
                        <Check className="w-3 h-3 shrink-0 text-[#8A6D3B]" />
                      ) : isActive ? (
                        <Loader2 className="w-3 h-3 shrink-0 animate-spin text-[#DFC28C]" />
                      ) : (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#CFCBC1] shrink-0" />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* 4-Stage Pipeline Timeline */}
              <div className="space-y-1.5 pt-1 border-t border-[#F0EDE5]">
                {DECOMPOSE_SCAN_STAGES.map((stage, idx) => {
                  const completed = idx < scanStageIdx;
                  const active = idx === scanStageIdx;
                  return (
                    <div
                      key={stage.id}
                      className={`flex items-center justify-between gap-2 text-[11px] ${
                        completed
                          ? 'text-[#3F3E3B]'
                          : active
                            ? 'text-[#161618] font-medium'
                            : 'text-[#9B9890]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <span
                          className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-mono-num shrink-0 ${
                            completed
                              ? 'bg-[#8A6D3B] text-white'
                              : active
                                ? 'bg-[#18181B] text-white'
                                : 'bg-[#EAE7DF] text-[#7D7A72]'
                          }`}
                        >
                          {completed ? <Check className="w-2.5 h-2.5" /> : idx + 1}
                        </span>
                        <span className="truncate">{stage.title}</span>
                      </span>
                      <span className="text-[10px] opacity-75 shrink-0">
                        {completed
                          ? '已完成'
                          : active
                            ? detectedCountHint && idx >= 2
                              ? `处理 ${detectedCountHint} 件中`
                              : '进行中'
                            : '待执行'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 2-Step Stepper Header once garments are unpacked */}
          {!processing && drafts.length > 0 && (
            <div
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F1EFE9] border border-[#E2DFD7]"
              role="tablist"
              aria-label="拆衣确认步骤"
            >
              <button
                type="button"
                role="tab"
                aria-selected={reviewStep === 'edit'}
                onClick={() => setReviewStep('edit')}
                className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  reviewStep === 'edit'
                    ? 'bg-white text-[#161618] shadow-xs'
                    : 'text-[#686660] hover:text-[#161618]'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-[#18181B] text-white text-[10px] font-mono-num inline-flex items-center justify-center">
                  1
                </span>
                <span>拆衣校验与编辑（{drafts.length}）</span>
              </button>
              <ArrowRight className="w-3.5 h-3.5 text-[#9B9890] shrink-0" />
              <button
                type="button"
                role="tab"
                aria-selected={reviewStep === 'confirm'}
                disabled={selectedCount === 0}
                onClick={handleProceedToConfirm}
                className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:opacity-45 ${
                  reviewStep === 'confirm'
                    ? 'bg-white text-[#161618] shadow-xs'
                    : 'text-[#686660] hover:text-[#161618]'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full text-[10px] font-mono-num inline-flex items-center justify-center ${
                    reviewStep === 'confirm'
                      ? 'bg-[#8A6D3B] text-white'
                      : 'bg-[#D7D4CB] text-[#4E4C47]'
                  }`}
                >
                  2
                </span>
                <span>缩略图预览确认（{selectedCount}）</span>
              </button>
            </div>
          )}

          {!processing && statusNote && reviewStep === 'edit' && (
            <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-lg bg-[#EFECE4] text-xs text-[#2D2C29]">
              <Sparkles className="w-4 h-4 shrink-0 text-[#8A6D3B] mt-0.5" />
              <div className="space-y-0.5">
                <p>{statusNote}</p>
                {resultMeta && (
                  <p className="text-[11px] font-mono-num text-[#6E6C66]">
                    {resultMeta.source === 'live-ai'
                      ? `引擎：多模态视觉定位 · 端侧 Canvas 裁切`
                      : `模式：本地样片参考标定 · 端侧 Canvas 裁切`}
                  </p>
                )}
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg bg-[#FBECEB] border border-[#EBC7C4] text-xs text-[#8C2B23]"
            >
              {errorMsg}
            </div>
          )}

          {drafts.length === 0 && !processing ? (
            <div className="p-6 rounded-lg border border-dashed border-[#D6D3CB] bg-white text-center space-y-2">
              <Layers className="w-6 h-6 mx-auto text-[#8A6D3B]" />
              <p className="text-sm font-semibold text-[#161618]">
                一张全身照，10 秒完成整套冷启动入柜
              </p>
              <p className="text-xs text-[#686660] leading-relaxed max-w-md mx-auto">
                点击左侧上传镜前全身照，或任选下方「新中式华裳混搭 / 秋冬通勤」路演样片。AI 逐件识别后可编辑品类名称，并在缩略图确认页核对每张裁切效果后一键入柜。
              </p>
            </div>
          ) : !processing && reviewStep === 'confirm' ? (
            /* Step 2: Dedicated Studio Thumbnail Preview Confirmation Grid */
            <div data-testid="decompose-confirm-step" className="space-y-3">
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-[#FAF6EE] border border-[#E4D9C5]">
                <div className="flex items-center gap-2 text-xs text-[#3D3424]">
                  <Eye className="w-4 h-4 text-[#8A6D3B] shrink-0" />
                  <span>
                    请确认以下 <strong>{selectedCount}</strong> 件单品的裁切缩略图与织物采样，点击卡片可对照左侧原图框位
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 max-h-[468px] overflow-y-auto atelier-scroll pr-1">
                {drafts.map((item, idx) => {
                  const isFocused = activeId === item.tempId;
                  const storage = getDefaultStorageZone({
                    category: item.category,
                    sourceModule: /马面|盘扣|旗袍|云锦|提花|华裳|中式/.test(item.name)
                      ? 'huashang'
                      : 'yixu',
                  });
                  return (
                    <div
                      key={item.tempId}
                      onMouseEnter={() => setActiveId(item.tempId)}
                      onClick={() => setActiveId(item.tempId)}
                      data-testid={`confirm-thumb-card-${idx}`}
                      className={`group rounded-lg border overflow-hidden bg-white transition-all cursor-pointer ${
                        !item.selected
                          ? 'border-[#E5E2DA] opacity-45'
                          : isFocused
                            ? 'border-[#8A6D3B] ring-1 ring-[#8A6D3B]/45 shadow-xs'
                            : 'border-[#E2DFD7] hover:border-[#9E998E]'
                      }`}
                    >
                      {/* High-Clarity 3:4 Studio Cropped Thumbnail */}
                      <div className="relative aspect-[4/3] bg-[#EFECE5] overflow-hidden border-b border-[#ECE9E1]">
                        {item.croppedPreviewUrl ? (
                          <img
                            src={item.croppedPreviewUrl}
                            alt={`${item.name} 裁切缩略图预览`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain p-1.5"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[11px] text-[#8E8B83]">
                            暂无预览
                          </div>
                        )}

                        <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-[#18181B]/88 text-[#FAF9F6] text-[10px] font-mono-num font-medium">
                          0{idx + 1} · {CATEGORY_LABELS[item.category].slice(0, 2)}
                        </span>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleDraftSelected(item.tempId);
                          }}
                          aria-label={item.selected ? `从入柜清单移除 ${item.name}` : `重新勾选 ${item.name}`}
                          aria-pressed={item.selected}
                          className={`absolute top-2 right-2 px-2 py-0.5 rounded text-[10px] font-medium border transition-colors cursor-pointer ${
                            item.selected
                              ? 'bg-[#18181B] border-[#18181B] text-white'
                              : 'bg-white/95 border-[#C7C3B8] text-[#5A5955]'
                          }`}
                        >
                          {item.selected ? '已确认' : '已取消'}
                        </button>

                        {/* Extracted Seamless Swatch Badge */}
                        {item.swatchDataUrl && (
                          <div className="absolute bottom-2 right-2 flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/94 border border-[#DDDAD2]">
                            <img
                              src={item.swatchDataUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-3.5 h-3.5 rounded-full object-cover border border-black/15"
                            />
                            <span className="text-[10px] font-mono-num text-[#3F3E3B]">
                              {item.primaryColor}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Concise Confirmed Card Caption */}
                      <div className="p-2.5 space-y-1">
                        <p className="text-xs font-semibold text-[#161618] truncate">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-[#686660] truncate">
                          {FABRIC_LABELS[item.fabric]} · {item.season} · {storage}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : !processing ? (
            /* Step 1: Interactive Batch Checklist with Inline Editing */
            <div className="space-y-2.5 max-h-[385px] overflow-y-auto atelier-scroll pr-1">
              {drafts.map((item, idx) => {
                const isFocused = activeId === item.tempId;
                return (
                  <div
                    key={item.tempId}
                    onMouseEnter={() => setActiveId(item.tempId)}
                    onClick={() => setActiveId(item.tempId)}
                    className={`p-3 rounded-lg border transition-colors bg-white ${
                      isFocused
                        ? 'border-[#8A6D3B] ring-1 ring-[#8A6D3B]/40'
                        : 'border-[#E5E2DA] hover:border-[#B6B1A6]'
                    } ${!item.selected ? 'opacity-55' : ''}`}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleDraftSelected(item.tempId);
                        }}
                        aria-label={item.selected ? `取消勾选 ${item.name}` : `勾选 ${item.name}`}
                        aria-pressed={item.selected}
                        className={`mt-1 w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                          item.selected
                            ? 'bg-[#18181B] border-[#18181B] text-white'
                            : 'bg-white border-[#C7C3B8] text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>

                      {/* Client-cropped Studio Thumbnail + Fabric Swatch */}
                      <div className="relative w-14 h-18 rounded-md overflow-hidden border border-[#E5E2DA] bg-[#F2F0EB] shrink-0">
                        {item.croppedPreviewUrl && (
                          <img
                            src={item.croppedPreviewUrl}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        )}
                        {item.swatchDataUrl && (
                          <img
                            src={item.swatchDataUrl}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="absolute bottom-1 right-1 w-4 h-4 rounded-full border border-white object-cover"
                          />
                        )}
                      </div>

                      {/* Editable Garment Metadata */}
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-mono-num font-semibold text-[#8A6D3B] shrink-0">
                            0{idx + 1}
                          </span>
                          <input
                            type="text"
                            aria-label={`编辑第 ${idx + 1} 件单品名称`}
                            value={item.name}
                            onChange={(e) => updateDraftField(item.tempId, 'name', e.target.value)}
                            className="flex-1 min-w-0 px-2 py-1 text-xs font-semibold text-[#161618] bg-[#FAF9F6] border border-[#E2DFD7] rounded focus:outline-none focus:border-[#18181B]"
                          />
                          <select
                            aria-label={`选择第 ${idx + 1} 件单品品类`}
                            value={item.category}
                            onChange={(e) =>
                              updateDraftField(
                                item.tempId,
                                'category',
                                e.target.value as GarmentCategory,
                              )
                            }
                            className="px-2 py-1 text-[11px] text-[#3F3E3B] bg-[#FAF9F6] border border-[#E2DFD7] rounded focus:outline-none focus:border-[#18181B]"
                          >
                            {CATEGORY_OPTIONS.map((cat) => (
                              <option key={cat} value={cat}>
                                {CATEGORY_LABELS[cat].slice(0, 2)}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-[#686660]">
                          <span className="inline-flex items-center gap-1">
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/15"
                              style={{ backgroundColor: item.primaryColor }}
                            />
                            <span className="font-mono-num">{item.primaryColor}</span>
                          </span>
                          <span>·</span>
                          <span>{FABRIC_LABELS[item.fabric]}</span>
                          <span>·</span>
                          <span>{item.season}</span>
                          <span>·</span>
                          <span className="font-mono-num">保暖 {item.warmthLevel}/5</span>
                        </div>
                        <p className="text-[11px] text-[#7A7770] truncate">{item.styleNote}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* Batch Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-4 border-t border-[#E5E3DC]">
          <p className="text-[11px] text-[#6E6C66]">
            {drafts.length > 0
              ? reviewStep === 'confirm'
                ? `缩略图确认无误后，${selectedCount} 件单品将立即加入衣橱并参与今日推荐`
                : `已勾选 ${selectedCount} / ${drafts.length} 件，下一步将展示裁切缩略图预览确认`
              : '隐私提示：全身照仅用于本次单品识别，服务端不落盘留存'}
          </p>
          <div className="flex items-center gap-2">
            {reviewStep === 'confirm' && drafts.length > 0 ? (
              <>
                <button
                  type="button"
                  onClick={() => setReviewStep('edit')}
                  className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium text-[#5A5955] hover:text-[#161618] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>返回修改</span>
                </button>
                <button
                  type="button"
                  disabled={processing || selectedCount === 0}
                  onClick={() => handleConfirmBatch(false)}
                  className="px-4 py-2 text-xs font-medium text-[#18181B] border border-[#18181B] hover:bg-black/5 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40"
                >
                  确认批量入柜（{selectedCount} 件）
                </button>
                <button
                  type="button"
                  disabled={processing || selectedCount === 0}
                  onClick={() => handleConfirmBatch(true)}
                  className="px-4 py-2 text-xs font-medium text-[#F4F4F2] bg-[#18181B] hover:bg-[#2E2E33] rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40"
                >
                  确认入柜并上身试穿
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onCancel}
                  className="px-3.5 py-2 text-xs font-medium text-[#5A5955] hover:text-[#161618] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={processing || selectedCount === 0}
                  onClick={handleProceedToConfirm}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#F4F4F2] bg-[#18181B] hover:bg-[#2E2E33] rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40"
                >
                  <span>下一步：缩略图预览确认（{selectedCount} 件）</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
