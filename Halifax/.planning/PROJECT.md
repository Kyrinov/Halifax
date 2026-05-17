# Halifax: Open-World Adventure

## What This Is

A browser-based top-down open-world adventure game set in the real city of Halifax, Nova Scotia. The player controls a character sprite navigating actual Halifax streets (sourced from OpenStreetMap data), fighting waves of zombies, robots, and aliens across four distinct city districts. Built with Phaser 3.90.0, ES6 modules, and a Web Worker for OSM parsing.

**v1.0 shipped 2026-05-16** — full combat loop playable in browser.

## Core Value

The player can freely wander a recognizable Halifax and fight enemies — the map must feel like Halifax, and combat must feel responsive.

## Requirements

### Validated (v1.0)

- ✓ OSM map.osm parsed in Web Worker; roads/buildings as pixel-space JS objects — v1.0
- ✓ Halifax map rendered as RenderTexture (roads as polylines, buildings as filled polygons) — v1.0
- ✓ Player moves with WASD, faces mouse, blocked by building footprints — v1.0
- ✓ Camera follows player with smooth lerp, clamped to world bounds — v1.0
- ✓ Melee attack (F/Space): ±45° arc, 70px, 25 dmg, 500ms cooldown — v1.0
- ✓ Ranged attack (left-click): laser projectile, 15 dmg, 600px range — v1.0
- ✓ Hit feedback: flash tint, floating damage numbers, audio — v1.0
- ✓ Three enemy types (Zombie/Robot/Alien) with FSM AI and object pools — v1.0
- ✓ Four Halifax districts (Downtown/North End/South End/Waterfront) with kill-threshold unlock — v1.0
- ✓ HUD: animated health bar, kill count, level, district banner — v1.0
- ✓ You Died overlay with Respawn (teleport, no scene restart) — v1.0

### Active (v2.0)

- [ ] Building footprint areas rendered with Roguelike City Pack tile sprites (POLSH-05)
- [ ] Screen shake on heavy hits and explosions (POLSH-01)
- [ ] Muzzle flash sprite on ranged fire (POLSH-02)
- [ ] Screen red vignette overlay when HP < 30% (POLSH-03)
- [ ] Ambient city audio per district (POLSH-04)
- [ ] Enemies drop weapon pickups on death; player equips on walk-over (RANG-06)
- [ ] Weapon types: pistol, shotgun, laser with distinct fire rates and damage (RANG-07)
- [ ] Mission system: NPC gives location-based objectives (MISS-01)
- [ ] Mission completion unlocks bonus content or player upgrades (MISS-02)

### Out of Scope

- Isometric camera — Roguelike City Pack tiles are top-down only
- Story/dialogue missions (v1) — v2 mission system, but no NPC dialogue trees
- Multiplayer — single-player only
- Mobile/touch controls — keyboard + mouse only
- Procedural map generation — OSM is the geographic source of truth
- 3D assets — 2D sprites only
- LocalStorage save/load — in-session play only
- Pathfinding (A*) — separation steering handles corner cases
- Camera zoom on combat — destroys spatial awareness
- Click-to-move — conflicts with WASD scheme

## Context

- **Codebase:** ~1,910 LOC JavaScript across 17 ES6 modules in `src/`
- **Tech stack:** Phaser 3.90.0 (CDN), ES6 modules, Web Worker (OSM parse), Web Audio (Phaser)
- **Map data:** `map.osm` — 14MB OpenStreetMap export, 340 roads, 3,575 buildings
- **Assets:** Kenney All-in-1 pack at `~/game_assets/` — Topdown Shooter atlas, Robot Pack PNGs, Alien UFO Pack, Roguelike City Pack (unused in v1)
- **World size:** 7566 × 5730 px at 3 px/m, equirectangular projection with cos(44.64°) ≈ 0.7116 correction

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Phaser 3.90.0 vs vanilla Canvas | Phaser has tilemap, camera follow, Arcade physics, spritesheet animation | ✓ Good — physics groups and overlap colliders worked cleanly |
| RenderTexture bake | 6,000+ polylines/frame would exhaust 16ms budget | ✓ Good — bake-once at load, zero per-frame cost |
| Web Worker for OSM parse | 14MB XML parse would freeze main thread | ✓ Good — loading bar animates during parse |
| Building footprint collision (not AABB) | Sidewalks and angled footprints remain navigable | ✓ Good — spatial grid index makes it performant |
| Enemy object pools (manual, not classType) | classType calls constructor with 0 args; ours requires (scene, x, y) | ✓ Good — manual pool + sprite.enemyRef back-reference works cleanly |
| UIScene parallel to WorldScene | Fixed camera, no setScrollFactor per object | ✓ Good — registry event bus kept scenes decoupled |
| Respawn via teleport (not scene.restart) | scene.restart would re-run OSM worker and double-register overlaps | ✓ Good — zero side effects |
| Atlas XML load with explicit PNG paths | XML imagePath attributes are wrong in source files | ✓ Good — explicit paths required for both atlases |

## Constraints

- **Assets:** Use `~/game_assets/` only — no CDN art downloads
- **Runtime:** Browser (index.html + ES6 modules in src/)
- **Map:** `map.osm` as geographic source of truth
- **Code style:** ES6+ modules, no TypeScript
- **Execution:** Plans must be Qwen-executable — explicit paths, signatures, no open design decisions

---
*Last updated: 2026-05-16 after v1.0 milestone*
