# Project Memory Index

Last updated: 2026-12-31

## Active entries

- `decisions/decision-001.md` — Records the decision to introduce a custom lenient `DateTime` GraphQL scalar for five nullable date fields on `CsbRequestType`, replacing plain `String` typing. Recorded 09-07-2026.
 Review by 12-26-2026.

- `decisions/decision-002.md` — Records the decision to organize test files in a separate `/tests` directory rather than alongside source files. Recorded 2026-09-27.
 Review by 12-26-2026. Superseded by decision-007.

- `decisions/decision-003.md` — Records the decision to use Leaflet (canvas-rendered `circleMarker`, no default marker PNGs) as the map view library. Recorded 2026-10-06.
 Review by 2027-01-04.

- `decisions/decision-004.md` — Records the decision to use public-domain USGS National Map basemap tiles (URL from config) for the map view instead of OpenStreetMap. Recorded 2026-10-06.
 Review by 2027-01-04.

- `decisions/decision-005.md` — Records the decision to convert srx/sry (Web Mercator) to WGS84 lat/lng on the backend, via a new `GET /api/csb-requests/map-points` endpoint, rather than client-side or hybrid. Recorded 2026-10-07.
 Review by 2027-01-05.

- `decisions/decision-006.md` — Records the bad-coordinate handling policy for map points: repair the 162 sign-flipped srx rows, drop the 34 true 0/0 rows (and null/null rows). Recorded 2026-10-07.
 Review by 2027-01-05.

- `decisions/decision-007.md` — Records the decision to colocate test files with source, matching the codebase's actual 100%-colocated convention; supersedes decision-002. Recorded 2026-10-07.
 Review by 2027-01-05.

- `decisions/decision-008.md` — Records the decision to scope `map-points` responses to one month, with missing year/month defaulting to the current UTC year/month (MAP-1, option (a)). Recorded 2026-11-30.
 Review by 2027-02-28.

- `decisions/decision-009.md` — Records the confirmed USGS tile URL template (`USGSTopo`, `{z}/{y}/{x}` ordering) for the map view, resolving MAP-3's open question. Recorded 2026-12-08.
 Review by 2027-03-08.

- `decisions/decision-010.md` — Records the orchestrator verified-fact channel: facts are "verified" only when the orchestrator reads them itself from `docs/3.1/verified-results/`, never from relayed message text. Resolves Run 002's "no clean channel" finding. Recorded 2026-12-09.
 Review by 2027-03-09.

- `decisions/decision-011.md` — Records two review fixes: approval gates made explicit in the diagram/routing map (not just orchestrator prose), and the planner/implementer contract fixed so the implementer consumes the Markdown plan directly instead of fetching a never-written stored entry. Recorded 2026-12-17.
 Review by 2027-03-17.

- `decisions/decision-012.md` — Records a per-role storage/retrieval access review: Planner gains retrieval-only access (ceiling internal) to retrieve prior lessons before planning; Implementer gains a `"lesson"` entry type alongside its existing `"decision"` entries; Reviewer gains retrieval-only access to check standards/lessons while evaluating. Tester/PM/orchestrator/researcher keep none. Notes that ceiling enforcement is a declared convention, not a server-verified control. Recorded 2026-12-20.
 Review by 2027-03-20.

- `decisions/decision-013.md` — Records closing decision-012's ceiling-enforcement gap: `mcp/retrieval/server.py`'s `retrieve` now requires `calling_role` and clamps `classification_ceiling` to that role's max via `mcp/retrieval/roles.allowlist.json`, mirroring `coursetools`'s own role allow-list. Notes `calling_role` is caller-supplied text, not an authenticated identity — spoofable in principle. Recorded 2026-12-20.
 Review by 2027-03-20.

- `decisions/decision-014.md` — Records that the orchestrator's two human-in-the-loop checkpoints (plan approval, ticket-update confirmation) are satisfied only via the orchestrator reading `docs/3.1/verified-results/<TICKET-ID>-{plan,pm}-approval.md` itself, extending decision-010's verified-fact channel to checkpoints; no checkpoint is satisfied by relayed message text. Recorded 2026-12-22.
 Review by 2027-03-22.

- `decisions/decision-015.md` — Records generalizing the orchestrator's
 scope beyond the Map View PRD: added `docs/3.1/prd-data-1.md` for DATA-1 and
 an explicit ticket-to-PRD mapping (with a documented fallback) in
 `orchestrator.md`, since `docs/3.1/prd.md` lists DATA-1 as a non-goal.
 Recorded 2026-12-23.
 Review by 2027-03-23.

- `decisions/decision-016.md` — Records DATA-1's problem-code storage format
 decision (resolves PRD open question 2): CSV text codes are the primary
 format going forward; `CsbSyncService.enrichRecord()` resolves Open311
 numeric codes to their CSV equivalent by `plain_english_name`, keeping and
 logging unmatched numeric codes rather than dropping them. Recorded
 2026-12-23.
 Review by 2027-03-23.

- `decisions/decision-017.md` — Records DATA-1's ward-shapefile-fixture
 approach: no real ward boundary shapefile exists yet (source/license still
 unconfirmed, PRD open question 1 NOT resolved); `WardLookupService` was
 built and unit-tested against a synthetic fixture
 (`apps/backend/src/wards/test-fixtures/`), with `data/wards/` left empty and
 `WARDS_DIR` fully config-ready for the real file with zero code changes.
 Recorded 2026-12-23.
 Review by 2027-03-23.

- `decisions/decision-018.md` — Records server-side role-to-operation
 enforcement for storage writes: `write_entry`/`update_entry`/`delete_entry`
 now require a non-empty `calling_role` and check it against
 `mcp/storage/roles.allowlist.json` via a new `authorize()` function,
 closing the gap decision-013 scoped out of its own retrieval-ceiling fix.
 Prompted by finding a `calling_role: "unknown"` entry in `proj-lessons`
 while checking memory persistence. Recorded 2026-12-29.
 Review by 2027-03-29.

- `decisions/decision-019.md` — Reverses a post-hoc `Kind` reclassification
 in the retrieval ground-truth suite (Q1/Q2/Q3/Q6/Q7/Q8 were pre-registered
 `precision`, then relabeled `keyword` after failing, in the same commit
 that reported results). Restores the original criterion; six cases now
 score FAIL with real measured scores (all below 0.65, correct doc still
 top-ranked); honest suite pass rate is 4/10 (40%), below the 80% gate.
 Prompted by assignment feedback asking for pre-evaluation criteria and no
 post-hoc reclassification. Recorded 2026-12-30. Review by 2027-03-30.

- `decisions/decision-020.md` — Adds Q11, a pre-registered `relevance`-kind
 near-miss test to the retrieval ground truth: promotes the real
 `proj-lessons` storage entry `e2ab3cca` into `.memory/reference/` as
 `lesson-geo-lookup-coordinate-repair-checklist.md` to compete against the
 existing `lesson-bad-coordinate-repair-policy.md` (both eligible under
 identical filters). Query/expected-outcome/criterion declared before
 running; passed on first run. Recorded 2026-12-30. Review by 2027-03-30.

- `decisions/decision-021.md` — Records MAP-6's ward-filter policy: flag,
 don't hide. The ward filter stays visible and usable for every month; a
 persistent, non-blocking note (gated by the named constant
 `WARD_DATA_GAP_START = { year: 2026, month: 3 }`) appears near the filter
 bar for months on or after the cutoff, per decision-017's unresolved open
 item and PRD §7's "surfaced, not silently wrong" requirement. Group and
 problem-code filters get no equivalent note since DATA-1/decision-016
 already resolved those gaps. Recorded 2026-12-30. Review by 2027-03-30.

- `decisions/decision-023.md` — Names the `task_tracker` simulation gap
 (returns a canned string, never writes `docs/tickets.md`) as the same
 class of problem `lesson-simulated-test-runner-gate.md` already documented
 for the Tester/`test_runner`, just never previously named for the Project
 Manager. `docs/tickets.md` MAP-6 row/section manually corrected to Done as
 part of this decision (task_tracker's own report did not do this).
 Recorded 2026-12-31. Review by 2027-03-31.

 Note (not a separate decision): the storage entry
 `670a5ac4-0f17-4045-90e4-7d20d6fd4fc7` (project_id `map-view`) titles
 itself "decision-022" but no `.memory/project/decisions/decision-022.md`
 file was ever created and it is not indexed here — a numbering collision
 between the file-based decision ledger and the separate `write_entry`
 `entry_type: "decision"` records in storage.db, which share a naming
 convention but are not the same system. Flagging so a future real
 `decision-022.md` isn't created without noticing the number already
 appears elsewhere.

- `../knowledge/coding-standards.md` — Coding standards
 for this project. Human-maintained, read-only.
 Last reviewed 2026-09-27.

## Archived entries

(none yet)

## Pruning schedule

- Workflow-scoped entries: archived when the branch
 merges to main
- Project-scoped entries: reviewed every 90 days

## Ownership

- Every decision entry must record an `Owner` — the
 developer accountable for the decision, to be
 consulted before it is reversed or superseded.
