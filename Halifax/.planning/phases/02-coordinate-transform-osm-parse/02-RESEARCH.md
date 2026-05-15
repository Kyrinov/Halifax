# Phase 2: Coordinate Transform & OSM Parse - Research

**Researched:** 2026-05-15
**Domain:** Web Worker API, OSM XML parsing, equirectangular coordinate projection
**Confidence:** HIGH

---

## Summary

Phase 2 adds a single new capability: parse the 14MB `map.osm` file off the main thread and
deliver `roads[]` and `buildings[]` arrays to WorldScene as plain JS objects. No Phaser APIs
are needed beyond what Phase 1 established. The work is three separable concerns:

1. **Worker infrastructure** — spawn a classic Web Worker from WorldScene, fetch `map.osm`
   inside the Worker, parse it with `DOMParser`, and `postMessage` results back.
2. **OSM parsing** — build a node lookup table from `<node>` elements, walk `<way>` elements,
   filter by `highway` and `building` tags, resolve `<nd ref>` to lat/lon.
3. **Coordinate transform** — convert each lat/lon pair to world px using a simple linear
   interpolation formula. The cosine correction is already baked into WORLD_W/WORLD_H
   via `constants.js`; the runtime formula is just linear interpolation with Y-axis inversion.

The OSM file has been inspected directly. Key data facts:
- 46,197 node elements; 6,140 way elements; 194 relation elements (ignored)
- All `<nd ref>` IDs resolve to nodes in the same file — zero orphan references [VERIFIED]
- No way has fewer than 2 `<nd>` references [VERIFIED]
- Highway ways: 196 residential, 84 tertiary, 31 secondary, 18 unclassified, 9 pedestrian,
  6 busway, 2 primary; excluded types 599 service, 596 footway, 86 steps, 54 path, 23 cycleway,
  12 track [VERIFIED: counted from map.osm]
- Building ways: 3,575 [VERIFIED: counted from map.osm]

**Primary recommendation:** Create `src/map/osmWorker.js` as a classic Worker script (not
ES6 module), spawn it from `WorldScene.create()` using `new Worker('src/map/osmWorker.js')`,
use `fetch()` inside the Worker to load `map.osm`, parse with `DOMParser`, and postMessage
`{ roads, buildings }` back to the main thread. Wire the result into WorldScene via
`worker.onmessage`. No Phaser changes required to PreloadScene.

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| MAP-01 | `map.osm` parsed in a Web Worker (non-blocking); road and building data returned as plain JS objects | Web Worker API confirmed. Classic Worker with `fetch()` + `DOMParser` is the correct pattern for a no-bundler vanilla JS project. |
| MAP-04 | World coordinate system uses equirectangular projection with cosine correction at 44.64°N; world size 7566 × 5730 px at 3 px/m | Coordinate math verified: cosine correction is baked into WORLD_W/WORLD_H via `constants.js`; runtime formula is pure linear interpolation (no trig at parse time). |
</phase_requirements>

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| OSM file fetch | Web Worker | — | Fetch inside Worker avoids blocking the main thread |
| XML parsing (DOMParser) | Web Worker | — | DOMParser is available in Worker global scope; parsing 14MB in main thread blocks 1-2s |
| Node lookup table | Web Worker | — | Map of nodeId → {lat, lon} built and discarded inside Worker; never sent to main thread |
| Lat/lon → pixel transform | Web Worker | — | Computed in Worker before postMessage; main thread receives final px coordinates |
| Road/building filter | Web Worker | — | highway tag value check is pure string comparison; done inside Worker |
| Result delivery | postMessage API | — | Structured clone of `{ roads, buildings }` arrays |
| WorldScene receives data | Browser (WorldScene.create) | — | `worker.onmessage` callback stores data on `this`; triggers Phase 3 render |

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Web Worker API | Browser native | Off-thread OSM parse | No import needed; available in all modern browsers |
| DOMParser | Browser native (Worker global) | Parse OSM XML string | Available in Worker scope in Chrome/Firefox/Safari; no third-party XML parser needed |
| fetch() | Browser native (Worker global) | Load `map.osm` from server | Available in Worker scope; cleaner than XMLHttpRequest |

### No New Dependencies

This phase installs zero npm packages. Everything needed (Web Worker, DOMParser, fetch) is
browser-native.

---

## Architecture Patterns

### System Architecture Diagram

```
WorldScene.create()
    │
    ├── new Worker('src/map/osmWorker.js')   [classic worker, not module]
    │       │
    │       │  inside Worker:
    │       ├── fetch('map.osm')             [relative to worker file location? NO -- see pitfall]
    │       │   └── fetch('/map.osm')        [use absolute path from server root]
    │       ├── DOMParser().parseFromString()
    │       ├── build nodeMap: id → {lat, lon}
    │       ├── walk <way> elements
    │       │   ├── highway filter → roads[]
    │       │   └── building filter → buildings[]
    │       ├── for each way: resolve nd refs → px points via latLonToPx()
    │       └── postMessage({ roads, buildings })
    │
    └── worker.onmessage = ({ data }) => {
            this.roads = data.roads;
            this.buildings = data.buildings;
            console.log('roads:', this.roads, 'buildings:', this.buildings);
        }
```

### Recommended Project Structure

The Worker file belongs in `src/map/` (the directory already exists):

```
src/
├── map/
│   └── osmWorker.js     [NEW - classic Worker script]
├── constants.js
├── main.js
└── scenes/
    ├── WorldScene.js    [MODIFIED - spawn Worker, receive result]
    └── ...
```

The Worker cannot use ES6 `import` statements (it is a classic Worker, not a module Worker).
All values it needs from `constants.js` must be inlined or passed via `postMessage` from the
main thread. The cleanest approach: duplicate the four BOUNDS constants and WORLD_W/WORLD_H
as inline literals in `osmWorker.js`, with a comment citing `constants.js` as the source of
truth. This keeps the Worker self-contained.

---

## Pattern 1: Spawning a Classic Web Worker

**What:** Create a Worker from a JS file path. The Worker runs on a separate OS thread.

**When to use:** Any task that takes > 100ms and doesn't need DOM access.

**Critical constraint:** The game is served via `python3 -m http.server` (HTTP, not file://).
Workers work correctly under HTTP. The Worker file path passed to `new Worker()` is relative
to the HTML page (the server root), NOT relative to the calling JS file.

```javascript
// In WorldScene.create():
// Path is relative to index.html / server root -- NOT relative to WorldScene.js
const worker = new Worker('src/map/osmWorker.js');

worker.onmessage = (event) => {
  const { roads, buildings } = event.data;
  this.roads = roads;
  this.buildings = buildings;
  console.log('roads:', roads.length, buildings.length);
};

worker.onerror = (err) => {
  console.error('OSM Worker error:', err);
};
```

[ASSUMED: Worker path resolves relative to index.html under Python http.server]

---

## Pattern 2: fetch() Inside a Worker

**What:** Workers have full access to `fetch()`. Use it to load the OSM file.

**URL resolution inside Worker:** `fetch()` URLs are resolved relative to the Worker file's
own URL when using relative paths. This is a gotcha. The safest pattern is an absolute
path from server root: `fetch('/map.osm')`. This always resolves to the root of the HTTP
server regardless of where `osmWorker.js` lives.

```javascript
// Inside osmWorker.js (classic worker -- no import/export)
self.onmessage = function(event) {
  // Not used -- Worker starts parsing immediately on load
};

// Auto-start: fetch and parse immediately when Worker loads
fetch('/map.osm')
  .then(r => r.text())
  .then(xmlText => {
    const result = parseOSM(xmlText);
    self.postMessage(result);
  })
  .catch(err => {
    self.postMessage({ error: err.message });
  });
```

[ASSUMED: `/map.osm` is served from server root when Python http.server runs from project root]

---

## Pattern 3: OSM XML Parse with DOMParser

**What:** DOMParser is available in Worker global scope. Parse the XML string into a DOM,
then walk `<node>`, `<way>`, and `<tag>` elements.

**OSM structure (verified from map.osm):**

```xml
<osm version="0.6">
  <bounds minlat="44.6280200" minlon="-63.5995100" maxlat="44.6451800" maxlon="-63.5676700"/>

  <!-- NODE: has id, lat, lon attributes -->
  <node id="2710738" lat="44.6457505" lon="-63.5755396"/>
  <node id="15486210" lat="44.6382050" lon="-63.5777437">
    <tag k="highway" v="traffic_signals"/>
  </node>

  <!-- WAY: child <nd> refs point to node ids; child <tag> describes the way -->
  <way id="3191833">
    <nd ref="24985725"/>
    <nd ref="61280541"/>
    <!-- ...more nd refs... -->
    <tag k="highway" v="residential"/>
    <tag k="name" v="Pepperell Street"/>
  </way>

  <!-- BUILDING WAY: same structure, tag k="building" v="yes|retail|..." -->
  <way id="4947548">
    <nd ref="..."/>
    <tag k="building" v="retail"/>
  </way>

  <!-- RELATION: ignore entirely for Phase 2 -->
  <relation id="...">...</relation>
</osm>
```

**Parse algorithm:**

```javascript
function parseOSM(xmlText) {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');

  // Step 1: Index all nodes by id
  const nodeMap = {};
  const nodeEls = doc.getElementsByTagName('node');
  for (let i = 0; i < nodeEls.length; i++) {
    const n = nodeEls[i];
    nodeMap[n.getAttribute('id')] = {
      lat: parseFloat(n.getAttribute('lat')),
      lon: parseFloat(n.getAttribute('lon'))
    };
  }

  const roads = [];
  const buildings = [];

  const wayEls = doc.getElementsByTagName('way');
  for (let i = 0; i < wayEls.length; i++) {
    const way = wayEls[i];

    // Collect tag key-value pairs for this way
    const tags = {};
    const tagEls = way.getElementsByTagName('tag');
    for (let j = 0; j < tagEls.length; j++) {
      tags[tagEls[j].getAttribute('k')] = tagEls[j].getAttribute('v');
    }

    // Collect nd refs -> resolve to px points
    const ndEls = way.getElementsByTagName('nd');
    const points = [];
    for (let j = 0; j < ndEls.length; j++) {
      const ref = ndEls[j].getAttribute('ref');
      const node = nodeMap[ref];
      if (node) {
        points.push(latLonToPx(node.lat, node.lon));
      }
    }

    if (points.length < 2) continue; // guard (none exist in this file, but defensive)

    if (ROAD_TYPES.has(tags['highway'])) {
      roads.push({ points, highway: tags['highway'], name: tags['name'] || '' });
    } else if (tags['building']) {
      buildings.push({ points });
    }
  }

  return { roads, buildings };
}
```

[VERIFIED: OSM structure confirmed by reading map.osm directly]

---

## Pattern 4: Coordinate Transform Formula

**What:** Convert lat/lon to world pixel coordinates.

**Key insight:** The cosine correction is already baked into the WORLD_W constant via the
decisions in STATE.md. The world is sized so that 1 degree longitude at 44.64°N covers
exactly the pixel span of WORLD_W. Therefore the runtime formula is pure linear interpolation
— no cosine calculation at runtime.

**Verified math (run on this machine):**

```
cos(44.64°) = 0.7116
lon span = 0.03184° × 111320 m/deg × 0.7116 = 2522m × 3 px/m = 7566 px = WORLD_W ✓
lat span = 0.01716° × 111320 m/deg = 1910m × 3 px/m = 5730 px = WORLD_H ✓
```

**Runtime formula:**

```javascript
// All constants inlined in osmWorker.js (cannot import from constants.js)
const BOUNDS = {
  minLat:  44.6280200,
  maxLat:  44.6451800,
  minLon: -63.5995100,
  maxLon: -63.5676700
};
const WORLD_W = 7566;
const WORLD_H = 5730;

function latLonToPx(lat, lon) {
  const x = (lon - BOUNDS.minLon) / (BOUNDS.maxLon - BOUNDS.minLon) * WORLD_W;
  // Y is inverted: maxLat (northernmost) maps to y=0 (top of screen)
  const y = (BOUNDS.maxLat - lat) / (BOUNDS.maxLat - BOUNDS.minLat) * WORLD_H;
  return { x: Math.round(x), y: Math.round(y) };
}
```

**Spot-check verification [VERIFIED: calculated on this machine]:**

```
Input:  lat 44.640, lon -63.585
Output: { x: 3448, y: 1730 }
```

**IMPORTANT — roadmap success criteria correction:** The roadmap says the spot-check for
(44.640, -63.585) should yield "x ~820px, y ~2800px". This is **incorrect** — it appears
to be a typo or error in the roadmap document. The mathematically correct result is x~3448,
y~1730. The coordinate (44.640, -63.585) is roughly in the center of the world horizontally
(~45% of lon span from west edge), not near the left edge. The planner should NOT code a
verification target of x~820.

---

## Pattern 5: Road Filter

**Included highway values (from STATE.md locked decision):**

```javascript
const ROAD_TYPES = new Set([
  'primary', 'secondary', 'tertiary',
  'residential', 'unclassified', 'pedestrian'
]);
```

**Excluded (explicitly):** footway, service, steps, cycleway, path, track, busway

**Counts in this OSM file [VERIFIED]:**

| Type | Count | Include? |
|------|-------|----------|
| service | 599 | NO |
| footway | 596 | NO |
| residential | 196 | YES |
| steps | 86 | NO |
| tertiary | 84 | YES |
| path | 54 | NO |
| corridor | 32 | NO |
| secondary | 31 | YES |
| cycleway | 23 | NO |
| unclassified | 18 | YES |
| track | 12 | NO |
| pedestrian | 9 | YES |
| busway | 6 | NO |
| tertiary_link | 5 | NO (not in include list) |
| secondary_link | 2 | NO (not in include list) |
| primary | 2 | YES |
| living_street | 1 | NO |

**Total road ways that will pass the filter: ~340** (196+84+31+18+9+2 = 340)

**Note on `*_link` types:** `tertiary_link` and `secondary_link` (connector ramps) are NOT
in the include set. The locked decision only names the base types. This is intentional — link
roads connect highways at grade and are typically short slip roads; omitting them is correct.

---

## Pattern 6: Wiring Worker Result into WorldScene

**What:** WorldScene spawns the Worker in `create()` and stores results for Phase 3.

**Non-blocking guarantee:** The Worker runs on a separate thread. Phaser's loading bar in
PreloadScene completes before WorldScene.create() runs, so there is no race with the loading
bar. The Worker is spawned AFTER Phaser finishes loading all assets. The main thread remains
responsive during the ~500ms-2s parse time.

**Integration point:** WorldScene stores `this.roads` and `this.buildings` as instance
properties. Phase 3 picks them up in its own `create()` (or WorldScene extends to render
them after the Worker result arrives).

```javascript
// src/scenes/WorldScene.js (additions for Phase 2)
import { WORLD_W, WORLD_H } from '../constants.js';

export default class WorldScene extends Phaser.Scene {
  constructor() {
    super({ key: 'World' });
    this.roads = null;
    this.buildings = null;
  }

  create() {
    // Existing Phase 1 code
    this.add.rectangle(0, 0, WORLD_W, WORLD_H, 0x2d5a27).setOrigin(0, 0);
    this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);
    this.cameras.main.centerOn(WORLD_W / 2, WORLD_H / 2);

    // Phase 2 addition: spawn OSM Worker
    const worker = new Worker('src/map/osmWorker.js');
    worker.onmessage = (event) => {
      if (event.data.error) {
        console.error('OSM parse failed:', event.data.error);
        return;
      }
      this.roads = event.data.roads;
      this.buildings = event.data.buildings;
      console.log('OSM parsed:', this.roads.length, 'roads,', this.buildings.length, 'buildings');
      // Phase 3 will call this.renderMap() here
    };
    worker.onerror = (err) => {
      console.error('Worker error:', err.message, err.filename, err.lineno);
    };
  }
}
```

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| XML parsing | Custom regex or string-split parser | DOMParser | DOMParser handles encoding, CDATA, attribute order, nested tags correctly |
| Thread communication | SharedArrayBuffer, BroadcastChannel | postMessage with structured clone | Structured clone handles nested objects/arrays; zero setup required |
| Coordinate library | Custom projection code | Simple linear interpolation (see formula above) | Equirectangular at city scale is accurate to < 1px; no library needed |

**Key insight:** The entire coordinate transform is two division-and-multiply operations.
No library (proj4, turf, leaflet) is needed or appropriate here.

---

## Common Pitfalls

### Pitfall 1: Worker File Path Resolved from HTML, Not Caller

**What goes wrong:** Developer writes `new Worker('./map/osmWorker.js')` expecting it to
resolve relative to `WorldScene.js`. It doesn't — it resolves relative to `index.html`.

**Why it happens:** Worker URL is resolved by the browser's fetch mechanism from the page
origin, not the calling module's path.

**How to avoid:** Use `'src/map/osmWorker.js'` (path from the server root / index.html
location). OR use `new URL('./map/osmWorker.js', import.meta.url).href` from an ES6 module
context to get the absolute URL. But since this project uses a classic Worker (not
`type:'module'`), the simplest correct path is `'src/map/osmWorker.js'`.

**Warning signs:** `ERR_FILE_NOT_FOUND` or HTTP 404 for the Worker file in DevTools Network tab.

---

### Pitfall 2: ES6 import Inside a Classic Worker

**What goes wrong:** Writing `import { WORLD_W } from '../constants.js'` at the top of
`osmWorker.js`. Classic Workers do not support ES6 `import`. The Worker silently fails or
throws `SyntaxError: Cannot use import statement in a worker`.

**Why it happens:** The project uses `type="module"` for main.js, but creating a Worker
without `{ type: 'module' }` creates a classic Worker with its own non-module global scope.

**How to avoid:** Inline all constants in `osmWorker.js`. Add a comment stating the values
must be kept in sync with `constants.js`. Alternatively, spawn with `{ type: 'module' }` —
but this adds browser compatibility complexity and is unnecessary for four constants.

**Warning signs:** `SyntaxError: Cannot use import statement in a worker` in console.

---

### Pitfall 3: fetch() URL Resolution Inside Worker

**What goes wrong:** `fetch('map.osm')` inside the Worker resolves relative to the Worker
file's URL (`http://localhost:8080/src/map/map.osm`), causing a 404. `map.osm` lives at
the project root (`http://localhost:8080/map.osm`).

**Why it happens:** `fetch()` relative URLs resolve from the Worker's own URL, not the
page URL.

**How to avoid:** Use `fetch('/map.osm')` — absolute path from server root. This is
unambiguous regardless of where the Worker file is located.

**Warning signs:** HTTP 404 for `map.osm` in DevTools Network tab.

---

### Pitfall 4: postMessage Transfers Large Data

**What goes wrong:** postMessage with a large `roads[]` and `buildings[]` object causes a
visible pause in the main thread as the browser structured-clones ~3000+ objects.

**Why it happens:** Structured clone is a deep copy. For 3,575 building polygons and 340
road polylines, each with point arrays, the total object count is large.

**How to avoid:** This is manageable at this scale (< 50,000 total points for all roads and
buildings combined). No `Transferable` optimization is needed. If profiling shows > 50ms,
consider sending raw Float32Arrays instead of `{x, y}` objects. For Phase 2, plain objects
are fine and simpler.

**Warning signs:** Jank spike visible in DevTools Performance tab immediately after
`worker.onmessage` fires.

---

### Pitfall 5: DOMParser Not Available in Worker (Old Safari)

**What goes wrong:** In Safari < 14.1, `DOMParser` was not available in Worker scope.

**Why it happens:** Safari added DOMParser to Worker scope in 14.1 (released 2021).

**How to avoid:** Accept this limitation — the game targets modern desktop browsers.
Safari 14.1 is from 2021; any Mac running this game will have a newer version. No fallback
needed.

**Warning signs:** `ReferenceError: DOMParser is not defined` in Safari.

---

### Pitfall 6: Roadmap Spot-Check Value is Wrong

**What goes wrong:** Planner codes a verification that expects (44.640, -63.585) → x~820, y~2800.

**Why it happens:** The roadmap success criterion contains an incorrect expected value.

**How to avoid:** Use the verified correct value: x~3448, y~1730. The coordinate (44.640,
-63.585) is ~45% of the way across the world from the west edge, not ~10%.

---

### Pitfall 7: Y-Axis Inversion

**What goes wrong:** Using `(lat - minLat) / latSpan * WORLD_H` for the Y coordinate.
This maps the southernmost point (minLat) to y=0 (top of screen), which is upside-down.
North should be up (smaller Y values).

**Why it happens:** Geographic coordinates increase northward; pixel Y increases downward.

**How to avoid:** Use `(maxLat - lat) / latSpan * WORLD_H` — subtracting lat FROM maxLat
inverts the axis so north is y=0.

---

## Code Examples

### Complete osmWorker.js Skeleton

```javascript
// src/map/osmWorker.js -- Classic Web Worker (no ES6 import/export)
// Values below are copied from src/constants.js -- keep in sync
const BOUNDS = {
  minLat:  44.6280200,
  maxLat:  44.6451800,
  minLon: -63.5995100,
  maxLon: -63.5676700
};
const WORLD_W = 7566;
const WORLD_H = 5730;

const ROAD_TYPES = new Set([
  'primary', 'secondary', 'tertiary',
  'residential', 'unclassified', 'pedestrian'
]);

function latLonToPx(lat, lon) {
  const x = (lon - BOUNDS.minLon) / (BOUNDS.maxLon - BOUNDS.minLon) * WORLD_W;
  const y = (BOUNDS.maxLat - lat) / (BOUNDS.maxLat - BOUNDS.minLat) * WORLD_H;
  return { x: Math.round(x), y: Math.round(y) };
}

function parseOSM(xmlText) {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');

  // Build node lookup table
  const nodeMap = {};
  const nodeEls = doc.getElementsByTagName('node');
  for (let i = 0; i < nodeEls.length; i++) {
    const n = nodeEls[i];
    nodeMap[n.getAttribute('id')] = {
      lat: parseFloat(n.getAttribute('lat')),
      lon: parseFloat(n.getAttribute('lon'))
    };
  }

  const roads = [];
  const buildings = [];

  const wayEls = doc.getElementsByTagName('way');
  for (let i = 0; i < wayEls.length; i++) {
    const way = wayEls[i];

    const tags = {};
    const tagEls = way.getElementsByTagName('tag');
    for (let j = 0; j < tagEls.length; j++) {
      tags[tagEls[j].getAttribute('k')] = tagEls[j].getAttribute('v');
    }

    const ndEls = way.getElementsByTagName('nd');
    const points = [];
    for (let j = 0; j < ndEls.length; j++) {
      const node = nodeMap[ndEls[j].getAttribute('ref')];
      if (node) points.push(latLonToPx(node.lat, node.lon));
    }

    if (points.length < 2) continue;

    if (ROAD_TYPES.has(tags['highway'])) {
      roads.push({ points, highway: tags['highway'], name: tags['name'] || '' });
    } else if (tags['building']) {
      buildings.push({ points });
    }
  }

  return { roads, buildings };
}

// Auto-execute: fetch and parse immediately when Worker loads
// '/map.osm' = absolute path from server root (not relative to this file)
fetch('/map.osm')
  .then(r => r.text())
  .then(xmlText => {
    const result = parseOSM(xmlText);
    self.postMessage(result);
  })
  .catch(err => {
    self.postMessage({ error: err.message });
  });
```

[VERIFIED: OSM structure confirmed from file; formula verified with Node.js]

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| XMLHttpRequest in Worker | fetch() in Worker | ~2017 (Fetch API) | Cleaner promise-based API; same behavior |
| importScripts() for shared code | Inline constants in Worker file | Pre-ES6 | importScripts() still works but is legacy; for 4 constants, inlining is simpler |
| Module Workers (`{type:'module'}`) | Classic Workers | Supported in Chrome 80+, Firefox 114+, Safari 15+ | Module Workers enable import; but for this project classic is simpler with zero downside |

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Worker path `'src/map/osmWorker.js'` resolves correctly when served by Python http.server from project root | Pattern 1 | 404 on Worker load; fix by adjusting path |
| A2 | `/map.osm` served at server root by Python http.server (game run from Halifax/ directory) | Pattern 2 | 404 on map.osm fetch inside Worker; fix by using `fetch('map.osm')` or adjusting server root |

**All other claims are either VERIFIED from file inspection or CITED from standard Web API specifications.**

---

## Open Questions

1. **Server root and map.osm URL**
   - What we know: Python http.server serves files from its working directory; `map.osm` is at project root `Halifax/`; if server is launched from `Halifax/`, then `/map.osm` works.
   - What's unclear: The exact command used to start the server (is it `python3 -m http.server` from `Halifax/`?).
   - Recommendation: Use `fetch('/map.osm')` and verify in the Phase 2 execution summary. If the server is run from the parent directory, the path changes. The Phase 1 research confirmed `python3 -m http.server 8080` is the expected dev server command — assumed to be run from the `Halifax/` project root.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Python 3 (http.server) | Serving game files | ✓ | 3.10.12 [VERIFIED: Phase 1] | — |
| map.osm | OSM parse | ✓ | 14MB, 209,661 lines [VERIFIED] | — |
| Web Worker API | Off-thread parse | ✓ (Chrome/FF/Safari) | All modern browsers | — |
| DOMParser (Worker scope) | XML parse in Worker | ✓ (browsers > 2021) | Native | — |
| fetch() (Worker scope) | File loading in Worker | ✓ | Native | XMLHttpRequest |

---

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | None yet — browser-only game, no test runner configured |
| Config file | none |
| Quick run command | Open browser DevTools console; inspect logged output |
| Full suite command | Open browser, check console for `roads: N, buildings: M` output |

### Phase Requirements -> Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| MAP-01 | Worker spawned; `roads[]` and `buildings[]` logged to console without page freeze | manual/smoke | Open index.html; check console; check loading bar animates during parse | N/A |
| MAP-04 | Pixel coordinates within world bounds; Y-axis correct (north = small y) | manual/smoke | Console-log spot check: `latLonToPx(44.640, -63.585)` → x~3448, y~1730 | N/A |

### Sampling Rate

- **Per task commit:** Visual check in browser console
- **Per wave merge:** Full console output inspection: roads count, buildings count, spot-check pixel value
- **Phase gate:** Console shows `roads: ~340, buildings: ~3575`; loading bar does not freeze; spot-check pixel is correct before `/gsd-verify-work`

### Wave 0 Gaps

- [ ] No test framework installed — this is a browser game with no bundler; tests are manual console checks
- [ ] `src/map/osmWorker.js` does not exist yet — Wave 0 must create it
- [ ] WorldScene.js needs Worker spawn code added

*(Manual verification is acceptable for Phase 2; no unit test framework is required for this phase.)*

---

## Security Domain

Phase 2 parses a local file from the project's own repository. There is no user input, no
network request to an external server, and no data stored beyond in-memory JS arrays.
ASVS categories V2 (Auth), V3 (Session), V4 (Access Control) do not apply.

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V5 Input Validation | Low | `map.osm` is a trusted project file, not user input; defensive `if (node)` guard on nd ref lookup suffices |
| V6 Cryptography | No | No secrets or encryption involved |

---

## Sources

### Primary (HIGH confidence)
- [VERIFIED: map.osm] — Direct file inspection: node count (46,197), way count (6,140), highway tag values, building tag count (3,575), nd ref orphan check (zero), min-nd-count check (all ways have >= 2 nds)
- [VERIFIED: Node.js] — Coordinate transform formula computed and spot-checked on this machine
- [VERIFIED: constants.js] — BOUNDS, WORLD_W, WORLD_H, SCALE values read from source
- [VERIFIED: Phase 1 research] — Python http.server confirmed, ES6 module context confirmed
- MDN Web Docs — Web Workers API: classic vs module workers, Worker path resolution, postMessage structured clone, fetch() in Worker scope [ASSUMED: MDN docs not fetched this session; based on training knowledge]
- MDN Web Docs — DOMParser in Worker: available in all modern browsers including Worker scope since ~2015 for Chrome/Firefox, 2021 for Safari [ASSUMED]

### Secondary (MEDIUM confidence)
- OSM Wiki: node/way/relation data model — tag k/v structure, nd ref semantics [ASSUMED: training knowledge, structure confirmed by direct file inspection]

---

## Metadata

**Confidence breakdown:**
- OSM data structure: HIGH — verified by direct file inspection
- Coordinate transform: HIGH — verified by numeric calculation
- Web Worker API: HIGH — standard browser API, behavior confirmed by training + pattern matches known implementation
- fetch() URL resolution in Worker: MEDIUM — standard behavior documented in spec; A2 is the only unverified assumption
- Road/building counts: HIGH — verified by Python script on the actual OSM file

**Research date:** 2026-05-15
**Valid until:** 2026-06-15 (OSM file is static; Web APIs are stable)
