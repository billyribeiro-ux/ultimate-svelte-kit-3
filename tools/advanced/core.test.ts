import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { Queue, type Result } from '../../advanced/relay/src/lib/server/queue.ts';
import { assess, signTail } from '../../advanced/beacon/src/lib/policy.ts';

const submit = { type: 'enqueue', key: 'manifest', task: 'export' } as const;
const take = { type: 'claim', worker: 'North' } as const;
const advance = { type: 'advance' } as const;
const memory = () => new Queue(':memory:');

test(
	'two Node processes race for one durable grant, then reopen after exit',
	{ timeout: 15000 },
	async (t) => {
		const dir = mkdtempSync(join(tmpdir(), 'relay-'));
		t.after(() => rmSync(dir, { force: true, recursive: true }));
		const file = join(dir, 'race.db');
		const seed = new Queue(file);
		seed.run(submit);
		seed.close();
		const workers = ['North', 'South'].map((worker) =>
			fork(new URL('./competitor.ts', import.meta.url), [file, worker])
		);
		t.after(() =>
			workers.forEach((child) => {
				if (child.exitCode === null) child.kill();
			})
		);
		const exits = workers.map((child) => once(child, 'exit'));
		for (const [ready] of await Promise.all(workers.map((child) => once(child, 'message'))))
			assert.equal(ready, 'ready');
		const results = workers.map((child) => once(child, 'message'));
		for (const child of workers) child.send('go');
		assert.equal((await Promise.all(results)).filter(([msg]) => (msg as Result).ok).length, 1);
		for (const [status] of await Promise.all(exits)) assert.equal(status, 0);
		const q = new Queue(file);
		assert.equal(q.snapshot().leases.length, 1);
		q.run(advance);
		q.run(take);
		assert.equal(q.run({ type: 'complete', token: 1 }).ok, false);
		assert.equal(q.run({ type: 'complete', token: 2 }).ok, true);
		assert.equal(q.run({ type: 'complete', token: 2 }).ok, false);
		assert.equal(q.snapshot().receipts, 1);
		q.close();
	}
);

test('receipt insertion rolls back if journal append fails', (t) => {
	const dir = mkdtempSync(join(tmpdir(), 'relay-fault-'));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	const path = join(dir, 'fault.db');
	const q = new Queue(path);
	q.run(submit);
	q.run(take);
	const before = q.snapshot();
	const db = new DatabaseSync(path);
	db.exec(
		"CREATE TRIGGER fault BEFORE INSERT ON journal BEGIN SELECT RAISE(ABORT,'injected failure'); END"
	);
	assert.throws(() => q.run({ type: 'complete', token: 1 }), /injected failure/);
	assert.deepEqual(q.snapshot(), before);
	db.exec('DROP TRIGGER fault');
	db.close();
	assert.equal(q.run({ type: 'complete', token: 1 }).ok, true);
	q.close();
});

test('request keys bind payloads, retries back off, poison work terminates', () => {
	const q = memory();
	q.run(submit);
	assert.equal(q.run(submit).ok, true);
	assert.equal(q.run({ ...submit, task: 'other' }).ok, false);
	assert.equal(q.snapshot().jobs.length, 1);
	for (let token = 1; token <= 3; token++) {
		assert.equal(q.run(take).ok, true);
		q.run({ type: 'fail', token });
		for (let i = 0; i < 2 ** (token - 1); i++) {
			assert.equal(q.run(take).ok, false);
			q.run(advance);
		}
	}
	assert.equal(q.snapshot().jobs[0]?.state, 'dead');
	assert.equal(q.run(take).ok, false);
	q.close();
});

test('3,000 reproducible transitions conserve receipts and fence old leases', () => {
	let seed = 71429;
	const random = (n: number) => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) % n;
	const q = memory();
	let token = 0;
	let receipts = 0;
	for (let i = 0; i < 3000; i++) {
		const k = random(5);
		if (k === 0) q.run({ ...submit, key: String(random(60)) });
		else if (k === 1) token += Number(q.run(take).ok);
		else if (k === 2) q.run(advance);
		else {
			const lease = random(3) ? token : random(token + 1);
			const active = q.snapshot().jobs.some((j) => j.state === 'running' && j.token === lease);
			const result = q.run({ type: k === 3 ? 'fail' : 'complete', token: lease });
			assert.equal(result.ok, active, 'step ' + i);
			if (result.ok && k === 4) receipts++;
		}
		const snapshot = q.snapshot();
		assert.equal(snapshot.receipts, receipts);
		assert.equal(snapshot.jobs.filter((j) => j.state === 'done').length, receipts);
		assert(
			snapshot.jobs.every((j) => j.tries <= 3 && (j.token !== null) === (j.state === 'running'))
		);
	}
	assert(receipts > 0);
	q.close();
});

const history = readFileSync('audit/incident.ndjson', 'utf8');
const healthy = history
	.trim()
	.split('\n')
	.map((line) => JSON.stringify({ ...JSON.parse(line), visibleP95ms: 100 }))
	.join('\n');
function trial(wins: number, balanced = true) {
	return Array.from({ length: 20 }, (_, i) =>
		JSON.stringify({
			id: 'block-' + i,
			first: balanced && i % 2 ? 'control' : 'candidate',
			errors: 0,
			consistent: true,
			control: Array(20).fill(100),
			candidate: Array(20).fill(i < wins ? 149 : 150)
		})
	).join('\n');
}

test('real rehearsal stops despite eliminating all unchanged reads', () => {
	const result = assess(history, trial(20));
	assert.equal(result.verdict, 'Stop');
	assert.equal(result.reasons.length, 3);
	assert.deepEqual(
		result.rows.map((row) => row.fullReads),
		[24, 0, 24, 0]
	);
});
test('fail closed on missing, malformed, repeated and impossible evidence', () => {
	for (const input of [
		'',
		'null',
		history.repeat(2),
		history.replace('baseline', 'rollback'),
		history.replace('24', '-1'),
		history.replace('24', '"24"')
	])
		assert.throws(() => assess(input));
	assert.throws(() => assess(healthy, trial(20).replace('block-1', 'block-0')));
	assert.throws(() => assess(healthy, trial(20).replace('100,100', '100')));
	assert.equal(
		assess(
			healthy.replace('"snapshots":24,"fullReads":24', '"snapshots":0,"fullReads":0'),
			trial(20)
		).verdict,
		'Stop'
	);
	assert.equal(
		assess(healthy.replace('"editReadbacks":2', '"editReadbacks":1'), trial(20)).verdict,
		'Stop'
	);
	assert.equal(
		assess(healthy, trial(20).replace('"consistent":true', '"consistent":false')).verdict,
		'Stop'
	);
});
test('predeclared sign test counts independent pairs and treats ties conservatively', () => {
	assert.equal(signTail(3, 2), 0.5);
	assert.equal(assess(healthy).verdict, 'Hold');
	assert.equal(assess(healthy, trial(20, false)).verdict, 'Hold');
	assert.equal(assess(healthy, trial(14)).verdict, 'Hold');
	assert.equal(assess(healthy, trial(15)).verdict, 'Review');
	assert.equal(assess(healthy, trial(15)).tail, 21700 / 1048576);
});

test('recorded pairs are balanced and cannot erase a prior stop', () => {
	const trial = readFileSync('audit/paired.ndjson', 'utf8');
	const result = assess(history, trial);
	assert.equal(result.pairs, 20);
	assert.equal(result.wins, 18);
	assert.equal(result.tail, 211 / 1048576);
	assert.equal(result.verdict, 'Stop');
	assert.equal(assess(healthy, trial).verdict, 'Review');
});
