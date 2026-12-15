import { describe, expect, it } from 'vitest';
import { MALAYSIA_LOCATIONS } from '../../data/malaysiaLocations';
import { parseMarineForecast } from '../marineClient';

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
      [time]: { waveHeight: 0, swellHeight: 0, swellPeriod: null, waveDirection: 0, swellDirection: null },
    });
  });

  it('rejects a distant offshore grid cell and a missing hourly payload', () => {
    expect(parseMarineForecast({
      latitude: 4, longitude: 115,
      hourly: { time: ['2026-12-15T15:00'], wave_height: [1] },
    }, location)).toEqual({});
    expect(parseMarineForecast({ latitude: 5.3, longitude: 115.1 }, location)).toEqual({});
  });
});
