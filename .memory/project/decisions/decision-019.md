# Decision 019 - Reverse a post-hoc criterion reclassification in the retrieval ground-truth suite

**Date:** 2026-12-30
**Review by:** 2027-03-30
**Status:** Active
**Owner:** Erica Knaup

**Decision:** `docs/retrieval-ground-truth.md`'s `Kind` for Q1, Q2, Q3, Q6,
Q7, and Q8 is restored to `precision` — its original, pre-registered value
from the doc's first commit (`0361fed`, 2026-12-19) — reversing a change
made in the very next commit (`9e1f84f`, same day) that relabeled these six
cases `keyword` after observing their vector scores missed the 0.65
precision bar, then scored them PASS against the new, weaker criterion.
`docs/retrieval-validation-results.md` is updated to match: these six are
now recorded as **FAIL** under `precision`, with real measured scores
(0.537, 0.479, 0.611, 0.612, 0.558, 0.590 — all below 0.65, all still the
correct document ranked #1 by vector similarity). The suite's overall pass
rate drops from the previously reported 10/10 (100%) to the honestly-scored
4/10 (40%), which is below `run_ground_truth.py`'s own 80% gate. This is
reported as a known, unresolved gap — no corpus or server change was made
to try to close it as part of this decision.

**Rationale:** A relabeling that happens only after seeing a case fail its
original criterion, in the same commit that reports the result, is a
post-hoc criterion change, not a legitimate correction — regardless of
whether it was disclosed in prose elsewhere (it was: the original commit
message and later validation report both described the six as "real
precision gap, not a false pass" in an "Observations" section). Disclosure
is not the same as correct scoring: the table's Pass/Fail column still said
PASS, and the suite's reported pass rate (100%, later 10/10) was computed
including those six passes. A reader checking only the gate number, not the
prose, would reasonably conclude the suite cleanly cleared its own 80%
floor; it did not, under the criteria it was actually registered against.
`keyword`-kind is a real, legitimate criterion for a case that is
pre-declared that way *before* being run — Q1/Q2/Q3/Q6/Q7/Q8 were not; they
were declared `precision` and then changed after running.

**Verification:** Measured the real vector scores for all six cases live
(2026-12-30), since the production `retrieve()` tool never surfaces a
sub-threshold vector score — it silently falls through to keyword search
instead. Restarted `mcp/retrieval/server.py` with
`RETRIEVAL_SIMILARITY_THRESHOLD=0` (diagnostic only, mirroring the
out-of-band technique Q9's `ground-truth-verifier` proof already used for
the ceiling), ran each of the six queries once, recorded the top vector
score for the correct document, then restarted the server again with no
override and confirmed Q4's control query still returned its original
`0.747` before anything else ran against it. Full per-case detail and this
methodology are recorded in `docs/retrieval-ground-truth.md`.

**Alternatives rejected:**
- Leaving the 10/10 reporting as-is on the grounds that the gap was already
  disclosed in prose. Rejected per the rationale above — disclosure in an
  "Observations" section does not correct a Pass/Fail column or a computed
  gate percentage; a reader relying on either would be misled.
- Attempting a real fix (different embedding model, semantic chunking, or
  rewording the affected lesson documents to overlap more with likely
  query phrasing) before reporting. Considered and explicitly deferred: the
  six failures are reported honestly as a known gap in this decision: a fix
  attempt is future work, not a precondition for honest scoring, and
  mixing "did we fix it" into "did we score it correctly" risks repeating
  the same mistake (declaring success once the fix looks like it worked,
  without separately pre-registering what "worked" means).
- Silently dropping the gate check since it would now fail. Rejected —
  the whole point of a `>= 80%` floor is to force a visible failure when
  warranted; suppressing the floor check because it's inconvenient would
  recreate the same problem this decision reverses, one level up.

**Caveat:** The correct document is still the top-ranked vector match in
all six cases — this is a threshold/model/phrasing calibration gap, not a
relevance-ranking bug, and the corpus's actual retrieval behavior for these
six queries is unchanged from 2026-12-19/20 (nothing about the server,
model, chunking, or documents changed between the original runs and this
correction; only the scoring was wrong). Keyword fallback does correctly
find the right document for all six today, which is a real, working
safety net at the corpus's current size (9 documents, 36 chunks) — but it
is not the property `Kind: precision` claims to guarantee, and this
correction treats it as a separate, unregistered fact rather than a
substitute pass.

**Related:** decision-012 (established the `proj-lessons` corpus and
retrieval responsibilities), decision-013 (server-side `calling_role`
enforcement for `retrieve`, verified by the same ground-truth suite this
decision corrects). See `docs/retrieval-ground-truth.md` (per-case
detail and measurement methodology) and `docs/retrieval-validation-results.md`
(corrected results table and conclusion).
