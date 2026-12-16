import { windowDateLabel, windowHighlights } from '../engine/windowFinder';
import { describeTideTrend } from '../engine/tides';
import type { FieldActivity, MarineForecast, MarineForecastStatus, ScoredActivityWindow } from '../types/weather';
import { formatWindowTime } from '../utils/weatherFormatters';
import { VerdictPill } from './FieldVerdictCard';
import { TidePanel } from './TidePanel';

export interface WindowLimits { maxGust?: number; maxRain?: number }

interface Props {
  windows: ScoredActivityWindow[];
  limits: WindowLimits;
  onLimits: (limits: WindowLimits) => void;
  selection: FieldActivity;
  pending: boolean;
  marineStatus: MarineForecastStatus;
  tideForecast?: MarineForecast;
  now: number;
}

export function ActivityWindowFinder({ windows, limits, onLimits, selection, pending, marineStatus, tideForecast, now }: Props) {
  const sea = selection.activity === 'fish' && selection.mode === 'sea';
  const heading = windows.some(({ status }) => status === 'Go') ? 'When to go'
    : windows.some(({ status }) => status === 'Caution') ? 'Windows to consider' : 'Upcoming windows';
  const chronologicalWindows = [...windows].sort((a, b) => a.startTime.localeCompare(b.startTime));

  return (
    <section className="panel window-panel" aria-labelledby="windows-heading">
      <div className="section-heading">
        <div>
          <h2 id="windows-heading">{heading}</h2>
          <p>{selection.activity === 'camp' ? 'Overnight stays' : '3-hour outings'} · Next 3 days</p>
        </div>
      </div>
      {windows.length ? (
        <ol className="window-list">
          {chronologicalWindows.map((window) => (
            <li key={window.startTime}>
              <div className="window-label">
                <p>{windowDateLabel(window.startTime, window.endTime)}</p>
                <strong>{formatWindowTime(window.startTime, window.endTime)}</strong>
              </div>
              <VerdictPill status={window.status} />
              <p className="window-reason">{windowHighlights(window, selection)[0]}</p>
              {sea && tideForecast && (
                <p className="window-reason tide-note">{describeTideTrend(tideForecast, window.startTime, window.endTime)}</p>
              )}
            </li>
          ))}
        </ol>
      ) : <p className="small-note">{pending ? 'Checking upcoming forecast windows…' : 'No complete forecast windows are available.'}</p>}
      {sea && <TidePanel forecast={tideForecast} status={marineStatus} now={now} />}
      <details className="window-settings">
        <summary>Custom rain and gust limits</summary>
        <p className="small-note">Lower limits can flag more windows for Caution.</p>
        <div className="limit-fields">
          <label>Max rain (mm)
            <input className="control" type="number" min="0" step="0.1" inputMode="decimal"
              placeholder="Default" value={limits.maxRain ?? ''} onChange={(event) =>
                onLimits({ ...limits, maxRain: event.target.value !== '' ? Math.max(0, event.target.valueAsNumber) : undefined })} />
          </label>
          <label>Max gust (km/h)
            <input className="control" type="number" min="0" step="1" inputMode="numeric"
              placeholder="Default" value={limits.maxGust ?? ''} onChange={(event) =>
                onLimits({ ...limits, maxGust: event.target.value !== '' ? Math.max(0, event.target.valueAsNumber) : undefined })} />
          </label>
        </div>
      </details>
    </section>
  );
}
