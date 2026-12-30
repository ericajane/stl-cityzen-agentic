# Decision 018 - Server-side role-to-operation enforcement for storage writes

**Date:** 2026-12-29
**Review by:** 2027-03-29
**Status:** Active
**Owner:** Erica Knaup

**Decision:** `mcp/storage/server.py`'s `write_entry`, `update_entry`, and
`delete_entry` now each require a non-empty `calling_role` argument (no
default) and call a new `authorize(operation, calling_role)` function before
any database access, which rejects the call unless `calling_role` is on that
operation's entry in a new file, `mcp/storage/roles.allowlist.json`
(override: `STORAGE_ROLE_ALLOWLIST`):

```json
{
  "write_entry": ["implementer"],
  "update_entry": ["implementer"],
  "delete_entry": []
}
```

This mirrors `mcp/coursetools_server.py`'s existing `authorize()`/
`mcp/roles.allowlist.json` pattern, applied here as a per-operation
allow/deny rather than a ceiling clamp (the shape decision-013 used for
`retrieve`, since storage has no ceiling concept to clamp). `read_entry` and
`list_entries` are unchanged.

**Rationale:** Found while checking memory persistence across sessions: a
`proj-lessons` entry (`b80190b6-4778-4bcd-894a-e5fd5396d70a`, a `decision`
entry recorded as part of MAP-7 follow-up work) was logged with
`calling_role: "unknown"` rather than `"implementer"`. Investigation showed
this wasn't a security breach in itself — `write_entry`'s `calling_role` was
optional audit-only metadata, defaulting to `"unknown"` when a caller
omitted it, with no check against who was actually allowed to write. That
is, prior to this decision, *nothing* enforced decision-012's stated
storage-access grants (implementer: write/update, no role: delete) at the
server; the only real gate was Claude Code's `tools`/`disallowedTools`
frontmatter, which a direct MCP call (from this session, or any other caller
with network access to the server) bypasses entirely. Decision-013
explicitly named this as a follow-up ("a `coursetools`-style per-operation
allow/deny") and scoped it out of its own pass as a separate decision; this
is that decision.

**Verification:** Restarted the live `storage` MCP server process (PID
replaced) to load the new code, then ran live calls against `proj-inttest`
(the existing scratch project from the prior storage/retrieval integration
test):
- `write_entry(calling_role="implementer")` → succeeded, `entry_id` returned.
- `write_entry(calling_role="reviewer")` → rejected: "role 'reviewer' is not
  on the allow-list for write_entry. Allowed roles: ['implementer']."
- `write_entry(calling_role="")` → rejected: "calling_role must be a
  non-empty string."
- `write_entry()` with `calling_role` omitted entirely → rejected at the
  tool-call layer: "Missing required argument: calling_role" (no default
  means the field is now required end-to-end, not just inside the function
  body).
- `update_entry(calling_role="reviewer")` → rejected; `update_entry
  (calling_role="implementer")` → succeeded.
- `delete_entry(calling_role="implementer")` → rejected: "Allowed roles:
  none." (matches every current agent definition — no role is granted
  `delete_entry` today).
- `read_entry`/`list_entries` → unaffected, no regression.

**Alternatives rejected:**
- Leaving the gap as a documented limitation (as decision-013 did when it
  scoped this out). Rejected once explicitly asked for a fix — the same
  reasoning decision-013 itself used: the fix was in scope and
  low-complexity, mirroring a pattern already proven twice in this codebase
  (`coursetools_server.py`, then `retrieval/server.py`).
- Rejecting an unlisted/missing role only with a warning (mirroring
  `retrieve`'s "default to the most restrictive ceiling" behavior for an
  unknown role). Rejected: storage writes are a binary allow/deny, not a
  ceiling to clamp — there's no "most restrictive write" to fall back to
  short of refusing the call outright.
- Also requiring `calling_role` on `read_entry`/`list_entries`. Rejected as
  out of scope: those operations carry no audit line and no write-class
  risk today (`SCHEMA.md` already documents reads as unaudited), and
  decision-012's "no storage access" for planner/reviewer is already
  enforced by `disallowedTools` for the only two roles that would be
  affected. Adding it would be an API-shape change with no corresponding
  named gap, unlike the three operations this decision covers.

**Caveat:** Same caveat decision-013 named for `retrieve`: `calling_role` is
still a caller-supplied string, not an authenticated identity. This decision
stops an unlisted or missing role (including the pre-fix `"unknown"`
default) from silently succeeding; it does not stop a caller from passing
`calling_role: "implementer"` when it is not actually running as the
implementer — nothing in this system binds `calling_role` to an actual
invocation identity. Closing that fully would require the calling role to
be established by something the caller can't choose for itself (e.g. a
credential minted when each subagent is spawned and verified server-side),
which is a materially larger change left undone here, same as decision-013
left it for `retrieve`.

**Related:** decision-012 (the access review that first stated these grants
as convention), decision-013 (the retrieval-side fix that named this gap and
scoped it out as a separate decision). See `mcp/storage/SCHEMA.md` ("Role
enforcement") and `docs/routing-and-tool-grant-map.md` ("Write-operation
enforcement: now server-verified").
