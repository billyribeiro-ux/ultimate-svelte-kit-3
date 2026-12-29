/**
 * Regenerate the coverage matrix from the committed decisions. The original
 * planning notes are unnecessary. verify.ts validates each link and claim.
 */
import { writeFileSync } from 'node:fs';
import { readSurfaces } from '../content/surfaces.ts';
const { rows } = readSurfaces();
const cells = rows.map(({ surface, status, chapter, gap, statement }) =>
	[surface, status, chapter, gap ?? '', statement]
		.map((value) => value.replaceAll('|', '\\|'))
		.join(' | ')
);
writeFileSync(
	new URL('../../audit/coverage.md', import.meta.url),
	[
		'# Meridian feature coverage',
		'',
		'Feature | Decision | Chapter | Backlog | Evidence',
		'--- | --- | --- | --- | ---',
		...cells,
		''
	].join('\n')
);
