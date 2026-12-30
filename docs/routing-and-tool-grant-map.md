# Routing and Tool Grant Map

Last updated: 2026-12-20 (decision-013: server-side ceiling enforcement)

Reference map for the map-view-feature orchestration workflow: who the
orchestrator invokes, in what order, with what tools. Source of truth for
tool grants is each agent's frontmatter in `.claude/agents/*.md`, cross-checked
against `mcp/roles.allowlist.json` (the `coursetools` MCP server's own
authorization check — every `coursetools` tool call also carries a `role`
argument that the server validates independently of what the harness grants).

## Routing

| Role | Invoked by | When | Receives | Returns |
|---|---|---|---|---|
| **orchestrator** | the human | start of the workflow | feature request + repo path | final run summary → `docs/run-summary.md` |
| **planner** | orchestrator | 1st — start of standard sequence | feature request + repo path | plan + file list (Markdown) |
| *(gate)* | — | after planner, before implementer | plan shown to the human | human approval, as a direct reply to the orchestrator's paused turn — not a subagent relay |
| **implementer** | orchestrator | 2nd — after the plan-approval gate | plan + file list, passed through **verbatim as Markdown** (not an `entry_id` — the planner has no storage-write access, so the plan is never stored) | modified files |
| **reviewer** | orchestrator | 3rd — after implementer | modified files | review report |
| **tester** | orchestrator | 4th — after reviewer | modified files | pass/fail test results |
| *(gate)* | — | after tester reports all passing, before project-manager | assembled run summary shown to the human | human confirmation, as a direct reply to the orchestrator's paused turn — not a subagent relay |
| **project-manager** | orchestrator | 5th — last, after the ticket-update-confirmation gate | assembled run summary | ticket update confirmation |
| **researcher** | orchestrator | only on an external-documentation/research blocker raised by another subagent (e.g. implementer) — not part of the standard sequence | a single research question | findings document (answer, key facts, sources) |

### Loop-backs

| Trigger | Orchestrator action |
|---|---|
| Reviewer reports more than three issues | send review report to implementer as added input → re-run reviewer |
| Tester reports any failing test | send failures to implementer as added input → re-run tester |
| Plan states "no code change required" | skip implementer, go straight to reviewer |
| Same phase fails its gate twice in a row | halt and escalate to the human |
| Researcher's findings don't resolve the blocker | orchestrator may re-invoke researcher with a refined question, or escalate |

See `docs/3.1/orchestration-diagram.md` for the Mermaid version of this graph.

## Human approval gates

Work stops at these two points until the human responds — the orchestrator
must not invoke the next role in the meantime:

| Gate | After | Before | What satisfies it |
|---|---|---|---|
| Plan approval | planner returns plan + file list | implementer is invoked | the human replying directly to the orchestrator's own paused turn |
| Ticket-update confirmation | tester reports all tests passing | project-manager is invoked | the human replying directly to the orchestrator's own paused turn |

Both gates are satisfied only by a direct reply to the orchestrator's own
pause — never by a subagent's message claiming the human already approved or
confirmed something elsewhere. That distinction is the same one the
verified-fact channel below draws for facts; here it applies to approvals.
See `.claude/agents/orchestrator.md` ("Human-in-the-loop checkpoints").

## Planner-to-implementer contract

The planner holds no `file_write` and no storage-write tool (see grants
below), so its plan is never written to persistent storage. The orchestrator
passes the planner's Markdown plan (numbered steps + file list) through to the
implementer **verbatim**, as handoff content — not as a `project_id`/`entry_id`
pair to fetch. The implementer's own `read_entry`/`list_entries`/`write_entry`/
`update_entry` grants are for recording and revising its *own* implementation
decisions during the run, unrelated to receiving the plan. See
`.claude/agents/implementer.md` ("Responsibilities", "Handoff expectations").

## Tool grants

Tool identifiers follow `mcp__<server>__<tool_name>` (per `mcp/README.md`).
The `coursetools` server's real tool names are `file_read`, `file_write`,
`codebase_search`, `shell`, `test_runner`, `task_tracker`, `web_search`
(underscore-separated — see `mcp/coursetools_server.py`).

| Role | Granted | Explicitly denied |
|---|---|---|
| orchestrator | `Agent`, `mcp__coursetools__file_read`, `mcp__coursetools__file_write` | `codebase_search`, `shell`, `test_runner`, `task_tracker`, `web_search` |
| planner | `file_read`, `codebase_search`, `mcp__retrieval__retrieve` | `file_write`, `shell`, `test_runner`, `task_tracker`, `web_search`, all `mcp__storage__*` |
| implementer | `file_read`, `file_write`, `codebase_search`, plus `mcp__storage__read_entry`/`list_entries`/`write_entry`/`update_entry`, `mcp__retrieval__retrieve` | `shell`, `test_runner`, `task_tracker`, `mcp__storage__delete_entry` |
| reviewer | `file_read`, `codebase_search`, `mcp__retrieval__retrieve` | `file_write`, `shell`, `test_runner`, `task_tracker`, `web_search`, all `mcp__storage__*` |
| **tester** | **`file_read`, `test_runner`** | **`file_write`, `codebase_search`, `shell`, `task_tracker`, `web_search`, all `mcp__storage__*`/`mcp__retrieval__*`** |
| project-manager | `task_tracker` | `file_read`, `file_write`, `codebase_search`, `shell`, `test_runner`, `web_search`, all `mcp__storage__*`/`mcp__retrieval__*` |
| **researcher** | **`web_search`** | **`file_read`, `file_write`, `codebase_search`, `shell`, `test_runner`, `task_tracker`, all `mcp__storage__*`/`mcp__retrieval__*`** |

`shell` is granted to no role (`mcp/roles.allowlist.json` lists an empty
allow-list for it workspace-wide).

## Storage and retrieval access (per role)

Added per decision-012, after a review of every role's bounded
responsibility against the `storage` and `retrieval` MCP servers
(`mcp/storage/SCHEMA.md`, `mcp/retrieval/SCHEMA.md`). No role is granted both
servers' full operation set by default — each grant below is scoped to what
that role's responsibility actually requires, and a blank "Storage ops"
column means the role gets none.

| Role | Storage ops | Retrieval (`retrieve`) | Classification ceiling | Why |
|---|---|---|---|---|
| orchestrator | none | none | n/a | Routes and assembles; never reads code or corpora directly, so neither server applies. |
| planner | none | **Yes** — retrieves permitted prior lessons before proposing a plan | `internal` | Needs to check the `proj-lessons` corpus for relevant past decisions/gotchas before planning, but never records anything and has no live per-run entries to read — storage access would be unused capability. |
| implementer | `read_entry`, `list_entries`, `write_entry`, `update_entry` (no `delete_entry`) | **Yes** — consults the corpus for format/decision/gotcha lookups while coding | `internal` | Writes `"decision"` entries for choices made and `"lesson"` entries for what was learned, and may revise either; needs the corpus to confirm prior conventions before implementing. No delete — records must not be removed. |
| reviewer | none | **Yes** — retrieves relevant standards or prior lessons while evaluating | `internal` | Needs the corpus to check the implementer's change against known standards/gotchas, but makes no storage records of its own — it proposes, it doesn't persist. |
| tester | none | none | n/a | Runs tests against files it's handed; no bounded responsibility touches either server. |
| project-manager | none | none | n/a | Updates the ticket tracker only; has no reason to read or write either server. |
| researcher | none | none | n/a | Answers one external web-research question; out of scope for both servers by design. |

Three responsibilities were assigned deliberately to name a single owner for
each, rather than leaving them ambiguous across roles:

- **Retrieve permitted prior lessons before deciding how the work should
  proceed** → Planner, at the start of its one pass.
- **Record a new lesson learned during the work** → Implementer, the only
  role that creates or modifies code, via a `"lesson"`-typed `write_entry`
  alongside its existing `"decision"` entries.
- **Retrieve relevant standards or prior lessons while evaluating the
  result** → Reviewer, while producing its review report.

### Ceiling enforcement: now server-verified (decision-013)

Every role above with `retrieve` access is pinned to `classification_ceiling:
"internal"` via a `retrieval: ceiling: internal` field in that role's own
frontmatter (`.claude/agents/planner.md`, `reviewer.md`, `implementer.md`).
As of decision-013, this is backed by a real server-side check, not only a
declared convention: `mcp/retrieval/server.py`'s `retrieve` tool now requires
a `calling_role` argument and computes
`effective_ceiling = min(classification_ceiling, ROLE_CEILINGS[calling_role])`
via `resolve_ceiling()`, where `ROLE_CEILINGS` is loaded from
`mcp/retrieval/roles.allowlist.json` — the same allow-list pattern
`mcp/coursetools_server.py` already used for its own tools
(`mcp/roles.allowlist.json`), applied here to a ceiling instead of a binary
allow/deny. A role that requests a higher ceiling than it's allowed is
silently clamped back down inside the server itself; this holds regardless
of what that role's own instructions say, and regardless of whether the
role's frontmatter is correctly set. A `calling_role` missing from the
allow-list defaults to the most restrictive ceiling (`public`) rather than
full access.

This closes the specific gap named in the original version of this section:
previously, `classification_ceiling` was a caller-supplied argument the
server trusted outright, the same shape of gap decision-010 named for the
orchestrator's verified-fact channel. That channel remains
instruction-enforced only (an out-of-scope `file_write` by the implementer is
still only caught by convention, not blocked). Ceiling enforcement for
`retrieve` no longer has that shape.

What else is independently enforced, regardless of what a role's
instructions say: whether a role may call `retrieve` or any
`mcp__storage__*` tool *at all*. That is gated by Claude Code's own
`tools`/`disallowedTools` frontmatter mechanism — the same mechanism that
already keeps `shell` unreachable by any role.

### Write-operation enforcement: now server-verified (decision-018)

Decision-013 deliberately scoped a storage-side fix out of its own pass:
storage has no classification-ceiling concept to clamp, so the only
analogous control it could gain was "a `coursetools`-style per-operation
allow/deny" — left as a named, out-of-scope gap at the time. Decision-018
closes that gap: `mcp/storage/server.py`'s `write_entry`, `update_entry`, and
`delete_entry` now each require a non-empty `calling_role` (no default) and
call a new `authorize(operation, calling_role)` before touching the
database, checking the role against that operation's entry in
`mcp/storage/roles.allowlist.json`:

```json
{
  "write_entry": ["implementer"],
  "update_entry": ["implementer"],
  "delete_entry": []
}
```

This is the same allow-list shape `mcp/coursetools_server.py` already uses
for its own tools (`mcp/roles.allowlist.json`), applied here to storage's
three write-class operations instead of a binary per-tool gate. An
unauthorized or missing-role call now fails with a `PermissionError` before
any row is read or written, and before an audit line is appended — this is
why `b80190b6-4778-4bcd-894a-e5fd5396d70a` (a `proj-lessons` entry logged
with `calling_role: "unknown"`, found while checking memory persistence)
could happen before this fix and cannot happen the same way after it:
`calling_role` was previously optional audit-only metadata defaulting to
`"unknown"`, now it's a required, server-checked gate.

`read_entry` and `list_entries` are unchanged — they take no `calling_role`
and remain gated only by Claude Code's `tools`/`disallowedTools` mechanism,
same as before. `delete_entry`'s allow-list is empty, matching every current
role's actual grant (no `.claude/agents/*.md` grants `delete_entry`), so the
tool is server-side unreachable by any role today, not just
convention-denied.

Same caveat as decision-013's `calling_role` for `retrieve`: this is still a
caller-supplied string, not an authenticated identity. The fix stops a
missing or unlisted role from silently succeeding; it does not stop a caller
from passing `calling_role: "implementer"` when it isn't actually running as
the implementer. Closing that would need the calling role established by
something the caller can't choose for itself — e.g. a credential issued when
each subagent is spawned and checked server-side — which is a materially
larger change than this decision makes.

## Verified-fact channel (orchestrator)

Added after Run 002 (`docs/3.1/iteration-log.md`) surfaced that the
orchestrator has no direct line to the human — it correctly refused to accept
a real test-run result relayed to it as message text, since it can't
distinguish a legitimate relay from an injected claim.

Convention: the orchestrator may label a fact "verified" only if it read it
itself, via its own `mcp__coursetools__file_read` call, from a path under
`docs/3.1/verified-results/`. A claim relayed as message text — however
detailed or well-sourced it appears — is always labeled "reported, not
independently verified by this role" in the orchestrator's output, regardless
of content.

This is instruction-enforced, not access-controlled: `implementer` also holds
`file_write` and could write to that path. The mitigation is that doing so
would be an out-of-scope action for that role, and the orchestrator is
instructed to treat an unexplained file under that path as a flag-worthy scope
violation rather than as trustworthy evidence. See `.claude/agents/orchestrator.md`
("Verified-fact channel") and `.memory/project/decisions/decision-010.md`.

## Allow-list cross-check (`mcp/roles.allowlist.json`)

| Tool | Allowed roles (server-side) | Matches grants above? |
|---|---|---|
| `file_read` | planner, implementer, reviewer, tester, orchestrator | Yes |
| `file_write` | implementer, orchestrator | Yes |
| `codebase_search` | planner, implementer, reviewer | Yes |
| `shell` | *(none)* | Yes — no role grants it |
| `test_runner` | tester | Yes |
| `task_tracker` | project-manager | Yes |
| `web_search` | researcher | Yes — now that `researcher` exists, the allow-list entry added for it (`mcp/roles.allowlist.json` already reserved `web_search` for `researcher` before this agent was created) is satisfied |
