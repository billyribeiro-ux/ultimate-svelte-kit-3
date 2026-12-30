import { book, type Lesson } from '../tools/advanced/book.ts';

const policy = 'advanced/beacon/src/lib/policy.ts';
const page = 'advanced/beacon/src/routes/+page.svelte';
const drill = 'tools/incident.ts';
const tests = 'tools/advanced/core.test.ts';
const lessons: Lesson[] = [
	{
		slug: 'decision',
		title: 'Should this release stop?',
		prompt:
			'Meridian eliminated 24 document reads. The canary took longer to appear on screen. Make a decision before opening Beacon.',
		explain: [
			'Open audit/incident.ndjson. In each phase Ben changes stops twelve times. Ana observes each change. Sextant records the server work. Separate three propositions on paper. The server did fewer full reads. The change reached the reader. The reader saw it sooner. For each proposition identify the actual measurement that could support it.',
			'The recorded baseline visible p95 was 100.10 ms. Canary was 1,181.38 ms, rollback 1,140.25 ms and rollout 1,179.12 ms. The slow rollback matters because it disabled the optimisation. A slow observation justifies a pause under a latency policy, but these four runs cannot isolate a cause.',
			'Beacon uses a teaching policy of 750 ms absolute visible p95 and a paired margin of 50 ms. These are explicit design choices for the exercise. They were chosen after the original historical run. Treat that run as exploratory. Register a policy and sample size before collecting new data.'
		],
		command:
			'pnpm install --frozen-lockfile\npnpm --dir advanced install --frozen-lockfile\npnpm exec playwright install chromium\npnpm --dir advanced/beacon run dev',
		exercise:
			'Write a one-paragraph decision for the incident commander. Name the customer-visible signal, which process you would replace, who can stop the rollout and what you will measure next. Run Beacon and reconcile the four bars with the raw records.',
		proof:
			'Show the four read fractions, the absolute latency breaches and one alternative explanation for the rollback. Mark any claim the evidence cannot support.',
		source: [
			['audit/incident.ndjson', 1, 4, 'baseline'],
			[policy, 1, 13, 'phases']
		]
	},
	{
		slug: 'measure',
		title: 'Measure both sides of a live update',
		prompt: 'A fast span and a slow browser can both be correct. Locate the missing time.',
		explain: [
			'Draw a sequence from the click through the command, the room wakeup, the permission check, the database read, serialisation, transport, a Svelte update and the assertion. The server span covers a subset. The browser stopwatch also includes automation scheduling and the delay before Playwright observes text.',
			'Use a monotonic clock for elapsed time in one process. Avoid subtracting unrelated timestamps on two hosts. Correlate an opaque operation ID across the boundary. Keep names and locations out of tags. A high-water mark filters older spans in the local harness, but simultaneous unrelated traffic can still satisfy a count.',
			'The harness demands a positive number of observations and then checks a real edit outside the presence window. Otherwise a broken exporter could appear to report a perfect zero. Verify new document content independently of the read counter.'
		],
		command: 'node tools/incident.ts > rehearsal.ndjson',
		exercise:
			'On macOS or Linux leave ports 4281 and 4282 free. Run the four-phase rehearsal at the Git root. In a separate run disconnect the exporter after login. Give the missing-data state its own test. Replace assertion polling with a browser-side observer in an experimental branch and report how the measured interval changes.',
		proof:
			'Submit the UTC timeline and two distributions with explicit start and end events. Explain why a detector that stopped reporting is different from a healthy detector reporting zero.',
		source: [
			[drill, 130, 156, 'const mark'],
			[drill, 159, 177, 'editMark']
		]
	},
	{
		slug: 'schema',
		title: 'Make telemetry a typed boundary',
		prompt: 'What happens if a missing field becomes zero during parsing?',
		explain: [
			'An NDJSON line is one JSON value. A valid value could still be a string or null. Treat the parser output as unknown, narrow to a record, then validate each field. A type assertion alone cannot make a count integral or a duration finite.',
			'The four phase names are a tuple. The type of a phase is the union obtained by indexing that tuple with number. Validate execution order at the same boundary. A sorted report could hide a rollback attempted before the candidate started.',
			'Reject impossible counts before applying policy. Missing required measurements should produce a 422 response with a useful correction. A valid report documenting a failed release should render normally. That distinction prevents a failed experiment from vanishing into a parser metric.'
		],
		exercise:
			'Write the decoder without a cast to the final type. Test null, a numeric string, a negative value, duplicated phases, 1e999 and a truncated input. Add a versioned schema that accepts a new optional metric and explicitly rejects an unknown required unit.',
		proof:
			'Hand a team using the previous schema a compatibility table and two fixtures. Require an error with a record number and no echo of a raw query. Explain where to enforce the request byte limit before parsing the form.',
		source: [
			[policy, 15, 72, 'requireValue'],
			[tests, 150, 177, 'fail closed']
		]
	},
	{
		slug: 'pairs',
		title: 'Run a paired experiment',
		prompt: 'The machine becomes slower as the trial runs. Which comparison is still useful?',
		explain: [
			'Pair two fresh Meridian processes on copies of the same seed. One has reuse off, the other on. Measure twenty visible changes in each. Shuffle ten control-first and ten candidate-first blocks before starting. Order balancing reduces systematic warm-up bias. It cannot remove carryover or correlated load on the shared host.',
			'The harness checks telemetry, document delivery and browser errors before emitting a block. It aborts on failure. Treat an incomplete trial as incomplete. Repeating only failed blocks or stopping after an attractive p-value changes the sampling plan.',
			'Beacon starts with the archived trial in audit/paired.ndjson. Each JSON line contains id, first, control, candidate, errors and consistent. Both arms are arrays of durations in milliseconds, in observation order. Use the two-block pilot to debug collection. Keep pilot observations out of the final analysis.'
		],
		command:
			'node tools/incident.ts --paired --pilot > pilot.ndjson\nnode tools/incident.ts --paired > pairs.ndjson',
		exercise:
			'Record the machine, commit, sample plan, budget and stopping rules. Run the commands sequentially. Paste the second file into the paired-block field. Repeat the analysis separately by execution order. Compare the first observation in each arm with later observations.',
		proof:
			'Verify 20 unique blocks, ten in each order and 800 timings. Report any unfinished run and the guard that stopped it. Explain why 800 observations cannot supply 800 independent votes.',
		source: [[drill, 212, 235, 'if (paired)']]
	},
	{
		slug: 'inference',
		title: 'Derive the test before using it',
		prompt:
			'How much evidence is there that a typical paired window stays within the additional 50 ms?',
		explain: [
			'Sort each arm numerically and take observation ceil(0.95 × n), counting from one. With twelve samples this is the maximum. With twenty it is the nineteenth. Subtract the control p95 from the candidate p95 within each block. A win requires a difference strictly below the margin. Count a tie as a loss.',
			'Suppose independent blocks each have at most an even chance of winning. At the boundary there are 2ⁿ equally likely sign sequences. Exactly k wins can occur in C(n,k) ways. Begin with one way to get zero wins, multiply by n − k and divide by k + 1 for the next coefficient. Sum from the observed wins upward. BigInt keeps the coefficients integral.',
			'For twenty blocks, fifteen wins give 21,700 / 1,048,576, about 0.0207. Fourteen give about 0.0577. The stated 0.05 cutoff separates these examples. The tail probability concerns a win count under the null model. It says nothing about the probability of a safe release. Dependence between blocks can invalidate the calculation.'
		],
		command: 'node --test --test-name-pattern="sign test" tools/advanced/core.test.ts',
		exercise:
			'Enumerate all eight sequences for three blocks. Implement an independent check by enumeration for n up to twelve. Compare it against every possible threshold. Construct a dataset where most blocks win but one candidate still exceeds the absolute budget.',
		proof:
			'Demonstrate the 14 versus 15 boundary, a tie, a single unhealthy window and a repeated block ID. Explain why this rule addresses the probability of a window meeting its margin and cannot establish a global request p95.',
		source: [
			[policy, 73, 100, 'function p95'],
			[tests, 178, 185, 'predeclared']
		]
	},
	{
		slug: 'interface',
		title: 'Build a decision that survives hydration',
		prompt:
			'The incident commander has a browser with scripting disabled. What information and controls survive?',
		explain: [
			'Read the archived rehearsal through a server-only import. The server load returns the original report. A POST validates the text and returns a replacement. Use PageProps and a derived value to select the current report. Avoid module-level mutable request state that could expose one submission to another reviewer.',
			'Use the same named text fields for both submission paths. The enhanced path calls update with reset disabled so the operator can revise the input. Render errors with an alert. If the action fails, explain exactly which earlier report is displayed. A stale approval next to an invalid submission invites a mistake.',
			'Render each phase under a stable key and scale every bar by the same maximum. Include the budget in that maximum. Label bars with actual values and render the verdict as text. This preserves the decision when colour, motion or client scripting is unavailable.'
		],
		exercise:
			'Build the report from the form contract first. Submit a valid report, then an invalid line, in two concurrent contexts. Confirm that neither result leaks and that no previous approval survives the failure. Run the same submissions with JavaScript disabled.',
		proof:
			'Provide DOM assertions for the heading, error, dataset label and keyboard path at 320px. Record which result HTML was served before hydration and which state the client then owned.',
		source: [
			['advanced/beacon/src/routes/+page.server.ts', 1, 26, 'fail'],
			[page, 1, 10, 'script'],
			[page, 68, 91, '<form'],
			['tools/advanced/apps.spec.ts', 48, 64, 'Beacon rejects']
		]
	},
	{
		slug: 'board',
		title: 'Chair the release review',
		prompt:
			'A favourable paired trial arrives after an absolute latency breach. The service owner wants to proceed.',
		explain: [
			'Implement the order of precedence explicitly. Stop on a lost edit, missing work, incorrect read fraction, observed errors or a budget breach. Hold a healthy but underpowered or unbalanced trial. Review means the automatic checks permit a human decision. There is no automatic deployment.',
			'The archived paired run has 18 wins in 20 blocks. The two misses are blocks 3 and 4. Check those differences by hand. The three historical breaches still stop the release. The harness runs local replacements sequentially. It has no geographic traffic split, autonomous worker fleet or independent production monitor. Draw a staged deployment with a live control population, a process for draining existing subscriptions, and a check that old clients continue to understand the new server.',
			'Change the assignment. Use Relay as the system under review. Measure claim-to-receipt latency under worker death. Define the treatment, how a permanently missing receipt contributes to the result and how a retry is matched to its original job. Create a versioned input for this domain instead of relabelling presence spans.'
		],
		exercise:
			'Present a two-page proposal to the owners of Relay and Meridian. Implement the second evidence adapter independently. Ask a reviewer to choose an unseen failure and operate rollback using only your runbook. Reconcile a disagreement over whether the service should stop. Record which observation would reverse the decision.',
		command: 'pnpm run verify\npnpm run verify:advanced',
		proof:
			'Require a reproducible trial, a failure that the old decision rule missed, independent rollback, a migration plan and a written dissent. Score each from zero to two. Reserve two for independently reproduced work. Require nine and no missing or unauthorised result. Record continued ownership and a follow-up date.',
		source: [[policy, 102, 167, 'function assess']]
	}
];

export function run(check: boolean) {
	book(
		'Beacon',
		'Build a release review tool from real Meridian and Sextant measurements. Collect paired trials, defend a statistical decision and test the limits of that decision.',
		lessons,
		check
	);
}
