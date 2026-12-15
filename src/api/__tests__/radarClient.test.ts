import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  RADAR_CACHE_KEY,
  RADAR_CACHE_TTL_MS,
  buildRadarTileUrl,
  fetchRadarManifest,
  formatMytTime,
  parseRainViewerManifest,
} from '../radarClient';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe('radarClient', () => {
  const originalWindow = globalThis.window;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    const storage = createMemoryStorage();
    vi.stubGlobal('window', { localStorage: storage });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalWindow === undefined) {
      vi.unstubAllGlobals();
    } else {
      vi.stubGlobal('window', originalWindow);
    }
    globalThis.fetch = originalFetch;
  });

  it('formats timestamps in Asia/Kuala_Lumpur (HH:mm MYT)', () => {
    // 2026-12-14T00:00:00Z is 08:00 MYT; 2026-12-14T16:05:00Z is 00:05 MYT next day
    expect(formatMytTime(Date.UTC(2026, 11, 14, 0, 0, 0) / 1000)).toBe('08:00 MYT');
    expect(formatMytTime(Date.UTC(2026, 11, 14, 16, 5, 0) / 1000)).toBe('00:05 MYT');
  });

  it('builds Universal Blue radar tile URLs without snow and with smoothing', () => {
    expect(
      buildRadarTileUrl('https://tilecache.rainviewer.com/', 'v2/radar/1700000000')
    ).toBe(
      'https://tilecache.rainviewer.com/v2/radar/1700000000/256/{z}/{x}/{y}/2/1_0.png'
    );
  });

  it('parses radar.past frames sorted chronologically and handles missing/invalid entries', () => {
    const t1 = Date.UTC(2026, 11, 14, 8, 0, 0) / 1000;
    const t2 = Date.UTC(2026, 11, 14, 8, 10, 0) / 1000;

    const manifest = parseRainViewerManifest({
      host: 'https://tilecache.rainviewer.com/',
      generated: t2,
      radar: {
        past: [
          { time: t2, path: '/v2/radar/t2' },
          { time: 'invalid', path: '/v2/radar/bad' },
          { time: t1, path: '/v2/radar/t1' },
        ],
      },
    });

    expect(manifest.host).toBe('https://tilecache.rainviewer.com');
    expect(manifest.generated).toBe(t2);
    expect(manifest.frames).toEqual([
      { time: t1, path: '/v2/radar/t1', label: '16:00 MYT' },
      { time: t2, path: '/v2/radar/t2', label: '16:10 MYT' },
    ]);

    expect(parseRainViewerManifest(null)).toEqual({
      host: '',
      generated: 0,
      frames: [],
    });
  });

  it('caches manifest in localStorage for 5 minutes and falls back to stale cache on error', async () => {
    const t1 = Date.UTC(2026, 11, 14, 8, 0, 0) / 1000;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        host: 'https://tilecache.rainviewer.com',
        generated: t1,
        radar: {
          past: [{ time: t1, path: '/v2/radar/t1' }],
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const first = await fetchRadarManifest();
    expect(first.fromCache).toBe(false);
    expect(first.manifest.frames).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Second call within 5 minutes uses localStorage cache without calling fetch
    const second = await fetchRadarManifest();
    expect(second.fromCache).toBe(true);
    expect(second.stale).toBe(false);
    expect(second.manifest.frames).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Simulate expired cache + rate-limit 429 response
    const stored = JSON.parse(window.localStorage.getItem(RADAR_CACHE_KEY)!);
    stored.fetchedAt = Date.now() - RADAR_CACHE_TTL_MS - 1000;
    window.localStorage.setItem(RADAR_CACHE_KEY, JSON.stringify(stored));

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 429,
    });

    const fallback = await fetchRadarManifest();
    expect(fallback.fromCache).toBe(true);
    expect(fallback.stale).toBe(true);
    expect(fallback.error).toContain('rate limit');
    expect(fallback.manifest.frames).toHaveLength(1);
  });
});
