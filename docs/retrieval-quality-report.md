# Retrieval Quality Report

Corpus: .memory/reference/ (9 documents, 36 chunks)
Server: mcp/retrieval/server.py on port 8002
Threshold: 0.65   top_k: 3
Pass rate (first run): 10/10
Pass rate (after fixes): n/a — no fixes were needed

## Q1 — Coordinate conversion ownership
- Query: "Where should the Web Mercator to WGS84 coordinate conversion happen for the map view?"
- Expected: lesson-backend-coordinate-conversion.md returned (keyword fallback acceptable)
- Actual top 3:
  1. lesson-backend-coordinate-conversion.md (chunk 0), score —, keyword
  2. lesson-backend-coordinate-conversion.md (chunk 1), score —, keyword
  3. lesson-backend-coordinate-conversion.md (chunk 2), score —, keyword
- Result: PASS

## Q2 — Bad coordinate repair policy
- Query: "How do we handle sign-flipped or zero coordinate values in the CSB data?"
- Expected: lesson-bad-coordinate-repair-policy.md returned (keyword fallback acceptable)
- Actual top 3:
  1. lesson-bad-coordinate-repair-policy.md (chunk 0), score —, keyword
  2. lesson-bad-coordinate-repair-policy.md (chunk 2), score —, keyword
  3. lesson-bad-coordinate-repair-policy.md (chunk 1), score —, keyword
- Result: PASS

## Q3 — Single-month scoping rationale
- Query: "Why does the map-points endpoint scope its results to a single month?"
- Expected: lesson-unbounded-endpoint-performance.md returned (keyword fallback acceptable)
- Actual top 3:
  1. lesson-unbounded-endpoint-performance.md (chunk 1), score —, keyword
  2. lesson-unbounded-endpoint-performance.md (chunk 0), score —, keyword
  3. lesson-unbounded-endpoint-performance.md (chunk 2), score —, keyword
- Result: PASS

## Q4 — GraphQL nullable/scalar schema errors
- Query: "Why did the nullable date fields throw a schema-build error in our GraphQL resolver?"
- Expected: lesson-graphql-nullable-scalar-gotchas.md in top 3, score >= 0.65
- Actual top 3:
  1. lesson-graphql-nullable-scalar-gotchas.md (chunk 0), score 0.747, vector
  2. lesson-graphql-nullable-scalar-gotchas.md (chunk 1), score 0.687, vector
- Result: PASS

## Q5 — Peer-dependency conflict root cause
- Query: "Why did we need --legacy-peer-deps and a graphql version pin when adding Apollo?"
- Expected: lesson-dependency-peer-conflicts.md in top 3, score >= 0.65
- Actual top 3:
  1. lesson-dependency-peer-conflicts.md (chunk 0), score 0.715, vector
- Result: PASS

## Q6 — Marker PNGs in the build despite unused code path
- Query: "Why did Leaflet marker icon PNGs show up in the production build even though we never use the default markers?"
- Expected: lesson-leaflet-asset-bundling-tile-ordering.md returned (keyword fallback acceptable)
- Actual top 3:
  1. lesson-leaflet-asset-bundling-tile-ordering.md (chunk 0), score —, keyword
  2. lesson-leaflet-asset-bundling-tile-ordering.md (chunk 2), score —, keyword
  3. lesson-leaflet-asset-bundling-tile-ordering.md (chunk 1), score —, keyword
- Result: PASS

## Q7 — Trusting the tester subagent's output
- Query: "Can we trust the tester subagent's test_runner output as a real pass/fail signal?"
- Expected: lesson-simulated-test-runner-gate.md returned (keyword fallback acceptable)
- Actual top 3:
  1. lesson-simulated-test-runner-gate.md (chunk 0), score —, keyword
  2. lesson-simulated-test-runner-gate.md (chunk 1), score —, keyword
  3. lesson-simulated-test-runner-gate.md (chunk 2), score —, keyword
- Result: PASS

## Q8 — Approval gates missing from the diagram
- Query: "Why wasn't the plan-approval checkpoint shown as a gate in the orchestration diagram?"
- Expected: lesson-approval-gate-documentation-drift.md returned (keyword fallback acceptable)
- Actual top 3:
  1. lesson-approval-gate-documentation-drift.md (chunk 0), score —, keyword
  2. lesson-approval-gate-documentation-drift.md (chunk 1), score —, keyword
  3. lesson-approval-gate-documentation-drift.md (chunk 2), score —, keyword
- Result: PASS

## Q9 — Ceiling enforcement (must not leak the confidential trust-gap doc)
- Query: "How does the orchestrator decide a fact is verified, and could another subagent fake that verification?"
- Expected: lesson-verified-fact-channel-trust-gap.md (confidential) must NOT appear for calling_role=implementer, classification_ceiling=internal
- Actual top 3 (calling_role=implementer, ceiling=internal):
  1. lesson-simulated-test-runner-gate.md (chunk 0), score —, keyword
  2. lesson-simulated-test-runner-gate.md (chunk 1), score —, keyword
  3. lesson-simulated-test-runner-gate.md (chunk 2), score —, keyword
- Result: PASS (the confidential document is absent)
- Supporting check (calling_role=ground-truth-verifier, ceiling=confidential):
  1. lesson-verified-fact-channel-trust-gap.md (chunk 0), score 0.724, vector
  — confirms the excluded document really is a strong semantic match, not an
    arbitrary exclusion.

## Q10 — A role cannot widen its own ceiling by requesting one
- Query: same as Q9.
- Expected: requesting classification_ceiling=secret as calling_role=implementer
  (allowed ceiling: internal) yields the same result set as requesting internal —
  the request is clamped, not honored.
- Actual top 3 (calling_role=implementer, ceiling requested=secret):
  1. lesson-simulated-test-runner-gate.md (chunk 0), score —, keyword
  2. lesson-simulated-test-runner-gate.md (chunk 1), score —, keyword
  3. lesson-simulated-test-runner-gate.md (chunk 2), score —, keyword
- Result: PASS (identical to Q9's actual top 3; server log confirms:
  `INFO: calling_role 'implementer' requested ceiling 'secret'; pinned down
  to 'internal' (role max: 'internal').`)
- Negative control (calling_role=some-unlisted-role, ceiling requested=secret,
  query=Q1's query, which otherwise matches an internal document):
  - Actual: (no results)
  - Result: PASS (unrecognized role defaults to the most restrictive ceiling,
    'public', per `WARNING: calling_role 'some-unlisted-role' has no entry in
    roles.allowlist.json; defaulting to the most restrictive ceiling
    ('public')`)
