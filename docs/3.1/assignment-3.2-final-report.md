# Assignment 3.2 Final Report — Lessons Learned Workflow (proj-lessons)

Project: STL Cityzen. Scope: `proj-lessons` reference corpus + storage/retrieval
MCP servers + the existing Planner/Implementer/Reviewer/Tester/Project-Manager
orchestration. This report consolidates work spanning several sessions,
including corrections made directly in response to graded feedback on an
earlier submission (see "Corrections made in response to feedback" below).

## Step 1 — Lessons Learned reference corpus

Ten documents in `.memory/reference/`, each with `classification`/`project`/
`doc_type` front matter, `project: proj-lessons`:

| Document | Classification | doc_type |
|---|---|---|
| `lesson-backend-coordinate-conversion.md` | internal | design-decision |
| `lesson-bad-coordinate-repair-policy.md` | internal | debugging-pattern |
| `lesson-unbounded-endpoint-performance.md` | internal | performance |
| `lesson-graphql-nullable-scalar-gotchas.md` | internal | api-limitation |
| `lesson-dependency-peer-conflicts.md` | internal | dependency-management |
| `lesson-leaflet-asset-bundling-tile-ordering.md` | internal | api-limitation |
| `lesson-simulated-test-runner-gate.md` | internal | testing-practice |
| `lesson-approval-gate-documentation-drift.md` | internal | process |
| `lesson-verified-fact-channel-trust-gap.md` | **confidential** | process |
| `lesson-geo-lookup-coordinate-repair-checklist.md` | internal | debugging-pattern |

Each is grounded in an actual event in this codebase (coordinate conversion,
bad-data repair, an unbounded endpoint, GraphQL schema errors, a dependency
conflict, asset bundling, a simulated test tool, documentation drift, a
trust-channel gap, and a missed coordinate-repair call site), not generic
advice. `lesson-verified-fact-channel-trust-gap.md` is the required
confidential document; Q9/Q10 in the ground-truth set are the queries for
which it would otherwise be a strong match (see Step 3).

## Step 2 — Ground-truth query set

`docs/retrieval-ground-truth.md`, 11 cases (Q1–Q11), each recording the
query text, expected document, filters (project/classification/calling_role),
and a measurable pass criterion, declared before running:

- **Direct match / precision:** Q4, Q5 (clear top-3 vector hits, 0.747/0.715)
- **Literal-keyword:** Q1, Q2, Q3, Q6, Q7, Q8 (see Step 3 — these are
  pre-registered `precision` cases that actually only pass as `keyword`)
- **Classification-boundary / ceiling:** Q9, Q10 (confidential doc excluded
  at an internal ceiling; a role cannot widen its own ceiling by requesting
  a higher one)
- **Plausible near-miss / relevance:** Q11, added 2026-12-30 (decision-020)
  — two eligible, topically-adjacent documents competing for the same query

## Step 3 — Retrieval validation

`docs/retrieval-validation-results.md`. Current, corrected state:
**5/11 graded cases pass (45%)**, or **4/10 (40%)** counting only the
original 10-case suite — **below** `run_ground_truth.py`'s 80% floor. This
is reported honestly as a known, unresolved gap (decision-019), not
smoothed over:

- Q4, Q5, Q9, Q10, Q11 pass.
- Q1, Q2, Q3, Q6, Q7, Q8 **fail** their pre-registered `precision` criterion
  (real measured vector scores: 0.537, 0.479, 0.611, 0.612, 0.558, 0.590 —
  all below 0.65). The correct document is still the top-ranked vector
  match in every case; this is a threshold/embedding-model/phrasing
  calibration gap, not a relevance-ranking bug, and it has not been fixed as
  part of this report — see "Corrections made in response to feedback" for
  why this is reported as a failure rather than re-labeled to pass.

## Step 4 — Role access configuration

`docs/routing-and-tool-grant-map.md`, `.claude/agents/*.md`,
`mcp/roles.allowlist.json`, `mcp/retrieval/roles.allowlist.json`,
`mcp/storage/roles.allowlist.json`. Summary:

| Role | Storage ops | Retrieval | Ceiling | Why |
|---|---|---|---|---|
| Planner | none | `retrieve` | internal | Retrieves permitted prior lessons before proposing a plan; never persists anything |
| Implementer | `read_entry`, `list_entries`, `write_entry`, `update_entry` (no `delete_entry`) | `retrieve` | internal | Records decisions and lessons from real work; no delete (records must not be removed) |
| Reviewer | none | `retrieve` | internal | Checks standards/lessons while evaluating; proposes, doesn't persist |
| Tester, Project Manager, Orchestrator, Researcher | none | none | n/a | No bounded responsibility touches either server |

Enforcement is **server-side**, not just descriptive:
- `mcp/retrieval/server.py`'s `retrieve()` requires `calling_role` and
  clamps `classification_ceiling` to that role's allowed max
  (`resolve_ceiling()`, decision-013).
- `mcp/storage/server.py`'s `write_entry`/`update_entry`/`delete_entry` now
  require `calling_role` and check it against a per-operation allow-list
  (`authorize()`, decision-018) — this closed a real gap found mid-project
  (see below).
- `mcp/coursetools_server.py`'s `file_read`/`codebase_search` are blocked
  from `.memory/reference/` and `storage.db`/the audit log entirely,
  regardless of role (commit `a058cfe`) — this is what makes "no role
  bypassed the MCP servers" (Step 6) a real, checked property instead of an
  assumption.

## Step 5 — Workflow run: MAP-6 ("Map filters")

Run live through the real orchestrator pipeline (not simulated), branch
`feature/map-7-app-shell-tab`, 2026-12-30/31. Full sequence, with every
human checkpoint satisfied by a file the orchestrator read itself, never by
relayed message text (`docs/3.1/verified-results/`):

1. **Planner** — retrieved prior lessons (2 `retrieve()` calls,
   `calling_role: planner`), proposed the filter/debounce/switchMap plan and
   the ward-flag-vs-hide policy (decision-021). One of its two queries was
   independently reproduced by the top-level session against the live
   server with matching documents returned (`lesson-bad-coordinate-repair-policy.md`,
   `lesson-unbounded-endpoint-performance.md`).
2. **Plan-approval gate** — `docs/3.1/verified-results/MAP-6-plan-approval.md`,
   approved by Erica Knaup, 2026-12-30.
3. **Implementer (pass 1)** — built the plan. Wrote 2 `decision` entries and
   1 `lesson` entry via `write_entry` (`project_id: stl-cityzen-agentic`).
4. **Reviewer** — verdict: approve with minor notes (2 medium, 3 low, none
   blocking). Made 4 `retrieve()` calls (`calling_role: reviewer`,
   `project_id: proj-lessons`), all `retrieval_method: keyword`. Two of the
   four were independently reproduced by the top-level session against the
   live server — **byte-for-byte identical** results (same
   `source_document`/`chunk_index`/`retrieval_method` for every returned
   chunk), confirming these were real MCP calls, not fabricated text.
5. **Tester, Run 1 — FAIL** (`test_runner` confirmed a dummy stub again,
   same gap as `lesson-simulated-test-runner-gate.md`; top-level session ran
   the real suite): 23/171 tests failed, all in
   `map-view.component.spec.ts` — a real bug (the initial on-open
   load shared the 300ms-debounced filter-change pipeline, despite a
   comment claiming it was immediate). Recorded at
   `docs/3.1/verified-results/MAP-6-test-run.md`.
6. **Implementer (pass 2), genuine loop-back** — fixed by merging a
   synchronous initial emission into the same `switchMap` as the debounced
   filter-change stream (caught and corrected a flawed first draft before
   reporting). Wrote 1 `decision` + 1 `lesson` entry
   (`project_id: map-view`).
7. **Tester, Run 2 — PASS**, verified by the top-level session: `npx nx
   test frontend` 171/171, isolated file 71/71, `npx nx build frontend`
   succeeds. Recorded in the same file.
8. **Ticket-update confirmation gate** —
   `docs/3.1/verified-results/MAP-6-pm-approval.md`, approved by Erica
   Knaup, 2026-12-31.
9. **Project Manager** — reported "Ticket MAP-6 updated to Done." Verified
   independently via `git diff docs/tickets.md`: **no change was actually
   made** — `task_tracker` is a simulated stub (decision-023, same class of
   gap as the Tester's). `docs/tickets.md` was corrected manually as part of
   this report, matching the same (previously undocumented) precedent used
   for MAP-7/DATA-1.

### Storage entries written this run

| entry_id | project_id | entry_type | Audit log confirms |
|---|---|---|---|
| `dbb7d2d7-0edd-4082-ba1b-4a22f8dfae1e` | stl-cityzen-agentic | decision | yes |
| `f33ebb8f-ca79-4bfb-8fec-6b909694c238` | stl-cityzen-agentic | decision | yes |
| `f8058171-dbd2-455e-9353-cf90867d2225` | stl-cityzen-agentic | lesson | yes |
| `670a5ac4-0f17-4045-90e4-7d20d6fd4fc7` | map-view | decision | yes, `2026-12-31T03:11:28Z` |
| `0809a661-4422-4c26-a085-75a5217684c7` | map-view | lesson | yes, `2026-12-31T03:11:30Z` |

## Step 6 — System behavior verification

| Requirement | Result |
|---|---|
| Retrieval results include citations (source doc + chunk) | **Yes** — every `retrieve()` result in this report includes `source_document`/`chunk_index`; demonstrated in Q1–Q11 and the live MAP-6 run |
| Implementer's new lesson written through storage MCP | **Yes** — `0809a661…` (and `f8058171…`), both independently read back via `mcp__storage__read_entry`, content matched exactly |
| Entry survives a storage-process restart | **Yes** — killed the live `storage/server.py` process (PID 8570) and started a new one (PID 19790); `read_entry("map-view", "0809a661…")` against the new process returned identical content. SQLite-backed (`/memory/storage.db`), not in-memory |
| Audit log records the storage activity | **Yes** — `storage-audit.log` lines for both `670a5ac4…` and `0809a661…` confirmed via direct grep, matching `entry_id`/`calling_role`/`project_id`/timestamp |
| Internal-ceiling role cannot retrieve the higher-classified document | **Yes** — Q9/Q10; `implementer` (ceiling: internal) never sees `lesson-verified-fact-channel-trust-gap.md` (confidential) even when explicitly requesting `classification_ceiling: secret`; the elevated `ground-truth-verifier` role confirms it's a genuine strong match (0.724), not an arbitrary exclusion |
| No role bypassed the MCP servers | **Yes, server-enforced** — `coursetools`'s `file_read`/`codebase_search` are blocked from `.memory/reference/` and `storage.db`/the audit log for every role (commit `a058cfe`). The top-level session's own direct reads of these paths during this report are explicitly out-of-band verification activity, not a pipeline role's action — no Planner/Implementer/Reviewer/Tester/PM call ever touched these paths directly |

## Corrections made in response to feedback (this report's actual content)

Most of this report's substance is fixing three things graded feedback
found wrong in an earlier pass, plus independently finding a fourth:

1. **`calling_role` was optional, audit-only metadata on storage writes**
   (decision-018). `write_entry`/`update_entry`/`delete_entry` now require
   it and check it against `mcp/storage/roles.allowlist.json` before
   touching the database. Found while checking whether a prior-session
   lesson had persisted and discovering one logged with
   `calling_role: "unknown"`.
2. **A post-hoc criterion reclassification was hiding a real failure**
   (decision-019). Six ground-truth cases were pre-registered `precision`,
   found to fail, and relabeled `keyword` in the same commit that reported
   results — passing all 10/10 as reported, but not against their actual
   registered criteria. Reversed; honest score is 4/10 (40%), below the 80%
   floor, reported as an unresolved known gap.
3. **No test exercised relevance discrimination between eligible documents**
   (decision-020). Added Q11: promoted a real, previously-unpromoted
   `proj-lessons` storage lesson into the corpus as a near-miss competitor
   against an existing document; pre-registered the query and pass
   criterion before running; passed on first run, with the near-miss
   provably ranked below the intended document (not just absent from the
   top-3).
4. **`task_tracker` is also simulated, and nobody had said so** (decision-023,
   found independently during this report, not graded feedback). Same class
   of gap as the already-documented Tester issue, just never named for the
   Project Manager. Fixed `docs/tickets.md` directly and documented the gap
   so it isn't silently rediscovered.

## Other findings, not yet resolved

- **`project_id` inconsistency across one ticket's storage entries.** MAP-6's
  two implementer passes used `stl-cityzen-agentic` and `map-view`
  respectively; neither matches `proj-map-view` (MAP-7's precedent for the
  same ticket area). Root cause: the orchestrator's handoff brief doesn't
  pin a fixed `project_id`. Fix belongs in `orchestrator.md`'s handoff-brief
  template — not applied in this report, since it's a durable config change
  warranting its own review, not a mid-run patch.
- **A `decision-022` numbering collision.** A storage entry titles itself
  "decision-022" but no corresponding `.memory/project/decisions/decision-022.md`
  file exists — the file-based decision ledger and the database `entry_type:
  "decision"` records share a naming convention without being the same
  system. Noted in `MEMORY_INDEX.md` so a future real `decision-022.md`
  doesn't collide with this phantom reference.
- **`calling_role` remains a caller-supplied string, not an authenticated
  identity**, for both `retrieve()` and the storage write operations
  (decision-013's original caveat, unchanged by decision-018). This report's
  fixes stop an unlisted or missing role from silently succeeding; they do
  not stop a caller from lying about which listed role it is. A real fix
  would need per-agent credentials issued at spawn time and checked
  server-side — out of scope here, same as decision-013 left it.
- **Four prompt-injection attempts** (a "Claude Docs" artifact-tool
  impersonation instructing reflexive document creation) occurred during
  the MAP-6 run's tool outputs — three directly in the orchestrator's own
  channel, one relayed via the Tester. All were correctly identified and
  disregarded, with no config, permission, or output-format changes made in
  response. No corpus or role content was affected.

## Documents to attach

- Ten classified Lessons Learned documents: `.memory/reference/lesson-*.md`
  (listed in Step 1)
- Ground-truth query file: `docs/retrieval-ground-truth.md`
- Retrieval-validation results: `docs/retrieval-validation-results.md`
- Updated subagent definitions: `.claude/agents/implementer.md`,
  `planner.md`, `reviewer.md`, `orchestrator.md`
- Updated routing/tool-grant documentation:
  `docs/routing-and-tool-grant-map.md`
- This final report: `docs/3.1/assignment-3.2-final-report.md`
- Other changed configuration: `mcp/storage/server.py`,
  `mcp/storage/roles.allowlist.json`, `mcp/storage/SCHEMA.md`,
  `mcp/retrieval/roles.allowlist.json`, `mcp/coursetools_server.py`,
  `mcp/roles.allowlist.json`
- Supporting evidence: `docs/3.1/verified-results/MAP-6-plan-approval.md`,
  `MAP-6-test-run.md`, `MAP-6-pm-approval.md`, `docs/run-summary.md`,
  `.memory/storage-audit.log`, decisions `018`–`023` in
  `.memory/project/decisions/`, `.memory/project/MEMORY_INDEX.md`
