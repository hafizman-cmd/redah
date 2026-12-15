import { describe, expect, it } from 'vitest';
import { malaysiaIsoTime, malaysiaTimestamp } from '../../utils/malaysiaTime';
import {
  classifyHeatStressTier,
  computeHourlyConsensus,
  deriveMonsoonSeason,
  type OpenMeteoHourlyRaw,
} from '../consensus';

describe('consensus engine', () => {
  it('reads nullable soil series and keeps a rolling prior 24-hour rain estimate across midnight', () => {
    const start = malaysiaTimestamp('2026-12-14T01:00');
    const time = Array.from({ length: 26 }, (_, index) => malaysiaIsoTime(start + index * 3_600_000));
    const result = computeHourlyConsensus({
      time,
      precipitation_best_match: time.map((_, index) => index === 24 ? 6 : 0.5),
      soil_moisture_0_to_1cm_best_match: [null, 0, null],
      soil_moisture_1_to_3cm_best_match: [0.33, 0.39, null],
      dew_point_2m_best_match: [22.4, null],
    });
    expect(result.slice(0, 3).map((point) => point.soilMoisture)).toEqual([0.33, 0, null]);
    expect(result[0].dewPoint).toBe(22.4);
    expect(result[23].recentRainMm).toBeNull();
    expect(result[24].recentRainMm).toBe(12);
    expect(result[25].recentRainMm).toBe(17.5);
  });

  it('computes 5-model temperature spread and safely ignores partial null model values', () => {
    const raw: OpenMeteoHourlyRaw = {
      time: ['2026-07-15T09:00', '2026-07-15T10:00'],
      temperature_2m_best_match: [29.4, 31.0],
      temperature_2m_ecmwf_ifs025: [29.0, 30.5],
      temperature_2m_gfs_seamless: [30.1, 32.8],
      temperature_2m_icon_seamless: [null, 31.2],
      temperature_2m_jma_seamless: [null, null],
      precipitation_best_match: [0.0, 0.0],
      precipitation_ecmwf_ifs025: [0.0, 0.0],
      precipitation_gfs_seamless: [0.0, 0.1],
      precipitation_icon_seamless: [null, 0.0],
      precipitation_jma_seamless: [null, null],
      precipitation_probability_best_match: [10, 15],
      precipitation_probability_ecmwf_ifs025: [5, 10],
      precipitation_probability_gfs_seamless: [15, 20],
      precipitation_probability_icon_seamless: [null, null],
      precipitation_probability_jma_seamless: [null, null],
      cape_best_match: [450, 500],
      cape_ecmwf_ifs025: [400, 480],
      cape_gfs_seamless: [500, 520],
      cape_icon_seamless: [null, null],
      cape_jma_seamless: [null, null],
      showers_best_match: [0, 0],
      showers_ecmwf_ifs025: [0, 0],
      showers_gfs_seamless: [0, 0],
      showers_icon_seamless: [null, null],
      showers_jma_seamless: [null, null],
    };

    const result = computeHourlyConsensus(raw);
    expect(result).toHaveLength(2);

    // Hour 0: 3 available models (29.0 to 30.1 -> spread 1.1)
    expect(result[0].totalAvailableModels).toBe(3);
    expect(result[0].minTemp).toBe(29.0);
    expect(result[0].maxTemp).toBe(30.1);
    expect(result[0].tempSpread).toBe(1.1);
    expect(result[0].rainModelCount).toBe(0);
    expect(result[0].convectiveRisk).toBe(false);
    expect(result[0].confidence).toBe('High');

    // Hour 1: 4 available models (30.5 to 32.8 -> spread 2.3 -> Moderate)
    expect(result[1].totalAvailableModels).toBe(4);
    expect(result[1].minTemp).toBe(30.5);
    expect(result[1].maxTemp).toBe(32.8);
    expect(result[1].tempSpread).toBe(2.3);
    expect(result[1].confidence).toBe('Moderate');
  });

  it('downgrades confidence when mean CAPE >= 1500 J/kg triggers convective risk', () => {
    const raw: OpenMeteoHourlyRaw = {
      time: ['2026-04-12T15:00', '2026-04-12T16:00'],
      temperature_2m_best_match: [32.0, 32.1],
      temperature_2m_ecmwf_ifs025: [32.2, 32.0],
      temperature_2m_gfs_seamless: [32.5, 32.4],
      temperature_2m_icon_seamless: [31.9, 32.2],
      temperature_2m_jma_seamless: [32.1, 32.1],
      precipitation_best_match: [0.0, 0.5],
      precipitation_ecmwf_ifs025: [0.0, 0.0],
      precipitation_gfs_seamless: [0.0, 1.2],
      precipitation_icon_seamless: [0.0, 0.0],
      precipitation_jma_seamless: [0.0, 0.0],
      precipitation_probability_best_match: [10, 45],
      precipitation_probability_ecmwf_ifs025: [10, 20],
      precipitation_probability_gfs_seamless: [15, 65],
      precipitation_probability_icon_seamless: [10, 15],
      precipitation_probability_jma_seamless: [10, 20],
      cape_best_match: [1700, 1900],
      cape_ecmwf_ifs025: [1600, 1800],
      cape_gfs_seamless: [1800, 2100],
      cape_icon_seamless: [1550, 1650],
      cape_jma_seamless: [1600, 1750],
      showers_best_match: [0.0, 0.5],
      showers_ecmwf_ifs025: [0.0, 0.0],
      showers_gfs_seamless: [0.0, 1.2],
      showers_icon_seamless: [0.0, 0.0],
      showers_jma_seamless: [0.0, 0.0],
    };

    const result = computeHourlyConsensus(raw);

    // Hour 0: tight temp spread (0.6C) and 0/5 rain, but CAPE >= 1500 downgrades High -> Moderate
    expect(result[0].tempSpread).toBe(0.6);
    expect(result[0].meanCape).toBeGreaterThanOrEqual(1500);
    expect(result[0].convectiveRisk).toBe(true);
    expect(result[0].confidence).toBe('Moderate');

    // Hour 1: convective risk + models split on rain (2/5) -> Low
    expect(result[1].rainModelCount).toBe(2);
    expect(result[1].convectiveRisk).toBe(true);
    expect(result[1].confidence).toBe('Low');
  });

  it('classifies heat stress tiers and monsoon seasons', () => {
    expect(classifyHeatStressTier(31.5)).toBe('Normal');
    expect(classifyHeatStressTier(34.2)).toBe('Caution (Humid Heat)');
    expect(classifyHeatStressTier(38.9)).toBe('High Heat Stress');
    expect(classifyHeatStressTier(41.5)).toBe('Extreme Heat Danger');

    expect(deriveMonsoonSeason('2026-12-14T16:00')).toBe('Northeast Monsoon');
    expect(deriveMonsoonSeason('2026-04-20T12:00')).toBe('Inter-Monsoon');
    expect(deriveMonsoonSeason('2026-08-05T12:00')).toBe('Southwest Monsoon');
  });
});
