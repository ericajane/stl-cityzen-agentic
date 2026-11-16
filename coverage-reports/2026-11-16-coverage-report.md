# Front End Test Coverage Report — 2026-11-16

## Test command

```
npx nx test frontend --code-coverage
```

The Nx `frontend` project's `test` target (`apps/frontend/project.json`) uses the
`@nx/jest:jest` executor pointed at `apps/frontend/jest.config.ts`, with no
`codeCoverage: true` set in its options and no `collectCoverage: true` in the
Jest config itself. The `--code-coverage` flag was appended for this run to
produce coverage output. No `angular.json` exists in this repo (confirmed —
this is a pure Nx workspace), so no plain Angular CLI config was consulted.
Note for the developer: consider adding `"codeCoverage": true` to the `test`
target options in `apps/frontend/project.json` (or `collectCoverage: true` in
`apps/frontend/jest.config.ts`) if coverage should be collected by default.

## Pass/fail status

**PASSING.** 8 test suites, 92 tests, 0 failures.

```
Test Suites: 8 passed, 8 total
Tests:       92 passed, 92 total
Snapshots:   0 total
```

The run printed `console.error` noise from three chart components
(`group-chart`, `monthly-chart`, `neighborhood-monthly-chart`) — jsdom's
canvas implementation doesn't support `getContext()`, so Chart.js logs "not
implemented" / "can't acquire context from the given item" during
`fixture.detectChanges()`. These are non-fatal console warnings, not test
failures; all assertions in those spec files still passed.

## Tooling note

`apps/frontend/jest.config.ts` does not configure the `json-summary`
coverage reporter, so no `coverage-summary.json` was produced — only
`coverage-final.json`, `lcov.info`, and `clover.xml`. Metrics below were
computed directly from `coverage/apps/frontend/coverage-final.json`
(summing the Istanbul `s`/`f`/`b` maps per file, and deriving line
coverage from distinct line numbers in `statementMap`), and cross-checked
against Jest's own console coverage table, which matched within normal
rounding tolerance. Recommend the developer add `json-summary` to Jest's
`coverageReporters` so future runs can read `coverage-summary.json`
directly instead of requiring this fallback computation.

## Coverage breakdown by file

| File | Statements | Branches | Functions | Lines |
|---|---|---|---|---|
| `src/app/app.config.ts` | 0.00% (0/5) | n/a (0/0) | n/a (0/0) | 0.00% (0/5) |
| `src/app/app.routes.ts` | 0.00% (0/1) | n/a (0/0) | n/a (0/0) | 0.00% (0/1) |
| `src/app/app.ts` | 93.10% (27/29) | n/a (0/0) | 83.33% (5/6) | 92.59% (25/27) |
| `src/app/components/group-chart/group-chart.component.ts` | 100% (35/35) | 100% (4/4) | 100% (8/8) | 100% (32/32) |
| `src/app/components/monthly-chart/monthly-chart.component.ts` | 100% (19/19) | n/a (0/0) | 100% (5/5) | 100% (17/17) |
| `src/app/components/neighborhood-monthly-chart/neighborhood-monthly-chart.component.ts` | 100% (32/32) | 100% (2/2) | 100% (7/7) | 100% (30/30) |
| `src/app/components/results-table/results-table.component.ts` | 100% (26/26) | 100% (13/13) | 100% (8/8) | 100% (23/23) |
| `src/app/components/search/search.component.ts` | 100% (22/22) | n/a (0/0) | 100% (4/4) | 100% (21/21) |
| `src/app/constants/neighborhoods.ts` | 100% (34/34) | 100% (22/22) | 100% (5/5) | 100% (28/28) |
| `src/app/services/csb-requests.service.ts` | 100% (24/24) | 100% (13/13) | 100% (4/4) | 100% (19/19) |

"n/a (0/0)" means Istanbul recorded zero branch points for that file (no
conditional logic to branch on), not a missed metric.

## Overall front end totals

| Metric | Covered / Total | Percentage |
|---|---|---|
| Statements | 219 / 227 | **96.48%** |
| Branches | 54 / 54 | **100%** |
| Functions | 46 / 47 | **97.87%** |
| Lines | 195 / 203 | **96.06%** |

These totals were computed by summing per-file covered/total counts
directly from `coverage-final.json` (see table above) and are consistent
with the console table Jest printed at the end of the run (96.47 / 100 /
97.87 / 96.05 — the ~0.01 statement/line discrepancy is rounding-method
noise, not a data mismatch).

**`monthly-chart.component.ts` is now at 100% across all four metrics**,
up from no spec file / 0% coverage in the prior run. Its new spec file
(`monthly-chart.component.spec.ts`) exercises the loading state, a
populated response, an empty-array response, and an HTTP error via
`throwError`, so its previously-uncovered `error` callback is now covered.
This also lifted the front end-wide statement/line/function totals
compared to the prior report, since this file no longer contributes
zero-covered lines to the denominator-heavy `app` bucket.

## Recommended areas to improve

1. **`src/app/app.ts`, lines 52-53 (the `error` callback in
   `fetchResults()`)** — `app.spec.ts` never triggers an HTTP error from
   the mocked `CsbRequestsService.search()`; every test resolves via
   `of(...)`. This is the same kind of error-path gap that
   `monthly-chart.component.spec.ts` just closed for its sibling
   component, and it is the single largest concrete coverage hole left in
   the front end (93.10% statements / 83.33% functions / 92.59% lines on
   this file). Per this project's CLAUDE.md guideline on testing
   null/undefined and failure handling, this path should be exercised the
   same way the chart components now are.

2. **`src/app/app.config.ts` and `src/app/app.routes.ts` (0% across the
   board)** — both are pure declarative bootstrap/DI wiring with no
   conditional logic, so a unit test adds little value here. Lower
   priority than #1; if the team wants a clean 100% total, consider
   excluding these two files from `collectCoverageFrom` in
   `apps/frontend/jest.config.ts` rather than writing tests for them,
   since they are configuration, not business logic.

3. **No null/undefined coverage gaps found in the business-logic
   components.** `results-table.component.ts` (null `result`, null
   `dateTimeClosed`/`prjCompleteDate`, invalid date strings, null/undefined
   neighborhood codes) and `csb-requests.service.ts` (undefined/null/empty
   search params) already have explicit tests for these paths at 100%
   branch coverage, consistent with the project's null-handling guideline.
   `group-chart.component.ts` also already covers its `selectedYear` /
   `selectedMonth` undefined-reset branch at 100%. No action needed here.

4. **General note on priority**: with branches already at 100% workspace-wide
   and only one file (`app.ts`) carrying a real, non-trivial coverage gap,
   the highest-leverage next step is the single `error` callback in
   `app.ts` identified above — not a broad new round of test-writing.
