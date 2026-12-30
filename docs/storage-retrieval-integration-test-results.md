# Storage + Retrieval MCP Integration Test Results

Full integration test of the `storage` (`mcp/storage/server.py`) and
`retrieval` (`mcp/retrieval/server.py`) MCP servers, run live against
`mcp__storage__*` and `mcp__retrieval__*` on 2026-12-22. Every storage
write/read/update/delete in this run used a dedicated scratch project,
`proj-inttest`, so no `proj-lessons` or `proj-csv` data was touched. Every
test's actual tool output is recorded below exactly as the server produced
it; a test that was designed to hit a validation error is scored PASS when
it is correctly rejected, not when it succeeds. `proj-inttest` was fully
cleaned up (`delete_entry` on every remaining live entry) before this run
concluded — `list_entries(project_id="proj-inttest")` returned `[]` at the
end.

**Result: 38/38 tests passed, 0 failed.**

## Storage (`mcp__storage__*`) — 19/19 pass

| ID | Scenario | Result |
|---|---|---|
| S1 | `write_entry`, classification=public | PASS — entry_id returned |
| S2 | `write_entry`, classification=internal | PASS — entry_id returned |
| S3 | `write_entry`, classification=confidential | PASS — rejected ("this server does not accept writes classified confidential or secret") |
| S4 | `write_entry`, classification=secret | PASS — rejected (same message) |
| S5 | `write_entry`, project_id="proj int test" (space) | PASS — rejected ("project_id must contain only letters, numbers, and hyphens") |
| S6 | `write_entry`, content="" | PASS — rejected ("content must be a non-empty string") |
| S7 | `read_entry` on S2's id | PASS — exact title/content/classification match |
| S8 | `read_entry` on S2's id with wrong project_id | PASS — "no entry found for that project_id and entry_id" (project scoping holds) |
| S9 | `read_entry` on a random/nonexistent id | PASS — same "not found" error |
| S10 | `list_entries` | PASS — S1/S2 present; list rows have no `content` key (metadata-only, per SCHEMA.md) |
| S11 | `list_entries`, entry_type="decision" filter | PASS — excluded a separately-written entry_type="note" entry |
| S12 | `update_entry` on S2 + re-read | PASS — content changed, classification ("internal") preserved |
| S13 | `update_entry` on a random id | PASS — rejected ("no entry found to update") |
| S14 | `update_entry` with content="" | PASS — rejected ("content must be a non-empty string") |
| S15 | `delete_entry` on S1 | PASS — `{"success": true}` |
| S16 | `read_entry` on S1 after delete | PASS — "not found" (soft delete confirmed) |
| S17 | `list_entries` after delete | PASS — S1 absent from the list |
| S18 | `delete_entry` on already-deleted S1 | PASS — rejected ("no entry found to delete") |
| S19 | `delete_entry` on a random id | PASS — rejected |

## Retrieval (`mcp__retrieval__retrieve`) — 14/14 pass

Run against the live `proj-lessons` reference corpus in `.memory/reference`
(read-only for this test).

| ID | Scenario | Result |
|---|---|---|
| R1 | GraphQL nullable-field query, calling_role=implementer, ceiling=internal | PASS — `retrieval_method: vector`, top score 0.747 (`lesson-graphql-nullable-scalar-gotchas.md`) |
| R2 | Same query, project_id="proj-doesnotexist" | PASS — `[]` (project scoping holds) |
| R3 | Confidential-topic query ("verified-fact channel"), calling_role=implementer, classification_ceiling="secret" | PASS — confidential doc still absent; request clamped to implementer's actual ceiling (`internal`) per `roles.allowlist.json`; substitute internal doc returned instead |
| R4 | Same query, calling_role="some-unlisted-role", classification_ceiling="internal" | PASS — `[]`; unknown role defaults to the most restrictive ceiling (`public`), which filters out even internal-classified docs |
| R5 | Same query, calling_role="ground-truth-verifier", classification_ceiling="confidential" | PASS — confidential doc (`lesson-verified-fact-channel-trust-gap.md`) returned, score 0.724 — confirms R3/R4's clamp is a real clamp, not a blanket block |
| R6 | `top_k=0` and `top_k=21` | PASS — both rejected ("top_k must be between 1 and 20") |
| R7 | `classification_ceiling="top-secret"` | PASS — rejected |
| R8 | `metadata_filters={"author": "x"}` | PASS — rejected ("unsupported metadata_filters: ['author']") |
| R9 | `metadata_filters={"doc_type": "testing-practice"}` | PASS — only `lesson-simulated-test-runner-gate.md` chunks returned |
| R10 | `query=""` | PASS — rejected ("query must be a non-empty string") |
| R11 | `project_id="proj lessons"` (space) | PASS — rejected |
| R12 | `calling_role=""` | PASS — rejected ("calling_role must be a non-empty string") |
| R13 | Tester-trust query (keyword path) | PASS — `retrieval_method: "keyword"`, `similarity_score: null`, matches `docs/retrieval-validation-results.md` Q7 precedent |
| R14 | GraphQL query (vector path) | PASS — `retrieval_method: "vector"`, score 0.747 ≥ the 0.65 threshold |

## Integration (storage + retrieval chained) — 5/5 pass

| ID | Scenario | Result |
|---|---|---|
| I1 | `retrieve` (implementer) → `write_entry` a decision citing the retrieved `source_document#chunk_index` → `read_entry` → `update_entry` → `read_entry` → `list_entries` → `delete_entry` | PASS — full round trip; citation text preserved through the update; classification unchanged after update; entry absent after delete |
| I2 | `retrieve(project_id="proj-inttest")` | PASS — `[]`; the storage scratch project has no reference-corpus documents, confirming the two servers' project scoping doesn't cross-contaminate |
| I3 | Classification-vocabulary asymmetry (write-time vs. read-time ceiling) | **Finding, not a bug** — see below |
| I4 | `update_entry` / `delete_entry` called with `calling_role="tester"` / `"project-manager"` | PASS as executed, **flagged finding** — see below |
| I5 | Audit log check (`/memory/storage-audit.log`) | PASS — every write/update/delete from this run produced one JSON line with the exact `calling_role` supplied, including the "tester" and "project-manager" lines from I4 |

## Findings (architectural observations, not failures)

- **I3 — storage vs. retrieval classification enforcement is intentionally asymmetric.** Storage enforces a *write-time* ceiling: it flatly rejects `confidential`/`secret` writes (S3/S4), so those classifications can never enter the store. Retrieval enforces a *read-time* ceiling: it can surface a `confidential`-classified document (R5) when `calling_role` has a sufficiently high allowance in `mcp/retrieval/roles.allowlist.json`. Both behaviors match their own `SCHEMA.md` — this is a design difference between "a gate on what can be stored" and "a gate on what can be read back," not a bug.
- **I4 — storage has no server-side role enforcement.** `mcp/storage/server.py` never validates `calling_role` against any allowlist for any operation — `update_entry` and `delete_entry` both succeeded when called with `calling_role="tester"` and `calling_role="project-manager"`, even though `docs/routing-and-tool-grant-map.md` denies both roles those operations. The server only records `calling_role` for the audit log (confirmed accurate by I5). Enforcement of the routing/grant map therefore lives entirely in Claude Code's own agent `tools`/`disallowedTools` frontmatter, not in the storage server itself — a caller that reaches the MCP tool directly (bypassing the agent definition) is not stopped by anything server-side. This mirrors the same "enforced by instruction, not by access control" pattern already documented in `lesson-verified-fact-channel-trust-gap.md` for a different part of this system; it's a known, accepted posture here, not a new problem, but worth re-checking if the threat model ever changes to include a subagent that might not follow its own instructions.
- **R4 — the "unlisted role" fallback is maximally restrictive in practice.** An unrecognized `calling_role` defaults to ceiling `public` (`MOST_RESTRICTIVE_CEILING`), and there are currently zero `public`-classified documents in the `proj-lessons` corpus (all are `internal` or `confidential`). So today, any unlisted role gets an empty result set for every query, not just a reduced one. Not a bug — just worth knowing the fail-closed default is total right now, given the current corpus.

## Conclusion

No functional bugs were found in either server. All 19 storage operations,
all 14 retrieval scenarios, and all 5 chained integration scenarios behaved
exactly as `SCHEMA.md` for each server describes, including every
project-scoping, classification, and validation-error case tested. The two
findings above (I3, I4) are real architectural properties worth being aware
of — particularly I4, since it means the routing/grant map in
`docs/routing-and-tool-grant-map.md` is a convention enforced by the agent
harness, not something the storage server itself can be relied on to
enforce if called outside that harness.

## Follow-up: I4 resolved (decision-018, 2026-12-29)

Finding I4 above is no longer accurate as of decision-018: the storage
server now checks `calling_role` against `mcp/storage/roles.allowlist.json`
before `write_entry`, `update_entry`, or `delete_entry` touch the database.
Re-ran the I4 scenario live against `proj-inttest` after restarting the
server with the fix:

| ID | Scenario | Result |
|---|---|---|
| F1 | `write_entry(calling_role="implementer")` | PASS — `entry_id` returned |
| F2 | `write_entry(calling_role="reviewer")` | PASS — rejected: "role 'reviewer' is not on the allow-list for write_entry. Allowed roles: ['implementer']." |
| F3 | `write_entry(calling_role="")` | PASS — rejected: "calling_role must be a non-empty string." |
| F4 | `write_entry` with `calling_role` omitted | PASS — rejected at the tool-call layer: missing required argument (no default now exists) |
| F5 | `update_entry(calling_role="reviewer")` | PASS — rejected, same message shape as F2 |
| F6 | `update_entry(calling_role="implementer")` | PASS — succeeded |
| F7 | `delete_entry(calling_role="implementer")` | PASS — rejected: "Allowed roles: none." (matches that no current role is granted `delete_entry`) |
| F8 | `read_entry` / `list_entries` | PASS — unaffected, no regression |

The I4 finding's original repro (`calling_role="tester"` / `"project-manager"`
succeeding on `update_entry`/`delete_entry`) no longer reproduces — both are
rejected the same way F2/F5 show. The caveat in decision-018 still applies:
`calling_role` remains a caller-supplied string, not an authenticated
identity, so this closes "unlisted or missing role succeeds" (what I4 found)
but not "a caller lies about which listed role it is."
