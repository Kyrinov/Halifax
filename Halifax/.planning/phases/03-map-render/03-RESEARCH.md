# Phase 3: Map Render - Research

**Researched:** 2026-05-15
**Domain:** Phaser 3 RenderTexture, Graphics, Camera API, large-world background baking
**Confidence:** HIGH

---

## Summary

Phase 3 has three tightly coupled sub-problems: (1) draw 340 road polylines as stroked lines onto a
static background, (2) draw 3,575 building footprints as filled polygons, and (3) wire the camera
so it follows a target point with smooth lerp and clamps at world edges. All three use only the
Phaser 3 APIs already loaded from CDN — no new dependencies.

**The single highest-risk item in this phase is GPU texture size.** The world is 7566 x 5730 px.
WebGL's `MAX_TEXTURE_SIZE` on modern desktop is typically 8192–16384 px, so both dimensions fit on
any GPU manufactured after ~2016. However, on older or driver-limited hardware the safe threshold
is 4096 px; both dimensions exceed that limit. The recommended mitigation is a 2x2 tiled
RenderTexture approach: create four RenderTextures of ~3800 x 2880 px each and place them as a
2x2 grid. This stays well within 4096 on every known WebGL device. A single-texture approach is
simpler to code and works on 99%+ of modern desktops — the planner can choose single-texture and
document the GPU caveat, or go tiled for robustness.

**The camera** is already partially configured in Phase 2's WorldScene (`setBounds`, `centerOn`).
Phase 3 adds a temporary drag mechanic (so the Success Criterion "camera can be dragged across the
full world" is met before a player sprite exists) and prepares `startFollow` for Phase 4.

**Primary recommendation:** Use a single full-world RenderTexture (7566 x 5730), draw a Graphics
object into it via `rt.draw(gfx)` in the Worker's `onmessage` callback, then destroy the Graphics
object. Camera dragging via arrow keys / WASD is the simplest verification mechanism that doesn't
require a player sprite. The GPU texture caveat should be documented but not block this phase on
desktop-only target hardware.

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| MAP-02 | All highway ways rendered as polylines baked into a Phaser RenderTexture at load time | Phaser 3 Graphics `strokePoints()` + `rt.draw(gfx)` pattern confirmed. Roads come from `this.roads` populated in Phase 2's Worker `onmessage`. |
| MAP-03 | All building ways rendered as filled polygons baked into the same RenderTexture | Phaser 3 Graphics `fillPoints(points, true, true)` with `closePath=true` for polygon close. Same bake call. |
| MAP-05 | Camera follows player with smooth lerp; camera bounds clamped to world extents | `cam.startFollow(target, false, 0.1, 0.1)` in Phase 4. Phase 3 sets `setBounds` (already done in Phase 2 stub) and adds temporary arrow-key camera pan to demonstrate full world reachability. |

</phase_requirements>

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Road/building render | WorldScene (main thread) | — | Must happen after Worker delivers data; Phaser Graphics APIs are main-thread only |
| RenderTexture creation | WorldScene.create() | — | Created once during scene setup; persists for entire game lifetime |
| Graphics bake | Worker `onmessage` callback | — | Data only available after Worker fires; bake immediately inside the callback |
| Background fill | WorldScene (green rect replaced by RT fill) | — | RenderTexture fill replaces Phase 2 green rectangle |
| Camera bounds | WorldScene.create() | — | Already set in Phase 2 stub; no change needed |
| Camera follow (smooth lerp) | WorldScene (deferred to Phase 4) | — | Phase 3 creates the stub; Phase 4 wires the player sprite as follow target |
| Temporary camera pan | WorldScene.update() | — | Arrow/WASD key pan used only for Phase 3 verification; removed or superseded in Phase 4 |

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Phaser 3 | 3.90.0 (CDN, pinned) | RenderTexture, Graphics, Camera | Already loaded; no new dependency |

### No New Dependencies
This phase installs zero npm packages. Everything needed (RenderTexture, Graphics, Camera) is
already provided by `Phaser 3.90.0` loaded from CDN.

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Single full-world RenderTexture | 2x2 tiled RenderTextures (4 x ~3800x2880) | Tiled is safer on old GPUs but 4x more code; single texture is simpler and fine on modern desktop |
| Graphics → rt.draw() bake | Keep Graphics alive (redraw every frame) | Per-frame Graphics costs ~6ms/frame for 3,000+ polys; bake costs ~0 after first frame |
| Graphics → rt.draw() | `graphics.generateTexture(key, w, h)` then use as Image | generateTexture works but requires texture manager key naming; rt.draw() is cleaner |

---

## Architecture Patterns

### System Architecture Diagram

```
WorldScene.create()
    │
    ├── Create RenderTexture (WORLD_W x WORLD_H, at 0,0)
    │   └── rt.fill(0x1a1a2e)  ← dark background replaces green rect
    │
    ├── Spawn OSM Worker (Phase 2 code, unchanged)
    │       │
    │       │ [async: ~500ms–2s]
    │       └── postMessage({ roads, buildings })
    │
    └── worker.onmessage = (event) => {
            │
            ├── Create offscreen Graphics object (not added to display list)
            │   const gfx = this.add.graphics()
            │
            ├── Draw roads (MAP-02)
            │   lineStyle(2, 0x888888, 1)
            │   for each road: strokePoints(road.points, false, false)
            │
            ├── Draw buildings (MAP-03)
            │   fillStyle(0x2a2a4a, 1)
            │   for each building: fillPoints(b.points, true, true)
            │   [optionally: lineStyle(1, 0x555588) + strokePoints for outlines]
            │
            ├── rt.draw(gfx)       ← bake Graphics into RenderTexture (ONCE)
            ├── gfx.destroy()      ← free Graphics memory; RenderTexture is self-contained
            └── [Phase 3 complete: map visible; camera panning works]

WorldScene.update() [Phase 3 camera pan for verification]
    │
    └── Arrow/WASD keys → cam.scrollX += / cam.scrollY +=
        (camera bounds from setBounds already clamp scroll)
```

### Recommended Project Structure
No new files or directories are needed. Phase 3 is entirely changes to `WorldScene.js`.

```
src/
├── map/
│   └── osmWorker.js       [UNCHANGED from Phase 2]
├── constants.js            [UNCHANGED]
├── main.js                 [UNCHANGED]
└── scenes/
    ├── BootScene.js        [UNCHANGED]
    ├── PreloadScene.js     [UNCHANGED]
    ├── UIScene.js          [UNCHANGED]
    └── WorldScene.js       [MODIFIED — Phase 3 adds renderMap() and camera pan]
```

### Pattern 1: Creating a Full-World RenderTexture Background

**What:** Create a RenderTexture at (0, 0) the size of the world. It acts as the static background.

**When to use:** Once in `create()`, before the Worker fires.

```javascript
// Source: Context7 /phaserjs/phaser skills/render-textures/SKILL.md
// In WorldScene.create():
import { WORLD_W, WORLD_H } from '../constants.js';

const rt = this.add.renderTexture(0, 0, WORLD_W, WORLD_H);
rt.setOrigin(0, 0);  // top-left anchoring matches world coordinate origin
rt.fill(0x1a1a2e);   // dark background; replaces the green rectangle from Phase 2
// rt is stored on 'this' so onmessage callback can reference it:
this.mapTexture = rt;
```

**Depth note:** The RenderTexture is added first; subsequent objects (sprites, enemies) are drawn
on top because they're added to the scene later (higher depth by default).

---

### Pattern 2: Drawing Roads as Polylines

**What:** For each road's `points` array, stroke it as a connected polyline on the Graphics object.

**When to use:** Inside `worker.onmessage`, iterating `this.roads`.

```javascript
// Source: Context7 /phaserjs/phaser skills/graphics-and-shapes/SKILL.md
const gfx = this.add.graphics();

// Roads: white/grey lines, width varies by road type
const ROAD_COLOR = {
  primary:       { width: 4, color: 0xcccccc },
  secondary:     { width: 3, color: 0xaaaaaa },
  tertiary:      { width: 2, color: 0x888888 },
  residential:   { width: 2, color: 0x777777 },
  unclassified:  { width: 1, color: 0x666666 },
  pedestrian:    { width: 1, color: 0x555555 },
};
const DEFAULT_ROAD = { width: 2, color: 0x888888 };

for (const road of this.roads) {
  const style = ROAD_COLOR[road.highway] || DEFAULT_ROAD;
  gfx.lineStyle(style.width, style.color, 1);
  gfx.strokePoints(road.points, false, false);
  // strokePoints(points, closeShape=false, closePath=false)
  // roads are open polylines — do NOT close them
}
```

---

### Pattern 3: Drawing Buildings as Filled Polygons

**What:** For each building's `points` array, fill it as a closed polygon.

**When to use:** Inside `worker.onmessage`, iterating `this.buildings`.

```javascript
// Source: Context7 /phaserjs/phaser skills/graphics-and-shapes/SKILL.md
gfx.fillStyle(0x2a2a4a, 1);   // dark blue-grey, distinguishable from road/background

for (const building of this.buildings) {
  gfx.fillPoints(building.points, true, true);
  // fillPoints(points, closeShape=true, closePath=true)
  // buildings are closed polygons — close both shape and path
}

// Optional: building outlines for visual clarity
gfx.lineStyle(1, 0x4444aa, 0.6);
for (const building of this.buildings) {
  gfx.strokePoints(building.points, true, true);
}
```

---

### Pattern 4: Baking Graphics into RenderTexture

**What:** Draw the Graphics object into the RenderTexture, then destroy the Graphics.

**When to use:** After all roads and buildings are drawn to `gfx`. This is the "bake" step.

**CRITICAL — Phaser 3 vs 4 difference:** In Phaser 3 (this project), `rt.draw()` executes
**immediately** — no `.render()` call is needed. The `.render()` requirement only exists in
Phaser 4. [CITED: Context7 v3-to-v4-migration SKILL.md — "In v3 draw commands were executed
immediately"]

```javascript
// Source: Context7 /phaserjs/phaser skills/render-textures/SKILL.md
this.mapTexture.draw(gfx, 0, 0);  // bake at (0,0) — same origin as world
gfx.destroy();                     // free GPU/CPU memory; RT is self-contained now
```

---

### Pattern 5: Camera Bounds + Temporary Pan (Phase 3 verification)

**What:** Camera bounds are already set in Phase 2's WorldScene stub. Phase 3 adds temporary
arrow-key panning to verify the full world is reachable without a player sprite.

**Phase 4 replacement:** Phase 4 replaces `scrollX/Y` manipulation with `cam.startFollow(player, false, 0.1, 0.1)`.

```javascript
// Source: Context7 /phaserjs/phaser skills/cameras/SKILL.md
// In WorldScene.create() — already present from Phase 2:
this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);
// Phase 3 addition: create cursor keys for pan
this.cursors = this.input.keyboard.createCursorKeys();

// In WorldScene.update():
const CAM_SPEED = 8;
const cam = this.cameras.main;
if (this.cursors.left.isDown)  cam.scrollX -= CAM_SPEED;
if (this.cursors.right.isDown) cam.scrollX += CAM_SPEED;
if (this.cursors.up.isDown)    cam.scrollY -= CAM_SPEED;
if (this.cursors.down.isDown)  cam.scrollY += CAM_SPEED;
// setBounds clamps scroll automatically — no manual clamping needed
```

**Phase 4 startFollow signature (for reference):**
```javascript
// Source: Context7 /phaserjs/phaser skills/cameras/SKILL.md
cam.startFollow(player, false, 0.1, 0.1);
// startFollow(target, roundPixels, lerpX, lerpY)
// lerpX/Y of 0.1 gives smooth chase; 1.0 = instant
```

---

### Anti-Patterns to Avoid

- **Drawing Graphics per frame:** Never keep the Graphics object alive and redraw roads/buildings
  every `update()`. With 3,575 buildings + 340 roads = ~3,915 strokePath/fillPoints calls, this
  costs 5–15ms per frame and kills 60fps.
- **Adding Graphics to display list before baking:** If `gfx` is left in the display list after
  `rt.draw()`, it will render twice (once from the RT, once directly). Call `gfx.destroy()` or
  `gfx.setVisible(false)` immediately after baking.
- **Not setting `rt.setOrigin(0, 0)`:** RenderTexture defaults to center origin. Without
  `setOrigin(0, 0)`, the texture is placed with its center at (0, 0), which shifts the entire
  map by (WORLD_W/2, WORLD_H/2) relative to world coordinates.
- **Calling `rt.render()` after `rt.draw()`:** In Phaser 3, `rt.draw()` executes immediately.
  Adding `.render()` is a no-op at worst, but signals confusion with Phaser 4 API.
- **Inlining WORLD_W/WORLD_H:** All world dimensions must come from `constants.js` imports, per
  STATE.md locked decision. Never write `7566` or `5730` directly in WorldScene.
- **Calling renderMap before roads/buildings arrive:** The bake must happen inside
  `worker.onmessage`, not in `create()`. The Worker is async — the data is not available at
  `create()` time.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Polygon fill | Manual scanline fill | `gfx.fillPoints(points, true, true)` | Phaser handles convex/concave, winding, and GPU path fill |
| Polyline strokes | Manual segment-by-segment lineBetween loop | `gfx.strokePoints(road.points, false, false)` | Single path command; fewer draw calls; consistent line joins |
| Camera clamping | Manual `Math.max(0, Math.min(max, cam.scrollX))` | `cam.setBounds(0, 0, WORLD_W, WORLD_H)` | Phaser's bounds enforcement handles edge cases at zoom != 1 |
| Camera smooth follow | Lerp implementation in update() | `cam.startFollow(player, false, lerpX, lerpY)` | Built-in, accounts for deadzone, offset, and roundPixels |

**Key insight:** The Graphics + RenderTexture bake is the idiomatic Phaser 3 pattern for static
backgrounds. The Context7 docs explicitly call this out: "For static shapes, use `generateTexture`
to bake the shape into a texture." `rt.draw(gfx)` is the equivalent approach for RenderTexture.

---

## GPU Texture Size Analysis (CRITICAL)

**World dimensions:** 7566 x 5730 px

**WebGL MAX_TEXTURE_SIZE by hardware:**

| Hardware class | Typical MAX_TEXTURE_SIZE | 7566x5730 fits? |
|---------------|--------------------------|-----------------|
| Modern desktop GPU (GTX 1060+, RX 580+, Intel UHD 630+) | 16384 | YES |
| Mid-range desktop (2015–2018) | 8192 | YES |
| Older/integrated (pre-2015, mobile) | 4096 | NO — both dims exceed limit |

**Recommendation:** Single RenderTexture at full world size. The game targets desktop only
(keyboard+mouse controls per requirements). On Intel UHD 630 and newer, 8192px is the minimum.
Both 7566 and 5730 are below 8192. Include a startup check and console warning if the GPU limit
is less than 8192.

**Optional startup guard:**
```javascript
// In create() — console warning if GPU may not support full RT
const renderer = this.renderer;
if (renderer.gl) {
  const maxTex = renderer.gl.getParameter(renderer.gl.MAX_TEXTURE_SIZE);
  if (maxTex < Math.max(WORLD_W, WORLD_H)) {
    console.warn(`GPU MAX_TEXTURE_SIZE (${maxTex}) < world size. Map may not render correctly.`);
  }
}
```

**Tiled fallback (not recommended for this project):** Split into 2x2 grid of ~3800x2880 RT tiles.
Requires clipping each Graphics draw call per-tile. Adds ~100 lines of code for a problem that
does not exist on the target hardware.

---

## Common Pitfalls

### Pitfall 1: Green Rectangle Persists Under Map

**What goes wrong:** Phase 2 added `this.add.rectangle(0, 0, WORLD_W, WORLD_H, 0x2d5a27)`. If
the RenderTexture is added after this rectangle in `create()`, the RT covers it. But if the
rectangle creation is moved or the order changes, it may render on top of the RT (due to depth).

**Why it happens:** Phaser 3 draws objects in display-list order by default. Objects added
earlier are drawn earlier (appear behind later objects).

**How to avoid:** Remove the `this.add.rectangle(...)` line entirely and replace it with the
RT fill: `rt.fill(0x1a1a2e)`. The RT is the background now.

**Warning signs:** Solid green rectangle visible over the road lines.

---

### Pitfall 2: Graphics Drawn Before Worker Returns

**What goes wrong:** Developer calls a `renderMap()` method in `create()` before the Worker
`onmessage` fires, so `this.roads` and `this.buildings` are still `null`.

**Why it happens:** The Worker is async. `create()` finishes in ~1ms; the Worker returns in
~500ms–2s.

**How to avoid:** All Graphics drawing code MUST be inside `worker.onmessage`. The bake must not
be triggered from `create()` directly.

**Warning signs:** `TypeError: Cannot read properties of null (reading 'points')` in console.

---

### Pitfall 3: setOrigin(0, 0) Not Called on RenderTexture

**What goes wrong:** The RenderTexture appears offset by half its width/height, so the map is
positioned at (-3783, -2865) relative to (0, 0), and the camera shows a partially empty scene.

**Why it happens:** Default origin for all Phaser GameObjects is (0.5, 0.5) — center. For a
7566x5730 RT at position (0, 0), this means the RT's center is at (0, 0), pushing the top-left
of the texture to negative coords.

**How to avoid:** Always call `rt.setOrigin(0, 0)` immediately after creating the RT.

**Warning signs:** Map appears shifted; buildings visible only in bottom-right quadrant of screen.

---

### Pitfall 4: Roads Drawn with closePath=true

**What goes wrong:** Road polylines appear to have a spurious closing line from the last point
back to the first point, creating triangular artifacts on road ends.

**Why it happens:** `strokePoints(points, closeShape, closePath)`. For roads (open polylines),
both must be `false`. For buildings (closed polygons), both should be `true`.

**How to avoid:** Roads: `strokePoints(points, false, false)`. Buildings: `fillPoints(points, true, true)` and `strokePoints(points, true, true)`.

**Warning signs:** Each road segment has an extra line connecting its last node to its first node.

---

### Pitfall 5: MAP-05 Confused with Phase 4 Player Follow

**What goes wrong:** MAP-05 says "Camera follows player with smooth lerp." Phase 3 has no player
sprite yet, so `cam.startFollow()` cannot be used in Phase 3. If the plan tries to call
`startFollow(undefined)` or a placeholder, Phaser throws or behaves unpredictably.

**How to avoid:** Phase 3 satisfies MAP-05's **camera bounds clamping** sub-requirement by
verifying that arrow-key panning cannot scroll beyond world edges. The `startFollow` + lerp
part of MAP-05 is implemented in Phase 4 when the player sprite exists. The ROADMAP already
assigns MAP-05 to Phase 3, but the test for "player follows with lerp" naturally requires the
player from Phase 4.

**Recommendation:** Phase 3 plan should note that MAP-05 is partially satisfied (camera bounds
clamped, full world reachable) and fully satisfied in Phase 4 (startFollow with lerp).

---

### Pitfall 6: RenderTexture depth below future sprites

**What goes wrong:** The RenderTexture is added to the display list before enemies and the
player are added in later phases. Since later phases add sprites to the same scene, they will
naturally render on top. This is correct and desirable.

**How to avoid:** No action needed. Add RT in `create()` (Phase 3). Sprites added in Phases 4–6
are added to the same scene's display list later, so they appear on top.

**Warning signs:** None expected if RT is created early in `create()`.

---

## Code Examples

### Complete renderMap() function (to be added to WorldScene.js)

```javascript
// Source: Context7 /phaserjs/phaser skills/render-textures/SKILL.md
//         Context7 /phaserjs/phaser skills/graphics-and-shapes/SKILL.md
renderMap() {
  // Road style lookup — larger roads get wider/brighter lines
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

  // Buildings: filled polygons
  gfx.fillStyle(0x2a2a4a, 1);
  for (const b of this.buildings) {
    gfx.fillPoints(b.points, true, true);
  }

  // Building outlines (optional, subtle)
  gfx.lineStyle(1, 0x4444aa, 0.5);
  for (const b of this.buildings) {
    gfx.strokePoints(b.points, true, true);
  }

  // Roads: open polylines drawn on top of buildings
  for (const road of this.roads) {
    const style = ROAD_STYLE[road.highway] || DEFAULT_STYLE;
    gfx.lineStyle(style.width, style.color, 1);
    gfx.strokePoints(road.points, false, false);
  }

  // Bake into RenderTexture (Phaser 3: draw() is immediate, no .render() needed)
  this.mapTexture.draw(gfx, 0, 0);
  gfx.destroy();
}
```

### Updated WorldScene.create() structure

```javascript
// Source: Context7 /phaserjs/phaser skills/cameras/SKILL.md
import { WORLD_W, WORLD_H } from '../constants.js';

create() {
  // Phase 3: RenderTexture replaces the green rectangle
  this.mapTexture = this.add.renderTexture(0, 0, WORLD_W, WORLD_H);
  this.mapTexture.setOrigin(0, 0);
  this.mapTexture.fill(0x1a1a2e);  // dark background

  // Camera bounds — already in Phase 2, kept verbatim
  this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);
  this.cameras.main.centerOn(WORLD_W / 2, WORLD_H / 2);

  // Phase 3: arrow key pan for verification (Phase 4 replaces with startFollow)
  this.cursors = this.input.keyboard.createCursorKeys();

  // Phase 2: Worker spawn — unchanged
  const worker = new Worker('src/map/osmWorker.js');
  worker.onmessage = (event) => {
    if (event.data.error) {
      console.error('OSM parse failed:', event.data.error);
      return;
    }
    this.roads = event.data.roads;
    this.buildings = event.data.buildings;
    console.log('OSM parsed:', this.roads.length, 'roads,', this.buildings.length, 'buildings');
    this.renderMap();  // Phase 3: bake map immediately when data arrives
  };
  worker.onerror = (err) => {
    console.error('Worker error:', err.message, err.filename, err.lineno);
  };
}

update() {
  // Phase 3: temporary camera pan (removed or superseded in Phase 4)
  const CAM_SPEED = 8;
  const cam = this.cameras.main;
  if (this.cursors.left.isDown)  cam.scrollX -= CAM_SPEED;
  if (this.cursors.right.isDown) cam.scrollX += CAM_SPEED;
  if (this.cursors.up.isDown)    cam.scrollY -= CAM_SPEED;
  if (this.cursors.down.isDown)  cam.scrollY += CAM_SPEED;
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Keep Graphics object alive; redraw every frame | Bake to RenderTexture in `create()`, destroy Graphics | Phaser 3.0+ | Eliminates per-frame polyline cost for static geometry |
| `graphics.generateTexture(key, w, h)` | `rt.draw(gfx)` with a pre-created RenderTexture | N/A (both valid) | RT approach gives more control over position/depth; generateTexture simpler for small sprites |
| Phaser 4 `rt.render()` required | Phaser 3 `rt.draw()` immediate | Breaking change in Phaser 4 | Phaser 3.90.0 (this project) does NOT require `.render()` after `.draw()` |

**Deprecated/outdated:**
- Keeping Graphics alive for static backgrounds: documented anti-pattern in Phaser skills docs

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Desktop GPUs in 2024 have MAX_TEXTURE_SIZE >= 8192, so 7566x5730 fits in a single RenderTexture | GPU Texture Size Analysis | Map fails to render; mitigation is the tiled fallback or a startup abort message |
| A2 | `rt.draw(gfx)` correctly bakes a Graphics object with world-scale coordinates (7566x5730) into the RenderTexture without clipping to canvas size | Pattern 4 | Map renders only within canvas viewport area (~1280x720); fix by testing in browser |
| A3 | `gfx.strokePoints` and `gfx.fillPoints` accept `{x, y}` objects from the Worker (same format as `latLonToPx()` returns) | Patterns 2, 3 | Road/building points fail to draw; fix by converting to `[x, y, x, y, ...]` flat array if needed |

---

## Open Questions

1. **Does `rt.draw(gfx)` clip to canvas size or world size?**
   - What we know: RenderTexture is 7566x5730 (world size). Canvas is typically 1280x720 or 1920x1080.
   - What's unclear: Whether Phaser 3's `rt.draw()` renders all geometry or only the portion within the canvas viewport.
   - Recommendation: Verify in browser during Phase 3 execution. Scroll to the world edges and confirm road geometry appears there. If clipping occurs, move `this.cameras.main.centerOn(0, 0)` before the `rt.draw()` call so more of the world is in viewport during the bake, OR use `gfx.generateTexture()` as fallback (which renders via a temporary Canvas, independent of the main camera).
   - **This is the most important question to answer during execution.**

2. **Graphics coordinates: world-space or screen-space?**
   - What we know: `gfx.strokePoints()` uses the points as-is. The Graphics object has its own `x`, `y` transform (defaults to 0, 0). Points from the Worker are already in pixel-space (0–7566, 0–5730).
   - What's unclear: Whether the Graphics transform needs adjusting.
   - Recommendation: Create `gfx` without calling `setPosition()` — default (0, 0) transform means the Graphics coordinates map directly to world coordinates.

---

## Environment Availability

Step 2.6: SKIPPED — This phase is purely changes to `WorldScene.js` using Phaser APIs already
loaded from CDN. No new external tools, CLIs, or services are required.

---

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | None — browser-only game, no test runner |
| Config file | none |
| Quick run command | Open `index.html` in browser; check DevTools console |
| Full suite command | Open browser, pan camera to all four world corners |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| MAP-02 | Roads appear as white/grey polylines matching Halifax street grid | manual/smoke | Open index.html; scroll to downtown area; verify road lines visible | N/A |
| MAP-03 | Building footprints appear as filled polygons distinguishable from roads | manual/smoke | Scroll to downtown; verify filled building shapes between roads | N/A |
| MAP-05 (partial) | Camera panning via arrow keys cannot scroll beyond world edges | manual/smoke | Pan to top-left, top-right, bottom-left, bottom-right corners; verify no black void | N/A |

### Sampling Rate
- **Per task commit:** Visual check in browser — roads and buildings visible, no console errors
- **Per wave merge:** Full world pan test — all four corners reachable, no black void, 55+ fps
- **Phase gate:** Success criteria from ROADMAP.md all pass before `/gsd-verify-work`

### Success Criteria (from ROADMAP.md)
1. Roads appear as white/grey polylines visually matching downtown Halifax streets
2. Building footprints appear as filled polygons clearly distinguishable from roads
3. Camera can pan (arrow keys) to all world edges without showing empty space beyond bounds
4. Frame rate stays above 55 fps during camera movement (RT baked once in `create()`)

### Wave 0 Gaps
- None — `WorldScene.js` already exists. Phase 3 modifies it. No new files need to exist before
  execution begins.

---

## Security Domain

Phase 3 renders pre-validated data from the OSM Worker (roads/buildings as pixel arrays) into
a Phaser RenderTexture. No user input is processed; no external network requests are made beyond
what Phase 2 established. ASVS categories V2, V3, V4 do not apply.

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V5 Input Validation | No | No user input; road/building points come from trusted in-memory Worker result |
| V6 Cryptography | No | No secrets or encryption |

---

## Sources

### Primary (HIGH confidence)
- [VERIFIED: Context7 /phaserjs/phaser] — `skills/render-textures/SKILL.md`: RenderTexture.draw(), factory method, resize, scrollFactor, minimap pattern
- [VERIFIED: Context7 /phaserjs/phaser] — `skills/graphics-and-shapes/SKILL.md`: strokePoints, fillPoints, lineStyle, fillStyle, generateTexture, Graphics performance gotcha
- [VERIFIED: Context7 /phaserjs/phaser] — `skills/cameras/SKILL.md`: setBounds, startFollow (lerpX/Y params), setScroll, centerOn, worldView
- [VERIFIED: Context7 /phaserjs/phaser] — `skills/v3-to-v4-migration/SKILL.md`: Phaser 3 draw() is immediate (no .render() needed)
- [VERIFIED: Phase 2 SUMMARY.md] — Worker returns `roads[{points:[{x,y},...], highway, name}]` and `buildings[{points:[{x,y},...]}]`
- [VERIFIED: WorldScene.js] — Current state: Phase 2 Worker spawn, `this.roads`/`this.buildings` storage, setBounds, centerOn

### Secondary (MEDIUM confidence)
- [WebSearch: html5gamedevs.com] — MAX_TEXTURE_SIZE desktop is 8192–16384 on modern GPUs; 4096 safe floor for mobile [MEDIUM — not directly verified against 3.90.0 specifically]
- [WebSearch: phaser.io examples] — Graphics To Render Texture example exists (v3.85.0), confirms `rt.draw(gfx)` pattern works

### Tertiary (LOW confidence)
- [ASSUMED] — `rt.draw(gfx)` with a world-size RenderTexture bakes all coordinates regardless of canvas viewport size (not verified in browser this session)

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — Phaser 3.90.0 APIs verified via Context7
- Architecture: HIGH — Graphics + RenderTexture bake is documented Phaser pattern
- GPU size risk: MEDIUM — modern desktop safe, theoretical failure on pre-2015 integrated graphics
- rt.draw() viewport clipping: LOW — behavior with world-size RT not confirmed in browser

**Research date:** 2026-05-15
**Valid until:** 2026-06-15 (Phaser 3.90.0 APIs are stable; no planned breaking changes)
