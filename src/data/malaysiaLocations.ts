import type { FieldActivity, MalaysiaLocation } from '../types/weather';

export const MALAYSIA_BOUNDS = {
  minLat: 0.8,
  maxLat: 7.5,
  minLon: 99.5,
  maxLon: 119.5,
};

const hike: FieldActivity = { activity: 'hike' };
const camp: FieldActivity = { activity: 'camp' };
const river: FieldActivity = { activity: 'fish', mode: 'river' };
const sea: FieldActivity = { activity: 'fish', mode: 'sea' };

function spot(
  id: string,
  name: string,
  state: string,
  region: MalaysiaLocation['region'],
  latitude: number,
  longitude: number,
  activity: FieldActivity,
  terrain: NonNullable<MalaysiaLocation['terrain']>,
  ...warningAreas: string[]
): MalaysiaLocation {
  return {
    id, name, state, region, latitude, longitude, activity, terrain,
    stateKeywords: [state, ...warningAreas].map((area) => area.toUpperCase()),
  };
}

export const MALAYSIA_LOCATIONS: MalaysiaLocation[] = [
  spot('broga', 'Bukit Broga', 'Selangor', 'Peninsular', 2.946, 101.902, hike, 'Peak / Trail', 'Hulu Langat', 'Seremban'),
  spot('irau', 'Gunung Irau', 'Pahang', 'Peninsular', 4.600, 101.379, hike, 'Peak / Trail', 'Cameron Highlands'),
  spot('kinabalu', 'Mount Kinabalu', 'Sabah', 'Sabah', 6.075, 116.558, hike, 'Peak / Trail', 'Ranau', 'Pantai Barat', 'West Coast'),
  spot('mulu', 'Mulu Pinnacles', 'Sarawak', 'Sarawak', 4.149, 114.924, hike, 'Peak / Trail', 'Miri', 'Marudi', 'Limbang'),
  spot('bukit-kubong', 'Bukit Kubong', 'WP Labuan', 'Federal Territory', 5.360, 115.237, hike, 'Peak / Trail', 'Labuan'),
  spot('sungai-congkak', 'Sungai Congkak', 'Selangor', 'Peninsular', 3.224, 101.847, camp, 'Highland / Forest', 'Hulu Langat'),
  spot('frasers-hill', "Fraser’s Hill", 'Pahang', 'Peninsular', 3.714, 101.736, camp, 'Highland / Forest', 'Raub'),
  spot('mesilau', 'Mesilau, Kundasang', 'Sabah', 'Sabah', 6.024, 116.594, camp, 'Highland / Forest', 'Ranau', 'Pantai Barat', 'West Coast'),
  spot('kubah', 'Kubah National Park', 'Sarawak', 'Sarawak', 1.612, 110.196, camp, 'Highland / Forest', 'Kuching', 'Matang'),
  spot('kenyir', 'Tasik Kenyir', 'Terengganu', 'Peninsular', 5.073, 102.789, river, 'River / Lake', 'Hulu Terengganu'),
  spot('temengor', 'Tasik Temengor', 'Perak', 'Peninsular', 5.533, 101.354, river, 'River / Lake', 'Hulu Perak', 'Gerik'),
  spot('kinabatangan', 'Kinabatangan River', 'Sabah', 'Sabah', 5.530, 118.292, river, 'River / Lake', 'Kinabatangan', 'Sandakan'),
  spot('batang-ai', 'Batang Ai Reservoir', 'Sarawak', 'Sarawak', 1.140, 111.876, river, 'River / Lake', 'Sri Aman', 'Lubok Antu'),
  spot('tioman', 'Tioman Offshore', 'Pahang', 'Peninsular', 2.850, 104.285, sea, 'Coastal / Offshore', 'Tioman', 'Rompin'),
  spot('langkawi', 'Langkawi Offshore', 'Kedah', 'Peninsular', 6.250, 99.705, sea, 'Coastal / Offshore', 'Langkawi', 'Straits of Melaka', 'Selat Melaka'),
  spot('semporna', 'Semporna Offshore', 'Sabah', 'Sabah', 4.310, 118.780, sea, 'Coastal / Offshore', 'Semporna', 'Tawau', 'Sulawesi'),
  spot('santubong', 'Santubong Offshore', 'Sarawak', 'Sarawak', 1.812, 110.284, sea, 'Coastal / Offshore', 'Santubong', 'Kuching'),
  spot('labuan', 'Labuan Offshore', 'WP Labuan', 'Federal Territory', 5.325, 115.130, sea, 'Coastal / Offshore', 'Labuan'),
];

export const DEFAULT_MALAYSIA_LOCATION = MALAYSIA_LOCATIONS[0];

export function isWithinMalaysiaBounds(latitude: number, longitude: number): boolean {
  return (
    latitude >= MALAYSIA_BOUNDS.minLat && latitude <= MALAYSIA_BOUNDS.maxLat &&
    longitude >= MALAYSIA_BOUNDS.minLon && longitude <= MALAYSIA_BOUNDS.maxLon
  );
}

export function findNearestPresetLocation(latitude: number, longitude: number): MalaysiaLocation {
  return MALAYSIA_LOCATIONS.reduce((nearest, spot) =>
    Math.hypot(spot.latitude - latitude, spot.longitude - longitude) <
    Math.hypot(nearest.latitude - latitude, nearest.longitude - longitude) ? spot : nearest
  );
}

export function matchWarningToLocation(warningText: string, location: MalaysiaLocation): boolean {
  const normalized = warningText.toUpperCase();
  if (/\b(?:ENTIRE MALAYSIA|ALL OF MALAYSIA|SELURUH MALAYSIA)\b/.test(normalized)) return true;
  return location.stateKeywords.some((keyword) => {
    const escaped = keyword.toUpperCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return escaped && new RegExp(`\\b${escaped}\\b`).test(normalized);
  });
}
