import type { ReactNode } from 'react';
import { ACTIVITY_LABELS, fieldMode, windowDateLabel, windowHighlights } from '../engine/windowFinder';
import type {
  ActivityWindowStatus, FieldActivity, FishingMode, HourlyConsensusPoint, MarineForecast, ScoredActivityWindow,
} from '../types/weather';
import { formatTemp, formatWindowTime, type TempUnit } from '../utils/weatherFormatters';

const FIELD_NOTES = {
  hike: 'Check trail closures and stream crossings. Leave exposed ridges if thunder develops.',
  camp: 'Check drainage and shelter exposure before pitching. Keep clear of channels and riverbanks.',
  river: 'Check upstream rain, river levels and dam releases before choosing a bank or launch.',
  sea: 'Check the launch, reef passage, tides and vessel limits with local operators.',
};

const VERDICT_HEADLINES = {
  Go: 'Looks good to head out',
  Caution: 'Head out with care',
  'Hold Off': 'Hold off',
};

export function VerdictPill({ status }: { status: ActivityWindowStatus }) {
  return <span className="verdict-pill" data-status={status}><span aria-hidden="true" />{status === 'Hold Off' ? 'Hold off' : status}</span>;
}

interface Props {
  selection: FieldActivity;
  fishingMode: FishingMode;
  onActivity: (activity: FieldActivity['activity']) => void;
  onFishingMode: (mode: FishingMode) => void;
  verdict: ScoredActivityWindow;
  hourly: HourlyConsensusPoint[];
  marine?: MarineForecast;
  marineLoading: boolean;
  unit: TempUnit;
  pending: boolean;
  advisories?: ReactNode;
  warningsUnavailable: boolean;
}

const format = (value: number | null | undefined, decimals: number, suffix: string) =>
  value == null ? 'Unavailable' : `${value.toFixed(decimals)}${suffix}`;

export function FieldVerdictCard({
  selection, fishingMode, onActivity, onFishingMode, verdict, hourly, marine, marineLoading, unit, pending,
  advisories, warningsUnavailable,
}: Props) {
  const mode = fieldMode(selection);
  const hours = hourly.filter((hour) => hour.time > verdict.startTime && hour.time <= verdict.endTime);
  const [lead, extra] = windowHighlights(verdict, selection);
  const firstHour = hours[0];
  const waves = firstHour ? marine?.[firstHour.time] : undefined;
  const gustReadings = hours.flatMap((hour) =>
    hour.models.flatMap((model) => model.windGusts == null ? [] : [model.windGusts]));
  const peakGust = gustReadings.length ? Math.max(...gustReadings) : null;
  const rainHours = hours.filter((hour) => hour.models[0]?.precipitation != null);
  const totalRain = rainHours.length && rainHours.length === hours.length
    ? rainHours.reduce((sum, hour) => sum + hour.bestMatchPrecip, 0) : null;
  const metrics = [
    { label: mode === 'camp' ? 'Overnight rain' : 'Forecast rain', value: format(totalRain, 1, ' mm') },
    { label: 'Peak gust', value: format(peakGust, 0, ' km/h') },
    ...(mode === 'sea' ? [
      { label: 'First-hour waves', value: format(waves?.waveHeight, 1, ' m') },
      { label: 'First-hour swell', value: waves?.swellHeight == null ? 'Unavailable'
        : `${waves.swellHeight.toFixed(1)} m${waves.swellPeriod == null ? '' : ` / ${waves.swellPeriod.toFixed(0)} s`}` },
    ] : mode === 'camp' ? [
      { label: 'Surface soil water', value: format(firstHour?.soilMoisture == null ? null : firstHour.soilMoisture * 100, 0, '%') },
      { label: 'Overnight low', value: hours.length ? formatTemp(Math.min(...hours.map((hour) => hour.bestMatchTemp)), unit, 0) : 'Unavailable' },
    ] : [
      { label: 'Prior 24 h rain', value: format(firstHour?.recentRainMm, 1, ' mm') },
      { label: 'Peak feels like', value: hours.length ? formatTemp(Math.max(...hours.map((hour) => hour.bestMatchApparentTemp)), unit, 0) : 'Unavailable' },
    ]),
  ];

  return (
    <section className="field-card" aria-labelledby="field-heading">
      <div className="field-switches">
        <div className="segmented" role="group" aria-label="Activity">
          {(['hike', 'camp', 'fish'] as const).map((activity) => (
            <button type="button" key={activity} aria-pressed={selection.activity === activity}
              onClick={() => onActivity(activity)}>
              {activity === 'fish' ? 'Fish' : ACTIVITY_LABELS[activity]}
            </button>
          ))}
        </div>
        {selection.activity === 'fish' && (
          <div className="segmented fishing-switch" role="group" aria-label="Fishing environment">
            {(['river', 'sea'] as const).map((water) => (
              <button type="button" key={water} aria-pressed={fishingMode === water}
                onClick={() => onFishingMode(water)}>{water === 'river' ? 'River' : 'Sea'}</button>
            ))}
          </div>
        )}
      </div>

      <div className="field-body">
        <div className="field-hero" aria-live="polite" data-status={pending ? undefined : verdict.status}>
          <p className="field-period">
            {windowDateLabel(verdict.startTime, verdict.endTime)} · {formatWindowTime(verdict.startTime, verdict.endTime)}
          </p>
          <h2 id="field-heading">
            {pending ? 'Checking the forecast…' : hours.length === 0 && verdict.status === 'Caution'
              ? 'Forecast unavailable' : VERDICT_HEADLINES[verdict.status]}
          </h2>
          {!pending && <p className="field-lead">{lead}</p>}
          {!pending && extra && <p className="field-extra">{extra}</p>}
        </div>
        {!pending && <p className="field-tip">{FIELD_NOTES[mode]}</p>}
        {advisories}
        {warningsUnavailable && <p className="warning-status" role="status">MET Malaysia warning status unavailable.</p>}
        {mode === 'sea' && marineLoading && <p className="small-note" role="status">Checking wave and swell forecasts…</p>}
        {!pending && (hours.length > 0 || verdict.triggers.length > 0) && (
          <details className="field-details">
            <summary>Weather behind this advice</summary>
            {hours.length > 0 && (
              <>
                <dl className="field-metrics">
                  {metrics.map(({ label, value }) => (
                    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                  ))}
                </dl>
                <p className="small-note">Model confidence: {verdict.confidence}</p>
              </>
            )}
            <ul className="field-notes">
              {verdict.triggers.filter(({ id }) => id !== 'warnings-feed').map(({ id, text }) =>
                <li key={id}>{text}</li>)}
            </ul>
            {mode === 'sea' && (
              <p className="small-note">
                {waves && <>Wave from {format(waves.waveDirection, 0, '°')} · Swell from {format(waves.swellDirection, 0, '°')}. </>}
                Wave and swell estimates can miss local coastal, island and reef conditions.
              </p>
            )}
            {mode === 'camp' && firstHour?.dewPoint != null && (
              <p className="small-note">
                First hour · {firstHour.bestMatchHumidity}% relative humidity · {formatTemp(firstHour.dewPoint, unit, 0)} dew point
              </p>
            )}
          </details>
        )}
      </div>

      <p className="planning-note">
        Check local conditions before you set out.
      </p>
    </section>
  );
}
