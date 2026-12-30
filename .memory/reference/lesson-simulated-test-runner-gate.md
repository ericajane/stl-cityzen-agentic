---
classification: internal
project: proj-lessons
doc_type: testing-practice
---

# A test gate is only as real as the signal behind it

## What happened

In the orchestrator pipeline (MAP-4, then again on MAP-5), the `tester`
subagent's `test_runner` tool returned placeholder "dummy test suite" PASS
output with no real per-test execution behind it — twice, in two separate
runs. On MAP-4, the tester noticed this itself and supplemented the
simulated result with a manual code-trace of the new tests. On MAP-5, the
review gate had already failed twice with no real test signal available, so
the orchestrator escalated to the human rather than calling the
project-manager on an unverified pass.

## What was learned

In both runs, the pipeline's designed "tester reports all tests passing"
acceptance gate could not actually be satisfied by anything the tester
produced on its own — the real confirmation came from the main session
running `npx nx test frontend` / `npx nx build frontend` outside the
subagent's sandbox and recording the output. That real run became, in
practice, a required step for every run through this pipeline, not an
optional double-check — without it, MAP-5 would have stayed escalated
indefinitely on a gate nothing could pass.

## How to apply it

When a pipeline step reports a pass/fail signal, check whether that signal
comes from something that actually executed, or from a tool that is only
capable of simulating one — the difference is invisible from the gate's
output alone ("PASS" looks the same either way) and only shows up if you go
look at what actually ran. If a role's only verification tool can't produce
real results in your environment, treat an independent, out-of-sandbox
execution as a required part of the process and document it as such, rather
than leaving it as an ad hoc workaround that has to be rediscovered each
run.

## Source

`docs/3.1/iteration-log.md` (Run 002 item 1, Run 004 items 2 and 6),
`docs/routing-and-tool-grant-map.md`.
