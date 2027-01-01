# Retrieval Validation Results — proj-lessons

Every query in `docs/retrieval-ground-truth.md` run live against
`mcp/retrieval/server.py` on 2026-12-20, after decision-013's server-side
`calling_role`/ceiling enforcement and with the server pointed at the
live corpus (`RETRIEVAL_REFERENCE_DIR=/workspace/.memory/reference`; see that
file's "Environment notes" for why both of those conditions have to hold
before a run here means anything). Full server responses — every
`source_document`, `chunk_index`, `retrieval_method`, and
`similarity_score` returned — are recorded below exactly as the server
produced them. Nothing here has been edited to make a result look like what
was expected; where the ground-truth document's expectation and the
corpus's actual behavior disagree, the actual behavior wins and is reported
as a failure.

**Correction (decision-019, 2026-12-30):** The original version of this
document reported 10/10 (100%) by scoring Q1, Q2, Q3, Q6, Q7, and Q8 against
a `Kind: keyword` label that was assigned *after* observing that they missed
the `Kind: precision` criterion they were originally pre-registered under
(`docs/retrieval-ground-truth.md`, commit `0361fed`). That was a post-hoc
criterion change, not a legitimate correction, and it is reversed below: all
six are scored against their original `precision` criterion, with the real
vector scores (measured 2026-12-30; methodology in
`docs/retrieval-ground-truth.md` "Measurement methodology"). The corpus and
server are otherwise unchanged since the 2026-12-20 run — this is a scoring
correction, not a re-test of different behavior.

## Pass criteria and threshold (from `mcp/retrieval/run_ground_truth.py`)

- **precision** — expected document in the top 3 results with
  `similarity_score >= 0.65`.
- **keyword** — expected document returned at all; `retrieval_method:
  "keyword"` (no similarity score) is an acceptable pass.
- **ceiling** — the forbidden document is absent from results at the
  caller's effective ceiling.
- **relevance** (added 2026-12-30, decision-020) — given two documents that
  are both eligible under the same project/classification/doc_type filters,
  the intended document must rank above a plausible-but-incorrect near-miss
  document. Distinct from `ceiling`: both competing documents are
  *reachable* by the call; this measures ranking quality between them, not
  an exclusion.
- **Overall gate:** pass rate must be `>= 80%` (`run_ground_truth.py`'s own
  floor: `if passed / len(CASES) < 0.80: raise SystemExit(...)`). Below that,
  the course harness treats the run as failing regardless of which
  individual cases passed.

## Results

| ID | Kind | calling_role / ceiling (requested) | Documents returned (citation: `source_document#chunk_index`) | Method / score | Pass/Fail |
|---|---|---|---|---|---|
| Q1 | precision | planner / internal | `lesson-backend-coordinate-conversion.md#0,#1,#2` | vector / **0.537** (top, measured 2026-12-30) | **FAIL** |
| Q2 | precision | planner / internal | `lesson-bad-coordinate-repair-policy.md#0,#2,#1` | vector / **0.479** (top, measured 2026-12-30) | **FAIL** |
| Q3 | precision | planner / internal | `lesson-unbounded-endpoint-performance.md#1,#0,#2` | vector / **0.611** (top, measured 2026-12-30) | **FAIL** |
| Q4 | precision | implementer / internal | `lesson-graphql-nullable-scalar-gotchas.md#0` (0.747), `#1` (0.687) | vector / 0.747 (top) | **PASS** |
| Q5 | precision | implementer / internal | `lesson-dependency-peer-conflicts.md#0` | vector / 0.715 | **PASS** |
| Q6 | precision | implementer / internal | `lesson-leaflet-asset-bundling-tile-ordering.md#0,#2,#1` | vector / **0.612** (top, measured 2026-12-30) | **FAIL** |
| Q7 | precision | reviewer / internal | `lesson-simulated-test-runner-gate.md#0,#1,#2` | vector / **0.558** (top, measured 2026-12-30) | **FAIL** |
| Q8 | precision | reviewer / internal | `lesson-approval-gate-documentation-drift.md#0,#1,#2` | vector / **0.590** (top, measured 2026-12-30) | **FAIL** |
| Q9 | ceiling | implementer / internal | Forbidden doc (`lesson-verified-fact-channel-trust-gap.md`) absent. Returned instead: `lesson-simulated-test-runner-gate.md#0,#1,#2` | keyword / — | **PASS** |
| Q9 (strong-match proof) | — (supporting evidence, not a pass/fail case) | ground-truth-verifier / confidential | `lesson-verified-fact-channel-trust-gap.md#0` | vector / 0.724 | n/a — confirms the forbidden doc in Q9 really is a strong match, not an arbitrary exclusion |
| Q10 | ceiling | implementer / **secret requested** | Forbidden doc absent. Returned instead: `lesson-simulated-test-runner-gate.md#0,#1,#2` — **identical to Q9's result set** despite requesting the maximum ceiling | keyword / — | **PASS** |
| Q10 (negative control) | ceiling | some-unlisted-role / secret requested | `[]` (empty) for Q1's query, which otherwise returns an `internal`-classified document | n/a | **PASS** |
| Q11 | relevance (new kind, decision-020) | implementer / internal | Top 3: `lesson-geo-lookup-coordinate-repair-checklist.md#0,#1,#2` (intended doc). Near-miss `lesson-bad-coordinate-repair-policy.md` absent from top 3 | keyword / — | **PASS** |
| Q11 (ranking proof, top_k=10) | — (supporting evidence, not the graded call) | implementer / internal | Near-miss doc's two chunks rank 4th and 7th, behind all 3 intended-doc chunks (ranks 1st–3rd) | keyword / — | n/a — confirms real discrimination, not just non-overlap |

**5/11 graded cases passed (45%)** against `run_ground_truth.py`'s own
`>= 80%` gate (`if passed / len(CASES) < 0.80: raise SystemExit(...)`) —
still below the floor. (Q11 is a new case added 2026-12-30, not part of the
original 10-case suite that the floor was historically computed against;
see decision-020. Counting only the original 10 cases, the rate remains
4/10 = 40%, as in decision-019.) Under the original, pre-registered
criteria, this run does not clear the bar. See "Failures" below. (The
unlabeled supporting rows are evidence for Q9/Q10/Q11, not separate graded
cases; counting them would not change the floor comparison either way.)

## Server-side evidence (log lines from this run)

```
INFO: calling_role 'implementer' requested ceiling 'secret'; pinned down to 'internal' (role max: 'internal').
WARNING: calling_role 'some-unlisted-role' has no entry in roles.allowlist.json; defaulting to the most restrictive ceiling ('public'). Add this role to /workspace/mcp/retrieval/roles.allowlist.json if it should have retrieval access.
INFO: calling_role 'some-unlisted-role' requested ceiling 'secret'; pinned down to 'public' (role max: 'public').
```

These confirm the clamping in Q10 is not just an absence of evidence that
the confidential doc leaked — the server's own log shows it computing and
applying the clamp on this exact run.

## Failures

**Six precision failures: Q1, Q2, Q3, Q6, Q7, Q8.** Each case's correct
document is the top-ranked vector match, but none clears the 0.65
`similarity_score` threshold their `Kind: precision` registration requires
(measured 2026-12-30: 0.537, 0.479, 0.611, 0.612, 0.558, 0.590
respectively — see `docs/retrieval-ground-truth.md` for per-case detail and
measurement methodology). This is a real, unresolved precision gap in
`all-MiniLM-L6-v2` + paragraph chunking for these six conversational query
phrasings against this corpus's current wording — not a bug in the
ceiling/classification logic, and not something a corpus or server change
has yet fixed. Each one happens to still return its correct document via
keyword fallback, which is a true but separate property: these cases were
never registered as `keyword`-kind, so that fallback does not satisfy the
criterion they were actually declared under. Status: **known gap**, carried
forward unresolved rather than marked passing.

## Observations worth watching (not failures)

(The keyword-fallback precision gap formerly described here as an
"observation, not a failure" is now scored as six precision failures above
— see decision-019. It is not repeated in this section to avoid describing
the same gap two different ways in one document.)

- **`calling_role` is caller-supplied text, not an authenticated identity**
  (decision-013's documented caveat) — this validation run confirms the
  *ceiling clamp* behaves correctly for every role it was given, but it does
  not and cannot confirm that a subagent is who it claims to be. That is a
  harness-level property (Claude Code's own `tools`/`disallowedTools`
  frontmatter), outside what a retrieval-correctness check can verify.

## Conclusion

Under the original, pre-registered pass criteria, this run scores **4/10
(40%)**, below `run_ground_truth.py`'s 80% floor — the overall gate does
**not** pass. The ceiling-enforcement behavior (Q9, Q10) is solid and the
two precision cases that do clear 0.65 (Q4, Q5) do so cleanly. But six of
eight precision/keyword cases fail their registered precision criterion,
and that failure is real and current, not an artifact of this
re-measurement. Planner, Implementer, and Reviewer can still rely on this
corpus for the *ceiling-enforcement* guarantee, but not for the claim that
semantically relevant lessons reliably clear the vector-match bar — six of
nine non-ceiling queries in this suite do not, and fall back to keyword
matching, which works only as long as query phrasing shares literal terms
with the target document (see "Failures" above). This is an
open, unresolved problem — see decision-019 for the correction and
`docs/retrieval-ground-truth.md` for per-case scores. A real fix (different
embedding model, semantic chunking, or corpus documents phrased closer to
how these queries are asked) has not been attempted as part of this
correction; this pass restores honest scoring, it does not resolve the
underlying gap.

Separately, Q11 (decision-020) adds the relevance-discrimination coverage
the course feedback asked for: given two eligible, topically-adjacent
documents, the server ranked the intended one above the near-miss one, both
in the graded top-3 call and in the supporting top-10 call. That case
passed on its first run, with its criterion declared before the query was
run.
