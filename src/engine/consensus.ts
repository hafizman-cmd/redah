import type {
  ConfidenceLevel,
  DailyForecastSummary,
  HeatStressTier,
  HourlyConsensusPoint,
  ModelHourReading,
  ModelId,
  MonsoonSeason,
} from '../types/weather';
import { malaysiaTimestamp } from '../utils/malaysiaTime';

export const MODEL_DEFINITIONS: ReadonlyArray<{ id: ModelId; label: string }> = [
  { id: 'best_match', label: 'Best Match' },
  { id: 'ecmwf_ifs025', label: 'ECMWF IFS' },
  { id: 'gfs_seamless', label: 'GFS' },
  { id: 'icon_seamless', label: 'ICON' },
  { id: 'jma_seamless', label: 'JMA' },
];

export interface OpenMeteoHourlyRaw {
  time: string[];
  [key: string]: Array<number | string | null> | undefined;
}

export interface OpenMeteoDailyRaw {
  time: string[];
  weather_code?: Array<number | null>;
  temperature_2m_max?: Array<number | null>;
  temperature_2m_min?: Array<number | null>;
  apparent_temperature_max?: Array<number | null>;
  sunrise?: string[];
  sunset?: string[];
  uv_index_max?: Array<number | null>;
  precipitation_sum?: Array<number | null>;
  precipitation_probability_max?: Array<number | null>;
  [key: string]: Array<number | string | null> | undefined;
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  return null;
}

function readHourlySeriesValue(
  hourly: OpenMeteoHourlyRaw,
  variable: string,
  modelId: ModelId,
  index: number
): number | null {
  const suffixed = hourly[`${variable}_${modelId}`];
  if (Array.isArray(suffixed)) {
    return toFiniteNumber(suffixed[index]);
  }
  if (modelId === 'best_match') {
    const unsuffixed = hourly[variable];
    if (Array.isArray(unsuffixed)) {
      return toFiniteNumber(unsuffixed[index]);
    }
  }
  return null;
}

function readBestMatchValue(
  hourly: OpenMeteoHourlyRaw,
  variable: string,
  index: number,
  fallback = 0
): number {
  const val = readHourlySeriesValue(hourly, variable, 'best_match', index);
  if (val !== null) return val;
  const unsuffixed = hourly[variable];
  if (Array.isArray(unsuffixed)) {
    const direct = toFiniteNumber(unsuffixed[index]);
    if (direct !== null) return direct;
  }
  return fallback;
}

function extractHourFromIso(isoTime: string): number {
  if (isoTime.length >= 13) {
    const parsed = Number.parseInt(isoTime.slice(11, 13), 10);
    if (Number.isFinite(parsed)) return parsed;
  }
  const date = new Date(isoTime);
  return Number.isNaN(date.getTime()) ? 0 : date.getHours();
}

export function formatHourLabel(isoTime: string): string {
  const hour = extractHourFromIso(isoTime);
  return `${String(hour).padStart(2, '0')}:00`;
}

export function classifyHeatStressTier(apparentTemp: number): HeatStressTier {
  if (apparentTemp < 33) return 'Normal';
  if (apparentTemp < 37) return 'Caution (Humid Heat)';
  if (apparentTemp < 41) return 'High Heat Stress';
  return 'Extreme Heat Danger';
}

export function deriveMonsoonSeason(dateInput: Date | string = new Date()): MonsoonSeason {
  let month: number;
  if (typeof dateInput === 'string') {
    const match = /^\d{4}-(\d{2})/.exec(dateInput);
    month = match ? Number.parseInt(match[1], 10) : new Date(dateInput).getMonth() + 1;
  } else {
    month = dateInput.getMonth() + 1;
  }

  if (month >= 6 && month <= 9) {
    return 'Southwest Monsoon';
  }
  if (month === 4 || month === 5 || month === 10) {
    return 'Inter-Monsoon';
  }
  return 'Northeast Monsoon';
}

export function classifyConfidenceLevel(params: {
  tempSpread: number;
  rainModelCount: number;
  availableModels: number;
  convectiveRisk: boolean;
}): ConfidenceLevel {
  const { tempSpread, rainModelCount, availableModels, convectiveRisk } = params;

  if (availableModels <= 0) {
    return 'Low';
  }

  const allAgreeOnRain = rainModelCount === 0 || rainModelCount === availableModels;

  if (availableModels >= 3 && tempSpread <= 1.2 && allAgreeOnRain && !convectiveRisk) {
    return 'High';
  }

  const modelsSplitOnRain =
    rainModelCount > 0 && rainModelCount < Math.max(1, availableModels - 1);

  if (
    tempSpread > 2.5 ||
    modelsSplitOnRain ||
    (convectiveRisk && rainModelCount > 0 && rainModelCount < availableModels)
  ) {
    return 'Low';
  }

  if (tempSpread <= 2.5 || rainModelCount >= availableModels - 1) {
    return 'Moderate';
  }

  return 'Low';
}

export function computeHourlyConsensus(
  hourly: OpenMeteoHourlyRaw
): HourlyConsensusPoint[] {
  const times = Array.isArray(hourly.time) ? hourly.time : [];
  const points: HourlyConsensusPoint[] = [];

  for (let i = 0; i < times.length; i++) {
    const time = times[i];
    const hourOfDay = extractHourFromIso(time);

    const models: ModelHourReading[] = MODEL_DEFINITIONS.map(({ id, label }) => ({
      modelId: id,
      modelLabel: label,
      temperature: readHourlySeriesValue(hourly, 'temperature_2m', id, i),
      apparentTemperature: readHourlySeriesValue(hourly, 'apparent_temperature', id, i),
      precipitation: readHourlySeriesValue(hourly, 'precipitation', id, i),
      precipitationProbability: readHourlySeriesValue(
        hourly,
        'precipitation_probability',
        id,
        i
      ),
      windSpeed: readHourlySeriesValue(hourly, 'wind_speed_10m', id, i),
      windGusts: readHourlySeriesValue(hourly, 'wind_gusts_10m', id, i),
      cloudCover: readHourlySeriesValue(hourly, 'cloud_cover', id, i),
      cape: readHourlySeriesValue(hourly, 'cape', id, i),
      showers: readHourlySeriesValue(hourly, 'showers', id, i),
    }));

    const availableReadings = models.filter(
      (m) => m.temperature !== null || m.precipitation !== null
    );
    const totalAvailableModels = availableReadings.length;

    const validTemps = models
      .map((m) => m.temperature)
      .filter((v): v is number => v !== null);

    const minTemp = validTemps.length > 0 ? Math.min(...validTemps) : 0;
    const maxTemp = validTemps.length > 0 ? Math.max(...validTemps) : 0;
    const tempSpread =
      validTemps.length > 0 ? Number((maxTemp - minTemp).toFixed(2)) : 0;

    const bestMatchReading = models[0];
    const avgTemp =
      validTemps.length > 0
        ? validTemps.reduce((sum, val) => sum + val, 0) / validTemps.length
        : 0;
    const bestMatchTemp =
      bestMatchReading.temperature !== null
        ? bestMatchReading.temperature
        : Number(avgTemp.toFixed(1));

    const validCapes = models
      .map((m) => m.cape)
      .filter((v): v is number => v !== null);
    const meanCape =
      validCapes.length > 0
        ? Math.round(validCapes.reduce((sum, val) => sum + val, 0) / validCapes.length)
        : 0;

    const validShowers = models
      .map((m) => m.showers)
      .filter((v): v is number => v !== null);
    const maxShowers = validShowers.length > 0 ? Math.max(...validShowers) : 0;

    const rainModelCount = availableReadings.filter(
      (m) =>
        (m.precipitation !== null && m.precipitation >= 0.2) ||
        (m.precipitationProbability !== null && m.precipitationProbability >= 40)
    ).length;

    const isAfternoonConvectiveWindow = hourOfDay >= 12 && hourOfDay <= 19;
    const hasAfternoonShowers = isAfternoonConvectiveWindow && maxShowers >= 1.0;
    const convectiveRisk = meanCape >= 1500 || hasAfternoonShowers;

    const confidence = classifyConfidenceLevel({
      tempSpread,
      rainModelCount,
      availableModels: totalAvailableModels,
      convectiveRisk,
    });

    const bestMatchApparentTemp =
      bestMatchReading.apparentTemperature !== null
        ? bestMatchReading.apparentTemperature
        : bestMatchTemp;
    const bestMatchPrecip =
      bestMatchReading.precipitation !== null ? bestMatchReading.precipitation : 0;
    const bestMatchPrecipProb =
      bestMatchReading.precipitationProbability !== null
        ? bestMatchReading.precipitationProbability
        : 0;
    const bestMatchWindSpeed =
      bestMatchReading.windSpeed !== null ? bestMatchReading.windSpeed : 0;
    const bestMatchWindGusts =
      bestMatchReading.windGusts !== null ? bestMatchReading.windGusts : 0;

    const bestMatchHumidity = readBestMatchValue(hourly, 'relative_humidity_2m', i, 75);
    const bestMatchUvIndex = readBestMatchValue(hourly, 'uv_index', i, 0);
    const validClouds = models
      .map((m) => m.cloudCover)
      .filter((v): v is number => v !== null);
    const bestMatchCloudCover =
      bestMatchReading.cloudCover !== null
        ? bestMatchReading.cloudCover
        : validClouds.length > 0
          ? Math.round(validClouds.reduce((sum, val) => sum + val, 0) / validClouds.length)
          : undefined;

    const priorHours = points.slice(Math.max(0, i - 24));
    let rainSamples = 0;
    let rainTotal = 0;
    for (const prior of priorHours) {
      const elapsed = malaysiaTimestamp(time) - malaysiaTimestamp(prior.time);
      if (elapsed <= 0 || elapsed > 24 * 3_600_000) continue;
      const rain = prior.models.find((model) => model.precipitation !== null)?.precipitation;
      if (rain == null) continue;
      rainSamples++;
      rainTotal += rain;
    }
    const shallowSoil = readHourlySeriesValue(hourly, 'soil_moisture_0_to_1cm', 'best_match', i);
    const upperSoil = readHourlySeriesValue(hourly, 'soil_moisture_1_to_3cm', 'best_match', i);

    points.push({
      time,
      hourLabel: formatHourLabel(time),
      bestMatchTemp,
      minTemp,
      maxTemp,
      tempSpread,
      bestMatchApparentTemp,
      bestMatchPrecip,
      bestMatchPrecipProb,
      bestMatchWindSpeed,
      bestMatchWindGusts,
      bestMatchHumidity,
      bestMatchUvIndex,
      ...(bestMatchCloudCover !== undefined ? { bestMatchCloudCover } : {}),
      dewPoint: readHourlySeriesValue(hourly, 'dew_point_2m', 'best_match', i),
      soilMoisture: shallowSoil ?? upperSoil,
      recentRainMm: rainSamples === 24 ? rainTotal : null,
      weatherCode: readHourlySeriesValue(hourly, 'weather_code', 'best_match', i),
      meanCape,
      maxShowers,
      rainModelCount,
      totalAvailableModels,
      convectiveRisk,
      confidence,
      models,
    });
  }

  return points;
}

export function buildDailyForecastSummaries(
  dailyRaw: OpenMeteoDailyRaw,
  hourly: HourlyConsensusPoint[]
): DailyForecastSummary[] {
  const dates = Array.isArray(dailyRaw.time) ? dailyRaw.time : [];

  const getDailyNum = (key: string, idx: number, fallback = 0): number => {
    const arr = dailyRaw[key] ?? dailyRaw[`${key}_best_match`];
    if (Array.isArray(arr)) {
      const val = toFiniteNumber(arr[idx]);
      if (val !== null) return val;
    }
    return fallback;
  };

  return dates.map((date, idx) => {
    const dayHours = hourly.filter((h) => h.time.startsWith(date));

    let dominantConfidence: ConfidenceLevel = 'Moderate';
    if (dayHours.length > 0) {
      const counts: Record<ConfidenceLevel, number> = {
        High: 0,
        Moderate: 0,
        Low: 0,
      };
      for (const point of dayHours) {
        counts[point.confidence] += 1;
      }
      if (counts.Low >= counts.Moderate && counts.Low >= counts.High) {
        dominantConfidence = 'Low';
      } else if (counts.High >= counts.Moderate) {
        dominantConfidence = 'High';
      } else {
        dominantConfidence = 'Moderate';
      }
    }

    const hasAfternoonConvectiveRisk = dayHours.some((h) => {
      const hr = extractHourFromIso(h.time);
      return hr >= 12 && hr <= 19 && h.convectiveRisk;
    });

    const sunriseArr = dailyRaw.sunrise ?? dailyRaw.sunrise_best_match;
    const sunsetArr = dailyRaw.sunset ?? dailyRaw.sunset_best_match;

    return {
      date,
      weatherCode: getDailyNum('weather_code', idx, 0),
      tempMax: getDailyNum('temperature_2m_max', idx, 0),
      tempMin: getDailyNum('temperature_2m_min', idx, 0),
      apparentTempMax: getDailyNum('apparent_temperature_max', idx, 0),
      sunrise:
        Array.isArray(sunriseArr) && typeof sunriseArr[idx] === 'string'
          ? sunriseArr[idx]
          : `${date}T07:10`,
      sunset:
        Array.isArray(sunsetArr) && typeof sunsetArr[idx] === 'string'
          ? sunsetArr[idx]
          : `${date}T19:20`,
      uvIndexMax: getDailyNum('uv_index_max', idx, 0),
      precipitationSum: getDailyNum('precipitation_sum', idx, 0),
      precipitationProbabilityMax: getDailyNum(
        'precipitation_probability_max',
        idx,
        0
      ),
      dominantConfidence,
      hasAfternoonConvectiveRisk,
    };
  });
}

export function evaluateOverallConfidence(
  hourlyNext12h: HourlyConsensusPoint[]
): { confidence: ConfidenceLevel; explanation: string } {
  if (hourlyNext12h.length === 0) {
    return {
      confidence: 'Low',
      explanation: 'Insufficient multi-model hourly telemetry to establish consensus.',
    };
  }

  const avgSpread =
    hourlyNext12h.reduce((sum, p) => sum + p.tempSpread, 0) / hourlyNext12h.length;
  const lowCount = hourlyNext12h.filter((p) => p.confidence === 'Low').length;
  const highCount = hourlyNext12h.filter((p) => p.confidence === 'High').length;
  const convectiveHours = hourlyNext12h.filter((p) => p.convectiveRisk).length;

  if (lowCount >= Math.ceil(hourlyNext12h.length / 3)) {
    const reason =
      convectiveHours > 0
        ? `Convective instability (${convectiveHours}h flagged) and ${avgSpread.toFixed(1)}C average spread split model rain timing.`
        : `Models diverge by ${avgSpread.toFixed(1)}C on average with mixed precipitation signals over the next 12 hours.`;
    return { confidence: 'Low', explanation: reason };
  }

  if (highCount >= Math.ceil(hourlyNext12h.length * 0.65) && convectiveHours === 0) {
    return {
      confidence: 'High',
      explanation: `Strong agreement among available models over the next 12 hours. Average temperature spread ${avgSpread.toFixed(1)}°C.`,
    };
  }

  return {
    confidence: 'Moderate',
    explanation:
      convectiveHours > 0
        ? `Reasonable thermal agreement (${avgSpread.toFixed(1)}C spread), tempered by ${convectiveHours}h of convective storm potential.`
        : `Moderate model alignment over the next 12 hours (mean temp spread ${avgSpread.toFixed(1)}C).`,
  };
}
