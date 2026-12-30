---
classification: internal
project: proj-lessons
doc_type: performance
---

# An endpoint with no date scope returned 152,472 rows in one call

## What happened

Before `GET /api/csb-requests/map-points` had any date filtering, an
unfiltered call returned every mappable row in the local database — 152,472
out of 152,610 rows as of 2026-11-30 — in a single JSON payload. This only
surfaced because someone actually called the endpoint without parameters
while building the map view; nothing in the design phase had flagged it as a
risk.

## What was learned

The fix wasn't a row limit or pagination bolted on after the fact — both
were considered and rejected. A hard row limit with a `truncated` flag would
silently show an arbitrary subset of points on a map, which is worse than an
obviously-scoped view: a user looking at a truncated map has no way to know
it's incomplete. Server-side clustering was rejected as complexity the
actual data volume didn't need (the largest single month was ~13k points,
which canvas `circleMarker` rendering handles comfortably). Scoping the
endpoint to exactly one month, with independently-defaulted year/month
(UTC, matching how `getMonthlyStats` already uses SQLite `'now'`), fixed the
unbounded-response problem at its source instead of papering over the
symptom with a limit.

## How to apply it

For any endpoint whose result size depends on how much data exists rather
than on what was explicitly requested, check the real row count against
unfiltered parameters before calling the design done — "no explicit filter"
and "safe default scope" are not the same thing, and the gap between them
only shows up once there's enough production-like data to expose it. When
deciding how to bound a response, prefer fixing the scope so that silently
incomplete results become impossible, over adding a cap that trades an
unbounded response for a plausible-looking but incomplete one.

## Source

`.memory/project/decisions/decision-008.md`, `docs/feature-builder-log.md`.
