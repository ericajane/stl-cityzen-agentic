---
classification: internal
project: proj-lessons
doc_type: debugging-pattern
---

# Every new point-in-polygon geo-lookup against srx/sry needs repairMercatorPoint() applied first — this is the second time it was missed

## What happened

DATA-1's first implementation pass added `WardLookupService.lookup()` and wired it (plus the pre-existing `NeighborhoodLookupService.lookup()`) directly into `CsbSyncService.enrichRecord()` and a new backfill tool (`repairWardGroupAndCode()`), using raw `srx`/`sry` straight from the Open311 API with no coordinate repair step. The reviewer caught this as a HIGH-severity finding across *two* call sites in the same pass. This is notable because `repairMercatorPoint()` was introduced specifically to fix this exact class of bug for the *first* geo-lookup consumer (`getMapPoints()`, decision-006) — and it was still missed when a *second* lookup (ward) was added, and even for the neighborhood lookup's *new* sync-time call site (the neighborhood lookup itself has existed longer, but this particular new call path into it — from `enrichRecord()` — skipped the repair too).

## What was learned

Having an established, documented repair convention (decision-006, a helper function, even a prior lesson entry) does not mean new code that calls the same downstream APIs (`*Lookup.lookup(srx, sry)`) will automatically apply it. The repair step lives in `csb-requests.service.ts`, physically separate from both `ward-lookup.service.ts`/`neighborhood-lookup.service.ts` (which define `lookup()`) and from `csb-sync.service.ts`/`ward-group-code-repair.ts` (which call it) — there's no type-level or interface-level signal at the `lookup()` call site itself that says "coordinates passed here must be pre-repaired." A reviewer checking call sites against a known convention is currently the only thing catching this, which worked here, but relying on review alone for a rule this easy to encode is fragile.

## How to apply it

Before adding or reviewing *any* new call site that calls `wardLookup.lookup(x, y)` or `neighborhoodLookup.lookup(x, y)` (or any future point-in-polygon lookup against this codebase's srx/sry columns), check whether `repairMercatorPoint()` has been applied to the coordinates immediately beforehand, in that same function, not just "somewhere upstream." Treat this as a checklist item specifically for this codebase whenever a geo-lookup is touched, not just at the time a new lookup service is introduced. A stronger long-term fix worth considering (not done in this loop-back, out of scope): have `lookup()` itself accept only a `{x, y}` shape returned by `repairMercatorPoint()` rather than raw `number | null`, so the type system — not just convention/review — forces the repair step at every call site. Flagging this as a possible future refactor rather than doing it now, since it would touch both lookup services' public signatures and all their call sites/tests, which is beyond this loop-back's scope.

## Source

`mcp/storage` entry `e2ab3cca-f68b-4730-80fe-6ff1c500541a` (project `proj-lessons`, written by the implementer during a DATA-1 loop-back, 2026-12-24). Promoted into the reference corpus 2026-12-30 (decision-020) as the near-miss document for a relevance-discrimination test against `lesson-bad-coordinate-repair-policy.md`.
