import type { MalaysiaLocation, MarineForecast, MarineHour } from '../types/weather';

const FIELDS = {
  waveHeight: 'wave_height',
  swellHeight: 'swell_wave_height',
  swellPeriod: 'swell_wave_period',
  waveDirection: 'wave_direction',
  swellDirection: 'swell_wave_direction',
} as const;
const CACHE_TTL_MS = 15 * 60 * 1000;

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
      Math.hypot(payload.latitude - location.latitude, payload.longitude - location.longitude) > 0.2) {
    return {};
  }

  const hourly = payload.hourly;
  if (!hourly || !Array.isArray(hourly.time)) return {};
  const forecast: MarineForecast = {};
  for (const [index, time] of hourly.time.entries()) {
    const hour = Object.fromEntries(Object.entries(FIELDS).map(([field, key]) => {
      const values = hourly[key];
      const value: unknown = Array.isArray(values) ? values[index] : null;
      return [field, typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null];
    })) as unknown as MarineHour;
    if (Object.values(hour).some((value) => value !== null)) forecast[time] = hour;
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
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) return cached;

  const params = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    hourly: Object.values(FIELDS).join(','),
    timezone: 'Asia/Kuala_Lumpur',
    forecast_days: '4',
    cell_selection: 'nearest',
  });
  try {
    const response = await fetch(`https://marine-api.open-meteo.com/v1/marine?${params}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return cached;
    const hours = parseMarineForecast(await response.json() as MarineResponse, location);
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

export function fetchMarineForecast(location: MalaysiaLocation): Promise<MarineData | null> {
  if (location.terrain && location.terrain !== 'Coastal / Offshore') return Promise.resolve(null);

  const key = `redah:marine:v1:${location.latitude.toFixed(4)},${location.longitude.toFixed(4)}`;
  const existing = inFlight.get(key);
  if (existing) return existing;
  const request = requestMarineForecast(location, key).finally(() => inFlight.delete(key));
  inFlight.set(key, request);
  return request;
}
