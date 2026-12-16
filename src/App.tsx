import { useEffect, useMemo, useState } from 'react';
import { fetchMarineForecast, MARINE_CACHE_TTL_MS, supportsMarineForecast } from './api/marineClient';
import { WEATHER_CACHE_TTL_MS } from './api/weatherClient';
import { ActivityWindowFinder, type WindowLimits } from './components/ActivityWindowFinder';
import { DailyForecastAccordion } from './components/DailyForecastAccordion';
import { FieldVerdictCard } from './components/FieldVerdictCard';
import { HourlySpreadChart } from './components/HourlySpreadChart';
import { LiveRadarMap } from './components/LiveRadarMap';
import { LocationHeader } from './components/LocationHeader';
import { ModelComparisonTable } from './components/ModelComparisonTable';
import { StatusFooter } from './components/StatusFooter';
import { WarningAlertBanner } from './components/WarningAlertBanner';
import { describeTideTrend } from './engine/tides';
import { findTopActivityWindows, getFieldVerdict, type FieldOptions } from './engine/windowFinder';
import { useWeather } from './hooks/useWeather';
import type { FieldActivity, FishingMode, MalaysiaLocation, MarineForecastStatus } from './types/weather';
import { malaysiaTimestamp, warningOverlaps } from './utils/malaysiaTime';

export function App() {
  const weather = useWeather();
  const { activeLocation, data, loading, isOnline, refresh, theme, unit } = weather;
  const [activity, setActivity] = useState<FieldActivity['activity']>(
    () => activeLocation.activity?.activity ?? 'hike');
  const [fishingMode, setFishingMode] = useState<FishingMode>(
    () => activeLocation.activity?.activity === 'fish' ? activeLocation.activity.mode : 'river');
  const [limits, setLimits] = useState<WindowLimits>({});
  const [selectedHourIndex, setSelectedHourIndex] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [marineResult, setMarineResult] = useState<{
    location: MalaysiaLocation;
    data: Awaited<ReturnType<typeof fetchMarineForecast>>;
  }>();
  const sea = activity === 'fish' && fishingMode === 'sea';
  const marineSupported = supportsMarineForecast(activeLocation);
  const fetchedAt = data?.fetchedAt;

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!sea || !marineSupported) return;
    let cancelled = false;
    let timer: number | undefined;
    async function updateMarine() {
      setNow(Date.now());
      const result = await fetchMarineForecast(activeLocation);
      if (cancelled) return;
      setMarineResult({ location: activeLocation, data: result });
      if (isOnline) {
        const remaining = result ? result.fetchedAt + MARINE_CACHE_TTL_MS - Date.now() : 0;
        timer = window.setTimeout(updateMarine, remaining > 0 ? remaining : 60_000);
      }
    }
    void updateMarine();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [sea, marineSupported, activeLocation, fetchedAt, isOnline]);

  function chooseActivity(location: MalaysiaLocation) {
    setSelectedHourIndex(0);
    if (!location.activity) return;
    setActivity(location.activity.activity);
    if (location.activity.activity === 'fish') setFishingMode(location.activity.mode);
  }

  function selectLocation(location: MalaysiaLocation) {
    chooseActivity(location);
    weather.selectLocation(location);
  }

  const marine = marineResult?.location === activeLocation ? marineResult.data : null;
  const selection: FieldActivity = activity === 'fish' ? { activity, mode: fishingMode } : { activity };
  const scoringTime = Math.max(now, fetchedAt ?? 0);
  const marineStatus: MarineForecastStatus = !marineSupported ? 'unsupported'
    : isOnline && marineResult?.location !== activeLocation ? 'loading'
    : !marine ? 'unavailable'
    : !isOnline || scoringTime - marine.fetchedAt >= MARINE_CACHE_TTL_MS ? 'stale'
    : 'ready';
  const tideForecast = sea && marineStatus === 'ready' && marine &&
    Object.values(marine.hours).some((hour) => hour.seaLevelHeight != null) ? marine.hours : undefined;
  const hourly = useMemo(() => data?.hourly.filter((hour) =>
    malaysiaTimestamp(hour.time) > scoringTime) ?? [], [data, scoringTime]);
  const upcomingWarnings = data?.activeWarnings.filter((warning) =>
    warningOverlaps(warning, scoringTime, Number.POSITIVE_INFINITY));
  const options: FieldOptions = {
    selection,
    warnings: upcomingWarnings,
    marine: marine?.hours,
    forecastStale: !isOnline || !fetchedAt || scoringTime - fetchedAt >= WEATHER_CACHE_TTL_MS,
    warningsStale: !data?.warningsCheckedAt || scoringTime - data.warningsCheckedAt >= 15 * 60_000 ||
      (activeLocation.id.startsWith('gps-') && activeLocation.stateKeywords.length === 0),
    marineStatus,
    custom: limits,
  };
  const verdict = getFieldVerdict(hourly, options, scoringTime);
  const windows = findTopActivityWindows(hourly, options, scoringTime);
  const pending = loading && !data;
  const offshoreSpots = weather.presetLocations.filter((location) => location.terrain === 'Coastal / Offshore');

  return (
    <main className="redah-layout">
      <LocationHeader
        activeLocation={activeLocation}
        presetLocations={weather.presetLocations}
        savedLocations={weather.savedLocations}
        unit={unit}
        theme={theme}
        loading={loading}
        gpsLoading={weather.gpsLoading}
        gpsStatus={weather.gpsStatus}
        refreshCooldownSeconds={weather.refreshCooldownSeconds}
        onSelectLocation={selectLocation}
        onAddCustomLocation={(location) => {
          chooseActivity(location);
          weather.addCustomLocation(location);
        }}
        onRemoveCustomLocation={weather.removeCustomLocation}
        onLocateGps={weather.locateWithGps}
        onRefresh={() => void refresh()}
        onToggleUnit={weather.toggleUnit}
        onToggleTheme={weather.toggleTheme}
      />

      {weather.error && !data && (
        <div className="panel forecast-error" role="alert">
          <p>{weather.error}</p>
          <button type="button" className="control" onClick={() => void refresh()}
            disabled={loading || weather.refreshCooldownSeconds > 0}>Retry</button>
        </div>
      )}

      <FieldVerdictCard
        selection={selection} fishingMode={fishingMode} onActivity={setActivity} onFishingMode={setFishingMode}
        verdict={verdict} hourly={hourly} marine={marine?.hours}
        tideSummary={tideForecast && describeTideTrend(tideForecast, verdict.startTime, verdict.endTime)}
        unit={unit} pending={pending} warningsUnavailable={!!data && options.warningsStale === true}
        advisories={data && <WarningAlertBanner warnings={upcomingWarnings ?? []} airQuality={data.airQuality} />}
      />
      {sea && !marineSupported ? (
        <section className="panel window-panel" aria-labelledby="offshore-heading">
          <div className="section-heading"><h2 id="offshore-heading">Choose an offshore spot</h2></div>
          <select className="control offshore-picker" aria-labelledby="offshore-heading" value=""
            onChange={(event) => {
              const location = offshoreSpots.find((spot) => spot.id === event.target.value);
              if (location) selectLocation(location);
            }}>
            <option value="" disabled>Select a fishing spot</option>
            {offshoreSpots.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </section>
      ) : (
        <ActivityWindowFinder windows={windows} limits={limits} onLimits={setLimits} selection={selection}
          pending={pending} marineStatus={marineStatus} tideForecast={tideForecast} now={scoringTime} />
      )}

      <LiveRadarMap activeLocation={activeLocation} theme={theme}
        gpsLoading={weather.gpsLoading} onLocateGps={weather.locateWithGps} />

      {data && (
        <section className="panel supporting-panel" aria-labelledby="support-heading">
          <div className="section-heading"><h2 id="support-heading">Forecast details</h2></div>
          <details>
            <summary>Hourly forecast and model spread</summary>
            <p className="small-note">{data.confidenceExplanation}</p>
            <HourlySpreadChart hourly={hourly} unit={unit} selectedIndex={selectedHourIndex} onSelectIndex={setSelectedHourIndex} />
            <ModelComparisonTable hourly={hourly} unit={unit} selectedIndex={selectedHourIndex} onSelectIndex={setSelectedHourIndex} />
          </details>
          <details>
            <summary>Daily outlook</summary>
            <DailyForecastAccordion daily={data.daily} unit={unit} />
          </details>
        </section>
      )}

      <StatusFooter fetchedAt={fetchedAt ?? null} isOnline={isOnline} />
    </main>
  );
}

export default App;
