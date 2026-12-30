# Decision 017 - Ward lookup built and tested against a synthetic shapefile fixture; real production shapefile still unsourced

**Date:** 2026-12-23
**Review by:** 2027-03-23
**Status:** Active — open question NOT resolved
**Owner:** Erica Knaup

**Decision:** `WardLookupService`
(`apps/backend/src/wards/ward-lookup.service.ts`) was built and unit-tested
against a small, hand-constructed synthetic shapefile (two adjacent square
polygons, built in
`apps/backend/src/wards/test-fixtures/build-ward-shapefile-fixture.ts`), per
the human-approved carve-out on DATA-1's open question 1. No real City of
St. Louis ward boundary shapefile exists anywhere in this repo, and this
decision does **not** attempt to fetch, fabricate, or approximate one.

The production directory lookup (`WARDS_DIR` env var, defaulting to
`path.join(process.cwd(), 'data', 'wards')`, mirroring
`NEIGHBORHOODS_DIR`/`NeighborhoodLookupService`) is fully wired and
config-ready: dropping a real `Wards.shp`/`Wards.dbf` pair into that directory
(or pointing `WARDS_DIR` elsewhere) activates real ward lookups with **zero
code changes**. `data/wards/` was deliberately left empty/nonexistent — no
placeholder or fake shapefile was added there, consistent with CLAUDE.md's
public-domain-assets rule (you can't confirm a license for a file that
doesn't exist yet).

**This decision explicitly does NOT close DATA-1's open question 1.** The
real ward boundary source and its public-domain license must still be
confirmed before this ships to production with real ward coverage — until
then, `WardLookupService.onModuleInit()` will log its "shapefile not found"
warning and `lookup()` will return `null` for every point in any real
deployment, same graceful-degradation behavior as a missing neighborhoods
shapefile.

**Rationale:**
- Building and testing the point-in-polygon/projection logic doesn't require
  the real file — the raycast algorithm, DBF/SHP binary parsing, and
  State-Plane→Web-Mercator conversion are all independent of which specific
  polygons are loaded. A synthetic fixture with two known polygons exercises
  the same code paths (inside, outside, boundary-adjacent, missing
  coordinates, missing-shapefile degradation) that a real file would.
- Blocking all of DATA-1 on sourcing+licensing the real shapefile would have
  stalled the problem-code/group work (independent of ward lookup) and the
  sync-time wiring, for a question that isn't this ticket's to resolve
  unilaterally (it requires a human to confirm a license).

**Open item carried forward (unresolved):**
- Source and public-domain license confirmation for the real City of
  St. Louis 14-ward boundary shapefile — still needed before production
  ward coverage exists. Someone must locate the real file, confirm it is
  public domain per CLAUDE.md, and place it at the `WARDS_DIR` location (or
  point `WARDS_DIR` at wherever it lives).
- The DBF ward-number attribute field name (`WARD_NUM` in the fixture, see
  `WardLookupService.WARD_NUMBER_FIELD`) is a fixture-only convention and is
  **unconfirmed** against the real file's actual schema. Re-verify and update
  `WARD_NUMBER_FIELD` (and the `.prj`/projection assumption, currently
  copied from `Neighborhoods.prj`'s Missouri State Plane East NAD83 US-ft
  definition) once the real shapefile is available.

**Related:** decision-016 (the other DATA-1 decision from this ticket).
`docs/3.1/prd-data-1.md` §8 (open question 1). Mirrors
`NeighborhoodLookupService`'s existing graceful-degradation pattern for a
missing shapefile.
