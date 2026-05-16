# Phase 6: Enemy Entities — Research

**Researched:** 2026-05-16
**Domain:** Phaser 3.90.0 — FSM AI, separation steering, physics pools, ranged/AoE attacks
**Confidence:** HIGH

---

## Summary

Phase 6 adds all three enemy types (Zombie, Robot, Alien) with pooled physics groups, FSM-driven AI, and type-specific attack behaviors. No new external dependencies are required — everything needed is already in Phaser 3.90.0 (CDN) and the existing codebase.

The enemy system has five interlocking concerns that must be planned in correct dependency order:

1. **BaseEnemy class** — plain ES6 (not extending Phaser), wraps a physics sprite, owns FSM state, HP, and the `takeDamage()` interface that Phase 5 combat already calls.
2. **Type-specific subclasses** — ZombieEnemy, RobotEnemy, AlienEnemy each override attack behavior; all share the same FSM loop from BaseEnemy.
3. **Physics groups (pools)** — one `physics.add.group({ classType, maxSize: 100 })` per type in WorldScene; `getFirstDead()` activates, `disableBody(true, true)` recycles.
4. **Separation steering** — per-frame repulsion between overlapping enemies using direct velocity nudge (no physics forces); same frame as FSM velocity so they compose cleanly.
5. **WorldScene wiring** — replace `this.dummyEnemies` with real enemy groups; register overlap colliders for bullet-vs-enemy and player-vs-enemy-contact.

**Critical asset facts (verified from XML):**
- Zombie sprite key: `'topdown'` atlas, frame `'zoimbie1_stand.png'` (canonical typo — no `e`).
- Robot sprite: standalone images `'robot_blue'` and `'robot_green'` (148×154 px PNGs loaded in PreloadScene, NOT from atlas).
- Alien sprite: `'topdown'` atlas contains no alien frame. The Alien UFO Pack (`'lasers'` atlas) contains laser sprites only. Use `'manOld_stand.png'` from `'topdown'` atlas OR load a dedicated alien image. **This is the main open question for Phase 6** — see Open Questions.

**Primary recommendation:** Create `src/entities/BaseEnemy.js` (FSM loop + separation + `takeDamage`) and three subclasses in `src/entities/`. WorldScene replaces `this.enemies = this.dummyEnemies` with per-type group iteration. Building collision uses the existing `circleIntersectsBuildings(collisionIndex, x, y, radius)` pattern identical to Player.js.

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| ENMY-01 | Zombie spawns within active district, not within 400px of player | Pool `getFirstDead(true, x, y, key)`; spawn position: iterate candidate positions until `Phaser.Math.Distance.Between(x,y,player.x,player.y) > 400` AND `!circleIntersectsBuildings(index,x,y,r)` |
| ENMY-02 | Zombie 3-state FSM: PATROL→CHASE→ATTACK; 60 HP, slow speed, 10 dmg/s on contact | FSM via plain string state field; PATROL: random wander velocity; CHASE: velocity toward player; ATTACK: `scene.time.now` delta for 10 dmg/s accumulation |
| ENMY-03 | Robot medium speed, 80 HP, fires ranged projectiles when within 350px | Reuse `Projectile` pool via an `EnemyProjectile` instance or dedicated enemy bullet group; fire at player angle using same `fireAt(x,y,angle)` pattern |
| ENMY-04 | Alien fast speed, 100 HP, AoE melee burst when within 80px | AoE: `Phaser.Math.Distance.Between(alien,player)` check; if < 80px apply 20 damage (see Open Questions for interval); no arc needed — omnidirectional |
| ENMY-05 | All three types share same 3-state FSM base class; per-type param table | BaseEnemy constructor takes `{ speed, hp, alertRadius, attackRadius, attackInterval }` config object |
| ENMY-06 | Separation steering — no stacking; repulsion between overlapping enemies | Per frame: iterate all active enemies, for each pair check distance < separationRadius (e.g. 40px), apply repulsion velocity nudge proportional to overlap |
| ENMY-07 | Pool: `physics.add.group({ classType, maxSize: 100 })` per type; only enemies within 1200px active | `group.getChildren().forEach(e => e.setActive(dist < 1200))` each frame; inactive enemies: `disableBody(true, true)` to freeze them |
| ENMY-08 | Enemy type per district: Downtown=zombie; NEnd=zombie+robot; SEnd=robot; Waterfront=robot+alien | Spawn config table keyed by district ID — Phase 7 owns district detection; Phase 6 exposes `spawnEnemy(type, x, y)` API; hardcode Downtown-only for Phase 6 smoke test |

</phase_requirements>

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| FSM state machine | BaseEnemy.js | — | Pure logic; no Phaser scene dependency at state level |
| Enemy HP / takeDamage | BaseEnemy.js | — | Same interface Phase 5 combat already calls |
| Separation steering | BaseEnemy.update() | WorldScene (passes neighbor list) | Needs positions of all active enemies; scene queries group |
| Physics pool per type | WorldScene | — | `physics.add.group` must be called on scene; class holds reference |
| Enemy spawn positioning | WorldScene (spawnEnemy method) | geometry.js circleIntersectsBuildings | Safe-position check reuses existing index |
| Bullet-enemy overlap | WorldScene.create() | — | Both bulletGroup and enemyGroup live on scene |
| Player-enemy contact damage | WorldScene.update() | — | Distance check on active enemies, accumulate delta |
| Enemy building collision | BaseEnemy.update() | geometry.js circleIntersectsBuildings | Same axis-separated move pattern as Player.moveWithFootprintCollision() |
| Robot projectile fire | RobotEnemy (attack state) | WorldScene (provides enemy bullet group) | Enemy owns timer; scene owns pool |
| Alien AoE burst | AlienEnemy (attack state) | WorldScene (provides player ref) | Distance check + player.takeDamage call |
| Hit flash + float number | WorldScene (at overlap callback) | CombatFeedback.js | Same pattern as Phase 5; NOT inside takeDamage |
| Spatial activation (1200px) | WorldScene.update() | — | Iterates all groups each frame |

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Phaser 3 | 3.90.0 (CDN, pinned) | Physics groups, Arcade sprite, Math utilities, tweens | Already loaded; all needed APIs present |

### No New Dependencies

Zero new packages. All required APIs are already in Phaser 3.90.0. No pathfinding library (out of scope per requirements). No state machine library (plain string field is sufficient for 3 states).

**Assets already preloaded (verified in PreloadScene.js):**
- `'topdown'` atlas — `spritesheet_characters.xml` — contains `zoimbie1_stand.png`, `robot1_stand.png`, `robot2_stand.png`
- `'robot_blue'` — standalone PNG 148×154 px
- `'robot_green'` — standalone PNG 148×154 px
- `'lasers'` atlas — `spritesheet_lasers.xml` — laser sprites for enemy projectiles (`laserGreen1.png` for enemy bullets)
- `'laserBlue1'` — standalone PNG for player bullets (enemy bullets will use a different key)

**Verified atlas frame names (from spritesheet_characters.xml):**
- Zombie: `'zoimbie1_stand.png'` (typo confirmed — z-o-i-m-b-i-e, not zombie)
- Robot (atlas): `'robot1_stand.png'`, `'robot2_stand.png'`
- Robot (standalone): `'robot_blue'`, `'robot_green'` — these are 148×154 separate images
- Alien: NO alien frame in topdown atlas (see Open Questions)

---

## Architecture Patterns

### System Architecture Diagram

```
WorldScene.update(delta)
       |
       ├── [per active enemy group]
       |        |
       |        ├── spatial gate: dist(enemy, player) > 1200? → disableBody
       |        |
       |        └── enemy.update(delta, player, collisionIndex, allActiveEnemies)
       |                  |
       |                  ├── FSM tick
       |                  |    ├── PATROL: randomWander()
       |                  |    ├── CHASE:  moveToward(player) via velocity
       |                  |    └── ATTACK: applyAttack(player, scene.time.now)
       |                  |
       |                  ├── buildingCollision (circleIntersectsBuildings — axis separated)
       |                  |
       |                  └── separationSteering (repulsion from neighbors)
       |
       ├── player-enemy contact damage (distance check loop, accumulate delta)
       |
       └── bullet-enemy overlaps (physics.add.overlap callbacks — already registered in create())

WorldScene.create() (worker.onmessage)
       |
       ├── zombieGroup  = physics.add.group({ classType: ZombieEnemy, maxSize: 100 })
       ├── robotGroup   = physics.add.group({ classType: RobotEnemy,  maxSize: 100 })
       ├── alienGroup   = physics.add.group({ classType: AlienEnemy,  maxSize: 100 })
       ├── enemyBulletPool = new EnemyProjectile(this)    ← robot fires from this
       ├── spawnInitialEnemies()                           ← Downtown zombies only for Phase 6
       └── physics.add.overlap(bulletGroup, [all enemy groups], onBulletHitEnemy)
```

### Recommended Project Structure
```
src/
├── entities/
│   ├── Player.js           (exists)
│   ├── BaseEnemy.js        (new — FSM, HP, takeDamage, building collision, separation)
│   ├── ZombieEnemy.js      (new — extends BaseEnemy, ATTACK=contact damage)
│   ├── RobotEnemy.js       (new — extends BaseEnemy, ATTACK=fire projectile)
│   └── AlienEnemy.js       (new — extends BaseEnemy, ATTACK=AoE burst)
├── combat/
│   ├── MeleeAttack.js      (exists)
│   ├── Projectile.js       (exists — player bullets)
│   ├── EnemyProjectile.js  (new — robot enemy bullets, same pool pattern)
│   └── CombatFeedback.js   (exists)
├── constants.js            (extend with enemy constants)
└── scenes/
    └── WorldScene.js       (modify — replace dummyEnemies, add groups, wire overlaps)
```

### Pattern 1: BaseEnemy Class Structure
**What:** Plain ES6 class (NOT extending Phaser) wrapping a physics sprite — identical pattern to Player.js.
**When to use:** All three enemy types extend this.

```javascript
// src/entities/BaseEnemy.js
// [VERIFIED: mirrors Player.js pattern from codebase inspection]
import { circleIntersectsBuildings } from '../map/geometry.js';

export const ENEMY_STATE = { PATROL: 'PATROL', CHASE: 'CHASE', ATTACK: 'ATTACK' };

export default class BaseEnemy {
  constructor(scene, x, y, config) {
    // config: { textureKey, frameKey, speed, hp, radius,
    //           alertRadius, attackRadius, attackInterval }
    this.scene   = scene;
    this.config  = config;
    this.hp      = config.hp;
    this.radius  = config.radius || 14;
    this.state   = ENEMY_STATE.PATROL;
    this.lastAttackTime = -Infinity;

    this.sprite = scene.physics.add.sprite(x, y, config.textureKey, config.frameKey);
    this.sprite.setCollideWorldBounds(true);
    this.sprite.body.setCircle(this.radius, /* offsetX */ 0, /* offsetY */ 0);
  }

  get x() { return this.sprite.x; }
  get y() { return this.sprite.y; }

  takeDamage(amount) {
    // DOES NOT call hitFlash or floatNumber — feedback is WorldScene's responsibility
    this.hp -= amount;
    if (this.hp < 0) this.hp = 0;
  }

  update(delta, player, collisionIndex, activeNeighbors) {
    if (!this.sprite.active) return;

    const distToPlayer = Phaser.Math.Distance.Between(
      this.sprite.x, this.sprite.y, player.sprite.x, player.sprite.y
    );

    // FSM transitions
    if (distToPlayer <= this.config.attackRadius) {
      this.state = ENEMY_STATE.ATTACK;
    } else if (distToPlayer <= this.config.alertRadius) {
      this.state = ENEMY_STATE.CHASE;
    } else {
      this.state = ENEMY_STATE.PATROL;
    }

    // FSM actions
    switch (this.state) {
      case ENEMY_STATE.PATROL: this._patrol(delta); break;
      case ENEMY_STATE.CHASE:  this._chase(player); break;
      case ENEMY_STATE.ATTACK: this._attack(player, delta); break;
    }

    // Building collision (axis-separated, same as Player.moveWithFootprintCollision)
    this._applyBuildingCollision(collisionIndex, delta);

    // Separation steering
    this._separate(activeNeighbors);
  }

  _chase(player) {
    const angle = Phaser.Math.Angle.Between(
      this.sprite.x, this.sprite.y, player.sprite.x, player.sprite.y
    );
    this.sprite.setVelocity(
      Math.cos(angle) * this.config.speed,
      Math.sin(angle) * this.config.speed
    );
    this.sprite.rotation = angle;
  }

  _patrol(delta) {
    // Subclass or simple random-wander timer; default: stop (override in ZombieEnemy)
    this.sprite.setVelocity(0, 0);
  }

  _attack(player, delta) {
    // Override in subclasses
  }

  _applyBuildingCollision(collisionIndex, delta) {
    if (!collisionIndex) return;
    // Axis-separated: try X, then Y independently (same as Player.moveWithFootprintCollision)
    // Velocity is already set by FSM; check at projected position, zero axis if blocked
    const vx = this.sprite.body.velocity.x;
    const vy = this.sprite.body.velocity.y;
    const dt = delta / 1000;
    const nextX = this.sprite.x + vx * dt;
    if (circleIntersectsBuildings(collisionIndex, nextX, this.sprite.y, this.radius)) {
      this.sprite.setVelocityX(0);
    }
    const nextY = this.sprite.y + vy * dt;
    if (circleIntersectsBuildings(collisionIndex, this.sprite.x, nextY, this.radius)) {
      this.sprite.setVelocityY(0);
    }
  }

  _separate(neighbors) {
    const REPULSION_RADIUS = 40; // px
    const REPULSION_STRENGTH = 80; // px/s added
    let rx = 0, ry = 0;
    for (const other of neighbors) {
      if (other === this || !other.sprite.active) continue;
      const dx = this.sprite.x - other.sprite.x;
      const dy = this.sprite.y - other.sprite.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < REPULSION_RADIUS && dist > 0) {
        rx += (dx / dist) * REPULSION_STRENGTH;
        ry += (dy / dist) * REPULSION_STRENGTH;
      }
    }
    if (rx !== 0 || ry !== 0) {
      this.sprite.body.velocity.x += rx;
      this.sprite.body.velocity.y += ry;
    }
  }

  die() {
    this.hp = 0;
    this.sprite.disableBody(true, true); // returns to pool; hides sprite
  }

  isAlive() { return this.hp > 0; }
}
```

### Pattern 2: Pool Management in WorldScene
**What:** One `physics.add.group` per enemy type; `getFirstDead(true, x, y, key)` activates from pool; `disableBody(true, true)` recycles.
**When to use:** `spawnEnemy(type, x, y)` method; spatial gate in `update()`.

```javascript
// WorldScene — pool creation (inside worker.onmessage, after collisionIndex exists)
// [VERIFIED: matches Projectile.js pool pattern in codebase]
import ZombieEnemy from '../entities/ZombieEnemy.js';
import RobotEnemy  from '../entities/RobotEnemy.js';
import AlienEnemy  from '../entities/AlienEnemy.js';

this.zombieGroup = this.physics.add.group({
  classType: ZombieEnemy,
  maxSize: 100,
  allowGravity: false,
});
// same for robotGroup, alienGroup

// Spawn helper
spawnEnemy(type, x, y) {
  const group = { zombie: this.zombieGroup, robot: this.robotGroup, alien: this.alienGroup }[type];
  const enemy = group.getFirstDead(true, x, y);
  if (!enemy) return null; // pool full
  enemy.reset(x, y); // BaseEnemy.reset() re-enables sprite body and resets HP
  return enemy;
}
```

**Key caveat:** `classType` in Phaser group config means Phaser will call `new ZombieEnemy()` with no arguments when the pool needs to create a new instance. BaseEnemy's constructor requires `(scene, x, y, config)`. The standard workaround is to NOT use `classType` and instead manually create instances, or override `preUpdate` rather than using the group's internal factory. **Recommended approach:** Do not use `classType` — instead call `new ZombieEnemy(scene, x, y)` directly and `group.add(enemy.sprite)` to register the sprite in the physics group. This is the same approach the dummy enemy used in Phase 5.

### Pattern 3: Zombie Contact Damage (ENMY-02)
**What:** 10 damage per second on contact — accumulate damage by delta, not discrete events.
**When to use:** ZombieEnemy._attack() and in WorldScene player-enemy contact check.

```javascript
// WorldScene.update() — player-enemy contact damage
// [ASSUMED] Accumulator pattern for per-second rate
for (const enemy of this.getAllActiveEnemies()) {
  if (enemy.state === ENEMY_STATE.ATTACK) {
    const dist = Phaser.Math.Distance.Between(
      this.player.sprite.x, this.player.sprite.y,
      enemy.sprite.x, enemy.sprite.y
    );
    if (dist < 30) { // contact threshold in px
      // 10 dmg/s = 10 * delta/1000 per frame
      this._zombieContactAccum = (this._zombieContactAccum || 0) + 10 * (delta / 1000);
      if (this._zombieContactAccum >= 1) {
        const dmg = Math.floor(this._zombieContactAccum);
        this._zombieContactAccum -= dmg;
        this.player.takeDamage(dmg);
      }
    }
  }
}
```

### Pattern 4: Robot Enemy Projectiles (ENMY-03)
**What:** Robot fires a projectile at the player when in ATTACK state and attack interval expires.
**When to use:** RobotEnemy._attack().

```javascript
// RobotEnemy.js — override _attack
// [VERIFIED: mirrors Projectile.js fireAt() pattern; uses scene.time.now]
_attack(player, delta) {
  const now = this.scene.time.now;
  if (now - this.lastAttackTime < this.config.attackInterval) return;
  this.lastAttackTime = now;

  const angle = Phaser.Math.Angle.Between(
    this.sprite.x, this.sprite.y, player.sprite.x, player.sprite.y
  );
  this.scene.enemyBulletPool.fireAt(this.sprite.x, this.sprite.y, angle);
  // EnemyProjectile is a new class mirroring Projectile.js but using 'laserGreen1' key
  // and stored separately to avoid player-bullet / enemy-bullet overlap confusion
  this.sprite.rotation = angle;
}
```

### Pattern 5: Alien AoE Burst (ENMY-04)
**What:** Omnidirectional AoE damage when player within 80px; interval-gated.
**When to use:** AlienEnemy._attack().

```javascript
// AlienEnemy.js — override _attack
// [ASSUMED] AoE interval: 1500ms (not specified in requirements; use same as melee rhythm)
_attack(player, delta) {
  const now = this.scene.time.now;
  if (now - this.lastAttackTime < this.config.attackInterval) return;
  this.lastAttackTime = now;

  const dist = Phaser.Math.Distance.Between(
    this.sprite.x, this.sprite.y, player.sprite.x, player.sprite.y
  );
  if (dist <= this.config.attackRadius) { // 80px
    player.takeDamage(this.config.attackDamage || 15);
    // VFX: hitFlash on player, floatNumber — called at WorldScene level
    // Phase 6: alien attack triggers are surfaced via an event or return value
  }
}
```

### Pattern 6: Spatial Activation Gate (ENMY-07)
**What:** Enemies beyond 1200px are inactive — skip AI tick, freeze body.
**When to use:** WorldScene.update() before iterating enemies.

```javascript
// [VERIFIED: disableBody(true, true) is the correct Arcade Physics pool recycle call]
// [VERIFIED: body.enable is the readable property to check; .active checks game object active]
getAllActiveEnemies() {
  const active = [];
  for (const group of [this.zombieGroup, this.robotGroup, this.alienGroup]) {
    group.children.each(sprite => {
      const enemy = sprite.enemyRef; // back-reference set on sprite at spawn time
      if (!enemy) return;
      const dist = Phaser.Math.Distance.Between(
        this.player.sprite.x, this.player.sprite.y, sprite.x, sprite.y
      );
      if (dist > 1200) {
        sprite.disableBody(true, true); // freeze and hide beyond range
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

### Anti-Patterns to Avoid

- **Using `classType` with constructor-argument classes:** Phaser calls `new classType()` with no args when the group creates a new instance. Since BaseEnemy requires `(scene, x, y, config)`, using `classType` will fail silently. Manually construct and `group.add(enemy.sprite)` instead.
- **Calling `hitFlash`/`floatNumber` inside `takeDamage`:** Phase 5 established that feedback is called at WorldScene call sites. Repeating the pattern is required for consistency — never embed feedback in `takeDamage`.
- **Using `setTimeout` for cooldowns:** All timers must use `scene.time.now` comparison or `scene.time.delayedCall`. Violates INFRA-03 and breaks scene pause.
- **Registering animations without `if (!this.anims.exists(key))` guard:** INFRA-03 is a hard project rule — scene restart will throw without the guard.
- **Per-frame `physics.add.overlap` calls:** Overlap colliders are registered once in `create()` (or worker.onmessage), not in `update()`.
- **Velocity-based building collision without axis separation:** Moving both X and Y simultaneously and checking combined position causes corner-sticking. Player.js proves axis-separated checking is the correct approach.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Angle to player | Custom atan2 math | `Phaser.Math.Angle.Between(x1,y1,x2,y2)` | Already imported throughout codebase |
| Distance check | `Math.sqrt(dx*dx+dy*dy)` | `Phaser.Math.Distance.Between(x1,y1,x2,y2)` | Same API used in MeleeAttack.js |
| Angle wrapping | Manual modulo | `Phaser.Math.Angle.Wrap(angle)` | Handles PI boundary correctly |
| Object pool | Custom free-list | `physics.add.group` + `getFirstDead/disableBody` | Phaser pool manages sprite + body lifecycle |
| Building collision for enemies | New collision system | `circleIntersectsBuildings(index, x, y, r)` from geometry.js | Already indexed; Player.js shows exactly how |
| Hit feedback | Custom tween in enemy | `hitFlash(sprite, scene)` + `floatNumber(scene, x, y, amount)` from CombatFeedback.js | Stateless helpers — pass any sprite |

---

## Common Pitfalls

### Pitfall 1: Zombie Frame Name Typo
**What goes wrong:** `'zombie1_stand.png'` throws "Frame not found in atlas" — sprite is invisible.
**Why it happens:** The source XML has a typo: `zoimbie1` (o-i-m), not `zombie1`.
**How to avoid:** Always use `'zoimbie1_stand.png'` — verified directly from `spritesheet_characters.xml`.
**Warning signs:** Sprite appears as missing frame (default Phaser fallback frame or white square).

### Pitfall 2: classType Constructor Contract
**What goes wrong:** `physics.add.group({ classType: ZombieEnemy })` — Phaser calls `new ZombieEnemy()` with zero arguments internally. BaseEnemy constructor requires `scene, x, y, config` — throws "Cannot read properties of undefined".
**Why it happens:** Phaser's group factory does not pass arguments to classType constructor.
**How to avoid:** Do not use `classType` for classes with required constructor args. Manually construct: `const e = new ZombieEnemy(this, x, y); this.zombieGroup.add(e.sprite);`.
**Warning signs:** "Cannot read properties of undefined (reading 'physics')" in console.

### Pitfall 3: No Alien Sprite in Assets
**What goes wrong:** Looking for `'alien_stand.png'` in the topdown atlas — it does not exist. The `'lasers'` atlas contains laser sprites, not character sprites.
**Why it happens:** The Alien UFO Pack is a laser/projectile pack, not a character sprite pack. No alien character sprite was copied to `src/assets/`.
**How to avoid:** Use `'manOld_stand.png'` or `'soldier1_stand.png'` as placeholder, OR load one of the robot PNGs with a tint. See Open Questions for permanent resolution.
**Warning signs:** No console error — Phaser silently uses first frame of atlas if frame name is wrong.

### Pitfall 4: Separation Steering Applied Before Velocity is Set
**What goes wrong:** Calling `_separate()` before `_chase()` or `_patrol()` means the separation nudge gets overwritten by the subsequent `setVelocity` call.
**Why it happens:** `_separate()` adds to `sprite.body.velocity` directly; `setVelocity` replaces it.
**How to avoid:** Apply separation AFTER FSM velocity is set — always call `_separate()` last in `update()`.
**Warning signs:** Enemies still stack; separation appears to do nothing.

### Pitfall 5: Building Collision Loop Runs on Dead Sprites
**What goes wrong:** `circleIntersectsBuildings` is called on inactive enemies — the spatial check still runs on pooled (dead) sprites.
**Why it happens:** Group iteration visits all children including `active: false` sprites.
**How to avoid:** First check in `update()`: `if (!this.sprite.active) return;` — BaseEnemy template above already includes this.
**Warning signs:** Subtle performance issue; no visible error.

### Pitfall 6: Robot Enemy Bullets vs Player Bullets Overlap Confusion
**What goes wrong:** Registering `physics.add.overlap(enemyBulletGroup, player.sprite)` accidentally also registers against the player bullet group if both groups share the same pool.
**Why it happens:** Using the same `Projectile` pool for both player and robot bullets means overlap callbacks fire on both.
**How to avoid:** Create a separate `EnemyProjectile.js` pool (or a named second group). Separate keys: player bullets use `'laserBlue1'`, robot bullets use `'laserGreen1'` (available in `'lasers'` atlas).
**Warning signs:** Player takes damage from their own bullets hitting themselves.

### Pitfall 7: Animation Guard Omission
**What goes wrong:** Scene restart throws `Animation with key 'zombie_walk' already exists`.
**Why it happens:** Phaser's animation manager is global and survives scene restart.
**How to avoid:** ALL `anims.create()` calls MUST be wrapped: `if (!this.anims.exists('zombie_walk')) { anims.create(...) }` — project rule INFRA-03.
**Warning signs:** Error only on second scene load (restart), not first load.

---

## Code Examples

### Verified Pattern: Enemy group add + back-reference

```javascript
// Pattern for manual pool management when classType constructor contract is incompatible
// [VERIFIED: mirrors WorldScene dummyEnemy pattern from Phase 5; disableBody from Projectile._kill]
const enemy = new ZombieEnemy(this, x, y);
this.zombieGroup.add(enemy.sprite);
enemy.sprite.enemyRef = enemy; // back-reference for getAllActiveEnemies() iteration
```

### Verified Pattern: Enable/disable body for pool recycle

```javascript
// Activate from pool — same API as Projectile.fireAt uses enableBody
enemy.sprite.enableBody(true, x, y, true, true);
enemy.hp = enemy.config.hp; // reset HP on recycle

// Return to pool — same as Projectile._kill uses disableBody
enemy.sprite.disableBody(true, true); // (disableGameObject=true, hideGameObject=true)
```

### Verified Pattern: Bullet-enemy overlap (from WorldScene Phase 5)

```javascript
// Registering overlap against enemy groups
// [VERIFIED: extends Phase 5 bullet-dummySprite overlap pattern]
this.physics.add.overlap(
  this.projectile.bulletGroup,
  this.zombieGroup,
  (bullet, enemySprite) => {
    if (!bullet.active) return;
    bullet.disableBody(true, true);
    const enemy = enemySprite.enemyRef;
    if (!enemy || !enemy.isAlive()) return;
    enemy.takeDamage(BULLET_DAMAGE);
    hitFlash(enemySprite, this);
    floatNumber(this, enemySprite.x, enemySprite.y - 20, BULLET_DAMAGE);
    if (!enemy.isAlive()) {
      enemy.die();
      this.registry.inc('kills', 1); // for Phase 7 HUD
    }
  },
  null,
  this
);
```

### Verified Pattern: laserGreen1 enemy bullet key

```javascript
// From spritesheet_lasers.xml (alias: 'lasers' atlas key in PreloadScene)
// laserGreen1.png is confirmed in the XML at x="670" y="0" width="38" height="100"
// Robot fires laserGreen1 to visually distinguish from player's laserBlue1
// EnemyProjectile.js mirrors Projectile.js; substitute 'laserGreen1' for 'laserBlue1'
```

---

## Enemy Configuration Table

All numeric values locked by requirements; interval values are [ASSUMED] where not specified.

| Type | Texture Key | Frame Key | Speed (px/s) | HP | alertRadius | attackRadius | attackInterval | Attack |
|------|-----------|-----------|----|---|---|---|---|---|
| Zombie | `'topdown'` | `'zoimbie1_stand.png'` | 80 | 60 | 300 | 30 | — (per-frame) | contact 10 dmg/s |
| Robot | `'topdown'` | `'robot1_stand.png'` | 130 | 80 | 350 | 350 | 1500ms [ASSUMED] | laserGreen1 projectile 15 dmg |
| Alien | `'topdown'` | TBD (see Open Questions) | 170 | 100 | 300 | 80 | 1500ms [ASSUMED] | AoE burst 15 dmg [ASSUMED] |

**Speed calibration note [ASSUMED]:** "slow / medium / fast" terms from requirements mapped to 80 / 130 / 170 px/s based on PLAYER_SPEED=200 in constants.js as reference. All three enemy types are slower than the player so the player can escape.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Robot attackInterval: 1500ms | Config Table | Too fast/slow — needs tuning; no gameplay-breaking risk |
| A2 | Alien attackInterval: 1500ms | Config Table | Same as A1 |
| A3 | Alien attack deals 15 damage | Config Table | Requirements say "AoE melee burst" but not damage value; could be 20 |
| A4 | Zombie contact threshold: 30px | Pattern 3 | Too tight may feel unfair; too loose may feel like no contact |
| A5 | Speed mapping: slow=80, medium=130, fast=170 px/s | Config Table | Player at 200px/s; ratios feel right but untested |
| A6 | Separation repulsion radius: 40px, strength: 80 px/s | Pattern 1 | Tune needed — no spec; behavior test will reveal correctness |
| A7 | Alien AoE is omnidirectional (no arc needed) | Requirements Interpretation | ENMY-04 says "area-of-effect melee burst" — circle, not arc |
| A8 | Enemy bullet damage same as player bullet damage (15) | Code Example | Not specified in requirements for robot; assume parity |

---

## Open Questions

1. **Alien sprite — what frame to use?**
   - What we know: The topdown atlas has no alien frame. The Alien UFO Pack loaded as `'lasers'` contains laser sprites only, not character sprites. `robot_blue.png` and `robot_green.png` are the only standalone non-character images.
   - What's unclear: Was an alien character sprite supposed to be copied from `~/game_assets/` to `src/assets/`? Should Alien use `'soldier1_stand.png'` with a green tint? Should a dedicated alien PNG be added to PreloadScene?
   - Recommendation: **Planner must decide.** Options: (a) Use `'manOld_stand.png'` with `sprite.setTint(0x00ff88)` for green alien look — no new file; (b) Copy an alien sprite from `~/game_assets/` to `src/assets/` and add a `this.load.image('alien', ...)` call to PreloadScene. Option (a) is lower risk for Phase 6; option (b) is more visually correct.

2. **Enemy-bullet overlap registration timing**
   - What we know: In Phase 5, bullet-dummySprite overlap was registered inside `worker.onmessage`. Enemy groups will also be created there.
   - What's unclear: If robot enemy group must exist before robot-bullet overlap is registered, the ordering within onmessage must be: `create groups → spawn initial enemies → register overlaps`. This is straightforward but must be explicit in the plan.
   - Recommendation: Confirm registration order in plan tasks.

3. **WorldScene `this.enemies` array — replace or augment?**
   - What we know: Phase 5 uses `this.enemies = this.dummyEnemies` as the array passed to `meleeAttack.attempt(scene, player, enemies)`. MeleeAttack iterates this array calling `enemy.takeDamage()`.
   - What's unclear: Phase 6 must either (a) replace `this.enemies` with a flat array of all active enemy instances, or (b) change MeleeAttack to accept Phaser Groups and iterate `.children`. Option (a) is simpler and preserves the existing API.
   - Recommendation: Replace `this.enemies` with `getAllActiveEnemies()` result each frame — flat array, same API that MeleeAttack.attempt already expects.

---

## Environment Availability

Step 2.6: SKIPPED (no external dependencies — pure code/config changes; all assets already in `src/assets/`).

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Browser DevTools console (no automated test runner) |
| Config file | none — browser-only game |
| Quick run command | Open `index.html` in browser; run console commands below |
| Full suite command | Visual play-through checklist below |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Verification Method |
|--------|----------|-----------|---------------------|
| ENMY-01 | Zombie spawns outside 400px of player | Visual + console | `const ws = game.scene.getScene('World'); ws.zombieGroup.getChildren().forEach(s => console.log(Phaser.Math.Distance.Between(ws.player.sprite.x, ws.player.sprite.y, s.x, s.y)))` — all values > 400 |
| ENMY-02 | Zombie FSM: PATROL→CHASE→ATTACK | Visual | Move player far from zombie → see random wander. Move within 300px → see zombie beeline toward player. Stand within 30px → player HP decrements in HUD |
| ENMY-03 | Robot fires projectiles at player within 350px | Visual | Move player within 350px of robot → see green laser projectiles travel toward player |
| ENMY-04 | Alien AoE burst within 80px | Visual | Move player touching alien → player flashes red and HP drops at burst interval |
| ENMY-05 | Shared FSM base class | Code | `grep -r "BaseEnemy" src/entities/` shows all three subclasses importing it |
| ENMY-06 | Separation steering — no stacking | Visual | Spawn 5+ zombies in same area → they push apart rather than overlapping into a single sprite blob |
| ENMY-07 | Pool; only active within 1200px | Console | `ws.zombieGroup.countActive(true)` after walking 1200px away → count drops; return → count rises |
| ENMY-08 | District-based enemy types (Downtown=zombie only) | Visual | At game start, only zombie sprites visible; no robots or aliens (robot/alien spawning wired but not called) |

### Verification Code Snippets

```javascript
// From browser console (WorldScene accessible as 'World'):
const ws = game.scene.getScene('World');

// ENMY-07: Count active enemies
console.log('Active zombies:', ws.zombieGroup.countActive(true));
console.log('Active robots:', ws.robotGroup.countActive(true));

// ENMY-01: Verify spawn distance
ws.zombieGroup.getChildren().forEach((s, i) => {
  if (!s.active) return;
  const dist = Phaser.Math.Distance.Between(ws.player.sprite.x, ws.player.sprite.y, s.x, s.y);
  console.log(`Zombie ${i}: dist=${Math.round(dist)}px  state=${s.enemyRef?.state}`);
});

// ENMY-02: Force zombie into ATTACK state (move player to zombie)
// ws.player.sprite.setPosition(ws.zombieGroup.getFirstAlive().x, ws.zombieGroup.getFirstAlive().y);

// ENMY-06: Spawn 10 zombies at same point (stress-test separation)
for (let i = 0; i < 10; i++) ws.spawnEnemy('zombie', 3800, 2700);
```

### Visual Acceptance Checklist

- [ ] Zombie sprite uses `zoimbie1_stand.png` (not a white square or fallback)
- [ ] Robot sprite visually distinct from zombie (separate image)
- [ ] Alien sprite visually distinct from both (different color or frame)
- [ ] Player HP bar decreases when zombie makes contact (ENMY-02 ATTACK state)
- [ ] Player HP bar decreases when robot projectile hits (ENMY-03)
- [ ] Player HP bar decreases when alien bursts within 80px (ENMY-04)
- [ ] Enemy hit flash triggers on player melee or ranged hit (FDBK-01 — existing CombatFeedback)
- [ ] Floating damage number appears on enemy hit (FDBK-02 — existing CombatFeedback)
- [ ] Enemy dies and disappears (returns to pool) at 0 HP
- [ ] Enemies do not walk through buildings
- [ ] Enemies do not stack — visible separation between clustered groups
- [ ] Walking 1200px away causes enemies to freeze (not follow, not tick AI)
- [ ] Returning within 1200px causes frozen enemies to resume AI

### Wave 0 Gaps (no automated tests exist — browser-only project)
No test files need creation. All verification is browser-console and visual.

---

## State of the Art

| Old Approach | Current Approach | Impact for Phase 6 |
|--------------|------------------|---------------------|
| Dummy enemy object literal in WorldScene | Real BaseEnemy subclasses in pool | Phase 6 replaces `this.dummyEnemies`; `this.enemies` becomes live pool query |
| No enemy AI | FSM with 3 states | New code; no migration needed |
| No enemy projectiles | EnemyProjectile pool (mirrors Projectile.js) | New `src/combat/EnemyProjectile.js` |

**Deprecated after Phase 6:**
- `this.dummyEnemies` array in WorldScene — removed; replaced by real group iteration
- The `dummySprite` physics sprite created in onmessage — removed; physics group takes over
- The hardcoded bullet-dummySprite overlap — replaced by bullet-vs-each-enemy-group overlaps

---

## Sources

### Primary (HIGH confidence)
- `/home/charles/Qwen_games/Halifax/src/entities/Player.js` — BaseEnemy structure mirrors Player exactly
- `/home/charles/Qwen_games/Halifax/src/combat/Projectile.js` — Pool pattern (`getFirstDead` / `disableBody`) directly reused for EnemyProjectile
- `/home/charles/Qwen_games/Halifax/src/combat/CombatFeedback.js` — `hitFlash`/`floatNumber` API confirmed; no changes needed
- `/home/charles/Qwen_games/Halifax/src/combat/MeleeAttack.js` — Enemy array interface (`enemy.x`, `enemy.y`, `enemy.takeDamage(n)`) confirmed; enemies must match this shape
- `/home/charles/Qwen_games/Halifax/src/assets/topdown/spritesheet_characters.xml` — Frame names verified by direct grep; `zoimbie1_stand.png` typo confirmed, `robot1_stand.png` confirmed, no alien frame confirmed
- `/home/charles/Qwen_games/Halifax/src/assets/alien/spritesheet_lasers.xml` — `laserGreen1.png` confirmed available for robot enemy bullets
- `/home/charles/Qwen_games/Halifax/src/scenes/PreloadScene.js` — Atlas load keys (`'topdown'`, `'lasers'`, `'robot_blue'`, `'robot_green'`) confirmed
- `/home/charles/Qwen_games/Halifax/src/map/geometry.js` — `circleIntersectsBuildings(index, x, y, radius)` API confirmed; same call used in Player.js

### Secondary (MEDIUM confidence)
- Phase 5 SUMMARY files — enemy API contract (`{ x, y, hp, sprite, takeDamage }`) established by dummy enemy; Phase 6 must match

### Tertiary (LOW confidence — Assumptions)
- Robot/Alien attack interval (1500ms), alien damage value (15), speed values (80/130/170) — derived from design judgment, not documented requirements

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — zero new dependencies; all APIs verified in existing codebase
- Architecture: HIGH — BaseEnemy mirrors Player.js exactly; pool mirrors Projectile.js exactly
- Sprite frames: HIGH — verified directly from XML files
- AI behavior patterns: MEDIUM — FSM structure is standard; exact numeric tuning is assumed
- Alien sprite: LOW — open question; no alien character frame exists in loaded assets

**Research date:** 2026-05-16
**Valid until:** Phase 6 execution (stable Phaser 3.90.0; no dependency changes expected)
