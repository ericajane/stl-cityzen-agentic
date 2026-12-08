# Iteration Log - Map View Workflow (3.1)

## Run 001 -- 2026-12-08 -- Baseline

**Task:** Complete MAP-3 ("Leaflet setup and tile configuration") as specified in `docs/3.1/prd.md` / `docs/tickets.md`, and only MAP-3 — explicitly scoped to exclude MAP-4 through MAP-8.

**Agent version:** Claude Code main session, model `claude-sonnet-5` (Sonnet 5). No subagent was invoked — the `orchestrator` agent and its `planner` / `implementer` / `reviewer` / `tester` / `project-manager` pipeline (`docs/3.1/orchestration-diagram.md`) were available but not used for this run. The task was given to the main agent as a direct instruction, not as an opt-in to multi-agent orchestration, so it was executed as a single pass by one agent.

### What happened

1. Read `docs/3.1/prd.md` §5 (MAP-3 requirements) and `docs/tickets.md`'s MAP-3 section ("Done when" / open questions).
2. Checked `.memory/SCOPE.md` (matched this repo) and `.memory/project/MEMORY_INDEX.md` before acting; confirmed decision-003 (Leaflet, `circleMarker`, no default marker PNGs) and decision-004 (USGS tiles, config-driven URL) were both still within their review-by dates, so they were treated as current.
3. Resolved the ticket's open question (exact tile URL) empirically: computed the St. Louis tile coordinates for z=12 and curled both `USGSTopo` and `USGSImageryTopo` at `{z}/{y}/{x}`. `USGSTopo` returned a real topo tile (verified visually — City of Saint Louis boundary, I-44, Mississippi River); `USGSImageryTopo` 404'd. Recorded this as `decision-009` and indexed it in `MEMORY_INDEX.md`, since it resolved a PRD-listed open question.
4. Looked up the latest stable 1.x releases (`leaflet@1.9.4`, `@types/leaflet@1.9.23`) and pinned them exactly in `package.json`.
5. Added Leaflet's stylesheet to `apps/frontend/project.json`'s `styles` array and `mapTileUrl` / `mapAttribution` to both `environment.ts` and `environment.prod.ts`.
6. Added `environment.spec.ts`, a new small spec asserting both environment files define `mapTileUrl` and `mapAttribution`, per the ticket's "Done when" list.
7. Ran `npx nx build frontend` to verify; it failed on `TS5103` (`ignoreDeprecations: "6.0"` in `tsconfig.app.json`, not a value TypeScript 5.3.3 recognizes). Confirmed via `git stash` that this predated this run's changes and was unrelated to Leaflet. Flagged it to the user with `AskUserQuestion` rather than silently fixing or silently leaving a known acceptance criterion ("build succeeds") unverified; the user approved fixing it. Changed the value to `"5.0"`.
8. Rebuilt and discovered that referencing `node_modules/leaflet/dist/leaflet.css` directly caused Angular's build to copy `marker-icon.png`, `layers.png`, and `layers-2x.png` into `dist/` — because the bundler resolves every CSS `url()` it finds, independent of whether the app's JS ever instantiates `L.Icon.Default`/`L.Control.Layers`. This conflicted with the ticket's explicit "no marker PNGs" criterion. Fixed by committing a locally maintained copy (`apps/frontend/src/styles/leaflet.css`) with the three icon-referencing rules removed, referenced from `project.json` instead of the `node_modules` path, with a comment explaining why.
9. Re-ran `npx nx build frontend` (succeeded, no marker/layer PNGs in `dist/`) and `npx nx test frontend` (94/94 passed, including the new spec).

### Analysis: did the result match the design?

**Ticket-level requirements (docs/tickets.md MAP-3 "Done when"):** met.
- `npx nx build frontend` succeeds with Leaflet's CSS included — verified (`.leaflet-container` present in bundled CSS).
- Tile URL and attribution appear only in the environment files — verified; no other file references the USGS URL or credit text.
- No Leaflet marker PNGs copied into or referenced by the build output — verified after the `styles` fix in step 8; this was not true on the first build attempt.
- A spec confirms both environment files define `mapTileUrl`/`mapAttribution` — `environment.spec.ts` added.

**Cross-cutting requirements (PRD §6 / CLAUDE.md):** mostly followed — unit test added, no hardcoded tile URL/credit outside config, decision recorded and indexed for the resolved open question, work stayed on the existing feature branch (not `main`), null-handling doesn't apply to this ticket (no user-facing data fields touched).

**Process-level design (docs/3.1/orchestration-diagram.md, CLAUDE.md's orchestrator instructions):** **not followed, by design of how the task was issued.** The documented workflow for this feature is `parent/orchestrator → planner → implementer → reviewer → tester → project-manager`, with a human-in-the-loop checkpoint after the planner (plan approval) and before the project-manager (ticket update). None of that ran in this session:
- No `planner` output was produced or approved before code was written.
- No independent `reviewer` subagent looked at the diff — the same agent that wrote the code also judged it correct.
- No independent `tester` subagent ran the suite — same agent again.
- No `project-manager` step ran, so `docs/tickets.md`'s MAP-3 row is still marked "To do" despite the work being done.

This isn't a defect in this run so much as a scope mismatch worth naming explicitly: the user's instruction ("complete the work for MAP-3... only this ticket") was a direct task request, not an instruction to use the orchestrator pipeline, and this agent's own policy is to only invoke multi-agent orchestration on explicit opt-in. So the technical output is sound, but **this run does not exercise or validate the orchestrator/subagent pipeline** that `docs/3.1` exists to define. If this module's purpose is to evaluate that pipeline's behavior, this run isn't a usable data point for it — a follow-up run that explicitly invokes the `orchestrator` agent would be needed.

### Issues / improvements identified

1. **Pre-existing build break, now fixed:** `apps/frontend/tsconfig.app.json` had `ignoreDeprecations: "6.0"`, invalid for the pinned TypeScript 5.3.3, breaking `npx nx build frontend` unconditionally. Unrelated to Leaflet but blocked verifying this ticket's own acceptance criteria; fixed with user sign-off. Worth checking whether this ever passed in CI, or whether CI isn't currently running frontend builds at all.
2. **Leaflet CSS vs. the "no marker PNGs" rule is a real gotcha, not a one-off:** the naive approach (import the package's CSS as-is) silently violates the ticket's own acceptance criterion, because bundlers copy `url()` assets regardless of whether the referencing JS path is live. The fix (a locally maintained, trimmed copy of `leaflet.css`) works but is a latent maintenance cost — if `leaflet` is upgraded later, `apps/frontend/src/styles/leaflet.css` needs to be manually re-diffed against the new release; nothing currently guards or flags drift automatically.
3. **Ticket tracker is now stale:** `docs/tickets.md` still lists MAP-3 as "To do." Because this run skipped the `project-manager` step, nobody flipped that status. Needs manual reconciliation or a future orchestrator-driven run that includes the project-manager handoff.
4. **Process gap to flag for the module, not just this ticket:** this run is evidence that a user can (reasonably) bypass the designed orchestrator pipeline entirely for a single-ticket task, producing a technically-correct result without any of the review/test/ticket-update guardrails the pipeline is meant to provide. Worth deciding whether MAP-4 through MAP-8 should be run explicitly through the `orchestrator` agent to actually exercise that design, versus continuing with direct single-agent runs per ticket.
