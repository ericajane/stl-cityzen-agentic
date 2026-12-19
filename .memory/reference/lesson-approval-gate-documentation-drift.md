---
classification: internal
project: proj-lessons
doc_type: process
---

# Agent contracts drift silently until a run actually hits the broken path

## What happened

An external review of the orchestrator workflow found two gaps between what
the agent definitions described and what the supporting artifacts or tool
grants actually supported. First, the two human-in-the-loop checkpoints
(plan approval, ticket-update confirmation) were described in
`.claude/agents/orchestrator.md` prose, but `docs/3.1/orchestration-diagram.md`
and `docs/routing-and-tool-grant-map.md` didn't show them as explicit gates —
so a reader of the diagram alone wouldn't know work was supposed to stop
there. Second, `.claude/agents/implementer.md` instructed the implementer to
fetch the planner's plan from persistent storage by `entry_id` — but the
planner holds no storage-write tool, so nothing in the pipeline ever writes
that entry. That contract could never be satisfied as written.

## What was learned

Both gaps existed because one artifact (agent prose) said one thing while
another artifact (the diagram, the routing map, the actual tool grants)
either didn't reflect it or structurally couldn't support it — and neither
gap was visible until a run actually reached that exact point. Documentation
that describes a multi-file contract (agent A hands something to agent B
through channel C) is only as reliable as its least-checked artifact; a plan
that reads correctly in one file can still be unimplementable if a different
file never grants the tool the plan depends on.

## How to apply it

When more than one document or config file jointly describes how a
multi-agent (or multi-service) handoff is supposed to work, check all of
them against each other — and against the actual tool/permission grants —
rather than trusting that one well-written description implies the rest are
consistent with it. Prefer the fix that requires no new grant or surface
area (here: passing the plan through verbatim as Markdown) over one that
makes the documentation "correct" by adding a new capability to match it,
unless the extra capability is independently justified.

## Source

`.memory/project/decisions/decision-011.md`, `docs/routing-and-tool-grant-map.md`.
