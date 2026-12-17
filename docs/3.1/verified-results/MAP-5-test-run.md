# MAP-5 test and build run

Run by: top-level Claude Code session, branch `workflow-assignment-prep` (uncommitted MAP-5 files present).

## Run 2 — 2026-12-10, after the two accessibility fixes (current)

| Command | Exit | Result |
|---|---|---|
| `npx nx test frontend` | 0 | 10 suites passed / 10; 147 tests passed / 147 |
| `npx jest -c apps/frontend/jest.config.ts apps/frontend/src/app/components/map-view` | 0 | 1 suite passed / 1; 49 tests passed / 49 |
| same, with `TZ=America/Chicago` | 0 | 49 tests passed / 49 |
| `npx nx build frontend` | 0 | Build succeeded, output `dist/apps/frontend` |

- `map-view.component.spec.ts` appears as PASS in the verbose run.
- No `NG0100` / `ExpressionChangedAfterItHasBeenChecked` output in the map-view run.
- `map-view.component.html` contains `role="region"` on the map container and a persistent `role="status"` element (`data-testid="map-status"`).
- No `http://` or `https://` literals in the non-spec map-view files.

## Run 1 — 2026-12-09, before the accessibility fixes (superseded)

| Command | Exit | Result |
|---|---|---|
| `npx nx test frontend` | 0 | 10 suites passed / 10; 143 tests passed / 143 |
| map-view spec only | 0 | 45 tests passed / 45 (also 45/45 with `TZ=America/Chicago`) |
| `npx nx build frontend` | 0 | Build succeeded |

- Console errors in the full run ("Failed to create chart: can't acquire context") come from `group-chart.component.spec.ts`, which existed before MAP-5; that suite passes.
- Machine timezone is UTC.
