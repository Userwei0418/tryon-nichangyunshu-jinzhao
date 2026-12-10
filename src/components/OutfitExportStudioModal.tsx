import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  X,
} from 'lucide-react';
import type { Garment, VirtualSelfProfile } from '../types/wardrobe';
import { resolveMirrorLook, resolveWornGarments } from '../utils/wardrobeLogic';
import {
  buildPdfFromJpegPages,
  buildShareableChecklistText,
  dataUrlToBytes,
  EXPORT_TEMPLATE_ORDER,
  EXPORT_TEMPLATES,
  renderEditorialOutfitExport,
  type ExportTemplateId,
  type ExportTone,
  type OutfitExportSubject,
  type RenderedExportCanvas,
} from '../utils/outfitExportEngine';
import type { LiveWeatherSnapshot, WeatherCareAdvisory } from '../utils/weatherCare';

interface OutfitExportStudioModalProps {
  open: boolean;
  subject: OutfitExportSubject | null;
  availableSubjects?: OutfitExportSubject[];
  onSelectSubject?: (subject: OutfitExportSubject) => void;
  wardrobe: Garment[];
  profile?: VirtualSelfProfile;
  liveWeather?: LiveWeatherSnapshot | null;
  careAdvisories?: WeatherCareAdvisory[];
  initialTemplate?: ExportTemplateId;
  onExported?: (message: string) => void;
  onClose: () => void;
}

export function OutfitExportStudioModal({
  open,
  subject,
  availableSubjects = [],
  onSelectSubject,
  wardrobe,
  profile,
  liveWeather = null,
  careAdvisories = [],
  initialTemplate = 'checklist-pdf',
  onExported,
  onClose,
}: OutfitExportStudioModalProps) {
  const [template, setTemplate] = useState<ExportTemplateId>(initialTemplate);
  const [tone, setTone] = useState<ExportTone>('paper');
  const [tagline, setTagline] = useState('');
  const [showGarments, setShowGarments] = useState(true);
  const [showMeta, setShowMeta] = useState(true);
  const [rendered, setRendered] = useState<RenderedExportCanvas | null>(null);
  const [rendering, setRendering] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !subject) return;
    setTemplate(initialTemplate);
    setTagline(subject.note ?? '');
    setTone(
      subject.lightingMood === 'runway-dark' || subject.lightingMood === 'tokyo-night'
        ? 'obsidian'
        : 'paper',
    );
    setCopied(false);
  }, [open, subject?.id, initialTemplate]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const garments = useMemo(
    () => (subject ? resolveWornGarments(subject.outfit, wardrobe).list : []),
    [subject, wardrobe],
  );

  const heroImageUrl = useMemo(() => {
    if (!subject) return '';
    if (subject.snapshotDataUrl) return subject.snapshotDataUrl;
    return resolveMirrorLook(subject.outfit, wardrobe).asset.imageUrl;
  }, [subject, wardrobe]);

  useEffect(() => {
    if (!open || !subject) {
      setRendered(null);
      return;
    }
    let cancelled = false;
    setRendering(true);
    renderEditorialOutfitExport({
      subject,
      garments,
      heroImageUrl,
      template,
      tone,
      customTagline: tagline,
      showGarmentList: showGarments,
      showMetaStrip: showMeta,
      profile,
      liveWeather,
      careAdvisories,
    })
      .then((res) => {
        if (!cancelled) setRendered(res);
      })
      .finally(() => {
        if (!cancelled) setRendering(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    open,
    subject,
    garments,
    heroImageUrl,
    template,
    tone,
    tagline,
    showGarments,
    showMeta,
    profile,
    liveWeather,
    careAdvisories,
  ]);

  if (!open || !subject) return null;

  const spec = EXPORT_TEMPLATES[template];
  const safeSlug = subject.title.replace(/[^\u4e00-\u9fa5a-zA-Z0-9_-]+/g, '-');

  const handleDownloadPdf = () => {
    if (!rendered) return;
    const jpegBytes = dataUrlToBytes(rendered.jpegDataUrl);
    const pdfBytes = buildPdfFromJpegPages([
      {
        jpegBytes,
        widthPx: rendered.width,
        heightPx: rendered.height,
        pageWidthPt: 595.28,
        pageHeightPt:
          template === 'checklist-pdf'
            ? 841.89
            : Number(((595.28 * rendered.height) / Math.max(1, rendered.width)).toFixed(2)),
      },
    ]);
    const copyBuffer = new Uint8Array(pdfBytes.byteLength);
    copyBuffer.set(pdfBytes);
    const blob = new Blob([copyBuffer], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `衣序穿搭清单-${safeSlug}.pdf`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    onExported?.(`已导出「${subject.title}」PDF 穿搭清单`);
  };

  const handleDownloadPng = () => {
    if (!rendered) return;
    const a = document.createElement('a');
    a.href = rendered.pngDataUrl;
    a.download = `衣序大片-${safeSlug}-${spec.width}x${spec.height}.png`;
    a.click();
    onExported?.(`已保存高清穿搭海报（${spec.width}×${spec.height} PNG）`);
  };

  const handleCopyCaption = async () => {
    const caption = buildShareableChecklistText({
      subject,
      garments,
      tagline,
      liveWeather,
      careAdvisories,
    });
    try {
      await navigator.clipboard.writeText(caption);
    } catch {
      // Fallback silently in restricted iframes
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
    onExported?.('已复制穿搭单品清单与分享文案');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="outfit-export-studio-title"
      data-testid="outfit-export-studio-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] overflow-y-auto atelier-scroll rounded-xl bg-[#FAF9F6] border border-[#DDD8CC] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-[#E5E2DA]">
          <div>
            <p className="text-xs text-[#7A633C] font-medium">
              衣序编辑部 · 穿搭清单 PDF 与高清海报导出工作室
              {subject.sourceLabel ? ` · ${subject.sourceLabel}` : ''}
            </p>
            <h2
              id="outfit-export-studio-title"
              className="font-display text-2xl font-semibold text-[#161618] mt-0.5"
            >
              {subject.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭导出工作室"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#5A5955] hover:text-[#161618] hover:bg-black/5 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2-Column Body */}
        <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Live High-Res Preview */}
          <div className="lg:col-span-7 rounded-xl bg-[#ECE9E1] border border-[#DFDCD3] p-4 sm:p-5 flex flex-col items-center justify-center gap-3">
            <div className="relative w-full flex items-center justify-center min-h-[430px] sm:min-h-[520px]">
              {rendered ? (
                <img
                  src={rendered.pngDataUrl}
                  alt={`${subject.title} ${spec.label}预览`}
                  data-testid="export-preview-image"
                  className="max-h-[540px] w-auto rounded-lg shadow-lg border border-black/10 object-contain"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-xs text-[#6E6C66]">
                  <Loader2 className="w-5 h-5 animate-spin text-[#8A6D3B]" />
                  <span>正在排版高清穿搭清单与大片…</span>
                </div>
              )}
              {rendering && rendered && (
                <div className="absolute top-2.5 right-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#161618]/85 text-[#FAF9F6] text-[11px]">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>实时重绘中</span>
                </div>
              )}
            </div>

            <div className="w-full flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#66635C] pt-1 border-t border-[#DEDAD0]">
              <span className="font-mono-num">
                规格：{spec.width} × {spec.height} px · 支持 A4 PDF 与无损 PNG
              </span>
              <span>
                比例 {spec.ratioLabel} · 含 {garments.length} 件单品档案
              </span>
            </div>
          </div>

          {/* Right: Editorial Controls & One-Click Export */}
          <div className="lg:col-span-5 space-y-5">
            {availableSubjects.length > 1 && onSelectSubject && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#161618]">切换搭配作品</p>
                <div className="flex flex-wrap gap-1.5">
                  {availableSubjects.slice(0, 6).map((item) => {
                    const active = item.id === subject.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectSubject(item)}
                        className={`px-2.5 py-1.5 text-xs rounded-md border transition-colors max-w-[175px] truncate cursor-pointer ${
                          active
                            ? 'bg-[#18181B] text-[#F4F4F2] border-[#18181B]'
                            : 'bg-white text-[#4E4C47] border-[#DFDCD4] hover:border-[#18181B]'
                        }`}
                      >
                        {item.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Template Selector (4 Formats: A4 Checklist PDF + 3 Poster Ratios) */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#161618]">版式与画幅模板</p>
              <div
                className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#EAE7DF]"
                role="tablist"
                aria-label="导出模板切换"
              >
                {EXPORT_TEMPLATE_ORDER.map((tplId) => {
                  const tpl = EXPORT_TEMPLATES[tplId];
                  const active = template === tplId;
                  return (
                    <button
                      key={tplId}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setTemplate(tplId)}
                      className={`px-2.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-white text-[#161618] shadow-xs'
                          : 'text-[#5E5C56] hover:text-[#161618]'
                      }`}
                    >
                      {tpl.shortLabel} · {tpl.ratioLabel}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#6E6C66] leading-relaxed">{spec.subtitle}</p>
            </div>

            {/* Tone Selector */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#161618]">纸张影调基底</p>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="导出影调">
                {(
                  [
                    ['paper', '画廊暖纸', '#F8F6F1'],
                    ['obsidian', '夜色秀场', '#15161A'],
                  ] as const
                ).map(([toneId, label, swatch]) => {
                  const active = tone === toneId;
                  return (
                    <button
                      key={toneId}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setTone(toneId)}
                      className={`flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'border-[#18181B] bg-[#18181B] text-[#F4F4F2]'
                          : 'border-[#DFDCD4] bg-white text-[#4A4945] hover:border-[#18181B]'
                      }`}
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded-full border shrink-0 ${
                          active ? 'border-white/45' : 'border-black/25'
                        }`}
                        style={{ backgroundColor: swatch }}
                      />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Tagline */}
            <div className="space-y-1.5">
              <label
                htmlFor="export-tagline-input"
                className="block text-xs font-semibold text-[#161618]"
              >
                清单备注 / 海报寄语（实时印制）
              </label>
              <input
                id="export-tagline-input"
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="例如：微凉午后的松弛层次，真丝垂坠与精纺羊毛的克制碰撞"
                maxLength={54}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#DAD7CF] bg-white text-[#161618] focus:outline-none focus:border-[#18181B]"
              />
            </div>

            {/* Toggles */}
            <div className="space-y-1.5 pt-1 border-t border-[#E6E3DB]">
              <label className="flex items-center justify-between gap-2 text-xs text-[#3C3A36] cursor-pointer py-1">
                <span>展示单品清单、缩略图与取衣位置</span>
                <input
                  type="checkbox"
                  checked={showGarments}
                  onChange={(e) => setShowGarments(e.target.checked)}
                  className="accent-[#18181B] w-4 h-4"
                />
              </label>
              <label className="flex items-center justify-between gap-2 text-xs text-[#3C3A36] cursor-pointer py-1">
                <span>展示主配色板、拍摄日期与场景光影</span>
                <input
                  type="checkbox"
                  checked={showMeta}
                  onChange={(e) => setShowMeta(e.target.checked)}
                  className="accent-[#18181B] w-4 h-4"
                />
              </label>
            </div>

            {/* Export Actions */}
            <div className="space-y-2.5 pt-2 border-t border-[#E6E3DB]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!rendered || rendering}
                  onClick={handleDownloadPdf}
                  data-testid="export-download-pdf-btn"
                  className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-3 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 ${
                    spec.defaultFormat === 'pdf'
                      ? 'bg-[#18181B] text-[#F4F4F2] hover:bg-[#2E2E33]'
                      : 'border border-[#8A6D3B] bg-[#FAF6EC] text-[#5C4825] hover:bg-[#F2E9D6]'
                  }`}
                >
                  <FileText className="w-4 h-4 shrink-0" />
                  <span>导出 PDF 清单</span>
                </button>

                <button
                  type="button"
                  disabled={!rendered || rendering}
                  onClick={handleDownloadPng}
                  data-testid="export-download-png-btn"
                  className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-3 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 ${
                    spec.defaultFormat === 'png'
                      ? 'bg-[#18181B] text-[#F4F4F2] hover:bg-[#2E2E33]'
                      : 'border border-[#18181B] bg-white text-[#18181B] hover:bg-black/5'
                  }`}
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>下载高清海报 PNG</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopyCaption}
                data-testid="export-copy-caption-btn"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-[#D4D0C7] bg-white text-[#161618] hover:border-[#18181B] transition-colors cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#7A633C]" />
                    <span>已复制穿搭单品清单与分享文案</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>一键复制文字穿搭清单（小红书 / 备忘录）</span>
                  </>
                )}
              </button>

              {liveWeather && template === 'checklist-pdf' && (
                <p className="text-[11px] text-[#7A7770] flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-[#8A6D3B] shrink-0" />
                  <span>
                    已自动附带 {liveWeather.cityLabel} 实时气象（{liveWeather.tempC}°C / 湿度{' '}
                    {liveWeather.relativeHumidity}%）与护衣备忘
                  </span>
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
