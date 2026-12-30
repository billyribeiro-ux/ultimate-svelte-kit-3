# Live resize audit · 29 December 2026

## StrikeFlow on port 5201

In Chromium at 1920 × 1080 and device scale 1, I waited for the chart canvas
and fonts, then recorded `offsetHeight` in CSS pixels. Each column is a
sample from the same page without scrolling or resizing.

| Element | Frame 0 | Frame 60 | Frame 120 | Frame 180 |
| --- | ---: | ---: | ---: | ---: |
| Original chart host | 320 | 442 | 562 | 682 |
| Original hero | 979 | 979 | 1065 | 1185 |
| Original headline | 294 | 294 | 294 | 294 |
| Fixed host, chart root and table, each | 320 | 320 | 320 | 320 |
| Fixed hero | 979 | 979 | 979 | 979 |
| Fixed headline | 294 | 294 | 294 | 294 |

Lightweight Charts sizes its internal table to the host. Site-wide styles
added a one-pixel bottom border to cells in each of its two rows. With only
a minimum height the host grew to fit the larger table. The chart observed
that change and sized the table again. The hero started growing once the
chart exceeded the other grid column.

I changed one variable at a time in the browser. Removing cell borders
stopped growth at the already expanded height of 324px. Giving the host a
320px height alone left a 322px table. With both changes the table and host
measured 320px. The [chart](../strikeflow-site/src/lib/components/charts/FlowChart.svelte)
takes its height from the caller and [table styles](../strikeflow-site/src/lib/styles/base.css)
require the data-table class. The hero remains content-sized so that copy
can wrap and zoom.

For a second check I used Chromium, Firefox and WebKit, device scales 1,
1.25 and 2, widths 1728, 1280, 1920, 1440, 2560, 1512 and 390, with height
rounded to 62% of each width. The host and chart root were both 320px at
frames 0, 15 and 31 in all 63 cases after the fix. Before the fix 57 cases
had at least one sample outside that target.

I also used the Fullscreen API in headless Chromium at 1920 × 1080. The
document entered and exited fullscreen. In each 120-frame window, after
six settling frames, every sample measured a 979px hero, a 320px host and
a 1920px document width. The emulated viewport stayed at 1920px, so the
separate live resize checks below cover width changes.

## Eight production previews

Chromium visited the following screens using local demo data. Each row
records the same element's height in CSS pixels while resizing a single
tab. Columns are in execution order. A change between viewports is expected.

| Screen and selector | 1920 × 1080 | 390 × 844 | 2560 × 1440 | 1920 × 1080 |
| --- | ---: | ---: | ---: | ---: |
| StrikeFlow home `.hero` | 979 | 1494 | 979 | 979 |
| Halfpast Willow Lane booking `main` | 836 | 729 | 1196 | 836 |
| Sequent terminal `.terminal` | 1008 | 1140 | 1008 | 1008 |
| Tessera demo board `.workspace` | 1080 | 844 | 1440 | 1080 |
| Sextant Explore `main` | 1034 | 798 | 1394 | 1034 |
| Sextant time series `canvas` | 280 | 280 | 280 | 280 |
| Ostinato studio `main` | 1024 | 1354 | 1384 | 1024 |
| Abacus local sheet `[role=grid]` | 884 | 525 | 1244 | 884 |
| Meridian Iberia trip `.trip` | 2516 | 2746 | 2516 | 2516 |

I also sampled the home pages of Halfpast, Tessera, Ostinato, Abacus and
Meridian. After fonts loaded I allowed 650ms per resize and sampled at
frames 0, 12, 24, 36 and 48. All 56 checks on those 14 screens had stable
document and selected element heights, no horizontal document overflow
and no uncaught page errors. These checks cover the listed screens using
browser viewports. They do not cover every route, native fullscreen
control, physical device or font configuration.

### Other failures found during the resize

- Sequent's terminal reached 515px of document width in a 390px viewport.
  Disabling sticky positioning left the overflow. Giving the table scroller
  a local positioning context kept the absolute Actions label inside the
  region, including after the card's animation released its transform.
  The document returned to 390px and the table remained scrollable.
- Sextant reported “Transition was aborted because of invalid state. Viewport
  size changed” after sign-in. The transition's ready promise can reject
  while navigation still succeeds. Sextant, StrikeFlow and Meridian now
  handle that cancellation. Only Sextant showed the error during the probe.

## Repeat the regression tests

Use each project's documented Playwright setup and test database. Run these
commands from the repository root, one at a time. Sequent serves the existing
production build, so rebuild it before testing.

```sh
(cd strikeflow-site && pnpm run test:e2e --grep "chart fits")
(cd sequent && PUBLIC_ORIGIN=http://localhost:4173 pnpm run build && pnpm run test:e2e --grep "orders region")
(cd sextant && pnpm run test:e2e --grep "skips the view transition")
pnpm run verify
```

The [chart test](../strikeflow-site/e2e/chart.e2e.ts) checks consecutive
frames and the chart's internal scroll height. The [orders test](../sequent/apps/web/e2e/layout.e2e.ts)
scrolls to the last column at phone widths. The [sign-in test](../sextant/e2e/auth.e2e.ts)
forces a skipped transition, confirms the destination is usable and captures
uncaught errors. The root verification checks the generated course pages.
