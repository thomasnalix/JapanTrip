import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readPhotoBinary } from '$lib/server/storage';

export const GET: RequestHandler = async ({ params }) => {
	const photo = await readPhotoBinary(params.id);
	if (!photo) {
		throw error(404, 'Photo introuvable');
	}

	return new Response(new Uint8Array(photo.buffer), {
		headers: {
			'Content-Type': photo.contentType,
			'Cache-Control': 'public, max-age=31536000, immutable'
		}
	});
};
