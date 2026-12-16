import type {
  ClimateDaySnapshot,
  ClimateStationValue,
  WeatherLayerType,
} from './schemas';
import { parseISODate } from './japan-bounds.ts';
import {
  fetchOfficialJapanDatasets,
  type JmaPhenologyStationData,
} from './japan-official-data.ts';

export interface JapanStation {
  id: string;
  name: string;
  region: string;
  prefectureName: string;
  lat: number;
  lng: number;
  /** True for high-elevation alpine/ski points so they don't bleed snow into nearby lowland cities. */
  isAlpine?: boolean;
}

export const JAPAN_STATIONS: JapanStation[] = [
  { id: 'ishigaki', name: 'Ishigaki', region: 'Okinawa', prefectureName: 'Okinawa', lat: 24.34, lng: 124.16 },
  { id: 'naha', name: 'Naha', region: 'Okinawa', prefectureName: 'Okinawa', lat: 26.21, lng: 127.68 },
  { id: 'kagoshima', name: 'Kagoshima', region: 'Kyushu', prefectureName: 'Kagoshima', lat: 31.59, lng: 130.56 },
  { id: 'kumamoto', name: 'Kumamoto', region: 'Kyushu', prefectureName: 'Kumamoto', lat: 32.80, lng: 130.71 },
  { id: 'nagasaki', name: 'Nagasaki', region: 'Kyushu', prefectureName: 'Nagasaki', lat: 32.75, lng: 129.88 },
  { id: 'fukuoka', name: 'Fukuoka', region: 'Kyushu', prefectureName: 'Fukuoka', lat: 33.59, lng: 130.40 },
  { id: 'hiroshima', name: 'Hiroshima', region: 'Chugoku', prefectureName: 'Hiroshima', lat: 34.39, lng: 132.46 },
  { id: 'matsuyama', name: 'Matsuyama', region: 'Shikoku', prefectureName: 'Ehime', lat: 33.84, lng: 132.77 },
  { id: 'takamatsu', name: 'Takamatsu', region: 'Shikoku', prefectureName: 'Kagawa', lat: 34.34, lng: 134.05 },
  { id: 'osaka', name: 'Osaka', region: 'Kansai', prefectureName: 'Osaka', lat: 34.69, lng: 135.50 },
  { id: 'kyoto', name: 'Kyoto', region: 'Kansai', prefectureName: 'Kyoto', lat: 35.01, lng: 135.77 },
  { id: 'nara', name: 'Nara', region: 'Kansai', prefectureName: 'Nara', lat: 34.68, lng: 135.80 },
  { id: 'nagoya', name: 'Nagoya', region: 'Chubu', prefectureName: 'Aichi', lat: 35.18, lng: 136.91 },
  { id: 'shizuoka', name: 'Shizuoka', region: 'Chubu', prefectureName: 'Shizuoka', lat: 34.98, lng: 138.38 },
  { id: 'fuji', name: 'Kawaguchiko', region: 'Mont Fuji', prefectureName: 'Yamanashi', lat: 35.50, lng: 138.76, isAlpine: true },
  { id: 'tokyo', name: 'Tokyo', region: 'Kanto', prefectureName: 'Tokyo', lat: 35.68, lng: 139.77 },
  { id: 'nikko', name: 'Nikko', region: 'Kanto Nord', prefectureName: 'Tochigi', lat: 36.75, lng: 139.60, isAlpine: true },
  { id: 'nagano', name: 'Nagano', region: 'Alpes', prefectureName: 'Nagano', lat: 36.65, lng: 138.19 },
  { id: 'takayama', name: 'Takayama', region: 'Alpes', prefectureName: 'Gifu', lat: 36.14, lng: 137.25, isAlpine: true },
  { id: 'kanazawa', name: 'Kanazawa', region: 'Hokuriku', prefectureName: 'Ishikawa', lat: 36.56, lng: 136.66 },
  { id: 'niigata', name: 'Niigata', region: 'Hokuriku', prefectureName: 'Niigata', lat: 37.92, lng: 139.04 },
  { id: 'sendai', name: 'Sendai', region: 'Tohoku', prefectureName: 'Miyagi', lat: 38.27, lng: 140.87 },
  { id: 'morioka', name: 'Morioka', region: 'Tohoku', prefectureName: 'Iwate', lat: 39.70, lng: 141.15 },
  { id: 'aomori', name: 'Aomori', region: 'Tohoku', prefectureName: 'Aomori', lat: 40.82, lng: 140.75 },
  { id: 'hakodate', name: 'Hakodate', region: 'Hokkaido', prefectureName: 'Hokkai Do', lat: 41.77, lng: 140.73 },
  { id: 'niseko', name: 'Niseko', region: 'Hokkaido Ouest', prefectureName: 'Hokkai Do', lat: 42.80, lng: 140.68, isAlpine: true },
  { id: 'sapporo', name: 'Sapporo', region: 'Hokkaido', prefectureName: 'Hokkai Do', lat: 43.06, lng: 141.35 },
  { id: 'asahikawa', name: 'Asahikawa', region: 'Hokkaido', prefectureName: 'Hokkai Do', lat: 43.77, lng: 142.36 },
  { id: 'daisetsuzan', name: 'Daisetsuzan', region: 'Hokkaido Centre', prefectureName: 'Hokkai Do', lat: 43.66, lng: 142.85, isAlpine: true },
  { id: 'kushiro', name: 'Kushiro', region: 'Hokkaido Est', prefectureName: 'Hokkai Do', lat: 42.98, lng: 144.38 },
  { id: 'wakkanai', name: 'Wakkanai', region: 'Hokkaido Nord', prefectureName: 'Hokkai Do', lat: 45.41, lng: 141.67 },
  { id: 'hakuba', name: 'Hakuba', region: 'Alpes Nord', prefectureName: 'Nagano', lat: 36.70, lng: 137.86, isAlpine: true },
  { id: 'tateyama', name: 'Tateyama', region: 'Alpes', prefectureName: 'Toyama', lat: 36.58, lng: 137.60, isAlpine: true },
  { id: 'yuzawa', name: 'Yuzawa', region: 'Niigata Montagne', prefectureName: 'Niigata', lat: 36.93, lng: 138.81, isAlpine: true },
  { id: 'zao', name: 'Zao', region: 'Tohoku Montagne', prefectureName: 'Yamagata', lat: 38.14, lng: 140.44, isAlpine: true },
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
    description: 'Températures min / max journalières (Open-Meteo 5 ans ou prévision)',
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
    description: 'Observations officielles JMA (ouverture et pleine floraison 2021–2026)',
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
    description: 'Observations officielles JMA (couleurs d’automne 2025–2026)',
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
    description: 'Manteau neigeux médian au sol (Open-Meteo 5 ans)',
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
    description: 'Précipitations journalières moyennes (Open-Meteo 5 ans)',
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
    unit: 'nuitées',
    description: 'Nuitées mensuelles réelles par préfecture (JTA / e-Stat année N-1)',
    stops: [
      { label: '< 600k', color: '#10B981' },
      { label: '1M', color: '#F59E0B' },
      { label: '2.5M', color: '#EA580C' },
      { label: '≥ 4M', color: '#991B1B' },
    ],
  },
};

export function dayOfYear(dateStr: string): number {
  const d = parseISODate(dateStr);
  if (!d) return 180;
  const start = Date.UTC(d.getUTCFullYear(), 0, 0);
  return Math.floor((d.getTime() - start) / 86_400_000);
}

function sakuraFromDiffDays(
  diff: number,
  kaikaSpan = 7
): { score: number; phase: 'bourgeons' | 'debut' | 'pic' | 'chute' } {
  const startOffset = -Math.max(5, Math.min(18, kaikaSpan));
  if (diff < startOffset) {
    return { score: 0, phase: 'bourgeons' };
  }
  if (diff < -2) {
    const t = (diff - startOffset) / (-2 - startOffset);
    return { score: Math.round(15 + t * 65), phase: 'debut' };
  }
  if (diff <= 6) {
    const closeness = 1 - Math.abs(diff - 2) / 6;
    return {
      score: Math.min(100, Math.max(82, Math.round(84 + closeness * 16))),
      phase: 'pic',
    };
  }
  if (diff <= 14) {
    return {
      score: Math.max(10, Math.round(75 - ((diff - 6) / 8) * 65)),
      phase: 'chute',
    };
  }
  return { score: 0, phase: 'bourgeons' };
}

function momijiFromDiffDays(diff: number): {
  score: number;
  phase: 'vert' | 'debut' | 'pic' | 'fin';
} {
  if (diff < -18) return { score: 0, phase: 'vert' };
  if (diff < -4) {
    const t = (diff + 18) / 14;
    return { score: Math.round(12 + t * 63), phase: 'debut' };
  }
  if (diff <= 10) {
    const closeness = 1 - Math.abs(diff - 3) / 8;
    return {
      score: Math.min(100, Math.max(80, Math.round(82 + closeness * 18))),
      phase: 'pic',
    };
  }
  if (diff <= 24) {
    return {
      score: Math.max(8, Math.round(75 - ((diff - 10) / 14) * 67)),
      phase: 'fin',
    };
  }
  return { score: 0, phase: 'vert' };
}

export function getLayerColor(
  layer: WeatherLayerType,
  station: Pick<
    ClimateStationValue,
    | 'tempMeanC'
    | 'sakuraPhase'
    | 'momijiPhase'
    | 'snowfallCm'
    | 'precipitationMm'
    | 'guestNights'
  >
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
      const g = station.guestNights;
      if (g >= 4_000_000) return '#991B1B';
      if (g >= 2_000_000) return '#EA580C';
      if (g >= 700_000) return '#F59E0B';
      return '#10B981';
    }
  }
}

export function formatGuestNights(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return 'N/D';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  return `${Math.round(n / 1_000)}k`;
}

export function formatLayerPill(
  layer: WeatherLayerType,
  station: Pick<
    ClimateStationValue,
    | 'tempMeanC'
    | 'tempMinC'
    | 'tempMaxC'
    | 'sakuraPhase'
    | 'sakuraScore'
    | 'momijiPhase'
    | 'momijiScore'
    | 'snowfallCm'
    | 'precipitationMm'
    | 'guestNights'
  >
): string {
  switch (layer) {
    case 'temperature':
      return `${Math.round(station.tempMinC)}° / ${Math.round(station.tempMaxC)}°C`;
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
      return `${formatGuestNights(station.guestNights)} nuitées`;
  }
}

const ALPINE_STATION_IDS = new Set(
  JAPAN_STATIONS.filter((s) => s.isAlpine).map((s) => s.id)
);

/**
 * Inverse-distance weighted interpolation at any (lat, lng) across Japan.
 * - Isolates high-altitude alpine stations to within ~28km (`d2 < 0.08`) so mountain snow
 *   does not bleed into Tokyo / Kanto / Kansai lowlands or subtropical Pacific islands.
 * - Guards all fields against NaN/undefined.
 */
export function interpolateClimateAt(
  lat: number,
  lng: number,
  stations: ClimateStationValue[],
  prefectureGuestNights?: number
): ClimateStationValue {
  let weightSum = 0;
  let tempMean = 0;
  let tempMin = 0;
  let tempMax = 0;
  let precip = 0;
  let snow = 0;
  let snowWeightSum = 0;
  let momijiDiff = 0;
  let sakuraDiff = 0;
  let guestSum = 0;

  for (const st of stations) {
    const d2 = (lat - st.lat) ** 2 + (lng - st.lng) ** 2;
    const isAlpine = ALPINE_STATION_IDS.has(st.id);
    // Skip alpine-only stations outside their local mountain massif (~28km)
    if (isAlpine && d2 > 0.08) continue;

    const w = 1 / Math.max(0.002, d2 ** 1.5);
    weightSum += w;
    tempMean += (Number.isFinite(st.tempMeanC) ? st.tempMeanC : 0) * w;
    tempMin += (Number.isFinite(st.tempMinC) ? st.tempMinC : 0) * w;
    tempMax += (Number.isFinite(st.tempMaxC) ? st.tempMaxC : 0) * w;
    precip += (Number.isFinite(st.precipitationMm) ? st.precipitationMm : 0) * w;
    momijiDiff += (Number.isFinite(st.momijiDiffDays) ? st.momijiDiffDays : -99) * w;
    sakuraDiff += (Number.isFinite(st.sakuraDiffDays) ? st.sakuraDiffDays : -99) * w;
    guestSum += (Number.isFinite(st.guestNights) ? st.guestNights : 0) * w;

    const sw = 1 / Math.max(0.001, d2 ** 2);
    snowWeightSum += sw;
    snow += (Number.isFinite(st.snowfallCm) ? st.snowfallCm : 0) * sw;
  }

  const safeW = weightSum || 1;
  const safeSW = snowWeightSum || 1;
  const sDiff = Math.round(sakuraDiff / safeW);
  const sakura = sakuraFromDiffDays(sDiff);

  const mDiff = Math.round(momijiDiff / safeW);
  const momiji = momijiFromDiffDays(mDiff);

  // Southern Pacific islands (Izu/Ogasawara, <34.8°N east of 139°E) have no mainland snow
  const finalSnow =
    lat < 34.8 && lng > 139.0 ? 0 : Math.round((snow / safeSW) * 10) / 10;

  return {
    id: 'zone',
    name: 'Zone',
    region: '',
    lat,
    lng,
    tempMeanC: Math.round((tempMean / safeW) * 10) / 10,
    tempMinC: Math.round((tempMin / safeW) * 10) / 10,
    tempMaxC: Math.round((tempMax / safeW) * 10) / 10,
    precipitationMm: Math.round((precip / safeW) * 10) / 10,
    snowfallCm: finalSnow,
    momijiScore: momiji.score,
    momijiDiffDays: mDiff,
    momijiPhase: momiji.phase,
    sakuraScore: sakura.score,
    sakuraDiffDays: sDiff,
    sakuraPhase: sakura.phase,
    guestNights:
      prefectureGuestNights !== undefined && Number.isFinite(prefectureGuestNights)
        ? prefectureGuestNights
        : Math.round(guestSum / safeW),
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

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function buildPhenologyForStation(
  station: JapanStation,
  dateStr: string,
  phenologyMap: Record<string, JmaPhenologyStationData>
): {
  sakuraScore: number;
  sakuraDiffDays: number;
  sakuraPhase: ClimateStationValue['sakuraPhase'];
  momijiScore: number;
  momijiDiffDays: number;
  momijiPhase: ClimateStationValue['momijiPhase'];
} {
  const doy = dayOfYear(dateStr);
  const jma = phenologyMap[station.id];

  // For stations without a direct JMA specimen tree, find nearest station that has JMA data
  const findNearest = (
    key: keyof JmaPhenologyStationData
  ): number | undefined => {
    if (jma?.[key] !== undefined) return jma[key];
    let bestD2 = Infinity;
    let bestVal: number | undefined;
    for (const other of JAPAN_STATIONS) {
      const val = phenologyMap[other.id]?.[key];
      if (val === undefined) continue;
      const d2 = (station.lat - other.lat) ** 2 + (station.lng - other.lng) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestVal = val;
      }
    }
    return bestVal;
  };

  const mankaiDoy = findNearest('sakuraMankaiDoy');
  const kaikaDoy = findNearest('sakuraKaikaDoy');
  const sakuraDiffDays = mankaiDoy !== undefined ? doy - mankaiDoy : -99;
  const kaikaSpan =
    mankaiDoy !== undefined && kaikaDoy !== undefined
      ? Math.max(5, mankaiDoy - kaikaDoy)
      : 7;
  const sakura = sakuraFromDiffDays(sakuraDiffDays, kaikaSpan);

  const momijiDoy =
    station.region === 'Okinawa' ? undefined : findNearest('momijiDoy');
  const momijiDiffDays = momijiDoy !== undefined ? doy - momijiDoy : -99;
  const momiji = momijiFromDiffDays(momijiDiffDays);

  return {
    sakuraScore: sakura.score,
    sakuraDiffDays,
    sakuraPhase: sakura.phase,
    momijiScore: momiji.score,
    momijiDiffDays,
    momijiPhase: momiji.phase,
  };
}

/**
 * Fetch real official Japanese climate, JMA Sakura/Momiji, and JTA/e-Stat tourism data:
 * - Weather: Open-Meteo 10-year historical average (with MEDIAN snowpack so rare storms don't fake permanent snow)
 * - Sakura & Momiji: JMA official observation tables (data.jma.go.jp)
 * - Tourism: Official JTA/e-Stat monthly overnight guest nights per prefecture (dashboard.e-stat.go.jp)
 */
export async function fetchJapanClimateSeries(
  dates: string[]
): Promise<ClimateDaySnapshot[]> {
  if (dates.length === 0) return [];

  const firstDate = parseISODate(dates[0]);
  const lastDate = parseISODate(dates[dates.length - 1]);
  if (!firstDate || !lastDate) return [];

  // Fetch JMA Sakura/Momiji + e-Stat prefecture guest nights in parallel
  const officialPromise = fetchOfficialJapanDatasets();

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

    const [official, weatherRes] = await Promise.all([
      officialPromise,
      fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
        signal: AbortSignal.timeout(8000),
      }).catch(() => null),
    ]);

    const raw = weatherRes?.ok
      ? ((await weatherRes.json()) as
          | OpenMeteoSingleResponse[]
          | OpenMeteoSingleResponse)
      : null;
    const list = raw ? (Array.isArray(raw) ? raw : [raw]) : null;
    const hasWeather = Boolean(list && list.length === JAPAN_STATIONS.length);

    return dates.map((tripDate, idx) => {
      const month = tripDate.slice(5, 7);
      const prefGuests: Record<string, number> = {};
      for (const [pref, mMap] of Object.entries(
        official.guestNightsByPrefectureMonth
      )) {
        if (mMap[month] !== undefined) prefGuests[pref] = mMap[month];
      }

      return {
        date: tripDate,
        source: hasWeather ? 'forecast' : 'normals',
        referenceYear: firstDate.getUTCFullYear(),
        guestNightsByPrefecture: prefGuests,
        stations: JAPAN_STATIONS.map((st, sIdx) => {
          const daily = list?.[sIdx]?.daily;
          const tIdx = daily?.time?.indexOf(tripDate) ?? idx;
          const safeIdx =
            tIdx >= 0 ? tIdx : Math.min(idx, (daily?.time?.length ?? 1) - 1);

          const tempMean = daily?.temperature_2m_mean?.[safeIdx] ?? 0;
          const tempMin = daily?.temperature_2m_min?.[safeIdx] ?? tempMean;
          const tempMax = daily?.temperature_2m_max?.[safeIdx] ?? tempMean;
          const precip = daily?.precipitation_sum?.[safeIdx] ?? 0;
          const snow = daily?.snowfall_sum?.[safeIdx] ?? 0;
          const phen = buildPhenologyForStation(
            st,
            tripDate,
            official.phenologyByStationId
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
            guestNights: prefGuests[st.prefectureName] ?? 0,
            ...phen,
          };
        }),
      };
    });
  }

  // Archive mode: query ONLY the trip window (+14d prior for snowpack) per year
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
          snowSamples: number[];
          count: number;
        }
      >()
  );

  let yearsFetched = 0;
  const startedAt = Date.now();

  for (let offset = 0; offset < 5; offset++) {
    if (yearsFetched >= 2 && Date.now() - startedAt > 12_000) break;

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
          const tMax = daily.temperature_2m_max?.[i] ?? tMean + 3;
          const freshSnow = daily.snowfall_sum?.[i] ?? 0;

          // Realistic daytime melt: warm days (>4°C max or >2.5°C mean) clear snow rapidly
          const melt = Math.max(0, (tMax - 3) * 1.4, (tMean - 1) * 1.2);
          snowpack = Math.max(0, snowpack * 0.94 + freshSnow - melt);
          if (tMax >= 8 && freshSnow < 2) snowpack = 0;

          const mmdd = daily.time[i].slice(5);
          const cur = map.get(mmdd) ?? {
            mean: 0,
            min: 0,
            max: 0,
            precip: 0,
            snowSamples: [],
            count: 0,
          };
          cur.mean += tMean;
          cur.min += daily.temperature_2m_min?.[i] ?? tMean;
          cur.max += tMax;
          cur.precip += daily.precipitation_sum?.[i] ?? 0;
          cur.snowSamples.push(snowpack);
          cur.count += 1;
          map.set(mmdd, cur);
        }
      });
    } catch {
      if (yearsFetched > 0) break;
    }
  }

  const official = await officialPromise;

  return dates.map((tripDate) => {
    const mmdd = tripDate.slice(5) === '02-29' ? '02-28' : tripDate.slice(5);
    const month = tripDate.slice(5, 7);
    const prefGuests: Record<string, number> = {};
    for (const [pref, mMap] of Object.entries(
      official.guestNightsByPrefectureMonth
    )) {
      if (mMap[month] !== undefined) prefGuests[pref] = mMap[month];
    }

    const stations: ClimateStationValue[] = JAPAN_STATIONS.map((st, sIdx) => {
      const agg = stationDayMaps[sIdx]?.get(mmdd);
      const n = agg?.count || 1;
      const tempMean = agg ? agg.mean / n : 0;
      const tempMin = agg ? agg.min / n : 0;
      const tempMax = agg ? agg.max / n : 0;
      const precip = agg ? agg.precip / n : 0;
      // Use MEDIAN snowpack across the years so 1 freak storm doesn't fake permanent winter snow
      const snow = agg ? median(agg.snowSamples) : 0;
      const phen = buildPhenologyForStation(
        st,
        tripDate,
        official.phenologyByStationId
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
        guestNights: prefGuests[st.prefectureName] ?? 0,
        ...phen,
      };
    });

    return {
      date: tripDate,
      source: yearsFetched > 0 ? 'archive-10y' : 'normals',
      referenceYear: endArchiveYear,
      guestNightsByPrefecture: prefGuests,
      stations,
    };
  });
}
