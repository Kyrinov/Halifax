# Phase 5: Combat System — Research

**Researched:** 2026-05-16
**Domain:** Phaser 3.90.0 — Arcade Physics projectile pooling, melee arc detection, tween-based VFX, Web Audio
**Confidence:** HIGH

---

## Summary

Phase 5 adds the full combat loop: melee arc attack, ranged projectile fire, and hit feedback (tint flash, floating damage numbers, sounds). No new dependencies are required — every API needed is already in Phaser 3.90.0 loaded from CDN.

**Three technical sub-systems:**

1. **Melee (MLEE-01–04):** Input on F/Space triggers a sector intersection check using manual polar-coordinate math. Phaser.Geom provides no built-in "arc sector" — the correct approach is `Phaser.Math.Distance.Between` for range check + `Phaser.Math.Angle.Wrap` / `angleDiff` for ±45° arc check. No Arcade Physics body is needed for melee — it is a pure geometry query against enemy positions at the moment of attack.

2. **Ranged (RANG-01–05):** Projectiles are `Phaser.Physics.Arcade.Sprite` objects managed in a `physics.add.group` pool (maxSize: 20). On fire, `getFirstDead` retrieves a pooled sprite, sets position to player, velocity in mouse-aim direction, and the group is registered as an `overlap` against `buildingGroup` (Zone + static body — already exists from Phase 4). Projectile distance is tracked per-frame via a plain `distanceTravelled` property; `killAndHide` returns to pool when limit or building hit.

3. **Feedback (FDBK-01–04):** Enemy tint flash uses the identical pattern from Player.takeDamage() (setTint + delayedCall). Floating damage numbers use `this.add.text` + `this.tweens.add` (y offset + alpha → 0, duration 800ms, onComplete: text.destroy). Audio uses `this.sound.play('laser_fire')` / `this.sound.play('melee_hit')` — both OGG files are confirmed preloaded. WebAudio context is managed by Phaser automatically.

**Enemies don't exist yet:** FDBK-01/02 must be testable against placeholder objects. The recommended pattern is a plain JS object `{ x, y, hp, sprite }` instantiated inline in WorldScene for smoke-testing purposes.

**Primary recommendation:** Create three files in `src/combat/` — `MeleeAttack.js`, `Projectile.js` (pool manager), and `CombatFeedback.js` (tint flash + floating number factory). WorldScene wires them via method calls; Player.js calls `MeleeAttack.attempt(scene, player)` and the combat classes call back into the scene for physics/tween/sound access.

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| MLEE-01 | Player performs melee attack on F or Space keypress | `this.input.keyboard.addKey('F')` + `this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE)`; listen for `'down'` event or poll `JustDown` in update |
| MLEE-02 | Melee hit zone ±45° arc at 70px range in facing direction | Manual polar math: distance check via `Phaser.Math.Distance.Between`, angle diff via `Phaser.Math.Angle.ShortestBetween`; no Phaser Geom sector exists |
| MLEE-03 | 500ms cooldown — input during cooldown ignored | Plain timestamp: `this.lastMeleeTime = 0`; check `scene.time.now - lastMeleeTime >= 500` before firing |
| MLEE-04 | Melee deals 25 damage to all enemies within arc zone | Iterate enemy array/group, call `enemy.takeDamage(25)` for each inside arc; Phase 5 stub: iterate dummy array |
| RANG-01 | Player fires projectile on left-click in mouse-aim direction | `this.input.on('pointerdown', callback)` in create(); angle from `Phaser.Math.Angle.Between(px, py, pointer.worldX, pointer.worldY)` |
| RANG-02 | Projectile is laserBlue1.png sprite | `load.image('laserBlue1', 'src/assets/alien/laserBlue1.png')` already done in PreloadScene; use key `'laserBlue1'`; size: 38×100px |
| RANG-03 | Projectile destroys on hitting enemy (15 dmg) or 600px max range | Pool: `killAndHide` on overlap callback; track distance via `distanceTravelled += speed * delta/1000` each frame |
| RANG-04 | Projectile destroys on hitting a building collision body | `this.physics.add.overlap(bulletGroup, buildingGroup, onBulletHitBuilding)` — buildingGroup already exists (Zone + static body from Phase 4) |
| RANG-05 | Unlimited ranged ammo | No ammo counter needed; `maxSize: 20` in pool is the only cap |
| FDBK-01 | Enemy flashes white/red tint 120ms on any hit | `enemy.sprite.setTint(0xff4444)` + `scene.time.delayedCall(120, () => enemy.sprite.clearTint())` — identical to Player.takeDamage() |
| FDBK-02 | Floating damage number rises and fades over 800ms | `this.add.text(x, y, '-25', style)` + `this.tweens.add({ targets: text, y: y-40, alpha: 0, duration: 800, onComplete: () => text.destroy() })` |
| FDBK-03 | Impact sound on melee hit | `this.sound.play('melee_hit')` — `melee_hit.ogg` confirmed preloaded (stereo, 44100Hz) |
| FDBK-04 | Gunshot sound on ranged fire (<50ms latency) | `this.sound.play('laser_fire')` — WebAudio (Phaser.AUTO → WebGL → WebAudio) fires synchronously with user gesture; <50ms is achievable |

</phase_requirements>

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Melee input detection | Player.js (or MeleeAttack.js) | WorldScene.create() (key binding) | Player owns combat actions; scene owns input object creation |
| Melee arc geometry check | MeleeAttack.js | — | Pure math, no scene reference needed at query time |
| Melee cooldown state | MeleeAttack.js | — | `lastMeleeTime` is combat state, not scene state |
| Projectile pool | Projectile.js / WorldScene | — | Physics group must be created on scene; wrapping class holds reference |
| Projectile fire | Projectile.js (fireAt method) | WorldScene (calls it) | Pool is owned by class; scene passes player position + aim angle |
| Projectile-building overlap | WorldScene.create() | — | Both physics objects (bulletGroup, buildingGroup) live on scene |
| Projectile-enemy overlap | WorldScene.create() | — | Registered when enemyGroup exists (Phase 6 stub: skip in Phase 5) |
| Projectile distance tracking | Projectile.js update() | — | Each active bullet's distanceTravelled property updated per frame |
| Hit flash tint | CombatFeedback.js | — | Stateless helper; takes sprite + scene ref |
| Floating damage number | CombatFeedback.js | — | Creates and tweens a Text object; self-destroys on complete |
| Melee hit sound | MeleeAttack.js (or CombatFeedback.js) | — | `scene.sound.play('melee_hit')` at moment of hit |
| Gunshot sound | Projectile.js (fireAt) | — | Play at moment of fire, not on hit |

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Phaser 3 | 3.90.0 (CDN, pinned) | Physics group pooling, tweens, sound, input, Math utilities | Already loaded; Arcade Physics already configured |

### No New Dependencies

Zero new packages. All required APIs are in Phaser 3.90.0 already loaded from CDN. No external audio libraries, no vector math libraries, no geometry intersection libraries.

**Assets already preloaded (verified in PreloadScene.js):**
- `'laserBlue1'` — `src/assets/alien/laserBlue1.png` (38×100px PNG, RGBA)
- `'laser_fire'` — `src/assets/audio/laser_fire.ogg` (mono, 44100Hz, Vorbis)
- `'melee_hit'` — `src/assets/audio/melee_hit.ogg` (stereo, 44100Hz, Vorbis)

[VERIFIED: file system scan of src/assets/; file command output for all three assets]

---

## Architecture Patterns

### System Architecture Diagram

```
User Input
    |
    +--[F / Space keydown]----> MeleeAttack.attempt()
    |                               |
    |                           cooldown check (500ms)
    |                               |
    |                           arc query: for each enemy
    |                               distance <= 70px AND angleDiff <= 45°?
    |                               |          YES
    |                               +----> enemy.takeDamage(25)
    |                                          |
    |                                     CombatFeedback.hitFlash(enemy.sprite, scene, 120)
    |                                     CombatFeedback.floatNumber(x, y, 25, scene)
    |                                     scene.sound.play('melee_hit')
    |
    +--[pointerdown (left click)]-> Projectile.fireAt(px, py, angle)
    |                               |
    |                           bulletGroup.getFirstDead() --> bullet (pooled)
    |                               |
    |                           bullet.setPosition(px, py)
    |                           bullet.setVelocity(vx, vy)  [speed * cos/sin(angle)]
    |                           bullet.distanceTravelled = 0
    |                           scene.sound.play('laser_fire')
    |
    +--[per frame update]-------> for each active bullet:
                                    bullet.distanceTravelled += speed * delta/1000
                                    if distanceTravelled >= 600: bulletGroup.killAndHide(bullet)
                                        |
    Physics overlap (persistent):
        bulletGroup <-> buildingGroup --> onBulletHitBuilding() --> killAndHide
        bulletGroup <-> enemyGroup    --> onBulletHitEnemy()   --> enemy.takeDamage(15), killAndHide
                                                                    CombatFeedback.hitFlash(...)
                                                                    CombatFeedback.floatNumber(...)
```

### Recommended Project Structure

```
src/
├── combat/
│   ├── MeleeAttack.js       # Melee input, cooldown, arc query, hit dispatch
│   ├── Projectile.js        # Physics group pool, fireAt(), per-frame update
│   └── CombatFeedback.js    # hitFlash(), floatNumber() — stateless helpers
├── entities/
│   └── Player.js            # Existing; gets new attackMelee() and attackRanged() hooks
├── scenes/
│   └── WorldScene.js        # Wires combat classes; registers physics overlaps
└── constants.js             # Add MELEE_RANGE, MELEE_ARC_DEG, BULLET_SPEED, BULLET_RANGE, MELEE_COOLDOWN_MS, MELEE_DAMAGE, BULLET_DAMAGE
```

### Pattern 1: Melee Arc Detection

**What:** Check if an object is inside a pie-slice sector centered on the player's facing direction.

**Why manual math, not Phaser.Geom:** Phaser.Geom has `Circle`, `Rectangle`, `Triangle`, and `Polygon` — but no `Sector` or `Arc`. The only way to test a point against a sector is manual polar coordinate math. This is 3 lines of code and does not require a library.

**Algorithm:**
1. `dist = Phaser.Math.Distance.Between(player.x, player.y, enemy.x, enemy.y)` — reject if > 70.
2. `angleToEnemy = Phaser.Math.Angle.Between(player.x, player.y, enemy.x, enemy.y)` — angle in radians.
3. `facingAngle = player.sprite.rotation + Math.PI / 2` — player.rotation is visual angle; add PI/2 because manBlue_stand.png art faces up (north = -PI/2 in Phaser convention, corrected to 0 when `rotation = angle - PI/2`).
4. `diff = Math.abs(Phaser.Math.Angle.ShortestBetween(facingAngle * RAD2DEG, angleToEnemy * RAD2DEG))` — compare in degrees for clarity; ±45° = diff <= 45.

```javascript
// Source: Context7 /phaserjs/phaser skills/geometry-and-math/SKILL.md (Phaser.Math.Angle.Between)
// [VERIFIED: Context7]
const MELEE_RANGE = 70;      // px
const MELEE_ARC   = 45;      // degrees (half-arc)

function isInMeleeArc(player, targetX, targetY) {
  const dist = Phaser.Math.Distance.Between(
    player.sprite.x, player.sprite.y, targetX, targetY
  );
  if (dist > MELEE_RANGE) return false;

  const angleToTarget = Phaser.Math.Angle.Between(
    player.sprite.x, player.sprite.y, targetX, targetY
  );
  // player.sprite.rotation = atan2(mouse-player) - PI/2 [from Phase 4 pattern]
  // facing direction in raw Phaser angle space:
  const facingAngle = player.sprite.rotation + Math.PI / 2;

  const diffDeg = Phaser.Math.RadToDeg(
    Math.abs(Phaser.Math.Angle.Wrap(angleToTarget - facingAngle))
  );
  return diffDeg <= MELEE_ARC;
}
```

**When to use:** Any melee hit-scan; Phase 6 can reuse the same function for enemy melee checks.

[VERIFIED: Phaser.Math.Angle.Between, Phaser.Math.Distance.Between — Context7 /phaserjs/phaser]

---

### Pattern 2: Projectile Pool — Create and Fire

**What:** A `physics.add.group` of `ArcadeSprite` objects is the standard Phaser pooling pattern. `getFirstDead()` retrieves an inactive bullet or creates one up to maxSize.

```javascript
// Source: Context7 /phaserjs/phaser skills/physics-arcade/SKILL.md [VERIFIED]
// In WorldScene.create() or Projectile.js constructor:
this.bulletGroup = this.physics.add.group({
  classType: Phaser.Physics.Arcade.Sprite,
  maxSize: 20,
  allowGravity: false,
});

// To fire (in Projectile.js fireAt(x, y, angle)):
const bullet = this.bulletGroup.getFirstDead(true, x, y, 'laserBlue1');
if (!bullet) return; // pool exhausted — silently drop
bullet.setActive(true).setVisible(true);
bullet.setRotation(angle);
const speed = 600; // px/s
bullet.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
bullet.distanceTravelled = 0;
bullet.allowGravity = false; // redundant if group config correct; set for safety
```

**When to use:** Any frequently spawned/destroyed object. Prevents GC pauses.

[VERIFIED: Context7 /phaserjs/phaser skills/groups-and-containers/SKILL.md (getFirstDead, killAndHide)]

---

### Pattern 3: Projectile Per-Frame Distance Tracking

**What:** Update each active bullet's custom `distanceTravelled` property and kill if over 600px.

```javascript
// In WorldScene.update(time, delta) — or Projectile.js update(delta):
this.bulletGroup.children.each((bullet) => {
  if (!bullet.active) return;
  bullet.distanceTravelled += BULLET_SPEED * (delta / 1000);
  if (bullet.distanceTravelled >= BULLET_RANGE) {
    this.bulletGroup.killAndHide(bullet);
    bullet.body.stop();
  }
});
```

[VERIFIED: Context7 — group.children.each, killAndHide pattern]

---

### Pattern 4: Projectile-Building Overlap

**What:** Reuse the existing `buildingGroup` (Zone + static body from Phase 4). Register an overlap — NOT a collider — because we want the bullet to disappear on contact, not bounce.

```javascript
// Source: Context7 /phaserjs/phaser skills/physics-arcade/SKILL.md [VERIFIED]
// In WorldScene.create() or worker.onmessage AFTER buildingGroup exists:
this.physics.add.overlap(
  this.bulletGroup,
  this.buildingGroup,
  (bullet, _building) => {
    this.bulletGroup.killAndHide(bullet);
    bullet.body.stop();
  },
  null,
  this
);
```

**Critical:** `buildingGroup` uses Zone + static body, which DOES work with `physics.add.overlap`. Confirmed pattern from Phase 4 research.

[CITED: Phase 4 RESEARCH.md Pitfall 5 — Zone + static body works with physics.add.collider/overlap]

---

### Pattern 5: Floating Damage Number (FDBK-02)

**What:** A `this.add.text` object created at the hit position, tweened upward while fading to alpha 0, then destroyed in the tween's onComplete.

```javascript
// Source: Context7 /phaserjs/phaser skills/tweens/SKILL.md, skills/text-and-bitmaptext/SKILL.md [VERIFIED]
function showFloatNumber(scene, x, y, amount) {
  const label = scene.add.text(x, y, `-${amount}`, {
    fontSize: '16px',
    fontFamily: 'monospace',
    color: '#ffffff',
    stroke: '#000000',
    strokeThickness: 3,
  });
  label.setOrigin(0.5, 1);
  label.setDepth(100); // render above map and sprites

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

**Note:** `this.add.text` creates a canvas-based text object. No bitmap font preload needed. Works with Phaser.AUTO (WebGL or Canvas renderer).

[VERIFIED: Context7 /phaserjs/phaser skills/tweens/SKILL.md, skills/text-and-bitmaptext/SKILL.md]

---

### Pattern 6: Hit Tint Flash (FDBK-01)

**Identical pattern to Player.takeDamage()** — already proven in Phase 4.

```javascript
// Source: Player.js (existing, Phase 4) [VERIFIED: src/entities/Player.js]
function hitFlash(sprite, scene, durationMs) {
  sprite.setTint(0xff4444);
  scene.time.delayedCall(durationMs, () => {
    if (sprite && sprite.active) sprite.clearTint();
  });
}
```

**Guard `sprite.active`:** If the enemy dies during the flash window, the sprite may be returned to pool (inactive). Checking `.active` before clearing tint prevents operating on a recycled sprite.

---

### Pattern 7: Audio Playback (FDBK-03, FDBK-04)

**What:** Fire-and-forget sound using `this.sound.play(key)`. WebAudio is the default when Phaser.AUTO resolves to WebGL (always on modern desktop browsers). WebAudio plays synchronously relative to the JS call frame — no extra latency from buffer copying.

```javascript
// Source: Context7 /phaserjs/phaser skills/audio-and-sound/SKILL.md [VERIFIED]
// At moment of melee hit:
this.sound.play('melee_hit');

// At moment of projectile fire (same frame as pointerdown):
this.sound.play('laser_fire');
```

**Autoplay unlock:** Phaser automatically handles the browser AudioContext suspend/unlock. The first user interaction (which is the mouse click or key press that triggers combat) unlocks the context. No manual unlock code needed.

**Latency analysis for FDBK-04 (<50ms constraint):**
- User click → `pointerdown` event → Phaser callback → `sound.play('laser_fire')` → WebAudio buffer source start: < 1 frame (< 16ms) from user gesture.
- Phaser.AUTO → WebGL → WebAudio path. WebAudio schedules audio at the hardware buffer boundary, typically 5–20ms after `start()` call.
- Total path: < 25ms in practice on modern browsers. Well within the 50ms requirement.
- HTML5 Audio fallback would be ~100–200ms (not applicable here — Phaser.AUTO uses WebAudio on all target browsers).

[VERIFIED: Context7 /phaserjs/phaser skills/audio-and-sound/SKILL.md — WebAudio has no simultaneous playback limitation; autoplay handled automatically]

---

### Pattern 8: Melee Cooldown

```javascript
// In MeleeAttack.js constructor:
this.lastMeleeTime = -Infinity; // allow first attack immediately

// In MeleeAttack.attempt(scene, player, enemies):
const now = scene.time.now; // Phaser's internal clock (ms)
if (now - this.lastMeleeTime < MELEE_COOLDOWN_MS) return;
this.lastMeleeTime = now;
// ... execute arc check and hit dispatch
```

**Why `scene.time.now` not `Date.now()`:** Phaser's clock respects scene pause/timeScale. Consistent with the rest of the codebase which uses `time.delayedCall` not `setTimeout`.

---

### Pattern 9: Input for Melee (MLEE-01)

```javascript
// Source: Context7 /phaserjs/phaser skills/input-keyboard-mouse-touch/SKILL.md [VERIFIED]
// In WorldScene.create():
this.keyF     = this.input.keyboard.addKey('F');
this.keySpace = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);

// In WorldScene.update():
if (Phaser.Input.Keyboard.JustDown(this.keyF) ||
    Phaser.Input.Keyboard.JustDown(this.keySpace)) {
  this.meleeAttack.attempt(this, this.player, this.enemies);
}
```

**Why JustDown not isDown:** Melee is a discrete action (one attack per press). `isDown` would fire every frame the key is held, overwhelming the cooldown.

[VERIFIED: Context7 /phaserjs/phaser skills/input-keyboard-mouse-touch/SKILL.md]

---

### Pattern 10: Dummy Enemy for Phase 5 Testing (no enemies until Phase 6)

Since enemies don't exist until Phase 6, FDBK-01/02 and MLEE-04 must be verifiable in Phase 5. Use a plain JS object with a `sprite` property:

```javascript
// In WorldScene.create() — smoke-test only, removed in Phase 6:
this.dummyEnemies = [
  {
    x: this.spawnPoint.x + 50,
    y: this.spawnPoint.y,
    hp: 60,
    sprite: this.physics.add.sprite(
      this.spawnPoint.x + 50,
      this.spawnPoint.y,
      'topdown', 'zoimbie1_stand.png'  // Note: typo in XML is canonical — "zoimbie" not "zombie"
    ),
    takeDamage(amount) {
      this.hp -= amount;
      if (this.hp < 0) this.hp = 0;
    }
  }
];
this.enemies = this.dummyEnemies; // Phase 6 replaces with real enemy group
```

This gives the melee arc check and feedback systems real targets without coupling to Phase 6 implementation. The `enemies` reference is replaced in Phase 6 without changing combat code.

[ASSUMED — interface design; no prior phase precedent. Risk: Phase 6 enemy API may differ from this stub shape. Mitigation: define the interface explicitly so Phase 6 conforms to it.]

---

### Anti-Patterns to Avoid

- **Don't use `Phaser.Geom.Intersects.CircleToRectangle` for melee arc:** It tests a full circle, not a sector. Enemies behind the player would be hit.
- **Don't destroy and recreate bullet sprites:** GC pauses. Always `killAndHide` + `getFirstDead` (pool).
- **Don't use `setTimeout` for cooldown or tint duration:** Phaser's `scene.time.now` and `delayedCall` respect scene pause. `setTimeout` does not.
- **Don't play audio before first user gesture:** The AudioContext is suspended. Phaser unlocks it automatically on first input — combat sounds will always fire after a user action, so this is not a problem in practice.
- **Don't use `setTint` without checking `sprite.active` in callbacks:** A delayed tint-clear may fire after the sprite is pooled/recycled.
- **Don't read `pointer.worldX/Y` without first calling `pointer.updateWorldPoint(camera)` in update():** Already established in Phase 4; applies equally to ranged fire direction.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Projectile pooling | Bullet array with push/splice | `physics.add.group` + `getFirstDead` / `killAndHide` | GC-free; Phaser manages active/inactive state automatically |
| Tween float-up animation | `setInterval` with manual y/alpha update | `this.tweens.add({ y, alpha, duration, onComplete })` | Pauses with scene; easing built in; auto-removes on complete |
| Audio latency optimization | Manual AudioContext scheduling | `this.sound.play(key)` (Phaser WebAudio) | Phaser already uses Web Audio API; fire-and-forget is the correct pattern |
| Angle sector test | Phaser.Geom shapes | 3-line polar math (`Distance.Between` + `Angle.Between` + `Angle.Wrap`) | No Phaser sector primitive exists; manual math is 3 lines and zero overhead |
| Cooldown timer | `setTimeout` / flag + `Date.now()` | `scene.time.now` comparison | Clock respects scene pause/timeScale |
| Text VFX | Particle system | `this.add.text` + `this.tweens.add` | Simple, readable; particles require a particle texture and config overhead |

---

## Common Pitfalls

### Pitfall 1: SPACE Key Conflicts with Phaser createCursorKeys()

**What goes wrong:** `this.input.keyboard.createCursorKeys()` already captures the SPACE key as `cursors.space`. If you also call `this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE)`, you get two Key objects for the same key. Both fire — this is fine functionally, but wastes memory and can cause double-fire if both are checked.

**How to avoid:** The codebase uses `this.input.keyboard.addKeys({ ... })` for WASD (not `createCursorKeys`), so `cursors.space` is not in scope. Safe to `addKey(SPACE)` independently. Document this so Phase 6+ don't add `createCursorKeys()`.

**Warning signs:** Melee fires twice per press.

---

### Pitfall 2: Projectile Rotation vs. Velocity Direction

**What goes wrong:** `laserBlue1.png` is 38×100px — taller than wide, oriented vertically in the sprite sheet. If you set `bullet.setVelocity(vx, vy)` but don't also rotate the sprite to match the travel direction, the laser visually flies sideways.

**How to avoid:** Set rotation to match velocity angle:
```javascript
bullet.setRotation(angle); // same angle used for setVelocity
```
The laserBlue1.png art likely faces upward (north), so the correct rotation offset may be `angle + Math.PI/2` depending on sprite orientation. Must verify in browser.

[ASSUMED: laserBlue1.png faces upward in the sprite sheet, needing a +PI/2 offset. Risk if wrong: bullet flies at 90° off aim direction. Fix: adjust offset constant.]

---

### Pitfall 3: Zone Static Bodies Don't Trigger `physics.add.overlap` Unless `body.enable = true`

**What goes wrong:** `physics.add.existing(zone, true)` creates a static body on the zone. If the zone was added to `buildingGroup` before the bullet physics group was created, the overlap registration correctly catches both. However, `physics.add.overlap` for Zone-based bodies requires the Zone's body to NOT be explicitly disabled (which can happen if you call `zone.body.setEnable(false)` somewhere).

**How to avoid:** Don't disable building zone bodies. The Phase 4 pattern never disables them. This is a carry-forward caution rather than a new action.

**Warning signs:** Bullets pass through buildings without destroying.

---

### Pitfall 4: `getFirstDead(true, x, y, key)` Creates With Wrong Texture Key

**What goes wrong:** When the pool is empty and `createIfNull = true`, `getFirstDead` creates a new sprite. The `key` parameter defaults to the group's `defaultKey` if not passed. If `defaultKey` was not set in the group config, the sprite is created without a texture.

**How to avoid:** Always pass the texture key explicitly:
```javascript
const bullet = this.bulletGroup.getFirstDead(true, x, y, 'laserBlue1');
```
OR set `defaultKey: 'laserBlue1'` in the group config object.

[VERIFIED: Context7 /phaserjs/phaser skills/groups-and-containers/SKILL.md — getFirstDead signature]

---

### Pitfall 5: `bullet.body` is `null` After `killAndHide`

**What goes wrong:** After `killAndHide(bullet)`, the bullet is inactive. Its `body` still exists but the body is disabled. Checking `bullet.body.velocity` in the per-frame update loop (before the `if (!bullet.active) return` guard) will not crash but produces misleading velocity reads.

**How to avoid:** Always guard with `if (!bullet.active) return` as the FIRST check in the each-callback. Call `bullet.body.stop()` immediately after `killAndHide` to zero the velocity so it doesn't drift if briefly re-enabled.

---

### Pitfall 6: Floating Text Renders in Camera-Fixed Screen Space

**What goes wrong:** `this.add.text` creates a world-space object that scrolls with the camera by default. If `setScrollFactor(0)` is accidentally called (or the text is added to UIScene instead of WorldScene), it won't appear at the enemy's world position.

**How to avoid:** Create floating numbers in WorldScene (NOT UIScene). Do NOT call `setScrollFactor(0)`. Default scroll factor is 1 — the text follows the world correctly and will scroll out of view as the camera moves, which is the correct behavior for world-space damage numbers.

---

### Pitfall 7: Melee Hits Enemies BEHIND Player Due to Wrong Facing Angle

**What goes wrong:** `player.sprite.rotation` in Phaser is set to `angle - Math.PI/2` (where angle is the raw `Angle.Between` result). The "facing angle" for the arc check must reverse this offset: `facingAngle = player.sprite.rotation + Math.PI/2`. Using `player.sprite.rotation` directly as the center of the arc puts the arc offset by 90°.

**How to avoid:** Always reconstruct the geometric facing angle from the stored rotation with the inverse offset. Document this clearly in MeleeAttack.js with a comment.

---

### Carry-Forward Pitfalls from Phase 4

- **`pointer.updateWorldPoint(camera)` required before reading `worldX/worldY` in update loop** [VERIFIED: Phase 4 RESEARCH.md Pitfall 1]
- **`setTint` is WebGL-only; Canvas renderer ignores it silently** — acceptable for v1 [VERIFIED: Phase 4 RESEARCH.md Pitfall 7]
- **Animation guard: `if (!this.anims.exists(key))`** — applies if any combat animation is added [VERIFIED: STATE.md locked decision, INFRA-03]
- **All constants from `constants.js`** — add `MELEE_RANGE`, `MELEE_ARC_DEG`, `BULLET_SPEED`, `BULLET_RANGE`, `MELEE_COOLDOWN_MS`, `MELEE_DAMAGE`, `BULLET_DAMAGE`; never inline [VERIFIED: STATE.md locked decision]

---

## Asset Inventory (Phase 5 Specific)

| Asset | Key | Path | Dimensions | Status |
|-------|-----|------|------------|--------|
| Laser projectile | `'laserBlue1'` | `src/assets/alien/laserBlue1.png` | 38×100px, RGBA | Preloaded in PreloadScene [VERIFIED] |
| Gunshot sound | `'laser_fire'` | `src/assets/audio/laser_fire.ogg` | Mono, 44100Hz, Vorbis | Preloaded in PreloadScene [VERIFIED] |
| Melee hit sound | `'melee_hit'` | `src/assets/audio/melee_hit.ogg` | Stereo, 44100Hz, Vorbis | Preloaded in PreloadScene [VERIFIED] |

No new asset loads are required in Phase 5. All three assets were added in PreloadScene with Phase 5 in mind.

---

## Constants to Add to `src/constants.js`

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

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | None — browser-only; no automated test runner |
| Config file | none |
| Quick run command | Open `index.html` in browser; check DevTools console |
| Full suite command | Manual walkthrough of all success criteria below |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Verification Method |
|--------|----------|-----------|---------------------|
| MLEE-01 | Melee fires on F and Space press | manual/smoke | Press F near dummy enemy — combat feedback triggers; repeat with Space |
| MLEE-02 | Arc is ±45° at 70px | manual | Position player at exact distances/angles from dummy; confirm hits and misses |
| MLEE-03 | 500ms cooldown enforced | manual | Rapid-press F — second attack should be ignored until 500ms elapsed; add console.log to confirm |
| MLEE-04 | 25 damage to all in arc | manual | Check dummy.hp after melee; should be 60-25=35 |
| RANG-01 | Projectile fires on left-click | manual/smoke | Left-click — bullet sprite appears at player position |
| RANG-02 | Bullet uses laserBlue1.png | visual | Bullet sprite is the blue laser image |
| RANG-03 | Bullet destroys at 600px | manual | Fire at open space — bullet disappears at ~600px; verify with `distanceTravelled` console.log |
| RANG-04 | Bullet destroys on building hit | manual | Fire at building wall — bullet disappears on contact |
| RANG-05 | Unlimited ammo | manual | Fire continuously — no "out of ammo" state |
| FDBK-01 | Enemy flash tint 120ms | visual | Hit dummy — sprite briefly turns red/white |
| FDBK-02 | Floating number at hit position | visual | Damage number floats up and fades over ~800ms |
| FDBK-03 | Melee sound plays | audio | Press F near dummy — audible impact sound |
| FDBK-04 | Gunshot sound plays | audio | Left-click — gunshot sound immediately on click (<50ms subjective) |

### Browser Console Test Commands

```javascript
// After game loads — access WorldScene:
const ws = game.scene.getScene('World');

// Check dummy enemy HP after melee hit:
ws.dummyEnemies[0].hp;  // expected: 75 -> 50 -> 25 -> 0 per hit

// Force-fire a projectile toward world center:
ws.projectile.fireAt(ws.player.sprite.x, ws.player.sprite.y, 0);

// Check bullet group active count:
ws.bulletGroup.countActive(true);
```

### Wave 0 Gaps

- [ ] `src/combat/MeleeAttack.js` — new file (MLEE-01 through MLEE-04)
- [ ] `src/combat/Projectile.js` — new file (RANG-01 through RANG-05)
- [ ] `src/combat/CombatFeedback.js` — new file (FDBK-01, FDBK-02)
- [ ] New constants in `src/constants.js` — 8 new exports listed above

---

## Environment Availability

Step 2.6: SKIPPED — Phase 5 is WorldScene.js + new src/combat/ class files using Phaser APIs already loaded from CDN. No new external tools, CLIs, services, or runtimes required.

---

## Security Domain

No user-supplied data processed as executable content; no network requests beyond the already-loaded CDN; no secrets. ASVS categories not applicable.

| ASVS Category | Applies | Rationale |
|---------------|---------|-----------|
| V5 Input Validation | No | Keyboard/mouse input drives physics velocity and arc math — Phaser sanitizes raw input events; all values are numbers used internally |
| V6 Cryptography | No | No secrets or encryption |

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `laserBlue1.png` sprite art faces upward (north), requiring `angle + Math.PI/2` rotation offset to align with velocity direction | Pitfall 2, Pattern 2 | Bullet sprite flies at 90° offset from aim; fix by adjusting or removing offset |
| A2 | Dummy enemy sprite key `'zoimbie1_stand.png'` is correct spelling (typo is canonical in the XML) | Pattern 10 | Sprite shows missing texture placeholder; fix: verify exact key from spritesheet_characters.xml |
| A3 | `physics.add.overlap(bulletGroup, buildingGroup, ...)` fires correctly when buildingGroup uses Zone + static body (same setup as Phase 4 collider) | Pattern 4 | Bullets pass through buildings silently; fix: switch to `physics.add.collider` or use `staticGroup.create()` with 1×1 pixel image |
| A4 | Phase 6 enemy API will conform to the `{ x, y, hp, sprite, takeDamage(amount) }` interface shape defined in the dummy enemy | Pattern 10 | MeleeAttack.js requires refactor in Phase 6; mitigation: document the interface explicitly as a contract |

---

## Open Questions

1. **Facing angle offset for arc check:**
   - What we know: `player.sprite.rotation = Angle.Between(...) - PI/2` per Phase 4 implementation
   - What's unclear: Whether the reconstructed facing angle `rotation + PI/2` is exact or has accumulated drift
   - Recommendation: Add a debug draw (thin arc lines via `gfx.strokeCircle`) during Task smoke-test to visually verify the arc sector is positioned correctly

2. **buildingGroup availability at Projectile setup time:**
   - What we know: `buildingGroup` is created in `worker.onmessage` (async, after `create()`)
   - What's unclear: Whether `physics.add.overlap(bulletGroup, buildingGroup)` can be registered in `create()` before `buildingGroup` exists
   - Recommendation: Register the bullet-building overlap INSIDE `worker.onmessage` alongside the existing collider registrations, not in `create()`

3. **Bullet pool size (maxSize: 20) sufficient:**
   - What we know: Player fires on every left-click; 600px range at 600px/s = 1 second flight time
   - What's unclear: Whether click-spamming can exhaust 20 bullets simultaneously
   - Recommendation: 20 is enough — max theoretical simultaneous bullets is clicks-per-second × 1s flight. At 20 clicks/second (machine-gun clicking), pool is exact limit. Acceptable for v1; increase to 30 if needed.

---

## Sources

### Primary (HIGH confidence)
- [VERIFIED: Context7 /phaserjs/phaser skills/physics-arcade/SKILL.md] — physics.add.group, getFirstDead, killAndHide, setVelocity, physics.add.overlap, collider callbacks
- [VERIFIED: Context7 /phaserjs/phaser skills/tweens/SKILL.md] — tweens.add config, onComplete, duration, ease, alpha, y properties
- [VERIFIED: Context7 /phaserjs/phaser skills/text-and-bitmaptext/SKILL.md] — add.text, setText, setOrigin, setDepth
- [VERIFIED: Context7 /phaserjs/phaser skills/audio-and-sound/SKILL.md] — sound.play, WebAudio vs HTML5 Audio, autoplay unlock, simultaneous playback
- [VERIFIED: Context7 /phaserjs/phaser skills/geometry-and-math/SKILL.md] — Phaser.Math.Angle.Between, Phaser.Math.Distance.Between, Phaser.Math.Angle.Wrap, RadToDeg
- [VERIFIED: Context7 /phaserjs/phaser skills/input-keyboard-mouse-touch/SKILL.md] — addKey, JustDown, pointerdown event
- [VERIFIED: Context7 /phaserjs/phaser skills/groups-and-containers/SKILL.md] — getFirstDead, killAndHide, group.children.each
- [VERIFIED: src/scenes/PreloadScene.js] — laserBlue1, laser_fire, melee_hit all preloaded
- [VERIFIED: file command on src/assets/] — laserBlue1.png: 38×100px; laser_fire.ogg and melee_hit.ogg: Ogg Vorbis confirmed
- [VERIFIED: src/entities/Player.js] — takeDamage() pattern (setTint + delayedCall); Player.sprite.rotation convention
- [VERIFIED: src/scenes/WorldScene.js] — buildingGroup wiring location (worker.onmessage); scene structure
- [VERIFIED: Phase 4 RESEARCH.md] — Zone + static body pattern; pointer.updateWorldPoint requirement; setTint WebGL-only constraint

### Secondary (MEDIUM confidence)
- [CITED: Phaser 3 docs — AudioContext autoplay unlock handled automatically by Phaser; WebAudio path sub-25ms latency typical on modern browsers]

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — no new libraries; all APIs verified via Context7 for Phaser 3.90.0
- Melee arc math: HIGH — manual polar math is correct and verified; Phaser Geom has no sector type
- Projectile pooling: HIGH — getFirstDead/killAndHide pattern verified in Context7
- Floating text VFX: HIGH — add.text + tweens.add verified; identical pattern to established Phaser idiom
- Audio latency: MEDIUM — WebAudio sub-50ms confirmed by Phaser docs; exact latency depends on OS audio buffer size (not controllable)
- Bullet sprite orientation: LOW — assumed upward-facing; must verify in browser during smoke-test
- Dummy enemy interface for Phase 6 compatibility: LOW — interface design, no prior precedent

**Research date:** 2026-05-16
**Valid until:** 2026-06-16

---

## RESEARCH COMPLETE
