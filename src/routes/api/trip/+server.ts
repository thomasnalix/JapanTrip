import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { TripDataSchema, TripMutationSchema } from '$lib/schemas';
import {
	applyTripMutation,
	readTripData,
	readTripMeta,
	writeTripData
} from '$lib/server/storage';

export const GET: RequestHandler = async ({ url }) => {
	try {
		const clientVersionRaw = url.searchParams.get('v');
		const clientVersion = clientVersionRaw ? Number(clientVersionRaw) : NaN;

		if (Number.isInteger(clientVersion) && clientVersion > 0) {
			const { meta, matchedEnvKey } = await readTripMeta();
			if (meta.version === clientVersion) {
				return json(
					{ unchanged: true, version: meta.version, matchedEnvKey },
					{ headers: { 'Cache-Control': 'no-store' } }
				);
			}
		}

		const result = await readTripData();
		return json(result, {
			headers: { 'Cache-Control': 'no-store' }
		});
	} catch (err) {
		const message = err instanceof Error ? err.message : 'Erreur Upstash Redis.';
		return json({ error: message }, { status: 503 });
	}
};

export const PATCH: RequestHandler = async ({ request }) => {
	try {
		const body = await request.json();
		const parsed = TripMutationSchema.safeParse(body);
		if (!parsed.success) {
			return json(
				{ error: 'Données invalides', details: parsed.error.flatten() },
				{ status: 400 }
			);
		}
		const result = await applyTripMutation(parsed.data);
		return json(result, { headers: { 'Cache-Control': 'no-store' } });
	} catch (err) {
		const message = err instanceof Error ? err.message : 'Erreur de sauvegarde Redis.';
		return json({ error: message }, { status: 503 });
	}
};

export const PUT: RequestHandler = async ({ request }) => {
	try {
		const body = await request.json();
		const parsed = TripDataSchema.safeParse(body);
		if (!parsed.success) {
			return json(
				{ error: 'Schéma TripData invalide', details: parsed.error.flatten() },
				{ status: 400 }
			);
		}
		const result = await writeTripData(parsed.data);
		return json(result, { headers: { 'Cache-Control': 'no-store' } });
	} catch (err) {
		const message = err instanceof Error ? err.message : 'Erreur de sauvegarde Redis.';
		return json({ error: message }, { status: 503 });
	}
};
