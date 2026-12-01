# Frontend Unit Test Coverage Report — STL Cityzen

**Date:** 2026-11-16

## Test command

```
npx nx test frontend --code-coverage
```

The frontend's `test` target (`apps/frontend/project.json`) uses the `@nx/jest:jest`
executor and does not set `codeCoverage: true` by default, so coverage was not
produced automatically. I appended `--code-coverage` to the invocation myself. The
developer should decide whether to bake this into the `test` target's default options
permanently.

**Coverage threshold:** None configured. There is no `coverageThreshold` key in
`apps/frontend/jest.config.ts`, `jest.preset.js`, or `nx.json`. This is an existing
project decision — no threshold recommendation is made here, only noted as absent.

## Scope

| Project | In scope? | Reason |
|---|---|---|
| `frontend` (`apps/frontend`) | Yes | The Angular front end under review; has a `test` target and 8 spec files. |
| `backend` (`apps/backend`) | No | Back end (NestJS); out of scope for a front-end coverage review. |
| `backend-e2e` (`apps/backend-e2e`) | No | E2E project for the back end; not a front-end unit-test target. |
| `libs/shared/types` | No | Has a `project.json` but defines only a `build` target — no `test` target, and no `.spec.ts` files exist anywhere under the directory. There is nothing for Jest to run here, so it is excluded. |

## Pass/fail status

**All tests passed.** No coverage threshold is configured, so the distinct
"coverage threshold not met" outcome (step 3b) does not apply here.

```
Test Suites: 8 passed, 8 total
Tests:       92 passed, 92 total
Snapshots:   0 total
```

Note: the run prints `console.error` noise from jsdom (`HTMLCanvasElement.prototype.getContext`
not implemented, "Failed to create chart: can't acquire context...") while rendering the
Chart.js-based components (`GroupChartComponent`, `MonthlyChartComponent`,
`NeighborhoodMonthlyChartComponent`). This is expected/known jsdom behavior (no native
canvas support) and does not indicate a failing test or environment break — every suite and
assertion in the run still passed.

## Coverage summary source

`coverage/apps/frontend/coverage-summary.json` does not exist — the project's Jest
config does not list `json-summary` among coverage reporters (only the Istanbul
defaults ran: `json` → `coverage-final.json`, `lcov`, `clover`, `text`). Per step 5,
metrics below were computed directly from `coverage/apps/frontend/coverage-final.json`
by summing covered/total entries from each file's `s` (statements), `f` (functions),
and `b` (branches) maps, and deriving line coverage from distinct source lines in
`statementMap`. Results were cross-checked against the text table Jest printed to the
console and are consistent (my statement total is 96.48% vs. Jest's console rounding
of 96.47%; the small difference is attributable to Jest's own internal rounding, not a
computation error on my part).

**Tooling note:** add the `json-summary` reporter (e.g.
`coverageReporters: ['html', 'text', 'json-summary']` in `apps/frontend/jest.config.ts`)
so future runs produce `coverage-summary.json` directly instead of requiring a
manual fallback computation.

## Coverage by file

| File | Statements | Branches | Functions | Lines |
|---|---|---|---|---|
| `app/app.config.ts` | 0.00% (0/5) | 100.00% (0/0) | 100.00% (0/0) | 0.00% (0/5) |
| `app/app.routes.ts` | 0.00% (0/1) | 100.00% (0/0) | 100.00% (0/0) | 0.00% (0/1) |
| `app/app.ts` | 93.10% (27/29) | 100.00% (0/0) | 83.33% (5/6) | 92.59% (25/27) |
| `app/components/group-chart/group-chart.component.ts` | 100.00% (35/35) | 100.00% (4/4) | 100.00% (8/8) | 100.00% (32/32) |
| `app/components/monthly-chart/monthly-chart.component.ts` | 100.00% (19/19) | 100.00% (0/0) | 100.00% (5/5) | 100.00% (17/17) |
| `app/components/neighborhood-monthly-chart/neighborhood-monthly-chart.component.ts` | 100.00% (32/32) | 100.00% (2/2) | 100.00% (7/7) | 100.00% (30/30) |
| `app/components/results-table/results-table.component.ts` | 100.00% (26/26) | 100.00% (13/13) | 100.00% (8/8) | 100.00% (23/23) |
| `app/components/search/search.component.ts` | 100.00% (22/22) | 100.00% (0/0) | 100.00% (4/4) | 100.00% (21/21) |
| `app/constants/neighborhoods.ts` | 100.00% (34/34) | 100.00% (22/22) | 100.00% (5/5) | 100.00% (28/28) |
| `app/services/csb-requests.service.ts` | 100.00% (24/24) | 100.00% (13/13) | 100.00% (4/4) | 100.00% (19/19) |

### Overall front-end totals

| Metric | Covered / Total | Percentage |
|---|---|---|
| Statements | 219 / 227 | **96.48%** |
| Branches | 54 / 54 | **100.00%** |
| Functions | 46 / 47 | **97.87%** |
| Lines | 195 / 203 | **96.06%** |

The only files below 100% on any metric are `app.config.ts`, `app.routes.ts` (both
trivial bootstrap/config files with no logic — 0% is expected and low-priority), and
`app.ts` (a real gap, discussed below).

## Null/undefined handling verification (business-logic files near 100%)

Per CLAUDE.md's null-handling guideline, I checked functions that take a nullable/optional
parameter or branch on a value that could be null/undefined/empty, in each business-logic
file that is already at or near 100% coverage. Pure getters/setters and functions with no
nullable inputs or null-relevant branches were skipped.

- **`ResultsTableComponent.result` setter (`CsbRequestSearchResult | null`)** —
  verified. `results-table.component.spec.ts` sets `component.result = null` explicitly
  and asserts `expandedRows` is cleared.
- **`ResultsTableComponent.totalPages` getter** (guards on `!this._result`) —
  verified. Spec asserts `totalPages` returns `0` when `result` is `null`.
- **`ResultsTableComponent.formatDate(dateStr: string | null)`** — verified.
  Spec covers `null` (returns `''`), a valid ISO string, and an invalid date string
  (`'not-a-date'`, falls through to the raw-string branch).
- **`ResultsTableComponent.hasExpandedContent(row)`** (branches on
  `dateTimeClosed`/`prjCompleteDate`/`publicResolution`, any of which can be
  null/empty) — verified. Spec covers CLOSED-with/without-`dateTimeClosed`,
  non-CLOSED-with/without-`prjCompleteDate`, and `publicResolution`-present cases.
- **`neighborhoodLabel(raw: string | null | undefined)`** — verified. Spec
  covers `null`, `undefined`, and `''`.
- **`neighborhoodName(raw: string | null | undefined)`** — verified. Spec
  covers `null`, `undefined`, `''`, and non-mapped/noise values.
- **`uniqueNeighborhoodOptions(rawValues: string[])`** (iterates external
  array input, could be empty) — verified. Spec includes an explicit
  `returns empty array for empty input` case.
- **`CsbRequestsService.search(params)`** (loops over an object whose values
  may be `undefined`/`null`/`''`) — verified. Spec has an explicit
  `omits undefined and empty string params` case.
- **`CsbRequestsService.getMonthlyStats(neighborhood?: string)`** — verified.
  Spec covers both the call with no `neighborhood` argument and with one provided.
- **`CsbRequestsService.getGroupStats(neighborhood?, year?, month?)`** — verified.
  Spec covers no-filters, all-filters, and a partial-filters case
  (`neighborhood` undefined, only `year` set).
- **`GroupChartComponent.onFilterChange()`** (guards on `!this.selectedYear`) —
  verified indirectly: spec exercises both "year set" and "year cleared"
  paths, and a `clears loading on error` case using `throwError`.
- **`NeighborhoodMonthlyChartComponent.onNeighborhoodChange()`** (guards on
  `!this.selectedNeighborhood`) — verified. Spec has an explicit
  "clears chart data when no neighborhood is selected" case plus an error-path case.
- **`App.fetchResults()` error callback** (private method invoked from
  `onSearch`/`onPageChange`, which take a `CsbRequestSearchParams` object that itself
  contains several optional fields) — **gap**. `app.spec.ts`'s mock service always
  returns `of(...)`; no test ever makes `mockService.search` emit an error via
  `throwError(...)`, so the `error: () => { this.loading = false; this.cdr.detectChanges(); }`
  branch in `fetchResults()` is never exercised. This is the one business-logic null/error
  path in the whole suite that is not verified, and it lines up exactly with the uncovered
  lines 52–53 shown in the coverage table above.

## Recommended areas to improve

1. **`apps/frontend/src/app/app.ts` — add an error-path test for `fetchResults()`.**
   This is the single concrete, non-trivial gap in the entire suite: `app.spec.ts` never
   makes `mockService.search` emit via `throwError(...)`, so the `error` callback
   (lines 52–53, func coverage 5/6) is untested. Every sibling chart component
   (`GroupChartComponent`, `MonthlyChartComponent`, `NeighborhoodMonthlyChartComponent`)
   already has this exact kind of test — `App` is the outlier. Recommend adding a test
   like "sets loading to false and does not update result on service error."

2. **`apps/frontend/src/app/app.config.ts` and `app.routes.ts` — currently 0% on all
   metrics.** These are low priority (pure bootstrap/route-table config, not business
   logic — no conditionals to test), but if the project wants to close the statement/line
   gap in the "All files" total, these two tiny files account for all of it outside of
   `app.ts`. A minimal smoke test (e.g. `TestBed` bootstrapping with the provided config,
   or asserting the routes array shape) would close this at low effort/low value — treat
   as optional cleanup, not a priority.

3. No other files show a meaningful coverage gap. Branch coverage is 100% project-wide,
   and every business-logic file with nullable parameters or null-relevant branching
   already has explicit null/undefined/empty-input test cases (see verification section
   above) — so beyond item 1, there isn't a specific low-coverage or unverified-null-handling
   target to recommend right now.
