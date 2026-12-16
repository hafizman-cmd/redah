import { useEffect, useRef, useState } from 'react';
import { searchMalaysiaLocations } from '../api/weatherClient';
import { ACTIVITY_LABELS, fieldMode } from '../engine/windowFinder';
import type { ThemeMode } from '../hooks/useWeather';
import type { MalaysiaLocation } from '../types/weather';
import type { TempUnit } from '../utils/weatherFormatters';
import { InstallSettings } from './InstallSettings';

const PREVIEW_SPOTS_PER_ACTIVITY = 3;

function searchWords(value: string) {
  return value.toLowerCase().replace(/['’]/g, '').match(/[\p{L}\p{N}]+/gu) ?? [];
}

interface LocationHeaderProps {
  activeLocation: MalaysiaLocation;
  presetLocations: MalaysiaLocation[];
  savedLocations: MalaysiaLocation[];
  unit: TempUnit;
  theme: ThemeMode;
  loading: boolean;
  gpsLoading: boolean;
  gpsStatus: string | null;
  refreshCooldownSeconds: number;
  onSelectLocation: (location: MalaysiaLocation) => void;
  onAddCustomLocation: (location: MalaysiaLocation) => void;
  onRemoveCustomLocation: (id: string) => void;
  onLocateGps: () => void;
  onRefresh: () => void;
  onToggleUnit: () => void;
  onToggleTheme: () => void;
}

export function LocationHeader({
  activeLocation, presetLocations, savedLocations, unit, theme, loading, gpsLoading, gpsStatus,
  refreshCooldownSeconds, onSelectLocation, onAddCustomLocation, onRemoveCustomLocation,
  onLocateGps, onRefresh, onToggleUnit, onToggleTheme,
}: LocationHeaderProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showAllSpots, setShowAllSpots] = useState(false);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState<{ query: string; results: MalaysiaLocation[]; failed: boolean }>();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const trimmed = query.trim();
  const allOptions = [...savedLocations, ...presetLocations];
  const terms = searchWords(trimmed);
  const localResults = terms.length ? allOptions.filter((spot) => {
    const activity = spot.activity ? ACTIVITY_LABELS[fieldMode(spot.activity)] : '';
    const searchable = searchWords([
      spot.name, spot.state, spot.terrain, activity, ...spot.stateKeywords,
    ].join(' ')).join(' ');
    return terms.every((term) => searchable.includes(term));
  }) : [];
  const remoteResults = search?.query === trimmed
    ? search.results.filter((spot) => !allOptions.some(({ id }) => id === spot.id))
    : [];
  const searching = trimmed.length >= 2 && search?.query !== trimmed;

  useEffect(() => {
    if (!pickerOpen || trimmed.length < 2) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const results = await searchMalaysiaLocations(trimmed);
        if (!cancelled) setSearch({ query: trimmed, results, failed: false });
      } catch {
        if (!cancelled) setSearch({ query: trimmed, results: [], failed: true });
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [trimmed, pickerOpen]);

  useEffect(() => {
    if (pickerOpen) pickerRef.current?.focus();
  }, [pickerOpen]);

  const presetGroups = Object.entries(ACTIVITY_LABELS).map(([mode, label]) => {
    const locations = presetLocations.filter((spot) => spot.activity && fieldMode(spot.activity) === mode);
    const visible = showAllSpots ? locations : locations.filter(({ id }, index) =>
      index < PREVIEW_SPOTS_PER_ACTIVITY || id === activeLocation.id);
    return { label, hasMore: locations.length > visible.length, visible };
  });
  const groups: { label: string; visible: MalaysiaLocation[]; saveOnSelect?: boolean }[] = trimmed ? [
    { label: 'Preset and saved spots', visible: localResults },
    { label: 'Town results', visible: remoteResults, saveOnSelect: true },
  ] : [{ label: 'Saved spots', visible: savedLocations }, ...presetGroups];
  const themeLabel = `Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`;
  const refreshLabel = loading ? 'Updating forecast' : refreshCooldownSeconds > 0
    ? `Refresh available in ${refreshCooldownSeconds}s` : 'Refresh forecast';
  const latitude = `${Math.abs(activeLocation.latitude).toFixed(3)}°${activeLocation.latitude >= 0 ? 'N' : 'S'}`;
  const longitude = `${Math.abs(activeLocation.longitude).toFixed(3)}°${activeLocation.longitude >= 0 ? 'E' : 'W'}`;

  function closePicker() {
    setPickerOpen(false);
    setShowAllSpots(false);
    setQuery('');
    triggerRef.current?.focus();
  }

  function choose(location: MalaysiaLocation, saveOnSelect?: boolean) {
    if (saveOnSelect) onAddCustomLocation(location);
    else onSelectLocation(location);
    closePicker();
  }

  return (
    <header>
      <div className="masthead">
        <div className="wordmark">
          <img src="/icon-192.svg" alt="" width="40" height="40" />
          <h1>Redah</h1>
          <p>Outdoor weather for Malaysia</p>
        </div>
        <div className="control-row">
          <button type="button" className="control" onClick={onToggleUnit}
            aria-label={`Switch to ${unit === 'C' ? 'Fahrenheit' : 'Celsius'}`}>°{unit}</button>
          <button type="button" className="control" onClick={onToggleTheme}
            aria-label={themeLabel} title={themeLabel}>
            <svg viewBox="0 0 24 24" fill="none" width="18" height="18" aria-hidden="true"
              stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              {theme === 'dark' ? <>
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
              </> : <path d="M20.9 13.4A9 9 0 0 1 10.6 3.1 9 9 0 1 0 20.9 13.4Z" />}
            </svg>
          </button>
          <button type="button" className="control" onClick={onRefresh}
            disabled={loading || refreshCooldownSeconds > 0} aria-label={refreshLabel} title={refreshLabel}>
            <svg className={loading ? 'refresh-spinning' : undefined} viewBox="0 0 24 24" fill="none"
              width="18" height="18" aria-hidden="true" stroke="currentColor" strokeWidth="1.7"
              strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 4v5h-5m5 0a8 8 0 1 0 .2 5" />
            </svg>
            {!loading && refreshCooldownSeconds > 0 && (
              <span className="refresh-countdown" aria-hidden="true">{refreshCooldownSeconds}s</span>
            )}
          </button>
          <InstallSettings />
        </div>
      </div>
      <div className="panel spot-panel">
        <div className="spot-heading">
          <div>
            <h2>{activeLocation.name}</h2>
            <p className="spot-meta">{activeLocation.state} <span aria-hidden="true">·</span> {latitude}, {longitude}</p>
          </div>
          {activeLocation.terrain && <span className="terrain-tag">{activeLocation.terrain}</span>}
        </div>
        <div className="spot-controls">
          <button type="button" className="control spot-select" ref={triggerRef}
            aria-label={`Change location, currently ${activeLocation.name}`}
            aria-controls="spot-search" aria-expanded={pickerOpen}
            onClick={() => pickerOpen ? closePicker() : setPickerOpen(true)}>
            <span>{activeLocation.name}</span>
            <svg viewBox="0 0 16 16" fill="none" width="16" height="16" aria-hidden="true"
              stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d={pickerOpen ? 'm4 10 4-4 4 4' : 'm4 6 4 4 4-4'} />
            </svg>
          </button>
          <button type="button" className="control icon-control" onClick={onLocateGps} disabled={gpsLoading}>
            <svg viewBox="0 0 24 24" fill="none" width="16" height="16" aria-hidden="true">
              <circle cx="12" cy="12" r="6" stroke="currentColor" strokeWidth="1.7" />
              <path d="M12 2v5m0 10v5M2 12h5m10 0h5" stroke="currentColor" strokeWidth="1.7" />
            </svg>
            {gpsLoading ? 'Locating' : 'GPS'}
          </button>
        </div>
        {gpsStatus && <p className="small-note" role="status">{gpsStatus}</p>}
        <div id="spot-search" className="spot-search" role="region" aria-label="Choose a location"
          ref={pickerRef} tabIndex={-1} hidden={!pickerOpen} onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              closePicker();
            }
          }}>
            {pickerOpen && <>
              <input type="search" className="control" aria-label="Search Malaysian spots"
                value={query} onChange={(event) => setQuery(event.target.value)}
                placeholder="Search a spot, town or district" />
              {searching && <p className="small-note" role="status">Searching Malaysia…</p>}
              {search?.query === trimmed && search.failed && <p className="small-note" role="status">
                Town search is unavailable. Preset and saved spots are still searchable.
              </p>}
              {trimmed && !searching && localResults.length + remoteResults.length === 0 &&
                <p className="small-note" role="status">No matching spots.</p>}
              <div id="spot-results" className="spot-results">
                {groups.map(({ label, visible, saveOnSelect }) => visible.length > 0 && (
                  <section key={label}>
                    <h3>{label}</h3>
                    <ul aria-label={label}>
                      {visible.map((spot) => (
                        <li key={spot.id}>
                          <button type="button" aria-current={spot.id === activeLocation.id ? 'true' : undefined}
                            onClick={() => choose(spot, saveOnSelect)}>
                            {spot.name} · {spot.state}{spot.terrain && ` · ${spot.terrain}`}
                          </button>
                          {savedLocations.some(({ id }) => id === spot.id) && (
                            <button type="button" className="control" onClick={() => onRemoveCustomLocation(spot.id)}
                              aria-label={`Remove ${spot.name} from saved spots`}>Remove</button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
              {!trimmed && (showAllSpots || presetGroups.some(({ hasMore }) => hasMore)) && (
                <button type="button" className="control spot-show-more" aria-controls="spot-results"
                  onClick={() => setShowAllSpots(!showAllSpots)}>
                  {showAllSpots ? 'Show fewer locations' : 'Show all locations'}
                </button>
              )}
            </>}
        </div>
      </div>
    </header>
  );
}
