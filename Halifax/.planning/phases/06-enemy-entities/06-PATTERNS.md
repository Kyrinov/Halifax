# Phase 6: Enemy Entities - Pattern Map

**Mapped:** 2026-05-16
**Files analyzed:** 7 (5 new, 2 modified)
**Analogs found:** 7 / 7

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `src/entities/BaseEnemy.js` | entity/base-class | event-driven (FSM) | `src/entities/Player.js` | exact |
| `src/entities/ZombieEnemy.js` | entity/subclass | event-driven (FSM) | `src/entities/Player.js` | role-match |
| `src/entities/RobotEnemy.js` | entity/subclass | event-driven (FSM) | `src/entities/Player.js` + `src/combat/Projectile.js` | role-match |
| `src/entities/AlienEnemy.js` | entity/subclass | event-driven (FSM) | `src/entities/Player.js` | role-match |
| `src/combat/EnemyProjectile.js` | combat/pool | request-response | `src/combat/Projectile.js` | exact |
| `src/constants.js` (modified) | config | — | `src/constants.js` | self |
| `src/scenes/WorldScene.js` (modified) | scene/orchestrator | event-driven | `src/scenes/WorldScene.js` | self |

---

## Pattern Assignments

### `src/entities/BaseEnemy.js` (entity, FSM)

**Analog:** `src/entities/Player.js`

**Imports pattern** (Player.js lines 1-7):
```javascript
// Plain ES6 class — does NOT extend Phaser.GameObjects.Sprite.
// Wraps scene.physics.add.sprite; keeps all entity-owned logic here.
import { circleIntersectsBuildings } from '../map/geometry.js';
// (also import ENEMY_STATE constant defined in same file — no external constants file needed
//  unless executor decides to add them to src/constants.js)
```

**Constructor pattern** (Player.js lines 9-20):
```javascript
// Plain ES6 constructor — requires (scene, x, y) at minimum
constructor(scene, x, y) {
  this.scene  = scene;
  this.hp     = 100;
  this.radius = DEFAULT_PLAYER_RADIUS;

  // physics.add.sprite(x, y, atlasKey, frameKey)
  this.sprite = scene.physics.add.sprite(x, y, 'topdown', 'manBlue_stand.png');
  this.sprite.setCollideWorldBounds(true);
  this.sprite.body.setCircle(this.radius, 2, 8);
  // Top-down: no drag; velocity set to 0 explicitly when idle
}
```
BaseEnemy replaces the above with `config` object: `{ textureKey, frameKey, speed, hp, radius, alertRadius, attackRadius, attackInterval }`.

**`takeDamage` pattern** (Player.js lines 77-87):
```javascript
takeDamage(amount) {
  this.hp -= amount;
  if (this.hp < 0) this.hp = 0;
  // NOTE: Player also does hitFlash inline here.
  // BaseEnemy MUST NOT — feedback is WorldScene's responsibility (Phase 5 contract).
}
```

**Axis-separated building collision pattern** (Player.js lines 52-64):
```javascript
moveWithFootprintCollision(moveX, moveY, collisionIndex) {
  // X axis first
  let nextX = this.sprite.x + moveX;
  if (!this.collidesAt(nextX, this.sprite.y, collisionIndex)) {
    this.sprite.setPosition(nextX, this.sprite.y);
  }
  // Y axis second (independent)
  let nextY = this.sprite.y + moveY;
  if (!this.collidesAt(this.sprite.x, nextY, collisionIndex)) {
    this.sprite.setPosition(this.sprite.x, nextY);
  }
}

collidesAt(x, y, collisionIndex) {
  return circleIntersectsBuildings(collisionIndex, x, y, this.radius);
}
```
BaseEnemy uses velocity-based equivalent: check projected position from `velocity * (delta/1000)`, zero axis if blocked — same axis-separated logic, different movement source.

**Rotation toward target pattern** (Player.js lines 44-49):
```javascript
const angle = Phaser.Math.Angle.Between(
  this.sprite.x, this.sprite.y,
  pointer.worldX, pointer.worldY
);
this.sprite.rotation = angle;
```
Enemy CHASE state replaces `pointer.worldX/Y` with `player.sprite.x/y`.

---

### `src/entities/ZombieEnemy.js` (entity/subclass, FSM)

**Analog:** `src/entities/Player.js` (class structure) + RESEARCH.md Pattern 3

**Class structure:**
```javascript
// extends BaseEnemy — no Phaser base class
import BaseEnemy from './BaseEnemy.js';

export const ZOMBIE_CONFIG = {
  textureKey: 'topdown',
  frameKey:   'zoimbie1_stand.png',   // CRITICAL TYPO — z-o-i-m-b-i-e, confirmed from XML
  speed:      80,
  hp:         60,
  radius:     14,
  alertRadius:  300,
  attackRadius:  30,  // contact threshold
  attackInterval: 0,  // per-frame accumulator, not cooldown-gated
};

export default class ZombieEnemy extends BaseEnemy {
  constructor(scene, x, y) {
    super(scene, x, y, ZOMBIE_CONFIG);
    this._contactAccum = 0; // damage accumulator for 10 dmg/s
    this._patrolTimer  = 0;
    this._patrolVx     = 0;
    this._patrolVy     = 0;
  }

  _patrol(delta) {
    // Random-wander: pick new direction every ~2s
    this._patrolTimer -= delta;
    if (this._patrolTimer <= 0) {
      const angle = Math.random() * Math.PI * 2;
      this._patrolVx = Math.cos(angle) * (this.config.speed * 0.5);
      this._patrolVy = Math.sin(angle) * (this.config.speed * 0.5);
      this._patrolTimer = 1500 + Math.random() * 1000;
    }
    this.sprite.setVelocity(this._patrolVx, this._patrolVy);
  }

  _attack(player, delta) {
    // Stay still (or keep moving — contact damage handled in WorldScene accumulator)
    this.sprite.setVelocity(0, 0);
  }
}
```

**Contact damage accumulator** (WorldScene.update, from RESEARCH.md Pattern 3):
```javascript
// 10 dmg/s — accumulate fractional damage, apply whole units only
this._zombieContactAccum = (this._zombieContactAccum || 0) + 10 * (delta / 1000);
if (this._zombieContactAccum >= 1) {
  const dmg = Math.floor(this._zombieContactAccum);
  this._zombieContactAccum -= dmg;
  this.player.takeDamage(dmg);
}
```

---

### `src/entities/RobotEnemy.js` (entity/subclass, FSM + ranged)

**Analog:** `src/entities/Player.js` (structure) + `src/combat/Projectile.js` (fireAt pattern)

**Class structure:**
```javascript
import BaseEnemy from './BaseEnemy.js';

export const ROBOT_CONFIG = {
  textureKey: 'topdown',
  frameKey:   'robot1_stand.png',
  speed:      130,
  hp:         80,
  radius:     14,
  alertRadius:   350,
  attackRadius:  350,
  attackInterval: 1500,  // ms [ASSUMED]
};

export default class RobotEnemy extends BaseEnemy {
  constructor(scene, x, y) {
    super(scene, x, y, ROBOT_CONFIG);
  }

  _attack(player, delta) {
    const now = this.scene.time.now;       // Phaser clock — NOT Date.now()
    if (now - this.lastAttackTime < this.config.attackInterval) return;
    this.lastAttackTime = now;

    const angle = Phaser.Math.Angle.Between(
      this.sprite.x, this.sprite.y, player.sprite.x, player.sprite.y
    );
    this.scene.enemyBulletPool.fireAt(this.sprite.x, this.sprite.y, angle);
    this.sprite.rotation = angle;
  }
}
```

**`scene.time.now` cooldown pattern** (MeleeAttack.js lines 21-22):
```javascript
const now = scene.time.now; // Phaser clock — respects scene pause and timeScale
if (now - this.lastMeleeTime < MELEE_COOLDOWN_MS) return;
this.lastMeleeTime = now;
```
RobotEnemy uses identical pattern with `this.scene.time.now` and `this.lastAttackTime`.

---

### `src/entities/AlienEnemy.js` (entity/subclass, FSM + AoE)

**Analog:** `src/entities/Player.js` (structure)

**Class structure:**
```javascript
import BaseEnemy from './BaseEnemy.js';

export const ALIEN_CONFIG = {
  textureKey: 'topdown',
  frameKey:   'manOld_stand.png',    // placeholder — no alien frame in atlas; apply setTint(0x00ff88)
  speed:      170,
  hp:         100,
  radius:     14,
  alertRadius:   300,
  attackRadius:   80,
  attackInterval: 1500,  // ms [ASSUMED]
  attackDamage:    15,   // [ASSUMED]
};

export default class AlienEnemy extends BaseEnemy {
  constructor(scene, x, y) {
    super(scene, x, y, ALIEN_CONFIG);
    this.sprite.setTint(0x00ff88); // green tint distinguishes from other types
  }

  _attack(player, delta) {
    const now = this.scene.time.now;
    if (now - this.lastAttackTime < this.config.attackInterval) return;
    this.lastAttackTime = now;

    const dist = Phaser.Math.Distance.Between(
      this.sprite.x, this.sprite.y, player.sprite.x, player.sprite.y
    );
    if (dist <= this.config.attackRadius) {
      player.takeDamage(this.config.attackDamage);
      // hitFlash on player + floatNumber — called at WorldScene call site, NOT here
    }
  }
}
```

---

### `src/combat/EnemyProjectile.js` (combat/pool, request-response)

**Analog:** `src/combat/Projectile.js` — **exact copy with two substitutions:**

**Full Projectile.js for direct comparison** (lines 1-88):

1. Line 7: `import { BULLET_SPEED, BULLET_RANGE } from '../constants.js';` — add `ENEMY_BULLET_DAMAGE` constant
2. Line 20-25 (pool creation): change `defaultKey: 'laserBlue1'` to `defaultKey: 'laserGreen1'`; change `maxSize: 20` to `maxSize: 30`
3. Line 43 `fireAt`: change `'laserBlue1'` to `'laserGreen1'`
4. Line 51-52: `laserGreen1.png` faces UP same as `laserBlue1.png` — keep `angle + Math.PI / 2` rotation
5. No sound call — enemy bullets do not play `laser_fire` (that is player-only feedback)
6. Remove `this.scene.sound.play('laser_fire')` call entirely

**Pool pattern** (Projectile.js lines 19-25):
```javascript
this.bulletGroup = scene.physics.add.group({
  classType: Phaser.Physics.Arcade.Sprite,
  maxSize: 20,
  allowGravity: false,
  defaultKey: 'laserBlue1',   // EnemyProjectile: change to 'laserGreen1'
});
```

**`fireAt` core** (Projectile.js lines 42-63):
```javascript
fireAt(x, y, angle) {
  const bullet = this.bulletGroup.getFirstDead(true, x, y, 'laserBlue1');
  if (!bullet) return;

  bullet.enableBody(true, x, y, true, true);
  bullet.setDepth(20);
  bullet.setScale(0.16);
  bullet.setSize(8, 8, true);
  bullet.setRotation(angle + Math.PI / 2);
  bullet.setVelocity(
    Math.cos(angle) * BULLET_SPEED,
    Math.sin(angle) * BULLET_SPEED
  );
  bullet.distanceTravelled = 0;
  // EnemyProjectile: NO sound.play call here
}
```

**`_kill` pattern** (Projectile.js lines 28-31):
```javascript
_kill(bullet) {
  bullet.distanceTravelled = 0;
  bullet.body.stop();
  bullet.disableBody(true, true);
}
```

---

### `src/constants.js` (modified — config additions)

**Analog:** `src/constants.js` (self)

**Existing export style** (lines 1-29) — named exports, no default:
```javascript
export const PLAYER_SPEED = 200;  // px/s top-down movement speed
export const MELEE_DAMAGE = 25;   // HP — MLEE-04
export const BULLET_DAMAGE = 15;  // HP — RANG-03
export const HIT_FLASH_MS  = 120; // ms — FDBK-01
```

**Additions to append** (follow same pattern):
```javascript
// Combat — Enemy
export const ENEMY_BULLET_SPEED    = 400;  // px/s — slower than player bullets
export const ENEMY_BULLET_RANGE    = 500;  // px
export const ENEMY_BULLET_DAMAGE   = 15;   // HP — ENMY-03 [ASSUMED: parity with player]
export const SPAWN_MIN_DIST        = 400;  // px — minimum distance from player at spawn (ENMY-01)
export const ENEMY_ACTIVE_RANGE    = 1200; // px — enemies beyond this freeze (ENMY-07)
export const ZOMBIE_CONTACT_DPS    = 10;   // damage per second on contact (ENMY-02)
```

---

### `src/scenes/WorldScene.js` (modified — replace dummy enemies)

**Analog:** `src/scenes/WorldScene.js` (self)

**Existing import block** (lines 9-19) — add enemy imports after existing imports:
```javascript
import { WORLD_W, WORLD_H, MELEE_DAMAGE, BULLET_DAMAGE } from '../constants.js';
import MeleeAttack from '../combat/MeleeAttack.js';
import Projectile from '../combat/Projectile.js';
import { hitFlash, floatNumber } from '../combat/CombatFeedback.js';
import Player from '../entities/Player.js';
// Phase 6 additions:
import ZombieEnemy from '../entities/ZombieEnemy.js';
import RobotEnemy  from '../entities/RobotEnemy.js';
import AlienEnemy  from '../entities/AlienEnemy.js';
import EnemyProjectile from '../combat/EnemyProjectile.js';
import { ENEMY_ACTIVE_RANGE, SPAWN_MIN_DIST, ... } from '../constants.js';
```

**Constructor additions** (after line 35, `this.dummyEnemies = [];`):
```javascript
this.zombieGroup    = null;
this.robotGroup     = null;
this.alienGroup     = null;
this.enemyBulletPool = null;
```

**worker.onmessage group creation** — insert AFTER `this.projectile = new Projectile(this);` (line 117), BEFORE dummyEnemy block (line 123):
```javascript
// Phase 6: Real enemy groups (manual pool — NOT classType, see RESEARCH Pitfall 2)
this.zombieGroup     = this.physics.add.group({ allowGravity: false, maxSize: 100 });
this.robotGroup      = this.physics.add.group({ allowGravity: false, maxSize: 100 });
this.alienGroup      = this.physics.add.group({ allowGravity: false, maxSize: 100 });
this.enemyBulletPool = new EnemyProjectile(this);
this.spawnInitialEnemies();  // Downtown-only smoke test
```

**Overlap registration pattern** (mirrors lines 144-158 — bullet-dummySprite):
```javascript
// Register ONCE in worker.onmessage (after groups exist) — NOT in update()
this.physics.add.overlap(
  this.projectile.bulletGroup,
  this.zombieGroup,
  (bullet, enemySprite) => {
    if (!bullet.active) return;
    bullet.disableBody(true, true);
    const enemy = enemySprite.enemyRef; // back-reference set at spawn
    if (!enemy || !enemy.isAlive()) return;
    enemy.takeDamage(BULLET_DAMAGE);
    hitFlash(enemySprite, this);
    floatNumber(this, enemySprite.x, enemySprite.y - 20, BULLET_DAMAGE);
    if (!enemy.isAlive()) { enemy.die(); }
  },
  null,
  this
);
// Repeat for robotGroup, alienGroup
// Also: physics.add.overlap(this.enemyBulletPool.bulletGroup, this.player.sprite, ...)
```

**update() melee call** (lines 255-263) — replace `this.enemies` with live query:
```javascript
// Phase 6: replace this.enemies = this.dummyEnemies with live getAllActiveEnemies()
this.enemies = this.getAllActiveEnemies();
const hpBefore = this.enemies.map(e => e.hp);
this.meleeAttack.attempt(this, this.player, this.enemies);
// ... feedback loop unchanged
```

**spawnEnemy helper** (new method — no existing analog, follows RESEARCH Pattern 2):
```javascript
spawnEnemy(type, x, y) {
  const GroupMap = {
    zombie: { group: this.zombieGroup, Cls: ZombieEnemy },
    robot:  { group: this.robotGroup,  Cls: RobotEnemy  },
    alien:  { group: this.alienGroup,  Cls: AlienEnemy  },
  };
  const { group, Cls } = GroupMap[type];
  const enemy = new Cls(this, x, y);
  group.add(enemy.sprite);
  enemy.sprite.enemyRef = enemy; // back-reference for overlap callbacks
  return enemy;
}
```

**getAllActiveEnemies helper** (spatial gate — RESEARCH Pattern 6):
```javascript
getAllActiveEnemies() {
  const active = [];
  for (const group of [this.zombieGroup, this.robotGroup, this.alienGroup]) {
    if (!group) continue;
    group.children.each(sprite => {
      const enemy = sprite.enemyRef;
      if (!enemy) return;
      const dist = Phaser.Math.Distance.Between(
        this.player.sprite.x, this.player.sprite.y, sprite.x, sprite.y
      );
      if (dist > ENEMY_ACTIVE_RANGE) {
        sprite.disableBody(true, true);
        sprite.setActive(false);
      } else {
        if (!sprite.active) sprite.enableBody(true, sprite.x, sprite.y, true, true);
        active.push(enemy);
      }
    });
  }
  return active;
}
```

---

## Shared Patterns

### Plain ES6 Class Wrapping Physics Sprite
**Source:** `src/entities/Player.js` lines 1-20
**Apply to:** `BaseEnemy.js`, all subclasses, `EnemyProjectile.js`
```javascript
// Class does NOT extend Phaser. Constructor receives scene reference.
// this.sprite = scene.physics.add.sprite(x, y, atlasKey, frameKey);
// this.sprite.setCollideWorldBounds(true);
// this.sprite.body.setCircle(radius, offsetX, offsetY);
```

### Phaser Clock for Timers
**Source:** `src/combat/MeleeAttack.js` line 21; `src/entities/Player.js` line 84
**Apply to:** `RobotEnemy._attack`, `AlienEnemy._attack`, `BaseEnemy._patrol` timer
```javascript
// ALWAYS use scene.time.now — NOT Date.now(), NOT setTimeout
const now = this.scene.time.now;
if (now - this.lastAttackTime < this.config.attackInterval) return;
this.lastAttackTime = now;

// For delayed callbacks — NOT setTimeout:
this.scene.time.delayedCall(150, () => { ... });
```

### Hit Feedback Call Site
**Source:** `src/scenes/WorldScene.js` lines 153-154, 260-261
**Apply to:** All bullet-enemy overlap callbacks; player-enemy contact handler
```javascript
// Feedback is NEVER inside takeDamage — always at the call site in WorldScene
hitFlash(enemy.sprite, this, 120);                                    // FDBK-01
floatNumber(this, enemy.sprite.x, enemy.sprite.y - 20, BULLET_DAMAGE); // FDBK-02
```

### Pool Activate / Deactivate
**Source:** `src/combat/Projectile.js` lines 28-31, 43-46
**Apply to:** `getAllActiveEnemies()` in WorldScene; `BaseEnemy.die()`
```javascript
// Activate from pool:
sprite.enableBody(true, x, y, true, true);
// Return to pool:
sprite.disableBody(true, true); // (disableGameObject=true, hideGameObject=true)
```

### Animation Guard
**Source:** `src/scenes/WorldScene.js` lines 6-9 (INFRA-03 reminder comment)
**Apply to:** Any `anims.create()` call in enemy files or WorldScene
```javascript
// INFRA-03: ALWAYS guard animation creation — manager is global, survives scene restart
if (!this.anims.exists('zombie_walk')) {
  this.anims.create({ key: 'zombie_walk', ... });
}
```

### `circleIntersectsBuildings` Call
**Source:** `src/entities/Player.js` lines 66-71; `src/combat/Projectile.js` lines 77-80
**Apply to:** `BaseEnemy._applyBuildingCollision()`
```javascript
import { circleIntersectsBuildings } from '../map/geometry.js';
// Call: circleIntersectsBuildings(collisionIndex, x, y, radius) → boolean
if (circleIntersectsBuildings(collisionIndex, nextX, this.sprite.y, this.radius)) {
  this.sprite.setVelocityX(0);
}
```

### Overlap Registration (once in create/onmessage)
**Source:** `src/scenes/WorldScene.js` lines 144-158
**Apply to:** All bullet-vs-enemy and player-vs-enemyBullet overlaps in WorldScene
```javascript
this.physics.add.overlap(groupA, groupB, callback, null, this);
// callback signature: (spriteA, spriteB) => { ... }
// Guard: if (!spriteA.active) return; — first line of every callback
```

---

## No Analog Found

All files have analogs. No files require falling back to RESEARCH.md patterns exclusively.

---

## Critical Anti-Patterns (from RESEARCH.md)

| Anti-Pattern | Correct Pattern |
|---|---|
| `physics.add.group({ classType: ZombieEnemy })` | `new ZombieEnemy(scene, x, y); group.add(enemy.sprite)` |
| `hitFlash()` inside `takeDamage()` | Call `hitFlash()` at WorldScene overlap/contact call site |
| `setTimeout(fn, 150)` | `this.scene.time.delayedCall(150, fn)` |
| `anims.create(...)` without guard | `if (!this.anims.exists(key)) { anims.create(...) }` |
| `physics.add.overlap(...)` in `update()` | Register once in `create()` or `worker.onmessage` |
| Separation applied before `setVelocity` | Always call `_separate()` LAST in `update()` |
| Iterating group without `if (!sprite.active) return` | First line of `BaseEnemy.update()` must be active check |

---

## Metadata

**Analog search scope:** `src/entities/`, `src/combat/`, `src/scenes/`, `src/constants.js`
**Files read:** 7 (Player.js, Projectile.js, CombatFeedback.js, MeleeAttack.js, WorldScene.js, constants.js, 06-RESEARCH.md)
**Pattern extraction date:** 2026-05-16
