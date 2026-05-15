---
phase: 1
slug: scaffold-asset-pipeline
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-15
---

# Phase 1 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | None (browser game — visual verification + grep) |
| **Config file** | none — no test runner |
| **Quick run command** | `open http://localhost:8080` (with `python3 -m http.server 8080` running) |
| **Full suite command** | Visual checklist + grep checks below |
| **Estimated runtime** | ~30 seconds |

---

## Sampling Rate

- **After every task commit:** Open browser, check console for errors
- **After every plan wave:** Run all grep checks + full visual test in browser
- **Before `/gsd-verify-work`:** All 4 success criteria confirmed green

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 1-01-01 | 01 | 1 | INFRA-01 | — | N/A | manual | `grep "phaser@3.90.0" index.html` | ❌ W0 | ⬜ pending |
| 1-01-02 | 01 | 1 | INFRA-01 | — | N/A | manual | Open `http://localhost:8080`, confirm loading bar appears | ❌ W0 | ⬜ pending |
| 1-01-03 | 01 | 1 | INFRA-02 | — | N/A | automated | `grep -r "game_assets" src/ \|\| echo "PASS"` | ❌ W0 | ⬜ pending |
| 1-01-04 | 01 | 1 | INFRA-03 | — | N/A | automated | `grep -rn "anims.create" src/ \| grep -v "anims.exists"` (expect empty) | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `index.html` — Phaser CDN + module script tag
- [ ] `src/main.js` — game entry point, Phaser.Game config
- [ ] `src/constants.js` — WORLD_W, WORLD_H, BOUNDS
- [ ] `src/scenes/BootScene.js`
- [ ] `src/scenes/PreloadScene.js` — loading bar + all asset loads
- [ ] `src/scenes/WorldScene.js` — green background stub
- [ ] `src/scenes/UIScene.js` — empty stub for Phase 7
- [ ] `src/assets/topdown/spritesheet_characters.png` + `.xml` — copied from ~/game_assets/
- [ ] `src/assets/alien/spritesheet_lasers.png` + `.xml` — copied from ~/game_assets/
- [ ] `src/assets/alien/laserBlue1.png` — copied from ~/game_assets/
- [ ] `src/assets/robots/robot_blue.png` + `robot_green.png` — copied from ~/game_assets/
- [ ] `src/assets/audio/laser_fire.ogg` + `melee_hit.ogg` — copied from ~/game_assets/

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Loading bar animates during asset load | INFRA-01 | No automated browser test harness | Open `http://localhost:8080`, watch for green progress bar filling from left to right |
| World scene appears after loading | INFRA-01 | Visual | After loading bar completes, verify blank green world is visible, no console errors |
| No 404s in network tab | INFRA-02 | Browser DevTools | Open Network tab, reload, verify all asset loads return 200 |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
