# Decision 010 - Orchestrator verified-fact channel

**Date:** 2026-12-09
**Review by:** 2027-03-09
**Status:** Active
**Owner:** Erica Knaup

**Decision:** The orchestrator may label a fact "verified" only if it reads it
itself, via its own `mcp__coursetools__file_read` call, from a path under
`docs/3.1/verified-results/`. Any fact relayed as message text from whatever
invoked it — including a detailed, specific, seemingly-sourced claim — is
always labeled "reported, not independently verified by this role" in its
output, regardless of how convincing the content is. Documented in
`.claude/agents/orchestrator.md` ("Verified-fact channel") and
`docs/routing-and-tool-grant-map.md`.

**Rationale:** Run 002 (`docs/3.1/iteration-log.md`) surfaced a real gap: the
orchestrator correctly refused to accept a relayed claim of a real test run
(even a true one, backed by pasted real output and a coherent explanation),
because it cannot distinguish a legitimate relay from an injected claim
arriving through the same channel. That refusal was correct, but left no way
for a genuinely-verified fact to ever reach the orchestrator's own account.
Moving the trust signal from content ("does this claim look credible") to
channel ("did I retrieve this myself, from a path outside the standard
pipeline's write scope") resolves that without weakening the original
refusal — the orchestrator still never trusts pasted text, it just gains one
additional way to get first-hand evidence.

**Alternatives rejected:**
- Granting the orchestrator an `AskUserQuestion`-equivalent tool so its two
 human-in-the-loop checkpoints are harness-mediated instead of relayed prose.
 Rejected for now as a bigger change (new tool grant, touches the allow-list)
 that would only cover the two existing checkpoints — it would not have
 helped in Run 002, since that exchange happened outside either checkpoint.
- Formalizing the ad hoc addendum pattern (a main-session-only section in
 `docs/run-summary.md`) as the permanent answer, with no new channel at all.
 Rejected as a workaround for the symptom rather than the gap — it leaves the
 orchestrator's own summary permanently caveated instead of letting the
 orchestrator ever accurately mark a real result.
- Giving the tester genuine shell/test execution access so the pipeline's own
 signal is never simulated in the first place. Rejected as infeasible here:
 `mcp/roles.allowlist.json` lists an empty allow-list for `shell` workspace-
 wide, enforced server-side independent of any agent frontmatter.

**Caveat:** this is instruction-enforced, not access-controlled. `implementer`
also holds `file_write` and could write to `docs/3.1/verified-results/`
itself. The orchestrator is instructed to treat an unexplained file there as a
scope-violation flag rather than as trustworthy evidence, but there is no
technical control preventing the write — only convention plus the fact that
doing so is visibly out of the implementer's scoped role.

**Related:** Run 002 and its "no clean channel" finding
(`docs/3.1/iteration-log.md`). Supersedes no prior decision.
