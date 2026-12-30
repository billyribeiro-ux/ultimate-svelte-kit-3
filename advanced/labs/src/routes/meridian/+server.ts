import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

// Synthetic server fixtures only. The URL selects a scenario, never an identity or permission.
const signals = [
	{ version: 1, change: 'presence', member: true },
	{ version: 1, change: 'presence', member: true },
	{ version: 2, change: 'presence', member: true },
	{ version: 2, change: 'document', member: true },
	{ version: 2, change: 'presence', member: false },
	{ version: 3, change: 'document', member: true }
] as const;

export const GET: RequestHandler = ({ url }) => {
	const enabled = url.searchParams.get('reuse') === 'on';
	const versions: number[] = [];
	let reads = 0;
	let cached: number | undefined;
	for (const signal of signals) {
		if (!signal.member) break;
		if (!enabled || signal.change === 'document' || cached !== signal.version) {
			cached = signal.version;
			reads++;
		}
		versions.push(cached);
	}
	return json({ reads, versions }, { headers: { 'cache-control': 'private, no-store' } });
};
