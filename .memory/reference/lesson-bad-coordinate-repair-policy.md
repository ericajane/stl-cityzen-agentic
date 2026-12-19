---
classification: internal
project: proj-lessons
doc_type: debugging-pattern
---

# Not all bad data should be dropped the same way

## What happened

While building the map-points endpoint, two different kinds of bad
`srx`/`sry` rows turned up in the data: 162 rows with a sign-flipped `srx`
(positive, which is impossible for St. Louis — the city is always west of
the prime meridian), and 34 rows that were true `0/0` with no underlying
location at all. The first instinct was to treat "bad coordinate" as one
bucket and drop all ~196 rows uniformly.

## What was learned

Investigating *why* each row was bad, rather than just detecting *that* it
was bad, changed the fix. The sign-flipped rows were mechanically
recoverable — the location data was intact, only the sign was wrong — so
flipping the sign back before conversion recovered 162 valid points that a
uniform drop policy would have silently thrown away. The `0/0` rows had no
recoverable information, so there was nothing to repair; they were excluded
from the response entirely rather than returned as `lat: null`, matching the
existing convention in `backfillNeighborhoods` (which already treats
`srx`/`sry IS NOT NULL` as a precondition for any geo-dependent operation).

## How to apply it

When a batch of records fails validation, resist collapsing "bad" into a
single category before checking whether the failure modes are actually
different. A row that's wrong in a structured, explainable way (a flipped
sign, a known off-by-one, a unit mismatch) is a different problem from a row
that's wrong because the data was never captured — the first deserves a
repair, the second deserves an exclusion, and treating them the same loses
real data in one direction or fabricates it in the other. Also check for an
existing null/undefined-handling convention elsewhere in the codebase before
inventing a new one (e.g. returning `null` vs. omitting the record).

## Source

`.memory/project/decisions/decision-006.md`, `docs/feature-builder-log.md`.
