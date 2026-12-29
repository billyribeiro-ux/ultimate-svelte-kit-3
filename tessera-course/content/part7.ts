/**
 * PART 7 — SvelteKit 3 in anger
 * (chapters 30–34)
 *
 * Remote functions, live queries, progressive forms, the two universal hooks,
 * and an i18n layer with no library in it. This is the part of the course that
 * is most specifically about the framework — and the running theme is that the
 * new APIs mostly let you delete a category of bug rather than write less code.
 */

export const part7: import('../../tools/course.ts').Chapter[] = [
	{
		slug: 'remote-functions',
		title: 'Remote functions',
		summary:
			'`query`, `command` and `form` from `$app/server` — what replaces most of an API, and the one job left for a real endpoint.',
		goal: 'Call the server as if it were a function, with validation, CSRF and types for free.',
		blocks: [
			{
				type: 'p',
				text: 'Tessera has exactly two API routes. Everything else that would have been an endpoint is a **remote function**: an `async` function you export from a `.remote.ts` file and *import into a component*, where calling it performs a typed, validated, CSRF-protected request.'
			},
			{
				type: 'code',
				file: 'src/lib/remote/sync.remote.ts',
				lang: 'ts',
				code: `
/**
 * SYNC
 * ====
 *
 * The client's two outbound calls. Everything inbound arrives on the SSE stream
 * in \`routes/api/boards/[board]/stream/+server.ts\`.
 *
 * Both are \`command()\` rather than \`form()\` or a hand-written endpoint, which
 * buys three things without any code: the payload is validated by the same
 * valibot schema the client imports, the CSRF origin check runs, and the call is
 * typed end to end so a change to \`PushSchema\` breaks the caller at build time.
 */`
			},
			{
				type: 'p',
				text: 'Three things without any code: the payload is validated by the same valibot schema the client imports, the CSRF origin check runs, and the call is typed end to end — so a change to `PushSchema` breaks the caller at build time rather than at runtime in production.'
			},
			{
				type: 'code',
				file: 'src/lib/remote/sync.remote.ts',
				lang: 'ts',
				code: `
/**
 * Push a batch of operations.
 *
 * Returns the board's watermark, which is the *only* thing the client advances
 * its cursor to. Advancing per operation is how a gap gets skipped — see the
 * note in \`crdt/version.ts\`, which cost an afternoon.
 */
export const pushOps = command(PushSchema, async ({ boardId, actor, ops }) => {
	const user = requireUser();

	const access = await requireAccess(boardId, user.id, 'editor').catch((thrown: unknown) => {
		if (thrown instanceof AccessError) error(thrown.status, thrown.message);
		throw thrown;
	});

	try {
		return await ingest({ boardId, userId: user.id, role: access.role, actor, ops });
	} catch (thrown) {
		/*
		 * A refusal is data, not a crash.
		 *
		 * The client has already applied these operations locally — that is what
		 * local-first means — so it needs a status it can act on: 403 means "stop
		 * and reload", 422 means "your clock is wrong and this will keep happening".
		 * A 500 would tell it to retry forever.
		 */
		if (thrown instanceof IngestError) error(thrown.status, thrown.message);
		throw thrown;
	}
});`
			},
			{
				type: 'why',
				title: 'A refusal is data, not a crash',
				text: 'The client has already applied these operations locally — that is what local-first means — so it needs a status it can *act on*. 403 means "stop and reload". 422 means "your clock is wrong and this will keep happening". A 500 would tell it to retry forever, which for a permanent failure is a client that hammers the server until the tab closes. The `IngestError` → `error(status, message)` translation is three lines and it is what makes `#onPushFailure` in chapter 23 able to distinguish retryable from not.'
			},

			{ type: 'h3', id: 'query', text: '`query`' },
			{
				type: 'code',
				file: 'src/lib/remote/boards.remote.ts',
				lang: 'ts',
				code: `
/**
 * Open a board.
 *
 * Returns a \`LoadedBoard\`, which is a class registered with the \`transport\`
 * hook — so the browser gets an object that can \`hydrate()\` itself into a
 * reactive document rather than a bag of fields plus a convention.
 */
export const openBoard = query(boardId, async (id) => {
	const user = requireUser();

	const access = await requireAccess(id, user.id, 'viewer').catch(rethrow);

	const rows = await db
		.select({ title: board.title, snapshot: board.snapshot, snapshotSeq: board.snapshotSeq })
		.from(board)
		.where(eq(board.id, id))
		.limit(1);

	const found = rows[0];
	if (!found) error(404, 'No such board.');

	return new LoadedBoard(
		id,
		found.title,
		found.snapshot ? parseSnapshot(JSON.parse(found.snapshot)) : emptySnapshot(),
		found.snapshotSeq,
		access.role
	);
});`
			},
			{
				type: 'p',
				text: 'Note how little it does. It reads a row and returns it. It does **not** replay operations, build a document, or hold a CRDT in memory — the client streams everything after that sequence and applies it itself, which it has to be able to do anyway because that is the same path every subsequent edit takes.'
			},
			{
				type: 'code',
				file: 'src/lib/remote/boards.remote.ts',
				lang: 'ts',
				code: `
/**
 * BOARDS
 * ======
 *
 * Opening a board deliberately does almost nothing.
 *
 * The server returns the stored snapshot and the sequence it is current to, and
 * stops. It does not replay operations, does not build a document, does not hold
 * a CRDT in memory. The client streams everything after that sequence from
 * \`/api/boards/[board]/stream\` and applies it itself — which it has to be able
 * to do anyway, because that is the same path every subsequent edit takes.
 *
 * The alternative is a server that materialises the current state on every open.
 * It looks tidier and it means the server now has an opinion about the document,
 * which has to agree with the client's opinion forever. When two authorities
 * disagree about a CRDT, the one with the database usually wins, and the user's
 * unsynced work is what loses.
 */`
			},
			{
				type: 'warn',
				text: 'The alternative — a server that materialises the current state on every open — looks tidier and gives the server an **opinion about the document**, which then has to agree with the client’s opinion forever. When two authorities disagree about a CRDT, the one with the database usually wins, and the user’s unsynced work is what loses.'
			},

			{ type: 'h3', id: 'awaiting-the-board', text: 'Awaiting the board, and what a boundary is handed' },
			{
				type: 'p',
				text: 'The page learns which board to open from its props, not from a global. SvelteKit generates a `$types` module beside every route, and its `PageProps` types both things a page is given: `data`, from the load functions above it, and `params`, from the URL — for this route, `{ lang?: Locale; board: string }`.'
			},
			{
				type: 'code',
				file: 'src/routes/[[lang=locale]]/boards/[board]/+page@.svelte',
				lang: 'svelte',
				code: `
/*
 * \`PageProps\`, generated for this route: \`data\` and \`params\`, both typed.
 *
 * \`params.board\` is a \`string\` here — the route is \`[board]\`, so it is never
 * missing — where the global \`page.params.board\` from \`$app/state\` is
 * \`string | undefined\` and needs a \`!\` to call anything with.
 */
let { data, params }: PageProps = $props();`
			},
			{
				type: 'p',
				text: 'This page used to read `page.params.board!` from `$app/state`. The global `page` is typed for every route at once, so `board` is `string | undefined` there, and calling anything with it took a `!` — an assertion that can be wrong, about a value this route already guarantees. The props are typed for *this* route. A hand-written `interface Props { data: PageData }` is the older spelling of half the same thing: the documentation marks it legacy, “before 2.16.0”, and every route component in Tessera now takes `PageProps` or `LayoutProps` instead.'
			},
			{
				type: 'p',
				text: 'Then the query: **derived** from that parameter in the script, and **awaited** in the markup, inside a `<svelte:boundary>`.'
			},
			{
				type: 'code',
				file: 'src/routes/[[lang=locale]]/boards/[board]/+page@.svelte',
				lang: 'svelte',
				code: `
/**
 * \`+page@.svelte\` — the \`@\` resets the layout.
 *
 * This page inherits the root layout only, skipping the marketing chrome from
 * \`[[lang=locale]]/+layout.svelte\`. An editor that is meant to fill the screen
 * should not have a site header above it, and the alternative — a layout that
 * hides itself when the URL looks like a board — is a conditional in a
 * component that has no business knowing about routes.
 *
 * The query is \`$derived\`, because SvelteKit reuses this component when the
 * URL goes from one board to another: same route, new \`params\`. Called once,
 * \`openBoard(...)\` would capture whichever board was open when the component
 * mounted and go on showing it. Derived, it re-runs when \`params.board\`
 * changes — the same reason \`Comments.svelte\` derives its query.
 *
 * And it is *awaited* in the markup below, inside the boundary, rather than
 * read through \`board.current\`. \`.current\` never throws: a query that fails
 * leaves it \`undefined\` and puts the error on \`board.error\`, so a boundary
 * around \`{#if board.current}\` never reaches its \`failed\` snippet, and a
 * board that does not exist renders as an empty screen. \`await\` is what hands
 * the rejection — \`openBoard\`'s "No such board." — to the boundary.
 */
const board = $derived(openBoard(params.board));

/**
 * The headline above the server's own message.
 *
 * Only 404 has its own. \`openBoard\` needs \`viewer\`, the lowest role, so a
 * signed-in person either has access or gets "No such board." — never a 403 —
 * and a signed-out one never gets this far: \`+page.server.ts\` sends them to
 * sign in first.
 */
const heading = (status: number) => (status === 404 ? t.errors.notFound : t.errors.generic);`
			},
			{
				type: 'why',
				title: 'Why `$derived`',
				text: 'SvelteKit reuses a page component when the URL changes but the route does not: going from `/boards/a` to `/boards/b` keeps this instance and hands it new `params`. A query called once — `const board = openBoard(params.board)` — would go on showing board `a`. `$derived` re-runs the call when `params.board` changes, and the compiler agrees: a plain `const` that reads a prop earns a warning that it “only captures the initial value”. It is the documentation’s own idiom for a query with an argument — `let { params } = $props(); const post = $derived(await getPost(params.slug));` — with one difference, explained next: the `await` here is in the markup rather than the script.'
			},
			{
				type: 'p',
				text: 'The `await` lives in the markup because of where its boundary is. An `await` in the *script* suspends the whole component, so the boundary in its own markup could not catch it; the wait and the failure would belong to whatever is above. Awaited inside the page’s own `<svelte:boundary>`, it gives that boundary both of its jobs: until the promise resolves it shows its `pending` snippet, and if the promise rejects it shows its `failed` snippet instead. In the documentation’s words, “until the promise resolves — and if it errors — the nearest `<svelte:boundary>` will be invoked.”'
			},
			{
				type: 'code',
				file: 'src/routes/[[lang=locale]]/boards/[board]/+page@.svelte',
				lang: 'svelte',
				code: `
<svelte:boundary>
	<Workspace loaded={await board} {t} locale={data.locale} />

	{#snippet pending()}
		<p class="state">{t.sync.connecting}</p>
	{/snippet}

	<!--
		\`error\` is an \`App.Error\` — \`{ status, message }\` plus this app's \`id\` —
		because SvelteKit runs everything a boundary catches through \`handleError\`
		first. So the server's words are its \`message\`; \`String(error)\` prints
		"[object Object]". Svelte types \`error\` as \`unknown\`, since it cannot know
		what SvelteKit's \`transformError\` returns, which is what the cast is for.
	-->
	{#snippet failed(error)}
		{const caught = $derived(error as App.Error)}
		<div class="state">
			<p>{heading(caught.status)}</p>
			<p class="state__detail">{caught.message}</p>
		</div>
	{/snippet}
</svelte:boundary>`
			},
			{
				type: 'note',
				text: '`{const caught = $derived(error as App.Error)}` is a **declaration tag**: a `const` (or `let`) written in markup, which names a value for everything after it in the same scope. Since Svelte 5.56 it is how markup declares a value, and the older `{@const}` tag is, in the documentation’s words, “considered legacy — use declaration tags instead.” The `$derived` is not decoration. A bare `{const}` is evaluated once, when the tag is reached, and the documentation’s rule is that “when values should be reactive, you can use `$state` and `$derived`” — which is what keeps `caught` in step with the `error` it reads. Chapter 31 uses one to name an awaited list, and chapter 36 one inside an `{#each}`, where its scope matters.'
			},
			{
				type: 'why',
				title: 'Why `await`, and not `.current`',
				text: 'A query also has `current`, `loading` and `error` properties, and `current` looks like the simpler thing to read: `{#if board.current}<Workspace … />{/if}`. That is what this page first did, and a board that did not exist rendered as an empty screen. **`.current` never throws.** A query that fails leaves it `undefined` and puts the error on `.error`, so nothing inside the boundary ever fails and its `failed` snippet never runs — the person sees a blank page and nothing is logged anywhere. `await` is what hands the rejection to the boundary.'
			},
			{
				type: 'p',
				text: 'What arrives in `failed` is worth knowing exactly, because it is not the value that was thrown. SvelteKit passes everything a boundary catches through the `handleError` hook first, so the snippet receives an **`App.Error`**: `{ status, message }`, plus whatever fields you declared in `app.d.ts` — here the correlation `id`. The server’s `error(404, \'No such board.\')` arrives as `{ status: 404, message: \'No such board.\' }`. A plain exception thrown while rendering arrives as whatever `hooks.client.ts` made of it — “Something went wrong in the browser. Your board is safe on this device.” Either way the text is its `message`. `String(error)`, which is what this snippet first printed, gives `[object Object]`.'
			},
			{
				type: 'note',
				text: 'The documentation writes the snippet as `failed(error: App.Error)`. Under this project’s strict settings `svelte-check` rejects that annotation: Svelte types the parameter as `unknown`, because it cannot know what SvelteKit’s `transformError` returns, and a snippet that only accepts an `App.Error` is not assignable to one that must accept anything. So the parameter stays untyped and the value is cast where it is read. The cast says out loud what the type system cannot know, and the end-to-end test below is what keeps it honest.'
			},

			{ type: 'h3', id: 'when-a-command-says-no', text: 'The other shape: a command that says no' },
			{
				type: 'p',
				text: 'A command, or a form submission you `await` yourself, fails differently. It never goes near a boundary: it rejects, at the `await`, with an **`HttpError`** — `{ status, body }`, where `body` is the `App.Error`. An `HttpError` is not an `Error`, so it has no `message` of its own. The server’s words are `body.message`, and `isHttpError` from `@sveltejs/kit` is the type guard that lets TypeScript see it.'
			},
			{
				type: 'ul',
				items: [
					'A boundary’s `failed` snippet or `onerror` handler, a query’s `.error`, and `page.error` on an error page: an `App.Error`. Read `error.message`.',
					'An awaited `command()`, or `form.submit()` inside `enhance`: an `HttpError`. Read `thrown.body.message`.',
					'A `form()` spread without `enhance` that fails: SvelteKit renders the nearest `+error.svelte`, where `page.error` is an `App.Error` again.'
				]
			},
			{
				type: 'p',
				text: 'Mixing them up fails quietly in both directions. `error.body.message` in a `failed` snippet throws inside the snippet; `thrown.message` in a `catch` is `undefined`, and the line meant to explain the refusal is blank. Chapter 36 has the second case, where a viewer presses a button the server will refuse — and chapter 23’s `#onPushFailure` reads the same shape through the same `isHttpError` guard, for exactly this reason.'
			},
			{
				type: 'p',
				text: 'One status never reaches this boundary: 401. `openBoard` would answer it for a visitor who is not signed in, and a heading over “Sign in to continue.” with nothing to click is a dead end — on the one URL in the app that people paste into chat. So the route has a server load whose only job is to send a signed-out visitor to the sign-in page, with `from` set so they come straight back:'
			},
			{
				type: 'code',
				file: 'src/routes/[[lang=locale]]/boards/[board]/+page.server.ts',
				lang: 'ts',
				code: `
import { userOrSignIn } from '#lib/server/session.ts';
import type { PageServerLoad } from './$types';

/**
 * Signed out? The sign-in page first, and straight back here afterwards.
 *
 * The board itself comes from \`openBoard\`, a remote query, and a query cannot
 * redirect a visitor anywhere useful — it can only fail, and a 401 inside the
 * page's boundary is a heading with nothing to click. A board link is the URL
 * that gets pasted into chat, so it is the one most often opened by somebody
 * who is not signed in on that device. The guard lives in the route, where a
 * redirect means a whole navigation.
 */
export const load: PageServerLoad = () => {
	userOrSignIn();
};`
			},
			{
				type: 'terminal',
				code: `
[board] a board › that does not exist says so, in the server’s words

  sign in, open /boards/no-such-board
  openBoard throws error(404, 'No such board.')
  the boundary's failed snippet  → "That board does not exist, or you do not have access to it."
                                   "No such board."

  before: an empty screen — .current never threw, and String(error) was [object Object]`
			},

			{ type: 'h3', id: 'transport', text: 'Returning something with behaviour' },
			{
				type: 'p',
				text: '`openBoard` returns a `LoadedBoard`, which is a *class*. That works because of the `transport` hook, and it is worth seeing what it buys.'
			},
			{
				type: 'code',
				file: 'src/lib/board/loaded.ts',
				lang: 'ts',
				code: `
/**
 * What the server hands over when a board is opened.
 *
 * A class rather than a plain object, and registered with the \`transport\` hook,
 * so that the thing arriving in the browser knows how to turn itself into a
 * working document. The alternative is every call site doing
 * \`BoardDocument.fromSnapshot(actorId(), result.snapshot)\` and one of them
 * eventually forgetting the actor.
 */

import type { ActorId } from '#lib/crdt/index.ts';
import type { Role } from '#lib/server/roles.ts';
import { BoardDocument } from './document.svelte';
import { parseSnapshot, type BoardSnapshot } from './snapshot.ts';

export class LoadedBoard {
	readonly id: string;
	readonly title: string;
	readonly snapshot: BoardSnapshot;
	/**
	 * The sequence the snapshot is current to.
	 *
	 * The client streams from here. Getting it wrong in the safe direction (too
	 * low) costs a few redundant operations; wrong in the other direction silently
	 * loses everything in between, which is the kind of bug that shows up as
	 * "sometimes a box I definitely drew is missing".
	 */
	readonly watermark: number;
	readonly role: Role;

	constructor(id: string, title: string, snapshot: BoardSnapshot, watermark: number, role: Role) {
		this.id = id;
		this.title = title;
		this.snapshot = snapshot;
		this.watermark = watermark;
		this.role = role;
	}

	get readOnly(): boolean {
		return this.role === 'viewer' || this.role === 'commenter';
	}

	/** Build the reactive document for this replica. */
	hydrate(actor: ActorId): BoardDocument {
		return BoardDocument.fromSnapshot(actor, this.snapshot);
	}`
			},
			{
				type: 'code',
				file: 'src/hooks.ts',
				lang: 'ts',
				code: `
/**
 * Custom types that survive the server/client boundary.
 *
 * **Read this before adding an entry.** SvelteKit serialises with devalue, which
 * already handles \`Date\`, \`Map\`, \`Set\`, \`RegExp\`, \`BigInt\`, \`URL\`, \`Infinity\`,
 * \`NaN\`, \`-0\` and cyclic references. Most reaching for \`transport\` is
 * unnecessary, and every unnecessary entry is a pair of functions that can drift
 * apart. Both entries below carry *behaviour*, which is the thing devalue
 * genuinely cannot reconstruct.
 *
 * \`encode\` returns a falsy value for anything it does not recognise, so the
 * order of these checks does not matter and a value only ever matches one.
 */
export const transport: Transport = {
	/**
	 * The board itself. \`decode\` gives the browser an object that knows how to
	 * build a reactive document from the snapshot it is carrying, so no component
	 * has to remember the actor id.
	 */
	LoadedBoard: {
		encode: (value) => value instanceof LoadedBoard && value.toTuple(),
		decode: (tuple) => LoadedBoard.fromTuple(tuple)
	},

	/**
	 * One entry in the version history. It arrives with \`describe()\` attached, so
	 * the list component formats a revision by asking it rather than by
	 * re-implementing the rules next to the markup.
	 */
	BoardRevision: {
		encode: (value) => value instanceof BoardRevision && value.toTuple(),
		decode: (tuple) => BoardRevision.fromTuple(tuple)
	}
};`
			},
			{
				type: 'note',
				text: 'Read the warning at the top of that block before adding an entry of your own. SvelteKit serialises with devalue, which already handles `Date`, `Map`, `Set`, `RegExp`, `BigInt`, `URL`, `Infinity`, `NaN`, `-0` and cyclic references. Most reaching for `transport` is unnecessary, and every unnecessary entry is a pair of functions that can drift apart. Both entries here carry **behaviour**, which is the thing devalue genuinely cannot reconstruct.'
			},
			{
				type: 'p',
				text: 'The payoff: the browser gets an object that can `hydrate()` itself into a reactive document. The alternative is every call site doing `BoardDocument.fromSnapshot(actorId(), result.snapshot)` and one of them eventually forgetting the actor — which, per chapter 21, is a bug that presents as typing occasionally vanishing.'
			},

			{ type: 'h3', id: 'the-two-endpoints', text: 'What is left for a real endpoint' },
			{
				type: 'ul',
				items: [
					'**`/api/boards/[board]/stream`** — a `GET` that never ends. A remote function returns a value; this returns a `ReadableStream` that stays open for hours.',
					'**`/api/boards/[board]/snapshot`** — a document, fetched by an embedded custom element on somebody else’s page, which has no SvelteKit client to call a remote function with.'
				]
			},
			{
				type: 'p',
				text: 'That is a useful rule of thumb for the whole feature: **a remote function replaces a request/response endpoint. It does not replace a stream or a public document.**'
			},

			{
				type: 'checkpoint',
				items: [
					'You can call the server from a component with no `fetch`, no route and no manual types.',
					'Changing a schema breaks the caller at build time.',
					'A board that does not exist says “No such board.” rather than showing an empty page.',
					'The board page reads its id from `PageProps`’ typed `params`, with no `!`, and derives its query from it.',
					'A signed-out visitor who opens a board link is sent to sign in, and then back to the board.',
					'You can say which of the two error shapes a `failed` snippet gets, and which one a `catch` gets.',
					'You can name the two things a remote function is not for.'
				]
			}
		]
	},

	{
		slug: 'live-queries-and-forms',
		title: 'Live queries, and forms that work without JavaScript',
		summary:
			'`query.live` as an async generator, `form()` versus `command()`, and the asymmetry that keeps the person who pressed the button fast.',
		goal: 'Push data without a socket where a query fits, and make creation work before the bundle has loaded.',
		blocks: [
			{
				type: 'code',
				file: 'src/lib/remote/boards.remote.ts',
				lang: 'ts',
				code: `
/**
 * Every board this person can see, most recently touched first.
 *
 * A live query: creating a board in one tab makes it appear in another, and an
 * invitation accepted elsewhere adds the whole workspace without a reload. The
 * generator wakes on a poll rather than on a database notification because
 * libSQL has no \`LISTEN\`, and the list is cheap; the *operation* stream is where
 * push matters, and it has its own channel.
 */
export const myBoards = query.live(async function* () {
	const user = requireUser();

	const read = async () =>
		db
			.select({
				id: board.id,
				title: board.title,
				updatedAt: board.updatedAt,
				workspaceName: workspace.name,
				role: membership.role
			})
			.from(board)
			.innerJoin(workspace, eq(workspace.id, board.workspaceId))
			.innerJoin(membership, eq(membership.workspaceId, board.workspaceId))
			.where(eq(membership.userId, user.id))
			.orderBy(desc(board.updatedAt))
			.limit(200);

	yield await read();

	/*
	 * A five-second poll, and an honest one.
	 *
	 * \`query.live\` streams whatever the generator yields, so this could be driven
	 * by an event just as easily. It is not, because the board list is a page
	 * people leave open in a background tab: an event bus for it would be
	 * infrastructure serving a list that changes a few times an hour.
	 */
	while (true) {
		await new Promise((resolve) => setTimeout(resolve, 5_000));
		yield await read();
	}
});`
			},
			{
				type: 'p',
				text: '`query.live` takes an **async generator**. Whatever it yields is streamed to every subscribed client. Creating a board in one tab makes it appear in another; an invitation accepted elsewhere adds the whole workspace without a reload.'
			},
			{
				type: 'why',
				title: 'A five-second poll, said out loud',
				text: 'The generator could just as easily be driven by an event. It is not, and the comment says why: the board list is a page people leave open in a background tab, and it changes a few times an hour. An event bus for it would be infrastructure serving a list nobody is watching. **The operation stream is where push matters, and it has its own channel** — which is the honest way to make this trade rather than reaching for the same mechanism everywhere.'
			},

			{
				type: 'p',
				text: 'The board list awaits its live query in the markup, the same way the board page awaits `openBoard`:'
			},
			{
				type: 'code',
				file: 'src/routes/[[lang=locale]]/boards/+page.svelte',
				lang: 'svelte',
				code: `
/**
 * A live query, so a board created in another tab — or by a colleague in a
 * workspace you belong to — appears here without a reload.
 *
 * Awaited in the markup, inside the boundary, rather than read through
 * \`boards.current\`. Awaiting a live query is not a one-off: every value the
 * stream yields resolves it again, so the list still updates in place. What
 * \`await\` adds is that the boundary sees the wait (its \`pending\` snippet) and
 * the failure (its \`failed\` snippet). \`.current\` is \`undefined\` in both cases
 * and says nothing — a stream that fails just leaves an empty page.
 */
const boards = myBoards();`
			},
			{
				type: 'p',
				text: 'Awaiting a live query is not a one-off. Each value the stream yields resolves it again, so `{const list = $derived(await boards)}` inside the boundary is a list that keeps itself up to date — with the boundary’s `pending` snippet covering the wait for the first value, and its `failed` snippet showing the server’s message if the stream is refused. Read through `boards.current` instead, a refused stream leaves the space under the heading blank, with nothing to say why.'
			},

			{ type: 'h3', id: 'reconnect', text: 'Refreshing a live query' },
			{
				type: 'code',
				file: 'src/lib/remote/boards.remote.ts',
				lang: 'ts',
				code: `
/**
 * Create a board.
 *
 * A \`form()\`, not a \`command()\`, for one reason: it works with JavaScript
 * switched off. The markup is a real \`<form>\` with a real submit button, so a
 * browser that has not run — or has failed to run — the client bundle still
 * creates the board and follows the redirect. With JavaScript, SvelteKit
 * intercepts the submission and there is no page load.
 *
 * That is not a hypothetical audience. It is every visitor during the seconds
 * before hydration finishes, which on a slow connection is the whole of their
 * first impression.
 */
export const createBoard = form(
	v.object({ workspaceId: v.pipe(v.string(), v.minLength(1)), title }),
	async ({ workspaceId, title: name }) => {
		const user = requireUser();

		const rows = await db
			.select({ role: membership.role })
			.from(membership)
			.where(and(eq(membership.workspaceId, workspaceId), eq(membership.userId, user.id)))
			.limit(1);

		const role = rows[0]?.role;
		if (!role) error(404, 'No such workspace.');
		if (role === 'viewer' || role === 'commenter') error(403, 'You cannot create boards here.');

		const id = crypto.randomUUID();
		await db.insert(board).values({ id, workspaceId, title: name });

		/*
		 * Refresh the list for this client only, in the same round trip.
		 *
		 * Everybody else finds out from their own live query on its next tick. That
		 * asymmetry is deliberate: the person who pressed the button should never
		 * see a delay, and everybody else can wait five seconds for a board that did
		 * not exist a moment ago.
		 */
		await myBoards().reconnect();

		/*
		 * Redirect from the server rather than returning the id for the client to
		 * navigate with. It is what the form does with JavaScript switched off, and
		 * making the enhanced path do something different is how two code paths
		 * drift until only one of them is ever exercised.
		 *
		 * Built with \`resolve()\`, like every link: the route id is checked, and the
		 * new board opens in the language the list was in.
		 */
		const { locale } = getRequestEvent().locals;
		redirect(
			303,
			resolve('/[[lang=locale]]/boards/[board]', { lang: langParam(locale), board: id })
		);
	}
);`
			},
			{
				type: 'p',
				text: '`await myBoards().reconnect()` refreshes the live query **for this client only, in the same round trip**. Everybody else finds out from their own generator on its next tick. That asymmetry is deliberate: the person who pressed the button should never see a delay, and everybody else can wait five seconds for a board that did not exist a moment ago.'
			},
			{
				type: 'note',
				text: 'A live query has `reconnect()` and no `refresh()`. It updates itself, so the only thing left to ask of it is to restart its stream — and asked inside a form or command handler, as here, the restart travels back with that handler’s own response. Reach for `refresh()` out of habit from an ordinary `query` and `svelte-check` stops you: `RemoteLiveQuery` has no such method.'
			},

			{ type: 'h3', id: 'form-vs-command', text: '`form()` versus `command()`' },
			{
				type: 'p',
				text: '`createBoard` above is a `form()`, and `renameBoard` next to it is a `command()`. The difference is one sentence: **a `form()` works with JavaScript switched off.**'
			},
			{
				type: 'ul',
				items: [
					'The markup is a real `<form>` with a real submit button, so a browser that has not run — or has failed to run — the client bundle still creates the board and follows the redirect.',
					'With JavaScript, SvelteKit intercepts the submission and there is no page load.',
					'Spread it into the element (`<form {...createBoard}>`) and the action, method and enhancement are all set for you.'
				]
			},
			{
				type: 'p',
				text: 'That is not a hypothetical audience. It is every visitor during the seconds before hydration finishes, which on a slow connection is the whole of their first impression.'
			},
			{
				type: 'warn',
				text: 'Note the `redirect(303, …)` from the server rather than returning the id for the client to navigate with. It is what the form does with JavaScript switched off, and making the enhanced path do something *different* is how two code paths drift until only one of them is ever exercised — and it is always the enhanced one, because that is the one you test in.'
			},
			{
				type: 'p',
				text: 'The target is built with `resolve()` from `$app/paths` rather than as a template string, which is how every internal URL in the app is built, links and redirects alike — chapter 33 explains it. On the server, `resolve()` answers with a path *relative* to the page the form was submitted from, and the browser resolves a redirect against that same page, with JavaScript or without.'
			},

			{ type: 'h3', id: 'form-for', text: 'One definition, many instances' },
			{
				type: 'code',
				file: 'src/lib/components/Comments.svelte',
				lang: 'svelte',
				code: `
<form {...reply.enhance((form) => send(form, thread.id))} class="thread__reply-form">
	<input {...reply.fields.boardId.as('hidden', boardId)} />
	<input {...reply.fields.parentId.as('hidden', thread.id)} />
	<label class="visually-hidden" for="{uid}-reply-{thread.id}">{t.comments.reply}</label>
	<input
		id="{uid}-reply-{thread.id}"
		{...reply.fields.body.as('text')}
		placeholder={t.comments.replyPlaceholder}
	/>
	<Button size="sm" type="submit">{t.comments.post}</Button>
</form>`
			},
			{
				type: 'p',
				text: 'That form sits inside `{#each open as thread (thread.id)}`, and `reply` is declared once per thread at the top of the loop as `postComment.for(thread.id)`. That call gives every thread its own form instance from one definition. Each keeps its own pending state and its own validation issues, so a failed reply in one thread does not put an error message under every other one. Spreading the bare `postComment` into a loop gives every thread the same instance and exactly that bug — which chapter 36 shows in full, along with the `enhance` callback and the `uid` in the label’s `for`.'
			},
			{
				type: 'p',
				text: 'And `fields.x.as(\'hidden\', value)` spreads name, value and type together, so a renamed field is a build error rather than a silently missing parameter. In SvelteKit 3 it is also the only way in: a control whose `name` was typed by hand instead of spread from a field gets the whole submission rejected.'
			},

			{
				type: 'checkpoint',
				items: [
					'A board created in one tab appears in another without a reload.',
					'Creating a board works with JavaScript disabled.',
					'Two forms rendered from one definition have independent error state.'
				]
			}
		]
	},

	{
		slug: 'hooks-and-routing',
		title: 'The hooks, and a URL that is three things',
		summary:
			'`reroute` on both sides, `params.ts` with Standard Schema matchers, `+page@.svelte`, and a three-letter route segment that broke every board.',
		goal: 'Make `/b/x`, `/fr/boards` and `/boards` all resolve correctly, before the router sees them.',
		blocks: [
			{
				type: 'code',
				file: 'src/hooks.ts',
				lang: 'ts',
				code: `
/**
 * UNIVERSAL HOOKS
 * ===============
 *
 * \`hooks.server.ts\` runs on the server. \`hooks.client.ts\` runs in the browser.
 * This one runs in **both**, which is exactly what its two exports need: a URL
 * must resolve to the same route whether the navigation was rendered on the
 * server or handled by the client router, and a value must be encoded and
 * decoded by the same pair of functions on either side of the wire.
 */`
			},
			{
				type: 'p',
				text: '`hooks.server.ts` runs on the server. `hooks.client.ts` runs in the browser. This one runs in **both** — which is exactly what its two exports need. A URL must resolve to the same route whether the navigation was rendered on the server or handled by the client router, and a value must be encoded and decoded by the same pair of functions on either side of the wire.'
			},
			{
				type: 'code',
				file: 'src/hooks.ts',
				lang: 'ts',
				code: `
/**
 * Rewrite the URL before the router looks at it.
 *
 * Two jobs, and neither could be done by the route tree:
 *
 * **Short links.** \`/b/<id>\` is what gets pasted into chat, and it resolves to
 * the same page as \`/boards/<id>\` without a redirect — so the address bar keeps
 * the short form and there is no extra round trip. A \`+page.server.ts\` that
 * threw a \`redirect()\` would cost both.
 *
 * **Unsupported languages.** \`[[lang=locale]]\` is matched by \`params.ts\`, so
 * \`/de/boards\` matches nothing and 404s. A German speaker whose browser sent them
 * there deserves the application in English rather than an error page, so
 * anything that *looks* like a language tag and is not one gets stripped —
 * except this application's own top-level segments, which is a distinction that
 * cost an afternoon (see \`RESERVED\`).
 *
 * The function is pure and synchronous. It is allowed to be async, and making it
 * so would put a network round trip in front of every navigation on both sides —
 * a tempting place to put a lookup table, and a very expensive one.
 */
export const reroute: Reroute = ({ url }) => {
	if (url.pathname === '/b' || url.pathname.startsWith('/b/')) {
		return \`/boards\${url.pathname.slice(2)}\`;
	}

	const language = LANGUAGE_LIKE.exec(url.pathname);
	if (
		language &&
		!RESERVED.has(language[1]!) &&
		!(LOCALES as readonly string[]).includes(language[1]!)
	) {
		const rest = url.pathname.slice(language[0].length - (language[2] === '/' ? 1 : 0));
		return rest === '' ? '/' : rest;
	}

	// \`void\` — the URL is fine as it is. Returning \`url.pathname\` would work and
	// would make every navigation look like a rewrite in the devtools.
	return;
};`
			},
			{
				type: 'p',
				text: 'Two jobs, neither of which the route tree can do. **Short links**: `/b/<id>` is what gets pasted into chat, and it resolves to the same page as `/boards/<id>` without a redirect — so the address bar keeps the short form and there is no extra round trip. **Unsupported languages**: `/de/boards` matches nothing and would 404, and a German speaker whose browser sent them there deserves the application in English rather than an error page.'
			},

			{ type: 'h3', id: 'the-api-bug', text: 'Three lowercase letters' },
			{
				type: 'code',
				file: 'src/hooks.ts',
				lang: 'ts',
				code: `
/** Matches a two-or-three letter first segment that looks like a language tag. */
const LANGUAGE_LIKE = /^\\/([a-z]{2,3})(?:-[A-Za-z]{2,4})?(\\/|$)/;

/**
 * First segments that are this application's own, and must never be mistaken for
 * a language.
 *
 * This list exists because of a real bug. The fallback below strips anything
 * that *looks* like a language tag and is not one — and \`api\` is three lowercase
 * letters. Every request to \`/api/boards/…/stream\` was quietly rewritten to
 * \`/boards/…/stream\` and answered 404, so boards loaded, rendered their chrome,
 * and then sat empty while the browser retried a stream that could never exist.
 * Nothing logged an error; the reroute was doing exactly what it was told.
 *
 * Why not derive it from the routes? Two of the three could be: \`$app/manifest\`
 * can be imported anywhere, the browser included, and its \`routes\` carry the
 * ids that start \`/api\` and \`/embed\`. The third cannot. \`b\` is not a route at
 * all — it is this hook's own short-link alias, rewritten below before the
 * router ever sees it. A list half-derived and half-written is harder to read
 * than three strings next to the code that needs them, so it stays explicit.
 */
const RESERVED = new Set(['api', 'b', 'embed']);`
			},
			{
				type: 'warn',
				text: 'This is the best bug in the project, because the code was doing exactly what it was told. `api` is three lowercase letters, which is what a language tag looks like. Every request to `/api/boards/…/stream` was quietly rewritten to `/boards/…/stream` and answered 404 — so boards loaded, rendered their chrome, and then sat empty while the browser retried a stream that could never exist. Nothing logged an error anywhere.'
			},
			{
				type: 'p',
				text: 'Could the list be derived instead? Partly. SvelteKit 3’s `$app/manifest` can be imported anywhere, the browser included — in SvelteKit 2 there was no route list a browser could import at all — and its `routes` carry every route id, so `api` and `embed` could be read off the ids that begin `/api` and `/embed`. `b` could not. It is not a route: it is this hook’s own short-link alias, rewritten to `/boards` before the router ever sees it. A list half read from the manifest and half typed by hand is harder to follow than three strings next to the code that needs them, so the list is explicit — by choice, now, rather than by necessity.'
			},
			{
				type: 'note',
				text: '`reroute` is allowed to be `async`. Resist it. Making it so puts a network round trip in front of **every navigation on both sides** — it is a tempting place for a lookup table and a very expensive one. And returning `void` rather than `url.pathname` when nothing changes keeps the devtools from showing every navigation as a rewrite.'
			},

			{ type: 'h3', id: 'params', text: 'Matchers are one file now' },
			{
				type: 'code',
				file: 'src/params.ts',
				lang: 'ts',
				code: `
import { defineParams } from '@sveltejs/kit/params';
import * as v from 'valibot';
import { LOCALES } from '#lib/i18n/index.ts';

/**
 * PARAMETER MATCHERS
 * ==================
 *
 * One file, not a folder.
 *
 * SvelteKit 2 had \`src/params/locale.js\`, each matcher its own module exporting
 * \`match(param) { return … }\`. SvelteKit 3 replaced that with a single
 * \`src/params.ts\` exporting \`params\` from \`defineParams\`, and the failure if you
 * bring the old layout forward is \`No matcher found for parameter 'locale'\` at
 * build time — from a directory that looks exactly right.
 *
 * The change is worth more than tidiness. A definition here is a **Standard
 * Schema**, so it can *transform*: \`params.lang\` reaches a load function typed
 * as \`Locale\` rather than \`string\`, and there is no second validation step for
 * anybody to forget. A plain predicate still works — \`defineParams\` accepts a
 * function too — but only a schema carries the type through.
 */
export const params = defineParams({
	/**
	 * The optional language segment at the front of every route.
	 *
	 * The route is \`[[lang=locale]]\`, so \`/fr/boards\` gives \`params.lang === 'fr'\`
	 * and \`/boards\` gives \`undefined\`. Without the matcher the optional parameter
	 * would swallow the first segment of every URL — \`/boards\` would parse as the
	 * language "boards" and then 404 at the second segment, which is a genuinely
	 * baffling half-hour.
	 *
	 * It also means the *router* enforces the language list, so no page has to
	 * defend against an unsupported one. \`hooks.ts\` catches those first and
	 * rewrites them away, turning a 404 into the application in English.
	 */
	locale: v.picklist(LOCALES)
});`
			},
			{
				type: 'warn',
				text: 'SvelteKit 2 had `src/params/locale.js`, each matcher its own module exporting `match(param)`. SvelteKit 3 replaced that with a single `src/params.ts` exporting `params` from `defineParams`. Bring the old layout forward and the failure is `No matcher found for parameter \'locale\'` at build time — from a directory that looks exactly right.'
			},
			{
				type: 'why',
				title: 'The change is worth more than tidiness',
				text: 'A definition here is a **Standard Schema**, so it can *transform*. `params.lang` reaches a load function typed as `Locale` rather than `string`, and there is no second validation step for anybody to forget. A plain predicate still works — `defineParams` accepts a function too — but only a schema carries the type through.'
			},
			{
				type: 'p',
				text: 'And note the second-order effect: the **router** enforces the language list, so no page has to defend against an unsupported one. Without the matcher, the optional parameter would swallow the first segment of every URL — `/boards` would parse as the language "boards" and then 404 at the second segment, which is a genuinely baffling half-hour.'
			},

			{ type: 'h3', id: 'layout-reset', text: 'The bare `@`' },
			{
				type: 'terminal',
				code: `
routes/
  +layout.svelte                        the stylesheet and the live region: every page
  [[lang=locale]]/
    +layout.svelte                      the chrome: logo, nav, language, theme
    boards/+page.svelte                 ← inherits both layouts
    boards/[board]/+page@.svelte        ← inherits the root one only`
			},
			{
				type: 'p',
				text: '`+page@.svelte` with a bare `@` resets layout inheritance to the root: the board page keeps the root layout — the stylesheet, and the one live region every page shares — and skips the chrome. The editor is a full-viewport application, and it does not want a site header taking sixty pixels off the top of a canvas. Its siblings do.'
			},
			{
				type: 'p',
				text: 'The alternative — a layout that hides its own header when the URL looks like a board — works, and puts one route’s special case into the code every other route runs. The `@` is one character in a filename.'
			},

			{ type: 'h3', id: 'server-hooks', text: 'The server side' },
			{
				type: 'code',
				file: 'src/hooks.server.ts',
				lang: 'ts',
				code: `
/**
 * SERVER HOOKS
 * ============
 *
 * Four handlers, composed with \`sequence\`, in an order that matters:
 *
 *   1. locale    — needed by everything that renders text, including errors
 *   2. auth      — populates \`locals.user\`, and owns \`/api/auth/*\`
 *   3. security  — headers, including the two the export worker cannot run without
 *   4. resolve   — the rest of the app
 *
 * Getting (1) after (2) would mean an unauthenticated error page renders in
 * English for a French visitor, which is a small thing that reads as carelessness.
 */

import { building } from '$app/env';
/*
 * SvelteKit 3 moved every hook type into \`@sveltejs/kit/hooks\`. The old import
 * from \`@sveltejs/kit\` still builds and runs, because a type import is erased
 * before anything executes — but \`svelte-check\` reports that the module has no
 * such export, and an implicit \`any\` for every destructured argument after it.
 * A green build proves nothing about the types; the type checker is the gate.
 */
import {
	sequence,
	type Handle,
	type HandleServerError,
	type ServerInit
} from '@sveltejs/kit/hooks';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import { auth } from '#lib/server/auth.ts';
import { DEFAULT_LOCALE, HTML_LANG, isLocale, negotiate, type Locale } from '#lib/i18n/index.ts';`
			},
			{
				type: 'warn',
				text: 'SvelteKit 3 moved every hook type into `@sveltejs/kit/hooks`, and the old import is dangerous precisely because it keeps working. Type imports are erased before anything runs, so `import { type Handle } from \'@sveltejs/kit\'` leaves `vite dev` and `vite build` perfectly happy. `svelte-check` is not fooled: it reports `Module \'"@sveltejs/kit"\' has no exported member \'Handle\'`, then an implicit `any` for every destructured argument after it. A green build proves nothing about the types — run `pnpm check` in any project you migrate.'
			},
			{
				type: 'p',
				text: 'The order in that comment is the content of the block. Locale first, because everything that renders text needs it — *including error pages*. Get it after auth and an unauthenticated error page renders in English for a French visitor, which is a small thing that reads as carelessness.'
			},
			{
				type: 'code',
				file: 'src/hooks.server.ts',
				lang: 'ts',
				code: `
/**
 * Turn an unexpected throw into something a person can quote back to us.
 *
 * The \`id\` is the only part shown to the user; the rest goes to the log. Sending
 * a stack trace to the browser tells an attacker the shape of the codebase, and
 * tells everybody else nothing.
 */
export const handleError: HandleServerError = ({ error, event, kind }) => {
	/*
	 * \`kind\` rather than a status code.
	 *
	 * SvelteKit 3 names the cases that used to be inferred from a number. On the
	 * server there are four: \`app\` is a deliberate \`error(...)\` call and already
	 * says what it means, \`framework\` is a 404 or a malformed request,
	 * \`validation\` is a remote function argument that failed its schema, and
	 * \`unknown\` is something genuinely broken. Only the last is worth a log line
	 * and an id — writing a correlation id for every 404 buries the one that
	 * matters — so the other three keep SvelteKit's defaults.
	 */
	if (kind !== 'unknown') return;

	const id = crypto.randomUUID();
	console.error(\`[\${id}] \${event.request.method} \${event.url.pathname}\`, error);

	// Only the overrides. Anything omitted keeps SvelteKit's default, so there is
	// no need to restate the status or invent a message for a case we did not
	// mean to handle.
	return { message: 'Something went wrong on our side.', id };
};
`
			},
			{
				type: 'p',
				text: '`handleError` takes `{ error, event, kind }` in SvelteKit 3, and `kind` names the cases that used to be inferred from a status code. On the server there are four. `app` is a deliberate `error(...)` call and already says what it means. `framework` is a 404 or a malformed request. `validation` is a remote function argument that failed its schema — what SvelteKit 2 sent to a separate `handleValidationError` hook. `unknown` is something genuinely broken, and only that one is worth a log line and a correlation id, because writing an id for every 404 buries the one that matters. `kind !== \'unknown\'` lets the other three keep SvelteKit’s defaults, which is exactly right for all of them. The browser’s `handleError` in `hooks.client.ts` makes the same test; no remote function runs there to fail validation, so it only ever sees the other three.'
			},

			{
				type: 'checkpoint',
				items: [
					'`/b/abc` and `/boards/abc` render the same page, and the address bar keeps what was typed.',
					'`/de/boards` shows the application in English rather than a 404.',
					'The editor route has no site chrome and its siblings do.'
				]
			}
		]
	},

	{
		slug: 'i18n',
		title: 'Three languages, no library',
		summary:
			'A catalogue is an object, a message is a value or a function, and the one keyword that would collapse the whole scheme.',
		goal: 'Type-check every message and every argument, and express a language that has no plurals.',
		blocks: [
			{
				type: 'code',
				file: 'src/lib/i18n/index.ts',
				lang: 'ts',
				code: `
/**
 * TRANSLATION
 * ===========
 *
 * No library, no message compiler, no ICU parser. A catalogue is an object, a
 * message is a value or a function, and \`t\` is the catalogue for the current
 * language.
 *
 * That is not minimalism for its own sake — it buys three things a runtime
 * interpolator cannot:
 *
 *   - \`t.board.nodes(3)\` is checked. Passing a string, or forgetting the
 *     argument, is a build error rather than \`{count}\` on somebody's screen.
 *   - Renaming a key is a rename, across every catalogue, with the compiler
 *     listing what is left.
 *   - Plurals are expressed in the language's own terms. Japanese has none, and
 *     its catalogue simply does not branch — which no \`one{}/other{}\` scheme can
 *     represent without lying.
 *
 * The cost is that translators edit TypeScript. For an application with three
 * languages maintained by the team that writes the code, that is the right
 * trade. It stops being right the moment translation is outsourced, and at that
 * point these files export to JSON and the accessors stay identical.
 */`
			},
			{
				type: 'p',
				text: 'No message compiler, no ICU parser, no runtime interpolator. That is not minimalism for its own sake — it buys three things a runtime interpolator cannot, and the third is the one people underestimate.'
			},
			{
				type: 'code',
				file: 'src/lib/i18n/messages/en.ts',
				lang: 'ts',
				code: `
/**
 * The source language.
 *
 * Its type *is* the contract: every other catalogue is checked against it with
 * \`satisfies\`, so a key added here and forgotten in French is a build error
 * rather than the word \`board.untitled\` appearing in somebody's interface.
 *
 * Values are functions where they take arguments. That is deliberate — the
 * alternative is \`"{count} selected"\` and a runtime interpolator, which cannot
 * be type-checked, cannot express Japanese having no plural, and turns a missing
 * argument into a literal \`{count}\` on screen.
 *
 * Note the absence of \`as const\`. It is tempting, and it makes the whole scheme
 * collapse: with it, \`Messages\` says \`boards: 'Boards'\` — the *literal* — and
 * \`satisfies Messages\` then demands that the French catalogue also say
 * \`'Boards'\`. Every translated line becomes a type error. Without it the strings
 * widen to \`string\`, the function signatures are kept, and the shape is what is
 * checked. Which is what we wanted to check.
 */
export const en = {
	app: {
		name: 'Tessera',
		tagline: 'Diagrams that stay in step'
	},

	nav: {
		boards: 'Boards',
		signIn: 'Sign in',
		signOut: 'Sign out',
		language: 'Language'
	},

	board: {
		untitled: 'Untitled board',
		create: 'New board',
		open: 'Open',
		empty: 'Nothing here yet. Press N to add your first box.',
		nodes: (count: number) => (count === 1 ? '1 shape' : \`\${count} shapes\`),
		lastEdited: (when: string) => \`Edited \${when}\`,
		exporting: 'Exporting…'
	},`
			},
			{
				type: 'warn',
				text: 'The absence of `as const` is the most important line in that comment. With it, `Messages` says `boards: \'Boards\'` — the **literal** — and `satisfies Messages` then demands that the French catalogue also say `\'Boards\'`. Every translated line becomes a type error. Without it the strings widen to `string`, the function signatures are kept, and the *shape* is what is checked. Which is what we wanted to check.'
			},
			{
				type: 'why',
				title: 'Plurals in the language’s own terms',
				text: '`` nodes: (count) => count === 1 ? \'1 shape\' : `${count} shapes` `` is not a workaround for a missing plural system. Japanese has no plural forms, and its catalogue simply does not branch — which no `one{}/other{}` scheme can represent without lying, because it forces you to write the same string twice and pretend they are different cases. A function is the general form; ICU is a special case of it that happens to be data.'
			},
			{
				type: 'p',
				text: 'And the honest limit is stated too: **the cost is that translators edit TypeScript.** For three languages maintained by the team that writes the code, that is the right trade. It stops being right the moment translation is outsourced, and at that point these files export to JSON and the accessors stay identical.'
			},

			{ type: 'h3', id: 'the-three-languages', text: 'Why these three' },
			{
				type: 'code',
				file: 'src/lib/i18n/locales.ts',
				lang: 'ts',
				code: `
/**
 * The languages Tessera ships.
 *
 * Three, chosen to cover the three shapes that break a naive interface: English
 * as the source, French because its words are reliably longer than the English
 * ones and burst any layout that was measured against them, and Japanese because
 * it has no spaces to wrap at and no plural forms at all.
 *
 * A fourth would be a data change. That is the test of an i18n layer: adding a
 * language should touch one folder.
 */
export const LOCALES = ['en', 'fr', 'ja'] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'en';

/**
 * The value of the \`[[lang=locale]]\` route parameter for a link in this language.
 *
 * English is the unprefixed default — \`/boards\`, not \`/en/boards\` — and the
 * segment is *optional*, so \`resolve()\` leaves it out when the parameter is
 * \`undefined\`. One call yields \`/boards\` for English and \`/fr/boards\` for French,
 * and the "is this the default?" question is asked here, once, instead of at
 * every link and every redirect.
 */
export function langParam(locale: Locale): Locale | undefined {
	return locale === DEFAULT_LOCALE ? undefined : locale;
}

export function isLocale(value: string | undefined): value is Locale {
	return value !== undefined && (LOCALES as readonly string[]).includes(value);
}

/** The \`lang\` and \`dir\` attributes for \`<html>\`. */
export const HTML_LANG: Record<Locale, string> = { en: 'en-GB', fr: 'fr-FR', ja: 'ja-JP' };

/** What each language calls itself. Never translated — a language picker in a
 * language you cannot read is useless. */
export const ENDONYM: Record<Locale, string> = { en: 'English', fr: 'Français', ja: '日本語' };`
			},
			{
				type: 'p',
				text: 'Chosen to cover the three shapes that break a naive interface: English as the source, French because its words are reliably longer and burst any layout measured against English, and Japanese because it has no spaces to wrap at and no plural forms at all. A fourth would be a data change — and *that* is the test of an i18n layer.'
			},
			{
				type: 'note',
				text: '`ENDONYM` is never translated. A language picker in a language you cannot read is useless — somebody looking for Japanese is looking for 日本語, not for the word "Japanese" written in French.'
			},
			{
				type: 'p',
				text: '`langParam` is the smallest function in the folder and the one every link uses. English is the unprefixed default — `/boards`, not `/en/boards` — so the value of the `[[lang=locale]]` parameter is `undefined` for English and the locale for everything else. The next section is why that particular shape is useful.'
			},
			{
				type: 'code',
				file: 'src/lib/i18n/locales.ts',
				lang: 'ts',
				code: `
/**
 * Pick the best supported language from an \`Accept-Language\` header.
 *
 * Quality values are honoured, and a bare tag matches a regional one, so
 * \`fr-CA\` finds \`fr\`. Anything unrecognised falls through to the default rather
 * than erroring: a visitor with an exotic locale should get the app in English,
 * not a 406.
 */
export function negotiate(header: string | null): Locale {
	if (!header) return DEFAULT_LOCALE;

	const ranked = header
		.split(',')
		.map((part) => {
			const [tag = '', ...parameters] = part.trim().split(';');
			const quality = parameters
				.map((parameter) => parameter.trim())
				.find((parameter) => parameter.startsWith('q='));
			return { tag: tag.toLowerCase(), quality: quality ? Number(quality.slice(2)) : 1 };
		})
		.filter((entry) => entry.tag.length > 0 && Number.isFinite(entry.quality))
		.sort((a, b) => b.quality - a.quality);

	for (const { tag } of ranked) {
		const base = tag.split('-')[0];
		if (isLocale(base)) return base;
	}

	return DEFAULT_LOCALE;
}`
			},
			{
				type: 'p',
				text: 'Quality values honoured, a bare tag matching a regional one so `fr-CA` finds `fr`, and anything unrecognised falling through to the default rather than erroring. A visitor with an exotic locale should get the app in English, not a 406.'
			},



			{ type: 'h3', id: 'links', text: 'Links that know their language' },
			{
				type: 'p',
				text: 'Every internal URL in Tessera — every `href`, and every `redirect()` on the server — is built with `resolve()` from `$app/paths`, never written as a string. The documentation describes it in one line: it will “resolve a pathname by prefixing it with the base path, if any, or resolve a route ID by populating dynamic segments with parameters.” The second half is the one this app leans on.'
			},
			{
				type: 'code',
				file: 'src/routes/[[lang=locale]]/+layout.svelte',
				lang: 'svelte',
				code: `
/**
 * The language segment of every link in the chrome, or nothing.
 *
 * English is the unprefixed default — \`/boards\`, not \`/en/boards\` — and the
 * route is \`[[lang=locale]]\`, an *optional* segment. \`resolve()\` drops an
 * optional segment whose parameter is \`undefined\`, which is what \`langParam\`
 * returns for English, so one expression yields \`/boards\` for English and
 * \`/fr/boards\` for French.
 *
 * Why \`resolve()\` at all, rather than the string the browser will get? The
 * route id is checked against the generated \`RouteId\` union, so renaming a
 * route breaks these links in \`svelte-check\` instead of in production as a
 * 404, and the parameters are checked against the route's own. It also puts
 * the base path in front, if the app is ever served from one.
 * \`eslint-plugin-svelte\` holds the line: \`no-navigation-without-resolve\`
 * flags an internal \`href\` that is not a \`resolve()\` call, or a value typed
 * as what one returns.
 */
const lang = $derived(langParam(data.locale));`
			},
			{
				type: 'code',
				file: 'src/routes/[[lang=locale]]/+layout.svelte',
				lang: 'svelte',
				code: `
<a class="chrome__home" href={resolve('/[[lang=locale]]', { lang })}>
	<Logo size={22} wordmark />
</a>

<nav class="chrome__nav" aria-label="Main">
	{#if data.user}
		<a href={resolve('/[[lang=locale]]/boards', { lang })}>{t.nav.boards}</a>
	{:else}
		<a href={resolve('/[[lang=locale]]/sign-in', { lang })}>{t.nav.signIn}</a>
	{/if}
</nav>`
			},
			{
				type: 'p',
				text: 'The first argument is a **route id** — the path of the route’s folder, `[[lang=locale]]` and all — and the second fills in its parameters. Pass `lang: undefined` and `resolve()` leaves the optional segment out; pass `\'fr\'` and it puts `/fr` in front. So the one expression gives `/boards` to an English reader and `/fr/boards` to a French one, and `langParam` asks “is this the default?” once, for every link and every redirect in the app.'
			},
			{
				type: 'why',
				title: 'Why not just write the string',
				text: '`href="/boards"` works today. It stops working the day somebody renames the folder, and nothing tells you until a person clicks it. A route id is checked against the `RouteId` union SvelteKit generates, so a rename breaks every link to the old route in `svelte-check`; the parameters are checked against that route’s own, so a missing `board` is a type error too; and if the app is ever served under a base path, `resolve()` puts it in front. The lint config enforces the habit: `eslint-plugin-svelte`’s `no-navigation-without-resolve` flags an internal `href` that is not a `resolve()` call — or a value typed as what one returns — so a hand-built link fails `pnpm lint` before anybody can click it.'
			},
			{
				type: 'note',
				text: 'On the server, `resolve()` answers with a *relative* path: in the documentation’s words, “during server rendering, the base path is relative and depends on the page currently being rendered.” That is harmless in an `href` and in a `redirect()`, which the browser resolves against the same page. It is not harmless where an absolute path is required — which is why the sign-in redirect’s `from` is the request’s own `url.pathname`, and why the sign-in form refuses any `from` that does not start with `/`.'
			},

			{ type: 'h3', id: 'the-switcher', text: 'The switcher is links' },
			{
				type: 'p',
				text: 'Changing language is a navigation, so the control for it is a set of links. The first version was a `<select>` that navigated when it changed, and that fails WCAG’s “On Input” rule in the way that hurts most: in Chromium on Windows and Linux, arrowing through a closed `<select>` fires `change` at every step, so a keyboard user heading for 日本語 was sent to Français on the first key press.'
			},
			{
				type: 'code',
				file: 'src/routes/[[lang=locale]]/+layout.svelte',
				lang: 'svelte',
				code: `
/**
 * This page, in another language.
 *
 * The same URL with its language segment swapped, query string and hash
 * included, rather than a link to the site root: a switcher that sends people
 * home is the reason people stop using switchers.
 *
 * The one link here not built from a route id, because it is the one that has
 * to work on whichever page it is rendered on. It edits the URL it is given,
 * and \`resolve()\` takes the result as a pathname — written without its leading
 * slash, which is how \`resolve()\` tells a pathname from a route id — so the
 * value is a \`ResolvedPathname\` like every other link in the chrome.
 */
function inLanguage(locale: Locale) {
	const { pathname, search, hash } = page.url;
	const rest = page.params.lang ? pathname.slice(page.params.lang.length + 1) : pathname;
	const path = [langParam(locale), rest.replace(/^\\//, '')].filter(Boolean).join('/');
	return resolve(\`\${path}\${search}\${hash}\`);
}`
			},
			{
				type: 'code',
				file: 'src/routes/[[lang=locale]]/+layout.svelte',
				lang: 'svelte',
				code: `
<details class="chrome__language">
	<summary>
		<TranslateIcon size={18} aria-hidden="true" />
		<span class="visually-hidden">{t.nav.language}:</span>
		<span lang={HTML_LANG[data.locale]}>{ENDONYM[data.locale]}</span>
	</summary>

	<ul class="chrome__languages">
		{#each LOCALES as locale (locale)}
			<li>
				<a
					href={inLanguage(locale)}
					hreflang={HTML_LANG[locale]}
					lang={HTML_LANG[locale]}
					aria-current={locale === data.locale ? 'page' : undefined}
					data-sveltekit-reload
				>
					{ENDONYM[locale]}
				</a>
			</li>
		{/each}
	</ul>
</details>`
			},
			{
				type: 'ul',
				items: [
					'**A `<details>` disclosure**, so the three links take the room of one button in a crowded header, and work with no JavaScript at all.',
					'**`resolve()` with a pathname** rather than a route id, because this one link has to work on whichever page it is rendered on. Written without a leading slash, which is how `resolve()` tells a pathname from a route id, it still comes back as a `ResolvedPathname`, and the lint rule is satisfied for a real reason rather than silenced.',
					'**`data-sveltekit-reload`**, because the language decides what the server renders, and the client router would keep the old layout data.',
					'**`lang` and `hreflang`**: the first so a screen reader pronounces 日本語 as Japanese, the second to say which language the page at the other end is in.',
					'**`aria-current="page"`** on the language you are already reading, because that link does lead to the current page.'
				]
			},

			{ type: 'h3', id: 'context', text: '`createContext`, and the third function it returns' },
			{
				type: 'p',
				text: '`t` was a prop. It was declared on eight components and written out at seventeen call sites, and every one of them said the same thing: *whatever my parent has*. A prop that is only ever forwarded is not a prop — it is a global with extra steps and a rename that touches eight files.'
			},
			{
				type: 'p',
				text: '`createContext` arrived in Svelte 5.40, and it is not sugar for `getContext`. `getContext(\'messages\')` is a string key and an `any`: two components can disagree about what is under it, a typo is a runtime `undefined`, and the type has to be re-asserted at every call. `createContext` hands back the accessors instead, so the key is a closure nobody can misspell and the type is written down once.'
			},
			{
				type: 'code',
				file: 'src/lib/i18n/context.ts',
				lang: 'ts',
				code: `
import { createContext } from 'svelte';
import { en, type Messages } from './messages/en.ts';

const [read, provide, has] = createContext<() => Messages>();

/**
 * Provide the catalogue to everything below. Called once, in \`Workspace.svelte\`.
 *
 * Takes a getter rather than a value — see the note above. Must run during
 * component initialisation, the same rule as \`setContext\`, because it *is*
 * \`setContext\` with the key and the type already decided.
 */
export function setMessages(catalogue: () => Messages): void {
	provide(catalogue);
}

/**
 * The catalogue getter, for a component that is only ever inside the workspace.
 * Throws during initialisation if no ancestor provided one, which is the point.
 *
 *     const catalogue = requireMessages();
 *     const t = $derived(catalogue());
 */
export const requireMessages = read;

/**
 * The catalogue getter, or the default one.
 *
 * The fallback is not laziness. Two trees render translated strings: the
 * application, which always provides, and the embedded custom element, which
 * cannot. Throwing is correct for the first and wrong for the second, and
 * \`has()\` is what tells them apart — at initialisation, before anything has a
 * chance to throw.
 *
 * \`en\` directly rather than \`messages(DEFAULT_LOCALE)\`: importing the barrel
 * would pull French and Japanese into the embed bundle, and the embed's whole
 * argument for existing is that it is small.
 */
export function useMessages(): () => Messages {
	return has() ? read() : () => en;
}

/** Whether an ancestor provided a catalogue. Exported so tests can assert it. */
export const hasMessages = has;`
			},
			{
				type: 'p',
				text: 'Three functions, and the third is the one people miss. `read()` returns the value **or throws** when no ancestor provided it — which is right, because a component that needs messages and cannot find them is broken, and a silent `undefined` surfaces as `Cannot read properties of undefined` three frames later in a component that is not the problem. `provide(value)` sets it. `has()` answers *without* throwing, which is the only way to ask whether you are inside a provider at all.'
			},
			{
				type: 'why',
				title: 'Why the context value is a function',
				text: 'Context is set once, at initialisation, and never again — but the catalogue is `$derived(messages(data.locale))`, and SvelteKit **reuses** a component across navigations that match the same route. Going from `/boards/abc` to `/fr/boards/abc` updates the prop in place on the component that is already mounted. Storing the catalogue would pin English forever; storing `() => t` stores something that genuinely never changes, and consumers wrap the call in `$derived`. `svelte-check` says so out loud if you get it wrong — "This reference only captures the initial value of `t`" — and it was right.'
			},
			{ type: 'h3', id: 'has', text: 'Where `has` earns its place' },
			{
				type: 'p',
				text: 'The embeddable viewer. `TesseraBoard.svelte` is a custom element: its own Svelte root, mounted by a page we do not control, with no ancestor of ours above it. It had three English literals in its markup — a loading line, a failure line and an `aria-label` — sitting outside the catalogue entirely, which is how a string stays untranslated for two years without anybody filing it.'
			},
			{
				type: 'p',
				text: 'The strict accessor cannot be used there: it throws during initialisation, and a custom element whose setup throws never defines itself at all. `useMessages()` asks `has()` first and falls back to the English catalogue — imported directly rather than through the barrel, because pulling French and Japanese into the embed bundle would undo the reason the embed exists.'
			},
			{
				type: 'terminal',
				code: `
$ # swap useMessages() for requireMessages() in the custom element
$ pnpm exec playwright test e2e/features.e2e.ts -g "catalogue with no provider"

  Error: expect(locator).toHaveAttribute(expected) failed
  Error: element(s) not found          ← it never mounted at all

  1 failed`
			},
			{
				type: 'note',
				text: 'That is the whole argument for `has` in one command. Without it the element does not render a fallback — it does not render.'
			},

			{ type: 'h3', id: 'formatters', text: 'The `Intl` cache' },
			{
				type: 'code',
				file: 'src/lib/i18n/index.ts',
				lang: 'ts',
				code: `
/**
 * Read, or build and remember.
 *
 * Svelte 5.57 added exactly this to \`SvelteMap\`, as \`getOrInsertComputed\`, and
 * these two caches are *not* SvelteMaps on purpose: a formatter cache is not
 * state anything should re-render for, and reading one inside a \`$derived\` must
 * not make that derived depend on which languages have been formatted so far.
 * So the shape is borrowed and the reactivity is not.
 *
 * It replaces a \`get(…) ?? new …\` followed by an unconditional \`set\`, which put
 * a write on the hot path of every timestamp on the page to re-store a value
 * that was already there. Nobody would have noticed; that is rather the point of
 * having a name for the pattern.
 */
function cached<K, V>(store: Map<K, V>, key: K, build: () => V): V {
	const existing = store.get(key);
	if (existing !== undefined) return existing;

	const built = build();
	store.set(key, built);
	return built;
}

const relative = new Map<Locale, Intl.RelativeTimeFormat>();
const dates = new Map<Locale, Intl.DateTimeFormat>();

const UNITS: [limit: number, divisor: number, unit: Intl.RelativeTimeFormatUnit][] = [
	[60_000, 1_000, 'second'],
	[3_600_000, 60_000, 'minute'],
	[86_400_000, 3_600_000, 'hour'],
	[604_800_000, 86_400_000, 'day']
];

/**
 * "3 minutes ago", in the viewer's language.
 *
 * Anything older than a week becomes an absolute date. "47 weeks ago" is a
 * number people have to convert; "12 October" is one they can read.
 */
export function ago(locale: Locale, when: Date, now: Date = new Date()): string {
	const elapsed = when.getTime() - now.getTime();
	const magnitude = Math.abs(elapsed);

	for (const [limit, divisor, unit] of UNITS) {
		if (magnitude < limit) {
			return cached(
				relative,
				locale,
				() => new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
			).format(Math.round(elapsed / divisor), unit);
		}
	}

	return cached(
		dates,
		locale,
		() => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' })
	).format(when);
}`
			},
			{
				type: 'p',
				text: '`Intl.DateTimeFormat` is expensive to construct and cheap to reuse, and a board list rebuilding one per row per render is a measurable cost on a slow phone. The cache is keyed by locale and never invalidated, because the set of locales is fixed at build time.'
			},
			{
				type: 'why',
				title: '`getOrInsertComputed`, borrowed rather than called',
				text: '`SvelteMap` has exactly this shape built in: `getOrInsertComputed(key, build)` reads, or builds and remembers. These two caches are deliberately **not** `SvelteMap`s, so `cached` is a local four-line version of it. A formatter cache is not state anything should re-render for, and reading one inside a `$derived` must not make that derived depend on which languages have been formatted so far — which is precisely what a reactive map would do. The name is worth having anyway: what it replaced was a `get(…) ?? new …` followed by an *unconditional* `set`, putting a write on the hot path of every timestamp on the page to re-store a value that was already there. Nobody would have noticed, which is rather the point of giving the pattern a name.'
			},
			{
				type: 'p',
				text: 'And the cut-off is a product decision worth copying: anything older than a week becomes an absolute date, because "47 weeks ago" is a number people have to convert and "12 October" is one they can read.'
			},

			{
				type: 'checkpoint',
				items: [
					'A key added to English and forgotten in French fails the build.',
					'Passing a string where a message wants a number fails the build.',
					'Adding a fourth language touches one folder.',
					'Every internal link and redirect is a `resolve()` call, and `pnpm lint` says so when one is not.',
					'Switching language keeps you on the same page, and arrowing through the choices navigates nowhere.'
				]
			}
		]
	},

	{
		slug: 'presence',
		title: 'Seeing each other',
		summary:
			'Cursors, selections and viewports on a channel with no guarantees at all — and the one place in this project where losing data is correct.',
		goal: 'Show where everybody is, at sixty updates a second, storing nothing.',
		blocks: [
			{
				type: 'p',
				text: 'Presence is the feature that makes a collaborative tool *feel* collaborative, and it is the only part of this system where the correct behaviour on failure is to forget.'
			},
			{
				type: 'code',
				file: 'src/lib/sync/client.svelte.ts',
				lang: 'ts',
				code: `
/**
 * Tell everybody where this replica is looking.
 *
 * Fire and forget, and deliberately not awaited by the caller: a pointer move
 * handler that awaits a network call is a pointer move handler that drops
 * frames.
 */
present(update: Omit<PresenceUpdate, 'boardId' | 'actor'>): void {
	this.#lastPresence = { ...update, boardId: this.boardId, actor: this.actor };
	void this.#sendPresence(this.#lastPresence);
}

async #sendPresence(update: PresenceUpdate): Promise<void> {
	try {
		await announcePresence(update);
	} catch {
		// Presence is disposable by definition. A failure is the next heartbeat's
		// problem, and showing an error for a cursor position would be absurd.
	}
}`
			},
			{
				type: 'p',
				text: 'Fire and forget, and deliberately not awaited by the caller: a pointer-move handler that awaits a network call is a pointer-move handler that drops frames. And the `catch` is empty on purpose — showing an error for a cursor position would be absurd.'
			},
			{
				type: 'code',
				file: 'src/lib/remote/sync.remote.ts',
				lang: 'ts',
				code: `
/**
 * Say where this replica's cursor, selection and viewport are.
 *
 * Writes nothing. The roster lives in memory in \`server/presence.ts\`, and the
 * result is broadcast to everybody watching the board and then forgotten. A
 * dropped presence packet is not an error, it is the next one arriving.
 *
 * \`viewer\` is enough. Somebody with read-only access is still *present*, and
 * hiding their cursor from the people they are talking to on a call is a worse
 * outcome than showing it.
 */
export const announcePresence = command(PresenceSchema, async (update) => {
	const user = requireUser();

	await requireAccess(update.boardId, user.id, 'viewer').catch((thrown: unknown) => {
		if (thrown instanceof AccessError) error(thrown.status, thrown.message);
		throw thrown;
	});

	const peers = announce(update, { userId: user.id, name: user.name });
	publish(update.boardId, { type: 'presence', peers });
});`
			},
			{
				type: 'p',
				text: '`viewer` is enough. Somebody with read-only access is still *present*, and hiding their cursor from the people they are talking to on a call is a worse outcome than showing it. Permission questions are about what you may *change*, not about whether you exist.'
			},

			{ type: 'h3', id: 'the-roster', text: 'The roster' },
			{
				type: 'code',
				file: 'src/lib/server/presence.ts',
				lang: 'ts',
				code: `
export function announce(
	update: PresenceUpdate,
	who: { userId: string; name: string },
	now = Date.now()
): Peer[] {
	const peers = boards.get(update.boardId) ?? new Map<string, Peer>();

	peers.set(update.actor, {
		actor: update.actor,
		userId: who.userId,
		name: who.name,
		hue: hueFor(who.userId),
		cursor: update.cursor,
		selection: update.selection,
		viewport: update.viewport,
		at: now
	});

	boards.set(update.boardId, peers);`
			},
			{
				type: 'p',
				text: 'A `Map` of `Map`s, one entry per open tab, expired by comparison rather than by a cleanup job. A server restart drops the roster and every client re-announces within a heartbeat, which is the whole recovery story.'
			},
			{
				type: 'code',
				file: 'src/lib/sync/protocol.ts',
				lang: 'ts',
				code: `
/**
 * How long a peer may go unheard-from before they are dropped from the roster.
 *
 * A browser that is closed mid-drag sends no goodbye, and the disconnect is only
 * noticed when the stream's \`cancel\` fires — which for a machine that went to
 * sleep can be minutes. Without an expiry, a board accumulates ghosts.
 */
export const PRESENCE_TIMEOUT_MS = 15_000;

/** How often a client re-sends its presence even if nothing moved, to stay alive. */
export const PRESENCE_HEARTBEAT_MS = 5_000;

/** The keep-alive interval on the server's side of the stream. */
export const STREAM_PING_MS = 20_000;`
			},
			{
				type: 'p',
				text: 'Two numbers that have to relate: a heartbeat of five seconds against a timeout of fifteen means a peer has to miss three in a row before they vanish. Set them closer together and people flicker off the roster on a bad connection; set them further apart and a closed tab lingers as a ghost.'
			},

			{ type: 'h3', id: 'colour', text: 'A colour you can refer to' },
			{
				type: 'code',
				file: 'src/lib/server/presence.ts',
				lang: 'ts',
				code: `
/**
 * A stable colour per person, derived rather than assigned.
 *
 * Assigning from a pool means the same colleague is amber today and cyan
 * tomorrow, and two people can swap between reloads — which makes "the green
 * cursor" useless as a way of referring to somebody mid-conversation. Hashing
 * the user id gives everybody one colour forever, at the cost of the occasional
 * collision, which is a much smaller problem than instability.
 */
export function hueFor(userId: string): number {
	let hash = 2166136261;
	for (let i = 0; i < userId.length; i += 1) {
		hash ^= userId.charCodeAt(i);
		hash = Math.imul(hash, 16777619);
	}
	return (hash >>> 0) % 360;
}`
			},
			{
				type: 'why',
				title: 'Derived rather than assigned',
				text: 'Assigning colours from a pool means the same colleague is amber today and cyan tomorrow, and two people can swap between reloads — which makes "the green cursor" useless as a way of referring to somebody mid-conversation. Hashing the user id gives everybody one colour forever, at the cost of the occasional collision. **Stability is worth more than uniqueness here**, and noticing which of the two a feature actually needs is the general skill.'
			},

			{
				type: 'checkpoint',
				items: [
					'Cursors move at sixty frames a second and nothing is written to disk.',
					'Closing a tab removes the avatar immediately; killing the browser removes it within fifteen seconds.',
					'The same person is the same colour on every board, forever.'
				]
			}
		]
	}
];
