import { expect, test } from '@playwright/test';

test('the chart fits its host and the hero stops moving after resize', async ({ page }, info) => {
	await page.goto('/');
	const host = page.locator('.hero .chart__canvas');
	await expect(host.locator('canvas').first()).toBeVisible();
	await page.evaluate(() => document.fonts.ready);

	const widths = info.project.name === 'desktop' ? [1920, 390, 1920] : [390, 844, 390];
	for (const width of widths) {
		await page.setViewportSize({
			width,
			height: width === 1920 ? 1080 : width === 390 ? 844 : 390
		});
		await expect.poll(() => host.evaluate((node) => node.clientHeight)).toBe(320);

		// A single sample can catch the original chart before its first resize.
		const samples = await host.evaluate(async (node) => {
			const hero = node.closest('section')!;
			const chart = node.firstElementChild!;
			const frames = [];
			for (let i = 0; i < 36; i++) {
				await new Promise(requestAnimationFrame);
				if (i < 6) continue; // Allow the resize and headline reflow to settle.
				frames.push([node.clientHeight, chart.scrollHeight, hero.offsetHeight]);
			}
			return frames;
		});
		expect(new Set(samples.map(([height]) => height))).toEqual(new Set([320]));
		expect(Math.max(...samples.map(([, inside]) => inside!))).toBeLessThanOrEqual(320);
		expect(new Set(samples.map(([, , height]) => height)).size).toBe(1);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			width
		);
	}
});
