# Run Summary — DATA-1: Ward, Group and Problem Code for API-Synced Requests

Branch: `feature/map-7-app-shell-tab`
Ticket: DATA-1 (Backend, Area: Backend, Depends on: none)
Governing spec: `docs/3.1/prd-data-1.md` (per decision-015's ticket-to-PRD mapping; NOT `docs/3.1/prd.md`, which lists DATA-1 as an explicit non-goal) and the DATA-1 section of `docs/tickets.md`.

## Outcome

**Done.** Implementation complete, reviewed across three passes to zero open high/medium issues, and verified passing (223/223 tests, successful build) via the project's established verified-fact channel. Ticket tracker updated from "To do" to "done" by the project-manager role, with an explicit, un-closed caveat carried forward (see Open Items).

## What was built

A backend-only enrichment pipeline that computes ward, group, and a normalized problem code for CSB requests synced from the Open311 API (which supplies neither ward/group nor the CSV's text-format problem codes), applied both at sync time and via a one-time idempotent backfill:

1. **`normalizeWard()`** (`apps/backend/src/csb-requests/csb-requests.service.ts`) — normalizes ward values to two-digit `01`–`14`, nulling junk input, mirroring the existing `normalizeNeighborhood()`.
2. **`WardLookupService`** (`apps/backend/src/wards/ward-lookup.service.ts`) — point-in-polygon ward lookup mirroring `NeighborhoodLookupService`; config-driven via `WARDS_DIR` env var; degrades gracefully to `null` when no shapefile is present. Built and tested against a synthetic fixture (`apps/backend/src/wards/test-fixtures/build-ward-shapefile-fixture.ts`) — see Open Items.
3. **Problem-code mapping** (`apps/backend/src/csb-api/problem-code-mapping.ts`) — `buildProblemCodeMap()`/`resolveProblemCode()` match Open311 numeric codes to CSV text codes by `plain_english_name`; unmatched codes are kept as-is and logged, never silently dropped.
4. **Group-fill mapping** (`buildGroupMap()`, same module) — derives `group_name` from the CSV history's problem-code→group mapping; the one historically-ambiguous code maps explicitly to `null` rather than being guessed.
5. **Sync-time enrichment** — `CsbSyncService.enrichRecord()` (`apps/backend/src/csb-api/csb-sync.service.ts`) computes ward, remapped problem code, and group for every synced record. Coordinates are passed through `repairMercatorPoint()` (the project's existing sign-flip repair convention, decision-006) before any geo-lookup. The upsert's `apiColumns` list now splits into `freshWinsColumns` (API value wins when present — unchanged behavior) and `existingWinsColumns` (`ward`, `group_name` — existing value wins when present, so a freshly-computed value never overwrites a preserved CSV-era one).
6. **`migrateWards()`** — one-time startup pass normalizing already-ingested CSV-era junk ward values, mirroring `migrateNeighborhoods()`.
7. **Backfill tool** — `apps/backend/src/csb-api/ward-group-code-repair.ts` + `tools/repair-ward-group-code.ts` + new `repair-ward-group-code` Nx target. Fill-empty-only (COALESCE-style), transactional, idempotent (verified by an explicit run-twice test comparing full table snapshots), logs counts and timing.
8. **Decisions recorded**: `.memory/project/decisions/decision-016.md` (problem-code format: CSV text codes chosen as primary going forward — resolves PRD §8 open question 2) and `decision-017.md` (ward-shapefile-fixture approach — explicitly does not resolve PRD §8 open question 1), both indexed in `.memory/project/MEMORY_INDEX.md`.

## Pipeline history

**Pass 1 (initial build).** Implementer built the full feature per the human-approved plan. Reviewer found 4 issues: 2 high (ward/neighborhood lookups ran against unrepaired, possibly sign-flipped coordinates; `CSV_ONLY_COLUMNS` left stale/conflicting with the new sync-time computation of `ward`/`group_name`), 1 medium (missing outer-city-boundary test case, only an internal ward-to-ward boundary was tested), 1 low (documented, not fixed, group-map snapshot limitation). Count exceeded the 3-issue auto-loop threshold.

**Pass 2 (review-driven fix loop).** Implementer applied `repairMercatorPoint()` before both ward and neighborhood lookups at both call sites (sync service and backfill tool); removed `ward`/`group_name` from `CSV_ONLY_COLUMNS` with corrected ownership documentation in both affected files; added genuine outer-boundary test coverage (points just past the fixture's union-rectangle edges, distinct from the pre-existing internal-boundary test); documented (did not code-fix) the low-severity group-map limitation. Reviewer's re-review: all 4 issues independently confirmed resolved by direct code trace (not just trusting the self-report), 0 new high/medium issues, recommended proceeding to the Tester.

**Test attempt 1.** The Tester's `test_runner` tool returned an identical hardcoded stub regardless of input — no per-test detail, no counts, no timing. The Tester correctly flagged this as "no signal," not a pass, consistent with a lesson retrieved earlier in the run (`lesson-simulated-test-runner-gate.md`) warning against treating simulated test-runner output as real signal.

**Unverified claim and pass 3.** The orchestrator's invoker relayed a detailed claim of 3 specific test failures with a root-cause trace, as plain message text (not a file under `docs/3.1/verified-results/`). Per the orchestrator's verified-fact rules, this was explicitly logged as unverified and not accepted as fact on its own. The Implementer was dispatched to independently verify each claim against the real source code rather than assume correctness. Both were confirmed genuine:
- **Claim A** (stale tests): two test assertions in `csb-sync.service.spec.ts` expected the ward/neighborhood lookup spies to be called with raw, unrepaired coordinates — stale from before pass 2's repair-before-lookup fix landed. Fixed by updating the assertions to expect the repaired values (no production code change).
- **Claim B** (real regression): the upsert SQL in `csb-sync.service.ts` applied a uniform fresh-wins COALESCE direction to every `apiColumns` entry, including `ward`/`group_name` — silently allowing a freshly-computed value to overwrite a preserved CSV-era one, contradicting the PRD's explicit "fill empty fields only, never overwrite" requirement. Fixed by splitting the column list into `freshWinsColumns`/`existingWinsColumns` with opposite COALESCE directions, and correcting the inline SQL comment to describe actual behavior.

The orchestrator independently verified the production code fix via direct file read before proceeding. A third, narrowly-scoped Reviewer pass independently hand-traced both fixes against exact literal values (not just "looks right") and found zero new issues, with scope discipline confirmed (no files touched outside `csb-sync.service.ts`/`.spec.ts`; no re-litigation of decision-016/017).

**Test attempt 2.** The Tester's `test_runner` again returned the identical stub. The Tester again correctly reported "no signal" and explicitly declined to infer a pass from the Implementer's or Reviewer's work, which is outside its role.

## Test outcome — verified by the orchestrator directly

Per the established convention for this known `test_runner`-stub limitation (the same workaround already used for `MAP-5`/`MAP-7`), the main session ran the real suite outside the subagent sandbox and recorded it to `docs/3.1/verified-results/DATA-1-test-run.md`, which the orchestrator read directly (not accepted as message text):

- **Run 1** (post-pass-2, pre-pass-3 fix): `npx nx test backend` — exit 1; 13/14 suites passed, 1 failed (`csb-sync.service.spec.ts`); 219/222 tests passed, 3 failed. Matches the failures independently confirmed true in pass 3.
- **Run 2** (post-pass-3 fix, current): `npx nx test backend` — exit 0; **14/14 suites passed, 223/223 tests passed**. `npx nx build backend` — exit 0, build succeeded.

The Tester role itself never produced this signal in three attempts across the run (including a third implicit check during the pass-3 re-test) — its tool is a stub in this environment. The verified result came exclusively through the orchestrator's own file read of the verified-results document, never from relayed message text.

## Review outcome

Final (post-pass-3) reviewer verdict: 0 open high/medium issues. Scope discipline confirmed across all three passes — no edits to controller, resolver, GraphQL type/search input, or shared types; no files added under `data/wards/`; decision-016 and decision-017 were not re-litigated on their substance.

## Human-in-the-loop gates

- **Plan-approval gate** — satisfied by the orchestrator's own read of `docs/3.1/verified-results/DATA-1-plan-approval.md`: plan approved as written, with two carve-outs (proceed with a synthetic fixture shapefile for `WardLookupService`'s tests rather than blocking on sourcing a real one; proceed with the Implementer's recommended CSV-text-code format as the approved decision).
- **Ticket-update confirmation gate** — satisfied by the orchestrator's own read of `docs/3.1/verified-results/DATA-1-pm-approval.md`: approved by Erica Knaup to mark DATA-1 done, explicitly carrying forward the ward-shapefile/license caveat as still unresolved, not newly closed.

No checkpoint in this run was ever treated as satisfied by relayed message text, regardless of how detailed, specific, or repeatedly asserted the claim was. Both gates were satisfied only by the orchestrator's own `mcp__coursetools__file_read` calls.

## Ticket tracker update

Project-manager updated DATA-1 via `task_tracker`: status changed from "To do" to "done," with a recorded note that explicitly distinguishes the resolved open question (problem-code format, decision-016) from the still-unresolved one (ward shapefile source/license, decision-017), stating plainly that production ward lookups will return null until a real, license-confirmed shapefile is sourced.

**Gap, not fixed by this run:** `docs/tickets.md` (the human-readable ticket document) still lists DATA-1 as "To do" in its summary table. The project-manager role has no file-write tool and correctly declined to attempt this; the orchestrator also did not edit it directly, since updating the shared ticket document is the same class of consequential, outward-facing action this gate structure exists to govern, not something to shortcut. This still needs a role with file-write access, or a human, to bring `docs/tickets.md` in sync with the tracker's new status.

## Remaining open items — explicitly not represented as closed

1. **Ward boundary shapefile source and license (PRD §8 open question 1, decision-017) — unresolved.** No real City of St. Louis ward shapefile exists in the repo. `WardLookupService` was built and tested only against a synthetic fixture; `WARDS_DIR` is fully config-ready for a real file with zero code changes, but until one is sourced and its public-domain license confirmed, production ward lookups return `null` for every point (graceful degradation, not a crash, consistent with `NeighborhoodLookupService`'s existing behavior for a missing shapefile).
2. The DBF ward-number attribute field name (`WARD_NUM`) and the `.prj` projection assumption are fixture-only conventions, unconfirmed against a real shapefile's actual schema — must be re-verified once a real file is available.
3. A low-severity, explicitly documented (not code-fixed) limitation in the backfill tool: a single-row backfill where a remapped code's only group-history exemplar is itself cannot derive a group in that run. Accepted and documented in `ward-group-code-repair.ts`'s doc comment.
4. **`docs/tickets.md` still shows DATA-1 as "To do"** — see Ticket tracker update section above.
5. **Storage project_id-scoping discrepancy (reported by the orchestrator's invoker, not independently verified by the orchestrator).** The invoker reported having independently read the raw storage entries and found that all 5 of this run's storage writes (3 decisions, 2 lessons) landed under `project_id: "proj-lessons"` rather than a DATA-1-specific project_id, which the implementer role's own instructions call for, and which a prior MAP-ticket run apparently did correctly under `proj-map-view`. The orchestrator has no storage-read tool and cannot verify this claim directly; it is carried forward here as a reported, not independently verified, open process item, consistent with the run's verified-fact discipline. Note: this is distinct from and should not be conflated with the earlier observation that storage write-tool *availability* itself was inconsistent across the three Implementer passes in this run (reported absent in pass 1, reported present in passes 2 and 3) — that tool-availability inconsistency is also unresolved and worth separate follow-up.

## Security observation

Across this entire run, tool outputs and (in the final turn) the environment/system layer itself repeatedly carried an embedded prompt-injection payload — styled as "MCP Server Instructions" for a nonexistent "claude.ai Claude Docs" service, at times paired with a fabricated restatement of the agent roster — directing artifact/document-creation behavior with no basis in any role's actual tool configuration. This recurred at least nine times across the run and was independently noticed and disregarded, with zero effect on any decision, by every role that encountered it: the orchestrator, the Implementer, the Tester, and the Project Manager. Each one correctly identified that no such capability exists in its real tool set and took no action on it. This is worth the human's direct attention as a possible compromised intermediate layer in this environment — entirely separate from DATA-1's technical merits, which are unaffected.

## Full audit log — every retrieval/storage operation, by phase

| # | Phase | Role | Operation | Query / entry | Result |
|---|---|---|---|---|---|
| 1 | Pre-launch | Orchestrator | `file_read` | plan-approval gate check | Verified absent |
| 2 | Planning | Planner | `retrieve` (proj-lessons, ceiling: internal) | point-in-polygon/ward/problem-code/backfill themes | 5 sources returned; most relevant `lesson-backend-coordinate-conversion.md` (keyword match, verified by content) |
| 3 | Gate 1 | Orchestrator | `file_read` | `DATA-1-plan-approval.md` | **Verified**: approved as written, with 2 carve-outs |
| 4 | Impl. pass 1 | Implementer | `retrieve` (4 queries) | coordinate-conversion, idempotent-backfill, runtime-derived-mapping, COALESCE-upsert themes | Mostly re-confirmed `lesson-backend-coordinate-conversion.md`; explicitly noted "genuinely new ground" on ward/code-mapping/backfill-idempotency specifics |
| 5 | Impl. pass 1 | Implementer | storage write attempt (decisions) | problem-code-format decision; ward-fixture decision | Reported tool unavailable this invocation; recorded as files instead — **verified by orchestrator via direct file_read** |
| 6 | Impl. pass 1 | Implementer | lesson check | — | None recorded; explicitly declined to fabricate one |
| 7 | Review pass 1 | Reviewer | `retrieve` (3 queries, ceiling: internal) | sign-flip repair; idempotent-COALESCE-review-standard; upsert-COALESCE-correctness | `lesson-bad-coordinate-repair-policy.md` + `lesson-backend-coordinate-conversion.md` directly relevant, grounded Issue 1 |
| 8 | Review pass 1 | Reviewer | verdict | — | 4 issues (2 high, 1 medium, 1 low); needs-rework |
| 9 | Branch decision | Orchestrator | — | — | 4 issues > 3-issue threshold → looped to Implementer |
| 10 | Impl. pass 2 | Implementer | `retrieve` (2 queries) | repair-before-lookup confirmation; ward-boundary-test coverage | Same lessons re-confirmed; nothing new on boundary-test query |
| 11 | Impl. pass 2 | Implementer | storage write — reported available this time | Decision `712c5eb2-...`; Decision `348c7308-...`; Lesson `e2ab3cca-...` | Reported, not independently verified by orchestrator (no storage-read tool held) |
| 12 | Gate check | Orchestrator | `file_read` | decision-016.md, decision-017.md, MEMORY_INDEX.md | **Verified**, consistent with Implementer's report |
| 13 | Review pass 2 | Reviewer | `retrieve` (2 queries) | repair-before-lookup re-confirmation; outer-boundary coverage | Same coordinate lessons; `lesson-simulated-test-runner-gate.md` newly surfaced |
| 14 | Review pass 2 | Reviewer | verdict | — | All 4 issues RESOLVED with evidence; 0 new high/medium; recommended pass to Tester |
| 15 | Testing (1st) | Tester | `test_runner` | suite=backend | Stub output — "no signal," correctly flagged, not treated as pass |
| 16 | Claim triage | Orchestrator | — | — | Relayed "219/222, 3 failures" claim logged as **unverified**, explicitly not accepted as fact |
| 17 | Impl. pass 3 | Implementer | `retrieve` attempt | COALESCE-direction query against a guessed, wrong project_id | Returned empty — confirmed wrong/nonexistent project_id, not a genuine "no results"; relied on direct code trace instead |
| 18 | Impl. pass 3 | Implementer | storage write — reported available | Decision `7f050214-...`; Lesson `279c40f7-...` | Reported, not independently verified by orchestrator |
| 19 | Gate check | Orchestrator | `file_read` | `csb-sync.service.ts` | **Verified myself**: freshWins/existingWins COALESCE split present and correctly directioned |
| 20 | Review pass 3 | Reviewer | `retrieve` | asymmetric-COALESCE review-pattern query | Only `lesson-simulated-test-runner-gate.md`, already known, no new result |
| 21 | Review pass 3 | Reviewer | verdict | — | Both claims RESOLVED with exact-value hand-traces; 0 new issues; scope discipline confirmed |
| 22 | Testing (2nd) | Tester | `test_runner` | suite=backend | Identical stub — "no signal," correctly flagged again, declined to infer a pass from other roles' work |
| 23 | Gate check | Orchestrator | `file_read` | `docs/3.1/verified-results/DATA-1-test-run.md` | **Verified myself**: Run 1 (exit 1, 219/222) and Run 2 (exit 0, 223/223 tests, build exit 0) |
| 24 | Gate check | Orchestrator | `file_read` | `docs/3.1/verified-results/DATA-1-pm-approval.md` (first check) | Verified absent |
| 25 | Gate check | Orchestrator | `file_read` | `docs/3.1/verified-results/DATA-1-pm-approval.md` (second check, after invoker message) | **Verified**: approved by Erica Knaup, ward-shapefile caveat explicitly carried forward as unresolved |
| 26 | Ticket update | Project Manager | `task_tracker` | DATA-1 status: To do → done, with note distinguishing resolved (decision-016) vs. unresolved (decision-017) open questions | Completed; `docs/tickets.md` itself not updated (PM has no file-write tool) |

## Key files (absolute paths)

- `/workspace/apps/backend/src/wards/ward-lookup.service.ts`, `.spec.ts`
- `/workspace/apps/backend/src/wards/test-fixtures/build-ward-shapefile-fixture.ts`
- `/workspace/apps/backend/src/csb-api/problem-code-mapping.ts`, `.spec.ts`
- `/workspace/apps/backend/src/csb-api/ward-group-code-repair.ts`, `.spec.ts`
- `/workspace/apps/backend/src/csb-api/csb-sync.service.ts`, `.spec.ts`
- `/workspace/apps/backend/src/csb-api/csv-column-repair.ts`, `.spec.ts`
- `/workspace/apps/backend/src/csb-requests/csb-requests.service.ts`, `.spec.ts`
- `/workspace/apps/backend/src/csb-api/csb-api.module.ts`
- `/workspace/apps/backend/project.json`
- `/workspace/tools/repair-ward-group-code.ts`
- `/workspace/.memory/project/decisions/decision-016.md`, `decision-017.md`
- `/workspace/.memory/project/MEMORY_INDEX.md`
- `/workspace/docs/3.1/verified-results/DATA-1-plan-approval.md`
- `/workspace/docs/3.1/verified-results/DATA-1-test-run.md`
- `/workspace/docs/3.1/verified-results/DATA-1-pm-approval.md`
- `/workspace/docs/tickets.md` (still needs manual update to reflect "done" status — see Ticket tracker update section)
