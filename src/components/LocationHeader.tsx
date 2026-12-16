import { useEffect, useState } from 'react';
import { searchMalaysiaLocations } from '../api/weatherClient';
import { ACTIVITY_LABELS, fieldMode } from '../engine/windowFinder';
import type { ThemeMode } from '../hooks/useWeather';
import type { MalaysiaLocation } from '../types/weather';
import type { TempUnit } from '../utils/weatherFormatters';
import { InstallSettings } from './InstallSettings';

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
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState<{ query: string; results: MalaysiaLocation[]; failed: boolean }>();
  const trimmed = query.trim();
  const localResults = presetLocations.filter((spot) =>
    `${spot.name} ${spot.state} ${spot.terrain}`.toLowerCase().includes(trimmed.toLowerCase()));
  const remoteResults = search?.query === trimmed ? search.results : [];
  const searching = trimmed.length >= 2 && search?.query !== trimmed;

  useEffect(() => {
    if (!searchOpen || trimmed.length < 2) return;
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
  }, [trimmed, searchOpen]);

  const allOptions = [...savedLocations, ...presetLocations];
  const activeInOptions = allOptions.some(({ id }) => id === activeLocation.id);
  const themeLabel = `Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`;
  const refreshLabel = loading ? 'Updating forecast' : refreshCooldownSeconds > 0
    ? `Refresh available in ${refreshCooldownSeconds}s` : 'Refresh forecast';
  const latitude = `${Math.abs(activeLocation.latitude).toFixed(3)}°${activeLocation.latitude >= 0 ? 'N' : 'S'}`;
  const longitude = `${Math.abs(activeLocation.longitude).toFixed(3)}°${activeLocation.longitude >= 0 ? 'E' : 'W'}`;

  function choose(location: MalaysiaLocation) {
    onSelectLocation(location);
    setSearchOpen(false);
    setQuery('');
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
          <select className="control spot-select" aria-label="Select a field spot"
            value={activeLocation.id}
            onChange={(event) => {
              const picked = allOptions.find((spot) => spot.id === event.target.value);
              if (picked) choose(picked);
            }}>
            {!activeInOptions && <option value={activeLocation.id}>{activeLocation.name}</option>}
            {savedLocations.length > 0 && <optgroup label="Saved spots">
              {savedLocations.map((location) => <option key={location.id} value={location.id}>
                {location.name} · {location.state}
              </option>)}
            </optgroup>}
            {Object.entries(ACTIVITY_LABELS).map(([mode, label]) => (
              <optgroup key={mode} label={label}>
                {presetLocations.filter((location) => location.activity && fieldMode(location.activity) === mode)
                  .map((location) => <option key={location.id} value={location.id}>
                    {location.name} · {location.state} · {location.terrain}
                  </option>)}
              </optgroup>
            ))}
          </select>
          <button type="button" className="control icon-control" onClick={onLocateGps} disabled={gpsLoading}>
            <svg viewBox="0 0 24 24" fill="none" width="16" height="16" aria-hidden="true">
              <circle cx="12" cy="12" r="6" stroke="currentColor" strokeWidth="1.7" />
              <path d="M12 2v5m0 10v5M2 12h5m10 0h5" stroke="currentColor" strokeWidth="1.7" />
            </svg>
            {gpsLoading ? 'Locating' : 'GPS'}
          </button>
          <button type="button" className="control icon-control" onClick={() => setSearchOpen(!searchOpen)}
            aria-controls="spot-search" aria-expanded={searchOpen}>
            <svg viewBox="0 0 24 24" fill="none" width="16" height="16" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="6" stroke="currentColor" strokeWidth="1.7" />
              <path d="m15 15 5 5" stroke="currentColor" strokeWidth="1.7" />
            </svg>
            {searchOpen ? 'Close' : 'Search'}
          </button>
        </div>
        {gpsStatus && <p className="small-note" role="status">{gpsStatus}</p>}
        {searchOpen && (
          <div id="spot-search" className="spot-search" onKeyDown={(event) => {
            if (event.key === 'Escape') setSearchOpen(false);
          }}>
            <input type="search" className="control" aria-label="Search Malaysian spots" autoFocus
              value={query} onChange={(event) => setQuery(event.target.value)}
              placeholder="Search a spot, town or district" />
            {searching && <p className="small-note" role="status">Searching Malaysia…</p>}
            {search?.query === trimmed && search.failed && <p className="small-note" role="status">
              Town search is unavailable. Preset spots are still searchable.
            </p>}
            {trimmed.length >= 2 && !searching && localResults.length + remoteResults.length === 0 &&
              <p className="small-note" role="status">No matching spots.</p>}
            <ul>
              {!trimmed && savedLocations.map((spot) => (
                <li key={spot.id}>
                  <button type="button" onClick={() => choose(spot)}>{spot.name} · {spot.state}</button>
                  <button type="button" className="control" onClick={() => onRemoveCustomLocation(spot.id)}
                    aria-label={`Remove ${spot.name} from saved spots`}>Remove</button>
                </li>
              ))}
              {trimmed.length >= 2 && localResults.map((spot) => (
                <li key={spot.id}><button type="button" onClick={() => choose(spot)}>{spot.name} · {spot.terrain}</button></li>
              ))}
              {remoteResults.map((spot) => (
                <li key={spot.id}><button type="button" onClick={() => {
                  onAddCustomLocation(spot);
                  setSearchOpen(false);
                  setQuery('');
                }}>{spot.name} · {spot.state}</button></li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </header>
  );
}
