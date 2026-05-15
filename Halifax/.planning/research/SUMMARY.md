# Halifax Game — Research Summary

*Synthesized from STACK.md, FEATURES.md, ARCHITECTURE.md, PITFALLS.md — 2026-05-15*

---

## Recommended Stack

Use **Phaser 3 pinned to `3.90.0`** via CDN (`cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.min.js`) with no build step — ES6 modules loaded directly from `index.html`. Parse `map.osm` at runtime using the browser's native `DOMParser` inside a **Web Worker** to avoid main-thread blocking, then convert all lat/lon coordinates to world pixels using an equirectangular projection with the cosine-corrected aspect ratio (world size `7566 × 5730 px` at 3 px/m). Render all static OSM geometry (roads and building fills) into a **Phaser RenderTexture baked once at load time**; use Phaser Arcade Physics (never Matter.js) for all runtime collision with building bodies stored as AABB static groups. Sprites come from three Kenney sources: `tilemap_packed.png` (Roguelike City Pack, 16×16, 0 margin/spacing) for city tiles, `spritesheet_characters.png` + XML atlas (Topdown Shooter) for player and zombies, and standalone PNGs for robots and aliens. All UI lives in a parallel **UIScene** with its own fixed camera communicating with GameScene via Phaser's scene registry.

---

## Key Technical Decisions

- **Phaser 3.90.0, not Phaser 4**: `@latest` on npm resolves to Phaser 4; Qwen's training data covers Phaser 3 idioms. Pin the CDN URL to the exact version string.
- **Web Worker for OSM parse**: DOMParser on a 14 MB file blocks the main thread for 1–2 s. Move all XML parsing to a Worker; postMessage the plain-object result back. Decide this before writing any scene code because it determines the data shape all other systems consume.
- **World scale locked at 3 px/m → 7566 × 5730 px**: Characters (~43 px) read as ~14 m — arcade-appropriate. Roads 18–24 px wide — clearly visible. GPU-safe as a single RenderTexture.
- **Equirectangular projection with cosine correction**: At 44.64°N, `cos(lat) ≈ 0.7116`. A naive linear lon mapping stretches east–west by 40%. World width must encode the corrected aspect ratio (width/height = 1.315).
- **OSM road filter is tertiary + residential, not primary**: Only 2 `primary` and 31 `secondary` tags exist in this export. Barrington and Spring Garden appear as `tertiary`. Render: `primary, secondary, tertiary, residential, unclassified, pedestrian`. Exclude: `footway, service, steps, cycleway, path, track, busway`.
- **RenderTexture bake, not per-frame Graphics draw**: Drawing 6,000+ polylines every frame costs the entire 16 ms budget. Bake all roads and building fills to a RenderTexture in `create()`, destroy the Graphics object, and treat the texture as a static background.
- **AABB static group for building collision, not Matter.js**: Halifax downtown is mostly rectangular. AABB approximation is ±16 px — invisible at game scale. Matter.js migration adds high Qwen implementation risk with no gameplay benefit.
- **Separate UIScene with its own fixed camera**: HUD elements on the GameScene camera require `setScrollFactor(0)` on every object. A parallel UIScene with its own camera eliminates this entirely; GameScene pushes state via `this.registry.set()`.
- **Three-state FSM (PATROL/CHASE/ATTACK) shared across all enemy types**: The FSM code is identical; only the parameter table differs per type. No pathfinding in v1 — separation steering resolves corner-sticking. Recalculate navigation direction every 500 ms, not every frame.
- **Object pooling for enemies from day one**: Qwen defaults to `new Enemy()` in a loop. Prescribe `this.physics.add.group({ classType, maxSize: 100 })` and spatial activation (only activate enemies within 1200 px of player) before any entity code is written.

---

## Table Stakes Features

- WASD movement with velocity/friction model (no tile-snap, no teleporting)
- 8-directional movement with diagonal speed normalization (× 0.707)
- Sprite rotation follows movement/aim direction; facing persists when idle
- Smooth camera lerp follow (`startFollow(player, true, 0.1, 0.1)`)
- Camera world bounds clamped to map extents
- Melee attack on keypress (F/Space) with arc hit zone (±45°, 60–80 px) and 400–600 ms cooldown
- Ranged attack: mouse-aim + left click fires a projectile entity; destroy on hit or max range
- Three enemy types (Zombie/Robot/Alien) each with PATROL→CHASE→ATTACK FSM and distinct parameter table
- Enemy separation steering (no stacking)
- Enemy hit flash (white/red tint 100–150 ms) — highest-ROI feedback
- Floating damage number popup at hit position
- Impact sound on hit (melee and bullet, via Phaser Web Audio)
- Player red flash on damage taken
- Screen red vignette overlay when HP < 30%
- Animated health bar (ghost bar fades on change, not instant snap)
- Muzzle flash sprite on ranged fire
- Gunshot audio with < 50 ms click-to-sound latency
- District data model (four districts as pixel-space bounding boxes: Downtown, North End, South End, Waterfront/Dartmouth)
- Kill attribution per district; district unlocks on kill threshold
- Per-district spawn budget (max enemies alive cap + spawn interval)
- HUD: health bar, level, current district name, active weapon name
- "You Died" overlay with respawn button (no input-locking death animation)

---

## Build Order

1. **Phase 1 — Scaffold & Asset Pipeline**: Boot + Preload scenes, Phaser config, loading bar, asset copies; delivers blank green world.
2. **Phase 2 — Coordinate Transform & OSM Parse**: `CoordTransform.js` (latLonToXY, cosine-corrected bounds), `OsmParser.js` in Web Worker; delivers `roads[]` and `buildings[]` logged to console.
3. **Phase 3 — Map Render**: `MapRenderer.js` bakes roads and building fills to RenderTexture; delivers visible Halifax street grid with camera drag.
4. **Phase 4 — Player Entity & Camera**: `BaseEntity.js`, `Player.js`, `InputHandler.js`; delivers WASD movement with velocity model, camera follow, sprite rotation to mouse.
5. **Phase 5 — Building Collision**: `CollisionSetup.js` adds AABB static group for all buildings; delivers player blocked by walls.
6. **Phase 6 — Combat (Melee + Ranged)**: `Bullet.js`, `CombatSystem.js`, `Player.meleeAttack()`, `Player.shoot()`; delivers firing on click and melee on E.
7. **Phase 7 — Enemy Entities**: `Zombie.js`, `Robot.js`, `Alien.js` with FSM + pooling + separation steering; delivers all three types chasing, taking damage, dying, blocked by buildings.
8. **Phase 8 — District System & Spawner**: `Districts.js`, `DistrictManager.js`, `SpawnSystem.js`; delivers enemy spawning in active district, unlock chain on kills, locked district pushback.
9. **Phase 9 — HUD & UI Scene**: `UIScene.js`, `HealthBar.js`, `WeaponDisplay.js`, `DistrictBanner.js`; delivers HP bar, district name on entry, weapon/ammo display.
10. **Phase 10 — Polish & Audio**: Hit flash tweens, all audio calls in CombatSystem, weapon drop + pickup, screen shake, muzzle flash; delivers game playable end-to-end.

---

## Top Pitfalls to Avoid

1. **Main-thread OSM parse freeze** (Very High probability): The 14 MB DOMParser call blocks the browser for 1–2 s and shows a white screen — move all parsing to a Web Worker before writing any scene code.
2. **Wrong coordinate projection stretching the map 40%** (High probability): Applying a naive linear lon mapping at 44.64°N ignores `cos(lat) ≈ 0.7116`; set world dimensions so width/height = 1.315 to match metric proportions.
3. **Per-frame Graphics draw instead of RenderTexture bake** (High probability): Drawing 6,000 polylines per tick consumes the entire frame budget — bake to RenderTexture once in `create()` and destroy the Graphics object.
4. **No enemy object pooling from the start** (High probability): Qwen defaults to `new Enemy()` in spawn loops; prescribe `physics.add.group({ classType, maxSize })` and spatial activation before any entity code is written, or frame rate collapses above 50 enemies.
5. **Asset key collisions and XML imagePath mismatch** (High probability): Phaser's texture cache is global and silently ignores duplicate keys; the Topdown Shooter XML declares `imagePath="sprites.png"` but the actual file is `spritesheet_characters.png` — always pass explicit PNG paths to `load.atlas()` and define every asset key once in PreloadScene only.

---

## Halifax-Specific Facts

**OSM bounds (locked — do not change):**
```
minLat: 44.6280200   maxLat: 44.6451800
minLon: -63.5995100  maxLon: -63.5676700
```

**World dimensions at 3 px/m (derived from cosine-corrected extents):**
```
WORLD_W = 7566 px   (~2522 m east-west)
WORLD_H = 5730 px   (~1910 m north-south)
Aspect ratio: 7566 / 5730 = 1.320  (matches realWidth/realHeight = 2.52/1.91 = 1.319)
```

**Coordinate conversion (Y-axis inverted — north = low Y):**
```js
const x = ((lon - BOUNDS.minLon) / (BOUNDS.maxLon - BOUNDS.minLon)) * WORLD_W;
const y = ((BOUNDS.maxLat - lat)  / (BOUNDS.maxLat - BOUNDS.minLat)) * WORLD_H;
```

**Road tag distribution in this export (not typical OSM):**
- Only 2 `primary` tags, 31 `secondary`, 84 `tertiary`, 196 `residential` — tertiary IS the main street network.
- 1,790 `street_lamp` nodes — filter explicitly or they become phantom entities.
- 596 `footway` + 599 `service` ways — exclude from gameplay roads.

**Building data quirks:**
- 3,607 building ways total; 2,476 (68%) are `building=yes` with no subtype — use a generic tile for all.
- 47 multipolygon relations with inner-ring holes — use `evenodd` fill rule or courtyards render solid.

**Asset frame names are case-sensitive (Phaser):**
- `zoimbie1_stand.png` (note the typo: "zoimbie", not "zombie") — exact string from the XML.
- `manBlue_stand.png`, `manBlue_gun.png` for the player.
- All animation `anims.create()` calls must be guarded with `if (!this.anims.exists(key))` to survive scene restart.
