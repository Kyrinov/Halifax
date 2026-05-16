# Phase 5: Combat System - Pattern Map

**Mapped:** 2026-05-16
**Files analyzed:** 5 (3 new, 2 modified)
**Analogs found:** 5 / 5

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `src/combat/MeleeAttack.js` | service | event-driven | `src/entities/Player.js` | role-match (plain ES6 class wrapping Phaser APIs) |
| `src/combat/Projectile.js` | service | event-driven + batch (per-frame) | `src/entities/Player.js` + `src/scenes/WorldScene.js` | role-match + scene-wiring |
| `src/combat/CombatFeedback.js` | utility | event-driven | `src/entities/Player.js` (takeDamage) | exact (tint flash is identical) |
| `src/scenes/WorldScene.js` | scene (modify) | request-response + event-driven | `src/scenes/WorldScene.js` itself | self-referential (add to existing patterns) |
| `src/constants.js` | config (modify) | — | `src/constants.js` itself | exact |

---

## Pattern Assignments

### `src/combat/MeleeAttack.js` (service, event-driven)

**Analog:** `src/entities/Player.js`

**Imports pattern** (Player.js lines 1-7 — replicate this structure):
```javascript
import { MELEE_RANGE, MELEE_ARC_DEG, MELEE_COOLDOWN_MS, MELEE_DAMAGE } from '../constants.js';
```
Player.js uses named imports from `../constants.js` with a single destructured import line. MeleeAttack.js lives in `src/combat/` so the relative path is `'../constants.js'`.

**Class skeleton pattern** (Player.js lines 8-20):
```javascript
// Player.js — plain ES6 class, NO Phaser extend, takes scene as constructor arg
export default class Player {
  constructor(scene, x, y) {
    this.scene  = scene;
    this.hp     = 100;
    this.radius = DEFAULT_PLAYER_RADIUS;
    this.sprite = scene.physics.add.sprite(x, y, 'topdown', 'manBlue_stand.png');
    // ...
  }
```
MeleeAttack.js copies this: plain ES6 class, default export, takes `scene` ref in constructor. No Phaser extend. Store `lastMeleeTime = -Infinity` on `this`.

**Core pattern — melee attempt method:**
```javascript
// MeleeAttack.js — implement as:
export default class MeleeAttack {
  constructor() {
    this.lastMeleeTime = -Infinity; // allow first attack immediately
  }

  attempt(scene, player, enemies) {
    const now = scene.time.now; // use Phaser clock, NOT Date.now()
    if (now - this.lastMeleeTime < MELEE_COOLDOWN_MS) return;
    this.lastMeleeTime = now;

    let anyHit = false;
    for (const enemy of enemies) {
      if (this._isInArc(player, enemy.x, enemy.y)) {
        enemy.takeDamage(MELEE_DAMAGE);
        anyHit = true;
      }
    }
    if (anyHit) scene.sound.play('melee_hit');
  }

  _isInArc(player, targetX, targetY) {
    const dist = Phaser.Math.Distance.Between(
      player.sprite.x, player.sprite.y, targetX, targetY
    );
    if (dist > MELEE_RANGE) return false;

    const angleToTarget = Phaser.Math.Angle.Between(
      player.sprite.x, player.sprite.y, targetX, targetY
    );
    // player.sprite.rotation = atan2(mouse-player) - PI/2 (set in Player.update())
    // Reverse the offset to get the true geometric facing angle:
    const facingAngle = player.sprite.rotation + Math.PI / 2;
    const diffDeg = Phaser.Math.RadToDeg(
      Math.abs(Phaser.Math.Angle.Wrap(angleToTarget - facingAngle))
    );
    return diffDeg <= MELEE_ARC_DEG;
  }
}
```

**Error handling / guard pattern** (Player.js lines 39-51 — early return style):
```javascript
// Player.js uses early-return guards:
if (moveX !== 0 || moveY !== 0) { ... }
```
MeleeAttack copies this: cooldown guard is an early `return`, not a nested if.

---

### `src/combat/Projectile.js` (service, event-driven + batch)

**Analog:** `src/entities/Player.js` (class structure) + `src/scenes/WorldScene.js` (physics group wiring location)

**Imports pattern:**
```javascript
import { BULLET_SPEED, BULLET_RANGE } from '../constants.js';
// Note: BULLET_DAMAGE is NOT imported here — it is used in WorldScene's bullet-enemy overlap callback
```

**Class skeleton pattern** (Player.js lines 8-20 — same shape):
```javascript
export default class Projectile {
  constructor(scene) {
    this.scene = scene;
    this.bulletGroup = scene.physics.add.group({
      classType: Phaser.Physics.Arcade.Sprite,
      maxSize: 20,
      allowGravity: false,
      defaultKey: 'laserBlue1',
    });
  }

  fireAt(x, y, angle) {
    const bullet = this.bulletGroup.getFirstDead(true, x, y, 'laserBlue1');
    if (!bullet) return; // pool exhausted — silently drop
    bullet.setActive(true).setVisible(true);
    bullet.setRotation(angle); // may need + Math.PI/2 offset — verify in browser (Assumption A1)
    bullet.setVelocity(
      Math.cos(angle) * BULLET_SPEED,
      Math.sin(angle) * BULLET_SPEED
    );
    bullet.distanceTravelled = 0;
    this.scene.sound.play('laser_fire');
  }

  update(delta) {
    this.bulletGroup.children.each((bullet) => {
      if (!bullet.active) return; // FIRST check — guard before any body access
      bullet.distanceTravelled += BULLET_SPEED * (delta / 1000);
      if (bullet.distanceTravelled >= BULLET_RANGE) {
        this.bulletGroup.killAndHide(bullet);
        bullet.body.stop();
      }
    });
  }
}
```

**Physics group creation location** (WorldScene.js lines 65-89 — worker.onmessage):
`Projectile` must be instantiated inside `worker.onmessage` (after `this.player` exists). Building collision is handled inside `Projectile.update(delta, collisionIndex)` via `circleIntersectsBuildings` — there is NO `this.buildingGroup` in WorldScene (Phase 4 uses a custom geometry index only). Do NOT add any `physics.add.overlap(bulletGroup, buildingGroup)`.

```javascript
// WorldScene.js lines 65-89 — pattern: async setup in worker.onmessage
worker.onmessage = (event) => {
  // ... existing player/collisionIndex/renderMap setup ...
  this.projectile = new Projectile(this);
  // Building collision is inside Projectile.update(delta, collisionIndex) — not here.
};
```

---

### `src/combat/CombatFeedback.js` (utility, event-driven)

**Analog:** `src/entities/Player.js` — `takeDamage()` method (lines 79-89) is the EXACT pattern.

**Exact source pattern to copy from** (Player.js lines 79-89):
```javascript
// Player.js takeDamage() — lines 79-89
takeDamage(amount) {
  this.hp -= amount;
  if (this.hp < 0) this.hp = 0;

  // setTint is WebGL-only — silently no-ops on Canvas renderer (acceptable for v1)
  this.sprite.setTint(0xff4444);
  // Use Phaser scene timer, NOT setTimeout — pauses correctly when scene pauses
  this.scene.time.delayedCall(150, () => {
    this.sprite.clearTint();
  });
}
```

**CombatFeedback.js implementation** — stateless helper module (no class needed; named function exports):
```javascript
// src/combat/CombatFeedback.js
import { HIT_FLASH_MS } from '../constants.js';

/**
 * Flash enemy sprite red for HIT_FLASH_MS then clear tint.
 * Guard sprite.active — sprite may be recycled before delayedCall fires.
 */
export function hitFlash(sprite, scene, durationMs = HIT_FLASH_MS) {
  sprite.setTint(0xff4444); // setTint is WebGL-only; no-ops silently on Canvas
  scene.time.delayedCall(durationMs, () => {
    if (sprite && sprite.active) sprite.clearTint(); // guard: sprite may be pooled
  });
}

/**
 * Show a floating damage number that rises 40px and fades over 800ms, then destroys itself.
 * Create in WorldScene (not UIScene) with default scrollFactor(1) so it tracks world space.
 */
export function floatNumber(scene, x, y, amount) {
  const label = scene.add.text(x, y, `-${amount}`, {
    fontSize: '16px',
    fontFamily: 'monospace',
    color: '#ffffff',
    stroke: '#000000',
    strokeThickness: 3,
  });
  label.setOrigin(0.5, 1);
  label.setDepth(100); // render above map and sprites
  // DO NOT call setScrollFactor(0) — text must follow world space

  scene.tweens.add({
    targets: label,
    y: y - 40,
    alpha: 0,
    duration: 800,
    ease: 'Power1',
    onComplete: () => { label.destroy(); },
  });
}
```

---

### `src/scenes/WorldScene.js` (scene — modify)

**Analog:** `src/scenes/WorldScene.js` itself (extend existing patterns).

**Import block pattern** (WorldScene.js lines 1-17 — replicate structure for new combat imports):
```javascript
// WorldScene.js lines 1-17 — current imports:
import { WORLD_W, WORLD_H } from '../constants.js';
import Player from '../entities/Player.js';
import {
  DEFAULT_PLAYER_RADIUS,
  createBuildingCollisionIndex,
  findSafeSpawn,
  sanitizeRoads,
} from '../map/geometry.js';
// ADD:
import MeleeAttack    from '../combat/MeleeAttack.js';
import Projectile     from '../combat/Projectile.js';
import { hitFlash, floatNumber } from '../combat/CombatFeedback.js';
```

**Constructor property declaration pattern** (WorldScene.js lines 19-30):
```javascript
// WorldScene.js lines 19-30 — pattern: declare all state on this in constructor
constructor() {
  super({ key: 'World' });
  this.roads = null;
  this.buildings = null;
  // ADD:
  this.meleeAttack  = null;
  this.projectile   = null;
  this.enemies      = [];
  this.dummyEnemies = [];
  this.keyF         = null;
  this.keySpace     = null;
}
```

**Input binding pattern** (WorldScene.js lines 52-58 — WASD addKeys):
```javascript
// WorldScene.js lines 52-58 — existing WASD binding:
this.wasd = this.input.keyboard.addKeys({
  up:    Phaser.Input.Keyboard.KeyCodes.W,
  down:  Phaser.Input.Keyboard.KeyCodes.S,
  left:  Phaser.Input.Keyboard.KeyCodes.A,
  right: Phaser.Input.Keyboard.KeyCodes.D,
});
// ADD in create() — addKey for discrete action keys:
this.keyF     = this.input.keyboard.addKey('F');
this.keySpace = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
// Ranged fire — pointer event, not polling:
this.input.on('pointerdown', (pointer) => {
  if (pointer.leftButtonDown()) {
    pointer.updateWorldPoint(this.cameras.main);
    const angle = Phaser.Math.Angle.Between(
      this.player.sprite.x, this.player.sprite.y,
      pointer.worldX, pointer.worldY
    );
    this.projectile.fireAt(this.player.sprite.x, this.player.sprite.y, angle);
  }
});
```

**worker.onmessage async wiring pattern** (WorldScene.js lines 65-89 — location for all physics setup):
```javascript
// WorldScene.js lines 65-89 — player and collision created here, not in create()
worker.onmessage = (event) => {
  // ... existing road/building/spawn setup ...
  this.player = new Player(this, this.spawnPoint.x, this.spawnPoint.y);
  // ADD — combat classes instantiated here so player exists:
  this.meleeAttack = new MeleeAttack();
  this.projectile  = new Projectile(this);
  // Dummy enemies for Phase 5 smoke-testing (Phase 6 replaces this.enemies):
  this.dummyEnemies = [ /* see dummy pattern below */ ];
  this.enemies = this.dummyEnemies;
  // Building collision is inside Projectile.update(delta, collisionIndex) via
  // circleIntersectsBuildings — NO physics.add.overlap(bulletGroup, buildingGroup).
  // Register bullet-enemy overlap against dummy sprite here:
  this.physics.add.overlap(
    this.projectile.bulletGroup,
    dummySprite,
    (bullet) => {
      this.projectile.bulletGroup.killAndHide(bullet);
      bullet.body.stop();
      this.dummyEnemies[0].takeDamage(BULLET_DAMAGE);
      hitFlash(this.dummyEnemies[0].sprite, this, 120);
      floatNumber(this, this.dummyEnemies[0].sprite.x, this.dummyEnemies[0].sprite.y - 20, BULLET_DAMAGE);
    },
    null,
    this
  );
};
```

**update() guard + call pattern** (WorldScene.js lines 172-184):
```javascript
// WorldScene.js lines 172-184 — early return guard + player update:
update(_time, delta) {
  if (!this.player) return; // guard — fires every frame before worker resolves
  this.pointer.updateWorldPoint(this.cameras.main); // MUST be before worldX/worldY read
  this.player.update(this.wasd, this.pointer, this.collisionIndex, delta);
  // ADD — melee input polling (JustDown, not isDown, for discrete action):
  if (Phaser.Input.Keyboard.JustDown(this.keyF) ||
      Phaser.Input.Keyboard.JustDown(this.keySpace)) {
    this.meleeAttack.attempt(this, this.player, this.enemies);
  }
  // ADD — projectile per-frame distance tracking:
  if (this.projectile) this.projectile.update(delta);
}
```

---

### `src/constants.js` (config — modify)

**Analog:** `src/constants.js` itself.

**Existing export pattern** (constants.js lines 1-15 — replicate exactly):
```javascript
// src/constants.js lines 1-15 — named export, inline comment, grouping by blank lines:
export const WORLD_W = 7566;   // px (2522m x 3px/m)
export const WORLD_H = 5730;   // px (1910m x 3px/m)
export const SCALE   = 3;      // px per metre
// ...
export const PLAYER_SPEED = 200;  // px/s top-down movement speed
```

**New constants to append** (copy this block exactly — no object grouping, match inline comment style):
```javascript
// Combat — Melee
export const MELEE_RANGE       = 70;   // px — MLEE-02
export const MELEE_ARC_DEG     = 45;   // degrees (half-arc) — MLEE-02
export const MELEE_COOLDOWN_MS = 500;  // ms — MLEE-03
export const MELEE_DAMAGE      = 25;   // HP — MLEE-04

// Combat — Ranged
export const BULLET_SPEED      = 600;  // px/s
export const BULLET_RANGE      = 600;  // px — RANG-03
export const BULLET_DAMAGE     = 15;   // HP — RANG-03

// Combat — Feedback
export const HIT_FLASH_MS      = 120;  // ms — FDBK-01
```

---

## Shared Patterns

### Scene Timer (NOT setTimeout)
**Source:** `src/entities/Player.js` lines 86-88
**Apply to:** `MeleeAttack.js` (cooldown), `CombatFeedback.js` (tint duration)
```javascript
// Player.js line 86-88 — Phaser clock respects scene pause/timeScale:
this.scene.time.delayedCall(150, () => {
  this.sprite.clearTint();
});
// For cooldown — use scene.time.now (not Date.now()):
const now = scene.time.now;
if (now - this.lastMeleeTime < MELEE_COOLDOWN_MS) return;
```

### Pointer World Coordinate Update
**Source:** `src/scenes/WorldScene.js` line 174
**Apply to:** WorldScene.js ranged fire pointerdown handler AND update() (already present)
```javascript
// WorldScene.js line 174 — MUST be called before reading pointer.worldX/worldY:
this.pointer.updateWorldPoint(this.cameras.main);
```

### Early-Return Guard Before Player Access
**Source:** `src/scenes/WorldScene.js` line 173
**Apply to:** All `update()` additions in WorldScene.js
```javascript
// WorldScene.js line 173:
if (!this.player) return;
```

### Animation Existence Guard (INFRA-03)
**Source:** `src/scenes/WorldScene.js` line 4-8 (comment) — locked project decision
**Apply to:** Any animation added in Phase 5 (not expected, but if added):
```javascript
if (!this.anims.exists('key')) { this.anims.create({ ... }); }
```

### Named Import from constants.js
**Source:** `src/scenes/WorldScene.js` line 9, `src/entities/Player.js` line 5
**Apply to:** All new `src/combat/` files
```javascript
// Pattern: destructured named imports, relative path to constants
import { MELEE_RANGE, MELEE_ARC_DEG, MELEE_COOLDOWN_MS, MELEE_DAMAGE } from '../constants.js';
```

### Dummy Enemy Interface (Phase 5 smoke-test only)
**Source:** No prior analog — new interface contract
**Apply to:** WorldScene.js `worker.onmessage` (removed in Phase 6)
```javascript
// Canonical enemy shape — Phase 6 must conform to this interface:
{
  x: Number,      // world-space x (same as sprite.x)
  y: Number,      // world-space y (same as sprite.y)
  hp: Number,
  sprite: Phaser.Physics.Arcade.Sprite,
  takeDamage(amount) { this.hp -= amount; if (this.hp < 0) this.hp = 0; }
}
// Note: sprite key for dummy — verify 'zoimbie1_stand.png' (typo is canonical in XML)
```

---

## No Analog Found

No files are fully without analog — all three new `src/combat/` files have strong role-match analogs in `src/entities/Player.js`. However, the following specific sub-patterns have no prior codebase precedent and must use RESEARCH.md patterns directly:

| Pattern | Reason |
|---------|--------|
| `physics.add.group` pool (`getFirstDead` / `killAndHide`) | No pooled physics group exists yet in codebase |
| `this.tweens.add` floating text VFX | No tween usage exists yet in codebase |
| `this.sound.play(key)` | No audio playback exists yet in codebase |
| `physics.add.overlap` (bullet-building) | Existing code uses only geometry-based collision, not Arcade Physics overlap callbacks |

For these patterns, use the verified code excerpts in RESEARCH.md Patterns 2–7 directly.

---

## Metadata

**Analog search scope:** `src/entities/`, `src/scenes/`, `src/constants.js`
**Files scanned:** 3 source files read in full
**Pattern extraction date:** 2026-05-16
