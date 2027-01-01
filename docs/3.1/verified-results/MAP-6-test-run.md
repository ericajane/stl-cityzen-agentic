# MAP-6 test and build run

Run by: top-level Claude Code session (the Tester subagent's `test_runner`
tool is a dummy stub that returns canned "PASS" text regardless of input —
confirmed again on this run, consistent with `lesson-simulated-test-runner-gate.md`
from MAP-4/MAP-5 — so this run, performed outside the subagent sandbox, is
the real confirmation per that lesson's established precedent).

## Run 1 — 2026-12-31, after implementer + reviewer (current)

| Command | Exit | Result |
|---|---|---|
| `npx nx test frontend` | 1 | 1 suite failed (`map-view.component.spec.ts`), 9 passed; 23 tests failed, 148 passed / 171 |
| `npx jest -c apps/frontend/jest.config.ts apps/frontend/src/app/components/map-view/map-view.component.spec.ts` | 1 | Isolated re-run confirms the same 23 failures in this one file |
| `npx nx build frontend` | — | Not run — no point building while tests fail |

**`group-chart.component.spec.ts` passed in this run** (part of the full
suite) — confirms this is not the pre-existing flaky canvas-context issue
noted in `MAP-5-test-run.md`/`MAP-7-test-run.md`. The failure is entirely
new, in `map-view.component.spec.ts`, the file this ticket's plan modified.

**Real failure, root cause identified by reading the diff (not just the
test output):** `MapViewComponent.ngAfterViewInit()`
(`map-view.component.ts:229-248`) wires `filterChange$` through
`debounceTime(FILTER_DEBOUNCE_MS)` (300ms) before `switchMap(getMapPoints)`,
then calls `this.filterChange$.next({ ...this.selectedParams })` to "load
current-month data immediately on open, through the same pipeline" (the
comment's own word, `map-view.component.ts:247`). That comment's claim is
false as implemented: routing the initial load through the *same* debounced
subject as filter changes means the initial `getMapPoints` call is also
delayed 300ms, not immediate.

The spec file's later filter-change tests (`triggers exactly one
getMapPoints call per filter change...`, `debounces rapid-fire filter
changes...`, `cancels an older in-flight request...`, `sets loading state
immediately...` — all under `describe('filter changes and the reactive
pipeline', ...)`) correctly wrap themselves in `fakeAsync(() => {...})` and
call `tick(FILTER_DEBOUNCE_MS)` before asserting. But the *first* test under
`describe('map creation', ...)` — `requests map points exactly once on init
with the seeded default params` — and every test under `describe('markers',
...)`, `describe('popups', ...)`, and most of `describe('states', ...)` call
a plain, non-`fakeAsync` `render()` helper with no `tick()` at all. Since the
initial load now goes through the same 300ms-debounced pipeline, none of
these tests' synchronous assertions ever see `getMapPoints` get called, so
every downstream expectation that depends on markers/popups/state having
rendered fails — not because the rendering logic is wrong, but because
nothing ever triggers it within the test's synchronous execution window.

Representative failures, all following this same pattern:
```
MapViewComponent › map creation › requests map points exactly once on init with the seeded default params
  Expected number of calls: 1
  Received number of calls: 0

MapViewComponent › markers › creates one circleMarker per point with the canvas renderer and marker color
  Expected number of calls: 3
  Received number of calls: 0

MapViewComponent › markers › shows the empty state when every point has unusable coordinates
  Expected: "empty"
  Received: "loading"
```

**This needs a decision, not just a test fix:** either (a) the initial
on-open load should bypass the debounce (e.g. call `getMapPoints` directly
on init, or `filterChange$.next(...)` through a separate non-debounced path)
so the comment's "immediately" claim becomes true, and the majority of
`render()`-based tests stay valid as originally written against MAP-5's
un-debounced behavior; or (b) the initial load is intentionally debounced
too (for pipeline-consistency reasons), in which case every `render()`-based
test in `map creation`/`markers`/`popups`/`states`/`destroy`/`live region`
needs `fakeAsync` + `tick(FILTER_DEBOUNCE_MS)` added, matching the pattern
the filter-change tests already use correctly. Not a judgment call for the
test-runner to make — looping back to the implementer.

**Verdict: Tester gate NOT satisfied.** 23 real, reproducible test failures
traced to one root cause in the implementer's own new code
(`map-view.component.ts:247-248`'s debounced initial load vs. its own
"immediately" comment) and a corresponding gap in most of the new/modified
spec file. Looping back to the implementer per the orchestrator's standard
branching logic.

## Run 2 — 2026-12-31, after the implementer's fix (current)

| Command | Exit | Result |
|---|---|---|
| `npx nx test frontend` | 0 | 10 suites passed / 10; 171 tests passed / 171 |
| `npx jest -c apps/frontend/jest.config.ts apps/frontend/src/app/components/map-view/map-view.component.spec.ts` | 0 | Isolated re-run: 71/71 passed |
| `npx nx build frontend` | 0 | Build succeeded, output `dist/apps/frontend` (one pre-existing CommonJS/leaflet optimization-bailout warning, not an error — same warning class noted for MAP-3/MAP-5/MAP-7's leaflet usage) |

The fix: `ngAfterViewInit()` now sources the pipeline from
`merge(of({ ...this.selectedParams }), this.filterChange$.pipe(debounceTime(FILTER_DEBOUNCE_MS)))`
into a single `switchMap`, so the initial load emits synchronously (no
debounce) while filter changes still debounce, and both share one
cancellable `switchMap` subscription (confirmed by the still-passing
switchMap-cancellation test). All 23 previously-failing tests pass with no
spec-file changes, confirming the root cause was the initial-load-shares-the-debounce
behavior in production code, not a test gap — matches the implementer's own
hand-traced diagnosis.

**Verdict: Tester gate satisfied.** All 171 tests pass; build succeeds.

## Separate finding: project_id inconsistency across this ticket's storage entries

Independently verified via `mcp__storage__list_entries` (not from the
orchestrator's relay) that this ticket's two implementer passes used two
different, mutually invisible `project_id` values, neither matching the
established precedent from MAP-7:

| project_id | Entries | Pass |
|---|---|---|
| `stl-cityzen-agentic` | `f33ebb8f…` (decision), `dbb7d2d7…` (decision), `f8058171…` (lesson) | 1st implementer pass |
| `map-view` | `670a5ac4…` (decision), `0809a661…` (lesson) | 2nd implementer pass (this fix) |
| `proj-map-view` | `a27f65bc…` (MAP-7's decision) | established precedent, different ticket |

Three mutually-exclusive buckets for what should be one ticket's audit
trail — `list_entries(project_id="proj-map-view")` cannot see any of this
ticket's five entries, and the two implementer passes can't see each
other's either. Root cause: the orchestrator's handoff brief doesn't pin a
fixed `project_id` for the implementer to use (per `implementer.md`:
"`project_id`: the project identifier from the handoff brief" — if the
brief doesn't specify one, each pass derives its own). This is an
orchestrator handoff-brief gap, not a storage-server bug or a role-access
problem — the fix belongs in `orchestrator.md`'s handoff-brief template
(always include a fixed `project_id`, e.g. `proj-map-view` for every Map
View ticket), not in another instruction to the implementer telling it what
value to pick.

