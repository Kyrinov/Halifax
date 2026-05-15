---
phase: 3
slug: map-render
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-15
---

# Phase 3 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Browser manual + console assertions (no automated test runner; Phaser 3 game) |
| **Config file** | none |
| **Quick run command** | `open index.html` in browser, check DevTools console |
| **Full suite command** | `open index.html` in browser, verify all success criteria visually |
| **Estimated runtime** | ~30 seconds (visual inspection) |

---

## Sampling Rate

- **After every task commit:** Open game in browser, check console for errors
- **After every plan wave:** Full visual inspection against phase success criteria
- **Before `/gsd-verify-work`:** All 4 success criteria from ROADMAP.md must pass
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 3-01-01 | 01 | 1 | MAP-02 | — | N/A | manual | open index.html — roads visible as polylines | ✅ | ⬜ pending |
| 3-01-02 | 01 | 1 | MAP-03 | — | N/A | manual | open index.html — buildings visible as polygons | ✅ | ⬜ pending |
| 3-01-03 | 01 | 2 | MAP-05 | — | N/A | manual | drag camera to edges — no black void | ✅ | ⬜ pending |
| 3-01-04 | 01 | 2 | MAP-02 | — | N/A | manual | FPS stays above 55 during camera movement | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] No automated test framework install needed — Phaser game; browser-only verification

*Existing infrastructure (index.html + browser DevTools) covers all phase requirements.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Roads appear as polylines on dark background | MAP-02 | Phaser rendering; no headless test runner available | Open index.html, confirm street grid visible matching Halifax shape |
| Buildings appear as filled polygons | MAP-03 | Phaser rendering | Open index.html, confirm buildings distinguishable from roads |
| Camera drag to edges — no empty space | MAP-05 | Requires physical browser interaction | Open game, drag/WASD to world edges, confirm no black void |
| ≥55 fps during camera movement | MAP-02 success criteria | Performance measurement | Open DevTools Performance tab during camera drag |
| rt.draw() bakes full world (not clipped to canvas) | MAP-02 | Open research question A2 | Pan to edge of world and verify roads/buildings appear at extremes |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 60s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
