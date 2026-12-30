/**
 * A production-build rehearsal on loopback. Each run gets isolated databases
 * and build trees, so the lab never reuses a developer's local.db or .env.
 */
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { randomInt } from 'node:crypto';
import { mkdtempSync, mkdirSync, existsSync, copyFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as wait } from 'node:timers/promises';
import { strict as assert } from 'node:assert';
import { chromium, expect, type Browser } from '@playwright/test';

const scratch = mkdtempSync(join(tmpdir(), 'svelte-incident-'));
const servers = new Set<ChildProcess>();
const secret = crypto.randomUUID();
type App = 'meridian' | 'sextant';
const origin = (app: App) => 'http://127.0.0.1:' + (app === 'meridian' ? 4281 : 4282);
function options(app: App) {
	const cwd = join(scratch, app);
	const url = new URL(origin(app));
	return {
		cwd,
		env: {
			...process.env,
			CI: 'true',
			DATABASE_URL: 'file:lab.db',
			PUBLIC_ORIGIN: url.origin,
			HOST: url.hostname,
			PORT: url.port,
			BETTER_AUTH_SECRET: secret,
			SEXTANT_INGEST_KEY: undefined,
			SEXTANT_INGEST_URL: undefined
		}
	};
}

function prepare(app: App) {
	const opts = options(app);
	const files = execFileSync(
		'git',
		['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', app],
		{ encoding: 'utf8' }
	);
	for (const file of files.split('\0').filter(Boolean)) {
		if (!existsSync(file)) continue;
		const path = join(scratch, file);
		mkdirSync(dirname(path), { recursive: true });
		copyFileSync(file, path);
	}
	const run = (...args: string[]) =>
		execFileSync('pnpm', args, { ...opts, encoding: 'utf8', maxBuffer: 16e6 });
	run('install', '--frozen-lockfile');
	if (app === 'sextant') run('exec', 'drizzle-kit', 'push', '--force');
	else run('run', 'db:migrate');
	const seed = run('run', 'db:seed');
	run('run', 'build');
	return seed;
}
async function start(app: App, settings: Record<string, string> = {}) {
	const opts = options(app);
	const server = spawn(process.execPath, ['build'], {
		...opts,
		env: { ...opts.env, ...settings },
		stdio: ['ignore', 'ignore', 'inherit']
	});
	servers.add(server);
	for (let i = 0; i < 100; i++) {
		if (server.exitCode !== null) throw new Error(app + ' failed to start');
		try {
			const res = await fetch(origin(app), { signal: AbortSignal.timeout(1000) });
			await res.body?.cancel();
			if (res.status < 500) return server;
		} catch {}
		await wait(100);
	}
	throw new Error(app + ' readiness timeout');
}
async function stop(server: ChildProcess) {
	if (server.exitCode === null && server.signalCode === null) {
		const ended = once(server, 'exit');
		server.kill('SIGTERM');
		const timer = setTimeout(() => server.kill('SIGKILL'), 5000);
		await ended;
		clearTimeout(timer);
	}
	servers.delete(server);
}

async function phase(
	browser: Browser,
	db: DatabaseSync,
	key: string,
	label: string,
	enabled: boolean,
	count = 12
) {
	// Begin every phase on the identical seed, including the same number of stops.
	const database = join(scratch, 'meridian', label + '.db');
	copyFileSync(join(scratch, 'meridian/lab.db'), database);
	const server = await start('meridian', {
		DATABASE_URL: 'file:' + database,
		LIVE_REUSE: enabled ? 'on' : 'off',
		SEXTANT_INGEST_KEY: key,
		SEXTANT_INGEST_URL: origin('sextant') + '/api/v1/ingest'
	});
	const latencies: number[] = [];
	const http: number[] = [];
	const errors: string[] = [];
	const open = async (user: string) => {
		const page = await browser.newPage({ baseURL: origin('meridian') });
		page.on('response', (r) => {
			if (r.status() >= 500) errors.push(String(r.status()));
		});
		page.on('pageerror', (e) => errors.push(e.message));
		const start = performance.now();
		await page.goto('/signin?redirectTo=/t/seediberia');
		await page.getByLabel('Email').fill(user + '@meridian.test');
		await page.getByLabel('Password').fill('meridian-demo-2026');
		await page.getByRole('button', { name: 'Sign in' }).click();
		await expect(page.getByText('Live', { exact: true })).toBeVisible({ timeout: 20000 });
		http.push(performance.now() - start);
		return page;
	};
	const ana = await open('ana'),
		ben = await open('ben');
	await expect(ana.getByRole('list', { name: 'here now' })).toContainText('Ben Okafor');
	const mark = db.prepare('select coalesce(max(id),0) id from span').get()!.id;
	const query = db.prepare(
		"select duration, status, attributes from span where id>? and service='meridian' and name='trip.snapshot' and json_extract(attributes,'$.change')='presence'"
	);
	for (let i = 0; i < count; i++) {
		const name = i % 2 ? 'Alfama' : 'Hotel Lisboa';
		const t = performance.now();
		await ben.getByRole('button', { name, exact: true }).click();
		await expect(ana.locator('article.stop', { hasText: name })).toContainText('Ben');
		latencies.push(performance.now() - t);
	}
	// A final positive observation proves the exporter actually delivered data.
	await expect
		.poll(() => query.all(mark).length, { timeout: 10000 })
		.toBeGreaterThanOrEqual(count * 2);
	const rows = query.all(mark);
	const reads = rows.filter((r) => {
		const attributes = JSON.parse(String(r.attributes)) as { read?: unknown };
		assert.equal(
			typeof attributes.read,
			'boolean',
			'Presence span must report whether it read the document'
		);
		return attributes.read === true;
	}).length;
	assert.equal(reads, enabled ? 0 : rows.length);
	assert.equal(rows.filter((r) => r.status !== 'ok').length, 0);
	// A zero-read optimisation that also swallowed edits would be a failed release.
	// Measure the edit separately, outside the presence-only window.
	const editMark = db.prepare('select max(id) id from span').get()!.id;
	await ben.getByRole('button', { name: 'Add a stop' }).first().click();
	const dialog = ben.getByRole('dialog');
	await dialog.getByPlaceholder('Search a place').pressSequentially('Faro');
	await ben.getByRole('option', { name: 'Faro' }).click();
	await dialog.getByRole('button', { name: 'Save stop' }).click();
	await expect(ben.getByText('Stop added')).toBeVisible();
	await expect(ana.getByRole('button', { name: 'Faro', exact: true })).toBeVisible({
		timeout: 15000
	});
	const edits = db.prepare(
		"select count(*) n from span where id>? and service='meridian' and name='trip.snapshot' and status='ok' and json_extract(attributes,'$.change')='document' and json_extract(attributes,'$.read')=1"
	);
	await expect
		.poll(() => Number(edits.get(editMark)!.n), { timeout: 10000 })
		.toBeGreaterThanOrEqual(2);
	assert.deepEqual(errors, []);
	const p95 = (xs: number[]) =>
		Number(xs.toSorted((a, b) => a - b)[Math.ceil(xs.length * 0.95) - 1].toFixed(2));
	const rss = Number(
		execFileSync('ps', ['-o', 'rss=', '-p', String(server.pid)], { encoding: 'utf8' }).trim()
	);
	const report = {
		label,
		events: count,
		snapshots: rows.length,
		fullReads: reads,
		editReadbacks: Number(edits.get(editMark)!.n),
		snapshotP95ms: p95(rows.map((r) => Number(r.duration))),
		visibleP95ms: p95(latencies),
		loginToLiveMs: http.map(Math.round),
		rssKiB: rss,
		errors: errors.length
	};

	await Promise.all([ana.close(), ben.close()]);
	await stop(server);
	return { report, samples: latencies.map((value) => Number(value.toFixed(2))) };
}

let browser: Browser | undefined;
let db: DatabaseSync | undefined;
try {
	const paired = process.argv.includes('--paired');
	const size = process.argv.includes('--pilot') ? 2 : 20;
	console.error('Building isolated copies of Sextant and Meridian');
	const seed = prepare('sextant');
	const key = /api key\s+(\S+)/.exec(seed)?.[1];
	assert(key, 'Expected a seed ingest key');
	prepare('meridian');
	await start('sextant');
	db = new DatabaseSync(join(scratch, 'sextant/lab.db'), { readOnly: true });
	browser = await chromium.launch();
	if (paired) {
		// Shuffle an exactly balanced order before the trial. Never stop early on a good p-value.
		const order = Array.from({ length: size }, (_, i) => i < size / 2);
		for (let i = order.length - 1; i > 0; i--) {
			const j = randomInt(i + 1);
			[order[i], order[j]] = [order[j]!, order[i]!];
		}
		for (const [i, candidateFirst] of order.entries()) {
			const id = 'block-' + (i + 1);
			const first = await phase(browser, db, key, id + '-first', candidateFirst, 20);
			const second = await phase(browser, db, key, id + '-second', !candidateFirst, 20);
			// A failed read, edit, delivery or browser assertion aborts the run before emission.
			const [control, candidate] = candidateFirst ? [second, first] : [first, second];
			console.log(
				JSON.stringify({
					id,
					first: candidateFirst ? 'candidate' : 'control',
					control: control.samples,
					candidate: candidate.samples,
					errors: control.report.errors + candidate.report.errors,
					consistent: true
				})
			);
		}
	} else
		for (const [label, enabled] of [
			['baseline', false],
			['canary', true],
			['rollback', false],
			['rollout', true]
		] as const) {
			const { report } = await phase(browser, db, key, label, enabled);
			console.log(JSON.stringify(report));
		}
} finally {
	await browser?.close();
	db?.close();
	await Promise.all([...servers].map(stop));
	rmSync(scratch, { recursive: true, force: true });
}
