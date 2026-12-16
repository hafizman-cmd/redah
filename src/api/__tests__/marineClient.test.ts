import { afterEach, describe, expect, it, vi } from 'vitest';
import { MALAYSIA_LOCATIONS } from '../../data/malaysiaLocations';
import { fetchMarineForecast, parseMarineForecast } from '../marineClient';

const location = MALAYSIA_LOCATIONS.find((spot) => spot.id === 'labuan')!;

describe('marine response', () => {
  it('aligns marine fields by local hourly timestamp and preserves zero and null', () => {
    const time = '2026-12-15T15:00';
    expect(parseMarineForecast({
      latitude: 5.3, longitude: 115.1,
      hourly: {
        time: [time, '2026-12-15T16:00'],
        wave_height: [0, null], swell_wave_height: [0, null], swell_wave_period: [null, null],
        wave_direction: [0, null],
      },
    }, location)).toEqual({
      [time]: { waveHeight: 0, swellHeight: 0, swellPeriod: null, waveDirection: 0, swellDirection: null, seaLevelHeight: null },
    });
  });

  it('rejects a distant offshore grid cell and a missing hourly payload', () => {
    expect(parseMarineForecast({
      latitude: 4, longitude: 115,
      hourly: { time: ['2026-12-15T15:00'], wave_height: [1] },
    }, location)).toEqual({});
    expect(parseMarineForecast({ latitude: 5.3, longitude: 115.1 }, location)).toEqual({});
  });

  it('keeps negative sea level heights and aligns equivalent MYT timestamps', () => {
    const forecast = parseMarineForecast({
      latitude: 5.3, longitude: 115.1,
      hourly: {
        time: ['2026-12-15T07:00Z', '2026-12-15T16:00', 'invalid'],
        wave_height: [-1, 0, 1],
        sea_level_height_msl: [-0.5, '0.3', 0.4],
      },
    }, location);
    expect(Object.keys(forecast)).toEqual(['2026-12-15T15:00', '2026-12-15T16:00']);
    expect(forecast['2026-12-15T15:00']).toMatchObject({ seaLevelHeight: -0.5, waveHeight: null });
    expect(forecast['2026-12-15T16:00']).toMatchObject({ seaLevelHeight: null, waveHeight: 0 });
  });
});

describe('marine requests', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('skips known inland presets and bypasses the old marine cache for offshore presets', async () => {
    const getItem = vi.fn((key: string) => key.startsWith('redah:marine:v1:')
      ? JSON.stringify({ hours: {}, fetchedAt: Date.now() }) : null);
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', { getItem, setItem });
    const fetch = vi.fn(async (url: string) => {
      const params = new URL(url).searchParams;
      expect(params.get('cell_selection')).toBe('sea');
      expect(params.get('hourly')?.split(',')).toContain('sea_level_height_msl');
      return new Response(JSON.stringify({
        latitude: 5.3, longitude: 115.1,
        hourly: { time: ['2026-12-15T15:00'], wave_height: [0.3], sea_level_height_msl: [-0.2] },
      }));
    });
    vi.stubGlobal('fetch', fetch);

    await expect(fetchMarineForecast(MALAYSIA_LOCATIONS[0])).resolves.toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    const result = await fetchMarineForecast(location);
    expect(result?.hours['2026-12-15T15:00'].seaLevelHeight).toBe(-0.2);
    expect(getItem).toHaveBeenCalledWith('redah:marine:v2:5.3250,115.1300');
    expect(setItem).toHaveBeenCalledOnce();
  });
});
