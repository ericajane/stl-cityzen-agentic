# PRD: Ward, Group and Problem Code for API Data (DATA-1)

Last updated: 2026-12-23
Source ticket: `docs/tickets.md` (DATA-1)

## 1. Background

Since March 2026, all new CSB request data comes from the Open311 API rather
than the CSV exports the rest of the app was built against. The API has no
`ward` or `group` field, and it sends numeric problem codes (`740`) instead of
the CSV's text codes (`Weeds-Vacant Bldg`). As of 2026-12-01:

- About 89k requests from March 2026 onward have no `ward` or `group_name`, so
  ward/group filters and the group chart silently drop all recent data.
- About 35k recent requests (227 distinct codes) don't match any CSV problem
  code, so problem-code filters miss them too.
- Existing CSV `ward` values are themselves inconsistent (`01` vs `1`, plus
  junk like `10th`, `50`, `100`, `.`).

This PRD covers backend work only: computing ward, group and a normalized
problem code for API-synced requests, going forward and via backfill. It does
not touch the frontend.

## 2. Goals

- Every post-March-2026 request with usable coordinates gets a normalized
  two-digit ward (`01`–`14`), computed via point-in-polygon lookup against the
  current 14-ward boundary map.
- Every request gets a best-effort `group_name`, derived from its problem
  code via the existing CSV code→group mapping.
- API numeric problem codes are mapped to (or alongside) the CSV's text codes
  so a single problem-code filter works across both eras of data.
- New data is enriched at sync time; existing rows are backfilled.
- Same test-coverage and null-handling bar as the rest of the codebase.

## 3. Non-goals

- Any frontend change. MAP-6 (map filters) depends on this ticket but is
  tracked and built separately — this PRD doesn't specify UI behavior.
- Changing which ward map is used for `neighborhood` lookups — neighborhoods
  and wards remain distinct concepts (71 of 88 neighborhoods cross ward
  lines), so neighborhood cannot stand in for ward.
- Sync reliability improvements (tracked separately as SYNC-1).
- Historical re-derivation of CSV-era ward/group/problem-code values beyond
  the normalization described in §5 — those rows already have usable values
  from the CSV, just in an inconsistent format.

## 4. Dependency graph

DATA-1 has no dependencies. It unblocks the known limitation noted in MAP-6
(ward/group/problem-code filters currently miss API-synced data) but does not
depend on any Map View ticket.

## 5. Requirements

1. **Ward from coordinates.** Add a ward lookup service following the pattern
   of `apps/backend/src/neighborhoods/neighborhood-lookup.service.ts`: a
   point-in-polygon check against a ward boundary shapefile, with the
   directory path coming from configuration (no hardcoded paths, per
   `CLAUDE.md`). Use the current 14-ward map.
2. **Normalize ward values** to a two-digit code (`01`–`14`) wherever a ward
   value is stored or produced, turning unrecognized/junk values (`10th`,
   `50`, `100`, `.`) into null, following the pattern of
   `normalizeNeighborhood()`.
3. **Problem-code mapping.** Build a mapping between Open311 numeric codes and
   CSV text codes by matching on `plain_english_name`. Names that don't match
   anything stay as-is and are logged (not silently dropped). Which format is
   stored going forward is an open question — see §8.
4. **Group from problem code.** Reuse the CSV history's problem-code→group
   mapping (317 of 318 codes map to exactly one group) to fill `group_name`
   for rows missing it. The one ambiguous code is left null rather than
   guessed.
5. **Apply during sync.** Extend `CsbSyncService.enrichRecord()` to compute
   ward, group and the normalized problem code for every newly synced record,
   so new data arrives complete rather than needing a later backfill pass.
6. **Backfill existing rows.** Following the pattern of
   `tools/repair-csv-columns.ts` and
   `apps/backend/src/csb-api/csv-column-repair.ts`:
   - fill empty fields only (`COALESCE`-style — never overwrite an existing
     value);
   - idempotent — safe to run more than once with no double-counting or
     duplicate work;
   - log counts of rows affected and the time taken;
   - run as an Nx target, not a one-off script.

## 6. Cross-cutting requirements

Per `CLAUDE.md` and `.memory/knowledge/coding-standards.md`:

- Unit tests colocated with source (`foo.ts` → `foo.spec.ts`, decision-007),
  covering at minimum:
  - ward lookup for points inside, outside, and on the city boundary;
  - null/missing coordinates;
  - ward normalization, including junk values;
  - problem-code mapping, including codes with no match;
  - group filling, including the one ambiguous code;
  - backfill idempotency (running it twice produces the same result as once).
- Explicit null handling — coordinates, ward, group and problem code can all
  be null or unmatched; none of that should surface as the literal string
  "null" or cause an unhandled exception downstream.
- The ward boundary shapefile must be public domain (`CLAUDE.md`); its
  license is confirmed before it's added to `data/` (see open questions).
- No hardcoded paths or URLs — the shapefile directory is configuration-driven.
- Any file that modifies data (the backfill tool) logs what it changed and
  when.
- Error messages are descriptive and include context (e.g. which record,
  which code, failed to map/lookup and why).
- Work happens on a branch off `main`; never commit directly to `main`.
- Significant decisions (problem-code storage format chosen, shapefile
  source) get recorded in `.memory/project/decisions/` and indexed in
  `MEMORY_INDEX.md`.

## 7. Acceptance criteria (feature-level)

- DATA-1's "Done when" criteria in `docs/tickets.md` are met:
  - every post-March request with coordinates has a normalized two-digit
    ward;
  - ward, group and problem-code filters return API-synced requests across
    search, map-points, and the group chart;
  - the unit tests listed in §6 above pass;
  - the problem-code format decision is recorded in
    `.memory/project/decisions/`.
- Existing backend tests continue to pass (no regression to CSV-era
  ward/group/problem-code behavior).
- The backfill tool can be run against the current database without
  duplicating or corrupting already-populated fields.

## 8. Open questions (carried from `docs/tickets.md`)

1. **Ward boundary source and license.** Must confirm the City of St. Louis
   ward boundary file is public domain before adding it to `data/`.
2. **Which problem-code format to store** going forward: CSV text codes
   (keeps existing filters/history working unmodified), Open311 numeric codes
   (matches the current source of truth), or both. This also determines what
   MAP-6's problem-code filter will need to send/expect once built.

## 9. References

- `docs/tickets.md` — full ticket detail (Why/Work/Done when/Open questions)
  this PRD is distilled from.
- `docs/3.1/prd.md` — Map View Feature PRD (MAP-3–MAP-8); §3 there lists this
  ticket as an explicit non-goal, and MAP-6's known limitation depends on this
  PRD being implemented.
- `apps/backend/src/neighborhoods/neighborhood-lookup.service.ts` — existing
  point-in-polygon lookup pattern this ticket's ward lookup follows.
- `tools/repair-csv-columns.ts`, `apps/backend/src/csb-api/csv-column-repair.ts`
  — existing backfill pattern (fill-empty-only, idempotent, logged, Nx
  target).
