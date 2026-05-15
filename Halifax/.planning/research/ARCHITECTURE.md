# Halifax Game — Architecture Research

*Generated: 2026-05-15. Source of truth for all planning phases.*

---

## Executive Summary

Halifax is a Phaser 3 browser game using a real OSM map (~2522m × 1910m). The
recommended approach is:

- **Phaser 3** (CDN, no build step) with four scenes: Boot, Preload, Game, UI
- **OSM parsed at runtime** via DOMParser → node/way lookup → pixel coordinate
  conversion at **3 px/m** (world canvas ~7566 × 5730 px)
- **Canvas Graphics layer** for roads and building outlines; Roguelike City Pack
  **16×16 tileset** filling building interiors via a static tilemap layer
- **Class hierarchy** rooted at a `BaseEntity` Phaser.Physics.Arcade.Sprite;
  Player, Zombie, Robot, Alien extend it
- **Arcade Physics** for all runtime collision (AABB); OSM building polygons
  baked to a static body tilemap on load, never re-checked per-frame
- **District system** as hardcoded bounding-box rectangles over world pixel
  coordinates derived from the same lat/lon-to-pixel formula

---

## 1. Phaser 3 Scene Architecture

### Recommended Scene Roster

```
┌─────────────────────────────────────────────────────────┐
│                    index.html                           │
│  <script src="phaser.min.js">                           │
│  <script type="module" src="src/main.js">               │
└──────────────────┬──────────────────────────────────────┘
                   │ new Phaser.Game(config)
                   ▼
┌──────────────────────────────────────────────────────────┐
│  BootScene         (key: 'Boot')                         │
│  • Sets game canvas size, pixel ratio                    │
│  • Loads ONLY the loading-bar assets (< 5KB)             │
│  • Calls this.scene.start('Preload')                     │
└──────────────────┬───────────────────────────────────────┘
                   │
                   ▼
┌──────────────────────────────────────────────────────────┐
│  PreloadScene      (key: 'Preload')                      │
│  • Progress bar on screen                                │
│  • Loads ALL game assets:                                │
│    – tilemap spritesheet (Roguelike City Pack 16×16)     │
│    – character atlas (spritesheet_characters.png + XML)  │
│    – weapon PNGs                                         │
│    – alien/robot PNGs                                    │
│    – audio OGG files                                     │
│    – fetches map.osm text via this.load.text()           │
│  • Calls this.scene.start('Game')                        │
└──────────────────┬───────────────────────────────────────┘
                   │
          ┌────────┴──────────┐
          ▼                   ▼
┌──────────────────┐  ┌───────────────────────────────────┐
│  GameScene       │  │  UIScene  (key: 'UI')              │
│  (key: 'Game')   │  │  • Launched PARALLEL to GameScene  │
│  • OSM parse     │  │  • Fixed camera (scrollFactor: 0)  │
│  • World render  │  │  • Health bar, weapon display      │
│  • All entities  │  │  • Kill counter, district name     │
│  • Physics       │  │  • Minimap (optional v1)           │
│  • Input         │  │  • Reads from GameScene registry   │
│  • District mgr  │  └───────────────────────────────────┘
└──────────────────┘
```

### Why a Separate UI Scene?

Phaser 3 cameras are per-scene. The Game camera must scroll with the 7566×5730
world. A separate UI scene with its own fixed camera means HUD elements never
move and never need `setScrollFactor(0)` gymnastics on hundreds of objects.
The GameScene emits events on `this.events` and UIScene listens to them via the
scene registry (`this.registry`).

### Scene Communication Pattern

```js
// GameScene emits:
this.registry.set('playerHP', this.player.hp);
this.registry.set('districtName', district.name);
this.registry.set('killCount', this.killCount);

// UIScene listens:
this.registry.events.on('changedata-playerHP', (parent, val) => {
  this.hpBar.setWidth(val * 1.4);
});
```

### Phaser Game Config (main.js)

```js
const config = {
  type: Phaser.AUTO,          // WebGL with Canvas fallback
  width: window.innerWidth,
  height: window.innerHeight,
  backgroundColor: '#2d5a27', // grass green default
  physics: {
    default: 'arcade',
    arcade: { gravity: { y: 0 }, debug: false }
  },
  scene: [BootScene, PreloadScene, GameScene, UIScene]
};
```

---

## 2. OSM-to-Game-World Pipeline

### 2.1 Coordinate System and Scale Factor

OSM bounds (from `<bounds>` element):
- minlat: 44.6280200, maxlat: 44.6451800  → Δlat = 0.01716°
- minlon: -63.5995100, maxlon: -63.5676700 → Δlon = 0.03184°

Real-world size at this latitude:
- Width:  ~2522 m
- Height: ~1910 m

**Chosen scale: 3 px/m** → world size **7566 × 5730 px**

Rationale: character sprites are ~43 px tall; at 3 px/m a person is ~14m tall
which is fine for an arcade game. Roads at 10m wide = 30 px — clearly visible.
The 7566×5730 canvas fits in GPU memory as a render texture and is scrollable
without paging.

### 2.2 Coordinate Conversion Formula

```js
// src/map/CoordTransform.js
const BOUNDS = {
  minLat:  44.6280200,
  maxLat:  44.6451800,
  minLon: -63.5995100,
  maxLon: -63.5676700,
};
const WORLD_W = 7566;  // px
const WORLD_H = 5730;  // px

export function latLonToXY(lat, lon) {
  const x = ((lon - BOUNDS.minLon) / (BOUNDS.maxLon - BOUNDS.minLon)) * WORLD_W;
  // Y axis is inverted: north (high lat) = low Y
  const y = ((BOUNDS.maxLat - lat) / (BOUNDS.maxLat - BOUNDS.minLat)) * WORLD_H;
  return { x: Math.round(x), y: Math.round(y) };
}
```

### 2.3 OSM Parse Pipeline

OSM file structure relevant to this game:
- `<node id lat lon>` — 46,197 nodes, a subset have `<tag k="highway">` (lamps,
  signals, stops)
- `<way>` — 6,140 ways referencing node IDs; ways with `k="highway"` are roads,
  ways with `k="building"` are building polygons

Highway values present in map.osm (top by count):
```
196 residential    84 tertiary     31 secondary
 54 path           23 cycleway     18 unclassified
 11 pedestrian     12 track        5  tertiary_link
```
(street_lamp, service, footway, crossing etc. are node-only tags — skip for roads)

Building values present:
```
2476 yes     585 apartments   107 university   107 detached
  89 house    40 residential   37 retail        23 industrial
  21 hospital
```

#### Parse Steps (src/map/OsmParser.js)

```
OSM text string (loaded by Preload as this.cache.text.get('osmData'))
        │
        ▼
DOMParser().parseFromString(osmText, 'text/xml')
        │
        ├─→ Build nodeMap: { id → { x, y } }
        │     for each <node>: apply latLonToXY, store result
        │
        ├─→ Extract roads: Array<Road>
        │     for each <way> with tag highway ∈ ROAD_TAGS:
        │       collect nd refs → resolve (x,y) from nodeMap
        │       store { type, name, points: [{x,y}…] }
        │
        └─→ Extract buildings: Array<Building>
              for each <way> where first nd === last nd (closed) + tag building:
                collect nd refs → resolve (x,y) polygon
                store { type, polygon: [{x,y}…], centroid }
```

**ROAD_TAGS** to include (exclude street_lamp/bus_stop/signals/stop nodes):
```js
const ROAD_TAGS = new Set([
  'residential', 'tertiary', 'secondary', 'unclassified',
  'pedestrian', 'path', 'cycleway', 'track', 'tertiary_link',
  'secondary_link', 'busway'
]);
```

Road widths in pixels (approximate, at 3 px/m):
- `secondary`: 24 px (8m road)
- `tertiary`, `residential`: 18 px (6m road)
- `unclassified`, `pedestrian`: 12 px
- `path`, `cycleway`, `track`: 6 px

### 2.4 Rendering Strategy: Graphics Layer + Render Texture

**Approach: Pre-render to a RenderTexture once at scene create, then treat as
a static background image.**

Do NOT re-draw every frame — that would paint ~6000 polylines each tick.

```
GameScene.create()
    │
    ├─1. Parse OSM → roads[], buildings[]
    │
    ├─2. Create Phaser.GameObjects.Graphics (temporary, off-screen)
    │     Draw all building fills (grey #9a9a9a or tile-coloured)
    │     Draw all road polylines (grey #cccccc)
    │     Draw building outlines (darker grey)
    │
    ├─3. Render to RenderTexture (world-sized: 7566 × 5730)
    │     rt = this.add.renderTexture(0, 0, WORLD_W, WORLD_H)
    │     rt.draw(graphics, 0, 0)
    │     graphics.destroy()   ← free memory
    │
    └─4. RenderTexture becomes permanent background sprite
          camera sees it scrolling under entities
```

**Building footprints** rendered as filled polygons using Graphics.fillPoints().
**Roads** rendered as thick polylines using Graphics.strokePoints() with
lineWidth set per highway type.

This approach:
- Costs ~2–3 seconds load time (one-time)
- Produces a static GPU texture after bake
- Zero per-frame draw cost for the map layer
- Compatible with Phaser's camera system (renderTexture scrolls normally)

### 2.5 Building Collision Baking

Buildings need to block player/enemy movement. Two options:

**Option A — Static Body Tilemap (recommended)**
Convert building polygons to filled 16×16 tile cells in an invisible tilemap
layer. Phaser Arcade Physics supports `this.physics.add.staticGroup()` and
tilemap static bodies natively.

```
buildings[]
    │
    ▼
For each building polygon:
  Find bounding box in world px
  Mark 16×16 tile cells overlapping polygon as "solid"
    (use point-in-polygon test for cells near edges)
    │
    ▼
Create Phaser.Tilemaps.StaticTilemapLayer with solid tiles
this.physics.world.setBounds(0, 0, WORLD_W, WORLD_H)
```

**Option B — Arcade StaticGroup of rectangles** (simpler for Qwen to implement)
For each building, add a single `this.physics.add.staticImage` sized to its
bounding box. Less accurate to polygon shape but correct for most rectangular
downtown buildings. Halifax downtown is mostly rectangular blocks — acceptable
accuracy for v1.

**Recommendation: Option B for v1.** Implement as array of Phaser.Physics.
Arcade.StaticGroup bodies. One rectangle per building AABB. Sufficient for
collision at this game scale.

---

## 3. Entity / Component System

### 3.1 Class Hierarchy

```
Phaser.Physics.Arcade.Sprite
        │
        └── BaseEntity                    (src/entities/BaseEntity.js)
              │  • hp, maxHp
              │  • speed
              │  • takeDamage(amount)
              │  • die()
              │  • update(time, delta)     ← called by scene each frame
              │
              ├── Player                  (src/entities/Player.js)
              │     • inputHandler ref
              │     • currentWeapon
              │     • meleeAttack()
              │     • shoot()
              │     • pickupWeapon(weapon)
              │
              ├── Zombie                  (src/entities/Zombie.js)
              │     • chaseRadius: 300px
              │     • attackRadius: 40px
              │     • state: 'patrol'|'chase'|'attack'
              │     • patrol(): wander random direction, wall-bounce
              │     • chase(): move toward player, Phaser.Math.Angle.Between
              │
              ├── Robot                   (src/entities/Robot.js)
              │     • chaseRadius: 500px
              │     • shootRadius: 350px
              │     • burstCooldown
              │     • shootBurst(): fire 3 projectiles
              │
              └── Alien                   (src/entities/Alien.js)
                    • chaseRadius: 600px
                    • strafeSpeed
                    • teleportCooldown
                    • teleport(): jump to random nearby position
```

### 3.2 Sprite Assets Mapped to Classes

| Entity | Sprite source | Frame key |
|--------|--------------|-----------|
| Player | `spritesheet_characters.png` (Topdown Shooter atlas) | `manBlue_stand.png`, `manBlue_gun.png` |
| Zombie | Same atlas | `zoimbie1_stand.png`, `zoimbie1_gun.png` |
| Robot  | Robot Pack Top view PNGs | `robot_blue.png` (48×48 standalone) |
| Alien  | Alien UFO Pack `shipBlue.png` | standalone PNG, scale 0.5 |

Robot and Alien use standalone PNGs (not atlas frames). Load with
`this.load.image('robot', 'assets/robot_blue.png')` in PreloadScene.

### 3.3 Phaser Group Usage

```js
// In GameScene.create():
this.enemies  = this.physics.add.group();  // dynamic — enemies move
this.bullets  = this.physics.add.group({   // dynamic — projectiles
  classType: Bullet,
  maxSize: 50,
  runChildUpdate: true
});
this.buildings = this.physics.add.staticGroup();  // static — walls
this.weapons   = this.physics.add.staticGroup();  // static — pickups on ground
```

### 3.4 Rotation / Facing

All sprites use `setRotation()` to face movement direction (no walk cycle
animation needed for v1 — the Topdown Shooter sprites are rotated images, not
frame-strip animations). Rotation formula:

```js
const angle = Phaser.Math.Angle.Between(this.x, this.y, targetX, targetY);
this.setRotation(angle + Math.PI / 2);  // +90° because sprites face "up"
```

---

## 4. Collision Detection Architecture

### 4.1 Full Collision Matrix

```
                    │ Player │ Zombie │ Robot │ Alien │ Building │ Bullet(P) │ Bullet(E)
────────────────────┼────────┼────────┼───────┼───────┼──────────┼───────────┼──────────
Player              │   –    │ damage │damage │damage │  block   │     –     │  damage
Zombie              │ damage │   –    │  –    │   –   │  block   │   die     │    –
Robot               │ damage │   –    │  –    │   –   │  block   │   die     │    –
Alien               │ damage │   –    │  –    │   –   │  block   │   die     │    –
Building (static)   │ block  │ block  │ block │ block │    –     │  destroy  │ destroy
```

Bullet(P) = player-fired projectile, Bullet(E) = enemy-fired projectile.

### 4.2 Phaser Arcade Collider Setup

```js
// Player ↔ Buildings: blocked (no pass-through)
this.physics.add.collider(this.player, this.buildings);

// Enemies ↔ Buildings: blocked
this.physics.add.collider(this.enemies, this.buildings);

// Player ↔ Enemies: overlap → damage player
this.physics.add.overlap(this.player, this.enemies, this.onPlayerEnemyOverlap, null, this);

// Player bullets ↔ Enemies: overlap → damage enemy
this.physics.add.overlap(this.bullets, this.enemies, this.onBulletHitEnemy, null, this);

// Enemy bullets ↔ Player: overlap → damage player
this.physics.add.overlap(this.enemyBullets, this.player, this.onEnemyBulletHitPlayer, null, this);

// All bullets ↔ Buildings: overlap → destroy bullet
this.physics.add.overlap(this.bullets, this.buildings, (b) => b.destroy());
this.physics.add.overlap(this.enemyBullets, this.buildings, (b) => b.destroy());

// Player ↔ Weapon pickups: overlap → pickup
this.physics.add.overlap(this.player, this.weapons, this.onWeaponPickup, null, this);
```

### 4.3 OSM Polygon Collision Accuracy

Building bodies use AABB (bounding box) approximation. For downtown Halifax this
is acceptable because:
1. Most buildings are rectangular
2. Player sprite is ~43px; building edge inaccuracy is ±16px — unnoticeable
3. Exact polygon collision via Matter.js would require migrating physics engines
   (high risk for Qwen implementation)

If a building polygon is concave or L-shaped, split into two AABB rectangles
using the polygon's bounding box quadrants.

### 4.4 World Bounds

```js
this.physics.world.setBounds(0, 0, WORLD_W, WORLD_H);
this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);
this.cameras.main.startFollow(this.player, true, 0.1, 0.1);
// Lerp 0.1 for smooth camera lag
```

---

## 5. District System

### 5.1 Approach: Hardcoded Bounding Boxes (Recommended for v1)

Districts are defined as pixel-space bounding rectangles derived from the same
`latLonToXY()` formula. This is deterministic, requires no additional data, and
is trivially testable.

```js
// src/districts/Districts.js
import { latLonToXY } from '../map/CoordTransform.js';

export const DISTRICTS = [
  {
    id: 'downtown',
    name: 'Downtown Halifax',
    unlocked: true,
    bounds: rectFromLatLon(44.6355, -63.5800, 44.6450, -63.5680),
    enemyTypes: ['zombie'],
    spawnRate: 0.5,   // enemies/sec
    maxEnemies: 10,
    killsToUnlock: 0,
  },
  {
    id: 'north_end',
    name: 'North End',
    unlocked: false,
    bounds: rectFromLatLon(44.6390, -63.5960, 44.6452, -63.5800),
    enemyTypes: ['zombie', 'robot'],
    spawnRate: 0.8,
    maxEnemies: 15,
    killsToUnlock: 20,
  },
  {
    id: 'south_end',
    name: 'South End',
    unlocked: false,
    bounds: rectFromLatLon(44.6280, -63.5820, 44.6355, -63.5680),
    enemyTypes: ['robot'],
    spawnRate: 1.0,
    maxEnemies: 20,
    killsToUnlock: 50,
  },
  {
    id: 'waterfront',
    name: 'Waterfront/Dartmouth',
    unlocked: false,
    bounds: rectFromLatLon(44.6300, -63.5996, 44.6420, -63.5820),
    enemyTypes: ['robot', 'alien'],
    spawnRate: 1.5,
    maxEnemies: 25,
    killsToUnlock: 100,
  },
];

function rectFromLatLon(minLat, minLon, maxLat, maxLon) {
  const tl = latLonToXY(maxLat, minLon);
  const br = latLonToXY(minLat, maxLon);
  return new Phaser.Geom.Rectangle(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
}
```

### 5.2 District Manager (src/districts/DistrictManager.js)

```
DistrictManager.update(playerX, playerY, killCount)
    │
    ├─ Find which district rect contains (playerX, playerY)
    │    → set this.currentDistrict
    │
    ├─ Check unlock conditions:
    │    if killCount >= district.killsToUnlock → district.unlocked = true
    │    emit 'districtUnlocked' event
    │
    ├─ If player enters locked district:
    │    push player back (velocity reversal)
    │    show "Clear [previous] first!" UI message
    │
    └─ Update spawner with currentDistrict.enemyTypes + spawnRate
```

### 5.3 Why Not OSM Neighborhood Polygons?

OSM contains `boundary=administrative` relations for Halifax neighborhoods, but:
- They require parsing OSM Relations (more complex than ways)
- The game districts don't need to match exact municipal boundaries
- Bounding box approximation covers the gameplay area accurately enough
- Polygon-in-polygon player detection is O(n) per frame vs. AABB O(1)

---

## 6. File/Folder Structure

```
Halifax/
├── index.html                    ← single entry point, loads Phaser CDN + main.js
├── map.osm                       ← OSM source (read-only, never modified)
├── assets/
│   ├── tiles/
│   │   └── roguelike_city.png    ← copy of Roguelike City Pack tilemap_packed.png
│   ├── sprites/
│   │   ├── characters.png        ← spritesheet_characters.png (Topdown Shooter)
│   │   ├── characters.xml        ← spritesheet_characters.xml
│   │   ├── robot.png             ← robot_blue.png (Robot Pack top view)
│   │   ├── alien.png             ← shipBlue.png (Alien UFO Pack)
│   │   ├── bullet_player.png     ← laserBlue1.png (Alien UFO Pack)
│   │   └── bullet_enemy.png      ← laserRed1.png (Alien UFO Pack)
│   └── audio/
│       ├── shoot.ogg
│       ├── hit.ogg
│       └── die.ogg
└── src/
    ├── main.js                   ← Phaser.Game config, scene registration
    ├── scenes/
    │   ├── BootScene.js
    │   ├── PreloadScene.js
    │   ├── GameScene.js          ← orchestrator: create/update, adds all systems
    │   └── UIScene.js
    ├── map/
    │   ├── CoordTransform.js     ← latLonToXY(), BOUNDS, WORLD_W, WORLD_H
    │   ├── OsmParser.js          ← parseOsm(xmlString) → { roads, buildings }
    │   └── MapRenderer.js        ← renderToTexture(scene, roads, buildings) → rt
    ├── entities/
    │   ├── BaseEntity.js
    │   ├── Player.js
    │   ├── Zombie.js
    │   ├── Robot.js
    │   ├── Alien.js
    │   └── Bullet.js
    ├── systems/
    │   ├── InputHandler.js       ← WASD + mouse angle tracking
    │   ├── SpawnSystem.js        ← district-aware enemy spawner
    │   ├── CollisionSetup.js     ← all physics.add.collider/overlap calls
    │   └── CombatSystem.js       ← damage, knockback, death, loot drop
    ├── districts/
    │   ├── Districts.js          ← DISTRICTS[] constant array
    │   └── DistrictManager.js    ← update(), unlock logic, spawner bridge
    └── ui/
        ├── HealthBar.js
        ├── WeaponDisplay.js
        └── DistrictBanner.js
```

### Module Dependency Graph

```
main.js
  └─ GameScene ──────────────────────────────────────────┐
       ├─ PreloadScene (loads map.osm text)               │
       ├─ OsmParser ◄─ CoordTransform                     │
       ├─ MapRenderer ◄─ OsmParser                        │
       ├─ CollisionSetup ◄─ (Player, enemies, buildings)  │
       ├─ SpawnSystem ◄─ DistrictManager ◄─ Districts     │
       ├─ CombatSystem ◄─ BaseEntity subclasses           │
       └─ InputHandler                                    │
  └─ UIScene ◄──────────────────────────────── registry ──┘
       ├─ HealthBar
       ├─ WeaponDisplay
       └─ DistrictBanner
```

---

## 7. Build Order (Implementation Sequence)

Each phase is fully implementable by Qwen without decisions deferred to later
phases. Each phase lists its hard prerequisites.

```
Phase 1 — Scaffold & Asset Pipeline
  Prereqs: none
  Files: index.html, src/main.js, src/scenes/BootScene.js,
         src/scenes/PreloadScene.js, assets/ (copy asset files)
  Deliverable: Phaser boots, shows loading bar, assets load, blank green world

Phase 2 — Coordinate Transform & OSM Parse
  Prereqs: Phase 1 (map.osm loaded as text cache)
  Files: src/map/CoordTransform.js, src/map/OsmParser.js
  Deliverable: parseOsm() returns roads[] and buildings[], logged to console

Phase 3 — Map Render
  Prereqs: Phase 2
  Files: src/map/MapRenderer.js, GameScene.create() partial
  Deliverable: Halifax street grid visible as grey polygons on world canvas;
               camera can be dragged to see full extent

Phase 4 — Player Entity & Camera
  Prereqs: Phase 3
  Files: src/entities/BaseEntity.js, src/entities/Player.js,
         src/systems/InputHandler.js, GameScene.create() + update()
  Deliverable: player sprite moves with WASD, camera follows, sprite rotates
               to face mouse

Phase 5 — Building Collision
  Prereqs: Phase 3, Phase 4
  Files: src/systems/CollisionSetup.js (building bodies only)
  Deliverable: player cannot walk through buildings

Phase 6 — Combat (Melee + Ranged)
  Prereqs: Phase 4
  Files: src/entities/Bullet.js, src/systems/CombatSystem.js,
         Player.meleeAttack(), Player.shoot()
  Deliverable: player fires bullets on click, melee on E key

Phase 7 — Enemy Entities
  Prereqs: Phase 4, Phase 5, Phase 6
  Files: src/entities/Zombie.js, src/entities/Robot.js, src/entities/Alien.js
  Deliverable: all three enemy types spawn, chase player, take damage and die;
               enemies blocked by buildings

Phase 8 — District System & Spawner
  Prereqs: Phase 7
  Files: src/districts/Districts.js, src/districts/DistrictManager.js,
         src/systems/SpawnSystem.js
  Deliverable: enemies spawn in active district; district unlocks on kill count;
               locked district blocks player entry

Phase 9 — HUD & UI Scene
  Prereqs: Phase 6, Phase 8
  Files: src/scenes/UIScene.js, src/ui/HealthBar.js,
         src/ui/WeaponDisplay.js, src/ui/DistrictBanner.js
  Deliverable: HP bar updates on damage; district name shows on entry;
               weapon name/ammo displayed

Phase 10 — Polish & Audio
  Prereqs: all above
  Files: hit flash (tween alpha), audio calls in CombatSystem,
         weapon pickup mechanic (enemies drop weapon on die)
  Deliverable: game is playable end-to-end
```

---

## 8. Key Technical Decisions (Resolved)

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Framework | Phaser 3 (CDN) | Camera follow, Arcade Physics, atlas loader — all needed. Sweet-defender used Three.js but Halifax's top-down tile rendering is Phaser's domain. |
| OSM render | Pre-bake to RenderTexture | 6000 polylines at 60fps = 360K draw calls/sec. One bake at load time = zero per-frame cost. |
| Coordinate scale | 3 px/m → 7566×5730 | Character sprites ~43px ≈ 14m — arcade-scale, not realistic. Roads 18–24px wide — clearly visible. Canvas fits in GPU memory. |
| Building collision | AABB per building, Arcade Static | Halifax downtown buildings are mostly rectangular. Avoids Matter.js migration complexity. |
| Districts | Bounding boxes | O(1) lookup, no OSM relations parsing, good enough coverage. |
| Tile size | 16×16 (Roguelike City Pack) | Pack's native tile size; 16px tiles at 3px/m represent ~5m blocks — appropriate. |
| Physics engine | Arcade (not Matter) | No rotation physics needed. Arcade is ~5× faster and Qwen implements it reliably. |
| UI isolation | Separate UIScene | Fixed camera without scroll-factor overrides on all HUD objects. |
| Entity system | Class inheritance (no ECS) | ECS adds abstraction overhead; with only 4 entity types, a 3-level class hierarchy is simpler for code generation. |

---

## 9. Performance Budget

World size 7566×5730 at 60fps. Key budgets:

| Resource | Limit | Strategy |
|----------|-------|----------|
| Active enemies | ≤ 25 | Spawn cap per district |
| Active bullets | ≤ 50 (pool) | Group maxSize + recycle |
| Physics bodies | ≤ 4000 | Buildings as static AABB, not polygon |
| RenderTexture (map) | 7566×5730 RGBA = ~173MB GPU | Acceptable on modern GPU; use `NEAREST` filtering |
| OSM parse time | < 3s target | DOMParser on 14MB XML; show progress bar |

OSM parse time note: DOMParser in Chrome on a 14MB file typically takes 0.5–2s
on desktop. If it exceeds 3s, move parse to a Web Worker and post result back
to PreloadScene via `worker.onmessage`. Plan for this as a Phase 2 optional
fallback — default to main-thread parse first.

---

## 10. Asset Path Reference (Concrete for Qwen)

All paths relative to project root after copying from `~/game_assets/`:

| Asset key (Phaser) | Source path | Dest in assets/ |
|-------------------|-------------|-----------------|
| `'tiles'` | `2D assets/Roguelike City Pack/Tilemap/tilemap_packed.png` | `assets/tiles/roguelike_city.png` |
| `'characters'` atlas | `2D assets/Topdown Shooter/Spritesheet/spritesheet_characters.png` | `assets/sprites/characters.png` |
| `'characters'` XML | `2D assets/Topdown Shooter/Spritesheet/spritesheet_characters.xml` | `assets/sprites/characters.xml` |
| `'robot'` | `2D assets/Robot Pack/PNG/Top view/robot_blue.png` | `assets/sprites/robot.png` |
| `'alien'` | `2D assets/Alien UFO Pack/PNG/shipBlue.png` | `assets/sprites/alien.png` |
| `'bullet_player'` | `2D assets/Alien UFO Pack/PNG/laserBlue1.png` | `assets/sprites/bullet_player.png` |
| `'bullet_enemy'` | `2D assets/Alien UFO Pack/PNG/laserRed1.png` | `assets/sprites/bullet_enemy.png` |

Frame keys from atlas XML (used as `this.add.sprite(x, y, 'characters', frameName)`):
- Player stand: `manBlue_stand.png`
- Player gun: `manBlue_gun.png`
- Zombie stand: `zoimbie1_stand.png`
- Zombie gun: `zoimbie1_gun.png`

Sprite frame dimensions (from XML inspection): ~33–54 px wide × 43 px tall.
Set all entity `body.setSize(30, 30)` for consistent hitbox regardless of frame.
