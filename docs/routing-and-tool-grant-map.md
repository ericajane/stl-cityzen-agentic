# Routing and Tool Grant Map

Last updated: 2026-12-17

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
| planner | `file_read`, `codebase_search` | `file_write`, `shell`, `test_runner`, `task_tracker`, `web_search` |
| implementer | `file_read`, `file_write`, `codebase_search`, plus `mcp__storage__read_entry`/`list_entries`/`write_entry`/`update_entry`, `mcp__retrieval__retrieve` | `shell`, `test_runner`, `task_tracker`, `mcp__storage__delete_entry` |
| reviewer | `file_read`, `codebase_search` | `file_write`, `shell`, `test_runner`, `task_tracker`, `web_search` |
| **tester** | **`file_read`, `test_runner`** | **`file_write`, `codebase_search`, `shell`, `task_tracker`, `web_search`** |
| project-manager | `task_tracker` | `file_read`, `file_write`, `codebase_search`, `shell`, `test_runner`, `web_search` |
| **researcher** | **`web_search`** | **`file_read`, `file_write`, `codebase_search`, `shell`, `test_runner`, `task_tracker`** |

`shell` is granted to no role (`mcp/roles.allowlist.json` lists an empty
allow-list for it workspace-wide).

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
