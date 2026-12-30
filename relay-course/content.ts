import { book, type Lesson } from '../tools/advanced/book.ts';

const q = 'advanced/relay/src/lib/server/queue.ts';
const route = 'advanced/relay/src/routes/';
const tests = 'tools/advanced/core.test.ts';
const lessons: Lesson[] = [
	{
		slug: 'lost-reply',
		title: 'A worker comes back from the dead',
		prompt:
			'A customer sees one export. North and South both claim to have finished it. Which fact in the database could settle the dispute?',
		explain: [
			'Begin with the terminal in Halfpast. A process-local promise queue serialises the writers it can see. Start a second process and each has its own tail. Relay moves authority to one SQLite file. The two browser buttons simulate workers. The concurrency test later opens the same file from separate Node processes.',
			'A job is the durable intention to do work. A lease grants temporary authority to one attempt. A receipt records the effect we can commit locally. A client request key, a job ID and a lease token have three different lifetimes. Reusing one identifier for all three makes an old attempt indistinguishable from a new one.',
			'Use Node 26 and the pinned pnpm from the repository. Keep this unauthenticated training console on loopback. It contains no export service. Its only external input is a short label. Run the first three commands once, then start the app and open the address printed by Vite.'
		],
		command:
			'pnpm install --frozen-lockfile\npnpm --dir advanced install --frozen-lockfile\npnpm exec playwright install chromium\npnpm --dir advanced/relay run dev',
		exercise:
			'Submit export A with key batch-1 twice. Change the text and submit that key again. Claim with North, advance ten seconds, claim with South and complete North first. Predict the HTTP status, visible state and receipt count after every step. Now complete South twice.',
		proof:
			'Show the network log and database state. Identify which requests may safely repeat. Give an example of an external email provider accepting a send before this database commits.',
		source: [[q, 1, 19, 'DatabaseSync']]
	},
	{
		slug: 'storage',
		title: 'Choose the commit boundary',
		prompt:
			'Design the schema before reading any SQL. Mark the transitions that must survive process loss together.',
		explain: [
			'Put uniqueness where competing writers agree. The request key is unique in jobs. The job ID is the primary key in receipts. Leases keep their history. A job points to the current token only while running. The journal orders committed observations, including refusals.',
			'BEGIN IMMEDIATE acquires the SQLite writer reservation before reading the next job. The second writer waits or gets a busy error. A plain deferred transaction can read first and fail to upgrade its snapshot. WAL permits readers to keep their own snapshot while another writer commits.',
			'The transaction callback is synchronous. An async function can return a promise before its first awaited operation finishes. This helper would then commit early. Work out how to reject promise-returning callbacks in TypeScript and add a runtime check for untyped callers. Keep network I/O outside the transaction.'
		],
		exercise:
			'Draw the lock sequence for two writers and one dashboard reader. Reconstruct the schema in a scratch database. Explain the column order in the available index using EXPLAIN QUERY PLAN on the claim query. Compare the plan after changing the ordering to job ID alone.',
		proof:
			'Hand in the two query plans, a timeline and a crash table for every statement between BEGIN and COMMIT. Explain the event-loop impact of a synchronous five-second busy timeout.',
		source: [
			[q, 24, 55, 'constructor'],
			[q, 62, 77, 'snapshot']
		]
	},
	{
		slug: 'identity',
		title: 'Keep a retry distinct from a new request',
		prompt:
			'A response is lost after commit. The browser sends another POST. Which layer decides whether it repeats a job?',
		explain: [
			'Start at the form boundary. FormData can contain files, missing values or repeated names. A generated Actions type checks the handler, while the handler still has to validate the wire data. The parser narrows to Command so the database switch can consume only fields that belong to that variant.',
			'The action returns a failure for a malformed request and a conflict for a refused state transition. The database checks the key against the normalised task. The same key and task recover the original ID. Reusing a key for a different task must produce a conflict even if the first job is already done.',
			'The global key namespace is deliberate for this single-user lab. In a hosted service two organisations may submit batch-1. Scope the key to an authorised organisation before considering a shared deployment.'
		],
		exercise:
			'Write the native form and submit it with scripting off. Add a test that posts two different type fields. Implement a parser that refuses ambiguous commands. Extend the exercise to organisation-scoped uniqueness and migrate an existing batch without discarding receipts.',
		proof:
			'Demonstrate HTTP 400 for ambiguous input, 409 for incompatible reuse and one durable job after a legitimate retry. Show the down-migration decision when two organisations now share a key.',
		source: [
			[route + '+page.server.ts', 1, 46, 'fail'],
			[q, 87, 97, "case 'enqueue'"]
		]
	},
	{
		slug: 'fencing',
		title: 'Fence an expired worker',
		prompt: 'At exactly t = 10 a second worker starts. Which attempt may write?',
		explain: [
			'The scenario clock advances by explicit transactions. A lease granted at time zero owns the interval from zero inclusive to ten exclusive. Expiry uses due less than or equal to now. Completion requires due greater than now. There is no instant at which both tests should pass.',
			'Claims select an eligible job by due time and then ID. Inserting a lease generates a new token. The update stores that token before commit. A late completion must present the current token inside the write transaction. Checking its historical existence would accept a former owner.',
			'Never infer worker identity from this token in a hosted service. It is a sequence number in a local demonstration. A real worker also needs authenticated scope. If old lease rows are ever deleted, preserve the high-water mark so an old token cannot become current again.'
		],
		exercise:
			'Rebuild the claim branch without looking at the listing. Draw two legal serial histories for expiry racing completion. Temporarily replace the token test with a lookup by historical job ID. Run the two-process test and show the first violated assertion.',
		command: 'node --test --test-name-pattern="two Node processes" tools/advanced/core.test.ts',
		proof:
			'Submit the two process IDs, winning lease and losing response from a run you instrumented. Repeat after the original processes have exited. Include the smallest trace that breaks the unsafe version.',
		source: [
			[q, 98, 123, "case 'advance'"],
			[q, 124, 146, "case 'complete'"],
			[tests, 17, 52, 'test(']
		]
	},
	{
		slug: 'recovery',
		title: 'Crash between the effect and the journal',
		prompt:
			'An acknowledgement succeeds, then writing its audit entry fails. Can the next worker safely retry?',
		explain: [
			'An exception between the receipt and the journal is a stronger test than an exception before work begins. Inject a trigger that aborts the journal insert. The transaction must restore the old lease, remove the tentative receipt and leave the version unchanged. Remove the trigger and retry the same token.',
			'An explicit failure schedules the first retry ten seconds later and the next twenty seconds later. A third failure ends in a dead letter. A worker that vanishes takes a separate expiry path. Both paths charge attempts at claim time so repeated crashes cannot grant unlimited attempts.',
			'A remote side effect cannot join the local transaction. Persist a delivery intention in the same commit, deliver it separately with a stable idempotency key and handle a crash after remote acceptance. Define what an operator does if the remote system cannot recognise that key.'
		],
		exercise:
			'Add a fourth test that expires three consecutive leases without explicit failure. Then implement an outbox and a fake remote recipient with a durable deduplication key. Kill the sender after acceptance and before marking the row sent. Run a second sender on the same file.',
		command:
			'node --test --test-name-pattern="receipt insertion|poison work" tools/advanced/core.test.ts',
		proof:
			'Show one recipient-side effect after two delivery attempts. Price the storage cost of retaining deduplication keys for 30 days at 50 jobs per second. State what changes when the retention window expires.',
		source: [
			[tests, 54, 72, 'receipt insertion'],
			[tests, 74, 91, 'request keys']
		]
	},
	{
		slug: 'live',
		title: 'Recover a dashboard after disconnection',
		prompt:
			'A browser sleeps through eight events. Design the smallest message that lets it recover correctly.',
		explain: [
			'The HTML comes from a PageServerLoad snapshot. It registers relay:queue with depends. Each enhanced form uses the same POST as a native browser. Derived values compute the counters from the latest data. A second writable copy in the page would need its own reconciliation protocol.',
			'The SSE endpoint publishes a journal sequence. The client invalidates the named load only when the incoming sequence is newer. Reconnecting creates a fresh stream whose first message carries the current sequence. This works because the UI can reconstruct its entire state from a snapshot. A client applying non-idempotent deltas would need replay or resynchronisation.',
			'Read the teardown paths separately. Svelte closes EventSource on unmount. The server clears its interval on request abort or stream cancellation. desiredSize bounds queued stream chunks at this layer. It cannot tell you how many bytes a proxy has buffered.'
		],
		exercise:
			'Disconnect the observer after it loads. Commit three changes in the other tab. Reconnect without a reload and compare both journal versions. Then delay one reload while another event arrives. Propose a single outstanding refresh plus a pending maximum sequence.',
		proof:
			'Show the HTML response with scripting disabled, a browser trace of reconnect and a test proving an abandoned stream releases its timer. Estimate the query rate at 2,000 connected clients and compare a shared notifier.',
		source: [
			[route + '+page.svelte', 1, 20, 'script'],
			[route + 'events/+server.ts', 1, 50, 'queue'],
			['tools/advanced/apps.spec.ts', 12, 46, 'Relay rejects']
		]
	},
	{
		slug: 'release',
		title: 'Defend the migration to two dispatchers',
		prompt:
			'A second team needs higher throughput. Decide what to ship, what to measure and when to stop.',
		explain: [
			'The seeded test checks 3,000 steps. It uses the current database state to identify live tokens. That makes it useful for detecting inconsistent completion, but it could agree with a wrong eligibility rule. Build an independent reference model with arrays and a logical clock. Compare the state after each generated prefix.',
			'The reference uses one local file and synchronous queries. Collect a baseline on your target hardware. Record successful completions per second, queue wait, busy failures, event-loop delay and the oldest ready job. A faster average can hide starvation. Pin a maximum age and a refusal rate before running the candidate.',
			'Write the design for a second team that must maintain the previous worker during a rolling release. Explain which schema changes are additive, how leases drain, when the old binary can be restored and which persisted fields it will ignore.'
		],
		exercise:
			'Deliver a compatible lease-renewal command without reading a model solution. A renewal must never restore expired authority. Race renew, fail and complete at the boundary. Have someone else choose an unseen failing seed and run the rollback. Repeat the experiment with the old worker still active.',
		command: 'pnpm run verify:advanced',
		proof:
			'Award two points each for independent modelling, crash recovery, browser recovery, measured capacity and an independently executed downgrade. One point requires an explanation, two require reproducible evidence. Require nine and no duplicate effect or stale commit. Send the rollout question to Beacon.',
		source: [[tests, 93, 120, '3,000']]
	}
];

export function run(check: boolean) {
	book(
		'Relay',
		'Build a durable queue with SvelteKit server actions, SQLite transactions and a live operations console. Prove what happens after a worker loses authority.',
		lessons,
		check
	);
}
