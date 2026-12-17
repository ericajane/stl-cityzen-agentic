# Decision 009 - Confirm USGS tile URL template and basemap style

**Date:** 2026-12-08
**Review by:** 2027-03-08
**Status:** Active
**Owner:** Erica Knaup

**Decision:** The map view's tile template is `https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}` (ArcGIS tile addressing: `{z}/{y}/{x}`, not Leaflet's usual `{z}/{x}/{y}`), using the `USGSTopo` style. Both the URL template and attribution text live only in `environment.ts`/`environment.prod.ts` as `mapTileUrl`/`mapAttribution`.

**Rationale:** Confirmed per MAP-3's open question by requesting a St. Louis tile (z=12, x=1021, y=1570) directly: `USGSTopo` returned a valid topo tile (HTTP 200, `image/jpeg`) showing recognizable St. Louis landmarks (City of Saint Louis boundary, I-44, Mississippi River).

**Alternatives rejected:** `USGSImageryTopo` at the same z/x/y returned HTTP 404 for this tile scheme, so it was not adopted. `{z}/{x}/{y}` ordering (Leaflet's default) was not used since the ArcGIS tile service expects `{z}/{y}/{x}`.

**Related:** decision-004 (USGS basemap tile source). Resolves PRD §8 open question 1 (`docs/3.1/prd.md`).
