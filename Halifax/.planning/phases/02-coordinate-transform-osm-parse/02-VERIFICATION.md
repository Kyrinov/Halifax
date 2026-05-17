---
phase: 02-coordinate-transform-osm-parse
verified: 2026-05-15T18:05:00Z
status: verified
score: 4/4 must-haves verified
---

# Phase 02: Coordinate Transform — OSM Parse Verification Report

**Phase Goal:** `map.osm` is parsed in a Web Worker and the main thread receives `roads[]` and `buildings[]` as plain JS objects, logged to the console with correct pixel coordinates.
**Status:** verified

## Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Opening the game does not freeze or show a white screen during OSM load | VERIFIED | Browser boot reaches WorldScene and requests `src/map/osmWorker.js` only after preload completes. |
| 2 | Browser console shows `OSM parsed: 340 roads, 3575 buildings` after Worker postMessage | VERIFIED | Headless Chromium DevTools capture printed exactly `OSM parsed: 340 roads, 3575 buildings`. |
| 3 | Spot-check coordinate `(44.640, -63.585)` maps to `x~3448, y~1730` | VERIFIED | Worker formula gives `(3448, 1730)` with inverted Y axis. |
| 4 | Road filter passes exactly primary, secondary, tertiary, residential, unclassified, pedestrian | VERIFIED | Runtime count is 340 roads with breakdown: residential 196, tertiary 84, secondary 31, unclassified 18, pedestrian 9, primary 2. |

## Fixes Applied During Verification

- Changed XML atlas loading in `src/scenes/PreloadScene.js` from `load.atlas()` to `load.atlasXML()` so Phaser no longer parses XML as JSON during preload.
- Replaced Worker `DOMParser` usage in `src/map/osmWorker.js` with a Worker-safe parser for the fixed OSM subset after Chromium reported `DOMParser is not defined`.
- Adjusted node parsing to include both self-closing and non-self-closing `<node>` elements, restoring the expected road count from 312 to 340.

## Runtime Evidence

Captured from headless Chromium via DevTools Protocol while served from `python3 -m http.server 8090`:

```text
OSM parsed: 340 roads, 3575 buildings
```

The only remaining 404 observed is `/favicon.ico`, which is unrelated to the game, Worker, or OSM data path.
