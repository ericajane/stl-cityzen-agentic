# Decision 012 - Storage/retrieval access review and three lesson-handling responsibilities

**Date:** 2026-12-20
**Review by:** 2027-03-20
**Status:** Active
**Owner:** Erica Knaup

**Decision:** Reviewed every role's `storage`/`retrieval` MCP access against
its bounded responsibility (`mcp/storage/SCHEMA.md`, `mcp/retrieval/SCHEMA.md`).
Three changes were made, each granting the narrowest access that satisfies one
named responsibility:

1. **Planner** gains `mcp__retrieval__retrieve` only (`retrieval: ceiling:
   internal` in its frontmatter), no storage access. It now retrieves
   permitted prior lessons from the `proj-lessons` reference corpus before
   proposing a plan.
2. **Implementer** keeps its existing storage grants
   (`read_entry`/`list_entries`/`write_entry`/`update_entry`, no
   `delete_entry`) and `retrieve` access, with one addition: it may now write
   a `"lesson"`-typed entry (alongside its existing `"decision"`-typed
   entries) when the work surfaces something worth recording. Not mandatory
   every run.
3. **Reviewer** gains `mcp__retrieval__retrieve` only (same ceiling pin), no
   storage access. It now retrieves relevant standards or prior lessons while
   evaluating the implementer's changes, citing a `source_document` for any
   finding it informs.

Orchestrator, Tester, Project Manager, and Researcher receive no
storage/retrieval access — none of their bounded responsibilities touch
either server. No role was granted both servers' full operation set by
default; each grant maps to one stated need.

**Rationale:** The assignment's three required responsibilities map cleanly
onto existing roles without inventing new ones: "retrieve permitted prior
lessons before deciding how the work should proceed" is exactly what the
Planner does first and only once; "record a new lesson learned" belongs to
the Implementer because it is the only role that creates or modifies code;
"retrieve relevant standards or prior lessons while evaluating" belongs to
the Reviewer because evaluating the result against known patterns is its
entire job. Storage access was deliberately withheld from Planner and
Reviewer: "permitted" in the first responsibility specifically means
ceiling-gated — a concept that only exists on the `retrieval` server, since
the `storage` server rejects `confidential`/`secret` writes outright and so
never holds anything a ceiling would need to filter. Giving either role
storage access would have been unused capability, not a bounded need.

**Alternatives rejected:**
- Giving the Reviewer read access to the Implementer's storage entries
  (`read_entry`/`list_entries`) in addition to `retrieve`, so it could see
  this run's own recorded decisions/lessons directly. Rejected as unnecessary
  — the orchestrator's handoff to the Reviewer already includes the modified
  files and can include the relevant `entry_id`s as context if needed; adding
  a live-storage-read grant for a role whose job is evaluating *files*, not
  *records*, would widen scope without a corresponding responsibility.
- Making a `"lesson"` entry mandatory on every Implementer run (e.g. one lesson
  per ticket, always). Rejected — this would manufacture lessons, like the
  reviewer-feedback that grounded `proj-lessons` warned against doing when
  drafting lesson documents; a lesson entry should exist only when something
  was actually learned.
- Treating `retrieval: ceiling: internal` as a verified technical control.
  Investigated directly: `mcp/retrieval/server.py`'s `retrieve` tool accepts
  `classification_ceiling` as a caller-supplied argument with no server-side
  check against the calling role (no `roles.allowlist.json`-equivalent for
  either `storage` or `retrieval`, unlike `coursetools`). The ceiling pin is a
  declared configuration convention — the same shape of gap decision-010
  already named for the verified-fact channel — not an independent guarantee.
  What *is* independently enforced is tool-level access itself, via Claude
  Code's `tools`/`disallowedTools` frontmatter, regardless of a role's
  instructions.

**Related:** decision-010 (verified-fact channel; same "name the gap
explicitly" pattern applied to a different trust boundary), decision-011
(approval-gate/diagram-drift fix; this decision updates
`docs/3.1/orchestration-diagram.md` and `docs/routing-and-tool-grant-map.md`
alongside the agent frontmatter for the same reason — so the diagram and the
routing map don't silently drift from what the agent definitions actually
grant). See `docs/routing-and-tool-grant-map.md` ("Storage and retrieval
access (per role)") for the full per-role table.
