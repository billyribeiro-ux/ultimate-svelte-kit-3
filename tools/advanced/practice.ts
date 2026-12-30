import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { basename, join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { strict as assert } from 'node:assert';

const faults = {
	strikeflow: ['+page.server.ts', 'values.length !== 1 ||', ''],
	halfpast: ['+page.server.ts', "if (winner === attempt) return { result: 'Already booked' };", ''],
	sequent: ['+page.svelte', 'if (sequence <= book.sequence) return;', ''],
	tessera: ['+page.svelte', "return () => window.removeEventListener('pointermove', move);", ''],
	sextant: ['+page.svelte', 'if (current === run) result = value;', 'result = value;'],
	ostinato: ['+page.svelte', 'steps += next - cursor;', 'steps++;'],
	abacus: ['draft.svelte.ts', 'if (conflict) return;', ''],
	meridian: ['+server.ts', 'if (!signal.member) break;', 'if (!signal.member) continue;']
} as const;
type Name = keyof typeof faults;
const routes = 'advanced/labs/src/routes';
const names = Object.keys(faults) as Name[];
const [mode, name] = process.argv.slice(2) as [string, Name];

function start(folder: string, project: Name) {
	const target = join(folder, project);
	assert(!existsSync(target), 'Existing work preserved at ' + target);
	const [file, before, after] = faults[project];
	const text = readFileSync(join(routes, project, file), 'utf8');
	assert.equal(text.split(before).length, 2, 'Expected one fault site in ' + project);
	mkdirSync(folder, { recursive: true });
	cpSync(join(routes, project), target, { recursive: true, errorOnExist: true, force: false });
	writeFileSync(join(target, file), text.replace(before, after));
	console.log('Exercise ready in ' + target);
}

function compile() {
	for (const task of ['check', 'build'])
		execFileSync('pnpm', ['--dir', 'advanced/labs', 'run', task], { stdio: 'inherit' });
}
const runner = [
	'exec',
	'playwright',
	'test',
	'-c',
	'tools/advanced/playwright.config.ts',
	'labs.spec.ts'
];
const attempt = join(routes, 'attempt');
if (mode === 'prove') {
	const folder = mkdtempSync(join(routes, 'fault-'));
	try {
		for (const project of names) start(folder, project);
		compile();
		const result = spawnSync('pnpm', [...runner, '--reporter=json'], {
			encoding: 'utf8',
			env: { ...process.env, LAB_ATTEMPT: basename(folder) },
			maxBuffer: 4e6
		});
		assert.equal(result.status, 1, 'Expected each regression to fail');
		const report = JSON.parse(result.stdout) as {
			suites: {
				specs: {
					title: string;
					tests: { results: { status: string; error?: { message?: string } }[] }[];
				}[];
			}[];
		};
		const cases = report.suites.flatMap((suite) => suite.specs);
		for (const project of names) {
			// A learner can add more cases with the same project tag.
			const outcomes = cases
				.filter((s) => s.title.startsWith('@' + project + ' '))
				.flatMap((s) => s.tests.flatMap((test) => test.results));
			assert(
				outcomes.some(
					(result) =>
						result.status === 'failed' && result.error?.message?.includes('guard ' + project)
				),
				'Fault escaped the named assertion for ' + project
			);
			console.log('Detected fault in ' + project);
		}
	} finally {
		rmSync(folder, { recursive: true, force: true });
		execFileSync('pnpm', ['--dir', 'advanced/labs', 'run', 'build'], { stdio: 'inherit' });
	}
} else {
	assert(
		names.includes(name) && ['start', 'check'].includes(mode),
		'Use pnpm run lab start|check ' + names.join('|')
	);
	if (mode === 'start') start(attempt, name);
	else {
		assert(existsSync(join(attempt, name)), 'Start the exercise first.');
		compile();
		const result = spawnSync('pnpm', [...runner, '--grep', '@' + name], {
			stdio: 'inherit',
			env: { ...process.env, LAB_ATTEMPT: 'attempt' }
		});
		process.exitCode = result.status ?? 1;
	}
}
