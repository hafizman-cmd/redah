import { describe, expect, it } from 'vitest';
import { getFieldVerdict, findTopActivityWindows, HOUR_MS, type FieldOptions } from '../windowFinder';
import { malaysiaIsoTime, malaysiaTimestamp } from '../../utils/malaysiaTime';
import type { FieldActivity, HourlyConsensusPoint, MarineForecast, MetMalaysiaWarning } from '../../types/weather';

const NOW = malaysiaTimestamp('2026-12-15T08:00');
const selections: FieldActivity[] = [
  { activity: 'hike' }, { activity: 'camp' }, { activity: 'fish', mode: 'river' }, { activity: 'fish', mode: 'sea' },
];

function forecast(overrides: Partial<HourlyConsensusPoint> = {}): HourlyConsensusPoint[] {
  return Array.from({ length: 74 }, (_, index) => {
    const time = malaysiaIsoTime(NOW + (index + 1) * HOUR_MS);
    return {
      time, hourLabel: time.slice(11), bestMatchTemp: 27, minTemp: 26, maxTemp: 28, tempSpread: 2,
      bestMatchApparentTemp: 29, bestMatchPrecip: 0, bestMatchPrecipProb: 5, bestMatchWindSpeed: 8,
      bestMatchWindGusts: 14, bestMatchHumidity: 68, bestMatchUvIndex: 3,
      dewPoint: 20, soilMoisture: 0.20, recentRainMm: 2, weatherCode: 1,
      meanCape: 350, maxShowers: 0, rainModelCount: 0, totalAvailableModels: 3,
      convectiveRisk: false, confidence: 'Moderate',
      models: [{
        modelId: 'best_match', modelLabel: 'Best Match', temperature: 27, apparentTemperature: 29,
        precipitation: 0, precipitationProbability: 5, windSpeed: 8, windGusts: 14,
        cloudCover: 10, cape: 350, showers: 0,
      }],
      ...overrides,
    };
  });
}

function marine(hours: HourlyConsensusPoint[], waveHeight: number | null = 0.3): MarineForecast {
  return Object.fromEntries(hours.map(({ time }) => [time, {
    waveHeight, swellHeight: 0.25, swellPeriod: 5, waveDirection: 45, swellDirection: 60, seaLevelHeight: null,
  }]));
}

describe.each(selections)('field assessments for $activity $mode', (selection) => {
  it('returns and ranks Go windows when the relevant forecast is favorable', () => {
    const hours = forecast();
    const options: FieldOptions = { selection, marine: marine(hours) };
    expect(getFieldVerdict(hours, options, NOW).status).toBe('Go');
    const windows = findTopActivityWindows(hours, options, NOW);
    expect(windows.length).toBeGreaterThan(1);
    expect(windows.every(({ status, reason }) => status === 'Go' && reason.length > 10)).toBe(true);
    for (const window of windows) {
      const duration = malaysiaTimestamp(window.endTime) - malaysiaTimestamp(window.startTime);
      expect(duration / HOUR_MS).toBe(selection.activity === 'camp' ? 12 : 3);
    }
    for (const [index, window] of windows.entries()) {
      expect(windows.slice(index + 1).every((other) =>
        other.endTime <= window.startTime || other.startTime >= window.endTime)).toBe(true);
    }
  });

  it('explains Caution for disagreement and Hold Off for strong storms', () => {
    const split = forecast({ confidence: 'Low', rainModelCount: 1, meanCape: 1200 });
    const options: FieldOptions = { selection, marine: marine(split) };
    expect(getFieldVerdict(split, options, NOW)).toMatchObject({
      status: 'Caution',
      triggers: expect.arrayContaining([expect.objectContaining({ id: 'agreement' })]),
    });
    expect(findTopActivityWindows(split, options, NOW)[0].status).toBe('Caution');
    const storms = forecast({ meanCape: 2600, maxShowers: 2, rainModelCount: 2, convectiveRisk: true });
    expect(getFieldVerdict(storms, options, NOW)).toMatchObject({
      status: 'Hold Off',
      triggers: expect.arrayContaining([expect.objectContaining({ id: 'storm' })]),
    });
    expect(findTopActivityWindows(storms, options, NOW)[0].reason).toMatch(/thunderstorm/i);
  });
});

describe('field-specific thresholds and data coverage', () => {
  it('uses overnight wet-ground and condensation signals for camp', () => {
    const hours = forecast({ soilMoisture: 0.41, bestMatchHumidity: 92, dewPoint: 26 });
    const options: FieldOptions = { selection: { activity: 'camp' } };
    expect(getFieldVerdict(hours, options, NOW)).toMatchObject({
      startTime: '2026-12-15T19:00', endTime: '2026-12-16T07:00', status: 'Caution',
      triggers: expect.arrayContaining([
        expect.objectContaining({ id: 'soil' }), expect.objectContaining({ id: 'comfort' }),
      ]),
    });
    expect(findTopActivityWindows(hours, options, NOW)[0].reason).toMatch(/wet-ground/i);
    const ongoing = malaysiaTimestamp('2026-12-16T03:10');
    expect(getFieldVerdict(hours, options, ongoing)).toMatchObject({
      startTime: '2026-12-16T03:00', endTime: '2026-12-16T07:00',
    });
  });

  it.each([null, undefined])('flags camp soil data when it is %s', (soilMoisture) => {
    const hours = forecast({ soilMoisture });
    const options: FieldOptions = { selection: { activity: 'camp' } };
    expect(getFieldVerdict(hours, options, NOW).reason).toMatch(/soil moisture is incomplete/i);
    expect(findTopActivityWindows(hours, options, NOW)[0].status).toBe('Caution');
    expect(getFieldVerdict(hours, { selection: { activity: 'hike' } }, NOW).status).toBe('Go');
  });

  it('treats recent rain as a river runoff signal without marine data', () => {
    const hours = forecast({ recentRainMm: 36 });
    const options: FieldOptions = { selection: { activity: 'fish', mode: 'river' } };
    expect(getFieldVerdict(hours, options, NOW).status).toBe('Hold Off');
    expect(findTopActivityWindows(hours, options, NOW)[0].reason).toMatch(/runoff/i);
  });

  it('rates moderate chop Caution, rough seas Hold Off, and null or missing waves Caution', () => {
    const hours = forecast();
    const selection: FieldActivity = { activity: 'fish', mode: 'sea' };
    for (const [wave, status] of [[0.9, 'Caution'], [1.7, 'Hold Off'], [null, 'Caution']] as const) {
      const options = { selection, marine: marine(hours, wave) };
      expect(getFieldVerdict(hours, options, NOW).status).toBe(status);
      expect(findTopActivityWindows(hours, options, NOW)[0].status).toBe(status);
    }
    expect(getFieldVerdict(hours, { selection }, NOW).reason).toMatch(/wave or swell/i);
  });

  it('uses a warning only in overlapping windows and applies marine warnings to sea fishing', () => {
    const hours = forecast();
    const warning: MetMalaysiaWarning = {
      id: 'test', heading: 'First category warning on strong winds and rough seas', text: 'Labuan waters',
      issuedAt: '2026-12-15T07:00', validFrom: '2026-12-15T08:00', validTo: '2026-12-15T11:00',
    };
    const options: FieldOptions = {
      selection: { activity: 'fish', mode: 'sea' }, warnings: [warning], marine: marine(hours),
    };
    expect(getFieldVerdict(hours, options, NOW).reason).toMatch(/MET Malaysia/);
    expect(getFieldVerdict(hours, options, NOW + 3 * HOUR_MS).status).toBe('Go');
    expect(findTopActivityWindows(hours, options, NOW)[0].startTime).toBe('2026-12-15T11:00');
    expect(getFieldVerdict(hours, { ...options, selection: { activity: 'fish', mode: 'river' } }, NOW).status).toBe('Go');
  });

  it('requires wave and swell coverage even with tide readings and blocks Go on stale marine data', () => {
    const hours = forecast();
    const selection: FieldActivity = { activity: 'fish', mode: 'sea' };
    const readings = marine(hours);
    expect(getFieldVerdict(hours, { selection, marine: readings }, NOW).status).toBe('Go');
    readings[hours[1].time] = { ...readings[hours[1].time], waveHeight: null, seaLevelHeight: -0.3 };
    expect(getFieldVerdict(hours, { selection, marine: readings }, NOW)).toMatchObject({
      status: 'Caution',
      reason: 'Complete wave and swell estimates for 2 of 3 hours.',
    });
    expect(getFieldVerdict(hours, { selection, marine: marine(hours), marineStatus: 'stale' }, NOW)).toMatchObject({
      status: 'Caution',
      reason: expect.stringMatching(/older marine forecast/),
    });
  });

  it('uses custom limits without weakening hazard thresholds', () => {
    const hours = forecast();
    const options: FieldOptions = { selection: { activity: 'hike' }, custom: { maxGust: 10 } };
    expect(findTopActivityWindows(hours, options, NOW)[0].status).toBe('Caution');
    const windy = forecast({ bestMatchWindGusts: 60 });
    expect(getFieldVerdict(windy, { ...options, custom: { maxGust: 100 } }, NOW).status).toBe('Hold Off');
  });

  it('never describes stale or incomplete forecast coverage as Go', () => {
    const options: FieldOptions = { selection: { activity: 'hike' } };
    expect(getFieldVerdict(forecast().slice(0, 2), options, NOW).status).toBe('Caution');
    expect(getFieldVerdict(forecast(), { ...options, forecastStale: true }, NOW).status).toBe('Caution');
    expect(findTopActivityWindows([], options, NOW)).toEqual([]);
  });
});
