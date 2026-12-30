import { test, expect } from '@playwright/test';

test('the orders region owns horizontal scrolling after a narrow resize', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/sign-in');
	await page.getByLabel('Email').fill('ada@northgate.test');
	await page.getByLabel('Password').fill('sequent-demo-2026');
	await page.getByRole('button', { name: 'Sign in' }).click();
	await page.waitForURL('**/terminal');
	const orders = page.getByRole('region', { name: 'Your orders, scrollable' });
	await expect(orders.getByRole('columnheader', { name: 'Actions' })).toBeAttached();
	await page.evaluate(() => document.fonts.ready);
	for (const width of [1920, 390, 320, 1920]) {
		await page.setViewportSize({ width, height: 900 });
		const size = await orders.evaluate((node) => {
			const before = document.documentElement.scrollWidth;
			node.scrollLeft = node.scrollWidth;
			return {
				page: Math.max(before, document.documentElement.scrollWidth),
				offset: node.scrollLeft
			};
		});
		expect(size.page).toBeLessThanOrEqual(width);
		if (width < 400) expect(size.offset).toBeGreaterThan(0);
	}
});
