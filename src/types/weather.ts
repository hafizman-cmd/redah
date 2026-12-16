export type ModelId =
  | 'best_match'
  | 'ecmwf_ifs025'
  | 'gfs_seamless'
  | 'icon_seamless'
  | 'jma_seamless';

export interface MalaysiaLocation {
  id: string;
  name: string;
  state: string;
  region: 'Peninsular' | 'Sabah' | 'Sarawak' | 'Federal Territory';
  latitude: number;
  longitude: number;
  stateKeywords: string[];
  terrain?: 'Peak / Trail' | 'Highland / Forest' | 'River / Lake' | 'Coastal / Offshore';
  activity?: FieldActivity;
}

export type ConfidenceLevel = 'High' | 'Moderate' | 'Low';

export type HeatStressTier =
  | 'Normal'
  | 'Caution (Humid Heat)'
  | 'High Heat Stress'
  | 'Extreme Heat Danger';

export type MonsoonSeason =
  | 'Northeast Monsoon'
  | 'Southwest Monsoon'
  | 'Inter-Monsoon';

export interface ModelHourReading {
  modelId: ModelId;
  modelLabel: string;
  temperature: number | null;
  apparentTemperature: number | null;
  precipitation: number | null;
  precipitationProbability: number | null;
  windSpeed: number | null;
  windGusts: number | null;
  cloudCover: number | null;
  cape: number | null;
  showers: number | null;
}

export interface HourlyConsensusPoint {
  time: string;
  hourLabel: string;
  bestMatchTemp: number;
  minTemp: number;
  maxTemp: number;
  tempSpread: number;
  bestMatchApparentTemp: number;
  bestMatchPrecip: number;
  bestMatchPrecipProb: number;
  bestMatchWindSpeed: number;
  bestMatchWindGusts: number;
  bestMatchHumidity: number;
  bestMatchUvIndex: number;
  bestMatchCloudCover?: number;
  dewPoint?: number | null;
  soilMoisture?: number | null;
  recentRainMm?: number | null;
  weatherCode?: number | null;
  meanCape: number;
  maxShowers: number;
  rainModelCount: number;
  totalAvailableModels: number;
  convectiveRisk: boolean;
  confidence: ConfidenceLevel;
  models: ModelHourReading[];
}

export interface DailyForecastSummary {
  date: string;
  weatherCode: number;
  tempMax: number;
  tempMin: number;
  apparentTempMax: number;
  sunrise: string;
  sunset: string;
  uvIndexMax: number;
  precipitationSum: number;
  precipitationProbabilityMax: number;
  dominantConfidence: ConfidenceLevel;
  hasAfternoonConvectiveRisk: boolean;
}

export interface CurrentConditions {
  time: string;
  temperature: number;
  apparentTemperature: number;
  relativeHumidity: number;
  isDay: boolean;
  precipitation: number;
  rain: number;
  showers: number;
  weatherCode: number;
  windSpeed: number;
  windGusts: number;
  heatStressTier: HeatStressTier;
}

export interface AirQualityData {
  pm2_5: number | null;
  pm10: number | null;
  usAqi: number | null;
  hazeLevel: 'Good' | 'Moderate' | 'Unhealthy for Sensitive Groups' | 'Unhealthy';
}

export interface MetMalaysiaWarning {
  id: string;
  heading: string;
  category?: string;
  text: string;
  issuedAt: string;
  validFrom?: string;
  validTo?: string;
}

export type FishingMode = 'river' | 'sea';
export type FieldActivity = { activity: 'hike' | 'camp' } | { activity: 'fish'; mode: FishingMode };
export type ActivityWindowStatus = 'Go' | 'Caution' | 'Hold Off';
export type MarineForecastStatus = 'unsupported' | 'loading' | 'unavailable' | 'stale' | 'ready';

export interface MarineHour {
  waveHeight: number | null;
  swellHeight: number | null;
  swellPeriod: number | null;
  waveDirection: number | null;
  swellDirection: number | null;
  seaLevelHeight: number | null;
}

export type MarineForecast = Record<string, MarineHour>;

export interface FieldTrigger {
  id: string;
  status: Exclude<ActivityWindowStatus, 'Go'>;
  text: string;
  summary?: string;
  weight: number;
}

export interface FieldVerdict {
  score: number;
  status: ActivityWindowStatus;
  confidence: ConfidenceLevel;
  triggers: FieldTrigger[];
  reason: string;
}

export interface ScoredActivityWindow extends FieldVerdict {
  startTime: string;
  endTime: string;
  timeRangeLabel: string;
}

export interface WeatherDashboardData {
  location: MalaysiaLocation;
  fetchedAt: number;
  current: CurrentConditions;
  airQuality: AirQualityData;
  hourly: HourlyConsensusPoint[];
  daily: DailyForecastSummary[];
  overallConfidence: ConfidenceLevel;
  confidenceExplanation: string;
  monsoonSeason: MonsoonSeason;
  activeWarnings: MetMalaysiaWarning[];
  warningsCheckedAt?: number | null;
}

export interface RadarFrame {
  time: number;
  path: string;
  label: string;
}

export interface RadarManifest {
  host: string;
  generated: number;
  frames: RadarFrame[];
}
