# Orchestration Diagram - Map View Workflow

This file uses Mermaid because GitHub and GitLab can render Mermaid diagrams directly inside Markdown.

```mermaid
graph TD
    H[("Human<br/>Approval authority")]
    P[Parent / Orchestrator<br/>Sequences work, evaluates outputs, and decides when to loop, skip, or escalate]
    PL[Planner<br/>Produces an ordered plan and file list.<br/>Retrieves permitted prior lessons first.]
    RC[("retrieval server<br/>proj-lessons corpus<br/>ceiling: internal")]
    G1{{"GATE: plan approval<br/>work stops until the human replies"}}
    IM[Implementer<br/>Writes code according to the plan.<br/>Records a decision, and a lesson when one surfaces.]
    ST[("storage server<br/>decision + lesson entries")]
    RV[Reviewer<br/>Read-only review of proposed changes.<br/>Retrieves standards/prior lessons while evaluating.]
    TS[Tester<br/>Runs tests and reports pass/fail]
    G2{{"GATE: ticket-update confirmation<br/>work stops until the human replies"}}
    PM[Project Manager<br/>Updates the ticket status]
    RS[Researcher<br/>Answers external documentation questions]

    P -->|Feature request + repo path| PL
    PL <-->|retrieve: prior lessons, ceiling internal| RC
    PL -->|Plan document + file list| P

    P --> G1
    G1 -->|Plan shown for approval| H
    H -->|Approval, direct reply to the paused orchestrator| G1
    G1 -->|Only after approval: plan + file list| IM
    IM <-->|write/update decision; write lesson if one surfaces| ST
    IM -->|Modified files| P

    P -->|Modified files| RV
    RV <-->|retrieve: standards/prior lessons, ceiling internal| RC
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

1. The parent invokes the `planner` with the feature request and repository
   path. Before drafting the plan, the `planner` calls `retrieve` against the
   `proj-lessons` reference corpus (ceiling `internal`) for permitted prior
   lessons relevant to the request, and notes any `source_document` that
   shaped the plan. The `planner` holds no storage access — it only reads.
2. **Gate — plan approval:** the parent pauses and shows the plan to the human.
   Work stops here; the parent does not invoke the `implementer` until the
   human replies directly to the parent's own paused turn with approval. This
   is not satisfied by any subagent relaying a claim that approval already
   happened elsewhere.
3. Only after that approval, the parent sends the plan and file list to the
   `implementer`, passed through verbatim as Markdown (the planner has no
   storage-write access, so nothing is fetched by `entry_id`). While
   implementing, the `implementer` records each significant choice as a
   `"decision"` storage entry, and records a `"lesson"` entry — a separate
   `entry_type`, not mandatory every run — when the work surfaces something a
   future planner or reviewer should know.
4. The parent sends modified files to the `reviewer`. While evaluating, the
   `reviewer` calls `retrieve` against the `proj-lessons` corpus (ceiling
   `internal`) for standards or prior lessons relevant to the specific change,
   and cites a `source_document` for any finding it informs.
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
