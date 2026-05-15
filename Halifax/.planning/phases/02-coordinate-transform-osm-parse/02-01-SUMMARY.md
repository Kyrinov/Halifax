---
phase: 02-coordinate-transform-osm-parse
plan: 01
tags: [web-worker, map, domparser, coordinate-transform, osm]
requires:
  phase: 1
  provides:
    - osmWorker.js — Classic Web Worker that fetches /map.osm, parses XML, converts lat/lon to pixel coordinates, posts {roads, buildings} to main thread
    - WorldScene.js modified — spawns Worker, stores roads/buildings on this.roads/this.buildings, handles errors
affects: [map-render, player-entity, camera]
tech-stack:
  added: []
  patterns: [classic-web-worker, postmessage, lat-lon-to-px-transform, y-axis-inversion]
key-files:
  created:
    - src/map/osmWorker.js
  modified:
    - src/scenes/WorldScene.js
key-decisions:
  - "Classic Worker (no ES6 import/export) to avoid syntax errors in worker context"
  - "fetch('/map.osm') with leading slash — Worker fetch resolves from file's own URL, not server root"
  - "BOUNDS values inlined in Worker to match constants.js exactly"
  - "Y-axis inversion: (maxLat - lat) maps north to y=0 (screen top)"
patterns-established:
  - "Classic Worker pattern: no ES6 modules, self.postMessage for IPC"
  - "Absolute path fetch in Worker: always use '/' prefix for server-relative URLs"
  - "Lat/lon to pixel: equirectangular projection with inverted Y axis"
requirements-completed: [MAP-01, MAP-04]
duration: 5min
completed: 2026-05-15
---

# Phase 2 Plan 01 Summary

**Classic Web Worker that fetches and parses 14MB map.osm off main thread, delivering roads[] and buildings[] arrays to WorldScene via postMessage**

## Performance

- **Duration:** 5 min
- **Started:** 2026-05-15T14:33:00Z
- **Completed:** 2026-05-15T14:38:47Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
1. Created `src/map/osmWorker.js` — a classic Web Worker that fetches `/map.osm`, parses XML with DOMParser, builds a node lookup table, filters ways by highway/building tag, converts lat/lon to pixel coordinates (with Y-axis inversion), and postMessages `{ roads, buildings }` to the main thread
2. Modified `src/scenes/WorldScene.js` to spawn the Worker in `create()`, store results on `this.roads`/`this.buildings`, log counts to console, and handle both `onmessage` and `onerror` — all Phase 1 code preserved verbatim
3. All verifications passed: Worker spawn confirmed, OSM data storage initialized, error handler present, original import and green rectangle preserved

## Task Commits

Each task was committed atomically:

1. **Task 1: Create osmWorker.js** - `45292aa` (feat)
2. **Task 2: Wire Worker into WorldScene.js** - `45292aa` (feat)

**Plan metadata:** `45292aa` (docs: complete plan)

## Files Created/Modified
- `src/map/osmWorker.js` — Classic Web Worker: fetches map.osm, parses XML, builds nodeMap, filters ways by ROAD_TYPES Set, converts coords to pixels, postMessages result
- `src/scenes/WorldScene.js` — Added `this.roads`/`this.buildings` properties in constructor; Worker spawn + onmessage/onerror handlers in create()

## Decisions Made
None - followed plan as specified

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
Phase 2 complete. Phase 3 (Map Render) can now reference `this.roads` and `this.buildings` arrays to bake a RenderTexture of the Halifax street grid. The roads[] and buildings[] data is available as plain JS objects on WorldScene instances.

---
*Phase: 02-coordinate-transform-osm-parse*
*Completed: 2026-05-15*
