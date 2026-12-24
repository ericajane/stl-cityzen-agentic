# Decision 015 - Orchestrator scope generalized beyond the Map View PRD

**Date:** 2026-12-23
**Review by:** 2027-03-23
**Status:** Active
**Owner:** Erica Knaup

**Decision:** `.claude/agents/orchestrator.md`'s "Workflow goal and acceptance
criteria" section previously hard-pinned the orchestrator's acceptance gate to
"the Map View feature (MAP-3 through MAP-8), as specified in the PRD at
docs/3.1/prd.md" — but `docs/3.1/prd.md` §3 explicitly lists DATA-1 as a
**non-goal** of that PRD. Running DATA-1 through the orchestrator as written
meant its acceptance criteria ("the feature behaves as the PRD describes")
had no correct document to check against.

Two changes close the gap:

1. Added `docs/3.1/prd-data-1.md`, a DATA-1-scoped PRD mirroring
   `docs/3.1/prd.md`'s structure (background, goals/non-goals, requirements,
   cross-cutting requirements, acceptance criteria, open questions),
   distilled from DATA-1's existing `docs/tickets.md` section.
2. Generalized `orchestrator.md`'s goal/acceptance section and its
   frontmatter `description` to name an explicit ticket-to-PRD mapping (MAP-3
   through MAP-8 → `docs/3.1/prd.md`; DATA-1 → `docs/3.1/prd-data-1.md`) and
   to fall back to a ticket's own `docs/tickets.md` section — stated
   explicitly in the run summary, not assumed silently — when neither a known
   mapping nor an invoker-supplied PRD path applies. The instructions now also
   tell the orchestrator not to evaluate a ticket against a PRD that lists it
   as a non-goal.

**Rationale:** The mismatch was caught before a run, while scoping a request
to send DATA-1 through the pipeline — the same kind of silent drift between
what an agent's instructions describe and what the surrounding docs actually
support that decision-011 named for the approval-gate/diagram gap. Writing a
real DATA-1 PRD (rather than just loosening the orchestrator's language) keeps
the acceptance bar concrete instead of vague; generalizing the orchestrator
(rather than forking a DATA-1-only orchestrator variant) keeps one pipeline
definition instead of one per ticket family, consistent with the existing
"don't invent new roles/variants for a need an existing one can cover" pattern
from decision-012.

**Alternatives rejected:**
- Loosening the orchestrator's acceptance language to something generic
  ("behaves as specified") without writing a DATA-1 PRD. Rejected — DATA-1's
  `docs/tickets.md` section is detailed enough to support a real PRD, and a
  written PRD gives the Reviewer/Tester phases (and the human at the approval
  gate) something concrete to check the plan against, matching the bar MAP-3
  through MAP-8 already have.
- A separate `orchestrator-data.md` agent scoped only to non-map tickets.
  Rejected as unnecessary duplication of the sequencing/gate/verified-fact
  logic, none of which differs by ticket family.

**Related:** decision-011 (same "name the drift explicitly, fix the actual
artifact" pattern, applied to the approval-gate/diagram gap instead of PRD
scope). See `.claude/agents/orchestrator.md` ("Workflow goal and acceptance
criteria") and `docs/3.1/prd-data-1.md`.
