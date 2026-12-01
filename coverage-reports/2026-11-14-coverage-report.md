# Front End Coverage Report — 2026-11-14

## Test command

```
npx nx run frontend:test --code-coverage
```

The `frontend` project's `test` target (`apps/frontend/project.json`) uses the
`@nx/jest:jest` executor but does not set `codeCoverage: true` by default, so
the `--code-coverage` flag was added for this run. The developer may want to
make this permanent in `apps/frontend/project.json` so coverage is always
collected.

Note on scope: `libs/shared/types` (the only other front-end-adjacent
project) has no `test` target configured in its `project.json` and contains
no `.spec.ts` files — it is a pure TypeScript interface library per the
README, so there is nothing to run coverage against there. The backend
(`apps/backend`) is out of scope for this report.

## Pass/Fail status

**PASS** — 7 test suites, 88 tests, all passing. 0 failures, 0 skipped.

(Note: the Jest run prints `console.error`/jsdom "not implemented" messages
and a Chart.js "can't acquire context" message during the `group-chart` and
other chart-component specs. These are expected noise from jsdom's lack of a
real `<canvas>` implementation, not test failures — all assertions in those
suites passed.)

## Coverage summary source

`coverage/apps/frontend/coverage-summary.json` was **not** produced — the
Jest config (`apps/frontend/jest.config.ts`) does not include the
`json-summary` coverage reporter. Metrics below were computed from the raw
Istanbul map in `coverage/apps/frontend/coverage-final.json` (summing the
`s`/`f`/`b` maps per file, and deriving line coverage from distinct line
numbers in `statementMap`), and cross-checked against the per-file table
Jest printed to the console after the run. All percentages below are
rounded half-up to 2 decimals.

## Per-file coverage

| File | Statements | Branches | Functions | Lines |
|---|---|---|---|---|
| `src/app/app.config.ts` | 0.00% (0/5) | 100% (0/0 branches) | 100% (0/0 fns) | 0.00% (0/5) |
| `src/app/app.routes.ts` | 0.00% (0/1) | 100% (0/0 branches) | 100% (0/0 fns) | 0.00% (0/1) |
| `src/app/app.ts` | 93.10% (27/29) | 100% (0/0 branches) | 83.33% (5/6) | 92.59% (25/27) |
| `src/app/components/group-chart/group-chart.component.ts` | 100% (35/35) | 100% (4/4) | 100% (8/8) | 100% (32/32) |
| `src/app/components/monthly-chart/monthly-chart.component.ts` | 36.84% (7/19) | 100% (0/0 branches) | **0.00% (0/5)** | 29.41% (5/17) |
| `src/app/components/neighborhood-monthly-chart/neighborhood-monthly-chart.component.ts` | 100% (32/32) | 100% (2/2) | 100% (7/7) | 100% (30/30) |
| `src/app/components/results-table/results-table.component.ts` | 100% (26/26) | 100% (13/13) | 100% (8/8) | 100% (23/23) |
| `src/app/components/search/search.component.ts` | 100% (22/22) | 100% (0/0 branches) | 100% (4/4) | 100% (21/21) |
| `src/app/constants/neighborhoods.ts` | 100% (34/34) | 100% (22/22) | 100% (5/5) | 100% (28/28) |
| `src/app/services/csb-requests.service.ts` | 100% (24/24) | 100% (13/13) | 100% (4/4) | 100% (19/19) |

## Overall front end totals

| Metric | Coverage | Covered / Total |
|---|---|---|
| Statements | 91.19% | 207 / 227 |
| Branches | 100.00% | 54 / 54 |
| Functions | 87.23% | 41 / 47 |
| Lines | 90.15% | 183 / 203 |

(Jest's own console summary reported 91.18% / 100% / 87.23% / 90.14% for the
same four metrics — the 0.01-point differences from the table above are
rounding artifacts of Jest's aggregation method vs. recomputing directly
from `coverage-final.json`; both sources agree within rounding.)

## Recommended areas to improve

1. **`src/app/components/monthly-chart/monthly-chart.component.ts`** —
   lowest-coverage file in the project (36.84% statements, 0% functions,
   29.41% lines) and has **no spec file at all**
   (`monthly-chart.component.spec.ts` does not exist, unlike every sibling
   chart component). `ngOnInit()` — which calls
   `csbService.getMonthlyStats()`, maps the response into `chartData`, and
   has a dedicated `error` callback that sets `loading = false` — is
   completely untested. This is a business-logic gap (it drives the "CSB
   Requests per Month" chart) and should be the top priority, both for
   general coverage and specifically for the success path (mapping
   `MonthlyCount[]` into chart datasets) and the error path.

2. **`src/app/app.ts`, lines 52-53 (the `error` callback in
   `fetchResults()`)** — `app.spec.ts` only ever mocks `csbService.search`
   with `of(...)` (success), so the `error: () => { this.loading = false;
   this.cdr.detectChanges(); }` branch is never exercised. Per this
   project's guideline to carefully verify handling of missing/bad data,
   this is the one place in `app.ts` where a failed search response is
   handled, and it currently has zero test coverage.

3. **`src/app/app.config.ts` and `src/app/app.routes.ts`** — both sit at 0%
   statement/line coverage because neither is imported by any spec file (no
   spec bootstraps the app via `appConfig`, and `appRoutes` is an empty
   array that's never asserted against). These are low priority relative to
   items 1-2 since they are Angular bootstrap/DI wiring rather than business
   logic, but if `appRoutes` gains real routes in the future (the roadmap
   mentions planned charting/map features) it should get a test asserting
   the route table, since currently nothing would catch a misconfigured
   route.

4. **Null/undefined handling spot-check** — per this project's CLAUDE.md
   guideline to verify null handling, `CsbRequestsService.search()` (line
   21: `if (value !== undefined && value !== null && value !== '')`) and
   `getGroupStats()` (lines 39-41: conditional param-setting for
   `neighborhood`/`year`/`month`) both branch on optional/nullable inputs,
   and both show 100% branch coverage in `csb-requests.service.spec.ts`, so
   no gap there today. The one notable *un*-covered null-adjacent path is
   the `MonthlyChartComponent` — if `getMonthlyStats()` ever returns an
   empty or malformed array, or an HTTP error, there is currently no test
   verifying the component behaves correctly (e.g., `monthlyData` staying
   `[]` and `loading` flipping to `false` rather than hanging in a loading
   state).

## Tooling note

Add the `json-summary` reporter (e.g. `coverageReporters:
['html', 'text', 'json-summary']`) to `apps/frontend/jest.config.ts` so
future runs produce `coverage-summary.json` directly, instead of requiring
manual aggregation from `coverage-final.json`.
