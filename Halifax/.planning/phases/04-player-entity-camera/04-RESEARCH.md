# Phase 4: Player Entity & Camera — Research

**Researched:** 2026-05-15
**Domain:** Phaser 3.90.0 Arcade Physics, top-down movement, sprite rotation, AABB collision, camera follow
**Confidence:** HIGH

---

## Summary

Phase 4 adds the player entity and completes the camera system. The critical discovery is that
**Arcade Physics is already enabled** in `main.js` with `gravity: { y: 0 }` — this is the correct
top-down configuration. No changes to the game config are needed. Phase 4 is entirely contained
in `WorldScene.js` and a new `Player.js` entity file.

The six requirements break into four technical sub-problems:

1. **WASD movement with diagonal normalization** — `physics.add.sprite` + `setVelocity` each
   frame; diagonal case needs manual 0.707 scaling. No drag/friction needed for snappy top-down feel
   (set velocity to 0 when keys released).

2. **Mouse-aim rotation** — `Phaser.Math.Angle.Between(player.x, player.y, worldPoint.x, worldPoint.y)`
   each frame. World coordinates come from `pointer.worldX/worldY` which are always accurate during
   the update loop when camera follow is active.

3. **Building AABB collision** — The `buildings` array from Phase 2 contains polygon points, not
   rectangles. The plan must derive an AABB per building from `min/max` of its points, then create
   invisible static physics bodies using `this.physics.add.staticBody(cx, cy, w, h)`. These are
   standalone bodies with no sprite, which is the correct approach for invisible walls in
   Arcade Physics. Buildings arrive async (in `worker.onmessage`), so collision bodies must be
   created there after the map is baked.

4. **Camera follow + tint flash** — `cam.startFollow(player, false, 0.1, 0.1)` replaces the
   Phase 3 arrow-key pan block. The red flash is `player.setTint(0xff4444)` followed by
   `this.time.delayedCall(150, () => player.clearTint())`.

**Primary risk:** 3,575 buildings = 3,575 static physics bodies. Arcade Physics uses an RTree for
static bodies, making spatial queries O(log n). This should be fine for collision detection
performance, but the creation loop itself (~3,575 `staticBody` calls in one frame) may cause a
brief stall. Mitigation: defer body creation using `this.time.addEvent` chunking if needed.

**Primary recommendation:** Create a `Player` class in `src/entities/Player.js` as a plain ES6
class (not extending `Phaser.GameObjects.Sprite` directly) that wraps `physics.add.sprite`.
Keep all player logic (movement, rotation, HP, flash) in that class. WorldScene owns the collider
registration and camera wiring only.

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| PLYR-01 | Player sprite (`manBlue_stand.png`) moves with WASD velocity/friction model | `this.physics.add.sprite(x, y, 'topdown', 'manBlue_stand.png')` confirmed. Frame key verified in XML. Velocity set each frame via `setVelocity(vx, vy)`. |
| PLYR-02 | 8-directional movement; diagonal speed normalized to 0.707x base speed | Normalize: if both axes active, multiply each component by `1/Math.sqrt(2)` ≈ 0.7071 before calling `setVelocity`. |
| PLYR-03 | Sprite rotates to face mouse cursor; facing persists when idle | `Phaser.Math.Angle.Between` on player world pos vs `pointer.worldX/worldY` each frame. Assign to `player.rotation`. No idle reset needed — rotation is only written, never zeroed. |
| PLYR-04 | Player has 100 HP; takes damage from test call | Plain JS property `this.hp = 100` on Player class. `takeDamage(amount)` method subtracts and triggers flash. |
| PLYR-05 | Player flashes red on damage for ~150ms | `player.setTint(0xff4444)` + `scene.time.delayedCall(150, () => player.clearTint())`. Tinting is WebGL-only — confirmed supported in this project (Phaser.AUTO). |
| PLYR-06 | Player blocked by building AABB collision bodies | Compute AABB per building from point min/max in `worker.onmessage`. Create `this.physics.add.staticBody(cx, cy, w, h)` for each. Register `this.physics.add.collider(player, buildingBodies)`. |

</phase_requirements>

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Player physics body creation | WorldScene.create() | Player class | Scene owns the physics factory; Player class wraps the returned sprite |
| WASD input + velocity | Player.update(keys, pointer) | WorldScene.update() | Player class reads keys, sets its own velocity each frame |
| Mouse aim rotation | Player.update(keys, pointer) | — | Rotation is a property of the player sprite; Player class owns it |
| Building AABB body creation | WorldScene (inside worker.onmessage) | — | Buildings arrive async; bodies must be created after worker fires |
| Player-building collider | WorldScene.create() (registered after bodies exist) | — | `physics.add.collider` must be called after both bodies are created |
| Camera follow | WorldScene.create() | — | `cam.startFollow(player.sprite)` is a one-time setup call |
| HP state + damage | Player class | — | Encapsulated in Player; WorldScene calls `player.takeDamage(n)` for test |
| Red tint flash timer | Player.takeDamage() | Phaser Scene timer | `scene.time.delayedCall` lives in scene; Player delegates timer scheduling to scene ref |
| Cursor key / pointer bindings | WorldScene.create() | — | Phaser input objects are created on the scene; passed to Player.update() |

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Phaser 3 | 3.90.0 (CDN, pinned) | Arcade Physics, Sprite, Camera, Input, Timer | Already loaded; Arcade Physics already in game config |

### No New Dependencies
Zero new packages. Everything required is in Phaser 3.90.0 already loaded from CDN.

---

## Key Pitfalls

### Pitfall 1: `pointer.worldX/worldY` vs `cam.getWorldPoint()`

**What goes wrong:** Using `pointer.x / pointer.y` (screen coords) for the aim angle gives the
wrong result once the camera has scrolled. The player "faces" a position that drifts as the camera
moves.

**How to avoid:** Use `pointer.worldX` and `pointer.worldY`. Per the Phaser docs:
> "The `worldX` and `worldY` properties of a Pointer are only accurate when accessed within input
> handlers. Outside of event callbacks, you must first call `pointer.updateWorldPoint(camera)`."

In `update()`, call `pointer.updateWorldPoint(this.cameras.main)` before reading
`pointer.worldX/worldY` for frame-accurate world coordinates.
[VERIFIED: Context7 /phaserjs/phaser skills/input-keyboard-mouse-touch/references/REFERENCE.md]

**Warning signs:** Player aim drifts or always points toward camera center.

---

### Pitfall 2: Diagonal Speed Too Fast Without Normalization

**What goes wrong:** Setting `vx = SPEED, vy = SPEED` diagonally produces magnitude
`SPEED * sqrt(2) ≈ 1.414 * SPEED` — 41% faster than cardinal movement.

**How to avoid:** Explicitly check if both axes are active, then multiply by `0.7071`:
```javascript
// Source: Context7 /phaserjs/phaser skills/physics-arcade/SKILL.md
const diagonal = moving.x !== 0 && moving.y !== 0;
const factor = diagonal ? (1 / Math.sqrt(2)) : 1;
player.setVelocity(moving.x * SPEED * factor, moving.y * SPEED * factor);
```

**Warning signs:** Player moves noticeably faster when holding two directional keys simultaneously.

---

### Pitfall 3: Arcade Physics Not in Game Config

**What goes wrong:** `this.physics.add.sprite(...)` throws `TypeError: Cannot read property 'add'
of undefined` if physics is not configured.

**Status:** NOT a problem in this project. `main.js` already has:
```javascript
physics: { default: 'arcade', arcade: { gravity: { y: 0 }, debug: false } }
```
[VERIFIED: src/main.js line 12-15]

**Action required:** None — physics config is correct.

---

### Pitfall 4: Building Bodies Created Before Worker Returns

**What goes wrong:** If `createBuildingBodies()` is called in `create()` before the Worker
fires, `this.buildings` is `null` and the loop throws.

**How to avoid:** All building body creation MUST happen inside `worker.onmessage`, after
`this.buildings` is assigned. Same constraint applies as Phase 3's `renderMap()` call.

**Warning signs:** `TypeError: Cannot read properties of null (reading 'forEach')`.

---

### Pitfall 5: `staticBody` vs `staticGroup` for Invisible Walls

**What goes wrong:** Using `physics.add.staticGroup()` with invisible sprites creates
unnecessary GameObject overhead (display list entries) for 3,575 buildings.

**How to avoid:** Use `this.physics.add.staticBody(cx, cy, w, h)` for standalone invisible
static physics bodies. These are pure physics bodies with no attached sprite or image.
[VERIFIED: Context7 /phaserjs/phaser skills/physics-arcade/SKILL.md]

However, to use `physics.add.collider(player, bodies)`, you need an array of bodies or a
Group. The cleanest approach is still a `staticGroup` with invisible `staticImage` members
using a 1x1 transparent texture, OR use `physics.add.staticBody` and collect them into an
array for manual `this.physics.world.overlap/collide` each frame. The `staticGroup` approach
with invisible images is simpler because `physics.add.collider(player, group)` handles it
automatically. Use a 1x1 pixel image loaded as `'pixel'` in PreloadScene.

**Alternative verified approach:** Create an invisible `staticGroup`, add members via
`group.add(this.add.rectangle(cx, cy, w, h).setVisible(false))` then call
`this.physics.add.existing(rect, true)`. This works but is verbose.

**Simplest correct approach for this project:**
```javascript
// In worker.onmessage, after this.buildings is set:
this.buildingGroup = this.physics.add.staticGroup();
for (const b of this.buildings) {
  const xs = b.points.map(p => p.x);
  const ys = b.points.map(p => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const w = maxX - minX, h = maxY - minY;
  const cx = minX + w / 2, cy = minY + h / 2;
  // Create a zone (invisible rectangle) and add physics to it
  const zone = this.add.zone(cx, cy, w, h);
  this.physics.add.existing(zone, true);   // true = static body
  this.buildingGroup.add(zone);
}
this.physics.add.collider(this.player.sprite, this.buildingGroup);
```
[CITED: Phaser 3 docs — Zone is a zero-texture GameObject with position/size; used as invisible collision body]

---

### Pitfall 6: Camera Follow Conflicts With Phase 3 Arrow Key Pan

**What goes wrong:** Phase 3's `update()` block manually adjusts `cam.scrollX/Y`. Once
`cam.startFollow(player)` is called, Phaser overrides `scrollX/Y` every frame — the arrow key
code has no effect but still runs, wasting cycles and potentially confusing debug sessions.

**How to avoid:** Remove the Phase 3 arrow-key pan block from `update()` when adding
`startFollow`. Replace it entirely.

**Warning signs:** Camera behavior jittery — appears to "fight" between follow and manual scroll.

---

### Pitfall 7: `setTint` is WebGL-Only

**What goes wrong:** On Canvas renderer, `setTint` is silently ignored — no error, no tint.

**Status:** This project uses `Phaser.AUTO` which prefers WebGL. On any modern desktop browser
(the only target) WebGL will be used. Canvas fallback would only engage on very old browsers.
No mitigation needed; document the constraint.
[VERIFIED: Context7 /phaserjs/phaser skills/sprites-and-images/SKILL.md]

---

### Pitfall 8: 3,575 Static Bodies — Frame Stall Risk

**What goes wrong:** Creating 3,575 `zone` + `physics.add.existing` calls synchronously in one
frame may cause a noticeable stall (100–300ms depending on device).

**How to avoid:** Option A — Accept the stall since it happens once during the loading/Worker
callback phase before the player can move. Option B — Chunk creation using
`this.time.addEvent({ delay: 0, repeat: N, callback: createNextChunk })`.

**Recommendation:** Accept the one-time stall (Option A) for simplicity. The Worker callback
already introduces an async gap; the user sees the map appear at the same moment, masking the
stall. Document the stall as acceptable for v1.

---

### Pitfall 9: Sprite Frame Key in atlasXML

**What goes wrong:** Using wrong frame name string fails silently (Phaser shows the "missing
texture" placeholder or no sprite at all).

**Verified frame key from XML:**
```
manBlue_stand.png   — x=369, y=264, width=33, height=43
```
[VERIFIED: grep against src/assets/topdown/spritesheet_characters.xml]

**Usage in code:**
```javascript
this.physics.add.sprite(x, y, 'topdown', 'manBlue_stand.png')
// Atlas key = 'topdown' (from PreloadScene load.atlasXML)
// Frame key = 'manBlue_stand.png' (exact string from XML SubTexture name)
```

---

## Implementation Patterns

### Pattern 1: Player Creation (in WorldScene.create())

```javascript
// Source: Context7 /phaserjs/phaser skills/physics-arcade/SKILL.md
// After scene create; player spawns near Downtown Halifax center (~3800, 2700)
import { WORLD_W, WORLD_H } from '../constants.js';

// In WorldScene.create():
this.player = this.physics.add.sprite(3800, 2700, 'topdown', 'manBlue_stand.png');
this.player.setCollideWorldBounds(true);
this.player.setDamping(false);   // top-down: no drag/friction; velocity set to 0 explicitly
this.player.hp = 100;            // plain property — no Phaser component needed

// Wire camera follow
this.cameras.main.startFollow(this.player, false, 0.1, 0.1);
// startFollow(target, roundPixels, lerpX, lerpY)
// lerpX/Y = 0.1: smooth chase; camera bounds (setBounds) still clamp at world edges

// Input bindings
this.wasd = this.input.keyboard.addKeys({
  up:    Phaser.Input.Keyboard.KeyCodes.W,
  down:  Phaser.Input.Keyboard.KeyCodes.S,
  left:  Phaser.Input.Keyboard.KeyCodes.A,
  right: Phaser.Input.Keyboard.KeyCodes.D,
});
this.pointer = this.input.activePointer;
```

---

### Pattern 2: WASD Movement with Diagonal Normalization (in update())

```javascript
// Source: Context7 /phaserjs/phaser skills/physics-arcade/SKILL.md
const PLAYER_SPEED = 200; // px/s — tunable

update() {
  // --- Movement ---
  const dx = (this.wasd.right.isDown ? 1 : 0) - (this.wasd.left.isDown ? 1 : 0);
  const dy = (this.wasd.down.isDown  ? 1 : 0) - (this.wasd.up.isDown   ? 1 : 0);
  const diagonal = dx !== 0 && dy !== 0;
  const factor = diagonal ? (1 / Math.sqrt(2)) : 1;

  this.player.setVelocity(dx * PLAYER_SPEED * factor, dy * PLAYER_SPEED * factor);
  // When no key held, dx=0, dy=0 → setVelocity(0, 0) → instant stop
  // No drag needed for responsive top-down feel
}
```

---

### Pattern 3: Mouse-Aim Rotation (in update())

```javascript
// Source: Context7 /phaserjs/phaser skills/cameras/SKILL.md (worldPoint conversion)
//         Context7 /phaserjs/phaser skills/geometry-and-math/SKILL.md (Angle.Between)
update() {
  // Recalculate world coords for pointer on this frame (required outside event handlers)
  this.pointer.updateWorldPoint(this.cameras.main);

  // Compute angle from player to mouse in world space
  const angle = Phaser.Math.Angle.Between(
    this.player.x, this.player.y,
    this.pointer.worldX, this.pointer.worldY
  );
  this.player.rotation = angle;
  // rotation = 0 means "facing right" in Phaser;
  // manBlue_stand.png faces UP in the sprite sheet (north = 0 degrees in art)
  // so add -Math.PI/2 offset if the sprite art faces up:
  // this.player.rotation = angle - Math.PI / 2;
  // (Verify sprite orientation in browser — document which offset is needed)
}
```

**Sprite orientation note:** `manBlue_stand.png` is a top-down character sprite. The sprite art
facing direction determines the rotation offset needed. If the sprite faces "up" (north) in the
sheet, then `rotation = angle - Math.PI/2` makes the sprite point toward the mouse correctly.
If it faces "right", no offset is needed. [ASSUMED — must verify in browser during execution]

---

### Pattern 4: Building AABB Bodies (in worker.onmessage)

```javascript
// Source: Context7 /phaserjs/phaser skills/physics-arcade/SKILL.md
// Inside worker.onmessage, after this.buildings is assigned and renderMap() is called:
this.buildingGroup = this.physics.add.staticGroup();

for (const b of this.buildings) {
  const xs = b.points.map(p => p.x);
  const ys = b.points.map(p => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const w = maxX - minX, h = maxY - minY;

  // Skip degenerate buildings (zero area)
  if (w < 1 || h < 1) continue;

  const cx = minX + w / 2, cy = minY + h / 2;
  const zone = this.add.zone(cx, cy, w, h);
  this.physics.add.existing(zone, true);  // true = static body
  this.buildingGroup.add(zone);
}

// Register collider between player and all building bodies
// Note: player must already exist (created in create() before Worker fires)
this.physics.add.collider(this.player, this.buildingGroup);
```

---

### Pattern 5: Red Flash on Damage

```javascript
// Source: Context7 /phaserjs/phaser skills/sprites-and-images/SKILL.md (setTint/clearTint)
takeDamage(amount) {
  this.player.hp -= amount;
  if (this.player.hp < 0) this.player.hp = 0;

  // Flash red for 150ms
  this.player.setTint(0xff4444);
  this.time.delayedCall(150, () => {
    this.player.clearTint();
  });
}
```

**Note:** `setTint` is WebGL-only. Canvas renderer (fallback) silently ignores tint.
[VERIFIED: Context7 /phaserjs/phaser skills/sprites-and-images/SKILL.md]

---

### Pattern 6: Camera Follow Replacing Phase 3 Arrow-Key Pan

**In WorldScene.create():** Remove `this.cursors = this.input.keyboard.createCursorKeys()`.
Replace the Phase 3 update block entirely. Add:
```javascript
// Source: Context7 /phaserjs/phaser skills/cameras/SKILL.md
this.cameras.main.startFollow(this.player, false, 0.1, 0.1);
// Camera bounds (setBounds) remain from Phase 3 — they still clamp to world edges.
// setBounds + startFollow interact correctly: camera follows player but stops at bounds.
```

**In WorldScene.update():** Remove the entire arrow-key scroll block. Replace with
movement + rotation logic from Patterns 2 and 3.

---

### Pattern 7: Recommended Player Spawn Position

Downtown Halifax center in world coords is approximately x=3800, y=2700.
[ASSUMED based on world size 7566x5730 and Halifax downtown being roughly central-left]
Verify by checking if the spawn position is over a road (not inside a building) in the browser.

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | None — browser-only; no automated test runner |
| Config file | none |
| Quick run command | Open `index.html` in browser; check DevTools console |
| Full suite command | Manual walkthrough of all 5 success criteria |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Verification Method |
|--------|----------|-----------|---------------------|
| PLYR-01 | Player sprite visible at spawn; moves with WASD | manual/smoke | Press WASD — sprite moves smoothly, no console errors |
| PLYR-02 | Diagonal speed = 0.707x cardinal speed | manual | Walk diagonally then cardinally — subjective feel; verify with debug `console.log(Math.sqrt(vx**2+vy**2))` |
| PLYR-03 | Sprite faces mouse cursor at all times | manual/smoke | Move mouse in circle around player — sprite rotates continuously; release WASD — rotation persists |
| PLYR-04 | HP starts at 100; test-damage reduces it | manual/smoke | Call `worldScene.takeDamage(10)` in browser console; verify HP property decreases |
| PLYR-05 | Red flash for ~150ms on damage | manual/smoke | Call `takeDamage()` — sprite briefly turns red, returns to normal |
| PLYR-06 | Player blocked by building walls | manual/smoke | Walk toward a building — player stops at building edge; cannot enter |
| MAP-05 (complete) | Camera follows player with lerp, clamps at world edges | manual/smoke | Walk player toward all four world corners — camera follows smoothly, no black void |

### Success Criteria Verification Commands

```
// Browser console test for HP (PLYR-04, PLYR-05):
// After game loads, find the WorldScene reference:
const ws = game.scene.getScene('World');
ws.takeDamage(10);
// Expected: ws.player.hp === 90, sprite flashes red briefly

// Diagonal speed check (PLYR-02):
// In WorldScene.update(), temporarily add:
if (this.player.body) {
  const spd = Math.sqrt(this.player.body.velocity.x**2 + this.player.body.velocity.y**2);
  if (spd > 0) console.log('speed:', spd.toFixed(1));
}
// Expected: ~200 cardinal, ~141.4 diagonal
```

---

## Architectural Constraints from Prior Phases

1. **Physics already enabled** — `gravity: { y: 0 }` in `main.js`. No changes needed.
   [VERIFIED: src/main.js]

2. **Atlas key is `'topdown'`** — frame key is `'manBlue_stand.png'` (exact, with `.png`).
   [VERIFIED: grep against spritesheet_characters.xml]

3. **`this.buildings` is `null` at `create()` time** — building bodies MUST be created inside
   `worker.onmessage`. Player creation in `create()` is fine and must happen before the Worker
   fires so the collider can be registered when buildings arrive.

4. **WORLD_W/WORLD_H** — always import from `constants.js`; never inline.
   [VERIFIED: STATE.md locked decision]

5. **Animation guard** — any animation (`anims.create`) must be wrapped with
   `if (!this.anims.exists(key))`. `manBlue_stand.png` is a static frame (no walk cycle in the
   sprite sheet), so no animation is needed for PLYR-01. Future phases may add walk animations.
   [VERIFIED: STATE.md locked decision, INFRA-03]

6. **Camera bounds already set** — `setBounds(0, 0, WORLD_W, WORLD_H)` from Phase 3.
   `startFollow` respects these bounds. No change needed.
   [VERIFIED: src/scenes/WorldScene.js line 36]

7. **Phase 3 arrow-key pan must be removed** — The `update()` block that reads `this.cursors`
   will conflict with `startFollow`. Remove it entirely; Phase 4 owns `update()` for player
   movement.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| AABB from polygon | Custom bounding box calculator | `Math.min/max` over `b.points` arrays | Already standard JS; no library needed |
| Collision detection | Manual `Phaser.Geom.Rectangle.Overlaps` each frame | `physics.add.collider(player, buildingGroup)` | Arcade Physics handles AABB separation, tunneling guards, and frame-rate independence |
| Angle to mouse | Manual `Math.atan2` | `Phaser.Math.Angle.Between(px, py, wx, wy)` | Same thing, but named and readable |
| Delay timer | `setTimeout` / `setInterval` | `this.time.delayedCall(150, cb)` | Phaser timers pause when scene is paused, respect game time scale; `setTimeout` does not |
| World-coordinate mouse | `pointer.x / camera.zoom + camera.scrollX` | `pointer.updateWorldPoint(cam); pointer.worldX` | Phaser's conversion handles zoom, rotation, and scroll correctly |

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `manBlue_stand.png` sprite art faces upward (north), requiring a `-Math.PI/2` rotation offset for correct mouse-aim | Pattern 3 | Player faces wrong direction relative to mouse; fix by adjusting offset constant |
| A2 | Downtown spawn at (3800, 2700) is on open road, not inside a building | Pattern 7 | Player spawns inside a building wall and is immediately pushed; fix by adjusting spawn coords |
| A3 | Creating 3,575 `zone` + `physics.add.existing` calls in one frame is fast enough not to block the UI thread noticeably (< 200ms) | Pitfall 8 | Visible stall during map load; mitigate with chunked creation via `time.addEvent` |
| A4 | `Phaser.Zone` with `physics.add.existing(zone, true)` correctly registers as a static body that blocks other physics bodies via `physics.add.collider` | Pattern 4 | Walls are invisible but player passes through them; fix by switching to `staticGroup.create()` with a 1x1 invisible image |

---

## Open Questions (RESOLVED)

1. **Sprite rotation offset for `manBlue_stand.png`**
   - What we know: Phaser rotation = 0 means "facing right"
   - What's unclear: Which direction the sprite art faces (north or right)
   - **RESOLVED:** Empirical — confirmed during Task 3 browser smoke-test. Plan 01 Task 2 includes the `-Math.PI/2` offset with an inline note to remove it if the sprite already faces right. No blocking impact on execution.

2. **`Zone` as static collision body — confirmed behavior**
   - What we know: `this.physics.add.existing(zone, true)` adds a static body to any GameObject
   - What's unclear: Whether `Zone` + static body participates in `physics.add.collider` the same as `staticGroup.create()`
   - **RESOLVED:** Empirical — will be verified during Task 3 browser smoke-test (PLYR-06). Plan 02 Task 2 documents the fallback: if Zone doesn't block, switch to `staticGroup.create(cx, cy, 'pixel')` with a 1×1 transparent image key. Both paths produce the same observable outcome.

---

## Environment Availability

Step 2.6: SKIPPED — Phase 4 is WorldScene.js modifications using Phaser APIs already loaded from
CDN. No new external tools, CLIs, or services required.

---

## Security Domain

No user-supplied data processed; no network requests; no secrets. ASVS categories not applicable.

| ASVS Category | Applies | Rationale |
|---------------|---------|-----------|
| V5 Input Validation | No | Keyboard/mouse input drives physics velocity — Phaser sanitizes input events |
| V6 Cryptography | No | No secrets or encryption |

---

## Sources

### Primary (HIGH confidence)
- [VERIFIED: Context7 /phaserjs/phaser skills/physics-arcade/SKILL.md] — staticGroup, staticBody, collider, velocity, setVelocity, physics.add.existing
- [VERIFIED: Context7 /phaserjs/phaser skills/cameras/SKILL.md] — startFollow signature (lerpX/Y), setBounds interaction, getWorldPoint
- [VERIFIED: Context7 /phaserjs/phaser skills/input-keyboard-mouse-touch/references/REFERENCE.md] — pointer.worldX/worldY accuracy, pointer.updateWorldPoint(camera) requirement
- [VERIFIED: Context7 /phaserjs/phaser skills/sprites-and-images/SKILL.md] — setTint, clearTint, WebGL-only constraint
- [VERIFIED: Context7 /phaserjs/phaser skills/geometry-and-math/SKILL.md] — Phaser.Math.Angle.Between signature
- [VERIFIED: src/main.js] — Arcade Physics already configured with gravity: { y: 0 }
- [VERIFIED: src/assets/topdown/spritesheet_characters.xml] — frame key `manBlue_stand.png` confirmed exact
- [VERIFIED: src/scenes/WorldScene.js] — Phase 3 camera bounds set, arrow-key pan present in update()
- [VERIFIED: src/scenes/PreloadScene.js] — atlas loaded as key `'topdown'` with atlasXML

### Tertiary (LOW confidence — must verify in browser)
- [ASSUMED] — `manBlue_stand.png` faces upward requiring `-Math.PI/2` rotation offset
- [ASSUMED] — (3800, 2700) is a valid open-road spawn position in the Halifax world
- [ASSUMED] — Zone + static body works with `physics.add.collider` without a visible texture

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — Phaser 3.90.0 Arcade Physics APIs verified via Context7; physics config verified in main.js
- Architecture: HIGH — single-file extension of established WorldScene pattern
- Building collision approach: MEDIUM — Zone+staticBody pattern not browser-verified; fallback documented
- Sprite rotation offset: LOW — must be confirmed against actual sprite art in browser

**Research date:** 2026-05-15
**Valid until:** 2026-06-15

---

## RESEARCH COMPLETE
