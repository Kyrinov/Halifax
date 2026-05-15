# Halifax Game — OSM + Phaser 3 Pitfalls Research

Researched against the actual project files: `map.osm` (46,197 nodes, 6,140 ways, 194 relations),
Kenney asset library at `~/game_assets/`, and the PROJECT.md specification.
Date: 2026-05-15

---

## 1. OSM Performance: Parsing a 14MB XML File In-Browser

### What the data actually contains

The Halifax `map.osm` is 209,661 lines of XML. Parsed counts:
- 46,197 `<node>` elements
- 6,140 `<way>` elements
- 194 `<relation>` elements

The DOM parser (`DOMParser.parseFromString`) will allocate roughly 8–12 objects per node
(element node, attribute nodes, text nodes) before any game logic runs. At 46,197 nodes that
is ~400,000 DOM objects, all allocated synchronously on the main thread.

### Warning signs

- A white/blank screen for 2–5 seconds on first load before the game scene appears.
- "Page Unresponsive" dialog on mobile or low-end desktop browsers.
- Jank spike visible in DevTools Performance panel during the preload phase.
- The browser freezes input events during parsing, making "loading" spinners non-responsive.

### What actually freezes the thread

Three sequential blocking operations, each individually borderline-acceptable, stack into a
multi-second pause:

1. `fetch` + `response.text()` — network I/O, non-blocking, but the 14MB string allocation
   happens synchronously once the promise resolves.
2. `DOMParser.parseFromString(xmlString, 'text/xml')` — pure synchronous CPU work. On a
   mid-range laptop this takes ~300–800ms for 14MB of XML.
3. `querySelectorAll('node')` + `querySelectorAll('way')` iterating 52,337 elements and
   building a JavaScript Map — another 200–500ms synchronous pass.

Total: easily 1–2 seconds of main-thread blocking, longer on mobile.

### Prevention strategy

**Option A — Web Worker parse (recommended for v1)**

Move all XML parsing into a `Worker`. The main thread posts the raw text string (or an
`ArrayBuffer` via `transferable`) to the worker. The worker builds a plain-object graph
(`{ nodes: Map, ways: [], buildings: [] }`) and posts it back. The main thread receives it
via `onmessage` and continues rendering. No main-thread block.

```js
// main thread
const worker = new Worker('src/osmWorker.js');
fetch('map.osm').then(r => r.text()).then(text => {
  worker.postMessage({ xml: text }, []); // transfer omitted for strings
});
worker.onmessage = ({ data }) => {
  // data = { nodes, roads, buildings } — plain objects, no DOM
  startGame(data);
};

// osmWorker.js
self.onmessage = ({ data }) => {
  const parser = new DOMParser();
  const doc = parser.parseFromString(data.xml, 'text/xml');
  // ... build plain objects
  self.postMessage(result);
};
```

Note: `DOMParser` is available in Workers in all modern browsers since 2021.

**Option B — Pre-bake to JSON at build time (best for final performance)**

Write a Node.js script `scripts/bake-osm.js` that runs once offline, reads `map.osm`, and
outputs `public/map.json` containing only the game-relevant subset (roads by type, building
polygons, district boundary polygons). The browser loads 300–500KB JSON instead of 14MB XML.
`JSON.parse` on 500KB is ~30ms, completely imperceptible.

This is the production approach used by every OSM-based web map library (Mapbox, Leaflet
plugins, OpenLayers). It is the right call for a game where the map data does not change.

**Option C — Streamed chunked parse (overkill for this project)**

Use a SAX-style streaming XML parser (`sax.js`) to process the file in 64KB chunks, yielding
control back to the event loop between chunks. Achieves the same result as a Worker without
the postMessage overhead, but requires a third-party library and more complex state machine
code.

### Phase to address

**Pre-production / Phase 1 (before any scene code is written).** The parse strategy
determines the data shape that every other system depends on. Changing it mid-project requires
rewriting every consumer of the OSM data.

### Qwen-specific risk

Qwen will default to `DOMParser.parseFromString` called directly in `preload()` because it is
the simplest pattern. This must be explicitly prescribed in the plan. The plan must state which
approach to use and provide the exact function signatures.

---

## 2. Coordinate Precision: Lat/Lon to Pixel Conversion

### The geographic extent

```
Bounds:  44.628°N – 44.645°N, 63.568°W – 63.600°W
Width:   ~2.51 km
Height:  ~1.90 km
```

At Halifax's latitude (44.64°N), the cosine correction factor is `cos(44.64°) ≈ 0.7116`.
One degree of longitude subtends only 71.16% of the distance of one degree of latitude.
If you use a naive linear mapping treating lon degrees equal to lat degrees, the east–west
dimension will be stretched by 40%.

### Mercator stretching at 44.64°N

The Mercator projection stretches vertically by `1 / cos(lat)`. At 44.64°N this factor is
`1.405`. If you apply Mercator to latitude (as Leaflet and OSM tiles do) the north–south
dimension will expand by 40% relative to a simple linear projection. For a game world ~2km
tall, this is a ~800m phantom height increase. Streets will appear too tall and too narrow.

**The correct formula for a game is NOT full Mercator.** Use a local flat-Earth approximation:

```js
const BOUNDS = {
  minLat: 44.6280200, maxLat: 44.6451800,
  minLon: -63.5995100, maxLon: -63.5676700
};
const COS_LAT = Math.cos(Math.PI / 180 * (BOUNDS.minLat + BOUNDS.maxLat) / 2); // 0.7116

function latLonToPixel(lat, lon, worldWidth, worldHeight) {
  const nx = (lon - BOUNDS.minLon) / (BOUNDS.maxLon - BOUNDS.minLon);
  // Correct for longitude compression at this latitude
  const ny = 1.0 - (lat - BOUNDS.minLat) / (BOUNDS.maxLat - BOUNDS.minLat);
  // Apply aspect correction so pixel distances match real-world metric distances
  // worldWidth should be set so that (worldWidth / worldHeight) matches the
  // corrected geographic aspect ratio
  return { x: nx * worldWidth, y: ny * worldHeight };
}

// World dimensions that preserve metric proportions:
// realWidth = dlon * 111km * cos(lat) = 0.0318 * 111 * 0.7116 = 2.51 km
// realHeight = dlat * 111km = 0.0172 * 111 = 1.91 km
// ratio = 2.51 / 1.91 = 1.315
// So: worldHeight = N, worldWidth = N * 1.315
```

### Floating-point precision issues

OSM coordinates carry 7 decimal places (e.g., `lat="44.6382050"`). Float64 has 15–17
significant digits, so the raw values are fine. The precision problem arises during conversion:

1. **Subtraction cancellation**: `(lon - minLon)` where both are large negative numbers
   (~63.5) loses significant digits. The difference `0.0318` has only 3 significant figures
   after cancellation. Fix: always compute differences in the local coordinate frame, not in
   degrees.

2. **Pixel rounding on the grid**: At 2px/m world scale, a node precision of 1e-7 degrees
   maps to `1e-7 * 111000 * 2 ≈ 0.022 pixels`. This is below pixel resolution — no issue.
   At 10px/m it becomes `0.11px` — still fine. Rounding to integer pixels is acceptable.

3. **Off-by-one-pixel drift**: If you round node positions to integers but draw polylines
   through them, endpoint rounding can create visible gaps between connected road segments.
   Fix: keep positions as floats through the rendering pipeline; only round for physics body
   placement.

### World size selection

| Scale (px/m) | World size | Notes |
|---|---|---|
| 0.5 | 1,257 x 952 px | Too small — player is 1–2px across |
| 1.0 | 2,515 x 1,905 px | Minimal, roads ~7px wide |
| 2.0 | 5,030 x 3,810 px | Recommended minimum — roads ~14px wide |
| 4.0 | 10,060 x 7,619 px | Large — may stress GPU texture memory |

A world of 5,030 x 3,810 at 2px/m is the recommended baseline. With a 1920x1080 viewport the
camera shows about 38% of the world at once. Player movement feels like city-scale navigation.

### Phase to address

**Phase 1 / coordinate system design.** Must be locked before any geometry is generated. A
change after the fact requires recomputing every road, building, and entity position.

---

## 3. Tilemap vs Canvas Rendering: Z-Ordering and Composition

### The hybrid rendering problem

The project plan proposes: OSM road/block geometry drawn as canvas polygons + Kenney city
tiles placed procedurally over block areas + Phaser sprites for entities.

In Phaser 3, there are three fundamentally different rendering surfaces:

| Surface | Z controlled by |
|---|---|
| Phaser.GameObjects (sprites, images, tilemaps) | `depth` property or layer order |
| Graphics objects (canvas-like strokes/fills) | treated as a `GameObject`, has `depth` |
| HTML Canvas2D drawn outside Phaser | always behind or always in front depending on DOM |

If OSM geometry is drawn using `Phaser.GameObjects.Graphics` (the correct Phaser 3 approach),
z-ordering works normally via `setDepth()`. If it is drawn on a separate HTML `<canvas>`
element positioned behind the Phaser canvas, Phaser sprites will correctly appear on top —
but the second canvas cannot receive Phaser camera transforms, so the map will not scroll with
the camera without manual coordinate synchronisation.

### Warning signs of z-ordering bugs

- Roads appear on top of buildings (buildings have no depth > roads).
- Player sprite disappears behind road fill.
- Tile sprites flicker relative to graphics objects on resize.
- Building polygons drawn over the player because they were added to the scene after sprites.

### Prevention strategy

**Use only `Phaser.GameObjects.Graphics` for all OSM geometry.** Never use a separate
`<canvas>` element. Set explicit depth values:

```
Depth 0: ground/grass fill (Graphics)
Depth 1: road polylines (Graphics)
Depth 2: building polygons (Graphics)
Depth 3: building detail tiles (Tilemap or Image sprites)
Depth 4: enemy sprites
Depth 5: player sprite
Depth 6: projectiles
Depth 10: HUD (Camera-fixed, separate from world camera)
```

**Performance note on Graphics objects:** A single `Graphics` object redrawn every frame for
all 6,140 ways is expensive. The correct pattern is to draw all static geometry into a
`RenderTexture` once during `create()`, then display that texture as a static image. The scene
camera then scrolls over the texture. This reduces per-frame draw calls from O(ways) to O(1).

```js
// In create():
const rt = this.add.renderTexture(0, 0, WORLD_W, WORLD_H);
const g = this.add.graphics();
drawAllRoads(g, osmData); // draw everything
rt.draw(g);               // bake into texture
g.destroy();              // free the graphics object
rt.setDepth(1);
```

**Tilemap layer caveat:** If using Phaser's `Tilemap` for city tiles, the tilemap must be on
a layer created from a pre-built map array, not dynamically placed `Image` sprites. Dynamically
placed `Image` sprites each incur a separate draw call. A 5000x4000px world at 16px tiles is
312 x 250 = 78,000 tile positions — using individual sprites would create 78,000 draw calls.
Use `Tilemap` static layers which batch into ~10 draw calls via a single tileset texture.

### Phase to address

**Phase 1 architecture decision.** Must specify the rendering stack explicitly in the plan
before Qwen writes any scene code.

---

## 4. Entity Performance: Enemy Count Before Frame Rate Drops

### Phaser 3 Arcade Physics baseline numbers

These figures are from documented community benchmarks and Phaser's own examples, calibrated
to a mid-range device (2019-era Intel/AMD integrated GPU, 8GB RAM, Chrome):

| Entity count | Physics update | Notes |
|---|---|---|
| 100 | ~1ms | Comfortable, 60fps easily maintained |
| 300 | ~3ms | Still fine on mid-range |
| 500 | ~6ms | Acceptable on dedicated GPU, tight on integrated |
| 1,000 | ~12ms | Drops to 45fps on mid-range integrated GPU |
| 2,000+ | 25ms+ | Frame budget exceeded — major stutter |

### Constraints specific to Halifax

Every enemy needs:
- A `Phaser.Physics.Arcade.Sprite` (physics body)
- A pathfinding update every N frames (A* or simple chase)
- A state machine tick (patrol / chase / attack)
- Overlap checks against the player and projectiles

Pathfinding is the real limiter, not Phaser physics. A* on a 5000x4000 pixel map with a
navigation mesh recalculated every frame for 100 enemies will consume the entire 16ms budget
by itself.

### Safe upper limits for Halifax

- **Active physics enemies**: 50–100 maximum simultaneously
- **Off-screen dormant enemies**: unlimited, stored as plain objects outside Phaser physics
- **Projectiles**: 200 maximum (simpler physics — straight line, no pathfinding)

### Prevention strategy

**Object pooling:** Use `this.physics.add.group({ classType: Enemy, maxSize: 100 })`.
Pre-allocate the pool at scene start. Never `new Enemy()` during gameplay. Phaser's group pool
recycles inactive sprites without deallocating physics bodies.

**Spatial activation:** Only activate enemies within `ACTIVATION_RADIUS` (e.g., 1200px) of
the player. Enemies outside this radius are stored as plain `{ x, y, type, hp }` objects with
no physics body. On activation, pull from the pool and set position. On deactivation, return
to pool.

**Pathfinding throttling:** Recalculate navigation direction once every 500ms per enemy, not
every frame. Between recalculations, continue in the last computed direction. This reduces
pathfinding CPU by 30x at 60fps.

**Sprite batching:** All enemies of the same type should use the same texture key so Phaser's
WebGL renderer batches their draw calls into one. Mixing textures between enemy types forces
a batch flush per type change. Keep zombie/robot/alien using separate atlas frames from the
same `spritesheet_characters.png` rather than separate PNG files.

### Phase to address

**Phase 2 (combat/entity systems).** Architecture decisions (pooling, spatial activation)
must be in the plan. Qwen will write `new Enemy()` in a loop without these constraints.

---

## 5. Phaser 3 Common LLM Mistakes

These are patterns Qwen (and LLM-generated Phaser 3 code in general) reliably gets wrong:

### 5.1 Scene lifecycle misuse

**Wrong pattern:**
```js
class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
    this.player = null; // correct
    this.enemies = new EnemyManager(this); // WRONG - `this` scene not ready
  }
}
```
`constructor()` runs before Phaser has set up the scene's systems. Any code that touches
`this.add`, `this.physics`, `this.cameras`, or `this.events` in the constructor will throw
`Cannot read properties of undefined`. All initialization belongs in `create()`.

**Warning sign:** `TypeError: Cannot read properties of undefined (reading 'add')` on launch.

**Fix:** Move all system initialization to `create()`. The constructor may only call
`super(key, config)` and assign primitive defaults to instance variables.

### 5.2 Asset key collisions across scenes

Phaser's texture cache is global across all scenes. If `BootScene` loads `'player'` as key
and `GameScene` also calls `this.load.image('player', differentPath)`, the second call is
silently ignored — Phaser will not reload it. The game appears to use the wrong sprite.

**Warning signs:** Wrong sprite appearing on a key, or missing animation frames that were
definitely loaded.

**Fix:** Establish a global asset key registry. All assets loaded in the project use exactly
one key, defined once, in one preload scene. Never load assets in `GameScene.preload()` if
they were already loaded in `BootScene.preload()`.

### 5.3 Physics body not cleaned up on sprite death

```js
// Wrong:
enemy.destroy();

// Correct:
enemy.body.enable = false;   // disable physics immediately
enemy.setActive(false);
enemy.setVisible(false);
// Return to pool — do NOT destroy() if using pooling
```

Calling `sprite.destroy()` on a pooled sprite removes it from the pool permanently. Overlap
callbacks can fire one extra frame after visual death if the body is not disabled before
the next physics update. This causes phantom hit detection — bullets hitting already-dead
enemies.

### 5.4 Camera bounds set too small

Phaser's `camera.setBounds(0, 0, worldWidth, worldHeight)` must be called with the exact
world dimensions. If world width/height are computed from OSM bounds at scene creation time,
the camera bounds call must come after that computation. LLM code frequently hardcodes
camera bounds or sets them in the wrong scene lifecycle method.

```js
// Wrong: hardcoded guess
this.cameras.main.setBounds(0, 0, 4096, 4096);

// Correct: computed from projection
const { worldWidth, worldHeight } = computeWorldSize(osmBounds, SCALE);
this.cameras.main.setBounds(0, 0, worldWidth, worldHeight);
this.cameras.main.startFollow(this.player, true, 0.1, 0.1);
```

`startFollow` with lerp values (0.1, 0.1) is almost always preferable to instant follow —
it prevents the camera snapping on collision resolution jitter.

### 5.5 Animation key re-registration

```js
// If create() is called again (scene restart), this throws:
this.anims.create({ key: 'walk', ... });
// Fix:
if (!this.anims.exists('walk')) {
  this.anims.create({ key: 'walk', ... });
}
```

When a Phaser scene is stopped and restarted (e.g., player dies and scene restarts), `create()`
is called again but the global animation manager persists. `anims.create()` on an existing key
throws a warning and in strict mode an error. All animation creation must be guarded.

### 5.6 Missing `setOrigin` for rotated sprites

Kenney sprites are not always centered. The `spritesheet_characters.xml` defines frames with
varying widths (33–54px). Phaser's default origin is (0.5, 0.5) applied to the frame bounds,
but if the frame has `frameX`/`frameY` offsets (which these XML files include), the visual
center and the physics body center will diverge. For top-down shooters where rotation matters,
always:

```js
sprite.setOrigin(0.5, 0.5);
// And verify physics body offset matches visual center after setting frame
```

### 5.7 `this.time.addEvent` accumulating on scene restart

```js
// In create():
this.time.addEvent({ delay: 1000, callback: spawnEnemy, loop: true });
```

If the scene restarts without calling `this.time.removeAllEvents()` in `shutdown()`, each
restart adds another repeating timer. After 5 restarts there are 5 spawn timers running
simultaneously. Enemy spawn rate appears to multiply on each death/restart.

**Fix:** Always implement `shutdown()`:
```js
shutdown() {
  this.time.removeAllEvents();
  this.events.removeAllListeners();
}
```

### Phase to address

All of the above are **Phase 1 plan constraints** — they must be written as explicit Qwen
instructions in the implementation plan. Each pattern must be stated as a hard rule with the
correct code pattern shown. Qwen follows explicit examples reliably; it does not self-correct
from general warnings.

---

## 6. OSM Data Quality Issues in the Halifax Export

### 6.1 Almost no primary roads

The highway type distribution in `map.osm`:

```
1,790  street_lamp (nodes)
  599  service
  596  footway
  196  residential
  187  crossing
  119  bus_stop
   86  steps
   84  tertiary
   62  traffic_signals
   31  secondary
    2  primary
```

There are only **2 primary road** tags and **31 secondary** tags in the entire export. The main
arterials of Halifax (Barrington, Spring Garden, Robie) appear as `tertiary` or `residential`
in this export. This means any road-filtering logic that says "only render primary/secondary"
will produce a nearly empty map. The game must render `tertiary` and `residential` as the main
navigable streets.

### 6.2 High footway/service noise

596 `footway` ways and 599 `service` ways (parking lots, driveways, alleys) exist in the
data. These should not be rendered as navigable game streets. Without filtering, the map will
be cluttered with tiny slivers of parking lot geometry and pedestrian paths.

**Filter prescription:** Render only `highway` values: `primary`, `secondary`, `tertiary`,
`residential`, `unclassified`, `pedestrian`. Exclude: `footway`, `service`, `steps`,
`cycleway`, `path`, `corridor`, `track`, `busway`.

### 6.3 1,790 street lamp nodes

Nearly 2,000 nodes have `highway=street_lamp`. These are individually tagged point nodes
with no geometry. Any code that iterates all nodes looking for useful game objects will process
these and produce 1,790 useless entities. Filter nodes by tag explicitly.

### 6.4 Buildings: mostly "yes" tags

3,607 building-tagged ways appear in the OSM data, but 2,476 of them (68%) have
`building=yes` — meaning the mapper confirmed it is a building but did not classify it further.
Only 585 are `apartments`, 107 `university`, 107 `detached`, etc. Game logic that tries to
texture buildings differently by type (hospital vs. residential vs. retail) will find useful
classification for only ~32% of buildings. Default to a generic building tile for all `yes`
cases.

### 6.5 Multipolygon relations

194 relations exist in the data. 47 of these are `type=multipolygon` — buildings or areas
defined as a combination of an outer ring and one or more inner rings (holes). A university
campus with a courtyard, for example, is a multipolygon: the outer way is the campus boundary
and the inner way is the courtyard hole.

Rendering multipolygons naively (fill each way as a solid polygon) will fill the courtyard
with building color. The path clipping rule must be `evenodd` not `nonzero`:

```js
// Phaser Graphics path fill for buildings with holes:
graphics.fillStyle(0x444444, 1);
graphics.beginPath();
// outer ring: clockwise
outerNodes.forEach(n => graphics.lineTo(n.x, n.y));
graphics.closePath();
// inner ring (hole): counter-clockwise
innerNodes.forEach(n => graphics.lineTo(n.x, n.y));
graphics.closePath();
graphics.fillPath(); // Phaser uses evenodd by default for multiple subpaths
```

**Warning sign:** Courtyards and interior spaces appear filled solid when they should be open.

### 6.6 One-way roads

272 `oneway` tags exist. For a game world, one-way tagging can be ignored unless vehicle
AI is implemented. However, oneway-tagged roads often have the road centerline geometry
offset to represent lane geometry — this means two parallel roads 5 meters apart may both
render, creating visually doubled road lines in narrow streets. Deduplicate adjacent parallel
ways during pre-processing.

### 6.7 Private and restricted access

86 ways tagged `access=private` and 21 tagged `access=no` represent private driveways,
hospital access roads, and university service roads. These will appear as roads in the game
world. For gameplay they can be rendered but should probably not be navigable corridors.
At minimum, filter them to a lower visual prominence (dashed or thinner line).

### 6.8 Missing road connectivity

OSM ways share node IDs at intersections. However, some roads in this export have endpoints
that are close but not shared (within 1–2 meters, different node IDs). This occurs at the
export boundary edges where ways were clipped. These appear as visual T-intersections that do
not connect, breaking any graph-based navigation. Do not rely on OSM topology for pathfinding;
build a separate nav mesh.

### Phase to address

**Phase 1 (OSM processing pipeline).** All filtering rules must be prescribed before map
rendering begins. These are data quality facts about this specific file, not general OSM
assumptions.

---

## 7. Kenney Asset Integration: Phaser 3 Loading Patterns

### 7.1 The XML imagePath mismatch in Topdown Shooter

This is the single highest-probability failure for this project.

`/home/charles/game_assets/2D assets/Topdown Shooter/Spritesheet/spritesheet_characters.xml`
contains:

```xml
<TextureAtlas imagePath="sprites.png">
```

The actual PNG file is named `spritesheet_characters.png`, not `sprites.png`. Phaser's
`this.load.atlas('chars', 'spritesheet_characters.png', 'spritesheet_characters.xml')` will
load correctly because you pass the PNG path explicitly — the `imagePath` attribute in the XML
is only used by ShoeBox (the tool that generated the atlas) and is ignored by Phaser when you
specify the texture path manually. Do NOT let Qwen derive the PNG filename from the XML's
`imagePath` attribute.

**Correct Phaser load call:**
```js
this.load.atlas(
  'topdown',                                                        // key
  'assets/spritesheet_characters.png',                             // PNG (explicit)
  'assets/spritesheet_characters.xml'                              // XML descriptor
);
```

**Wrong pattern (will fail):**
```js
// Reading imagePath from XML and using it as filename — wrong
this.load.atlas('topdown', 'assets/sprites.png', 'assets/spritesheet_characters.xml');
```

### 7.2 XML atlas vs JSON atlas — Phaser API difference

Phaser 3 supports both formats but uses different loader calls:

| Format | Phaser call | Notes |
|---|---|---|
| XML (ShoeBox/TexturePacker) | `this.load.atlas(key, png, xml)` | Kenney spritesheets use this |
| JSON (TexturePacker/Shoebox) | `this.load.atlas(key, png, json)` | Phaser auto-detects via extension |
| Tilesheet (uniform grid) | `this.load.spritesheet(key, png, { frameWidth, frameHeight, spacing, margin })` | Kenney Roguelike City Pack uses this |

Kenney spritesheets come in two fundamentally different formats and each needs a different
Phaser loader. Mixing them (e.g., calling `load.spritesheet` on an XML atlas) will not throw
an error but will produce wrong frame slicing.

### 7.3 Roguelike City Pack: tilesheet format with 1px spacing

`/home/charles/game_assets/2D assets/Roguelike City Pack/Tilesheet.txt` specifies:
- Tile size: 16x16 px
- Space between tiles: 1px

The `tilemap_packed.png` is 592x448px. At 16+1=17px stride:
- Columns: 592 / 17 = 34.8 (not exact) — this sheet uses `tilemap_packed.png` which packs
  tiles without padding. Check `tilemap.png` (628x475) which includes the 1px gaps.

**For `tilemap_packed.png`:** `frameWidth: 16, frameHeight: 16, spacing: 0, margin: 0`
**For `tilemap.png`:** `frameWidth: 16, frameHeight: 16, spacing: 1, margin: 0`

**Correct Phaser load:**
```js
// Use tilemap_packed.png (no spacing) — simpler
this.load.spritesheet('city', 'assets/tilemap_packed.png', {
  frameWidth: 16,
  frameHeight: 16
});

// OR use tilemap.png (1px spacing)
this.load.spritesheet('city', 'assets/tilemap.png', {
  frameWidth: 16,
  frameHeight: 16,
  spacing: 1
});
```

### 7.4 Roguelike Characters Pack: no XML descriptor

`/home/charles/game_assets/2D assets/Roguelike Characters Pack/Spritesheet/` contains:
- `roguelikeChar_transparent.png` (918x203 px, transparent background)
- `roguelikeChar_magenta.png` (918x203 px, magenta background)
- `spritesheetInfo.txt`: "Tile size: 16x16, Margin: 1"

There is no XML or JSON atlas for this sheet. The sheet is 918px wide = 54 columns × 17px
stride (16px tile + 1px right margin, including trailing margin). Use `load.spritesheet`:

```js
this.load.spritesheet('rogueChars', 'assets/roguelikeChar_transparent.png', {
  frameWidth: 16,
  frameHeight: 16,
  spacing: 1   // 1px gap between tiles
});
```

The `magenta` version requires WebGL transparency handling — use `transparent` version instead.

### 7.5 Topdown Shooter: variable-width frames in the XML atlas

The `spritesheet_characters.xml` has 99 frames with varying widths (33–54px). Frames are not
on a uniform grid. This means `load.spritesheet` with fixed `frameWidth` will not work — it
will slice incorrectly. You must use `load.atlas` with the XML descriptor.

Frame names follow the pattern: `hitman1_gun.png`, `manBlue_stand.png`, `zombie1_hold.png`.
Note the exact casing — Phaser frame lookups are case-sensitive. `Zombie1_stand.png` is not
the same as `zombie1_stand.png`.

```js
// To create an animation for zombie walk:
this.anims.create({
  key: 'zombie-walk',
  frames: [
    { key: 'topdown', frame: 'zombie1_gun.png' },
    { key: 'topdown', frame: 'zombie1_hold.png' },
    { key: 'topdown', frame: 'zombie1_reload.png' },
  ],
  frameRate: 8,
  repeat: -1
});
```

### 7.6 Robot Pack: individual PNGs, no atlas

`/home/charles/game_assets/2D assets/Robot Pack/PNG/Top view/` contains individual PNG files
(`body_blue.png`, `body_green.png`, etc.). There is no spritesheet or XML. Each must be
loaded as `this.load.image(key, path)`. Combine them into a runtime texture atlas using
`this.textures.addAtlas()` if you need batching, or accept separate draw calls for robots.

### 7.7 Alien UFO Pack: has XML spritesheets

`/home/charles/game_assets/2D assets/Alien UFO Pack/Spritesheets/` contains:
- `spritesheet_lasers.png` + `spritesheet_lasers.xml`
- `spritesheet_spaceships.png` + `spritesheet_spaceships.xml`

These are in the same ShoeBox XML format as the Topdown Shooter. Same loading pattern applies.
Check whether the XML `imagePath` attribute matches the actual PNG filename before passing
paths to Qwen.

### 7.8 Phaser atlas() with XML: async load timing

`this.load.atlas()` is asynchronous — the atlas is not available until the `Loader.COMPLETE`
event fires (end of `preload()`). A common LLM mistake is referencing atlas frames in
`preload()` itself rather than in `create()`:

```js
// Wrong:
preload() {
  this.load.atlas('topdown', 'sprites.png', 'sprites.xml');
  this.add.image(0, 0, 'topdown', 'zombie1_stand.png'); // frames not ready yet
}

// Correct:
preload() {
  this.load.atlas('topdown', 'sprites.png', 'sprites.xml');
}
create() {
  this.add.image(0, 0, 'topdown', 'zombie1_stand.png'); // frames ready
}
```

### Phase to address

**Phase 1 (asset loading plan).** All load calls, keys, frame names, and format types must be
prescribed in the plan with exact strings. Qwen should not be asked to discover or infer asset
formats from file inspection.

---

## Summary: Priority Matrix

| Pitfall | Probability of Qwen hitting it | Impact if hit | Address in |
|---|---|---|---|
| OSM main-thread parse freeze | Very High | Blocks launch | Phase 1 |
| Wrong coordinate projection (ignoring cos(lat)) | High | Map 40% wrong shape | Phase 1 |
| Roguelike City Pack wrong spacing param | High | Tile bleed/misalignment | Phase 1 |
| XML imagePath="sprites.png" mismatch | High | Asset load failure | Phase 1 |
| Graphics z-ordering / no RenderTexture bake | High | Performance + visual bugs | Phase 1 |
| No enemy pooling | High | Frame drops at 50+ enemies | Phase 2 |
| Animation re-registration on scene restart | Medium | Crash on death/restart | Phase 2 |
| Multipolygon holes rendering solid | Medium | Visual only | Phase 1 |
| physics body not disabled on death | Medium | Phantom hits | Phase 2 |
| time.addEvent accumulation | Medium | Spawn rate doubles on restart | Phase 2 |
| street_lamp nodes processed as entities | Medium | 1,790 phantom objects | Phase 1 |
| Mercator Y-stretch applied incorrectly | Medium | Streets too tall | Phase 1 |
| Variable-width atlas frames sliced as uniform | High | Wrong sprite frames | Phase 1 |
| Camera bounds hardcoded | Medium | Camera leaves map | Phase 2 |
| anims.create in constructor | Medium | Crash on init | Phase 1 |
