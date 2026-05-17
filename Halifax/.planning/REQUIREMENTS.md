# Requirements: Halifax Open-World Adventure

**Defined:** 2026-05-15
**Core Value:** The player can freely wander a recognizable Halifax and fight enemies — the map must feel like Halifax, and combat must feel responsive.

## v1 Requirements

### Map & World

- [ ] **MAP-01**: `map.osm` is parsed in a Web Worker (non-blocking); road and building data returned as plain JS objects
- [ ] **MAP-02**: All `highway` ways (primary, secondary, tertiary, residential, unclassified, pedestrian) rendered as polylines baked into a Phaser RenderTexture at load time
- [ ] **MAP-03**: All `building` ways rendered as filled polygons baked into the same RenderTexture
- [ ] **MAP-04**: World coordinate system uses equirectangular projection with cosine correction at 44.64°N; world size 7566 × 5730 px at 3 px/m
- [ ] **MAP-05**: Camera follows player with smooth lerp; camera bounds clamped to world extents

### Player

- [ ] **PLYR-01**: Player sprite (`manBlue_stand.png` from Topdown Shooter atlas) moves with WASD using velocity/friction model (no tile snap)
- [ ] **PLYR-02**: 8-directional movement with diagonal speed normalized to 0.707× base speed
- [ ] **PLYR-03**: Player sprite rotates to face mouse cursor direction at all times; facing persists when idle
- [ ] **PLYR-04**: Player has 100 HP; takes damage from enemy melee contact and ranged attacks
- [ ] **PLYR-05**: Player flashes red on taking damage (tint 150ms)
- [ ] **PLYR-06**: Player is blocked by building footprint collision geometry

### Combat — Melee

- [ ] **MLEE-01**: Player performs melee attack on F or Space keypress
- [ ] **MLEE-02**: Melee hit zone is ±45° arc at 70px range in facing direction
- [ ] **MLEE-03**: Melee has 500ms cooldown; input during cooldown is ignored
- [ ] **MLEE-04**: Melee deals 25 damage to all enemies within arc zone

### Combat — Ranged

- [ ] **RANG-01**: Player fires a projectile on left-click; projectile travels in mouse-aim direction
- [ ] **RANG-02**: Projectile is a sprite (`laserBlue1.png` from Alien UFO Pack or equivalent)
- [ ] **RANG-03**: Projectile destroys on hitting an enemy (deals 15 damage) or travelling 600px max range
- [ ] **RANG-04**: Projectile destroys on hitting a building collision body
- [ ] **RANG-05**: Player starts with unlimited ranged ammo (weapon drops deferred to v2)

### Combat — Feedback

- [ ] **FDBK-01**: Enemy flashes white/red tint for 120ms on any hit
- [ ] **FDBK-02**: Floating damage number appears at hit position and floats up/fades over 800ms
- [ ] **FDBK-03**: Impact sound plays on melee hit (Web Audio via Phaser)
- [ ] **FDBK-04**: Gunshot sound plays on ranged fire (< 50ms click-to-sound latency)

### Enemies

- [ ] **ENMY-01**: Zombie spawns at world positions within the active district (not within 400px of player)
- [ ] **ENMY-02**: Zombie has 3-state FSM: PATROL (random wander) → CHASE (move toward player when within 300px) → ATTACK (deal 10 damage/s on contact); 60 HP; slow speed
- [ ] **ENMY-03**: Robot enemy (Robot Pack top-view sprites) — medium speed, 80 HP, fires ranged projectiles at player when within 350px
- [ ] **ENMY-04**: Alien enemy (Alien UFO Pack sprites) — fast speed, 100 HP, area-of-effect melee burst attack when within 80px
- [ ] **ENMY-05**: All three enemy types share the same 3-state FSM base class; per-type parameter table controls speed, HP, alertRadius, attackRadius, attackInterval
- [ ] **ENMY-06**: All enemies use separation steering — no stacking; repulsion force between overlapping enemies
- [ ] **ENMY-07**: Enemy pool initialized with `physics.add.group({ classType, maxSize: 100 })` per type; only enemies within 1200px of player are active
- [ ] **ENMY-08**: Enemy type spawned per district reflects level — Downtown: zombies; North End: zombies + robots; South End: robots; Waterfront: robots + aliens

### Districts

- [ ] **DIST-01**: Four districts defined as pixel-space bounding boxes over the world: Downtown, North End, South End, Waterfront
- [ ] **DIST-02**: Downtown is unlocked at game start; remaining districts locked
- [ ] **DIST-03**: Each district has a kill threshold; reaching it marks district cleared and unlocks the next district in sequence
- [ ] **DIST-04**: District name banner displays for 2 seconds when player enters a district for the first time

### HUD & UI

- [ ] **HUD-01**: Animated health bar in top-left; ghost bar fades on change (not instant snap)
- [ ] **HUD-02**: Kill count and player level displayed in HUD (level = floor(totalKills / 15) + 1)
- [ ] **HUD-03**: "You Died" fullscreen overlay appears on player death; Respawn button resets player HP and position to Downtown start; no input-locking animation

### Infrastructure

- [ ] **INFRA-01**: Single `index.html` entry point; all game code in `src/` as ES6 modules; Phaser 3.90.0 loaded from CDN
- [ ] **INFRA-02**: All assets loaded from `src/assets/` (copies of relevant files from `~/game_assets/`); no runtime paths pointing to `~/game_assets/`
- [ ] **INFRA-03**: All Phaser animation `anims.create()` calls guarded with `if (!this.anims.exists(key))` to survive scene restart

---

## v2 Requirements

### Combat — Weapons

- **RANG-06**: Enemies drop weapon pickups on death; player walks over pickup to equip ranged weapon
- **RANG-07**: Different weapon types (pistol, shotgun, laser) with distinct fire rates and damage

### Missions

- **MISS-01**: Mission system — NPC gives player a location-based objective (reach a point, kill a count)
- **MISS-02**: Mission completion unlocks bonus district content or player upgrades

### Polish

- **POLSH-01**: Screen shake on heavy hits and explosions
- **POLSH-02**: Muzzle flash sprite on ranged fire
- **POLSH-03**: Screen red vignette overlay when HP < 30%
- **POLSH-04**: Ambient city audio (crowd noise, traffic) per district
- **POLSH-05**: Building footprint areas rendered with Roguelike City Pack tile sprites tiled to OSM bounding box; collision geometry unchanged
- **POLSH-06**: Road footprint areas rendered wtih Roguelike City Pack tile sprites tiled to street lines; movement geometry unchanged

---

## Out of Scope

| Feature | Reason |
|---------|--------|
| Isometric camera angle | Roguelike City Pack tiles are top-down only; angle breaks tile alignment |
| Story/dialogue missions (v1) | Adds NPC system complexity; v1 is combat loop only |
| Multiplayer | Single-player only; networking not in scope |
| Mobile/touch controls | Keyboard + mouse only for v1 |
| Procedural map generation | OSM provides the real Halifax map |
| 3D assets | 2D sprites only |
| LocalStorage save/load | In-session play only for v1 — no persistence |
| Pathfinding (A*) | Separation steering handles corner cases; A* adds Qwen implementation risk |
| Camera zoom on combat | Destroys spatial awareness in open-world context |
| Click-to-move | Conflicts with WASD scheme |

---

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| INFRA-01 | Phase 1 | Pending |
| INFRA-02 | Phase 1 | Pending |
| INFRA-03 | Phase 1 | Pending |
| MAP-01 | Phase 2 | Pending |
| MAP-04 | Phase 2 | Pending |
| MAP-02 | Phase 3 | Pending |
| MAP-03 | Phase 3 | Pending |
| MAP-05 | Phase 3 | Pending |
| PLYR-01 | Phase 4 | Pending |
| PLYR-02 | Phase 4 | Pending |
| PLYR-03 | Phase 4 | Pending |
| PLYR-04 | Phase 4 | Pending |
| PLYR-05 | Phase 4 | Pending |
| PLYR-06 | Phase 4 | Pending |
| MLEE-01 | Phase 5 | Pending |
| MLEE-02 | Phase 5 | Pending |
| MLEE-03 | Phase 5 | Pending |
| MLEE-04 | Phase 5 | Pending |
| RANG-01 | Phase 5 | Pending |
| RANG-02 | Phase 5 | Pending |
| RANG-03 | Phase 5 | Pending |
| RANG-04 | Phase 5 | Pending |
| RANG-05 | Phase 5 | Pending |
| FDBK-01 | Phase 5 | Pending |
| FDBK-02 | Phase 5 | Pending |
| FDBK-03 | Phase 5 | Pending |
| FDBK-04 | Phase 5 | Pending |
| ENMY-01 | Phase 6 | Complete |
| ENMY-02 | Phase 6 | Complete |
| ENMY-03 | Phase 6 | Complete |
| ENMY-04 | Phase 6 | Complete |
| ENMY-05 | Phase 6 | Complete |
| ENMY-06 | Phase 6 | Complete |
| ENMY-07 | Phase 6 | Complete |
| ENMY-08 | Phase 6 | Complete |
| DIST-01 | Phase 7 | Pending |
| DIST-02 | Phase 7 | Pending |
| DIST-03 | Phase 7 | Pending |
| DIST-04 | Phase 7 | Pending |
| HUD-01 | Phase 7 | Pending |
| HUD-02 | Phase 7 | Pending |
| HUD-03 | Phase 7 | Pending |

**Coverage:**
- v1 requirements: 40 total
- Mapped to phases: 40
- Unmapped: 0 ✓

---
*Requirements defined: 2026-05-15*
*Last updated: 2026-05-16 after Phase 6 validation*
