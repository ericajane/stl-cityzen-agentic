# Run summary: MAP-5 (MapViewComponent)

Status: DONE. Ticket MAP-5 marked Done in the tracker. Nothing committed or pushed.

## What was built
Three new files in apps/frontend/src/app/components/map-view/ (no existing files changed):
- map-view.component.ts
- map-view.component.html
- map-view.component.spec.ts

Standalone component: Leaflet canvas circleMarker points in one layer group, USGS tile URL and attribution from environment, DOM/textContent popups with "Unknown ..." fallbacks, UTC en-US date formatting, loading/empty/error states (state is a signal), map.remove() on destroy, role="region" on the map container, one persistent role="status" live region whose text changes by state.

## Verified by the orchestrator (read from docs/3.1/verified-results/)
- Plan approval: map-5-plan-approval.md.
- Round-2 decision (fix two accessibility findings, defer the rest): MAP-5-round2-decision.md.
- Tests and build, Run 2 (2026-12-10, after the accessibility fixes), MAP-5-test-run.md:
  - npx nx test frontend: exit 0, 10/10 suites, 147/147 tests.
  - map-view spec: exit 0, 49/49; also 49/49 with TZ=America/Chicago.
  - npx nx build frontend: exit 0.
  - No NG0100 output; no http/https literals in non-spec map-view files.
  - Run 1 (2026-12-09, before the fixes: 143/143 and 45/45) is superseded.
- Project-manager approval to mark done: MAP-5-pm-approval.md (Erica Knaup, 2026-12-10).

## Reported, not independently verified by this role
- Reviewer outcomes: round 1 had 6 issues (fixed); round 2 had 6 issues (0 high); round 3 (accessibility fixes) had 2 low issues, 0 high, both fixes judged correct.
- The sandboxed tester only ever returned dummy placeholder PASS lines; none of its output was counted.
- Implementer descriptions of its changes.

## Review findings and resolution
- Round 1 (6): mock robustness, re-entrant detectChanges, unguarded map creation, missing-container test, local-timezone date, accessibility: fixed.
- Round 2 (6): container role and persistent live region fixed; NG0100 and timezone concerns covered by the verified test runs; "current month" wording and defensive-branch tests deferred by human decision.
- Round 3 (2 low): deferred (below).

## Ticket tracker result
Project-manager: "Ticket MAP-5 updated to Done." No error. Note stored with the deferred items. docs/tickets.md not edited (top-level session handles it and the stale MAP-3 row).

## Open items / deferred
1. "Current month" wording in messages: MAP-6.
2. Tests for the three defensive branches (null array entry, remove() throwing in releaseMap, showPoints after release): follow-up ticket.
3. Manual screen-reader check of the loading-to-error transition: could go in MAP-8.
4. Duplicated status/overlay message strings with no tying test: follow-up.
5. Suggested follow-up: apps/frontend/project.json appears to lack production fileReplacements.
6. docs/tickets.md still shows MAP-5 (and MAP-3) as "To do"; to be updated by the top-level session.
