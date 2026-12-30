import { fail } from '@sveltejs/kit';
import type { Actions } from './$types';

// The lab runs in one process. A shared database constraint replaces this map in Halfpast.
const winners = new Map<string, string>();

export const actions = {
	default: async ({ request }) => {
		const form = await request.formData();
		const slot = form.get('slot');
		const attempt = form.get('attempt');
		if (typeof slot !== 'string' || !slot || typeof attempt !== 'string' || !attempt)
			return fail(400, { result: 'Invalid' });
		const winner = winners.get(slot);
		if (winner === attempt) return { result: 'Already booked' };
		if (winner) return fail(409, { result: 'Occupied' });
		winners.set(slot, attempt);
		return { result: 'Booked' };
	}
} satisfies Actions;
