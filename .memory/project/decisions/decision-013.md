# Decision 013 - Server-side role-to-ceiling enforcement for retrieve

**Date:** 2026-12-20
**Review by:** 2027-03-20
**Status:** Active
**Owner:** Erica Knaup

**Decision:** `mcp/retrieval/server.py`'s `retrieve` tool now requires a
`calling_role` argument (no default) and computes the effective ceiling as
`min(classification_ceiling, ROLE_CEILINGS[calling_role])` via a new
`resolve_ceiling()` function, before any filtering happens. `ROLE_CEILINGS`
is loaded at startup from a new file, `mcp/retrieval/roles.allowlist.json`
(override: `RETRIEVAL_ROLE_CEILINGS`), mapping `planner`, `implementer`, and
`reviewer` to `internal`, plus a `ground-truth-verifier` role mapped to
`secret` for out-of-band verification (see Caveat). A `calling_role` absent
from the file defaults to the most restrictive ceiling (`public`) and logs a
warning. This mirrors `mcp/coursetools_server.py`'s existing
`authorize()`/`mcp/roles.allowlist.json` pattern, applied to a ceiling value
instead of a binary allow/deny.

**Rationale:** decision-012 documented that `retrieval: ceiling: internal` in
each role's frontmatter was a declared convention, not a verified control —
`mcp/retrieval/server.py` accepted `classification_ceiling` as a
caller-supplied argument with no check against the calling role, unlike
`coursetools`'s own allow-list. The assignment this corpus/pipeline review
was done for requires that "classification ceilings and tool restrictions
must be enforced through the role and system configuration, not only
described in the agent's instructions." Tool-level restrictions already met
that bar (Claude Code's `tools`/`disallowedTools` frontmatter genuinely gates
whether a role can call `retrieve` at all). Ceiling-level restriction did
not, until this change. Implementing it directly in `retrieve()` — rather
than leaving it as a documented limitation — closes the gap at its actual
source instead of describing around it.

**Alternatives rejected:**
- Leaving the gap documented (as decision-012 did) rather than fixing it.
  Rejected once explicitly asked for a real fix — documenting a known gap is
  the right call when the fix is out of scope or the risk is accepted (as
  with the orchestrator's verified-fact channel in decision-010, which
  remains instruction-enforced), but here the fix was in scope and
  low-complexity: one new function, one new config file, mirroring a pattern
  already proven in this same codebase.
- Making `calling_role` optional with a default of `"unknown"` (mirroring
  `mcp/storage/server.py`'s audit-only `calling_role` parameter). Rejected:
  storage's `calling_role` has no security role — it's audit metadata only,
  since storage never accepts anything above `internal` in the first place.
  Here, `calling_role` is security-relevant, so defaulting it would mean the
  control silently does nothing for any caller that forgets to pass it.
  Requiring it (no default) matches `coursetools`'s own `role: str`
  parameter, which is likewise required on every tool.
- Rejecting the call outright when `classification_ceiling` exceeds the
  role's allowed maximum, instead of silently clamping it. Rejected because
  `mcp/retrieval/SCHEMA.md` already describes ceiling enforcement as
  filtering results down to a ceiling, not erroring on a disallowed request —
  clamping is consistent with that existing behavior and with the "pin"
  language already used to describe this control before it was real.
- Adding a `calling_role` allow-list check to `mcp/storage/server.py` too, in
  the same pass. Rejected as a separate decision: storage has no
  classification-ceiling concept to enforce (it rejects `confidential`/
  `secret` writes outright, and reads are not ceiling-filtered at all), so
  there is nothing analogous to clamp there — the only thing storage could
  gain is a `coursetools`-style per-operation allow/deny, which is a
  different kind of control than the one this decision closes.

**Caveat:** `ground-truth-verifier` is not a pipeline subagent — no
`.claude/agents/*.md` grants it, and it exists only so a human or grading
script can call `retrieve` with an elevated ceiling to confirm a document
really is a strong semantic match before confirming that ceiling enforcement
correctly excludes it at a lower ceiling (see `docs/retrieval-ground-truth.md`
Q9's two-ceiling check). Its presence in `roles.allowlist.json` is itself
access that should be reviewed if this moves beyond a course exercise — in
particular, nothing stops a pipeline role from passing
`calling_role: "ground-truth-verifier"` to borrow its ceiling, since
`calling_role` is caller-supplied text, not an authenticated identity. Real
deployment would need the calling role to be established by something the
caller can't spoof (e.g. the invoking harness setting it, as Claude Code's
own `tools`/`disallowedTools` mechanism does for tool access), not supplied
as a plain string argument.

**Related:** decision-010 (verified-fact channel — same "declared vs.
verified" distinction, left instruction-enforced by choice, unlike this one),
decision-012 (the access review that first named this gap). See
`mcp/retrieval/SCHEMA.md` ("Classification enforcement") and
`docs/routing-and-tool-grant-map.md` ("Ceiling enforcement: now
server-verified").
