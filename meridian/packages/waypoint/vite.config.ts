import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import { sveltekit } from '@sveltejs/kit/vite';

/*
 * A LIBRARY'S CONFIG, IN SVELTEKIT 3
 * ==================================
 *
 * This file configures the sandbox and the two Vitest projects.
 * Packaging is a separate operation. Version 4 of `@sveltejs/package`
 * reads package imports from the manifest and uses TypeScript 7.
 * Its runtime output goes to dist/src, and declarations go to dist/types.
 * Check both entry points against a packed copy. A sandbox import alone
 * cannot detect a missing declaration in the published tarball.
 *
 * There is no adapter, because nothing here is ever deployed. `src/routes` is
 * a sandbox page for trying the components while developing them.
 */
export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: { runes: true }
		})
	],

	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				// The components and the reactive `Route` class, in a real browser.
				// No `extends`: since Vitest 5 an inline project inherits the config
				// that declares it, plugins included, unless it says `extends: false`.
				test: {
					name: 'client',
					browser: {
						enabled: true,
						provider: playwright(),
						instances: [{ browser: 'chromium', headless: true }]
					},
					include: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			},
			{
				// The geodesy: pure functions, plain Node.
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
