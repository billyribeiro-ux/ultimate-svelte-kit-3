import { defineConfig } from '@playwright/test';

export default defineConfig({
	testDir: '.',
	testMatch: '*.spec.ts',
	workers: 1,
	timeout: 20000,
	use: { viewport: { width: 390, height: 844 }, baseURL: 'http://127.0.0.1:5290' },
	webServer: (process.env.LAB_ATTEMPT ? ['labs'] : ['labs', 'relay', 'beacon']).map((app, i) => ({
		command: 'node ../../advanced/' + app + '/build',
		port: 5290 + i,
		env: {
			PORT: String(5290 + i),
			HOST: '127.0.0.1',
			ORIGIN: 'http://127.0.0.1:' + (5290 + i),
			RELAY_DB: ':memory:'
		},
		reuseExistingServer: false
	}))
});
