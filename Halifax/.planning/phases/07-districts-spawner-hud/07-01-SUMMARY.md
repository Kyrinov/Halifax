---
phase: 07-districts-spawner-hud
plan: 01
subsystem: district-system
tags: [districts, spawner, registry, respawn]
key-files:
  created:
    - src/constants.js
    - src/scenes/WorldScene.js
  modified:
    - src/constants.js
metrics:
  lines_added: 145
  lines_modified: 10
  files_changed: 2
---

# Phase 7, Plan 01 — Districts, Spawner, Registry, Respawn — SUMMARY

## What Was Built

Added the complete district system backend to the Halifax game: district constants, detection, unlock sequencing, district-aware enemy spawner, registry synchronization, and the respawn method.

## Commit Summary

1. **feat(phase-7): add DISTRICTS array and DOWNTOWN_SPAWN to constants.js** — Added four district bounding boxes (Downtown, North End, South End, Waterfront) with kill thresholds (0/10/25/45) and enemy compositions, plus DOWNTOWN_SPAWN spawn coordinate
2. **feat(phase-7): wire district system into WorldScene** — Added _currentDistrict/_unlockedDistricts/_visitedDistricts fields, 5 new registry keys, spawnDistrictEnemies(), _checkDistrict(), _checkDistrictUnlock(), respawn(), HP sync at all damage sites, kill-to-unlock at all 4 kill sites

## Deviations

None. All 8 planned changes were implemented exactly as specified in the plan file.

## Self-Check: PASSED

- [x] constants.js exports DISTRICTS (4 entries) and DOWNTOWN_SPAWN
- [x] WorldScene import includes DISTRICTS, DOWNTOWN_SPAWN
- [x] Three instance fields added to constructor (_currentDistrict, _unlockedDistricts, _visitedDistricts)
- [x] Five registry keys initialized in worker.onmessage (hp, maxHp, districtName, playerDied, kills)
- [x] spawnDistrictEnemies replaces spawnInitialEnemies for initial spawn
- [x] _checkDistrict() called per-frame in update() after player.update()
- [x] _checkDistrictUnlock() called after all 4 kill increment sites
- [x] registry.set('hp', this.player.hp) at both takeDamage call sites (enemy bullet + zombie contact)
- [x] playerDied guard set at both takeDamage sites
- [x] Four new methods added: spawnDistrictEnemies, _checkDistrict, _checkDistrictUnlock, respawn
- [x] All existing exports in constants.js unchanged
- [x] spawnInitialEnemies kept in place for console compatibility
- [x] All acceptance criteria verified via grep

## Issues Encountered

None. All edits applied cleanly with no conflicts.
