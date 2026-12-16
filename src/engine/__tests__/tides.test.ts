import { describe, expect, it } from 'vitest';
import type { MarineForecast } from '../../types/weather';
import { malaysiaIsoTime, malaysiaTimestamp } from '../../utils/malaysiaTime';
import { describeTideTrend, findTideTurns, sampleSeaLevels } from '../tides';
import { HOUR_MS } from '../windowFinder';

const start = malaysiaTimestamp('2026-12-15T23:00');
const hour = (index: number) => start + index * HOUR_MS;

function forecast(heights: (number | null)[]): MarineForecast {
  return Object.fromEntries(heights.map((seaLevelHeight, index) => [malaysiaIsoTime(hour(index)), {
    seaLevelHeight, waveHeight: null, swellHeight: null, swellPeriod: null, waveDirection: null, swellDirection: null,
  }]));
}

describe('sea-level estimates', () => {
  it.each([
    [[-0.4, -0.1, 0.2, 0.3], 'Estimated rising tide'],
    [[0.4, 0.1, -0.1, -0.3], 'Estimated falling tide'],
    [[0.3, 0.2, 0.1, 0.3], 'Estimated tide changes direction'],
    [[0.3, 0.3, 0.3, 0.3], 'Estimated steady water level'],
    [[0.1, null, 0.3, 0.4], 'Tide estimate unavailable for this window.'],
    [[0.1, 0.2, 0.3], 'Tide estimate unavailable for this window.'],
  ] as const)('describes %j across midnight as %s', (heights, description) => {
    expect(describeTideTrend(forecast([...heights]), '2026-12-15T23:00', '2026-12-16T02:00')).toBe(description);
  });

  it('finds highs and lows within covered segments and skips turns across missing hours', () => {
    const points = sampleSeaLevels(forecast([0, 2, 2, 0, null, -1, -2, 0]), start, hour(7));
    expect(findTideTurns(points)).toEqual([
      { kind: 'high', time: hour(1), height: 2 },
      { kind: 'low', time: hour(6), height: -2 },
    ]);
  });
});
