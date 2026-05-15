# Phase 4: Player Entity & Camera — Pattern Map

**Mapped:** 2026-05-15
**Files analyzed:** 3 (1 new, 2 modified)
**Analogs found:** 2 / 3 (Player.js has no codebase analog — use RESEARCH.md patterns)

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `src/entities/Player.js` | entity/wrapper | event-driven (input → velocity each frame) | none in codebase | no-analog |
| `src/scenes/WorldScene.js` | scene | CRUD + event-driven (worker async, frame update) | `src/scenes/WorldScene.js` itself (prior phase state) | self-extension |
| `src/constants.js` | config | transform | `src/constants.js` itself | self-extension |

---

## Pattern Assignments

### `src/entities/Player.js` (entity wrapper, event-driven)

**Analog:** None — `src/entities/` directory is empty. Use RESEARCH.md Implementation Patterns directly.

**No existing entity class to copy from.** The closest structural analog in the codebase is the scene class pattern (constructor + lifecycle methods), applied at entity scope rather than scene scope.

**Inferred class shell pattern** — modeled on `src/scenes/WorldScene.js` lines 11–18:
```javascript
// Pattern: plain ES6 class, not extending Phaser.GameObjects.Sprite
// Receives `scene` reference; stores it for timer delegation
export default class Player {
  constructor(scene, x, y) {
    this.scene = scene;
    this.hp    = 100;
    this.sprite = scene.physics.add.sprite(x, y, 'topdown', 'manBlue_stand.png');
    this.sprite.setCollideWorldBounds(true);
  }

  update(wasd, pointer) {
    // movement + rotation logic here
  }

  takeDamage(amount) {
    // hp decrement + tint flash here
  }
}
```

**Key construction call** — verified frame key from RESEARCH.md Pitfall 9:
```javascript
scene.physics.add.sprite(x, y, 'topdown', 'manBlue_stand.png')
// atlas key 'topdown' loaded in PreloadScene.js line 38-41
// frame key 'manBlue_stand.png' confirmed in spritesheet_characters.xml
```

**WASD movement with diagonal normalization** (RESEARCH.md Pattern 2):
```javascript
// In Player.update(wasd, pointer):
const PLAYER_SPEED = 200; // px/s — import from constants.js or define locally
const dx = (wasd.right.isDown ? 1 : 0) - (wasd.left.isDown ? 1 : 0);
const dy = (wasd.down.isDown  ? 1 : 0) - (wasd.up.isDown   ? 1 : 0);
const diagonal = dx !== 0 && dy !== 0;
const factor   = diagonal ? (1 / Math.sqrt(2)) : 1;
this.sprite.setVelocity(dx * PLAYER_SPEED * factor, dy * PLAYER_SPEED * factor);
```

**Mouse-aim rotation** (RESEARCH.md Pattern 3):
```javascript
// In Player.update(wasd, pointer) — after caller has called pointer.updateWorldPoint(cam):
const angle = Phaser.Math.Angle.Between(
  this.sprite.x, this.sprite.y,
  pointer.worldX, pointer.worldY
);
this.sprite.rotation = angle;
// NOTE: If manBlue_stand.png faces north in art, add offset:
// this.sprite.rotation = angle - Math.PI / 2;
// Verify in browser on first run (see RESEARCH.md Assumption A1)
```

**Damage + tint flash** (RESEARCH.md Pattern 5):
```javascript
// In Player.takeDamage(amount):
this.hp -= amount;
if (this.hp < 0) this.hp = 0;
this.sprite.setTint(0xff4444);
this.scene.time.delayedCall(150, () => {
  this.sprite.clearTint();
});
// setTint is WebGL-only; silently no-ops on Canvas renderer
// this.scene.time ensures timer pauses with scene; never use setTimeout
```

---

### `src/scenes/WorldScene.js` (scene, self-extension)

**Analog:** `src/scenes/WorldScene.js` — this file is the direct base; Phase 4 extends it.

**Existing imports pattern** (lines 1–9):
```javascript
import { WORLD_W, WORLD_H } from '../constants.js';
// Phase 4 adds:
import Player from '../entities/Player.js';
// No other new imports needed; Phaser APIs are global from CDN
```

**Existing constructor pattern** (lines 11–18) — add `player` and `buildingGroup` properties:
```javascript
constructor() {
  super({ key: 'World' });
  this.roads        = null;
  this.buildings    = null;
  this.mapTexture   = null;
  // Phase 4 additions:
  this.player       = null;
  this.buildingGroup = null;
}
```

**Existing create() pattern** (lines 20–64) — WASD binding and player creation append after camera setup:
```javascript
// After cameras.main.setBounds (line 36) and centerOn (line 39):

// Phase 4: Player (created before Worker fires so collider can register on worker.onmessage)
this.player = new Player(this, 3800, 2700);

// Phase 4: Input bindings
this.wasd = this.input.keyboard.addKeys({
  up:    Phaser.Input.Keyboard.KeyCodes.W,
  down:  Phaser.Input.Keyboard.KeyCodes.S,
  left:  Phaser.Input.Keyboard.KeyCodes.A,
  right: Phaser.Input.Keyboard.KeyCodes.D,
});
this.pointer = this.input.activePointer;

// Phase 4: Camera follow (replaces centerOn — remove old centerOn call)
this.cameras.main.startFollow(this.player.sprite, false, 0.1, 0.1);
// startFollow(target, roundPixels, lerpX, lerpY)
// setBounds (line 36) still clamps camera at world edges

// Phase 4: REMOVE this line (replaced by WASD above):
// this.cursors = this.input.keyboard.createCursorKeys();
```

**Existing worker.onmessage pattern** (lines 49–58) — building bodies append after renderMap():
```javascript
worker.onmessage = (event) => {
  if (event.data.error) {
    console.error('OSM parse failed:', event.data.error);
    return;
  }
  this.roads     = event.data.roads;
  this.buildings = event.data.buildings;
  console.log('OSM parsed:', (this.roads || []).length, 'roads,', (this.buildings || []).length, 'buildings');
  this.renderMap();

  // Phase 4: Building AABB collision bodies (created after buildings arrive)
  this.buildingGroup = this.physics.add.staticGroup();
  for (const b of this.buildings) {
    const xs   = b.points.map(p => p.x);
    const ys   = b.points.map(p => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const w    = maxX - minX,     h    = maxY - minY;
    if (w < 1 || h < 1) continue;   // skip degenerate buildings
    const cx   = minX + w / 2,   cy   = minY + h / 2;
    const zone = this.add.zone(cx, cy, w, h);
    this.physics.add.existing(zone, true);   // true = static body
    this.buildingGroup.add(zone);
  }
  // this.player created in create() above; it is guaranteed to exist here
  this.physics.add.collider(this.player.sprite, this.buildingGroup);
  // NOTE: If Zone+staticBody doesn't block, fallback to staticGroup.create()
  // with a 1x1 transparent image — see RESEARCH.md Pitfall 5 and Assumption A4
};
```

**Existing update() pattern** (lines 108–118) — replace arrow-key pan entirely:
```javascript
// Phase 4: REMOVE the entire Phase 3 arrow-key block (lines 110-117):
//   const CAM_SPEED = 8; ...
// REPLACE with:
update() {
  if (!this.player) return;
  // Recalculate pointer world coords each frame (required outside event handlers)
  this.pointer.updateWorldPoint(this.cameras.main);
  this.player.update(this.wasd, this.pointer);
}
```

**Test helper method** — expose takeDamage on WorldScene for browser console testing (PLYR-04):
```javascript
takeDamage(amount) {
  if (this.player) this.player.takeDamage(amount);
}
// Usage from browser console:
//   const ws = game.scene.getScene('World'); ws.takeDamage(10);
```

---

### `src/constants.js` (config, self-extension)

**Analog:** `src/constants.js` itself (lines 1–13).

**Existing pattern** — named exports, one constant per line:
```javascript
export const WORLD_W = 7566;
export const WORLD_H = 5730;
export const SCALE   = 3;
```

**Phase 4 addition** — player speed constant appends at end of file, following same style:
```javascript
export const PLAYER_SPEED = 200;  // px/s top-down movement speed
```

Import in `Player.js` as:
```javascript
import { PLAYER_SPEED } from '../constants.js';
```

---

## Shared Patterns

### Scene class shell
**Source:** `src/scenes/WorldScene.js` lines 11–18 and `src/scenes/PreloadScene.js` lines 5–8
**Apply to:** `src/entities/Player.js`

Pattern: `export default class X extends/wraps Phaser [object]` with constructor that initialises
all instance properties. No field declarations — use `this.prop = value` in constructor.

### Async worker guard before accessing `this.buildings`
**Source:** `src/scenes/WorldScene.js` lines 49–58
**Apply to:** Building body creation block inside `worker.onmessage`

```javascript
// Pattern: always check event.data.error first; all derived state set from event.data fields
worker.onmessage = (event) => {
  if (event.data.error) { console.error(...); return; }
  this.buildings = event.data.buildings;
  // NOW safe to iterate this.buildings
};
```

### Import from constants.js — never inline world dimensions
**Source:** `src/scenes/WorldScene.js` line 9; `src/constants.js` lines 1–13
**Apply to:** Any new file that references world size, scale, or player speed

```javascript
import { WORLD_W, WORLD_H, PLAYER_SPEED } from '../constants.js';
// Path depth from src/entities/Player.js: '../constants.js'
// Path depth from src/scenes/WorldScene.js: '../constants.js'
```

### INFRA-03 animation guard
**Source:** `src/scenes/WorldScene.js` lines 4–7 (comment block)
**Apply to:** Any file that calls `this.anims.create()`

```javascript
if (!this.anims.exists('key')) {
  this.anims.create({ key: 'key', ... });
}
// manBlue_stand.png is a static frame — no animation needed for Phase 4
```

### Phaser timer — never use setTimeout
**Source:** RESEARCH.md "Don't Hand-Roll" table
**Apply to:** `Player.takeDamage()` flash timer

```javascript
this.scene.time.delayedCall(150, () => { this.sprite.clearTint(); });
// NOT: setTimeout(() => ..., 150)
// Phaser timers pause with scene; setTimeout does not
```

---

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `src/entities/Player.js` | entity wrapper | event-driven (frame update) | `src/entities/` directory exists but is empty; no entity class has been written in this project yet. Use RESEARCH.md Implementation Patterns as the source of truth. |

---

## Metadata

**Analog search scope:** `src/scenes/`, `src/entities/`, `src/combat/`, `src/ui/`, `src/constants.js`, `src/main.js`
**Files scanned:** 7 (all JS source files in project)
**Pattern extraction date:** 2026-05-15
