---
classification: internal
project: proj-lessons
doc_type: api-limitation
---

# Bundlers copy CSS assets whether or not the referencing code ever runs

## What happened

MAP-3 required that no Leaflet marker PNGs be copied into or referenced by
the frontend build. The first attempt imported Leaflet's stock stylesheet
from `node_modules/leaflet/dist/leaflet.css` directly in
`apps/frontend/project.json`'s `styles` array. The build succeeded, but
`marker-icon.png`, `layers.png`, and `layers-2x.png` ended up in `dist/`
anyway — even though the app's code never instantiates `L.Icon.Default` or
`L.Control.Layers`. Separately, the map tile service (ArcGIS, serving USGS
basemap tiles) expects `{z}/{y}/{x}` URL ordering, not Leaflet's usual
`{z}/{x}/{y}` default, which only surfaced by actually requesting a known
tile and checking the response rather than assuming Leaflet's default
addressing applied.

## What was learned

Angular's bundler resolves every CSS `url()` it finds in a stylesheet,
independent of whether the JavaScript that *would* reference those icons is
ever called. "This code path is unreachable" is not the same claim as "this
asset is unreachable" — a bundler reasons about the stylesheet, not about
your runtime call graph. The fix was committing a locally maintained,
trimmed copy of `leaflet.css` with the three icon-referencing rules removed,
referenced from `project.json` instead of the `node_modules` path directly.
That's a real, ongoing maintenance cost: if Leaflet is upgraded later, the
trimmed copy has to be manually re-diffed against the new release, and
nothing currently flags drift automatically.

## How to apply it

When a ticket's acceptance criterion is about build *output* (no marker
PNGs, no unused assets), verify the actual build output directly — don't
infer it from reading the source code for unreachable references. Expect a
naive `import 'package/dist/style.css'` to drag in anything that stylesheet
points to, regardless of what your code does with the library. When a
tile/map service's addressing convention differs from your library's
default, confirm the actual working scheme by requesting a known tile and
checking the response, rather than assuming the library's default matches
the service.

## Source

`docs/3.1/iteration-log.md` (Run 001, items 8, 2), `.memory/project/decisions/decision-009.md`.
