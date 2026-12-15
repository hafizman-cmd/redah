import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { buildRadarTileUrl, fetchRadarManifest, RADAR_CACHE_TTL_MS } from '../api/radarClient';
import type { ThemeMode } from '../hooks/useWeather';
import type { MalaysiaLocation, RadarManifest } from '../types/weather';

interface LiveRadarMapProps {
  activeLocation: MalaysiaLocation;
  theme: ThemeMode;
  gpsLoading?: boolean;
  onLocateGps?: () => void;
}

const OSM_BASEMAP_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

const DEFAULT_ZOOM = 8;
const RADAR_MAX_NATIVE_ZOOM = 7;
const MAP_MAX_ZOOM = 14;
const MAP_MIN_ZOOM = 4;
const RADAR_OPACITY = 0.72;
const PLAYBACK_INTERVAL_MS = 650;

function formatRelativeOffsetLabel(
  frameTimeSec: number,
  latestTimeSec: number
): string {
  const diffMin = Math.round((latestTimeSec - frameTimeSec) / 60);
  if (diffMin <= 0) return 'Latest';
  return `${diffMin} min before latest`;
}

export function LiveRadarMap({
  activeLocation,
  theme,
  gpsLoading = false,
  onLocateGps,
}: LiveRadarMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const basemapLayerRef = useRef<L.TileLayer | null>(null);
  const markerInnerRef = useRef<L.CircleMarker | null>(null);
  const markerRingRef = useRef<L.CircleMarker | null>(null);

  const activeRadarLayerRef = useRef<L.TileLayer | null>(null);
  const activeRadarPathRef = useRef<string | null>(null);
  const preloadRadarLayerRef = useRef<L.TileLayer | null>(null);
  const preloadRadarPathRef = useRef<string | null>(null);
  const swapSequenceRef = useRef<number>(0);

  const initialLocationRef = useRef<MalaysiaLocation>(activeLocation);
  const initialThemeRef = useRef<ThemeMode>(theme);
  const lastCenteredLocationIdRef = useRef<string>(activeLocation.id);

  const [manifest, setManifest] = useState<RadarManifest>({
    host: '',
    generated: 0,
    frames: [],
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isStaleCache, setIsStaleCache] = useState<boolean>(false);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [playbackEnabled, setPlaybackEnabled] = useState<boolean>(true);

  const frameCount = manifest.frames.length;
  const canPlay = Boolean(manifest.host && frameCount > 1);
  const isPlaying = playbackEnabled && canPlay;

  const hasGeolocation =
    typeof navigator !== 'undefined' && 'geolocation' in navigator;

  const loadManifest = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    const result = await fetchRadarManifest({ forceRefresh });
    setManifest(result.manifest);
    setError(result.error);
    setIsStaleCache(result.stale);
    setLoading(false);

    setActiveIndex(Math.max(0, result.manifest.frames.length - 1));
  }, []);

  useEffect(() => {
    void loadManifest(false);
  }, [loadManifest]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadManifest(false);
    }, RADAR_CACHE_TTL_MS);
    return () => window.clearInterval(timer);
  }, [loadManifest]);

  // Initialize Leaflet map once
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapInstanceRef.current) return;

    const startLoc = initialLocationRef.current;
    const map = L.map(container, {
      center: [startLoc.latitude, startLoc.longitude],
      zoom: DEFAULT_ZOOM,
      minZoom: MAP_MIN_ZOOM,
      maxZoom: MAP_MAX_ZOOM,
      zoomControl: true,
      attributionControl: false,
    });

    const basemap = L.tileLayer(OSM_BASEMAP_URL, {
      minZoom: MAP_MIN_ZOOM,
      maxZoom: 19,
      className:
        initialThemeRef.current === 'dark'
          ? 'redah-basemap-tiles redah-basemap-tiles--dark'
          : 'redah-basemap-tiles',
    }).addTo(map);

    const ring = L.circleMarker([startLoc.latitude, startLoc.longitude], {
      radius: 14,
      color: '#C6E784',
      weight: 1.5,
      dashArray: '3 3',
      fillColor: '#C6E784',
      fillOpacity: 0.06,
      interactive: false,
    }).addTo(map);

    const dot = L.circleMarker([startLoc.latitude, startLoc.longitude], {
      radius: 5,
      color: '#F8F8EF',
      weight: 1.5,
      fillColor: '#17291F',
      fillOpacity: 0.95,
      interactive: false,
    }).addTo(map);

    mapInstanceRef.current = map;
    basemapLayerRef.current = basemap;
    markerRingRef.current = ring;
    markerInnerRef.current = dot;

    return () => {
      swapSequenceRef.current += 1;
      if (activeRadarLayerRef.current) {
        map.removeLayer(activeRadarLayerRef.current);
        activeRadarLayerRef.current = null;
      }
      if (preloadRadarLayerRef.current) {
        map.removeLayer(preloadRadarLayerRef.current);
        preloadRadarLayerRef.current = null;
      }
      activeRadarPathRef.current = null;
      preloadRadarPathRef.current = null;
      map.remove();
      mapInstanceRef.current = null;
      basemapLayerRef.current = null;
      markerRingRef.current = null;
      markerInnerRef.current = null;
    };
  }, []);

  // Toggle dark-mode basemap filter cleanly when theme changes
  useEffect(() => {
    const container = basemapLayerRef.current?.getContainer();
    if (!container) return;
    container.classList.toggle(
      'redah-basemap-tiles--dark',
      theme === 'dark'
    );
  }, [theme]);

  // Smoothly pan/recenter existing map and update location marker when the selected spot changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    const ring = markerRingRef.current;
    const dot = markerInnerRef.current;
    if (!map || !ring || !dot) return;

    const coords: L.LatLngExpression = [
      activeLocation.latitude,
      activeLocation.longitude,
    ];
    ring.setLatLng(coords);
    dot.setLatLng(coords);

    if (lastCenteredLocationIdRef.current !== activeLocation.id) {
      lastCenteredLocationIdRef.current = activeLocation.id;
      map.flyTo(coords, Math.max(map.getZoom(), DEFAULT_ZOOM), {
        duration: 0.65,
      });
    }
  }, [activeLocation]);

  // Playback timer
  useEffect(() => {
    if (!isPlaying) return;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % frameCount);
    }, PLAYBACK_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
    };
  }, [isPlaying, frameCount]);

  // Double-buffered radar TileLayer swap + next-frame preload to avoid blank flashing
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const frames = manifest.frames;
    if (!manifest.host || frames.length === 0) {
      if (activeRadarLayerRef.current) {
        map.removeLayer(activeRadarLayerRef.current);
        activeRadarLayerRef.current = null;
        activeRadarPathRef.current = null;
      }
      if (preloadRadarLayerRef.current) {
        map.removeLayer(preloadRadarLayerRef.current);
        preloadRadarLayerRef.current = null;
        preloadRadarPathRef.current = null;
      }
      return;
    }

    const safeIndex = Math.max(0, Math.min(frames.length - 1, activeIndex));
    const targetFrame = frames[safeIndex];
    const nextFrame =
      frames.length > 1 ? frames[(safeIndex + 1) % frames.length] : null;

    if (activeRadarPathRef.current === targetFrame.path) {
      return;
    }

    const currentSequence = ++swapSequenceRef.current;
    let fallbackTimer: number | null = null;

    const scheduleNextPreload = () => {
      if (!nextFrame || nextFrame.path === targetFrame.path) return;
      if (preloadRadarPathRef.current === nextFrame.path) return;

      if (preloadRadarLayerRef.current) {
        map.removeLayer(preloadRadarLayerRef.current);
        preloadRadarLayerRef.current = null;
        preloadRadarPathRef.current = null;
      }

      const preloadLayer = L.tileLayer(
        buildRadarTileUrl(manifest.host, nextFrame.path),
        {
          tileSize: 256,
          maxNativeZoom: RADAR_MAX_NATIVE_ZOOM,
          maxZoom: MAP_MAX_ZOOM,
          opacity: 0,
          zIndex: 200,
        }
      ).addTo(map);

      preloadRadarLayerRef.current = preloadLayer;
      preloadRadarPathRef.current = nextFrame.path;
    };

    const promoteLayer = (nextLayer: L.TileLayer) => {
      if (swapSequenceRef.current !== currentSequence) {
        if (nextLayer !== activeRadarLayerRef.current) {
          map.removeLayer(nextLayer);
        }
        return;
      }

      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }

      const previousLayer = activeRadarLayerRef.current;
      nextLayer.setOpacity(RADAR_OPACITY);
      activeRadarLayerRef.current = nextLayer;
      activeRadarPathRef.current = targetFrame.path;

      if (previousLayer && previousLayer !== nextLayer) {
        map.removeLayer(previousLayer);
      }

      scheduleNextPreload();
    };

    // If the target frame is already preloaded, swap instantaneously
    if (
      preloadRadarLayerRef.current &&
      preloadRadarPathRef.current === targetFrame.path
    ) {
      const readyLayer = preloadRadarLayerRef.current;
      preloadRadarLayerRef.current = null;
      preloadRadarPathRef.current = null;
      promoteLayer(readyLayer);
      return;
    }

    const incomingLayer = L.tileLayer(
      buildRadarTileUrl(manifest.host, targetFrame.path),
      {
        tileSize: 256,
        maxNativeZoom: RADAR_MAX_NATIVE_ZOOM,
        maxZoom: MAP_MAX_ZOOM,
        opacity: 0,
        zIndex: 200,
      }
    ).addTo(map);

    incomingLayer.once('load', () => {
      promoteLayer(incomingLayer);
    });

    fallbackTimer = window.setTimeout(() => {
      promoteLayer(incomingLayer);
    }, 550);

    return () => {
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
      }
    };
  }, [activeIndex, manifest.host, manifest.frames]);

  const handleRecenterSpot = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    map.flyTo([activeLocation.latitude, activeLocation.longitude], DEFAULT_ZOOM, {
      duration: 0.5,
    });
  };

  const handleCenterGps = () => {
    if (onLocateGps) {
      onLocateGps();
    }
    const map = mapInstanceRef.current;
    if (map) {
      map.flyTo([activeLocation.latitude, activeLocation.longitude], DEFAULT_ZOOM, {
        duration: 0.5,
      });
    }
  };

  const handleStep = (delta: number) => {
    if (manifest.frames.length === 0) return;
    setPlaybackEnabled(false);
    setActiveIndex((prev) => {
      const len = manifest.frames.length;
      return (prev + delta + len) % len;
    });
  };

  const handleTogglePlay = () => {
    if (!canPlay) return;
    if (!isPlaying && activeIndex >= frameCount - 1) {
      setActiveIndex(0);
    }
    setPlaybackEnabled(!isPlaying);
  };

  const frames = manifest.frames;
  const safeIndex =
    frames.length > 0 ? Math.max(0, Math.min(frames.length - 1, activeIndex)) : 0;
  const activeFrame = frames[safeIndex] ?? null;
  const latestFrame = frames.length > 0 ? frames[frames.length - 1] : null;
  const hasRadarFrames = Boolean(manifest.host && frames.length > 0);

  return (
    <section
      aria-labelledby="radar-heading"
      className="panel redah-radar"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="radar-heading">
              Recent rain radar
            </h2>
            {isStaleCache && hasRadarFrames && (
              <span className="border border-amber-500/40 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                Saved radar
              </span>
            )}
          </div>
          <p className="radar-caption">
            Observations from the past 2 hours ·{' '}
            {activeLocation.name}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleRecenterSpot}
            aria-label={`Recenter map on ${activeLocation.name}`}
            className="control"
          >
            Center spot
          </button>

          {hasGeolocation && onLocateGps && (
            <button
              type="button"
              onClick={handleCenterGps}
              disabled={gpsLoading}
              aria-label="Center on GPS / MY Location"
              className="control"
            >
              {gpsLoading ? 'GPS...' : 'GPS'}
            </button>
          )}
        </div>
      </div>

      {/* Map Viewport */}
      <div className="relative isolate z-0 mt-3 overflow-hidden rounded-xl bg-[var(--subtle)]">
        <div
          ref={mapContainerRef}
          className="h-[300px] w-full sm:h-[340px]"
          role="region"
          aria-label={`Interactive precipitation radar centered on ${activeLocation.name}`}
        />

        {/* Active Frame Overlay Chip */}
        <div className="radar-time">
          {loading && !hasRadarFrames ? (
            <span className="font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Loading radar…
            </span>
          ) : activeFrame && latestFrame ? (
            <>
              <span className="h-1.5 w-1.5 bg-[var(--chart)]" aria-hidden="true" />
              <span className="font-bold">{activeFrame.label}</span>
              <span className="text-slate-500 dark:text-slate-400">
                ({formatRelativeOffsetLabel(activeFrame.time, latestFrame.time)})
              </span>
            </>
          ) : (
            <span className="font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              Radar unavailable
            </span>
          )}
        </div>
      </div>

      {/* Empty or Error Status Banner */}
      {!loading && !hasRadarFrames && (
        <div
          role="status"
          className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border border-amber-500/40 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <span>
            {error
              ? `RainViewer radar feed unavailable: ${error}`
              : 'No observed radar frames returned for the past 2 hours.'}
          </span>
          <button
            type="button"
            onClick={() => void loadManifest(true)}
            className="border border-amber-600/50 bg-white px-2.5 py-0.5 text-[11px] font-bold uppercase text-amber-900 hover:bg-amber-100 dark:bg-slate-900 dark:text-amber-200 dark:hover:bg-slate-800"
          >
            RETRY
          </button>
        </div>
      )}

      {/* Timeline Playback Bar */}
      <div className="radar-timeline">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleTogglePlay}
              disabled={!canPlay}
              aria-label={isPlaying ? 'Pause radar animation' : 'Play radar animation'}
              className="control icon-control"
            >
              {isPlaying ? (
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 12 12"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <rect x="2" y="2" width="3" height="8" />
                  <rect x="7" y="2" width="3" height="8" />
                </svg>
              ) : (
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 12 12"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <polygon points="2,1.5 10.5,6 2,10.5" />
                </svg>
              )}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleStep(-1)}
              disabled={frames.length <= 1}
              aria-label="Previous radar frame"
              className="control"
            >
              Previous
            </button>

            <button
              type="button"
              onClick={() => handleStep(1)}
              disabled={frames.length <= 1}
              aria-label="Next radar frame"
              className="control"
            >
              Next
            </button>
          </div>

          <div className="flex min-w-[110px] flex-1 items-center gap-2">
            <label htmlFor="radar-timeline-slider" className="sr-only">
              Radar frame timeline
            </label>
            <input
              id="radar-timeline-slider"
              type="range"
              min={0}
              max={Math.max(0, frames.length - 1)}
              value={safeIndex}
              aria-valuetext={activeFrame?.label}
              disabled={frames.length <= 1}
              onChange={(e) => {
                setPlaybackEnabled(false);
                setActiveIndex(Number.parseInt(e.target.value, 10) || 0);
              }}
              className="w-full cursor-pointer accent-[var(--chart)] disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

        </div>

        {/* Intensity Legend & Attribution */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2 text-[10px] dark:border-slate-800">
          <div className="flex items-center gap-2 tabular-nums text-slate-600 dark:text-slate-400">
            <span>Light rain</span>
            <div
              className="flex h-2 w-28 overflow-hidden border border-slate-300 dark:border-slate-700"
              aria-label="Reflectivity intensity scale from light to heavy"
            >
              <span className="flex-1 bg-[#88d8f7]" />
              <span className="flex-1 bg-[#38bdf8]" />
              <span className="flex-1 bg-[#1d8cf8]" />
              <span className="flex-1 bg-[#facc15]" />
              <span className="flex-1 bg-[#f97316]" />
              <span className="flex-1 bg-[#ef4444]" />
            </div>
            <span>Heavy rain</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <span>Radar:</span>
            <a
              href="https://www.rainviewer.com/"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-slate-900 dark:hover:text-slate-200"
            >
              RainViewer
            </a>
            <span>·</span>
            <span>Map:</span>
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-slate-900 dark:hover:text-slate-200"
            >
              OpenStreetMap
            </a>
          </div>
        </div>
        {hasRadarFrames && (
          <details className="radar-details">
            <summary>Radar details</summary>
            <p>Frame {safeIndex + 1} of {frames.length} · Reflectivity scale 20–60+ dBZ</p>
          </details>
        )}
      </div>
    </section>
  );
}
