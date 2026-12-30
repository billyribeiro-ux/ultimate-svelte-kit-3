# Evidence for the advanced projects

Measured on 29 December 2026 on one arm64 Mac with Node 26.15.1, pnpm
12.31.0 and Playwright 1.66.1. These are local production builds. The
experiments answer specific engineering questions. They cannot certify
career level, team leadership or production capacity.

## Can a student diagnose an unfamiliar regression?

Each of the eight original reviews now has a [practice route](../advanced/README.md).
The unchanged routes passed. The runner then copied the routes, injected
one defect in each and rebuilt the SvelteKit application. All eight tests
failed at their intended named assertions. The runner rejects compile
failures, test timeouts and unrelated exceptions as evidence of detection.

| Injected defect | Observation |
| --- | --- |
| StrikeFlow accepts repeated email fields | The action returned success instead of 422 |
| Halfpast loses the original winner on retry | Retrying the same attempt returned 409 |
| Sequent accepts a stale market snapshot | The edited second row disappeared |
| Tessera omits listener cleanup | A pointer event reached the removed board |
| Sextant allows an old success to publish | The retry message was replaced |
| Ostinato increments once per callback | A stalled clock undercounted steps |
| Abacus drops the revision guard | A stale draft overwrote a peer revision |
| Meridian skips one denied wake and keeps listening | A later version escaped through the original subscription |

The [browser suite](../tools/advanced/labs.spec.ts) exercises focused cases.
Passing a known case is the first step. Require an unseen input, a transfer
to the full application and a reviewer who can reproduce the decision.
No student outcomes have been measured.

## Relay

Two child processes opened the same file and waited for a parent signal.
They produced one winning claim. After reopening the file, advancing the
clock and reclaiming the job, the first token failed. The second token
committed one receipt. Repeating it failed. A separate trigger aborted
the journal insert after receipt insertion. The complete snapshot matched
its pre-command state and a subsequent retry succeeded.

The [core tests](../tools/advanced/core.test.ts) also ran 3,000 transitions
with seed 71429. This test consults current state when checking lease
validity. The independent model is a student assignment. The interactive
console uses a manual clock. The experiment does not establish exactly-once
delivery to an external service.

The storage exercise relies on [SQLite transaction behaviour](https://www.sqlite.org/lang_transaction.html)
for writer contention. The live console uses [SvelteKit load dependencies](https://svelte.dev/docs/kit/load)
to refresh a snapshot from a journal sequence.

## Beacon

Each [recorded phase](incident.ndjson) and [repeat phase](incident-repeat.ndjson)
had 12 pointer events, 24 snapshots, two successful edit readbacks and
zero reported errors. The table shows browser p95 in milliseconds.

| Phase | Full reads in each run | Original | Repeat |
| --- | ---: | ---: | ---: |
| Baseline | 24 | 100.10 | 1154.36 |
| Canary | 0 | 1181.38 | 1090.48 |
| Rollback | 24 | 1140.25 | 1184.62 |
| Rollout | 0 | 1179.12 | 1086.29 |

The [paired experiment](paired.ndjson) came after the original and before
the repeat. It ran 20 paired blocks with 20 browser measurements per arm,
800 observations in all. The harness shuffled an exactly balanced run order.
Each arm started a new Meridian process with its own database. Sextant and
the host were shared. The latency endpoint includes Playwright observation
delay. Browser workload and other activity on the host were uncontrolled.

Under the [course policy](../advanced/beacon/src/lib/policy.ts), a block
wins when its candidate p95 minus control p95 is strictly below 50 ms.
18 of 20 met the margin. The two misses were block 3 at +55.78 ms and
block 4 at +50.92 ms. For independent fair signs the chance of at least
18 wins is (190 + 20 + 1) / 1,048,576, approximately 0.000201.
The [NIST sign test description](https://www.itl.nist.gov/div898/software/dataplot/refman1/auxillar/signtest.htm)
explains the binomial calculation. Beacon conservatively counts a tie at
the preset margin as a loss. NIST's conventional sign test drops ties.

**Decision — Stop.** The 750 ms ceiling and 50 ms margin are teaching
choices set after the original rehearsal and before the paired run.
Three original phases breached the ceiling, as did all four repeat phases.
Paired windows used a different sample size. Nearest-rank p95 is the
maximum of 12 but only the nineteenth ordered observation out of 20.
Inspect outliers, first observations and assertion polling before making
a causal claim. The paired result cannot establish independent sampling,
an improvement in production latency or permission to release.

## Reproduce

Follow the [workspace setup](../advanced/README.md). Run one command at a
time from the repository root. The paired trial may take several minutes.
Keep partial records separately when an assertion fails.

```sh
pnpm run verify
pnpm run verify:advanced
node tools/incident.ts > rehearsal.ndjson
node tools/incident.ts --paired > pairs.ndjson
```

The advanced workspace passed a frozen install, peer checks, three
Svelte checks and production builds, eight Node tests and eleven Playwright
cases. The separate negative run detected all eight seeded faults. The
[workspace inventory](workspaces-2026-12-29.json) records the advisory
result. The ten offline books passed the page checks with solutions expanded.
