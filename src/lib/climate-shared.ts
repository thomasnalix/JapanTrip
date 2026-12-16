import type {
	ClimateDaySnapshot,
	ClimateStationValue,
	CompactClimateResponse,
	MomijiPhase,
	SakuraPhase,
	WeatherLayerType
} from './schemas';
import { parseISODate } from './japan-bounds';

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
	{ id: 'kumamoto', name: 'Kumamoto', region: 'Kyushu', prefectureName: 'Kumamoto', lat: 32.8, lng: 130.71 },
	{ id: 'nagasaki', name: 'Nagasaki', region: 'Kyushu', prefectureName: 'Nagasaki', lat: 32.75, lng: 129.88 },
	{ id: 'fukuoka', name: 'Fukuoka', region: 'Kyushu', prefectureName: 'Fukuoka', lat: 33.59, lng: 130.4 },
	{ id: 'hiroshima', name: 'Hiroshima', region: 'Chugoku', prefectureName: 'Hiroshima', lat: 34.39, lng: 132.46 },
	{ id: 'matsuyama', name: 'Matsuyama', region: 'Shikoku', prefectureName: 'Ehime', lat: 33.84, lng: 132.77 },
	{ id: 'takamatsu', name: 'Takamatsu', region: 'Shikoku', prefectureName: 'Kagawa', lat: 34.34, lng: 134.05 },
	{ id: 'osaka', name: 'Osaka', region: 'Kansai', prefectureName: 'Osaka', lat: 34.69, lng: 135.5 },
	{ id: 'kyoto', name: 'Kyoto', region: 'Kansai', prefectureName: 'Kyoto', lat: 35.01, lng: 135.77 },
	{ id: 'nara', name: 'Nara', region: 'Kansai', prefectureName: 'Nara', lat: 34.68, lng: 135.8 },
	{ id: 'nagoya', name: 'Nagoya', region: 'Chubu', prefectureName: 'Aichi', lat: 35.18, lng: 136.91 },
	{ id: 'shizuoka', name: 'Shizuoka', region: 'Chubu', prefectureName: 'Shizuoka', lat: 34.98, lng: 138.38 },
	{ id: 'fuji', name: 'Kawaguchiko', region: 'Mont Fuji', prefectureName: 'Yamanashi', lat: 35.5, lng: 138.76, isAlpine: true },
	{ id: 'tokyo', name: 'Tokyo', region: 'Kanto', prefectureName: 'Tokyo', lat: 35.68, lng: 139.77 },
	{ id: 'nikko', name: 'Nikko', region: 'Kanto Nord', prefectureName: 'Tochigi', lat: 36.75, lng: 139.6, isAlpine: true },
	{ id: 'nagano', name: 'Nagano', region: 'Alpes', prefectureName: 'Nagano', lat: 36.65, lng: 138.19 },
	{ id: 'takayama', name: 'Takayama', region: 'Alpes', prefectureName: 'Gifu', lat: 36.14, lng: 137.25, isAlpine: true },
	{ id: 'kanazawa', name: 'Kanazawa', region: 'Hokuriku', prefectureName: 'Ishikawa', lat: 36.56, lng: 136.66 },
	{ id: 'niigata', name: 'Niigata', region: 'Hokuriku', prefectureName: 'Niigata', lat: 37.92, lng: 139.04 },
	{ id: 'koriyama', name: 'Koriyama', region: 'Fukushima', prefectureName: 'Fukushima', lat: 37.4, lng: 140.36 },
	{ id: 'fukushima', name: 'Fukushima', region: 'Fukushima', prefectureName: 'Fukushima', lat: 37.76, lng: 140.47 },
	{ id: 'sendai', name: 'Sendai', region: 'Tohoku', prefectureName: 'Miyagi', lat: 38.27, lng: 140.87 },
	{ id: 'morioka', name: 'Morioka', region: 'Tohoku', prefectureName: 'Iwate', lat: 39.7, lng: 141.15 },
	{ id: 'aomori', name: 'Aomori', region: 'Tohoku', prefectureName: 'Aomori', lat: 40.82, lng: 140.75 },
	{ id: 'hakodate', name: 'Hakodate', region: 'Hokkaido', prefectureName: 'Hokkai Do', lat: 41.77, lng: 140.73 },
	{ id: 'niseko', name: 'Niseko', region: 'Hokkaido Ouest', prefectureName: 'Hokkai Do', lat: 42.8, lng: 140.68, isAlpine: true },
	{ id: 'sapporo', name: 'Sapporo', region: 'Hokkaido', prefectureName: 'Hokkai Do', lat: 43.06, lng: 141.35 },
	{ id: 'asahikawa', name: 'Asahikawa', region: 'Hokkaido', prefectureName: 'Hokkai Do', lat: 43.77, lng: 142.36 },
	{ id: 'daisetsuzan', name: 'Daisetsuzan', region: 'Hokkaido Centre', prefectureName: 'Hokkai Do', lat: 43.66, lng: 142.85, isAlpine: true },
	{ id: 'kushiro', name: 'Kushiro', region: 'Hokkaido Est', prefectureName: 'Hokkai Do', lat: 42.98, lng: 144.38 },
	{ id: 'wakkanai', name: 'Wakkanai', region: 'Hokkaido Nord', prefectureName: 'Hokkai Do', lat: 45.41, lng: 141.67 },
	{ id: 'hakuba', name: 'Hakuba', region: 'Alpes Nord', prefectureName: 'Nagano', lat: 36.7, lng: 137.86, isAlpine: true },
	{ id: 'tateyama', name: 'Tateyama', region: 'Alpes', prefectureName: 'Toyama', lat: 36.58, lng: 137.6, isAlpine: true },
	{ id: 'yuzawa', name: 'Yuzawa', region: 'Niigata Montagne', prefectureName: 'Niigata', lat: 36.93, lng: 138.81, isAlpine: true },
	{ id: 'zao', name: 'Zao', region: 'Tohoku Montagne', prefectureName: 'Yamagata', lat: 38.14, lng: 140.44, isAlpine: true }
];

export const SAKURA_PHASES: SakuraPhase[] = ['bourgeons', 'debut', 'pic', 'chute'];
export const MOMIJI_PHASES: MomijiPhase[] = ['vert', 'debut', 'pic', 'fin'];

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
			{ label: '≥ 24°C', color: '#D95338' }
		]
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
			{ label: 'Chute', color: '#A855F7' }
		]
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
			{ label: 'Fin', color: '#7D4E38' }
		]
	},
	snow: {
		id: 'snow',
		label: 'Neige',
		shortLabel: 'Neige',
		unit: 'cm',
		description: 'Hauteur de neige médiane au sol (ERA5 / Open-Meteo 5 ans)',
		stops: [
			{ label: '0 cm', color: '#CBD5E1' },
			{ label: '3 cm', color: '#7DD3FC' },
			{ label: '15 cm', color: '#38BDF8' },
			{ label: '≥ 35 cm', color: '#1D4ED8' }
		]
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
			{ label: '≥ 25 mm', color: '#1E3A8A' }
		]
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
			{ label: '≥ 4M', color: '#991B1B' }
		]
	}
};

export function dayOfYear(dateStr: string): number {
	const d = parseISODate(dateStr);
	if (!d) return 180;
	const start = Date.UTC(d.getUTCFullYear(), 0, 0);
	return Math.floor((d.getTime() - start) / 86_400_000);
}

export function sakuraFromDiffDays(
	diff: number,
	kaikaSpan = 7
): { score: number; phase: SakuraPhase } {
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
			phase: 'pic'
		};
	}
	if (diff <= 14) {
		return {
			score: Math.max(10, Math.round(75 - ((diff - 6) / 8) * 65)),
			phase: 'chute'
		};
	}
	return { score: 0, phase: 'bourgeons' };
}

export function momijiFromDiffDays(diff: number): {
	score: number;
	phase: MomijiPhase;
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
			phase: 'pic'
		};
	}
	if (diff <= 24) {
		return {
			score: Math.max(8, Math.round(75 - ((diff - 10) / 14) * 67)),
			phase: 'fin'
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

const ALPINE_STATION_IDS = new Set(JAPAN_STATIONS.filter((s) => s.isAlpine).map((s) => s.id));

/**
 * Inverse-distance weighted interpolation at any (lat, lng) across Japan.
 * Isolates high-altitude alpine stations to within ~28km (`d2 < 0.08`) so mountain snow
 * does not bleed into surrounding lowlands or coastal cities.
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
				: Math.round(guestSum / safeW)
	};
}

/** Expand compact wire response back into full ClimateDaySnapshot[] on the client. */
export function rehydrateClimateSeries(payload: CompactClimateResponse): ClimateDaySnapshot[] {
	return payload.days.map((day) => {
		const month = day.d.slice(5, 7);
		const prefGuests = payload.tourismByMonth[month] ?? {};
		const stations: ClimateStationValue[] = JAPAN_STATIONS.map((st, idx) => {
			const tuple = day.v[idx] ?? [0, 0, 0, 0, 0, 0, -99, 0, 0, -99, 0];
			return {
				id: st.id,
				name: st.name,
				region: st.region,
				lat: st.lat,
				lng: st.lng,
				tempMeanC: tuple[0],
				tempMinC: tuple[1],
				tempMaxC: tuple[2],
				precipitationMm: tuple[3],
				snowfallCm: tuple[4],
				sakuraScore: tuple[5],
				sakuraDiffDays: tuple[6],
				sakuraPhase: SAKURA_PHASES[tuple[7]] ?? 'bourgeons',
				momijiScore: tuple[8],
				momijiDiffDays: tuple[9],
				momijiPhase: MOMIJI_PHASES[tuple[10]] ?? 'vert',
				guestNights: prefGuests[st.prefectureName] ?? 0
			};
		});
		return {
			date: day.d,
			source: day.s,
			referenceYear: day.y,
			stations,
			guestNightsByPrefecture: prefGuests
		};
	});
}
