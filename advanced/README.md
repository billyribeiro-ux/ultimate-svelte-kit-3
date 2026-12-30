# Advanced SvelteKit studio

Work from the Git root with the root Node version and pinned pnpm. Install
the course runner and the advanced workspace. Only Chromium is needed.

```sh
pnpm install --frozen-lockfile
pnpm --dir advanced install --frozen-lockfile
pnpm exec playwright install chromium
```

## Repair the eight routes

Use one name from the table. For example, start with the first project.

```sh
pnpm run lab start strikeflow
pnpm run lab check strikeflow
```

Start copies the project into `advanced/labs/src/routes/attempt/<name>/`
with a defect. It refuses to replace an existing copy. Check builds the lab
and runs one test against your attempt on port 5290. Find the assertion
marked `guard` in the failure output. A compiler or server startup error
does not establish the intended failure. Edit your copy, repeat the
check, then write a new adversarial test in `tools/advanced/labs.spec.ts`
using the matching project tag and route prefix.

| Name | What must survive |
| --- | --- |
| strikeflow | A duplicate field and a native POST |
| halfpast | Two racing requests and a lost acknowledgement |
| sequent | A row reorder and stale server revision |
| tessera | Zoom, unmount and remount |
| sextant | A late reply after a newer refusal |
| ostinato | Skipped, repeated and out-of-order clock ticks |
| abacus | A peer committing the same value at a new revision |
| meridian | Lost access followed by rejoining |

To inspect an attempt, run `pnpm --dir advanced/labs run dev` and append
`/attempt/strikeflow` to the printed origin. The Meridian exercise is a
JSON endpoint. These are reduced cases. Each original book requires a
second change in the complete app. The code is open for comparison.
Independent work requires an unseen case and a reviewer.

## Run the two systems

- **[Relay](../relay-course/dist/index.html)** uses a shared local database. Start with
  `pnpm --dir advanced/relay run dev`. Enter a request key and a task, claim it
  with North, advance ten seconds, claim with South and try completing both
  leases. Check the observer in another tab. Workers are simulated by the
  controls. The test suite races real Node processes.
- **[Beacon](../beacon-course/dist/index.html)** starts with
  `pnpm --dir advanced/beacon run dev`. The initial data is the archived
  rehearsal and the measured paired trial. Replace one dataset at a time.
  A fresh four-phase report comes from `node tools/incident.ts > rehearsal.ndjson`.
  Use `node tools/incident.ts --paired > pairs.ndjson` for a full trial.
  Run these sequentially. The harness uses ports 4281 and 4282.

These unauthenticated teaching apps belong on loopback with synthetic data.
Relay uses a manual clock and commits a receipt locally. Real external
effects, fleet membership and worker authentication are separate design tasks.

## Verify and review

`pnpm run verify:advanced` checks all three packages, builds them, runs the
Node and browser suites, then exercises a deliberately broken variant of
every reference route. It needs ports 5290–5292. The mutation runner uses a
unique temporary route folder and removes only that folder. It rebuilds
the lab afterwards. Keep reference routes intact when working on attempts.

For the final review bring a failing test, a design with two costed options,
an observability plan, raw measurements and a runnable downgrade. Have another
engineer introduce one undisclosed fault and execute the downgrade from the
written instructions. Record the reviewer’s objection, the resulting design
change or rebuttal, and the owner and date of the next operational check.
