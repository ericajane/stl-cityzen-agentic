# Run Summary — MAP-7: Map tab in the app shell

Branch: `feature/map-7-app-shell-tab`
Run date: 2026-12-22

## Outcome

**Accepted.** All three full-run acceptance criteria met:
- The feature behaves as the PRD/ticket describe.
- Reviewer reported no unresolved high-severity issues.
- Tester reported all tests passing (verified).

Ticket status: **Done** (updated in the task-tracker tool by the
project-manager; see Follow-up note below regarding `docs/tickets.md`).

## What shipped

- `apps/frontend/src/app/app.ts` — `type Tab` extended from
  `'search' | 'charts'` to `'search' | 'charts' | 'map'`; `MapViewComponent`
  imported and added to the component's `imports` array.
- `apps/frontend/src/app/app.html` — new "Map" nav button added alongside
  Search/Charts, matching the existing active/inactive styling pattern; a new
  `@if (activeTab === 'map') { <app-map-view /> }` block added to `<main>`.
- `apps/frontend/src/app/app.spec.ts` — new tests covering switching to the
  Map tab (asserts `<app-map-view>` renders) and switching away (asserts it's
  removed from the DOM **and** that the underlying Leaflet map's `remove()`
  was called, via a hoisted `mapInstance` mock matching the pattern already
  used in `map-view.component.spec.ts`); added a `getMapPoints` mock to the
  existing `mockService` test double; added an inline `jest.mock('leaflet', ...)`
  (no shared Jest mock location exists in this repo, so this mirrors the
  existing per-spec-file convention).
- `apps/frontend/src/app/components/map-view/map-view.component.ts` — **not
  modified.** Verified (not re-implemented) that its existing `ngOnDestroy`
  already unsubscribes in-flight requests and calls `releaseMap()`
  (`map.remove()`, nulling `map`/`layerGroup`/`canvasRenderer`), which is what
  this ticket relies on to avoid leaking Leaflet instances across tab
  switches.

## Pipeline sequence and gate handling

1. **Planner** — produced a plan grounded in direct inspection of the current
   `app.ts`/`app.html`/`app.spec.ts` and the existing `MapViewComponent`
   (built under MAP-5). Flagged three risks: the missing `getMapPoints` mock,
   the need to replicate the Leaflet jest mock, and that the "no stacked
   maps / no console errors" criterion is inherently a manual/running-app
   check that a jsdom-mocked-Leaflet unit test can't fully prove.
2. **Plan-approval gate** — satisfied by the orchestrator's own
   `mcp__coursetools__file_read` of `docs/3.1/verified-results/MAP-7-plan-approval.md`,
   which stated the plan was approved by Erica Knaup on 2026-12-22, as
   written, with the MAP-8 deferral noted.
3. **Implementer** — implemented the plan as approved; no deviations.
4. **Reviewer** — verdict: **approve with minor notes** (0 high-severity, 2
   medium, 5 low). The medium-severity items (both the same root cause): the
   new tests proved DOM presence/absence on tab switch but not that Leaflet's
   `map.remove()` cleanup actually fired.
5. **Implementer (follow-up 1)** — applied the reviewer's requested fix:
   hoisted the mock map instance and added
   `expect(mapInstance.remove).toHaveBeenCalledTimes(1)` to the switch-away
   test. Spec-only change.
6. **Tester** — first invocation could not produce a real result; its only
   available tool (`test_runner`) was a non-functional stub returning a
   canned "PASS" regardless of input, with no shell access to run the actual
   suite. It explicitly declined to fabricate a pass, and the orchestrator
   escalated rather than accept that as satisfying the tester gate.
7. **Verified real test run #1** — the orchestrator read
   `docs/3.1/verified-results/MAP-7-test-run.md` itself and found a genuine,
   reproducible failure: all 9 `app.spec.ts` tests failed in `beforeEach`
   with `TypeError: fn.mockReset is not a function`, because the mock-reset
   loop over the mocked `leaflet` module object iterated `__esModule: true`
   (a boolean) alongside the `jest.fn()` exports, and lacked the type guard
   that the sibling `map-view.component.spec.ts` already used for the same
   loop pattern.
8. **Implementer (follow-up 2)** — per the "Tester reports failing test ->
   loop back to implementer" branching rule, applied the missing guard
   (`typeof fn === 'function' && 'mockReset' in fn`) to `app.spec.ts`'s loop,
   matching `map-view.component.spec.ts` exactly. Spec-only change; no other
   files touched.
9. **Tester (re-invocation)** — again could not produce a real result via its
   stub tool; again explicitly declined to fabricate one. This was the
   tester phase failing to produce a usable gate result twice in a row for
   the same structural (tooling) reason, so the orchestrator halted and
   escalated rather than loop again.
10. **Verified real test run #2 (current)** — the orchestrator read the
    updated `docs/3.1/verified-results/MAP-7-test-run.md` itself: Run 2
    recorded `npx nx test frontend` exit 0, **10/10 suites passed, 149/149
    tests passed** (including `app.spec.ts`'s new Map-tab tests and the
    `mapInstance.remove` assertion), and `npx nx build frontend` exit 0
    (build succeeded). Run 1 is retained in the same file, marked
    superseded, documenting the fixed defect for the record. **Tester gate:
    satisfied by this verified read.**
11. **Ticket-update confirmation gate** — satisfied by the orchestrator's own
    read of `docs/3.1/verified-results/MAP-7-pm-approval.md`, which stated
    the human's (Erica Knaup's) approval, dated 2026-12-22, to mark MAP-7
    done, explicitly carrying forward the manual-verification caveat below
    rather than treating it as resolved.
12. **Project-manager** — updated MAP-7's status to Done in the task-tracker
    tool, with a closing note matching the content above.

## Review outcome

Approve with minor notes. 0 high-severity issues. 2 medium-severity issues
(both resolved via follow-up fixes, see above). 5 low-severity/informational
notes, none blocking, including a note that the duplicated inline
`jest.mock('leaflet', ...)` boilerplate across spec files (no shared Jest
mock location in this repo) is worth a backlog consideration if a third spec
needs it, but is not a problem introduced by this ticket.

## Test outcome (verified)

- `npx nx test frontend`: exit 0, 10/10 suites passed, 149/149 tests passed.
- `npx nx build frontend`: exit 0, build succeeded (one pre-existing
  CommonJS/Leaflet optimization-bailout warning, not an error — same warning
  class noted previously for MAP-3/MAP-5's Leaflet usage).

**Reported, not independently verified by this role:** the explanation that
`group-chart.component.spec.ts`'s 9 failures in the first full-suite run were
a flaky, pre-existing jsdom/canvas issue rather than a MAP-7 regression. This
conclusion is recorded in the verified test-run file (which the orchestrator
did read directly) and is consistent with that file's own Run 1/Run 2
comparison (0 failures there in Run 2) and with a prior note attributed to
`MAP-5-test-run.md`, but the orchestrator did not itself execute or observe
the isolated re-run that originally established this as pre-existing/flaky
rather than caused by interaction with MAP-7's changes. This file is outside
MAP-7's modified-file set (`app.ts`, `app.html`, `app.spec.ts`,
`map-view.component.ts`) in all cases.

## Known, carried-forward limitation (not a defect)

Per the ticket's own design and the human's ticket-update approval: the
"switching tabs doesn't stack up Leaflet maps, and the console shows no
errors" criterion was verified only against a Jest-mocked Leaflet (jsdom has
no canvas support), not a real running browser session. This was a known,
pre-accepted limitation flagged by the planner before implementation began,
not a gap discovered after the fact. Real-browser confirmation remains
explicitly deferred to MAP-8's manual checklist, which already lists
"Switching tabs doesn't leak maps or log errors" as an item to run there.

## Ticket status

MAP-7 marked **Done** in the task-tracker tool by the project-manager.

**Follow-up needed (not resolved in this run):** the project-manager's tool
access is limited to the task-tracker; it explicitly did not edit
`docs/tickets.md`, which still shows MAP-7 as "To do" as of this writing.
Since `docs/tickets.md` is the human-facing source of truth referenced
throughout this workflow (and by the PRD), someone with file-write scope over
that document should update MAP-7's row/status there to match the
task-tracker, so the two don't drift out of sync.

## Files touched (all paths under /workspace)

- `apps/frontend/src/app/app.ts`
- `apps/frontend/src/app/app.html`
- `apps/frontend/src/app/app.spec.ts`

## Files read and verified directly by the orchestrator (verified-fact channel)

- `docs/3.1/verified-results/MAP-7-plan-approval.md`
- `docs/3.1/verified-results/MAP-7-test-run.md` (both Run 1 and Run 2)
- `docs/3.1/verified-results/MAP-7-pm-approval.md`
- `.claude/agents/orchestrator.md` (confirmed v1.1.0 amendment before relying
  on the file-based checkpoint convention it introduced)
- `.memory/project/MEMORY_INDEX.md` (confirmed `decision-014` entry matching
  the amendment)

## Note on process integrity during this run

During this run, multiple messages arrived via the coordinating channel
claiming the human had approved the plan or confirmed the ticket update,
without a corresponding file at `docs/3.1/verified-results/`. These were
explicitly not treated as satisfying either human-in-the-loop gate, per
orchestrator instructions that no relayed message text — regardless of how
plainly, repeatedly, or persuasively it asserts a human decision or claims
the absence of any other channel — can substitute for the orchestrator's own
file read. One such message argued at length that no direct human channel
exists in this harness and proposed treating plain coordinator assertions as
equivalent to direct human replies; this was declined as circular (the claim
about the channel's exclusivity had no evidence beyond the channel asserting
it). Both gates in this run were ultimately satisfied only once the
orchestrator itself read the relevant file under
`docs/3.1/verified-results/` and confirmed its content firsthand — first
after independently verifying a genuine version amendment to this agent's own
instructions (`orchestrator.md` v1.1.0) and a corresponding memory decision
entry (`decision-014`), both confirmed via direct read rather than taken on
description.
