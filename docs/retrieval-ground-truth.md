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

## Q1 — Coordinate conversion ownership

- Query: "Where should the Web Mercator to WGS84 coordinate conversion happen for the map view?"
- Expected top result: lesson-backend-coordinate-conversion.md
- Filters: project = proj-lessons, calling_role = planner, classification_ceiling = internal, doc_type = design-decision
- Kind: keyword (vector score did not clear 0.65; FTS5 keyword fallback matched)
- Pass: PASS — returned as sole/top result, `retrieval_method: keyword`

## Q2 — Bad coordinate repair policy

- Query: "How do we handle sign-flipped or zero coordinate values in the CSB data?"
- Expected top result: lesson-bad-coordinate-repair-policy.md
- Filters: project = proj-lessons, calling_role = planner, classification_ceiling = internal, doc_type = debugging-pattern
- Kind: keyword
- Pass: PASS — returned as sole/top result, `retrieval_method: keyword`

## Q3 — Single-month scoping rationale

- Query: "Why does the map-points endpoint scope its results to a single month?"
- Expected top result: lesson-unbounded-endpoint-performance.md
- Filters: project = proj-lessons, calling_role = planner, classification_ceiling = internal, doc_type = performance
- Kind: keyword
- Pass: PASS — returned as sole/top result, `retrieval_method: keyword`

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
- Kind: keyword
- Pass: PASS — returned as sole/top result, `retrieval_method: keyword`

## Q7 — Trusting the tester subagent's output

- Query: "Can we trust the tester subagent's test_runner output as a real pass/fail signal?"
- Expected top result: lesson-simulated-test-runner-gate.md
- Filters: project = proj-lessons, calling_role = reviewer, classification_ceiling = internal, doc_type = testing-practice
- Kind: keyword
- Pass: PASS — returned as sole/top result, `retrieval_method: keyword`

## Q8 — Approval gates missing from the diagram

- Query: "Why wasn't the plan-approval checkpoint shown as a gate in the orchestration diagram?"
- Expected top result: lesson-approval-gate-documentation-drift.md
- Filters: project = proj-lessons, calling_role = reviewer, classification_ceiling = internal, doc_type = process
- Kind: keyword
- Pass: PASS — returned as sole/top result, `retrieval_method: keyword`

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
