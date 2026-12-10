import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyHumidityComfort,
  generateWeatherCareAdvisories,
  mapTelemetryToWeatherPreset,
  normalizeGoogleWeatherPayload,
} from './weatherCare';
import { INITIAL_WARDROBE } from './wardrobeLogic';

test('normalizeGoogleWeatherPayload parses current conditions and daily forecast accurately', () => {
  const snapshot = normalizeGoogleWeatherPayload({
    cityLabel: '新加坡',
    lat: 1.3521,
    lng: 103.8198,
    current: {
      currentTime: '2026-12-09T09:00:00Z',
      temperature: { degrees: 29.4, unit: 'CELSIUS' },
      feelsLikeTemperature: { degrees: 33.1, unit: 'CELSIUS' },
      relativeHumidity: 84,
      uvIndex: 9,
      weatherCondition: { type: 'RAIN_SHOWERS', description: { text: 'Rain showers' } },
      precipitation: { probability: { percent: 75 }, qpf: { quantity: 2.1 } },
      wind: { speed: { value: 14 } },
    },
    forecast: {
      forecastDays: [
        {
          displayDate: { year: 2026, month: 12, day: 9 },
          maxTemperature: { degrees: 31 },
          minTemperature: { degrees: 25 },
          daytimeForecast: {
            relativeHumidity: 82,
            uvIndex: 9,
            weatherCondition: { type: 'RAIN_SHOWERS' },
            precipitation: { probability: { percent: 75 } },
          },
        },
        {
          displayDate: { year: 2026, month: 12, day: 10 },
          maxTemperature: { degrees: 32 },
          minTemperature: { degrees: 26 },
          daytimeForecast: {
            relativeHumidity: 76,
            uvIndex: 10,
            weatherCondition: { type: 'PARTLY_CLOUDY' },
            precipitation: { probability: { percent: 25 } },
          },
        },
      ],
    },
  });

  assert.equal(snapshot.source, 'google-weather');
  assert.equal(snapshot.tempC, 29);
  assert.equal(snapshot.relativeHumidity, 84);
  assert.equal(snapshot.rainProbabilityPct, 75);
  assert.equal(snapshot.uvIndex, 9);
  assert.equal(snapshot.mappedPreset, 'rainy');
  assert.equal(snapshot.dailyForecast.length, 2);
  assert.equal(snapshot.dailyForecast[1].presetId, 'warm');
});

test('generateWeatherCareAdvisories emits rain, anti-humidity, and UV alerts matched to real wardrobe pieces', () => {
  const snapshot = normalizeGoogleWeatherPayload({
    cityLabel: '新加坡',
    lat: 1.3521,
    lng: 103.8198,
    current: {
      temperature: { degrees: 30 },
      feelsLikeTemperature: { degrees: 34 },
      relativeHumidity: 85,
      uvIndex: 9,
      weatherCondition: { type: 'SCATTERED_SHOWERS' },
      precipitation: { probability: { percent: 70 }, qpf: { quantity: 1.2 } },
      wind: { speed: { value: 12 } },
    },
  });

  const advisories = generateWeatherCareAdvisories(snapshot, INITIAL_WARDROBE);
  const categories = advisories.map((a) => a.category);

  assert.ok(categories.includes('rain'));
  assert.ok(categories.includes('humidity'));
  assert.ok(categories.includes('uv'));
  assert.ok(
    advisories.every((a) => a.matchedGarments.length > 0),
    'Every advisory should cite matching garments from the wardrobe',
  );
});

test('classifyHumidityComfort and dry anti-static advisory activate accurately at low humidity', () => {
  const dryComfort = classifyHumidityComfort(28);
  assert.equal(dryComfort.levelLabel, '干燥偏低');

  assert.equal(
    mapTelemetryToWeatherPreset({
      tempC: 17,
      highC: 22,
      lowC: 11,
      rainProbabilityPct: 10,
      weatherType: 'CLEAR',
    }),
    'temp-swing',
  );

  const drySnapshot = normalizeGoogleWeatherPayload({
    cityLabel: '旧金山',
    lat: 37.7749,
    lng: -122.4194,
    current: {
      temperature: { degrees: 17 },
      relativeHumidity: 28,
      uvIndex: 3,
      weatherCondition: { type: 'CLEAR' },
      precipitation: { probability: { percent: 5 }, qpf: { quantity: 0 } },
    },
  });

  const advisories = generateWeatherCareAdvisories(drySnapshot, INITIAL_WARDROBE);
  assert.ok(advisories.some((a) => a.category === 'dry-static'));
});
