import {
	dayOfYear,
	JAPAN_STATIONS,
	MOMIJI_PHASES,
	momijiFromDiffDays,
	SAKURA_PHASES,
	sakuraFromDiffDays,
	type JapanStation
} from '$lib/climate-shared';
import { parseISODate } from '$lib/japan-bounds';
import type { CompactClimateDay, CompactClimateResponse, CompactStationTuple } from '$lib/schemas';
import { fetchOfficialJapanDatasets, type JmaPhenologyStationData } from './official-data';
import { getMemoryCache, getRedisCache, setMemoryCache, setRedisCache } from './storage';

interface OpenMeteoResponse {
	daily?: {
		time: string[];
		temperature_2m_mean?: (number | null)[];
		temperature_2m_max?: (number | null)[];
		temperature_2m_min?: (number | null)[];
		precipitation_sum?: (number | null)[];
		snowfall_sum?: (number | null)[];
	};
	hourly?: {
		time: string[];
		snow_depth?: (number | null)[];
	};
}

interface WeatherDayCacheEntry {
	d: string;
	s: 'forecast' | 'archive-10y' | 'archive' | 'normals';
	y: number;
	// [tMean, tMin, tMax, precip, snowCm] per station
	w: [number, number, number, number, number][];
}

function shiftDateToYear(dateStr: string, targetYear: number): string {
	const [, m, d] = dateStr.split('-');
	const safeDay = m === '02' && d === '29' ? '28' : d;
	return `${targetYear}-${m}-${safeDay}`;
}

function median(values: number[]): number {
	if (values.length === 0) return 0;
	const sorted = [...values].sort((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Aggregate hourly ERA5 `snow_depth` (meters -> cm) into a map keyed by YYYY-MM-DD.
 */
function computeDailySnowDepthCm(hourly?: OpenMeteoResponse['hourly']): Map<string, number> {
	const byDay = new Map<string, { sum: number; count: number }>();
	if (!hourly?.time || !hourly.snow_depth) return new Map();

	for (let i = 0; i < hourly.time.length; i++) {
		const val = hourly.snow_depth[i];
		if (val === null || val === undefined || !Number.isFinite(val)) continue;
		const day = hourly.time[i].slice(0, 10);
		const cur = byDay.get(day) ?? { sum: 0, count: 0 };
		cur.sum += Math.max(0, val * 100);
		cur.count += 1;
		byDay.set(day, cur);
	}

	const out = new Map<string, number>();
	for (const [day, agg] of byDay.entries()) {
		out.set(day, agg.count > 0 ? agg.sum / agg.count : 0);
	}
	return out;
}

function buildPhenologyForStation(
	station: JapanStation,
	dateStr: string,
	phenologyMap: Record<string, JmaPhenologyStationData>
): {
	sakuraScore: number;
	sakuraDiffDays: number;
	sakuraPhaseIdx: number;
	momijiScore: number;
	momijiDiffDays: number;
	momijiPhaseIdx: number;
} {
	const doy = dayOfYear(dateStr);
	const jma = phenologyMap[station.id];

	const findNearest = (key: keyof JmaPhenologyStationData): number | undefined => {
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
		mankaiDoy !== undefined && kaikaDoy !== undefined ? Math.max(5, mankaiDoy - kaikaDoy) : 7;
	const sakura = sakuraFromDiffDays(sakuraDiffDays, kaikaSpan);

	const momijiDoy = station.region === 'Okinawa' ? undefined : findNearest('momijiDoy');
	const momijiDiffDays = momijiDoy !== undefined ? doy - momijiDoy : -99;
	const momiji = momijiFromDiffDays(momijiDiffDays);

	return {
		sakuraScore: sakura.score,
		sakuraDiffDays,
		sakuraPhaseIdx: Math.max(0, SAKURA_PHASES.indexOf(sakura.phase)),
		momijiScore: momiji.score,
		momijiDiffDays,
		momijiPhaseIdx: Math.max(0, MOMIJI_PHASES.indexOf(momiji.phase))
	};
}

async function fetchWeatherDays(dates: string[]): Promise<{
	days: WeatherDayCacheEntry[];
	cached: boolean;
}> {
	if (dates.length === 0) return { days: [], cached: false };

	const firstDate = parseISODate(dates[0]);
	const lastDate = parseISODate(dates[dates.length - 1]);
	if (!firstDate || !lastDate) return { days: [], cached: false };

	const cacheKey = `japantrip:weather:v2:${dates[0]}:${dates[dates.length - 1]}`;
	const memKey = `climate:${dates[0]}:${dates[dates.length - 1]}`;

	const memHit = getMemoryCache<WeatherDayCacheEntry[]>(memKey);
	if (memHit && memHit[0]?.s !== 'normals') {
		return { days: memHit, cached: true };
	}

	const redisHit = await getRedisCache<WeatherDayCacheEntry[]>(cacheKey);
	if (redisHit && redisHit[0]?.s !== 'normals') {
		setMemoryCache(memKey, redisHit, 3600);
		return { days: redisHit, cached: true };
	}

	const now = new Date();
	const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
	const maxForecastMs = todayUtc + 14 * 86_400_000;

	const useForecast =
		firstDate.getTime() >= todayUtc - 86_400_000 && lastDate.getTime() <= maxForecastMs;

	const lats = JAPAN_STATIONS.map((s) => s.lat.toFixed(2)).join(',');
	const lngs = JAPAN_STATIONS.map((s) => s.lng.toFixed(2)).join(',');

	let resultDays: WeatherDayCacheEntry[] = [];

	if (useForecast) {
		const params = new URLSearchParams({
			latitude: lats,
			longitude: lngs,
			start_date: dates[0],
			end_date: dates[dates.length - 1],
			daily:
				'temperature_2m_mean,temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum',
			hourly: 'snow_depth',
			timezone: 'Asia/Tokyo'
		});

		const weatherRes = await fetch(
			`https://api.open-meteo.com/v1/forecast?${params.toString()}`,
			{ signal: AbortSignal.timeout(8000) }
		).catch(() => null);

		const raw = weatherRes?.ok
			? ((await weatherRes.json()) as OpenMeteoResponse[] | OpenMeteoResponse)
			: null;
		const list = raw ? (Array.isArray(raw) ? raw : [raw]) : null;
		const hasWeather = Boolean(list && list.length === JAPAN_STATIONS.length);
		const stationSnowMaps = list
			? list.map((entry) => computeDailySnowDepthCm(entry.hourly))
			: [];

		resultDays = dates.map((tripDate, idx) => ({
			d: tripDate,
			s: hasWeather ? 'forecast' : 'normals',
			y: firstDate.getUTCFullYear(),
			w: JAPAN_STATIONS.map((_, sIdx) => {
				const daily = list?.[sIdx]?.daily;
				const tIdx = daily?.time?.indexOf(tripDate) ?? idx;
				const safeIdx = tIdx >= 0 ? tIdx : Math.min(idx, (daily?.time?.length ?? 1) - 1);

				const tempMean = daily?.temperature_2m_mean?.[safeIdx] ?? 0;
				const tempMin = daily?.temperature_2m_min?.[safeIdx] ?? tempMean;
				const tempMax = daily?.temperature_2m_max?.[safeIdx] ?? tempMean;
				const precip = daily?.precipitation_sum?.[safeIdx] ?? 0;
				const depthCm = stationSnowMaps[sIdx]?.get(tripDate);
				const snow = depthCm !== undefined ? depthCm : (daily?.snowfall_sum?.[safeIdx] ?? 0);

				return [
					Math.round(tempMean * 10) / 10,
					Math.round(tempMin * 10) / 10,
					Math.round(tempMax * 10) / 10,
					Math.round(precip * 10) / 10,
					Math.round(snow * 10) / 10
				];
			})
		}));
	} else {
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
			const yStart = shiftDateToYear(dates[0], targetStartYear);
			const yEnd = shiftDateToYear(dates[dates.length - 1], targetEndYear);

			const params = new URLSearchParams({
				latitude: lats,
				longitude: lngs,
				start_date: yStart,
				end_date: yEnd,
				daily: 'temperature_2m_mean,temperature_2m_max,temperature_2m_min,precipitation_sum',
				hourly: 'snow_depth',
				timezone: 'Asia/Tokyo'
			});

			try {
				const res = await fetch(
					`https://archive-api.open-meteo.com/v1/archive?${params.toString()}`,
					{ signal: AbortSignal.timeout(8000) }
				);
				if (!res.ok) {
					if (res.status === 429 && yearsFetched > 0) break;
					continue;
				}

				const raw = (await res.json()) as OpenMeteoResponse[] | OpenMeteoResponse;
				const list = Array.isArray(raw) ? raw : [raw];
				if (list.length !== JAPAN_STATIONS.length) continue;

				yearsFetched += 1;

				list.forEach((entry, sIdx) => {
					const daily = entry.daily;
					if (!daily?.time) return;
					const snowByDay = computeDailySnowDepthCm(entry.hourly);
					const map = stationDayMaps[sIdx];

					for (let i = 0; i < daily.time.length; i++) {
						const tMean = daily.temperature_2m_mean?.[i];
						if (tMean === null || tMean === undefined) continue;
						const dateStr = daily.time[i];
						const tMax = daily.temperature_2m_max?.[i] ?? tMean + 3;
						const snowCm = snowByDay.get(dateStr) ?? 0;

						const mmdd = dateStr.slice(5);
						const cur = map.get(mmdd) ?? {
							mean: 0,
							min: 0,
							max: 0,
							precip: 0,
							snowSamples: [],
							count: 0
						};
						cur.mean += tMean;
						cur.min += daily.temperature_2m_min?.[i] ?? tMean;
						cur.max += tMax;
						cur.precip += daily.precipitation_sum?.[i] ?? 0;
						cur.snowSamples.push(snowCm);
						cur.count += 1;
						map.set(mmdd, cur);
					}
				});
			} catch {
				if (yearsFetched > 0) break;
			}
		}

		resultDays = dates.map((tripDate) => {
			const mmdd = tripDate.slice(5) === '02-29' ? '02-28' : tripDate.slice(5);
			return {
				d: tripDate,
				s: yearsFetched > 0 ? 'archive-10y' : 'normals',
				y: endArchiveYear,
				w: JAPAN_STATIONS.map((_, sIdx) => {
					const agg = stationDayMaps[sIdx]?.get(mmdd);
					const n = agg?.count || 1;
					const tempMean = agg ? agg.mean / n : 0;
					const tempMin = agg ? agg.min / n : 0;
					const tempMax = agg ? agg.max / n : 0;
					const precip = agg ? agg.precip / n : 0;
					const snow = agg ? median(agg.snowSamples) : 0;
					return [
						Math.round(tempMean * 10) / 10,
						Math.round(tempMin * 10) / 10,
						Math.round(tempMax * 10) / 10,
						Math.round(precip * 10) / 10,
						Math.round(snow * 10) / 10
					];
				})
			};
		});
	}

	if (resultDays.length > 0 && resultDays[0]?.s !== 'normals') {
		const ttl = resultDays[0].s === 'forecast' ? 60 * 60 * 3 : 60 * 60 * 24 * 30;
		setMemoryCache(memKey, resultDays, 3600);
		await setRedisCache(cacheKey, resultDays, ttl);
	}

	return { days: resultDays, cached: false };
}

/**
 * Fetch compact climate + official phenology + tourism series.
 * Weather & official datasets are cached independently so changing trip dates never
 * re-scrapes JMA/e-Stat, and the wire payload omits all static station/prefecture duplication.
 */
export async function fetchCompactClimateSeries(
	dates: string[]
): Promise<CompactClimateResponse> {
	const [weather, official] = await Promise.all([
		fetchWeatherDays(dates),
		fetchOfficialJapanDatasets()
	]);

	const tourismByMonth: Record<string, Record<string, number>> = {};
	const neededMonths = new Set(dates.map((d) => d.slice(5, 7)));
	for (const month of neededMonths) {
		const monthMap: Record<string, number> = {};
		for (const [pref, mMap] of Object.entries(official.guestNightsByPrefectureMonth)) {
			if (mMap[month] !== undefined) {
				monthMap[pref] = mMap[month];
			}
		}
		tourismByMonth[month] = monthMap;
	}

	const days: CompactClimateDay[] = weather.days.map((wDay) => {
		const tuples: CompactStationTuple[] = JAPAN_STATIONS.map((st, idx) => {
			const w = wDay.w[idx] ?? [0, 0, 0, 0, 0];
			const phen = buildPhenologyForStation(st, wDay.d, official.phenologyByStationId);
			return [
				w[0],
				w[1],
				w[2],
				w[3],
				w[4],
				phen.sakuraScore,
				phen.sakuraDiffDays,
				phen.sakuraPhaseIdx,
				phen.momijiScore,
				phen.momijiDiffDays,
				phen.momijiPhaseIdx
			];
		});
		return {
			d: wDay.d,
			s: wDay.s,
			y: wDay.y,
			v: tuples
		};
	});

	return {
		cached: weather.cached,
		days,
		tourismByMonth
	};
}
