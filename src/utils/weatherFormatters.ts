import type { ConfidenceLevel } from '../types/weather';

export type TempUnit = 'C' | 'F';

export function convertTemp(celsius: number, unit: TempUnit): number {
  if (unit === 'F') {
    return (celsius * 9) / 5 + 32;
  }
  return celsius;
}

export function formatTemp(celsius: number, unit: TempUnit, decimals = 1): string {
  const val = convertTemp(celsius, unit);
  return `${val.toFixed(decimals)}°${unit}`;
}

export function formatTempValue(celsius: number, unit: TempUnit, decimals = 1): string {
  return convertTemp(celsius, unit).toFixed(decimals);
}

export function formatSpread(deltaCelsius: number, unit: TempUnit): string {
  const delta = unit === 'F' ? (deltaCelsius * 9) / 5 : deltaCelsius;
  return `${delta.toFixed(1)}°${unit}`;
}

export function describeWeatherCode(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code === 1) return 'Mainly Clear';
  if (code === 2) return 'Partly Cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Haze / Fog';
  if (code >= 51 && code <= 55) return 'Drizzle';
  if (code === 56 || code === 57) return 'Freezing Drizzle';
  if (code === 61) return 'Light Rain';
  if (code === 63) return 'Moderate Rain';
  if (code === 65) return 'Heavy Rain';
  if (code >= 66 && code <= 67) return 'Heavy Cold Rain';
  if (code === 80) return 'Light Showers';
  if (code === 81) return 'Moderate Showers';
  if (code === 82) return 'Violent Showers';
  if (code === 95) return 'Thunderstorm';
  if (code === 96 || code === 99) return 'Severe Thunderstorm';
  return 'Variable Sky';
}

export function formatShortDate(isoDate: string): { dayLabel: string; dateLabel: string } {
  const [year, month, day] = isoDate.split('-').map((n) => Number.parseInt(n, 10));
  if (!year || !month || !day) {
    return { dayLabel: isoDate, dateLabel: '' };
  }
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  const dayLabel = utcDate.toLocaleDateString('en-MY', {
    weekday: 'short',
    timeZone: 'UTC',
  });
  const dateLabel = utcDate.toLocaleDateString('en-MY', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  return { dayLabel, dateLabel };
}

export function formatIsoTimeShort(isoDateTime: string): string {
  if (isoDateTime.length >= 16) {
    return isoDateTime.slice(11, 16);
  }
  return isoDateTime;
}

export function formatWindowTime(start: string, end: string): string {
  function clock(time: string) {
    const hour = Number(time.slice(11, 13));
    const minutes = time.slice(14, 16);
    return { label: `${hour % 12 || 12}${minutes === '00' ? '' : `:${minutes}`}`, period: hour < 12 ? 'am' : 'pm' };
  }

  const from = clock(start);
  const to = clock(end);
  return `${from.label}${from.period === to.period ? '' : ` ${from.period}`}–${to.label} ${to.period} MYT`;
}

export function confidenceBadgeClasses(confidence: ConfidenceLevel): string {
  if (confidence === 'High') {
    return 'border-emerald-600/30 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-300';
  }
  if (confidence === 'Moderate') {
    return 'border-amber-600/30 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/60 dark:text-amber-300';
  }
  return 'border-rose-600/30 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/60 dark:text-rose-300';
}

