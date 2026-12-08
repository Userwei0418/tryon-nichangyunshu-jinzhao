import { useRef, useState } from 'react';
import { Check, Layers, Loader2, RefreshCw, Sparkles, Upload } from 'lucide-react';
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
import { CATEGORY_LABELS, FABRIC_LABELS } from '../utils/wardrobeLogic';

interface DecomposeGarmentsTabProps {
  onBatchSave: (garments: Garment[], tryOnImmediately: boolean) => void;
  onCancel: () => void;
}

const CATEGORY_OPTIONS: GarmentCategory[] = ['outerwear', 'top', 'bottom', 'dress', 'shoes'];

export function DecomposeGarmentsTab({ onBatchSave, onCancel }: DecomposeGarmentsTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [sourcePhotoUrl, setSourcePhotoUrl] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resultMeta, setResultMeta] = useState<{
    source: 'live-ai' | 'offline-sample';
    durationMs?: number;
  } | null>(null);
  const [drafts, setDrafts] = useState<DecomposedGarmentItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeSampleId, setActiveSampleId] = useState<string | null>(null);

  const selectedCount = drafts.filter((d) => d.selected && d.name.trim().length > 0).length;

  const runDecompose = async (rawUrl: string, samplePreset?: SampleFullBodyPreset) => {
    setActiveSampleId(samplePreset?.id ?? null);
    setProcessing(true);
    setErrorMsg(null);
    setDrafts([]);
    setActiveId(null);
    setResultMeta(null);
    setStatusNote('正在压缩整身画面并调用多模态视觉模型定位每件单品...');

    try {
      const prepared = await prepareImageForDecompose(rawUrl);
      setSourcePhotoUrl(prepared.dataUrl);

      let detected: DecomposedGarmentItem[] | null = null;
      let usedOfflineSample = false;
      let durationMs: number | undefined;
      let serverErrorText: string | null = null;

      try {
        const resp = await fetch('/api/wardrobe/decompose', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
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
      } catch {
        serverErrorText = '网络连接失败，未能请求云端全身照拆衣接口。';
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

      if (!detected) {
        setErrorMsg(serverErrorText || '未能识别出全身衣物，请换一张站姿完整、光线清晰的照片重试。');
        setStatusNote(null);
        setProcessing(false);
        return;
      }

      setStatusNote(`已定位 ${detected.length} 件单品，正在端侧 Canvas 裁切影棚图与无缝织物贴图...`);
      const cropped = await cropDecomposedGarments(prepared.dataUrl, detected, computePixelCropRect);
      setDrafts(cropped);
      setActiveId(cropped[0]?.tempId ?? null);
      setResultMeta({
        source: usedOfflineSample ? 'offline-sample' : 'live-ai',
        durationMs,
      });
      setStatusNote(
        usedOfflineSample
          ? `当前未连接云端视觉服务，已载入该路演样片的本地标定坐标与端侧裁切（共 ${cropped.length} 件），可直接体验批量入柜。`
          : `Gemini 视觉拆衣完成（实测 ${((durationMs ?? 0) / 1000).toFixed(1)}s），已拆出 ${cropped.length} 件单品并提取 3D 织物贴图。`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '全身照拆衣处理失败，请重试。');
      setStatusNote(null);
    } finally {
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

  const handleConfirmBatch = (tryOnImmediately: boolean) => {
    const garments = convertDraftsToGarments(drafts);
    if (garments.length === 0) {
      setErrorMsg('请至少勾选 1 件名称完整的单品后再入柜。');
      return;
    }
    onBatchSave(garments, tryOnImmediately);
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-6 p-5 sm:p-6">
      {/* Left Column: Full-Body OOTD Photo + Interactive Precision Bounding Boxes */}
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
            {drafts.length > 0 && (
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

            {processing && (
              <div className="absolute inset-0 bg-[#18181B]/35 flex flex-col items-center justify-center gap-2 text-[#FAF9F6]">
                <Loader2 className="w-6 h-6 animate-spin" />
                <span className="text-xs font-medium tracking-wide">正在识别全身穿搭单品...</span>
              </div>
            )}

            <button
              type="button"
              disabled={processing}
              onClick={() => fileInputRef.current?.click()}
              className="absolute bottom-3 right-3 z-30 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#FAF9F6]/95 border border-[#D8D5CD] text-[#161618] hover:bg-white transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>更换全身照</span>
            </button>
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
              一次自动拆出外套、内搭、下装与鞋履，并同步裁切影棚单品图与 3D 织物贴图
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

      {/* Right Column: Interactive Batch Checklist of Decomposed Garments */}
      <div className="md:col-span-7 flex flex-col justify-between gap-4">
        <div className="space-y-3.5">
          {processing && (
            <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-[#EFECE4] text-xs text-[#161618]">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{statusNote || '正在识别全身单品...'}</span>
            </div>
          )}

          {!processing && statusNote && (
            <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-lg bg-[#EFECE4] text-xs text-[#2D2C29]">
              <Sparkles className="w-4 h-4 shrink-0 text-[#8A6D3B] mt-0.5" />
              <div className="space-y-0.5">
                <p>{statusNote}</p>
                {resultMeta && (
                  <p className="text-[11px] font-mono-num text-[#6E6C66]">
                    {resultMeta.source === 'live-ai'
                      ? `引擎：Gemini 视觉定位 · 端侧 Canvas 裁切`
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
                点击左侧上传镜前全身照，或任选下方「新中式华裳混搭 / 秋冬通勤」路演样片。识别后可逐件改名、调品类或取消勾选，再一键批量存入个人衣橱。
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[430px] overflow-y-auto atelier-scroll pr-1">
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
          )}
        </div>

        {/* Batch Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-4 border-t border-[#E5E3DC]">
          <p className="text-[11px] text-[#6E6C66]">
            {drafts.length > 0
              ? `已勾选 ${selectedCount} / ${drafts.length} 件，入柜后立即可参与今日推荐与试衣`
              : '隐私提示：全身照仅用于本次单品识别，服务端不落盘留存'}
          </p>
          <div className="flex items-center gap-2">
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
              onClick={() => handleConfirmBatch(false)}
              className="px-4 py-2 text-xs font-medium text-[#18181B] border border-[#18181B] hover:bg-black/5 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40"
            >
              批量入柜（{selectedCount} 件）
            </button>
            <button
              type="button"
              disabled={processing || selectedCount === 0}
              onClick={() => handleConfirmBatch(true)}
              className="px-4 py-2 text-xs font-medium text-[#F4F4F2] bg-[#18181B] hover:bg-[#2E2E33] rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40"
            >
              入柜并上身试穿
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
