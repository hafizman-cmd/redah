import { findTideTurns, sampleSeaLevels } from '../engine/tides';
import { HOUR_MS } from '../engine/windowFinder';
import type { MarineForecast, MarineForecastStatus } from '../types/weather';
import { malaysiaIsoTime } from '../utils/malaysiaTime';
import { formatIsoTimeShort, formatShortDate } from '../utils/weatherFormatters';

interface Props {
  forecast?: MarineForecast;
  status: MarineForecastStatus;
  now: number;
}

function tideTime(timestamp: number) {
  const time = malaysiaIsoTime(timestamp);
  return `${formatShortDate(time.slice(0, 10)).dateLabel}, ${formatIsoTimeShort(time)} MYT`;
}

export function TidePanel({ forecast, status, now }: Props) {
  const start = Math.floor(now / HOUR_MS) * HOUR_MS;
  const points = forecast && status === 'ready' ? sampleSeaLevels(forecast, start, start + 24 * HOUR_MS) : [];
  const heights = points.flatMap(({ height }) => height == null ? [] : [height]);
  const low = Math.min(...heights);
  const span = Math.max(0.2, Math.max(...heights) - low);
  const x = (index: number) => 5 + index / 24 * 310;
  const y = (height: number) => 85 - (height - low) / span * 75;
  const path = points.map(({ height }, index) => {
    if (height == null) return '';
    return `${points[index - 1]?.height == null ? 'M' : 'L'}${x(index)},${y(height)}`;
  }).join(' ');
  const turns = findTideTurns(points).filter(({ time }) => time >= now);
  const message = status === 'loading' ? 'Checking tide estimates…'
    : status === 'stale' ? 'The tide forecast has expired. Refresh for a current estimate.'
    : 'Tide estimate unavailable for the next 24 hours.';

  return (
    <details className="window-settings">
      <summary>Tides</summary>
      {heights.length < 2 ? <p className="small-note">{message}</p> : (
        <>
          <p className="small-note">Estimated sea level over 24 hours</p>
          <svg className="tide-chart" viewBox="0 0 320 90" role="img" aria-label="Hourly estimated sea level over 24 hours">
            <path d={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
            {points.map(({ time, height }, index) =>
              height == null ? null : <circle key={time} cx={x(index)} cy={y(height)} r="1.4" fill="currentColor" />)}
          </svg>
          <div className="tide-chart-times"><span>{tideTime(start)}</span><span>{tideTime(start + 24 * HOUR_MS)}</span></div>
          {heights.length < points.length && <p className="small-note">Some hourly estimates are missing.</p>}
          {turns.length > 0 && (
            <ul className="tide-turns">
              {turns.map(({ time, height, kind }) => (
                <li key={time}>
                  <strong>{kind === 'high' ? 'High' : 'Low'}</strong> around {tideTime(time)} · {height.toFixed(1)} m
                </li>
              ))}
            </ul>
          )}
          <p className="small-note">
            Open-Meteo model estimate in metres relative to global mean sea level.
            Use local tide tables for launch depths and navigation.
          </p>
        </>
      )}
    </details>
  );
}
