import type { HourlyConsensusPoint } from '../types/weather';
import { formatTempValue, type TempUnit } from '../utils/weatherFormatters';

interface ModelComparisonTableProps {
  hourly: HourlyConsensusPoint[];
  selectedIndex: number;
  onSelectIndex: (index: number) => void;
  unit: TempUnit;
}

export function ModelComparisonTable({
  hourly,
  selectedIndex,
  onSelectIndex,
  unit,
}: ModelComparisonTableProps) {
  const slice = hourly.slice(0, 24);
  if (slice.length === 0) return null;

  const safeIdx = Math.max(0, Math.min(slice.length - 1, selectedIndex));
  const point = slice[safeIdx];

  return (
    <section aria-label="Model comparison" className="panel p-2.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Model comparison
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {point.time.slice(0, 10)} · MYT
          </p>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Previous forecast hour"
            disabled={safeIdx <= 0}
            onClick={() => onSelectIndex(Math.max(0, safeIdx - 1))}
            className="h-7 border border-slate-300 px-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            -1H
          </button>
          <span className="border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-bold tabular-nums text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100">
            {point.hourLabel}
          </span>
          <button
            type="button"
            aria-label="Next forecast hour"
            disabled={safeIdx >= slice.length - 1}
            onClick={() => onSelectIndex(Math.min(slice.length - 1, safeIdx + 1))}
            className="h-7 border border-slate-300 px-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            +1H
          </button>
        </div>
      </div>

      <div className="mt-3">
        <table className="model-table w-full table-fixed border-collapse text-left text-[11px] sm:text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th scope="col" className="w-[24%]">Model</th>
              <th scope="col">Temp<br />°{unit}</th>
              <th scope="col">Rain<br />mm</th>
              <th scope="col">Rain<br />%</th>
              <th scope="col">Gust<br />km/h</th>
              <th scope="col">CAPE<br />J/kg</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {point.models.map((model) => {
              const isRainSignal =
                (model.precipitation !== null && model.precipitation >= 0.2) ||
                (model.precipitationProbability !== null &&
                  model.precipitationProbability >= 40);

              return (
                <tr
                  key={model.modelId}
                  className="hover:bg-slate-50 dark:hover:bg-slate-950/60"
                >
                  <th scope="row" className="font-semibold text-slate-900 dark:text-slate-100">
                    {model.modelLabel}
                  </th>
                  <td className="text-slate-800 dark:text-slate-200">
                    {model.temperature !== null
                      ? formatTempValue(model.temperature, unit)
                      : '--'}
                  </td>
                  <td
                    className={`${
                      isRainSignal
                        ? 'font-bold text-[var(--chart)]'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {model.precipitation !== null
                      ? model.precipitation.toFixed(1)
                      : '--'}
                  </td>
                  <td className="text-slate-700 dark:text-slate-300">
                    {model.precipitationProbability !== null
                      ? Math.round(model.precipitationProbability)
                      : '--'}
                  </td>
                  <td className="text-slate-700 dark:text-slate-300">
                    {model.windGusts !== null ? Math.round(model.windGusts) : '--'}
                  </td>
                  <td className="text-slate-700 dark:text-slate-300">
                    {model.cape !== null ? `${Math.round(model.cape)}` : '--'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
