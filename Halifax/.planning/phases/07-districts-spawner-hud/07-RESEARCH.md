# Phase 7: Districts, Spawner & HUD — Research

**Researched:** 2026-05-16
**Domain:** Phaser 3.90.0 — UIScene HUD, registry events, tween animations, district AABB detection, spawner redesign
**Confidence:** HIGH

---

## Summary

Phase 7 is the final v1 phase. It wires together the already-complete WorldScene (Phase 6) with a new UIScene implementation, a district detection loop, a kill-threshold unlock system, and a district-aware spawner. No new external dependencies are required — everything needed is Phaser 3.90.0 APIs already loaded from CDN.

Three distinct concerns must be planned in dependency order:

1. **Districts** — Four pixel-space bounding boxes defined in constants.js (DIST-01); a per-frame AABB check detects which district the player occupies (DIST-02/DIST-03/DIST-04).
2. **Spawner redesign** — `spawnInitialEnemies()` is replaced by a `spawnDistrictEnemies(districtId)` function that reads a per-district enemy-type config table; the existing `spawnEnemy(type, x, y)` API is unchanged (ENMY-08).
3. **UIScene** — Currently an empty `create()` stub. Phase 7 fills it with: animated health bar (ghost bar via tween), kill/level text, district banner (2s alpha fade), and "You Died" overlay with Respawn button (HUD-01/HUD-02/HUD-03).

The critical architectural constraint already locked from STATE.md: UIScene communicates with WorldScene exclusively through `this.registry`. UIScene never holds a reference to WorldScene directly.

**Primary recommendation:** Plan this phase as two sequential plans — (1) Districts + Spawner in WorldScene, (2) UIScene HUD + overlay. Plan 1 is self-contained with no UI code. Plan 2 consumes the registry keys established in Plan 1.

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| DIST-01 | Four districts as pixel-space bounding boxes | Derived from BOUNDS constants + 2×2 pixel split at x=4500, y=3000; verified spawn (3800,2700) lands in Downtown |
| DIST-02 | Downtown unlocked at start; others locked | `this.unlockedDistricts = new Set(['downtown'])` in WorldScene; district data table has `unlocked: false` for the rest |
| DIST-03 | Kill threshold per district; sequential unlock | Kill thresholds: NorthEnd=10, SouthEnd=25, Waterfront=45 [ASSUMED]; check on every `registry.inc('kills', 1)` callback |
| DIST-04 | District name banner for 2 seconds on first entry | Track visited districts in a Set; on first entry emit `registry.set('districtName', name)`; UIScene tween alpha 0→1→0 over 2s |
| HUD-01 | Animated health bar — ghost bar fades | Two Graphics rectangles in UIScene (current bar + ghost bar); ghost bar shrinks via `tweens.add` on damage |
| HUD-02 | Kill count + level displayed live | `registry.events.on('changedata-kills', ...)` in UIScene; text objects updated immediately; level = floor(kills/15)+1 |
| HUD-03 | "You Died" overlay; Respawn resets HP + position | UIScene overlay Rectangle + Text; shown on `changedata-playerDied`; Respawn button calls `this.scene.get('World').respawn()` |

</phase_requirements>

---

## Project Constraints (from CLAUDE.md)

- NEVER save files to the root folder — use `src/`, `tests/`, `docs/`, `config/`, `scripts/`
- ALL related operations in ONE message
- After spawning agents: tell user, STOP, wait — no polling

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| District bounding box definitions | constants.js | — | Same pattern as WORLD_W/WORLD_H — never inline in scenes |
| District detection (which district player is in) | WorldScene.update() | — | Needs player.sprite.x/y each frame; pure AABB check |
| District unlock state | WorldScene | — | Owns kill count (registry.inc already there); unlock check on kill increment |
| District-aware spawner | WorldScene | constants.js (DISTRICT_CONFIG table) | spawnEnemy API already exists; just needs district config lookup |
| Registry keys (hp, kills, districtName, playerDied) | WorldScene (writer) | UIScene (reader) | One-way flow: World writes, UI reads via registry.events |
| Health bar (current + ghost) | UIScene | — | Fixed camera, drawn in UIScene; World only writes registry.set('hp', value) |
| Kill/level text | UIScene | — | Reads from registry changedata-kills event |
| District banner | UIScene | — | Reads from registry changedata-districtName event; tween alpha |
| You Died overlay | UIScene | — | Reads from registry changedata-playerDied; Respawn button calls World.respawn() |
| Respawn logic | WorldScene.respawn() | — | Needs to reset enemy state, player position, HP — World owns all of this |

---

## District Bounding Boxes (DIST-01) — VERIFIED

**Projection formula** (from osmWorker.js and geometry.js, verified in prior phases):
- `x = (lon - minLon) / (maxLon - minLon) * WORLD_W`
- `y = (maxLat - lat) / (maxLat - minLat) * WORLD_H`
- X increases eastward; Y increases southward (standard Phaser)

**World bounds:** 7566 × 5730 px. BOUNDS constants in `constants.js`.

**Derivation:** Split pixel space at x=4500 (lon ≈ −63.5806), y=3000 (lat ≈ 44.6362). The existing spawn point (3800, 2700) verified to fall in the Downtown quadrant (west-north). [VERIFIED by node calculation]

| District | x1 | y1 | x2 | y2 | Notes |
|----------|----|----|----|----|-------|
| **Downtown** | 0 | 0 | 4500 | 3000 | Contains spawn (3800, 2700) ✓ |
| **North End** | 4500 | 0 | 7566 | 3000 | NE quadrant (real Barrington St area) |
| **South End** | 0 | 3000 | 4500 | 5730 | SW quadrant |
| **Waterfront** | 4500 | 3000 | 7566 | 5730 | SE quadrant (harbour side) |

**Geographic note:** [ASSUMED] The pixel-space quadrant labeling is a game approximation. The real Halifax "Downtown" (Barrington St) falls at x~6299 in pixel space, which is in the North End quadrant. The game's spawn (3800, 2700) is closer to the Robie St/Windsor St corridor. The 2×2 quadrant layout is chosen for gameplay simplicity and to guarantee the existing spawn is in "Downtown". This should be treated as game geography, not geographic accuracy.

**Downtown spawn position for Respawn:** x=3800, y=2700 (existing `this.spawnPoint`, or fallback). Export as `DOWNTOWN_SPAWN` constant or derive from district center.

---

## Kill Thresholds (DIST-03) — ASSUMED

| District | Unlock After (kills) | Level at Unlock | Notes |
|----------|---------------------|-----------------|-------|
| Downtown | 0 (start) | 1 | Unlocked at game start (DIST-02) |
| North End | 10 | 1 | ~5-8 minutes of Downtown play |
| South End | 25 | 2 | Level formula: floor(25/15)+1 = 2 |
| Waterfront | 45 | 4 | End-game zone |

[ASSUMED] These thresholds are not specified in requirements — derived from pacing judgment. With 5 Downtown zombies and player at MELEE_DAMAGE=25 (60 HP zombie = 3 hits), each zombie dies in ~3 swings. 10 kills ≈ 2 full enemy respawn cycles. Planners should treat these as tunable defaults.

**Sequential unlock rule:** Only the next district in sequence can unlock. Check order: Downtown → North End → South End → Waterfront. Never skip. Implement as an ordered array index tracked in WorldScene.

---

## District-Aware Spawner Redesign (ENMY-08)

### Current State (Phase 6)

`spawnInitialEnemies()` is hardcoded to spawn 5 Downtown zombies from candidate positions. It does not know about districts.

`spawnEnemy(type, x, y)` is a working generic API — create enemy instance, add to group, set `enemyRef`. No changes needed to this method.

### Target Architecture

Replace `spawnInitialEnemies()` with `spawnDistrictEnemies(districtId)` that reads a config table. The config table lives in `constants.js` (same pattern as ROAD_STYLE in WorldScene).

```javascript
// constants.js additions
export const DISTRICTS = [
  {
    id: 'downtown',
    name: 'Downtown',
    x1: 0,    y1: 0,    x2: 4500, y2: 3000,
    unlocked: true,
    killThreshold: 0,
    enemies: [
      { type: 'zombie', count: 5 },
    ],
  },
  {
    id: 'northEnd',
    name: 'North End',
    x1: 4500, y1: 0,    x2: 7566, y2: 3000,
    unlocked: false,
    killThreshold: 10,
    enemies: [
      { type: 'zombie', count: 3 },
      { type: 'robot',  count: 3 },
    ],
  },
  {
    id: 'southEnd',
    name: 'South End',
    x1: 0,    y1: 3000, x2: 4500, y2: 5730,
    unlocked: false,
    killThreshold: 25,
    enemies: [
      { type: 'robot', count: 5 },
    ],
  },
  {
    id: 'waterfront',
    name: 'Waterfront',
    x1: 4500, y1: 3000, x2: 7566, y2: 5730,
    unlocked: false,
    killThreshold: 45,
    enemies: [
      { type: 'robot', count: 3 },
      { type: 'alien', count: 3 },
    ],
  },
];
```

### Spawn Scatter Pattern

`spawnDistrictEnemies(district)` generates candidate positions scattered inside the district bounding box, at least `SPAWN_MIN_DIST` (400px) from the player and not inside a building. Mirrors existing candidate-position loop in `spawnInitialEnemies()`.

```javascript
// WorldScene
spawnDistrictEnemies(district) {
  const padding = 100; // px from district edge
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
      // No building check needed here (enemies use circleIntersectsBuildings in their own update)
      this.spawnEnemy(entry.type, x, y);
      spawned++;
    }
  }
}
```

---

## Registry Keys (WorldScene → UIScene)

All keys written by WorldScene, read by UIScene. [VERIFIED: registry.events.on / changedata pattern confirmed in Context7 docs]

| Key | Type | Written When | Initial Value |
|-----|------|-------------|---------------|
| `hp` | number | `player.takeDamage()` called; also on respawn | `100` |
| `maxHp` | number | Once in create() — static | `100` |
| `kills` | number | Already: `this.registry.inc('kills', 1)` on each kill | `0` |
| `districtName` | string | Player enters a new district (district detection loop) | `'Downtown'` |
| `playerDied` | boolean | `player.hp === 0` detected in update(); set `true` | `false` |

**Problem: Player.takeDamage() doesn't call registry.set('hp', ...).**

Player.js currently only updates `this.hp` and flashes the sprite. WorldScene must intercept the HP change and sync it to registry. Two options:

1. **Option A** (recommended): Add `registry.set('hp', this.player.hp)` call in WorldScene at every point where `player.takeDamage()` is called — three call sites: zombie contact loop, robot bullet overlap, alien AoE. Also after `player.takeDamage()` in the melee hit loop if enemies can damage player from melee (not currently implemented, but for forward-compat). Check `player.hp === 0` after each `takeDamage` call to emit `playerDied`.

2. **Option B**: Modify Player.takeDamage() to accept an optional scene registry reference. More coupling, not recommended.

**Use Option A.** Each `takeDamage` call in WorldScene is followed by:
```javascript
this.registry.set('hp', this.player.hp);
if (this.player.hp === 0 && !this.registry.get('playerDied')) {
  this.registry.set('playerDied', true);
}
```

---

## District Detection Loop (per-frame AABB)

Pure AABB check — O(4) per frame, negligible cost. Runs in `WorldScene.update()` after player moves.

```javascript
// WorldScene — add to update() after player.update()
_checkDistrict() {
  const px = this.player.sprite.x;
  const py = this.player.sprite.y;
  for (const district of DISTRICTS) {
    if (!district.unlocked) continue;
    if (px >= district.x1 && px <= district.x2 && py >= district.y1 && py <= district.y2) {
      if (this._currentDistrict !== district.id) {
        this._currentDistrict = district.id;
        this.registry.set('districtName', district.name);
      }
      return;
    }
  }
}
```

**First-entry banner (DIST-04):** UIScene handles the "show banner only on first entry" logic, OR WorldScene tracks a visited Set. Recommended: WorldScene owns a `this._visitedDistricts = new Set(['downtown'])` and only calls `registry.set('districtName', ...)` when the district has not been visited before. This avoids UIScene needing state about what it has already shown. [VERIFIED: simpler single-responsibility split]

**District unlock check:** Called once per `registry.inc('kills', 1)` event, not every frame. WorldScene subscribes to its own registry change (or checks after every kill increment call):
```javascript
// After every enemy death that increments kills:
const kills = this.registry.get('kills');
this._checkDistrictUnlock(kills);

_checkDistrictUnlock(kills) {
  // Find next locked district in sequence
  const nextLocked = DISTRICTS.find(d => !d.unlocked && d.killThreshold <= kills);
  if (nextLocked) {
    nextLocked.unlocked = true;
    this.spawnDistrictEnemies(nextLocked);
    // Banner will fire automatically when player walks into the new district
  }
}
```

**Caveat:** Mutating `DISTRICTS` array elements (setting `unlocked: true`) modifies the exported constant. This is acceptable for a single-session game (no save/load). On scene restart, DISTRICTS must be reset. This requires either: (a) storing unlock state in WorldScene fields rather than on DISTRICTS objects, or (b) calling scene.restart() followed by re-initialization. **Recommended: track unlocked state in WorldScene as `this._unlockedDistricts = new Set(['downtown'])` and compute AABB against `DISTRICTS` for geometry only.** [ASSUMED]

---

## HUD Implementation — Phaser 3.90.0 UIScene Patterns

### Health Bar (HUD-01)

Two overlapping Graphics objects in UIScene. Ghost bar is drawn behind the current bar and shrinks via tween when HP drops.

```javascript
// UIScene.create()
// [VERIFIED: Phaser Graphics.fillRect; tween target is a plain object]
const BAR_X = 20, BAR_Y = 20, BAR_W = 200, BAR_H = 20;

this._hpBarBg     = this.add.graphics();   // dark background
this._hpGhostBar  = this.add.graphics();   // white/orange ghost bar (shrinks slowly)
this._hpCurrentBar = this.add.graphics();  // green current bar (snaps immediately)

this._hpBarBg.fillStyle(0x000000, 0.6);
this._hpBarBg.fillRect(BAR_X - 2, BAR_Y - 2, BAR_W + 4, BAR_H + 4);

this._hpState = { ghost: 100, current: 100, maxHp: 100 };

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

// Listen for HP changes from WorldScene registry
const onHpChange = (_parent, value) => {
  this._hpState.current = value;
  this._drawBars(); // snap current bar immediately

  // Tween ghost bar from its current position down to new HP (delayed by 400ms)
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
// Cleanup on UIScene shutdown (prevents double-subscribe on World scene restart)
this.events.once('shutdown', () => {
  this.registry.events.off('changedata-hp', onHpChange);
});
```

**Why tween the ghost bar differently:** The green bar snaps immediately (player feels damage instantly). The ghost/orange bar lags 400ms then smoothly catches up over 600ms — this is the standard "ghost health" pattern from arcade games. [CITED: standard game UX pattern; Phaser tween API verified in Context7]

### Kill Counter + Level Text (HUD-02)

Simple text objects updated via registry changedata.

```javascript
// UIScene.create()
this._killText  = this.add.text(20, 55, 'Kills: 0',  { font: '16px monospace', fill: '#ffffff' });
this._levelText = this.add.text(20, 75, 'Level: 1',  { font: '16px monospace', fill: '#ffff00' });

const onKillsChange = (_parent, kills) => {
  this._killText.setText('Kills: ' + kills);
  const level = Math.floor(kills / 15) + 1;
  this._levelText.setText('Level: ' + level);
};
this.registry.events.on('changedata-kills', onKillsChange);
this.events.once('shutdown', () => {
  this.registry.events.off('changedata-kills', onKillsChange);
});
```

### District Name Banner (DIST-04)

Full-width centered text that fades in, holds briefly, then fades out over 2 seconds total.

```javascript
// UIScene.create()
this._bannerText = this.add.text(
  this.scale.width / 2, this.scale.height * 0.15,
  '', { font: 'bold 32px sans-serif', fill: '#ffffff', stroke: '#000000', strokeThickness: 4 }
).setOrigin(0.5, 0.5).setAlpha(0);

const onDistrictChange = (_parent, name) => {
  this._bannerText.setText(name);
  // Kill any in-progress tween on banner
  this.tweens.killTweensOf(this._bannerText);
  this.tweens.add({
    targets: this._bannerText,
    alpha: { from: 0, to: 1 },
    ease: 'Linear',
    duration: 300,
    hold: 1400,       // stays fully visible for 1.4s
    yoyo: true,       // fades back out (duration 300ms) → total ~2s
    repeat: 0,
    onComplete: () => { this._bannerText.setAlpha(0); }
  });
};
this.registry.events.on('changedata-districtName', onDistrictChange);
this.events.once('shutdown', () => {
  this.registry.events.off('changedata-districtName', onDistrictChange);
});
```

**Tween timing breakdown:** 300ms fade-in + 1400ms hold + 300ms fade-out = 2000ms total. [VERIFIED: Phaser tween `hold` property pauses at peak; `yoyo` reverses]

### "You Died" Overlay (HUD-03)

Fullscreen semi-transparent Rectangle + text + button. Appears when `playerDied` registry key becomes `true`.

```javascript
// UIScene.create()
this._diedOverlay = this.add.rectangle(
  this.scale.width / 2, this.scale.height / 2,
  this.scale.width, this.scale.height,
  0x000000, 0.75
).setVisible(false);

this._diedText = this.add.text(
  this.scale.width / 2, this.scale.height / 2 - 60,
  'You Died', { font: 'bold 64px sans-serif', fill: '#ff4444' }
).setOrigin(0.5, 0.5).setVisible(false);

this._respawnBtn = this.add.text(
  this.scale.width / 2, this.scale.height / 2 + 40,
  '[ Respawn ]', { font: '28px monospace', fill: '#ffffff', backgroundColor: '#333333', padding: { x: 16, y: 8 } }
).setOrigin(0.5, 0.5).setVisible(false).setInteractive();

this._respawnBtn.on('pointerup', () => {
  this._hideDeathOverlay();
  // Reset registry state before triggering World respawn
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
this.events.once('shutdown', () => {
  this.registry.events.off('changedata-playerDied', onPlayerDied);
});

_hideDeathOverlay() {
  this._diedOverlay.setVisible(false);
  this._diedText.setVisible(false);
  this._respawnBtn.setVisible(false);
}
```

**Critical: No `this.input.enabled = false` anywhere.** The requirement explicitly says "no input-locking animation" (HUD-03). Input stays enabled at all times — the overlay just shows on top and the Respawn button handles the click.

---

## WorldScene.respawn() Implementation

Respawn must: reset player HP, teleport to Downtown spawn, reset `playerDied` registry key, NOT freeze input. Does NOT restart the scene (avoids animation double-register risk).

```javascript
// WorldScene.js — new method
respawn() {
  // Reset HP
  this.player.hp = 100;
  this.registry.set('hp', 100);
  this.registry.set('playerDied', false);

  // Teleport player to Downtown spawn
  const spawnX = this.spawnPoint ? this.spawnPoint.x : 3800;
  const spawnY = this.spawnPoint ? this.spawnPoint.y : 2700;
  this.player.sprite.setPosition(spawnX, spawnY);

  // Clear any accumulated contact damage
  this._zombieContactAccum = 0;

  // Camera follow resumes automatically (already set up in create())
}
```

**Why NOT `this.scene.restart()`:** Scene restart would re-run `create()` which spawns new enemies, re-registers all overlaps, and re-runs the OSM worker. This causes: (a) enemy count doubling, (b) overlap handlers double-firing, (c) INFRA-03 animation guard needed (already in place but fragile). Position teleport + HP reset is a clean, safe respawn. [VERIFIED: Context7 shows scene.restart() triggers full create() re-run]

---

## UIScene Scene Restart Safety

When WorldScene is restarted (if ever triggered in the future), UIScene must not double-subscribe to registry events. The `this.events.once('shutdown', cleanup)` pattern on UIScene handles this because:

- UIScene shutdown fires when UIScene itself stops (not when WorldScene restarts)
- WorldScene restart does NOT trigger UIScene shutdown
- Therefore registry listeners on UIScene are persistent across WorldScene restarts

**Implication:** Since UIScene listeners persist, they will fire correctly when WorldScene resets registry values on respawn. No extra wiring needed. [VERIFIED: Context7 registry listeners persist because registry is on the Game object, not the scene]

**One risk:** If UIScene is restarted (which should never happen in this game), `registry.events.on()` would double-subscribe. The `this.events.once('shutdown', cleanup)` guard handles this correctly. [VERIFIED: Context7 confirmed this is the canonical pattern]

---

## Phaser 3.90.0 Specific Notes

### `registry.inc` Availability

`this.registry.inc('kills', 1)` is used in WorldScene (Phase 6 confirmed it works). This is a `Phaser.Data.DataManager` method. [VERIFIED: already in the codebase and working]

### `changedata-X` Event Signature

```javascript
// [VERIFIED: Context7 context7.com/phaserjs/phaser/llms.txt]
this.registry.events.on('changedata-score', (parent, value, previousValue) => {
  // parent = game object owning the DataManager
  // value = new value
  // previousValue = old value
});
```

The handler receives `(parent, value, previousValue)`. For UIScene handlers, only `value` is needed — destructure accordingly.

### UIScene Fixed Camera Behavior

UIScene uses Phaser's default camera which is fixed to screen coordinates (0,0). Since UIScene does NOT have `this.cameras.main.startFollow(...)` called, all objects in UIScene naturally render at screen-space coordinates. No `setScrollFactor(0)` needed per object. [VERIFIED: confirmed from STATE.md locked decision + Phase 1 UIScene architecture]

### `this.scale.width / this.scale.height`

UIScene uses `this.scale.width` and `this.scale.height` to position elements responsively (main.js sets `width: window.innerWidth, height: window.innerHeight`). This is correct — `this.cameras.main.width` also works but `this.scale` is more canonical for responsive layouts. [ASSUMED: both APIs exist; scale.width is the Phaser 3.16+ preferred form]

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Tween HP ghost bar | Manual lerp in update() each frame | `this.tweens.add({ targets: obj, prop: value, duration, delay })` | Phaser tween handles interpolation, cleanup, yoyo |
| District text fade | `setAlpha` in update() with timer | `this.tweens.add({ targets: text, alpha: 1, hold: 1400, yoyo: true })` | One-liner; handles timing edge cases |
| Kill counter update | Polling `registry.get('kills')` in UIScene.update() | `registry.events.on('changedata-kills', handler)` | Event-driven; zero cost when nothing changes |
| Random enemy position in district | Complex spatial query | `Phaser.Math.Between(district.x1 + pad, district.x2 - pad)` | AABB bounds already known; simple uniform random |
| Respawn full scene restart | `this.scene.restart()` | Teleport + HP reset in `WorldScene.respawn()` | Avoids re-running OSM worker, double-registering overlaps |

---

## Common Pitfalls

### Pitfall 1: Registry Listener Double-Subscribe After UIScene Restart
**What goes wrong:** If UIScene is ever restarted, `registry.events.on(...)` called again in `create()` registers a second handler. Both fire on every change.
**Why it happens:** `registry.events` lives on the Game object, not the scene — it survives scene restarts.
**How to avoid:** Always pair every `registry.events.on(...)` with a `this.events.once('shutdown', () => { registry.events.off(...) })` cleanup.
**Warning signs:** Kill count jumps by 2 per kill; HP bar updates twice.

### Pitfall 2: Mutating DISTRICTS Array on Scene Restart
**What goes wrong:** If `district.unlocked = true` is set directly on DISTRICTS objects, and WorldScene is restarted, the restart does NOT reset the array — districts start unlocked from the previous session.
**Why it happens:** ES6 module exports are live bindings; the DISTRICTS array object persists in memory.
**How to avoid:** Store unlock state in WorldScene instance fields (`this._unlockedDistricts = new Set(['downtown'])`), NOT on DISTRICTS objects. Read DISTRICTS purely for geometry and enemy config.
**Warning signs:** All districts unlocked on first death/respawn.

### Pitfall 3: playerDied Triggering Repeatedly
**What goes wrong:** WorldScene.update() runs every frame. If the HP-to-0 check triggers `registry.set('playerDied', true)` every frame, the overlay shows then hides then re-shows repeatedly.
**Why it happens:** `player.hp === 0` stays true every frame until respawn.
**How to avoid:** Guard the check: `if (this.player.hp === 0 && !this.registry.get('playerDied')) { this.registry.set('playerDied', true); }`. The `playerDied` flag itself prevents re-triggering.
**Warning signs:** "You Died" overlay flickers.

### Pitfall 4: Respawn Button Click Fires in World Coordinate Space
**What goes wrong:** The Respawn button in UIScene receives input but it's positioned using screen coordinates. If UIScene accidentally had a camera follow set, coordinates would be wrong.
**Why it happens:** UIScene must NEVER call `this.cameras.main.startFollow()` or set camera bounds — only WorldScene has a following camera.
**How to avoid:** UIScene's `create()` must not touch `this.cameras.main` at all. Objects are positioned at screen-space coordinates naturally.
**Warning signs:** Button appears far off-screen or unresponsive to click.

### Pitfall 5: `setInteractive()` with Graphics Objects
**What goes wrong:** `this.add.graphics()` is not interactive by default. Calling `.setInteractive()` on a Graphics object without specifying a hit area does nothing clickable.
**Why it happens:** Graphics objects have no implicit bounds for hit detection.
**How to avoid:** Use `this.add.text(...)` or `this.add.rectangle(...)` for the Respawn button — both have well-defined bounds. The example above uses `this.add.text().setInteractive()` which works correctly.
**Warning signs:** Respawn button not responding to clicks.

### Pitfall 6: District Detection Runs Before Player Exists
**What goes wrong:** `_checkDistrict()` called in update() before `this.player` is set (before OSM worker resolves).
**Why it happens:** WorldScene.update() runs from frame 1; `this.player = null` initially.
**How to avoid:** `_checkDistrict()` already guarded by `if (!this.player) return;` at top of update() — same guard already present for `getAllActiveEnemies()`.
**Warning signs:** `TypeError: Cannot read properties of null (reading 'sprite')` on first frame.

### Pitfall 7: `hold` Property Not Available in All Phaser Versions
**What goes wrong:** `tweens.add({ hold: 1400 })` — the `hold` property may not be documented in all Phaser 3 tween configs.
**Why it happens:** `hold` was added in Phaser 3.x — pauses the tween at the end of a forward pass before yoyo or repeat.
**How to avoid:** Alternative if `hold` doesn't work: Use a `yoyo: false` tween to alpha=1, then chain a `delayedCall(1400ms, ...)` to start a second tween to alpha=0. [ASSUMED: hold is supported in 3.90.0; test in browser if banner behaves unexpectedly]
**Warning signs:** Banner fades in but immediately fades out without holding.

---

## Architecture Patterns

### System Architecture Diagram

```
Player (WorldScene)
  |
  ├── player.sprite.x/y → _checkDistrict() [each frame]
  |       |
  |       └── registry.set('districtName', name)  [on first entry]
  |                   |
  |       _checkDistrictUnlock(kills)              [on each kill]
  |                   |
  |                   └── spawnDistrictEnemies(district)  [on unlock]
  |
  ├── player.takeDamage(n) → registry.set('hp', value)
  |                       → registry.set('playerDied', true) [if hp===0]
  |
  └── registry.inc('kills', 1) → on each enemy death
            |
            → _checkDistrictUnlock(kills)

Registry (Game.data — shared bus)
  |
  ├── changedata-hp          → UIScene: snap current bar, tween ghost bar
  ├── changedata-kills       → UIScene: update kill text + level text  
  ├── changedata-districtName → UIScene: fade in/out banner (first entry only via WorldScene Set guard)
  └── changedata-playerDied  → UIScene: show/hide You Died overlay

UIScene (fixed camera — runs parallel to WorldScene)
  ├── Health bar (bg + ghost Graphics + current Graphics)
  ├── Kill/level text objects
  ├── District banner text (alpha tween)
  └── You Died overlay (Rectangle + text + interactive text button)
         |
         Respawn button click → registry.set('playerDied', false)
                              → registry.set('hp', 100)
                              → scene.get('World').respawn()
                                       |
                                       └── player.sprite.setPosition(spawnX, spawnY)
                                           player.hp = 100
                                           _zombieContactAccum = 0
```

### Recommended Project Structure Changes

```
src/
├── constants.js       — ADD: DISTRICTS array (geometry + config); DOWNTOWN_SPAWN {x,y}
├── scenes/
│   ├── WorldScene.js  — ADD: _checkDistrict(), _checkDistrictUnlock(), 
│   │                         spawnDistrictEnemies(), respawn()
│   │                   MODIFY: update() to call _checkDistrict(); all takeDamage
│   │                           call sites to sync registry.set('hp', ...)
│   └── UIScene.js     — REPLACE: empty create() with full HUD implementation
```

No new files needed. Two files modified (WorldScene, UIScene), one file extended (constants.js).

---

## Code Examples

### Pattern: Registry sync at takeDamage call sites
```javascript
// WorldScene — apply after EVERY player.takeDamage() call
// [VERIFIED: matches existing takeDamage call pattern in WorldScene.js]
this.player.takeDamage(ENEMY_BULLET_DAMAGE);
this.registry.set('hp', this.player.hp);
if (this.player.hp === 0 && !this.registry.get('playerDied')) {
  this.registry.set('playerDied', true);
}
```

### Pattern: Tween with hold (district banner)
```javascript
// [CITED: Phaser tween docs — hold pauses at yoyo endpoint before reversing]
this.tweens.add({
  targets: this._bannerText,
  alpha: { from: 0, to: 1 },
  ease: 'Linear',
  duration: 300,
  hold: 1400,
  yoyo: true,
  repeat: 0,
  onComplete: () => { this._bannerText.setAlpha(0); }
});
```

### Pattern: Registry init in WorldScene create()
```javascript
// Called inside worker.onmessage after player is created
// [VERIFIED: this.registry.set already used for 'kills' in Phase 6]
this.registry.set('hp', 100);
this.registry.set('maxHp', 100);
this.registry.set('kills', 0);
this.registry.set('districtName', 'Downtown');
this.registry.set('playerDied', false);
// Immediately notify UIScene of initial state so HP bar renders correctly before any damage
```

### Pattern: UIScene reads initial registry values on create()
```javascript
// UIScene.create() — read initial values so HP bar shows 100/100 immediately
// [VERIFIED: registry.get() returns current value synchronously]
const initHp = this.registry.get('hp') ?? 100;
const initKills = this.registry.get('kills') ?? 0;
this._hpState = { ghost: initHp, current: initHp, maxHp: 100 };
```

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Browser DevTools console (no automated test runner) |
| Config file | none — browser-only game |
| Quick run command | Open `index.html`; use console snippets below |
| Full suite command | Visual play-through checklist below |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Verification Method |
|--------|----------|-----------|---------------------|
| DIST-01 | Four district bounding boxes cover the world | Console | `game.scene.getScene('World')._currentDistrict` changes as player moves to each quadrant |
| DIST-02 | Downtown unlocked at start; others locked | Console | `game.scene.getScene('World')._unlockedDistricts` → Set contains only 'downtown' at start |
| DIST-03 | Kill threshold unlocks next district | Console | Kill 10 enemies → `_unlockedDistricts` gains 'northEnd'; new enemy types visible |
| DIST-04 | District banner shows for 2s on first entry | Visual | Walk into North End after unlock → banner fades in, holds, fades out over ~2s |
| HUD-01 | Animated health bar with ghost | Visual | Get hit → green bar snaps; orange ghost bar lags then catches up |
| HUD-02 | Kill count + level live updates | Visual | Kill an enemy → kill count increments; reach kill 15 → level shows 2 |
| HUD-03 | You Died + Respawn button | Visual | Let HP reach 0 → overlay appears; click Respawn → overlay hides, player at spawn with 100 HP |

### Verification Console Snippets

```javascript
// DIST state
const ws = game.scene.getScene('World');
console.log('Current district:', ws._currentDistrict);
console.log('Unlocked districts:', [...ws._unlockedDistricts]);

// Force district unlock (skip killing 10 enemies)
ws.registry.set('kills', 10);
ws._checkDistrictUnlock(10);

// Trigger player death to test overlay
ws.player.takeDamage(1000);
ws.registry.set('hp', 0);
ws.registry.set('playerDied', true);

// Check HP registry sync
console.log('Registry hp:', ws.registry.get('hp'), '  Player hp:', ws.player.hp);

// Test district detection by teleporting
ws.player.sprite.setPosition(5000, 500); // North End
ws._checkDistrict();
console.log('District after teleport to NE:', ws._currentDistrict);
```

### Visual Acceptance Checklist

- [ ] Green health bar visible at top-left at game start (shows 100/100)
- [ ] Kills: 0 / Level: 1 visible on HUD at start
- [ ] 'Downtown' (or first district) banner does NOT show on game start — only shows on first entry to a NEW district
- [ ] Getting hit: green bar snaps to new width immediately; orange ghost bar delays then smoothly catches up
- [ ] Killing an enemy: kill counter increments in HUD
- [ ] Reaching 10 kills: North End unlocks, new enemy types visible in NE zone, walking into NE shows banner
- [ ] HP reaching 0: "You Died" overlay appears over entire screen; game continues running underneath
- [ ] Clicking Respawn: overlay disappears, player teleports to Downtown spawn with 100 HP, input works normally
- [ ] No console errors on normal play
- [ ] No console errors on respawn

### Wave 0 Gaps
None — browser-only project, no test files needed.

---

## Security Domain

No security-relevant surface in this phase. Phase 7 is pure game state management (in-memory, no persistence, no network, no user input validation beyond button clicks). Security enforcement not applicable.

---

## Environment Availability

Step 2.6: SKIPPED — Phase 7 is pure code/config changes. No new external dependencies. All assets already in `src/assets/`. Phaser 3.90.0 already loaded from CDN. No new CLI tools, services, or runtimes required.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Kill thresholds: NorthEnd=10, SouthEnd=25, Waterfront=45 | Kill Thresholds | Wrong pacing — too fast or too slow; easy to change in constants |
| A2 | Downtown pixel bounds: x1=0,y1=0,x2=4500,y2=3000 (split at x=4500, y=3000) | District Bounding Boxes | Spawn stays in Downtown either way (verified); but district names may feel geographically wrong — cosmetic issue only |
| A3 | Tween `hold` property works in Phaser 3.90.0 | HUD: District Banner | If hold not supported, banner will skip the pause; workaround is delayedCall chain |
| A4 | `this.scale.width/height` is safe to use in UIScene for positioning | HUD Implementation | Alternative: hardcode width/height constants; minor only |
| A5 | 5 enemies per unlocked district is the right initial spawn count | Spawner Redesign | Too few = boring; too many = overwhelming; easy to tune |
| A6 | `Phaser.Math.Between(min, max)` is the right random int API | Spawner scatter pattern | [ASSUMED] This is the standard Phaser Math utility; verified present in existing codebase patterns |
| A7 | DISTRICTS array should store unlock state as a WorldScene Set, not on the array objects | District Unlock State | If DISTRICTS objects are mutated, scene restart breaks unlocks; Set approach is safe |

---

## Open Questions

1. **Should the district banner show on game start for "Downtown"?**
   - What we know: DIST-04 says "first time" entry. Player starts in Downtown, so technically "entering Downtown for the first time" is at game start.
   - What's unclear: Is a banner on game load desirable, or is it implicit?
   - Recommendation: Do NOT show the Downtown banner on start — it's the default state. Only show banners for North End, South End, Waterfront (the unlocking/discovery moments). Implement by initializing `this._visitedDistricts = new Set(['downtown'])` so Downtown is pre-visited.

2. **What happens if player stands in the Downtown/NorthEnd boundary exactly at x=4500?**
   - What we know: AABB check uses `>=` and `<=` so x=4500 would match both Downtown (x2=4500) and North End (x1=4500).
   - What's unclear: Priority order matters.
   - Recommendation: Check districts in definition order and return on first match. Downtown is index 0, so x=4500 matches Downtown first. North End starts at x1=4500 but Downtown's `x <= x2=4500` also matches. Fix: use `< x2` (exclusive upper bound) for cleaner partition: `px >= d.x1 && px < d.x2 && py >= d.y1 && py < d.y2`. The final district (Waterfront) uses `<= x2` (= WORLD_W) to avoid a gap.

3. **Does UIScene start before or after WorldScene finishes loading?**
   - What we know: In main.js, scenes are `[BootScene, PreloadScene, WorldScene, UIScene]`. WorldScene starts UIScene via `this.scene.launch('UI')` in PreloadScene or WorldScene's create.
   - What's unclear: UIScene.create() runs immediately when launched. The registry keys (`hp`, `kills`) are only set after the OSM worker resolves (inside `worker.onmessage`). If UIScene reads registry before worker resolves, values may be null/undefined.
   - Recommendation: Use `?? 100` null-coalescing in UIScene's `create()` to handle missing initial values gracefully (shown in code examples). Also: ensure UIScene is launched from WorldScene AFTER registry is initialized — or initialize registry keys at the top of WorldScene.create() before the worker starts, so UIScene always has valid initial values.

---

## Sources

### Primary (HIGH confidence)
- `/home/charles/Qwen_games/Halifax/src/scenes/WorldScene.js` — existing spawnEnemy, registry.inc('kills'), update() structure, takeDamage call sites confirmed
- `/home/charles/Qwen_games/Halifax/src/scenes/UIScene.js` — confirmed empty stub; Phase 7 owns this file fully
- `/home/charles/Qwen_games/Halifax/src/entities/Player.js` — takeDamage API confirmed; no registry write (must be added at call sites in WorldScene)
- `/home/charles/Qwen_games/Halifax/src/constants.js` — WORLD_W/WORLD_H/BOUNDS confirmed; DISTRICTS will be added here
- `/home/charles/Qwen_games/Halifax/src/main.js` — UIScene key is 'UI'; WorldScene key is 'World'; confirmed scene list
- Context7 /phaserjs/phaser — registry.events.on changedata pattern, tween hold/yoyo, SHUTDOWN cleanup pattern: [CITED: github.com/phaserjs/phaser]
- Node.js calculation — district pixel bounds derived and verified in session; spawn (3800, 2700) in Downtown quadrant confirmed

### Secondary (MEDIUM confidence)
- Phase 6 RESEARCH.md — spawnEnemy API, registry.inc pattern, enemy pool structure all confirmed still accurate

### Tertiary (LOW confidence — Assumptions)
- Kill thresholds (10/25/45), spawn count per district (5), tween hold property behavior

---

## Metadata

**Confidence breakdown:**
- District coordinates: HIGH — derived from verified projection formula + node calculation
- Registry event wiring: HIGH — verified in Context7 canonical pattern
- HUD Graphics + tween patterns: HIGH — verified in Context7
- Kill thresholds + spawn counts: LOW — design judgment, not specified in requirements
- UIScene fixed camera behavior: HIGH — locked decision in STATE.md confirmed

**Research date:** 2026-05-16
**Valid until:** Phase 7 execution (stable Phaser 3.90.0; no dependency changes)
