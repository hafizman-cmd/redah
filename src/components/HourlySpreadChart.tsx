import { useCallback, useRef } from 'react';
import type { HourlyConsensusPoint } from '../types/weather';
import {
  confidenceBadgeClasses,
  convertTemp,
  formatSpread,
  formatTemp,
  type TempUnit,
} from '../utils/weatherFormatters';

interface HourlySpreadChartProps {
  hourly: HourlyConsensusPoint[];
  unit: TempUnit;
  selectedIndex: number;
  onSelectIndex: (index: number) => void;
}

const SVG_WIDTH = 620;
const SVG_HEIGHT = 210;
const PAD_LEFT = 36;
const PAD_RIGHT = 14;
const PAD_TOP = 20;
const PAD_BOTTOM = 28;
const PLOT_W = SVG_WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_H = SVG_HEIGHT - PAD_TOP - PAD_BOTTOM;

export function HourlySpreadChart({
  hourly,
  unit,
  selectedIndex,
  onSelectIndex,
}: HourlySpreadChartProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const points = hourly.slice(0, 24);

  const updateFromClientX = useCallback(
    (clientX: number) => {
      if (!svgRef.current || points.length === 0) return;
      const rect = svgRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      const relX = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
      const clampedPlotX = Math.max(PAD_LEFT, Math.min(SVG_WIDTH - PAD_RIGHT, relX));
      const ratio =
        points.length > 1 ? (clampedPlotX - PAD_LEFT) / PLOT_W : 0;
      const idx = Math.round(ratio * (points.length - 1));
      onSelectIndex(Math.max(0, Math.min(points.length - 1, idx)));
    },
    [points.length, onSelectIndex]
  );

  if (points.length === 0) {
    return null;
  }

  const safeIdx = Math.max(0, Math.min(points.length - 1, selectedIndex));
  const activePoint = points[safeIdx];

  const allTemps = points.flatMap((p) => [
    convertTemp(p.minTemp, unit),
    convertTemp(p.maxTemp, unit),
    convertTemp(p.bestMatchTemp, unit),
  ]);
  const rawMin = Math.min(...allTemps);
  const rawMax = Math.max(...allTemps);
  const tempFloor = Math.floor(rawMin - 1);
  const tempCeil = Math.ceil(rawMax + 1);
  const tempSpan = Math.max(2, tempCeil - tempFloor);

  const maxPrecip = Math.max(
    2,
    ...points.map((p) => p.bestMatchPrecip)
  );

  const xAt = (idx: number) =>
    points.length > 1
      ? PAD_LEFT + (idx / (points.length - 1)) * PLOT_W
      : PAD_LEFT + PLOT_W / 2;

  const yAtTemp = (tempC: number) => {
    const val = convertTemp(tempC, unit);
    const norm = (val - tempFloor) / tempSpan;
    return PAD_TOP + PLOT_H - norm * PLOT_H;
  };

  const upperBandCoords = points.map((p, i) => `${xAt(i).toFixed(1)},${yAtTemp(p.maxTemp).toFixed(1)}`);
  const lowerBandCoords = [...points]
    .reverse()
    .map((p, revIdx) => {
      const i = points.length - 1 - revIdx;
      return `${xAt(i).toFixed(1)},${yAtTemp(p.minTemp).toFixed(1)}`;
    });
  const spreadPolygonPoints = [...upperBandCoords, ...lowerBandCoords].join(' ');

  const bestLinePath = points
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(1)},${yAtTemp(p.bestMatchTemp).toFixed(1)}`
    )
    .join(' ');

  const gridTicks = [tempFloor, tempFloor + tempSpan / 2, tempCeil];
  const barWidth = Math.max(4, PLOT_W / Math.max(points.length, 1) - 4);
  const precipMaxHeight = PLOT_H * 0.34;

  return (
    <section
      aria-label="24-Hour Multi-Model Temperature Spread and Precipitation Chart"
      className="border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            24-Hour Model Spread & Rain
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Drag or tap chart to inspect hourly model agreement
          </p>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-4 bg-[var(--chart)]/25 border border-[var(--chart)]/50" />
            Min-Max Spread
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 bg-[var(--chart)]" />
            Best Match
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2 bg-[var(--rain)]" />
            Rain mm
          </span>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 border border-slate-200 bg-slate-50 p-2.5 text-xs sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-950">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Hour (MYT)
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 font-bold tabular-nums text-slate-900 dark:text-slate-100">
            <span>{activePoint.hourLabel}</span>
            <span
              className={`border px-1 py-0.2 text-[10px] font-bold uppercase ${confidenceBadgeClasses(activePoint.confidence)}`}
            >
              {activePoint.confidence}
            </span>
          </div>
        </div>

        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Temp / Spread
          </div>
          <div className="mt-0.5 font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {formatTemp(activePoint.bestMatchTemp, unit)} ({formatSpread(activePoint.tempSpread, unit)})
          </div>
        </div>

        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Rain Consensus
          </div>
          <div className="mt-0.5 font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {activePoint.rainModelCount}/{activePoint.totalAvailableModels} models ·{' '}
            {activePoint.bestMatchPrecip.toFixed(1)} mm
          </div>
        </div>

        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            CAPE / Wind
          </div>
          <div className="mt-0.5 font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {activePoint.meanCape} J/kg · {Math.round(activePoint.bestMatchWindGusts)} km/h
          </div>
        </div>
      </div>

      <div className="mt-2 select-none touch-pan-y">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          className="h-auto w-full cursor-crosshair overflow-visible"
          role="img"
          aria-label="Hourly multi-model temperature spread and precipitation chart"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            updateFromClientX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (e.buttons > 0 || e.pointerType === 'mouse') {
              updateFromClientX(e.clientX);
            }
          }}
        >
          {gridTicks.map((tick, idx) => {
            const y =
              PAD_TOP + PLOT_H - ((tick - tempFloor) / tempSpan) * PLOT_H;
            return (
              <g key={idx}>
                <line
                  x1={PAD_LEFT}
                  y1={y}
                  x2={SVG_WIDTH - PAD_RIGHT}
                  y2={y}
                  stroke="currentColor"
                  strokeOpacity="0.12"
                  strokeDasharray="3 3"
                />
                <text
                  x={PAD_LEFT - 6}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-500 text-[10px] tabular-nums dark:fill-slate-400"
                >
                  {Math.round(tick)}°
                </text>
              </g>
            );
          })}

          {points.map((p, i) => {
            const precipRatio = Math.min(1, p.bestMatchPrecip / maxPrecip);
            const h = precipRatio * precipMaxHeight;
            const x = xAt(i) - barWidth / 2;
            const y = PAD_TOP + PLOT_H - h;
            return (
              <g key={p.time}>
                {p.bestMatchPrecip > 0 && (
                  <rect
                    x={x}
                    y={y}
                    width={barWidth}
                    height={Math.max(2, h)}
                    fill="var(--rain)"
                    fillOpacity={0.55}
                  />
                )}
                {p.convectiveRisk && (
                  <rect
                    x={xAt(i) - 2}
                    y={6}
                    width={4}
                    height={6}
                    fill="#f59e0b"
                  />
                )}
              </g>
            );
          })}

          <polygon
            points={spreadPolygonPoints}
            fill="var(--chart)"
            fillOpacity={0.2}
          />

          <path
            d={bestLinePath}
            fill="none"
            stroke="var(--chart)"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          <line
            x1={xAt(safeIdx)}
            y1={PAD_TOP}
            x2={xAt(safeIdx)}
            y2={PAD_TOP + PLOT_H}
            stroke="currentColor"
            strokeOpacity={0.45}
            strokeWidth={1}
          />

          <circle
            cx={xAt(safeIdx)}
            cy={yAtTemp(activePoint.bestMatchTemp)}
            r={4}
            fill="var(--chart)"
            stroke="#ffffff"
            strokeWidth={1.5}
          />

          {points.map((p, i) => {
            if (i % 4 !== 0 && i !== points.length - 1) return null;
            return (
              <text
                key={`lbl-${p.time}`}
                x={xAt(i)}
                y={SVG_HEIGHT - 6}
                textAnchor="middle"
                className="fill-slate-500 text-[10px] tabular-nums dark:fill-slate-400"
              >
                {p.hourLabel}
              </text>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
