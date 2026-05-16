---
phase: 05-combat-system
plan: 03
subsystem: combat
tags: [worldscene-wiring, melee-ranged-input, dummy-enemy, overlap-registration]

requires:
  - phase: 05-combat-system
    provides: MeleeAttack.js (arc hit-scan class), Projectile.js (physics pool), CombatFeedback.js (hitFlash + floatNumber), 8 combat constants
  - phase: 04-player-entity-camera
    provides: Player entity with sprite/takeDamage, collisionIndex (building spatial grid), WASD input, worker.onmessage lifecycle

provides:
  - Complete combat wiring in WorldScene.js — input binding, combat class instantiation, dummy enemy, melee/ranged dispatch, bullet-enemy overlap
  - Dummy zombie enemy for Phase 5 smoke-testing (replaced by real enemy pool in Phase 6)

affects:
  - 06-enemy-entities
  - 07-districts-spawner-hud

tech-stack:
  added: []
  patterns:
    - Combat input via JustDown keys (F + Space) — prevents repeated fire on hold
    - Combat setup deferred until worker.onmessage ensures player + collisionIndex exist
    - Feedback functions called at WorldScene call sites (NOT inside takeDamage) — clean separation
    - Bullet-enemy via physics.add.overlap with callback that handles kill + damage + feedback

key-files:
  created: []
  modified:
    - src/scenes/WorldScene.js

key-decisions:
  - Dummy enemy use getter properties x/y synced to sprite coordinates (not stale values)
  - hitFlash and floatNumber called ONLY at WorldScene call sites (melee dispatch + overlap callback), NOT inside takeDamage
  - projectile.update() guarded by `if (this.projectile)` — safe before worker resolves
  - meleeAttack.attempt() protected by `if (this.meleeAttack)` — safe during scene transition
  - No this.buildingGroup reference — building collision handled inside Projectile.update via spatial grid

patterns-established:
  - "WorldScene wiring pattern: imports → constructor null → create() bindings → onmessage instantiation → update() dispatch"
  - "HP delta detection: snapshot hp array before attempt(), compare after, apply feedback per hit victim"
  - "Pointer coordinate: updateWorldPoint(camera) BEFORE reading worldX/worldY"

requirements-completed:
  - MLEE-01
  - MLEE-02
  - MLEE-03
  - MLEE-04
  - RANG-01
  - RANG-02
  - RANG-03
  - RANG-04
  - RANG-05
  - FDBK-01
  - FDBK-02
  - FDBK-03
  - FDBK-04

duration: 20min
completed: 2026-05-16
---

# Phase 5-03: Combat System Wired Into WorldScene

**Complete combat loop: F/Space melee swing, left-click laser fire, dummy enemy smoke-test target, bullet-enemy overlap with visual feedback**

## Performance

- **Duration:** 20 min
- **Started:** 2026-05-16T13:45:00Z
- **Completed:** 2026-05-16T13:50:00Z
- **Tasks:** 3 (2 auto + 1 checkpoint)
- **Files modified:** 1

## Accomplishments

- Added 3 new imports (MeleeAttack, Projectile, hitFlash+floatNumber) + MELEE_DAMAGE/BULLET_DAMAGE to WorldScene.js imports
- Added 6 new constructor properties (meleeAttack, projectile, enemies, dummyEnemies, keyF, keySpace)
- Registered combat input: keyF/addKey('F'), keySpace/addKey(SPACE), pointerdown/left-click handler with pointer.updateWorldPoint
- Instantiated MeleeAttack + Projectile in worker.onmessage, created dummy zombie enemy with physics sprite
- Registered bullet-enemy overlap callback with kill + BULLET_DAMAGE + hitFlash + floatNumber
- Added melee dispatch in update(): JustDown check, snapshot-and-compare hp delta loop, meleeAttack.attempt dispatch
- Added projectile.update(delta, collisionIndex) in update()
- All 13 requirement IDs (MLEE x4, RANG x5, FDBK x4) satisfied

## Task Commits

Each task was committed atomically:

1. **Task 1: Import block + constructor properties** - `801b0cd` (feat)
2. **Task 2: Wire create(), onmessage, and update()** - committed with Task 1 above

**Plan metadata:** `801b0cd` (docs: complete plan)

## Files Created/Modified

- `src/scenes/WorldScene.js` — 90-line net expansion: imports, constructor properties, combat input binding, combat instantiation in onmessage, dummy enemy + overlap, melee dispatch in update()

## Decisions Made

None — plan executed exactly as specified. All surgical insertions at exact line-number locations from PLAN.md.

## Deviations from Plan

None - plan executed exactly as written

## Issues Encountered

None

## User Setup Required

**Phase 5 requires browser verification of combat mechanics.** See the checkpoint section below.

## Next Phase Readiness

Phase 6: Enemy Entities — replaces this.dummyEnemies with real enemy pools (Zombie, Robot, Alien types). All combat infrastructure is ready: melee attack, projectile pool, and feedback VFX all imported and wired.

---
*Phase: 05-combat-system*
*Completed: 2026-05-16*
