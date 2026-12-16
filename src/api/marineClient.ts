import type { MalaysiaLocation, MarineForecast, MarineHour } from '../types/weather';
import { malaysiaIsoTime, malaysiaTimestamp } from '../utils/malaysiaTime';

const FIELDS = {
  waveHeight: 'wave_height',
  swellHeight: 'swell_wave_height',
  swellPeriod: 'swell_wave_period',
  waveDirection: 'wave_direction',
  swellDirection: 'swell_wave_direction',
  seaLevelHeight: 'sea_level_height_msl',
} as const;
export const MARINE_CACHE_TTL_MS = 15 * 60 * 1000;

interface MarineResponse {
  latitude?: number;
  longitude?: number;
  hourly?: { time?: string[] } & Record<string, unknown>;
}

interface MarineData {
  hours: MarineForecast;
  fetchedAt: number;
}

const inFlight = new Map<string, Promise<MarineData | null>>();

export function parseMarineForecast(payload: MarineResponse, location: MalaysiaLocation): MarineForecast {
  // The API can pick an offshore grid cell for an inland request.
  if (typeof payload.latitude !== 'number' || typeof payload.longitude !== 'number' ||
      !Number.isFinite(payload.latitude) || !Number.isFinite(payload.longitude) ||
      Math.hypot(payload.latitude - location.latitude, payload.longitude - location.longitude) > 0.2) {
    return {};
  }

  const hourly = payload.hourly;
  if (!hourly || !Array.isArray(hourly.time)) return {};
  const forecast: MarineForecast = {};
  for (const [index, time] of hourly.time.entries()) {
    if (typeof time !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(time)) continue;
    const timestamp = malaysiaTimestamp(time);
    if (!Number.isFinite(timestamp)) continue;
    const hour = Object.fromEntries(Object.entries(FIELDS).map(([field, key]) => {
      const values = hourly[key];
      const value: unknown = Array.isArray(values) ? values[index] : null;
      const valid = typeof value === 'number' && Number.isFinite(value) && (field === 'seaLevelHeight' || value >= 0);
      return [field, valid ? value : null];
    })) as unknown as MarineHour;
    if (Object.values(hour).some((value) => value !== null)) forecast[malaysiaIsoTime(timestamp)] = hour;
  }
  return forecast;
}

async function requestMarineForecast(location: MalaysiaLocation, cacheKey: string): Promise<MarineData | null> {
  let cached: MarineData | null = null;
  try {
    cached = JSON.parse(localStorage.getItem(cacheKey) ?? 'null') as MarineData | null;
  } catch {
    // Storage may be unavailable.
  }
  if (cached && Date.now() - cached.fetchedAt < MARINE_CACHE_TTL_MS) return cached;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return cached;

  const params = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    hourly: Object.values(FIELDS).join(','),
    timezone: 'Asia/Kuala_Lumpur',
    forecast_days: '4',
    cell_selection: 'sea',
  });
  try {
    const response = await fetch(`https://marine-api.open-meteo.com/v1/marine?${params}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return cached;
    const hours = parseMarineForecast(await response.json() as MarineResponse, location);
    if (Object.keys(hours).length === 0) return cached;
    const data = { hours, fetchedAt: Date.now() };
    try {
      localStorage.setItem(cacheKey, JSON.stringify(data));
    } catch {
      // Live readings remain available.
    }
    return data;
  } catch {
    return cached;
  }
}

export function supportsMarineForecast(location: MalaysiaLocation): boolean {
  return !location.terrain || location.terrain === 'Coastal / Offshore';
}

export function fetchMarineForecast(location: MalaysiaLocation): Promise<MarineData | null> {
  if (!supportsMarineForecast(location)) return Promise.resolve(null);

  const key = `redah:marine:v2:${location.latitude.toFixed(4)},${location.longitude.toFixed(4)}`;
  const existing = inFlight.get(key);
  if (existing) return existing;
  const request = requestMarineForecast(location, key).finally(() => inFlight.delete(key));
  inFlight.set(key, request);
  return request;
}
