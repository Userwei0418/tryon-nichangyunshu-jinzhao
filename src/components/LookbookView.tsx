import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Heart,
  Image as ImageIcon,
  Layers,
  Loader2,
  Plus,
  Share2,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  Garment,
  GarmentStatus,
  OccasionId,
  OutfitSelection,
  SavedLook,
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
  resolveMirrorLook,
  resolveWornGarments,
} from '../utils/wardrobeLogic';
import { GarmentVisual } from './GarmentVisual';

type PosterTemplateId = 'magazine' | 'gallery-card' | 'story';
type PosterTone = 'paper' | 'obsidian';

const POSTER_TEMPLATES: Record<
  PosterTemplateId,
  {
    id: PosterTemplateId;
    label: string;
    ratioLabel: string;
    width: number;
    height: number;
    subtitle: string;
  }
> = {
  magazine: {
    id: 'magazine',
    label: '杂志封面大片',
    ratioLabel: '3:4',
    width: 1200,
    height: 1600,
    subtitle: '高清人物画幅与底栏排印，适合小红书与画册留档',
  },
  'gallery-card': {
    id: 'gallery-card',
    label: '画廊分享卡片',
    ratioLabel: '4:5',
    width: 1200,
    height: 1500,
    subtitle: '留白画框、单品缩略图与色板全览，适合社群分享',
  },
  story: {
    id: 'story',
    label: '竖屏动态海报',
    ratioLabel: '9:16',
    width: 1080,
    height: 1920,
    subtitle: '全屏竖版沉浸大片，适合朋友圈与动态封面',
  },
};

function loadPosterImage(src: string): Promise<HTMLImageElement | null> {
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

function fitCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

async function renderEditorialLookPoster(params: {
  look: SavedLook;
  garments: Garment[];
  heroImageUrl: string;
  template: PosterTemplateId;
  tone: PosterTone;
  customTagline: string;
  showGarmentList: boolean;
  showMetaStrip: boolean;
}): Promise<string> {
  const {
    look,
    garments,
    heroImageUrl,
    template,
    tone,
    customTagline,
    showGarmentList,
    showMetaStrip,
  } = params;

  const spec = POSTER_TEMPLATES[template];
  const canvas = document.createElement('canvas');
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const serifFont = '"Cormorant Garamond", "Noto Serif SC", Georgia, serif';
  const sansFont = '"Plus Jakarta Sans", "PingFang SC", "Hiragino Sans GB", sans-serif';
  const monoFont = '"JetBrains Mono", ui-monospace, monospace';

  const isDark = tone === 'obsidian';
  const paperBg = isDark ? '#141518' : '#F6F4EE';
  const inkPrimary = isDark ? '#F5F3EE' : '#161618';
  const inkMuted = isDark ? '#ACA9A0' : '#66635C';
  const hairline = isDark ? 'rgba(245, 243, 238, 0.16)' : 'rgba(22, 22, 24, 0.14)';
  const accentBrass = isDark ? '#D2B47C' : '#8A6D3B';

  const [heroImg, ...garmentImgs] = await Promise.all([
    loadPosterImage(heroImageUrl),
    ...garments.slice(0, 4).map((g) => (g.imageUrl ? loadPosterImage(g.imageUrl) : Promise.resolve(null))),
  ]);

  const palette = Array.from(
    new Set(garments.map((g) => g.primaryColor).filter(Boolean)),
  ).slice(0, 5);
  const occasionLabel = look.occasion ? OCCASION_META[look.occasion].label : '日常精选';
  const lightingLabel = LIGHTING_META[look.lightingMood].label;
  const tagline =
    customTagline.trim() ||
    look.note?.trim() ||
    `${occasionLabel} · ${garments.map((g) => FABRIC_LABELS[g.fabric]).slice(0, 3).join(' / ')}`;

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
      // Fallback 2x2 editorial flat-lay grid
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

  if (template === 'magazine') {
    // Full-bleed luxury magazine cover (1200 x 1600)
    drawHeroOrFlatlay(0, 0, spec.width, spec.height, 0);

    // Top subtle editorial masthead scrim
    const topScrim = ctx.createLinearGradient(0, 0, 0, 260);
    topScrim.addColorStop(0, 'rgba(14, 15, 18, 0.62)');
    topScrim.addColorStop(1, 'rgba(14, 15, 18, 0)');
    ctx.fillStyle = topScrim;
    ctx.fillRect(0, 0, spec.width, 260);

    // Bottom measured contrast scrim (WCAG AA+ over any garment luminance)
    const botScrim = ctx.createLinearGradient(0, spec.height * 0.48, 0, spec.height);
    botScrim.addColorStop(0, 'rgba(14, 15, 18, 0)');
    botScrim.addColorStop(0.55, 'rgba(14, 15, 18, 0.68)');
    botScrim.addColorStop(1, 'rgba(12, 13, 16, 0.94)');
    ctx.fillStyle = botScrim;
    ctx.fillRect(0, spec.height * 0.48, spec.width, spec.height * 0.52);

    // Inner editorial framing hairline
    ctx.strokeStyle = 'rgba(245, 241, 232, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(42, 42, spec.width - 84, spec.height - 84);

    // Masthead
    ctx.fillStyle = '#FAF8F3';
    ctx.font = `600 44px ${serifFont}`;
    ctx.fillText('衣序', 74, 114);
    ctx.fillStyle = 'rgba(250, 248, 243, 0.78)';
    ctx.font = `400 18px ${monoFont}`;
    ctx.fillText('ATELIER LOOKBOOK EDITION', 184, 108);

    if (showMetaStrip) {
      const rightMeta = `${look.createdAt}  ·  ${occasionLabel}  ·  ${lightingLabel}`;
      ctx.font = `400 20px ${sansFont}`;
      const rw = ctx.measureText(rightMeta).width;
      ctx.fillStyle = 'rgba(250, 248, 243, 0.86)';
      ctx.fillText(rightMeta, spec.width - 74 - rw, 108);
    }

    // Horizontal top divider
    ctx.strokeStyle = 'rgba(250, 248, 243, 0.26)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(74, 136);
    ctx.lineTo(spec.width - 74, 136);
    ctx.stroke();

    // Optional Huashang editorial kicker
    const titleY = showGarmentList ? 1230 : 1345;
    if (look.includesHuashang) {
      ctx.fillStyle = '#E5C992';
      ctx.font = `500 22px ${sansFont}`;
      ctx.fillText('华裳跨模块混搭 · 东方雅韵典藏', 74, titleY - 58);
    }

    // Primary Display Title
    ctx.fillStyle = '#FAF8F3';
    ctx.font = `600 62px ${serifFont}`;
    ctx.fillText(fitCanvasText(ctx, look.title, spec.width - 148), 74, titleY);

    // Styling tagline
    ctx.fillStyle = 'rgba(245, 242, 234, 0.84)';
    ctx.font = `400 25px ${sansFont}`;
    ctx.fillText(fitCanvasText(ctx, tagline, spec.width - 148), 74, titleY + 46);

    // Palette swatch row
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

    // Garment breakdown & thumbnail strip at bottom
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

    // Colophon footer
    ctx.fillStyle = 'rgba(245, 242, 234, 0.56)';
    ctx.font = `400 16px ${sansFont}`;
    ctx.fillText('衣序数字衣橱 · 2.5D 空间试衣镜高清成片', 74, spec.height - 64);
  } else if (template === 'gallery-card') {
    // Minimalist Gallery Share Card (1200 x 1500)
    ctx.fillStyle = paperBg;
    ctx.fillRect(0, 0, spec.width, spec.height);

    // Subtle gallery mat hairline
    ctx.strokeStyle = hairline;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(36, 36, spec.width - 72, spec.height - 72);

    // Top Header
    ctx.fillStyle = inkPrimary;
    ctx.font = `600 38px ${serifFont}`;
    ctx.fillText('衣序', 72, 102);

    ctx.fillStyle = inkMuted;
    ctx.font = `400 18px ${monoFont}`;
    ctx.fillText('CURATED OUTFIT ARCHIVE', 166, 97);

    if (showMetaStrip) {
      const meta = `${look.createdAt} · ${occasionLabel}`;
      ctx.font = `400 20px ${sansFont}`;
      const mw = ctx.measureText(meta).width;
      ctx.fillText(meta, spec.width - 72 - mw, 97);
    }

    // Framed Portrait Canvas
    const photoX = 72;
    const photoY = 132;
    const photoW = spec.width - 144;
    const photoH = 856;
    drawHeroOrFlatlay(photoX, photoY, photoW, photoH, 12);
    ctx.strokeStyle = hairline;
    ctx.lineWidth = 1;
    drawRoundedRectPath(ctx, photoX, photoY, photoW, photoH, 12);
    ctx.stroke();

    // Subtle Huashang annotation inside mat corner
    if (look.includesHuashang) {
      ctx.fillStyle = 'rgba(28, 38, 50, 0.88)';
      drawRoundedRectPath(ctx, photoX + 22, photoY + 22, 168, 40, 6);
      ctx.fill();
      ctx.fillStyle = '#F5F2EA';
      ctx.font = `500 18px ${sansFont}`;
      ctx.fillText('含华裳收藏混搭', photoX + 42, photoY + 48);
    }

    // Lower Catalog Area
    const bodyTop = 1044;
    ctx.fillStyle = accentBrass;
    ctx.font = `500 19px ${sansFont}`;
    ctx.fillText(
      showMetaStrip ? `${occasionLabel}  ·  ${lightingLabel}  ·  ${garments.length} 件成套搭配` : `${garments.length} 件精选搭配`,
      72,
      bodyTop,
    );

    ctx.fillStyle = inkPrimary;
    ctx.font = `600 48px ${serifFont}`;
    ctx.fillText(fitCanvasText(ctx, look.title, spec.width - 144), 72, bodyTop + 56);

    ctx.fillStyle = inkMuted;
    ctx.font = `400 23px ${sansFont}`;
    ctx.fillText(fitCanvasText(ctx, tagline, spec.width - 144), 72, bodyTop + 98);

    // Hairline divider
    ctx.strokeStyle = hairline;
    ctx.beginPath();
    ctx.moveTo(72, bodyTop + 128);
    ctx.lineTo(spec.width - 72, bodyTop + 128);
    ctx.stroke();

    if (showGarmentList && garments.length > 0) {
      // Left: garment thumbnails (up to 4)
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

      // Right: palette & colophon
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

    // Bottom colophon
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

    // Architectural outer brass frame
    ctx.strokeStyle = isDark ? 'rgba(210, 180, 124, 0.34)' : 'rgba(138, 109, 59, 0.32)';
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 36, spec.width - 72, spec.height - 72);

    // Top Masthead
    ctx.fillStyle = inkPrimary;
    ctx.font = `600 42px ${serifFont}`;
    ctx.fillText('衣序', 72, 112);

    ctx.fillStyle = accentBrass;
    ctx.font = `400 18px ${monoFont}`;
    ctx.fillText('OOTD STORY · LOOKBOOK', 174, 106);

    if (showMetaStrip) {
      ctx.fillStyle = inkMuted;
      ctx.font = `400 20px ${monoFont}`;
      const dtW = ctx.measureText(look.createdAt).width;
      ctx.fillText(look.createdAt, spec.width - 72 - dtW, 106);
    }

    // Tall Full-Body Editorial Photo
    const pX = 72;
    const pY = 148;
    const pW = spec.width - 144;
    const pH = 1170;
    drawHeroOrFlatlay(pX, pY, pW, pH, 16);

    // Subtle bottom fade inside photo for seamless framing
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

    // Title & Tagline Section
    const infoY = 1384;
    ctx.fillStyle = inkPrimary;
    ctx.font = `600 54px ${serifFont}`;
    ctx.fillText(fitCanvasText(ctx, look.title, spec.width - 144), 72, infoY);

    ctx.fillStyle = inkMuted;
    ctx.font = `400 24px ${sansFont}`;
    ctx.fillText(fitCanvasText(ctx, tagline, spec.width - 144), 72, infoY + 46);

    // Palette bar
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

    // Bottom 4-slot Garment Strip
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

    // Colophon
    ctx.fillStyle = inkMuted;
    ctx.font = `400 18px ${sansFont}`;
    ctx.fillText('衣序 · 2.5D 试衣镜高定穿搭海报', 72, spec.height - 66);
  }

  return canvas.toDataURL('image/png', 1.0);
}

export type OutfitsSubTab = 'calendar' | 'looks' | 'insights';

interface LookbookViewProps {
  wardrobe: Garment[];
  looks: SavedLook[];
  wearLogs: WearLog[];
  todayDate: string;
  initialSubTab?: OutfitsSubTab;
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

  // Editorial Lookbook Poster & Share Card Studio state
  const [posterLookId, setPosterLookId] = useState<string | null>(null);
  const [posterTemplate, setPosterTemplate] = useState<PosterTemplateId>('magazine');
  const [posterTone, setPosterTone] = useState<PosterTone>('paper');
  const [posterTagline, setPosterTagline] = useState('');
  const [posterShowGarments, setPosterShowGarments] = useState(true);
  const [posterShowMeta, setPosterShowMeta] = useState(true);
  const [posterPreviewUrl, setPosterPreviewUrl] = useState<string | null>(null);
  const [posterRendering, setPosterRendering] = useState(false);
  const [posterCopied, setPosterCopied] = useState(false);
  const [confirmDeleteLookId, setConfirmDeleteLookId] = useState<string | null>(null);

  useEffect(() => {
    if (!confirmDeleteLookId) return;
    const timer = window.setTimeout(() => setConfirmDeleteLookId(null), 3200);
    return () => window.clearTimeout(timer);
  }, [confirmDeleteLookId]);

  useEffect(() => {
    if (!posterLookId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPosterLookId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [posterLookId]);

  const activePosterLook = useMemo(
    () => (posterLookId ? looks.find((l) => l.id === posterLookId) ?? null : null),
    [looks, posterLookId],
  );

  const activePosterGarments = useMemo(
    () => (activePosterLook ? resolveWornGarments(activePosterLook.outfit, wardrobe).list : []),
    [activePosterLook, wardrobe],
  );

  const activePosterHeroUrl = useMemo(() => {
    if (!activePosterLook) return '';
    if (activePosterLook.snapshotDataUrl) return activePosterLook.snapshotDataUrl;
    return resolveMirrorLook(activePosterLook.outfit, wardrobe).asset.imageUrl;
  }, [activePosterLook, wardrobe]);

  useEffect(() => {
    if (!activePosterLook) {
      setPosterPreviewUrl(null);
      return;
    }
    let cancelled = false;
    setPosterRendering(true);
    renderEditorialLookPoster({
      look: activePosterLook,
      garments: activePosterGarments,
      heroImageUrl: activePosterHeroUrl,
      template: posterTemplate,
      tone: posterTone,
      customTagline: posterTagline,
      showGarmentList: posterShowGarments,
      showMetaStrip: posterShowMeta,
    })
      .then((url) => {
        if (!cancelled) {
          setPosterPreviewUrl(url);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setPosterRendering(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [
    activePosterLook,
    activePosterGarments,
    activePosterHeroUrl,
    posterTemplate,
    posterTone,
    posterTagline,
    posterShowGarments,
    posterShowMeta,
  ]);

  const openPosterStudio = (look: SavedLook) => {
    setPosterLookId(look.id);
    setPosterTagline(look.note ?? '');
    setPosterTone(
      look.lightingMood === 'runway-dark' || look.lightingMood === 'tokyo-night'
        ? 'obsidian'
        : 'paper',
    );
    setPosterCopied(false);
  };

  const handleDownloadPoster = () => {
    if (!activePosterLook || !posterPreviewUrl) return;
    const spec = POSTER_TEMPLATES[posterTemplate];
    const safeTitle = activePosterLook.title.replace(/[^\u4e00-\u9fa5a-zA-Z0-9_-]+/g, '-');
    const a = document.createElement('a');
    a.href = posterPreviewUrl;
    a.download = `衣序大片-${safeTitle}-${spec.width}x${spec.height}.png`;
    a.click();
  };

  const handleCopyShareCaption = async () => {
    if (!activePosterLook) return;
    const occasion = activePosterLook.occasion
      ? OCCASION_META[activePosterLook.occasion].label
      : '日常穿搭';
    const pieces = activePosterGarments
      .map((g) => `${CATEGORY_LABELS[g.category].slice(0, 2)}「${g.name}」`)
      .join(' + ');
    const hexes = Array.from(new Set(activePosterGarments.map((g) => g.primaryColor))).join(' / ');
    const caption = [
      `【衣序今日穿搭 · ${activePosterLook.title}】`,
      `场合与光影：${occasion} · ${LIGHTING_META[activePosterLook.lightingMood].label}`,
      pieces ? `单品清单：${pieces}` : '',
      hexes ? `主配色板：${hexes}` : '',
      posterTagline.trim() ? `穿搭笔记：${posterTagline.trim()}` : '',
      '#衣序数字衣橱 #今日穿搭 #OOTD',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(caption);
      setPosterCopied(true);
      window.setTimeout(() => setPosterCopied(false), 2200);
    } catch {
      setPosterCopied(true);
      window.setTimeout(() => setPosterCopied(false), 2200);
    }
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
                  onClick={() => openPosterStudio(filteredLooks[0] ?? looks[0])}
                  data-testid="open-poster-studio-toolbar-btn"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#C6B38E] bg-[#FAF6EC] text-[#5C4825] hover:border-[#8A6D3B] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>一键生成穿搭海报</span>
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
                          onClick={() => openPosterStudio(look)}
                          aria-label={`生成 ${look.title} 穿搭海报与分享卡片`}
                          title="一键生成穿搭海报与分享卡片"
                          data-testid={`generate-poster-btn-${look.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium rounded-lg border border-[#CBB894] bg-[#FAF6EE] text-[#5E4A26] hover:border-[#8A6D3B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>海报</span>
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
      {/* Editorial Lookbook Poster & Share Card Studio Modal */}
      {activePosterLook && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lookbook-poster-title"
          data-testid="lookbook-poster-modal"
          onClick={() => setPosterLookId(null)}
        >
          <div
            className="w-full max-w-5xl max-h-[92vh] overflow-y-auto atelier-scroll rounded-xl bg-[#FAF9F6] border border-[#DDD8CC] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-[#E5E2DA]">
              <div>
                <p className="text-xs text-[#7A633C] font-medium">
                  衣序编辑部 · 高清海报与分享卡片工作室
                </p>
                <h2
                  id="lookbook-poster-title"
                  className="font-display text-2xl font-semibold text-[#161618] mt-0.5"
                >
                  {activePosterLook.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPosterLookId(null)}
                aria-label="关闭海报工作室"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-[#5A5955] hover:text-[#161618] hover:bg-black/5 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Studio 2-Column Body */}
            <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: Live High-Res Poster Preview */}
              <div className="lg:col-span-7 rounded-xl bg-[#ECE9E1] border border-[#DFDCD3] p-4 sm:p-5 flex flex-col items-center justify-center gap-3">
                <div className="relative w-full flex items-center justify-center min-h-[420px] sm:min-h-[500px]">
                  {posterPreviewUrl ? (
                    <img
                      src={posterPreviewUrl}
                      alt={`${activePosterLook.title} 高清穿搭海报预览`}
                      data-testid="poster-preview-image"
                      className="max-h-[520px] w-auto rounded-lg shadow-lg border border-black/10 object-contain"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-xs text-[#6E6C66]">
                      <Loader2 className="w-5 h-5 animate-spin text-[#8A6D3B]" />
                      <span>正在排版高清穿搭大片…</span>
                    </div>
                  )}
                  {posterRendering && posterPreviewUrl && (
                    <div className="absolute top-2.5 right-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#161618]/85 text-[#FAF9F6] text-[11px]">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>实时重绘中</span>
                    </div>
                  )}
                </div>

                <div className="w-full flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#66635C] pt-1 border-t border-[#DEDAD0]">
                  <span className="font-mono-num">
                    输出规格：{POSTER_TEMPLATES[posterTemplate].width} ×{' '}
                    {POSTER_TEMPLATES[posterTemplate].height} px · 无损 PNG
                  </span>
                  <span>
                    比例 {POSTER_TEMPLATES[posterTemplate].ratioLabel} · 含{' '}
                    {activePosterGarments.length} 件单品档案
                  </span>
                </div>
              </div>

              {/* Right: Editorial Controls & Export Actions */}
              <div className="lg:col-span-5 space-y-5">
                {/* Switch Look inside Studio */}
                {looks.length > 1 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#161618]">切换搭配作品</p>
                    <div className="flex flex-wrap gap-1.5">
                      {looks.slice(0, 6).map((item) => {
                        const active = item.id === activePosterLook.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => openPosterStudio(item)}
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

                {/* Template Selector */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#161618]">版式与画幅模板</p>
                  <div
                    className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[#EAE7DF]"
                    role="tablist"
                    aria-label="海报版式切换"
                  >
                    {(Object.keys(POSTER_TEMPLATES) as PosterTemplateId[]).map((tplId) => {
                      const tpl = POSTER_TEMPLATES[tplId];
                      const active = posterTemplate === tplId;
                      return (
                        <button
                          key={tplId}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setPosterTemplate(tplId)}
                          className={`px-2 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-white text-[#161618] shadow-xs'
                              : 'text-[#5E5C56] hover:text-[#161618]'
                          }`}
                        >
                          {tpl.label.slice(0, 4)} · {tpl.ratioLabel}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[#6E6C66]">
                    {POSTER_TEMPLATES[posterTemplate].subtitle}
                  </p>
                </div>

                {/* Paper vs Dark Mood Tone */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#161618]">卡片影调基底</p>
                  <div className="grid grid-cols-2 gap-2" role="group" aria-label="海报影调">
                    {(
                      [
                        ['paper', '画廊暖纸', '#F6F4EE'],
                        ['obsidian', '夜色秀场', '#15161A'],
                      ] as const
                    ).map(([toneId, label, swatch]) => {
                      const active = posterTone === toneId;
                      return (
                        <button
                          key={toneId}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setPosterTone(toneId)}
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

                {/* Custom Editorial Caption */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="poster-tagline-input"
                    className="block text-xs font-semibold text-[#161618]"
                  >
                    海报穿搭寄语（实时印制）
                  </label>
                  <input
                    id="poster-tagline-input"
                    type="text"
                    value={posterTagline}
                    onChange={(e) => setPosterTagline(e.target.value)}
                    placeholder="例如：微凉午后的松弛层次，真丝垂坠与精纺羊毛的克制碰撞"
                    maxLength={48}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[#DAD7CF] bg-white text-[#161618] focus:outline-none focus:border-[#18181B]"
                  />
                </div>

                {/* Metadata & Garment Strip Toggles */}
                <div className="space-y-2 pt-1 border-t border-[#E6E3DB]">
                  <label className="flex items-center justify-between gap-2 text-xs text-[#3C3A36] cursor-pointer py-1">
                    <span>展示单品裁切缩略图与面料清单</span>
                    <input
                      type="checkbox"
                      checked={posterShowGarments}
                      onChange={(e) => setPosterShowGarments(e.target.checked)}
                      className="accent-[#18181B] w-4 h-4"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 text-xs text-[#3C3A36] cursor-pointer py-1">
                    <span>展示主配色板、拍摄日期与场景光影</span>
                    <input
                      type="checkbox"
                      checked={posterShowMeta}
                      onChange={(e) => setPosterShowMeta(e.target.checked)}
                      className="accent-[#18181B] w-4 h-4"
                    />
                  </label>
                </div>

                {/* High-Res Download & Share Actions */}
                <div className="space-y-2.5 pt-2 border-t border-[#E6E3DB]">
                  <button
                    type="button"
                    disabled={!posterPreviewUrl || posterRendering}
                    onClick={handleDownloadPoster}
                    data-testid="poster-download-btn"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-xs font-medium rounded-lg bg-[#18181B] text-[#F4F4F2] hover:bg-[#2E2E33] transition-colors cursor-pointer disabled:opacity-45"
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      下载高清穿搭大片（{POSTER_TEMPLATES[posterTemplate].width}×
                      {POSTER_TEMPLATES[posterTemplate].height} PNG）
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyShareCaption}
                    data-testid="poster-copy-caption-btn"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-[#D4D0C7] bg-white text-[#161618] hover:border-[#18181B] transition-colors cursor-pointer"
                  >
                    {posterCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#7A633C]" />
                        <span>已复制小红书 / 朋友圈穿搭文案</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>一键复制穿搭文案与单品清单</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
