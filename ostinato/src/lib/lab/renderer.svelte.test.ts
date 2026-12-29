import { it, expect } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import Step from './Step.svelte';
import renderer from './renderer.ts';

it('mounts a step outside the DOM and updates the same host node', async () => {
	const target = renderer.createFragment();
	const props = $state({ velocity: 0 });
	const instance = mount(Step, { target, renderer, props });
	flushSync();
	const node = target.children.find((n) => n.value === 'span');
	expect(node?.attributes.get('data-velocity')).toBe('0');
	props.velocity = 96;
	flushSync();
	expect(node?.attributes.get('data-velocity')).toBe('96');
	expect(node?.children.some((child) => child.value === 'hit')).toBe(true);
	await unmount(instance);
	expect(target.children.some((n) => n.kind === 'element')).toBe(false);
});
