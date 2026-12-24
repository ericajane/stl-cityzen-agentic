# Open Tickets

Last updated: 2026-12-24

Remaining work for the map view feature, plus data-quality follow-ups found
while getting the backend sync working. Each ticket stands alone: it says what
to build, why, what "done" means, and what's still undecided.

**Already done (merged):** map-points backend endpoint (PR #4), MAP-1 month
scoping and MAP-2 controller tests (PR #7), sync record-cap / data-loss fixes and
CSV column repair tool (PR #8), Nx Cloud removal (PR #9).

## Summary

| ID     | Title                                         | Area     | Depends on   | Status |
|--------|-----------------------------------------------|----------|--------------|--------|
| MAP-3  | Leaflet setup and tile configuration          | Frontend | —            | Done   |
| MAP-4  | `getMapPoints()` in the frontend service      | Frontend | —            | Done   |
| MAP-5  | `MapViewComponent`                            | Frontend | MAP-3, MAP-4 | Done   |
| MAP-6  | Map filters                                   | Frontend | MAP-5        | To do  |
| MAP-7  | Map tab in the app shell                      | Frontend | MAP-5        | Done   |
| MAP-8  | Map view verification and documentation       | Both     | MAP-3 – 7    | To do  |
| DATA-1 | Ward, group and problem code for API data     | Backend  | —            | Done   |
| SYNC-1 | Retry failed API requests during sync         | Backend  | —            | To do  |

MAP-3 and MAP-4 can run in parallel. DATA-1 and SYNC-1 are independent of the
map work and of each other.

## Rules that apply to every ticket

From `CLAUDE.md` and `.memory/knowledge/coding-standards.md`:

- Unit tests for every new piece of functionality, colocated with the source
  file (`foo.ts` → `foo.spec.ts`, decision-007).
- Handle null values explicitly. Most `MapPoint` and `CsbRequest` text fields
  can be null.
- Public-domain images and assets only.
- No hardcoded paths or URLs; they come from configuration.
- Any file that modifies data logs what it changed and when.
- Error messages are descriptive and include context.
- Work on a branch made from `main`, never commit directly to `main`.
- Record significant decisions in `.memory/project/decisions/` and add them to
  `MEMORY_INDEX.md`.

---

## MAP-3 — Leaflet setup and tile configuration

**Status:** Done · **Area:** Frontend · **Depends on:** —

### Why
The map view uses Leaflet (decision-003) with USGS National Map basemap tiles
(decision-004). Neither is installed or configured in the frontend yet.

### Work
1. Add `leaflet` and `@types/leaflet` to `package.json`. Pin an exact, current
   stable 1.x version.
2. Add Leaflet's stylesheet to the frontend build: the `styles` array in
   `apps/frontend/project.json` (currently only `apps/frontend/src/styles.scss`).
3. Add two settings to both `apps/frontend/src/environments/environment.ts` and
   `environment.prod.ts`:
   - `mapTileUrl` — the USGS National Map basemap tile template.
   - `mapAttribution` — the courtesy credit text, e.g. "USGS The National Map".
4. Don't reference Leaflet's default marker images (`marker-icon.png`, etc.).
   Points are drawn with `circleMarker` (decision-003).

### Done when
- `npx nx build frontend` succeeds with Leaflet's CSS included.
- The tile URL and attribution appear only in the environment files.
- No Leaflet marker PNGs are copied into or referenced by the build output.
- An existing spec, or a new small one, confirms both environment files define
  `mapTileUrl` and `mapAttribution`.

### Open questions
- **Exact tile URL (not yet verified).** The likely candidate is
  `https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}`.
  ArcGIS puts **y before x**, the reverse of the usual Leaflet `{z}/{x}/{y}`.
  Load a St. Louis tile in a browser to confirm before committing.
- Which USGS basemap style: `USGSTopo` (streets and topography) or
  `USGSImageryTopo` (aerial with labels)? The default is `USGSTopo`.

---

## MAP-4 — `getMapPoints()` in the frontend service

**Status:** Done · **Area:** Frontend · **Depends on:** —

### Why
The frontend has no way to call `GET /api/csb-requests/map-points` yet.

### Work
Add `getMapPoints(params)` to
`apps/frontend/src/app/services/csb-requests.service.ts`:
- Returns `Observable<MapPoint[]>`. `MapPoint` is already in `@org/types`
  (`libs/shared/types/src/lib/csb-request.ts`).
- Params: `neighborhood`, `ward`, `status`, `group`, `problemCode`, `year`,
  `month`, all optional.
- Sends only params that have a value. This matches the existing `search()`:
  skip `undefined`, `null` and `''`.

### Backend behavior to know
- With no `year` or `month`, the backend uses the **current UTC year and
  month** (decision-008). Each defaults on its own, so `?year=2025` alone
  returns the current month of 2025.
- A non-numeric `year` or `month` returns 400.
- Points with unusable coordinates are already filtered out on the server, so
  every returned point has numeric `lat`/`lng`.

### Done when
- The spec in `csb-requests.service.spec.ts` uses `HttpTestingController` and
  covers:
  - the correct URL;
  - all params sent when set;
  - empty, null and undefined params left out;
  - year and month sent as strings.

---

## MAP-5 — `MapViewComponent`

**Status:** Done · **Area:** Frontend · **Depends on:** MAP-3, MAP-4

### Why
This is the core of the feature: plotting CSB requests on a map.

### Work
Create a standalone component at
`apps/frontend/src/app/components/map-view/`, following the existing component
layout (`.component.ts`, `.component.html`, `.component.spec.ts`):

1. Create a Leaflet map centered on St. Louis (about lat 38.63, lng -90.24,
   zoom about 12), with the tile layer from `environment.mapTileUrl` and the
   attribution from `environment.mapAttribution`.
2. Use a **canvas renderer** (`L.canvas()`) and draw each point with
   `L.circleMarker` (decision-003). One busy month is about 13k points.
3. Put the markers in a single layer group that is cleared and refilled when
   new points arrive, rather than adding markers to the map one by one.
4. Each marker gets a popup showing address, problem name, status and the date
   the request was opened.
   - **Null handling:** every one of these fields can be null. Show a fallback
     such as "Unknown address", never the text "null".
   - **Escaping:** these values come from the public API. Build the popup with
     DOM nodes and `textContent`, or escape the values. Don't concatenate raw
     values into an HTML string.
5. Show a loading state, an empty state ("No requests with locations for this
   month") and an error state.
6. Initialize the map after the view exists (`ngAfterViewInit`) and call
   `map.remove()` in `ngOnDestroy`, so switching tabs doesn't leak maps.
7. For this ticket, load the current month's points on init through
   `getMapPoints()`. Filters come in MAP-6.

### Done when
- The component renders a map with markers in the running app.
- The spec mocks Leaflet (`jest.mock('leaflet', ...)`; jsdom has no canvas) and
  covers:
  - map creation with the configured tile URL and attribution;
  - one `circleMarker` per point;
  - popup text with null fields falling back correctly;
  - popup content escaped;
  - the loading, empty and error states;
  - `map.remove()` called on destroy.

### Open questions
- Marker color: one color for every point, or color by status (open vs.
  closed)? The default is a single color. If color is used, it needs a legend
  and must not be the only way to tell statuses apart.

---

## MAP-6 — Map filters

**Status:** To do · **Area:** Frontend · **Depends on:** MAP-5

### Why
Users need to choose which month and which kinds of requests appear on the map.

### Work
1. Add filter controls for **year**, **month**, ward, neighborhood, status,
   group and problem code. Load the options from the existing
   `getFilterOptions()` (`CsbFilterOptions`: `years`, `wards`, `neighborhoods`,
   `statuses`, `groups`, `problemCodes`). Month is a fixed 1–12 list.
2. **Always send `year` and `month` explicitly.** Default both to the current
   month on the frontend so the UI and the backend agree (decision-008).
3. Show which month is displayed, e.g. "Showing November 2026 · 6,610 requests".
4. Use `switchMap` so a new filter change cancels the request already in
   flight. Debounce rapid changes.
5. When the selected month has no data, the empty state should say so plainly.
   The current month can be empty until the nightly sync runs.

### Done when
- The spec covers:
  - options populated from `getFilterOptions()`;
  - defaults equal to the current year and month;
  - each filter change triggering exactly one `getMapPoints()` call with the
    right params;
  - an older in-flight request cancelled by a newer one;
  - the empty-state message.

### Known limitation (depends on DATA-1)
DATA-1 is now done — API-synced requests have ward, group and a normalized
problem code going forward, and existing rows have been backfilled. MAP-6
itself hasn't been built yet, so until it is, the **ward, group and
problem-code filters still don't exist in the UI at all**. One item carries
over from DATA-1: production ward values will be `null` for every post-March
2026 request until a real ward boundary shapefile is sourced and its license
confirmed (DATA-1 shipped with a synthetic test fixture only — see
decision-017). Either hide or flag the ward filter for affected months until
that's resolved, or note the limitation in the UI. Decide when you start this
ticket.

---

## MAP-7 — Map tab in the app shell

**Status:** Done · **Area:** Frontend · **Depends on:** MAP-5

### Why
The app has Search and Charts tabs. The map needs a way in.

### Work
1. In `apps/frontend/src/app/app.ts`, extend `type Tab = 'search' | 'charts'`
   with `'map'` and add `MapViewComponent` to `imports`.
2. In `apps/frontend/src/app/app.html`, add a "Map" button next to Search and
   Charts, with the same active and inactive styling. Render
   `<app-map-view />` inside an `@if (activeTab === 'map')` block.
3. Because of the `@if`, the map is created when the tab opens and destroyed
   when it closes. MAP-5's `ngOnDestroy` cleanup must handle that.

### Done when
- `app.spec.ts` covers switching to the Map tab and showing the map component,
  and switching away removing it.
- Switching tabs back and forth in the running app doesn't stack up Leaflet
  maps, and the console shows no errors.

---

## MAP-8 — Map view verification and documentation

**Status:** To do · **Area:** Both · **Depends on:** MAP-3 through MAP-7

### Work
1. Run the frontend-coverage-reviewer and fix any gaps it finds in the new map
   files.
2. Run the app (`npx nx serve backend` and `npx nx serve frontend`) and check:
   - The map loads with USGS tiles and the credit is visible.
   - Points appear and their popups are correct.
   - Filters update the map.
   - **Repaired sign-flipped points** (decision-006) land inside St. Louis,
     roughly lat 38.53–38.78 and lng -90.33 to -90.16, not in another
     hemisphere.
   - Switching tabs doesn't leak maps or log errors.
3. Add a closing entry to `docs/feature-builder-log.md`: what shipped, and
   anything deferred.
4. Update `.memory/project/MEMORY_INDEX.md` and add decision entries for
   anything decided along the way, such as the tile style or marker color.

### Done when
- All frontend and backend tests pass.
- The manual checklist above has been run and its results noted in the log.
- Memory and log entries are up to date.

---

## DATA-1 — Ward, group and problem code for API-synced requests

**Status:** Done · **Area:** Backend · **Depends on:** —

### Why
Since March 2026, all data comes from the Open311 API rather than the CSV
exports. The API has **no ward or group field** and uses **different problem
codes**. Figures are from the local DB on 2026-12-01:

- About 89k requests from March 2026 onward have no `ward` or `group_name`.
  Ward and group filters and the group chart silently leave out all recent
  data.
- The API sends numeric codes (`740`); the CSVs use text codes
  (`Weeds-Vacant Bldg`). About 35k recent requests (227 distinct codes) don't
  match any CSV code, so problem-code filters miss them.
- The existing CSV `ward` values are also inconsistent: `01` and `1` both
  appear, along with junk like `10th`, `50`, `100` and `.`.

### Work
1. **Ward from coordinates.** Add a ward lookup that works like
   `apps/backend/src/neighborhoods/neighborhood-lookup.service.ts`: a
   point-in-polygon check against a ward boundary shapefile, with the
   directory coming from config.
   - Neighborhood **can't** stand in for ward: 71 of 88 neighborhoods cross ward
     lines.
   - Use the **current 14-ward map**.
2. **Normalize ward values** to a two-digit code (`01`–`14`), turning junk into
   null. Follow the pattern of `normalizeNeighborhood()`.
3. **Problem-code mapping.** Build a mapping between API numeric codes and CSV
   text codes by matching `plain_english_name`. Decide which format is stored
   (see open questions). Names that don't match anything stay as they are and
   are logged.
4. **Group from problem code.** In the CSV history, 317 of 318 problem codes
   map to exactly one group. Use that mapping to fill `group_name`, and leave
   the one ambiguous code null.
5. **Apply in the sync.** Add ward, group and the normalized problem code to
   `CsbSyncService.enrichRecord()` so new data arrives complete.
6. **Backfill existing rows.** Reuse the pattern of
   `tools/repair-csv-columns.ts` and
   `apps/backend/src/csb-api/csv-column-repair.ts`:
   - fill empty fields only (`COALESCE`);
   - safe to run more than once;
   - log the counts and the time;
   - run as an Nx target.

### Done when
- Every post-March request that has coordinates has a normalized two-digit
  ward.
- Ward, group and problem-code filters return API-synced requests (search,
  map-points and the group chart).
- Unit tests cover:
  - ward lookup inside, outside and on the city boundary;
  - null coordinates;
  - ward normalization, including junk values;
  - code mapping, including names that don't match;
  - group filling, including the ambiguous code;
  - backfill idempotency.
- The problem-code format decision is recorded in `.memory/project/decisions/`.

### Open questions
- **Ward boundary source and license.** The file must be public domain
  (CLAUDE.md). Confirm the license of the City of St. Louis ward boundaries
  before adding them to `data/`.
- **Which problem-code format to store:** the CSV text codes (keeps existing
  filters and history working) or the API numeric codes (the source going
  forward)? Storing both is also an option.

---

## SYNC-1 — Retry failed API requests during sync

**Status:** To do · **Area:** Backend · **Depends on:** —

### Why
In `apps/backend/src/csb-api/csb-api.service.ts`, `fetchWindow()` catches any
HTTP error, logs it and returns `[]`. Two problems follow:

- **Silent data loss.** Because the sync's next start date comes from the
  newest record in the DB, a window that fails is never fetched again unless
  someone notices and re-syncs with `?from=`.
- **No timeout.** `HttpModule` is registered without a timeout
  (`csb-api.module.ts`). During the 2026-11-30 backfill, one request hung for
  about 20 minutes before failing with "socket hang up".

### Work
1. Set an HTTP request timeout, with the value from config (e.g.
   `CSB_API_TIMEOUT_MS`).
2. Retry failed window requests a few times with backoff. Make the attempt
   count and delay configurable, with reasonable defaults.
3. If a window still fails after all retries, record it. Add a
   `failedWindows: { from: string; to: string; error: string }[]` field to
   `SyncResult`, and log each failure at error level with its date range.
4. The manual `POST /sync` response then shows any failures, and the nightly
   cron logs them.
5. Make sure retries work with the record-cap splitting in
   `fetchRangeUnderCap()`. A retried window that comes back at the cap must
   still be split.

### Done when
- Unit tests cover:
  - success after one or more failed attempts;
  - giving up after the maximum attempts and reporting the window in
    `failedWindows`;
  - a timeout treated as a failure;
  - a retried response at the cap still being split.
- Update the existing test "returns empty array and continues on HTTP error"
  to match the new behavior.
- A sync with no failures returns `failedWindows: []`.

### Open questions
- After a failure, should the sync go on to later windows (current behavior)
  or stop? The default is to go on and report.
