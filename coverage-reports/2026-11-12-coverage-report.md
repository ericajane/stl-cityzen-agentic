# Front End Coverage Report — 2026-11-12

## Test command

```
npx nx test frontend --code-coverage
```

The base `test` target in `apps/frontend/project.json` does not set
`codeCoverage: true`, so the `--code-coverage` flag was added for this
run. The developer may want to make this permanent in the `test`
target's options if coverage should always be collected.

Note: Jest's configured reporters (`apps/frontend/jest.config.ts`) emit
`coverage-final.json`, `lcov.info`, `clover.xml`, and an HTML report,
but not `coverage-summary.json`. Per-file and total percentages below
were computed directly from `coverage/apps/frontend/coverage-final.json`
(the raw Istanbul coverage data) since no summary file was present;
these numbers match the console table Jest printed during the run.

## Status: PASS

- Test Suites: 7 passed, 7 total
- Tests: 88 passed, 88 total
- Snapshots: 0 total
- Time: ~6.8s

The run did print `console.error` output from `jsdom`
("HTMLCanvasElement.prototype.getContext ... not implemented") and
from Chart.js ("Failed to create chart: can't acquire context from the
given item") while rendering `GroupChartComponent` and
`MonthlyChartComponent` specs in jsdom. These are expected noise from
testing a canvas-based charting library in a non-browser DOM
environment, not test failures — the final summary confirms all 88
tests passed.

## Coverage by file

| File | Statements | Branches | Functions | Lines |
|---|---|---|---|---|
| `src/app/app.config.ts` | 0.00% | 100% | 100% | 0.00% |
| `src/app/app.routes.ts` | 0.00% | 100% | 100% | 0.00% |
| `src/app/app.ts` | 93.10% | 100% | 83.33% | 92.59% |
| `src/app/components/group-chart/group-chart.component.ts` | 100% | 100% | 100% | 100% |
| `src/app/components/monthly-chart/monthly-chart.component.ts` | 36.84% | 100% | 0.00% | 29.41% |
| `src/app/components/neighborhood-monthly-chart/neighborhood-monthly-chart.component.ts` | 100% | 100% | 100% | 100% |
| `src/app/components/results-table/results-table.component.ts` | 100% | 100% | 100% | 100% |
| `src/app/components/search/search.component.ts` | 100% | 100% | 100% | 100% |
| `src/app/constants/neighborhoods.ts` | 100% | 100% | 100% | 100% |
| `src/app/services/csb-requests.service.ts` | 100% | 100% | 100% | 100% |

## Overall front end totals

| Statements | Branches | Functions | Lines |
|---|---|---|---|
| 91.19% | 100.00% | 87.23% | 90.15% |

## Recommended areas to improve coverage

1. **`src/app/components/monthly-chart/monthly-chart.component.ts` — highest priority.**
   This file has 0% function coverage and only 36.84%
   statement / 29.41% line coverage. There is no spec file at all for
   this component (`monthly-chart.component.spec.ts` does not exist),
   while its structural sibling,
   `neighborhood-monthly-chart.component.ts`, has a spec file and 100%
   coverage across all four metrics. The component's `ngOnInit`
   subscribes to `csbService.getMonthlyStats()` and has two branches
   worth testing directly: the `next` handler (which maps data into
   chart labels/datasets and sets `loading = false`) and the `error`
   handler (which also sets `loading = false`). Neither path is
   exercised today. This is a monthly-request-count chart, a core
   piece of the app's planned charting functionality, so it should not
   be left untested.

2. **`src/app/app.ts` — error-handling branch on search, lines 52-53.**
   `App.fetchResults()`'s HTTP `error` callback (which resets
   `loading` to `false` and calls `cdr.detectChanges()`) is never
   triggered by existing tests — only the success (`next`) path at
   lines 46-50 appears to be covered, based on the 83.33%
   function/92.59% line coverage and the specific uncovered line
   range. Per this project's CLAUDE.md guideline to carefully test
   null/invalid-data handling, this is exactly the kind of
   failure/empty-response path (e.g., a failed or null API response
   when searching CSB requests) that should have a dedicated test
   asserting `loading` is reset and the UI updates correctly when the
   search call errors.

3. **`src/app/app.config.ts` and `src/app/app.routes.ts` — lower priority.**
   Both are at 0% statement/line coverage, but both are trivial
   bootstrap/config files (provider wiring and an empty route table)
   with no conditional logic — branch and function coverage are
   already 100% because there is nothing to branch on. Standard
   practice would deprioritize these relative to the business-logic
   gaps above; a smoke test that simply imports `appConfig` /
   `appRoutes` would close the statement/line gap if the developer
   wants to avoid 0% entries in the report, but it is not a
   meaningful risk area.

4. **General note on branch coverage:** overall branch coverage is
   reported at 100%, which is unusually high and worth the developer
   double-checking against the istanbul/lcov report
   (`coverage/apps/frontend/lcov-report/index.html`) — in particular
   confirming that conditional/template-level branches in components
   like `monthly-chart` and `app.ts` are genuinely exercised and not
   simply absent from the branch map due to how those statements are
   instrumented. The low statement/line/function numbers in those
   same files suggest much of their logic is not actually running
   under test, which should be reconciled with the 100% branch figure
   before treating branch coverage as a fully solved metric.
