import { test, expect, type Page } from '@playwright/test';

async function layout(page: Page) {
	for (const width of [390, 1920, 320, 1920]) {
		await page.setViewportSize({ width, height: 900 });
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			width
		);
	}
}

test('Relay rejects the abandoned worker and propagates the commit to another tab', async ({
	page,
	context
}) => {
	const observer = await context.newPage();
	const errors: string[] = [];
	for (const p of [page, observer]) {
		p.on('pageerror', (error) => errors.push(error.message));
		await p.goto('http://127.0.0.1:5291');
		await expect(p.locator('header')).toContainText('Live');
	}
	await page.getByLabel('Request key').fill('manifest_1');
	await page.getByLabel('Task').fill('Export manifest');
	await page.getByText('Queue job').click();
	await expect(observer.locator('main')).toContainText('Export manifest');
	await page.getByText('Claim · North').click();
	await expect(page.getByRole('form', { name: 'Lease 1' })).toBeVisible();
	await page.getByText('Advance 10s').click();
	await expect(page.getByText('Clock 10s')).toBeVisible();
	await page.getByText('Claim · South').click();
	await expect(page.getByRole('form', { name: 'Lease 2' })).toBeVisible();
	for (const [token, expected] of [
		[1, 'Stale lease'],
		[2, 'Committed receipt']
	] as const) {
		await page
			.getByRole('form', { name: 'Lease ' + token })
			.getByText('Complete')
			.click();
		await expect(page.getByRole('status')).toContainText(expected);
	}
	await expect(observer.getByText('done · 2/3')).toBeVisible();
	await layout(page);
	expect(errors).toEqual([]);
});

test('Beacon rejects a truncated report, restores the real rehearsal and fits narrow screens', async ({
	page
}) => {
	await page.goto('http://127.0.0.1:5292');
	await expect(page.getByRole('heading', { name: 'Stop' })).toBeVisible();
	const field = page.getByLabel('Four rehearsal records');
	const history = await field.inputValue();
	await field.fill(history.split('\n')[0]!);
	await page.getByText('Evaluate', { exact: true }).click();
	await expect(page.getByRole('alert')).toContainText('four phases');
	await field.fill(history);
	await page.getByText('Evaluate', { exact: true }).click();
	await expect(page.getByText(/Submitted trial/)).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Stop' })).toBeVisible();
	await layout(page);
	await expect(page.getByText('18 / 20 blocks', { exact: false })).toBeVisible();
});
test('server-rendered tools still submit without scripting', async ({ browser }) => {
	const page = await browser.newPage({ javaScriptEnabled: false });
	try {
		await page.goto('http://127.0.0.1:5291');
		await page.getByLabel('Request key').fill('native');
		await page.getByLabel('Task').fill('Non-scripted request');
		await page.getByText('Queue job').click();
		await expect(page.getByRole('status')).toContainText('Queued');
		await page.goto('http://127.0.0.1:5292');
		await page.getByText('Evaluate', { exact: true }).click();
		await expect(page.getByText(/Submitted trial/)).toBeVisible();
	} finally {
		await page.close();
	}
});
