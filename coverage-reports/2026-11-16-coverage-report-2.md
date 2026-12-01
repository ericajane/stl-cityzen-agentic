# Frontend Unit Test Coverage Report — STL Cityzen

**Date:** 2026-11-16

## Test command

```
npx nx run frontend:test --code-coverage
```

The frontend `test` target in `apps/frontend/project.json` uses the `@nx/jest:jest`
executor with no `codeCoverage: true` set in its default options, so the
`--code-coverage` flag was appended for this run. Consider setting
`"codeCoverage": true` in the `test` target's `options` in
`apps/frontend/project.json` if you want coverage collected on every run by
default.

**Note on stack:** The task context described this as a React app, but the
repo is actually an **Angular 17** (standalone components) frontend managed
via Nx, with Jest + `jest-preset-angular` as the test runner. This report
covers `apps/frontend` only, per the "front end" scope of this review.

## Pass/fail status

**PASS** — all tests passed.

- Test Suites: 8 passed, 8 total
- Tests: 92 passed, 92 total
- Snapshots: 0 total

Console output during the `group-chart` and other chart-component specs
showed `jsdom` "Error: Not implemented: HTMLCanvasElement.prototype.getContext"
and a related Chart.js "Failed to create chart: can't acquire context from
the given item" message. These are expected jsdom console noise from
Chart.js attempting canvas rendering in a non-browser test environment, not
failing assertions — no test case failed or reported an error, and the
suite result above confirms 92/92 passing.

## Coverage results

`coverage/apps/frontend/coverage-summary.json` was not produced because the
Jest config (`apps/frontend/jest.config.ts`) does not include the
`json-summary` reporter. This report falls back to
`coverage/apps/frontend/coverage-final.json` (the raw per-file Istanbul map)
and computes statement, branch, function, and line percentages directly from
its `s`, `b`, `f`, and `statementMap` data, per the fallback procedure. Line
coverage was derived by collapsing `statementMap` entries to distinct source
line numbers. These numbers were cross-checked against Jest's own printed
coverage table from the same run and are consistent within normal
rounding/derivation tolerance (Jest's own table: All files 96.47% / 100% /
97.87% / 96.05%).

### Per-file coverage

| File | Statements | Branches | Functions | Lines |
|---|---|---|---|---|
| `src/app/app.ts` | 93.10% (27/29) | 100% (0/0) | 83.33% (5/6) | 92.59% (25/27) |
| `src/app/app.config.ts` | 0% (0/5) | 100% (0/0) | 100% (0/0) | 0% (0/5) |
| `src/app/app.routes.ts` | 0% (0/1) | 100% (0/0) | 100% (0/0) | 0% (0/1) |
| `src/app/components/group-chart/group-chart.component.ts` | 100% (35/35) | 100% (4/4) | 100% (8/8) | 100% (32/32) |
| `src/app/components/monthly-chart/monthly-chart.component.ts` | 100% (19/19) | 100% (0/0) | 100% (5/5) | 100% (17/17) |
| `src/app/components/neighborhood-monthly-chart/neighborhood-monthly-chart.component.ts` | 100% (32/32) | 100% (2/2) | 100% (7/7) | 100% (30/30) |
| `src/app/components/results-table/results-table.component.ts` | 100% (26/26) | 100% (13/13) | 100% (8/8) | 100% (23/23) |
| `src/app/components/search/search.component.ts` | 100% (22/22) | 100% (0/0) | 100% (4/4) | 100% (21/21) |
| `src/app/constants/neighborhoods.ts` | 100% (34/34) | 100% (22/22) | 100% (5/5) | 100% (28/28) |
| `src/app/services/csb-requests.service.ts` | 100% (24/24) | 100% (13/13) | 100% (4/4) | 100% (19/19) |

Note: branches/functions showing "100% (0/0)" have no branch or function
constructs in that file at all (e.g. a pure template-driven or purely
declarative file) — there is nothing to exercise, which is why these denominators
are zero rather than reflecting a gap.

### Overall front end totals

| Metric | Covered / Total | Percentage |
|---|---|---|
| Statements | 219 / 227 | **96.48%** |
| Branches | 54 / 54 | **100.00%** |
| Functions | 46 / 47 | **97.87%** |
| Lines | 195 / 203 | **96.06%** |

## Recommended areas to improve

1. **`src/app/app.ts` — missing error-path test for `fetchResults()`
   (lines 52-53, the `subscribe({ error: ... })` callback).** `app.spec.ts`
   only exercises the success path of `CsbRequestsService.search()` (via
   `of(emptyResult)` / `of(mockResult)`); no test ever makes the mocked
   `search()` emit an error (e.g. `throwError(() => new Error(...))`). This
   is the single largest concrete gap in the suite: it's the one branch of
   business logic (API failure handling) with zero coverage, and per
   CLAUDE.md's guideline to verify null/error handling, this is exactly the
   kind of path that should be asserted — e.g. confirm `loading` still
   flips back to `false` and `result` is left in a sane state (not thrown
   into an inconsistent UI state) when the backend call fails.

2. **`src/app/app.config.ts` and `src/app/app.routes.ts` — 0% coverage,
   no spec files exist for either.** These are small (5 and 1 statements)
   DI/router bootstrap files, so they're low priority relative to #1, but
   they are the only two files in the entire frontend with no test
   coverage at all. If `appRoutes` gains any actual routes in the future
   (it's currently an empty array) or `appConfig`'s provider list grows
   more complex, they should get a basic spec at that point. Given their
   current triviality, this is a "watch for growth" note rather than an
   urgent gap — do not prioritize over item 1.

3. **`src/app/app.ts` function coverage (83.33%, 5/6)** — one function
   in `App` is never invoked by any spec. Given the file's 8 functions-ish
   surface is small, this is almost certainly the same `error` callback
   referenced in item 1 (an arrow function passed to `subscribe`), so
   fixing item 1 should resolve this metric as well rather than being a
   separate task.

Everything else in the frontend — `group-chart`, `monthly-chart`,
`neighborhood-monthly-chart`, `results-table`, `search` components,
`csb-requests.service.ts`, and `constants/neighborhoods.ts` (which has
explicit null/undefined-input branch coverage at 100%, per its own
`neighborhoodName`/`neighborhoodLabel` null-handling contract) — is at
100% across all four metrics. No regressions or gaps found in that part of
the suite.

## Tooling note

`coverage-summary.json` was not generated because `apps/frontend/jest.config.ts`
does not list `json-summary` among its coverage reporters (Jest's Nx preset
only emitted `clover.xml`, `lcov.info`, and `coverage-final.json` for this
run). Recommend adding `coverageReporters: ['json-summary', 'lcov', 'text']`
(or similar, keeping whatever reporters are already relied on) to
`apps/frontend/jest.config.ts` so future runs produce `coverage-summary.json`
directly instead of requiring per-file derivation from `coverage-final.json`.
