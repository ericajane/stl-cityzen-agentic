# Orchestration Diagram - Map View Workflow

This file uses Mermaid because GitHub and GitLab can render Mermaid diagrams directly inside Markdown.

```mermaid
graph TD
    H[("Human<br/>Approval authority")]
    P[Parent / Orchestrator<br/>Sequences work, evaluates outputs, and decides when to loop, skip, or escalate]
    PL[Planner<br/>Produces an ordered plan and file list]
    G1{{"GATE: plan approval<br/>work stops until the human replies"}}
    IM[Implementer<br/>Writes code according to the plan]
    RV[Reviewer<br/>Read-only review of proposed changes]
    TS[Tester<br/>Runs tests and reports pass/fail]
    G2{{"GATE: ticket-update confirmation<br/>work stops until the human replies"}}
    PM[Project Manager<br/>Updates the ticket status]
    RS[Researcher<br/>Answers external documentation questions]

    P -->|Feature request + repo path| PL
    PL -->|Plan document + file list| P

    P --> G1
    G1 -->|Plan shown for approval| H
    H -->|Approval, direct reply to the paused orchestrator| G1
    G1 -->|Only after approval: plan + file list| IM
    IM -->|Modified files| P

    P -->|Modified files| RV
    RV -->|Review report| P
    RV -->|More than three issues| P
    P -->|Review report as added input| IM

    P -->|Modified files| TS
    TS -->|Test results| P
    TS -->|Failing tests, if any| P
    P -->|Failures as added input| IM

    TS --> G2
    G2 -->|Run summary shown for confirmation| H
    H -->|Confirmation, direct reply to the paused orchestrator| G2
    G2 -->|Only after confirmation: assembled run summary| PM
    PM -->|Ticket update confirmation| P

    IM -->|Research blocker, if needed| P
    P -->|Single research question| RS
    RS -->|Findings document| P
    P -->|Findings as added input| IM
```

## Handoff summary

1. The parent invokes the `planner` with the feature request and repository path.
2. **Gate — plan approval:** the parent pauses and shows the plan to the human.
   Work stops here; the parent does not invoke the `implementer` until the
   human replies directly to the parent's own paused turn with approval. This
   is not satisfied by any subagent relaying a claim that approval already
   happened elsewhere.
3. Only after that approval, the parent sends the plan and file list to the
   `implementer`, passed through verbatim as Markdown (the planner has no
   storage-write access, so nothing is fetched by `entry_id`).
4. The parent sends modified files to the `reviewer`.
5. The parent sends modified files to the `tester`.
6. **Gate — ticket-update confirmation:** once the tester reports all tests
   passing, the parent pauses and shows the assembled run summary to the
   human. Work stops here; the parent does not invoke the `project-manager`
   until the human replies directly to the parent's own paused turn with
   confirmation.
7. Only after that confirmation, the parent sends the assembled run summary to
   the `project-manager`.
8. The parent invokes the `researcher` only when another role raises an external-documentation blocker.
9. If the `tester` reports any failing test, the parent sends the failures back
   to the `implementer` as added input, then re-sends the updated modified
   files to the `tester`.
10. If the `reviewer` reports more than three issues, the parent sends the
    review report back to the `implementer` as added input, then re-sends the
    updated modified files to the `reviewer`.
