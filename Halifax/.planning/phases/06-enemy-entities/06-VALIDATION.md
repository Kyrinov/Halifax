---
phase: 6
slug: enemy-entities
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-16
---

# Phase 6 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | None — browser-only; no automated test runner |
| **Config file** | none |
| **Quick run command** | Open `index.html` in browser; check DevTools console |
| **Full suite command** | Manual walkthrough of all success criteria |
| **Estimated runtime** | ~10 minutes per full walkthrough |

---

## Sampling Rate

- **After every task commit:** Open browser, check console for errors
- **After every plan wave:** Manual walkthrough of all requirements in that wave
- **Before `/gsd-verify-work`:** Full suite must pass (all 8 ENMY requirements verified)
- **Max feedback latency:** < 15 minutes

---

## Per-Task Verification Map

Each plan task includes a `<verify>` block with grep-based automated commands. These confirm file structure before browser smoke-test.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 6-01-01 | 01 | 1 | ENMY-05 | — | N/A | grep + browser | `node --check src/entities/BaseEnemy.js` | src/entities/BaseEnemy.js | ⬜ pending |
| 6-01-02 | 01 | 1 | ENMY-02 | — | N/A | grep + browser | `node --check src/entities/Zombie.js` | src/entities/Zombie.js | ⬜ pending |
| 6-01-03 | 01 | 1 | ENMY-03 | — | N/A | grep + browser | `node --check src/entities/Robot.js` | src/entities/Robot.js | ⬜ pending |
| 6-01-04 | 01 | 1 | ENMY-04 | — | N/A | grep + browser | `node --check src/entities/Alien.js` | src/entities/Alien.js | ⬜ pending |
| 6-02-01 | 02 | 2 | ENMY-06, ENMY-07 | — | N/A | grep + browser | `grep -n "separation\|setActive\|getFirstDead" src/scenes/WorldScene.js` | src/scenes/WorldScene.js | ⬜ pending |
| 6-02-02 | 02 | 2 | ENMY-01, ENMY-08 | — | N/A | grep + browser | `grep -n "spawnEnemy\|EnemySpawner\|district" src/scenes/WorldScene.js` | src/scenes/WorldScene.js | ⬜ pending |
| 6-03-01 | 03 | 3 | ENMY-01..08 (all) | — | N/A | grep + browser | `grep -n "overlap\|collider\|buildingBodies" src/scenes/WorldScene.js` | src/scenes/WorldScene.js | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/entities/BaseEnemy.js` — new file (ENMY-05: shared FSM base class)
- [ ] `src/entities/Zombie.js` — new file (ENMY-02: patrol/chase/attack, 60 HP, contact damage)
- [ ] `src/entities/Robot.js` — new file (ENMY-03: ranged attack at 350px, 80 HP)
- [ ] `src/entities/Alien.js` — new file (ENMY-04: AoE burst at 80px, 100 HP)
- [ ] New constants in `src/constants.js` — ZOMBIE_HP, ZOMBIE_SPEED, ZOMBIE_ALERT_RADIUS, ZOMBIE_ATTACK_RADIUS, ZOMBIE_DAMAGE_PER_S, ROBOT_HP, ROBOT_SPEED, ROBOT_ALERT_RADIUS, ROBOT_ATTACK_RADIUS, ALIEN_HP, ALIEN_SPEED, ALIEN_ALERT_RADIUS, ALIEN_ATTACK_RADIUS, ENEMY_POOL_MAX, ENEMY_ACTIVE_RADIUS, SEPARATION_RADIUS, SEPARATION_FORCE

---

## Manual-Only Verifications

These require a running browser session and cannot be automated with grep:

| ID | Requirement | What to check |
|----|-------------|---------------|
| M-01 | ENMY-02 | Zombie wanders randomly when player is >300px away; switches to chase when player enters 300px; visibly approaches and deals contact damage |
| M-02 | ENMY-03 | Robot fires laser projectile toward player when within 350px; projectile uses existing Projectile pool |
| M-03 | ENMY-04 | Alien performs AoE burst when within 80px; burst hits player; Alien is visually distinct from Zombie/Robot |
| M-04 | ENMY-06 | No two enemies visually stack on same position — repulsion pushes overlapping enemies apart |
| M-05 | ENMY-07 | Enemies beyond 1200px of player do not tick (no console log churn from distant enemies) |
| M-06 | ENMY-01 | Enemies spawn outside 400px radius of player's starting position |
| M-07 | ENMY-08 | Downtown spawns only zombies initially |
| M-08 | All | No console errors on enemy death (recycle into pool, no null-ref crashes) |
