# Decision 016 - Store CSV text codes as the primary problem-code format going forward

**Date:** 2026-12-23
**Review by:** 2027-03-23
**Status:** Active
**Owner:** Erica Knaup

**Decision:** Going forward, `csb_requests.problem_code` is stored in the CSV
text-code format (e.g. `Weeds-Vacant Bldg`), not the Open311 API's numeric
format (e.g. `740`). `CsbSyncService.enrichRecord()` resolves each incoming
numeric code to its CSV-text equivalent (matched by `plain_english_name`, via
`buildProblemCodeMap()`/`resolveProblemCode()` in
`apps/backend/src/csb-api/problem-code-mapping.ts`) before the row is
upserted; a numeric code with no matching CSV name is kept as-is (not
silently dropped) and logged with its numeric code and name at the call site.
The one-time backfill tool
(`apps/backend/src/csb-api/ward-group-code-repair.ts`,
`tools/repair-ward-group-code.ts`) applies the same resolution to existing
rows, remapping only rows whose stored code isn't already a known CSV text
code.

This answers DATA-1's open question 2 (§8 of `docs/3.1/prd-data-1.md`): CSV
text codes are the chosen format, not the API's numeric codes and not storing
both. This was the Implementer's recommended default from planning, now
approved by the human — recorded here per plan step 8, not re-litigated.

**Rationale (tradeoffs, as surfaced in planning):**
- **Keeps existing filters and history working unmodified.** `search()`,
  `getMapPoints()`, `getFilterOptions()`, `getGroupStats()`, and the
  CSV-era `(problem_code, group_name)` history all already key on the CSV
  text format; choosing it as the primary format means none of that code
  needs to change shape, and old and new data are immediately comparable
  under one `problem_code` filter value per logical problem type.
- **Loses the numeric code as a distinct, directly queryable value** going
  forward (a numeric code that fails to match is kept as a fallback value in
  the same column, not stored alongside the resolved text code). If a future
  need arises to query by the raw Open311 numeric code specifically, that
  would require either a new column or re-deriving it, since this decision
  does not store both.
- **Depends on `plain_english_name` matching holding up.** The match is
  trim + case-fold only (no fuzzy matching); any API numeric code whose name
  doesn't textually align with a CSV name forever falls back to the numeric
  code in this column (logged each time it's encountered as unmatched, per
  `resolveProblemCode()`), rather than converging over time.

**Alternatives rejected:**
- **Open311 numeric codes as the primary format.** Matches the live source of
  truth going forward, but would require re-keying `getFilterOptions()`,
  `getGroupStats()`, and all of CSV history's `problem_code` values, a much
  larger migration with no compensating benefit identified during planning.
- **Storing both formats (e.g. an additional column).** Keeps both
  queryable, but doubles the surface filters/search need to handle and
  wasn't needed by any concrete requirement in `docs/3.1/prd-data-1.md`.

**Related:** `docs/3.1/prd-data-1.md` §8 (open question 2), decision-017 (ward
shapefile fixture approach, the other DATA-1 decision from this same ticket).
