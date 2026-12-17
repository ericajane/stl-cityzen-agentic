# Decision 011 - Approval-gate visibility and planner/implementer contract fix

**Date:** 2026-12-17
**Review by:** 2027-03-17
**Status:** Active
**Owner:** Erica Knaup

**Decision:** Two fixes applied to the orchestrator workflow, from external
review feedback:

1. The two existing human-in-the-loop checkpoints (plan approval; ticket-update
   confirmation) are now shown explicitly as gates in
   `docs/3.1/orchestration-diagram.md` and `docs/routing-and-tool-grant-map.md`,
   not just in `.claude/agents/orchestrator.md` prose. Both artifacts now state
   that work stops at each gate until the human replies directly to the
   orchestrator's own paused turn, and that this is distinct from a subagent
   relaying a claim that approval already happened.
2. The planner-to-implementer contract is now internally consistent: the
   implementer consumes the planner's plan as Markdown, passed through
   verbatim by the orchestrator in the handoff brief — not fetched from
   persistent storage by `entry_id`. `.claude/agents/implementer.md` previously
   instructed the implementer to `list_entries`/`read_entry` a stored plan that
   nothing in the pipeline ever writes (the planner holds no storage-write
   tool), a contract that could never be satisfied as written.

**Rationale:** Both gaps were a mismatch between what the agent definitions
described and what the diagram/routing artifacts (or the tool grants
themselves) actually supported — the kind of drift that compounds silently
until a run actually hits the broken path. Fixing the diagram/routing map
closes the "how does approval reach the orchestrator" gap the same way
decision-010 closed the verified-fact gap: by naming the channel explicitly
rather than leaving it implicit. Fixing the implementer's plan-intake
instructions required picking one of two options (consume the Markdown
directly, or add a real store-then-fetch step via `write_entry`); the
Markdown option was chosen as the zero-new-tool-grant fix, since neither the
planner nor the orchestrator currently holds a storage-write tool and the
existing "standard sequence" in `orchestrator.md` already described passing
"plan + file list" straight through.

**Alternatives rejected:**
- Store-then-fetch via persistent storage: grant the planner (or orchestrator)
  `write_entry` so the plan is actually stored, and have the orchestrator pass
  `project_id`/`entry_id` to the implementer. Rejected as the bigger change —
  it touches `mcp/roles.allowlist.json` and a new tool grant for a role that
  today has none, to solve a problem the Markdown option solves with no new
  surface area.

**Related:** decision-010 (verified-fact channel) established the pattern of
naming a trust channel explicitly instead of leaving it implicit; this
decision applies the same treatment to the approval gates. See
`.claude/agents/orchestrator.md` ("Standard sequence", "Human-in-the-loop
checkpoints"), `.claude/agents/implementer.md` ("Responsibilities", "Handoff
expectations"), `docs/3.1/orchestration-diagram.md`, and
`docs/routing-and-tool-grant-map.md`.
