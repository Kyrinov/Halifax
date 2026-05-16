---
phase: 05-combat-system
plan: 02
subsystem: combat
tags: [projectile, physics-pool, ranged-attack, laser, building-collision]

requires:
  - phase: 04-player-entity-camera
    provides: player sprite with rotation/movement, building physics bodies, spatial grid (collisionIndex)
  - phase: 05-combat-system
    provides: 8 combat constants from constants.js (BULLET_SPEED, BULLET_RANGE), circleIntersectsBuildings from geometry.js

provides:
  - Projectile.js — physics group pool class with fire(), update(delta, collisionIndex), distance tracking

affects:
  - 05-combat-system/05-03

tech-stack:
  added: []
  patterns:
    - Pool via physics.add.group({ classType, maxSize, allowGravity, defaultKey })
    - getFirstDead(true, x, y, key) for pool retrieval
    - circleIntersectsBuildings for building collision instead of Zone bodies
    - distanceTravelled for range-based kill instead of physics timer

key-files:
  created:
    - src/combat/Projectile.js
  modified:
    - src/constants.js

key-decisions:
  - Pool maxSize: 20 (unlimited ammo means pool is the only cap, not a restriction concern)
  - Building collision via circleIntersectsBuildings(index, x, y, 4) — avoids 3,575 Zone bodies
  - BULLET_DAMAGE intentionally NOT imported here — handled in WorldScene overlap callback
  - Bullet speed: 600 px/s, range: 600 px — max bullet lifetime at 60fps ≈ 1 second

patterns-established:
  - "Projectile pool pattern: physics.add.group with getFirstDead/killed pattern"
  - "Building collision via spatial grid — no physics group overlap for static geometry"
  - "Distance tracking via accumulation: delta / 1000 * speed per frame"

requirements-completed:
  - RANG-01
  - RANG-02
  - RANG-03
  - RANG-04
  - RANG-05

duration: 10min
completed: 2026-05-16
---

# Phase 5-02: Projectile Pool with Range Kill & Building Collision

**Self-contained laser projectile pool with physics group management, circleIntersectsBuildings building collision, and distance-based range kill**

## Performance

- **Duration:** 10 min
- **Started:** 2026-05-16T13:40:00Z
- **Completed:** 2026-05-16T13:50:00Z
- **Tasks:** 1
- **Files modified:** 1

## Accomplishments

- Created Projectile.js — ES6 class wrapping Arcade Physics group pool
- Pool uses getFirstDead(true, x, y, 'laserBlue1') with maxSize: 20
- fireAt() sets velocity via cos/sin(angle) * BULLET_SPEED (600 px/s)
- update(delta, collisionIndex) handles building collision via circleIntersectsBuildings and range kill at 600px
- All acceptance criteria verified via grep (zero setTimeout/Date.now, correct pool pattern, sound.play at fire time)

## Task Commits

Each task was committed atomically:

1. **Task 1: Create Projectile.js pool class** - `801b0cd` (feat)

**Plan metadata:** `801b0cd` (docs: complete plan)

## Files Created/Modified

- `src/combat/Projectile.js` — Projectile pool: physics.add.group creation, fireAt(x,y,angle), update(delta,collisionIndex) with building collision via circleIntersectsBuildings and distance-based range kill

## Decisions Made

None — plan executed exactly as specified. All code patterns match the interfaces block in PLAN.md.

## Deviations from Plan

None - plan executed exactly as written

## Issues Encountered

None

## Next Phase Readiness

Phase 5-03 (WorldScene wiring) needs both Phase 5-01 (MeleeAttack + CombatFeedback) and Phase 5-02 (Projectile) to be complete. All imports are ready.

---
*Phase: 05-combat-system*
*Completed: 2026-05-16*
