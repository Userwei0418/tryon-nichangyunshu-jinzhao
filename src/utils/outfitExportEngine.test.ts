import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPdfFromJpegPages,
  buildShareableChecklistText,
  EXPORT_TEMPLATES,
} from './outfitExportEngine';
import { INITIAL_WARDROBE } from './wardrobeLogic';

test('buildPdfFromJpegPages produces a valid PDF 1.4 binary with DCTDecode image streams and exact xref', () => {
  // Minimal synthetic JPEG header bytes (SOI .. EOI)
  const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);
  const pdfBytes = buildPdfFromJpegPages([
    { jpegBytes: fakeJpeg, widthPx: 1240, heightPx: 1754, pageWidthPt: 595.28, pageHeightPt: 841.89 },
  ]);

  const text = new TextDecoder('latin1').decode(pdfBytes);
  assert.ok(text.startsWith('%PDF-1.4\n'), 'Should start with PDF 1.4 header');
  assert.ok(text.includes('/Type /Catalog'), 'Should contain PDF Catalog');
  assert.ok(text.includes('/Subtype /Image'), 'Should embed image XObject');
  assert.ok(text.includes('/Filter /DCTDecode'), 'Should use JPEG DCTDecode filter');
  assert.ok(text.includes('/MediaBox [0 0 595.28 841.89]'), 'Should set A4 MediaBox dimensions');
  assert.ok(text.includes('xref\n0 6\n'), 'Should emit valid xref table for 5 objects + free entry');
  assert.ok(text.trimEnd().endsWith('%%EOF'), 'Should end with %%EOF trailer');
});

test('buildShareableChecklistText formats itemized garments, storage locations, and weather care notes', () => {
  const garments = INITIAL_WARDROBE.slice(0, 3);
  const text = buildShareableChecklistText({
    subject: {
      id: 'fitting-live',
      title: '法式通勤大衣叠穿',
      createdAt: '2026-12-09',
      lightingMood: 'daylight',
      occasion: 'commute',
      outfit: {
        outerwearId: garments[0].id,
        topId: garments[1].id,
        bottomId: garments[2].id,
        dressId: null,
        shoesId: null,
      },
    },
    garments,
    tagline: '早晚防风，午后脱外套更利落',
    liveWeather: {
      cityLabel: '新加坡',
      lat: 1.3521,
      lng: 103.8198,
      observedAt: '2026-12-09T09:00:00Z',
      source: 'google-weather',
      attributionText: 'Google Maps Weather API',
      tempC: 29,
      feelsLikeC: 32,
      relativeHumidity: 82,
      rainProbabilityPct: 65,
      precipitationMm: 1.1,
      uvIndex: 8,
      windKmh: 12,
      conditionText: '阵雨',
      weatherType: 'RAIN_SHOWERS',
      mappedPreset: 'rainy',
      dailyForecast: [],
    },
  });

  assert.ok(text.includes('法式通勤大衣叠穿'));
  assert.ok(text.includes('湿度 82%'));
  assert.ok(text.includes('□ ['));
  assert.ok(EXPORT_TEMPLATES['checklist-pdf'].defaultFormat === 'pdf');
});
