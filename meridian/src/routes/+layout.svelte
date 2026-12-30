<script lang="ts">
	/*
	 * Fonts come from fontsource: each import is a stylesheet of `@font-face`
	 * rules with `unicode-range`, so a browser downloads the latin subset and
	 * nothing else. `standard.css` is Fraunces with both its weight and its
	 * optical-size axes; `hooks.server.ts` preloads exactly these two files.
	 */
	import '@fontsource-variable/fraunces/standard.css';
	import '@fontsource-variable/inter/index.css';
	import '#lib/styles/index.css';

	import { onMount } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { afterNavigate, beforeNavigate, onNavigate } from '$app/navigation';
	import { updated } from '$app/state';
	import { Toaster } from 'svelte-sonner';
	import { CheckCircleIcon, WarningCircleIcon } from 'phosphor-svelte';
	import { reducedMotion } from '#lib/motion/prefers.svelte.ts';
	import { fireAndForget } from '#lib/remote/fire-and-forget.ts';
	import UpdateBanner from '#lib/ui/UpdateBanner.svelte';
	import { theme } from '#lib/ui/theme.svelte.ts';
	import type { LayoutProps } from './$types';

	/*
	 * THE ROOT LAYOUT KNOWS NOBODY
	 * ============================
	 *
	 * No header here, and no `load`. The header shows who is signed in, and
	 * a layout that loads the signed-in person cannot sit above a prerendered
	 * page: the page is rendered once, at build time, with nobody signed in,
	 * and that answer is baked into its data. So the application pages live
	 * in the `(site)` group, which has the `load` and the header, and the
	 * guides — prerendered, shipped without JavaScript — live outside it with
	 * a chrome of their own that does not claim to know who you are.
	 *
	 * What is left here is what every page shares: fonts, the stylesheet, the
	 * theme, the toaster, view transitions, the deploy banner, and the check
	 * for a new service worker.
	 */
	let { children }: LayoutProps = $props();

	/*
	 * VIEW TRANSITIONS
	 * ----------------
	 * `onNavigate` runs before every client-side navigation. Wrapping the
	 * completion in `document.startViewTransition` lets the browser cross-fade
	 * the old page into the new one — and lets any element with a
	 * `view-transition-name` (a trip card becoming a trip header) morph.
	 * Browsers without the API get an ordinary navigation, and so do people
	 * who prefer reduced motion: for them no transition is started at all.
	 * Gating only the CSS is not enough — the browser's own default for a
	 * view transition is a 250ms cross-fade and a position-and-size morph
	 * of every named element, and those run unless something says
	 * otherwise. Not starting the transition is the only "otherwise" that
	 * covers all of them.
	 *
	 * SvelteKit 3 runs the navigation hooks for shallow routing too — a
	 * `goto(url, { shallow: true })` that only pushes `page.state`, which is
	 * how the trip page opens its stop dialog — and a cross-fade over a page
	 * that did not change is a flicker, so those are let through untouched.
	 *
	 * `shallow` alone is not the test, though. Kit also sets it on a
	 * `popstate`: Back or Forward onto an entry that a shallow `goto` made,
	 * after the person has been to another page. That one renders the
	 * entry's page afresh — a real navigation, with a transition worth
	 * playing and chunks to fetch — so it must not be skipped. What tells
	 * the two apart is `type === 'goto'`, the pair the documentation names
	 * ("`navigation.type === 'goto'` and `navigation.shallow === true`").
	 * Comparing `from` with `to` would not: `goto('/photos/123', { shallow:
	 * true })`, the documentation's own modal, changes the address and not
	 * the page. (Back from the dialog to the entry it was opened on runs no
	 * hooks at all — Kit only updates `page.state`.)
	 */
	const isShallowGoto = ({ shallow, type }: { shallow: boolean; type: string }) =>
		shallow && type === 'goto';

	onNavigate((navigation) => {
		if (isShallowGoto(navigation)) return;
		if (!document.startViewTransition || reducedMotion.current) return;
		return new Promise((resolve) => {
			const transition = document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
			});
			// Resizing can cancel the snapshots. Let navigation finish without the fade.
			transition.ready.catch(() => resolve());
		});
	});

	/*
	 * A new version was deployed while this tab was open. Client-side
	 * navigation would ask for chunks that no longer exist, so the next
	 * navigation becomes a full page load. `version.pollInterval` in
	 * `vite.config.ts` is what makes `updated.current` flip.
	 *
	 * Not for a shallow `goto`, though: that asks for no chunk at all, and
	 * turning "open a dialog" into a reload because a deploy happened would
	 * lose whatever the person was typing. The next real navigation
	 * reloads — including a `popstate` onto a shallow entry from another
	 * page, which does fetch the page it renders.
	 */
	beforeNavigate((navigation) => {
		const { willUnload, to } = navigation;
		if (isShallowGoto(navigation)) return;
		if (updated.current && !willUnload && to?.url) location.href = to.url.href;
	});

	/*
	 * A NEW SERVICE WORKER AFTER A DEPLOY
	 * -----------------------------------
	 * The browser looks for a new `service-worker.js` on a full page load
	 * within its scope, and a client-side navigation is not one — so a tab
	 * that stays open across a deploy would go on with the old worker, and
	 * the old worker's copies, for as long as it stays open. Asking on every
	 * navigation is the pattern SvelteKit's documentation gives. A new
	 * worker found this way installs in the background and takes over when
	 * every tab the old one controls has closed; it does not swap itself in
	 * under a page that is open.
	 *
	 * Three changes from the documentation's version. With no network there
	 * is nothing to look for, so it does not ask — `afterNavigate` also runs
	 * when a page hydrates, and a page read offline hydrates too. A shallow
	 * `goto` does not ask either: opening the stop dialog is not a visit
	 * to a page, and `afterNavigate` runs for it, so every open would
	 * fetch `service-worker.js` for nothing. And a check that fails for any
	 * other reason fails quietly: it is a background chore, and the next
	 * navigation asks again.
	 */
	afterNavigate(async (navigation) => {
		if (isShallowGoto(navigation) || !('serviceWorker' in navigator) || !navigator.onLine) return;
		const registration = await navigator.serviceWorker.getRegistration();
		if (registration) fireAndForget(registration.update(), 'service worker update check');
	});

	/*
	 * One attribute that says "the JavaScript is running". `onMount` in the
	 * root layout fires once the whole tree has hydrated, so anything that
	 * must wait for that — a stylesheet hiding a JavaScript-only control, or
	 * the end-to-end test that proves typing before hydration is safe — has
	 * something honest to wait for.
	 */
	onMount(() => {
		document.documentElement.dataset.hydrated = '';
	});

	/*
	 * WHERE A TOAST GOES
	 * ------------------
	 * On a phone, the bottom of the screen is where the stop sheet opens and
	 * closes, so a toast there ("Stop added") appeared under the sheet that
	 * was leaving. Toasts sit under the header instead, and move down by the
	 * banner's height when a deploy banner is up — the banner lives there too.
	 * On a wide screen the bottom-right corner is free, and that is where
	 * they go. svelte-sonner reads `mobileOffset`, not `offset`, below 600px,
	 * so the same value goes to both — or a phone's toast sat 16px from the
	 * top, over the brand and the menu button — and it names the top alone:
	 * a single value would push the sides in by a header's height too.
	 *
	 * The toaster is `unstyled`: the classes below are ours, in `base.css`,
	 * so a toast is a tier-3 surface like every other overlay. A success
	 * (`toast.success`) wears a check in `--ok`, an error a warning circle in
	 * `--coral`, both Phosphor like every other icon in the product. The
	 * list sits on `--z-toast`, above dialogs and below the skip link.
	 */
	const wide = new MediaQuery('(min-width: 48em)');
	/* Under the header on a narrow screen — top only; the sides keep the 16px gutter. */
	const offset = $derived(
		wide.current
			? 'var(--space-5)'
			: {
					top: updated.current
						? 'calc(var(--header-h) + 5.5rem)'
						: 'calc(var(--header-h) + var(--space-2))',
					right: 'var(--gutter)',
					left: 'var(--gutter)'
				}
	);
</script>

{@render children()}

<Toaster
	position={wide.current ? 'bottom-right' : 'top-center'}
	theme={theme.resolved}
	{offset}
	mobileOffset={offset}
	style="z-index: var(--z-toast)"
	duration={3200}
	visibleToasts={3}
	expand={false}
	closeButton={wide.current}
	toastOptions={{
		unstyled: true,
		classes: {
			toast: 'toast',
			title: 'toast__title',
			description: 'toast__desc',
			closeButton: 'toast__close',
			success: 'toast--ok',
			error: 'toast--error'
		}
	}}
>
	{#snippet successIcon()}<CheckCircleIcon size={18} weight="fill" aria-hidden="true" />{/snippet}
	{#snippet errorIcon()}<WarningCircleIcon size={18} weight="fill" aria-hidden="true" />{/snippet}
</Toaster>

{#if updated.current}
	<UpdateBanner />
{/if}

<style>
	:global(body) {
		display: flex;
		flex-direction: column;
	}

	/*
	 * The page cross-fades: the old one leaves fast (120ms, easing in), the
	 * new one arrives a little slower (200ms, easing out). The header is
	 * excluded: it has its own `view-transition-name`, and its group is told
	 * not to animate — the one element that should feel fixed stays fixed.
	 * Under reduced motion `onNavigate` above starts no transition, so none
	 * of this runs and the navigation is a cut; the media query is the
	 * second lock on the same door.
	 */
	@media (prefers-reduced-motion: no-preference) {
		:global(::view-transition-old(root)) {
			animation: 120ms var(--ease-in) both fade-out;
		}
		:global(::view-transition-new(root)) {
			animation: 200ms var(--ease-out) both fade-in;
		}
		:global(::view-transition-group(header)) {
			animation: none;
		}
		:global(::view-transition-group(trip-title)) {
			animation-duration: var(--dur-4);
		}
		/* The trip's panel: the old tab fades out, the new one rises 4px into place. */
		:global(::view-transition-old(trip-panel)) {
			animation: 120ms var(--ease-in) both fade-out;
		}
		:global(::view-transition-new(trip-panel)) {
			animation: 200ms var(--ease-out) both rise-in;
		}
	}

	@keyframes fade-in {
		from {
			opacity: 0;
		}
	}
	@keyframes fade-out {
		to {
			opacity: 0;
		}
	}
	@keyframes rise-in {
		from {
			opacity: 0;
			translate: 0 4px;
		}
	}
</style>
