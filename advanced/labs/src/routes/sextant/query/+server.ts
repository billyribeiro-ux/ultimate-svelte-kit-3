import { text } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url }) => {
	const q = url.searchParams.get('q');
	return q ? text(q) : text('Missing filter', { status: 400 });
};
