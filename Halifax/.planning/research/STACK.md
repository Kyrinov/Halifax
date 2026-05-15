# Halifax Tech Stack Research

**Generated:** 2026-05-15
**Scope:** Browser-based top-down open-world game; GTA-1 style; real Halifax OSM map; Kenney 2D assets; code written by Qwen AI agent.

---

## 1. Phaser 3 vs Vanilla Canvas

**Recommendation: Phaser 3 (pinned to 3.90.0)**
**Confidence: HIGH**

### Why Phaser 3 over vanilla Canvas

This game requires four systems that are each non-trivial to build from scratch: tilemap rendering, a scrolling camera, arcade physics, and spritesheet animation. Phaser 3 ships all four as first-class, well-documented APIs. Qwen has been trained on thousands of Phaser 3 examples and its API is represented heavily in documentation corpora up to 2024.

Vanilla canvas is appropriate when the game is simple (sweet-defender, frogger). Halifax is not simple: it has a world map larger than the viewport, a camera that follows the player, sprite animations per entity, and physics bodies for collision. Building those from scratch in vanilla JS introduces hundreds of lines of boilerplate that become a maintenance liability and a source of Qwen implementation errors.

Phaser also solves the mixed-rendering question (Q5 below) cleanly: its `Graphics` game object renders polylines and polygons into the same WebGL/Canvas context as sprites, with the camera applied automatically.

### Why NOT Phaser 4

Phaser 4.1.0 is the npm `latest` tag as of 2026-05. It has the same internal directory structure and API as Phaser 3 (identical Config.js, same `Cameras`, `Tilemaps`, `Physics`, `Scene` namespaces). However:

- Phaser 4 was released after Qwen's training data cutoff. Qwen will generate Phaser 3 idioms; targeting Phaser 3.90.0 by version pin guarantees the code matches what the model knows.
- Phaser 4 has sparse community examples and no established migration docs as of this writing.
- Phaser 3.90.0 (released late 2024) is the safest target: it is within Qwen's training window and is the last major stable release of the well-documented branch.

### CDN URL (pin this exact string in index.html)

```html
<script src="https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.min.js"></script>
```

Verified: HTTP 200, content-length 1,190,333 bytes. The unpkg mirror also serves this version. Do not use `@latest` — it resolves to Phaser 4.

### Key Phaser 3 APIs used in Halifax

| Need | Phaser 3 API |
|------|-------------|
| Game bootstrap | `new Phaser.Game({ type, width, height, physics, scene })` |
| Scene lifecycle | `preload()`, `create()`, `update(time, delta)` |
| Load tileset image | `this.load.image('cityTiles', 'assets/tilemap_packed.png')` |
| Create blank tilemap | `this.make.tilemap({ width, height, tileWidth: 16, tileHeight: 16 })` |
| Place tile | `layer.putTileAt(tileIndex, tileX, tileY)` |
| Draw road polyline | `this.add.graphics().lineStyle(4, 0x555555).strokePoints(points)` |
| Camera follow | `this.cameras.main.startFollow(playerSprite, true, 0.1, 0.1)` |
| Camera world bounds | `this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H)` |
| Physics body | `this.physics.add.sprite(x, y, 'atlas', 'frame')` |
| Arcade overlap | `this.physics.add.overlap(playerBullets, enemies, onHit)` |
| Spritesheet load | `this.load.atlas('chars', 'sprites.png', 'sprites.xml')` |
| Animate from atlas | `this.anims.create({ key, frames: this.anims.generateFrameNames('chars', ...) })` |

---

## 2. OSM XML Parsing Strategy

**Recommendation: DOMParser in browser, with a dedicated pre-processing step**
**Confidence: HIGH (for approach); MEDIUM (for which exact library)**

### The 14MB problem

The Halifax `map.osm` file is 14,021,522 bytes containing:
- 46,197 nodes
- 6,140 ways
- 194 relations

Parsing this synchronously on the main thread with DOMParser will freeze the browser for 2–5 seconds on a mid-range device. The game cannot start until this is done, so the freeze happens at load time — acceptable if masked by a loading screen.

### Option A: Raw DOMParser (recommended for simplicity)

Parse the XML with the browser's built-in `DOMParser`, then extract only what the game needs: road ways tagged `highway=*` and building ways tagged `building=*`. This yields roughly 800–1200 ways from the 6,140 total.

```javascript
async function parseOSM(url) {
    const response = await fetch(url);
    const text = await response.text();  // ~14MB string
    const parser = new DOMParser();
    const doc = parser.parseFromString(text, 'text/xml');

    // Build node lookup: id -> {lat, lon}
    const nodes = {};
    for (const node of doc.querySelectorAll('node')) {
        nodes[node.getAttribute('id')] = {
            lat: parseFloat(node.getAttribute('lat')),
            lon: parseFloat(node.getAttribute('lon'))
        };
    }

    const roads = [];
    const buildings = [];

    for (const way of doc.querySelectorAll('way')) {
        const tags = {};
        for (const tag of way.querySelectorAll('tag')) {
            tags[tag.getAttribute('k')] = tag.getAttribute('v');
        }
        const ndRefs = Array.from(way.querySelectorAll('nd'))
                           .map(nd => nodes[nd.getAttribute('ref')])
                           .filter(Boolean);
        if (tags.highway) roads.push({ type: tags.highway, nodes: ndRefs });
        if (tags.building) buildings.push({ type: tags.building, nodes: ndRefs });
    }

    return { roads, buildings };
}
```

**Performance note:** `querySelectorAll('node')` on a 14MB DOM is ~200–400ms in Chrome. Acceptable behind a loading screen. Relations are not needed for v1 (no multipolygon buildings, no turn restrictions).

### Option B: osmtogeojson (not recommended for this use case)

`osmtogeojson@3.0.0-beta.5` (the npm latest tag — no stable 3.x release exists) converts OSM XML to GeoJSON. CDN URL:

```html
<script src="https://cdn.jsdelivr.net/npm/osmtogeojson@3.0.0-beta.5/osmtogeojson.js"></script>
```

Verified available at that URL. However:
- It adds 34KB of library overhead.
- It converts everything to GeoJSON, including relations and multipolygons that Halifax v1 does not use.
- Its output requires a second transformation pass to get pixel coordinates.
- It is beta software with no stable 3.x release. The `2.2.12` release is the last stable version but is not available on unpkg without an exact version pin.

**Verdict:** DOMParser + custom extraction is 50 lines of code, has zero dependencies, and produces exactly the data structures the renderer needs. Use it.

### Option C: Web Worker (optional enhancement)

If load-time freeze is unacceptable, wrap the DOMParser call in a Web Worker. The worker returns a serialized `{ roads, buildings }` object via `postMessage`. This is a 30-line enhancement but adds complexity for Qwen — defer to v2.

---

## 3. Coordinate Projection: OSM lat/lon to Pixel Space

**Recommendation: Equirectangular projection with fixed world dimensions**
**Confidence: HIGH**

### Why equirectangular is sufficient

Halifax spans 0.0172° latitude (~1,905m) and 0.0318° longitude (~2,515m at 44.6°N). At this scale, the Mercator distortion factor is ~0.0245 (i.e., the distortion across the entire map is 2.5%). This is invisible at game scale. Equirectangular is correct for Halifax.

### OSM bounds (from map.osm header)

```
minlat: 44.6280200   maxlat: 44.6451800
minlon: -63.5995100  maxlon: -63.5676700
```

### World size recommendation

At **1 pixel = 1 metre**, the world is 2,515 × 1,905 pixels — too small; buildings would be 3–5px wide. At **1 pixel = 0.5 metre**, buildings become 10–20px, roads 8–14px, which feels like GTA-1 at 16px/tile scale. The recommended world size is:

```
WORLD_WIDTH  = 6000  // pixels (~0.42m per pixel)
WORLD_HEIGHT = 4500  // pixels
```

At this scale a typical Halifax city block (100m) = ~240px, a road lane (3.5m) = ~8px, and a building footprint = 30–80px. This is good for gameplay.

### Exact conversion formula

```javascript
// Constants — define once, import everywhere
const OSM_BOUNDS = {
    minLat: 44.6280200,
    maxLat: 44.6451800,
    minLon: -63.5995100,
    maxLon: -63.5676700,
};
const WORLD_WIDTH  = 6000;
const WORLD_HEIGHT = 4500;

/**
 * Convert OSM lat/lon to game world pixel coordinates.
 * Y is flipped: north (high lat) maps to low pixel Y (top of screen).
 *
 * @param {number} lat
 * @param {number} lon
 * @returns {{ x: number, y: number }}
 */
function latLonToPixel(lat, lon) {
    const x = (lon - OSM_BOUNDS.minLon) / (OSM_BOUNDS.maxLon - OSM_BOUNDS.minLon) * WORLD_WIDTH;
    const y = (1 - (lat - OSM_BOUNDS.minLat) / (OSM_BOUNDS.maxLat - OSM_BOUNDS.minLat)) * WORLD_HEIGHT;
    return { x: Math.round(x), y: Math.round(y) };
}
```

Apply to every node when building `roads` and `buildings` arrays during OSM parse, so the renderer only ever works with pixel coordinates.

---

## 4. Kenney Roguelike City Pack — Tileset Format and Phaser 3 Loading

**Confidence: HIGH** (verified against actual files on disk)

### File inventory (verified at `/home/charles/game_assets/2D assets/Roguelike City Pack/`)

| File | Size | Format | Notes |
|------|------|--------|-------|
| `Tilemap/tilemap_packed.png` | 592 × 448 | PNG, 8-bit colormap | Packed: no spacing between tiles |
| `Tilemap/tilemap.png` | 628 × 475 | PNG, 8-bit colormap | 1px margin between tiles |
| `Tiles/tile_0000.png` – `tile_1035.png` | 16 × 16 each | PNG individual tiles | 1,036 individual files |
| `Tilesheet.txt` | — | Text metadata | Tile size: 16×16, spacing: 1px, grid: 37×28 |

### Which file to use

Use `tilemap_packed.png`. It is the correct Phaser 3 input:
- 592 ÷ 16 = 37 columns, 448 ÷ 16 = 28 rows = 1,036 tiles exactly.
- No spacing or margin, so Phaser config is `margin: 0, spacing: 0`.
- The individual `tile_NNNN.png` files are for reference only; loading 1,036 individual images in the browser is not viable.

### Tile index reference

Tile indices are row-major, 0-based: `index = row * 37 + col`. Notable tiles (inspect `Preview.png` or `Sample.png` in the pack for visual reference):
- Tiles 0–36: top row (sky/blank/roof variants)
- Road tiles: approximately indices 400–600 (verify visually)
- Building roof tiles: approximately indices 100–300

The pack does not ship a Tiled JSON tilemap; it is a raw spritesheet. The game must place tiles programmatically.

### Phaser 3 loading pattern

```javascript
// In preload():
this.load.image('cityTiles', 'assets/roguelike_city/tilemap_packed.png');

// In create() — create a blank tilemap covering the world:
const map = this.make.tilemap({
    width:     Math.ceil(WORLD_WIDTH  / 16),
    height:    Math.ceil(WORLD_HEIGHT / 16),
    tileWidth:  16,
    tileHeight: 16
});
const tileset = map.addTilesetImage('cityTiles', 'cityTiles', 16, 16, 0, 0);
// margin: 0, spacing: 0 — packed sheet has no padding

const groundLayer  = map.createBlankLayer('ground',   tileset, 0, 0);
const buildingLayer = map.createBlankLayer('building', tileset, 0, 0);

// Fill ground with asphalt/sidewalk tile (example: tile 0 = blank dark)
groundLayer.fill(0);

// Place building tiles over building footprint polygons:
// For each building polygon, fill its bounding rect with a roof tile
buildingPolygons.forEach(poly => {
    const minTX = Math.floor(poly.minX / 16);
    const minTY = Math.floor(poly.minY / 16);
    const maxTX = Math.ceil(poly.maxX  / 16);
    const maxTY = Math.ceil(poly.maxY  / 16);
    buildingLayer.fill(ROOF_TILE_INDEX, minTX, minTY, maxTX - minTX, maxTY - minTY);
});
```

### Camera integration

The tilemap layers are native Phaser scene objects. The camera scrolls over them automatically once `this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT)` is called. No manual camera offset math is needed.

### Topdown Shooter Spritesheet (player/enemy sprites)

Located at: `/home/charles/game_assets/2D assets/Topdown Shooter/Spritesheet/`
- `spritesheet_characters.png` — 512 × 512, XML atlas
- `spritesheet_characters.xml` — Shoebox-format XML (`<TextureAtlas>` with `<SubTexture>` children)
- Frame names include: `hitman1_gun.png`, `hitman1_stand.png`, `manBlue_gun.png`, etc.

```javascript
// In preload():
this.load.atlas(
    'characters',
    'assets/topdown_shooter/spritesheet_characters.png',
    'assets/topdown_shooter/spritesheet_characters.xml'
);

// In create():
const player = this.physics.add.sprite(startX, startY, 'characters', 'hitman1_stand.png');

// Animation example:
this.anims.create({
    key: 'player-idle',
    frames: [{ key: 'characters', frame: 'hitman1_stand.png' }],
    repeat: -1
});
```

### Robot Pack (top-down enemy sprites)

Located at: `/home/charles/game_assets/2D assets/Robot Pack/Spritesheet/`
- `spritesheet_robotsTop.png` — 600 × 576, XML atlas
- `spritesheet_robotsTop.xml` — same Shoebox format

Load identically to characters atlas, key `'robots'`.

### Roguelike Characters Pack (zombie sprites)

Located at: `/home/charles/game_assets/2D assets/Roguelike Characters Pack/Spritesheet/`
- `roguelikeChar_transparent.png` — 918 × 203, uniform grid, no XML
- Grid is approximately 54 columns × 11 rows at 16×16 with 1px spacing

```javascript
// In preload():
this.load.spritesheet('rogueChars', 'assets/roguelike_chars/roguelikeChar_transparent.png', {
    frameWidth: 16,
    frameHeight: 16,
    spacing: 1
});
```

---

## 5. Mixed Rendering: Vector Roads + Sprites in Phaser 3

**Recommendation: Use Phaser Graphics object for roads and buildings; bake to RenderTexture**
**Confidence: HIGH**

### Does Phaser Graphics support polylines and polygons?

Yes, fully verified against Phaser 3.90.0 source. The `Phaser.GameObjects.Graphics` API includes:

```javascript
graphics.lineStyle(width, color, alpha);   // set stroke style
graphics.fillStyle(color, alpha);          // set fill style
graphics.strokePoints(pointsArray, false); // stroke open polyline (roads)
graphics.fillPoints(pointsArray, true);    // fill closed polygon (buildings)
graphics.beginPath();
graphics.moveTo(x, y);
graphics.lineTo(x, y);
graphics.closePath();
graphics.strokePath();
graphics.fillPath();
```

`strokePoints` and `fillPoints` both accept `Array<{x, y}>` directly. Road nodes converted by `latLonToPixel()` can be passed directly.

The Graphics object participates in the camera system: it scrolls with the camera automatically (it is just a scene game object with a position). No separate canvas layer is needed.

### Naive approach (do not use)

Creating one `Graphics` object per road segment and calling `strokePoints` every frame for 6,000+ road segments will drop to 10–20fps. Do not render roads dynamically per frame.

### Correct approach: bake to RenderTexture once at load time

```javascript
// In create(), after OSM parse:
const mapTexture = this.add.renderTexture(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

const gfx = this.add.graphics();

// 1. Draw building fills (dark grey)
gfx.fillStyle(0x444444, 1);
buildingPolygons.forEach(poly => {
    gfx.fillPoints(poly.points, true);
});

// 2. Draw road fills (mid grey)
gfx.lineStyle(ROAD_WIDTH_PX, 0x666666, 1);
roadPolylines.forEach(road => {
    gfx.strokePoints(road.points, false);
});

// 3. Bake to texture
mapTexture.draw(gfx, 0, 0);
gfx.destroy();

// mapTexture is now a static image in the scene.
// Camera scrolls over it with zero per-frame draw cost for the map geometry.
```

Then place tilemap layers (for building rooftops) on top of `mapTexture`. The render order is:

1. `mapTexture` (baked road/building shapes) — bottommost
2. `groundLayer` tilemap (sidewalk/terrain tiles)
3. `buildingLayer` tilemap (roof tiles)
4. Sprites (player, enemies, projectiles)
5. HUD (fixed camera, top layer)

### Road width values

At WORLD_WIDTH=6000 pixels for a ~2.5km span, 1 pixel = ~0.42m. Recommended widths:
- `residential` / `service`: 6px
- `secondary` / `tertiary`: 10px
- `primary` / `trunk`: 14px
- `motorway`: 18px

Filter road types from the `highway` tag. Draw wider roads first (lower in the paint order) so narrower roads visually intersect cleanly.

---

## Stack Summary

| Component | Choice | Version / URL |
|-----------|--------|--------------|
| Game framework | Phaser 3 | `cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.min.js` |
| OSM parsing | Native DOMParser | Built-in browser API, no CDN |
| Coordinate projection | Equirectangular | Custom 4-line function (see §3) |
| Tileset (city map) | Roguelike City Pack | `Tilemap/tilemap_packed.png`, 37×28 grid, 16×16px tiles, 0 margin, 0 spacing |
| Character sprites | Topdown Shooter atlas | `Spritesheet/spritesheet_characters.png` + `.xml`, Shoebox XML format |
| Robot sprites | Robot Pack atlas | `Spritesheet/spritesheet_robotsTop.png` + `.xml` |
| Zombie sprites | Roguelike Characters | `Spritesheet/roguelikeChar_transparent.png`, spritesheet 16×16, spacing 1 |
| Road/building render | Phaser Graphics → RenderTexture (baked) | Phaser 3 built-in |
| Physics | Phaser Arcade Physics | Phaser 3 built-in, `physics.arcade.gravity: { y: 0 }` for top-down |
| Module format | ES6 modules, no bundler | `<script type="module">` in index.html |

### What requires no external library

- OSM parsing
- Coordinate projection
- Camera follow/bounds
- Sprite animation
- Arcade collision
- Road/building rendering

### Asset file paths relative to project root

```
assets/
  roguelike_city/
    tilemap_packed.png     (592×448, 37×28 tiles, 16×16px, packed)
  topdown_shooter/
    spritesheet_characters.png
    spritesheet_characters.xml
  robot_pack/
    spritesheet_robotsTop.png
    spritesheet_robotsTop.xml
  roguelike_chars/
    roguelikeChar_transparent.png
```

Source from `~/game_assets/` into `assets/` at project setup time. Do not reference `~/game_assets/` from browser code.

---

## Open Questions / Risks

| Risk | Severity | Mitigation |
|------|----------|-----------|
| DOMParser blocks main thread for 200–400ms | Low | Show loading screen; add progress text "Parsing map..." |
| 46,197 nodes may produce large `roads` array | Medium | Filter to only `highway` and `building` ways at parse time; ignore nodes not referenced by kept ways |
| Roguelike Characters tile grid unverified (54×11 assumption) | Low | Visually inspect `roguelikeChar_transparent.png`; adjust `frameWidth/frameHeight` in code |
| Building polygon fill with `fillPoints` has no subpixel anti-aliasing in WebGL | Low | Acceptable for game aesthetic; or use Canvas renderer (`type: Phaser.CANVAS`) |
| Phaser 3.90.0 CDN availability | Low | Mirror to project if CDN unavailable; file is 1.19MB |
