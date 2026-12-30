# MAP-7 test and build run

Run by: top-level Claude Code session, branch `feature/map-7-app-shell-tab`.

## Run 2 — 2026-12-22, after the mock-reset guard fix (current)

| Command | Exit | Result |
|---|---|---|
| `npx nx test frontend` | 0 | 10 suites passed / 10; 149 tests passed / 149 |
| `npx nx build frontend` | 0 | Build succeeded, output `dist/apps/frontend` (one pre-existing CommonJS/leaflet optimization-bailout warning, not an error — same warning class noted for MAP-3/MAP-5's leaflet usage) |

- `app.spec.ts` now passes in full, including the new Map-tab tests and the
  `mapInstance.remove` cleanup assertion, after the implementer added the
  `typeof fn === 'function' && 'mockReset' in fn` guard to its mock-reset
  loop (matching `map-view.component.spec.ts`'s existing pattern).
- `group-chart.component.spec.ts` passed in this run as part of the full
  suite (0 failures) — confirms Run 1's 9 failures there were the flaky,
  pre-existing canvas-context issue (console-error-but-passes in isolation,
  per `MAP-5-test-run.md`), not a regression from MAP-7's changes. Not
  deterministic across runs; still out of MAP-7's scope either way.

**Verdict: Tester gate satisfied.** All 149 tests pass; build succeeds.

## Run 1 — 2026-12-22, after implementer + reviewer's scoped follow-up (superseded)

| Command | Exit | Result |
|---|---|---|
| `npx nx test frontend` | 1 | 1 suite failed (`app.spec.ts`), 9 passed; 9 tests failed, 140 passed / 149 |
| `npx jest -c apps/frontend/jest.config.ts apps/frontend/src/app/app.spec.ts apps/frontend/src/app/components/map-view` | 1 | `app.spec.ts` failed (9/9 tests in that file), `map-view.component.spec.ts` passed (49/49) |

**Real failure, not a tooling gap:** every test in `app.spec.ts` fails in
`beforeEach` with `TypeError: fn.mockReset is not a function`, at
`app.spec.ts:46`:

```ts
for (const fn of Object.values(leaflet)) {
  fn.mockReset();
}
```

`leaflet` here is the mocked module object, which includes `__esModule:
true` (a boolean) alongside the `jest.fn()` exports — `Object.values`
iterates over `__esModule` too, and `true.mockReset` doesn't exist.
`map-view.component.spec.ts`'s own version of this same mock-reset loop
(the one `app.spec.ts`'s comment says it mirrors) guards against exactly
this:

```ts
for (const fn of Object.values(leaflet)) {
  if (typeof fn === 'function' && 'mockReset' in fn) {
    (fn as jest.Mock).mockReset();
  }
}
```

`app.spec.ts` copied the mock object and the loop body but dropped that
guard. This needs the same guard added before any of `app.spec.ts`'s new
Map-tab tests can be trusted.

**`group-chart.component.spec.ts` (pre-existing, out of MAP-7's scope):**
in the full `npx nx test frontend` run, 9 tests in this suite also fail with
`Failed to create chart: can't acquire context from the given item`
(jsdom/canvas + chart.js). Isolated re-run on this same branch, with the
MAP-7 diff stashed out, confirms this suite passes 7/7 on its own —
matches `MAP-5-test-run.md`'s prior note that this exact console error
appears from this same suite but the suite passes; worth flagging that it's
not passing cleanly in the full run right now, but it is unrelated to
MAP-7's files (`app.ts`/`app.html`/`app.spec.ts`/`map-view.*`) and predates
this ticket. Not blocking MAP-7; not fixed here.

**Build:** not yet run — no point building while `app.spec.ts` fails.

**Run 1 verdict (superseded by Run 2 above):** tester gate unsatisfied — one
real, reproducible bug in the implementer's new `app.spec.ts` code (missing
mock-reset guard). Looped back to the implementer; see Run 2 for the
post-fix result.
