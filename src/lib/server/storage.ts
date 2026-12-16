import crypto from 'node:crypto';
import { env as privateEnv } from '$env/dynamic/private';
import { Redis } from '@upstash/redis';
import {
	ActivitySchema,
	createDefaultTripData,
	TripDataSchema,
	TripMetaSchema,
	TripStepSchema,
	type Activity,
	type TripData,
	type TripMeta,
	type TripMutation,
	type TripStep
} from '$lib/schemas';
import { z } from 'zod';

const LEGACY_TRIP_KEY = 'japantrip:data:v1';
const META_KEY = 'japantrip:v2:meta';
const ACTIVITIES_KEY = 'japantrip:v2:activities';
const STEPS_KEY = 'japantrip:v2:steps';
const PHOTO_KEY_PREFIX = 'japantrip:v2:photo:';
const PHOTO_URL_PREFIX = '/api/photos/';

interface RedisCredentials {
	url: string;
	token: string;
	matchedEnvKey: string;
}

function getMergedEnv(): Record<string, string | undefined> {
	return { ...process.env, ...privateEnv };
}

/**
 * Resolve Upstash / Vercel KV REST credentials regardless of prefix
 * (e.g. UPSTASH_REDIS_REST_URL, KV_REST_API_URL, japantrip_KV_REST_API_URL).
 */
function findRedisCredentials(): RedisCredentials | null {
	const env = getMergedEnv();

	const directPairs: [string, string][] = [
		['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'],
		['KV_REST_API_URL', 'KV_REST_API_TOKEN']
	];

	for (const [urlKey, tokenKey] of directPairs) {
		const url = env[urlKey];
		const token = env[tokenKey];
		if (url && token) {
			return { url, token, matchedEnvKey: urlKey };
		}
	}

	for (const [key, value] of Object.entries(env)) {
		if (!value || !value.startsWith('https://')) continue;
		const upper = key.toUpperCase();

		if (upper.endsWith('_KV_REST_API_URL')) {
			const prefix = key.slice(0, key.length - '_KV_REST_API_URL'.length);
			const token =
				env[`${prefix}_KV_REST_API_TOKEN`] || env[`${prefix}_kv_rest_api_token`];
			if (token) return { url: value, token, matchedEnvKey: key };
		}

		if (upper.endsWith('_UPSTASH_REDIS_REST_URL')) {
			const prefix = key.slice(0, key.length - '_UPSTASH_REDIS_REST_URL'.length);
			const token = env[`${prefix}_UPSTASH_REDIS_REST_TOKEN`];
			if (token) return { url: value, token, matchedEnvKey: key };
		}

		if (upper.endsWith('_REDIS_REST_URL') || upper.endsWith('_REST_API_URL')) {
			const tokenKey = key.replace(/URL$/i, 'TOKEN');
			const token = env[tokenKey];
			if (token) return { url: value, token, matchedEnvKey: key };
		}
	}

	for (const [key, value] of Object.entries(env)) {
		if (!value || (!value.startsWith('rediss://') && !value.startsWith('redis://'))) {
			continue;
		}
		try {
			const parsed = new URL(value);
			if (parsed.hostname.endsWith('.upstash.io') && parsed.password) {
				return {
					url: `https://${parsed.hostname}`,
					token: decodeURIComponent(parsed.password),
					matchedEnvKey: key
				};
			}
		} catch {
			// Ignore malformed URL
		}
	}

	return null;
}

function getRedis(): { client: Redis; matchedEnvKey: string } {
	const creds = findRedisCredentials();
	if (!creds) {
		throw new Error(
			'Variables Upstash Redis introuvables. En local, lancez `vercel env pull .env.local`.'
		);
	}
	return {
		client: new Redis({ url: creds.url, token: creds.token }),
		matchedEnvKey: creds.matchedEnvKey
	};
}

function extractPhotoId(photoRef: string): string | null {
	if (!photoRef.startsWith(PHOTO_URL_PREFIX)) return null;
	const id = photoRef.slice(PHOTO_URL_PREFIX.length).split('?')[0];
	return /^[a-f0-9_-]{8,64}$/i.test(id) ? id : null;
}

/**
 * Offload inline `data:image/...` URIs into dedicated Redis keys so the main
 * activities list stays tiny and each photo can be HTTP-cached immutably.
 */
async function offloadInlinePhotos(
	client: Redis,
	activities: Activity[]
): Promise<Activity[]> {
	const toWrite: { key: string; dataUri: string }[] = [];

	const cleaned = activities.map((act) => {
		let changed = false;
		const nextPhotos = act.photos.map((photo) => {
			if (!photo.startsWith('data:image/')) return photo;
			const hash = crypto.createHash('sha1').update(photo).digest('hex').slice(0, 20);
			toWrite.push({ key: `${PHOTO_KEY_PREFIX}${hash}`, dataUri: photo });
			changed = true;
			return `${PHOTO_URL_PREFIX}${hash}`;
		});
		return changed ? { ...act, photos: nextPhotos } : act;
	});

	if (toWrite.length > 0) {
		const pipe = client.pipeline();
		for (const item of toWrite) {
			pipe.set(item.key, item.dataUri);
		}
		await pipe.exec();
	}

	return cleaned;
}

async function cleanupOrphanPhotos(
	client: Redis,
	previousActivities: Activity[],
	nextActivities: Activity[]
): Promise<void> {
	const keptIds = new Set<string>();
	for (const act of nextActivities) {
		for (const p of act.photos) {
			const id = extractPhotoId(p);
			if (id) keptIds.add(id);
		}
	}
	const removedKeys: string[] = [];
	for (const act of previousActivities) {
		for (const p of act.photos) {
			const id = extractPhotoId(p);
			if (id && !keptIds.has(id)) {
				removedKeys.push(`${PHOTO_KEY_PREFIX}${id}`);
			}
		}
	}
	if (removedKeys.length > 0) {
		await client.del(...removedKeys);
	}
}

async function ensureV2Migrated(
	client: Redis
): Promise<{ meta: TripMeta; activities?: Activity[]; steps?: TripStep[] }> {
	const rawMeta = await client.get<unknown>(META_KEY);
	if (rawMeta) {
		const parsed = TripMetaSchema.safeParse(rawMeta);
		if (parsed.success) {
			return { meta: parsed.data };
		}
	}

	// Auto-migrate from legacy single-blob key if present
	const legacyRaw = await client.get<unknown>(LEGACY_TRIP_KEY);
	const legacyParsed = legacyRaw ? TripDataSchema.safeParse(legacyRaw) : null;
	const base: TripData =
		legacyParsed && legacyParsed.success ? legacyParsed.data : createDefaultTripData();

	const activities = await offloadInlinePhotos(client, base.activities);
	const meta: TripMeta = {
		version: base.version,
		updatedAt: base.updatedAt,
		settings: base.settings
	};

	const pipe = client.pipeline();
	pipe.set(META_KEY, meta);
	pipe.set(ACTIVITIES_KEY, activities);
	pipe.set(STEPS_KEY, base.tripSteps);
	await pipe.exec();

	return { meta, activities, steps: base.tripSteps };
}

/** Tiny 1-GET check for client sync polling (~200 bytes). */
export async function readTripMeta(): Promise<{
	meta: TripMeta;
	matchedEnvKey: string;
}> {
	const { client, matchedEnvKey } = getRedis();
	const { meta } = await ensureV2Migrated(client);
	return { meta, matchedEnvKey };
}

export async function readTripData(): Promise<{
	data: TripData;
	matchedEnvKey: string;
}> {
	const { client, matchedEnvKey } = getRedis();
	const migrated = await ensureV2Migrated(client);

	if (migrated.activities && migrated.steps) {
		return {
			data: {
				version: migrated.meta.version,
				updatedAt: migrated.meta.updatedAt,
				settings: migrated.meta.settings,
				activities: migrated.activities,
				tripSteps: migrated.steps
			},
			matchedEnvKey
		};
	}

	const [rawActivities, rawSteps] = await client.mget<[unknown, unknown]>(
		ACTIVITIES_KEY,
		STEPS_KEY
	);

	const activities = z.array(ActivitySchema).catch([]).parse(rawActivities ?? []);
	const tripSteps = z.array(TripStepSchema).catch([]).parse(rawSteps ?? []);

	return {
		data: {
			version: migrated.meta.version,
			updatedAt: migrated.meta.updatedAt,
			settings: migrated.meta.settings,
			activities,
			tripSteps
		},
		matchedEnvKey
	};
}

export async function writeTripData(data: TripData): Promise<{
	data: TripData;
	matchedEnvKey: string;
}> {
	const { client, matchedEnvKey } = getRedis();
	const validated = TripDataSchema.parse({
		...data,
		updatedAt: new Date().toISOString()
	});
	const activities = await offloadInlinePhotos(client, validated.activities);
	const meta: TripMeta = {
		version: validated.version,
		updatedAt: validated.updatedAt,
		settings: validated.settings
	};

	const pipe = client.pipeline();
	pipe.set(META_KEY, meta);
	pipe.set(ACTIVITIES_KEY, activities);
	pipe.set(STEPS_KEY, validated.tripSteps);
	await pipe.exec();

	return {
		data: { ...validated, activities },
		matchedEnvKey
	};
}

/**
 * Granular mutation: reads & writes ONLY the modified sub-collection (activities, steps, or settings)
 * and commits atomically via a Redis pipeline, avoiding multi-MB rewrites.
 */
export async function applyTripMutation(mutation: TripMutation): Promise<{
	data: TripData;
	matchedEnvKey: string;
}> {
	const { client, matchedEnvKey } = getRedis();
	const { meta: currentMeta } = await ensureV2Migrated(client);
	const now = new Date().toISOString();
	const nextVersion = currentMeta.version + 1;

	switch (mutation.action) {
		case 'upsert_activity':
		case 'delete_activity': {
			const [rawActivities, rawSteps] = await client.mget<[unknown, unknown]>(
				ACTIVITIES_KEY,
				STEPS_KEY
			);
			const prevActivities = z.array(ActivitySchema).catch([]).parse(rawActivities ?? []);
			const tripSteps = z.array(TripStepSchema).catch([]).parse(rawSteps ?? []);

			let nextActivities: Activity[];
			if (mutation.action === 'upsert_activity') {
				const trimmed = {
					...mutation.activity,
					history: mutation.activity.history.slice(-15)
				};
				const [offloaded] = await offloadInlinePhotos(client, [trimmed]);
				const exists = prevActivities.some((a) => a.id === offloaded.id);
				nextActivities = exists
					? prevActivities.map((a) => (a.id === offloaded.id ? offloaded : a))
					: [offloaded, ...prevActivities];
			} else {
				nextActivities = prevActivities.filter((a) => a.id !== mutation.id);
			}

			const nextMeta: TripMeta = {
				...currentMeta,
				version: nextVersion,
				updatedAt: now
			};

			const pipe = client.pipeline();
			pipe.set(META_KEY, nextMeta);
			pipe.set(ACTIVITIES_KEY, nextActivities);
			await pipe.exec();

			await cleanupOrphanPhotos(client, prevActivities, nextActivities);

			return {
				data: {
					version: nextMeta.version,
					updatedAt: nextMeta.updatedAt,
					settings: nextMeta.settings,
					activities: nextActivities,
					tripSteps
				},
				matchedEnvKey
			};
		}

		case 'upsert_step':
		case 'delete_step': {
			const [rawActivities, rawSteps] = await client.mget<[unknown, unknown]>(
				ACTIVITIES_KEY,
				STEPS_KEY
			);
			const activities = z.array(ActivitySchema).catch([]).parse(rawActivities ?? []);
			const prevSteps = z.array(TripStepSchema).catch([]).parse(rawSteps ?? []);

			let nextSteps: TripStep[];
			if (mutation.action === 'upsert_step') {
				const exists = prevSteps.some((s) => s.id === mutation.step.id);
				nextSteps = (
					exists
						? prevSteps.map((s) => (s.id === mutation.step.id ? mutation.step : s))
						: [...prevSteps, mutation.step]
				).sort((a, b) => a.date.localeCompare(b.date));
			} else {
				nextSteps = prevSteps.filter((s) => s.id !== mutation.id);
			}

			const nextMeta: TripMeta = {
				...currentMeta,
				version: nextVersion,
				updatedAt: now
			};

			const pipe = client.pipeline();
			pipe.set(META_KEY, nextMeta);
			pipe.set(STEPS_KEY, nextSteps);
			await pipe.exec();

			return {
				data: {
					version: nextMeta.version,
					updatedAt: nextMeta.updatedAt,
					settings: nextMeta.settings,
					activities,
					tripSteps: nextSteps
				},
				matchedEnvKey
			};
		}

		case 'update_settings': {
			const [rawActivities, rawSteps] = await client.mget<[unknown, unknown]>(
				ACTIVITIES_KEY,
				STEPS_KEY
			);
			const activities = z.array(ActivitySchema).catch([]).parse(rawActivities ?? []);
			const tripSteps = z.array(TripStepSchema).catch([]).parse(rawSteps ?? []);

			const nextMeta: TripMeta = {
				version: nextVersion,
				updatedAt: now,
				settings: mutation.settings
			};
			await client.set(META_KEY, nextMeta);

			return {
				data: {
					version: nextMeta.version,
					updatedAt: nextMeta.updatedAt,
					settings: nextMeta.settings,
					activities,
					tripSteps
				},
				matchedEnvKey
			};
		}

		case 'replace_all': {
			const normalized = TripDataSchema.parse({
				...mutation.data,
				version: nextVersion,
				updatedAt: now
			});
			return writeTripData(normalized);
		}
	}
}

export async function readPhotoBinary(
	id: string
): Promise<{ buffer: Buffer; contentType: string } | null> {
	if (!/^[a-f0-9_-]{8,64}$/i.test(id)) return null;
	const { client } = getRedis();
	const dataUri = await client.get<string>(`${PHOTO_KEY_PREFIX}${id}`);
	if (!dataUri || typeof dataUri !== 'string') return null;

	const match = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(dataUri);
	if (!match) return null;

	return {
		contentType: match[1],
		buffer: Buffer.from(match[2], 'base64')
	};
}

/** Server in-memory LRU cache to avoid redundant Redis reads within a warm serverless instance. */
const memoryCache = new Map<string, { expiresAt: number; payload: unknown }>();

export function getMemoryCache<T>(key: string): T | null {
	const hit = memoryCache.get(key);
	if (hit && hit.expiresAt > Date.now()) {
		return hit.payload as T;
	}
	if (hit) memoryCache.delete(key);
	return null;
}

export function setMemoryCache(key: string, value: unknown, ttlSeconds: number): void {
	if (memoryCache.size > 200) {
		const firstKey = memoryCache.keys().next().value;
		if (firstKey) memoryCache.delete(firstKey);
	}
	memoryCache.set(key, {
		expiresAt: Date.now() + ttlSeconds * 1000,
		payload: value
	});
}

export function clearMemoryCacheByPrefix(prefix: string): void {
	for (const k of memoryCache.keys()) {
		if (k.startsWith(prefix)) {
			memoryCache.delete(k);
		}
	}
}

/** Cache climate/official datasets in Redis (with TTL). */
export async function getRedisCache<T>(key: string): Promise<T | null> {
	try {
		const { client } = getRedis();
		const hit = await client.get<T>(key);
		return hit ?? null;
	} catch {
		return null;
	}
}

export async function setRedisCache(
	key: string,
	value: unknown,
	ttlSeconds: number
): Promise<void> {
	try {
		const { client } = getRedis();
		await client.set(key, value, { ex: ttlSeconds });
	} catch {
		// Non-fatal cache write error
	}
}

export async function purgeRedisClimateCache(): Promise<number> {
	clearMemoryCacheByPrefix('climate:');
	clearMemoryCacheByPrefix('official:');
	const { client } = getRedis();
	const [legacyKeys, weatherKeys, officialKeys] = await Promise.all([
		client.keys('japantrip:climate:*'),
		client.keys('japantrip:weather:*'),
		client.keys('japantrip:official:*')
	]);
	const allKeys = [...new Set([...legacyKeys, ...weatherKeys, ...officialKeys])];
	if (allKeys.length > 0) {
		await client.del(...allKeys);
	}
	return allKeys.length;
}
