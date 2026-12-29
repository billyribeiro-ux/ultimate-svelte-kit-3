/** Compare every direct package declaration against the pinned registry and lockfile inventory. */
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

interface Package {
	name: string;
	latest: string;
	source: string;
	integrity: string;
	selected: Record<string, string[]>;
}
interface Manifest {
	dependencies?: Record<string, string>;
	devDependencies?: Record<string, string>;
	packageManager?: string;
}
const read = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;
const inventory = read<Package[]>('audit/registry-2026-12-29.json');
const byName = new Map(inventory.map((row) => [row.name, row]));
const manifests = execFileSync(
	'git',
	['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', '*package.json'],
	{ encoding: 'utf8' }
)
	.split('\0')
	.filter((file) => file.split('/').at(-1) === 'package.json');
const declared = new Set<string>();
for (const file of manifests) {
	const m = read<Manifest>(file);
	if (m.packageManager) assert.equal(m.packageManager, 'pnpm@' + byName.get('pnpm')?.latest, file);
	for (const [name, spec] of Object.entries({ ...m.dependencies, ...m.devDependencies })) {
		if (spec.startsWith('workspace:')) continue;
		const entry = byName.get(name);
		assert(entry, 'Missing registry evidence for ' + name);
		const expected =
			name === 'typescript' && file.endsWith('/tools/lint/package.json') ? '6.0.3' : entry.latest;
		assert.equal(spec.replace(/^\^/, ''), expected, file + ' ' + name);
		assert(
			entry.selected[expected]?.includes(file),
			'Refresh lockfile evidence for ' + file + ' ' + name
		);
		declared.add(file + ' ' + name);
	}
}
for (const row of inventory) {
	for (const files of Object.values(row.selected))
		for (const file of files)
			assert(declared.has(file + ' ' + row.name), 'Stale selection for ' + file + ' ' + row.name);
}
const inlang = read<{ modules: string[] }>('meridian/project.inlang/settings.json');
for (const name of ['@inlang/plugin-message-format', '@inlang/plugin-m-function-matcher']) {
	assert(
		inlang.modules.includes(
			'https://cdn.jsdelivr.net/npm/' + name + '@' + byName.get(name)?.latest + '/dist/index.js'
		)
	);
}
console.log(manifests.length + ' manifests, ' + declared.size + ' direct declarations checked');
if (process.argv.includes('--registry')) {
	// The version URLs stay pinned even after npm's latest tag moves.
	for (const row of inventory) {
		const url = new URL(row.source);
		assert.equal(url.origin, 'https://registry.npmjs.org');
		const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
		assert(res.ok, row.name + ' ' + res.status);
		const release = (await res.json()) as {
			name: string;
			version: string;
			dist: { integrity: string };
		};
		assert.equal(release.name, row.name);
		assert.equal(release.version, row.latest);
		assert.equal(release.dist.integrity, row.integrity);
	}
	console.log(inventory.length + ' npm version records verified');
}
