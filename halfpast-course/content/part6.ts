/**
 * PART 6 — Motion, testing and shipping (chapters 30–35)
 *
 * The last third: making it feel good, proving it works, checking nobody can
 * take anything they should not, and getting it onto a server.
 */

export const part6: import('../../tools/course.ts').Chapter[] = [
	{
		slug: 'motion-with-a-job',
		title: 'Motion with a job',
		summary:
			'GSAP loaded on demand, gated on reduced motion, and used only where movement carries information.',
		goal: 'Animation that makes the app easier to follow, and disappears entirely for anyone who asked it to.',
		blocks: [
			{
				type: 'p',
				text: 'There are two kinds of animation in software. One tells you what happened. The other tells you somebody had a budget for animation.'
			},
			{
				type: 'p',
				text: 'Halfpast has four, and each answers a question a person would otherwise have to ask out loud.'
			},
			{
				type: 'ul',
				items: [
					'**The details form sliding in** — "something happened when I picked a time".',
					'**Slots moving in the grid (FLIP)** — "that time is gone; the others have shifted".',
					'**A new appointment easing into the diary** — "this one is new since you last looked".',
					'**Page content settling on arrival** — "the page is ready, start reading here".'
				]
			},

			{ type: 'h3', id: 'gate', text: 'The gate comes first' },
			{
				type: 'code',
				file: 'src/lib/motion/gsap.ts',
				lang: 'ts',
				code: `
/** Whether the visitor has asked for less movement. Re-read, never cached. */
export function prefersReducedMotion(): boolean {
	if (!browser) return false;
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// …

let pending: Promise<Motion | null> | null = null;

/**
 * Load GSAP, or resolve to \`null\` if motion should not happen.
 *
 * \`null\` rather than throwing, because "this visitor does not want animation" is
 * not an error and every call site would have to wrap it in a try/catch that
 * does nothing. A caller writes:
 *
 *     const motion = await loadMotion();
 *     if (!motion) return;
 *
 * and that early return is the entire accessibility story.
 *
 * The promise is memoised, so twenty components mounting at once produce one
 * network request rather than twenty.
 */
export function loadMotion(): Promise<Motion | null> {
	if (!browser || prefersReducedMotion()) return Promise.resolve(null);

	pending ??= (async () => {
		try {
			const [{ gsap }, { Flip }] = await Promise.all([import('gsap'), import('gsap/Flip')]);

			gsap.registerPlugin(Flip);

			// GSAP's default is a gentle ease-out over half a second, which is a
			// reasonable default for a marketing page and too slow for a tool
			// somebody uses forty times a day. These match the CSS tokens so a
			// GSAP transition and a CSS one feel like the same system.
			gsap.defaults({ duration: 0.35, ease: 'power3.out' });

			return { gsap, Flip };
		} catch (thrown) {
			// A blocked or failed chunk must not take the page with it.
			console.warn('[motion] GSAP failed to load; continuing without animation', thrown);
			return null;
		}
	})();

	return pending;
}`
			},
			{
				type: 'p',
				text: 'Four things are happening. Somebody who has asked for reduced motion gets no animation **and never downloads the library**, because the dynamic `import()` sits behind the guard. The `import()` is also what tells the bundler to split GSAP into its own chunk, so first paint never waits for an animation library. The promise is memoised. And a failed chunk resolves to `null` rather than throwing, so a script blocker leaves the page still rather than broken.'
			},
			{
				type: 'warn',
				text: 'Reduced motion is not a preference for "less fun". For people with vestibular disorders, motion on a screen causes genuine nausea and dizziness. Treating it as a decorative toggle is the same category of mistake as treating a wheelchair ramp as a design feature.'
			},

			{ type: 'h3', id: 'attachments', text: 'Attachments, not actions' },
			{
				type: 'code',
				file: 'src/lib/motion/attachments.ts',
				lang: 'ts',
				code: `
export function reveal(options: RevealOptions = {}): Attachment<HTMLElement> {
	const { y = 16, duration = 0.55, delay = 0, threshold = 0.15 } = options;

	return (node) => {
		let cancelled = false;
		let observer: IntersectionObserver | undefined;

		void loadMotion().then((motion) => {
			if (!motion || cancelled) return;

			const { gsap } = motion;

			// \`from\` rather than \`fromTo\`: the element's real state is the end state,
			// so GSAP animates *towards* the DOM rather than towards a value we
			// wrote down. If this tween never runs, the element is already correct.
			const play = () => {
				gsap.from(node, {
					opacity: 0,
					y,
					duration,
					delay,
					ease: 'power3.out',
					// Removes the inline transform when finished, so the element goes
					// back to being laid out by CSS rather than pinned by a matrix.
					clearProps: 'transform,opacity'
				});
			};

			observer = new IntersectionObserver(
				(entries) => {
					for (const entry of entries) {
						if (!entry.isIntersecting) continue;
						observer?.disconnect();
						play();
					}
				},
				{ threshold, rootMargin: '0px 0px -8% 0px' }
			);

			observer.observe(node);
		});

		return () => {
			cancelled = true;
			observer?.disconnect();
		};
	};
}`
			},
			{
				type: 'code',
				file: 'src/routes/book/[slug]/+page.svelte',
				lang: 'svelte',
				code: `
<section class="step details" {@attach reveal({ y: 14 })}>`
			},
			{
				type: 'p',
				text: '`{@attach}` replaces `use:`. The difference that matters here: an attachment is a plain function you can compose, parameterise and return from another function, and its teardown is just the returned closure.'
			},
			{
				type: 'p',
				text: 'Two details in that code are the difference between an animation and a bug. `gsap.from` animates **towards** the DOM\'s real state, so if the tween never runs — blocked script, failed chunk, reduced motion — the element is already where it belongs. The opposite pattern (hide it in CSS, reveal it with JavaScript) means a failed script leaves a blank page. And `clearProps` hands layout back to CSS at the end, rather than leaving the element pinned by an inline matrix that a later resize cannot move.'
			},

			{ type: 'h3', id: 'once', text: 'An entrance that plays once' },
			{
				type: 'code',
				file: 'src/routes/booking/[token]/+page.svelte',
				lang: 'svelte',
				code: `
<article class={['card', { dim: cancelled }]} {@attach justBooked && celebrate}>`
			},
			{
				type: 'code',
				file: 'src/routes/booking/[token]/+page.svelte',
				lang: 'ts',
				code: `
const celebrate: Attachment<HTMLElement> = (node) => {
	let cancelled = false;

	void loadMotion().then((motion) => {
		if (!motion || cancelled) return;
		motion.gsap
			.timeline()
			.from(node, { y: 24, opacity: 0, duration: 0.6, ease: 'power3.out' })
			.from(
				node.querySelectorAll('.detail'),
				{
					y: 10,
					opacity: 0,
					duration: 0.4,
					stagger: 0.06,
					ease: 'power2.out',
					clearProps: 'all'
				},
				'-=0.3'
			);
	});

	return () => {
		cancelled = true;
	};
};`
			},
			{
				type: 'p',
				text: 'The confirmation card lifts into place when a booking is new, and only then. `justBooked && celebrate` is either the attachment or `false`, and a falsy value attaches nothing, which is the "only when new" half. The "only once" half comes from how attachments re-run: when their element mounts, and again only if state *read inside the function* changes. `celebrate` reads none — the element is all it needs — so cancelling the booking, which refreshes the query and dims the card, does not replay the entrance.'
			},
			{
				type: 'why',
				title: 'Why not bind:this and an effect',
				text: 'That was the first version: `bind:this={card}` into a `$state`, an `$effect` that waited for the element, and a `celebrated` flag so the effect would not fire twice — three moving parts, justified by a comment saying an attachment "would replay it every time the query refreshed". The Svelte docs say otherwise: an attachment runs "when an element is mounted to the DOM or when state read inside the function updates", and this one reads nothing. Whenever an action, or `bind:this` plus an effect, looks like the answer, an attachment usually is.'
			},

			{ type: 'h3', id: 'restraint', text: 'What is deliberately not animated' },
			{
				type: 'ul',
				items: [
					'**Page transitions.** A crossfade between routes delays every navigation by 300ms to say nothing. The dashboard is used forty times a day.',
					'**Buttons.** A press has instant visual feedback from `:active`. Animating it makes the app feel *slower*, because the feedback arrives after the tap.',
					'**Numbers counting up.** The diary shows how many appointments there are today. Rolling that number from zero is a small lie about when we knew.'
				]
			},
			{
				type: 'why',
				title: 'The test for whether an animation earns its place',
				text: 'Take it away. If nobody can tell what changed, the animation was carrying information and should stay. If the app just feels a bit flatter, it was decoration, and decoration on a screen somebody uses forty times a day is a tax.'
			},

			{
				type: 'checkpoint',
				text: 'With reduced motion enabled in your OS, nothing animates and the network tab shows no GSAP request. With it off, booking a slot in a second window makes the first window\'s grid slide rather than snap.'
			}
		]
	},

	{
		slug: 'mobile-first-for-real',
		title: 'Mobile first, for real',
		summary:
			'Breakpoints that come from the content, tap targets that fit a thumb, and the viewport units that actually work.',
		goal: 'Every screen usable one-handed on a phone, and tested on one.',
		blocks: [
			{
				type: 'p',
				text: '"Mobile first" is usually a claim rather than a practice. The practical test: **write no `min-width` media query until the layout visibly needs one.** If your CSS starts with a desktop layout and undoes it below 768px, that is desktop-first with extra steps.'
			},

			{ type: 'h3', id: 'no-breakpoints', text: 'Most layouts need no breakpoint at all' },
			{
				type: 'code',
				file: 'src/lib/components/booking/SlotGrid.svelte',
				lang: 'css',
				code: `
.grid {
	display: grid;
	/*
	 * \`auto-fill\`, not \`auto-fit\`. With \`auto-fit\` a row containing three slots
	 * stretches them across the full width, so the same 11:00 button is a
	 * different size depending on how many neighbours it has — which looks like
	 * a bug. \`auto-fill\` keeps the empty tracks, so every slot is the same size
	 * whether the day is full or nearly empty.
	 */
	grid-template-columns: repeat(auto-fill, minmax(min(5.5rem, 100%), 1fr));
	gap: var(--space-2);
}`
			},
			{
				type: 'code',
				file: 'src/lib/styles/utilities.css',
				lang: 'css',
				code: `
/**
 * A grid that decides its own column count.
 *
 * \`auto-fit\` plus \`minmax\` means: fit as many columns as will be at least
 * \`--col-min\` wide, and share the leftover space between them. No breakpoints,
 * no media queries, and it is correct at every width including the ones nobody
 * tested. \`min()\` stops it overflowing when the container is narrower than
 * \`--col-min\` itself — the one case the classic version of this trick gets wrong.
 */
.auto-grid {
	display: grid;
	gap: var(--grid-gap, var(--space-5));
	grid-template-columns: repeat(auto-fit, minmax(min(var(--col-min, 16rem), 100%), 1fr));
}`
			},
			{
				type: 'p',
				text: 'Both are fully responsive with no media query, and both wrap their minimum in `min(…, 100%)` — the detail worth stealing. Without the cap, a track with a 16rem minimum overflows a 375px phone, because `minmax` honours its minimum even when there is not room. Capping it at 100% lets the column shrink when it must.'
			},
			{
				type: 'p',
				text: 'And sometimes the responsive answer is no grid at all. The service list on the booking page is one card per row at every width, so its whole layout is a flex column:'
			},
			{
				type: 'code',
				file: 'src/routes/book/[slug]/+page.svelte',
				lang: 'css',
				code: `
.services {
	list-style: none;
	padding: 0;
	display: flex;
	flex-direction: column;
	gap: var(--space-3);
}`
			},
			{
				type: 'p',
				text: 'Reaching for `auto-fit` here would have been solving a problem the design does not have. Pick the simplest layout that matches the content, and it tends to be the one that needs no breakpoint.'
			},

			{ type: 'h3', id: 'breakpoints', text: 'And when you do need one' },
			{
				type: 'code',
				file: 'src/lib/styles/utilities.css',
				lang: 'css',
				code: `
/** Vertical rhythm between major page sections. */
.section {
	padding-block: var(--space-7);
}

@media (min-width: 48rem) {
	.section {
		padding-block: var(--space-8);
	}
}`
			},
			{
				type: 'code',
				file: 'src/lib/components/booking/DateStrip.svelte',
				lang: 'css',
				code: `
.weekday {
	font-size: 0.6rem;
	/* … */
}

/* … */

/* Mobile first. On the narrowest phones the number carries the meaning, so
 * the weekday is tiny and the days have no side padding; seven three-letter
 * labels at full size would wrap. From 26rem there is room for both. */
@media (min-width: 26rem) {
	.day {
		padding-inline: var(--space-1);
	}

	.weekday {
		font-size: var(--text-xs);
	}
}`
			},
			{
				type: 'p',
				text: 'Six width queries in the entire application, and every one is `min-width`: these two; one at 30rem that lets the landing page\'s buttons stop being full-width; the header\'s brand word, which appears from 22rem; the confirmation page\'s detail rows, which go side by side from 26rem; and the diary\'s cancel button, which joins its row from 30rem. Not one of them came from a table of phone sizes — each was written at the width where its content visibly stopped fitting. That is the whole method: resize the window slowly, and add a query at the point where you wince.'
			},
			{
				type: 'why',
				title: 'Why only min-width',
				text: 'Three of those queries used to be `max-width`: a desktop layout written first, then undone on small screens — the "desktop-first with extra steps" this chapter opened with. They worked, and each one made the phone the special case. Rewritten as `min-width`, the rules outside any query are the phone\'s, and every query only ever adds: a wider screen gains a column, a label, padding. Reading a stylesheet from the top tells you what the smallest screen sees, which is the screen most of this app\'s customers are holding.'
			},

			{ type: 'h3', id: 'touch', text: 'Thumbs, not cursors' },
			{
				type: 'ul',
				items: [
					'**44px minimum** on anything tappable — `min-height: 2.75rem`. The slot grid, the buttons, the header links.',
					'**Spacing between targets**, not just size. Two 44px buttons touching are one 88px button as far as a thumb is concerned.',
					'**Primary actions at the bottom** on a phone. The top of a 6.7-inch screen needs a hand shuffle.',
					'**The right `type`, and `autocomplete`**, on every field the browser can fill. `fields.email.as(\'email\')` renders `type="email"`, which brings up the keyboard with an @ on it, and `autocomplete="email"` lets the browser offer the address it already knows: the difference between two taps and thirty.'
				]
			},

			{ type: 'h3', id: 'dvh', text: 'The viewport unit that does not lie' },
			{
				type: 'code',
				file: 'src/routes/+layout.svelte',
				lang: 'css',
				code: `
.shell {
	display: flex;
	flex-direction: column;
	min-height: 100dvh;
}`
			},
			{
				type: 'p',
				text: '`100vh` on mobile Safari is the height of the viewport **with the address bar hidden**, which is not the height you have when the page loads. The bottom of a `100vh` element sits underneath the browser chrome, and that is where people put submit buttons. `dvh` is the dynamic viewport height and is correct at every moment.'
			},

			{ type: 'h3', id: 'testing', text: 'Testing it on a phone, in CI' },
			{
				type: 'code',
				file: 'playwright.config.ts',
				lang: 'ts',
				code: `
projects: [
	{ name: 'desktop', use: { ...devices['Desktop Chrome'] } },
	{
		// A real phone profile, not a narrow desktop window. Touch targets,
		// device pixel ratio and viewport all differ, and this app is used
		// standing up more often than sitting down.
		name: 'mobile',
		use: { ...devices['Pixel 7'] }
	}
]`
			},
			{
				type: 'p',
				text: 'Every test in the suite runs twice, and the mobile project uses a real touch-enabled emulation — viewport, device pixel ratio, user agent and pointer type. A `:hover`-only affordance passes on desktop and fails here, which is the entire point.'
			},
			{
				type: 'note',
				text: '`workers: 1`. The suite shares one database and re-seeds before every test; running two workers means two tests booking into the same diary and blaming the application for it.'
			},

			{
				type: 'checkpoint',
				text: '`pnpm test:e2e` passes on both projects, and the whole booking flow can be completed one-handed on a 375px-wide screen without horizontal scrolling.'
			}
		]
	},

	{
		slug: 'unit-tests-that-earn-their-keep',
		title: 'Unit tests that earn their keep',
		summary:
			'What to test, what not to, and the concurrency test that is the most valuable one in the project.',
		goal: '131 tests that run in a few seconds and would catch every bug this project actually had.',
		blocks: [
			{
				type: 'p',
				text: 'A useful rule for what deserves a unit test: **would getting this wrong be invisible?** Time arithmetic, availability, the concurrency guard — all invisible until somebody is standing in a doorway. A component that renders a name is not.'
			},

			{ type: 'h3', id: 'shape', text: 'The shape of a good test' },
			{
				type: 'code',
				file: 'src/lib/time/availability.spec.ts',
				lang: 'ts',
				code: `
const cutAndFinish: ServiceShape = {
	durationMinutes: 45,
	bufferBeforeMinutes: 0,
	bufferAfterMinutes: 15,
	slotIntervalMinutes: 15
};

// …

it('stops early enough that the buffer still fits before closing', () => {
	// 45 minutes of chair time plus 15 minutes of tidying must end by 17:00,
	// so the last bookable start is 16:00 — not 16:15.
	const slots = availableSlots(query());
	expect(asLocalTimes(slots).at(-1)).toBe('16:00');
});`
			},
			{
				type: 'p',
				text: 'The name states the rule. The comment states the arithmetic. The assertion states the answer. Two small helpers do the housekeeping: `query()` merges a test\'s overrides into a standard day — Monday, nine to five, this service — so each test states only the thing it is about, and `asLocalTimes` turns slot starts back into clock readings, which is how a human checks them. Somebody reading this in a year learns the business rule from the test rather than having to reconstruct it from the implementation.'
			},

			{ type: 'h3', id: 'concurrency', text: 'The most valuable test in the project' },
			{
				type: 'code',
				file: 'src/lib/server/scheduling.spec.ts',
				lang: 'ts',
				code: `
/*
 * The tests this whole schema exists for.
 *
 * \`Promise.all\` over N calls to \`createBooking\` is not a simulation of a race —
 * it is a race. Each call opens its own transaction against the same file, and
 * the only thing standing between them and a double-booked chair is the
 * composite primary key on \`slot_claim\`.
 */
describe('createBooking under concurrency', () => {
	it('lets exactly one of ten simultaneous requests win the same slot', async () => {
		const attempts = Array.from({ length: 10 }, (_, index) =>
			createBooking(
				bookingInput({
					start: at(11 * 60),
					customerName: \`Customer \${index}\`,
					customerEmail: \`customer\${index}@example.test\`
				})
			)
		);

		const results = await Promise.allSettled(attempts);

		const won = results.filter((result) => result.status === 'fulfilled');
		const lost = results.filter((result) => result.status === 'rejected');

		expect(won).toHaveLength(1);
		expect(lost).toHaveLength(9);

		// And the diary agrees: one booking, twelve claims, no orphans.
		expect(await db.select().from(booking)).toHaveLength(1);
		expect(await db.select().from(slotClaim)).toHaveLength(12);
	});

	// …
});`
			},
			{
				type: 'p',
				text: '`Promise.allSettled`, not `Promise.all` — we *expect* nine rejections and want to inspect them, not to have the first one abandon the test.'
			},
			{
				type: 'p',
				text: 'The last two assertions are the ones people leave out. "Exactly one winner" can be true while the database is full of leftovers from the nine rolled-back transactions. Counting the rows directly — one booking, and exactly the twelve five-minute claim cells of the winner\'s hour-long block, nothing more — is what proves the rollback rolled back.'
			},
			{
				type: 'p',
				text: 'The test after this one sends five losers to the same slot and accepts either `slot_taken` or `slot_not_offered` as the reason: sometimes the pre-flight availability check catches the collision before the claim does, and both are honest answers. What matters, as its comment says, is that neither is a 500.'
			},

			{ type: 'h3', id: 'when-wrong', text: 'When the test is the thing that is wrong' },
			{
				type: 'p',
				text: 'A test in this project asserted that two rapid publishes produced two yields from `watchDiary`. It failed. The instinct is to fix the code.'
			},
			{
				type: 'p',
				text: 'The code was right: coalescing is deliberate, because five bookings landing in one second should cause **one** re-read, not five. The test was encoding an assumption nobody had made. It now asserts the coalescing explicitly, which is a better test — it documents the design instead of accidentally contradicting it.'
			},
			{
				type: 'note',
				text: 'When a test fails, the first question is "which of these two is wrong?", not "how do I make the code match the test?". Getting that backwards is how a codebase acquires behaviour nobody chose.'
			},

			{ type: 'h3', id: 'intl', text: 'A trap: asserting on Intl output' },
			{
				type: 'code',
				file: 'don’t',
				lang: 'ts',
				code: `
const compact = new Intl.NumberFormat('en-GB', {
	style: 'currency',
	currency: 'GBP',
	notation: 'compact',
	maximumFractionDigits: 2
});

expect(compact.format(5600)).toBe('£5.60K');`
			},
			{
				type: 'code',
				file: 'do',
				lang: 'ts',
				code: `
expect(compact.format(5600)).toMatch(/^£5\\.60?k$/i);`
			},
			{
				type: 'p',
				text: '`Intl` output depends on the runtime\'s ICU version. Node 22.22, from an older LTS line, ships ICU 77.1; Node 26.15.1, the version this project pins, ships ICU 78.3; and between the two that compact pound changed from `£5.60K` to `£5.6k`: a zero dropped and the K went lower-case, which is why the pattern above allows both. A byte-exact assertion turns a routine Node upgrade into a failing build with no bug behind it. Halfpast\'s own `formatMoney` is a thin wrapper around `Intl.NumberFormat`, so its tests face exactly this trap.'
			},
			{
				type: 'p',
				text: 'Assert the shape, or assert on the *inputs* to formatting. Never on a locale-dependent string you did not construct yourself.'
			},

			{ type: 'h3', id: 'real-values', text: 'Test with the real thing, not its shape' },
			{
				type: 'code',
				file: 'src/lib/errors.spec.ts',
				lang: 'ts',
				code: `
function thrownBy(status: number, message: string): unknown {
	try {
		error(status, message);
	} catch (thrown) {
		return thrown;
	}
	throw new Error('error() returned instead of throwing');
}

// …

	it('does not trust a lookalike that SvelteKit did not make', () => {
		// The right shape, the wrong origin: nothing vetted this sentence.
		const lookalike = { status: 400, body: { status: 400, message: 'Not from us.' } };
		expect(messageFrom(lookalike, 'Could not cancel that.')).toBe('Could not cancel that.');
	});`
			},
			{
				type: 'p',
				text: 'Chapter 20\'s `messageFrom` is tested against the value SvelteKit\'s own `error()` actually throws, caught and handed over, rather than an object literal typed to look like it. The difference is the whole point. The helper asks `isHttpError`, an `instanceof`, so a literal `{ status, body }` would describe something the browser never produces, and a test built on one would go on passing whatever SvelteKit did. The lookalike test turns that round and pins the decision down: right shape, wrong origin, fallback.'
			},
			{
				type: 'code',
				file: 'src/lib/errors.spec.ts',
				lang: 'ts',
				code: `
const proxyPage = thrownBy(502, 'Bad Gateway');
expect(messageFrom(proxyPage, 'Could not cancel that.')).toBe('Could not cancel that.');`
			},
			{
				type: 'p',
				text: 'The same helper builds the case chapter 20\'s `status < 500` exists for. For a 502 page that never came from SvelteKit, the browser makes `new HttpError({ status: 502, message: response.statusText })` — the very class `error()` throws — so `thrownBy(502, \'Bad Gateway\')` is not an approximation of it but the thing itself. Run against the helper without the status check, this test fails with "Bad Gateway" where the fallback should be.'
			},

			{ type: 'h3', id: 'component', text: 'A component test, in a real browser' },
			{
				type: 'p',
				text: 'The rule at the top of this chapter says a component that renders a name does not need a test. `Field` from chapter 21 renders a label, and still has one, because everything it is for is invisible: whether the label names the control, whether the error is part of what the control says about itself, whether the control says it is invalid. Get any of that wrong and the page looks exactly the same.'
			},
			{
				type: 'code',
				file: 'src/lib/components/Field.svelte.spec.ts',
				lang: 'ts',
				code: `
const textInput = createRawSnippet<[Wiring]>((wiring) => ({
	render: () => {
		const { id, describedBy, invalid } = wiring();
		const description = describedBy ? \` aria-describedby="\${describedBy}"\` : '';
		return \`<input type="email" id="\${id}"\${description} aria-invalid="\${invalid}" />\`;
	}
}));

// …

	it('announces an error as invalid, and reads it out with the hint', async () => {
		const screen = await render(Field, {
			label: 'Email',
			required: true,
			hint: 'We send your confirmation here.',
			error: 'That does not look like an email address',
			children: textInput
		});

		const input = screen.getByRole('textbox', { name: 'Email' });
		await expect.element(input).toHaveAttribute('aria-invalid', 'true');
		await expect
			.element(input)
			.toHaveAccessibleDescription(
				'We send your confirmation here. That does not look like an email address'
			);
		// …
	});`
			},
			{
				type: 'p',
				text: 'The file is called `Field.svelte.spec.ts`, so chapter 9\'s `client` project picks it up and runs it in headless Chromium through `vitest-browser-svelte`. `Field` takes its control as a snippet, and `createRawSnippet` from `svelte` builds one in code: `render` returns the element\'s HTML and receives the snippet\'s parameters as a function, the same `{ id, describedBy, invalid }` a page destructures. Then the assertions ask what assistive technology asks. `getByRole(\'textbox\', { name: \'Email\' })` only finds the input if the label really names it, and `toHaveAccessibleDescription` works the description out from `aria-describedby` and the text it points at.'
			},
			{
				type: 'why',
				title: 'Why the accessible description, not the attribute',
				text: 'An `aria-describedby` pointing at an id that is not on the page passes a check for the attribute and announces nothing. Asking for the description checks the whole chain. It also found a bug on its first run: the description came back as "We send your confirmation here. ! That does not look like an email address". The red mark beside the error was CSS generated content, `content: \'!\'`, and generated text is part of what a screen reader reads, so every error began "exclamation mark". The mark is now a `<span aria-hidden="true">`. Removing `errorId` from the description, the mutation we tried, fails the same test.'
			},

			{ type: 'h3', id: 'require', text: 'One config flag worth turning on' },
			{
				type: 'code',
				file: 'vite.config.ts',
				lang: 'ts',
				code: `
test: {
	// A test that asserts nothing is a test that cannot fail. Vitest will now
	// treat one as an error rather than a pass.
	expect: { requireAssertions: true },
	// …
}`
			},
			{
				type: 'p',
				text: 'It has already caught one real problem here: a test whose assertions were inside a callback that never ran. It was green for a week and testing nothing.'
			},

			{
				type: 'checkpoint',
				text: '`pnpm test:unit -- --run` reports 131 passing — 128 in Node and 3 in the browser — in a few seconds, and every one of them would fail if you deleted the behaviour it describes.'
			}
		]
	},

	{
		slug: 'end-to-end-tests',
		title: 'End-to-end tests',
		summary:
			'Playwright against a real build, with fixtures that make every test independent — and selectors that break for the right reasons.',
		goal: 'A suite you trust enough to deploy on, running on desktop and mobile.',
		blocks: [
			{
				type: 'p',
				text: 'Unit tests prove the availability engine is right. End-to-end tests prove somebody can actually book an appointment. They answer different questions and you need both.'
			},

			{ type: 'h3', id: 'real-build', text: 'Against a production build, not the dev server' },
			{
				type: 'code',
				file: 'playwright.config.ts',
				lang: 'ts',
				code: `
const PORT = 4173;
const ORIGIN = \`http://localhost:\${PORT}\`;

// …

webServer: {
	command: 'npm run build && node build/index.js',
	port: PORT,
	env: {
		DATABASE_URL: 'file:e2e.db',
		ORIGIN,
		PUBLIC_ORIGIN: ORIGIN,
		PUBLIC_DEFAULT_TIME_ZONE: 'Europe/London',
		BETTER_AUTH_SECRET: 'e2e-secret-not-used-for-anything-real-0000',
		PORT: String(PORT)
	},
	/*
	 * Never reuse a server that is already running.
	 *
	 * It is tempting — it saves fifteen seconds — and it means a suite can pass
	 * against a build from twenty minutes ago while the code under test has
	 * changed underneath it. That happened in the previous project in this
	 * series and cost an hour of confusion.
	 */
	reuseExistingServer: false,
	timeout: 120_000,

	// …
},

// …

workers: 1,`
			},
			{
				type: 'p',
				text: 'The dev server and the built app differ in ways that matter: bundling, SSR, environment substitution, and how modules are externalised. Two of the worst bugs in this project — the missing libSQL native module and the CSRF origin mismatch — **only exist in the build**. A suite that runs against `vite dev` would have shipped both.'
			},
			{
				type: 'p',
				text: 'Two settings here are deliberate refusals of the usual convenience. `reuseExistingServer` is `false` unconditionally — not the `!process.env.CI` most configs ship — because a reused server means testing a build from twenty minutes ago while the code has changed underneath it; the comment records the hour that cost. And the `env` block pins `ORIGIN` and `PUBLIC_ORIGIN` to the same address the tests drive: point the server at one port and drive it on another, and every form POST is a 403 from the CSRF protection doing its job.'
			},

			{ type: 'h3', id: 'fixtures', text: 'A fixture that cannot be forgotten' },
			{
				type: 'code',
				file: 'e2e/fixtures.ts',
				lang: 'ts',
				code: `
export const test = base.extend<{ emptyDiary: void; reportBrowserErrors: void }>({
	// …

	emptyDiary: [
		// eslint-disable-next-line no-empty-pattern -- Playwright requires the destructure
		async ({}, use) => {
			/*
			 * A full re-seed, not just a diary wipe.
			 *
			 * The dashboard tests change prices, hide services and rewrite shifts, so
			 * "empty the bookings" is no longer enough to make a test independent —
			 * the studio itself has to go back to its known shape.
			 *
			 * The seed keeps the same business row rather than dropping and
			 * recreating it, so a live query still streaming to a page the previous
			 * test has only just closed never finds its business missing. That
			 * mattered: deleting it produced an intermittent 500 in whichever test
			 * happened to run next, pointing nowhere near the cause.
			 */
			execFileSync('node', ['scripts/seed.ts'], {
				stdio: 'ignore',
				env: { ...process.env, DATABASE_URL: 'file:e2e.db' }
			});
			await use();
		},
		{ auto: true }
	]
});`
			},
			{
				type: 'p',
				text: '`auto: true` means every test gets this whether it asks for it or not, which is what makes the guarantee unconditional — a test **cannot** forget to reset.'
			},
			{
				type: 'p',
				text: 'Without it the tests are order-dependent in a genuinely nasty way. Each one books something, so "the first free time on Thursday" means something different by the fifth test. The suite passes, then fails, then passes again as tests are added or reordered, and every failure looks like an application bug.'
			},
			{
				type: 'note',
				text: 'The reset is the real seed script, run as a child process with `DATABASE_URL` pointed at `e2e.db` — the same `scripts/seed.ts` you run by hand in chapter 13. So every test starts from exactly the demo studio a developer sees, with no second, test-only idea of what the data looks like to drift away from the first.'
			},
			{
				type: 'p',
				text: 'The last paragraph of that comment is the expensive lesson. Tests run one after another against one server, and a page a test has just closed can still have a live query streaming from it for a moment. An early seed deleted the business and inserted it again, with a new id, so that last gasp of a stream asked for a business that no longer existed and the *next* test — whichever happened to run — failed with a 500 that pointed nowhere near the cause. Re-seeding in place, keeping the row and its id, made the flake disappear, and the comment is there so nobody "simplifies" it back.'
			},

			{ type: 'h3', id: 'browser-errors', text: 'The fixture that finds bugs on its own' },
			{
				type: 'code',
				file: 'e2e/fixtures.ts',
				lang: 'ts',
				code: `
reportBrowserErrors: [
	async ({ page }, use) => {
		const uncaught: string[] = [];

		page.on('pageerror', (error) => {
			uncaught.push(error.message);
			console.error('[browser] uncaught:', error.message);
		});
		page.on('console', (message) => {
			if (message.type() === 'error') console.error('[browser]', message.text());
		});

		// 4xx responses are expected — several tests assert on them. A 5xx never
		// is, so surface it with its body rather than leaving a bare status code.
		page.on('response', (response) => {
			if (response.status() < 500) return;
			void response
				.text()
				.then((body) =>
					console.error('[http]', response.status(), response.url(), body.slice(0, 300))
				)
				.catch(() => {});
		});

		await use();

		expect(uncaught, 'the page threw an error nothing caught').toEqual([]);
	},
	{ auto: true }
],`
			},
			{
				type: 'p',
				text: 'A bug that throws in the browser during a client-side navigation renders the error page and writes **nothing** to the server log — the server was never involved. Without this, such a failure appears as "expected a button, found a page saying 500" and the actual message sits in a browser console nobody is reading.'
			},
			{
				type: 'p',
				text: 'This fixture found the sign-in `redirectTo` bug the first time it ran, and it is what turned "the hours page mysteriously fails" into "Cannot read properties of undefined (reading \'weekday\') at hours/+page.svelte:122".'
			},
			{
				type: 'p',
				text: 'For a long time it only printed, and printing turned out not to be enough. A `pageerror` is an exception nothing in the page caught, and the booking page\'s live stream once threw one in the middle of an unrelated test — "Live query connection was interrupted" — which sat in the log under a green suite. So the fixture now collects them, and after `use()`, once the test body has finished, it asserts the list is empty. A test whose page threw fails, whatever its own assertions thought. Console errors are still only printed: a deliberate 404 logs one, and several tests ask for 404s on purpose.'
			},

			{ type: 'h3', id: 'selectors', text: 'Selectors that break for the right reasons' },
			{
				type: 'code',
				file: 'e2e/dashboard.e2e.ts',
				lang: 'ts',
				code: `
page.once('dialog', (dialog) => void dialog.accept());
await page.getByRole('button', { name: /Cancel Doomed Dora/ }).click();

await expect(page.getByText('Doomed Dora')).toHaveCount(0, { timeout: 15_000 });

// …

test('sees only the sections they can use', async ({ page }) => {
	await page.goto(MANAGE);
	const nav = page.getByRole('navigation', { name: 'Dashboard sections' });

	await expect(nav.getByRole('link', { name: 'Diary' })).toBeVisible();
	await expect(nav.getByRole('link', { name: 'Hours' })).toBeVisible();

	// Hiding the link is manners. The next three tests are the control.
	await expect(nav.getByRole('link', { name: 'Services' })).toHaveCount(0);
	await expect(nav.getByRole('link', { name: 'Team' })).toHaveCount(0);
	await expect(nav.getByRole('link', { name: 'Settings' })).toHaveCount(0);
});`
			},
			{
				type: 'p',
				text: 'Roles and accessible names, not CSS classes. A test written against `.btn-cancel` breaks when somebody renames a class and passes when somebody removes the button\'s label — exactly backwards. These break when the interface becomes unusable, which is when you want to hear about it.'
			},
			{
				type: 'p',
				text: 'The first half is the end of the cancel test. The diary asks `confirm()` before it cancels anything, and Playwright dismisses a dialog nobody has answered, so `page.once(\'dialog\', …)` accepts that one prompt before the click that raises it. The second half signs in as a member rather than the owner and asserts on the navigation by its name, "Dashboard sections", so the test reads like a description of the screen.'
			},
			{
				type: 'warn',
				text: 'One gotcha: `getByLabel` matches by **substring**. `getByLabel(\'Day\')` on the hours page matched fifteen elements, because every "Remove Tuesday 09:00…" button contains the letters d-a-y. Scope to a container — `page.locator(\'.adder\').getByLabel(\'Day\')` — rather than reaching for a test id.'
			},

			{ type: 'h3', id: 'security-tests', text: 'Testing the guard, not the button' },
			{
				type: 'code',
				file: 'e2e/dashboard.e2e.ts',
				lang: 'ts',
				code: `
for (const section of ['services', 'team', 'settings']) {
	test(\`is refused /\${section} even by typing the URL\`, async ({ page }) => {
		const response = await page.goto(\`\${MANAGE}/\${section}\`);
		expect(response?.status()).toBe(403);
		await expect(page.getByText(/only an owner/i)).toBeVisible();
		// A refusal on purpose, so the heading does not claim the app broke.
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('That did not work');
	});
}

test('cannot see another studio s diary', async ({ page }) => {
	/*
	 * A 404, not a 403. Confirming that \`/manage/other-studio\` exists but is
	 * not yours leaks the platform's customer list one guess at a time.
	 */
	const response = await page.goto('/manage/some-other-studio');
	expect(response?.status()).toBe(404);
});`
			},
			{
				type: 'p',
				text: 'These are the tests worth having. A hidden link is easy to test and proves nothing; typing the URL is what an attacker does, and asserting the *status code* is what pins the 403/404 distinction in place so a future refactor cannot quietly lose it.'
			},
			{
				type: 'p',
				text: 'The same principle drives the two tests that fight the browser: one strips `step="5"` before submitting 47 minutes, the other injects an option into the time-zone select. Both exist because a client-side constraint is not a control, and the only way to know the server check is load-bearing is to remove the client one and watch the server refuse.'
			},

			{
				type: 'checkpoint',
				text: '`pnpm test:e2e` runs 106 tests across desktop and Pixel 7 and passes, with none skipped. Run it twice in a row and it passes twice — the second run is the one that catches shared state.'
			}
		]
	},

	{
		slug: 'a-security-pass',
		title: 'A security pass',
		summary:
			'Walking the app the way somebody hostile would, with a checklist rather than a vibe.',
		goal: 'Every input validated, every object-level check in place, and nothing secret in the bundle.',
		blocks: [
			{
				type: 'p',
				text: 'Not a penetration test — a walk through the eight categories that actually cause incidents in applications shaped like this one. Two of them found something real in this project.'
			},

			{ type: 'h3', id: 'bola', text: '1. Object-level authorisation' },
			{
				type: 'p',
				text: 'The number one entry in the OWASP API list, and the one this app is most exposed to: every URL contains somebody else\'s identifier.'
			},
			{
				type: 'ul',
				items: [
					'`/manage/[slug]` → `requireStaff(slug)` checks membership, not just sign-in.',
					'`removeHours({ ruleId })` → loads the rule, checks its staff member belongs to **this** business, then checks the viewer may manage that person. Three checks, because a rule id alone proves nothing.',
					'`setStaffService` → `requireOwner`, and the staff and service ids are both re-scoped to the owner\'s business.',
					'`/booking/[token]` → the token *is* the credential; nothing else is trusted.'
				]
			},
			{
				type: 'warn',
				text: 'The pattern to look for in your own code: any handler that takes an id and trusts it. "The client sent us this id, so the client must be allowed to have it" is the whole bug, and it reads as perfectly reasonable code.'
			},

			{ type: 'h3', id: 'inputs', text: '2. Every input, at the boundary' },
			{
				type: 'p',
				text: 'Every remote function that accepts input validates it with a schema at the boundary. The one function without a schema is `signOut`, which takes no argument at all — there is nothing to validate. A first pass worth running on your own project: count the declarations, then count the ones with a schema visibly in place.'
			},
			{
				type: 'terminal',
				code: `grep -rn "export const .* = \\(query\\|command\\|form\\)(" src/ | wc -l
grep -rn "export const .* = \\(query\\|command\\|form\\)(v\\.\\|export const .* = \\(query\\|command\\|form\\)([a-zA-Z]*Schema" src/ | wc -l`
			},
			{
				type: 'p',
				text: 'On this codebase those print 18 and 10 — and not one of the eight gaps is a missing schema. Five declarations wrap, so the schema sits on the next line where the grep cannot see it; two schemas are named `cancelArgs` and `noteArgs` rather than `…Schema`; and `signOut` genuinely takes nothing. That is what a naive grep is: a prompt for an audit, not a verdict. Run it, then chase every difference to its reason — the pass is finished when each gap has an explanation, and the explanation is never "we forgot".'
			},

			{ type: 'h3', id: 'enumeration', text: '3. What the errors give away' },
			{
				type: 'ul',
				items: [
					'Wrong password and unknown email produce the **identical** message. Distinguishing them turns the sign-in form into a tool for discovering which of your customers have accounts. Two end-to-end tests assert this.',
					'"You do not work here" is a 404, so `/manage/<guess>` cannot be used to enumerate the platform\'s businesses.',
					'A malformed manage token is rejected on shape before it becomes a query — no timing difference between "badly formed" and "not found".'
				]
			},

			{ type: 'h3', id: 'redirects', text: '4. The open redirect' },
			{
				type: 'code',
				file: 'src/routes/sign-in/auth.remote.ts',
				lang: 'ts',
				code: `
const SAFE_REDIRECT = /^\\/(?!\\/)[^\\s]{0,512}$/;

// …

redirectTo: v.optional(
	v.pipe(
		v.string(),
		v.transform((value) => (SAFE_REDIRECT.test(value) ? value : HOME))
	),
	HOME
)`
			},
			{
				type: 'p',
				text: 'One leading slash, and only one. `//evil.example` is the case that catches people out: it begins with a slash, passes a naive `startsWith(\'/\')` check, and is a protocol-relative URL that leaves your site — moments after somebody typed their password, from a link that genuinely began with your domain.'
			},
			{
				type: 'note',
				text: 'We **sanitise** rather than reject. Rejecting is equally safe but worse to be on the end of: the value lives in a hidden field the person cannot see or correct, so a crafted link would leave them unable to sign in at all.'
			},

			{ type: 'h3', id: 'secrets', text: '5. Nothing secret in the bundle' },
			{
				type: 'terminal',
				code: `pnpm run build
grep -rn "BETTER_AUTH_SECRET\\|DATABASE_AUTH_TOKEN" .svelte-kit/output/client/ || echo "clean"`
			},
			{
				type: 'p',
				text: 'SvelteKit\'s env system makes this hard to get wrong — `public: true` is something you have to type — but running the grep costs five seconds and the failure mode is a credential in a JavaScript file served to the internet.'
			},

			{ type: 'h3', id: 'demo-creds', text: '6. What the pages themselves give away' },
			{
				type: 'p',
				text: 'Running that grep on this project turns up exactly one hit: the string `halfpast-demo-2026`, which is the seeded demo password printed helpfully next to the sign-in form.'
			},
			{
				type: 'p',
				text: 'That is a teaching convenience and a block of working owner credentials on a public page. Both are true, so it has to go — and the first attempt at removing it is instructive, because it does not work.'
			},
			{
				type: 'code',
				file: 'the obvious fix, which is not one',
				lang: 'svelte',
				code: `
{#if dev}
	<div class="demo">
		<p><code>ada@willowlane.test</code> — owner</p>
		<p>Password <code>halfpast-demo-2026</code></p>
	</div>
{/if}`
			},
			{
				type: 'p',
				text: '`dev` from `$app/env` is `false` in a production build, so the block never renders. Run the grep again anyway.'
			},
			{
				type: 'terminal',
				code: `$ grep -rl "halfpast-demo-2026" .svelte-kit/output/client/
.svelte-kit/output/client/_app/immutable/nodes/3.CEdgLdeS.js
.svelte-kit/output/client/_app/immutable/nodes/12.NvAhVVEo.js`
			},
			{
				type: 'warn',
				text: 'Still there, in both files. Svelte hoists a component\'s markup into **module-level template strings**, so the literal survives even though the branch it belongs to never runs. `{#if dev}` hid the credentials from the screen and left them in a JavaScript file anybody can open. Hidden is not removed — and the only reason we know is that we ran the grep instead of trusting the reasoning.'
			},
			{
				type: 'p',
				text: 'So the credentials move to the one place that cannot be deployed by accident: the output of the seed script. Anybody who can run `pnpm run db:seed` can read them; no deployed copy of the page carries a working owner password.'
			},
			{
				type: 'note',
				text: 'The general lesson is bigger than this one string. **A conditional that hides content is not a conditional that removes it.** If something must not ship, it has to be absent from the source that gets compiled — not guarded, not hidden, not behind a flag. And the way you find out which of the two you built is by grepping the build output.'
			},

			{ type: 'h3', id: 'headers', text: '7. Headers and the transport' },
			{
				type: 'code',
				file: 'src/hooks.server.ts',
				lang: 'ts',
				code: `
const response = await resolve(event);

// Never let a browser guess a response is HTML when we said it was not.
response.headers.set('X-Content-Type-Options', 'nosniff');
// Do not leak the path a customer came from to another site.
response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
// We use none of these. Saying so is free.
response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

return response;`
			},
			{
				type: 'ul',
				items: [
					'`referrer-policy` matters more than usual here: without it, a manage link\'s **token** travels in the `Referer` header to any external site the page links to.',
					'CSRF is handled by SvelteKit via `paths.origin` — which is why getting that setting right in chapter 15 was a security fix, not only a bug fix.',
					'Cookies are `httpOnly` and `sameSite: \'lax\'` by Better Auth\'s defaults, and `secure` whenever `ORIGIN` is https, because `auth.ts` sets `useSecureCookies` from it. Verify all three in the browser rather than assuming them.'
				]
			},

			{ type: 'h3', id: 'rate', text: '8. What we deliberately did not build' },
			{
				type: 'p',
				text: 'There is no rate limiting on the booking endpoint. For a single-salon deployment behind a host that already does connection-level limiting, that is a defensible choice — and stating it is the point. An unwritten decision is indistinguishable from an oversight.'
			},
			{
				type: 'p',
				text: 'If Halfpast became multi-tenant and public, the list to work through would be: per-IP limits on booking and sign-in, email verification before a booking holds a slot, and an audit log on the owner screens.'
			},

			{
				type: 'checkpoint',
				text: 'You have walked all eight categories against your own code, and written down the ones you decided not to address and why.'
			}
		]
	},

	{
		slug: 'shipping-it',
		title: 'Shipping it',
		summary:
			'The build, the environment, the one adapter setting that ruins your day, and what to check afterwards.',
		goal: 'A deployed app that survives a restart, a clock change and a Node upgrade.',
		blocks: [
			{
				type: 'p',
				text: 'Everything green locally. Four things stand between that and a URL somebody can use.'
			},

			{ type: 'h3', id: 'checks', text: '1. The gate' },
			{
				type: 'code',
				file: 'package.json',
				lang: 'json',
				code: `
"scripts": {
	…
	"check": "svelte-kit sync && svelte-check --tsconfig ./tsconfig.json",
	…
	"lint": "prettier --check . && eslint --flag unstable_native_nodejs_ts_config .",
	…
	"test:unit": "vitest",
	…
	"test:e2e": "node scripts/prepare-e2e-db.ts && playwright test",
	"verify": "npm run check && npm run lint && npm run test:unit -- --run && npm run build && npm run test:e2e",
	…
}`
			},
			{
				type: 'p',
				text: 'One command. If `pnpm run verify` is green, the thing is deployable; if it is not, nothing else matters. Put it in CI and make it required.'
			},

			{ type: 'h3', id: 'origin', text: '2. The adapter setting that ruins your day' },
			{
				type: 'warn',
				text: 'Up to v5, `@sveltejs/adapter-node` read the trusted origin from an `ORIGIN` environment variable at runtime. v6, the adapter for SvelteKit 3, no longer does: the origin is baked in at **build time** from `paths.origin` in the `sveltekit()` options. Leave that unset and the adapter rebuilds the origin from request headers, assuming `https` unless `PROTOCOL_HEADER` says otherwise. Serve the built server over plain HTTP — `node build` on localhost, a container on a private network — and it computes `https://…` while the browser sends `http://…`, so every form post and remote call returns 403 "Cross-site remote requests are forbidden", from a perfectly healthy-looking app. Behind a proxy that terminates TLS, setting `PROTOCOL_HEADER=x-forwarded-proto` and `HOST_HEADER=x-forwarded-host` is the other way out.'
			},
			{
				type: 'code',
				file: 'vite.config.ts',
				lang: 'ts',
				code: `
sveltekit({
	// …
	paths: { origin: env.PUBLIC_ORIGIN },
	// …
}),`
			},
			{
				type: 'p',
				text: 'Because it is baked in at build time, `PUBLIC_ORIGIN` must be correct **when you build**, not when you start. That catches people whose CI builds an artefact and whose deploy step sets the environment.'
			},
			{
				type: 'p',
				text: 'And `PUBLIC_ORIGIN` is, with `PUBLIC_DEFAULT_TIME_ZONE`, all the build needs to know. SvelteKit validates every variable in `src/env.ts` when you build, because it analyses the app by running it, and the two `static: true` ones have to be real: "the build time value is inlined into the bundle". The three private, dynamic ones — `DATABASE_URL`, `ORIGIN` and `BETTER_AUTH_SECRET` — are read from the environment when the server starts, and chapter 15 used the docs\' own opt-out, `building` from `$app/env`, so that they may be missing while building and are required the moment the server boots.'
			},
			{
				type: 'p',
				text: 'The two modules that read them honour the same flag. The database module opens an in-memory database while building and skips its pragmas, and `auth.ts` hands Better Auth a throwaway secret; neither reaches anything real. So the build command names what the build uses, and nothing else:'
			},
			{
				type: 'terminal',
				code: `PUBLIC_ORIGIN=https://halfpast.example \\
PUBLIC_DEFAULT_TIME_ZONE=Europe/London \\
pnpm run build`
			},
			{
				type: 'p',
				text: 'We ran exactly that, in a copy of the project with no `.env` and none of the private variables set: the build finished, and no database file appeared. Better Auth prints one warning on the way, that its base URL is not set, which is true while building and stops being true when the server starts with `ORIGIN`. Starting the result the same way, without the private variables, stops at once with SvelteKit\'s `env_invalid` naming all three — the check has moved to where it belongs, not gone.'
			},
			{
				type: 'why',
				title: 'Why not hand the build placeholders',
				text: 'That was this chapter\'s first answer, and it is still the one you will find in a great many projects. Without the opt-out, a build given only the public variables stopped at `Analysing routes` with `env_invalid`, so the recipe fed it `DATABASE_URL=:memory:`, a dummy `ORIGIN` and a made-up secret. Each placeholder had a trap. `DATABASE_URL=placeholder` got past validation and then failed the build with `LibsqlError: URL_INVALID` from a generated chunk, because the database module handed it to `createClient` the moment it loaded. And a URL libSQL could parse was used, not merely checked: a `file:` URL created the file, and a remote one was sent the WAL pragma, so a build run with production\'s environment loaded talked to production. Placeholders made the build need to know about variables it has no use for. `building` makes it not need them.'
			},

			{ type: 'h3', id: 'deps', text: '3. Dependencies versus devDependencies' },
			{
				type: 'p',
				text: '`adapter-node` bundles `devDependencies` into the server build, with Rolldown since v6, and leaves `dependencies` to be installed beside it. `@libsql/client` loads a native binary at runtime and cannot be bundled.'
			},
			{
				type: 'code',
				file: 'package.json',
				lang: 'json',
				code: `
"dependencies": {
	…
	"@libsql/client": "^0.18.0",
	"better-auth": "^1.7.32",
	"drizzle-orm": "^0.45.4",
	…
}`
			},
			{
				type: 'code',
				file: 'vite.config.ts',
				lang: 'ts',
				code: `
ssr: {
	// …
	external: ['@libsql/client', 'libsql']
},`
			},
			{
				type: 'p',
				text: 'Both are needed. Get it wrong and the app builds, deploys, starts, and dies on the first request with `Cannot find module \'@libsql/linux-x64-gnu\'`.'
			},

			{ type: 'h3', id: 'node', text: '4. Pin the runtime' },
			{
				type: 'code',
				file: 'package.json',
				lang: 'json',
				code: `
"engines": {
	"node": ">=26.15.1"
},
"packageManager": "pnpm@12.31.0",`
			},
			{
				type: 'code',
				file: '.nvmrc',
				lang: 'text',
				code: '26.15.1'
			},
			{
				type: 'p',
				text: 'This app depends on the runtime\'s time zone database and on `Intl`, so "whatever Node the host feels like" is a real risk. Pinning also makes the ICU-version problem from chapter 32 a decision you make rather than one that happens to you.'
			},

			{ type: 'h3', id: 'migrations', text: 'Migrations on deploy' },
			{
				type: 'terminal',
				code: 'pnpm exec drizzle-kit migrate && node build/index.js'
			},
			{
				type: 'p',
				text: 'Migrations run before the server starts, and they run from the checked-in SQL — never from `drizzle-kit push`, which compares your schema file to the live database and decides what to do about the difference. That is a fine command for your laptop and a terrible one to point at production.'
			},

			{ type: 'h3', id: 'afterwards', text: 'What to check once it is up' },
			{
				type: 'ol',
				items: [
					'**View source on the booking page.** The studio name and services should be in the HTML. If you see "Loading…", a `pending` snippet has escaped onto a page-level boundary.',
					'**Book something.** Then book the same slot from a second browser and confirm the refusal is polite.',
					'**Check the diary updates live** in a window you have left open.',
					'**Set your phone to another time zone** and load the booking page. The times should move; the studio\'s zone should be named.',
					'**Restart the process.** Everything should still be there — and `PRAGMA journal_mode` should still say `wal`.'
				]
			},

			{ type: 'h3', id: 'end', text: 'What you built' },
			{
				type: 'p',
				text: 'A booking platform that tells the truth about time, cannot double-book, updates itself, works without JavaScript, and is tested well enough that you would deploy it on a Friday.'
			},
			{
				type: 'p',
				text: 'The three ideas worth carrying to the next thing you build, none of which are about SvelteKit:'
			},
			{
				type: 'ol',
				items: [
					'**Know which layer is the guarantee.** Halfpast has three defences against double-booking and exactly one of them is load-bearing. Being able to say which is the difference between a system you trust and one you hope about.',
					'**Make the invisible testable.** `now` is an argument, the availability engine is pure, and both daylight-saving transitions run in a fifth of a second. Nothing else about this project would have been provable otherwise.',
					'**A client-side check is a courtesy; a server-side check is a control.** Build both, and write the test that removes the courtesy.'
				]
			},

			{
				type: 'checkpoint',
				text: '`pnpm run verify` is green, the app is deployed, and all five post-deploy checks pass.'
			}
		]
	}
];
