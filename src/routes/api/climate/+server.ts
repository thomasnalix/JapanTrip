import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getTripDays } from '$lib/japan-bounds';
import { fetchCompactClimateSeries } from '$lib/server/climate';
import { purgeRedisClimateCache } from '$lib/server/storage';

export const config = {
	maxDuration: 30
};

export const GET: RequestHandler = async ({ url }) => {
	const start = url.searchParams.get('start') ?? '2026-11-01';
	const end = url.searchParams.get('end') ?? '2026-11-22';

	const days = getTripDays(start, end);
	const payload = await fetchCompactClimateSeries(days);

	return json(payload, {
		headers: {
			'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
			Pragma: 'no-cache'
		}
	});
};

/** Purge all cached weather, climate & official datasets in Redis + server memory. */
export const DELETE: RequestHandler = async () => {
	try {
		const cleared = await purgeRedisClimateCache();
		return json(
			{ cleared },
			{ headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
		);
	} catch {
		return json({ error: 'Impossible de purger le cache Redis.' }, { status: 500 });
	}
};
