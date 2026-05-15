# Phase 1: Scaffold & Asset Pipeline - Research

**Researched:** 2026-05-15
**Domain:** Phaser 3.90.0 project bootstrap, ES6 modules without bundler, asset pipeline
**Confidence:** HIGH

---

## Summary

Phase 1 creates the complete project scaffold that every subsequent phase builds on. There
are no code unknowns here — the prior research sessions already resolved the full stack. This
phase is primarily an execution task: create the correct file/folder structure, copy assets
to `src/assets/`, write the minimal scene chain (Boot → Preload → World), and verify the
game boots without errors.

The locked decisions constrain all choices. Phaser 3.90.0 via exact CDN URL is required.
All assets must be copied from `~/game_assets/` to `src/assets/` subdirectories. All
`anims.create()` calls must be guarded from day one. The world size is fixed at
7566 × 5730 px.

The one meaningful design decision for this phase is the src/ folder layout — the structure
established here will be imported by all future phases. The recommended layout is documented
in the Architecture Patterns section below.

**Primary recommendation:** Create a four-scene Phaser 3 shell (Boot, Preload, World, UI)
where PreloadScene shows a progress-event loading bar while loading all game assets via a
global asset manifest; WorldScene shows a blank green/black world bounded to 7566 × 5730 px.

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| INFRA-01 | Single `index.html` entry point; all game code in `src/` as ES6 modules; Phaser 3.90.0 loaded from CDN | CDN URL verified live (HTTP 200, 1,196,122 bytes). ES6 module MIME-type constraint documented in pitfalls. |
| INFRA-02 | All assets loaded from `src/assets/`; no runtime paths pointing to `~/game_assets/` | Asset source paths verified on disk. Copy list documented in Standard Stack section. |
| INFRA-03 | All `anims.create()` calls guarded with `if (!this.anims.exists(key))` | Pattern documented. Phase 1 has no animation calls but guard pattern must be established as the convention. |
</phase_requirements>

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Game bootstrap & config | Browser (Phaser main.js) | — | Phaser.Game config is the entry point; no server needed |
| Loading bar progress | Browser (PreloadScene) | — | Phaser's `load.on('progress')` event drives the bar client-side |
| Asset serving | Static file server (dev only) | — | ES6 modules require HTTP — `file://` protocol blocks module loading |
| Asset storage | `src/assets/` (local files) | — | All assets must be under the project root, served by the dev server |
| Scene orchestration | Browser (Phaser Scene Manager) | — | Boot → Preload → World is a Phaser scene chain |
| World bounds / camera | Browser (Phaser Cameras.Main) | — | `setBounds(0, 0, 7566, 5730)` constrains the world camera |

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Phaser 3 | 3.90.0 (pinned) | Game framework — scenes, physics, assets, camera, input | Locked decision; Qwen training data covers this version |

**CDN URL (verified HTTP 200, 1,196,122 bytes):**
```html
<script src="https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.min.js"></script>
```
[VERIFIED: HTTP 200 from cdn.jsdelivr.net as of 2026-05-15]

### Dev Server

| Tool | Purpose | Command |
|------|---------|---------|
| Python 3 http.server | Serve ES6 modules locally; avoids MIME-type block on `file://` | `python3 -m http.server 8080` |

Python 3.10.12 is present on this machine. [VERIFIED: `which python3`]

No bundler (webpack, vite, rollup) is used. All source is vanilla ES6 modules loaded via
`<script type="module">`.

### Supporting Assets (Phase 1 copies only)

The full asset copy list for all phases is documented in INFRA-02. Phase 1 only needs to
copy assets that will be **referenced in code** by Phase 1 (PreloadScene loads them all,
but WorldScene only uses the atlas for the player stand frame in Phase 4 onwards). The
pragmatic approach is to copy all game assets at Phase 1 so future phases never need to
revisit the asset pipeline.

**Assets to copy from `~/game_assets/` to `src/assets/`:**

| Source path (verified on disk) | Destination under `src/assets/` | Asset key |
|--------------------------------|----------------------------------|-----------|
| `2D assets/Topdown Shooter/Spritesheet/spritesheet_characters.png` | `topdown/spritesheet_characters.png` | `topdown` (PNG) |
| `2D assets/Topdown Shooter/Spritesheet/spritesheet_characters.xml` | `topdown/spritesheet_characters.xml` | `topdown` (XML) |
| `2D assets/Alien UFO Pack/Spritesheets/spritesheet_lasers.png` | `alien/spritesheet_lasers.png` | `lasers` (PNG) |
| `2D assets/Alien UFO Pack/Spritesheets/spritesheet_lasers.xml` | `alien/spritesheet_lasers.xml` | `lasers` (XML) |
| `2D assets/Robot Pack/PNG/Top view/robot_blue.png` | `robots/robot_blue.png` | `robot_blue` |
| `2D assets/Robot Pack/PNG/Top view/robot_green.png` | `robots/robot_green.png` | `robot_green` |
| `Audio/Sci-Fi Sounds/Audio/laserLarge_000.ogg` | `audio/laser_fire.ogg` | `laser_fire` |
| `Audio/Impact Sounds/Audio/impactGeneric_light_000.ogg` | `audio/melee_hit.ogg` | `melee_hit` |

[VERIFIED: all source paths confirmed via `ls` on this machine]

**Note on laserBlue1.png:** REQUIREMENTS.md RANG-02 references `laserBlue1.png` from Alien
UFO Pack. This file exists at `2D assets/Alien UFO Pack/PNG/laserBlue1.png` as a standalone
PNG (64×32 px approximately). It is NOT in the spritesheets folder. Copy it separately:

| Source | Destination | Use |
|--------|-------------|-----|
| `2D assets/Alien UFO Pack/PNG/laserBlue1.png` | `alien/laserBlue1.png` | Projectile sprite (Phase 5) |

[VERIFIED: file exists at that path]

---

## Architecture Patterns

### System Architecture Diagram

```
index.html (entry point)
    │
    ├── <script src="phaser@3.90.0/dist/phaser.min.js">  (CDN, global Phaser)
    └── <script type="module" src="src/main.js">
                │
                │  new Phaser.Game(config)
                ▼
        ┌─────────────────────────────────────────────┐
        │  BootScene (src/scenes/BootScene.js)         │
        │  • Minimal preload: loading bar BG asset     │
        │  • create(): start('Preload')                │
        └────────────────────┬────────────────────────┘
                             │ this.scene.start('Preload')
                             ▼
        ┌─────────────────────────────────────────────┐
        │  PreloadScene (src/scenes/PreloadScene.js)   │
        │  PRELOAD: draws progress bar UI              │
        │  load.on('progress', cb) → bar fill          │
        │  Loads: atlas PNG+XML, robot PNGs, audio OGG │
        │  CREATE: this.scene.start('World')           │
        └────────────────────┬────────────────────────┘
                             │
              ┌──────────────┴─────────────────┐
              │ (parallel launch, Phase 7)       │
              ▼                                  ▼
  ┌──────────────────────┐         ┌──────────────────────────┐
  │ WorldScene           │         │ UIScene (Phase 7 only)   │
  │ (src/scenes/World..) │         │ Fixed camera, HUD objects│
  │ • Green background   │         │ Reads registry           │
  │ • Camera setBounds   │         └──────────────────────────┘
  │   (0,0,7566,5730)    │
  │ • No console errors  │
  └──────────────────────┘
```

**Data flow through PreloadScene progress bar:**
```
Phaser Loader queue fills with load.atlas() / load.image() / load.audio() calls
    → Loader starts (load.start() implicit)
    → Each file completes: 'progress' event fires with value 0.0→1.0
    → Progress callback: barFill.scaleX = value
    → 'complete' event: this.scene.start('World')
```

### Recommended Project Structure

```
Halifax/
├── index.html               # Entry point — Phaser CDN + module script tag
├── .planning/               # Planning artifacts (not served)
├── src/
│   ├── main.js              # new Phaser.Game(config) — imports all scenes
│   ├── constants.js         # WORLD_W, WORLD_H, BOUNDS — single source of truth
│   ├── scenes/
│   │   ├── BootScene.js     # Boot: minimal load → start Preload
│   │   ├── PreloadScene.js  # Preload: progress bar + all asset loads
│   │   ├── WorldScene.js    # World: green bg, camera bounds (Phase 1 stub)
│   │   └── UIScene.js       # UI: parallel scene shell (Phase 7 stub)
│   ├── map/                 # Phase 2+: OsmParser.js, CoordTransform.js
│   ├── entities/            # Phase 4+: Player.js, BaseEntity.js, etc.
│   ├── combat/              # Phase 5+: MeleeSystem.js, ProjectilePool.js
│   ├── ui/                  # Phase 7+: HealthBar.js, KillCounter.js
│   └── assets/
│       ├── topdown/         # spritesheet_characters.png + .xml
│       ├── alien/           # spritesheet_lasers.png + .xml, laserBlue1.png
│       ├── robots/          # robot_blue.png, robot_green.png, etc.
│       └── audio/           # laser_fire.ogg, melee_hit.ogg
```

### Pattern 1: Phaser Game Config (main.js)

```javascript
// Source: prior architecture research (ARCHITECTURE.md) + Phaser 3 docs
import BootScene from './scenes/BootScene.js';
import PreloadScene from './scenes/PreloadScene.js';
import WorldScene from './scenes/WorldScene.js';
import UIScene from './scenes/UIScene.js';

const config = {
  type: Phaser.AUTO,
  width: window.innerWidth,
  height: window.innerHeight,
  backgroundColor: '#1a1a2e',
  physics: {
    default: 'arcade',
    arcade: { gravity: { y: 0 }, debug: false }
  },
  scene: [BootScene, PreloadScene, WorldScene, UIScene]
};

new Phaser.Game(config);
```

### Pattern 2: Loading Bar (PreloadScene)

```javascript
// Source: Phaser 3 loader events — established community pattern
// [ASSUMED] Phaser.Loader.Events.PROGRESS fires with value 0.0..1.0

class PreloadScene extends Phaser.Scene {
  constructor() { super({ key: 'Preload' }); }

  preload() {
    // Draw loading bar background
    const barBg = this.add.rectangle(
      this.scale.width / 2, this.scale.height / 2,
      400, 20, 0x333333
    );
    const barFill = this.add.rectangle(
      this.scale.width / 2 - 200, this.scale.height / 2,
      0, 20, 0x00ff88
    ).setOrigin(0, 0.5);

    // Wire up progress event
    this.load.on('progress', (value) => {
      barFill.width = 400 * value;
    });

    // Load all game assets
    this.load.atlas(
      'topdown',
      'src/assets/topdown/spritesheet_characters.png',
      'src/assets/topdown/spritesheet_characters.xml'
    );
    this.load.atlas(
      'lasers',
      'src/assets/alien/spritesheet_lasers.png',
      'src/assets/alien/spritesheet_lasers.xml'
    );
    this.load.image('laserBlue1', 'src/assets/alien/laserBlue1.png');
    this.load.image('robot_blue', 'src/assets/robots/robot_blue.png');
    this.load.image('robot_green', 'src/assets/robots/robot_green.png');
    this.load.audio('laser_fire', 'src/assets/audio/laser_fire.ogg');
    this.load.audio('melee_hit', 'src/assets/audio/melee_hit.ogg');
  }

  create() {
    this.scene.start('World');
  }
}
```

### Pattern 3: Atlas Load (load.atlas with explicit PNG path)

```javascript
// [VERIFIED: spritesheet_characters.xml imagePath="sprites.png" — does NOT match PNG filename]
// Phaser ignores the XML imagePath attribute when the PNG path is explicitly passed.
// Always pass both paths explicitly.
this.load.atlas(
  'topdown',                                           // cache key
  'src/assets/topdown/spritesheet_characters.png',    // PNG path (explicit — REQUIRED)
  'src/assets/topdown/spritesheet_characters.xml'     // XML descriptor
);

// Alien UFO laser atlas — XML imagePath="sheet.png" — does NOT match filename
this.load.atlas(
  'lasers',
  'src/assets/alien/spritesheet_lasers.png',
  'src/assets/alien/spritesheet_lasers.xml'
);
```

### Pattern 4: WorldScene Stub (Phase 1 deliverable)

```javascript
// WorldScene.js — Phase 1 stub; green world with camera bounds
class WorldScene extends Phaser.Scene {
  constructor() { super({ key: 'World' }); }

  create() {
    const WORLD_W = 7566;
    const WORLD_H = 5730;

    // Solid green background as world fill
    this.add.rectangle(0, 0, WORLD_W, WORLD_H, 0x2d5a27).setOrigin(0, 0);

    // Camera follows the world
    this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);
    // Center camera on world (no player yet)
    this.cameras.main.centerOn(WORLD_W / 2, WORLD_H / 2);
  }
}
```

### Pattern 5: Animation Guard (INFRA-03 — required everywhere)

```javascript
// ALL anims.create() calls throughout the codebase MUST use this guard:
if (!this.anims.exists('player-idle')) {
  this.anims.create({
    key: 'player-idle',
    frames: [{ key: 'topdown', frame: 'manBlue_stand.png' }],
    repeat: -1
  });
}
// Reason: Phaser animation manager is global — scene restart re-runs create()
// but anims already registered from the first run. Without guard: error on restart.
```

### Pattern 6: index.html Structure

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Halifax</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { background: #000; overflow: hidden; }
    canvas { display: block; }
  </style>
</head>
<body>
  <!-- Phaser 3.90.0 — EXACT version, never @latest -->
  <script src="https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.min.js"></script>
  <!-- ES6 module entry point -->
  <script type="module" src="src/main.js"></script>
</body>
</html>
```

### Anti-Patterns to Avoid

- **`@latest` in CDN URL:** Resolves to Phaser 4 as of 2026-05. Must use `@3.90.0`.
  [VERIFIED: CDN serves Phaser correctly at pinned version]
- **Opening index.html as `file://`:** ES6 modules (`type="module"`) are blocked by
  CORS policy on `file://` protocol in all modern browsers. A local HTTP server is
  mandatory. Use `python3 -m http.server 8080`.
- **Calling `load.atlas()` without the explicit PNG path:** The XML's `imagePath`
  attribute in both the Topdown Shooter and Alien UFO atlases does NOT match the actual
  PNG filename. Phaser ignores the XML `imagePath` when you supply the PNG path
  explicitly — but if you attempt to derive the PNG path from the XML, you get a 404.
  [VERIFIED: `imagePath="sprites.png"` in characters XML, actual file is
  `spritesheet_characters.png`]
- **`anims.create()` without `if (!this.anims.exists(key))`:** Every animation
  registration must be guarded. This is a locked project decision (INFRA-03).
- **Initializing managers in `constructor()`:** Phaser scene systems (`this.add`,
  `this.physics`, `this.cameras`) are not available in the constructor. All scene
  initialization belongs in `create()`.
- **Using `load.spritesheet()` for XML atlas files:** The Topdown Shooter and Alien UFO
  spritesheets use non-uniform frame sizes and XML descriptors. `load.spritesheet()`
  applies a fixed grid and will produce wrong frame slicing. Use `load.atlas()`.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Progress bar | Custom XHR progress tracking | `this.load.on('progress', cb)` | Phaser's loader tracks all queued assets automatically |
| Asset caching | Custom cache layer | Phaser texture cache (global, key-based) | Phaser deduplicates loads by key; second `load.atlas()` with same key is silently ignored |
| Camera scrolling / bounds | Manual camera offset math | `camera.setBounds()` + `camera.startFollow()` | Phaser camera system handles all clamping and lerp |
| Scene-to-scene state | Custom event bus or global variable | `this.registry.set(key, val)` | Registry is shared across scenes; UIScene can listen with `registry.events.on('changedata-X')` |
| Local dev server | Nginx/Apache config | `python3 -m http.server 8080` | Zero config, no install, serves MIME types correctly including `application/javascript` for `.js` |

---

## Common Pitfalls

### Pitfall 1: `file://` Protocol Blocks ES6 Modules

**What goes wrong:** Opening `index.html` by double-clicking it loads the page but
`<script type="module">` is blocked by the browser's CORS policy. The console shows:
`Cross-origin request blocked: The Same Origin Policy disallows reading the remote
resource at file:///... (Reason: CORS request not http)`.

**Why it happens:** ES6 `import` statements make sub-requests that browsers treat as
cross-origin when on the `file://` scheme.

**How to avoid:** Always start the game with a local HTTP server:
```bash
cd /home/charles/Qwen_games/Halifax && python3 -m http.server 8080
# Then open: http://localhost:8080
```

**Warning signs:** Blank page, CORS error in console, no Phaser initialization logs.

### Pitfall 2: Atlas PNG Path Mismatch

**What goes wrong:** 404 error for `sprites.png` or `sheet.png` when loading the
Topdown Shooter or Alien UFO atlas.

**Why it happens:** Both XML files contain `imagePath="sprites.png"` or
`imagePath="sheet.png"` (the name used by ShoeBox when the atlas was created).
If any code attempts to derive the PNG filename from the XML `imagePath` attribute,
it loads the wrong file.

**How to avoid:** Always pass the explicit PNG path as the second argument to
`this.load.atlas()`. Phaser completely ignores the XML's `imagePath` attribute when
you do this. The PNG and XML paths must both be correct absolute-from-root paths.

**Warning signs:** `GET src/assets/topdown/sprites.png 404` in the network tab.

### Pitfall 3: `anims.create()` Error on Scene Restart

**What goes wrong:** When the player dies and the WorldScene restarts, `create()` is
called again. Any `anims.create({ key: 'zombie-walk', ... })` throws a warning
(or in strict mode, an error) because the animation key already exists in the global
animation manager.

**Why it happens:** Phaser's animation manager (`this.anims`) survives scene restarts —
it is not reset when a scene stops and restarts. This is by design: animations are
defined once and reused.

**How to avoid:** Wrap every `anims.create()` call:
```javascript
if (!this.anims.exists('zombie-walk')) {
  this.anims.create({ key: 'zombie-walk', ... });
}
```
Phase 1 establishes this as a hard convention. No `anims.create()` may be written
without the guard.

**Warning signs:** Console warning `Animation with key "X" already exists`.

### Pitfall 4: Asset Path Includes `~/game_assets/`

**What goes wrong:** A `load.atlas()` or `load.image()` call references
`/home/charles/game_assets/...` which is a filesystem path, not a URL. The browser
cannot fetch it.

**Why it happens:** Qwen will generate asset load paths relative to the source files
it has seen, which were in `~/game_assets/`.

**How to avoid:** Copy all assets to `src/assets/` before writing any scene code.
Every asset reference in scene code must be a relative URL starting with
`src/assets/`. Verify zero references to `game_assets` with:
```bash
grep -r "game_assets" src/
```

**Warning signs:** `GET /home/charles/game_assets/... 404` in network tab.

### Pitfall 5: World Constant Duplication

**What goes wrong:** `WORLD_W = 7566` and `WORLD_H = 5730` are copy-pasted into
multiple scene files. A future phase changes one copy and the camera bounds, physics
bodies, and coordinate transforms become inconsistent.

**Why it happens:** LLMs inline constants rather than importing them.

**How to avoid:** Define all world constants once in `src/constants.js` and import
them in every scene:
```javascript
// src/constants.js
export const WORLD_W = 7566;
export const WORLD_H = 5730;
export const BOUNDS = {
  minLat:  44.6280200, maxLat:  44.6451800,
  minLon: -63.5995100, maxLon: -63.5676700,
};
```

### Pitfall 6: Zombie Frame Name Typo

**What goes wrong:** Using `zombie1_stand.png` (correct English spelling) as a frame
key when the XML uses `zoimbie1_stand.png` (the typo in the Kenney asset).

**Why it happens:** Qwen will spell it correctly. The actual XML has a typo.

**How to avoid:** The correct frame names for zombie 1 (verified against the XML) are:
- `zoimbie1_stand.png` (NOT `zombie1_stand.png`)
- `zoimbie1_gun.png`
- `zoimbie1_hold.png`
- `zoimbie1_machine.png`
- `zoimbie1_reload.png`
- `zoimbie1_silencer.png`

Zombie 2 (correctly spelled): `zombie2_stand.png`, `zombie2_gun.png`, etc.

[VERIFIED: confirmed by `grep zoimbie` on the actual XML file]

---

## Code Examples

### Complete PreloadScene with Progress Bar

```javascript
// Source: ARCHITECTURE.md + Phaser 3 loader event docs [ASSUMED: event name 'progress']
export default class PreloadScene extends Phaser.Scene {
  constructor() {
    super({ key: 'Preload' });
  }

  preload() {
    const cx = this.scale.width / 2;
    const cy = this.scale.height / 2;

    // Background bar
    this.add.rectangle(cx, cy, 402, 22, 0x000000);
    this.add.rectangle(cx, cy, 400, 20, 0x222222);

    // Fill bar (origin left-center)
    const fill = this.add.rectangle(cx - 200, cy, 0, 20, 0x00cc66).setOrigin(0, 0.5);

    // Label
    this.add.text(cx, cy + 24, 'Loading...', {
      font: '14px monospace', fill: '#aaaaaa'
    }).setOrigin(0.5, 0);

    // Progress events
    this.load.on('progress', (value) => {
      fill.width = 400 * value;
    });
    this.load.on('complete', () => {
      fill.width = 400;
    });

    // ── Asset loads ──────────────────────────────────────────
    // Character atlas (player + all enemy types except Robot)
    this.load.atlas(
      'topdown',
      'src/assets/topdown/spritesheet_characters.png',
      'src/assets/topdown/spritesheet_characters.xml'
    );

    // Alien UFO laser projectile atlas
    this.load.atlas(
      'lasers',
      'src/assets/alien/spritesheet_lasers.png',
      'src/assets/alien/spritesheet_lasers.xml'
    );

    // Standalone laser sprite for player projectile (Phase 5)
    this.load.image('laserBlue1', 'src/assets/alien/laserBlue1.png');

    // Robot images (individual PNGs — no atlas exists)
    this.load.image('robot_blue', 'src/assets/robots/robot_blue.png');
    this.load.image('robot_green', 'src/assets/robots/robot_green.png');

    // Audio
    this.load.audio('laser_fire', 'src/assets/audio/laser_fire.ogg');
    this.load.audio('melee_hit',  'src/assets/audio/melee_hit.ogg');
  }

  create() {
    this.scene.start('World');
  }
}
```

### constants.js

```javascript
// src/constants.js — single source of truth for world geometry
export const WORLD_W = 7566;   // px (7566 = 2522m × 3px/m)
export const WORLD_H = 5730;   // px (5730 = 1910m × 3px/m)
export const SCALE   = 3;      // px per metre

export const BOUNDS = {
  minLat:  44.6280200,
  maxLat:  44.6451800,
  minLon: -63.5995100,
  maxLon: -63.5676700,
};
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `phaser@latest` in CDN | Pinned `phaser@3.90.0` | 2026 (Phaser 4 released) | `@latest` now resolves to Phaser 4, which has breaking changes from Phaser 3 |
| JS bundlers (webpack) | `<script type="module">` | 2020+ | Modern browsers support ES6 modules natively; no build step needed for dev |

**Deprecated/outdated:**
- `phaser@latest` CDN URL: Points to Phaser 4 as of 2026-05. Never use for this project.
- `load.multiatlas()`: Phaser 3.90 supports it but Kenney assets use single-atlas format.
  Unnecessary complexity.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Phaser `load.on('progress', cb)` event name is `'progress'` (not `Phaser.Loader.Events.PROGRESS`) | Code Examples | Bar won't update; easily fixed by checking Phaser 3 loader event constants |
| A2 | `laserBlue1.png` from Alien UFO Pack is ~64×32 px | Standard Stack | Actual size unknown; sprite will render but may be wrong aspect ratio. Acceptable for Phase 1 (asset is just copied, not rendered in Phase 1) |

---

## Open Questions (RESOLVED)

1. **WorldScene background color:** What exact color should the "blank world" be in Phase 1?
   - What we know: ROADMAP says "blank green/black world scene"; config has `backgroundColor: '#2d5a27'` (grass green)
   - What's unclear: The success criterion says "green/black" — probably green ground fill with black void at camera edges if camera goes out of bounds
   - Recommendation: Use green rectangle fill (`0x2d5a27`) sized to WORLD_W × WORLD_H. Camera bounds prevent viewing outside it, so no black void should appear.
   - **RESOLVED:** Use `0x2d5a27` green rectangle fill sized to WORLD_W × WORLD_H. `camera.setBounds()` prevents viewing beyond world edges, so no black void appears.

2. **UIScene in Phase 1:** The scene is in the `scene:[]` array in config but does nothing in Phase 1.
   - What we know: UIScene is needed for Phase 7 and must be parallel to WorldScene
   - What's unclear: Should Phase 1 create the UIScene shell now or wait?
   - Recommendation: Create a minimal UIScene stub now (empty `create()`) so it's in the scene registry. This costs nothing and avoids a Phase 7 "add UIScene to config" task.
   - **RESOLVED:** Create empty UIScene stub in Phase 1 with `create() {}` body. Added to the `scene:[]` array in main.js Phaser.Game config so it is registered from the start.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Python 3 | Local dev server for ES6 modules | Yes | 3.10.12 | `npx serve` or `npx http-server` |
| Phaser 3.90.0 (CDN) | Game framework | Yes | 3.90.0 (HTTP 200) | Bundle locally if CDN unavailable |
| `~/game_assets/` | Asset copy source | Yes (verified paths) | — | — |
| Node / npx | Alternative dev server | Yes | npx 11.12.1 | Python is preferred (no install) |

[VERIFIED: all tools confirmed via `which` and `--version` commands]

**No blocking missing dependencies.**

---

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | None (browser game — manual visual verification) |
| Config file | None |
| Quick run command | Open `http://localhost:8080` in browser |
| Full suite command | Visual checklist against Phase 1 success criteria |

Phase 1 has no unit-testable logic (it is pure scaffold + asset wiring). All validation
is browser-visual.

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| INFRA-01 | index.html opens; loading bar shows; World scene starts; no console errors | Manual visual | Open `http://localhost:8080` | Wave 0 creates these |
| INFRA-01 | Phaser CDN URL in index.html is exactly `3.90.0` | Manual grep | `grep "phaser@3.90.0" index.html` | Wave 0 creates index.html |
| INFRA-02 | All asset load paths use `src/assets/`; no `game_assets` references | Automated grep | `grep -r "game_assets" src/ \|\| echo "PASS"` | Wave 0 creates src/ |
| INFRA-03 | All `anims.create()` calls have `anims.exists()` guard | Automated grep | `grep -n "anims.create" src/ -r \| grep -v "anims.exists"` (should return empty) | Wave 0 creates scenes |

### Sampling Rate

- **Per task commit:** Open browser, check console for errors
- **Per wave merge:** Run all grep checks + full visual test in browser
- **Phase gate:** All 4 success criteria confirmed before `/gsd-verify-work`

### Wave 0 Gaps

- [ ] `src/main.js` — game entry point
- [ ] `src/constants.js` — WORLD_W, WORLD_H, BOUNDS
- [ ] `src/scenes/BootScene.js`
- [ ] `src/scenes/PreloadScene.js`
- [ ] `src/scenes/WorldScene.js`
- [ ] `src/scenes/UIScene.js` (stub)
- [ ] `index.html`
- [ ] `src/assets/` directory with all copied asset files

---

## Security Domain

> `security_enforcement` not explicitly set to false in config.json. Included as required.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | No | Static browser game — no auth |
| V3 Session Management | No | No sessions |
| V4 Access Control | No | No protected resources |
| V5 Input Validation | Minimal | No user-input processing in Phase 1 |
| V6 Cryptography | No | No secrets |

### Known Threat Patterns for Static Browser Game (Phase 1)

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| CDN compromise (Phaser served from CDN) | Tampering | Pin exact version (`3.90.0`) — reduces window of attack vs `@latest` |
| Path traversal in asset URLs | Information Disclosure | All assets served from `src/assets/` under project root; no dynamic path construction |

Phase 1 has no server-side code and no user data. Security surface is minimal.

---

## Sources

### Primary (HIGH confidence)

- Prior research files: `.planning/research/ARCHITECTURE.md`, `STACK.md`, `PITFALLS.md`
  — all generated from direct inspection of project files on disk
- Verified on disk: `~/game_assets/2D assets/Topdown Shooter/Spritesheet/spritesheet_characters.xml`
  — confirmed `imagePath="sprites.png"` mismatch and all zombie frame names
- Verified on disk: `~/game_assets/2D assets/Alien UFO Pack/Spritesheets/spritesheet_lasers.xml`
  — confirmed `imagePath="sheet.png"` mismatch
- Verified live: `https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.min.js` — HTTP 200,
  1,196,122 bytes (2026-05-15)
- Verified on machine: `python3 --version` = 3.10.12; `npx --version` = 11.12.1

### Secondary (MEDIUM confidence)

- Phaser 3.90.0 loader progress event name `'progress'` — standard community pattern,
  not directly re-verified against source in this session

### Tertiary (LOW confidence)

- `laserBlue1.png` dimensions — not measured, assumed typical Kenney laser sprite size

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — CDN verified live, assets verified on disk
- Architecture: HIGH — based on ARCHITECTURE.md which was researched against actual project files
- Pitfalls: HIGH — PITFALLS.md verified all key issues against actual XML files on disk
- Asset copy list: HIGH — all source paths confirmed via `ls` on this machine

**Research date:** 2026-05-15
**Valid until:** 2026-08-15 (stable libraries; Phaser CDN pin means no drift risk)
