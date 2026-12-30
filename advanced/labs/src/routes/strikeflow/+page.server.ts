import { fail } from '@sveltejs/kit';
import type { Actions } from './$types';

export const actions = {
	join: async ({ request }) => {
		const values = (await request.formData()).getAll('email');
		const address = values[0];
		if (
			values.length !== 1 ||
			typeof address !== 'string' ||
			!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address.trim())
		) {
			return fail(422, { issue: 'Enter one email address.' });
		}
		// Only a validation exercise. No email is stored or sent.
		return { issue: null };
	}
} satisfies Actions;
