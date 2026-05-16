---
phase: 06-enemy-entities
plan: "06-01"
subsystem: entities
tags: [enemy, fsm, state-machine, object-pool, separation-steering]

requires:
  - phase: 05-combat-system
    provides: Projectile pool class, MeleeAttack class, hitFlash/floatNumber feedback

provides:
  - BaseEnemy class with FSM (PATROL/CHASE/ATTACK), building collision, separation steering
  - ZombieEnemy with random-wander patrol and contact-damage support
  - RobotEnemy with ranged projectile firing via scene.enemyBulletPool
  - AlienEnemy with green-tinted AoE burst attack
  - EnemyProjectile pool class using laserGreen1 sprites (no sound)
  - 6 new enemy combat constants in constants.js

affects: [05-combat-system, 06-enemy-entities, 07-districts-spawner-hud]

tech-stack:
  added: []
  patterns: [plain ES6 entity class wrapping Phaser sprite, FSM with _patrol/_attack overrides, object-pool manual construction, separation steering, circleIntersectsBuildings for collision]

key-files:
  created:
    - src/entities/BaseEnemy.js
    - src/entities/ZombieEnemy.js
    - src/entities/RobotEnemy.js
    - src/entities/AlienEnemy.js
    - src/combat/EnemyProjectile.js
  modified:
    - src/constants.js

key-decisions:
  - "BaseEnemy wraps physics.add.sprite rather than extending Phaser.Sprite (avoids classType constructor issue)"
  - "Enemy projectile uses 'laserGreen1' from 'lasers' atlas to visually distinguish from player's laserBlue1"
  - "No sound.play() on enemy bullets — FDBK-04 is player-only; enemy bullets are silent"
  - "AlienEnemy uses green tint (0x00ff88) via setTint() as visual distinction placeholder"
  - "takeDamage() in BaseEnemy does NOT trigger hitFlash — feedback is WorldScene's responsibility per Phase 5 contract"

patterns-established:
  - "Manual pool pattern: physics.add.group for storage, new Cls(scene, x, y) for creation, sprite.enemyRef back-reference"
  - "FSM in BaseEnemy.update(): distance-based state transition, then _patrol/_chase/_attack dispatch"
  - "Buildings collision: circleIntersectsBuildings(grid, x, y, radius) in both _applyBuildingCollision and enemy projectiles"
  - "Separation steering: additive velocity nudge from neighbor repulsion after FSM velocity is set"

requirements-completed: ["ENMY-02", "ENMY-03", "ENMY-04", "ENMY-05", "ENMY-06", "ENMY-07"]

duration: ~15min
completed: 2026-05-16
---

# Phase 6: Enemy Entities Plan 01 Summary

**BaseEnemy FSM, Zombie/Robot/Alien entities, EnemyProjectile pool — core entity layer complete**

## Performance

- **Duration:** ~15min
- **Started:** 2026-05-16
- **Completed:** 2026-05-16
- **Tasks:** 2
- **Files modified:** 6

## Accomplishments

- Created BaseEnemy with FSM (PATROL/CHASE/ATTACK), building collision, and separation steering
- Implemented all 3 enemy types with distinct behaviors: zombie (random patrol + contact damage), robot (ranged fire), alien (AoE burst)
- Created EnemyProjectile pool (laserGreen1, maxSize:30, no sound) mirroring player Projectile.js
- Added 6 enemy constants to constants.js with proper typed documentation

## Task Commits

1. **Task 1: Enemy constants + BaseEnemy.js** - `09ab0fe` feat
2. **Task 2: ZombieEnemy, RobotEnemy, AlienEnemy, EnemyProjectile** - `09ab0fe` feat (same commit)

## Files Created/Modified

- `src/constants.js` - Added 6 enemy combat constants (ENEMY_BULLET_SPEED, ENEMY_BULLET_RANGE, ENEMY_BULLET_DAMAGE, SPAWN_MIN_DIST, ENEMY_ACTIVE_RANGE, ZOMBIE_CONTACT_DPS)
- `src/entities/BaseEnemy.js` - BaseEnemy class with FSM, takeDamage, die, isAlive, update, _chase, _patrol, _attack, _applyBuildingCollision, _separate
- `src/entities/ZombieEnemy.js` - ZombieEnemy with random-wander patrol (1500-2500ms) and contact damage (stop on attack)
- `src/entities/RobotEnemy.js` - RobotEnemy with ranged fire via scene.enemyBulletPool.fireAt on 1500ms cooldown
- `src/entities/AlienEnemy.js` - AlienEnemy with green-tinted AoE burst attack on 1500ms cooldown
- `src/combat/EnemyProjectile.js` - EnemyProjectile pool class using laserGreen1, no sound, mirrors Projectile.js

## Decisions Made

- No setTimeout in any entity file — all timers use scene.time.now (Phaser clock, respects pause)
- hitFlash and floatNumber called only at WorldScene call sites — not inside enemy classes (Phase 5 contract)
- Zombie typo frame 'zoimbie1_stand.png' preserved exactly as specified in spritesheet_characters.xml
- AlienEnemy uses setTint(0x00ff88) green tint as visual placeholder (no alien frame in topdown atlas)

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None

## Next Phase Readiness

Wave 1 complete. Ready for Plan 06-02 (Wave 2): WorldScene wiring — replacing dummy enemy with real groups, spawning AI loop, overlap colliders.

---
*Phase: 06-enemy-entities*
*Completed: 2026-05-16*
