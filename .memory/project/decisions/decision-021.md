# Decision 021 - MAP-6 ward filter: flag, don't hide

**Date:** 2026-12-30
**Review by:** 2027-03-30
**Status:** Active
**Owner:** Erica Knaup

**Decision:** The ward filter in `MapViewComponent` (MAP-6) stays visible and
usable for every month, including months affected by the known ward-data gap.
Rather than hiding or disabling the ward control for recent months, the
component shows a persistent, non-blocking note near the filter bar (not a
modal) whenever the selected year/month falls on or after a named constant,
`WARD_DATA_GAP_START = { year: 2026, month: 3 }`
(`apps/frontend/src/app/components/map-view/map-view.component.ts`):

> "Ward data is unavailable for requests from March 2026 onward until a ward
> boundary map is in place. Filtering by ward only reliably covers requests
> before March 2026."

The note is implemented as a template `@if` block
(`isWardGapSelected()`/`isWardDataGapMonth()`) gated on `WARD_DATA_GAP_START`,
so it automatically clears once a real ward boundary shapefile is sourced and
`WARD_DATA_GAP_START` is removed or updated — no filter-hiding logic needs to
be unwound later.

Group and problem-code filters get no equivalent note: DATA-1
(decision-016) already resolved those two gaps for API-synced requests going
forward (numeric codes resolved to CSV text codes by `plain_english_name`,
with unmatched codes kept and logged; group filled from the problem-code
mapping). Only ward remains unresolved, per decision-017's open item — no
real production ward boundary shapefile has been sourced/licensed yet, so
`WardLookupService.lookup()` returns `null` for every point in a real
deployment today.

**Rationale:**
- PRD §7 (`docs/3.1/prd.md`) requires known limitations to be "surfaced in
  the UI or explicitly documented, not silently wrong." Hiding the ward
  filter entirely would make it look like ward filtering was never a planned
  feature, rather than a known, temporary gap; disabling it would deny users
  a control that still works correctly for pre-March-2026 data. Flagging
  keeps the filter honest and functional for the months it already covers
  well, while being explicit about where it falls short.
- A modal would interrupt every session near the cutoff and add dismissal
  state to manage; a persistent inline note next to the filter bar is
  visible without blocking map interaction.
- Scoping the note to `WARD_DATA_GAP_START` (rather than a static "recent
  data" phrase) keeps the limitation statement falsifiable and precisely
  tied to the same cutoff date DATA-1 documented, and makes the note trivial
  to retire later (delete the constant and its one usage) once decision-017's
  open item is closed.

**Alternatives rejected:**
- Hide the ward filter for all months — rejected, loses a working filter for
  the majority of historical (pre-March-2026) data.
- Disable (gray out) the ward filter unconditionally — rejected for the same
  reason; it's not broken for older months.
- A blocking modal/dialog on tab open — rejected as more disruptive than the
  PRD's "surfaced, not silently wrong" bar requires.

**Consequences:** Once a real ward boundary shapefile is sourced and
licensed (closing decision-017's open item), `WARD_DATA_GAP_START` should be
removed (or the note deleted) rather than left showing a note about a gap
that no longer exists.

**Related:** decision-017 (ward lookup built against a synthetic fixture
only; real shapefile source/license still unconfirmed), decision-016 (DATA-1
problem-code format, which is why group/problem-code need no equivalent
note), `docs/3.1/prd.md` §7 (acceptance criteria: known limitations must be
surfaced, not silently wrong).
