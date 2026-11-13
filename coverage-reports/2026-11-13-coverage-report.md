# Front End Coverage Report — 2026-11-13

## Test command

```
npx nx test frontend --code-coverage
```

The `test` target in `apps/frontend/project.json` (`@nx/jest:jest`,
config at `apps/frontend/jest.config.ts`) does not set
`codeCoverage: true` by default, so the `--code-coverage` flag was
added for this run. The developer may want to make this permanent in
the `test` target's options if coverage should always be collected.

Tooling note: `apps/frontend/jest.config.ts` does not configure a
`json-summary` coverage reporter (Jest's defaults — `json`, `lcov`,
`text`, `clover` — were used), so no `coverage/apps/frontend/coverage-summary.json`
was produced. Per-file and total percentages below were taken from
the console table Jest printed during the run and cross-checked
directly against the raw per-file maps (`s`, `f`, `b`) in
`coverage/apps/frontend/coverage-final.json`. Recommend adding
`json-summary` to the reporters list so future runs produce
`coverage-summary.json` directly.

## Status: PASS

- Test Suites: 7 passed, 7 total
- Tests: 88 passed, 88 total
- Snapshots: 0 total
- Time: ~3.9s

The run printed `console.error` output from jsdom
(`HTMLCanvasElement.prototype.getContext ... not implemented`) and
from Chart.js (`Failed to create chart: can't acquire context from
the given item`) while testing the chart components. These are
expected console warnings caused by jsdom's lack of canvas support —
they do not represent failing assertions, and all 88 tests passed.

## Coverage by file

| File | % Statements | % Branches | % Functions | % Lines |
|---|---|---|---|---|
| `app/app.config.ts` | 0 | 100 | 100 | 0 |
| `app/app.routes.ts` | 0 | 100 | 100 | 0 |
| `app/app.ts` | 93.1 | 100 | 83.33 | 92.59 |
| `app/components/group-chart/group-chart.component.ts` | 100 | 100 | 100 | 100 |
| `app/components/monthly-chart/monthly-chart.component.ts` | 36.84 | 100 | 0 | 29.41 |
| `app/components/neighborhood-monthly-chart/neighborhood-monthly-chart.component.ts` | 100 | 100 | 100 | 100 |
| `app/components/results-table/results-table.component.ts` | 100 | 100 | 100 | 100 |
| `app/components/search/search.component.ts` | 100 | 100 | 100 | 100 |
| `app/constants/neighborhoods.ts` | 100 | 100 | 100 | 100 |
| `app/services/csb-requests.service.ts` | 100 | 100 | 100 | 100 |

## Overall front end totals

| Metric | Coverage |
|---|---|
| Statements | 91.18% |
| Branches | 100% |
| Functions | 87.23% |
| Lines | 90.14% |

## Recommended areas to improve

1. **`apps/frontend/src/app/components/monthly-chart/monthly-chart.component.ts` — highest priority.**
   There is no spec file for this component at all (every sibling
   chart component, e.g. `neighborhood-monthly-chart.component.spec.ts`,
   has one; this one does not). `ngOnInit()` and its entire
   `subscribe({ next, error })` callback are 0% covered (statements
   5-16 uncovered, 0/5 functions executed). This means:
   - The success path, which maps `MonthlyCount[]` into chart
     `labels`/`datasets`, is completely untested.
   - The `error` callback (`() => (this.loading = false)`) — the
     component's only handling of a failed/empty API response — has
     never been exercised. Per this project's CLAUDE.md guideline to
     verify null/undefined handling, this is a direct gap: there is
     no test confirming `loading` is correctly reset, or that the
     component behaves safely, when `getMonthlyStats()` errors out or
     returns an empty array.

2. **`apps/frontend/src/app/app.ts` — error-handling branch gap.**
   Lines 52-53 are uncovered, corresponding to the `error` callback
   inside `fetchResults()` (`this.loading = false; this.cdr.detectChanges();`).
   `app.spec.ts` has `describe` blocks for `onSearch()` and
   `onPageChange()` covering the success path (`sets loading to true
   then false after response`, `stores the search result`), but no
   test simulates `csbService.search(...)` erroring. Since `result`
   is typed as `CsbRequestSearchResult | null` and starts `null`, a
   test should confirm the component doesn't crash and `loading`
   still resolves to `false` when the service observable errors —
   this is exactly the kind of error/null-data path CLAUDE.md asks to
   be checked.

3. **`apps/frontend/src/app/app.config.ts` and `app.routes.ts` — lower priority.**
   Both are at 0% statement/line coverage, but both are trivial
   bootstrap/config files (`provideRouter`, `provideHttpClient`,
   `provideCharts`, and an empty `Route[]`) with no conditional logic
   or business rules — 100% function/branch coverage already reflects
   that there's nothing to branch on. These are reasonable to leave
   uncovered or cover with a minimal "config is defined" smoke test;
   they should rank below the chart/error-handling gaps above.

4. **General note on branch coverage.** Overall branch coverage is
   reported at 100%, but that figure is only meaningful relative to
   the branches Istanbul actually instrumented. Because
   `monthly-chart.component.ts`'s `subscribe` block is never invoked,
   Istanbul also never flags its call sites as containing additional
   branches to miss — so 100% branch coverage should not be read as
   "no conditional logic is untested." The function/statement/line
   gaps above are the more reliable signal here.
