import type {
  ClimateDaySnapshot,
  ClimateStationValue,
  WeatherLayerType,
} from './schemas';
import { parseISODate } from './japan-bounds.ts';

export interface JapanStation {
  id: string;
  name: string;
  region: string;
  lat: number;
  lng: number;
  /** Typical Momiji peak day-of-year (1..365) from JMA averages. null for subtropical Okinawa. */
  momijiPeakDoy: number | null;
  /** Typical Sakura full-bloom (mankai) day-of-year (1..365) from JMA 30-year averages. */
  sakuraPeakDoy: number;
  /** Baseline regional tourism popularity (0..1). */
  baseTourism: number;
}

// 35 meteorological stations spanning Okinawa -> Kyushu -> Shikoku -> Honshu -> Hokkaido (coastal + alpine)
export const JAPAN_STATIONS: JapanStation[] = [
  { id: 'ishigaki', name: 'Ishigaki', region: 'Okinawa', lat: 24.34, lng: 124.16, momijiPeakDoy: null, sakuraPeakDoy: 25, baseTourism: 0.45 },
  { id: 'naha', name: 'Naha', region: 'Okinawa', lat: 26.21, lng: 127.68, momijiPeakDoy: null, sakuraPeakDoy: 36, baseTourism: 0.62 },
  { id: 'kagoshima', name: 'Kagoshima', region: 'Kyushu', lat: 31.59, lng: 130.56, momijiPeakDoy: 334, sakuraPeakDoy: 92, baseTourism: 0.42 },
  { id: 'kumamoto', name: 'Kumamoto', region: 'Kyushu', lat: 32.80, lng: 130.71, momijiPeakDoy: 328, sakuraPeakDoy: 88, baseTourism: 0.40 },
  { id: 'nagasaki', name: 'Nagasaki', region: 'Kyushu', lat: 32.75, lng: 129.88, momijiPeakDoy: 330, sakuraPeakDoy: 89, baseTourism: 0.44 },
  { id: 'fukuoka', name: 'Fukuoka', region: 'Kyushu', lat: 33.59, lng: 130.40, momijiPeakDoy: 327, sakuraPeakDoy: 88, baseTourism: 0.65 },
  { id: 'hiroshima', name: 'Hiroshima', region: 'Chugoku', lat: 34.39, lng: 132.46, momijiPeakDoy: 322, sakuraPeakDoy: 90, baseTourism: 0.66 },
  { id: 'matsuyama', name: 'Matsuyama', region: 'Shikoku', lat: 33.84, lng: 132.77, momijiPeakDoy: 325, sakuraPeakDoy: 90, baseTourism: 0.34 },
  { id: 'takamatsu', name: 'Takamatsu', region: 'Shikoku', lat: 34.34, lng: 134.05, momijiPeakDoy: 324, sakuraPeakDoy: 91, baseTourism: 0.36 },
  { id: 'osaka', name: 'Osaka', region: 'Kansai', lat: 34.69, lng: 135.50, momijiPeakDoy: 330, sakuraPeakDoy: 92, baseTourism: 0.86 },
  { id: 'kyoto', name: 'Kyoto', region: 'Kansai', lat: 35.01, lng: 135.77, momijiPeakDoy: 327, sakuraPeakDoy: 92, baseTourism: 0.94 },
  { id: 'nara', name: 'Nara', region: 'Kansai', lat: 34.68, lng: 135.80, momijiPeakDoy: 326, sakuraPeakDoy: 93, baseTourism: 0.72 },
  { id: 'nagoya', name: 'Nagoya', region: 'Chubu', lat: 35.18, lng: 136.91, momijiPeakDoy: 328, sakuraPeakDoy: 90, baseTourism: 0.56 },
  { id: 'shizuoka', name: 'Shizuoka', region: 'Chubu', lat: 34.98, lng: 138.38, momijiPeakDoy: 332, sakuraPeakDoy: 91, baseTourism: 0.45 },
  { id: 'fuji', name: 'Kawaguchiko', region: 'Mont Fuji', lat: 35.50, lng: 138.76, momijiPeakDoy: 313, sakuraPeakDoy: 103, baseTourism: 0.82 },
  { id: 'tokyo', name: 'Tokyo', region: 'Kanto', lat: 35.68, lng: 139.77, momijiPeakDoy: 332, sakuraPeakDoy: 89, baseTourism: 0.95 },
  { id: 'nikko', name: 'Nikko', region: 'Kanto Nord', lat: 36.75, lng: 139.60, momijiPeakDoy: 304, sakuraPeakDoy: 106, baseTourism: 0.60 },
  { id: 'nagano', name: 'Nagano', region: 'Alpes', lat: 36.65, lng: 138.19, momijiPeakDoy: 309, sakuraPeakDoy: 107, baseTourism: 0.52 },
  { id: 'takayama', name: 'Takayama', region: 'Alpes', lat: 36.14, lng: 137.25, momijiPeakDoy: 308, sakuraPeakDoy: 109, baseTourism: 0.62 },
  { id: 'kanazawa', name: 'Kanazawa', region: 'Hokuriku', lat: 36.56, lng: 136.66, momijiPeakDoy: 321, sakuraPeakDoy: 98, baseTourism: 0.64 },
  { id: 'niigata', name: 'Niigata', region: 'Hokuriku', lat: 37.92, lng: 139.04, momijiPeakDoy: 317, sakuraPeakDoy: 103, baseTourism: 0.32 },
  { id: 'sendai', name: 'Sendai', region: 'Tohoku', lat: 38.27, lng: 140.87, momijiPeakDoy: 315, sakuraPeakDoy: 103, baseTourism: 0.46 },
  { id: 'morioka', name: 'Morioka', region: 'Tohoku', lat: 39.70, lng: 141.15, momijiPeakDoy: 305, sakuraPeakDoy: 114, baseTourism: 0.28 },
  { id: 'aomori', name: 'Aomori', region: 'Tohoku', lat: 40.82, lng: 140.75, momijiPeakDoy: 307, sakuraPeakDoy: 116, baseTourism: 0.34 },
  { id: 'hakodate', name: 'Hakodate', region: 'Hokkaido', lat: 41.77, lng: 140.73, momijiPeakDoy: 304, sakuraPeakDoy: 122, baseTourism: 0.50 },
  { id: 'niseko', name: 'Niseko', region: 'Hokkaido Ouest', lat: 42.80, lng: 140.68, momijiPeakDoy: 295, sakuraPeakDoy: 131, baseTourism: 0.55 },
  { id: 'sapporo', name: 'Sapporo', region: 'Hokkaido', lat: 43.06, lng: 141.35, momijiPeakDoy: 300, sakuraPeakDoy: 125, baseTourism: 0.72 },
  { id: 'asahikawa', name: 'Asahikawa', region: 'Hokkaido', lat: 43.77, lng: 142.36, momijiPeakDoy: 292, sakuraPeakDoy: 129, baseTourism: 0.36 },
  { id: 'daisetsuzan', name: 'Daisetsuzan', region: 'Hokkaido Centre', lat: 43.66, lng: 142.85, momijiPeakDoy: 276, sakuraPeakDoy: 142, baseTourism: 0.32 },
  { id: 'kushiro', name: 'Kushiro', region: 'Hokkaido Est', lat: 42.98, lng: 144.38, momijiPeakDoy: 297, sakuraPeakDoy: 138, baseTourism: 0.24 },
  { id: 'wakkanai', name: 'Wakkanai', region: 'Hokkaido Nord', lat: 45.41, lng: 141.67, momijiPeakDoy: 290, sakuraPeakDoy: 138, baseTourism: 0.20 },
  { id: 'hakuba', name: 'Hakuba', region: 'Alpes Nord', lat: 36.70, lng: 137.86, momijiPeakDoy: 299, sakuraPeakDoy: 116, baseTourism: 0.52 },
  { id: 'tateyama', name: 'Tateyama', region: 'Alpes', lat: 36.58, lng: 137.60, momijiPeakDoy: 296, sakuraPeakDoy: 118, baseTourism: 0.44 },
  { id: 'yuzawa', name: 'Yuzawa', region: 'Niigata Montagne', lat: 36.93, lng: 138.81, momijiPeakDoy: 305, sakuraPeakDoy: 112, baseTourism: 0.42 },
  { id: 'zao', name: 'Zao', region: 'Tohoku Montagne', lat: 38.14, lng: 140.44, momijiPeakDoy: 298, sakuraPeakDoy: 114, baseTourism: 0.38 },
];

export interface LayerMeta {
  id: WeatherLayerType;
  label: string;
  shortLabel: string;
  unit: string;
  description: string;
  stops: { label: string; color: string }[];
}

export const WEATHER_LAYERS: Record<WeatherLayerType, LayerMeta> = {
  temperature: {
    id: 'temperature',
    label: 'Température',
    shortLabel: 'Temp.',
    unit: '°C',
    description: 'Température moyenne journalière (moyenne 10 ans ou prévision)',
    stops: [
      { label: '≤ 0°C', color: '#3B6EA5' },
      { label: '8°C', color: '#6FB3B8' },
      { label: '16°C', color: '#E8B84B' },
      { label: '≥ 24°C', color: '#D95338' },
    ],
  },
  sakura: {
    id: 'sakura',
    label: 'Sakura (桜)',
    shortLabel: 'Sakura',
    unit: '%',
    description: 'Arrivée du printemps et floraison des cerisiers',
    stops: [
      { label: 'Bourgeons', color: '#94A3B8' },
      { label: 'Début', color: '#F9A8D4' },
      { label: 'Floraison', color: '#DB2777' },
      { label: 'Chute', color: '#A855F7' },
    ],
  },
  momiji: {
    id: 'momiji',
    label: 'Momiji (紅葉)',
    shortLabel: 'Momiji',
    unit: '%',
    description: "Progression saisonnière des érables rouges d'automne",
    stops: [
      { label: 'Vert', color: '#4D7C5B' },
      { label: 'Début', color: '#E89B3C' },
      { label: 'Pic', color: '#C83228' },
      { label: 'Fin', color: '#7D4E38' },
    ],
  },
  snow: {
    id: 'snow',
    label: 'Neige',
    shortLabel: 'Neige',
    unit: 'cm',
    description: 'Manteau neigeux estimé au sol (cumul 14j corrigé de la fonte)',
    stops: [
      { label: '0 cm', color: '#CBD5E1' },
      { label: '3 cm', color: '#7DD3FC' },
      { label: '15 cm', color: '#38BDF8' },
      { label: '≥ 35 cm', color: '#1D4ED8' },
    ],
  },
  precipitation: {
    id: 'precipitation',
    label: 'Précipitations',
    shortLabel: 'Pluie',
    unit: 'mm',
    description: 'Précipitations journalières totales',
    stops: [
      { label: 'Sec', color: '#E7D8C3' },
      { label: '3 mm', color: '#64B5CD' },
      { label: '12 mm', color: '#2B7A9E' },
      { label: '≥ 25 mm', color: '#1E3A8A' },
    ],
  },
  tourism: {
    id: 'tourism',
    label: 'Tourisme',
    shortLabel: 'Tourisme',
    unit: '%',
    description: 'Affluence touristique estimée (fêtes, saisons, zones clés)',
    stops: [
      { label: 'Calme', color: '#10B981' },
      { label: 'Modéré', color: '#F59E0B' },
      { label: 'Élevé', color: '#EA580C' },
      { label: 'Pic', color: '#991B1B' },
    ],
  },
};

export function dayOfYear(dateStr: string): number {
  const d = parseISODate(dateStr);
  if (!d) return 180;
  const start = Date.UTC(d.getUTCFullYear(), 0, 0);
  return Math.floor((d.getTime() - start) / 86_400_000);
}

/**
 * Compute Momiji progression (0..100) combining JMA baseline peak dates
 * with autumn temperatures.
 */
export function computeMomijiForDate(
  station: JapanStation,
  dateStr: string,
  tempMeanC?: number,
  tempMinC?: number
): { score: number; phase: 'vert' | 'debut' | 'pic' | 'fin' } {
  if (station.momijiPeakDoy === null) {
    return { score: 0, phase: 'vert' };
  }
  const doy = dayOfYear(dateStr);

  let thermalShiftDays = 0;
  if (tempMeanC !== undefined && tempMinC !== undefined) {
    if (tempMeanC > 16.5 && doy > 280) {
      thermalShiftDays = Math.min(8, Math.round((tempMeanC - 16.5) * 1.4));
    } else if (tempMinC < 6 && tempMeanC < 11 && doy > 260) {
      thermalShiftDays = -Math.min(5, Math.round((11 - tempMeanC) * 0.8));
    }
  }

  const adjustedPeak = station.momijiPeakDoy + thermalShiftDays;
  const diff = doy - adjustedPeak;

  if (diff < -24) return { score: 5, phase: 'vert' };
  if (diff < -7) {
    const score = Math.round(((diff + 24) / 17) * 65 + 10);
    return { score: Math.min(75, Math.max(10, score)), phase: 'debut' };
  }
  if (diff <= 8) {
    const closeness = 1 - Math.abs(diff) / 10;
    return { score: Math.min(100, Math.max(80, Math.round(80 + closeness * 20))), phase: 'pic' };
  }
  if (diff <= 24) {
    return { score: Math.max(8, Math.round(75 - ((diff - 8) / 16) * 67)), phase: 'fin' };
  }
  return { score: 0, phase: 'vert' };
}

/**
 * Compute Sakura (cherry blossom) progression (0..100) combining JMA full-bloom averages
 * with spring temperature shifts.
 */
export function computeSakuraForDate(
  station: JapanStation,
  dateStr: string,
  tempMeanC?: number
): { score: number; phase: 'bourgeons' | 'debut' | 'pic' | 'chute' } {
  const doy = dayOfYear(dateStr);

  // Warm springs advance bloom slightly; cold springs delay it
  let thermalShiftDays = 0;
  if (tempMeanC !== undefined && doy >= 45 && doy <= 150) {
    if (tempMeanC > 13.5) {
      thermalShiftDays = -Math.min(6, Math.round((tempMeanC - 13.5) * 1.1));
    } else if (tempMeanC < 7.5) {
      thermalShiftDays = Math.min(6, Math.round((7.5 - tempMeanC) * 1.0));
    }
  }

  const peak = station.sakuraPeakDoy + thermalShiftDays;
  const diff = doy - peak;

  if (diff < -18) return { score: 0, phase: 'bourgeons' };
  if (diff < -4) {
    const score = Math.round(((diff + 18) / 14) * 65 + 10);
    return { score: Math.min(75, Math.max(10, score)), phase: 'debut' };
  }
  if (diff <= 6) {
    const closeness = 1 - Math.abs(diff) / 8;
    return { score: Math.min(100, Math.max(82, Math.round(82 + closeness * 18))), phase: 'pic' };
  }
  if (diff <= 16) {
    return { score: Math.max(10, Math.round(75 - ((diff - 6) / 10) * 65)), phase: 'chute' };
  }
  return { score: 0, phase: 'bourgeons' };
}

/**
 * Compute seasonal tourism crowd index (0..100) by station & calendar date.
 * Combines regional popularity with national holidays (Golden Week, Obon, New Year),
 * Hokkaido Yuki Matsuri, winter ski peaks, Sakura full bloom, and Momiji peak.
 */
export function computeTourismForDate(
  station: JapanStation,
  dateStr: string,
  sakuraScore: number,
  momijiScore: number,
  snowfallCm: number
): { score: number; level: 'calme' | 'modere' | 'fort' | 'pic' } {
  const mmdd = dateStr.slice(5);
  let factor = station.baseTourism * 0.62;

  // Oshogatsu (New Year): Dec 28 - Jan 4
  if (mmdd >= '12-28' || mmdd <= '01-04') {
    factor += 0.28;
  }
  // Sapporo Snow Festival (Yuki Matsuri): Feb 4 - Feb 11
  if (mmdd >= '02-04' && mmdd <= '02-11' && station.region.includes('Hokkaido')) {
    factor += 0.36;
  }
  // Winter ski season (Jan - Feb) in snow resorts
  if ((mmdd >= '01-05' && mmdd <= '02-28') && snowfallCm >= 10) {
    factor += 0.22;
  }
  // Golden Week: Apr 29 - May 5
  if (mmdd >= '04-29' && mmdd <= '05-05') {
    factor += 0.35;
  }
  // Obon / Summer peak: Aug 10 - Aug 18
  if (mmdd >= '08-10' && mmdd <= '08-18') {
    factor += 0.30;
  }
  // Okinawa summer beach season: Jul - Aug
  if (mmdd >= '07-01' && mmdd <= '08-31' && station.region === 'Okinawa') {
    factor += 0.32;
  }
  // Sakura & Momiji bloom surges
  if (sakuraScore >= 35) {
    factor += (sakuraScore / 100) * 0.34;
  }
  if (momijiScore >= 35) {
    factor += (momijiScore / 100) * 0.30;
  }

  const score = Math.min(100, Math.max(8, Math.round(factor * 100)));
  let level: 'calme' | 'modere' | 'fort' | 'pic' = 'calme';
  if (score >= 82) level = 'pic';
  else if (score >= 62) level = 'fort';
  else if (score >= 38) level = 'modere';

  return { score, level };
}

export function getLayerColor(
  layer: WeatherLayerType,
  station: ClimateStationValue
): string {
  switch (layer) {
    case 'temperature': {
      const t = station.tempMeanC;
      if (t <= 2) return '#3B6EA5';
      if (t <= 9) return '#6FB3B8';
      if (t <= 16) return '#E8B84B';
      if (t <= 22) return '#E67E45';
      return '#D95338';
    }
    case 'sakura': {
      if (station.sakuraPhase === 'pic') return '#DB2777';
      if (station.sakuraPhase === 'debut') return '#F9A8D4';
      if (station.sakuraPhase === 'chute') return '#A855F7';
      return '#94A3B8';
    }
    case 'momiji': {
      if (station.momijiPhase === 'pic') return '#C83228';
      if (station.momijiPhase === 'debut') return '#E89B3C';
      if (station.momijiPhase === 'fin') return '#8A523B';
      return '#4D7C5B';
    }
    case 'snow': {
      const s = station.snowfallCm;
      if (s < 0.5) return '#CBD5E1';
      if (s < 5) return '#7DD3FC';
      if (s < 20) return '#38BDF8';
      return '#1D4ED8';
    }
    case 'precipitation': {
      const p = station.precipitationMm;
      if (p < 0.5) return '#E7D8C3';
      if (p < 5) return '#64B5CD';
      if (p < 15) return '#2B7A9E';
      return '#1E3A8A';
    }
    case 'tourism': {
      if (station.tourismLevel === 'pic') return '#991B1B';
      if (station.tourismLevel === 'fort') return '#EA580C';
      if (station.tourismLevel === 'modere') return '#F59E0B';
      return '#10B981';
    }
  }
}

export function formatLayerPill(
  layer: WeatherLayerType,
  station: Pick<
    ClimateStationValue,
    | 'tempMeanC'
    | 'sakuraPhase'
    | 'sakuraScore'
    | 'momijiPhase'
    | 'momijiScore'
    | 'snowfallCm'
    | 'precipitationMm'
    | 'tourismLevel'
    | 'tourismScore'
  >
): string {
  switch (layer) {
    case 'temperature':
      return `${station.tempMeanC.toFixed(1)} °C`;
    case 'sakura':
      if (station.sakuraPhase === 'pic') return `Floraison (${station.sakuraScore}%)`;
      if (station.sakuraPhase === 'debut') return `Début (${station.sakuraScore}%)`;
      if (station.sakuraPhase === 'chute') return `Chute (${station.sakuraScore}%)`;
      return 'Bourgeons';
    case 'momiji':
      if (station.momijiPhase === 'pic') return `Pic (${station.momijiScore}%)`;
      if (station.momijiPhase === 'debut') return `Début (${station.momijiScore}%)`;
      if (station.momijiPhase === 'fin') return `Fin (${station.momijiScore}%)`;
      return 'Vert';
    case 'snow':
      return `${station.snowfallCm.toFixed(1)} cm`;
    case 'precipitation':
      return `${station.precipitationMm.toFixed(1)} mm`;
    case 'tourism':
      if (station.tourismLevel === 'pic') return `Pic (${station.tourismScore}%)`;
      if (station.tourismLevel === 'fort') return `Élevé (${station.tourismScore}%)`;
      if (station.tourismLevel === 'modere') return `Modéré (${station.tourismScore}%)`;
      return `Calme (${station.tourismScore}%)`;
  }
}

/**
 * Inverse-distance weighted interpolation at any (lat, lng) across Japan
 * so each sub-zone polygon gets a smooth regional value.
 */
export function interpolateClimateAt(
  lat: number,
  lng: number,
  stations: ClimateStationValue[]
): ClimateStationValue {
  let weightSum = 0;
  let tempMean = 0;
  let tempMin = 0;
  let tempMax = 0;
  let precip = 0;
  let snow = 0;
  let momijiScore = 0;
  let sakuraScore = 0;
  let tourismScore = 0;

  for (const st of stations) {
    const d2 = (lat - st.lat) ** 2 + (lng - st.lng) ** 2;
    const w = 1 / Math.max(0.002, d2);
    weightSum += w;
    tempMean += st.tempMeanC * w;
    tempMin += st.tempMinC * w;
    tempMax += st.tempMaxC * w;
    precip += st.precipitationMm * w;
    snow += st.snowfallCm * w;
    momijiScore += st.momijiScore * w;
    sakuraScore += st.sakuraScore * w;
    tourismScore += st.tourismScore * w;
  }

  const mScore = Math.round(momijiScore / weightSum);
  let momijiPhase: ClimateStationValue['momijiPhase'] = 'vert';
  if (mScore >= 78) momijiPhase = 'pic';
  else if (mScore >= 35) momijiPhase = 'debut';
  else if (mScore >= 12) momijiPhase = 'fin';

  const sScore = Math.round(sakuraScore / weightSum);
  let sakuraPhase: ClimateStationValue['sakuraPhase'] = 'bourgeons';
  if (sScore >= 78) sakuraPhase = 'pic';
  else if (sScore >= 35) sakuraPhase = 'debut';
  else if (sScore >= 12) sakuraPhase = 'chute';

  const tScore = Math.round(tourismScore / weightSum);
  let tourismLevel: ClimateStationValue['tourismLevel'] = 'calme';
  if (tScore >= 82) tourismLevel = 'pic';
  else if (tScore >= 62) tourismLevel = 'fort';
  else if (tScore >= 38) tourismLevel = 'modere';

  return {
    id: 'zone',
    name: 'Zone',
    region: '',
    lat,
    lng,
    tempMeanC: Math.round((tempMean / weightSum) * 10) / 10,
    tempMinC: Math.round((tempMin / weightSum) * 10) / 10,
    tempMaxC: Math.round((tempMax / weightSum) * 10) / 10,
    precipitationMm: Math.round((precip / weightSum) * 10) / 10,
    snowfallCm: Math.round((snow / weightSum) * 10) / 10,
    momijiScore: mScore,
    momijiPhase,
    sakuraScore: sScore,
    sakuraPhase,
    tourismScore: tScore,
    tourismLevel,
  };
}

interface OpenMeteoSingleResponse {
  daily?: {
    time: string[];
    temperature_2m_mean?: (number | null)[];
    temperature_2m_max?: (number | null)[];
    temperature_2m_min?: (number | null)[];
    precipitation_sum?: (number | null)[];
    snowfall_sum?: (number | null)[];
  };
}

function shiftDateToYear(dateStr: string, targetYear: number): string {
  const [, m, d] = dateStr.split('-');
  const safeDay = m === '02' && d === '29' ? '28' : d;
  return `${targetYear}-${m}-${safeDay}`;
}

function addDaysISO(dateStr: string, delta: number): string {
  const d = parseISODate(dateStr);
  if (!d) return dateStr;
  d.setUTCDate(d.getUTCDate() + delta);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildSeasonalOnlySnapshots(dates: string[]): ClimateDaySnapshot[] {
  return dates.map((date) => ({
    date,
    source: 'normals',
    referenceYear: new Date().getUTCFullYear(),
    stations: JAPAN_STATIONS.map((st) => {
      const momiji = computeMomijiForDate(st, date);
      const sakura = computeSakuraForDate(st, date);
      const tourism = computeTourismForDate(
        st,
        date,
        sakura.score,
        momiji.score,
        0
      );
      return {
        id: st.id,
        name: st.name,
        region: st.region,
        lat: st.lat,
        lng: st.lng,
        tempMeanC: 0,
        tempMinC: 0,
        tempMaxC: 0,
        precipitationMm: 0,
        snowfallCm: 0,
        momijiScore: momiji.score,
        momijiPhase: momiji.phase,
        sakuraScore: sakura.score,
        sakuraPhase: sakura.phase,
        tourismScore: tourism.score,
        tourismLevel: tourism.level,
      };
    }),
  }));
}

/**
 * Fetch daily weather for all 35 Japanese stations across `dates` from Open-Meteo:
 * - If within the next 14 days: live 14-day forecast.
 * - Otherwise: up to 10-year historical average (e.g. 2016–2025) fetched ONLY for the
 *   relevant trip window per year (so it finishes in a few seconds instead of fetching 3,300+ days).
 */
export async function fetchJapanClimateSeries(
  dates: string[]
): Promise<ClimateDaySnapshot[]> {
  if (dates.length === 0) return [];

  const firstDate = parseISODate(dates[0]);
  const lastDate = parseISODate(dates[dates.length - 1]);
  if (!firstDate || !lastDate) return [];

  const now = new Date();
  const todayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );
  const maxForecastMs = todayUtc + 14 * 86_400_000;

  const useForecast =
    firstDate.getTime() >= todayUtc - 86_400_000 &&
    lastDate.getTime() <= maxForecastMs;

  const lats = JAPAN_STATIONS.map((s) => s.lat.toFixed(2)).join(',');
  const lngs = JAPAN_STATIONS.map((s) => s.lng.toFixed(2)).join(',');

  if (useForecast) {
    const params = new URLSearchParams({
      latitude: lats,
      longitude: lngs,
      start_date: dates[0],
      end_date: dates[dates.length - 1],
      daily:
        'temperature_2m_mean,temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum',
      timezone: 'Asia/Tokyo',
    });

    try {
      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?${params.toString()}`,
        { signal: AbortSignal.timeout(8000) }
      );
      if (!res.ok) return buildSeasonalOnlySnapshots(dates);
      const raw = (await res.json()) as
        | OpenMeteoSingleResponse[]
        | OpenMeteoSingleResponse;
      const list = Array.isArray(raw) ? raw : [raw];
      if (list.length !== JAPAN_STATIONS.length) {
        return buildSeasonalOnlySnapshots(dates);
      }

      return dates.map((tripDate, idx) => ({
        date: tripDate,
        source: 'forecast',
        referenceYear: firstDate.getUTCFullYear(),
        stations: JAPAN_STATIONS.map((st, sIdx) => {
          const daily = list[sIdx]?.daily;
          const tIdx = daily?.time?.indexOf(tripDate) ?? idx;
          const safeIdx =
            tIdx >= 0 ? tIdx : Math.min(idx, (daily?.time?.length ?? 1) - 1);

          const tempMean = daily?.temperature_2m_mean?.[safeIdx] ?? 0;
          const tempMin = daily?.temperature_2m_min?.[safeIdx] ?? tempMean;
          const tempMax = daily?.temperature_2m_max?.[safeIdx] ?? tempMean;
          const precip = daily?.precipitation_sum?.[safeIdx] ?? 0;
          const snow = daily?.snowfall_sum?.[safeIdx] ?? 0;
          const momiji = computeMomijiForDate(st, tripDate, tempMean, tempMin);
          const sakura = computeSakuraForDate(st, tripDate, tempMean);
          const tourism = computeTourismForDate(
            st,
            tripDate,
            sakura.score,
            momiji.score,
            snow
          );

          return {
            id: st.id,
            name: st.name,
            region: st.region,
            lat: st.lat,
            lng: st.lng,
            tempMeanC: Math.round(tempMean * 10) / 10,
            tempMinC: Math.round(tempMin * 10) / 10,
            tempMaxC: Math.round(tempMax * 10) / 10,
            precipitationMm: Math.round(precip * 10) / 10,
            snowfallCm: Math.round(snow * 10) / 10,
            momijiScore: momiji.score,
            momijiPhase: momiji.phase,
            sakuraScore: sakura.score,
            sakuraPhase: sakura.phase,
            tourismScore: tourism.score,
            tourismLevel: tourism.level,
          };
        }),
      }));
    } catch {
      return buildSeasonalOnlySnapshots(dates);
    }
  }

  // Archive mode: query ONLY the trip's calendar window (+14d prior for snowpack) per year,
  // walking backwards from the most recent completed year for up to 10 years within a safe time budget.
  const endArchiveYear =
    lastDate.getTime() < todayUtc - 5 * 86_400_000
      ? lastDate.getUTCFullYear()
      : now.getUTCFullYear() - 1;
  const yearSpan = lastDate.getUTCFullYear() - firstDate.getUTCFullYear();

  const stationDayMaps = JAPAN_STATIONS.map(
    () =>
      new Map<
        string,
        {
          mean: number;
          min: number;
          max: number;
          precip: number;
          snow: number;
          count: number;
        }
      >()
  );

  let yearsFetched = 0;
  const startedAt = Date.now();

  for (let offset = 0; offset < 10; offset++) {
    // Stay well inside Vercel Serverless duration limit
    if (yearsFetched >= 3 && Date.now() - startedAt > 12_000) break;

    const targetEndYear = endArchiveYear - offset;
    const targetStartYear = targetEndYear - yearSpan;
    const yStart = addDaysISO(shiftDateToYear(dates[0], targetStartYear), -14);
    const yEnd = shiftDateToYear(dates[dates.length - 1], targetEndYear);

    const params = new URLSearchParams({
      latitude: lats,
      longitude: lngs,
      start_date: yStart,
      end_date: yEnd,
      daily:
        'temperature_2m_mean,temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum',
      timezone: 'Asia/Tokyo',
    });

    try {
      const res = await fetch(
        `https://archive-api.open-meteo.com/v1/archive?${params.toString()}`,
        { signal: AbortSignal.timeout(7000) }
      );
      if (!res.ok) {
        if (res.status === 429 && yearsFetched > 0) break;
        continue;
      }

      const raw = (await res.json()) as
        | OpenMeteoSingleResponse[]
        | OpenMeteoSingleResponse;
      const list = Array.isArray(raw) ? raw : [raw];
      if (list.length !== JAPAN_STATIONS.length) continue;

      yearsFetched += 1;

      list.forEach((entry, sIdx) => {
        const daily = entry.daily;
        if (!daily?.time) return;
        const map = stationDayMaps[sIdx];
        let snowpack = 0;

        for (let i = 0; i < daily.time.length; i++) {
          const tMean = daily.temperature_2m_mean?.[i];
          if (tMean === null || tMean === undefined) continue;
          const freshSnow = daily.snowfall_sum?.[i] ?? 0;
          const melt = tMean > 1.5 ? (tMean - 1.5) * 0.55 : 0;
          snowpack = Math.max(0, snowpack * 0.96 + freshSnow - melt);

          const mmdd = daily.time[i].slice(5);
          const cur = map.get(mmdd) ?? {
            mean: 0,
            min: 0,
            max: 0,
            precip: 0,
            snow: 0,
            count: 0,
          };
          cur.mean += tMean;
          cur.min += daily.temperature_2m_min?.[i] ?? tMean;
          cur.max += daily.temperature_2m_max?.[i] ?? tMean;
          cur.precip += daily.precipitation_sum?.[i] ?? 0;
          cur.snow += snowpack;
          cur.count += 1;
          map.set(mmdd, cur);
        }
      });
    } catch {
      if (yearsFetched > 0) break;
    }
  }

  if (yearsFetched === 0) {
    return buildSeasonalOnlySnapshots(dates);
  }

  return dates.map((tripDate) => {
    const mmdd = tripDate.slice(5) === '02-29' ? '02-28' : tripDate.slice(5);

    const stations: ClimateStationValue[] = JAPAN_STATIONS.map((st, sIdx) => {
      const agg = stationDayMaps[sIdx]?.get(mmdd);
      const n = agg?.count || 1;
      const tempMean = agg ? agg.mean / n : 0;
      const tempMin = agg ? agg.min / n : 0;
      const tempMax = agg ? agg.max / n : 0;
      const precip = agg ? agg.precip / n : 0;
      const snow = agg ? agg.snow / n : 0;
      const momiji = computeMomijiForDate(st, tripDate, tempMean, tempMin);
      const sakura = computeSakuraForDate(st, tripDate, tempMean);
      const tourism = computeTourismForDate(
        st,
        tripDate,
        sakura.score,
        momiji.score,
        snow
      );

      return {
        id: st.id,
        name: st.name,
        region: st.region,
        lat: st.lat,
        lng: st.lng,
        tempMeanC: Math.round(tempMean * 10) / 10,
        tempMinC: Math.round(tempMin * 10) / 10,
        tempMaxC: Math.round(tempMax * 10) / 10,
        precipitationMm: Math.round(precip * 10) / 10,
        snowfallCm: Math.round(snow * 10) / 10,
        momijiScore: momiji.score,
        momijiPhase: momiji.phase,
        sakuraScore: sakura.score,
        sakuraPhase: sakura.phase,
        tourismScore: tourism.score,
        tourismLevel: tourism.level,
      };
    });

    return {
      date: tripDate,
      source: 'archive-10y',
      referenceYear: endArchiveYear,
      stations,
    };
  });
}
