# DATA-1 test and build run

Run by: top-level Claude Code session, branch `feature/map-7-app-shell-tab`.
This file exists because the Tester role's `test_runner` tool returns a
hardcoded stub in this environment (confirmed across three separate
invocations in this run) and cannot produce a real pass/fail signal. Per the
project's established workaround for this known gap, the main session ran
the real suite directly, outside the subagent sandbox.

## Run 2 — 2026-12-24, after the Implementer's pass-3 fix (current)

| Command | Exit | Result |
|---|---|---|
| `npx nx test backend` | 0 | 14 suites passed / 14; 223 tests passed / 223 |
| `npx nx build backend` | 0 | Build succeeded (webpack compiled successfully, `types` dependency built first) |

**Verdict: Tester gate satisfied.** All 223 tests pass; build succeeds.

This run includes the fixes for both issues raised against Run 1 below:
`csb-sync.service.ts`'s upsert now splits `apiColumns` into
`freshWinsColumns` (API value wins when present, as before) and
`existingWinsColumns` (`ward`, `group_name` — existing value wins when
present, i.e. a freshly-computed value no longer overwrites a preserved
CSV-era one), and the two stale assertions in `csb-sync.service.spec.ts`
were updated to expect the repaired (sign-corrected) coordinate passed to
`wardLookup.lookup`/`neighborhoodLookup.lookup`, matching the sibling test
that already asserted this correctly.

## Run 1 — 2026-12-24, after the Implementer's pass-2 "repair-before-lookup" fix (superseded)

| Command | Exit | Result |
|---|---|---|
| `npx nx test backend` | 1 | 1 suite failed (`csb-sync.service.spec.ts`), 13 passed; 3 tests failed, 219 passed / 222 |

**Real failures, not a tooling gap** — traced directly against the diff:

1. `sets neighborhood from lookup when srx/sry are present` (pre-existing
   test) and `computes ward from coordinates when present` (new) both
   asserted the lookup spy was called with the raw, unrepaired coordinate
   (`916000`), but `enrichRecord()` now runs both lookups through
   `repairMercatorPoint()` first, so they were actually called with
   `-916000`. A sibling test in the same file already correctly expected the
   repaired value — these two assertions simply weren't updated after the
   repair-before-lookup fix was added.
2. `does not overwrite a pre-existing CSV-era ward/group_name when
   re-syncing` — a genuine production bug. The upsert SQL applied
   `COALESCE(excluded.col, csb_requests.col)` (fresh value wins when
   present) uniformly across every column in `apiColumns`, including `ward`
   and `group_name`. Those two were moved into that set by this ticket
   specifically so a freshly-computed value would *not* clobber an existing
   one (fill-empty-only, per the PRD's backfill requirement) — the uniform
   direction meant a pre-existing `ward: '06'` was silently overwritten by a
   freshly-computed `'12'` on re-sync, confirmed by the test's failure.

**Run 1 verdict (superseded by Run 2 above):** tester gate unsatisfied — one
stale-test issue and one real COALESCE-direction bug, both in
`csb-sync.service.ts`/`.spec.ts`. Looped back to the implementer; see Run 2
for the post-fix result.
