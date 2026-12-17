# PRD: Map View Feature (MAP-3 – MAP-8)

Last updated: 2026-12-05
Source tickets: `docs/tickets.md` (MAP-3, MAP-4, MAP-5, MAP-6, MAP-7, MAP-8)

## 1. Background

STL Cityzen already lets users query CSB service requests by address, ward,
month, and other parameters (Search tab) and view aggregate charts (Charts
tab). The backend `GET /api/csb-requests/map-points` endpoint (shipped in PR
#4) returns WGS84 `lat`/`lng` points for a given month, with bad-coordinate
rows already repaired or filtered (decision-005, decision-006). MAP-1 and
MAP-2 (shipped in PR #7) scoped that endpoint to one month, defaulting to the
current UTC year/month when not specified (decision-008).

What's missing is the frontend: there is no map in the app yet. MAP-3 through
MAP-8 build that, end to end — library setup, data fetching, the map
component, filters, app-shell integration, and final verification.

## 2. Goals

- Add a "Map" tab showing CSB service requests as points on a Leaflet map of
  St. Louis, for a selected month.
- Let users filter the map by year, month, ward, neighborhood, status, group,
  and problem code, consistent with the filters already used elsewhere in the
  app.
- Keep the map responsive with realistic data volumes (~13k points for a busy
  month).
- Ship with the same test-coverage and null-handling bar as the rest of the
  codebase.

## 3. Non-goals

- Changing or extending the `map-points` backend endpoint (already shipped).
- Fixing missing ward/group/problem-code data for API-synced requests
  (tracked separately as DATA-1 — MAP-6 works around this with a known
  limitation, see §6).
- Sync reliability improvements (tracked separately as SYNC-1).
- Charting or export features (out of scope for the map view).

## 4. Dependency graph

```
MAP-3 (Leaflet setup)  ─┐
MAP-4 (getMapPoints())  ─┼─▶ MAP-5 (MapViewComponent) ─┬─▶ MAP-6 (filters) ─┐
                         │                              └─▶ MAP-7 (app tab) ─┴─▶ MAP-8 (verify + docs)
```

MAP-3 and MAP-4 have no dependencies on each other and can be built in
parallel. MAP-6 and MAP-7 both depend only on MAP-5 and can also proceed in
parallel. MAP-8 depends on all of MAP-3–MAP-7 being complete.

## 5. Requirements by ticket

### MAP-3 — Leaflet setup and tile configuration
- Add `leaflet` and `@types/leaflet` to `package.json`, pinned to an exact,
  current stable 1.x version.
- Add Leaflet's stylesheet to `apps/frontend/project.json`'s `styles` array.
- Add `mapTileUrl` (USGS National Map basemap tile template) and
  `mapAttribution` ("USGS The National Map" or similar) to both
  `environment.ts` and `environment.prod.ts`. No hardcoded tile URLs or
  credit text outside these files.
- Do not reference Leaflet's default marker PNGs; points render via
  `circleMarker` (decision-003), not image markers.
- **Open question:** exact tile URL — likely
  `https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}`
  (ArcGIS orders `y` before `x`, unlike Leaflet's usual `{z}/{x}/{y}`). Load a
  St. Louis tile in a browser to confirm before committing. Also decide
  `USGSTopo` vs. `USGSImageryTopo` (default: `USGSTopo`).

### MAP-4 — `getMapPoints()` frontend service method
- Add `getMapPoints(params)` to `csb-requests.service.ts`, returning
  `Observable<MapPoint[]>` (`MapPoint` already defined in `@org/types`).
- Optional params: `neighborhood`, `ward`, `status`, `group`, `problemCode`,
  `year`, `month`. Omit any param that is `undefined`, `null`, or `''`,
  matching the existing `search()` method's convention.
- Backend contract to rely on: omitted `year`/`month` default independently to
  the current UTC year/month (decision-008); non-numeric `year`/`month`
  returns 400; every returned point already has numeric `lat`/`lng`.

### MAP-5 — `MapViewComponent`
- New standalone component at `apps/frontend/src/app/components/map-view/`,
  matching the existing `.component.ts`/`.html`/`.spec.ts` layout.
- Map centered on St. Louis (~lat 38.63, lng -90.24, zoom ~12), using
  `environment.mapTileUrl`/`mapAttribution`.
- Canvas renderer (`L.canvas()`) with `L.circleMarker` per point, all markers
  in a single layer group that's cleared and refilled on new data (not added
  one-by-one).
- Popups show address, problem name, status, and date opened.
  - **Null handling:** any of these fields can be null; show a fallback
    ("Unknown address") rather than the literal text "null".
  - **Escaping:** values come from a public API — build popups with DOM nodes
    and `textContent`, or explicitly escape; never concatenate raw values
    into an HTML string.
- Loading, empty ("No requests with locations for this month"), and error
  states.
- Map initializes in `ngAfterViewInit` and calls `map.remove()` in
  `ngOnDestroy` to avoid leaking maps across tab switches.
- Scope for this ticket: load the current month's points on init via
  `getMapPoints()`. Filtering is MAP-6's responsibility.
- **Open question:** single marker color vs. color-by-status. Default: single
  color. If status color is added, it needs a legend and can't be the only
  signal distinguishing statuses (accessibility).

### MAP-6 — Map filters
- Filter controls for year, month, ward, neighborhood, status, group, and
  problem code. Options load from the existing `getFilterOptions()`
  (`CsbFilterOptions`); month is a fixed 1–12 list.
- Always send `year` and `month` explicitly, both defaulted to the current
  month on the frontend, so UI and backend defaults agree (decision-008).
- Display the active scope, e.g. "Showing November 2026 · 6,610 requests".
- Use `switchMap` so a new filter change cancels any in-flight request, with
  debounce on rapid changes.
- Empty months (including the current month, before the nightly sync runs)
  get an explicit empty-state message.
- **Known limitation (blocked on DATA-1):** ward, group, and problem-code
  filters miss most requests from March 2026 onward, since API-synced rows
  lack ward/group and use different problem codes. Decide at implementation
  time whether to hide, disable, or flag these filters for recent months.

### MAP-7 — Map tab in the app shell
- Extend `type Tab = 'search' | 'charts'` with `'map'` in `app.ts`; register
  `MapViewComponent` in `imports`.
- Add a "Map" button in `app.html` alongside Search/Charts with matching
  active/inactive styling; render `<app-map-view />` inside
  `@if (activeTab === 'map')`.
- Because `@if` destroys/recreates the component on tab switch, MAP-5's
  `ngOnDestroy` cleanup must reliably prevent Leaflet instances from stacking
  up.

### MAP-8 — Verification and documentation
- Run the frontend-coverage-reviewer against the new map files and close any
  gaps.
- Manually run the app (`npx nx serve backend`, `npx nx serve frontend`) and
  check: tiles + attribution load; point popups are correct; filters update
  the map; repaired sign-flipped points (decision-006) land inside St. Louis
  (lat ~38.53–38.78, lng ~-90.33 to -90.16); tab switching doesn't leak maps
  or log errors.
- Add a closing entry to `docs/feature-builder-log.md` (what shipped, what's
  deferred).
- Update `.memory/project/MEMORY_INDEX.md` and add decision entries for
  anything decided along the way (e.g. tile style, marker color).

## 6. Cross-cutting requirements

Per `CLAUDE.md` and `.memory/knowledge/coding-standards.md`, applying to all
six tickets:

- Unit tests colocated with source (`foo.ts` → `foo.spec.ts`, decision-007).
- Explicit null handling — most `MapPoint`/`CsbRequest` text fields can be
  null.
- Public-domain images/assets only (USGS tiles, decision-004).
- No hardcoded paths or URLs; configuration-driven.
- Descriptive, contextual error messages.
- Work happens on a branch off `main`; never commit directly to `main`.
- Significant decisions get recorded in `.memory/project/decisions/` and
  indexed in `MEMORY_INDEX.md`.

## 7. Acceptance criteria (feature-level)

- All six tickets' individual "Done when" criteria (see `docs/tickets.md`)
  are met.
- `npx nx build frontend` and `npx nx test frontend` pass.
- A user can open the Map tab, see the current month's requests plotted,
  change filters, and see the map update accordingly, with no console errors
  across repeated tab switches.
- Known limitations (DATA-1 ward/group/problem-code gaps for recent months)
  are either surfaced in the UI or explicitly documented, not silently
  wrong.

## 8. Open questions (carried from tickets)

1. Exact USGS tile URL and basemap style (MAP-3) — needs a browser check
   before committing.
2. Single marker color vs. color-by-status, and the legend requirement if the
   latter (MAP-5).
3. How MAP-6 should handle ward/group/problem-code filters for recent months
   until DATA-1 lands — hide, disable, or flag.

## 9. References

- `docs/tickets.md` — full per-ticket detail (Why/Work/Done when/Open
  questions) this PRD is distilled from.
- `.memory/project/decisions/decision-003.md` — Leaflet + canvas
  `circleMarker`, no marker PNGs.
- `.memory/project/decisions/decision-004.md` — USGS National Map basemap
  tiles.
- `.memory/project/decisions/decision-005.md` — server-side srx/sry → WGS84
  conversion via `map-points`.
- `.memory/project/decisions/decision-006.md` — bad-coordinate handling
  (sign-flip repair, 0/0 and null/null drop).
- `.memory/project/decisions/decision-008.md` — `map-points` month scoping
  and current-UTC-month default.
