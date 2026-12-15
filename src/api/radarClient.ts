import type { RadarFrame, RadarManifest } from '../types/weather';

export const RAINVIEWER_MAPS_ENDPOINT =
  'https://api.rainviewer.com/public/weather-maps.json';
export const RADAR_CACHE_KEY = 'redah:rainviewer_manifest:v1';
export const RADAR_CACHE_TTL_MS = 5 * 60 * 1000;

interface CachedRadarEntry {
  fetchedAt: number;
  manifest: RadarManifest;
}

interface RawRainViewerFrame {
  time?: unknown;
  path?: unknown;
}

interface RawRainViewerResponse {
  host?: unknown;
  generated?: unknown;
  radar?: {
    past?: unknown;
  };
}

let inflightManifestPromise: Promise<RadarManifestResult> | null = null;

export interface RadarManifestResult {
  manifest: RadarManifest;
  fromCache: boolean;
  stale: boolean;
  error: string | null;
}

function safeReadRadarCache(): CachedRadarEntry | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(RADAR_CACHE_KEY) ??
      window.localStorage.getItem('cekhujan:rainviewer_manifest:v1');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedRadarEntry;
    if (
      !parsed ||
      typeof parsed.fetchedAt !== 'number' ||
      !parsed.manifest ||
      !Array.isArray(parsed.manifest.frames)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function safeWriteRadarCache(entry: CachedRadarEntry): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(RADAR_CACHE_KEY, JSON.stringify(entry));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function formatMytTime(unixSeconds: number): string {
  const millis = unixSeconds > 1e12 ? unixSeconds : unixSeconds * 1000;
  const formatted = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kuala_Lumpur',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(millis));
  return `${formatted} MYT`;
}

export function buildRadarTileUrl(host: string, path: string): string {
  const cleanHost = host.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  // color = 2 (Universal Blue), smooth = 1, snow = 0
  return `${cleanHost}${cleanPath}/256/{z}/{x}/{y}/2/1_0.png`;
}

export function parseRainViewerManifest(raw: unknown): RadarManifest {
  if (!raw || typeof raw !== 'object') {
    return { host: '', generated: 0, frames: [] };
  }

  const payload = raw as RawRainViewerResponse;
  const host =
    typeof payload.host === 'string' && payload.host.trim().length > 0
      ? payload.host.trim().replace(/\/+$/, '')
      : '';
  const generated =
    typeof payload.generated === 'number' && Number.isFinite(payload.generated)
      ? payload.generated
      : 0;

  const rawPast = Array.isArray(payload.radar?.past) ? payload.radar.past : [];
  const frames: RadarFrame[] = [];

  for (const item of rawPast) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as RawRainViewerFrame;
    if (
      typeof candidate.time === 'number' &&
      Number.isFinite(candidate.time) &&
      typeof candidate.path === 'string' &&
      candidate.path.trim().length > 0
    ) {
      frames.push({
        time: candidate.time,
        path: candidate.path.trim(),
        label: formatMytTime(candidate.time),
      });
    }
  }

  frames.sort((a, b) => a.time - b.time);

  return {
    host,
    generated,
    frames,
  };
}

export async function fetchRadarManifest(options?: {
  forceRefresh?: boolean;
}): Promise<RadarManifestResult> {
  const forceRefresh = options?.forceRefresh ?? false;
  const cached = safeReadRadarCache();
  const now = Date.now();

  if (cached && !forceRefresh && now - cached.fetchedAt < RADAR_CACHE_TTL_MS) {
    return {
      manifest: cached.manifest,
      fromCache: true,
      stale: false,
      error: null,
    };
  }

  if (inflightManifestPromise) {
    return inflightManifestPromise;
  }

  inflightManifestPromise = (async (): Promise<RadarManifestResult> => {
    try {
      const response = await fetch(RAINVIEWER_MAPS_ENDPOINT, {
        headers: { Accept: 'application/json' },
      });

      if (response.status === 429) {
        throw new Error('Radar metadata rate limit reached. Retrying later.');
      }
      if (!response.ok) {
        throw new Error(`Radar service returned HTTP ${response.status}.`);
      }

      const json: unknown = await response.json();
      const manifest = parseRainViewerManifest(json);

      if (manifest.host && manifest.frames.length > 0) {
        safeWriteRadarCache({
          fetchedAt: Date.now(),
          manifest,
        });
      }

      return {
        manifest,
        fromCache: false,
        stale: false,
        error: null,
      };
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to load RainViewer radar metadata.';

      if (cached && cached.manifest.frames.length > 0) {
        return {
          manifest: cached.manifest,
          fromCache: true,
          stale: true,
          error: message,
        };
      }

      return {
        manifest: { host: '', generated: 0, frames: [] },
        fromCache: false,
        stale: false,
        error: message,
      };
    } finally {
      inflightManifestPromise = null;
    }
  })();

  return inflightManifestPromise;
}
