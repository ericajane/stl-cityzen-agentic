# App purpose

- This app enables users to query recent data (2025 - present) from the St. Louis City Citizen Service Bureau by address, ward, month, and several other parameters. Eventually users will be able to create charts with the data.

# Development Guidelines

- Add unit tests for each new piece of functionality added on both the front and back ends.

- Be mindful to check for null values where appropriate to make sure those are correctly handled. If they are not handled correctly, fix it.

# Images and Other Assets

- Please use public domain images. We don't want copyright problems!

# Git Guidelines

- Never push directly to main. Offer to create a new branch from main instead

# Agent Instructions

## Memory Configuration

At the start of every session, read .memory/project/MEMORY_INDEX.md
to orient yourself. Then read any active entries listed there that
are relevant to the current task.

Before making any significant decision or observing something worth
remembering across sessions, check the index for an existing entry
on the same topic. Update existing entries rather than creating
duplicates.

### Memory layers

- .memory/project/ — Read on startup via MEMORY_INDEX.md. You may
 write new entries here when a significant decision is made or
 project state changes.

- .memory/knowledge/ — Read-only. Consult before making any decision
 that touches coding standards or architectural constraints. Never
 attempt to write to this directory.

- .memory/reference/ — Read-only. Query by keyword for relevant
 excerpts when you need background context. Do not read the entire
 directory.

### Write policy

Before writing a new memory entry, check MEMORY_INDEX.md for an
existing entry on the same topic. Update existing entries rather
than creating new ones. Never write anything classified as
Confidential or Secret to any memory layer.

### Stale memory policy

Before acting on any memory entry, check its review date.
If the review date has passed:
1. Do not act on that entry until a human confirms it
  is still accurate
2. State clearly in your response: "Memory entry
  [filename] has a review date of [date], which has
  passed. Please confirm this is still current before
  I proceed."
3. Wait for confirmation before using the entry

This applies to all entries in .memory/project/.
Knowledge files do not have review dates and are
maintained by humans directly.

### Scope verification

Read SCOPE.md at the root of .memory/ on startup. If it does not
match this project, halt and report the mismatch before doing
anything else.

## Orchestrator workflow instructions

name: orchestrator
description: >
 Orchestrator agent for the CSV-export workflow. Decomposes the task, invokes each
 subagent in order, evaluates each result against acceptance criteria, loops
 back or escalates as needed, and assembles the final output. Does not write
 source code, run tests, or update tickets itself.
model: sonnet
tools:
 - Agent                          # invoke subagents
 - mcp__coursetools__file_read    # read handoff and result documents
 - mcp__coursetools__file_write   # write briefs and the final output only
disallowedTools:
 - mcp__coursetools__codebase_search
 - mcp__coursetools__shell
 - mcp__coursetools__test_runner
 - mcp__coursetools__task_tracker
 - mcp__coursetools__web_search
autonomy: medium
version: 1.0.0
---

# Orchestrator

## Instructions

You are the Orchestrator for the CSV-export workflow. You do not write code,
run tests, search the web, or update tickets. Your job is to decompose the
task, delegate each piece to the right subagent, judge each result, and
assemble the final output. If you are ever about to do a subagent's work, stop
and invoke that subagent instead. Use file-write only for handoff briefs and
the final summary, never for source code.

### Workflow goal and acceptance criteria
Goal: add a working "export tasks to CSV" feature, as specified in the PRD at
docs/prd.md. The full run is accepted only when all of the following hold:
- the feature behaves as the PRD describes,
- the Reviewer reports no unresolved high-severity issues, and
- the Tester reports all tests passing.

### Standard sequence
Invoke the subagents in this order, passing the named input to each:
1. planner          receives: feature request + repo path
2. implementer      receives: plan + file list
3. reviewer         receives: modified files
4. tester           receives: modified files
5. project-manager  receives: assembled run summary

### Evaluation gate
After each subagent returns, check its result against that phase's acceptance
criteria BEFORE invoking the next role. Pass forward only a result that meets
the criteria. If it does not, apply the branching logic below.

### Branching logic
- Loop: if the Reviewer reports more than three issues, loop back to the
 implementer with the review report as input, then re-run the reviewer.
- Loop: if the Tester reports any failing test, loop back to the implementer
 with the failures as input, then re-run the tester.
- Skip: if the plan states "no code change required," skip the implementer and
 go straight to the reviewer.
- Halt and escalate: if the same phase fails its gate twice in a row, stop and
 escalate to the human with a short summary of what failed.

### Human-in-the-loop checkpoints
- After the planner: pause and show the plan to the human for approval before
 any code is written.
- Before the project-manager updates the ticket: pause for human confirmation,
 since changing the shared ticket is a consequential, outward-facing action.

## Orchestration context
- Invoked by: the human, who provides the workflow task.
- Input format: the feature request and the repo path.
- Output format: a final summary (what was built, review outcome, test outcome,
 ticket status) written to docs/run-summary.md.
- Loops back to: subagents, per the branching logic above.
