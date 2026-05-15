---
phase: "04-player-entity-camera"
plan: "02"
status: blocked — human-verify required
completed: null
---

## Plan 04-02 Summary: Wire Player into WorldScene

### What Was Built

- **`src/scenes/WorldScene.js`** — Major modifications:
  - **Import added:** `import Player from '../entities/Player.js';`
  - **Constructor:** Added `this.player = null; this.buildingGroup = null;`
  - **create():** 
    - Removed `centerOn()` (replaced by startFollow)
    - Removed `createCursorKeys()` (replaced by WASD)
    - Added `new Player(this, 3800, 2700)` — player instantiated at spawn position
    - Added WASD key bindings via `input.keyboard.addKeys({W/A/S/D})`
    - Added `this.pointer = this.input.activePointer`
    - Added `this.cameras.main.startFollow(this.player.sprite, false, 0.1, 0.1)`
  - **worker.onmessage:** Added building AABB collision body creation:
    - `this.buildingGroup = this.physics.add.staticGroup()`
    - Loop over buildings → derive AABB from point min/max → create zone + static physics body
    - Register `this.physics.add.collider(this.player.sprite, this.buildingGroup)`
    - Console log for body count verification
  - **New takeDamage() method:** Convenience wrapper for browser console testing: `ws.takeDamage(10)`
  - **update():** Completely replaced Phase 3 arrow-key pan with:
    - `this.pointer.updateWorldPoint(this.cameras.main)`
    - `this.player.update(this.wasd, this.pointer)`

### Verification (Automated)

| Check | Expected | Result |
|-------|----------|--------|
| `import Player` in WorldScene.js | 1 match | ✓ |
| `new Player(this` in WorldScene.js | 1 match | ✓ |
| `startFollow` in WorldScene.js | 1 match | ✓ |
| `takeDamage` in WorldScene.js | 3 match references | ✓ |
| `buildingGroup` in WorldScene.js | 4+ matches | ✓ |
| `physics.add.collider` in WorldScene.js | 1 match | ✓ |
| `updateWorldPoint` in WorldScene.js | 1 match | ✓ |
| `player.update` in WorldScene.js | 1 match | ✓ |
| CAM_SPEED count | 0 | ✓ |
| cursors count | 0 | ✓ |

### Browser Smoke-Test Required (Checkpoint Task 3)

This plan is **blocked pending browser smoke-test** per the plan's checkpoint requirement. The user must verify in a browser:

1. **PLYR-01 + PLYR-02 (Movement):** WASD movement, diagonal speed normalized, instant stop on key release
2. **PLYR-03 (Rotation):** Sprite faces mouse cursor, persists when idle
3. **PLYR-06 (Building collision):** Player blocked at building walls, cannot enter interiors
4. **MAP-05 (Camera follow):** Camera follows with smooth lerp, clamps at world edges
5. **PLYR-04 + PLYR-05 (HP + flash):** `ws.takeDamage(10)` in console decrements HP and flashes red

**Console verification:** After map loads, check for "Building collision bodies created: [N]" where N > 0.

### Notable Deviations from Plan

None. Implementation matches plan exactly.

### Potential Issues

- **Rotation offset:** The -PI/2 offset assumes manBlue_stand.png faces north. If sprite faces right in the browser, the offset needs adjustment.
- **Zone+staticBody collision:** If invisible Zone+staticBody bodies do not block the player, the fallback in RESEARCH.md (Assumption A4) is to use preloaded 1x1 pixel images as static bodies.
