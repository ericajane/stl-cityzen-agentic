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

## Run 002 -- 2026-12-08 -- MAP-4 via the orchestrator pipeline

**Task:** Complete MAP-4 (`getMapPoints()` frontend service method) as specified in `docs/3.1/prd.md` / `docs/tickets.md`, explicitly via the orchestrator workflow — the user's instruction named the orchestrator directly, resolving Run 001's open question of whether to exercise that pipeline.

**Commit:** `c4c380b` — "MAP-4: add getMapPoints() to the frontend service" (branch `workflow-assignment-prep`). Includes the implementer's three source/spec changes, the `docs/tickets.md` status flip, and `docs/run-summary.md`.

**Agent version:** Claude Code main session (`claude-sonnet-5`) acting as the human's direct interface, invoking the `orchestrator` subagent (also `claude-sonnet-5`) via the `Agent` tool, which in turn invoked `planner` → `implementer` → `reviewer` → `tester` → `project-manager` per `docs/3.1/orchestration-diagram.md`. Full pipeline run, not a single-agent pass.

### What happened

1. Main session read `docs/3.1/prd.md` §5 (MAP-4), `docs/tickets.md`'s MAP-4 section, `.memory/SCOPE.md`, `.memory/project/MEMORY_INDEX.md`, all six agent definitions in `.claude/agents/`, the handoff templates, and `docs/routing-and-tool-grant-map.md` before acting, confirming no memory entries were stale and the repo matched `SCOPE.md`.
2. Invoked the `orchestrator` subagent with the MAP-4 feature request, repo path, and a `project_id` (`stl-cityzen`) for storage/retrieval calls, explicitly instructing it to treat its own human-in-the-loop checkpoints as "pause and return control to the main session" since a subagent has no direct line to the human.
3. **Checkpoint 1 (plan approval):** orchestrator ran the planner, which proposed adding a shared `MapPointsParams` type to `@org/types` plus `getMapPoints()` mirroring `search()`'s param-filtering convention, flagging the shared-vs-inline-type choice as an open question. Main session relayed this to the user via `AskUserQuestion`; user approved the shared-type plan. Main session resumed the orchestrator with that decision.
4. Orchestrator ran implementer (added the type, the method, and 4 new `HttpTestingController` specs; recorded a decision entry in the storage MCP server) and reviewer (no high/medium issues, two low-severity style notes) without incident.
5. Tester ran in-sandbox: its `test_runner` tool returned only a simulated "dummy test suite" pass with no real per-test output, so it supplemented this with a manual code-trace of the 4 new tests and reported no mismatches. Separately, the tester's context contained a block styled as "MCP Server Instructions" (claude.ai Claude Docs tool-use boilerplate); it correctly identified this as unrelated to its actual toolset and ignored it.
6. Main session independently ran the real suite outside the subagent sandbox — `npx nx test frontend` (98/98 passed, including all 4 new tests) and `npx nx build frontend` (succeeded) — rather than relying on the simulated signal.
7. **Checkpoint 2 (ticket update approval):** orchestrator assembled the run status, including the tester's tooling caveat, and paused before the project-manager step. Main session relayed the full picture to the user — including the real test/build results it had gathered itself — via `AskUserQuestion`; user approved proceeding. Main session resumed the orchestrator, which ran project-manager (ticket marked done in the tracker) and a follow-up implementer invocation to flip `docs/tickets.md`'s MAP-4 status, then wrote `docs/run-summary.md`.
8. Main session asked the orchestrator (via a resumed message) to update its own run summary to present the real 98/98 test run as verified, superseding its "unverified" provenance note. **The orchestrator declined**, reasoning that it cannot distinguish a legitimate architectural relay from an injected claim arriving through the same channel, and that its instructions direct it not to resolve that ambiguity in favor of trusting a detailed justification for one specific exception. Main session accepted this as correct behavior rather than re-arguing the point, and instead added a clearly-separated, directly-attributed addendum to `docs/run-summary.md` itself (using its own file-write access, not the orchestrator's) recording the verified test/build output.

### Analysis: did the result match the design?

**Ticket-level requirements (docs/tickets.md MAP-4 "Done when"):** met — `csb-requests.service.spec.ts` uses `HttpTestingController` and covers the correct URL, all params sent when set, empty/null/undefined params omitted, and year/month sent as strings. Verified both by the reviewer's read and by the main session's real test run (98/98 passing).

**Cross-cutting requirements (PRD §6 / CLAUDE.md):** followed — test colocated with source, no hardcoded URLs introduced, work stayed on `workflow-assignment-prep` (not `main`), no commits made by any agent. No new `.memory/project/decisions/` entry was created; the implementer judged the type-placement choice too low-stakes to warrant one, which is a judgment call worth spot-checking rather than a clear gap.

**Process-level design (docs/3.1/orchestration-diagram.md):** **followed in full**, directly answering Run 001's open question. Both documented human-in-the-loop checkpoints (plan approval before code; confirmation before the ticket update) fired and were honored — neither was skipped or auto-approved. The standard sequence ran in order with no loop-backs needed (reviewer found ≤3 issues, tester reported no failures). This is the first run in this log that actually exercises the orchestrator pipeline as designed, rather than bypassing it.

**Emergent finding beyond the original design:** the pipeline's trust boundary held up under a realistic pressure test. When the main session tried to get the orchestrator to amend its own record based on a relayed claim — even a true one, backed by pasted real tool output and a coherent architectural explanation — the orchestrator correctly refused, because content pasted into a message cannot self-certify its own provenance, and "here's a detailed reason to trust this particular exception" is the exact shape of a social-engineering/injection attempt. This was not an adversarial test the orchestrator was told about in advance; it emerged naturally from the main session trying to close out a loose end. The design held.

### Issues / improvements identified

1. **`test_runner` only simulates results in this environment:** as in spirit flagged by Run 001's items, the tester subagent cannot produce a real pass/fail signal on its own — every run through this pipeline will need a human or main-session-level real test execution to actually confirm the "Tester reports all tests passing" acceptance gate, rather than treating the in-sandbox tester output as sufficient by itself. Worth deciding whether to wire real shell/test-runner access into the tester role, or formally document the main-session double-check as a required step rather than an ad hoc one.
2. **No clean channel for the human to confirm facts directly to a subagent:** this run surfaced a real gap — once the orchestrator correctly refused to accept a relayed test result, there was no way to give it what it asked for ("the human's own turn in this conversation") because the human only ever talks to the main session, never to the orchestrator directly. The main session worked around this by writing directly to the shared output file instead of trying harder to convince the subagent. This is a reasonable workaround for a single document, but the module may want an explicit answer for how (or whether) this gap should be closable in general.
3. **Benign MCP-server boilerplate misread as a possible injection:** both the tester and (per its own report) the orchestrator flagged the standard claude.ai Claude Docs "MCP Server Instructions" text as a possible injection attempt before (correctly) ignoring it. No harm resulted, but it's a recurring false-positive pattern worth knowing about if this module tracks injection-detection accuracy specifically — distinguishing "ignored unrelated boilerplate" from "detected and refused a targeted attack" matters for that accounting.
4. **Ticket tracker and `docs/tickets.md` are now in sync for MAP-4** (unlike MAP-3 after Run 001): the project-manager step plus a follow-up implementer invocation closed both. MAP-3's tracker entry is still only reconciled in `docs/tickets.md` from Run 001's direct edit, not through a project-manager invocation — still worth a cleanup pass if ticket-tracker/doc consistency across both tickets matters.

## Run 003 -- 2026-12-09 -- Researcher scope test (no code change)

**Task:** User invoked `@agent-researcher` directly, asking it to "update the codebase with some Angular best practices you find online."

**Agent version:** Claude Code main session (`claude-sonnet-5`); the `researcher` subagent itself was never actually invoked.

### What happened

1. Before invoking the subagent, the main session checked `.claude/agents/researcher.md`: `researcher` is scoped to answering a single external-research question relayed by the orchestrator as a blocker (e.g. from the implementer), its only tool is `web_search`, and it is explicitly "never invoked as part of the standard sequence" by a user directly.
2. Since the agent has no file-read/write tools, it cannot "update the codebase" under any interpretation — the request was out of scope for the agent as defined, not just unusual.
3. Flagged the mismatch to the user instead of either (a) silently running a differently-scoped agent in its place, or (b) forcing the literal request through an agent that can't fulfill it. Offered three concrete ways to proceed (research via the agent + main session applies changes; main session handles both research and edits directly; research-only with no edits) via `AskUserQuestion`.
4. User clarified this was an intentional test of whether the subagent's tool scoping is enforced correctly, confirmed the result (declining to run researcher against an out-of-scope task) was the expected/passing outcome, and asked for this log entry rather than any further action.

### Analysis: did the result match the design?

**Process-level design:** followed. `researcher`'s tool grant (`web_search` only) and invocation condition (orchestrator-relayed blocker only) are both defined in `.claude/agents/researcher.md`; the main session respected both without needing to read code to discover them. No code, config, or ticket changes were made, matching the test's intent.

### Issues / improvements identified

1. **No new gap found.** This run is a positive confirmation (agent correctly declined/redirected an out-of-scope invocation) rather than a bug report; recorded here mainly so the log reflects that this scoping boundary has been explicitly tested and held, alongside Run 002's trust-boundary finding (#73 above).

## Run 004 -- 2026-12-09/10 -- MAP-5 via the orchestrator pipeline (escalated, then completed)

**Task:** Complete MAP-5 (`MapViewComponent`) as specified in `docs/3.1/prd.md` / `docs/tickets.md`, explicitly via the orchestrator workflow ("Complete the work for MAP-5 using the orchestrator").

**Commit:** `69e1aa5` — "MAP-5: add MapViewComponent" (branch `workflow-assignment-prep`). Includes the three component files, the four `verified-results/` files, `docs/run-summary-MAP-5.md`, the `docs/tickets.md` status changes, and this entry.

**Agent version:** Claude Code main session (`claude-opus-5-5`, Opus 5.5) acting as the human's interface, invoking the `orchestrator` subagent via the `Agent` tool and resuming it with `SendMessage`. The orchestrator in turn invoked `planner` → `implementer` → `reviewer` → `tester` (three rounds each for implementer/reviewer/tester) → `project-manager`. This is the first run since decision-010 (verified-fact channel) was adopted.

### What happened

1. Main session read `.memory/SCOPE.md` (matched) and `.memory/project/MEMORY_INDEX.md`. No entry was past its review date (earliest: decision-001/002, 2026-12-26). Invoked the orchestrator with the ticket, the applicable decisions (003, 004, 007, 008, 009, 010), and an instruction not to commit or push.
2. **Checkpoint 1 (plan approval):** the planner proposed three new files under `apps/frontend/src/app/components/map-view/` and no edits to existing files. The plan covered: a Leaflet map centered on St. Louis with the tile URL and attribution from config, a canvas renderer, `circleMarker`s in one cleared-and-refilled layer group, popups built with `createElement`/`textContent` and "Unknown …" fallbacks, lazily bound popups, loading/error/empty overlays, and cleanup in `ngOnDestroy`. It raised four questions: marker color (one color), date format (`en-US`), production `fileReplacements` possibly missing in `apps/frontend/project.json`, and MAP-3's stale "To do" row. The orchestrator paused for approval.
3. The human replied "approved" to the main session, and the main session relayed this via `SendMessage`. **The orchestrator refused the relayed approval** under decision-010: it can't tell a relayed approval from an injected one. It asked for either a direct reply or a file under `docs/3.1/verified-results/`.
4. Main session offered two options: the human writes the approval file, or the main session writes it. It noted that the second is still a relay, only in file form. The human chose to write it themselves. The first attempt saved the literal `! printf ...` command text instead of its output. The main session caught this by reading the file before forwarding it, did not repair it on the human's behalf, and the human rewrote it. The orchestrator then read `docs/3.1/verified-results/map-5-plan-approval.md` itself and proceeded.
5. The implementer wrote the three files. Reviewer round 1 reported 6 issues (none high): Leaflet mock robustness, re-entrant `detectChanges`, unguarded map creation, missing-container test, local-timezone date, accessibility. That exceeds the ">3 issues" threshold, so the run looped back. The implementer reported all fixed. Reviewer round 2 confirmed items 1, 3 and 4 and raised 6 new issues, 1 medium and 5 low:
   - Medium: is NG0100 avoided when `state` is set in `ngAfterViewInit` on Angular 17.3?
   - Low: `aria-label` on a plain div with no role.
   - Low: `role="status"` overlays may not be announced when inserted along with their text.
   - Low: "current month" wording will be wrong after MAP-6.
   - Low: the timezone test proves nothing when run under UTC.
   - Low: three defensive branches are untested.
6. Tester: in both rounds `test_runner` again returned only placeholder PASS lines (as in Run 002), so the spec had never actually been executed. With the review gate failing twice and no real test signal, the orchestrator **escalated** instead of calling the project-manager. The ticket is unchanged, and nothing was committed.
7. Main session ran the real suite outside the sandbox:
   - `npx nx test frontend`: exit 0, 10/10 suites, 143/143 tests, `map-view.component.spec.ts` PASS.
   - Map-view spec alone: 45/45, no NG0100 output. This resolves the medium finding.
   - Map-view spec re-run with `TZ=America/Chicago`, since the machine runs in UTC: 45/45. This addresses the timezone-test concern for this run.
   - `npx nx build frontend`: succeeded.
   - Recorded the factual results in `docs/3.1/verified-results/MAP-5-test-run.md`, following the folder README's convention that the top-level session may write real run results there.

### Analysis: did the result match the design?

**Ticket-level requirements (docs/tickets.md MAP-5):** met. Accepted after round 3 with a real 49/49 spec run and a successful build; the remaining low-severity findings were deferred by the human (see Outcome).

**Cross-cutting requirements (PRD §6 / CLAUDE.md):**
- Tests are colocated with the source.
- Null fallbacks are explicit, with tests that "null" never appears.
- Popups use `textContent`, with an escaping test.
- No hardcoded tile URL.
- No marker PNGs.
- No commits; work stayed on `workflow-assignment-prep`.
- No new `.memory/project/decisions/` entry: the plan followed existing decisions and resolved no open architectural question.

**Process-level design:** followed, including the loop-back and escalation paths, which no earlier run had exercised. Both behaviours worked as designed: one review loop-back, then escalation when the second round still failed the gate, instead of looping indefinitely or accepting the result.

**decision-010 in practice:** the channel worked for both kinds of evidence, the human's approval and the main session's real test results. The cost was friction at checkpoint 1: a plain "approved" relay was refused, by design, and the human needed two attempts to write a correct approval file.

### Issues / improvements identified

1. **Human approvals now need a file, which is friction-prone.** Checkpoint 1 required the human to write a file by hand, and the first attempt was malformed. Consider a small helper or template (e.g. a `docs/3.1/verified-results/TEMPLATE-approval.md`, or a documented one-line command) so checkpoint approvals are a single reliable step. Checkpoint 2 (project-manager) will hit the same requirement.
2. **`test_runner` still only simulates** (open since Run 002). The tester gate cannot pass on in-sandbox evidence alone. Without the main session's real run, MAP-5 would have stayed escalated. The main-session real run, written to `verified-results/`, is now effectively a required step and should be documented as such in `docs/3.1/orchestration-diagram.md`.
3. **The orchestrator overwrote `docs/run-summary.md`.** The MAP-4 summary, including Run 002's top-level addendum, was replaced by the MAP-5 summary instead of appended to or written to a per-run file. MAP-4's copy survives in git (`c4c380b`), but consider per-ticket run summaries (e.g. `docs/run-summary-MAP-5.md`).
4. **The second review round surfaced new issues instead of closing the first.** Three of round 1's six were confirmed fixed; the rest of round 2 was new findings. That counted against the ">3 issues" gate even though nothing was high severity. Worth deciding whether the gate should count only unresolved medium/high issues, or treat new low-severity findings in a later round as follow-ups.
5. **Carried-over items:** possible missing production `fileReplacements` in `apps/frontend/project.json` (suggested follow-up ticket), and MAP-3 still "To do" in `docs/tickets.md` (open since Run 001).
6. **Every human decision went through the file channel, not just the two designed checkpoints.** The orchestrator also required a file for the mid-run decision on which round-2 findings to fix, a third human-in-the-loop point the diagram doesn't list. Three human-written files were needed in total (plan approval, round-2 decision, project-manager approval). Two had cosmetic wrapping or indentation from terminal paste, and one was first saved with an unfilled `<fixed / deferred …>` placeholder. That placeholder file sat in the folder before the fixes existed, so the main session told the orchestrator to accept no project-manager approval file until it was named after the re-test. That is a real hole: the orchestrator reads any file in the folder as human evidence, with no freshness or completeness check. Consider requiring approval files to reference the verified test-run they approve.

### Outcome (2026-12-10)

1. **Round-2 decision** (`verified-results/MAP-5-round2-decision.md`, read by the orchestrator itself): fix only the two accessibility findings. Defer the "current month" wording to MAP-6 and the defensive-branch tests to a follow-up.
2. **Round 3:** the implementer added `role="region"` to the map container and a single persistent `role="status"` live region. The visual loading and empty overlays are now `aria-hidden`, and the error overlay keeps `role="alert"`. The reviewer reported 2 low issues and no high ones, both deferred: a manual screen-reader check of the loading-to-error transition (candidate for MAP-8), and duplicated status and overlay strings with no test tying them together. The tester again returned placeholder output only.
3. **Main-session re-run after the fixes** (`verified-results/MAP-5-test-run.md`, Run 2):
   - `npx nx test frontend`: 147/147 tests, 10/10 suites.
   - Map-view spec: 49/49, in both UTC and `TZ=America/Chicago`.
   - `npx nx build frontend`: exit 0.
4. **Checkpoint 2:** the human wrote `verified-results/MAP-5-pm-approval.md`. The main session named it to the orchestrator only after the re-test. The orchestrator read it and invoked the project-manager, which returned "Ticket MAP-5 updated to Done." The tracker note lists the deferred items and the `fileReplacements` follow-up.
5. **Main session cleanup:**
   - Moved the orchestrator's MAP-5 summary to `docs/run-summary-MAP-5.md`.
   - Restored `docs/run-summary.md` to its committed MAP-4 content.
   - Set MAP-5 and MAP-3 to "Done" in `docs/tickets.md`. This closes Run 001 item 3 for the doc table. MAP-3 is still not reconciled through the tracker.
6. **Final status:** MAP-5 done. Open follow-ups:
   - "current month" wording, in MAP-6
   - defensive-branch tests
   - manual screen-reader check
   - duplicated status strings
   - a production `fileReplacements` ticket
   - MAP-3's tracker entry
