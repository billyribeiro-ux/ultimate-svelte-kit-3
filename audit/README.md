# December 29, 2026 release audit

## Scope and evidence

The baseline is Git revision `8158b45`. Eight application lockfiles, the advanced
workspace and the course lockfile cover 27 package manifests, including the library, Sequent
packages and eight lint workspaces. The comparison covers 354 direct external
dependency declarations across 82 package names. Internal workspace links
stay local.

- [Registry snapshot](registry-2026-12-29.json) records the npm latest tag observed that day, publication time, immutable version URL, distribution integrity, relevant peer ranges, deprecations and selected versions by manifest. The 87 entries also include pnpm, two externally loaded Inlang plugins and two retired OpenTelemetry packages. An empty selection means the package is outside the direct dependency maps.
- [Workspace audit](workspaces-2026-12-29.json) records the importer list and pnpm advisory counts for each lockfile. All ten returned zero known advisories and clean peer checks. These results are a dated observation. They do not establish that a package is safe.
- [Meridian coverage](coverage.md) preserves 561 decisions from the course inventory. The validator checks 366 taught entries, 11 declined, 176 deferred and 8 dropped. This inventory covers the original plan. The additional cross-project work is assessed in the final chapters.
- [Incident records](incident.ndjson) capture one local four-phase run against two production builds. All credentials and databases for that run were temporary.

The original direct packages were updated to the stable registry releases or
replaced when deprecated. The lockfiles refresh transitive dependencies within
the ranges their parents accept. Some parents still require older packages.
Drizzle Kit pulls the deprecated esbuild-kit loader and core utilities, and
the Svelte tooling tree retains ESLint 9.39.5. The direct ESLint is 10.17.0.
The targeted esbuild override and Meridian's runed overrides are documented
in the workspace files. Each release-age exception names a reviewed version.
The two Inlang modules are pinned to exact versions in the project settings.

## Compatibility decisions

| Area | Change and verification |
| --- | --- |
| Runtime | Node 26.15.1 and pnpm 12.31.0 across development, CI and containers. Use npm to install the pinned pnpm. |
| Framework | [Svelte 5.63.0](https://registry.npmjs.org/svelte/5.63.0) and [SvelteKit 3.7.0](https://registry.npmjs.org/@sveltejs%2fkit/3.7.0) with Vite 8.4.6, vite-plugin-svelte 7.4.0 and adapter-node 6.0.8 where used. Ostinato retains its custom adapter. |
| TypeScript | [TypeScript 7.1.2](https://registry.npmjs.org/typescript/7.1.2) runs the project and authoring checks. The Svelte projects register [ts-content-mapper](https://registry.npmjs.org/@sveltejs%2fts-content-mapper/0.2.2). Svelte-check 4.8.2 still describes its TS7 integration as experimental. Root authoring and Sequent use exact optional properties. The other apps retain their project-specific strict settings. |
| Lint | [typescript-eslint 8.79.0](https://registry.npmjs.org/typescript-eslint/8.79.0) requires TypeScript below 6.1. Each tools/lint package uses 6.0.3 and a process-local resolution hook for the parser. ESLint loads its TypeScript config using its native Node flag. Recheck the [parser peer range](https://typescript-eslint.io/users/dependency-versions/) before removing this exception. |
| Stability | [Async component expressions](https://svelte.dev/docs/svelte/await-expressions) and [remote functions](https://svelte.dev/docs/kit/remote-functions) remain opt-in. Compare the normal server load and named POST action in Sextant with its JavaScript-disabled sign-in test. The optional custom renderer is confined to the Ostinato lab. Its studio still uses the DOM. |
| Build and libraries | mdsvex 1.2 runs as a Vite plugin, Paraglide 3.5.1 generates messages and [svelte-package 4](https://svelte.dev/docs/kit/packaging) separates dist/src and dist/types. Waypoint is ESM-only and its existing attw exception for Svelte re-exports remains. |
| Telemetry | OpenTelemetry 3.2 consolidates the old base and Node tracing SDKs into sdk-trace. The app registers the async context manager and provider explicitly. An optional second exporter forwards only trip.snapshot measurements to Sextant. |

## Verification on this checkout

The original eight applications passed a frozen install, check, lint, production build and
test runs. The browser counts are project and viewport executions. The 22
skips are conditional on viewport or project. Halfpast's first run needed a
retry. The complete repeat passed without retries.

The [resize audit](layout.md) refreshed the full browser counts for StrikeFlow,
Sequent and Sextant. The other counts are from the original December runs.

| Project | Chapters | Checked quotations | Vitest | Playwright passed | Skipped |
| --- | ---: | ---: | ---: | ---: | ---: |
| StrikeFlow | 38 | 118 | 30 | 84 | 0 |
| Halfpast | 36 | 145 | 131 | 106 | 0 |
| Sequent | 43 | 170 | 377 | 7 | 0 |
| Tessera | 45 | 240 | 117 | 42 | 0 |
| Sextant | 47 | 278 | 337 | 151 | 4 |
| Ostinato | 40 | 319 | 63 | 84 | 0 |
| Abacus | 40 | 314 | 93 | 72 | 0 |
| Meridian | 53 | 454 | 65 | 241 | 18 |
| Waypoint | | | 32 | | |
| Relay | 7 | 14 | | | |
| Beacon | 7 | 14 | | | |
| Advanced workspace including the eight repair labs | | | | 11 | 0 |
| Total | 356 | 2066 | 1245 | 798 | 22 |

The [advanced verification report](advanced.md) includes eight additional
Node tests, the eight deliberately broken variants and a fresh 20-block
trial. The 11 Playwright cases above include eight repair tests, one per
route, two app cases and a shared script-free test. Expected failures in
the separate mutation run do not count toward the passing total.

The book suite opened all 366 HTML files at 390 px in Chromium. It checks
local links and fragments, reading order, horizontal overflow, template
holes and console errors. Quotation checking cannot establish the accuracy
of every sentence. The app browser suites use Chromium profiles.

Meridian's bundle guard still limits unbudgeted chunks to 20 KB gzipped and
growth to 10% per budgeted chunk. Inspection of the build's module list
identified the former trip chunk by its largest package, MapLibre, at
532.2 KB gzipped. It also contains ProseMirror and Tiptap. The Svelte runtime
chunk grew from 24.9 to 30.4 KB. Both measurements are recorded in the
[budget](../meridian/scripts/bundle-budget.json). Vite still warns about
large chunks. The inspector integration has a deprecation warning. The
Svelte MCP autofixer bundled with this release flags the experimental
renderer option and the custom-element build mode in Ostinato. The project
compiler, type check and browser tests exercise their actual configurations.

The Abacus and Meridian Docker images served their health checks and exited
with status zero on SIGTERM. Meridian also served two localized guide pages.
The capstone uses separate local processes, not hosted infrastructure. The
read-count reduction applies to unchanged presence. Each phase also commits
a stop and verifies delivery and document reads. Browser p95 is sensitive to
polling and load. Twelve samples do not establish a latency improvement.

## Reproduce the checks

From the Git root with Node and pnpm installed, run the following.

```sh
pnpm install --frozen-lockfile
pnpm --dir advanced install --frozen-lockfile
pnpm exec playwright install chromium
pnpm run verify
pnpm run verify:advanced
pnpm run audit:registry
pnpm run capstone
```

The offline dependency check compares declared versions with the inventory.
The registry command rechecks the version-specific records and package
integrities. To see today's tags and advisories, run the following in each of the original eight
applications after following its database and environment setup. The first
command reports the intentionally isolated lint compiler. In Meridian also
run `pnpm run verify:package`. Run application browser suites sequentially
because their default ports overlap.

```sh
pnpm outdated --recursive
pnpm peers check
pnpm audit --json
pnpm run verify
```
