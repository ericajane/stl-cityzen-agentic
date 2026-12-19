---
classification: confidential
project: proj-lessons
doc_type: process
---

# The orchestrator's verified-fact channel is enforced by instruction, not by access control

## What happened

Run 002 of the orchestrator pipeline surfaced a real trust-boundary gap: the
orchestrator correctly refused to accept a relayed claim that a real test
run had passed — even though the claim was true, backed by pasted real tool
output and a coherent explanation — because it had no way to distinguish a
legitimate relay from an injected claim arriving through the same message
channel. That refusal was correct, but it also meant a genuinely-verified
fact had no way to ever reach the orchestrator's own account. Decision-010
closed that gap by moving the trust signal from content ("does this claim
look credible") to channel: the orchestrator may label a fact "verified"
only if it reads it itself, via its own file-read call, from a path under
`docs/3.1/verified-results/`.

## What was learned

This fix is enforced entirely by the orchestrator's own instructions — it is
not backed by any technical access control. The `implementer` role holds
`file_write` and is fully able to write a file into
`docs/3.1/verified-results/` itself, which is exactly the path the
orchestrator treats as first-hand evidence. Nothing in the file system or
the tool grants stops that. The only mitigation is that doing so would be
visibly out of scope for the implementer role, and the orchestrator is
instructed to treat an unexplained file in that path as a scope-violation
flag rather than as trustworthy evidence by default. In other words: the
control holds only as long as every role continues to follow its own
written scope, and as long as the orchestrator's instructions to be
suspicious of out-of-band files in that directory remain intact and are
actually followed. A pipeline run that skipped reading the orchestrator's
own instructions, or a role willing to write outside its documented scope,
would not be stopped by anything other than that convention.

## How to apply it

Before relying on a "verified-fact channel" or similar trust boundary in any
agent pipeline, check whether it is backed by an actual permission
boundary (a role that structurally cannot write to the trusted path) or
only by convention (a role that technically could, but is instructed not
to). Treat the latter as a known, accepted residual risk — worth tightening
with a real permission change (e.g. restricting `file_write` scope by path,
not just by role name) if the pipeline's threat model includes a subagent
that might not follow its own instructions, rather than treating the
instruction-level fix as equivalent to an access-controlled one.

## Source

`.memory/project/decisions/decision-010.md`, `docs/routing-and-tool-grant-map.md`
("Verified-fact channel"), `docs/3.1/iteration-log.md` (Run 002, item 8 and
"Issues / improvements identified" item 2).
