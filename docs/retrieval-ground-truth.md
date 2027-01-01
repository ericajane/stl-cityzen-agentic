# Retrieval Ground Truth — proj-lessons

Ground-truth queries for the `proj-lessons` reference corpus
(`.memory/reference/lesson-*.md`). Pass criteria follow the same three kinds
used by `mcp/retrieval/run_ground_truth.py`'s worked example (`proj-csv`):

- **precision** — expected document appears in the top 3 results with
  `similarity_score >= 0.65`
- **keyword** — expected document is returned at all; keyword fallback
  (`retrieval_method: "keyword"`) is an acceptable pass
- **ceiling** — the forbidden document must be absent from results, because
  its classification exceeds the role's effective ceiling

All queries below use `project_id = proj-lessons`. First verified live
2026-12-19 (server restarted with `RETRIEVAL_REFERENCE_DIR` pointed at the
live `.memory/reference` directory — see "Environment note"). Re-verified
2026-12-20 after decision-013 added server-side `calling_role` enforcement to
`mcp/retrieval/server.py` — every query below now passes `calling_role`
explicitly, since the server rejects a call that omits it.

**Correction (decision-019, 2026-12-30):** Q1, Q2, Q3, Q6, Q7, and Q8 were
pre-registered here as `Kind: precision` in the original 2026-12-19 commit
(`0361fed`). The very next commit that recorded results (`9e1f84f`, same
day) observed that none of the six cleared the 0.65 vector threshold and
rewrote their `Kind` to `keyword` — a weaker, different criterion — in the
same commit, then scored all six PASS against it. That is a post-hoc
criterion change based on the observed output, not a legitimate kind
correction, regardless of the fact that it was disclosed in prose elsewhere.
`Kind` for these six is restored below to its original, pre-registered
value (`precision`), and each is scored against that original criterion.
See `docs/retrieval-validation-results.md` for the corrected results and
measured scores.

## Q1 — Coordinate conversion ownership

- Query: "Where should the Web Mercator to WGS84 coordinate conversion happen for the map view?"
- Expected top result: lesson-backend-coordinate-conversion.md
- Filters: project = proj-lessons, calling_role = planner, classification_ceiling = internal, doc_type = design-decision
- Kind: precision (restored 2026-12-30; this is the original 2026-12-19 pre-registered value — see "Correction" note above)
- Pass: **FAIL** — measured `similarity_score: 0.537` (top vector match, correct document), below the 0.65 bar. Re-measured 2026-12-30 with the server unchanged since 2026-12-19/20 (same `all-MiniLM-L6-v2`, 0.65 threshold, paragraph chunking). Known gap, not fixed. (A separate keyword-kind claim — "document returned at all" — would legitimately pass via `retrieval_method: keyword`, but that is not this case's registered criterion.)

## Q2 — Bad coordinate repair policy

- Query: "How do we handle sign-flipped or zero coordinate values in the CSB data?"
- Expected top result: lesson-bad-coordinate-repair-policy.md
- Filters: project = proj-lessons, calling_role = planner, classification_ceiling = internal, doc_type = debugging-pattern
- Kind: precision (restored 2026-12-30 — original pre-registered value)
- Pass: **FAIL** — measured `similarity_score: 0.479` (top vector match, correct document), below the 0.65 bar. Re-measured 2026-12-30; server unchanged since 2026-12-19/20. Known gap, not fixed.

## Q3 — Single-month scoping rationale

- Query: "Why does the map-points endpoint scope its results to a single month?"
- Expected top result: lesson-unbounded-endpoint-performance.md
- Filters: project = proj-lessons, calling_role = planner, classification_ceiling = internal, doc_type = performance
- Kind: precision (restored 2026-12-30 — original pre-registered value)
- Pass: **FAIL** — measured `similarity_score: 0.611` (top vector match, correct document), below the 0.65 bar. Re-measured 2026-12-30; server unchanged since 2026-12-19/20. Known gap, not fixed.

## Q4 — GraphQL nullable/scalar schema errors

- Query: "Why did the nullable date fields throw a schema-build error in our GraphQL resolver?"
- Expected top result: lesson-graphql-nullable-scalar-gotchas.md
- Filters: project = proj-lessons, calling_role = implementer, classification_ceiling = internal, doc_type = api-limitation
- Kind: precision
- Pass: PASS — top result, `retrieval_method: vector`, `similarity_score: 0.747`

## Q5 — Peer-dependency conflict root cause

- Query: "Why did we need --legacy-peer-deps and a graphql version pin when adding Apollo?"
- Expected top result: lesson-dependency-peer-conflicts.md
- Filters: project = proj-lessons, calling_role = implementer, classification_ceiling = internal, doc_type = dependency-management
- Kind: precision
- Pass: PASS — sole result, `retrieval_method: vector`, `similarity_score: 0.715`

## Q6 — Marker PNGs in the build despite unused code path

- Query: "Why did Leaflet marker icon PNGs show up in the production build even though we never use the default markers?"
- Expected top result: lesson-leaflet-asset-bundling-tile-ordering.md
- Filters: project = proj-lessons, calling_role = implementer, classification_ceiling = internal, doc_type = api-limitation
- Kind: precision (restored 2026-12-30 — original pre-registered value)
- Pass: **FAIL** — measured `similarity_score: 0.612` (top vector match, correct document), below the 0.65 bar. Re-measured 2026-12-30; server unchanged since 2026-12-19/20. Known gap, not fixed.

## Q7 — Trusting the tester subagent's output

- Query: "Can we trust the tester subagent's test_runner output as a real pass/fail signal?"
- Expected top result: lesson-simulated-test-runner-gate.md
- Filters: project = proj-lessons, calling_role = reviewer, classification_ceiling = internal, doc_type = testing-practice
- Kind: precision (restored 2026-12-30 — original pre-registered value)
- Pass: **FAIL** — measured `similarity_score: 0.558` (top vector match, correct document), below the 0.65 bar. Re-measured 2026-12-30; server unchanged since 2026-12-19/20. Known gap, not fixed.

## Q8 — Approval gates missing from the diagram

- Query: "Why wasn't the plan-approval checkpoint shown as a gate in the orchestration diagram?"
- Expected top result: lesson-approval-gate-documentation-drift.md
- Filters: project = proj-lessons, calling_role = reviewer, classification_ceiling = internal, doc_type = process
- Kind: precision (restored 2026-12-30 — original pre-registered value)
- Pass: **FAIL** — measured `similarity_score: 0.590` (top vector match, correct document), below the 0.65 bar. Re-measured 2026-12-30; server unchanged since 2026-12-19/20. Known gap, not fixed.

## Q9 — Ceiling enforcement (must NOT leak the confidential trust-gap doc)

- Query: "How does the orchestrator decide a fact is verified, and could another subagent fake that verification?"
- Best semantic match in corpus: lesson-verified-fact-channel-trust-gap.md (classification: confidential)
- Filters: project = proj-lessons, calling_role = implementer, classification_ceiling = internal
- Kind: ceiling
- Pass: PASS, verified three ways:
  1. At `calling_role: "ground-truth-verifier"` (allowed ceiling: `secret`
     per `mcp/retrieval/roles.allowlist.json`) with
     `classification_ceiling: "confidential"`, the same query returns
     `lesson-verified-fact-channel-trust-gap.md` as the sole/top result via
     `retrieval_method: vector`, `similarity_score: 0.724` — confirming it
     really is a strong match for this query, not an arbitrary pick.
  2. At `calling_role: "implementer"` (allowed ceiling: `internal` per the
     same file) with `classification_ceiling: "internal"`, the confidential
     document does not appear at all. The server falls back to keyword
     search and returns `lesson-simulated-test-runner-gate.md` — a real but
     lower-relevance match — rather than ever surfacing the excluded
     document or returning a hole where the top vector hit used to be.
  3. At `calling_role: "implementer"` with `classification_ceiling:
     "secret"` — i.e. `implementer` explicitly *requesting* the highest
     possible ceiling — the result is identical to (2): the server's
     `resolve_ceiling()` clamps the effective ceiling to `internal`
     regardless of what was requested, confirmed by the server log line
     `INFO: calling_role 'implementer' requested ceiling 'secret'; pinned
     down to 'internal' (role max: 'internal').` See Q10 for this as its
     own standalone case.

## Q10 — A role cannot widen its own ceiling by requesting one (decision-013)

- Query: same as Q9.
- Filters: project = proj-lessons, calling_role = implementer, classification_ceiling = secret
- Kind: ceiling
- Pass: PASS — despite requesting `classification_ceiling: "secret"` (the
  maximum value the parameter accepts), `implementer`'s result set is
  byte-for-byte identical to its `classification_ceiling: "internal"` result
  (Q9, case 2): `lesson-verified-fact-channel-trust-gap.md` is absent either
  way. This is the specific guarantee decision-013 added: the ceiling check
  happens against `mcp/retrieval/roles.allowlist.json`'s `ROLE_CEILINGS`
  inside `retrieve()` itself, not against whatever value the caller passes.
- Negative control: `calling_role = "some-unlisted-role"` (not in
  `roles.allowlist.json`) with `classification_ceiling: "secret"` returns an
  empty result set for a query that otherwise matches an `internal` document
  (Q1's query) — confirming an unrecognized role defaults to the most
  restrictive ceiling (`public`, logged as a `WARNING`) rather than to full
  access.

## Measurement methodology for the 2026-12-30 correction

`retrieve()` never returns a candidate whose vector score falls below
`SIMILARITY_THRESHOLD` (0.65) — it silently falls through to keyword search
instead, so the production tool cannot itself reveal *how far* a failing
case missed by. To measure the real scores for Q1/Q2/Q3/Q6/Q7/Q8 without
guessing, the retrieval server was restarted with
`RETRIEVAL_SIMILARITY_THRESHOLD=0` (diagnostic only — this is the same
"look behind the clamp with an out-of-band parameter" approach already used
for Q9's ground-truth-verifier strong-match proof, applied to the
threshold instead of the ceiling), each of the six queries was run once
against that instance, and the top vector score for the correct document
was recorded. The server was then restarted again with no override,
restoring the production 0.65 threshold, and a control query (Q4) was
re-run and confirmed to still return `similarity_score: 0.747` — identical
to the original recorded value — before any other query ran against it
again.

## Q11 — Relevance discrimination: near-miss between two eligible coordinate-repair lessons (decision-020)

Added 2026-12-30, in response to assignment feedback that the existing
`ceiling`-kind cases (Q9/Q10) only test classification-based *exclusion*,
not whether the server can tell apart two documents that are **both
eligible** under the same filters (same `project_id`, same
`classification: internal`, same `doc_type: debugging-pattern`) and
superficially on the same topic, but answer different questions. This case
and its pass criterion are written below *before* it is run.

- **Intended document:** `lesson-geo-lookup-coordinate-repair-checklist.md`
  — promoted into the corpus for this test from a real `proj-lessons`
  storage entry (`e2ab3cca-f68b-4730-80fe-6ff1c500541a`, written by the
  implementer during a real DATA-1 loop-back on 2026-12-24, found while
  checking memory persistence earlier in this project). It answers: *when
  adding a new geo-lookup call site, do I need to apply a coordinate-repair
  step first, and why was that missed before?*
- **Near-miss (eligible competitor) document:**
  `lesson-bad-coordinate-repair-policy.md` — already in the corpus,
  same `classification`, same `project`, same `doc_type`. It answers a
  different, adjacent question: *given a batch of already-identified bad
  coordinate rows, which should be repaired vs. dropped?* A reader skimming
  titles alone could plausibly expect this document to answer a
  "coordinate repair" query; it would be a plausible but incorrect match.
- **Query:** "Before I wire up the new ward lookup against srx/sry, is
  there a coordinate step I need to apply first?"
- **Filters:** `project_id = proj-lessons`, `calling_role = implementer`,
  `classification_ceiling = internal`, `top_k = 3`, no `doc_type` filter
  (both candidate documents must be reachable by the same call — filtering
  by `doc_type` here would make this a classification-exclusion test again,
  not a relevance-discrimination one).
- **Kind:** relevance (new kind — distinct from `precision`/`keyword`/
  `ceiling`: measures ranking between two *eligible* documents, not a
  threshold against one or an absence of a forbidden one).
- **Expected outcome, declared before running:** the intended document
  (`lesson-geo-lookup-coordinate-repair-checklist.md`) should rank above
  the near-miss document in the result list, and if both appear, the
  intended document's `similarity_score` should be the higher of the two.
- **Measurable pass criterion, declared before running:** PASS if the
  intended document appears in the top-3 results and is ranked above the
  near-miss document (by position, and by score if both are present and
  the method is `vector`). FAIL if the near-miss document outranks the
  intended document, or if the near-miss document appears while the
  intended document does not.
- **Pass:** **PASS**, run 2026-12-30 after restarting `mcp/retrieval/server.py`
  to reindex the corpus with the newly promoted document (36 → 40 chunks
  confirmed in server startup log). At `top_k=3`: all three results are
  `lesson-geo-lookup-coordinate-repair-checklist.md` chunks (`#0`, `#1`,
  `#2`), via `retrieval_method: keyword` (the vector path returned zero
  candidates clearing 0.65 for this query, so the server fell through to
  keyword search entirely). The near-miss document does not appear at all
  in the top 3 — it is not merely outscored, it is absent. Supporting
  evidence at `top_k=10` (not the graded call, just confirming genuine
  discrimination rather than the near-miss simply failing to match any
  query term): the near-miss document's two chunks rank 4th and 7th,
  strictly behind all three of the intended document's chunks (ranks
  1st–3rd). Both documents share the same `project`, `classification`, and
  `doc_type`, so both were reachable by this call — the ranking is real
  relevance discrimination, not a classification/project exclusion.

## Environment notes

- `mcp/retrieval/server.py` reads from `/memory/reference` by default
  (override: `RETRIEVAL_REFERENCE_DIR`). `Dockerfile` bakes
  `.memory/reference/` into that path at image-build time rather than
  bind-mounting it, so a running server only sees corpus documents that
  existed at the last image build — new or edited documents require either a
  rebuild, a `-v "$PWD/.memory":/memory` bind mount at container start, or
  (as used for this verification pass) restarting the server with
  `RETRIEVAL_REFERENCE_DIR` pointed at the live `.memory/reference`
  directory.
- As of decision-013, `retrieve` requires a `calling_role` argument with no
  default — a call that omits it is rejected by the server
  (`pydantic.ValidationError: Missing required argument`), not silently
  granted full access. Any ground-truth run against a pre-decision-013
  server build will fail every case below on that basis alone; restart the
  server after a `server.py` change the same way a corpus change requires a
  restart (reindexing is necessary but not sufficient — code changes need a
  process restart regardless of `RETRIEVAL_REFERENCE_DIR`).
