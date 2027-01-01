# Decision 023 - Name the task_tracker simulation gap, parallel to the Tester's test_runner gap

**Date:** 2026-12-31
**Review by:** 2027-03-31
**Status:** Active
**Owner:** Erica Knaup

**Decision:** Documenting, for the first time, that `mcp__coursetools__task_tracker`
(the Project Manager's only tool) is a simulated stub — identical in kind to
the already-documented `test_runner` gap (`lesson-simulated-test-runner-gate.md`),
just never named for this role. `mcp/coursetools_server.py:160-163`:

```python
def task_tracker(role: str, ticket_id: str, status: str = "done", note: str = "") -> str:
    """Simulate updating a shared work ticket."""
    authorize("task_tracker", role)
    return f"Ticket {ticket_id} updated to {status}. Note: {note or 'No note provided.'}"
```

It authorizes the call, then returns a canned acknowledgment string. It
never reads or writes `docs/tickets.md` (or any other file). Verified by
direct `git diff`/`git status` on `docs/tickets.md` immediately after the
MAP-6 project-manager run reported "Ticket MAP-6 updated to Done" — the
file had zero changes. Manually corrected `docs/tickets.md`'s MAP-6 row and
section header to `Done` as part of this decision, the same way MAP-7 and
DATA-1 evidently were (both already show `Done` in this file, which
task_tracker could not have produced on its own).

**Rationale:** `lesson-simulated-test-runner-gate.md` already names this
exact shape of problem for the Tester role and establishes the fix: treat
an out-of-sandbox, human/top-level-session action as a required part of
the process, not an optional double-check, and document it as such. That
precedent was never extended to the Project Manager/`task_tracker`, so the
same gap sat silently unnoticed — MAP-7 and DATA-1's ticket updates were
evidently done manually by whoever ran those tickets, without ever writing
down that `task_tracker`'s own "Ticket updated" response is not real
confirmation. This decision closes that silent gap the same way the
Tester's was closed: by naming it explicitly, not by asking the
Project Manager to behave differently (its own tool genuinely cannot do
more than it does; asking it to "really" update the ticket would just be
another instruction layered over a server-side limitation, the opposite of
`assignment3.2.md` Step 6's "make the change at the enforcement point").

**Alternatives rejected:**
- Changing `task_tracker`'s server implementation to actually write
  `docs/tickets.md`. Rejected for this decision — `coursetools_server.py`
  is explicitly described as "a safe stand-in for course tools" (module
  docstring) and deliberately simulates several operations (`test_runner`
  too); changing its fidelity is a bigger, separate call about the course
  harness's design, not something to do silently as a side effect of one
  ticket's completion. Flagging it as a real option for a future decision if
  this keeps needing manual correction.
- Leaving it undocumented since MAP-7/DATA-1 "worked out" via manual edits
  anyway. Rejected — an undocumented manual workaround is exactly the
  silent-gap shape this project's own conventions (decision-010, the
  Tester-gate lesson) already treat as something to name, not something to
  quietly keep doing.

**Related:** `lesson-simulated-test-runner-gate.md` (the parallel gap for
the Tester role), decision-012/013/018 (role/tool access review this
pipeline has gone through), `docs/3.1/verified-results/MAP-6-pm-approval.md`
(the human checkpoint that approved this ticket update; the checkpoint
itself was satisfied correctly — this decision is about what happened
*after* that checkpoint, inside the Project Manager's own tool).
