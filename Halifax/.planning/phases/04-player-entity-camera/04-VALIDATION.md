---
phase: 4
slug: player-entity-camera
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-15
---

# Phase 4 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | None — browser-only; no automated test runner |
| **Config file** | none |
| **Quick run command** | Open `index.html` in browser; check DevTools console |
| **Full suite command** | Manual walkthrough of all 5 success criteria |
| **Estimated runtime** | ~5 minutes |

---

## Sampling Rate

- **After every task commit:** Open `index.html` in browser; confirm no console errors
- **After every plan wave:** Full manual walkthrough of all success criteria
- **Before `/gsd-verify-work`:** All 5 success criteria must be manually verified
- **Max feedback latency:** ~5 minutes

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 4-01-01 | 01 | 1 | PLYR-01, PLYR-02 | — | N/A | manual | Press WASD; verify movement and diagonal speed | ❌ W0 | ⬜ pending |
| 4-01-02 | 01 | 1 | PLYR-03 | — | N/A | manual | Move mouse around player; verify rotation | ❌ W0 | ⬜ pending |
| 4-01-03 | 01 | 1 | PLYR-06 | — | N/A | manual | Walk into building; verify blocked | ❌ W0 | ⬜ pending |
| 4-01-04 | 01 | 1 | PLYR-04, PLYR-05 | — | N/A | manual | `ws.takeDamage(10)` in console; verify HP+flash | ❌ W0 | ⬜ pending |
| 4-01-05 | 01 | 1 | MAP-05 | — | N/A | manual | Walk to world corners; verify camera clamp | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

*No automated test framework. All verification is manual via browser console and visual inspection.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Player moves with WASD, smooth | PLYR-01 | Browser physics; no headless runner | Press WASD in loaded game; sprite moves without console errors |
| Diagonal speed = 0.707x cardinal | PLYR-02 | Requires running physics engine | Add `console.log(Math.sqrt(vx**2+vy**2))` in update(); expect ~200 cardinal, ~141.4 diagonal |
| Sprite rotates to face mouse | PLYR-03 | Requires pointer input | Move mouse in circle around player; sprite should track continuously |
| HP reduces on takeDamage() | PLYR-04 | No unit test infra | Run `game.scene.getScene('World').takeDamage(10)` in console; verify hp === 90 |
| Red flash on damage | PLYR-05 | Requires Phaser tint rendering | Call takeDamage(); sprite flashes red ~150ms |
| Blocked by buildings | PLYR-06 | Requires physics + building data | Walk player into any building; verify hard stop at wall |
| Camera follows with lerp, clamps | MAP-05 | Requires player + camera running | Walk to all four world corners; no black void |

---

## Validation Sign-Off

- [ ] All tasks have manual verify instructions
- [ ] No automated test stubs needed (browser-only project)
- [ ] All 5 success criteria manually walkthrough-able
- [ ] `nyquist_compliant: true` set in frontmatter after verification

**Approval:** pending
