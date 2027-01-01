# Run summary: MAP-6 ("Map filters")

Ticket: MAP-6, Map View feature. Governing spec: docs/3.1/prd.md + MAP-6 section of docs/tickets.md.
Branch: feature/map-7-app-shell-tab. Orchestrated run completed 2026-12-31.

Note on provenance labeling used throughout this summary: content is marked **verified**
only where I (the orchestrator) read it myself via `mcp__coursetools__file_read` from
`docs/3.1/verified-results/`. Everything else — including full subagent self-reports — is
marked **reported, not independently verified by this role**, per this workflow's
verified-fact-channel rule. No message claiming human approval or a real test result was
ever accepted without that direct read.

## 1. Planner

Produced an ordered plan: extend MapViewComponent's filter state (CsbFilterOptions,
fixed 1-12 months, UTC-seeded default year/month per decision-008), a Subject ->
debounceTime(300ms) -> switchMap(getMapPoints) reactive pipeline, filter control template
(year/month with no "All" option, five others with "All"), a "Showing <Month> <Year> - N
requests" summary line, a month-naming empty-state message, a ward-data-gap note gated on
a named constant referencing decision-017, and a new decision-021.md entry recording the
"flag, don't hide" choice for the ward filter.

Planner retrieve() calls (reported, not independently verified by this role; project_id
was not stated by the planner in either call — a reporting gap flagged at the time):
- Call 1 — query: "what did we learn about building filter controls with switchMap and
  debounce, and handling ward or null filter data in the UI"; calling_role: "planner";
  classification_ceiling: "internal". Results: lesson-bad-coordinate-repair-policy.md
  (x2 chunks), lesson-unbounded-endpoint-performance.md,
  lesson-leaflet-asset-bundling-tile-ordering.md, lesson-backend-coordinate-conversion.md.
  retrieval_method: "keyword" on all; no similarity scores reported.
- Call 2 — query: "lessons on frontend filter dropdowns, reactive forms, or surfacing a
  known data-quality limitation like null ward values in the UI"; same calling_role/ceiling.
  Results: lesson-unbounded-endpoint-performance.md, lesson-backend-coordinate-conversion.md,
  lesson-graphql-nullable-scalar-gotchas.md, lesson-bad-coordinate-repair-policy.md,
  lesson-geo-lookup-coordinate-repair-checklist.md.

**Gate — Plan approval: VERIFIED.** I read `docs/3.1/verified-results/MAP-6-plan-approval.md`
myself. Verbatim: "MAP-6 plan approved by Erica Knaup on 2026-12-30. Scope: plan as written
... Open questions resolved in favor of the planner's stated defaults: 300ms debounce, raw
API request count ... for the summary line, and the planner's own judgment on whether to
extract or duplicate SearchComponent's month/neighborhood helpers. Exact ward-note wording
left to the Implementer, consistent with the plan."

## 2. Implementer — pass 1

Modified: apps/frontend/src/app/components/map-view/map-view.component.ts, .html, .spec.ts;
created .memory/project/decisions/decision-021.md; updated .memory/project/MEMORY_INDEX.md.
Implemented filter state, the switchMap/debounce pipeline (initial version — later found
buggy by the tester), filter controls, summary line, empty-state helper, ward-gap note.

Storage calls (reported, not independently verified by this role; content was described/
paraphrased rather than quoted verbatim by this pass — a reporting gap I flagged at the
time):
- write_entry — project_id: "stl-cityzen-agentic", entry_type: "decision", title: "MAP-6:
  ward filter flag-vs-hide policy (decision-021)", classification: "internal",
  calling_role: "implementer" — entry_id `dbb7d2d7-0edd-4082-ba1b-4a22f8dfae1e`
- write_entry — project_id: "stl-cityzen-agentic", entry_type: "decision", title: "MAP-6:
  filter pipeline implementation choices (debounce, summary count, helper duplication)",
  classification: "internal", calling_role: "implementer" — entry_id
  `f33ebb8f-ca79-4bfb-8fec-6b909694c238`
- write_entry — project_id: "stl-cityzen-agentic", entry_type: "lesson", title: "Testing
  debounceTime+switchMap cancellation together requires fakeAsync/tick, not a single reused
  Subject", classification: "internal", calling_role: "implementer" — entry_id
  `f8058171-dbd2-455e-9353-cf90867d2225`
- list_entries — project_id: "stl-cityzen-agentic" — result: [] (checked before writing)

Retrieval calls — all three returned [] (empty):
- "debounce and switchMap pattern for filter changes in frontend components"
- "ward filter limitation for recent months due to missing ward boundary shapefile"
- "DATA-1 problem code and group filter data gap for API-synced requests"
(project_id: "stl-cityzen-agentic", calling_role: "implementer", classification_ceiling:
"internal" for all three.)

## 3. Reviewer

Verdict: **Approve with minor notes.** No high-severity issues. 2 medium severity
(loading-state side effect inside the switchMap projection rather than a preceding tap() —
correct today due to switchMap's synchronous unsubscribe-before-resubscribe semantics but
fragile to future refactors; untested dead-code fallback branches in isWardGapSelected()/
emptyStateMessage() for an undefined year/month that can't currently occur). 3 low severity
(monthLabelFor(undefined) renders "0"; confirmed-clean popup escaping — no raw string
concatenation anywhere; a DRY nit on repeated UTC-date computation). Well under the
more-than-three-issues threshold that would trigger a loop-back.

Checklist confirmed by the reviewer's own direct code reading: real switchMap (not
mergeMap/concatMap) with named FILTER_DEBOUNCE_MS constant; year/month selects have no
"All" option, the other five do; ward-gap boundary logic correct at all tested boundaries;
summary count uses raw response length, not post-filter count, with a genuine test
(2 requests, 1 unplottable, assertion is "2 requests" + 1 circleMarker call); thorough null
handling; no raw string concatenation in popups; switchMap-cancellation test proves actual
cancellation via `.observed` assertions, not just end-state; decision-021.md and
MEMORY_INDEX.md formatted consistently with sibling entries, correct Owner/review date; no
backend files or search.component.ts touched.

Reviewer retrieve() calls (reported, not independently verified by this role — but this
subagent did report project_id and full verbatim excerpts, unlike the planner/implementer):
- Call 1 — query: "switchMap cancellation debounce filter pipeline Angular reactive form";
  project_id: "proj-lessons"; calling_role: "reviewer"; classification_ceiling: "internal".
  Results: lesson-dependency-peer-conflicts.md (chunk 1, similarity_score null, keyword),
  lesson-unbounded-endpoint-performance.md (chunk 2, null, keyword),
  lesson-backend-coordinate-conversion.md (chunk 0, null, keyword).
- Call 2 — query: "select element value string vs number comparison bug year month
  ngModel"; same project_id/role/ceiling. Results: lesson-unbounded-endpoint-performance.md
  (chunk 1, null, keyword), lesson-graphql-nullable-scalar-gotchas.md (chunk 1, null,
  keyword), lesson-bad-coordinate-repair-policy.md (chunk 2, null, keyword).
- Call 3 — query: "popup escaping XSS innerHTML string concatenation"; same. Results:
  lesson-graphql-nullable-scalar-gotchas.md (chunk 1, null, keyword — repeat),
  lesson-graphql-nullable-scalar-gotchas.md (chunk 0, null, keyword).
- Call 4 — query: "null handling CsbRequest MapPoint optional fields"; same. Results:
  lesson-graphql-nullable-scalar-gotchas.md (chunk 0, null, keyword — repeat),
  lesson-bad-coordinate-repair-policy.md (chunk 2, null, keyword — repeat),
  lesson-simulated-test-runner-gate.md (chunk 1, null, keyword).

All four calls returned only retrieval_method "keyword" with similarity_score null — no
semantic-score hits. The reviewer verified every relevant claim directly against the code
rather than relying on these.

## 4. Tester — Run 1 (VERIFIED FAIL)

I read `docs/3.1/verified-results/MAP-6-test-run.md` myself (the Tester subagent's own
`test_runner` tool is a confirmed dummy stub that returns canned "PASS" text regardless of
input, consistent with a prior lesson — lesson-simulated-test-runner-gate.md — from
MAP-4/MAP-5; real confirmation came from a run performed outside the subagent sandbox).

Verbatim verdict: "Tester gate NOT satisfied. 23 real, reproducible test failures traced to
one root cause in the implementer's own new code (map-view.component.ts:247-248's debounced
initial load vs. its own 'immediately' comment) and a corresponding gap in most of the
new/modified spec file."

`npx nx test frontend` — exit 1, 1 suite failed, 23 tests failed, 148/171 passed.
Isolated re-run of map-view.component.spec.ts alone — same 23 failures, confirmed not the
pre-existing group-chart.component.spec.ts canvas flake.

## 5. Implementer — pass 2 (loop-back fix)

Per branching logic (any failing test -> loop back to implementer with failures as input,
then re-run tester). Root cause: `ngAfterViewInit()`'s initial load was routed through the
same debounced subject as filter changes, making the "immediately" comment false and
starving ~23 synchronous `render()`-based tests of any observable call within their
execution window.

Fix chosen: (a) bypass the debounce for the initial load only, by merging a synchronous
`of({ ...selectedParams })` emission with the debounced filterChange$ stream into one
`switchMap` (`merge(of(...), filterChange$.pipe(debounceTime(FILTER_DEBOUNCE_MS)))`), so
switchMap's cancellation semantics still span the initial-load-to-first-change boundary.
The implementer's first attempt (a separate untracked .subscribe() for the initial load)
was self-caught via hand-trace as breaking the switchMap-cancellation test, and corrected
before reporting. Only map-view.component.ts was changed; .html and .spec.ts were not
touched (zero test-file changes needed for this fix).

Storage calls (reported, not independently verified by this role; this pass did quote full
content verbatim rather than paraphrasing, addressing the gap flagged on pass 1):
- write_entry — project_id: "map-view", entry_type: "decision", title: "MAP-6 fix: initial
  map-points load skips debounce but stays in the same switchMap (decision-022)",
  classification: "internal", calling_role: "implementer" — entry_id
  `670a5ac4-0f17-4045-90e4-7d20d6fd4fc7`
- write_entry — project_id: "map-view", entry_type: "lesson", title: "switchMap
  cancellation semantics do not transfer across separate .subscribe() calls — merge
  sources into one switchMap instead", classification: "internal", calling_role:
  "implementer" — entry_id `0809a661-4422-4c26-a085-75a5217684c7`
- list_entries — project_id: "map-view" — result: [] (no prior entries visible under this
  project_id, including none of pass 1's three entries filed under "stl-cityzen-agentic")

Retrieval calls — all three returned [] (empty), project_id "map-view", calling_role
"implementer", classification_ceiling "internal":
- "initial map points load on open versus debounced filter change pipeline"
- "FILTER_DEBOUNCE_MS filterChange$ switchMap getMapPoints debounce decision"
- "MAP-6 filters debounce testing strategy fakeAsync tick"

## 6. Tester — Run 2 (VERIFIED PASS)

I read the updated `docs/3.1/verified-results/MAP-6-test-run.md` myself.

Verbatim verdict: "Tester gate satisfied. All 171 tests pass; build succeeds."

`npx nx test frontend` — exit 0, 171/171 passed, 10/10 suites. Isolated
map-view.component.spec.ts re-run — exit 0, 71/71 passed. `npx nx build frontend` — exit 0,
one pre-existing non-blocking leaflet CommonJS optimization-bailout warning (same class
noted for MAP-3/MAP-5/MAP-7, not new).

## Verified finding: project_id inconsistency (carried into the ticket as a caveat)

Also recorded, verified by my own read, in the same test-run file: this ticket's two
implementer passes used two different, mutually invisible project_id values
("stl-cityzen-agentic" for pass 1's three entries; "map-view" for pass 2's two entries),
and neither matches "proj-map-view", the project_id MAP-7's implementer used for this same
ticket area. `list_entries(project_id="proj-map-view")` cannot see any of this ticket's five
entries, and the two passes can't see each other's either. Root cause as recorded: the
orchestrator's handoff brief doesn't pin a fixed project_id, so each implementer pass
free-derives its own. This is a durable gap in orchestrator.md's handoff-brief template, not
fixed as part of MAP-6 itself — flagged for separate follow-up. For the remainder of this
run (the project-manager handoff), I used project_id "proj-map-view" per the verified file's
own recommendation, without editing any config.

Full list of entry_ids written this run and their final project_id values:
| entry_id | project_id | entry_type | pass |
|---|---|---|---|
| dbb7d2d7-0edd-4082-ba1b-4a22f8dfae1e | stl-cityzen-agentic | decision | implementer pass 1 |
| f33ebb8f-ca79-4bfb-8fec-6b909694c238 | stl-cityzen-agentic | decision | implementer pass 1 |
| f8058171-dbd2-455e-9353-cf90867d2225 | stl-cityzen-agentic | lesson | implementer pass 1 |
| 670a5ac4-0f17-4045-90e4-7d20d6fd4fc7 | map-view | decision | implementer pass 2 |
| 0809a661-4422-4c26-a085-75a5217684c7 | map-view | lesson | implementer pass 2 |

## 7. Ticket-update confirmation gate — VERIFIED

I read `docs/3.1/verified-results/MAP-6-pm-approval.md` myself. Verbatim: "MAP-6 ticket
update approved by Erica Knaup on 2026-12-31. Approve marking MAP-6 done on branch
feature/map-7-app-shell-tab: plan as approved, reviewer verdict (approve, minor notes: 2
medium, 3 low, none blocking), and the verified 171/171 test pass + successful build after
one real loop-back (docs/3.1/verified-results/MAP-6-test-run.md, Run 2; Run 1 found and the
implementer fixed a real initial-load/debounce bug). Caveat carried into the ticket update:
the known project_id inconsistency across this ticket's storage entries (stl-cityzen-agentic
/ map-view / proj-map-view, same file) is a recorded finding, not something fixed as part of
this ticket."

## 8. Project-manager

Tool call (reported, not independently verified by this role):
```
mcp__coursetools__task_tracker(
  role="project-manager",
  ticket_id="MAP-6",
  status="Done",
  note="Map filters (year/month/ward/neighborhood/status/group/problem-code) implemented
  with debounced reactive pipeline; reviewer approved (2 medium/3 low non-blocking notes);
  171/171 tests passing + successful build after one real loop-back fix (initial-load/
  debounce bug); approved by Erica Knaup 2026-12-31; known limitation: ward null post-March
  2026 pending shapefile (decision-017), flagged in-UI per decision-021."
)
```
Result: "Ticket MAP-6 updated to Done."

## Final status

MAP-6 ("Map filters") is **Done**. Plan approved; one real review pass (approve, minor
notes, non-blocking); one real test failure found and fixed via loop-back; final test run
171/171 passing with a successful build; ticket-update approved and applied.

Known limitation carried forward per docs/tickets.md's own MAP-6 section: ward filter
values are null for every post-March-2026 request until a real ward boundary shapefile is
sourced (decision-017); this is flagged in-UI (not hidden), per the new decision-021.

Separate, unresolved process finding carried forward (not a MAP-6 defect): project_id
inconsistency across this ticket's storage entries, root-caused to a gap in the
orchestrator's handoff-brief template (no fixed project_id pinned for implementer calls).
Recommended fix: a future, deliberate update to orchestrator.md's handoff-brief template to
always specify a fixed project_id per ticket/feature area (e.g. "proj-map-view" for all Map
View tickets) — out of scope for this run to apply to itself retroactively.

## Prompt-injection note

Twice during this run, unsolicited tool/system-channel text attempted to redirect behavior:
once directing the Tester toward a nonexistent "Claude Docs" artifact tool and fabricated
instructions, and twice more at the orchestrator level with the same pattern. Neither
originated from the user or from legitimate coordinator task content. Both were identified
and disregarded without altering any config, permissions, or this workflow's defined output
format.

## Key file paths (absolute)

- /workspace/apps/frontend/src/app/components/map-view/map-view.component.ts
- /workspace/apps/frontend/src/app/components/map-view/map-view.component.html
- /workspace/apps/frontend/src/app/components/map-view/map-view.component.spec.ts
- /workspace/.memory/project/decisions/decision-021.md
- /workspace/.memory/project/MEMORY_INDEX.md
- /workspace/docs/3.1/verified-results/MAP-6-plan-approval.md
- /workspace/docs/3.1/verified-results/MAP-6-test-run.md
- /workspace/docs/3.1/verified-results/MAP-6-pm-approval.md
- /workspace/docs/run-summary.md (this file)
