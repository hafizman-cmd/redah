import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchWeatherDashboard } from '../api/weatherClient';
import {
  DEFAULT_MALAYSIA_LOCATION,
  MALAYSIA_LOCATIONS,
  findNearestPresetLocation,
  isWithinMalaysiaBounds,
} from '../data/malaysiaLocations';
import type { MalaysiaLocation, WeatherDashboardData } from '../types/weather';
import type { TempUnit } from '../utils/weatherFormatters';

const ACTIVE_LOCATION_KEY = 'redah:active_location:v1';
const SAVED_LOCATIONS_KEY = 'redah:saved_locations:v1';
const UNIT_KEY = 'redah:temp_unit:v1';
const THEME_KEY = 'redah:theme:v1';
const REFRESH_COOLDOWN_SECONDS = 60;

export type ThemeMode = 'light' | 'dark';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function readPreference(key: string) {
  return window.localStorage.getItem(key) ??
    window.localStorage.getItem(key.replace(/^redah:/, 'cekhujan:'));
}

function readStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = readPreference(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getInitialTheme(): ThemeMode {
  try {
    const stored = readPreference(THEME_KEY);
    if (stored === 'light' || stored === 'dark') {
      return stored;
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    // Fallback below
  }
  return 'light';
}

function getInitialLocation(): MalaysiaLocation {
  const stored = readStoredJson<MalaysiaLocation | null>(ACTIVE_LOCATION_KEY, null);
  if (stored && typeof stored.latitude === 'number' && typeof stored.longitude === 'number') {
    const preset = MALAYSIA_LOCATIONS.find((location) => location.id === stored.id);
    if (preset) return preset;
    if (stored.id.startsWith('custom-') || stored.id.startsWith('gps-')) return stored;
  }
  return DEFAULT_MALAYSIA_LOCATION;
}

export function useWeather() {
  const [activeLocation, setActiveLocationState] =
    useState<MalaysiaLocation>(getInitialLocation);
  const [savedLocations, setSavedLocations] = useState<MalaysiaLocation[]>(() =>
    readStoredJson<MalaysiaLocation[]>(SAVED_LOCATIONS_KEY, [])
  );
  const [unit, setUnit] = useState<TempUnit>(() => {
    try {
      const stored = readPreference(UNIT_KEY);
      return stored === 'F' ? 'F' : 'C';
    } catch {
      return 'C';
    }
  });
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [data, setData] = useState<WeatherDashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [refreshCooldownSeconds, setRefreshCooldownSeconds] = useState<number>(0);
  const [gpsLoading, setGpsLoading] = useState<boolean>(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(
    null
  );
  const [installDismissed, setInstallDismissed] = useState<boolean>(false);

  const locationRef = useRef(activeLocation);
  locationRef.current = activeLocation;
  const requestId = useRef(0);
  const wasOnline = useRef(isOnline);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    document.querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'dark' ? '#17291F' : '#F8F8EF');
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore storage error
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(UNIT_KEY, unit);
    } catch {
      // Ignore storage error
    }
  }, [unit]);

  useEffect(() => {
    try {
      window.localStorage.setItem(ACTIVE_LOCATION_KEY, JSON.stringify(activeLocation));
    } catch {
      // Ignore storage error
    }
  }, [activeLocation]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SAVED_LOCATIONS_KEY, JSON.stringify(savedLocations));
    } catch {
      // Ignore storage error
    }
  }, [savedLocations]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    const handler = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
    };
  }, []);

  useEffect(() => {
    if (refreshCooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setRefreshCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [refreshCooldownSeconds]);

  const loadWeather = useCallback(
    async (location: MalaysiaLocation, forceRefresh = false) => {
      const id = ++requestId.current;
      const isCurrent = () => locationRef.current === location && requestId.current === id;
      setLoading(true);
      setError(null);
      try {
        const result = await fetchWeatherDashboard(location, {
          forceRefresh,
          onBackgroundUpdate: (fresh) => {
            if (isCurrent()) {
              setData(fresh);
            }
          },
        });
        if (isCurrent()) {
          setData(result);
        }
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to fetch weather forecast data.';
        if (isCurrent()) setError(message);
      } finally {
        if (isCurrent()) setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadWeather(activeLocation, false);
  }, [activeLocation, loadWeather]);

  useEffect(() => {
    const reconnected = isOnline && !wasOnline.current;
    wasOnline.current = isOnline;
    if (!isOnline) return;
    const sync = () => {
      if (document.visibilityState === 'visible') void loadWeather(locationRef.current, true);
    };
    if (reconnected) sync();
    const interval = window.setInterval(sync, 15 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [isOnline, loadWeather]);

  const selectLocation = useCallback((location: MalaysiaLocation) => {
    setGpsStatus(null);
    setActiveLocationState(location);
  }, []);

  const addCustomLocation = useCallback((location: MalaysiaLocation) => {
    setSavedLocations((prev) => {
      const existsInPresets = MALAYSIA_LOCATIONS.some((preset) => preset.id === location.id);
      if (existsInPresets) return prev;
      if (prev.some((item) => item.id === location.id)) return prev;
      return [location, ...prev].slice(0, 10);
    });
    setGpsStatus(null);
    setActiveLocationState(location);
  }, []);

  const removeCustomLocation = useCallback(
    (locationId: string) => {
      setSavedLocations((prev) => prev.filter((item) => item.id !== locationId));
      if (activeLocation.id === locationId) {
        setActiveLocationState(DEFAULT_MALAYSIA_LOCATION);
      }
    },
    [activeLocation.id]
  );

  const locateWithGps = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is not supported by this browser.');
      return;
    }

    setGpsLoading(true);
    setGpsStatus(null);
    const startingLocation = locationRef.current;
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGpsLoading(false);
        if (locationRef.current !== startingLocation) return;
        const { latitude, longitude } = position.coords;
        if (!isWithinMalaysiaBounds(latitude, longitude)) {
          setGpsStatus('GPS coordinates are outside the Malaysia forecast area.');
          return;
        }
        const nearest = findNearestPresetLocation(latitude, longitude);
        const nearby = Math.hypot(nearest.latitude - latitude, nearest.longitude - longitude) <= 0.15;
        setGpsStatus(nearby
          ? `Local warning match uses the area around ${nearest.name}.`
          : 'Check local warnings for these GPS coordinates.');
        setActiveLocationState({
          id: `gps-${latitude.toFixed(4)},${longitude.toFixed(4)}`,
          name: 'GPS location',
          state: nearby ? nearest.state : 'Malaysia',
          region: nearby ? nearest.region : latitude < 4.9 && longitude > 109 ? 'Sarawak'
            : longitude > 115 ? 'Sabah' : 'Peninsular',
          latitude, longitude,
          stateKeywords: nearby ? nearest.stateKeywords : [],
        });
      },
      () => {
        setGpsLoading(false);
        setGpsStatus('Location access denied or timed out.');
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  }, []);

  const refresh = useCallback(async () => {
    if (refreshCooldownSeconds > 0 || loading) return;
    setRefreshCooldownSeconds(REFRESH_COOLDOWN_SECONDS);
    await loadWeather(activeLocation, true);
  }, [activeLocation, loadWeather, loading, refreshCooldownSeconds]);

  const toggleUnit = useCallback(() => {
    setUnit((prev) => (prev === 'C' ? 'F' : 'C'));
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const promptInstall = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  }, [installPrompt]);

  const dismissInstall = useCallback(() => {
    setInstallDismissed(true);
  }, []);

  return {
    activeLocation,
    presetLocations: MALAYSIA_LOCATIONS,
    savedLocations,
    unit,
    theme,
    data: data?.location === activeLocation ? data : null,
    loading,
    error,
    isOnline,
    refreshCooldownSeconds,
    gpsLoading,
    gpsStatus,
    canInstall: installPrompt !== null && !installDismissed,
    selectLocation,
    addCustomLocation,
    removeCustomLocation,
    locateWithGps,
    refresh,
    toggleUnit,
    toggleTheme,
    promptInstall,
    dismissInstall,
  };
}
