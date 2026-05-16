---
phase: 5
slug: combat-system
status: draft
nyquist_compliant: true
wave_0_complete: false
created: 2026-05-16
---

# Phase 5 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | None — browser-only; no automated test runner |
| **Config file** | none |
| **Quick run command** | Open `index.html` in browser; check DevTools console |
| **Full suite command** | Manual walkthrough of all success criteria |
| **Estimated runtime** | ~5 minutes per full walkthrough |

---

## Sampling Rate

- **After every task commit:** Open browser, check console for errors
- **After every plan wave:** Manual walkthrough of all requirements in that wave
- **Before `/gsd-verify-work`:** Full suite must pass (all 13 requirements verified)
- **Max feedback latency:** < 10 minutes

---

## Per-Task Verification Map

Each plan task includes a `<verify>` block with grep-based automated commands. These ARE the automated verify commands — they run without a test framework and confirm file structure before browser smoke-test.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 5-01-01 | 01 | 1 | MLEE-01..04, FDBK-01..03 | — | N/A | grep + browser | grep verify in 05-01-PLAN.md Task 1 + Task 2 | src/combat/MeleeAttack.js, src/combat/CombatFeedback.js | ⬜ pending |
| 5-02-01 | 02 | 1 | RANG-01..05 | — | N/A | grep + browser | grep verify in 05-02-PLAN.md Task 1 | src/combat/Projectile.js | ⬜ pending |
| 5-03-01 | 03 | 2 | all 13 IDs | — | N/A | grep + browser | grep verify in 05-03-PLAN.md Task 1 + Task 2 | src/scenes/WorldScene.js | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/combat/MeleeAttack.js` — new file (MLEE-01 through MLEE-04)
- [ ] `src/combat/Projectile.js` — new file (RANG-01 through RANG-05)
- [ ] `src/combat/CombatFeedback.js` — new file (FDBK-01, FDBK-02)
- [ ] New constants in `src/constants.js` — MELEE_RANGE, MELEE_ARC_DEG, MELEE_DAMAGE, MELEE_COOLDOWN_MS, BULLET_SPEED, BULLET_RANGE, BULLET_DAMAGE, HIT_FLASH_MS

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Melee arc ±45° shape | MLEE-02 | No test runner; geometry only verifiable visually | Position player at known distances/angles from dummy; confirm hits at <70px within arc, misses outside |
| 500ms cooldown feel | MLEE-03 | Timing is perceptual | Rapid-press F; second attack should be silently ignored; log `lastMeleeTime` to console |
| Bullet visual orientation | RANG-02 | Sprite rotation offset must be tuned in browser | Fire bullet; laser sprite should point in travel direction (not 90° offset) |
| Floating number timing | FDBK-02 | Tween duration is perceptual | Hit dummy; number should rise and fully fade in ~800ms |
| Audio latency | FDBK-04 | Subjective sub-50ms feel | Click — gunshot sound must feel instantaneous (no perceptible delay) |

---

## Browser Console Test Commands

```javascript
// Access WorldScene:
const ws = game.scene.getScene('World');

// Test melee hit on dummy (press F near dummy first, then run):
ws.dummyEnemies[0].hp;  // check before/after F press — should drop by 25 per hit (100 -> 75 -> 50 ...)

// Check active bullet count (run after firing and waiting):
ws.projectile.bulletGroup.countActive(true);  // should return 0 after bullets expire or hit

// Inspect projectile object to confirm it was instantiated:
ws.projectile;  // should be a Projectile instance (not null)
```

---

## Validation Sign-Off

- [x] All tasks have `<verify>` grep commands (automated) documented in their plan files
- [ ] Sampling continuity: no 3 consecutive tasks without browser smoke check
- [ ] Wave 0 covers all new files (MeleeAttack.js, Projectile.js, CombatFeedback.js)
- [ ] No watch-mode flags
- [ ] Feedback latency < 10 minutes
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
