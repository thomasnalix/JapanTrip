import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { AuthorSchema } from '$lib/schemas';

export const _AUTHOR_COOKIE_NAME = 'japantrip_author';

export const POST: RequestHandler = async ({ request, cookies }) => {
	const body = (await request.json().catch(() => null)) as { author?: unknown } | null;
	const parsed = AuthorSchema.safeParse(body?.author);
	if (!parsed.success) {
		return json({ error: 'Auteur invalide' }, { status: 400 });
	}

	cookies.set(_AUTHOR_COOKIE_NAME, parsed.data, {
		path: '/',
		maxAge: 60 * 60 * 24 * 365,
		sameSite: 'lax',
		httpOnly: true
	});

	return json({ author: parsed.data });
};

export const DELETE: RequestHandler = async ({ cookies }) => {
	cookies.delete(_AUTHOR_COOKIE_NAME, { path: '/' });
	return json({ ok: true });
};
