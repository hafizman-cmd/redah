import type {
  ConfidenceLevel, FieldActivity, FieldTrigger, FieldVerdict, HourlyConsensusPoint,
  MarineForecast, MarineForecastStatus, MetMalaysiaWarning, ScoredActivityWindow,
} from '../types/weather';
import { malaysiaIsoTime, malaysiaTimestamp, warningOverlaps } from '../utils/malaysiaTime';
import { formatShortDate } from '../utils/weatherFormatters';

export const HOUR_MS = 3_600_000;
export const ACTIVITY_LABELS = { hike: 'Hike', camp: 'Camp', river: 'Fish · River', sea: 'Fish · Sea' };
const DAY_MS = 24 * HOUR_MS;

type Mode = keyof typeof ACTIVITY_LABELS;

export interface FieldOptions {
  selection: FieldActivity;
  warnings?: MetMalaysiaWarning[];
  marine?: MarineForecast;
  forecastStale?: boolean;
  warningsStale?: boolean;
  marineStatus?: MarineForecastStatus;
  custom?: { maxGust?: number; maxRain?: number };
}

interface WindowHours {
  start: number;
  end: number;
  hours: HourlyConsensusPoint[];
  expectedHours: number;
}

export function fieldMode(selection: FieldActivity): Mode {
  return selection.activity === 'fish' ? selection.mode : selection.activity;
}

const WIND_LIMITS = {
  hike: { gust: 35, strongGust: 55, wind: 22, strongWind: 40 },
  camp: { gust: 30, strongGust: 45, wind: 20, strongWind: 35 },
  river: { gust: 30, strongGust: 45, wind: 20, strongWind: 35 },
  sea: { gust: 30, strongGust: 40, wind: 20, strongWind: 32 },
};

const GO_REASONS = {
  hike: 'The forecast looks mostly dry, with light winds.',
  camp: 'The night looks mostly dry, with light winds.',
  river: 'Little rain and light winds are forecast.',
  sea: 'Light winds, small waves and low swell are forecast.',
};

const MARINE_STATUS_REASONS = {
  unsupported: 'Choose an offshore spot for a sea forecast.',
  loading: 'Checking wave and swell forecasts…',
  unavailable: 'Wave or swell forecasts are unavailable.',
  stale: 'Using an older marine forecast. Refresh before departure.',
};

export function windowHighlights(verdict: FieldVerdict, selection: FieldActivity): string[] {
  const highlights = verdict.triggers
    .filter(({ id }) => id !== 'warnings-feed')
    .map(({ text, summary }) => summary ?? text);
  return highlights.length ? highlights : [GO_REASONS[fieldMode(selection)]];
}

function isMarineWarning(warning: MetMalaysiaWarning): boolean {
  return /rough sea|laut bergelora|marine|tsunami|over the waters of|di perairan/i
    .test(`${warning.heading} ${warning.category ?? ''} ${warning.text.slice(0, 180)}`);
}

function isBlockingWarning(warning: MetMalaysiaWarning): boolean {
  return /thunderstorm|ribut petir|squall|rough sea|laut bergelora|strong wind|angin kencang|severe|danger|bahaya|buruk|flood|banjir|cyclone|typhoon|taufan|tsunami/i
    .test(`${warning.heading} ${warning.category ?? ''}`);
}

function representativeRain(point: HourlyConsensusPoint): number {
  const samples = point.models.flatMap(({ precipitation }) =>
    precipitation === null ? [] : [precipitation]).sort((a, b) => a - b);
  const median = samples[Math.floor((samples.length - 1) / 2)] ?? 0;
  return Math.max(point.bestMatchPrecip, median);
}

function inspectHours(window: WindowHours, options: FieldOptions): FieldVerdict {
  const { hours, start, end, expectedHours } = window;
  const mode = fieldMode(options.selection);
  const relevantWarnings = (options.warnings ?? []).filter((warning) =>
    (mode === 'sea' || !isMarineWarning(warning)) && warningOverlaps(warning, start, end));

  const triggers = new Map<string, FieldTrigger>();
  const add = (id: string, status: FieldTrigger['status'], text: string, weight: number, summary?: string) => {
    const previous = triggers.get(id);
    if (!previous || previous.weight < weight) triggers.set(id, { id, status, text, weight, summary });
  };

  for (const warning of relevantWarnings) {
    const severe = isBlockingWarning(warning);
    add('warning', severe ? 'Hold Off' : 'Caution', `MET Malaysia · ${warning.category || warning.heading.trim()}`, severe ? 80 : 32);
  }

  if (hours.length < expectedHours || hours.some((hour) =>
    !hour.models.some((model) => model.precipitation != null) ||
    !hour.models.some((model) => model.windGusts != null) ||
    (hour.weatherCode == null && !hour.models.some((model) => model.cape != null || model.showers != null))
  )) {
    add('coverage', 'Caution', 'Hourly forecast coverage is incomplete.', 28);
  }
  if (options.forecastStale) add('forecast', 'Caution', 'Using an older forecast. Refresh before departure.', 28);
  if (options.warningsStale) add('warnings-feed', 'Caution', 'Current MET Malaysia warnings could not be confirmed.', 25);

  const wind = WIND_LIMITS[mode];
  const peakGust = Math.max(0, ...hours.map((hour) =>
    Math.max(hour.bestMatchWindGusts, ...hour.models.map((model) => model.windGusts ?? 0))));
  const peakWind = Math.max(0, ...hours.map((hour) =>
    Math.max(hour.bestMatchWindSpeed, ...hour.models.map((model) => model.windSpeed ?? 0))));
  if (peakGust >= wind.strongGust || peakWind >= wind.strongWind) {
    add('wind', 'Hold Off', `Strong winds · ${Math.round(peakWind)} km/h, gusts to ${Math.round(peakGust)} km/h.`, 54,
      `Strong winds are possible, with gusts up to ${Math.round(peakGust)} km/h.`);
  } else if (peakGust >= wind.gust || peakWind >= wind.wind || peakGust > (options.custom?.maxGust ?? Infinity)) {
    add('wind', 'Caution', `Wind reaches ${Math.round(peakWind)} km/h, with gusts to ${Math.round(peakGust)} km/h.`, 18);
  }

  const rain = hours.map(representativeRain);
  const totalRain = rain.reduce((sum, amount) => sum + amount, 0);
  const peakRain = Math.max(0, ...rain);
  const peakShowers = Math.max(0, ...hours.map((hour) => hour.maxShowers));
  const peakProbability = Math.max(0, ...hours.map((hour) => hour.bestMatchPrecipProb));
  const hasWetAgreement = hours.some((hour) =>
    hour.totalAvailableModels >= 3 && hour.rainModelCount / hour.totalAvailableModels >= 0.75);
  const rainText = `${totalRain.toFixed(1)} mm across the window, up to ${peakProbability}% rain chance.`;
  if (peakRain >= 5 || totalRain >= (mode === 'camp' ? 15 : 10) || peakShowers >= 5 ||
      (peakProbability >= 85 && hasWetAgreement)) {
    add('rain', 'Hold Off', `Heavy rain or squall signal · ${rainText}`, 58, 'Heavy rain or a squall is possible.');
  } else if (totalRain >= 0.5 || peakProbability >= 45 || peakShowers >= 0.5 ||
      totalRain > (options.custom?.maxRain ?? Infinity)) {
    add('rain', 'Caution', `Rain or showers possible · ${rainText}`, 19, 'Rain or showers are possible.');
  }

  const peakCape = Math.max(0, ...hours.map((hour) => hour.meanCape));
  const stormSignal = hours.some((hour) => (hour.weatherCode ?? 0) >= 95 ||
    (hour.meanCape >= 2200 && (hour.maxShowers >= 1 || hour.rainModelCount >= 2)));
  if (stormSignal) {
    add('storm', 'Hold Off', `Strong thunderstorm signal · peak CAPE ${peakCape} J/kg.`, 68,
      'The forecast points to thunderstorms.');
  } else if (peakCape >= 1000 || hours.some((hour) => hour.convectiveRisk)) {
    add('storm', 'Caution', `Atmospheric instability · peak CAPE ${peakCape} J/kg. Watch for storms.`, 23,
      'Thunderstorms could develop.');
  }

  if (mode === 'hike' || mode === 'river') {
    const recent = hours[0]?.recentRainMm;
    const impact = mode === 'river' ? 'River runoff may rise' : 'Trails and crossings may be slippery';
    if (recent == null) {
      add('runoff', 'Caution', 'The previous 24 hours of model rain are incomplete.', 13,
        'There’s limited information about recent rain.');
    } else if (mode === 'river' && (recent >= 35 || (recent >= 20 && totalRain >= 5))) {
      add('runoff', 'Hold Off', `Elevated runoff signal · ${recent.toFixed(1)} mm of model rain in the prior 24 h.`, 55,
        'Recent rain may raise river levels and strengthen currents.');
    } else if (recent >= (mode === 'river' ? 10 : 12) || recent + totalRain >= 15) {
      add('runoff', 'Caution', `${impact} after ${recent.toFixed(1)} mm of model rain in the prior 24 h.`, 20,
        mode === 'river' ? 'Recent rain may raise river levels.' : 'Recent rain may leave trails and crossings slippery.');
    }
  }

  const heat = Math.max(0, ...hours.map((hour) => hour.bestMatchApparentTemp));
  if (heat >= 41) add('heat', 'Hold Off', 'Extreme apparent heat in the planned hours.', 45);
  else if (heat >= 33) add('heat', 'Caution', 'Humid heat may raise exertion and hydration needs.', 13);

  if (mode === 'camp') {
    const soil = hours.flatMap((hour) => hour.soilMoisture == null ? [] : [hour.soilMoisture]);
    const wettest = Math.max(0, ...soil);
    if (wettest >= 0.35) {
      add('soil', 'Caution', `Wet-ground signal · surface soil moisture reaches ${Math.round(wettest * 100)}% by volume.`, 22,
        'The ground may be wet where you pitch.');
    } else if (soil.length < hours.length) {
      add('soil', 'Caution', 'Surface soil moisture is incomplete. Check the pitch for wet ground.', 14);
    }
    if (hours.some((hour) => hour.bestMatchTemp <= 15 ||
      (hour.bestMatchHumidity >= 88 && hour.dewPoint != null && hour.bestMatchTemp - hour.dewPoint <= 2))) {
      add('comfort', 'Caution', 'Overnight temperatures or moisture may affect warmth and shelter condensation.', 13);
    }
  }

  if (mode === 'sea') {
    const readings = Array.from({ length: expectedHours }, (_, index) =>
      options.marine?.[malaysiaIsoTime(start + (index + 1) * HOUR_MS)]);
    const waves = readings.flatMap((hour) => hour?.waveHeight == null ? [] : [hour.waveHeight]);
    const swells = readings.flatMap((hour) => hour?.swellHeight == null ? [] : [hour.swellHeight]);
    const wave = Math.max(0, ...waves);
    const swell = Math.max(0, ...swells);
    const estimates = [
      waves.length ? `waves to ${wave.toFixed(1)} m` : null,
      swells.length ? `swell to ${swell.toFixed(1)} m` : null,
    ].filter(Boolean).join(' and ');
    const longSwell = readings.some((hour) => (hour?.swellHeight ?? 0) >= 0.6 && (hour?.swellPeriod ?? 0) >= 9);
    if (wave >= 1.5 || swell >= 1.25) {
      add('sea-state', 'Hold Off', `Rough sea-state estimate · ${estimates}.`, 62);
    } else if (wave >= 0.75 || swell >= 0.65 || longSwell) {
      add('sea-state', 'Caution', `Chop or swell · ${estimates}.`, 24);
    }
    const completeHours = readings.filter((hour) =>
      hour?.waveHeight != null && hour.swellHeight != null && (hour.swellHeight === 0 || hour.swellPeriod != null)).length;
    if (options.marineStatus && options.marineStatus !== 'ready') {
      add('marine', 'Caution', MARINE_STATUS_REASONS[options.marineStatus], 30);
    } else if (waves.length + swells.length === 0) {
      add('marine', 'Caution', MARINE_STATUS_REASONS.unavailable, 30);
    } else if (completeHours < expectedHours) {
      add('marine', 'Caution', `Complete wave and swell estimates for ${completeHours} of ${expectedHours} hours.`, 30);
    }
  }

  const confidence: ConfidenceLevel = hours.length < expectedHours || hours.some((hour) =>
    hour.confidence === 'Low') ? 'Low' : hours.some((hour) => hour.confidence === 'Moderate') ? 'Moderate' : 'High';
  const split = hours.some((hour) =>
    hour.rainModelCount > 0 && hour.rainModelCount < hour.totalAvailableModels &&
    (hour.confidence === 'Low' || hour.rainModelCount / hour.totalAvailableModels <= 0.6));
  const temperatureSplit = hours.some((hour) => hour.tempSpread > 2.5);
  if (split || temperatureSplit) {
    const difference = split && temperatureSplit ? 'rain and temperature' : split ? 'rain' : 'temperature';
    add('agreement', 'Caution', 'Weather models disagree on rain or temperature across the window.', 16,
      `Forecasts disagree about ${difference} during this window.`);
  } else if (hours.some((hour) => hour.totalAvailableModels < 2)) {
    add('agreement', 'Caution', 'Too few model forecasts to establish agreement.', 16);
  }

  const ordered = [...triggers.values()].sort((a, b) => b.weight - a.weight);
  const status = ordered.some((trigger) => trigger.status === 'Hold Off') ? 'Hold Off' : ordered.length ? 'Caution' : 'Go';
  const score = Math.max(0, 100 - ordered.reduce((sum, trigger) => sum + trigger.weight, 0)
    - (confidence === 'Low' ? 8 : confidence === 'Moderate' ? 3 : 0)
    - Math.min(8, Math.round(totalRain * 2 + peakGust / 6)));
  return { score, status, confidence, triggers: ordered, reason: ordered[0]?.text ?? GO_REASONS[mode] };
}

function assessWindow(
  hourly: Map<number, HourlyConsensusPoint>,
  start: number,
  end: number,
  options: FieldOptions
): ScoredActivityWindow {
  const hours: HourlyConsensusPoint[] = [];
  for (let time = start + HOUR_MS; time <= end; time += HOUR_MS) {
    const hour = hourly.get(time);
    if (hour) hours.push(hour);
  }
  const startTime = malaysiaIsoTime(start);
  const endTime = malaysiaIsoTime(end);
  return {
    startTime, endTime,
    timeRangeLabel: `${startTime.slice(11)}–${endTime.slice(11)} MYT`,
    ...inspectHours({ start, end, hours, expectedHours: (end - start) / HOUR_MS }, options),
  };
}

function overnightStart(hourFloor: number) {
  const localHour = Number(malaysiaIsoTime(hourFloor).slice(11, 13));
  const evening = hourFloor + (19 - localHour) * HOUR_MS;
  return localHour < 7 ? evening - DAY_MS : evening;
}

function indexForecast(hourly: HourlyConsensusPoint[]) {
  return new Map(hourly.map((hour) => [malaysiaTimestamp(hour.time), hour]));
}

export function getFieldVerdict(hourly: HourlyConsensusPoint[], options: FieldOptions, now = Date.now()) {
  const floor = Math.floor(now / HOUR_MS) * HOUR_MS;
  const camp = options.selection.activity === 'camp';
  const evening = overnightStart(floor);
  const start = camp ? Math.max(evening, floor) : floor;
  const end = camp ? evening + 12 * HOUR_MS : floor + 3 * HOUR_MS;
  return assessWindow(indexForecast(hourly), start, end, options);
}

export function findTopActivityWindows(
  hourly: HourlyConsensusPoint[],
  options: FieldOptions,
  now = Date.now()
): ScoredActivityWindow[] {
  const indexed = indexForecast(hourly);
  const mode = fieldMode(options.selection);
  const nextHour = Math.ceil(now / HOUR_MS) * HOUR_MS;
  const camp = mode === 'camp';
  const duration = (camp ? 12 : 3) * HOUR_MS;
  const horizon = nextHour + 72 * HOUR_MS;
  const evening = overnightStart(nextHour);
  const first = camp && evening < nextHour ? evening + DAY_MS : camp ? evening : nextHour;
  const candidates: Array<{ start: number; end: number; window: ScoredActivityWindow }> = [];

  for (let start = first; start + duration <= horizon; start += camp ? DAY_MS : HOUR_MS) {
    const end = start + duration;
    const localHour = Number(malaysiaIsoTime(start).slice(11, 13));
    if (mode === 'hike' && (localHour < 7 || localHour > 16)) continue;
    if (!indexed.has(start + HOUR_MS) || !indexed.has(end)) continue;
    candidates.push({ start, end, window: assessWindow(indexed, start, end, options) });
  }

  const rank = { Go: 0, Caution: 1, 'Hold Off': 2 };
  candidates.sort((a, b) => rank[a.window.status] - rank[b.window.status] ||
    b.window.score - a.window.score || a.start - b.start);
  const selected: typeof candidates = [];
  for (const candidate of candidates) {
    if (selected.some(({ start, end }) => start < candidate.end && end > candidate.start)) continue;
    selected.push(candidate);
    if (selected.length === 3) break;
  }
  return selected.map(({ window }) => window);
}

export function windowDateLabel(startTime: string, endTime: string): string {
  const start = formatShortDate(startTime.slice(0, 10));
  const end = formatShortDate(endTime.slice(0, 10));
  return startTime.slice(0, 10) === endTime.slice(0, 10)
    ? `${start.dayLabel} ${start.dateLabel}`
    : `${start.dayLabel} ${start.dateLabel} – ${end.dayLabel} ${end.dateLabel}`;
}
