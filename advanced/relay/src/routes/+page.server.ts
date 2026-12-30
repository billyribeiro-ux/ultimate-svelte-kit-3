import { fail } from '@sveltejs/kit';
import { queue } from '../lib/server/instance.ts';
import type { Command } from '../lib/server/queue.ts';
import type { Actions, PageServerLoad } from './$types';

export const load = (({ depends, setHeaders }) => {
	depends('relay:queue');
	setHeaders({ 'cache-control': 'no-store' });
	return queue().snapshot();
}) satisfies PageServerLoad;

function parse(form: FormData): Command | null {
	const type = form.get('type');
	if (type === 'advance') return { type };
	if (type === 'claim') {
		const worker = form.get('worker');
		if (worker === 'North' || worker === 'South') return { type, worker };
	}
	if (type === 'complete' || type === 'fail') {
		const raw = form.get('token');
		if (typeof raw === 'string' && /^[1-9]\d*$/.test(raw) && Number.isSafeInteger(+raw))
			return { type, token: +raw };
	}
	if (type === 'enqueue') {
		const key = form.get('key');
		const task = form.get('task');
		if (
			typeof key === 'string' &&
			/^[\w-]{1,48}$/.test(key) &&
			typeof task === 'string' &&
			task.trim() &&
			task.length <= 80
		)
			return { type, key, task: task.trim() };
	}
	return null;
}

export const actions = {
	default: async ({ request }) => {
		const command = parse(await request.formData());
		if (!command) return fail(400, { ok: false, message: 'Check the task and request key.' });
		const result = queue().run(command);
		return result.ok ? result : fail(409, result);
	}
} satisfies Actions;
