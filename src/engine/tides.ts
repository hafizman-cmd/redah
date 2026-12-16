import type { MarineForecast } from '../types/weather';
import { malaysiaIsoTime, malaysiaTimestamp } from '../utils/malaysiaTime';
import { HOUR_MS } from './windowFinder';

export interface SeaLevelPoint {
  time: number;
  height: number | null;
}

export function sampleSeaLevels(forecast: MarineForecast, start: number, end: number): SeaLevelPoint[] {
  return Array.from({ length: Math.floor((end - start) / HOUR_MS) + 1 }, (_, index) => {
    const time = start + index * HOUR_MS;
    return { time, height: forecast[malaysiaIsoTime(time)]?.seaLevelHeight ?? null };
  });
}

export function describeTideTrend(forecast: MarineForecast, start: string, end: string): string {
  const points = sampleSeaLevels(forecast, malaysiaTimestamp(start), malaysiaTimestamp(end));
  const unavailable = 'Tide estimate unavailable for this window.';
  if (points.length < 2) return unavailable;
  let rising = false;
  let falling = false;
  for (const [index, point] of points.slice(1).entries()) {
    const previous = points[index].height;
    if (previous == null || point.height == null) return unavailable;
    rising ||= point.height > previous;
    falling ||= point.height < previous;
  }
  if (rising && falling) return 'Estimated tide changes direction';
  if (rising) return 'Estimated rising tide';
  if (falling) return 'Estimated falling tide';
  return 'Estimated steady water level';
}

export function findTideTurns(points: SeaLevelPoint[]) {
  const turns: { time: number; height: number; kind: 'high' | 'low' }[] = [];
  let direction = 0;
  let lastChange = 0;
  for (let index = 1; index < points.length; index++) {
    const previous = points[index - 1].height;
    const current = points[index].height;
    if (previous == null || current == null) {
      direction = 0;
      continue;
    }
    const nextDirection = Math.sign(current - previous);
    if (nextDirection === 0) continue;
    if (direction !== 0 && nextDirection !== direction) {
      const peak = points[Math.floor((lastChange + index - 1) / 2)];
      turns.push({ time: peak.time, height: previous, kind: direction > 0 ? 'high' : 'low' });
    }
    direction = nextDirection;
    lastChange = index;
  }
  return turns;
}
