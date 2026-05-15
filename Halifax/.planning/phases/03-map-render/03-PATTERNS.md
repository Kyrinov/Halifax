# Phase 3: Map Render - Pattern Map

**Mapped:** 2026-05-15
**Files analyzed:** 2 (1 modified, 1 unchanged)
**Analogs found:** 2 / 2

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `src/scenes/WorldScene.js` | scene (game object) | event-driven (Worker onmessage → bake) + request-response (update loop) | `src/scenes/WorldScene.js` itself (Phase 2 state) | exact — modify in place |
| `src/constants.js` | config/constants | N/A (read-only import) | `src/constants.js` itself | exact — no changes needed |

---

## Pattern Assignments

### `src/scenes/WorldScene.js` (scene, event-driven bake + update loop pan)

**Analog:** `src/scenes/WorldScene.js` (current Phase 2 state, lines 1–51)

This is the only file modified in Phase 3. The pattern sections below show what already exists
(lines and content to keep verbatim) and what the new code must copy from.

---

#### Import pattern — keep verbatim (line 9)

```javascript
import { WORLD_W, WORLD_H } from '../constants.js';
```

All world dimensions come from this import. The `SCALE` and `BOUNDS` exports exist in
`src/constants.js` but are not needed in WorldScene. Never write `7566` or `5730` inline.

---

#### Constructor pattern — keep verbatim (lines 11–17)

```javascript
export default class WorldScene extends Phaser.Scene {
  constructor() {
    super({ key: 'World' });
    // Phase 2: OSM data storage -- populated by Worker onmessage; consumed by Phase 3 render
    this.roads = null;
    this.buildings = null;
  }
```

Phase 3 adds `this.mapTexture = null;` to this constructor block so the instance property
is declared before `create()` assigns it.

---

#### RenderTexture creation pattern — replaces green rectangle (line 22)

The existing line to remove:
```javascript
// REMOVE THIS LINE (Phase 2 placeholder):
this.add.rectangle(0, 0, WORLD_W, WORLD_H, 0x2d5a27).setOrigin(0, 0);
```

Replace with:
```javascript
// Phase 3: RenderTexture replaces the green rectangle
this.mapTexture = this.add.renderTexture(0, 0, WORLD_W, WORLD_H);
this.mapTexture.setOrigin(0, 0);   // CRITICAL: default origin is (0.5,0.5); omitting shifts map by half world size
this.mapTexture.fill(0x1a1a2e);    // dark background fill before roads/buildings arrive
```

Pattern source: RESEARCH.md Pattern 1 (lines 146–155). The `setOrigin(0, 0)` call is
mandatory — without it the RT center lands at (0, 0) and the visible map shifts by
(WORLD_W/2, WORLD_H/2). See RESEARCH.md Pitfall 3.

---

#### Camera bounds pattern — keep verbatim (lines 25–28)

```javascript
// Clamp camera to world edges -- prevents black void at boundaries
this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);

// Center camera on world (no player to follow yet -- Phase 4 adds camera.startFollow)
this.cameras.main.centerOn(WORLD_W / 2, WORLD_H / 2);
```

No change needed. `setBounds` already clamps `scrollX/Y` automatically — no manual
Math.clamp required in `update()`.

---

#### Cursor key setup pattern — new line in create(), after camera setup

```javascript
// Phase 3: arrow-key pan for world verification (Phase 4 replaces with startFollow)
this.cursors = this.input.keyboard.createCursorKeys();
```

Analog: Phaser's standard `createCursorKeys()` pattern used across all Phaser 3 examples.
The `this.cursors` reference must be stored on `this` so `update()` can read it.

---

#### Worker spawn pattern — keep verbatim (lines 33–49), add renderMap() call

Existing pattern to preserve:
```javascript
const worker = new Worker('src/map/osmWorker.js');

worker.onmessage = (event) => {
  if (event.data.error) {
    console.error('OSM parse failed:', event.data.error);
    return;
  }
  this.roads = event.data.roads;
  this.buildings = event.data.buildings;
  console.log('OSM parsed:', (this.roads || []).length, 'roads,', (this.buildings || []).length, 'buildings');
  // Phase 3 will call this.renderMap() here   <-- REPLACE this comment with the actual call
};

worker.onerror = (err) => {
  // Log all three ErrorEvent fields -- ErrorEvent does not stringify usefully on its own
  console.error('Worker error:', err.message, err.filename, err.lineno);
};
```

Phase 3 change: replace the `// Phase 3 will call this.renderMap() here` comment with:
```javascript
this.renderMap();
```

The bake MUST be inside `onmessage`. Do not call `renderMap()` from `create()` — the
Worker is async and `this.roads`/`this.buildings` are `null` at `create()` time.

---

#### renderMap() method pattern — new method on WorldScene

```javascript
renderMap() {
  // Road style lookup — wider/brighter lines for higher-classification roads
  const ROAD_STYLE = {
    primary:      { width: 4, color: 0xcccccc },
    secondary:    { width: 3, color: 0xaaaaaa },
    tertiary:     { width: 2, color: 0x888888 },
    residential:  { width: 2, color: 0x777777 },
    unclassified: { width: 1, color: 0x666666 },
    pedestrian:   { width: 1, color: 0x555555 },
  };
  const DEFAULT_STYLE = { width: 2, color: 0x888888 };

  const gfx = this.add.graphics();

  // Buildings: filled polygons (drawn first so roads render on top)
  gfx.fillStyle(0x2a2a4a, 1);
  for (const b of this.buildings) {
    gfx.fillPoints(b.points, true, true);
    // fillPoints(points, closeShape=true, closePath=true) — buildings are closed polygons
  }

  // Building outlines (subtle, optional)
  gfx.lineStyle(1, 0x4444aa, 0.5);
  for (const b of this.buildings) {
    gfx.strokePoints(b.points, true, true);
  }

  // Roads: open polylines on top of buildings
  for (const road of this.roads) {
    const style = ROAD_STYLE[road.highway] || DEFAULT_STYLE;
    gfx.lineStyle(style.width, style.color, 1);
    gfx.strokePoints(road.points, false, false);
    // strokePoints(points, closeShape=false, closePath=false) — roads are OPEN polylines
    // Setting either to true adds a spurious closing segment. See RESEARCH.md Pitfall 4.
  }

  // Bake into RenderTexture (Phaser 3: rt.draw() is IMMEDIATE — no .render() call needed)
  this.mapTexture.draw(gfx, 0, 0);
  gfx.destroy();  // free GPU/CPU memory; RT is self-contained after draw()
}
```

Pattern source: RESEARCH.md Code Examples (lines 437–478).

Key points:
- `gfx` is created but never added to a named display group — it is ephemeral.
- `gfx.destroy()` is mandatory: without it the Graphics object remains in the display list
  and renders on top of the RT every frame (double-draw). See RESEARCH.md anti-patterns.
- Points from `osmWorker.js` are `{x, y}` objects — `strokePoints` and `fillPoints`
  accept this format directly. No conversion to flat arrays needed.

---

#### update() method pattern — new method on WorldScene

```javascript
update() {
  // Phase 3: temporary arrow-key camera pan for world verification
  // Phase 4 replaces this with cam.startFollow(player, false, 0.1, 0.1)
  const CAM_SPEED = 8;
  const cam = this.cameras.main;
  if (this.cursors.left.isDown)  cam.scrollX -= CAM_SPEED;
  if (this.cursors.right.isDown) cam.scrollX += CAM_SPEED;
  if (this.cursors.up.isDown)    cam.scrollY -= CAM_SPEED;
  if (this.cursors.down.isDown)  cam.scrollY += CAM_SPEED;
  // setBounds() (set in create()) clamps scrollX/Y automatically — no Math.clamp needed
}
```

Pattern source: RESEARCH.md Pattern 5 (lines 245–259).

The `update()` method did not exist in Phase 2's WorldScene.js. This is the first time it
is added to this class.

---

#### Optional GPU guard pattern — first lines of create(), after RT creation

```javascript
// Optional: warn if GPU MAX_TEXTURE_SIZE may be too small for the full world RT
const renderer = this.renderer;
if (renderer.gl) {
  const maxTex = renderer.gl.getParameter(renderer.gl.MAX_TEXTURE_SIZE);
  if (maxTex < Math.max(WORLD_W, WORLD_H)) {
    console.warn(`GPU MAX_TEXTURE_SIZE (${maxTex}) < world size. Map may not render correctly.`);
  }
}
```

Pattern source: RESEARCH.md GPU Texture Size Analysis (lines 326–335).
Add immediately after the RT creation block. Does not affect rendering; diagnostic only.

---

### `src/constants.js` (config, no data flow)

**Analog:** `src/constants.js` itself (lines 1–12)

**No changes needed.** `WORLD_W` and `WORLD_H` already exported. Phase 3 does not add
new constants. All imports in WorldScene.js already use the correct destructure:

```javascript
import { WORLD_W, WORLD_H } from '../constants.js';
```

---

## Shared Patterns

### Constructor Instance Property Declaration

**Source:** `src/scenes/WorldScene.js` lines 14–16
**Apply to:** Any new phase that needs persistent state on the scene

```javascript
constructor() {
  super({ key: 'World' });
  this.roads = null;       // declared here; assigned in onmessage
  this.buildings = null;
  // Phase 3 adds:
  this.mapTexture = null;  // assigned in create()
}
```

Phaser scenes are ES6 classes. Declare all instance properties in the constructor before
`create()` assigns them — this makes the shape of the object predictable and avoids
implicit property creation inside lifecycle methods.

---

### World Coordinate Import

**Source:** `src/constants.js` and every scene file
**Apply to:** All scene files, all phases

```javascript
import { WORLD_W, WORLD_H } from '../constants.js';
```

Never inline `7566` or `5730`. This is a locked project decision (STATE.md). Violations
cause the world size to drift out of sync with the OSM coordinate transform in osmWorker.js.

---

### Worker Error Handling

**Source:** `src/scenes/WorldScene.js` lines 36–49
**Apply to:** Any future scene that spawns a Worker

```javascript
worker.onmessage = (event) => {
  if (event.data.error) {
    console.error('OSM parse failed:', event.data.error);
    return;   // early return on error — never proceed to render with bad data
  }
  // ... process event.data ...
};

worker.onerror = (err) => {
  console.error('Worker error:', err.message, err.filename, err.lineno);
};
```

Both handlers are required. `onerror` fires for Worker-level failures (syntax error, fetch
fail in Worker before postMessage). `onmessage` error branch handles logical errors the
Worker encoded in the payload.

---

### INFRA-03 Animation Guard

**Source:** `src/scenes/WorldScene.js` lines 1–8 (comment block)
**Apply to:** Any scene that defines animations in Phase 4+

```javascript
// INFRA-03 REMINDER: Every animation definition MUST be wrapped with:
//   if (!this.anims.exists('key')) { ... }
// Phaser's animation manager is global and survives scene restarts.
```

Phase 3 adds no animations. Future phases (4+) that add `this.anims.create()` calls MUST
use this guard. The reminder comment in WorldScene.js must be preserved.

---

## No Analog Found

No files in this phase are without analogs — `WorldScene.js` is being modified in place
and its Phase 2 state is the direct analog.

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| (none) | — | — | All Phase 3 work is modifications to the existing WorldScene.js |

---

## Critical Constraints (from RESEARCH.md and STATE.md)

| Constraint | Source | Impact if Violated |
|-----------|--------|-------------------|
| `rt.setOrigin(0, 0)` required | RESEARCH.md Pitfall 3 | Map offset by (WORLD_W/2, WORLD_H/2) — only bottom-right quadrant visible |
| `gfx.destroy()` after `rt.draw()` | RESEARCH.md anti-patterns | Graphics renders twice per frame; visual doubling |
| `renderMap()` called inside `onmessage` only | RESEARCH.md Pitfall 2 | `TypeError: Cannot read properties of null (reading 'points')` if called before Worker returns |
| `rt.draw()` needs no `.render()` (Phaser 3) | RESEARCH.md Pattern 4 | `.render()` is Phaser 4 API; calling it is a no-op at best, signals API confusion |
| Roads: `strokePoints(pts, false, false)` | RESEARCH.md Pitfall 4 | Spurious closing line on every road segment |
| Buildings: `fillPoints(pts, true, true)` | RESEARCH.md Pattern 3 | Open polygon seams visible in building fills |
| Green rectangle removed, not left under RT | RESEARCH.md Pitfall 1 | Depth ordering may show green over map in edge cases |
| WORLD_W/WORLD_H from import, never inlined | STATE.md locked decision | Dimension drift vs osmWorker.js inline constants |

---

## Metadata

**Analog search scope:** `src/scenes/`, `src/map/`, `src/constants.js`
**Files scanned:** 5 (`WorldScene.js`, `PreloadScene.js`, `osmWorker.js`, `constants.js`, `BootScene.js` via directory listing)
**Pattern extraction date:** 2026-05-15
