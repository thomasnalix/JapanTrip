import type { PageServerLoad } from './$types';
import { AuthorSchema, createDefaultTripData, type Author } from '$lib/schemas';
import { readTripData } from '$lib/server/storage';
import { _AUTHOR_COOKIE_NAME } from './api/author/+server';

export const load: PageServerLoad = async ({ cookies }) => {
	const authorCookie = cookies.get(_AUTHOR_COOKIE_NAME);
	const parsedAuthor = AuthorSchema.safeParse(authorCookie);
	const activeAuthor: Author | null = parsedAuthor.success ? parsedAuthor.data : null;

	try {
		const { data, matchedEnvKey } = await readTripData();
		return {
			tripData: data,
			tripLoaded: true,
			matchedEnvKey,
			syncError: null as string | null,
			activeAuthor
		};
	} catch (err) {
		const message = err instanceof Error ? err.message : 'Erreur Upstash Redis.';
		return {
			tripData: createDefaultTripData(),
			tripLoaded: false,
			matchedEnvKey: null as string | null,
			syncError: message,
			activeAuthor
		};
	}
};
