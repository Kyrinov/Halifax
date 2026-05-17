# Phase 2: Coordinate Transform & OSM Parse - Pattern Map

**Mapped:** 2026-05-15
**Files analyzed:** 4 (1 new, 3 modified)
**Analogs found:** 3 / 4 (osmWorker.js has no codebase analog — inline patterns from RESEARCH.md)

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `src/map/osmWorker.js` | utility / transform | batch (file-I/O → transform → postMessage) | none in codebase | no analog — use RESEARCH.md patterns |
| `src/scenes/WorldScene.js` | scene / controller | event-driven (worker.onmessage → store) | `src/scenes/WorldScene.js` (self, Phase 1 stub) | exact — modify in place |
| `src/scenes/PreloadScene.js` | scene / loader | request-response (asset load → scene transition) | `src/scenes/PreloadScene.js` (self, current) | exact — no change required per RESEARCH.md |
| `src/constants.js` | config | — | `src/constants.js` (self, current) | exact — no change required; BOUNDS already present |

---

## Pattern Assignments

### `src/map/osmWorker.js` (new file — utility, batch)

**Analog:** None in codebase. This is the project's first Web Worker. Use patterns verbatim from RESEARCH.md Code Examples section. The current codebase provides only structural conventions to mirror (no imports, inline consts, plain function declarations).

**Codebase conventions to mirror** (from `src/constants.js` lines 1-12 and `src/scenes/WorldScene.js` lines 1-9):
- Top-of-file comment block naming the file and its purpose
- One blank line between logical sections
- `const` for all values that do not change
- No classes where plain functions suffice

**No-import constraint** (RESEARCH.md Pitfall 2):
Classic Worker cannot use ES6 `import`. All constants that would normally come from `src/constants.js` must be inlined. Add a sync comment citing `constants.js` as the source of truth.

**Inline constants block** — values copied from `src/constants.js` lines 1-12:
```javascript
// Values below are inlined from src/constants.js -- keep in sync manually.
// Classic Workers cannot use ES6 import.
const BOUNDS = {
  minLat:  44.6280200,
  maxLat:  44.6451800,
  minLon: -63.5995100,
  maxLon: -63.5676700
};
const WORLD_W = 7566;
const WORLD_H = 5730;
```

**Road filter set** (RESEARCH.md Pattern 5 — VERIFIED against map.osm):
```javascript
const ROAD_TYPES = new Set([
  'primary', 'secondary', 'tertiary',
  'residential', 'unclassified', 'pedestrian'
]);
```

**Coordinate transform function** (RESEARCH.md Pattern 4 — VERIFIED by calculation):
```javascript
function latLonToPx(lat, lon) {
  const x = (lon - BOUNDS.minLon) / (BOUNDS.maxLon - BOUNDS.minLon) * WORLD_W;
  // Y inverted: maxLat (north) → y=0 (screen top). See RESEARCH.md Pitfall 7.
  const y = (BOUNDS.maxLat - lat) / (BOUNDS.maxLat - BOUNDS.minLat) * WORLD_H;
  return { x: Math.round(x), y: Math.round(y) };
}
```

**OSM parse function** (RESEARCH.md Pattern 3 — structure VERIFIED against map.osm):
```javascript
function parseOSM(xmlText) {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');

  // Step 1: Build node lookup table (id → {lat, lon})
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

  // Step 2: Walk <way> elements, filter by tag, resolve nd refs to px points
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

    if (points.length < 2) continue; // defensive — no such ways in this file

    if (ROAD_TYPES.has(tags['highway'])) {
      roads.push({ points, highway: tags['highway'], name: tags['name'] || '' });
    } else if (tags['building']) {
      buildings.push({ points });
    }
  }

  return { roads, buildings };
}
```

**Auto-execute fetch block** (RESEARCH.md Pattern 2 — Pitfall 3 note: use `/map.osm` not `map.osm`):
```javascript
// Auto-execute: start parsing immediately when Worker loads (no onmessage trigger needed)
// '/map.osm' = absolute path from server root; relative 'map.osm' resolves to
// http://localhost:8080/src/map/map.osm (wrong). See RESEARCH.md Pitfall 3.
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

**Full file assembly order:**
1. Top-of-file comment block (file path, purpose, no-import note)
2. Inline constants (BOUNDS, WORLD_W, WORLD_H)
3. ROAD_TYPES Set
4. `latLonToPx()` function
5. `parseOSM()` function
6. Auto-execute fetch block

---

### `src/scenes/WorldScene.js` (modified — scene, event-driven)

**Analog:** `src/scenes/WorldScene.js` itself (current Phase 1 stub). All existing code is preserved; Phase 2 adds three things to the existing `constructor()` and `create()`.

**Current file** (`src/scenes/WorldScene.js` lines 1-27) — preserve everything, add to it:
```javascript
// src/scenes/WorldScene.js -- Phase 1 stub
import { WORLD_W, WORLD_H } from '../constants.js';

export default class WorldScene extends Phaser.Scene {
  constructor() {
    super({ key: 'World' });
  }

  create() {
    this.add.rectangle(0, 0, WORLD_W, WORLD_H, 0x2d5a27).setOrigin(0, 0);
    this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);
    this.cameras.main.centerOn(WORLD_W / 2, WORLD_H / 2);
  }
}
```

**Addition 1 — constructor instance property declarations** (add after `super({ key: 'World' })`):
```javascript
// Phase 2: OSM data storage -- populated by Worker onmessage; consumed by Phase 3 render
this.roads = null;
this.buildings = null;
```

**Addition 2 — Worker spawn in create()** (add after existing `centerOn` call):
```javascript
// Phase 2: Spawn OSM Worker after Phaser finishes loading all assets.
// Worker path is relative to index.html / server root -- NOT to this file.
// See RESEARCH.md Pitfall 1.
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
```

**Pattern source for `worker.onerror` shape** (RESEARCH.md Pattern 1):
The `err` object in `worker.onerror` carries `.message`, `.filename`, and `.lineno` — log all three for debugging. Do not just log `err` — `ErrorEvent` does not stringify usefully.

**Comment style** — mirror existing inline comment style from `src/scenes/WorldScene.js` lines 16-25: short `// Purpose` comments on the line above the code they describe, not inline at line end.

---

### `src/scenes/PreloadScene.js` (no change required)

**Analog:** `src/scenes/PreloadScene.js` itself (current).

RESEARCH.md (Summary, paragraph 1) explicitly states: "No Phaser changes required to PreloadScene." The Worker is spawned from `WorldScene.create()`, which runs after `PreloadScene.create()` transitions to the World scene. The loading bar animation (lines 27-31) is not affected.

**Reference only — existing `create()` transition pattern** (`src/scenes/PreloadScene.js` lines 64-66):
```javascript
create() {
  this.scene.start('World');
}
```
This is the handoff point: `WorldScene.create()` runs after this line executes. No modification needed.

---

### `src/constants.js` (no change required)

**Analog:** `src/constants.js` itself (current).

The BOUNDS object (`src/constants.js` lines 7-12) already contains all four values needed by the coordinate transform. WORLD_W and WORLD_H are already exported (lines 3-4). No additions are needed in Phase 2.

**The Worker cannot import from this file** (RESEARCH.md Pitfall 2). The values must be duplicated inline in `osmWorker.js`. The comment in `osmWorker.js` must cite `constants.js` as the source of truth.

**Current exports** (lines 1-12) — reference for the inline duplication in osmWorker.js:
```javascript
export const WORLD_W = 7566;
export const WORLD_H = 5730;
export const SCALE   = 3;

export const BOUNDS = {
  minLat:  44.6280200,
  maxLat:  44.6451800,
  minLon: -63.5995100,
  maxLon: -63.5676700,
};
```

---

## Shared Patterns

### Module Pattern (ES6 class extending Phaser.Scene)
**Source:** `src/scenes/WorldScene.js` lines 11-27, `src/scenes/PreloadScene.js` lines 5-67
**Apply to:** All scene modifications (WorldScene.js only for Phase 2)
- Class extends `Phaser.Scene`
- `constructor()` calls `super({ key: 'SceneName' })` then declares instance properties
- `preload()` / `create()` are the two lifecycle methods used
- `export default` at class declaration, no named exports

### Import Convention
**Source:** `src/scenes/WorldScene.js` lines 9, `src/main.js` lines 2-5
**Apply to:** Any scene file that references world geometry
```javascript
import { WORLD_W, WORLD_H } from '../constants.js';
```
Path is relative to the scene file location (`src/scenes/` → `../constants.js`).

### Top-of-File Comment Block
**Source:** `src/scenes/WorldScene.js` lines 1-8, `src/scenes/PreloadScene.js` lines 1-4
**Apply to:** `src/map/osmWorker.js`
- First line: `// src/path/file.js -- one-line purpose`
- Follow with constraint/warning comments if relevant (see WorldScene lines 3-8, PreloadScene lines 2-4)
- No blank line between comment block and first code statement

### No Magic Numbers
**Source:** `src/constants.js` line 1 comment, `src/scenes/WorldScene.js` line 9
**Apply to:** `src/map/osmWorker.js`
The `osmWorker.js` inlines constants only because `import` is unavailable. The inline block must include the comment "Values below are inlined from src/constants.js -- keep in sync manually." This maintains the project's no-magic-numbers discipline even in the Worker context.

---

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `src/map/osmWorker.js` | utility / transform | batch (file-I/O → transform → postMessage) | No Web Workers exist in the codebase. No JS file does off-thread work or uses fetch/DOMParser. Use RESEARCH.md Code Examples section (complete skeleton provided and verified). |

---

## Critical Pitfall Reminders for Planner

These are the highest-risk errors for this phase. Each has a RESEARCH.md reference.

| Pitfall | Wrong | Correct | RESEARCH.md Section |
|---------|-------|---------|---------------------|
| Worker file path | `new Worker('./map/osmWorker.js')` | `new Worker('src/map/osmWorker.js')` | Pitfall 1 |
| Imports in Worker | `import { WORLD_W } from '../constants.js'` | Inline the four constants | Pitfall 2 |
| fetch URL in Worker | `fetch('map.osm')` | `fetch('/map.osm')` | Pitfall 3 |
| Y-axis direction | `(lat - minLat) / latSpan * WORLD_H` | `(maxLat - lat) / latSpan * WORLD_H` | Pitfall 7 |
| Spot-check target | x~820, y~2800 (roadmap typo) | x~3448, y~1730 (verified) | Pitfall 6 |

---

## Metadata

**Analog search scope:** `src/scenes/`, `src/constants.js`, `src/main.js`
**Files scanned:** 6
**Pattern extraction date:** 2026-05-15
