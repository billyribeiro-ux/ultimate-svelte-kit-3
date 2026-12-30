import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { assess } from '../lib/policy.ts';
import history from '../../../../audit/incident.ndjson?raw';
import trial from '../../../../audit/paired.ndjson?raw';

export const load = (() => ({
	history,
	trial,
	report: assess(history, trial)
})) satisfies PageServerLoad;

export const actions = {
	default: async ({ request }) => {
		const data = await request.formData();
		const records = data.get('history');
		const trial = data.get('trial');
		if (typeof records !== 'string' || typeof trial !== 'string')
			return fail(400, { issue: 'Expected two text fields.' });
		try {
			return { report: assess(records, trial), history: records, trial };
		} catch (error) {
			return fail(422, { issue: error instanceof Error ? error.message : 'Invalid trial.' });
		}
	}
} satisfies Actions;
