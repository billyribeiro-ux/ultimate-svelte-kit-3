import { readFileSync } from 'node:fs';
import type { Chapter, Block } from './course.ts';

interface Brief {
	title: string;
	problem: string;
	change: string;
	test: string;
	evidence: string;
	review: string;
}

const briefs = {
	strikeflow: {
		title: 'Can a second server double the signup limit?',
		problem:
			'A bucket is a count and a time when counting starts over. Open src/lib/server/rate-limit.ts. Draw three columns on paper for time, visitor and decision. Predict the result of four requests at times 0, 1, 2 and 1000 with a two-request limit and a 1000 ms window. Check the exact comparison at the boundary.',
		change:
			'Extract a counter factory with an injected clock returning a number. Name the return type as a union with an allowed branch and a refused branch carrying retry time. Narrow it before rendering the refusal in the signup flow. Keep the ordinary HTML form usable before hydration.',
		test: 'Extend rate-limit.spec.ts with the four times, two different keys and two independent factories. Alternate requests between the factories and record how many get through. Run e2e/guide-signup.e2e.ts with its script-free path. Try a keyboard-only submission and find the error without using colour.',
		evidence:
			'Show the predicted and observed decisions side by side. Explain why a shared IP can reject an innocent visitor. Decide who owns enforcement when a second instance starts and how you would revert to one without losing submitted leads.',
		review:
			'With a half-open window the decisions are allow, allow, refuse, allow. Two independent counters can admit four in the first window. A process restart erases both count and deadline. Sharing a writable store requires an atomic increment and expiry policy. A timer in the component cannot enforce that rule.'
	},
	halfpast: {
		title: 'Resolve a race for the last appointment',
		problem:
			'Two browsers see one opening. One is still showing yesterday’s availability when a provider changes hours. Trace the read and write through src/lib/server/scheduling.ts, write-queue.ts and the database. Mark the last point at which both clients can still be right.',
		change:
			'Represent confirmation as a discriminated union of booked, occupied and invalid-local-time. Carry the confirmed instant only on booked. Map each outcome to a visible message and an explicit next action. Retain the server check for clients with scripting disabled.',
		test: 'Use an isolated seeded database. Start two independent sessions and pause both after availability loads. Release both writes together. Repeat with reversed order. Include a spring gap and both occurrences of an autumn overlap in Europe/London. Assert the number of stored bookings and the losing client’s recovery.',
		evidence:
			'Extend scheduling.spec.ts with fixed instants and e2e/booking.e2e.ts with a race. Include the event timeline and one paragraph on the limits of a process-local queue if two servers write to the same database.',
		review:
			'The availability page makes no reservation. Resolve wall time in the provider zone, check overlap in the write transaction and publish only after commit. A loser should get a refreshed choice. Reverting the new UI must preserve the server invariant.'
	},
	sequent: {
		title: 'Prove a replay after an engine upgrade',
		problem:
			'An engine refactor changes the relative order of two fills at the same price. Start at packages/core/src/apply.ts. Identify each input that can influence order, event IDs and fees. Decide what a replay must preserve for an old log.',
		change:
			'Write a typed replay comparison that returns the first mismatching sequence and its two events. Derive event types with ReturnType and indexed access. Use a switch with a never check to force a decision when a new event variant arrives. Keep clock and random inputs outside the engine.',
		test: 'Generate an equal-price tie, a partial fill, a cancel and a restart after each prefix. Compare ordered events and reconstructed balances against a fresh replay. Reverse tie priority in a local copy and show that the test fails even if aggregate balances match.',
		evidence:
			'Submit the smallest failing input, generator seed and a version policy for old commands. Use packages/core/src/invariants.spec.ts as a reference. Include the exact sequence at which an operator must stop a rolling upgrade.',
		review:
			'Matching totals can conceal a different counterparty. Preserve sequence order and exact minor units. Run the candidate against a copy of the log without publishing its events. Stop at the first divergence and keep the old reader available until replay agrees.'
	},
	tessera: {
		title: 'Restore history while a replica is offline',
		problem:
			'An editor saves a checkpoint while another tab is disconnected. Decide whether the label names local intent or acknowledged state. Trace the checkpoint controls in Workspace.svelte and History.svelte and the message that permits a restore.',
		change:
			'Give the control a typed state machine for pending, acknowledged and refused. Tie the acknowledgement to a version and make a stale reply harmless. Surface waiting and refusal to keyboard and screen reader users. Keep local drawing available while waiting.',
		test: 'Extend e2e/features.e2e.ts. Disconnect one context, edit both, restore the named checkpoint, reconnect and deliver one message twice. Compare document content on both peers and after reload. Reverse delivery order and keep the trace when a property fails.',
		evidence:
			'Draw the two timelines with causal arrows. Explain which concurrent strokes survive under your policy. Measure reconnect-to-convergence time separately from network downtime. Include how a client running the previous version interprets the restore.',
		review:
			'A button can prevent a premature request, but cannot order remote operations. Test acknowledgement before labelling a checkpoint and make duplicate application idempotent. A restore that silently discards an unseen concurrent edit needs explicit product approval.'
	},
	sextant: {
		title: 'Keep a rejected query private and recoverable',
		problem:
			'A tenant submits a slow query, retries after a refusal and changes the time range while the retry is in flight. Identify the validated query, tenant scope, work budget and rendered result in src/routes/[tenant]/explore/+page.svelte and its server call.',
		change:
			'Model accepted and refused results with a discriminant. Give each run an identity and retain focus on the connected retry target only while that run still owns focus. Verify tenant membership on the server for every attempt. Keep refusal messages free of query literals.',
		test: 'Use e2e/explore.e2e.ts to delay the first response, refuse the second and disconnect the third. Test two tenants containing identical service names. Assert zero foreign rows, the correct active element after each response and an actionable script-free path.',
		evidence:
			'Compare examined rows with returned rows for the same filter and two window sizes. Submit the query plan, a redacted trace, and a rollback threshold for refusals. Check e2e/auth.e2e.ts against the named signIn action with JavaScript disabled.',
		review:
			'A result limit bounds output, not scan cost. Apply tenant and time bounds before expensive work. A boundary may construct an element off screen, then replace it. Check focus after settlement and the browser frame, and yield ownership to an intervening Run.'
	},
	ostinato: {
		title: 'Separate a renderer from the clock',
		problem:
			'A frame stalls while a sequencer is playing. Decide what should happen to the meter, the highlighted step and the scheduled events. Trace the animation callback in the studio and find the independent scheduling clock.',
		change:
			'In src/lib/lab/renderer.ts inspect createRenderer and the mapping Record<NodeType, StepNode>. Extend the experimental in-memory host with a typed mutation log. Mount Step.svelte twice, update one velocity and unmount the other. Keep the ordinary DOM studio as the stable implementation.',
		test: 'Extend renderer.svelte.test.ts. Assert node identity, text and attributes, sibling order after a move and removal of listeners after teardown. Simulate a paused display clock with a continuing scheduling clock. Count missed and duplicate events separately from dropped frames.',
		evidence:
			'Show one deterministic host trace and one studio browser trace. Explain why the host test cannot validate layout, accessibility or timing on a device. Give a release plan that leaves the experimental compiler option and lab component out of a stable-only build.',
		review:
			'A frame callback observes playback. Driving scheduled work from it would inherit tab throttling. Reparenting must detach the original node before locating its new index. Moving a fragment must preserve child order. Test those rules before considering another host.'
	},
	abacus: {
		title: 'Protect a cell draft from stale references',
		problem:
			'Open /lesson and src/lib/lesson/draft.svelte.ts. Compare a saved value, an editable draft and a committed edit. Predict whether changing a reference captured before Reset can still change what the user sees.',
		change:
			'Use $state.deep for the saved record and $derived.deep for a mutable projection of its input and revision. A revision lets Reset replace a draft even if the saved text is unchanged. Add a typed conflict branch for a remote edit arriving while dirty. Present both choices without mutating the saved record during render.',
		test: 'Extend draft.svelte.test.ts with a stale reference, two resets, a same-value commit and a remote revision during editing. Compare the lesson grid to the incremental engine after a cycle is introduced and broken. Exercise Enter, Escape and word selection in the grid.',
		evidence:
			'Record recomputation counts for an unrelated change and a dependency change. Include an undo trace, the exact conflict policy and a downgrade path using an ordinary $state draft copied on explicit edit and reset.',
		review:
			'A derived object can be replaced when a dependency changes. Holding a stale object does not grant ownership of the next revision. Read through the current getter, compare revisions on save, and avoid a copying effect that can overwrite in-progress input.'
	},
	meridian: {
		title: 'Define the contract for a live trip',
		problem:
			'A reader loses access while still connected. Another reader moves a pointer during a save. List the independent facts required for every yield of watchTrip in src/lib/remote/live.remote.ts. Distinguish identity, current permission, document version and transient presence.',
		change:
			'Extend the typed change model in src/lib/server/live.ts with a design for permission invalidation. Demonstrate how to terminate a revoked subscription even when no pointer moves. Keep cache lifetime per subscription and make the abort path release its listener.',
		test: 'Start with live.spec.ts. Permute a save and a burst of presence events. Revoke access between yields and prove a former member receives no later document. Test a disconnected client and a changed version even if the signal says presence. Compare with e2e/collab.e2e.ts.',
		evidence:
			'Submit a sequence diagram and test output. Price the memory cost at 1000 subscribers to a 200 KiB document, including which objects may be shared. State whether you would ship a process-local room registry on two replicas and who owns the migration.',
		review:
			'A thousand independent copies cost roughly 195 MiB before object overhead. A document signal must dominate a pointer signal. Rechecking access at each wake bounds what can be sent, but immediate revocation also requires a wake source. Separate that requirement from the read optimisation in the incident drill.'
	}
} satisfies Record<string, Brief>;

const practice = {
	strikeflow:
		'Submit the same field twice through a named page action. Then submit a single bad address and a valid one, both with scripting off and after hydration. Explain which checks survive a direct POST. Add a case for a file where a string is expected.',
	halfpast:
		'Two POST requests race for one slot. Lose the successful response, then retry with the same attempt ID. Show how to distinguish a retry from a second customer. Add a case for reusing that ID on another slot. The lab map is process-local. Transfer the invariant to the database in the real project.',
	sequent:
		'A fill reorders two rows while one holds an unsaved note. An older snapshot then arrives. Test both the DOM identity of the edited input and the ordering of the server revisions. Extend the test with an equal-sequence duplicate carrying different data.',
	tessera:
		'Zoom, unmount and remount the board. Trace the world coordinate and listener count across the three operations. Show why reading scale during the pointer event differs from capturing it on mount. Repeat with a nonzero scroll offset.',
	sextant:
		'A successful reply arrives after a newer refusal. Control the network order from Playwright. Reverse the outcome so a late refusal follows a newer success. Prove that both the result and the keyboard focus belong to the latest run.',
	ostinato:
		'Deliver absolute clock ticks 1, 4, 4, 2 and 5. Pause, then deliver 8. Explain which reads cause the effect to subscribe and which happen only in the callback. Extend the test with a resume and a second pause. Document the chosen catch-up policy.',
	abacus:
		'A peer commits the same value while the local user has a dirty draft. Trace revision, draft and source separately through save and reload. Write a second case with two independent editors. Show that one editor cannot clear the conflict of the other.',
	meridian:
		'Run the synthetic stream twice with reuse on and off. A viewer loses access, then becomes eligible later. Decide whether the original subscription can ever resume. Add an initial refusal and a new subscription after a legitimate rejoin. Check the actual server permission boundary separately.'
} satisfies Record<keyof typeof briefs, string>;

const resizeChecks = {
	strikeflow:
		'Measure the hero, chart host and inner table separately. At the 320px plot height requested by the home page, the table must fit and the headline must be free to wrap. Temporarily apply a border to every table cell. Which measurement detects the extra pixels first?',
	halfpast:
		'Open the Willow Lane booking page. Select a day with available times. After each resize, tab through the slots and check that the selected date stays visible and each time can still be reached.',
	sequent:
		'In the terminal, scroll Your orders to the last column at phone width. Prove the region scrolls while the document stays within the viewport. Repeat with reduced motion and inspect the containing block of the Actions label.',
	tessera:
		'Open the demo board. Record the world coordinates of a shape. Resize the workspace, then select the same shape. Check its coordinates and hit target separately so a drawing error cannot hide a pointer error.',
	sextant:
		'Resize during sign-in and check for an unhandled rejection. Open a time series in Explore and compare the chart height before and after the round trip. Use skipTransition() in a browser test to reproduce snapshot cancellation on demand.',
	ostinato:
		'Open the studio. Measure the meter in CSS pixels and compare its canvas backing dimensions at two device pixel ratios. Check that a changing signal moves the reading without growing its container.',
	abacus:
		'Select a cell in the local sheet and scroll inside the virtual grid. Record the active address and visible range after each resize. Check that keyboard navigation can reveal the selection without scrolling the entire document sideways.',
	meridian:
		'Open a trip with a mapped route. Resize the trip while the map is visible. Compare the map canvas with its container and verify that the same stop can still be selected after returning to desktop width.'
} satisfies Record<keyof typeof briefs, string>;

const heading = (id: string, text: string): Block => ({ type: 'h3', id, text });
const p = (text: string): Block => ({ type: 'p', text });
export function assessment(project: keyof typeof briefs): Chapter {
	const b = briefs[project];
	return {
		slug: 'engineering-review',
		title: b.title,
		summary: b.problem,
		goal: 'Defend a change with a failing example, a typed implementation and a repeatable release decision.',
		blocks: [
			heading('brief', 'Reproduce the problem'),
			p(b.problem),
			heading('independent', 'Diagnose an independent SvelteKit failure'),
			p(practice[project]),
			p(
				'At the repository root, prepare the lab once. Start creates an intentionally faulty copy. The first check should fail at the named assertion. Edit only your copy under advanced/labs/src/routes/attempt/' +
					project +
					'. Repeat the check and add a new case before comparing with the reference. The starter command preserves existing work. Run the check from the repository root after each repair.'
			),
			{
				type: 'terminal',
				code:
					'pnpm install --frozen-lockfile\npnpm --dir advanced install --frozen-lockfile\npnpm exec playwright install chromium\npnpm run lab start ' +
					project +
					'\npnpm run lab check ' +
					project
			},
			p(
				'Have a reviewer choose a different input or event ordering. Predict the result before running it. A pass requires the original failure, a working repair and the new case. Then apply the reasoning to the full project below.'
			),
			heading('implementation', 'Build the change in TypeScript'),
			p(b.change),
			...walkthrough(project),
			heading('proof', 'Try to disprove the design'),
			p(b.test),
			p(
				'Run these commands in the prepared project directory. Use the project README for the local database and browser setup.'
			),
			{
				type: 'terminal',
				code:
					'pnpm run check\npnpm run lint\n' +
					(project === 'sequent' ? 'pnpm run test' : 'pnpm run test:unit --run') +
					'\npnpm run test:e2e'
			},
			heading('layout', 'Test a live resize'),
			p(
				'Keep one tab open. Resize it from 1920 × 1080 to 390 × 844, then 2560 × 1440 and back to the starting size. Wait for fonts and layout animations to settle at each size. Sample the main panel height and document.documentElement.scrollWidth every 12 animation frames through frame 48. Report any continuing growth or width beyond the viewport. Include the before and after values in your review.'
			),
			p(resizeChecks[project]),
			heading('review', 'Prepare the review'),
			p(b.evidence),
			p(
				'Give a reviewer the failing test first, then the patch, then the exact command to reproduce the result. Include one alternative you rejected, its cost and the observation that would change your mind. Have the reviewer run the test on a fresh checkout.'
			),
			heading('score', 'Score the submission out of ten'),
			p(
				'Award up to two points each for the reproduction, typed design, negative tests, measured evidence and rollback plan. Give one for an explained claim and two for an independently repeatable demonstration. Pass at eight with no zero. A breach of the stated data or access invariant blocks release at any score.'
			),
			{ type: 'why', title: 'Compare after submitting', text: b.review },
			{
				type: 'checkpoint',
				text: 'Can another engineer reproduce the failure, verify the change and safely back it out using only your handoff?'
			}
		]
	};
}

export const incident: Chapter = {
	slug: 'incident-drill',
	title: 'The pointer storm across Meridian and Sextant',
	summary:
		'Two collaborators move their pointers. The trip has not changed, yet the server keeps reading it. Take command of the incident and prove a reversible fix.',
	goal: 'Run a production-build incident locally, isolate the causal change and write a release decision supported by telemetry.',
	blocks: [
		heading('start', 'Set up a controlled incident'),
		p(
			'Work from the Git repository root on macOS or Linux with Node 26.15.1, pnpm 12.31.0, Git and ps. Leave loopback ports 4281 and 4282 free. The drill installs and builds isolated copies, seeds disposable databases and launches Chromium. It does not require a production account.'
		),
		{
			type: 'terminal',
			code: 'pnpm install --frozen-lockfile\npnpm exec playwright install chromium\npnpm run capstone'
		},
		p(
			'Read tools/incident.ts and save the four JSON records. Ben alternates between two stops twelve times. Ana must see his selection each time. The harness waits for at least two presence snapshots per selection on average. A missing exporter cannot pass by reporting zero work. Each phase starts with its own copy of the same seeded trip.'
		),
		heading('diagnose', 'Act as incident commander'),
		p(
			'Name an incident lead, a Meridian owner and a Sextant observer. Record impact, start time, one falsifiable hypothesis and the next update time. Before reading the patch, predict how snapshot count, full reads and visible latency would change if the bottleneck were serialization instead of SQL.'
		),
		p(
			'Trace the trip.snapshot span from watchTrip through src/lib/server/sextant.ts into the Sextant span table. The query starts after a high-water mark, filters by service, span and presence change, then counts the read attribute. Inspect the allowed metadata. Never copy an ingest key, cookie, email or trip title into the incident record.'
		),
		{
			type: 'code',
			lang: 'ts',
			file: 'src/lib/server/sextant.ts',
			from: 1,
			to: 63,
			code: readFileSync(new URL('../meridian/src/lib/server/sextant.ts', import.meta.url), 'utf8')
		},
		heading('fix', 'Rebuild and challenge the fix'),
		p(
			'In a practice branch replace needsRead with a function that always returns true. Confirm the canary fails. Write the smallest decision table that covers rollback, cold start, version mismatch, a document signal and an unchanged presence signal. Implement it and compare with live.spec.ts. Next, reverse the order of a pointer movement and a document update. Explain why the mailbox must retain the document signal.'
		),
		p(
			'Attempt the same workload after revoking a viewer. Reject any patch that caches permission with the document. Check disconnect cleanup and ensure real edits still reach the other viewer. After each measurement the drill adds Faro, checks the other browser and requires two successful document readbacks. The separate collab.e2e.ts suite tests removal of a companion.'
		),
		heading('release', 'Make the release decision'),
		p(
			'The baseline process starts with LIVE_REUSE=off. A replacement with on is the canary. A restart with off is the rollback. The final on process repeats the fix. These are isolated process replacements on one machine. A real staged rollout also needs concurrent control traffic, a drain strategy for existing subscriptions and independent deployment monitoring.'
		),
		p(
			'For each phase divide fullReads by snapshots. The expected fractions are 1, 0, 1 and 0 with no observed errors. Stop on a missing sample, unauthorized yield, lost edit or incorrect fraction. Record snapshot p95, visible p95, login-to-live timings and process RSS separately. Define a latency budget before a larger trial. With twelve observations nearest-rank p95 is the maximum, and browser polling dominates the visible measurement.'
		),
		p(
			'Compare audit/incident.ndjson with your run. The reference went from 24 full reads to zero, back to 24 and then to zero. Permission checks and payload serialization continued. This demonstrates a reduction in full reads for unchanged presence, with no basis for claiming a production latency win.'
		),
		heading('further', 'Challenge the release in projects nine and ten'),
		p(
			'The historical visible p95 rose from 100.10 ms to 1,181.38 ms during the canary and stayed high on rollback. The read counts prove that the switch works. That leaves the latency question open. In Relay, prove that stale workers cannot commit. In Beacon, use the four records and twenty paired blocks to decide whether to stop. Open relay-course/dist/index.html and beacon-course/dist/index.html from the repository root.'
		),
		heading('handoff', 'Submit a blameless review'),
		p(
			'Attach the failing test, patch, four records and a timeline in UTC. Give a second person the rollback switch and ask them to recover without coaching. Assign owners and dates to a stale-access alarm, an exporter outage drill and a larger load trial. Document which measurements would cause you to abandon reuse.'
		),
		{
			type: 'checkpoint',
			text: 'Score two points each for diagnosis, safe implementation, independent telemetry, demonstrated rollback and an actionable handoff. Require nine of ten and all access, freshness and rollback checks. Repeat the drill if any of the four phases lacks evidence.'
		}
	]
};

export function introduce(chapter: Chapter, project: keyof typeof briefs) {
	const beginner = project === 'strikeflow';
	chapter.blocks.push({
		type: 'why',
		title: 'How to use this edition',
		text: beginner
			? 'Start with the explanations and type each example yourself. TypeScript adds checks before code runs. The browser receives JavaScript. When you reach the signup form, try it with scripting turned off. Your review includes a broken form handler and a separate design question about two servers sharing a limit.'
			: 'Use the pinned TypeScript 7.1.2 compiler for the application. The tools/lint workspace isolates TypeScript 6.0.3 for the ESLint parser. Svelte-check labels its TypeScript 7 integration experimental. Run the project check, build and browser tests together before changing a boundary.'
	});
	chapter.blocks.push({
		type: 'note',
		title: 'Experimental features and the stable path',
		text: 'In this edition, treat async expressions in Svelte components and SvelteKit remote functions as experimental. For a stable path, await data in a server load, read typed PageProps and submit a native POST to a page action. In Sextant, compare src/routes/sign-in/+page.server.ts and +page.svelte with e2e/auth.e2e.ts. The same sign-in works with JavaScript disabled. The optional custom renderer in Ostinato is experimental too.'
	});
}

/** Keep the worked examples tied to the implementation, including the starter projects. */
function walkthrough(project: keyof typeof briefs): Block[] {
	const dir =
		project === 'strikeflow'
			? 'strikeflow-site'
			: project === 'halfpast'
				? 'halfpast-app'
				: project;
	function quote(file: string, from: number, to: number): Block {
		const source = readFileSync(new URL(`../${dir}/${file}`, import.meta.url), 'utf8');
		const lines = source.split('\n').slice(from - 1, to);
		if (lines.length !== to - from + 1) throw new Error('Incomplete lab quotation ' + file);
		return {
			type: 'code',
			file,
			from,
			to,
			lang: file.endsWith('.svelte') ? 'svelte' : 'ts',
			code: '\n' + lines.join('\n')
		};
	}
	switch (project) {
		case 'strikeflow':
			return [
				quote('src/lib/server/rate-limit.ts', 47, 60),
				p(
					'An interface describes which fields an object must have. A question mark makes a field optional. The current result permits a contradictory combination of allowed and retry time. Replace the boolean with literal true and false branches. Try constructing an allowed result with a positive delay and check that the compiler rejects it.'
				)
			];
		case 'halfpast':
			return [
				quote('src/lib/server/write-queue.ts', 36, 70),
				p(
					'Follow T from the task into run and back to the caller. The queue can contain different result types because only its tail is shared. Predict what happens if the first task rejects, then remove the rejection handler in a scratch copy and observe the next waiter.'
				)
			];
		case 'sequent':
			return [
				quote('packages/core/src/apply.ts', 93, 121),
				p(
					'ReturnType<typeof apply>[number] names one emitted event. Read the switch as a total function. When a variant is added, make the compiler show every downstream comparison that must change. A cast at the switch boundary would hide that work.'
				)
			];
		case 'tessera':
			return [
				quote('src/lib/components/History.svelte', 34, 55),
				p(
					'The caught value starts as unknown. isHttpError narrows it before body.message is read. Keep a generic transport error for an absent response. Observe that finally clears the pending sequence even if the promise rejects.'
				)
			];
		case 'sextant':
			return [
				quote('src/routes/sign-in/+page.server.ts', 44, 100),
				p(
					'The stable fallback uses PageServerLoad and Actions. Read the failure branch of the schema before reading the successful output. A typed form field is still untrusted on the wire. Disable scripting, submit bad credentials, then submit valid credentials. Compare the native response with the enhanced form.'
				),
				quote('e2e/auth.e2e.ts', 19, 37)
			];
		case 'ostinato':
			return [
				quote('src/lib/lab/Step.svelte', 1, 7),
				p(
					'The component describes the output shape. The host supplies insertion, removal, attributes and events. Record maps every supported node kind to a host representation. Remove the fragment branch in a scratch copy and inspect the changed tree.'
				),
				quote('src/lib/lab/renderer.ts', 1, 67),
				quote('src/lib/lab/renderer.svelte.test.ts', 1, 19)
			];
		case 'abacus':
			return [
				quote('src/lib/lesson/draft.svelte.ts', 1, 23),
				p(
					'The getter reads the current projection each time. Destructure it once and the caller keeps a reference to a previous revision. This test makes that difference visible.'
				),
				quote('src/lib/lesson/draft.svelte.test.ts', 1, 19)
			];
		case 'meridian':
			return [
				quote('src/lib/server/live.spec.ts', 1, 29),
				p(
					'Read the test as a policy table. The mailbox owns one pending change per subscriber. Close ends the pending read. Neither the cache key nor the change kind proves that the viewer still has permission.'
				)
			];
	}
}
