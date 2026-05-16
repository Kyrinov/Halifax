---
phase: 6
slug: enemy-entities
status: complete
nyquist_compliant: false
manual_signoff: true
wave_0_complete: true
created: 2026-05-16
validated: 2026-05-16
---

# Phase 6 — Validation Strategy

> Phase 6 is validated with syntax/static checks plus browser human verification. No JS test runner exists in this project yet, so gameplay behavior remains manual-only.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | None — browser-only Phaser app; syntax checks via Node |
| **Config file** | none |
| **Quick run command** | `node --check src/scenes/WorldScene.js` |
| **Full suite command** | `node --check src/entities/BaseEnemy.js && node --check src/entities/ZombieEnemy.js && node --check src/entities/RobotEnemy.js && node --check src/entities/AlienEnemy.js && node --check src/combat/EnemyProjectile.js && node --check src/scenes/WorldScene.js && node --check src/main.js && node tests/geometry-smoke.js` |
| **Estimated runtime** | ~1 second automated; ~10 minutes browser walkthrough |

---

## Sampling Rate

- **After every task commit:** Run the relevant `node --check` command for changed JS files.
- **After every plan wave:** Run the full suite command and browser smoke test.
- **Before Phase 7 planning:** Human walkthrough of all ENMY requirements must pass.
- **Max feedback latency:** < 15 minutes during manual gameplay validation.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 6-01-01 | 01 | 1 | ENMY-05, ENMY-06 | — | N/A | syntax + static + browser | `node --check src/entities/BaseEnemy.js` | `src/entities/BaseEnemy.js` | ✅ green |
| 6-01-02 | 01 | 1 | ENMY-02 | — | N/A | syntax + browser | `node --check src/entities/ZombieEnemy.js` | `src/entities/ZombieEnemy.js` | ✅ green |
| 6-01-03 | 01 | 1 | ENMY-03 | — | N/A | syntax + browser | `node --check src/entities/RobotEnemy.js` | `src/entities/RobotEnemy.js` | ✅ green |
| 6-01-04 | 01 | 1 | ENMY-04 | — | N/A | syntax + browser | `node --check src/entities/AlienEnemy.js` | `src/entities/AlienEnemy.js` | ✅ green |
| 6-01-05 | 01 | 1 | ENMY-03 | — | N/A | syntax + browser | `node --check src/combat/EnemyProjectile.js` | `src/combat/EnemyProjectile.js` | ✅ green |
| 6-02-01 | 02 | 2 | ENMY-01, ENMY-08 | — | N/A | syntax + browser | `node --check src/scenes/WorldScene.js` | `src/scenes/WorldScene.js` | ✅ green |
| 6-02-02 | 02 | 2 | ENMY-02, ENMY-03, ENMY-04, ENMY-06, ENMY-07 | — | N/A | syntax + browser | `node --check src/scenes/WorldScene.js` | `src/scenes/WorldScene.js` | ✅ green |
| 6-02-03 | 02 | 2 | ENMY-01..08 | — | N/A | browser manual | Human verification, 2026-05-16 | browser runtime | ✅ green |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

Existing source files cover the phase requirements:

- [x] `src/entities/BaseEnemy.js` — shared FSM, damage/death, building collision, separation steering.
- [x] `src/entities/ZombieEnemy.js` — random patrol, chase, contact-damage support, 60 HP.
- [x] `src/entities/RobotEnemy.js` — 80 HP, medium speed, chases before 350px firing range, fires enemy projectiles.
- [x] `src/entities/AlienEnemy.js` — 100 HP, fast speed, green-tinted AoE burst.
- [x] `src/combat/EnemyProjectile.js` — silent robot projectile pool with range/building collision.
- [x] `src/scenes/WorldScene.js` — enemy groups, spawning, active-range gate, overlaps, AI update loop.

---

## Manual-Only Verifications

| ID | Requirement | Result | What was checked |
|----|-------------|--------|------------------|
| M-01 | ENMY-01 | ✅ pass | Initial zombies spawn at least 400px from the player. |
| M-02 | ENMY-02 | ✅ pass | Zombies patrol, chase inside 300px, deal contact damage, and die after repeated shots/melee. |
| M-03 | ENMY-03 | ✅ pass after fix | Robot can be force-spawned, now chases from 500px to 350px, and fires ranged projectiles inside 350px. |
| M-04 | ENMY-04 | ✅ pass | Alien can be force-spawned, is visually distinct, and damages player with AoE inside 80px. |
| M-05 | ENMY-05 | ✅ pass | All enemy types extend `BaseEnemy` and use shared FSM update path. |
| M-06 | ENMY-06 | ✅ pass | Overlapping enemies visibly separate instead of stacking. |
| M-07 | ENMY-07 | ✅ pass | Active enemy scan gates updates by 1200px and no longer reactivates dead enemies. |
| M-08 | ENMY-08 | ✅ pass | Downtown initial spawn is zombie-only; robot/alien validation uses debug force-spawn helpers. |

---

## Validation Audit 2026-05-16

| Metric | Count |
|--------|-------|
| Gaps found | 3 |
| Resolved | 3 |
| Escalated | 0 |

Resolved gaps:

- Stale validation artifact referenced `Zombie.js`, `Robot.js`, `Alien.js`, and plan 06-03; corrected to actual Phase 6 files and plans.
- Dead enemies could be re-enabled by the active-range gate and appear invincible; `getAllActiveEnemies()` now skips `!enemy.isAlive()`.
- Robot force-spawn at +400px did not move because `alertRadius` equaled `attackRadius`; robot alert radius is now 500px while firing remains 350px.

---

## Validation Sign-Off

- [x] All executed phase tasks have automated syntax verification.
- [x] All implemented Phase 6 files exist and parse successfully.
- [x] Browser human verification completed on 2026-05-16.
- [x] No watch-mode commands used.
- [x] Feedback latency < 15 minutes during human verification.
- [ ] `nyquist_compliant: true` set in frontmatter.

**Approval:** approved 2026-05-16 for Phase 7 planning.

**Residual risk:** There is no automated browser/gameplay test runner yet. Phase 6 is functionally validated, but `nyquist_compliant` remains `false` until gameplay checks can be automated.
