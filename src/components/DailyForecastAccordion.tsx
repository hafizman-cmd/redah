import { useState } from 'react';
import type { DailyForecastSummary } from '../types/weather';
import {
  confidenceBadgeClasses,
  describeWeatherCode,
  formatIsoTimeShort,
  formatShortDate,
  formatTemp,
  type TempUnit,
} from '../utils/weatherFormatters';

interface DailyForecastAccordionProps {
  daily: DailyForecastSummary[];
  unit: TempUnit;
}

const desktopForecastColumns = 'sm:grid-cols-[6rem_minmax(0,1fr)_5rem_8.5rem_1rem] sm:gap-x-4';

export function DailyForecastAccordion({
  daily,
  unit,
}: DailyForecastAccordionProps) {
  const [expandedDate, setExpandedDate] = useState<string | null>(
    daily[0]?.date ?? null
  );

  if (daily.length === 0) return null;

  const globalMin = Math.min(...daily.map((d) => d.tempMin));
  const globalMax = Math.max(...daily.map((d) => d.tempMax));
  const tempSpan = Math.max(1, globalMax - globalMin);

  return (
    <section
      aria-label="7-Day Forecast"
      className="border border-slate-200 bg-white p-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="mb-2 flex items-baseline justify-between gap-2 pr-[33px] sm:pr-[45px]">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
          7-Day Outlook
        </h2>
        <span className="w-[4.5rem] shrink-0 whitespace-nowrap text-center text-[10px] font-semibold text-slate-500 sm:w-[8.5rem] dark:text-slate-400">
          Daily low / high
        </span>
      </div>

      <div className="divide-y divide-slate-200 border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
        {daily.map((day, idx) => {
          const isOpen = expandedDate === day.date;
          const { dayLabel, dateLabel } = formatShortDate(day.date);
          const leftPct = ((day.tempMin - globalMin) / tempSpan) * 100;
          const widthPct = Math.max(
            8,
            ((day.tempMax - day.tempMin) / tempSpan) * 100
          );

          return (
            <div key={day.date} className="bg-slate-50 dark:bg-slate-950">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setExpandedDate(isOpen ? null : day.date)}
                className={`group grid w-full grid-cols-[2.75rem_minmax(0,1fr)_4.5rem_0.875rem] items-center gap-x-1.5 px-3 py-2.5 text-left transition hover:bg-slate-100 dark:hover:bg-slate-900 ${desktopForecastColumns}`}
              >
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {idx === 0 ? 'Today' : dayLabel}
                  </div>
                  <div className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {dateLabel}
                  </div>
                </div>

                <div className="min-w-0">
                  <div className="wrap-break-word text-xs font-medium text-slate-800 dark:text-slate-200">
                    {describeWeatherCode(day.weatherCode)}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span
                      className={`border px-1 py-0.2 font-bold uppercase ${confidenceBadgeClasses(day.dominantConfidence)}`}
                    >
                      {day.dominantConfidence}
                    </span>
                    <span className="tabular-nums text-slate-500 dark:text-slate-400">
                      {Math.round(day.precipitationProbabilityMax)}% ·{' '}
                      {day.precipitationSum.toFixed(1)}&nbsp;mm
                    </span>
                  </div>
                </div>

                {day.hasAfternoonConvectiveRisk && (
                  <span className="col-start-2 row-start-2 mt-1 w-max border border-amber-500/40 bg-amber-50 px-1 text-[10px] font-semibold text-amber-800 sm:col-start-3 sm:row-start-1 sm:mt-0 dark:bg-amber-950/60 dark:text-amber-300">
                    PM STORM
                  </span>
                )}

                <div className="col-start-3 row-start-1 grid grid-cols-2 items-center gap-1 text-center sm:col-start-4 sm:grid-cols-[2rem_4rem_2rem]">
                  <span className="whitespace-nowrap tabular-nums text-xs text-slate-500 dark:text-slate-400">
                    <span className="sr-only">Low </span>
                    {formatTemp(day.tempMin, unit, 0)}
                  </span>
                  <div aria-hidden="true" className="relative hidden h-1.5 bg-slate-200 sm:block dark:bg-slate-800">
                    <div
                      className="absolute top-0 h-1.5 bg-[var(--chart)]"
                      style={{
                        left: `${leftPct}%`,
                        width: `${Math.min(100 - leftPct, widthPct)}%`,
                      }}
                    />
                  </div>
                  <span className="whitespace-nowrap tabular-nums text-xs font-bold text-slate-900 dark:text-slate-100">
                    <span className="sr-only">High </span>
                    {formatTemp(day.tempMax, unit, 0)}
                  </span>
                </div>
                <svg
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                  className="col-start-4 row-start-1 size-3.5 self-start text-slate-500 group-aria-expanded:rotate-180 motion-safe:transition-transform sm:col-start-5 sm:size-4 dark:text-slate-400"
                >
                  <path d="M4 6L8 10L12 6" stroke="currentColor" strokeWidth="1.6" />
                </svg>
              </button>

              {isOpen && (
                <div className={`grid grid-cols-2 gap-x-4 gap-y-2 border-t border-slate-200 bg-white px-3 py-3 text-xs dark:border-slate-800 dark:bg-slate-900 ${desktopForecastColumns}`}>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Max Feels Like
                    </div>
                    <div className="mt-0.5 font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatTemp(day.apparentTempMax, unit)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Peak UV Index
                    </div>
                    <div className="mt-0.5 font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {day.uvIndexMax.toFixed(1)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Sunrise (MYT)
                    </div>
                    <div className="mt-0.5 font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatIsoTimeShort(day.sunrise)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Sunset (MYT)
                    </div>
                    <div className="mt-0.5 font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatIsoTimeShort(day.sunset)}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
