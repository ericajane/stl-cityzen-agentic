# Decision 020 - Add a pre-registered relevance-discrimination test (near-miss case) to the retrieval ground truth

**Date:** 2026-12-30
**Review by:** 2027-03-30
**Status:** Active
**Owner:** Erica Knaup

**Decision:** Added Q11 to `docs/retrieval-ground-truth.md`: a new `relevance`
kind, testing whether `retrieve()` correctly ranks an intended document
above a plausible-but-incorrect "near-miss" document when both are eligible
under identical `project_id`/`classification`/`doc_type` filters. Promoted
a real `proj-lessons` storage entry
(`e2ab3cca-f68b-4730-80fe-6ff1c500541a` — the implementer's DATA-1
loop-back lesson about `repairMercatorPoint()` being missed at new
geo-lookup call sites) into `.memory/reference/` as
`lesson-geo-lookup-coordinate-repair-checklist.md`, to compete against the
corpus's existing `lesson-bad-coordinate-repair-policy.md`: both documents
are about "coordinate repair" and share `classification: internal`,
`project: proj-lessons`, `doc_type: debugging-pattern`, but answer different
questions (checklist for new call sites vs. repair-or-drop policy for
already-identified bad rows). The query, expected outcome, and measurable
pass criterion were written into `docs/retrieval-ground-truth.md` *before*
the retrieval server was reindexed or the query was run.

**Result:** PASS on first run (2026-12-30). At the graded `top_k=3`, all
three results are the intended document's chunks via keyword fallback; the
near-miss document does not appear. A supporting `top_k=10` call (not the
graded call) shows the near-miss document's chunks ranked 4th and 7th,
strictly behind the intended document's three chunks — confirming this is
real ranking discrimination, not merely the near-miss failing to match any
query term at all. Full detail in `docs/retrieval-ground-truth.md` Q11 and
`docs/retrieval-validation-results.md`.

**Rationale:** The existing `ceiling` cases (Q9, Q10) test exclusion —
whether a document *forbidden* by classification is kept out. They say
nothing about whether, among documents that are **not** forbidden, the
server surfaces the actually-relevant one over a topically-adjacent but
wrong one. That is a different failure mode (bad ranking) from a different
control (ceiling enforcement), and nothing in the existing suite exercised
it. Reusing a real, already-written lesson as the near-miss document (rather
than authoring a synthetic one for the test) keeps the case realistic: it's
an actual lesson from actual project work, not a document invented to be
almost-but-not-quite relevant to a contrived query.

**Alternatives rejected:**
- Writing the near-miss document from scratch instead of promoting a real
  storage entry. Rejected per discussion with the project owner — a real,
  previously-written project lesson makes a more realistic near-miss than
  one authored to order to be plausible-but-wrong, and this entry was
  already sitting unpromoted in `proj-lessons` storage with no corpus
  presence (see the memory-persistence check earlier this session).
- Filtering by `doc_type` to separate the two candidate documents. Rejected
  — doing so would exclude the near-miss by metadata filter, which is
  exactly the `ceiling`-style exclusion test Q9/Q10 already cover; the
  point of this case is that both documents must be reachable by the same
  call.
- Declaring the pass criterion loosely (e.g., "a reasonable result") instead
  of the specific rank/score comparison. Rejected as unfalsifiable —
  matches the course feedback's requirement that the criterion be
  measurable and declared before running.

**Caveat:** This is one near-miss pair, not a systematic sweep — it
demonstrates that discrimination *can* work for one realistic case, not
that it holds generally across the corpus. The result also happened to be
decided by keyword (FTS/bm25) ranking rather than vector similarity (the
vector path returned zero candidates above 0.65 for this query, same
precision gap documented in decision-019) — this case does not depend on
or validate vector-based relevance ranking specifically, only on the
server's overall `retrieve()` ranking behavior end to end.

**Related:** decision-012 (established `proj-lessons` and retrieval
responsibilities), decision-013 (server-side `calling_role` enforcement),
decision-019 (corrected the ground-truth suite's precision scoring, run in
the same pass as this decision). See `docs/retrieval-ground-truth.md` Q11
and `docs/retrieval-validation-results.md` for full detail.
