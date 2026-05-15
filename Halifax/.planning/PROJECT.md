# Halifax: Open-World Adventure

## What This Is

A browser-based top-down open-world adventure game set in the real city of Halifax, Nova Scotia. The player controls a character sprite navigating actual Halifax streets (sourced from OpenStreetMap data), fighting waves of aliens, robots, and zombies across distinct city districts. Built in HTML/Canvas/JS and intended to be coded by an AI agent (Qwen) from a well-defined plan.

## Core Value

The player can freely wander a recognizable Halifax and fight enemies — the map must feel like Halifax, and combat must feel responsive.

## Requirements

### Validated

(None yet — ship to validate)

### Active

**Map & World**
- [ ] OSM map.osm parsed to extract road network (streets as polylines, buildings as polygons)
- [ ] Halifax map rendered at runtime: roads drawn as canvas shapes, Kenney Roguelike City Pack tiles used for building/terrain fill
- [ ] Player can scroll/pan across the full map area (lat 44.628–44.645, lon -63.600–-63.568)
- [ ] Camera follows player sprite smoothly

**Player**
- [ ] Player represented as a top-down character sprite (Kenney Topdown Shooter or Roguelike Characters Pack)
- [ ] Player moves with WASD or arrow keys
- [ ] Player has a health bar (HUD overlay)
- [ ] Player can perform melee attack (keypress/click)
- [ ] Player can pick up weapons dropped by enemies and shoot (ranged attack)

**Enemies**
- [ ] Three enemy types: Zombie, Robot, Alien — each with distinct sprite and behavior
- [ ] Enemies spawn at world positions and patrol/chase the player
- [ ] Each enemy type has HP and dies when HP reaches 0
- [ ] Enemies deal damage on contact or melee hit
- [ ] Enemies drop weapons on death (ranged pickup mechanic)

**Combat**
- [ ] Melee attack has range, cooldown, and damage value
- [ ] Ranged attack: player aims and fires projectile, projectile travels in aimed direction
- [ ] Collision detection between projectiles and enemies/player
- [ ] Visual feedback on hit (flash/shake)

**Progression**
- [ ] City divided into named districts matching real Halifax areas (Downtown, North End, South End, Dartmouth)
- [ ] Districts unlock sequentially: clear one area to access next
- [ ] Enemy type and density escalate with level: early = zombies, mid = robots, late = aliens
- [ ] Player level increases with kills, unlocking next district threshold

### Out of Scope (v1)

- Story missions, NPC dialogue, quest givers — v2, adds scope complexity
- Isometric/perspective camera — tiles are top-down, true top-down camera first
- Multiplayer — single-player only for v1
- Mobile touch controls — keyboard/mouse only for v1
- Procedural map generation — OSM provides the real map
- 3D assets — 2D sprites only

## Context

- **Map data**: `map.osm` in project root — 14MB OpenStreetMap export of downtown Halifax (bounds: 44.628–44.645°N, 63.568–63.600°W). Contains `node` (lat/lon points), `way` (roads, buildings as polygon refs), and `tag` elements.
- **Asset library**: ~/game_assets/ — Kenney All-in-1 pack. Key packs for this game:
  - `2D assets/Roguelike City Pack` — top-down city tiles (roads, buildings, sidewalks)
  - `2D assets/Topdown Shooter` — player/enemy spritesheets, weapons, bullets
  - `2D assets/Robot Pack/PNG/Top view/` — robot enemy sprites
  - `2D assets/Alien UFO Pack/PNG/` — alien enemy sprites
  - `2D assets/Roguelike Characters Pack` — zombie/human character sprites
  - `Audio/` — sound effects for combat, movement
- **Other games in repo**: sweet-defender and frogger use vanilla HTML/Canvas/JS. Halifax may use Phaser 3 given its tilemap, camera, and physics systems — decision deferred to planning.
- **Rendering strategy**: OSM data → road/block geometry as canvas polygons; Kenney city tiles placed procedurally over block areas. Hybrid approach preserves geographic accuracy while using polished sprite assets.
- **Code author**: Qwen AI agent via opencode. Plans must be unambiguous and self-contained — Claude Code writes the plan, Qwen writes the code.

## Constraints

- **Assets**: Use assets from ~/game_assets/ only — no CDN downloads, no procedurally generated art
- **Runtime**: Browser (single HTML file entry point + JS modules in src/)
- **Map**: Must use map.osm as the geographic source of truth — no hand-drawn maps
- **Code style**: ES6+ modules, no TypeScript for v1 (Qwen handles vanilla JS more reliably)
- **Execution**: Plans must be Qwen-executable — explicit file paths, function signatures, no open-ended design decisions left for the coder

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Phaser 3 vs vanilla Canvas | Phaser 3 has tilemap loader, camera follow, Arcade physics, spritesheet animation — all needed here. Qwen knows Phaser 3 well. | — Pending |
| OSM rendering: live parse vs pre-baked | Live parsing preserves accuracy and allows district-based filtering. Pre-bake reduces load time. | — Pending |
| Top-down camera (not isometric) | Roguelike City Pack tiles are designed for true top-down; isometric tilt would break tile alignment. Isometric option deferred to v2. | — Pending |

---
*Last updated: 2026-05-15 after initialization*

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state
