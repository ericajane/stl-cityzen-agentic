---
classification: internal
project: proj-lessons
doc_type: design-decision
---

# Keep coordinate conversion on one side of the stack

## What happened

The map view needed to convert Web Mercator (EPSG:3857) `srx`/`sry` values
into WGS84 `lat`/`lng` before Leaflet could plot them. Three options were on
the table: convert client-side with `proj4` in Angular, convert server-side
in a new `GET /api/csb-requests/map-points` endpoint, or split the work (the
backend validates/repairs bad values, the frontend does the actual
projection math). The backend-only option was chosen: a new endpoint
converts with `proj4` (already a root-level dependency) and returns
ready-to-use `{ lat, lng, ... }` points, so the frontend never touches
`proj4` at all.

## What was learned

The deciding factor wasn't performance or library availability — all three
options were technically workable. It was that this codebase already had an
established convention: the backend shapes and returns ready-to-consume
DTOs (`getMonthlyStats`, `getGroupStats`), and `neighborhood-lookup.service.ts`
already does a different State-Plane-to-Mercator conversion server-side. The
hybrid option in particular was rejected for a specific reason: it would have
split data-correctness logic (bad-coordinate handling, see the companion
lesson on repair policy) away from the projection math, so a future reader
fixing a bad-row bug would have had to reconcile two files in two layers
instead of one.

## How to apply it

When a new feature could plausibly put the same logic in either the backend
or the frontend, check whether the codebase already has a convention for
where that *kind* of logic lives before treating it as an open design
choice. "Which layer already owns similar responsibility" is often a
stronger tiebreaker than "which layer is technically capable," and it avoids
quietly introducing a second, inconsistent pattern that the next feature
will have to pick between.

## Source

`.memory/project/decisions/decision-005.md`, `docs/feature-builder-log.md`.
