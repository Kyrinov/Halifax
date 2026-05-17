---
phase: 2
slug: coordinate-transform-osm-parse
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-15
---

# Phase 2 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Browser console + Python http.server (no test framework — browser game) |
| **Config file** | none |
| **Quick run command** | `python3 -m http.server 8080` then open browser console |
| **Full suite command** | Open browser → check console for `roads` and `buildings` arrays |
| **Estimated runtime** | ~10 seconds |

---

## Sampling Rate

- **After every task commit:** Open browser → check console for errors
- **After every plan wave:** Run full browser validation (console output check)
- **Before `/gsd-verify-work`:** Full suite must be green
- **Max feedback latency:** 30 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 2-01-01 | 01 | 1 | MAP-01 | — | Worker file loads without CORS error | manual | open browser console, check no Worker errors | ✅ after task | ⬜ pending |
| 2-01-02 | 01 | 1 | MAP-01 | — | Worker parses roads/buildings arrays | manual | console.log(roads.length) > 0, buildings.length > 0 | ✅ after task | ⬜ pending |
| 2-01-03 | 01 | 1 | MAP-04 | — | Coordinate transform spot-check | manual | verify known coord maps to expected px range | ✅ after task | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

*No test framework installation required — browser-based validation only.*

*Existing infrastructure covers all phase requirements.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Loading bar continues animating during OSM parse | MAP-01 | Requires visual browser observation | Open game, observe loading bar animates while OSM loads (no freeze) |
| console shows roads[] and buildings[] after postMessage | MAP-01 | Browser console output | Open DevTools → Console; after game loads see "roads: [...]" and "buildings: [...]" logged |
| Coordinate spot-check: lat 44.640 lon -63.585 → x≈3448 y≈1730 | MAP-04 | Requires runtime coordinate output | Add temporary console.log of a known point's converted coordinates |
| Road filter excludes footway/service/steps/cycleway | MAP-04 | Requires inspection of filtered output | Check roads array has no entries with highway=footway/service/steps/cycleway |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
