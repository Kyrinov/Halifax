# Phase 7: Districts, Spawner & HUD — Pattern Map

**Mapped:** 2026-05-16
**Files analyzed:** 4
**Analogs found:** 4 / 4

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `src/constants.js` | config | static | `src/constants.js` (existing body) | exact |
| `src/scenes/WorldScene.js` | scene/controller | event-driven + CRUD | `src/scenes/WorldScene.js` (existing methods) | exact |
| `src/scenes/UIScene.js` | scene/view | event-driven | `src/combat/CombatFeedback.js` (tween pattern) | role-partial; tween pattern match |
| `src/entities/Player.js` | entity | request-response | `src/entities/Player.js` (existing takeDamage) | exact |

---

## Pattern Assignments

---

### `src/constants.js` — add DISTRICTS array + DOWNTOWN_SPAWN

**Analog:** `src/constants.js` existing export block

**Imports pattern** — no imports; file is pure exports. All values are named `export const`.

**Core pattern** (lines 1–37, full file):
```javascript
// Pattern: every world-geometry or tuning constant is a named export.
// Arrays of config objects follow the same flat export at top level.
// Never inline these values in scene files.
export const WORLD_W = 7566;
export const WORLD_H = 5730;
export const BOUNDS = { minLat: ..., maxLon: ... };
export const SPAWN_MIN_DIST = 400;
```

**Addition target — append after existing combat constants:**
```javascript
// Districts — Phase 7
// Geometry: 2×2 quadrant split at x=4500, y=3000 (verified Downtown contains spawn 3800,2700)
// Unlock state is NOT stored here — WorldScene owns _unlockedDistricts Set to avoid
// ES module mutation persisting across scene restarts (see RESEARCH pitfall 2).
export const DISTRICTS = [
  {
    id: 'downtown',
    name: 'Downtown',
    x1: 0,    y1: 0,    x2: 4500, y2: 3000,
    killThreshold: 0,
    enemies: [{ type: 'zombie', count: 5 }],
  },
  {
    id: 'northEnd',
    name: 'North End',
    x1: 4500, y1: 0,    x2: 7566, y2: 3000,
    killThreshold: 10,
    enemies: [{ type: 'zombie', count: 3 }, { type: 'robot', count: 3 }],
  },
  {
    id: 'southEnd',
    name: 'South End',
    x1: 0,    y1: 3000, x2: 4500, y2: 5730,
    killThreshold: 25,
    enemies: [{ type: 'robot', count: 5 }],
  },
  {
    id: 'waterfront',
    name: 'Waterfront',
    x1: 4500, y1: 3000, x2: 7566, y2: 5730,
    killThreshold: 45,
    enemies: [{ type: 'robot', count: 3 }, { type: 'alien', count: 3 }],
  },
];

export const DOWNTOWN_SPAWN = { x: 3800, y: 2700 };
```

---

### `src/scenes/WorldScene.js` — district detection, spawner redesign, registry sync, respawn

**Analog:** `src/scenes/WorldScene.js` — existing `spawnInitialEnemies()`, `getAllActiveEnemies()`, `spawnEnemy()`, kill overlap callbacks

**Imports addition** (line 12 — extend the existing import from `../constants.js`):
```javascript
// Before (line 10–12):
import {
  WORLD_W, WORLD_H, MELEE_DAMAGE, BULLET_DAMAGE,
  ENEMY_BULLET_DAMAGE, SPAWN_MIN_DIST, ENEMY_ACTIVE_RANGE, ZOMBIE_CONTACT_DPS,
} from '../constants.js';

// After — add DISTRICTS and DOWNTOWN_SPAWN to the destructure:
import {
  WORLD_W, WORLD_H, MELEE_DAMAGE, BULLET_DAMAGE,
  ENEMY_BULLET_DAMAGE, SPAWN_MIN_DIST, ENEMY_ACTIVE_RANGE, ZOMBIE_CONTACT_DPS,
  DISTRICTS, DOWNTOWN_SPAWN,
} from '../constants.js';
```

**Constructor additions** (after line 50, inside constructor body):
```javascript
// Add alongside existing null-initialized fields:
this._currentDistrict    = null;
this._unlockedDistricts  = new Set(['downtown']);
this._visitedDistricts   = new Set(['downtown']); // 'downtown' pre-visited — no banner at start
```

**Registry init pattern** — copy from existing `this.registry.set('kills', 0)` at line 153; add the new keys immediately after:
```javascript
// Lines 153–154 (existing + new, inside worker.onmessage after player is created):
this.registry.set('kills', 0);
this.registry.set('hp', 100);
this.registry.set('maxHp', 100);
this.registry.set('districtName', 'Downtown');
this.registry.set('playerDied', false);
this.spawnDistrictEnemies(DISTRICTS[0]); // replaces spawnInitialEnemies()
```

**Core spawner pattern** — replaces `spawnInitialEnemies()` (lines 340–368); copy the distance-guard loop structure, substitute `Phaser.Math.Between` for fixed candidates:
```javascript
// Analog: spawnInitialEnemies() lines 340–368
// New method — same distance guard, same spawnEnemy() call, same Phaser.Math utilities:
spawnDistrictEnemies(district) {
  const padding = 100;
  for (const entry of district.enemies) {
    let spawned = 0;
    let attempts = 0;
    while (spawned < entry.count && attempts < 30) {
      attempts++;
      const x = Phaser.Math.Between(district.x1 + padding, district.x2 - padding);
      const y = Phaser.Math.Between(district.y1 + padding, district.y2 - padding);
      const dist = Phaser.Math.Distance.Between(
        this.player.sprite.x, this.player.sprite.y, x, y
      );
      if (dist < SPAWN_MIN_DIST) continue;
      this.spawnEnemy(entry.type, x, y);
      spawned++;
    }
  }
}
```

**District detection pattern** — copy the `getAllActiveEnemies()` null-guard style (line 377) and per-group loop structure; apply to per-frame AABB:
```javascript
// Analog: getAllActiveEnemies() lines 376–403 — same early return on !this.player guard
_checkDistrict() {
  if (!this.player) return;
  const px = this.player.sprite.x;
  const py = this.player.sprite.y;
  for (const district of DISTRICTS) {
    if (!this._unlockedDistricts.has(district.id)) continue;
    // Exclusive upper bound (< x2/y2) prevents double-match at borders
    if (px >= district.x1 && px < district.x2 && py >= district.y1 && py < district.y2) {
      if (this._currentDistrict !== district.id) {
        this._currentDistrict = district.id;
        // Banner: only emit on first visit (WorldScene owns visited state — RESEARCH pitfall 2)
        if (!this._visitedDistricts.has(district.id)) {
          this._visitedDistricts.add(district.id);
          this.registry.set('districtName', district.name);
        }
      }
      return;
    }
  }
}
```

**District unlock pattern** — mirrors `registry.inc('kills', 1)` call sites; insert after each kill increment:
```javascript
// After every this.registry.inc('kills', 1) call (3 sites: zombie/robot/alien bullet overlaps, melee):
const kills = this.registry.get('kills');
this._checkDistrictUnlock(kills);

// New method:
_checkDistrictUnlock(kills) {
  for (const district of DISTRICTS) {
    if (this._unlockedDistricts.has(district.id)) continue;
    if (kills >= district.killThreshold) {
      this._unlockedDistricts.add(district.id);
      this.spawnDistrictEnemies(district);
      // Banner fires automatically when player walks in (_checkDistrict sees !_visitedDistricts)
    }
  }
}
```

**Registry HP sync pattern** — insert after EVERY `this.player.takeDamage(...)` call. There are three call sites:
- Line 226: `this.player.takeDamage(ENEMY_BULLET_DAMAGE);` (enemy bullet overlap)
- ~Line 431: zombie contact damage accumulator `this.player.takeDamage(dmg);`
- Any future melee-from-enemy call sites

```javascript
// After EACH takeDamage call (copy this block verbatim at all 3 sites):
this.registry.set('hp', this.player.hp);
if (this.player.hp === 0 && !this.registry.get('playerDied')) {
  this.registry.set('playerDied', true);
}
```

**update() addition** — add `_checkDistrict()` call after `this.player.update(...)` (line 408), following the same pattern as `getAllActiveEnemies()` which runs immediately after:
```javascript
// Lines 408–411 (existing + new call):
this.player.update(this.wasd, this.pointer, this.collisionIndex, delta);
this._checkDistrict(); // Phase 7: AABB district detection (O(4), negligible cost)
const activeEnemies = this.getAllActiveEnemies();
```

**Respawn method** — new method; follows `takeDamage()` scene helper pattern (lines 283–285):
```javascript
// Analog: WorldScene.takeDamage() helper lines 283–285 — same "if player exists" guard style
respawn() {
  this.player.hp = 100;
  this.registry.set('hp', 100);
  this.registry.set('playerDied', false);
  const spawnX = this.spawnPoint ? this.spawnPoint.x : DOWNTOWN_SPAWN.x;
  const spawnY = this.spawnPoint ? this.spawnPoint.y : DOWNTOWN_SPAWN.y;
  this.player.sprite.setPosition(spawnX, spawnY);
  this._zombieContactAccum = 0;
  // Camera follow resumes automatically — startFollow() already set in worker.onmessage
}
```

---

### `src/scenes/UIScene.js` — full HUD implementation (replaces empty stub)

**Analog (tween pattern):** `src/combat/CombatFeedback.js` lines 45–52 — `scene.tweens.add()` with `targets`, `duration`, `ease`, `onComplete` structure. UIScene's banner and ghost-bar tweens copy this exact call shape.

**Analog (Graphics):** `src/scenes/WorldScene.js` `renderMap()` lines 251–261 — `this.add.graphics()`, `fillStyle()`, `fillRect()` / `fillPoints()`.

**Analog (text style):** `src/combat/CombatFeedback.js` lines 34–40 — `scene.add.text()` with `fontFamily: 'monospace'`, `color`, `stroke`, `strokeThickness`.

**Analog (registry event cleanup):** RESEARCH.md confirmed pattern — pair every `registry.events.on(key, fn)` with `this.events.once('shutdown', () => registry.events.off(key, fn))`.

**Full create() structure to implement:**

```javascript
// UIScene.create() — full replacement for empty stub
// UIScene NEVER calls this.cameras.main.startFollow() — fixed camera is default behavior.
// All positioning uses this.scale.width / this.scale.height (responsive to window size).
create() {
  const W = this.scale.width;
  const H = this.scale.height;

  // === HEALTH BAR (HUD-01) ===
  // Analog: WorldScene.renderMap() gfx.fillStyle + gfx.fillRect pattern
  const BAR_X = 20, BAR_Y = 20, BAR_W = 200, BAR_H = 20;
  this._hpBarBg      = this.add.graphics();
  this._hpGhostBar   = this.add.graphics();
  this._hpCurrentBar = this.add.graphics();

  this._hpBarBg.fillStyle(0x000000, 0.6);
  this._hpBarBg.fillRect(BAR_X - 2, BAR_Y - 2, BAR_W + 4, BAR_H + 4);

  const initHp = this.registry.get('hp') ?? 100;
  this._hpState = { ghost: initHp, current: initHp, maxHp: 100 };

  this._drawBars = () => {
    const maxHp = this._hpState.maxHp;
    this._hpGhostBar.clear();
    this._hpGhostBar.fillStyle(0xff8800, 0.7);
    this._hpGhostBar.fillRect(BAR_X, BAR_Y, BAR_W * (this._hpState.ghost / maxHp), BAR_H);
    this._hpCurrentBar.clear();
    this._hpCurrentBar.fillStyle(0x00cc66, 1);
    this._hpCurrentBar.fillRect(BAR_X, BAR_Y, BAR_W * (this._hpState.current / maxHp), BAR_H);
  };
  this._drawBars();

  // Analog: CombatFeedback.floatNumber tweens.add() — same targets/duration/onUpdate shape
  const onHpChange = (_parent, value) => {
    this._hpState.current = value;
    this._drawBars();
    if (this._ghostTween) this._ghostTween.stop();
    this._ghostTween = this.tweens.add({
      targets: this._hpState,
      ghost: value,
      duration: 600,
      delay: 400,
      ease: 'Linear',
      onUpdate: () => this._drawBars(),
    });
  };
  this.registry.events.on('changedata-hp', onHpChange);
  this.events.once('shutdown', () => this.registry.events.off('changedata-hp', onHpChange));

  // === KILL COUNTER + LEVEL (HUD-02) ===
  // Analog: CombatFeedback.floatNumber add.text() — same font/color style conventions
  const initKills = this.registry.get('kills') ?? 0;
  this._killText  = this.add.text(20, 55, 'Kills: ' + initKills,
    { font: '16px monospace', fill: '#ffffff' });
  this._levelText = this.add.text(20, 75, 'Level: ' + (Math.floor(initKills / 15) + 1),
    { font: '16px monospace', fill: '#ffff00' });

  const onKillsChange = (_parent, kills) => {
    this._killText.setText('Kills: ' + kills);
    this._levelText.setText('Level: ' + (Math.floor(kills / 15) + 1));
  };
  this.registry.events.on('changedata-kills', onKillsChange);
  this.events.once('shutdown', () => this.registry.events.off('changedata-kills', onKillsChange));

  // === DISTRICT BANNER (DIST-04) ===
  // Analog: CombatFeedback.floatNumber tweens.add with alpha + onComplete destroy pattern
  // Here: alpha tween with hold+yoyo instead of destroy — text object is reused.
  this._bannerText = this.add.text(
    W / 2, H * 0.15, '',
    { font: 'bold 32px sans-serif', fill: '#ffffff', stroke: '#000000', strokeThickness: 4 }
  ).setOrigin(0.5, 0.5).setAlpha(0);

  const onDistrictChange = (_parent, name) => {
    this._bannerText.setText(name);
    this.tweens.killTweensOf(this._bannerText);
    this.tweens.add({
      targets: this._bannerText,
      alpha: { from: 0, to: 1 },
      ease: 'Linear',
      duration: 300,
      hold: 1400,   // pause at alpha=1 before yoyo (Phaser 3.90.0 — see RESEARCH pitfall 7 fallback)
      yoyo: true,
      repeat: 0,
      onComplete: () => { this._bannerText.setAlpha(0); },
    });
  };
  this.registry.events.on('changedata-districtName', onDistrictChange);
  this.events.once('shutdown', () => this.registry.events.off('changedata-districtName', onDistrictChange));

  // === YOU DIED OVERLAY (HUD-03) ===
  // this.add.rectangle() used for overlay — Graphics not interactive (RESEARCH pitfall 5)
  // this.add.text().setInteractive() used for button — has well-defined hit bounds
  this._diedOverlay = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.75).setVisible(false);
  this._diedText = this.add.text(
    W / 2, H / 2 - 60, 'You Died',
    { font: 'bold 64px sans-serif', fill: '#ff4444' }
  ).setOrigin(0.5, 0.5).setVisible(false);

  this._respawnBtn = this.add.text(
    W / 2, H / 2 + 40, '[ Respawn ]',
    { font: '28px monospace', fill: '#ffffff', backgroundColor: '#333333', padding: { x: 16, y: 8 } }
  ).setOrigin(0.5, 0.5).setVisible(false).setInteractive();

  this._respawnBtn.on('pointerup', () => {
    this._diedOverlay.setVisible(false);
    this._diedText.setVisible(false);
    this._respawnBtn.setVisible(false);
    this.registry.set('playerDied', false);
    this.registry.set('hp', 100);
    const worldScene = this.scene.get('World');
    if (worldScene) worldScene.respawn();
  });

  const onPlayerDied = (_parent, value) => {
    if (value === true) {
      this._diedOverlay.setVisible(true);
      this._diedText.setVisible(true);
      this._respawnBtn.setVisible(true);
    }
  };
  this.registry.events.on('changedata-playerDied', onPlayerDied);
  this.events.once('shutdown', () => this.registry.events.off('changedata-playerDied', onPlayerDied));
}
```

---

### `src/entities/Player.js` — takeDamage() (read-only; no modification needed)

**Verdict:** No changes to Player.js. The HP sync to registry is handled at the call sites in WorldScene (Option A from RESEARCH.md). Player.takeDamage() (lines 77–87) remains unchanged.

**Reference — existing takeDamage signature** (lines 77–87):
```javascript
// Player.takeDamage(amount) — floors at 0, flashes sprite
// WorldScene MUST call registry.set('hp', this.player.hp) after every call to this method.
takeDamage(amount) {
  this.hp -= amount;
  if (this.hp < 0) this.hp = 0;
  this.sprite.setTint(0xff4444);
  this.scene.time.delayedCall(150, () => { this.sprite.clearTint(); });
}
```

---

## Shared Patterns

### Registry event subscription + cleanup
**Source:** RESEARCH.md (verified Phaser 3.90.0 canonical pattern)
**Apply to:** All registry listeners in UIScene.create()
```javascript
// Pair EVERY registry.events.on() with a shutdown cleanup to prevent double-subscribe
// if UIScene is ever restarted (registry lives on Game object, survives scene restarts).
this.registry.events.on('changedata-KEY', handlerFn);
this.events.once('shutdown', () => {
  this.registry.events.off('changedata-KEY', handlerFn);
});
```

### Tween call shape
**Source:** `src/combat/CombatFeedback.js` lines 45–52
**Apply to:** ghost bar tween, district banner tween in UIScene
```javascript
scene.tweens.add({
  targets: targetObject,
  propertyName: targetValue,
  duration: 800,
  ease: 'Power1',
  onComplete: () => { /* cleanup */ },
});
```

### Phaser.time.delayedCall (scene timer — NOT setTimeout)
**Source:** `src/entities/Player.js` lines 83–86; `src/combat/CombatFeedback.js` lines 19–21
**Apply to:** Any timer-based logic in WorldScene or UIScene
```javascript
// Use scene timer so it pauses when scene pauses — setTimeout does not.
this.scene.time.delayedCall(durationMs, () => { /* callback */ });
```

### Null guard before player access
**Source:** `src/scenes/WorldScene.js` line 406 (`if (!this.player) return;`) and line 377
**Apply to:** `_checkDistrict()`, `_checkDistrictUnlock()`, any new update() helpers
```javascript
// WorldScene.update() already has top-level guard at line 406.
// Private helper methods called from update() must repeat the guard if callable standalone.
if (!this.player) return;
```

### Registry write (WorldScene → UIScene one-way)
**Source:** `src/scenes/WorldScene.js` line 153 (`this.registry.set('kills', 0)`)
**Apply to:** All registry writes in WorldScene (hp, maxHp, kills, districtName, playerDied)
```javascript
// WorldScene is the sole WRITER. UIScene only reads via registry.events.on().
// Direct scene references (scene.get('World').someField) are only acceptable in the
// Respawn button handler — not for ongoing state reads.
this.registry.set('keyName', value);
```

---

## No Analog Found

All Phase 7 files have direct analogs in the existing codebase. No new patterns from RESEARCH.md external sources are required beyond what is already established by the project.

---

## Metadata

**Analog search scope:** `src/scenes/`, `src/entities/`, `src/combat/`, `src/constants.js`
**Files scanned:** 5 source files read in full
**Pattern extraction date:** 2026-05-16
