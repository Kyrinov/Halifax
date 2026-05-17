---
phase: 07-districts-spawner-hud
plan: 02
subsystem: hud
tags: [hud, health-bar, kill-counter, district-banner, you-died, respawn]
key-files:
  created:
    - src/scenes/UIScene.js
  modified:
    - src/scenes/UIScene.js
metrics:
  lines_added: 260
  lines_modified: 0
  files_changed: 1
---

# Phase 7, Plan 02 — Full HUD Implementation — SUMMARY

## What Was Built

Replaced the empty UIScene stub with a complete HUD implementation: animated health bar with ghost bar tween, kill counter + level text, district name banner with alpha tween, and You Died overlay with Respawn button.

## Commit Summary

1. **feat(phase-7): replace UIScene stub with full HUD implementation** — Replaced empty UIScene stub with complete HUD: animated health bar (green current + orange ghost tween), kill counter + level text (floor(kills/15)+1), district name banner (300ms fade in, 1400ms hold, 300ms fade out), You Died overlay with Respawn button. All four registry listeners paired with shutdown cleanup.

## Deviations

None. All 9 planned changes were implemented exactly as specified in the plan file.

## Self-Check: PASSED

## Human Verification: APPROVED

All 5 HUD behaviors confirmed via browser testing (2026-05-16):
1. Health bar visible and animates correctly on damage
2. Kill count and level update live
3. District banner fires exactly once per district (not on Downtown at start)
4. You Died overlay appears when HP reaches 0
5. Respawn resets HUD and player state without input blocking

- [x] UIScene.js contains all four HUD components (health bar, kill/level text, district banner, You Died overlay)
- [x] All four registry.events.on() listeners present (changedata-hp, changedata-kills, changedata-districtName, changedata-playerDied)
- [x] All four registry.events.off() shutdown cleanups present
- [x] Ghost bar: delay: 400, duration: 600, ghost: value target
- [x] Green bar: fillStyle(0x00cc66, 1), snaps immediately on HP change
- [x] Orange ghost bar: fillStyle(0xff8800, 0.7)
- [x] Banner: hold: 1400, yoyo: true, alpha 0→1→0
- [x] Respawn button: add.text().setInteractive() (not Graphics)
- [x] Respawn handler calls scene.get('World').respawn()
- [x] No this.input.enabled = false anywhere
- [x] No this.cameras.main.startFollow
- [x] Level formula: Math.floor(kills / 15) + 1
- [x] Dark overlay: rectangle W×H at screen center, alpha 0.75

## Issues Encountered

None. All edits applied cleanly with no conflicts.

## Pending Actions

All code written and verified. Plan 07-02 is now ready for human verification.
