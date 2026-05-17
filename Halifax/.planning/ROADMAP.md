# Halifax — Roadmap

**Milestone:** v1.0 — Walking + Combat
**Total phases:** 7
**Requirements:** 40 v1 requirements

---

## Phases

- [x] **Phase 1: Scaffold & Asset Pipeline** — Working Phaser 3.90.0 game shell with all assets loaded and a loading bar
- [x] **Phase 2: Coordinate Transform & OSM Parse** — OSM data parsed off-thread; roads and buildings available as plain JS arrays
- [ ] **Phase 3: Map Render** — Visible Halifax street grid baked into a RenderTexture; camera can drag across the full world
- [ ] **Phase 4: Player Entity & Camera** — Player sprite moves on the Halifax map with WASD, faces mouse, is blocked by buildings, and takes damage
- [ ] **Phase 5: Combat System** — Player can melee and shoot; enemies react with hit flash, floating numbers, and sound
- [x] **Phase 6: Enemy Entities** — All three enemy types spawn, chase, attack, and die with pooled objects and separation steering
- [x] **Phase 7: Districts, Spawner & HUD** — Districts unlock on kill threshold; HUD shows HP, kills, level; You Died overlay works

---

## Phase Details

### Phase 1: Scaffold & Asset Pipeline
**Goal:** A Phaser 3.90.0 game shell boots in the browser, shows a loading bar, and all game assets are available under `src/assets/`
**Depends on:** Nothing
**Requirements:** INFRA-01, INFRA-02, INFRA-03
**Success Criteria** (what must be TRUE):
  1. Opening `index.html` in a browser shows a loading bar, then a blank green/black world scene — no console errors
  2. All asset files referenced in code resolve from `src/assets/` — no 404s, no paths pointing to `~/game_assets/`
  3. All `anims.create()` calls in the codebase are wrapped with `if (!this.anims.exists(key))` from the start
  4. Phaser version string in the CDN URL is exactly `3.90.0` — not `@latest`
**Plans:** 3 plans — ALL COMPLETE
Plans:
- [x] 01-01-PLAN.md — Copy assets to src/assets/ and create directory structure
- [x] 01-02-PLAN.md — Create index.html, src/constants.js, src/main.js
- [x] 01-03-PLAN.md — Create BootScene, PreloadScene, WorldScene, UIScene
**UI hint:** no

---

### Phase 2: Coordinate Transform & OSM Parse
**Goal:** `map.osm` is parsed in a Web Worker and the main thread receives `roads[]` and `buildings[]` as plain JS objects, logged to the console with correct pixel coordinates
**Depends on:** Phase 1
**Requirements:** MAP-01, MAP-04
**Success Criteria** (what must be TRUE):
  1. Opening the game does not freeze or show a white screen during OSM load — the loading bar continues to animate
  2. Browser console shows `roads` and `buildings` arrays logged after worker postMessage completes
  3. A spot-check of a known Halifax coordinate (lat 44.640, lon -63.585) maps to x~3448, y~1730 — NOTE: roadmap originally stated x~820, y~2800 which is incorrect (see RESEARCH.md Pitfall 6); correct value verified by calculation
  4. Road filter excludes `footway`, `service`, `steps`, `cycleway`; only `primary, secondary, tertiary, residential, unclassified, pedestrian` pass through
**Plans:** 1 plan
Plans:
- [x] 02-01-PLAN.md — Create osmWorker.js and wire into WorldScene
**UI hint:** no

---

### Phase 3: Map Render
**Goal:** The Halifax street grid and building footprints are visible as a baked RenderTexture background; the camera can be dragged across the full 7566 x 5730 world
**Depends on:** Phase 2
**Requirements:** MAP-02, MAP-03, MAP-05
**Success Criteria** (what must be TRUE):
  1. Roads appear as white/grey polylines on a dark background that visually match the shape of downtown Halifax streets
  2. Building footprints appear as filled polygons clearly distinguishable from road surfaces
  3. The camera can be dragged (or auto-panned) to the edges of the world without showing empty space beyond the map bounds
  4. Frame rate stays above 55 fps during camera movement — the RenderTexture is baked once in `create()` and never redrawn per frame
**Plans:** 1 plan
Plans:
- [ ] 03-01-PLAN.md — Bake RenderTexture map background, add renderMap() for roads+buildings, wire arrow-key camera pan
**UI hint:** no

---

### Phase 4: Player Entity & Camera
**Goal:** A player sprite walks the Halifax map with WASD, rotates to face the mouse cursor, is blocked by building walls, and flashes red when damaged
**Depends on:** Phase 3
**Requirements:** PLYR-01, PLYR-02, PLYR-03, PLYR-04, PLYR-05, PLYR-06
**Success Criteria** (what must be TRUE):
  1. Player moves smoothly with WASD at consistent speed; diagonal movement is 0.707x base speed (no faster diagonal)
  2. Player sprite rotates in real time to face the mouse cursor; facing angle persists when the player stops moving
  3. Player cannot walk through building polygons — forward movement is blocked at wall edges
  4. Player HP starts at 100 and decreases when a test-damage call is made; the player sprite flashes red for ~150ms on each hit
  5. Camera follows the player with smooth lerp and clamps at world edges — no black void visible at map boundary
**Plans:** 2 plans
Plans:
- [ ] 04-01-PLAN.md — Create Player entity class and PLAYER_SPEED constant
- [ ] 04-02-PLAN.md — Wire Player into WorldScene: create(), building bodies, camera follow, update()
**UI hint:** no

---

### Phase 5: Combat System
**Goal:** The player can melee (F/Space) and shoot (left-click); hits trigger flash, floating damage numbers, and audio feedback
**Depends on:** Phase 4
**Requirements:** MLEE-01, MLEE-02, MLEE-03, MLEE-04, RANG-01, RANG-02, RANG-03, RANG-04, RANG-05, FDBK-01, FDBK-02, FDBK-03, FDBK-04
**Success Criteria** (what must be TRUE):
  1. Pressing F or Space performs a melee swing — enemies within a +-45 degree arc at 70px take 25 damage; a second press within 500ms is ignored
  2. Left-clicking fires a laser projectile that travels toward the mouse cursor and destroys on hitting an enemy (dealing 15 damage), hitting a building, or reaching 600px range
  3. Any hit on an enemy triggers a white/red tint flash for ~120ms and a floating damage number that rises and fades over 800ms
  4. A melee impact sound plays on melee hit and a gunshot sound plays on ranged fire, both with audible response under 50ms
  5. Enemy hit flash and floating damage numbers work correctly on dummy enemy objects (enemies can be absent; feedback logic is independently testable)
**Plans:** 3 plans
Plans:
- [ ] 05-01-PLAN.md — Add combat constants + create MeleeAttack.js and CombatFeedback.js
- [ ] 05-02-PLAN.md — Create Projectile.js (physics pool, fireAt, distance tracking)
- [ ] 05-03-PLAN.md — Wire combat into WorldScene: imports, input, dummy enemy, overlaps, update loop
**UI hint:** no

---

### Phase 6: Enemy Entities
**Goal:** All three enemy types (Zombie, Robot, Alien) spawn from pools, patrol and chase the player, attack with type-appropriate behavior, and die — all blocked by buildings
**Depends on:** Phase 5
**Requirements:** ENMY-01, ENMY-02, ENMY-03, ENMY-04, ENMY-05, ENMY-06, ENMY-07, ENMY-08
**Success Criteria** (what must be TRUE):
  1. Zombies patrol when player is far, switch to chase within 300px, deal 10 damage/s on contact, and die at 0 HP from melee or ranged hits
  2. Robots fire ranged projectiles at the player when within 350px; Aliens perform an AoE burst attack when within 80px — each type has visually distinct sprites
  3. No two enemies stack on the same position — separation steering visibly pushes overlapping enemies apart
  4. Enemy instances come from `physics.add.group({ classType, maxSize: 100 })` pools; enemies beyond 1200px of the player are inactive (not ticking AI)
  5. Enemies are blocked by building bodies — they do not walk through walls
**Plans:** 2 plans
Plans:
- [x] 06-01-PLAN.md — BaseEnemy.js + ZombieEnemy.js + RobotEnemy.js + AlienEnemy.js + EnemyProjectile.js + constants
- [x] 06-02-PLAN.md — WorldScene wiring: groups, spawner, overlap colliders, AI update loop, contact damage
**UI hint:** no

---

### Phase 7: Districts, Spawner & HUD
**Goal:** The game is playable end-to-end — districts unlock on kills, the correct enemy types spawn per district, and the HUD shows HP, kill count, level, and district name
**Depends on:** Phase 6
**Requirements:** DIST-01, DIST-02, DIST-03, DIST-04, HUD-01, HUD-02, HUD-03
**Success Criteria** (what must be TRUE):
  1. Four district bounding boxes cover the world; walking into a new district shows its name banner for 2 seconds
  2. Downtown spawns zombies from game start; killing enough enemies unlocks North End, then South End, then Waterfront — in sequence; enemy types match the district definition
  3. The animated health bar in the top-left updates smoothly (ghost bar fades) when the player takes damage
  4. Kill count and player level (floor(kills / 15) + 1) are displayed in the HUD and update live
  5. When HP reaches 0, the "You Died" fullscreen overlay appears; pressing Respawn resets HP to 100 and teleports the player to Downtown start without freezing input
**Plans:** 2 plans
Plans:
- [x] 07-01-PLAN.md — District system, spawner redesign, registry sync, respawn (WorldScene + constants)
- [x] 07-02-PLAN.md — Full UIScene HUD: health bar, kill/level text, district banner, You Died overlay
**UI hint:** yes

---

## Progress Table

| Phase | Plans Complete | Status | Completed |
|-------|------|--------|---|
| 1. Scaffold & Asset Pipeline | 3/3 | Complete | 2026-05-15 |
| 2. Coordinate Transform & OSM Parse | 1/1 | Complete | 2026-05-15 |
| 3. Map Render | 0/1 | Not started | - |
| 4. Player Entity & Camera | 0/? | Not started | - |
| 5. Combat System | 0/3 | Not started | - |
| 6. Enemy Entities | 2/2 | Complete | 2026-05-16 |
| 7. Districts, Spawner & HUD | 0/2 | Ready to execute | - |
