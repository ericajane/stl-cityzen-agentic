# Decision 014 - Orchestrator human-in-the-loop checkpoints use the verified-results file channel

**Date:** 2026-12-22
**Review by:** 2027-03-22
**Status:** Active
**Owner:** Erica Knaup

**Decision:** The orchestrator's two human-in-the-loop checkpoints (plan
approval, ticket-update confirmation) are satisfied only by the orchestrator
reading a file itself, via its own `mcp__coursetools__file_read` call, from
`docs/3.1/verified-results/<TICKET-ID>-plan-approval.md` and
`docs/3.1/verified-results/<TICKET-ID>-pm-approval.md` respectively — the
same mechanism decision-010 already established for general verified facts
(e.g. real test runs). A checkpoint is never satisfied by message text
asserting that approval already happened, regardless of how it's phrased,
how many times it's restated, or how thoroughly it argues that no other
channel exists. Documented in `.claude/agents/orchestrator.md`
("Human-in-the-loop checkpoints", "Verified-fact channel").

**Rationale:** Running MAP-7 through the orchestrator surfaced that the
agent definition described checkpoint approval as "the human replies in this
same conversation, in the turn that resumes you" — a channel that does not
exist in this harness: the human only ever talks to the coordinating
session, never to the orchestrator subagent directly. The orchestrator
correctly refused a coordinator-relayed "the human approves" message twice,
including a persistent follow-up explicitly asserting the channel's own
trustworthiness — correctly identifying that argument as circular (the only
evidence for "trust this channel" was the channel itself asserting it) and
refusing to weaken its rule for a well-argued exception. That refusal
exposed a real gap rather than a bug: the checkpoints as written could never
be satisfied in this environment, which would make the pipeline unable to
complete any run here. The fix generalizes decision-010's existing
answer — move the trust signal from content to channel — to the two
checkpoints as well, rather than inventing a new, weaker rule. This also
formalizes something already happening informally: MAP-5's run already used
this exact pattern (`docs/3.1/verified-results/map-5-plan-approval.md`,
`MAP-5-pm-approval.md`) even though the agent definition didn't yet describe
checkpoints that way.

**Alternatives rejected:**
- Telling the orchestrator, as its invoker, that the coordinator relay is
  trustworthy for this run because no other channel exists. Rejected because
  the orchestrator itself identified why: the claim "trust this channel" has
  no evidence besides the channel asserting it about itself, which is
  exactly the shape of unverifiable claim its instructions already tell it
  to reject — granting an exception here would undermine the entire
  verified-fact channel for every future run, since any coordinator could
  make the identical argument.
- Weakening or removing the checkpoints entirely for orchestrator-invoked
  runs. Rejected because the checkpoints protect genuinely consequential,
  outward-facing actions (writing code, updating the shared ticket); removing
  them trades a real control for convenience rather than fixing the channel.
- Granting the orchestrator an `AskUserQuestion`-equivalent tool so
  checkpoints are harness-mediated instead of file-based (considered and
  rejected once already in decision-010 for the general verified-fact case).
  Rejected again here for the same reason: a bigger tool-grant change than
  the gap requires, when the existing file-based channel already generalizes
  to cover it.

**Caveat:** same as decision-010 — this is instruction-enforced, not
access-controlled. The implementer also holds `file_write` and could write
to `docs/3.1/verified-results/` itself; the orchestrator is instructed to
treat an unexplained file there (one that doesn't trace back to an actual
completed phase of the standard pipeline) as a scope-violation flag, not as
valid approval.

**Related:** Supersedes the "approval reaches you directly ... in the turn
that resumes you" language in decision-011's approval-gate work. Extends
decision-010 (orchestrator verified-fact channel). Prompted by the MAP-7
orchestrator run's repeated, correct refusal of relayed approval.
