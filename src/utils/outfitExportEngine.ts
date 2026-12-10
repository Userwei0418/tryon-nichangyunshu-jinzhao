import type {
  Garment,
  LightingMoodId,
  OccasionId,
  OutfitSelection,
  VirtualSelfProfile,
} from '../types/wardrobe';
import {
  computeCpw,
  describeStorageLocations,
  normalizeGarment,
  OCCASION_META,
} from './dailyEngine';
import { CATEGORY_LABELS, FABRIC_LABELS, LIGHTING_META } from './wardrobeLogic';
import type { LiveWeatherSnapshot, WeatherCareAdvisory } from './weatherCare';

export type ExportTemplateId = 'checklist-pdf' | 'magazine' | 'gallery-card' | 'story';
export type ExportTone = 'paper' | 'obsidian';

export interface ExportTemplateSpec {
  id: ExportTemplateId;
  label: string;
  shortLabel: string;
  ratioLabel: string;
  width: number;
  height: number;
  defaultFormat: 'pdf' | 'png';
  subtitle: string;
}

export const EXPORT_TEMPLATES: Record<ExportTemplateId, ExportTemplateSpec> = {
  'checklist-pdf': {
    id: 'checklist-pdf',
    label: 'A4 穿搭清单 PDF',
    shortLabel: 'A4 清单',
    ratioLabel: 'A4',
    width: 1240,
    height: 1754,
    defaultFormat: 'pdf',
    subtitle: '含全身定格、单品取衣定位、面料色板与气象护理建议，适合打印与私密留档',
  },
  magazine: {
    id: 'magazine',
    label: '杂志封面大片',
    shortLabel: '杂志封面',
    ratioLabel: '3:4',
    width: 1200,
    height: 1600,
    defaultFormat: 'png',
    subtitle: '高清人物画幅与底栏排印，适合小红书与画册留档',
  },
  'gallery-card': {
    id: 'gallery-card',
    label: '画廊分享卡片',
    shortLabel: '画廊卡片',
    ratioLabel: '4:5',
    width: 1200,
    height: 1500,
    defaultFormat: 'png',
    subtitle: '留白画框、单品缩略图与色板全览，适合社群分享',
  },
  story: {
    id: 'story',
    label: '竖屏动态海报',
    shortLabel: '竖屏海报',
    ratioLabel: '9:16',
    width: 1080,
    height: 1920,
    defaultFormat: 'png',
    subtitle: '全屏竖版沉浸大片，适合朋友圈与动态封面',
  },
};

export const EXPORT_TEMPLATE_ORDER: ExportTemplateId[] = [
  'checklist-pdf',
  'magazine',
  'gallery-card',
  'story',
];

export interface OutfitExportSubject {
  id: string;
  title: string;
  createdAt: string;
  lightingMood: LightingMoodId;
  occasion?: OccasionId;
  outfit: OutfitSelection;
  note?: string;
  includesHuashang?: boolean;
  snapshotDataUrl?: string;
  sourceLabel?: string;
}

export interface PdfJpegPageInput {
  jpegBytes: Uint8Array;
  widthPx: number;
  heightPx: number;
  /** Target PDF page width in points (default A4 = 595.28 pt) */
  pageWidthPt?: number;
  /** Target PDF page height in points (default scales proportionally from width) */
  pageHeightPt?: number;
}

function asciiBytes(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    out[i] = str.charCodeAt(i) & 0xff;
  }
  return out;
}

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

/**
 * Pure zero-dependency PDF 1.4 binary builder embedding high-DPI JPEG pages with exact
 * cross-reference byte offsets. Preserves crisp CJK typography & editorial photography
 * with zero missing-glyph boxes and full iframe download compatibility.
 */
export function buildPdfFromJpegPages(pages: PdfJpegPageInput[]): Uint8Array {
  if (pages.length === 0) {
    throw new Error('At least one page is required to generate a PDF.');
  }

  // Object numbering:
  // 1: Catalog
  // 2: Pages
  // For each page i (0-indexed):
  //   pageObj = 3 + i * 3
  //   imgObj  = 4 + i * 3
  //   cntObj  = 5 + i * 3
  const pageIds = pages.map((_, i) => 3 + i * 3);
  const totalObjects = 2 + pages.length * 3;
  const chunks: Uint8Array[] = [];
  const offsets: number[] = new Array(totalObjects + 1).fill(0);
  let cursor = 0;

  const push = (bytes: Uint8Array) => {
    chunks.push(bytes);
    cursor += bytes.length;
  };
  const pushStr = (text: string) => push(asciiBytes(text));

  // Header + binary comment marker
  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  // 1: Catalog
  offsets[1] = cursor;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  offsets[2] = cursor;
  pushStr(
    `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`,
  );

  // Per-page objects
  pages.forEach((page, idx) => {
    const pageId = 3 + idx * 3;
    const imgId = 4 + idx * 3;
    const cntId = 5 + idx * 3;
    const pageW = Number((page.pageWidthPt ?? 595.28).toFixed(2));
    const pageH = Number(
      (page.pageHeightPt ?? (pageW * page.heightPx) / Math.max(1, page.widthPx)).toFixed(2),
    );
    const imgName = `Im${idx + 1}`;

    offsets[pageId] = cursor;
    pushStr(
      `${pageId} 0 obj\n` +
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] ` +
        `/Resources << /XObject << /${imgName} ${imgId} 0 R >> >> /Contents ${cntId} 0 R >>\n` +
        `endobj\n`,
    );

    offsets[imgId] = cursor;
    pushStr(
      `${imgId} 0 obj\n` +
        `<< /Type /XObject /Subtype /Image /Width ${Math.round(page.widthPx)} /Height ${Math.round(page.heightPx)} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpegBytes.length} >>\n` +
        `stream\n`,
    );
    push(page.jpegBytes);
    pushStr('\nendstream\nendobj\n');

    const drawCmd = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/${imgName} Do\nQ\n`;
    const drawBytes = asciiBytes(drawCmd);
    offsets[cntId] = cursor;
    pushStr(`${cntId} 0 obj\n<< /Length ${drawBytes.length} >>\nstream\n`);
    push(drawBytes);
    pushStr('endstream\nendobj\n');
  });

  // Cross-reference table
  const xrefStart = cursor;
  pushStr(`xref\n0 ${totalObjects + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i <= totalObjects; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`,
  );

  return concatUint8Arrays(chunks);
}

export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binStr = atob(base64);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return bytes;
}

export function buildShareableChecklistText(params: {
  subject: OutfitExportSubject;
  garments: Garment[];
  tagline: string;
  liveWeather?: LiveWeatherSnapshot | null;
  careAdvisories?: WeatherCareAdvisory[];
}): string {
  const { subject, garments, tagline, liveWeather, careAdvisories } = params;
  const normalized = garments.map(normalizeGarment);
  const occasion = subject.occasion ? OCCASION_META[subject.occasion].label : '日常精选';
  const hexes = Array.from(new Set(normalized.map((g) => g.primaryColor))).join(' / ');
  const storageSummary = describeStorageLocations(normalized);

  const lines = [
    `【衣序穿搭清单 · ${subject.title}】`,
    `日期与场景：${subject.createdAt} · ${occasion} · ${LIGHTING_META[subject.lightingMood].label}`,
  ];

  if (liveWeather) {
    lines.push(
      `实时气象：${liveWeather.cityLabel} ${liveWeather.tempC}°C · 湿度 ${liveWeather.relativeHumidity}% · 降水概率 ${liveWeather.rainProbabilityPct}% · UV ${liveWeather.uvIndex}`,
    );
  }

  if (normalized.length > 0) {
    lines.push('单品清点：');
    normalized.forEach((g) => {
      lines.push(
        `  □ [${CATEGORY_LABELS[g.category].slice(0, 2)}] ${g.name}（${FABRIC_LABELS[g.fabric]} · ${g.storageLocation}）`,
      );
    });
  }

  if (storageSummary) lines.push(`快速取衣：${storageSummary}`);
  if (hexes) lines.push(`主配色板：${hexes}`);
  if (careAdvisories && careAdvisories.length > 0) {
    lines.push(`护理提醒：${careAdvisories.map((c) => `${c.tagLabel}（${c.title}）`).join('；')}`);
  }
  if (tagline.trim()) lines.push(`穿搭备注：${tagline.trim()}`);
  lines.push('#衣序数字衣橱 #今日穿搭清单 #OOTD');

  return lines.join('\n');
}

function loadExportImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  focusY = 0.24,
) {
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = w / Math.max(1, h);
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / boxRatio;
    sy = (img.naturalHeight - sh) * focusY;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function fitCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const lines: string[] = [];
  let current = '';
  for (const ch of text) {
    const candidate = current + ch;
    if (ctx.measureText(candidate).width > maxWidth && current.length > 0) {
      lines.push(current);
      if (lines.length >= maxLines) {
        lines[maxLines - 1] = fitCanvasText(ctx, `${lines[maxLines - 1]}…`, maxWidth);
        return lines;
      }
      current = ch;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

export interface RenderedExportCanvas {
  pngDataUrl: string;
  jpegDataUrl: string;
  width: number;
  height: number;
}

export async function renderEditorialOutfitExport(params: {
  subject: OutfitExportSubject;
  garments: Garment[];
  heroImageUrl: string;
  template: ExportTemplateId;
  tone: ExportTone;
  customTagline: string;
  showGarmentList: boolean;
  showMetaStrip: boolean;
  profile?: VirtualSelfProfile;
  liveWeather?: LiveWeatherSnapshot | null;
  careAdvisories?: WeatherCareAdvisory[];
}): Promise<RenderedExportCanvas | null> {
  const {
    subject,
    garments: rawGarments,
    heroImageUrl,
    template,
    tone,
    customTagline,
    showGarmentList,
    showMetaStrip,
    profile,
    liveWeather,
    careAdvisories = [],
  } = params;

  const garments = rawGarments.map(normalizeGarment);
  const spec = EXPORT_TEMPLATES[template];
  const canvas = document.createElement('canvas');
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const serifFont = '"Cormorant Garamond", "Noto Serif SC", Georgia, serif';
  const sansFont = '"Plus Jakarta Sans", "PingFang SC", "Hiragino Sans GB", sans-serif';
  const monoFont = '"JetBrains Mono", ui-monospace, monospace';

  const isDark = tone === 'obsidian';
  const paperBg = isDark ? '#141518' : '#F8F6F1';
  const cardBg = isDark ? '#1B1D22' : '#FFFFFF';
  const inkPrimary = isDark ? '#F5F3EE' : '#161618';
  const inkMuted = isDark ? '#ACA9A0' : '#66635C';
  const hairline = isDark ? 'rgba(245, 243, 238, 0.16)' : 'rgba(22, 22, 24, 0.13)';
  const accentBrass = isDark ? '#D2B47C' : '#8A6D3B';

  const [heroImg, ...garmentImgs] = await Promise.all([
    heroImageUrl ? loadExportImage(heroImageUrl) : Promise.resolve(null),
    ...garments
      .slice(0, 5)
      .map((g) => (g.imageUrl ? loadExportImage(g.imageUrl) : Promise.resolve(null))),
  ]);

  const palette = Array.from(
    new Set(garments.map((g) => g.primaryColor).filter(Boolean)),
  ).slice(0, 5);
  const occasionLabel = subject.occasion ? OCCASION_META[subject.occasion].label : '日常精选';
  const lightingLabel = LIGHTING_META[subject.lightingMood].label;
  const tagline =
    customTagline.trim() ||
    subject.note?.trim() ||
    `${occasionLabel} · ${garments
      .map((g) => FABRIC_LABELS[g.fabric])
      .slice(0, 3)
      .join(' / ')}`;

  const drawHeroOrFlatlay = (x: number, y: number, w: number, h: number, radius = 0) => {
    ctx.save();
    if (radius > 0) {
      drawRoundedRectPath(ctx, x, y, w, h, radius);
      ctx.clip();
    } else {
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
    }
    ctx.fillStyle = isDark ? '#202126' : '#E7E4DC';
    ctx.fillRect(x, y, w, h);

    if (heroImg) {
      drawCoverImage(ctx, heroImg, x, y, w, h, 0.22);
    } else {
      const cols = 2;
      const gap = 12;
      const cellW = (w - gap * 3) / cols;
      const cellH = (h - gap * 3) / cols;
      garmentImgs.slice(0, 4).forEach((gImg, idx) => {
        const cx = x + gap + (idx % 2) * (cellW + gap);
        const cy = y + gap + Math.floor(idx / 2) * (cellH + gap);
        ctx.fillStyle = isDark ? '#2A2B31' : '#F4F2EC';
        ctx.fillRect(cx, cy, cellW, cellH);
        if (gImg) {
          drawCoverImage(ctx, gImg, cx, cy, cellW, cellH, 0.5);
        }
      });
    }
    ctx.restore();
  };

  if (template === 'checklist-pdf') {
    // A4 Editorial Outfit Checklist Dossier (1240 x 1754)
    ctx.fillStyle = paperBg;
    ctx.fillRect(0, 0, spec.width, spec.height);

    // Subtle outer editorial rule
    ctx.strokeStyle = hairline;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(42, 42, spec.width - 84, spec.height - 84);

    // Top Masthead
    ctx.fillStyle = inkPrimary;
    ctx.font = `600 40px ${serifFont}`;
    ctx.fillText('衣序', 76, 108);

    ctx.fillStyle = accentBrass;
    ctx.font = `500 16px ${monoFont}`;
    ctx.fillText('ATELIER OUTFIT CHECKLIST · A4 DOSSIER', 176, 102);

    const rightHeader = `${subject.createdAt}  ·  ${occasionLabel}  ·  ${lightingLabel}`;
    ctx.fillStyle = inkMuted;
    ctx.font = `400 17px ${sansFont}`;
    const rhw = ctx.measureText(rightHeader).width;
    ctx.fillText(rightHeader, spec.width - 76 - rhw, 102);

    ctx.strokeStyle = hairline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(76, 130);
    ctx.lineTo(spec.width - 76, 130);
    ctx.stroke();

    // Title Banner
    ctx.fillStyle = inkPrimary;
    ctx.font = `600 44px ${serifFont}`;
    ctx.fillText(fitCanvasText(ctx, subject.title, spec.width - 152), 76, 192);

    ctx.fillStyle = inkMuted;
    ctx.font = `400 20px ${sansFont}`;
    ctx.fillText(fitCanvasText(ctx, tagline, spec.width - 152), 76, 228);

    // Upper Split: Left Full-Body Hero Look (450 x 600), Right Summary & Profile Specs
    const topY = 262;
    const heroW = 446;
    const heroH = 594;
    drawHeroOrFlatlay(76, topY, heroW, heroH, 10);
    ctx.strokeStyle = hairline;
    drawRoundedRectPath(ctx, 76, topY, heroW, heroH, 10);
    ctx.stroke();

    const sideX = 556;
    const sideW = spec.width - 76 - sideX;

    // Right Box 1: Specs & Palette Card
    ctx.fillStyle = cardBg;
    drawRoundedRectPath(ctx, sideX, topY, sideW, 278, 10);
    ctx.fill();
    ctx.strokeStyle = hairline;
    ctx.stroke();

    ctx.fillStyle = accentBrass;
    ctx.font = `600 16px ${sansFont}`;
    ctx.fillText('造型档案与配色色板', sideX + 26, topY + 38);

    const metaRows: Array<[string, string]> = [
      ['成套单品', `${garments.length} 件${subject.includesHuashang ? '（含华裳跨模块混搭）' : ''}`],
      ['取衣动线', describeStorageLocations(garments) || '日常主衣柜'],
      ['光影氛围', lightingLabel],
      [
        '虚拟量体',
        profile
          ? `身高 ${profile.heightCm}cm · 肩 ${profile.shoulderCm} · 腰 ${profile.waistCm} · 臀 ${profile.hipCm}`
          : '标准高定比例',
      ],
    ];
    metaRows.forEach(([k, v], idx) => {
      const ry = topY + 76 + idx * 34;
      ctx.fillStyle = inkMuted;
      ctx.font = `400 16px ${sansFont}`;
      ctx.fillText(k, sideX + 26, ry);
      ctx.fillStyle = inkPrimary;
      ctx.font = `500 16px ${sansFont}`;
      ctx.fillText(fitCanvasText(ctx, v, sideW - 140), sideX + 114, ry);
    });

    // Swatch strip inside Specs Card
    if (showMetaStrip && palette.length > 0) {
      const swY = topY + 230;
      let sx = sideX + 26;
      palette.forEach((hex) => {
        ctx.beginPath();
        ctx.arc(sx + 10, swY, 10, 0, Math.PI * 2);
        ctx.fillStyle = hex;
        ctx.fill();
        ctx.strokeStyle = hairline;
        ctx.stroke();

        ctx.fillStyle = inkMuted;
        ctx.font = `400 14px ${monoFont}`;
        ctx.fillText(hex.toUpperCase(), sx + 26, swY + 5);
        sx += 112;
      });
    }

    // Right Box 2: Real-Time Weather & Fabric Care Dossier Card
    const careY = topY + 300;
    const careH = 294;
    ctx.fillStyle = cardBg;
    drawRoundedRectPath(ctx, sideX, careY, sideW, careH, 10);
    ctx.fill();
    ctx.strokeStyle = hairline;
    ctx.stroke();

    ctx.fillStyle = accentBrass;
    ctx.font = `600 16px ${sansFont}`;
    ctx.fillText('实时气象与面料护理备忘', sideX + 26, careY + 38);

    if (liveWeather) {
      ctx.fillStyle = inkPrimary;
      ctx.font = `600 22px ${sansFont}`;
      ctx.fillText(
        `${liveWeather.cityLabel} · ${liveWeather.tempC}°C ${liveWeather.conditionText}`,
        sideX + 26,
        careY + 74,
      );
      ctx.fillStyle = inkMuted;
      ctx.font = `400 15px ${monoFont}`;
      ctx.fillText(
        `湿度 ${liveWeather.relativeHumidity}%  ·  降水 ${liveWeather.rainProbabilityPct}%  ·  UV ${liveWeather.uvIndex}  ·  风速 ${liveWeather.windKmh}km/h`,
        sideX + 26,
        careY + 102,
      );
    } else {
      ctx.fillStyle = inkPrimary;
      ctx.font = `500 18px ${sansFont}`;
      ctx.fillText('天然织物日常打理要点', sideX + 26, careY + 74);
      ctx.fillStyle = inkMuted;
      ctx.font = `400 15px ${sansFont}`;
      ctx.fillText('归家后宽肩衣架通风阴干，真丝与羊毛避免重压叠放', sideX + 26, careY + 102);
    }

    ctx.strokeStyle = hairline;
    ctx.beginPath();
    ctx.moveTo(sideX + 26, careY + 122);
    ctx.lineTo(sideX + sideW - 26, careY + 122);
    ctx.stroke();

    const notesToDraw =
      careAdvisories.length > 0
        ? careAdvisories.slice(0, 2).map((c) => `[${c.tagLabel}] ${c.title}：${c.detail}`)
        : [
            '[着装前检视] 检查肩线、领口与袖口平整度，真丝内搭建议提前低温蒸汽熨烫。',
            '[归家护理] 脱下外衣后静置通风 2 小时散去湿气，再归位至对应收纳区。',
          ];

    let noteCursorY = careY + 150;
    notesToDraw.forEach((note) => {
      ctx.fillStyle = inkPrimary;
      ctx.font = `400 15px ${sansFont}`;
      const wrapped = wrapCanvasLines(ctx, note, sideW - 52, 2);
      wrapped.forEach((line) => {
        ctx.fillText(line, sideX + 26, noteCursorY);
        noteCursorY += 23;
      });
      noteCursorY += 12;
    });

    // Lower Section: Itemized Garment Checklist Table
    const listTop = 892;
    ctx.fillStyle = inkPrimary;
    ctx.font = `600 22px ${serifFont}`;
    ctx.fillText('单品穿搭清点表  /  ITEMIZED GARMENT CHECKLIST', 76, listTop);

    ctx.fillStyle = inkMuted;
    ctx.font = `400 15px ${sansFont}`;
    const totalVal = garments.reduce((acc, g) => acc + (g.price ?? 0), 0);
    const valNote = totalVal > 0 ? `单品总入手参考 ¥${totalVal.toLocaleString()}` : `共 ${garments.length} 件单品`;
    const vw = ctx.measureText(valNote).width;
    ctx.fillText(valNote, spec.width - 76 - vw, listTop);

    // Table Header Bar
    const tableY = listTop + 20;
    const tableW = spec.width - 152;
    ctx.fillStyle = isDark ? '#212329' : '#ECE9E1';
    drawRoundedRectPath(ctx, 76, tableY, tableW, 42, 6);
    ctx.fill();

    ctx.fillStyle = inkMuted;
    ctx.font = `600 15px ${sansFont}`;
    ctx.fillText('确认', 94, tableY + 27);
    ctx.fillText('单品缩略图与名称', 160, tableY + 27);
    ctx.fillText('面料材质', 654, tableY + 27);
    ctx.fillText('取衣位置', 844, tableY + 27);
    ctx.fillText('色号 / 单次成本', 1002, tableY + 27);

    const rowHeight = 132;
    const visibleItems = showGarmentList ? garments.slice(0, 5) : [];
    visibleItems.forEach((g, idx) => {
      const ry = tableY + 52 + idx * rowHeight;
      ctx.fillStyle = cardBg;
      drawRoundedRectPath(ctx, 76, ry, tableW, rowHeight - 12, 8);
      ctx.fill();
      ctx.strokeStyle = hairline;
      ctx.stroke();

      // Printable checkbox square
      ctx.strokeStyle = accentBrass;
      ctx.lineWidth = 2;
      drawRoundedRectPath(ctx, 98, ry + 48, 24, 24, 4);
      ctx.stroke();
      ctx.lineWidth = 1;

      // Garment thumbnail
      const tx = 152;
      const ty = ry + 14;
      const tw = 74;
      const th = 92;
      ctx.save();
      drawRoundedRectPath(ctx, tx, ty, tw, th, 6);
      ctx.clip();
      ctx.fillStyle = isDark ? '#2A2B31' : '#F1EFEA';
      ctx.fillRect(tx, ty, tw, th);
      const gImg = garmentImgs[idx];
      if (gImg) {
        drawCoverImage(ctx, gImg, tx, ty, tw, th, 0.5);
      } else {
        ctx.fillStyle = g.primaryColor;
        ctx.fillRect(tx, ty, tw, th);
      }
      ctx.restore();
      ctx.strokeStyle = hairline;
      drawRoundedRectPath(ctx, tx, ty, tw, th, 6);
      ctx.stroke();

      // Category + Name + Style Note
      ctx.fillStyle = accentBrass;
      ctx.font = `500 14px ${sansFont}`;
      ctx.fillText(
        `${CATEGORY_LABELS[g.category]}${g.sourceModule === 'huashang' ? ' · 华裳典藏' : ''}`,
        244,
        ry + 36,
      );

      ctx.fillStyle = inkPrimary;
      ctx.font = `600 20px ${sansFont}`;
      ctx.fillText(fitCanvasText(ctx, g.name, 390), 244, ry + 68);

      ctx.fillStyle = inkMuted;
      ctx.font = `400 14px ${sansFont}`;
      ctx.fillText(fitCanvasText(ctx, g.styleNote || `${g.season}适用`, 390), 244, ry + 98);

      // Fabric
      ctx.fillStyle = inkPrimary;
      ctx.font = `500 16px ${sansFont}`;
      ctx.fillText(FABRIC_LABELS[g.fabric], 654, ry + 56);
      ctx.fillStyle = inkMuted;
      ctx.font = `400 14px ${sansFont}`;
      ctx.fillText(`${g.season} · 保暖 ${g.warmthLevel ?? 3}/5`, 654, ry + 84);

      // Storage Location
      ctx.fillStyle = inkPrimary;
      ctx.font = `500 16px ${sansFont}`;
      ctx.fillText(fitCanvasText(ctx, g.storageLocation, 145), 844, ry + 66);

      // Color Swatch + CPW
      ctx.beginPath();
      ctx.arc(1012, ry + 50, 8, 0, Math.PI * 2);
      ctx.fillStyle = g.primaryColor;
      ctx.fill();
      ctx.strokeStyle = hairline;
      ctx.stroke();

      ctx.fillStyle = inkMuted;
      ctx.font = `400 14px ${monoFont}`;
      ctx.fillText(g.primaryColor.toUpperCase(), 1028, ry + 55);

      const cpw = computeCpw(g);
      ctx.fillStyle = inkPrimary;
      ctx.font = `500 14px ${monoFont}`;
      ctx.fillText(
        cpw !== null ? `CPW ¥${cpw}/次` : `已穿 ${g.wearCount ?? 0} 次`,
        1002,
        ry + 86,
      );
    });

    // Colophon Footer
    ctx.strokeStyle = hairline;
    ctx.beginPath();
    ctx.moveTo(76, spec.height - 96);
    ctx.lineTo(spec.width - 76, spec.height - 96);
    ctx.stroke();

    ctx.fillStyle = inkMuted;
    ctx.font = `400 15px ${sansFont}`;
    ctx.fillText(
      `衣序数字衣橱 · ${subject.sourceLabel ?? '搭配库'}高清穿搭清单档案`,
      76,
      spec.height - 64,
    );
    const colRight = liveWeather
      ? `${liveWeather.attributionText} · A4 PRINT READY`
      : 'ATELIER MIRROR · A4 PRINT READY';
    ctx.font = `400 14px ${monoFont}`;
    const crw = ctx.measureText(colRight).width;
    ctx.fillText(colRight, spec.width - 76 - crw, spec.height - 64);
  } else if (template === 'magazine') {
    // Full-bleed luxury magazine cover (1200 x 1600)
    drawHeroOrFlatlay(0, 0, spec.width, spec.height, 0);

    const topScrim = ctx.createLinearGradient(0, 0, 0, 260);
    topScrim.addColorStop(0, 'rgba(14, 15, 18, 0.62)');
    topScrim.addColorStop(1, 'rgba(14, 15, 18, 0)');
    ctx.fillStyle = topScrim;
    ctx.fillRect(0, 0, spec.width, 260);

    const botScrim = ctx.createLinearGradient(0, spec.height * 0.48, 0, spec.height);
    botScrim.addColorStop(0, 'rgba(14, 15, 18, 0)');
    botScrim.addColorStop(0.55, 'rgba(14, 15, 18, 0.68)');
    botScrim.addColorStop(1, 'rgba(12, 13, 16, 0.94)');
    ctx.fillStyle = botScrim;
    ctx.fillRect(0, spec.height * 0.48, spec.width, spec.height * 0.52);

    ctx.strokeStyle = 'rgba(245, 241, 232, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(42, 42, spec.width - 84, spec.height - 84);

    ctx.fillStyle = '#FAF8F3';
    ctx.font = `600 44px ${serifFont}`;
    ctx.fillText('衣序', 74, 114);
    ctx.fillStyle = 'rgba(250, 248, 243, 0.78)';
    ctx.font = `400 18px ${monoFont}`;
    ctx.fillText('ATELIER LOOKBOOK EDITION', 184, 108);

    if (showMetaStrip) {
      const rightMeta = `${subject.createdAt}  ·  ${occasionLabel}  ·  ${lightingLabel}`;
      ctx.font = `400 20px ${sansFont}`;
      const rw = ctx.measureText(rightMeta).width;
      ctx.fillStyle = 'rgba(250, 248, 243, 0.86)';
      ctx.fillText(rightMeta, spec.width - 74 - rw, 108);
    }

    ctx.strokeStyle = 'rgba(250, 248, 243, 0.26)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(74, 136);
    ctx.lineTo(spec.width - 74, 136);
    ctx.stroke();

    const titleY = showGarmentList ? 1230 : 1345;
    if (subject.includesHuashang) {
      ctx.fillStyle = '#E5C992';
      ctx.font = `500 22px ${sansFont}`;
      ctx.fillText('华裳跨模块混搭 · 东方雅韵典藏', 74, titleY - 58);
    }

    ctx.fillStyle = '#FAF8F3';
    ctx.font = `600 62px ${serifFont}`;
    ctx.fillText(fitCanvasText(ctx, subject.title, spec.width - 148), 74, titleY);

    ctx.fillStyle = 'rgba(245, 242, 234, 0.84)';
    ctx.font = `400 25px ${sansFont}`;
    ctx.fillText(fitCanvasText(ctx, tagline, spec.width - 148), 74, titleY + 46);

    if (showMetaStrip && palette.length > 0) {
      let sx = 74;
      const sy = titleY + 92;
      palette.forEach((hex) => {
        ctx.beginPath();
        ctx.arc(sx + 12, sy, 12, 0, Math.PI * 2);
        ctx.fillStyle = hex;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = 'rgba(240, 237, 230, 0.8)';
        ctx.font = `400 17px ${monoFont}`;
        ctx.fillText(hex.toUpperCase(), sx + 32, sy + 6);
        sx += 136;
      });
    }

    if (showGarmentList && garments.length > 0) {
      const stripY = 1384;
      ctx.strokeStyle = 'rgba(250, 248, 243, 0.22)';
      ctx.beginPath();
      ctx.moveTo(74, stripY - 22);
      ctx.lineTo(spec.width - 74, stripY - 22);
      ctx.stroke();

      const itemCount = Math.min(4, garments.length);
      const colW = (spec.width - 148 - (itemCount - 1) * 18) / itemCount;
      garments.slice(0, itemCount).forEach((g, idx) => {
        const gx = 74 + idx * (colW + 18);
        const thumbW = 68;
        const thumbH = 88;
        ctx.save();
        drawRoundedRectPath(ctx, gx, stripY, thumbW, thumbH, 8);
        ctx.clip();
        ctx.fillStyle = '#25262B';
        ctx.fillRect(gx, stripY, thumbW, thumbH);
        const gImg = garmentImgs[idx];
        if (gImg) {
          drawCoverImage(ctx, gImg, gx, stripY, thumbW, thumbH, 0.5);
        } else {
          ctx.fillStyle = g.primaryColor;
          ctx.fillRect(gx, stripY, thumbW, thumbH);
        }
        ctx.restore();
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1;
        drawRoundedRectPath(ctx, gx, stripY, thumbW, thumbH, 8);
        ctx.stroke();

        const tx = gx + thumbW + 14;
        const maxTw = colW - thumbW - 14;
        ctx.fillStyle = '#D8BE8C';
        ctx.font = `500 16px ${sansFont}`;
        ctx.fillText(CATEGORY_LABELS[g.category].slice(0, 2), tx, stripY + 24);
        ctx.fillStyle = '#FAF8F3';
        ctx.font = `500 20px ${sansFont}`;
        ctx.fillText(fitCanvasText(ctx, g.name, maxTw), tx, stripY + 52);
        ctx.fillStyle = 'rgba(232, 229, 222, 0.72)';
        ctx.font = `400 16px ${sansFont}`;
        ctx.fillText(FABRIC_LABELS[g.fabric], tx, stripY + 78);
      });
    }

    ctx.fillStyle = 'rgba(245, 242, 234, 0.56)';
    ctx.font = `400 16px ${sansFont}`;
    ctx.fillText('衣序数字衣橱 · 2.5D 空间试衣镜高清成片', 74, spec.height - 64);
  } else if (template === 'gallery-card') {
    // Minimalist Gallery Share Card (1200 x 1500)
    ctx.fillStyle = paperBg;
    ctx.fillRect(0, 0, spec.width, spec.height);

    ctx.strokeStyle = hairline;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(36, 36, spec.width - 72, spec.height - 72);

    ctx.fillStyle = inkPrimary;
    ctx.font = `600 38px ${serifFont}`;
    ctx.fillText('衣序', 72, 102);

    ctx.fillStyle = inkMuted;
    ctx.font = `400 18px ${monoFont}`;
    ctx.fillText('CURATED OUTFIT ARCHIVE', 166, 97);

    if (showMetaStrip) {
      const meta = `${subject.createdAt} · ${occasionLabel}`;
      ctx.font = `400 20px ${sansFont}`;
      const mw = ctx.measureText(meta).width;
      ctx.fillText(meta, spec.width - 72 - mw, 97);
    }

    const photoX = 72;
    const photoY = 132;
    const photoW = spec.width - 144;
    const photoH = 856;
    drawHeroOrFlatlay(photoX, photoY, photoW, photoH, 12);
    ctx.strokeStyle = hairline;
    ctx.lineWidth = 1;
    drawRoundedRectPath(ctx, photoX, photoY, photoW, photoH, 12);
    ctx.stroke();

    if (subject.includesHuashang) {
      ctx.fillStyle = 'rgba(28, 38, 50, 0.88)';
      drawRoundedRectPath(ctx, photoX + 22, photoY + 22, 168, 40, 6);
      ctx.fill();
      ctx.fillStyle = '#F5F2EA';
      ctx.font = `500 18px ${sansFont}`;
      ctx.fillText('含华裳收藏混搭', photoX + 42, photoY + 48);
    }

    const bodyTop = 1044;
    ctx.fillStyle = accentBrass;
    ctx.font = `500 19px ${sansFont}`;
    ctx.fillText(
      showMetaStrip
        ? `${occasionLabel}  ·  ${lightingLabel}  ·  ${garments.length} 件成套搭配`
        : `${garments.length} 件精选搭配`,
      72,
      bodyTop,
    );

    ctx.fillStyle = inkPrimary;
    ctx.font = `600 48px ${serifFont}`;
    ctx.fillText(fitCanvasText(ctx, subject.title, spec.width - 144), 72, bodyTop + 56);

    ctx.fillStyle = inkMuted;
    ctx.font = `400 23px ${sansFont}`;
    ctx.fillText(fitCanvasText(ctx, tagline, spec.width - 144), 72, bodyTop + 98);

    ctx.strokeStyle = hairline;
    ctx.beginPath();
    ctx.moveTo(72, bodyTop + 128);
    ctx.lineTo(spec.width - 72, bodyTop + 128);
    ctx.stroke();

    if (showGarmentList && garments.length > 0) {
      const thumbY = bodyTop + 154;
      const thumbSize = 112;
      garments.slice(0, 4).forEach((g, idx) => {
        const tx = 72 + idx * (thumbSize + 16);
        ctx.save();
        drawRoundedRectPath(ctx, tx, thumbY, thumbSize, thumbSize + 18, 10);
        ctx.clip();
        ctx.fillStyle = isDark ? '#23242A' : '#ECEAE2';
        ctx.fillRect(tx, thumbY, thumbSize, thumbSize + 18);
        const gImg = garmentImgs[idx];
        if (gImg) {
          drawCoverImage(ctx, gImg, tx, thumbY, thumbSize, thumbSize + 18, 0.5);
        } else {
          ctx.fillStyle = g.primaryColor;
          ctx.fillRect(tx, thumbY, thumbSize, thumbSize + 18);
        }
        ctx.restore();
        ctx.strokeStyle = hairline;
        drawRoundedRectPath(ctx, tx, thumbY, thumbSize, thumbSize + 18, 10);
        ctx.stroke();

        ctx.fillStyle = inkMuted;
        ctx.font = `400 15px ${sansFont}`;
        ctx.fillText(
          fitCanvasText(ctx, `${CATEGORY_LABELS[g.category].slice(0, 2)} · ${g.name}`, thumbSize),
          tx,
          thumbY + thumbSize + 44,
        );
      });

      const rightX = 638;
      ctx.fillStyle = inkPrimary;
      ctx.font = `600 20px ${sansFont}`;
      ctx.fillText('配色与织物色板', rightX, thumbY + 24);

      palette.forEach((hex, idx) => {
        const py = thumbY + 56 + idx * 32;
        if (py > spec.height - 96) return;
        ctx.beginPath();
        ctx.arc(rightX + 10, py - 5, 9, 0, Math.PI * 2);
        ctx.fillStyle = hex;
        ctx.fill();
        ctx.strokeStyle = hairline;
        ctx.stroke();

        ctx.fillStyle = inkMuted;
        ctx.font = `400 17px ${monoFont}`;
        ctx.fillText(hex.toUpperCase(), rightX + 30, py);

        const matchG = garments[idx];
        if (matchG) {
          ctx.fillStyle = inkPrimary;
          ctx.font = `400 17px ${sansFont}`;
          ctx.fillText(
            fitCanvasText(ctx, `${FABRIC_LABELS[matchG.fabric]} · ${matchG.name}`, 360),
            rightX + 126,
            py,
          );
        }
      });
    }

    ctx.fillStyle = inkMuted;
    ctx.font = `400 17px ${sansFont}`;
    ctx.fillText('衣序 · 个人私密数字衣橱分享卡片', 72, spec.height - 62);
    const rightTag = 'HIGH-RES STUDIO CARD';
    ctx.font = `400 15px ${monoFont}`;
    const rtw = ctx.measureText(rightTag).width;
    ctx.fillText(rightTag, spec.width - 72 - rtw, spec.height - 62);
  } else {
    // 9:16 Vertical Story Share Poster (1080 x 1920)
    const storyBg = isDark ? '#121317' : '#F3F0E8';
    ctx.fillStyle = storyBg;
    ctx.fillRect(0, 0, spec.width, spec.height);

    ctx.strokeStyle = isDark ? 'rgba(210, 180, 124, 0.34)' : 'rgba(138, 109, 59, 0.32)';
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 36, spec.width - 72, spec.height - 72);

    ctx.fillStyle = inkPrimary;
    ctx.font = `600 42px ${serifFont}`;
    ctx.fillText('衣序', 72, 112);

    ctx.fillStyle = accentBrass;
    ctx.font = `400 18px ${monoFont}`;
    ctx.fillText('OOTD STORY · LOOKBOOK', 174, 106);

    if (showMetaStrip) {
      ctx.fillStyle = inkMuted;
      ctx.font = `400 20px ${monoFont}`;
      const dtW = ctx.measureText(subject.createdAt).width;
      ctx.fillText(subject.createdAt, spec.width - 72 - dtW, 106);
    }

    const pX = 72;
    const pY = 148;
    const pW = spec.width - 144;
    const pH = 1170;
    drawHeroOrFlatlay(pX, pY, pW, pH, 16);

    const photoFade = ctx.createLinearGradient(0, pY + pH - 180, 0, pY + pH);
    photoFade.addColorStop(0, 'rgba(0,0,0,0)');
    photoFade.addColorStop(1, isDark ? 'rgba(18,19,23,0.72)' : 'rgba(20,20,22,0.48)');
    ctx.save();
    drawRoundedRectPath(ctx, pX, pY, pW, pH, 16);
    ctx.clip();
    ctx.fillStyle = photoFade;
    ctx.fillRect(pX, pY + pH - 180, pW, 180);
    if (showMetaStrip) {
      ctx.fillStyle = '#FAF8F3';
      ctx.font = `500 21px ${sansFont}`;
      ctx.fillText(`${occasionLabel}  ·  ${lightingLabel}`, pX + 28, pY + pH - 28);
    }
    ctx.restore();

    const infoY = 1384;
    ctx.fillStyle = inkPrimary;
    ctx.font = `600 54px ${serifFont}`;
    ctx.fillText(fitCanvasText(ctx, subject.title, spec.width - 144), 72, infoY);

    ctx.fillStyle = inkMuted;
    ctx.font = `400 24px ${sansFont}`;
    ctx.fillText(fitCanvasText(ctx, tagline, spec.width - 144), 72, infoY + 46);

    if (showMetaStrip && palette.length > 0) {
      let px = 72;
      const py = infoY + 94;
      palette.forEach((hex) => {
        ctx.beginPath();
        ctx.arc(px + 12, py, 12, 0, Math.PI * 2);
        ctx.fillStyle = hex;
        ctx.fill();
        ctx.strokeStyle = hairline;
        ctx.stroke();
        ctx.fillStyle = inkMuted;
        ctx.font = `400 17px ${monoFont}`;
        ctx.fillText(hex.toUpperCase(), px + 32, py + 6);
        px += 136;
      });
    }

    if (showGarmentList && garments.length > 0) {
      const rowY = 1528;
      const count = Math.min(4, garments.length);
      const cardGap = 16;
      const cardW = (spec.width - 144 - (count - 1) * cardGap) / count;
      garments.slice(0, count).forEach((g, idx) => {
        const cx = 72 + idx * (cardW + cardGap);
        ctx.save();
        drawRoundedRectPath(ctx, cx, rowY, cardW, 210, 12);
        ctx.clip();
        ctx.fillStyle = isDark ? '#1E2026' : '#ECE9E1';
        ctx.fillRect(cx, rowY, cardW, 210);
        const gImg = garmentImgs[idx];
        if (gImg) {
          drawCoverImage(ctx, gImg, cx, rowY, cardW, 210, 0.5);
        } else {
          ctx.fillStyle = g.primaryColor;
          ctx.fillRect(cx, rowY, cardW, 210);
        }
        ctx.restore();
        ctx.strokeStyle = hairline;
        drawRoundedRectPath(ctx, cx, rowY, cardW, 210, 12);
        ctx.stroke();

        ctx.fillStyle = accentBrass;
        ctx.font = `500 16px ${sansFont}`;
        ctx.fillText(CATEGORY_LABELS[g.category].slice(0, 2), cx, rowY + 238);

        ctx.fillStyle = inkPrimary;
        ctx.font = `500 19px ${sansFont}`;
        ctx.fillText(fitCanvasText(ctx, g.name, cardW), cx, rowY + 266);
      });
    }

    ctx.fillStyle = inkMuted;
    ctx.font = `400 18px ${sansFont}`;
    ctx.fillText('衣序 · 2.5D 试衣镜高定穿搭海报', 72, spec.height - 66);
  }

  return {
    pngDataUrl: canvas.toDataURL('image/png', 1.0),
    jpegDataUrl: canvas.toDataURL('image/jpeg', 0.94),
    width: spec.width,
    height: spec.height,
  };
}
