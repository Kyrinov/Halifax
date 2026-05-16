---
phase: 7
slug: districts-spawner-hud
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-16
---

# Phase 7 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Browser console + manual visual verification (no automated test runner — Phaser game) |
| **Config file** | none |
| **Quick run command** | Open `index.html` in browser, check console for errors |
| **Full suite command** | Open `index.html`, exercise all district/HUD/death scenarios manually |
| **Estimated runtime** | ~5 minutes manual walkthrough |

---

## Sampling Rate

- **After every task commit:** Open browser, check console for JS errors
- **After every plan wave:** Full manual walkthrough of changed features
- **Before `/gsd-verify-work`:** All 5 success criteria must pass manual check
- **Max feedback latency:** <5 minutes

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | Status |
|---------|------|------|-------------|-----------|-------------------|--------|
| 7-01-01 | 01 | 1 | DIST-01 | manual | browser: walk to district boundary, confirm bbox covers world | ⬜ pending |
| 7-01-02 | 01 | 1 | DIST-02, DIST-03 | manual | browser: `halifaxWorld.registry.get('kills')`, kill enemies to threshold | ⬜ pending |
| 7-01-03 | 01 | 1 | DIST-04 | visual | browser: enter new district, confirm 2s banner appears once | ⬜ pending |
| 7-02-01 | 02 | 2 | HUD-01 | visual | browser: take damage, confirm ghost bar fades (not snaps) | ⬜ pending |
| 7-02-02 | 02 | 2 | HUD-02 | visual | browser: kill enemies, confirm kill count and level update live | ⬜ pending |
| 7-02-03 | 02 | 2 | HUD-03 | visual | browser: `halifaxWorld.player.hp = 0; halifaxWorld.player.takeDamage(0)`, confirm You Died overlay, Respawn resets | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

Existing infrastructure covers all phase requirements (Phaser 3.90.0 CDN, no test runner needed).

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| District bounding box coverage | DIST-01 | Visual/spatial — no unit test runner | Walk player through all 4 corners of each district bbox |
| District name banner 2s display | DIST-04 | UI tween timing | Enter each district for first time, confirm banner appears and fades after ~2s |
| Ghost bar fade on HP change | HUD-01 | Visual tween | Call `halifaxWorld.player.takeDamage(20)` from console; bar should snap, ghost fades over ~500ms |
| Kill count + level live update | HUD-02 | Visual registry | Kill enemies, confirm HUD text updates each kill |
| You Died overlay + Respawn | HUD-03 | Full game flow | Reduce player HP to 0; overlay must appear; Respawn must reset HP to 100 and teleport to Downtown |
| District spawner accuracy | DIST-02, ENMY-08 | Requires killing enemies to trigger unlock | Progress through kill thresholds; verify correct enemy types per district |

---

## Validation Sign-Off

- [ ] All tasks have manual verification procedure above
- [ ] Wave 0: no new test infrastructure required
- [ ] No automated test commands (browser-only Phaser game)
- [ ] `nyquist_compliant: true` set in frontmatter after execution sign-off

**Approval:** pending
