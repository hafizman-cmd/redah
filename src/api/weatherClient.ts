import { matchWarningToLocation } from '../data/malaysiaLocations';
import {
  buildDailyForecastSummaries,
  classifyHeatStressTier,
  computeHourlyConsensus,
  deriveMonsoonSeason,
  evaluateOverallConfidence,
  MODEL_DEFINITIONS,
  type OpenMeteoDailyRaw,
  type OpenMeteoHourlyRaw,
} from '../engine/consensus';
import type {
  AirQualityData,
  CurrentConditions,
  MalaysiaLocation,
  MetMalaysiaWarning,
  WeatherDashboardData,
} from '../types/weather';
import { malaysiaIsoTime, malaysiaTimestamp, warningOverlaps } from '../utils/malaysiaTime';

export const WEATHER_CACHE_TTL_MS = 15 * 60 * 1000;
const WARNINGS_TTL_MS = 5 * 60 * 1000;
const WARNINGS_CACHE_KEY = 'redah:met_warnings:v1';
const WEATHER_CACHE_PREFIX = 'redah:weather:v1:';

interface CachedWeatherEntry {
  fetchedAt: number;
  data: WeatherDashboardData;
}

const forecastRequests = new Map<string, Promise<OpenMeteoForecastResponse>>();

interface CachedWarningsEntry {
  fetchedAt: number;
  warnings: MetMalaysiaWarning[];
}

type ForecastCurrent = {
    time?: string;
    temperature_2m?: number;
    relative_humidity_2m?: number;
    apparent_temperature?: number;
    is_day?: number;
    precipitation?: number;
    rain?: number;
    showers?: number;
    weather_code?: number;
    wind_speed_10m?: number;
    wind_gusts_10m?: number;
};

interface OpenMeteoForecastResponse {
  current?: ForecastCurrent & Record<string, string | number | null | undefined>;
  hourly?: OpenMeteoHourlyRaw;
  daily?: OpenMeteoDailyRaw;
}

interface OpenMeteoAirQualityResponse {
  current?: {
    pm2_5?: number | null;
    pm10?: number | null;
    us_aqi?: number | null;
  };
}

interface RawMetWarningRecord {
  warning_issue?: {
    issued?: string;
    title_en?: string;
    title_bm?: string;
  };
  heading_en?: string;
  heading_bm?: string;
  text_en?: string;
  text_bm?: string;
  valid_from?: string;
  valid_to?: string;
}

interface OpenMeteoGeocodingResult {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  country_code?: string;
  country?: string;
  admin1?: string;
}

function getWeatherCacheKey(latitude: number, longitude: number): string {
  return `${WEATHER_CACHE_PREFIX}${latitude.toFixed(4)},${longitude.toFixed(4)}`;
}

function safeReadStorage<T>(key: string): T | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function safeWriteStorage(key: string, value: unknown): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCachedWeather(
  location: MalaysiaLocation
): { data: WeatherDashboardData; isStale: boolean } | null {
  const key = getWeatherCacheKey(location.latitude, location.longitude);
  const legacyKey = `cekhujan:weather:v1:${location.latitude.toFixed(2)},${location.longitude.toFixed(2)}`;
  const legacy = safeReadStorage<CachedWeatherEntry>(legacyKey);
  const cached = safeReadStorage<CachedWeatherEntry>(key) ??
    (legacy?.data?.location?.latitude === location.latitude &&
      legacy.data.location.longitude === location.longitude ? legacy : null);
  if (!cached || !cached.data) return null;

  const age = Date.now() - cached.fetchedAt;
  const now = Date.now();
  const warnings = readWarningsCache();
  const activeWarnings = warnings && warnings.fetchedAt >= (cached.data.warningsCheckedAt ?? 0)
    ? warningsForLocation(warnings.warnings, location)
    : deduplicateWarnings(cached.data.activeWarnings ?? []).filter((warning) =>
      warningOverlaps(warning, now, Number.POSITIVE_INFINITY));

  return {
    data: {
      ...cached.data,
      location,
      activeWarnings,
      warningsCheckedAt: Math.max(warnings?.fetchedAt ?? 0, cached.data.warningsCheckedAt ?? 0) || null,
    },
    isStale: age >= WEATHER_CACHE_TTL_MS,
  };
}

function classifyHazeLevel(
  usAqi: number | null,
  pm25: number | null
): AirQualityData['hazeLevel'] {
  const metric = usAqi ?? (pm25 !== null ? pm25 * 3 : 0);
  if (metric <= 50) return 'Good';
  if (metric <= 100) return 'Moderate';
  if (metric <= 150) return 'Unhealthy for Sensitive Groups';
  return 'Unhealthy';
}

function parseIssuedTimestamp(issuedAt: string): number {
  if (!issuedAt) return Number.NEGATIVE_INFINITY;
  const parsed = malaysiaTimestamp(issuedAt);
  return Number.isFinite(parsed) ? parsed : Number.NEGATIVE_INFINITY;
}

/**
 * Collapses duplicate MET Malaysia warnings (identical normalized heading and
 * body text) while keeping the most recently issued entry, sorted newest first.
 */
export function deduplicateWarnings(
  warnings: MetMalaysiaWarning[]
): MetMalaysiaWarning[] {
  const byContent = new Map<string, MetMalaysiaWarning>();

  for (const warning of warnings) {
    const normHeading = warning.heading.replace(/\s+/g, ' ').trim().toLowerCase();
    const normText = warning.text.replace(/\s+/g, ' ').trim().toLowerCase();
    const key = `${normHeading}|${normText}`;
    const existing = byContent.get(key);

    if (
      !existing ||
      parseIssuedTimestamp(warning.issuedAt) > parseIssuedTimestamp(existing.issuedAt)
    ) {
      byContent.set(key, warning);
    }
  }

  return Array.from(byContent.values()).sort(
    (a, b) => parseIssuedTimestamp(b.issuedAt) - parseIssuedTimestamp(a.issuedAt)
  );
}

export function parseRawWarnings(payload: unknown): MetMalaysiaWarning[] {
  const list: RawMetWarningRecord[] = Array.isArray(payload)
    ? payload
    : payload &&
        typeof payload === 'object' &&
        Array.isArray((payload as { data?: unknown }).data)
      ? ((payload as { data: RawMetWarningRecord[] }).data ?? [])
      : [];

  const parsed: MetMalaysiaWarning[] = [];
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!item || typeof item !== 'object') continue;

    const heading =
      item.heading_en?.trim() ||
      item.warning_issue?.title_en?.trim() ||
      item.heading_bm?.trim() ||
      item.warning_issue?.title_bm?.trim() ||
      'Weather Warning';

    const text = item.text_en?.trim() || item.text_bm?.trim() || '';
    if (!text && !heading) continue;

    if (item.valid_to) {
      const expiresAt = malaysiaTimestamp(item.valid_to);
      if (Number.isFinite(expiresAt) && expiresAt < Date.now()) {
        continue;
      }
    }

    const issuedAt = item.warning_issue?.issued || item.valid_from || '';
    parsed.push({
      id: `${issuedAt || 'no-date'}-${i}-${heading.slice(0, 24)}`,
      heading,
      category: item.warning_issue?.title_en?.trim() || item.warning_issue?.title_bm?.trim(),
      text,
      issuedAt,
      validFrom: item.valid_from,
      validTo: item.valid_to,
    });
  }

  return deduplicateWarnings(parsed);
}

let warningCache: CachedWarningsEntry | null = null;
let warningsRequest: Promise<CachedWarningsEntry | null> | null = null;
let warningsRetryAfter = 0;

function readWarningsCache(): CachedWarningsEntry | null {
  return warningCache ?? safeReadStorage<CachedWarningsEntry>(WARNINGS_CACHE_KEY);
}

function warningsForLocation(warnings: MetMalaysiaWarning[], location: MalaysiaLocation) {
  const now = Date.now();
  return warnings.filter((warning) =>
    warningOverlaps(warning, now, Number.POSITIVE_INFINITY) &&
    matchWarningToLocation(`${warning.heading} ${warning.text}`, location)
  );
}

async function requestWarnings(cached: CachedWarningsEntry | null): Promise<CachedWarningsEntry | null> {
  try {
    const response = await fetch('https://api.data.gov.my/weather/warning', {
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      const retryAfter = response.headers.get('Retry-After');
      const retryMs = retryAfter && /^\d+$/.test(retryAfter)
        ? Number(retryAfter) * 1000
        : Date.parse(retryAfter ?? '') - Date.now();
      warningsRetryAfter = Date.now() + Math.max(60_000, retryMs || 0);
      return cached;
    }
    const json: unknown = await response.json();
    warningCache = { fetchedAt: Date.now(), warnings: parseRawWarnings(json) };
    safeWriteStorage(WARNINGS_CACHE_KEY, warningCache);
    return warningCache;
  } catch {
    warningsRetryAfter = Date.now() + 60_000;
    return cached;
  }
}

function fetchMetMalaysiaWarnings(): Promise<CachedWarningsEntry | null> {
  const cached = readWarningsCache();
  const now = Date.now();
  if ((cached && now - cached.fetchedAt < WARNINGS_TTL_MS) || now < warningsRetryAfter) {
    return Promise.resolve(cached);
  }
  warningsRequest ??= requestWarnings(cached).finally(() => { warningsRequest = null; });
  return warningsRequest;
}

export async function fetchAirQuality(
  latitude: number,
  longitude: number
): Promise<AirQualityData> {
  const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${latitude}&longitude=${longitude}&current=pm2_5,pm10,us_aqi&timezone=Asia%2FKuala_Lumpur`;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) {
      return { pm2_5: null, pm10: null, usAqi: null, hazeLevel: 'Good' };
    }
    const json = (await response.json()) as OpenMeteoAirQualityResponse;
    const pm2_5 = json.current?.pm2_5 ?? null;
    const pm10 = json.current?.pm10 ?? null;
    const usAqi = json.current?.us_aqi ?? null;

    return {
      pm2_5,
      pm10,
      usAqi,
      hazeLevel: classifyHazeLevel(usAqi, pm2_5),
    };
  } catch {
    return { pm2_5: null, pm10: null, usAqi: null, hazeLevel: 'Good' };
  }
}

function fetchForecastPayload(
  location: MalaysiaLocation
): Promise<OpenMeteoForecastResponse> {
  const params = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    models: MODEL_DEFINITIONS.map(({ id }) => id).join(','),
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,showers,weather_code,wind_speed_10m,wind_gusts_10m',
    hourly: [
      'temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'dew_point_2m',
      'precipitation_probability', 'precipitation', 'showers', 'weather_code', 'cloud_cover',
      'wind_speed_10m', 'wind_gusts_10m', 'uv_index', 'cape',
      'soil_moisture_0_to_1cm', 'soil_moisture_1_to_3cm',
    ].join(','),
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max',
    timezone: 'Asia/Kuala_Lumpur',
    past_days: '1',
    forecast_days: '7',
  });
  if (location.terrain === 'Coastal / Offshore') params.set('cell_selection', 'sea');
  else if (!location.terrain) params.set('cell_selection', 'nearest');
  const url = `https://api.open-meteo.com/v1/forecast?${params}`;
  const existing = forecastRequests.get(url);
  if (existing) return existing;
  const request = fetch(url, {
    signal: AbortSignal.timeout(12_000),
  }).then((response) => {
    if (!response.ok) throw new Error(`Open-Meteo forecast request failed (${response.status})`);
    return response.json() as Promise<OpenMeteoForecastResponse>;
  }).finally(() => forecastRequests.delete(url));
  forecastRequests.set(url, request);
  return request;
}

async function fetchFreshDashboard(
  location: MalaysiaLocation
): Promise<WeatherDashboardData> {
  const [forecast, airQuality, allWarnings] = await Promise.all([
    fetchForecastPayload(location),
    fetchAirQuality(location.latitude, location.longitude),
    fetchMetMalaysiaWarnings(),
  ]);

  const hourlyRaw = forecast.hourly ?? { time: [] };
  const allHourly = computeHourlyConsensus(hourlyRaw);

  const now = Date.now();
  const forwardHourly = allHourly.filter((hour) => malaysiaTimestamp(hour.time) > now);
  if (!forwardHourly.some((hour) => hour.totalAvailableModels > 0)) {
    throw new Error('Open-Meteo did not return upcoming hourly forecasts.');
  }

  // Multi-model responses can suffix current variables just like hourly and daily variables.
  const raw = forecast.current ?? {};
  const currentRaw = Object.fromEntries(Object.entries(raw).map(([key, value]) =>
    [key.replace(/_best_match$/, ''), value])) as ForecastCurrent;
  const apparentTemperature =
    currentRaw.apparent_temperature ??
    forwardHourly[0]?.bestMatchApparentTemp ??
    currentRaw.temperature_2m ??
    30;

  const current: CurrentConditions = {
    time: currentRaw.time ?? forwardHourly[0]?.time ?? new Date().toISOString(),
    temperature: currentRaw.temperature_2m ?? forwardHourly[0]?.bestMatchTemp ?? 28,
    apparentTemperature,
    relativeHumidity:
      currentRaw.relative_humidity_2m ?? forwardHourly[0]?.bestMatchHumidity ?? 75,
    isDay: (currentRaw.is_day ?? 1) === 1,
    precipitation: currentRaw.precipitation ?? forwardHourly[0]?.bestMatchPrecip ?? 0,
    rain: currentRaw.rain ?? 0,
    showers: currentRaw.showers ?? 0,
    weatherCode: currentRaw.weather_code ?? 0,
    windSpeed: currentRaw.wind_speed_10m ?? forwardHourly[0]?.bestMatchWindSpeed ?? 0,
    windGusts: currentRaw.wind_gusts_10m ?? forwardHourly[0]?.bestMatchWindGusts ?? 0,
    heatStressTier: classifyHeatStressTier(apparentTemperature),
  };

  const daily = buildDailyForecastSummaries(forecast.daily ?? { time: [] }, allHourly)
    .filter((day) => day.date >= malaysiaIsoTime(now).slice(0, 10));
  const { confidence: overallConfidence, explanation: confidenceExplanation } =
    evaluateOverallConfidence(forwardHourly.slice(0, 12));

  const activeWarnings = warningsForLocation(allWarnings?.warnings ?? [], location);

  const fetchedAt = Date.now();
  const dashboard: WeatherDashboardData = {
    location,
    fetchedAt,
    current,
    airQuality,
    hourly: forwardHourly,
    daily,
    overallConfidence,
    confidenceExplanation,
    monsoonSeason: deriveMonsoonSeason(current.time),
    activeWarnings,
    warningsCheckedAt: allWarnings?.fetchedAt ?? null,
  };

  safeWriteStorage(getWeatherCacheKey(location.latitude, location.longitude), {
    fetchedAt,
    data: dashboard,
  } satisfies CachedWeatherEntry);

  return dashboard;
}

export async function fetchWeatherDashboard(
  location: MalaysiaLocation,
  options?: {
    forceRefresh?: boolean;
    onBackgroundUpdate?: (data: WeatherDashboardData) => void;
  }
): Promise<WeatherDashboardData> {
  const { forceRefresh = false, onBackgroundUpdate } = options ?? {};
  const cached = getCachedWeather(location);

  if (!forceRefresh && cached) {
    if (cached.isStale) {
      void fetchFreshDashboard(location)
        .then((fresh) => {
          onBackgroundUpdate?.(fresh);
        })
        .catch(() => {
          // Keep cached payload silently on background refresh failure
        });
    }
    return cached.data;
  }

  try {
    return await fetchFreshDashboard(location);
  } catch (error) {
    if (cached) {
      return cached.data;
    }
    throw error;
  }
}

export async function searchMalaysiaLocations(
  query: string
): Promise<MalaysiaLocation[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    trimmed
  )}&count=8&language=en&format=json&countryCode=MY`;

  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) {
    throw new Error(`Geocoding search failed (${response.status})`);
  }

  const json = (await response.json()) as { results?: OpenMeteoGeocodingResult[] };
  const results = Array.isArray(json.results) ? json.results : [];

  return results.filter((item) => item.country_code === 'MY').map((item) => {
    const state = item.admin1 || item.country || 'Malaysia';
    const upperState = state.toUpperCase();
    const region: MalaysiaLocation['region'] = upperState.includes('SABAH')
      ? 'Sabah'
      : upperState.includes('SARAWAK')
        ? 'Sarawak'
        : upperState.includes('KUALA LUMPUR') ||
            upperState.includes('PUTRAJAYA') ||
            upperState.includes('LABUAN')
          ? 'Federal Territory'
          : 'Peninsular';

    return {
      id: `custom-${item.id}`,
      name: item.name,
      state,
      region,
      latitude: item.latitude,
      longitude: item.longitude,
      stateKeywords: [item.name.toUpperCase(), upperState],
    };
  });
}
