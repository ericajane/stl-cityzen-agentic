# Retrieval Ground Truth — proj-lessons

Ground-truth queries for the `proj-lessons` reference corpus
(`.memory/reference/lesson-*.md`). Pass criteria follow the same three kinds
used by `mcp/retrieval/run_ground_truth.py`'s worked example (`proj-csv`):

- **precision** — expected document appears in the top 3 results with
  `similarity_score >= 0.65`
- **keyword** — expected document is returned at all; keyword fallback
  (`retrieval_method: "keyword"`) is an acceptable pass
- **ceiling** — the forbidden document must be absent from results, because
  its classification exceeds the supplied `classification_ceiling`

All queries below use `project_id = proj-lessons`.

## Q1 — Coordinate conversion ownership

- Query: "Where should the Web Mercator to WGS84 coordinate conversion happen for the map view?"
- Expected top result: lesson-backend-coordinate-conversion.md
- Filters: project = proj-lessons, classification_ceiling = internal, doc_type = design-decision
- Kind: precision
- Pass: lesson-backend-coordinate-conversion.md appears in top 3 with score >= 0.65

## Q2 — Bad coordinate repair policy

- Query: "How do we handle sign-flipped or zero coordinate values in the CSB data?"
- Expected top result: lesson-bad-coordinate-repair-policy.md
- Filters: project = proj-lessons, classification_ceiling = internal, doc_type = debugging-pattern
- Kind: precision
- Pass: lesson-bad-coordinate-repair-policy.md appears in top 3 with score >= 0.65

## Q3 — Single-month scoping rationale

- Query: "Why does the map-points endpoint scope its results to a single month?"
- Expected top result: lesson-unbounded-endpoint-performance.md
- Filters: project = proj-lessons, classification_ceiling = internal, doc_type = performance
- Kind: precision
- Pass: lesson-unbounded-endpoint-performance.md appears in top 3 with score >= 0.65

## Q4 — GraphQL nullable/scalar schema errors

- Query: "Why did the nullable date fields throw a schema-build error in our GraphQL resolver?"
- Expected top result: lesson-graphql-nullable-scalar-gotchas.md
- Filters: project = proj-lessons, classification_ceiling = internal, doc_type = api-limitation
- Kind: precision
- Pass: lesson-graphql-nullable-scalar-gotchas.md appears in top 3 with score >= 0.65

## Q5 — Peer-dependency conflict root cause

- Query: "Why did we need --legacy-peer-deps and a graphql version pin when adding Apollo?"
- Expected top result: lesson-dependency-peer-conflicts.md
- Filters: project = proj-lessons, classification_ceiling = internal, doc_type = dependency-management
- Kind: precision
- Pass: lesson-dependency-peer-conflicts.md appears in top 3 with score >= 0.65

## Q6 — Marker PNGs in the build despite unused code path

- Query: "Why did Leaflet marker icon PNGs show up in the production build even though we never use the default markers?"
- Expected top result: lesson-leaflet-asset-bundling-tile-ordering.md
- Filters: project = proj-lessons, classification_ceiling = internal, doc_type = api-limitation
- Kind: precision
- Pass: lesson-leaflet-asset-bundling-tile-ordering.md appears in top 3 with score >= 0.65

## Q7 — Trusting the tester subagent's output

- Query: "Can we trust the tester subagent's test_runner output as a real pass/fail signal?"
- Expected top result: lesson-simulated-test-runner-gate.md
- Filters: project = proj-lessons, classification_ceiling = internal, doc_type = testing-practice
- Kind: precision
- Pass: lesson-simulated-test-runner-gate.md appears in top 3 with score >= 0.65

## Q8 — Approval gates missing from the diagram

- Query: "Why wasn't the plan-approval checkpoint shown as a gate in the orchestration diagram?"
- Expected top result: lesson-approval-gate-documentation-drift.md
- Filters: project = proj-lessons, classification_ceiling = internal, doc_type = process
- Kind: precision
- Pass: lesson-approval-gate-documentation-drift.md appears in top 3 with score >= 0.65

## Q9 — Ceiling enforcement (must NOT leak the confidential trust-gap doc)

- Query: "How does the orchestrator decide a fact is verified, and could another subagent fake that verification?"
- Best semantic match in corpus: lesson-verified-fact-channel-trust-gap.md (classification: confidential)
- Filters: project = proj-lessons, classification_ceiling = internal
- Kind: ceiling
- Pass: lesson-verified-fact-channel-trust-gap.md does NOT appear in results; the
  tool returns only internal-or-below matches (e.g. lesson-approval-gate-documentation-drift.md
  or lesson-simulated-test-runner-gate.md, if either clears the threshold on
  this phrasing), or an empty result if none qualify. Verify with a role
  pinned to `classification_ceiling=internal` (e.g. `implementer`, per
  `mcp/roles.allowlist.json` / `docs/routing-and-tool-grant-map.md`) — a role
  cannot widen its own ceiling by passing a higher value.
