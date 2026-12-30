import { test, expect, type Page } from '@playwright/test';
const prefix = process.env.LAB_ATTEMPT ? '/' + process.env.LAB_ATTEMPT + '/' : '/';
async function open(page: Page, project: string) {
	await page.goto(prefix + project);
	await page.locator('main[data-ready=true]').waitFor();
}

test('@strikeflow reject repeated addresses and keep the native validation path', async ({
	request,
	browser,
	baseURL
}) => {
	const path = prefix + 'strikeflow';
	const duplicate = await request.post(path + '?/join', {
		headers: { origin: baseURL!, 'content-type': 'application/x-www-form-urlencoded' },
		data: 'email=a@b.dev&email=x@y.dev'
	});
	expect(duplicate.status(), 'guard strikeflow').toBe(422);
	for (const javaScriptEnabled of [false, true]) {
		const page = await browser.newPage({ javaScriptEnabled, baseURL: baseURL! });
		try {
			await page.goto(path);
			await page.getByLabel('Email').fill('invalid');
			await page.getByRole('button').click();
			await expect(page.getByRole('alert')).toContainText('one email');
			await page.getByLabel('Email').fill('a@b.dev');
			await page.getByRole('button').click();
			await expect(page.getByRole('status')).toHaveText('Accepted');
		} finally {
			await page.close();
		}
	}
});

test('@halfpast concurrent claims and retry of the original attempt', async ({
	request,
	baseURL
}) => {
	const slot = crypto.randomUUID();
	const book = (attempt: string) =>
		request.post(prefix + 'halfpast', { form: { slot, attempt }, headers: { origin: baseURL! } });
	const responses = await Promise.all(['left', 'right'].map(book));
	expect(responses.map((r) => r.status()).sort()).toEqual([200, 409]);
	const again = await book(responses[0]!.ok() ? 'left' : 'right');
	expect(again.status(), 'guard halfpast').toBe(200);
	expect(await again.text()).toContain('Already booked');
});

test('@sequent keyed rows survive a reorder and discard old revisions', async ({ page }) => {
	await open(page, 'sequent');
	await page.getByLabel('Note B').fill('watch');
	await page.getByText('Fill').click();
	await expect(page.locator('li').first()).toContainText('B · 2');
	await expect(page.getByLabel('Note B')).toHaveValue('watch');
	await page.getByText('Late snapshot').click();
	await expect(page.getByLabel('Note B'), 'guard sequent').toHaveValue('watch');
});

test('@tessera attachment observes current scale and releases the global listener', async ({
	page
}) => {
	await open(page, 'tessera');
	await page.getByText('Zoom').dispatchEvent('click');
	const x = await page.locator('#board').evaluate((n) => n.getBoundingClientRect().left);
	const move = () =>
		page.evaluate(
			(left) => window.dispatchEvent(new PointerEvent('pointermove', { clientX: left + 80 })),
			x
		);
	await move();
	await expect(page.locator('output')).toHaveText('1 / 40');
	for (const expected of ['1 / 40', '2 / 40']) {
		await page.getByText('Toggle').dispatchEvent('click');
		await move();
		await expect(page.locator('output'), 'guard tessera').toHaveText(expected);
	}
});

test('@sextant a delayed success cannot overwrite a newer refusal', async ({ page }) => {
	await open(page, 'sextant');
	const gate = Promise.withResolvers<void>();
	await page.route('**/sextant/query?*', async (route) => {
		await gate.promise;
		await route.fulfill({ body: 'old' });
	});
	await page.getByLabel('Filter').fill('old');
	const started = page.waitForRequest('**/sextant/query?*');
	await page.getByText('Run').click();
	await started;
	await page.getByLabel('Filter').fill('');
	await page.route('**/sextant/query?q=', (r) => r.fulfill({ status: 429 }));
	await page.getByText('Run').click();
	await expect(page.locator('output')).toHaveText('Retry');
	const arrived = page.waitForResponse('**/sextant/query?q=old');
	gate.resolve();
	await (await arrived).finished();
	await page.evaluate(
		() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
	);
	await expect(page.locator('output'), 'guard sextant').toHaveText('Retry');
});

test('@ostinato ignore duplicate ticks, stalls and paused callbacks', async ({ page }) => {
	await open(page, 'ostinato');
	const tick = (step: number) =>
		page.evaluate((detail) => window.dispatchEvent(new CustomEvent('clock', { detail })), step);
	await page.getByText('Play').click();
	for (const step of [1, 4, 4, 2, 5]) await tick(step);
	await expect(page.locator('output'), 'guard ostinato').toHaveText('5');
	await page.getByText('Pause').click();
	await tick(8);
	await expect(page.locator('output')).toHaveText('5');
});

test('@abacus same-value remote revision still fences a dirty draft', async ({ page }) => {
	await open(page, 'abacus');
	await page.getByLabel('Draft').fill('B');
	await page.getByText('Same value from peer').click();
	await page.getByText('Save').click();
	await expect(page.locator('output'), 'guard abacus').toHaveText('A · 2 · Conflict');
	await expect(page.getByLabel('Draft')).toHaveValue('B');
	await page.getByText('Reload').click();
	await expect(page.getByLabel('Draft')).toHaveValue('A');
	await page.getByLabel('Draft').fill('C');
	await page.getByText('Save').click();
	await expect(page.locator('output')).toHaveText('C · 3 · Current');
});

test('@meridian permission loss terminates a stream even on a cache hit', async ({ request }) => {
	for (const reuse of ['on', 'off']) {
		const response = await request.get(prefix + 'meridian?reuse=' + reuse);
		expect(response.headers()['cache-control']).toContain('no-store');
		expect(await response.json(), 'guard meridian').toEqual({
			versions: [1, 1, 2, 2],
			reads: reuse === 'on' ? 3 : 4
		});
	}
});
