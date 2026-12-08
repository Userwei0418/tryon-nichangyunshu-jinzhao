import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

import {
  sanitizeDecomposedItems,
  validateUploadedImagePayload,
} from './src/utils/decomposeLogic';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const isProduction = process.env.NODE_ENV === 'production';

function createGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function generateWithTransientRetry(
  ai: GoogleGenAI,
  params: {
    contents: unknown;
    responseSchema: Record<string, unknown>;
  },
) {
  const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel; delayMs: number }> = [
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, delayMs: 0 },
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, delayMs: 450 },
    { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 250 },
  ];

  let lastError: unknown = null;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await new Promise((r) => setTimeout(r, attempt.delayMs));
    }
    try {
      const response = await ai.models.generateContent({
        model: attempt.model,
        contents: params.contents as never,
        config: {
          thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
          responseMimeType: 'application/json',
          responseSchema: params.responseSchema as never,
        },
      });
      return { response, model: attempt.model };
    } catch (err) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      // Only retry / failover on transient overload (503/500/429)
      if (status !== 503 && status !== 500 && status !== 429) {
        throw err;
      }
    }
  }
  throw lastError;
}

function formatGeminiError(error: unknown, fallback: string): { status: number; message: string } {
  const status = Number((error as { status?: number })?.status);
  if (status === 400 || status === 403) {
    return {
      status,
      message: 'API Key 无效或权限不足，请在 Settings > Secrets 中核对 Gemini API Key。',
    };
  }
  if (status === 429) {
    return {
      status: 429,
      message: '当前调用频次达到上限，请稍后再试或在 Settings > Secrets 升级配额。',
    };
  }
  if (status === 503) {
    return {
      status: 503,
      message: '云端 Gemini 模型当前并发较高，请数秒后点击重试。',
    };
  }
  return { status: 502, message: fallback };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Multimodal garment scanner: analyzes uploaded single garment photo
  app.post('/api/wardrobe/analyze', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: '未检测到 Gemini API Key，当前已自动使用本地画布提取颜色与面料纹路，你可直接微调标签后入柜。',
        code: 'NO_API_KEY',
      });
    }

    const { imageBase64, mimeType } = req.body as {
      imageBase64?: unknown;
      mimeType?: unknown;
    };

    const validated = validateUploadedImagePayload(imageBase64, mimeType);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }

    try {
      const { response } = await generateWithTransientRetry(ai, {
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: validated.mimeType,
                data: validated.cleanBase64,
              },
            },
            {
              text:
                '你是一位高级私人衣橱数字化顾问。请分析这张用户实拍的衣物照片，识别它的中文名称（简短高级，例如“炭灰羊毛廓形西装”）、品类(category)、最接近的3D版型(silhouette)、面料材质(fabric)、主色Hex(primaryColor)、次色Hex(accentColor)、适用季节(season)、风格关键词(styleNote，20字以内中文)。请严格按JSON返回。',
            },
          ],
        },
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            category: {
              type: Type.STRING,
              description: 'One of: top, outerwear, bottom, dress, shoes',
            },
            silhouette: {
              type: Type.STRING,
              description:
                'One of: knit, shirt, tee, coat, blazer, jacket, trousers, wide-pants, skirt, dress, boots, loafers',
            },
            fabric: {
              type: Type.STRING,
              description: 'One of: wool, knit, denim, silk, cotton, leather',
            },
            primaryColor: { type: Type.STRING, description: 'Hex color like #3A3D42' },
            accentColor: { type: Type.STRING, description: 'Hex color like #8B857C' },
            season: {
              type: Type.STRING,
              description: 'One of: 四季, 春秋, 夏季, 冬季',
            },
            styleNote: { type: Type.STRING },
          },
          required: [
            'name',
            'category',
            'silhouette',
            'fabric',
            'primaryColor',
            'accentColor',
            'season',
            'styleNote',
          ],
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json({ analysis: parsed });
    } catch (error) {
      console.error('Garment analyze error:', error);
      const formatted = formatGeminiError(
        error,
        'AI 识别服务暂时繁忙，已为你保留本地扫描色彩与面料纹理，可手动确认入柜。',
      );
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Multimodal full-body OOTD decomposition: detects 2-5 individual garments + normalized bounding boxes
  app.post('/api/wardrobe/decompose', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: '当前未配置 Gemini API Key，无法连接云端全身照多件拆衣识别。',
        code: 'NO_API_KEY',
      });
    }

    const { imageBase64, mimeType } = req.body as {
      imageBase64?: unknown;
      mimeType?: unknown;
    };

    const validated = validateUploadedImagePayload(imageBase64, mimeType);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }

    const startedAt = Date.now();
    try {
      const { response, model } = await generateWithTransientRetry(ai, {
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: validated.mimeType,
                data: validated.cleanBase64,
              },
            },
            {
              text: `你是一位专业私人衣橱数字化建档专家。请从这张全身穿搭照片中逐件拆解出人物身上清晰可见的服装与鞋履单品（外套 outerwear、内搭上装 top、连衣裙 dress、下装裤裙 bottom、鞋履 shoes，通常 2 到 5 件，忽略背景物品、人脸和包袋）。
对每一件单品输出严格 JSON 字段：
- name: 精炼高级的中文单品名（8-14字，如“炭灰微垫肩收腰西装”、“青黛织金马面裙”）
- category: 必须是 top / outerwear / bottom / dress / shoes 之一
- silhouette: 必须是 knit / shirt / tee / coat / blazer / jacket / trousers / wide-pants / skirt / dress / boots / loafers 之一
- fabric: 必须是 wool / knit / denim / silk / cotton / leather 之一
- primaryColor: 主色 6 位 Hex（如 #3B3D42）
- accentColor: 辅色 6 位 Hex（如 #1E1F22）
- season: 必须是 四季 / 春秋 / 夏季 / 冬季 之一
- warmthLevel: 整数 1-5（1最轻薄，5最保暖）
- occasions: 适用场合数组，仅限 commute / meeting / casual / date / neo-chinese
- styleNote: 18-32字中文穿搭亮点
- box_2d: [ymin, xmin, ymax, xmax] 四元整数数组，使用 0-1000 归一化坐标精确框住该单品区域。`,
            },
          ],
        },
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  category: { type: Type.STRING },
                  silhouette: { type: Type.STRING },
                  fabric: { type: Type.STRING },
                  primaryColor: { type: Type.STRING },
                  accentColor: { type: Type.STRING },
                  season: { type: Type.STRING },
                  warmthLevel: { type: Type.INTEGER },
                  occasions: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  styleNote: { type: Type.STRING },
                  box_2d: {
                    type: Type.ARRAY,
                    items: { type: Type.INTEGER },
                    description: '[ymin, xmin, ymax, xmax] normalized 0-1000',
                  },
                },
                required: [
                  'name',
                  'category',
                  'silhouette',
                  'fabric',
                  'primaryColor',
                  'accentColor',
                  'season',
                  'warmthLevel',
                  'occasions',
                  'styleNote',
                  'box_2d',
                ],
              },
            },
          },
          required: ['items'],
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as { items?: unknown };
      const sanitized = sanitizeDecomposedItems(parsed.items);
      if (sanitized.length === 0) {
        return res.status(422).json({
          error: '未在照片中识别到清晰的全身衣物单品，请更换光线充足、完整露出穿搭的照片重试。',
        });
      }

      return res.json({
        items: sanitized,
        durationMs: Date.now() - startedAt,
        model,
      });
    } catch (error) {
      console.error('Wardrobe decompose error:', error);
      const formatted = formatGeminiError(
        error,
        '全身照多件拆衣识别暂时繁忙，请稍后重试或切换手工/单件模式。',
      );
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Multimodal L2 Studio visual tailoring critique: inspects the rendered look image with gemini-4-hydrogen
  app.post('/api/wardrobe/visual-critique', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: '未检测到 Gemini API Key，无法发起实时视觉剪裁精评。',
        code: 'NO_API_KEY',
      });
    }

    const { imageBase64, mimeType, outfitSummary, bodyProfile, lightingLabel, includesHuashang } =
      req.body as {
        imageBase64?: unknown;
        mimeType?: unknown;
        outfitSummary?: string;
        bodyProfile?: {
          heightCm?: number;
          shoulderCm?: number;
          waistCm?: number;
          hipCm?: number;
        };
        lightingLabel?: string;
        includesHuashang?: boolean;
      };

    const validated = validateUploadedImagePayload(imageBase64, mimeType);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }

    const safeSummary =
      typeof outfitSummary === 'string' && outfitSummary.trim()
        ? outfitSummary.trim().slice(0, 400)
        : '现代极简叠穿方案';
    const startedAt = Date.now();

    try {
      const { response, model } = await generateWithTransientRetry(ai, {
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: validated.mimeType,
                data: validated.cleanBase64,
              },
            },
            {
              text: `你是一位资深高定试衣室视觉总监，正在审视客户当前的试衣间成片画面。
客户身材参数：身高 ${Number(bodyProfile?.heightCm) || 170}cm，肩宽 ${Number(bodyProfile?.shoulderCm) || 41}cm，腰围 ${Number(bodyProfile?.waistCm) || 66}cm，臀围 ${Number(bodyProfile?.hipCm) || 92}cm。
光影场景：${(lightingLabel ?? '日光试衣间').slice(0, 40)}。
穿戴清单：${safeSummary}。${includesHuashang ? '（包含“华裳”新中式跨模块单品）' : ''}

请结合画面实际轮廓、色彩过渡与垂坠比例，返回简洁克制的中文 JSON：
- headline: 10-14字杂志风格成片定调
- proportionScore: 70-98 之间的整数（版型与头身比例评分）
- colorHarmonyScore: 70-98 之间的整数（色彩与材质和谐度评分）
- tailoringNote: 45-70字，基于画面点评肩线、腰线分割与面料层次
- lightingFeedback: 25-40字，点评当前光线下的质感表现
- stylingTip: 20-35字，一条可立即落地的实穿细节或配饰微调
- occasion: 2个最契合的真实场合，用“ · ”隔开`,
            },
          ],
        },
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            headline: { type: Type.STRING },
            proportionScore: { type: Type.INTEGER },
            colorHarmonyScore: { type: Type.INTEGER },
            tailoringNote: { type: Type.STRING },
            lightingFeedback: { type: Type.STRING },
            stylingTip: { type: Type.STRING },
            occasion: { type: Type.STRING },
          },
          required: [
            'headline',
            'proportionScore',
            'colorHarmonyScore',
            'tailoringNote',
            'lightingFeedback',
            'stylingTip',
            'occasion',
          ],
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      const clampScore = (v: unknown) => {
        const n = Math.round(Number(v));
        return Number.isFinite(n) ? Math.max(70, Math.min(99, n)) : 88;
      };

      return res.json({
        critique: {
          headline: String(parsed.headline ?? '克制利落的影棚比例').slice(0, 30),
          proportionScore: clampScore(parsed.proportionScore),
          colorHarmonyScore: clampScore(parsed.colorHarmonyScore),
          tailoringNote: String(parsed.tailoringNote ?? '').slice(0, 140),
          lightingFeedback: String(parsed.lightingFeedback ?? '').slice(0, 90),
          stylingTip: String(parsed.stylingTip ?? '').slice(0, 80),
          occasion: String(parsed.occasion ?? '都市通勤 · 艺廊看展').slice(0, 40),
        },
        durationMs: Date.now() - startedAt,
        model,
      });
    } catch (error) {
      console.error('Visual critique error:', error);
      const formatted = formatGeminiError(error, 'AI 视觉精评服务暂时繁忙，请稍后重试。');
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Personal stylist critique for the current 3D outfit + virtual self measurements
  app.post('/api/wardrobe/stylist', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: '未配置 Gemini API Key，无法调用实时 AI 造型师点评。',
        code: 'NO_API_KEY',
      });
    }

    const { outfitSummary, bodyProfile, lightingLabel } = req.body as {
      outfitSummary?: string;
      bodyProfile?: {
        heightCm: number;
        shoulderCm: number;
        waistCm: number;
        hipCm: number;
      };
      lightingLabel?: string;
    };

    if (!outfitSummary) {
      return res.status(400).json({ error: '当前尚未穿戴衣物。' });
    }

    try {
      const { response, model } = await generateWithTransientRetry(ai, {
        contents: `你是一位审美克制的高级时装造型师（类似 The Row / Celine 私人试衣顾问）。
用户当前虚拟分身参数：身高 ${bodyProfile?.heightCm ?? 170}cm，肩宽 ${bodyProfile?.shoulderCm ?? 41}cm，腰围 ${bodyProfile?.waistCm ?? 66}cm，臀围 ${bodyProfile?.hipCm ?? 92}cm。
试穿环境光：${lightingLabel ?? '自然日光试衣间'}。
当前叠穿单品：${outfitSummary}。

请用简洁高级的中文输出 JSON：
- headline: 一句 12 字以内的造型定调
- critique: 45-70 字的比例、材质碰撞与色彩层次点评
- suggestion: 一条具体的微调或配饰建议（25字以内）
- occasion: 最适合的 2 个穿着场合（短词，用“ · ”隔开）`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            headline: { type: Type.STRING },
            critique: { type: Type.STRING },
            suggestion: { type: Type.STRING },
            occasion: { type: Type.STRING },
          },
          required: ['headline', 'critique', 'suggestion', 'occasion'],
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json({ stylist: parsed, model });
    } catch (error) {
      console.error('Stylist critique error:', error);
      const formatted = formatGeminiError(error, '造型师点评生成失败，请稍后重试。');
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Atelier Mirror server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
