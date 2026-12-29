import { expect, it } from 'vitest';
import { createDraft } from './draft.svelte.ts';

it('stages edits independently and replaces a stale draft on reset', () => {
	const cell = createDraft('10');
	const previous = cell.current;
	previous.input = '12';
	expect(cell.dirty).toBe(true);
	expect(cell.saved).toBe('10');
	cell.reset();
	expect(cell.current.input).toBe('10');
	previous.input = 'stale';
	expect(cell.dirty).toBe(false);
	cell.current.input = '15';
	cell.commit();
	expect(cell.saved).toBe('15');
	expect(cell.current.revision).toBe(2);
	expect(cell.dirty).toBe(false);
});
