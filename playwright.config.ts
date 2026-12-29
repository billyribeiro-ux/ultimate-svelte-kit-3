import { defineConfig } from '@playwright/test';
export default defineConfig({
	testDir: './tools',
	testMatch: 'pages.spec.ts',
	workers: 2,
	timeout: 120000,
	fullyParallel: true,
	use: { viewport: { width: 390, height: 844 } }
});
