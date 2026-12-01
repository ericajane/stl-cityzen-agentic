# Decision 008 - Scope map-points responses to a single month

**Date:** 2026-11-30
**Review by:** 2027-02-28
**Status:** Active
**Owner:** Erica Knaup

**Decision:** `GET /api/csb-requests/map-points` always returns points for exactly one month. If `year` is omitted (or 0) it defaults to the current UTC year; if `month` is omitted (or 0) it defaults to the current UTC month. Each defaults independently (e.g. `?year=2025` returns the current month of 2025). The response shape (`MapPoint[]`) is unchanged.

**Rationale:** Confirmed by the developer (option (a) of MAP-1). Without a date scope, an unfiltered call returned every mappable row (152,472 of 152,610 in the local DB as of 2026-11-30) in a single JSON payload. The largest single month in the data is ~13k points, which canvas `circleMarker` rendering (decision-003) handles comfortably. UTC matches how `getMonthlyStats` already uses SQLite `'now'` and how `date_time_init` is stored.

**Alternatives rejected:** (b) a hard row limit with a `truncated` flag, which would silently show an arbitrary subset of points; (c) server-side clustering, which adds complexity the current data volume doesn't need. A row limit as an extra safety net was suggested but not adopted.

**Consequences:** The frontend map (MAP-6) should send year/month explicitly and show which month is displayed. If the local DB hasn't been synced in the current month, the default view will be empty, so the empty state needs to say so.

**Related:** decision-005 (map-points endpoint), decision-003 (canvas rendering). Session detail in `docs/feature-builder-log.md`.
