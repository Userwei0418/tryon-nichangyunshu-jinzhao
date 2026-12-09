import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, ScanLine, Upload, X } from 'lucide-react';
import type {
  FabricType,
  Garment,
  GarmentCategory,
  GarmentSilhouette,
  OccasionId,
  SeasonTag,
  StorageZone,
} from '../types/wardrobe';
import {
  buildSampleGarmentDataUrl,
  fileToDataUrl,
  processGarmentPhoto,
  SAMPLE_SCAN_PRESETS,
  type SampleScanPreset,
} from '../utils/fabricScanner';
import { CATEGORY_LABELS, FABRIC_LABELS } from '../utils/wardrobeLogic';
import {
  getDefaultStorageZone,
  getDefaultWashThreshold,
  OCCASION_META,
  STORAGE_ZONES,
} from '../utils/dailyEngine';
import { GarmentVisual } from './GarmentVisual';
import { DecomposeGarmentsTab } from './DecomposeGarmentsTab';

export type ScannerModalMode = 'scan' | 'manual' | 'decompose';

interface GarmentScannerModalProps {
  open: boolean;
  initialMode?: ScannerModalMode;
  onClose: () => void;
  onSaveGarment: (garment: Garment, wearImmediately: boolean) => void;
  onBatchSaveGarments?: (garments: Garment[], wearImmediately: boolean) => void;
}

const SILHOUETTE_OPTIONS: Array<{
  value: GarmentSilhouette;
  label: string;
  category: GarmentCategory;
}> = [
  { value: 'knit', label: '针织高领/毛衣', category: 'top' },
  { value: 'shirt', label: '长袖衬衫', category: 'top' },
  { value: 'tee', label: '极简短袖 T 恤', category: 'top' },
  { value: 'coat', label: '中长款大衣/风衣', category: 'outerwear' },
  { value: 'blazer', label: '建筑廓形西装', category: 'outerwear' },
  { value: 'jacket', label: '高腰短款夹克', category: 'outerwear' },
  { value: 'wide-pants', label: '高腰阔腿长裤', category: 'bottom' },
  { value: 'trousers', label: '直筒西装裤', category: 'bottom' },
  { value: 'skirt', label: '百褶中长半裙', category: 'bottom' },
  { value: 'dress', label: '直筒长款连衣裙', category: 'dress' },
  { value: 'boots', label: '切尔西短靴', category: 'shoes' },
  { value: 'loafers', label: '经典乐福鞋', category: 'shoes' },
];

const QUICK_COLOR_SWATCHES = [
  { label: '象牙白', hex: '#EFEAE0', accent: '#CFC8BA' },
  { label: '暖驼', hex: '#B88F63', accent: '#6B4D30' },
  { label: '炭灰', hex: '#3B3D42', accent: '#1E1F22' },
  { label: '深靛蓝', hex: '#212D44', accent: '#121926' },
  { label: '燕麦灰', hex: '#B8B2A6', accent: '#7C766C' },
  { label: '鼠尾草', hex: '#8A927E', accent: '#5D6552' },
  { label: '深咖', hex: '#3D2B24', accent: '#1E1410' },
  { label: '曜石黑', hex: '#1B1C1F', accent: '#3B3C42' },
];

const OCCASION_LIST: OccasionId[] = ['commute', 'meeting', 'casual', 'date', 'neo-chinese'];

export function GarmentScannerModal({
  open,
  initialMode = 'manual',
  onClose,
  onSaveGarment,
  onBatchSaveGarments,
}: GarmentScannerModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [mode, setMode] = useState<ScannerModalMode>(initialMode);
  const [scanning, setScanning] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [batchAddedCount, setBatchAddedCount] = useState(0);

  // Scanned asset state
  const [studioPreviewUrl, setStudioPreviewUrl] = useState<string | null>(null);
  const [swatchDataUrl, setSwatchDataUrl] = useState<string | null>(null);

  // Editable garment metadata
  const [name, setName] = useState('');
  const [category, setCategory] = useState<GarmentCategory>('top');
  const [silhouette, setSilhouette] = useState<GarmentSilhouette>('knit');
  const [fabric, setFabric] = useState<FabricType>('knit');
  const [primaryColor, setPrimaryColor] = useState('#EFEAE0');
  const [accentColor, setAccentColor] = useState('#CFC8BA');
  const [season, setSeason] = useState<SeasonTag>('春秋');
  const [warmthLevel, setWarmthLevel] = useState<1 | 2 | 3 | 4 | 5>(3);
  const [storageLocation, setStorageLocation] = useState<StorageZone>('折叠抽屉');
  const [priceText, setPriceText] = useState('');
  const [occasions, setOccasions] = useState<OccasionId[]>(['commute', 'casual']);
  const [styleNote, setStyleNote] = useState('');

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setBatchAddedCount(0);
    }
  }, [open, initialMode]);

  if (!open) return null;

  const resetFieldsForNext = (nextCategory: GarmentCategory = category) => {
    setStudioPreviewUrl(null);
    setSwatchDataUrl(null);
    setName('');
    setPriceText('');
    setStyleNote('');
    setErrorMessage(null);
    setCategory(nextCategory);
    const matching = SILHOUETTE_OPTIONS.find((s) => s.category === nextCategory);
    if (matching) setSilhouette(matching.value);
    setStorageLocation(getDefaultStorageZone({ category: nextCategory, sourceModule: 'yixu' }));
  };

  const handleClose = () => {
    resetFieldsForNext('top');
    setStatusMessage(null);
    onClose();
  };

  const handleCategoryChange = (nextCategory: GarmentCategory) => {
    setCategory(nextCategory);
    const matching = SILHOUETTE_OPTIONS.find((s) => s.category === nextCategory);
    if (matching) {
      setSilhouette(matching.value);
    }
    setStorageLocation(getDefaultStorageZone({ category: nextCategory, sourceModule: 'yixu' }));
    if (nextCategory === 'outerwear') setWarmthLevel(4);
    else if (nextCategory === 'top') setWarmthLevel(3);
    else if (nextCategory === 'bottom') setWarmthLevel(3);
  };

  const toggleOccasion = (id: OccasionId) => {
    setOccasions((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const runPhotoScan = async (dataUrl: string, skipAiPreset?: SampleScanPreset) => {
    setScanning(true);
    setErrorMessage(null);
    setStatusMessage('正在剥离杂乱背景并提取无缝 3D 面料纹理...');

    try {
      const localScan = await processGarmentPhoto(dataUrl);
      setStudioPreviewUrl(localScan.studioPreviewUrl);
      setSwatchDataUrl(localScan.swatchDataUrl);
      setPrimaryColor(skipAiPreset?.primaryColor ?? localScan.primaryColor);
      setAccentColor(skipAiPreset?.accentColor ?? localScan.accentColor);

      if (skipAiPreset) {
        setName(skipAiPreset.name);
        handleCategoryChange(skipAiPreset.category);
        setSilhouette(skipAiPreset.silhouette);
        setFabric(skipAiPreset.fabric);
        setSeason(skipAiPreset.season);
        setStyleNote(skipAiPreset.styleNote);
        setStatusMessage('扫描完成：已提取棚拍净底图与 3D 织物贴图，可直接入柜并参与今日推荐。');
        setScanning(false);
        return;
      }

      setStatusMessage('已完成画布净底与面料提取，正在请求 AI 识别品类与版型...');
      try {
        const resp = await fetch('/api/wardrobe/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: localScan.rawBase64,
            mimeType: localScan.mimeType,
          }),
        });
        const payload = await resp.json();
        if (resp.ok && payload.analysis) {
          const a = payload.analysis;
          if (a.name) setName(String(a.name));
          if (['top', 'outerwear', 'bottom', 'dress', 'shoes'].includes(a.category)) {
            handleCategoryChange(a.category as GarmentCategory);
          }
          if (SILHOUETTE_OPTIONS.some((s) => s.value === a.silhouette)) {
            setSilhouette(a.silhouette as GarmentSilhouette);
          }
          if (['wool', 'knit', 'denim', 'silk', 'cotton', 'leather'].includes(a.fabric)) {
            setFabric(a.fabric as FabricType);
          }
          if (typeof a.primaryColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(a.primaryColor)) {
            setPrimaryColor(a.primaryColor);
          }
          if (typeof a.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(a.accentColor)) {
            setAccentColor(a.accentColor);
          }
          if (['四季', '春秋', '夏季', '冬季'].includes(a.season)) {
            setSeason(a.season as SeasonTag);
          }
          if (a.styleNote) setStyleNote(String(a.styleNote));
          setStatusMessage('AI 识别与织物提取已完成，确认信息即可入柜。');
        } else {
          setName((prev) => prev || '我的实拍扫描单品');
          setStatusMessage(
            payload.error || '已完成本地画布抠图与色板提取，请核对右侧版型后入柜。',
          );
        }
      } catch {
        setName((prev) => prev || '我的实拍扫描单品');
        setStatusMessage('已完成本地画布净底与面料纹理提取，请核对右侧参数后入柜。');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '扫描处理失败，请重试。');
    } finally {
      setScanning(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await fileToDataUrl(file);
      await runPhotoScan(dataUrl);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '读取图片失败。');
    }
    e.target.value = '';
  };

  const handleSamplePreset = async (preset: SampleScanPreset) => {
    const dataUrl = buildSampleGarmentDataUrl(preset);
    await runPhotoScan(dataUrl, preset);
  };

  const buildGarmentFromForm = (): Garment | null => {
    if (mode === 'scan' && !studioPreviewUrl) {
      setErrorMessage('请先上传衣物照片或点击下方示例扫描件；也可以切到「3 字段极速手工入柜」免拍照录入。');
      return null;
    }
    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMessage('请填写衣物名称后再保存入柜。');
      return null;
    }

    const parsedPrice = priceText.trim() ? Number(priceText) : undefined;
    const validPrice =
      parsedPrice && Number.isFinite(parsedPrice) && parsedPrice > 0
        ? Math.round(parsedPrice)
        : undefined;

    return {
      id: `${mode === 'scan' ? 'scan' : 'manual'}-${Date.now()}`,
      name: trimmedName,
      brand: mode === 'scan' ? '衣序私橱 · 实拍扫描' : '衣序私橱 · 手工建档',
      category,
      silhouette,
      fabric,
      primaryColor,
      accentColor,
      season,
      styleNote:
        styleNote.trim() ||
        `${CATEGORY_LABELS[category]} · ${FABRIC_LABELS[fabric]}，收纳于${storageLocation}。`,
      imageUrl: mode === 'scan' ? (studioPreviewUrl ?? undefined) : undefined,
      swatchDataUrl: mode === 'scan' ? (swatchDataUrl ?? undefined) : undefined,
      isUserScanned: true,
      scannedAt: new Date().toISOString().slice(0, 10),
      sourceModule: 'yixu',
      warmthLevel,
      waterResistant: fabric === 'leather' || category === 'shoes',
      occasions,
      status: 'available',
      storageLocation,
      price: validPrice,
      wearCount: 0,
      wearsSinceWash: 0,
      washThreshold: getDefaultWashThreshold(category),
    };
  };

  const handleSubmit = (e: React.FormEvent, keepOpenForNext = false) => {
    e.preventDefault();
    const garment = buildGarmentFromForm();
    if (!garment) return;

    onSaveGarment(garment, !keepOpenForNext && mode === 'scan');
    if (keepOpenForNext) {
      const nextCount = batchAddedCount + 1;
      setBatchAddedCount(nextCount);
      // Guide user smoothly across top -> bottom -> outerwear for 3-piece onboarding
      const nextCat: GarmentCategory =
        category === 'top' ? 'bottom' : category === 'bottom' ? 'outerwear' : 'top';
      resetFieldsForNext(nextCat);
      setStatusMessage(
        `已入柜「${garment.name}」（本次已录 ${nextCount} 件），可继续快速录下一件「${CATEGORY_LABELS[nextCat]}」。`,
      );
    } else {
      resetFieldsForNext('top');
      setStatusMessage(null);
      onClose();
    }
  };

  const filteredSilhouettes = SILHOUETTE_OPTIONS.filter((s) => s.category === category);
  const previewGarment: Garment = {
    id: 'draft-preview',
    name: name || '新单品廓形预览',
    brand: '衣序私橱',
    category,
    silhouette,
    fabric,
    primaryColor,
    accentColor,
    season,
    styleNote: '',
    sourceModule: 'yixu',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scanner-modal-title"
    >
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto atelier-scroll bg-[#FAF9F6] border border-[#DDDAD2] rounded-xl shadow-xl">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-[#E5E3DC]">
          <div>
            <h2
              id="scanner-modal-title"
              className="font-display text-2xl font-semibold text-[#161618]"
            >
              录入新衣到我的衣橱
            </h2>
            <p className="text-xs text-[#686660] mt-0.5">
              支持 3 字段极速建档、单件实拍净底，以及全身照 AI 逐件识别与缩略图预览确认批量入柜
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="关闭录入弹窗"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#5A5955] hover:text-[#161618] hover:bg-black/5 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3-Mode Switcher */}
        <div className="px-5 sm:px-6 pt-4">
          <div
            className="grid grid-cols-1 sm:inline-grid sm:grid-cols-3 gap-1 p-1 rounded-lg bg-[#EAE7DF] w-full sm:w-auto"
            role="tablist"
            aria-label="衣物录入方式"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'manual'}
              onClick={() => {
                setMode('manual');
                setErrorMessage(null);
              }}
              className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === 'manual'
                  ? 'bg-white text-[#161618] shadow-xs'
                  : 'text-[#5A5852] hover:text-[#161618]'
              }`}
            >
              3 字段极速手工
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'scan'}
              onClick={() => {
                setMode('scan');
                setErrorMessage(null);
              }}
              className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === 'scan'
                  ? 'bg-white text-[#161618] shadow-xs'
                  : 'text-[#5A5852] hover:text-[#161618]'
              }`}
            >
              单件拍照净底
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'decompose'}
              onClick={() => {
                setMode('decompose');
                setErrorMessage(null);
              }}
              className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === 'decompose'
                  ? 'bg-white text-[#161618] shadow-xs'
                  : 'text-[#5A5852] hover:text-[#161618]'
              }`}
            >
              全身照智能拆衣
            </button>
          </div>
        </div>

        {mode === 'decompose' ? (
          <DecomposeGarmentsTab
            onCancel={handleClose}
            onBatchSave={(garments, tryOnImmediately) => {
              if (onBatchSaveGarments) {
                onBatchSaveGarments(garments, tryOnImmediately);
              } else {
                garments.forEach((g, idx) => onSaveGarment(g, tryOnImmediately && idx === 0));
              }
              handleClose();
            }}
          />
        ) : (
        <form onSubmit={(e) => handleSubmit(e, false)} className="grid grid-cols-1 md:grid-cols-12 gap-6 p-5 sm:p-6">
          {/* Left Column: Visual Preview (Manual Flat OR Photo Upload) */}
          <div className="md:col-span-5 flex flex-col gap-4">
            {mode === 'manual' ? (
              <>
                <div className="aspect-[3/4] rounded-lg overflow-hidden border border-[#E2DFD7] bg-[#F1F0EC]">
                  <GarmentVisual garment={previewGarment} className="w-full h-full" />
                </div>
                <div>
                  <p className="text-xs font-medium text-[#4A4945] mb-2">
                    快速选色（影响今日色彩和谐与试衣间实时换色）
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    {QUICK_COLOR_SWATCHES.map((sw) => {
                      const active = primaryColor.toUpperCase() === sw.hex.toUpperCase();
                      return (
                        <button
                          key={sw.hex}
                          type="button"
                          onClick={() => {
                            setPrimaryColor(sw.hex);
                            setAccentColor(sw.accent);
                          }}
                          className={`flex items-center gap-1.5 px-2 py-1.5 rounded-md border text-[11px] transition-colors cursor-pointer ${
                            active
                              ? 'border-[#18181B] bg-white font-medium text-[#161618]'
                              : 'border-[#E3E0D8] bg-[#FAF9F6] text-[#5E5C56] hover:border-[#ABA79E]'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: sw.hex }}
                          />
                          <span className="truncate">{sw.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="sr-only"
                  id="garment-photo-upload"
                />

                {studioPreviewUrl ? (
                  <div className="relative aspect-[3/4] rounded-lg overflow-hidden border border-[#DDDAD2] bg-[#F1F0EC]">
                    <img
                      src={studioPreviewUrl}
                      alt={name || '扫描衣物预览'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="absolute bottom-3 right-3 px-3 py-1.5 rounded-md text-xs font-medium bg-[#FAF9F6]/95 border border-[#D8D5CD] text-[#161618] hover:bg-white transition-colors cursor-pointer"
                    >
                      重新上传照片
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="aspect-[3/4] rounded-lg border border-dashed border-[#C7C3B8] bg-[#F2F1EC] hover:bg-[#EAE8E1] transition-colors flex flex-col items-center justify-center p-6 text-center cursor-pointer"
                  >
                    <div className="w-11 h-11 rounded-full bg-white border border-[#E0DDD5] flex items-center justify-center text-[#18181B]">
                      <Upload className="w-5 h-5" />
                    </div>
                    <p className="mt-4 text-sm font-semibold text-[#161618]">
                      点击上传个人衣物实拍照
                    </p>
                    <p className="mt-1.5 text-xs text-[#686660] leading-relaxed">
                      自动净底并提取无缝 3D 面料贴图，直接穿到试衣间
                    </p>
                  </button>
                )}

                {swatchDataUrl && (
                  <div className="flex items-center gap-3 p-3 rounded-lg border border-[#E5E3DC] bg-white">
                    <img
                      src={swatchDataUrl}
                      alt="提取的 3D 面料纹理贴图"
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-md object-cover border border-[#DDDAD2] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#161618]">
                        已提取 256×256 无缝织物贴图
                      </p>
                      <p className="text-[11px] text-[#686660] font-mono-num mt-0.5">
                        主色 {primaryColor}
                      </p>
                    </div>
                  </div>
                )}

                <div>
                  <p className="text-xs font-medium text-[#5A5955] mb-2">
                    或点选示例扫描件体验：
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {SAMPLE_SCAN_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={scanning}
                        onClick={() => handleSamplePreset(preset)}
                        className="w-full flex items-center justify-between px-3 py-2 text-left text-xs font-medium rounded-lg border border-[#E3E0D8] bg-white hover:border-[#18181B] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: preset.primaryColor }}
                          />
                          <span className="truncate">{preset.label}</span>
                        </span>
                        <ScanLine className="w-3.5 h-3.5 text-[#7A7770] shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Right Column: Structured Garment Form */}
          <div className="md:col-span-7 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              {scanning && (
                <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-[#EFECE4] text-xs text-[#161618]">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>{statusMessage || '正在数字化处理...'}</span>
                </div>
              )}

              {!scanning && statusMessage && (
                <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#EFECE4] text-xs text-[#2D2C29]">
                  <Check className="w-4 h-4 shrink-0 text-[#7A633C]" />
                  <span>{statusMessage}</span>
                </div>
              )}

              {errorMessage && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-lg bg-[#FBECEB] border border-[#EBC7C4] text-xs text-[#8C2B23]"
                >
                  {errorMessage}
                </div>
              )}

              <div>
                <label
                  htmlFor="scan-garment-name"
                  className="block text-xs font-medium text-[#4A4945] mb-1.5"
                >
                  衣物名称 *
                </label>
                <input
                  id="scan-garment-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="例如：燕麦色半高领羊绒衫、黑色直筒西裤"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#DAD7CF] bg-white text-[#161618] focus:outline-none focus:border-[#18181B]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="scan-category"
                    className="block text-xs font-medium text-[#4A4945] mb-1.5"
                  >
                    衣橱品类 *
                  </label>
                  <select
                    id="scan-category"
                    value={category}
                    onChange={(e) => handleCategoryChange(e.target.value as GarmentCategory)}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#DAD7CF] bg-white text-[#161618] focus:outline-none focus:border-[#18181B]"
                  >
                    {(Object.keys(CATEGORY_LABELS) as Array<GarmentCategory | 'all'>)
                      .filter((k): k is GarmentCategory => k !== 'all')
                      .map((cat) => (
                        <option key={cat} value={cat}>
                          {CATEGORY_LABELS[cat]}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="scan-silhouette"
                    className="block text-xs font-medium text-[#4A4945] mb-1.5"
                  >
                    廓形版型
                  </label>
                  <select
                    id="scan-silhouette"
                    value={silhouette}
                    onChange={(e) => setSilhouette(e.target.value as GarmentSilhouette)}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#DAD7CF] bg-white text-[#161618] focus:outline-none focus:border-[#18181B]"
                  >
                    {filteredSilhouettes.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label
                    htmlFor="scan-warmth"
                    className="block text-xs font-medium text-[#4A4945] mb-1.5"
                  >
                    厚薄保暖度 *
                  </label>
                  <select
                    id="scan-warmth"
                    value={warmthLevel}
                    onChange={(e) =>
                      setWarmthLevel(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)
                    }
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#DAD7CF] bg-white text-[#161618] focus:outline-none focus:border-[#18181B]"
                  >
                    <option value={1}>1 · 轻薄夏款</option>
                    <option value={2}>2 · 轻盈春秋</option>
                    <option value={3}>3 · 常规四季</option>
                    <option value={4}>4 · 保暖加厚</option>
                    <option value={5}>5 · 御寒重工</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="scan-storage"
                    className="block text-xs font-medium text-[#4A4945] mb-1.5"
                  >
                    收纳位置
                  </label>
                  <select
                    id="scan-storage"
                    value={storageLocation}
                    onChange={(e) => setStorageLocation(e.target.value as StorageZone)}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#DAD7CF] bg-white text-[#161618] focus:outline-none focus:border-[#18181B]"
                  >
                    {STORAGE_ZONES.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="scan-price"
                    className="block text-xs font-medium text-[#4A4945] mb-1.5"
                  >
                    价格 ¥（算 CPW）
                  </label>
                  <input
                    id="scan-price"
                    type="number"
                    min="0"
                    step="10"
                    value={priceText}
                    onChange={(e) => setPriceText(e.target.value)}
                    placeholder="选填，如 580"
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#DAD7CF] bg-white text-[#161618] focus:outline-none focus:border-[#18181B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label
                    htmlFor="scan-fabric"
                    className="block text-xs font-medium text-[#4A4945] mb-1.5"
                  >
                    面料材质
                  </label>
                  <select
                    id="scan-fabric"
                    value={fabric}
                    onChange={(e) => setFabric(e.target.value as FabricType)}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#DAD7CF] bg-white text-[#161618] focus:outline-none focus:border-[#18181B]"
                  >
                    {(Object.keys(FABRIC_LABELS) as FabricType[]).map((fab) => (
                      <option key={fab} value={fab}>
                        {FABRIC_LABELS[fab]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="scan-season"
                    className="block text-xs font-medium text-[#4A4945] mb-1.5"
                  >
                    适用季节
                  </label>
                  <select
                    id="scan-season"
                    value={season}
                    onChange={(e) => setSeason(e.target.value as SeasonTag)}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#DAD7CF] bg-white text-[#161618] focus:outline-none focus:border-[#18181B]"
                  >
                    {(['四季', '春秋', '夏季', '冬季'] as SeasonTag[]).map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="scan-color"
                    className="block text-xs font-medium text-[#4A4945] mb-1.5"
                  >
                    主色调
                  </label>
                  <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-[#DAD7CF] bg-white">
                    <input
                      id="scan-color"
                      type="color"
                      value={primaryColor}
                      onChange={(e) => setPrimaryColor(e.target.value.toUpperCase())}
                      className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span className="text-xs font-mono-num text-[#3A3936]">
                      {primaryColor}
                    </span>
                  </div>
                </div>
              </div>

              {/* Suitable Occasions */}
              <div>
                <p className="text-xs font-medium text-[#4A4945] mb-1.5">适配场合</p>
                <div className="flex flex-wrap gap-1.5">
                  {OCCASION_LIST.map((occ) => {
                    const active = occasions.includes(occ);
                    return (
                      <button
                        key={occ}
                        type="button"
                        onClick={() => toggleOccasion(occ)}
                        aria-pressed={active}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#18181B] text-[#F4F4F2] border-[#18181B]'
                            : 'bg-white text-[#5A5955] border-[#DAD7CF] hover:border-[#18181B]'
                        }`}
                      >
                        {OCCASION_META[occ].label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t border-[#E5E3DC]">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 text-sm font-medium text-[#5A5955] hover:text-[#161618] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                取消
              </button>
              {mode === 'manual' && (
                <button
                  type="button"
                  onClick={(e) => handleSubmit(e, true)}
                  className="px-4 py-2.5 text-sm font-medium text-[#18181B] border border-[#18181B] hover:bg-black/5 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  保存并继续录下一件
                </button>
              )}
              <button
                type="submit"
                disabled={scanning}
                className="px-5 py-2.5 text-sm font-medium text-[#F4F4F2] bg-[#18181B] hover:bg-[#2E2E33] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                {mode === 'scan' ? '确认入柜并上身试穿' : '确认入柜'}
              </button>
            </div>
          </div>
        </form>
        )}
      </div>
    </div>
  );
}
