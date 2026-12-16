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

  spot('gunung-datuk', 'Gunung Datuk', 'Negeri Sembilan', 'Peninsular', 2.545, 102.168, hike, 'Peak / Trail', 'Rembau'),
  spot('bukit-pelindung', 'Bukit Pelindung', 'Pahang', 'Peninsular', 3.83149, 103.36136, hike, 'Peak / Trail', 'Kuantan', 'Beserah'),
  spot('bukit-panorama', 'Bukit Panorama, Sungai Lembing', 'Pahang', 'Peninsular', 3.91915, 103.04240, hike, 'Peak / Trail', 'Kuantan', 'Sungai Lembing'),
  spot('bukit-galing', 'Bukit Galing', 'Pahang', 'Peninsular', 3.83528, 103.31975, hike, 'Peak / Trail', 'Kuantan'),
  spot('bukit-tokki', 'Bukit Tokki', 'Pahang', 'Peninsular', 3.85401, 103.34459, hike, 'Peak / Trail', 'Kuantan'),
  spot('gunung-ledang', 'Gunung Ledang', 'Johor', 'Peninsular', 2.373, 102.607, hike, 'Peak / Trail', 'Tangkak', 'Mount Ophir'),
  spot('gunung-pulai', 'Gunung Pulai', 'Johor', 'Peninsular', 1.600, 103.526, hike, 'Peak / Trail', 'Kulai', 'Pontian'),
  spot('gunung-jerai', 'Gunung Jerai', 'Kedah', 'Peninsular', 5.786, 100.434, hike, 'Peak / Trail', 'Yan', 'Kuala Muda'),
  spot('penang-hill', 'Penang Hill (Bukit Bendera)', 'Penang', 'Peninsular', 5.424, 100.269, hike, 'Peak / Trail', 'Pulau Pinang', 'Timur Laut', 'Air Itam'),
  spot('bukit-larut', 'Bukit Larut (Maxwell Hill)', 'Perak', 'Peninsular', 4.821, 100.796, hike, 'Peak / Trail', 'Larut', 'Taiping'),
  spot('gunung-stong', 'Gunung Stong', 'Kelantan', 'Peninsular', 5.342, 101.962, hike, 'Peak / Trail', 'Kuala Krai', 'Dabong'),
  spot('bukit-keluang', 'Bukit Keluang', 'Terengganu', 'Peninsular', 5.802, 102.632, hike, 'Peak / Trail', 'Besut', 'Kuala Besut'),
  spot('bukit-gasing', 'Bukit Gasing', 'Selangor', 'Peninsular', 3.095, 101.656, hike, 'Peak / Trail', 'Petaling', 'Petaling Jaya', 'Kuala Lumpur'),
  spot('bukit-kiara', 'Bukit Kiara', 'WP Kuala Lumpur', 'Federal Territory', 3.150, 101.632, hike, 'Peak / Trail', 'Kuala Lumpur', 'Taman Tun Dr Ismail'),
  spot('penang-national-park', 'Penang National Park', 'Penang', 'Peninsular', 5.460, 100.203, hike, 'Peak / Trail', 'Pulau Pinang', 'Barat Daya', 'Teluk Bahang'),
  spot('bako', 'Bako National Park', 'Sarawak', 'Sarawak', 1.717, 110.446, hike, 'Peak / Trail', 'Kuching'),
  spot('mount-santubong', 'Mount Santubong', 'Sarawak', 'Sarawak', 1.742, 110.330, hike, 'Peak / Trail', 'Kuching', 'Santubong'),
  spot('bohey-dulang', 'Bohey Dulang', 'Sabah', 'Sabah', 4.601, 118.774, hike, 'Peak / Trail', 'Semporna', 'Tawau'),

  spot('janda-baik', 'Janda Baik', 'Pahang', 'Peninsular', 3.319, 101.855, camp, 'Highland / Forest', 'Bentong'),
  spot('sungai-chiling', 'Sungai Chiling', 'Selangor', 'Peninsular', 3.584, 101.740, camp, 'Highland / Forest', 'Hulu Selangor', 'Kuala Kubu Bharu'),
  spot('hutan-lipur-kledang-saiong', 'Kledang Saiong Forest Park', 'Perak', 'Peninsular', 4.696, 101.079, camp, 'Highland / Forest', 'Kinta', 'Meru'),
  spot('taman-negara', 'Taman Negara, Kuala Tahan', 'Pahang', 'Peninsular', 4.382, 102.402, camp, 'Highland / Forest', 'Jerantut', 'Kuala Tahan'),
  spot('cameron-highlands', 'Tanah Rata, Cameron Highlands', 'Pahang', 'Peninsular', 4.470, 101.376, camp, 'Highland / Forest', 'Cameron Highlands', 'Tanah Rata'),
  spot('wang-kelian', 'Wang Kelian', 'Perlis', 'Peninsular', 6.691, 100.187, camp, 'Highland / Forest', 'Kaki Bukit', 'Perlis State Park'),
  spot('ayer-keroh', 'Ayer Keroh Recreational Forest', 'Melaka', 'Peninsular', 2.282, 102.302, camp, 'Highland / Forest', 'Malacca', 'Melaka Tengah', 'Ayer Keroh'),
  spot('endau-rompin', 'Endau-Rompin, Kampung Peta', 'Johor', 'Peninsular', 2.528, 103.417, camp, 'Highland / Forest', 'Mersing', 'Kampung Peta'),
  spot('tawau-hills', 'Tawau Hills Park', 'Sabah', 'Sabah', 4.399, 117.892, camp, 'Highland / Forest', 'Tawau'),
  spot('poring', 'Poring, Kinabalu Park', 'Sabah', 'Sabah', 6.044, 116.703, camp, 'Highland / Forest', 'Ranau', 'Pantai Barat', 'West Coast'),
  spot('gunung-gading', 'Gunung Gading National Park', 'Sarawak', 'Sarawak', 1.692, 109.843, camp, 'Highland / Forest', 'Lundu', 'Kuching'),
  spot('niah-camp', 'Niah National Park', 'Sarawak', 'Sarawak', 3.820, 113.762, camp, 'Highland / Forest', 'Miri', 'Batu Niah'),

  spot('chenderoh', 'Tasik Chenderoh', 'Perak', 'Peninsular', 4.973, 100.968, river, 'River / Lake', 'Kuala Kangsar'),
  spot('royal-belum', 'Royal Belum, Pulau Banding', 'Perak', 'Peninsular', 5.549, 101.348, river, 'River / Lake', 'Gerik', 'Hulu Perak', 'Temengor'),
  spot('tasik-bera', 'Tasik Bera', 'Pahang', 'Peninsular', 3.118, 102.657, river, 'River / Lake', 'Bera'),
  spot('tasik-chini', 'Tasik Chini', 'Pahang', 'Peninsular', 3.430, 102.920, river, 'River / Lake', 'Pekan'),
  spot('sungai-perak', 'Sungai Perak, Kuala Kangsar', 'Perak', 'Peninsular', 4.768, 100.946, river, 'River / Lake', 'Kuala Kangsar'),
  spot('tasik-pedu', 'Tasik Pedu', 'Kedah', 'Peninsular', 6.228, 100.800, river, 'River / Lake', 'Padang Terap'),
  spot('tasik-muda', 'Tasik Muda', 'Kedah', 'Peninsular', 6.102, 100.867, river, 'River / Lake', 'Sik'),
  spot('tasik-putrajaya', 'Putrajaya Lake (Tasik Putrajaya)', 'WP Putrajaya', 'Federal Territory', 2.924, 101.678, river, 'River / Lake', 'Putrajaya'),
  spot('sungai-pahang', 'Sungai Pahang, Temerloh', 'Pahang', 'Peninsular', 3.453, 102.425, river, 'River / Lake', 'Temerloh'),
  spot('sungai-kelantan', 'Sungai Kelantan, Kuala Krai', 'Kelantan', 'Peninsular', 5.533, 102.199, river, 'River / Lake', 'Kuala Krai'),
  spot('sungai-rajang', 'Rajang River, Kapit', 'Sarawak', 'Sarawak', 2.019, 112.927, river, 'River / Lake', 'Rajang', 'Kapit'),
  spot('sungai-padas', 'Padas River, Tenom', 'Sabah', 'Sabah', 5.129, 115.943, river, 'River / Lake', 'Tenom', 'Pedalaman', 'Interior'),

  spot('redang-offshore', 'Redang Offshore', 'Terengganu', 'Peninsular', 5.783, 103.055, sea, 'Coastal / Offshore', 'Kuala Nerus', 'Setiu', 'South China Sea', 'Laut China Selatan'),
  spot('perhentian-offshore', 'Perhentian Offshore', 'Terengganu', 'Peninsular', 5.939, 102.790, sea, 'Coastal / Offshore', 'Besut', 'South China Sea', 'Laut China Selatan'),
  spot('kapas-offshore', 'Kapas Offshore', 'Terengganu', 'Peninsular', 5.240, 103.313, sea, 'Coastal / Offshore', 'Marang', 'South China Sea', 'Laut China Selatan'),
  spot('mersing-offshore', 'Mersing Offshore', 'Johor', 'Peninsular', 2.491, 104.024, sea, 'Coastal / Offshore', 'Mersing', 'South China Sea', 'Laut China Selatan'),
  spot('desaru-offshore', 'Desaru Offshore', 'Johor', 'Peninsular', 1.576, 104.304, sea, 'Coastal / Offshore', 'Kota Tinggi', 'South China Sea', 'Laut China Selatan'),
  spot('rompin-offshore', 'Kuala Rompin Offshore', 'Pahang', 'Peninsular', 2.860, 103.580, sea, 'Coastal / Offshore', 'Rompin', 'South China Sea', 'Laut China Selatan'),
  spot('pangkor-offshore', 'Pangkor Offshore', 'Perak', 'Peninsular', 4.228, 100.507, sea, 'Coastal / Offshore', 'Manjung', 'Straits of Melaka', 'Selat Melaka'),
  spot('port-dickson-offshore', 'Port Dickson Offshore', 'Negeri Sembilan', 'Peninsular', 2.470, 101.813, sea, 'Coastal / Offshore', 'Port Dickson', 'Straits of Melaka', 'Selat Melaka'),
  spot('penang-offshore', 'Teluk Bahang Offshore', 'Penang', 'Peninsular', 5.479, 100.184, sea, 'Coastal / Offshore', 'Pulau Pinang', 'Barat Daya', 'Straits of Melaka', 'Selat Melaka'),
  spot('port-klang-offshore', 'Port Klang Offshore', 'Selangor', 'Peninsular', 2.955, 101.253, sea, 'Coastal / Offshore', 'Klang', 'Pelabuhan Klang', 'Straits of Melaka', 'Selat Melaka'),
  spot('kota-kinabalu-offshore', 'Kota Kinabalu Offshore', 'Sabah', 'Sabah', 5.978, 115.978, sea, 'Coastal / Offshore', 'Kota Kinabalu', 'Pantai Barat', 'West Coast'),
  spot('kudat-offshore', 'Kudat Offshore', 'Sabah', 'Sabah', 7.081, 116.730, sea, 'Coastal / Offshore', 'Kudat', 'South China Sea', 'Laut China Selatan'),
  spot('miri-offshore', 'Miri Offshore', 'Sarawak', 'Sarawak', 4.412, 113.902, sea, 'Coastal / Offshore', 'Miri', 'South China Sea', 'Laut China Selatan'),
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
