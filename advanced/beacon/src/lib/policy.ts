const phases = ['baseline', 'canary', 'rollback', 'rollout'] as const;
type Phase = (typeof phases)[number];
type Row = {
	label: Phase;
	events: number;
	snapshots: number;
	fullReads: number;
	editReadbacks: number;
	visibleP95ms: number;
	snapshotP95ms: number;
	errors: number;
};
export const policy = { ceiling: 750, margin: 50, minimumPairs: 20, minimumSamples: 20 } as const;

function requireValue(test: unknown, issue: string): asserts test {
	if (!test) throw new Error(issue);
}
function record(value: unknown): asserts value is Record<string, unknown> {
	requireValue(
		value && typeof value === 'object' && !Array.isArray(value),
		'Expected one object per line.'
	);
}
function count(value: unknown) {
	requireValue(
		typeof value === 'number' && Number.isSafeInteger(value) && value >= 0,
		'Invalid count.'
	);
	return value;
}
function duration(value: unknown) {
	requireValue(
		typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 3_600_000,
		'Invalid duration.'
	);
	return value;
}
function lines(input: string): unknown[] {
	requireValue(input.length <= 48_000, 'Input exceeds the 48,000 character limit.');
	return input
		.trim()
		.split(/\r?\n/)
		.map((line, i) => {
			try {
				return JSON.parse(line) as unknown;
			} catch {
				throw new Error('Invalid JSON on line ' + (i + 1) + '.');
			}
		});
}
function phase(value: unknown, index: number): Row {
	record(value);
	const label = phases[index];
	requireValue(
		label && value.label === label,
		'Expected phase ' + label + ' at line ' + (index + 1) + '.'
	);
	const events = count(value.events);
	const snapshots = count(value.snapshots);
	const fullReads = count(value.fullReads);
	requireValue(events > 0 && fullReads <= snapshots, 'Impossible event or read counts.');
	return {
		label,
		events,
		snapshots,
		fullReads,
		editReadbacks: count(value.editReadbacks),
		errors: count(value.errors),
		visibleP95ms: duration(value.visibleP95ms),
		snapshotP95ms: duration(value.snapshotP95ms)
	};
}
function p95(values: unknown) {
	requireValue(
		Array.isArray(values) && values.length >= policy.minimumSamples,
		'Each arm needs at least 20 observations.'
	);
	const sorted = values.map(duration).sort((a, b) => a - b);
	return sorted[Math.ceil(sorted.length * 0.95) - 1]!;
}

/** One independent block contributes one vote, regardless of its request count. */
export function signTail(total: number, wins: number) {
	requireValue(
		Number.isInteger(total) &&
			total >= 0 &&
			total <= 64 &&
			Number.isInteger(wins) &&
			wins >= 0 &&
			wins <= total,
		'Invalid sign counts.'
	);
	let mass = 1n;
	let tail = 0n;
	for (let i = 0; i <= total; i++) {
		if (i >= wins) tail += mass;
		mass = (mass * BigInt(total - i)) / BigInt(i + 1);
	}
	return Number(tail) / 2 ** total;
}

export function assess(history: string, trial = '') {
	const input = lines(history);
	requireValue(input.length === 4, 'Provide the four phases in execution order.');
	const rows = input.map(phase);
	const stops: string[] = [];
	const holds: string[] = [];
	for (const [i, row] of rows.entries()) {
		if (
			row.errors ||
			row.editReadbacks < 2 ||
			row.snapshots < 2 * row.events ||
			row.fullReads !== (i % 2 ? 0 : row.snapshots)
		)
			stops.push(row.label + ' failed the read, error or freshness guard.');
		if (row.events !== rows[0]!.events) holds.push('Phase workloads differ.');
		if (row.visibleP95ms > policy.ceiling)
			stops.push(row.label + ' exceeded the visible latency budget.');
	}
	let wins = 0;
	let controlFirst = 0;
	const seen = new Set<string>();
	const pairs = trial.trim() ? lines(trial) : [];
	requireValue(pairs.length <= 64, 'Provide at most 64 pairs.');
	for (const pair of pairs) {
		record(pair);
		requireValue(
			typeof pair.id === 'string' && pair.id.trim() && !seen.has(pair.id),
			'Expected a unique block ID.'
		);
		seen.add(pair.id);
		requireValue(
			pair.first === 'control' || pair.first === 'candidate',
			'Missing execution order.'
		);
		if (pair.first === 'control') controlFirst++;
		requireValue(
			Array.isArray(pair.control) &&
				Array.isArray(pair.candidate) &&
				pair.control.length === pair.candidate.length,
			'Match each block by observation count.'
		);
		const control = p95(pair.control);
		const candidate = p95(pair.candidate);
		if (count(pair.errors) || pair.consistent !== true)
			stops.push('A pair reported errors or inconsistent results.');
		if (Math.max(candidate, control) > policy.ceiling)
			stops.push('A paired window exceeded the budget.');
		if (candidate - control < policy.margin) wins++;
	}
	const tail = signTail(pairs.length, wins);
	if (pairs.length < policy.minimumPairs)
		holds.push('Collect at least 20 independent paired blocks.');
	else {
		if (Math.abs(2 * controlFirst - pairs.length) > 1)
			holds.push('Balance control-first and candidate-first blocks.');
		if (tail > 0.05) holds.push('Insufficient evidence for the latency margin.');
	}
	return {
		verdict: stops.length ? 'Stop' : holds.length ? 'Hold' : 'Review',
		reasons: [...new Set([...stops, ...holds])],
		rows,
		pairs: pairs.length,
		wins,
		tail
	};
}
