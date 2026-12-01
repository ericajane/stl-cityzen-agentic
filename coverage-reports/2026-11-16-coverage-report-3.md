# Frontend Test Coverage Report — STL Cityzen

**Date:** 2026-11-16

## Test command

```
npx nx test frontend --code-coverage
```

The underlying Nx `test` target (`apps/frontend/project.json`) uses the `@nx/jest:jest` executor with `apps/frontend/jest.config.ts` and does **not** enable coverage collection by default (no `--code-coverage` / `collectCoverage` flag in the target options). The `--code-coverage` flag was **added by this agent run** to produce coverage output; the developer should decide whether to make this permanent (e.g. by adding `collectCoverage: true` to `jest.config.ts` or `codeCoverage: true` to the `test` target options in `project.json`).

**Coverage threshold:** None configured. There is no `coverageThreshold` block in `apps/frontend/jest.config.ts`, `jest.preset.js`, or anywhere else in the repo (confirmed via repo-wide search). No threshold values are reported here because none exist to report — this is not a recommendation to add one, just a statement of current state.

## Scope: Nx projects considered

| Project | Path | In scope? | Reason |
|---|---|---|---|
| `frontend` | `apps/frontend` | **In scope** | The Angular front-end application; has a `test` target and 8 colocated `.spec.ts` files. |
| `types` (`libs/shared/types`) | `libs/shared/types` | **Out of scope** | Shared TypeScript interface/type definitions only (`auth.ts`, `csb-request.ts`, `types.ts`). Its `project.json` defines only a `build` target (`@nx/js:tsc`) — no `test` target — and there are no `.spec.ts` files anywhere under the directory. Nothing to run or measure coverage on. |
| `backend` | `apps/backend` | **Out of scope** | NestJS back-end API, not a front-end project. Out of scope per this agent's front-end-only charter. |
| `backend-e2e` | `apps/backend-e2e` | **Out of scope** | End-to-end test project for the backend, not a front-end unit-test target. |

Only `frontend` was run and reported on below.

## Pass/fail status

**PASS.** All test suites and assertions passed.

```
Test Suites: 8 passed, 8 total
Tests:       92 passed, 92 total
Snapshots:   0 total
```

Note: the run prints `console.error` output from jsdom ("Error: Not implemented: HTMLCanvasElement.prototype.getContext" and "Failed to create chart: can't acquire context from the given item") for the two chart components (`GroupChartComponent`, and similarly for the other chart components). These are expected, harmless jsdom limitations — jsdom doesn't implement a real `<canvas>` 2D context, so Chart.js logs an error when `ng2-charts` tries to render in the test DOM. They are console noise, not failed assertions; all associated test suites report as passed.

## Coverage data source

`coverage/apps/frontend/coverage-summary.json` **does not exist** — the Jest coverage reporters configured for this project produce `clover.xml` and `lcov.info` only (default reporters; no `json-summary` reporter is configured). Per the fallback procedure, this report was computed directly from `coverage/apps/frontend/coverage-final.json` (the raw per-file Istanbul coverage map). Statement, branch, and function percentages were computed by summing covered-vs-total entries from each file's `s`, `b`, and `f` maps. Line coverage was derived from `statementMap`, grouping statements by their starting line number and counting a line as covered if any statement starting on that line was hit. All percentages below were computed explicitly (`covered / total`, rounded half-up to 2 decimals) and cross-checked against Jest's own printed coverage table, which matched within expected rounding (Jest showed `96.47 / 100 / 97.87 / 96.05`; this report's independently computed total is `96.48 / 100 / 97.87 / 96.06` — the ~0.01 difference is rounding-method noise at the aggregate level, not a data discrepancy; per-file numbers agree exactly).

**Tooling note:** add the `json-summary` reporter (e.g. `coverageReporters: ['html', 'text', 'lcov', 'json-summary']` in `apps/frontend/jest.config.ts`) so future runs produce `coverage-summary.json` directly, avoiding the need for this manual fallback computation.

## Coverage by file

| File | Statements | Branches | Functions | Lines |
|---|---|---|---|---|
| `src/app/app.config.ts` | 0.00% (0/5) | 100.00% (0/0) | 100.00% (0/0) | 0.00% (0/5) |
| `src/app/app.routes.ts` | 0.00% (0/1) | 100.00% (0/0) | 100.00% (0/0) | 0.00% (0/1) |
| `src/app/app.ts` | 93.10% (27/29) | 100.00% (0/0) | 83.33% (5/6) | 92.59% (25/27) |
| `src/app/components/group-chart/group-chart.component.ts` | 100.00% (35/35) | 100.00% (4/4) | 100.00% (8/8) | 100.00% (32/32) |
| `src/app/components/monthly-chart/monthly-chart.component.ts` | 100.00% (19/19) | 100.00% (0/0) | 100.00% (5/5) | 100.00% (17/17) |
| `src/app/components/neighborhood-monthly-chart/neighborhood-monthly-chart.component.ts` | 100.00% (32/32) | 100.00% (2/2) | 100.00% (7/7) | 100.00% (30/30) |
| `src/app/components/results-table/results-table.component.ts` | 100.00% (26/26) | 100.00% (13/13) | 100.00% (8/8) | 100.00% (23/23) |
| `src/app/components/search/search.component.ts` | 100.00% (22/22) | 100.00% (0/0) | 100.00% (4/4) | 100.00% (21/21) |
| `src/app/constants/neighborhoods.ts` | 100.00% (34/34) | 100.00% (22/22) | 100.00% (5/5) | 100.00% (28/28) |
| `src/app/services/csb-requests.service.ts` | 100.00% (24/24) | 100.00% (13/13) | 100.00% (4/4) | 100.00% (19/19) |

## Overall front-end totals

| Metric | Covered / Total | Percentage |
|---|---|---|
| Statements | 219 / 227 | **96.48%** |
| Branches | 54 / 54 | **100.00%** |
| Functions | 46 / 47 | **97.87%** |
| Lines | 195 / 203 | **96.06%** |

## Null/undefined handling verification (business-logic files at/near 100%)

Per CLAUDE.md's guideline on null handling, the following business-logic files are at or near 100% coverage, so percentage alone can't confirm null/undefined cases are exercised. Each was checked directly against its spec file:

- **`src/app/constants/neighborhoods.ts`** — `neighborhoodName(raw)`, `neighborhoodLabel(raw)`, `uniqueNeighborhoodOptions(rawValues)`.
  - `neighborhoodName`: explicitly tested with `null`, `undefined`, and `''` (`neighborhoods.spec.ts` line 33-37, "returns null for falsy inputs"). **Verified.**
  - `neighborhoodLabel`: explicitly tested with `null`, `undefined`, and `''` (line 65-69, "returns empty string for null/undefined/empty"). **Verified.**
  - `uniqueNeighborhoodOptions`: tested with an empty array input (line 122-124, "returns empty array for empty input"). Not tested with `null`/`undefined` as the array argument itself, but the function signature (`rawValues: string[]`) is non-nullable and all call sites pass an array from `CsbFilterOptions.neighborhoods`, so this is a low-risk gap. **Mostly verified** — empty-input case covered; a non-array (`null`) input case is not tested but is not type-permitted at call sites either.

- **`src/app/services/csb-requests.service.ts`** — `search(params)` (filters out params where `value !== undefined && value !== null && value !== ''`).
  - Explicitly tested: "omits undefined and empty string params" (`csb-requests.service.spec.ts` line 50-57) passes `neighborhood: undefined` and `keyword: ''` and asserts both are excluded from the HTTP request. **Verified** for `undefined` and `''`. A literal `null` value in the params object is not separately tested, though the code path (`value !== null`) is identical to the `undefined` branch already covered — low-risk gap, same line executed either way.
  - `getMonthlyStats(neighborhood?)`, `getGroupStats(neighborhood?, year?, month?)`: both tested with the optional args omitted entirely (undefined) and confirmed the corresponding query params are absent. **Verified.**

- **`src/app/components/results-table/results-table.component.ts`** — `totalPages` getter, `formatDate(dateStr)`, `result` setter.
  - `totalPages`: tested with `result = null` returning `0` (line 57-60). **Verified.**
  - `formatDate(null)`: explicitly tested, returns `''` (line 157-159). **Verified.**
  - `result` setter: tested with `null` assignment clearing `expandedRows` (line 149-153). **Verified.**
  - `neighborhoodLabel` (component wrapper): tested with `null` and `undefined` (line 95-98). **Verified.**

- **`src/app/components/group-chart/group-chart.component.ts`** and **`neighborhood-monthly-chart.component.ts`** — both have `error:` callbacks in their HTTP subscriptions and falsy-selection branches (`!this.selectedYear`, `!this.selectedNeighborhood`). Both components' specs include an explicit "clears loading on error" / "clears loading state on error" test using `throwError(...)`, and an explicit empty-selection test ("clears month when year is cleared" / "clears chart data when no neighborhood is selected"). **Verified** — these aren't just incidentally hit by the same lines as the happy path; each has a dedicated test asserting the specific null/falsy-path behavior.

**Summary:** Null/undefined/empty-input handling is well covered across the business-logic layer. The only gaps found are narrow (non-array input to `uniqueNeighborhoodOptions`, literal `null` vs. `undefined` distinction in `search()`'s param filter), and both are low-risk because the alternate code path executes the identical line already under test.

## Recommended areas to improve

1. **`src/app/app.ts` — `fetchResults()` error callback (lines 52-53).** Function coverage is 83.33% (5/6) and these are the only uncovered lines in a component with real business logic (the top-level search orchestration). `app.spec.ts` never makes the mocked `CsbRequestsService.search()` observable error (e.g. via `throwError`), so the `error: () => { this.loading = false; this.cdr.detectChanges(); }` branch is completely untested. This is the same pattern already well-tested in `GroupChartComponent` and `NeighborhoodMonthlyChartComponent` — recommend adding an equivalent "clears loading on search error" test to `app.spec.ts`.

2. **`src/app/app.config.ts` and `src/app/app.routes.ts` — 0% statement/line coverage.** These are bootstrap/DI configuration files (provider registration, empty route table) rather than business logic, so 0% here is lower priority than #1 above. If the route table (`appRoutes`) grows beyond an empty array, or `app.config.ts` gains conditional provider logic, add tests at that point; as trivial static configuration today, this is not an urgent gap.

3. **`src/app/constants/neighborhoods.ts` — `uniqueNeighborhoodOptions` non-array/null input.** Minor gap noted above; if the function is ever called with data from a source that isn't type-checked (e.g. a raw JSON response that skipped validation), consider adding a defensive test for `null`/`undefined` input, even though current call sites are type-safe.

4. **General observation (not a gap, but worth stating):** despite line/statement coverage sitting at ~96%, branch coverage for the whole frontend is **100%** — every conditional path (including the null/error handling checked above) is exercised. The uncovered lines are concentrated in two small groups: (a) one untested error callback in `app.ts`, and (b) two files that are pure configuration with no conditional logic at all. This is a healthy coverage profile for a front end at this stage; the single concrete action item is #1.
