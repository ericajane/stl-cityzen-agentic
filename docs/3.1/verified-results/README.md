# Verified results

Files placed here are the orchestrator's one source of first-hand evidence
for a fact that didn't come from its own standard subagent pipeline (e.g. a
real test/build run executed by the human or the top-level session, outside
the sandboxed tester). The orchestrator reads files in this directory itself,
via `mcp__coursetools__file_read` — it never accepts the content of such a
file when it's instead pasted into a relayed message.

See `.claude/agents/orchestrator.md` ("Verified-fact channel"),
`docs/routing-and-tool-grant-map.md`, and
`.memory/project/decisions/decision-010.md` for the full rationale.

Convention: one file per run, e.g. `MAP-4-test-run.md`, containing only the
factual result and how it was obtained (command run, exit status, pass/fail
counts) — not a narrative or justification for why it should be trusted.
